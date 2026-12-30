import { execute, select } from './db.ts';

export type RadarColumn = 'vence' | 'espera' | 'decidi';

export interface RadarItem {
  id: string;
  column: RadarColumn;
  title: string;
  /** Vence: data do prazo. */
  date?: string;
  /** Vence: ao concluir, o prazo vai para o mês ou o ano seguinte. */
  repeats?: 'mes' | 'ano';
  /** Dia do mês escolhido, porque nem todo mês tem 31 dias. */
  repeatDay?: number;
  /** Espera: de quem depende, desde quando e o último contato. */
  who?: string;
  since?: string;
  lastContact?: string;
  /** Decidi: próximo passo. */
  nextStep?: string;
}

class RadarStore extends EventTarget {
  private items: RadarItem[] = [];

  async load() {
    this.items = await select<RadarItem>(`
      SELECT id, column_name AS "column", title, date, who, since, last_contact AS lastContact, next_step AS nextStep,
             repeats, repeat_day AS repeatDay
      FROM radar_items ORDER BY rowid`);
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(items: RadarItem[]) {
    this.items = items;
    this.dispatchEvent(new CustomEvent('change'));
  }

  getAll(): RadarItem[] {
    return [...this.items];
  }

  /** Prazo mais próximo e espera mais longa primeiro. Decisões ficam na ordem em que entraram. */
  getColumn(column: RadarColumn): RadarItem[] {
    const key = (item: RadarItem) => item.date ?? item.since ?? '';
    return this.items.filter(i => i.column === column).sort((a, b) => key(a).localeCompare(key(b)));
  }

  async add(data: Omit<RadarItem, 'id'>): Promise<string> {
    const id = crypto.randomUUID();
    await this.insert({ ...data, id });
    return id;
  }

  /** Devolve um item que acabou de ser concluído. */
  async restore(item: RadarItem) {
    await this.insert(item);
  }

  private async insert(item: RadarItem) {
    await execute(
      `INSERT INTO radar_items (id, column_name, title, date, who, since, last_contact, next_step, repeats, repeat_day)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [item.id, item.column, item.title, item.date, item.who, item.since, item.lastContact, item.nextStep, item.repeats, item.repeatDay]);
    this.show([...this.items, item]);
  }

  async update(item: RadarItem) {
    await execute(
      `UPDATE radar_items SET title = $2, date = $3, who = $4, since = $5, last_contact = $6, next_step = $7,
              repeats = $8, repeat_day = $9
       WHERE id = $1`,
      [item.id, item.title, item.date, item.who, item.since, item.lastContact, item.nextStep, item.repeats, item.repeatDay]);
    this.show(this.items.map(i => i.id === item.id ? item : i));
  }

  async remove(id: string) {
    await execute('DELETE FROM radar_items WHERE id = $1', [id]);
    this.show(this.items.filter(i => i.id !== id));
  }
}

export const radarStore = new RadarStore();
await radarStore.load();
