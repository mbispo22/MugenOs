import { addDays, dueDate, nextMonth, today } from './dates.ts';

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
  category: Category;
  /** Primeiro mês (AAAA-MM) controlado pelo app. */
  since: string;
}

export type BillData = Omit<Bill, 'id' | 'since'>;
export type BillStatus = 'pago' | 'pendente' | 'atrasado';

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

interface FinanceData {
  /** Saldo antes de todos os lançamentos pagos e recebidos. Nulo até a pessoa informar. */
  initial: number | null;
  entries: Entry[];
  bills: Bill[];
}

const PERIOD_DAYS = 30;

const signed = (item: { type: EntryType; amount: number }) => item.type === 'entrada' ? item.amount : -item.amount;

class FinanceStore extends EventTarget {
  private storageKey = 'mugenFinanceData';
  private data: FinanceData = this.load();

  private load(): FinanceData {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || 'null');
      if (Array.isArray(saved?.entries) && Array.isArray(saved?.bills)) return saved;
    } catch {
      // Dados ilegíveis: começa vazio
    }
    return { initial: null, entries: [], bills: [] };
  }

  // Grava antes de trocar os dados: se o armazenamento falhar, nada muda na tela
  private commit(change: Partial<FinanceData>) {
    const data = { ...this.data, ...change };
    localStorage.setItem(this.storageKey, JSON.stringify(data));
    this.data = data;
    this.dispatchEvent(new CustomEvent('change'));
  }

  get hasBalance(): boolean {
    return this.data.initial !== null;
  }

  private settledTotal(): number {
    return this.data.entries.filter(e => e.settled).reduce((sum, e) => sum + signed(e), 0);
  }

  /** A pessoa informa quanto tem agora, e o saldo de partida é calculado de volta. */
  setBalance(current: number) {
    this.commit({ initial: current - this.settledTotal() });
  }

  /** Até hoje, o dinheiro já entrou ou saiu. Com data futura, fica previsto. */
  addEntry(data: Pick<Entry, 'description' | 'amount' | 'type' | 'date'>) {
    const entry: Entry = { id: crypto.randomUUID(), ...data };
    if (data.date <= today()) entry.settled = data.date;
    this.commit({ entries: [...this.data.entries, entry] });
  }

  deleteEntry(id: string) {
    this.commit({ entries: this.data.entries.filter(e => e.id !== id) });
  }

  settle(item: FlowItem) {
    if (item.entry) {
      const id = item.entry.id;
      this.commit({ entries: this.data.entries.map(e => e.id === id ? { ...e, settled: today() } : e) });
    } else if (item.bill) {
      this.payBill(item.bill, item.billMonth!);
    }
  }

  /** O lançamento volta a ser previsto. O de uma conta fixa sai, e a conta volta a ficar em aberto. */
  unsettle(entry: Entry) {
    if (entry.billId && this.data.bills.some(b => b.id === entry.billId)) {
      this.deleteEntry(entry.id);
    } else {
      this.commit({ entries: this.data.entries.map(e => e.id === entry.id ? { ...e, settled: undefined } : e) });
    }
  }

  getBills(): Bill[] {
    return [...this.data.bills].sort((a, b) => a.dueDay - b.dueDay || a.name.localeCompare(b.name));
  }

  addBill(data: BillData, alreadyPaid: boolean) {
    const month = today().slice(0, 7);
    const bill: Bill = { id: crypto.randomUUID(), ...data, since: alreadyPaid ? nextMonth(month) : month };
    this.commit({ bills: [...this.data.bills, bill] });
  }

  updateBill(id: string, data: BillData) {
    this.commit({ bills: this.data.bills.map(b => b.id === id ? { ...b, ...data } : b) });
  }

  /** Os pagamentos já feitos ficam, porque o dinheiro saiu de verdade. */
  deleteBill(id: string) {
    this.commit({ bills: this.data.bills.filter(b => b.id !== id) });
  }

  payBill(bill: Bill, month: string) {
    const entry: Entry = {
      id: crypto.randomUUID(),
      description: bill.name,
      amount: bill.amount,
      type: 'saida',
      date: dueDate(month, bill.dueDay),
      settled: today(),
      billId: bill.id,
      billMonth: month
    };
    this.commit({ entries: [...this.data.entries, entry] });
  }

  private paidMonths(bill: Bill): Set<string | undefined> {
    return new Set(this.data.entries.filter(e => e.billId === bill.id).map(e => e.billMonth));
  }

  /** Primeiro mês em aberto. Uma conta esquecida continua atrasada quando o mês vira. */
  billSituation(bill: Bill): { month: string; dueOn: string; status: BillStatus } {
    const paid = this.paidMonths(bill);
    let month = bill.since;
    while (paid.has(month)) month = nextMonth(month);
    const dueOn = dueDate(month, bill.dueDay);
    const status = month > today().slice(0, 7) ? 'pago' : dueOn < today() ? 'atrasado' : 'pendente';
    return { month, dueOn, status };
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
      const paid = this.paidMonths(bill);
      for (let month = bill.since; ; month = nextMonth(month)) {
        const dueOn = dueDate(month, bill.dueDay);
        if (dueOn > end) break;
        if (paid.has(month)) continue;
        items.push({ bill, billMonth: month, description: bill.name, amount: bill.amount, type: 'saida', settled: false, date: dueOn < now ? now : dueOn, dueOn, balance: 0 });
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

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(cents: number): string {
  return currency.format(cents / 100);
}

/** Lê "1.234,56", "1234.56", "R$ 50" e devolve centavos, ou nulo se não for um valor. */
export function parseMoney(text: string): number | null {
  let clean = text.replace(/R\$|\s/g, '');
  if (clean.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(clean)) clean = clean.replace(/\./g, '').replace(',', '.');
  if (!/^-?(\d{1,10}(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
