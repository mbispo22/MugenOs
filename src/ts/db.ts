import { isTauri } from '@tauri-apps/api/core';
import Database from '@tauri-apps/plugin-sql';
import './notifications.ts';

// As tabelas ficam em src-tauri/src/database.rs
const URL = 'sqlite:mugenos.db';

let failure: unknown;
const database = open();

async function open(): Promise<Database> {
  if (!isTauri()) throw new Error('O banco de dados só existe no aplicativo');
  const db = await Database.load(URL);
  // O plugin cria o banco em modo WAL, que deixa dados recentes em arquivos ao lado.
  // Assim tudo fica num arquivo só, e o backup é copiar esse arquivo.
  await db.execute('PRAGMA journal_mode = DELETE');
  return db;
}

/** Lê as linhas ao abrir a página. Se falhar, avisa uma vez e a página abre vazia. */
export async function select<T>(query: string, values: unknown[] = []): Promise<T[]> {
  try {
    const rows = await (await database).select<Record<string, unknown>[]>(query, values);
    // Coluna vazia vira campo ausente, como nas interfaces
    return rows.map(row => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as T);
  } catch (error) {
    if (failure === undefined) {
      const message = isTauri()
        ? 'Não foi possível abrir seus dados. Nada será salvo até o app abrir de novo.'
        : 'Seus dados só existem no aplicativo. No navegador, nada é salvo.';
      window.notifications.show(message, 'error', 15_000);
      if (isTauri()) console.error(error);
    }
    failure ??= error;
    return [];
  }
}

/** Grava em um comando só, que vale inteiro ou não vale. Os valores entram por $1, $2... */
export async function execute(query: string, values: unknown[]): Promise<void> {
  // Sem ter lido tudo, gravar poderia partir de dados incompletos
  if (failure !== undefined) throw failure;
  await (await database).execute(query, values.map(value => value ?? null));
}
