import { execute, select } from './db.ts';

/** O que se move na página inicial. */
export interface Motion {
  /** A passagem da página inicial é escrita letra a letra. Sem isso, já aparece pronta. */
  symbol: boolean;
  /** A galáxia. Sem ela, ficam só algumas estrelas paradas. */
  effects: boolean;
}

/** De onde vêm as passagens. */
export type PassageSource = 'kardec' | 'bible';

/** Último backup completo, último backup automático e último aviso ignorado. */
type BackupDay = 'backup-done' | 'backup-auto' | 'backup-ignored';

/** Preferências do app, uma por linha. Sem a linha, vale o padrão. */
class SettingsStore {
  private values = new Map<string, string>();

  async load() {
    const rows = await select<{ key: string; value: string }>('SELECT key, value FROM settings');
    this.values = new Map(rows.map(row => [row.key, row.value]));
  }

  /** O Windows pede menos movimento quando os efeitos de animação estão desligados nele. */
  get systemReducesMotion(): boolean {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Se a pessoa já escolheu alguma das animações. */
  get hasMotionChoice(): boolean {
    return this.values.has('symbol') || this.values.has('effects');
  }

  /** O que se move na página inicial. A escolha da pessoa vale mais que o pedido do Windows. */
  get motion(): Motion {
    const on = (key: keyof Motion) => this.values.has(key) ? this.values.get(key) === 'on' : !this.systemReducesMotion;
    return { symbol: on('symbol'), effects: on('effects') };
  }

  async setMotion(change: Partial<Motion>) {
    const { symbol, effects } = { ...this.motion, ...change };
    const values = [symbol ? 'on' : 'off', effects ? 'on' : 'off'];
    await execute(
      `INSERT INTO settings (key, value) VALUES ('symbol', $1), ('effects', $2)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      values);
    this.values.set('symbol', values[0]).set('effects', values[1]);
  }

  /** A passagem na página inicial e na tela cheia do Despertador. */
  get showsPassage(): boolean {
    return this.values.get('shows-passage') !== 'off';
  }

  async setShowsPassage(on: boolean) {
    await this.set('shows-passage', on ? 'on' : 'off');
  }

  /** Ctrl+Alt+K em qualquer programa do Windows. */
  get globalShortcut(): boolean {
    return this.values.get('global-shortcut') !== 'off';
  }

  async setGlobalShortcut(on: boolean) {
    await this.set('global-shortcut', on ? 'on' : 'off');
  }

  get passageSource(): PassageSource {
    return this.values.get('passage-source') === 'bible' ? 'bible' : 'kardec';
  }

  async setPassageSource(source: PassageSource) {
    await this.set('passage-source', source);
  }

  /** Posição da última passagem mostrada na página inicial, ou -1. */
  get passage(): number {
    return Number(this.values.get('passage') ?? -1);
  }

  async setPassage(index: number) {
    await this.set('passage', String(index));
  }

  /** A leitura escolhida no Devocional. */
  get readingPlan(): string | undefined {
    return this.values.get('reading-plan');
  }

  async setReadingPlan(plan: string) {
    await this.set('reading-plan', plan);
  }

  /** Hábito da Constância que as leituras concluídas marcam. */
  get readingHabit(): string | undefined {
    return this.values.get('reading-habit');
  }

  async setReadingHabit(id: string) {
    await this.set('reading-habit', id);
  }

  /** Onde a pessoa está em uma leitura, como em "12" ou, se já concluiu a 12, "12 2027-01-05". */
  getReading(plan: string): string | undefined {
    return this.values.get(`reading-${plan}`);
  }

  async setReading(plan: string, value: string) {
    await this.set(`reading-${plan}`, value);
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
