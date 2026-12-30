//! Cópia dos backups em um repositório privado do GitHub, separado do código.
//! Os zips são anexos de uma única release. O token fica no Gerenciador de
//! Credenciais do Windows: nunca no banco, no zip ou em um arquivo do app.

use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use keyring::Entry;
use reqwest::{header, Client, Method, RequestBuilder, Response, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, State};

use crate::backup::{self, text, Backup, Busy};

const API: &str = "https://api.github.com";
const TAG: &str = "backups";
const NEW_REPO: &str = "https://github.com/new?name=mugenos-backup&visibility=private";
const NEW_TOKEN: &str = "https://github.com/settings/personal-access-tokens/new?name=MugenOs+backup&contents=write&expires_in=366";

const EMPTY_REPO: &str = "O repositório está vazio. No GitHub, crie um README nele e tente de novo.";
const NOT_CONNECTED: &str = "O GitHub não está conectado.";

struct GitHub {
    api: String,
    repo: String,
    token: String,
    client: Client,
}

#[derive(Deserialize)]
struct Repo {
    full_name: String,
    private: bool,
}

#[derive(Deserialize)]
struct Release {
    id: u64,
    upload_url: String,
}

#[derive(Deserialize, Serialize)]
pub struct CloudBackup {
    id: u64,
    name: String,
    size: u64,
    created_at: String,
    #[serde(skip_serializing)]
    state: String,
}

impl GitHub {
    fn new(api: &str, repo: &str, token: &str) -> Result<Self, String> {
        let valid = |part: &str| {
            !part.is_empty() && !part.starts_with('.') && part.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
        };
        // Aceita também o endereço copiado do navegador.
        let repo = repo.trim().trim_start_matches("https://github.com/").trim_end_matches('/').trim_end_matches(".git");
        if !matches!(repo.split('/').collect::<Vec<_>>()[..], [owner, name] if valid(owner) && valid(name)) {
            return Err("Escreva o repositório como usuario/nome.".into());
        }
        let client = Client::builder()
            .user_agent("MugenOs")
            .connect_timeout(Duration::from_secs(15))
            .timeout(Duration::from_secs(300))
            .build()
            .map_err(text)?;
        Ok(Self { api: api.into(), repo: repo.into(), token: token.trim().into(), client })
    }

