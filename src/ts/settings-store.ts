import { execute, select } from './db.ts';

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
    const value = on ? 'on' : 'off';
    await execute(
      "INSERT INTO settings (key, value) VALUES ('parallax', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [value]);
    this.values.set('parallax', value);
  }
}

export const settingsStore = new SettingsStore();
await settingsStore.load();
