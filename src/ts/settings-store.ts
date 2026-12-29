import { execute, select } from './db.ts';

/** Último backup completo, último backup automático e último aviso ignorado. */
type BackupDay = 'backup-done' | 'backup-auto' | 'backup-ignored';

/** Preferências do app, uma por linha. Sem a linha, vale o padrão. */
class SettingsStore {
  private values = new Map<string, string>();

  async load() {
    const rows = await select<{ key: string; value: string }>('SELECT key, value FROM settings');
    this.values = new Map(rows.map(row => [row.key, row.value]));
  }

  /** Movimento do símbolo da página inicial com o mouse. Ligado por padrão. */
  get parallax(): boolean {
    return this.values.get('parallax') !== 'off';
  }

  async setParallax(on: boolean) {
    await this.set('parallax', on ? 'on' : 'off');
  }

  /** Dias guardados como AAAA-MM-DD, para o backup diário. */
  getDay(name: BackupDay): string | undefined {
    return this.values.get(name);
  }

  async setDay(name: BackupDay, day: string) {
    await this.set(name, day);
  }

  private async set(key: string, value: string) {
    await execute(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      [key, value]);
    this.values.set(key, value);
  }
}

export const settingsStore = new SettingsStore();
await settingsStore.load();
