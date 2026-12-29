import { invoke } from '@tauri-apps/api/core';
import { today } from './dates.ts';
import { settingsStore } from './settings-store.ts';

/** Espelha `BackupResult` em src-tauri/src/cloud.rs */
interface BackupResult {
  name: string;
  sent: boolean;
  warning: string | null;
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
