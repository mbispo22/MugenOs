// O que se resolve com um clique em mais de uma tela: pagar, concluir um prazo e registrar um contato.

import { dueDate, formatDate, nextMonth, today } from './dates.ts';
import { button, el, onSubmit, trySave } from './dom.ts';
import { financeStore, formatMoney, parseMoney, typedMoney, type Payable } from './finance-store.ts';
import { radarStore, type RadarItem } from './radar-store.ts';

/** Quanto tempo o Desfazer fica na tela. */
export const UNDO_TIME = 8000;

export function notifyUndo(message: string, undo: () => Promise<unknown>) {
  window.notifications.show(message, 'success', UNDO_TIME, { label: 'Desfazer', run: () => trySave(undo) });
}

/** Lê o valor do campo. Se não servir, avisa e devolve o foco a ele. */
export function readAmount(input: HTMLInputElement, allowNegative = false): number | null {
  const amount = parseMoney(input.value);
  if (amount !== null && (allowNegative || amount > 0)) return amount;
  window.notifications.show('Digite um valor válido, como 150 ou 1.234,56', 'error');
  input.focus();
  input.select();
  return null;
}

/**
 * Pergunta o valor no lugar dos botões antes de lançar, porque contas como a luz mudam todo mês.
 * O campo já vem com o valor previsto: para confirmar, basta o Enter.
 */
export function settleButton(item: Payable, text: string): HTMLButtonElement {
  const income = item.type === 'entrada';
  const ask = button(text, () => {
    const place = ask.parentElement!;
    const others = [...place.childNodes];
    const close = () => {
      place.replaceChildren(...others);
      ask.focus();
    };
    const input = el('input');
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.value = typedMoney(item.amount);
    input.setAttribute('aria-label', income ? 'Valor recebido' : 'Valor pago');
    const confirm = el('button', 'btn btn-small btn-primary', income ? 'Receber' : 'Pagar');
    confirm.type = 'submit';
    const form = el('form', 'settle', input, confirm, button('Cancelar', close));
    form.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    onSubmit(form, async () => {
      const amount = readAmount(input);
      if (amount === null) return;
      let undo = async () => {};
      if (!await trySave(async () => { undo = await financeStore.settle(item, amount); })) return;
      notifyUndo(`${item.description}: ${formatMoney(amount)} ${income ? 'recebido' : 'pago'}`, undo);
    });
    place.replaceChildren(form);
    input.focus();
    input.select();
  }, 'btn btn-small', 'check');
  return ask;
}

/** Data seguinte de um prazo que se repete, contada da data dele e não de hoje: um mês esquecido não some. */
function nextDate({ date, repeats, repeatDay }: RadarItem): string {
  const month = date!.slice(0, 7);
  const next = repeats === 'mes' ? nextMonth(month) : `${Number(month.slice(0, 4)) + 1}${month.slice(4)}`;
  return dueDate(next, repeatDay ?? Number(date!.slice(8)));
}

/** Um clique errado precisa ter volta, porque concluir tira o item da lista. */
export async function finishRadarItem(item: RadarItem) {
  if (item.repeats) {
    const date = nextDate(item);
    if (!await trySave(() => radarStore.update({ ...item, date }))) return;
    notifyUndo(`Concluído: ${item.title}. O próximo é em ${formatDate(date)}`, () => radarStore.update(item));
    return;
  }
  if (!await trySave(() => radarStore.remove(item.id))) return;
  notifyUndo(`Concluído: ${item.title}`, () => radarStore.restore(item));
}

/** Registra que a pessoa foi procurada hoje. */
export async function registerContact(item: RadarItem) {
  if (!await trySave(() => radarStore.update({ ...item, lastContact: today() }))) return;
  notifyUndo(`Contato com ${item.who} registrado hoje`, () => radarStore.update(item));
}
