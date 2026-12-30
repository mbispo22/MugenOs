// Datas sem hora, no formato AAAA-MM-DD, sempre pelo relógio local da pessoa

import { capitalize } from './text.ts';

const DAY = 24 * 60 * 60 * 1000;

export function today(): string {
  return dateKey(new Date());
}

export function dateKey(date: Date): string {
  return toKey(date.getFullYear(), date.getMonth(), date.getDate());
}

function toKey(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

/** Dias de uma data até a outra: negativo quando `to` vem antes. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

/** Mês seguinte, no formato AAAA-MM. */
export function nextMonth(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return toKey(year, number, 1).slice(0, 7);
}

/** Data do vencimento no mês. O dia 31 vira o último dia dos meses mais curtos. */
export function dueDate(month: string, day: number): string {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return toKey(year, number - 1, Math.min(day, lastDay));
}

/** De AAAA-MM-DD para DD/MM/AAAA, ou de AAAA-MM para MM/AAAA. */
export function formatDate(date: string): string {
  return date.split('-').reverse().join('/');
}

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** De AAAA-MM para "Janeiro de 2027". */
export const monthName = (month: string) => capitalize(MONTH.format(Date.parse(`${month}-01`)));

/** De AAAA-MM-DD para "Terça-feira, 5 de janeiro de 2027". */
export const longDate = (date: string) => capitalize(LONG.format(Date.parse(date)));

export function plural(days: number): string {
  return `${days} ${days === 1 ? 'dia' : 'dias'}`;
}

/** Avisa quando o dia vira com o app aberto, porque prazos e saldos dependem de hoje. */
export function onDayChange(callback: () => void) {
  let last = today();
  setInterval(() => {
    if (today() === last) return;
    last = today();
    callback();
  }, 60_000);
}
