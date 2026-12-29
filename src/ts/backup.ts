import { invoke } from '@tauri-apps/api/core';
import { today } from './dates.ts';
import { settingsStore } from './settings-store.ts';

/** Espelha `BackupResult` em src-tauri/src/cloud.rs */
interface BackupResult {
  name: string;
  sent: boolean;
  warning: string | null;
}

/** Dia de um backup pelo nome do zip. As cópias feitas antes de restaurar não contam. */
function backupDay(name: string): string | undefined {
  return name.match(/^MugenOs-(\d{4}-\d{2}-\d{2})_/)?.[1];
}

/**
 * Dia do backup completo mais novo entre os zips que já existem. Com o GitHub conectado,
 * o zip precisa estar nas duas vias. Sem internet não dá para saber, então vale o local.
 */
export async function lastBackupDay(): Promise<string | undefined> {
  const local = await invoke<{ name: string }[]>('backup_list');
  let names = local.map(backup => backup.name).filter(backupDay);
  if (names.length > 0 && await invoke<string | null>('cloud_status')) {
    try {
      const sent = new Set((await invoke<{ name: string }[]>('cloud_list')).map(backup => backup.name));
      names = names.filter(name => sent.has(name));
    } catch (error) {
      console.warn('Backup:', error);
    }
  }
  return names.map(name => backupDay(name)!).sort().at(-1);
}

/** Faz o backup em duas vias. Só conta como feito no dia se nenhuma delas falhou. */
export async function makeBackup(): Promise<BackupResult> {
  const day = today();
  const result = await invoke<BackupResult>('backup_create');
  if (!result.warning) await settingsStore.setDay('backup-done', day);
  // A página de Configurações pode estar aberta. Mesmo sem o envio, há um zip novo.
  window.dispatchEvent(new Event('backup-created'));
  return result;
}