    fn request(&self, method: Method, url: &str) -> RequestBuilder {
        self.client
            .request(method, url)
            .bearer_auth(&self.token)
            .header(header::ACCEPT, "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
    }

    fn url(&self, path: &str) -> String {
        format!("{}/repos/{}{path}", self.api, self.repo)
    }

    /// Recusa um repositório público. É conferido antes de cada envio, porque
    /// a pessoa pode mudar a visibilidade depois de conectar.
    async fn check_private(&self) -> Result<String, String> {
        let repo: Repo = json(accept(send(self.request(Method::GET, &self.url(""))).await?)?).await?;
        if !repo.private {
            return Err(format!("{} é público. O backup só vai para um repositório privado.", repo.full_name));
        }
        Ok(repo.full_name)
    }

    /// A release que guarda os zips, criada no primeiro uso.
    async fn release(&self) -> Result<Release, String> {
        let found = send(self.request(Method::GET, &self.url(&format!("/releases/tags/{TAG}")))).await?;
        if found.status() != StatusCode::NOT_FOUND {
            return json(accept(found)?).await;
        }
        let body = json!({ "tag_name": TAG, "name": "Backups do MugenOs" });
        let created = send(self.request(Method::POST, &self.url("/releases")).json(&body)).await?;
        if created.status() == StatusCode::UNPROCESSABLE_ENTITY {
            return Err(EMPTY_REPO.into());
        }
        json(accept(created)?).await
    }

    async fn upload(&self, name: &str, content: Vec<u8>) -> Result<(), String> {
        self.check_private().await?;
        let release = self.release().await?;
        let size = content.len() as u64;
        let address = release.upload_url.split('{').next().unwrap_or_default();
        let request = self
            .request(Method::POST, &format!("{address}?name={name}"))
            .header(header::CONTENT_TYPE, "application/zip")
            .body(content);
        let saved: CloudBackup = json(accept(send(request).await?)?).await?;
        if saved.state != "uploaded" || saved.size != size {
            return Err("O GitHub não confirmou o backup inteiro. Tente de novo.".into());
        }
        Ok(())
    }

    /// Do mais novo para o mais antigo.
    async fn list(&self) -> Result<Vec<CloudBackup>, String> {
        let release = self.release().await?;
        let mut backups: Vec<CloudBackup> = Vec::new();
        // Uma release guarda no máximo mil arquivos.
        for page in 1..=10 {
            let path = format!("/releases/{}/assets?per_page=100&page={page}", release.id);
            let found: Vec<CloudBackup> = json(accept(send(self.request(Method::GET, &self.url(&path))).await?)?).await?;
            let last = found.len() < 100;
            backups.extend(found.into_iter().filter(|asset| asset.state == "uploaded" && asset.name.ends_with(".zip")));
            if last {
                break;
            }
        }
        backups.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(backups)
    }

    /// A mesma regra dos zips do computador, para a release nunca encher.
    async fn prune(&self, cutoff: &str) -> Result<(), String> {
        let backups = self.list().await?;
        let names: Vec<_> = backups.iter().map(|backup| backup.name.as_str()).collect();
        let expired = backup::expired(&names, cutoff);
        for old in backups.iter().filter(|backup| expired.contains(&backup.name)) {
            accept(send(self.request(Method::DELETE, &self.url(&format!("/releases/assets/{}", old.id)))).await?)?;
        }
        Ok(())
    }

    async fn download(&self, id: u64) -> Result<Vec<u8>, String> {
        let request = self
            .client
            .get(self.url(&format!("/releases/assets/{id}")))
            .bearer_auth(&self.token)
            .header(header::ACCEPT, "application/octet-stream");
        let content = accept(send(request).await?)?.bytes().await.map_err(offline)?;
        Ok(content.to_vec())
    }
}

async fn send(request: RequestBuilder) -> Result<Response, String> {
    request.send().await.map_err(offline)
}

fn offline(error: reqwest::Error) -> String {
    eprintln!("GitHub: {error}");
    "Não foi possível falar com o GitHub. Verifique a internet e tente de novo.".into()
}

fn accept(response: Response) -> Result<Response, String> {
    match response.status() {
        status if status.is_success() => Ok(response),
        StatusCode::UNAUTHORIZED => Err("O GitHub recusou o token. Ele pode ter vencido: crie outro e conecte de novo.".into()),
        StatusCode::FORBIDDEN => Err("O token não tem permissão. Ele precisa de Contents: Read and write nesse repositório.".into()),
        StatusCode::NOT_FOUND => Err("O GitHub não achou o repositório. Confira o nome e se o token dá acesso a ele.".into()),
        status => Err(format!("O GitHub respondeu com o erro {status}.")),
    }
}

async fn json<T: serde::de::DeserializeOwned>(response: Response) -> Result<T, String> {
    response.json().await.map_err(offline)
}

fn entry() -> Result<Entry, String> {
    Entry::new("MugenOs", "backup-github").map_err(text)
}

/// Repositório e token ficam juntos na credencial, uma linha para cada.
fn saved() -> Result<Option<(String, String)>, String> {
    match entry()?.get_password() {
        Ok(secret) => Ok(secret.split_once('\n').map(|(repo, token)| (repo.into(), token.into()))),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(text(error)),
    }
}

fn connected() -> Result<GitHub, String> {
    let (repo, token) = saved()?.ok_or(NOT_CONNECTED)?;
    GitHub::new(API, &repo, &token)
}

/// O repositório conectado. O token nunca volta para a página.
#[tauri::command(async)]
pub fn cloud_status() -> Result<Option<String>, String> {
    Ok(saved()?.map(|(repo, _)| repo))
}

#[tauri::command(async)]
pub fn cloud_open_page(page: &str) -> Result<(), String> {
    let url = match page {
        "repo" => NEW_REPO.into(),
        "token" => NEW_TOKEN.into(),
        _ => format!("https://github.com/{}/releases/tag/{TAG}", saved()?.ok_or(NOT_CONNECTED)?.0),
    };
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(text)
}

/// Só guarda o token depois de conferir que o repositório é privado e aceita a gravação.
#[tauri::command]
pub async fn cloud_connect(repo: String, token: String) -> Result<String, String> {
    let github = GitHub::new(API, &repo, &token)?;
    let name = github.check_private().await?;
    github.release().await?;
    entry()?.set_password(&format!("{name}\n{}", github.token)).map_err(text)?;
    Ok(name)
}

#[tauri::command(async)]
pub fn cloud_disconnect() -> Result<(), String> {
    match entry()?.delete_credential() {
        Err(keyring::Error::NoEntry) | Ok(()) => Ok(()),
        Err(error) => Err(text(error)),
    }
}

#[derive(Serialize)]
pub struct BackupResult {
    name: String,
    /// Se há uma cópia no GitHub.
    sent: bool,
    /// Por que a cópia não foi para o GitHub, quando deveria ter ido.
    warning: Option<String>,
}

/// Faz um backup em duas vias: no computador e, se conectado, no GitHub.
/// O zip local continua valendo quando o envio falha.
#[tauri::command]
pub async fn backup_create(app: AppHandle, busy: State<'_, Busy>) -> Result<BackupResult, String> {
    let backup = backup::create(app, busy).await?;
    let sent = send_copy(&backup).await;
    Ok(BackupResult {
        name: backup.name,
        sent: sent == Ok(true),
        warning: sent.err().map(|error| format!("O backup ficou só neste computador. {error}")),
    })
}

async fn send_copy(backup: &Backup) -> Result<bool, String> {
    if saved()?.is_none() {
        return Ok(false);
    }
    let content = fs::read(&backup.path).map_err(text)?;
    let github = connected()?;
    github.upload(&backup.name, content).await?;
    // A cópia nova já está lá. Se a limpeza falhar, ela tenta de novo no próximo backup.
    if let Err(error) = github.prune(&backup::cutoff().await?).await {
        eprintln!("Backups antigos no GitHub: {error}");
    }
    Ok(true)
}

#[tauri::command]
pub async fn cloud_list() -> Result<Vec<CloudBackup>, String> {
    connected()?.list().await
}

/// Baixa para a pasta dos backups, de onde a restauração segue igual à de um zip local.
#[tauri::command]
pub async fn cloud_download(app: AppHandle, id: u64, name: String) -> Result<Backup, String> {
    let file = PathBuf::from(&name);
    if file.file_name() != Some(file.as_os_str()) || name.contains(':') {
        return Err("Nome de arquivo inválido.".into());
    }
    let content = connected()?.download(id).await?;
    let folder = backup::folder(&app)?;
    fs::create_dir_all(&folder).map_err(text)?;
    let partial = folder.join(format!("{name}.tmp"));
    let target = folder.join(name);
    fs::write(&partial, content).and_then(|()| fs::rename(&partial, &target)).map_err(text)?;
    backup::describe(target).map_err(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::thread::{self, JoinHandle};
    use tauri::async_runtime::block_on;

    /// Um GitHub de mentira: dá as respostas em ordem e devolve os pedidos que recebeu.
    fn fake(answers: Vec<(u16, String)>) -> (String, JoinHandle<Vec<(String, Vec<u8>)>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let base = address.clone();
        let server = thread::spawn(move || {
            let mut requests = Vec::new();
            for (status, body) in answers {
                let (mut stream, _) = listener.accept().unwrap();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut first = String::new();
                reader.read_line(&mut first).unwrap();
                let mut size = 0;
                let mut authorized = false;
                loop {
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    let line = line.trim().to_lowercase();
                    if line.is_empty() {
                        break;
                    }
                    if let Some(length) = line.strip_prefix("content-length: ") {
                        size = length.parse().unwrap();
                    }
                    authorized |= line == "authorization: bearer segredo";
                }
                assert!(authorized);
                let mut content = vec![0; size];
                reader.read_exact(&mut content).unwrap();
                requests.push((first.trim_end_matches(" HTTP/1.1\r\n").to_owned(), content));
                let body = body.replace("BASE", &base);
                write!(stream, "HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
            }
            requests
        });
        (address, server)
    }

    fn github(api: &str) -> GitHub {
        GitHub::new(api, "https://github.com/ana/cofre/", " segredo ").unwrap()
    }

    fn repo(private: bool) -> (u16, String) {
        (200, json!({ "full_name": "ana/cofre", "private": private }).to_string())
    }

    fn release(status: u16) -> (u16, String) {
        (status, json!({ "id": 7, "upload_url": "BASE/envio{?name,label}" }).to_string())
    }

    fn asset(size: usize) -> serde_json::Value {
        json!({ "id": 9, "name": "a.zip", "size": size, "created_at": "2026-12-29T15:00:00Z", "state": "uploaded" })
    }

    #[test]
    fn never_sends_to_a_public_repository() {
        let (api, server) = fake(vec![repo(false)]);
        let error = block_on(github(&api).upload("a.zip", b"dados".to_vec())).unwrap_err();
        assert!(error.contains("público"));
        assert_eq!(server.join().unwrap(), [("GET /repos/ana/cofre".into(), vec![])]);
    }

    #[test]
    fn creates_the_release_and_sends_the_file() {
        let (api, server) = fake(vec![repo(true), (404, "{}".into()), release(201), (201, asset(5).to_string())]);
        block_on(github(&api).upload("a.zip", b"dados".to_vec())).unwrap();
        let requests = server.join().unwrap();
        assert_eq!(requests[2].0, "POST /repos/ana/cofre/releases");
        assert_eq!(requests[3], ("POST /envio?name=a.zip".into(), b"dados".to_vec()));
    }

    #[test]
    fn reports_an_incomplete_upload_and_a_bad_token() {
        let (api, server) = fake(vec![repo(true), release(200), (201, asset(3).to_string())]);
        assert!(block_on(github(&api).upload("a.zip", b"dados".to_vec())).unwrap_err().contains("não confirmou"));
        server.join().unwrap();
        let (api, server) = fake(vec![(401, "{}".into())]);
        assert!(block_on(github(&api).check_private()).unwrap_err().contains("recusou o token"));
        server.join().unwrap();
    }

    #[test]
    fn lists_and_downloads() {
        let (api, server) = fake(vec![release(200), (200, json!([asset(5)]).to_string()), (200, "dados".into())]);
        let github = github(&api);
        let found = block_on(github.list()).unwrap();
        assert_eq!((found.len(), found[0].id), (1, 9));
        assert_eq!(block_on(github.download(9)).unwrap(), b"dados");
        server.join().unwrap();
    }

    #[test]
    fn deletes_only_the_expired_copies() {
        let asset = |id: u64, name: &str| {
            json!({ "id": id, "name": name, "size": 5, "created_at": "2027-01-01T00:00:00Z", "state": "uploaded" })
        };
        let assets = json!([
            asset(1, "MugenOs-2027-01-02_10-00-00.zip"),
            asset(2, "MugenOs-2027-01-01_10-00-00.zip"),
            asset(3, "outro.zip")
        ]);
        let (api, server) = fake(vec![release(200), (200, assets.to_string()), (204, String::new())]);
        block_on(github(&api).prune("2027-06-01_00-00-00")).unwrap();
        assert_eq!(server.join().unwrap()[2].0, "DELETE /repos/ana/cofre/releases/assets/2");
    }

    #[test]
    fn refuses_names_that_are_not_a_repository() {
        for name in ["", "cofre", "ana/", "ana/cofre/outro", "ana/..", "ana/co fre", "ana/cofre?x"] {
            assert!(GitHub::new(API, name, "x").is_err(), "{name}");
        }
    }
}
