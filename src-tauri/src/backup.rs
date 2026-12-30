//! Backup dos módulos: um zip com uma cópia do banco, que já guarda Projetos,
//! Editor, Finanças, Radar, Constância, Devocional e Despertador. Os zips ficam em `Documentos\MugenOs Backups`.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{ConnectOptions, Connection};
use tauri::async_runtime::Mutex;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_sql::{DbInstances, DbPool};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use crate::database;

const FOLDER: &str = "MugenOs Backups";
/// Vem primeiro porque o outro prefixo também serve no nome dele.
const PREFIXES: [&str; 2] = ["MugenOs-antes-de-restaurar-", "MugenOs-"];

/// Impede dois backups ou restaurações ao mesmo tempo.
#[derive(Default)]
pub struct Busy(Mutex<()>);

#[derive(Serialize)]
pub struct Backup {
    pub name: String,
    pub path: PathBuf,
    size: u64,
    /// Milissegundos desde 1970, como o `Date` da página espera.
    created_at: u64,
}

pub fn describe(path: PathBuf) -> io::Result<Backup> {
    let info = fs::metadata(&path)?;
    let modified = info.modified()?.duration_since(UNIX_EPOCH).unwrap_or_default();
    Ok(Backup {
        name: path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
        size: info.len(),
        created_at: modified.as_millis() as u64,
        path,
    })
}

fn list(folder: &Path) -> io::Result<Vec<Backup>> {
    let entries = match fs::read_dir(folder) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries?,
    };
    let mut backups = Vec::new();
    for entry in entries {
        let path = entry?.path();
        if path.extension().is_some_and(|extension| extension == "zip") {
            backups.push(describe(path)?);
        }
    }
    backups.sort_by_key(|backup| std::cmp::Reverse(backup.created_at));
    Ok(backups)
}

async fn open(database: &Path) -> sqlx::Result<SqliteConnection> {
    SqliteConnectOptions::new().filename(database).connect().await
}

/// Copia o banco com o app aberto. O SQLite garante uma cópia inteira, mesmo
/// que outra tela grave no meio.
async fn snapshot(database: &Path, copy: &Path) -> sqlx::Result<()> {
    remove_if_exists(copy)?;
    let mut connection = open(database).await?;
    let copied = sqlx::query("VACUUM INTO ?")
        .bind(copy.to_string_lossy().into_owned())
        .execute(&mut connection)
        .await;
    connection.close().await?;
    copied.map(|_| ())
}

/// Data e hora locais para o nome do arquivo. O Rust não sabe o fuso; o SQLite sabe.
async fn timestamp(shift: &str) -> sqlx::Result<String> {
    let mut connection = SqliteConnection::connect("sqlite::memory:").await?;
    sqlx::query_scalar("SELECT strftime('%Y-%m-%d_%H-%M-%S', 'now', 'localtime', ?)")
        .bind(shift)
        .fetch_one(&mut connection)
        .await
}

const NOW: &str = "+0 days";

/// Os backups feitos antes desta data podem sair, menos o último de cada mês.
pub async fn cutoff() -> Result<String, String> {
    timestamp("-30 days").await.map_err(text)
}

/// Separa o nome de um backup em prefixo e data. Só aceita os nomes que o app dá.
fn parse(name: &str) -> Option<(&'static str, &str)> {
    let name = name.strip_suffix(".zip")?;
    let (prefix, date) = PREFIXES.iter().find_map(|prefix| Some((*prefix, name.strip_prefix(prefix)?)))?;
    let model = b"0000-00-00_00-00-00";
    let valid = date.len() == model.len()
        && date.bytes().zip(model).all(|(byte, model)| if *model == b'0' { byte.is_ascii_digit() } else { byte == *model });
    valid.then_some((prefix, date))
}

/// Quais destes backups já podem sair. Os recentes ficam todos e, dos antigos, fica o
/// último de cada mês. Um zip com outro nome é da pessoa e nunca entra na lista.
pub fn expired(names: &[&str], cutoff: &str) -> Vec<String> {
    let mut last = HashMap::new();
    for (prefix, date) in names.iter().filter_map(|name| parse(name)) {
        let newest = last.entry((prefix, &date[..7])).or_insert(date);
        *newest = date.max(newest);
    }
    let old = |name: &&&str| parse(name).is_some_and(|(prefix, date)| date < cutoff && last[&(prefix, &date[..7])] != date);
    names.iter().filter(old).map(|name| name.to_string()).collect()
}

