// Concluir uma leitura marca o dia no hábito "Devocional" da Constância.

import { today } from './dates.ts';
import { habitsStore, type Habit } from './habits-store.ts';
import { AT_HOME, PLANS } from './reading-plans.ts';
import { settingsStore } from './settings-store.ts';
import { plain } from './text.ts';

const NAME = 'Devocional';

/** O hábito ligado às leituras. Vale pelo id, para a pessoa poder mudar o nome. */
export function readingHabit(): Habit | undefined {
  return habitsStore.getAll().find(habit => habit.id === settingsStore.readingHabit);
}

/** Criado na primeira leitura concluída. Se a pessoa apagar o hábito, ele não volta. */
async function linkHabit(): Promise<Habit | undefined> {
  if (settingsStore.readingHabit) return readingHabit();
  const find = () => habitsStore.getAll().find(habit => plain(habit.name) === plain(NAME));
  if (!find()) await habitsStore.add(NAME);
  await settingsStore.setReadingHabit(find()!.id);
  return find();
}

export async function markReadingDay() {
  const habit = await linkHabit();
  if (habit) await habitsStore.setDone(habit.id, today(), true);
}

/** Desfazer só apaga a estrela de hoje se nenhuma outra leitura foi concluída hoje. */
export async function unmarkReadingDay() {
  const habit = readingHabit();
  const readToday = [...PLANS, AT_HOME].some(plan => settingsStore.getReading(plan.id)?.endsWith(` ${today()}`));
  if (habit && !readToday) await habitsStore.setDone(habit.id, today(), false);
}
