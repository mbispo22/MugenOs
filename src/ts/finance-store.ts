import { addDays, dueDate, nextMonth, today } from './dates.ts';
import { execute, select } from './db.ts';

export const CATEGORIES = ['Moradia', 'Transporte', 'Alimentação', 'Filho', 'Dívidas', 'Outros'] as const;
export type Category = typeof CATEGORIES[number];
export type EntryType = 'entrada' | 'saida';

/** Valores sempre em centavos, para a soma não acumular erro de arredondamento. */
export interface Entry {
  id: string;
  description: string;
  amount: number;
  type: EntryType;
  /** Data prevista. */
  date: string;
  /** Data em que foi pago ou recebido. Sem ela, o lançamento ainda é previsto. */
  settled?: string;
  /** Conta fixa e mês (AAAA-MM) que este lançamento pagou. */
  billId?: string;
  billMonth?: string;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  /** Salário, por exemplo, é uma entrada. */
  type: EntryType;
  /** Só vale para as saídas. */
  category: Category;
  /** Primeiro mês (AAAA-MM) controlado pelo app. */
  since: string;
  /** Mês (AAAA-MM) da última parcela. Sem ele, a conta se repete para sempre. */
  until?: string;
}

export interface BillData extends Omit<Bill, 'id' | 'since' | 'until'> {
  /** Quantas parcelas faltam. Sem elas, a conta se repete para sempre. */
  installments?: number;
}
export type BillStatus = 'pago' | 'pendente' | 'atrasado' | 'quitado';

export interface FlowItem {
  /** Lançamento guardado, ou vazio quando é a previsão de uma conta fixa. */
  entry?: Entry;
  bill?: Bill;
  billMonth?: string;
  description: string;
  amount: number;
  type: EntryType;
  settled: boolean;
  /** Dia em que entra na conta: o que está atrasado entra hoje. */
  date: string;
  dueOn: string;
  balance: number;
}

export interface Flow {
  opening: number;
  items: FlowItem[];
  current: number;
  projected: number;
  lowest: { balance: number; date: string };
}

/** O que dá para marcar como pago ou recebido. */
export type Payable = Pick<FlowItem, 'entry' | 'bill' | 'billMonth' | 'description' | 'amount' | 'type'>;

interface FinanceData {
  /** Saldo antes de todos os lançamentos pagos e recebidos. Nulo até a pessoa informar. */
  initial: number | null;
  entries: Entry[];
  bills: Bill[];
}

const PERIOD_DAYS = 30;

const signed = (item: { type: EntryType; amount: number }) => item.type === 'entrada' ? item.amount : -item.amount;

class FinanceStore extends EventTarget {
  private data: FinanceData = { initial: null, entries: [], bills: [] };

