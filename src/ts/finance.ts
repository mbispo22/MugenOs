import { controlsSheet, financeSheet, projectStatsSheet } from './css.ts';
import { formatDate, onDayChange, today } from './dates.ts';
import { button, deleteButton, el, onSubmit, trySave } from './dom.ts';
import { icon, iconHtml } from './icons.ts';
import { CATEGORIES, financeStore, formatMoney, parseMoney, type Bill, type Category, type EntryType, type FlowItem } from './finance-store.ts';

const notify = (message: string, type: 'success' | 'error' = 'success') => window.notifications?.show(message, type);

/** Lê o valor do campo. Se não servir, avisa e devolve o foco a ele. */
function readAmount(input: HTMLInputElement, allowNegative = false): number | null {
  const amount = parseMoney(input.value);
  if (amount !== null && (allowNegative || amount > 0)) return amount;
  notify('Digite um valor válido, como 150 ou 1.234,56', 'error');
  input.focus();
  input.select();
  return null;
}

function money(cents: number, className = ''): HTMLElement {
  return el('span', `money ${className} ${cents < 0 ? 'negative' : ''}`, formatMoney(cents));
}

class FinanceSummary extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, projectStatsSheet, financeSheet];
    this.render();
    financeStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
  }

  private render() {
    const { current, projected, lowest } = financeStore.getFlow();
    const negative = lowest.balance < 0;

    const balance = el('div', 'stat-card');
    const showBalance = () => balance.replaceChildren(
      money(current, 'stat-number'),
      el('div', 'stat-label', icon('wallet', 15), financeStore.hasBalance ? 'Saldo hoje' : 'Informe quanto você tem hoje'),
      button('Editar saldo', () => balance.replaceChildren(this.balanceForm(current, showBalance)), 'btn btn-small', 'pencil')
    );
    showBalance();

    const lowestCard = el('div', 'stat-card',
      money(lowest.balance, 'stat-number'),
      el('div', `stat-label ${negative ? 'negative' : ''}`, icon('trending-down', 15), `Menor saldo, em ${formatDate(lowest.date)}`));
    lowestCard.id = 'lowest';

    this.root.replaceChildren(el('div', 'stats',
      balance,
      el('div', 'stat-card', money(projected, 'stat-number'), el('div', 'stat-label', icon('calendar-clock', 15), 'Saldo em 30 dias')),
      lowestCard));
    this.root.querySelector<HTMLInputElement>('#balance')?.focus();
  }

  private balanceForm(current: number, close: () => void): HTMLFormElement {
    const form = el('form');
    form.innerHTML = `
      <div class="form-group"><label for="balance">Quanto você tem hoje?</label><input id="balance" inputmode="decimal" autocomplete="off"></div>
      <div class="actions"><button type="submit" class="btn btn-small btn-primary">Salvar</button></div>`;
    form.querySelector('.actions')!.append(button('Cancelar', close));
    const input = form.querySelector('input')!;
    input.value = (current / 100).toFixed(2).replace('.', ',');
    onSubmit(form, async () => {
      const amount = readAmount(input, true);
      if (amount !== null) await trySave(() => financeStore.setBalance(amount));
    });
    form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    requestAnimationFrame(() => input.select());
    return form;
  }
}
customElements.define('finance-summary', FinanceSummary);