/// Uma falha aqui só deixa zips a mais, então não atrapalha o backup que acabou de ser feito.
fn prune(folder: &Path, cutoff: &str) -> io::Result<()> {
    let backups = list(folder)?;
    let names: Vec<_> = backups.iter().map(|backup| backup.name.as_str()).collect();
    for name in expired(&names, cutoff) {
        fs::remove_file(folder.join(name))?;
    }
    Ok(())
}

fn remove_if_exists(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// Só ganha o nome final depois de pronto, para um zip pela metade nunca parecer um backup.
fn pack(database: &Path, folder: &Path, name: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(folder)?;
    let target = folder.join(format!("{name}.zip"));
    let partial = folder.join(format!("{name}.tmp"));
    let written = (|| {
        let mut zip = ZipWriter::new(File::create(&partial)?);
        zip.start_file(database::FILE, SimpleFileOptions::default().large_file(true))?;
        io::copy(&mut File::open(database)?, &mut zip)?;
        let mut file = zip.finish()?;
        file.flush()?;
        file.sync_all()?;
        drop(file);
        fs::rename(&partial, &target)
    })();
    if written.is_err() {
        let _ = fs::remove_file(&partial);
    }
    written.map(|()| target)
}

/// Tira o banco do zip e só o aceita se este app conseguir abri-lo.
async fn unpack(backup: &Path, database: &Path) -> Result<(), String> {
    const INVALID: &str = "Este arquivo não é um backup do MugenOs.";
    const DAMAGED: &str = "Este backup está danificado.";
    let file = File::open(backup).map_err(|error| format!("Não foi possível abrir o backup: {error}"))?;
    let mut zip = ZipArchive::new(file).map_err(|_| INVALID)?;
    let mut entry = zip.by_name(database::FILE).map_err(|_| INVALID)?;
    let mut output = File::create(database).map_err(text)?;
    io::copy(&mut entry, &mut output).map_err(|error| format!("Não foi possível ler o backup: {error}"))?;
    output.sync_all().map_err(text)?;
    drop(output);

    let mut connection = open(database).await.map_err(|_| DAMAGED)?;
    let check: Result<String, _> = sqlx::query_scalar("PRAGMA quick_check(1)").fetch_one(&mut connection).await;
    let applied: Result<Vec<(i64, Vec<u8>)>, _> =
        sqlx::query_as("SELECT version, checksum FROM _sqlx_migrations WHERE success").fetch_all(&mut connection).await;
    connection.close().await.map_err(text)?;

    if check.map_err(|_| DAMAGED)? != "ok" {
        return Err(DAMAGED.into());
    }
    let applied = applied.map_err(|_| INVALID)?;
    if applied.is_empty() {
        return Err(INVALID.into());
    }
    // Uma migração desconhecida faria o app recusar o banco ao abrir.
    let known = database::checksums();
    if !applied.iter().all(|migration| known.contains(migration)) {
        return Err("Este backup é de outra versão do MugenOs. Atualize o app e tente de novo.".into());
    }
    Ok(())
}

/// Troca o arquivo do banco. Nenhuma conexão pode estar aberta.
fn replace(new: &Path, database: &Path) -> io::Result<()> {
    // Um arquivo auxiliar do banco antigo estragaria o novo.
    for suffix in ["-journal", "-wal", "-shm"] {
        let mut extra = database.as_os_str().to_owned();
        extra.push(suffix);
        remove_if_exists(Path::new(&extra))?;
    }
    // O antivírus pode segurar o arquivo por um instante.
    let mut attempts = 0;
    loop {
        match fs::rename(new, database) {
            Err(_) if attempts < 20 => attempts += 1,
            result => return result,
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

pub fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().document_dir().map_err(text)?.join(FOLDER))
}

fn data(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(text)?.join(name))
}

#[tauri::command(async)]
pub fn backup_list(app: AppHandle) -> Result<Vec<Backup>, String> {
    list(&folder(&app)?).map_err(text)
}

/// Salva um zip novo na pasta dos backups.
pub async fn create(app: AppHandle, busy: State<'_, Busy>) -> Result<Backup, String> {
    let _guard = busy.0.lock().await;
    let copy = data(&app, "copia-para-backup.db")?;
    let name = format!("MugenOs-{}", timestamp(NOW).await.map_err(text)?);
    let result = match snapshot(&data(&app, database::FILE)?, &copy).await {
        Ok(()) => pack(&copy, &folder(&app)?, &name).and_then(describe).map_err(text),
        Err(error) => Err(text(error)),
    };
    let _ = fs::remove_file(&copy);
    if result.is_ok() {
        if let Err(error) = prune(&folder(&app)?, &cutoff().await?).map_err(text) {
            eprintln!("Backups antigos: {error}");
        }
    }
    result
}

/// Abre a janela do Windows para escolher um zip de outro lugar.
#[tauri::command]
pub async fn backup_pick(app: AppHandle) -> Result<Option<Backup>, String> {
    let picker = app.dialog().file().add_filter("Backup do MugenOs", &["zip"]);
    let picked = tauri::async_runtime::spawn_blocking(move || picker.blocking_pick_file()).await.map_err(text)?;
    let Some(file) = picked else { return Ok(None) };
    describe(file.into_path().map_err(text)?).map(Some).map_err(text)
}

#[tauri::command(async)]
pub fn backup_reveal(app: AppHandle, path: Option<PathBuf>) -> Result<(), String> {
    let path = match path {
        Some(path) => path,
        None => {
            let folder = folder(&app)?;
            fs::create_dir_all(&folder).map_err(text)?;
            folder
        }
    };
    tauri_plugin_opener::reveal_item_in_dir(path).map_err(text)
}

/// Troca todos os dados pelos do backup e reinicia o app. Antes, guarda os atuais em outro zip.
#[tauri::command]
pub async fn backup_restore(app: AppHandle, busy: State<'_, Busy>, path: PathBuf) -> Result<(), String> {
    let _guard = busy.0.lock().await;
    let database = data(&app, database::FILE)?;
    let new = data(&app, "restaurando.db")?;
    let result = async {
        unpack(&path, &new).await?;
        let name = format!("MugenOs-antes-de-restaurar-{}", timestamp(NOW).await.map_err(text)?);

        // Daqui até o fim ninguém abre nem usa o banco.
        let instances = app.state::<DbInstances>();
        let mut pools = instances.0.write().await;
        if let Some(DbPool::Sqlite(pool)) = pools.remove(database::URL) {
            pool.close().await;
        }
        if database.exists() {
            pack(&database, &folder(&app)?, &name)
                .map_err(|error| format!("Nada foi trocado, porque não foi possível guardar os dados atuais: {error}"))?;
        }
        replace(&new, &database).map_err(|error| format!("Não foi possível trocar os dados: {error}"))
    }
    .await;
    if result.is_ok() {
        // Os dados já foram trocados: sem a marca, o pior caso é a janela abrir escondida.
        let _ = crate::tray::reopen_visible(app.clone());
        // Reabrir o app também aplica ao backup antigo as migrações que faltarem.
        app.request_restart();
    } else {
        let _ = fs::remove_file(&new);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::async_runtime::block_on;

    /// Pasta própria de cada teste, com um banco como o do app.
    async fn setup(name: &str, checksum: Vec<u8>) -> (PathBuf, PathBuf) {
        let folder = std::env::temp_dir().join(format!("mugenos-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        let database = folder.join(database::FILE);
        let mut connection =
            SqliteConnectOptions::new().filename(&database).create_if_missing(true).connect().await.unwrap();
        sqlx::raw_sql(
            "CREATE TABLE _sqlx_migrations (version BIGINT, success BOOLEAN, checksum BLOB);
             CREATE TABLE notas (texto TEXT);
             INSERT INTO notas VALUES ('antes');",
        )
        .execute(&mut connection)
        .await
        .unwrap();
        sqlx::query("INSERT INTO _sqlx_migrations VALUES (1, TRUE, ?)")
            .bind(checksum)
            .execute(&mut connection)
            .await
            .unwrap();
        connection.close().await.unwrap();
        (folder, database)
    }

    fn known() -> Vec<u8> {
        database::checksums().remove(0).1
    }

    async fn note(database: &Path) -> String {
        let mut connection = open(database).await.unwrap();
        let note = sqlx::query_scalar("SELECT texto FROM notas").fetch_one(&mut connection).await.unwrap();
        connection.close().await.unwrap();
        note
    }

    #[test]
    fn restores_what_was_saved_with_the_database_open() {
        block_on(async {
            let (folder, database) = setup("volta", known()).await;
            let mut using = open(&database).await.unwrap();
            let copy = folder.join("copia.db");
            snapshot(&database, &copy).await.unwrap();
            let backup = pack(&copy, &folder.join("zips"), "teste").unwrap();
            sqlx::query("UPDATE notas SET texto = 'depois'").execute(&mut using).await.unwrap();
            using.close().await.unwrap();
            assert_eq!(note(&database).await, "depois");

            let new = folder.join("novo.db");
            unpack(&backup, &new).await.unwrap();
            replace(&new, &database).unwrap();
            assert_eq!(note(&database).await, "antes");

            let found = list(&folder.join("zips")).unwrap();
            assert_eq!(found.iter().map(|b| b.name.as_str()).collect::<Vec<_>>(), ["teste.zip"]);
            fs::remove_dir_all(folder).unwrap();
        });
    }

    #[test]
    fn refuses_files_the_app_cannot_open() {
        block_on(async {
            let (folder, database) = setup("recusa", vec![1, 2, 3]).await;
            let new = folder.join("novo.db");
            let other = pack(&database, &folder, "outra-versao").unwrap();
            assert!(unpack(&other, &new).await.unwrap_err().contains("outra versão"));

            let junk = folder.join("lixo");
            fs::write(&junk, "não sou um banco de dados, só um texto qualquer".repeat(50)).unwrap();
            assert!(unpack(&junk, &new).await.unwrap_err().contains("não é um backup"));
            let damaged = pack(&junk, &folder, "danificado").unwrap();
            assert!(unpack(&damaged, &new).await.unwrap_err().contains("danificado"));
            fs::remove_dir_all(folder).unwrap();
        });
    }

    #[test]
    fn keeps_the_last_backup_of_each_old_month() {
        let names = [
            "MugenOs-2027-03-01_23-00-00.zip",
            "MugenOs-2027-02-10_23-00-00.zip",
            "MugenOs-2027-02-09_23-00-00.zip",
            "MugenOs-2027-01-31_23-00-00.zip",
            "MugenOs-2027-01-30_23-00-00.zip",
            "MugenOs-2027-01-30_12-00-00.zip",
            "MugenOs-antes-de-restaurar-2027-01-05_10-00-00.zip",
            "MugenOs-antes-de-restaurar-2027-01-04_10-00-00.zip",
            "MugenOs-2027-01-01.zip",
            "minha copia.zip",
        ];
        assert_eq!(expired(&names, "2027-02-10_00-00-00"), [names[2], names[4], names[5], names[7]]);
        assert!(expired(&names, "2026-12-01_00-00-00").is_empty());
    }

    #[test]
    fn prunes_only_the_expired_files() {
        let folder = std::env::temp_dir().join(format!("mugenos-limpeza-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        for name in ["MugenOs-2020-01-01_10-00-00.zip", "MugenOs-2020-01-02_10-00-00.zip", "outro.zip"] {
            fs::write(folder.join(name), "").unwrap();
        }
        prune(&folder, &block_on(cutoff()).unwrap()).unwrap();
        let mut left: Vec<_> = list(&folder).unwrap().into_iter().map(|backup| backup.name).collect();
        left.sort();
        assert_eq!(left, ["MugenOs-2020-01-02_10-00-00.zip", "outro.zip"]);
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn missing_folder_has_no_backups() {
        assert!(list(Path::new("pasta-que-nao-existe")).unwrap().is_empty());
    }
}
