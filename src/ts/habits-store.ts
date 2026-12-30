import { addDays, today } from './dates.ts';
import { execute, select } from './db.ts';

export interface Habit {
  id: string;
  name: string;
  /** Dias cumpridos (AAAA-MM-DD). */
  days: ReadonlySet<string>;
}

class HabitsStore extends EventTarget {
  private habits: Habit[] = [];

  async load() {
    const habits = await select<{ id: string; name: string }>('SELECT id, name FROM habits ORDER BY rowid');
    const days = await select<{ habitId: string; date: string }>('SELECT habit_id AS habitId, date FROM habit_days ORDER BY date');
    const byHabit = Map.groupBy(days, day => day.habitId);
    this.habits = habits.map(habit => ({ ...habit, days: new Set(byHabit.get(habit.id)?.map(day => day.date)) }));
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(habits: Habit[]) {
    this.habits = habits;
    this.dispatchEvent(new CustomEvent('change'));
  }

  getAll(): Habit[] {
    return [...this.habits];
  }

  async add(name: string) {
    const id = crypto.randomUUID();
    await execute('INSERT INTO habits (id, name) VALUES ($1, $2)', [id, name]);
    this.show([...this.habits, { id, name, days: new Set() }]);
  }

  async rename(id: string, name: string) {
    await execute('UPDATE habits SET name = $2 WHERE id = $1', [id, name]);
    this.show(this.habits.map(habit => habit.id === id ? { ...habit, name } : habit));
  }

  /** Apaga o hábito com todos os dias dele. */
  async delete(id: string) {
    await execute('DELETE FROM habit_days WHERE habit_id = $1', [id]);
    await execute('DELETE FROM habits WHERE id = $1', [id]);
    this.show(this.habits.filter(habit => habit.id !== id));
  }

  async setDone(id: string, date: string, done: boolean) {
    await execute(done
      ? 'INSERT OR IGNORE INTO habit_days (habit_id, date) VALUES ($1, $2)'
      : 'DELETE FROM habit_days WHERE habit_id = $1 AND date = $2', [id, date]);
    this.show(this.habits.map(habit => {
      if (habit.id !== id) return habit;
      const days = new Set(habit.days);
      if (done) days.add(date);
      else days.delete(date);
      return { ...habit, days };
    }));
  }
}

/** Dias seguidos até hoje. Enquanto hoje não é marcado, vale a sequência até ontem. */
export function streak({ days }: Habit): number {
  let date = days.has(today()) ? today() : addDays(today(), -1);
  let count = 0;
  for (; days.has(date); date = addDays(date, -1)) count++;
  return count;
}

export const habitsStore = new HabitsStore();
await habitsStore.load();