class QuickEntry extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, financeSheet];
    this.root.innerHTML = `
      <form class="panel quick" autocomplete="off">
        <div class="form-group"><label for="amount">Valor</label><input id="amount" inputmode="decimal" placeholder="0,00"></div>
        <div class="form-group"><label for="description">Descrição</label><input id="description" placeholder="Opcional"></div>
        <fieldset class="types">
          <legend>Tipo</legend>
          <label><input type="radio" name="type" value="saida" checked>Saída</label>
          <label><input type="radio" name="type" value="entrada">Entrada</label>
        </fieldset>
        <div class="form-group"><label for="date">Data</label><input type="date" id="date" max="9999-12-31"></div>
        <button type="submit" class="btn btn-primary">${iconHtml('plus')}Lançar</button>
      </form>`;

    const form = this.root.querySelector('form')!;
    const amount = this.root.querySelector<HTMLInputElement>('#amount')!;
    const description = this.root.querySelector<HTMLInputElement>('#description')!;
    const date = this.root.querySelector<HTMLInputElement>('#date')!;
    const reset = () => {
      form.reset();
      date.value = today();
      amount.focus({ preventScroll: true });
    };

    onSubmit(form, async () => {
      const cents = readAmount(amount);
      if (cents === null) return;
      const type = new FormData(form).get('type') as EntryType;
      const day = date.value || today();
      const saved = await trySave(() => financeStore.addEntry({
        amount: cents,
        type,
        date: day,
        description: description.value.trim() || (type === 'entrada' ? 'Entrada' : 'Saída')
      }));
      if (!saved) return;
      const inFlow = financeStore.getFlow().items.some(i => i.entry?.date === day);
      notify(day < today() ? 'Lançado e já somado no saldo de hoje'
        : inFlow ? 'Lançado no fluxo'
        : 'Lançado. Aparece no fluxo quando faltarem 30 dias');
      reset();
    });
    onDayChange(() => { if (date.value < today()) date.value = today(); });
    reset();
  }
}
customElements.define('quick-entry', QuickEntry);

class FinanceFlow extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, financeSheet];
    this.render();
    financeStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
  }

  private render() {
    const { opening, items } = financeStore.getFlow();
    if (items.length === 0) {
      this.root.innerHTML = '<div class="empty">Nada previsto para os próximos 30 dias. Lance um valor ou cadastre uma conta fixa.</div>';
      return;
    }
    this.root.innerHTML = `
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Tipo</th><th scope="col">Status</th><th scope="col" class="number">Valor</th><th scope="col" class="number">Saldo</th><th></th></tr></thead>
          <tbody><tr><td class="date"></td><th scope="row" colspan="4">Saldo inicial</th><td class="number"></td><td></td></tr></tbody>
        </table>
      </div>`;
    this.root.querySelector('tbody .date')!.textContent = formatDate(today());
    this.root.querySelector('tbody .number')!.append(money(opening));
    this.root.querySelector('tbody')!.append(...items.map(item => this.renderRow(item)));
  }

  private renderRow(item: FlowItem): HTMLTableRowElement {
    const income = item.type === 'entrada';
    const description = el('th', '', item.description);
    description.scope = 'row';
    if (!item.settled && item.dueOn < today()) {
      description.append(el('small', 'negative', `Era para ${formatDate(item.dueOn)}`));
    }

    const actions = el('div', 'actions');
    if (item.settled) {
      actions.append(button('Desfazer', () => trySave(() => financeStore.unsettle(item.entry!)), 'btn btn-small', 'undo-2'));
    } else {
      actions.append(button(income ? 'Marcar recebido' : 'Marcar pago', () => trySave(() => financeStore.settle(item)), 'btn btn-small', 'check'));
    }
    // O pagamento de uma conta fixa sai por Desfazer, e a conta em si sai pela lista de contas
    if (item.entry && !item.entry.billId) {
      const id = item.entry.id;
      actions.append(deleteButton(() => trySave(() => financeStore.deleteEntry(id))));
    }

    const status = !item.settled ? 'Previsto' : income ? 'Recebido' : 'Pago';
    return el('tr', '',
      el('td', 'date', formatDate(item.date)),
      description,
      el('td', '', income ? 'Entrada' : 'Saída'),
      el('td', '', el('span', `status ${item.settled ? 'done' : ''}`, status)),
      el('td', 'number', el('span', `money ${income ? 'income' : ''}`, `${income ? '+' : '−'} ${formatMoney(item.amount)}`)),
      el('td', 'number', money(item.balance)),
      el('td', '', actions));
  }
}
customElements.define('finance-flow', FinanceFlow);