  async load() {
    const [balance, entries, bills] = await Promise.all([
      select<{ initial: number }>('SELECT initial FROM finance_balance'),
      select<Entry>(`
        SELECT id, description, amount, type, date, settled, bill_id AS billId, bill_month AS billMonth
        FROM finance_entries ORDER BY rowid`),
      select<Bill>('SELECT id, name, amount, due_day AS dueDay, type, category, since, until FROM finance_bills ORDER BY rowid')
    ]);
    this.data = { initial: balance[0]?.initial ?? null, entries, bills };
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(change: Partial<FinanceData>) {
    this.data = { ...this.data, ...change };
    this.dispatchEvent(new CustomEvent('change'));
  }

  get hasBalance(): boolean {
    return this.data.initial !== null;
  }

  private settledTotal(): number {
    return this.data.entries.filter(e => e.settled).reduce((sum, e) => sum + signed(e), 0);
  }

  /** A pessoa informa quanto tem agora, e o saldo de partida é calculado de volta. */
  async setBalance(current: number) {
    const initial = current - this.settledTotal();
    await execute(
      'INSERT INTO finance_balance (id, initial) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET initial = excluded.initial',
      [initial]);
    this.show({ initial });
  }

  private async insertEntry(entry: Entry) {
    await execute(
      `INSERT INTO finance_entries (id, description, amount, type, date, settled, bill_id, bill_month)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [entry.id, entry.description, entry.amount, entry.type, entry.date, entry.settled, entry.billId, entry.billMonth]);
    this.show({ entries: [...this.data.entries, entry] });
  }

  /** Um lançamento previsto continua previsto, e um já pago continua pago, na data nova. */
  async updateEntry(entry: Entry) {
    await execute(
      'UPDATE finance_entries SET description = $2, amount = $3, type = $4, date = $5, settled = $6 WHERE id = $1',
      [entry.id, entry.description, entry.amount, entry.type, entry.date, entry.settled]);
    this.show({ entries: this.data.entries.map(e => e.id === entry.id ? entry : e) });
  }

  /** Até hoje, o dinheiro já entrou ou saiu. Com data futura, fica previsto. */
  async addEntry(data: Pick<Entry, 'description' | 'amount' | 'type' | 'date'>): Promise<string> {
    const entry: Entry = { id: crypto.randomUUID(), ...data };
    if (data.date <= today()) entry.settled = data.date;
    await this.insertEntry(entry);
    return entry.id;
  }

  async deleteEntry(id: string) {
    await execute('DELETE FROM finance_entries WHERE id = $1', [id]);
    this.show({ entries: this.data.entries.filter(e => e.id !== id) });
  }

  /** Lança o valor de verdade, que pode ser outro, e devolve como desfazer. */
  async settle({ entry, bill, billMonth }: Payable, amount: number): Promise<() => Promise<void>> {
    if (entry) {
      await this.updateEntry({ ...entry, amount, settled: today() });
      return () => this.updateEntry(entry);
    }
    const id = await this.payBill(bill!, billMonth!, amount);
    return () => this.deleteEntry(id);
  }

  /** O lançamento volta a ser previsto. O de uma conta fixa sai, e a conta volta a ficar em aberto. */
  async unsettle(entry: Entry) {
    if (entry.billId && this.data.bills.some(b => b.id === entry.billId)) {
      await this.deleteEntry(entry.id);
    } else {
      await this.updateEntry({ ...entry, settled: undefined });
    }
  }

  getBills(): Bill[] {
    const isOver = (bill: Bill) => Number(this.billSituation(bill).status === 'quitado');
    return [...this.data.bills].sort((a, b) => isOver(a) - isOver(b) || a.dueDay - b.dueDay || a.name.localeCompare(b.name));
  }

  async addBill({ installments, ...data }: BillData, alreadyPaid: boolean) {
    const month = today().slice(0, 7);
    const bill: Bill = { id: crypto.randomUUID(), ...data, since: alreadyPaid ? nextMonth(month) : month };
    bill.until = this.lastMonth(bill, installments);
    await execute(
      'INSERT INTO finance_bills (id, name, amount, due_day, type, category, since, until) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [bill.id, bill.name, bill.amount, bill.dueDay, bill.type, bill.category, bill.since, bill.until]);
    this.show({ bills: [...this.data.bills, bill] });
  }

  async updateBill(bill: Bill, { installments, ...data }: BillData) {
    const until = this.lastMonth(bill, installments);
    await execute(
      'UPDATE finance_bills SET name = $2, amount = $3, due_day = $4, type = $5, category = $6, until = $7 WHERE id = $1',
      [bill.id, data.name, data.amount, data.dueDay, data.type, data.category, until]);
    this.show({ bills: this.data.bills.map(b => b.id === bill.id ? { ...b, ...data, until } : b) });
  }

  /** Os pagamentos já feitos ficam, porque o dinheiro entrou ou saiu de verdade. */
  async deleteBill(id: string) {
    await execute('DELETE FROM finance_bills WHERE id = $1', [id]);
    this.show({ bills: this.data.bills.filter(b => b.id !== id) });
  }

  private async payBill(bill: Bill, month: string, amount: number): Promise<string> {
    const entry: Entry = {
      id: crypto.randomUUID(),
      description: bill.name,
      amount,
      type: bill.type,
      date: dueDate(month, bill.dueDay),
      settled: today(),
      billId: bill.id,
      billMonth: month
    };
    await this.insertEntry(entry);
    return entry.id;
  }

  private paidMonths(bill: Bill): Set<string | undefined> {
    return new Set(this.data.entries.filter(e => e.billId === bill.id).map(e => e.billMonth));
  }

  /** Meses em aberto, do primeiro até o da última parcela, ou sem fim. */
  private *openMonths(bill: Bill): Generator<string> {
    const paid = this.paidMonths(bill);
    for (let month = bill.since; !bill.until || month <= bill.until; month = nextMonth(month)) {
      if (!paid.has(month)) yield month;
    }
  }

  /** Mês em que termina uma conta com tantas parcelas em aberto. */
  private lastMonth(bill: Bill, installments?: number): string | undefined {
    if (!installments) return undefined;
    let left = installments;
    for (const month of this.openMonths({ ...bill, until: undefined })) if (--left === 0) return month;
  }

  /** Parcelas que faltam, ou nada quando a conta não tem fim. */
  installmentsLeft(bill: Bill): number | undefined {
    return bill.until ? [...this.openMonths(bill)].length : undefined;
  }

  /** Primeiro mês em aberto. Uma conta esquecida continua atrasada quando o mês vira. */
  billSituation(bill: Bill): { month: string; dueOn: string; status: BillStatus } {
    const { value: month } = this.openMonths(bill).next();
    if (!month) return { month: bill.until!, dueOn: dueDate(bill.until!, bill.dueDay), status: 'quitado' };
    const dueOn = dueDate(month, bill.dueDay);
    const status = month > today().slice(0, 7) ? 'pago' : dueOn < today() ? 'atrasado' : 'pendente';
    return { month, dueOn, status };
  }

  /** O que já foi pago ou recebido antes de hoje, do mais novo ao mais antigo. */
  getPast(): Entry[] {
    return this.data.entries.filter(e => e.settled && e.settled < today()).reverse()
      .sort((a, b) => b.settled!.localeCompare(a.settled!));
  }

  getEntries(): Entry[] {
    return [...this.data.entries];
  }

  getFlow(): Flow {
    const now = today();
    const end = addDays(now, PERIOD_DAYS);
    const items: FlowItem[] = [];

    for (const entry of this.data.entries) {
      const { description, amount, type, settled, date } = entry;
      if (settled ? settled !== now : date > end) continue;
      const due = settled || date < now ? now : date;
      items.push({ entry, description, amount, type, settled: !!settled, date: due, dueOn: date, balance: 0 });
    }

    for (const bill of this.data.bills) {
      for (const month of this.openMonths(bill)) {
        const dueOn = dueDate(month, bill.dueDay);
        if (dueOn > end) break;
        items.push({ bill, billMonth: month, description: bill.name, amount: bill.amount, type: bill.type, settled: false, date: dueOn < now ? now : dueOn, dueOn, balance: 0 });
      }
    }

    // No mesmo dia, as entradas vêm antes das saídas: o saldo não fica negativo só pela ordem da lista
    items.sort((a, b) =>
      a.date.localeCompare(b.date)
      || Number(b.settled) - Number(a.settled)
      || a.type.localeCompare(b.type)
      || a.dueOn.localeCompare(b.dueOn));

    const current = (this.data.initial ?? 0) + this.settledTotal();
    const opening = current - items.filter(i => i.settled).reduce((sum, i) => sum + signed(i), 0);
    let balance = opening;
    let lowest = { balance: current, date: now };
    for (const item of items) {
      balance += signed(item);
      item.balance = balance;
      if (!item.settled && balance < lowest.balance) lowest = { balance, date: item.date };
    }
    return { opening, items, current, projected: balance, lowest };
  }
}

export const financeStore = new FinanceStore();
await financeStore.load();

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(cents: number): string {
  return currency.format(cents / 100);
}

/** Do jeito que se digita em um campo: "1234,56". */
export const typedMoney = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Lê "1.234,56", "1234.56", "R$ 50" e devolve centavos, ou nulo se não for um valor. */
export function parseMoney(text: string): number | null {
  let clean = text.replace(/R\$|\s/g, '');
  if (clean.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(clean)) clean = clean.replace(/\./g, '').replace(',', '.');
  if (!/^-?(\d{1,10}(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
