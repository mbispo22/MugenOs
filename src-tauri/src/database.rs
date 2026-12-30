//! Banco local único do app: `mugenos.db`, na pasta de configuração do usuário.
//! No Windows, `%APPDATA%\io.github.mbispo22.mugenos\mugenos.db`.
//! As telas leem e gravam por `src/ts/db.ts`.

use sqlx::{migrate::MigrationType, SqlSafeStr};
use tauri::{plugin::TauriPlugin, Runtime};
use tauri_plugin_sql::{Builder, Migration, MigrationKind, PluginConfig};

pub const FILE: &str = "mugenos.db";
pub const URL: &str = "sqlite:mugenos.db";

pub fn plugin<R: Runtime>() -> TauriPlugin<R, Option<PluginConfig>> {
    Builder::new().add_migrations(URL, migrations()).build()
}

/// Versão e assinatura de cada migração, como ficam gravadas no banco.
pub fn checksums() -> Vec<(i64, Vec<u8>)> {
    let checksum = |migration: Migration| {
        let sql = migration.sql.into_sql_str();
        let same = sqlx::migrate::Migration::new(migration.version, "".into(), MigrationType::ReversibleUp, sql, false);
        (migration.version, same.checksum.into_owned())
    };
    migrations().into_iter().map(checksum).collect()
}

/// Uma migração publicada nunca muda: o app recusa um banco criado com outro texto.
/// Para alterar as tabelas, acrescente outra com a versão seguinte.
fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "tabelas iniciais",
            sql: INITIAL,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "preferencias",
            sql: "CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "despertador",
            sql: ALARMS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "entradas fixas",
            sql: "ALTER TABLE finance_bills ADD COLUMN type TEXT NOT NULL DEFAULT 'saida' CHECK (type IN ('entrada', 'saida'));",
            kind: MigrationKind::Up,
        },
        // Mês (AAAA-MM) da última parcela. Vazio, a conta se repete para sempre.
        Migration {
            version: 5,
            description: "parcelas",
            sql: "ALTER TABLE finance_bills ADD COLUMN until TEXT;",
            kind: MigrationKind::Up,
        },
        // Só para projetos sem etapas. Com etapas, o projeto termina na última.
        Migration {
            version: 6,
            description: "projeto concluido",
            sql: "ALTER TABLE projects ADD COLUMN completed_at TEXT;",
            kind: MigrationKind::Up,
        },
        // Só o item apagado ganha a data. O que está dentro de uma pasta vai com ela.
        Migration {
            version: 7,
            description: "lixeira",
            sql: "ALTER TABLE files ADD COLUMN deleted_at TEXT;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "versoes dos arquivos",
            sql: VERSIONS,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "prazo que se repete",
            sql: "ALTER TABLE radar_items ADD COLUMN repeats TEXT CHECK (repeats IN ('mes', 'ano'));",
            kind: MigrationKind::Up,
        },
        // Dia do mês escolhido. Um prazo do dia 31 cai no dia 28 em fevereiro e volta ao 31 em março.
        Migration {
            version: 10,
            description: "dia do prazo que se repete",
            sql: "ALTER TABLE radar_items ADD COLUMN repeat_day INTEGER;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "habitos",
            sql: HABITS,
            kind: MigrationKind::Up,
        },
    ]
}

/// `days` tem os dias da semana, de 0 (domingo) a 6, e fica vazio no alarme único.
/// `next_on` é o dia do próximo toque, e `snoozed_until`, em milissegundos, o toque adiado.
const ALARMS: &str = "CREATE TABLE alarms (\
    id TEXT PRIMARY KEY, \
    name TEXT NOT NULL, \
    time TEXT NOT NULL, \
    days TEXT NOT NULL, \
    enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)), \
    sound TEXT NOT NULL, \
    volume INTEGER NOT NULL CHECK (volume BETWEEN 0 AND 100), \
    next_on TEXT, \
    snoozed_until INTEGER) STRICT;";

/// Uma linha em `habit_days` para cada dia cumprido.
const HABITS: &str = "CREATE TABLE habits (\
    id TEXT PRIMARY KEY, \
    name TEXT NOT NULL) STRICT; \
    CREATE TABLE habit_days (\
    habit_id TEXT NOT NULL, \
    date TEXT NOT NULL, \
    PRIMARY KEY (habit_id, date)) STRICT;";

/// `saved_at` é o momento em que o texto foi trocado por outro.
const VERSIONS: &str = "CREATE TABLE file_versions (\
    id TEXT PRIMARY KEY, \
    file_id TEXT NOT NULL, \
    content TEXT NOT NULL, \
    saved_at TEXT NOT NULL, \
    UNIQUE (file_id, saved_at)) STRICT;";

// Fica aqui, e não num arquivo .sql, porque o Git troca as quebras de linha no
// Windows e isso mudaria o texto da migração.
const INITIAL: &str = r#"
CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    steps TEXT NOT NULL CHECK (json_valid(steps)),
    created_at TEXT NOT NULL,
    updated_at TEXT
) STRICT;

CREATE TABLE files (
    id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES files (id),
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('file', 'folder')),
    content TEXT
) STRICT;

-- Saldo antes de todos os lançamentos pagos e recebidos. Vazia até a pessoa informar.
CREATE TABLE finance_balance (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    initial INTEGER NOT NULL
) STRICT;

CREATE TABLE finance_bills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    amount INTEGER NOT NULL,
    due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    category TEXT NOT NULL,
    since TEXT NOT NULL
) STRICT;

-- bill_id não é chave estrangeira: o pagamento continua depois que a conta é apagada.
CREATE TABLE finance_entries (
    id TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('entrada', 'saida')),
    date TEXT NOT NULL,
    settled TEXT,
    bill_id TEXT,
    bill_month TEXT,
    UNIQUE (bill_id, bill_month)
) STRICT;

CREATE TABLE radar_items (
    id TEXT PRIMARY KEY,
    column_name TEXT NOT NULL CHECK (column_name IN ('vence', 'espera', 'decidi')),
    title TEXT NOT NULL,
    date TEXT,
    who TEXT,
    since TEXT,
    last_contact TEXT,
    next_step TEXT
) STRICT;

-- Arquivos de demonstração do Editor.
INSERT INTO files (id, parent_id, name, type, content) VALUES
    ('1', NULL, 'BoasVindas.md', 'file', '# MugenOs Editor

Selecione um arquivo para começar.'),
    ('2', NULL, 'Projetos', 'folder', NULL),
    ('3', '2', 'Ideias.txt', 'file', '- Conquistar o mundo
- Aprender TypeScript
- Criar o melhor sistema de organização'),
    ('4', '2', 'Financeiro', 'folder', NULL),
    ('5', '4', 'planejamento.md', 'file', '## Orçamento 2025

### Receitas
- Salário: R$ 5.000
- Freelance: R$ 1.500

### Despesas
- Aluguel: R$ 1.200
- Alimentação: R$ 800');
"#;