class FinanceBills extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private formSlot = el('div');
  private list = el('div');

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, financeSheet];
    this.root.append(
      el('div', 'heading', el('h2', '', icon('receipt-text', 20), 'Fixas e dívidas'), button('Adicionar conta', () => this.openForm(), 'btn', 'plus')),
      this.formSlot,
      this.list);
    this.render();
    financeStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
  }

  private render() {
    const bills = financeStore.getBills();
    if (bills.length === 0) {
      this.list.innerHTML = '<div class="empty">Nenhuma conta fixa ou dívida cadastrada.</div>';
      return;
    }
    this.list.innerHTML = `
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Nome</th><th scope="col">Categoria</th><th scope="col">Vencimento</th><th scope="col">Status do mês</th><th scope="col" class="number">Valor</th><th></th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    this.list.querySelector('tbody')!.append(...bills.map(bill => this.renderRow(bill)));
  }

  private renderRow(bill: Bill): HTMLTableRowElement {
    const { month, dueOn, status } = financeStore.billSituation(bill);
    const label = { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado' }[status];
    const style = { pago: 'done', pendente: '', atrasado: 'late' }[status];
    const name = el('th', '', bill.name);
    name.scope = 'row';
    const statusCell = el('td', '', el('span', `status ${style}`, label));
    if (status === 'atrasado') statusCell.append(el('small', 'negative', `desde ${formatDate(dueOn)}`));

    const actions = el('div', 'actions');
    if (status !== 'pago') {
      actions.append(button('Marcar pago', async () => {
        if (await trySave(() => financeStore.payBill(bill, month))) notify('Pago e lançado no fluxo');
      }, 'btn btn-small', 'check'));
    }
    actions.append(
      button('Editar', () => this.openForm(bill), 'btn btn-small', 'pencil'),
      deleteButton(() => trySave(() => financeStore.deleteBill(bill.id))));

    return el('tr', '',
      name,
      el('td', '', el('span', 'status', bill.category)),
      el('td', '', `Dia ${bill.dueDay}`),
      statusCell,
      el('td', 'number', money(bill.amount)),
      el('td', '', actions));
  }

  private openForm(bill?: Bill) {
    const form = el('form', 'panel');
    form.autocomplete = 'off';
    form.innerHTML = `
      <div class="bill-fields">
        <div class="form-group"><label for="name">Nome</label><input id="name" required></div>
        <div class="form-group"><label for="amount">Valor</label><input id="amount" inputmode="decimal" placeholder="0,00" required></div>
        <div class="form-group"><label for="day">Dia de vencimento</label><input type="number" id="day" min="1" max="31" required></div>
        <div class="form-group"><label for="category">Categoria</label><select id="category">${CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></div>
      </div>
      <label class="check" hidden><input type="checkbox" id="paid">Já paguei a deste mês</label>
      <div class="form-actions"><button type="submit" class="btn btn-primary">Salvar</button></div>`;
    const field = <T extends HTMLElement = HTMLInputElement>(id: string) => form.querySelector<T>(`#${id}`)!;
    const close = () => this.formSlot.replaceChildren();
    form.querySelector('.form-actions')!.prepend(button('Cancelar', close, 'btn'));

    const category = field<HTMLSelectElement>('category');
    category.value = bill?.category ?? 'Outros';
    if (bill) {
      field('name').value = bill.name;
      field('amount').value = (bill.amount / 100).toFixed(2).replace('.', ',');
      field('day').value = String(bill.dueDay);
    } else {
      // Sem a pergunta, uma conta já paga entraria como atrasada
      form.querySelector<HTMLElement>('.check')!.hidden = false;
    }

    onSubmit(form, async () => {
      const name = field('name').value.trim();
      if (!name) {
        notify('Digite o nome da conta', 'error');
        field('name').focus();
        return;
      }
      const amount = readAmount(field('amount'));
      if (amount === null) return;
      const data = { name, amount, dueDay: Number(field('day').value), category: category.value as Category };
      if (await trySave(() => bill ? financeStore.updateBill(bill.id, data) : financeStore.addBill(data, field('paid').checked))) close();
    });
    form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    this.formSlot.replaceChildren(form);
    field('name').focus();
  }
}
customElements.define('finance-bills', FinanceBills);
