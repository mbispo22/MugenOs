import { addDays, dateKey } from './dates.ts';
import { execute, select } from './db.ts';
import type { SoundName } from './alarm-sound.ts';

export interface Alarm {
  id: string;
  name: string;
  /** HH:MM, pelo relógio do computador. */
  time: string;
  /** Dias da semana, de 0 (domingo) a 6. Vazio é um alarme único. */
  days: string;
  enabled: boolean;
  sound: SoundName;
  /** De 10 a 100. */
  volume: number;
  /** Dia do próximo toque, AAAA-MM-DD. */
  nextOn?: string;
  /** Toque adiado, em milissegundos. O alarme original continua como estava. */
  snoozedUntil?: number;
}

export type AlarmData = Pick<Alarm, 'name' | 'time' | 'days' | 'sound' | 'volume'>;

const timeOn = (date: string, time: string) => new Date(`${date}T${time}`);

/** Primeiro dia em que o alarme toca depois de `after`. */
function nextDay({ time, days }: AlarmData, after: number): string {
  const start = dateKey(new Date(after));
  for (let i = 0; i <= 7; i++) {
    const date = addDays(start, i);
    const at = timeOn(date, time);
    if (at.getTime() > after && (!days || days.includes(String(at.getDay())))) return date;
  }
  throw new Error(`Alarme com hora ou dias inválidos: ${time} ${days}`);
}

/** Quando o alarme toca, em milissegundos, ou nada se está desligado. */
export function ringsAt({ enabled, nextOn, time, snoozedUntil }: Alarm): number | undefined {
  if (!enabled) return undefined;
  const at = Math.min(snoozedUntil ?? Infinity, nextOn ? timeOn(nextOn, time).getTime() : Infinity);
  return at === Infinity ? undefined : at;
}

class AlarmStore extends EventTarget {
  private alarms: Alarm[] = [];

  async load() {
    const rows = await select<Omit<Alarm, 'enabled'> & { enabled: number }>(`
      SELECT id, name, time, days, enabled, sound, volume, next_on AS nextOn, snoozed_until AS snoozedUntil
      FROM alarms ORDER BY rowid`);
    this.alarms = rows.map(row => ({ ...row, enabled: row.enabled === 1 }));
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(alarms: Alarm[]) {
    this.alarms = alarms;
    this.dispatchEvent(new CustomEvent('change'));
  }

  /** Do mais cedo ao mais tarde no dia. */
  getAll(): Alarm[] {
    return [...this.alarms].sort((a, b) => a.time.localeCompare(b.time));
  }

  getById(id: string): Alarm | undefined {
    return this.alarms.find(alarm => alarm.id === id);
  }

  getNext(): { alarm: Alarm; at: number } | undefined {
    return this.getAll()
      .flatMap(alarm => {
        const at = ringsAt(alarm);
        return at === undefined ? [] : [{ alarm, at }];
      })
      .sort((a, b) => a.at - b.at)[0];
  }

  private async save(alarm: Alarm) {
    await execute(
      `INSERT INTO alarms (id, name, time, days, enabled, sound, volume, next_on, snoozed_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, time = excluded.time, days = excluded.days,
         enabled = excluded.enabled, sound = excluded.sound, volume = excluded.volume,
         next_on = excluded.next_on, snoozed_until = excluded.snoozed_until`,
      [alarm.id, alarm.name, alarm.time, alarm.days, alarm.enabled ? 1 : 0, alarm.sound, alarm.volume,
        alarm.nextOn, alarm.snoozedUntil]);
    this.show(this.getById(alarm.id)
      ? this.alarms.map(old => old.id === alarm.id ? alarm : old)
      : [...this.alarms, alarm]);
  }

  /** Um alarme salvo fica ligado, com o próximo toque contado a partir de agora. */
  async add(data: AlarmData) {
    await this.save({ ...data, id: crypto.randomUUID(), enabled: true, nextOn: nextDay(data, Date.now()) });
  }

  async update(id: string, data: Partial<AlarmData>) {
    const current = this.getById(id);
    if (!current) return;
    const alarm = { ...current, ...data };
    if (alarm.time !== current.time || alarm.days !== current.days) {
      alarm.nextOn = alarm.enabled ? nextDay(alarm, Date.now()) : undefined;
      alarm.snoozedUntil = undefined;
    }
    await this.save(alarm);
  }

  async setEnabled(id: string, enabled: boolean) {
    const alarm = this.getById(id);
    if (!alarm) return;
    await this.save({ ...alarm, enabled, nextOn: enabled ? nextDay(alarm, Date.now()) : undefined, snoozedUntil: undefined });
  }

  /**
   * Encerra o toque que cai até `until` e, com `snoozedUntil`, marca só ele para mais tarde.
   * Quem repete segue para o próximo dia. O alarme único desliga quando não falta mais nada.
   */
  async settle(id: string, until: number, snoozedUntil?: number) {
    const alarm = this.getById(id);
    if (!alarm) return;
    let { nextOn } = alarm;
    if (nextOn && timeOn(nextOn, alarm.time).getTime() <= until) nextOn = alarm.days ? nextDay(alarm, until) : undefined;
    await this.save({ ...alarm, nextOn, snoozedUntil, enabled: !!(nextOn || snoozedUntil) });
  }

  async remove(id: string) {
    await execute('DELETE FROM alarms WHERE id = $1', [id]);
    this.show(this.alarms.filter(alarm => alarm.id !== id));
  }
}

export const alarmStore = new AlarmStore();
await alarmStore.load();
