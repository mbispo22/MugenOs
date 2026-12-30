import { controlsSheet, financeSheet } from './css.ts';
import { formatDate, onDayChange, today } from './dates.ts';
import { button, deleteButton, el, onSubmit, revealFromHash, trySave } from './dom.ts';
import { icon, iconHtml } from './icons.ts';
import { CATEGORIES, financeStore, formatMoney, parseMoney, type Bill, type Category, type Entry, type EntryType, type FlowItem } from './finance-store.ts';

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
    this.root.adoptedStyleSheets = [controlsSheet, financeSheet];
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

    this.root.replaceChildren(el('div', 'panel stats',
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
    revealFromHash(this.root);
  }

  private render() {
    const { opening, items } = financeStore.getFlow();
    if (items.length === 0) {
      this.root.innerHTML = '<div class="empty">Nada previsto para os próximos 30 dias. Lance um valor ou cadastre uma conta fixa.</div>';
      return;
    }
    this.root.innerHTML = `
      <div class="panel scroll">
        <table>
          <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Tipo</th><th scope="col">Status</th><th scope="col" class="number">Valor</th><th scope="col" class="number">Saldo</th><th></th></tr></thead>
          <tbody><tr><td class="date"></td><th scope="row" colspan="4">Saldo inicial</th><td class="number"></td><td></td></tr></tbody>
        </table>
      </div>`;
    this.root.querySelector('tbody .date')!.textContent = formatDate(today());
    this.root.querySelector('tbody .number')!.append(money(opening));
    this.root.querySelector('tbody')!.append(...items.map(item => this.renderRow(item)));
  }

  static actions(item: Pick<FlowItem, 'entry' | 'type' | 'settled'>, settle: () => unknown): HTMLElement {
    const { entry } = item;
    const actions = el('div', 'actions');
    if (item.settled) {
      actions.append(button('Desfazer', () => trySave(() => financeStore.unsettle(entry!)), 'btn btn-small', 'undo-2'));
    } else {
      actions.append(button(item.type === 'entrada' ? 'Marcar recebido' : 'Marcar pago', settle, 'btn btn-small', 'check'));
    }
    // O pagamento de uma conta fixa sai por Desfazer, e a conta em si sai pela lista de contas
    if (entry && !entry.billId) actions.append(deleteButton(() => trySave(() => financeStore.deleteEntry(entry.id))));
    return actions;
  }

  private renderRow(item: FlowItem): HTMLTableRowElement {
    const income = item.type === 'entrada';
    const description = el('th', '', item.description);
    description.scope = 'row';
    if (!item.settled && item.dueOn < today()) {
      description.append(el('small', 'negative', `Era para ${formatDate(item.dueOn)}`));
    }

    const status = !item.settled ? 'Previsto' : income ? 'Recebido' : 'Pago';
    const row = el('tr', '',
      el('td', 'date', formatDate(item.date)),
      description,
      el('td', '', income ? 'Entrada' : 'Saída'),
      el('td', '', el('span', `tag ${item.settled ? 'done' : ''}`, status)),
      el('td', 'number', el('span', `money ${income ? 'income' : ''}`, `${income ? '+' : '−'} ${formatMoney(item.amount)}`)),
      el('td', 'number', money(item.balance)),
      el('td', '', FinanceFlow.actions(item, () => trySave(() => financeStore.settle(item)))));
    if (item.entry) row.dataset.id = item.entry.id;
    return row;
  }
}
customElements.define('finance-flow', FinanceFlow);

/** O que já saiu do fluxo, para achar e corrigir um lançamento errado. Fica recolhido e sem totais. */
class FinancePast extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private details = el('details');
  private summary = el('summary');
  private body = el('div', 'panel scroll');

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, financeSheet];
    this.details.append(this.summary, this.body);
    this.root.append(this.details);
    this.render();
    this.details.addEventListener('toggle', () => this.renderRows());
    financeStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
    // As linhas só existem com a lista aberta, então ela abre antes de procurar
    revealFromHash(this.root, id => {
      if (!financeStore.getPast().some(entry => entry.id === id)) return;
      this.details.open = true;
      this.renderRows();
    });
  }

  private render() {
    const total = financeStore.getPast().length;
    this.details.hidden = total === 0;
    this.summary.replaceChildren(icon('history', 15), `Lançamentos anteriores, ${total}`);
    this.renderRows();
  }

  private renderRows() {
    if (!this.details.open) {
      this.body.replaceChildren();
      return;
    }
    this.body.innerHTML = `
      <table>
        <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Tipo</th><th scope="col" class="number">Valor</th><th></th></tr></thead>
        <tbody></tbody>
      </table>`;
    this.body.querySelector('tbody')!.append(...financeStore.getPast().map(entry => this.renderRow(entry)));
  }

  private renderRow(entry: Entry): HTMLTableRowElement {
    const income = entry.type === 'entrada';
    const description = el('th', '', entry.description);
    description.scope = 'row';
    const row = el('tr', '',
      el('td', 'date', formatDate(entry.settled!)),
      description,
      el('td', '', income ? 'Entrada' : 'Saída'),
      el('td', 'number', el('span', `money ${income ? 'income' : ''}`, `${income ? '+' : '−'} ${formatMoney(entry.amount)}`)),
      el('td', '', FinanceFlow.actions({ entry, type: entry.type, settled: true }, () => {})));
    row.dataset.id = entry.id;
    return row;
  }
}
customElements.define('finance-past', FinancePast);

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
    revealFromHash(this.root);
  }

  private render() {
    const bills = financeStore.getBills();
    if (bills.length === 0) {
      this.list.innerHTML = '<div class="empty">Nada cadastrado. Entram aqui as contas, as dívidas e as entradas que se repetem todo mês, como o salário.</div>';
      return;
    }
    this.list.innerHTML = `
      <div class="panel scroll">
        <table>
          <thead><tr><th scope="col">Nome</th><th scope="col">Categoria</th><th scope="col">Dia</th><th scope="col">Status do mês</th><th scope="col" class="number">Valor</th><th></th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    this.list.querySelector('tbody')!.append(...bills.map(bill => this.renderRow(bill)));
  }

  private renderRow(bill: Bill): HTMLTableRowElement {
    const { month, dueOn, status } = financeStore.billSituation(bill);
    const income = bill.type === 'entrada';
    const label = { pago: income ? 'Recebido' : 'Pago', pendente: 'Pendente', atrasado: 'Atrasado', quitado: income ? 'Encerrado' : 'Quitado' }[status];
    const style = { pago: 'done', pendente: '', atrasado: 'late', quitado: '' }[status];
    const name = el('th', '', bill.name);
    name.scope = 'row';
    const left = financeStore.installmentsLeft(bill);
    if (left) name.append(el('small', '', `${left === 1 ? 'Falta 1 parcela' : `Faltam ${left} parcelas`}, até ${formatDate(bill.until!)}`));
    const statusCell = el('td', '', el('span', `tag ${style}`, label));
    if (status === 'atrasado') statusCell.append(el('small', 'negative', `desde ${formatDate(dueOn)}`));

    const actions = el('div', 'actions');
    if (status === 'pendente' || status === 'atrasado') {
      actions.append(button(income ? 'Marcar recebido' : 'Marcar pago', async () => {
        if (await trySave(() => financeStore.payBill(bill, month))) notify(`${income ? 'Recebido' : 'Pago'} e lançado no fluxo`);
      }, 'btn btn-small', 'check'));
    }
    if (status !== 'quitado') actions.append(button('Editar', () => this.openForm(bill), 'btn btn-small', 'pencil'));
    actions.append(deleteButton(() => trySave(() => financeStore.deleteBill(bill.id))));

    const row = el('tr', '',
      name,
      el('td', '', el('span', 'tag', income ? 'Entrada' : bill.category)),
      el('td', '', `Dia ${bill.dueDay}`),
      statusCell,
      el('td', 'number', el('span', `money ${income ? 'income' : ''}`, `${income ? '+ ' : ''}${formatMoney(bill.amount)}`)),
      el('td', '', actions));
    row.dataset.id = bill.id;
    return row;
  }

  private openForm(bill?: Bill) {
    const form = el('form', 'panel');
    form.autocomplete = 'off';
    form.innerHTML = `
      <fieldset class="types bill-types">
        <legend>Tipo</legend>
        <label><input type="radio" name="type" value="saida">Saída</label>
        <label><input type="radio" name="type" value="entrada">Entrada</label>
      </fieldset>
      <div class="bill-fields">
        <div class="form-group"><label for="name">Nome</label><input id="name" required></div>
        <div class="form-group"><label for="amount">Valor</label><input id="amount" inputmode="decimal" placeholder="0,00" required></div>
        <div class="form-group"><label for="day">Dia de vencimento</label><input type="number" id="day" min="1" max="31" required></div>
        <div class="form-group"><label for="installments">Parcelas que faltam</label><input type="number" id="installments" min="1" max="600" placeholder="Todo mês"></div>
        <div class="form-group"><label for="category">Categoria</label><select id="category">${CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></div>
      </div>
      <label class="check" hidden><input type="checkbox" id="paid"><span></span></label>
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
      field('installments').value = String(financeStore.installmentsLeft(bill) ?? '');
    } else {
      // Sem a pergunta, uma conta já paga entraria como atrasada
      form.querySelector<HTMLElement>('.check')!.hidden = false;
    }

    const readType = () => new FormData(form).get('type') as EntryType;
    const showType = () => {
      const income = readType() === 'entrada';
      form.querySelector('label[for=day]')!.textContent = income ? 'Dia em que recebe' : 'Dia de vencimento';
      form.querySelector('.check span')!.textContent = income ? 'Já recebi a deste mês' : 'Já paguei a deste mês';
      category.closest<HTMLElement>('.form-group')!.hidden = income;
    };
    form.querySelector<HTMLInputElement>(`[name=type][value=${bill?.type ?? 'saida'}]`)!.checked = true;
    form.querySelector('.types')!.addEventListener('change', showType);
    showType();

    onSubmit(form, async () => {
      const name = field('name').value.trim();
      if (!name) {
        notify('Digite o nome da conta', 'error');
        field('name').focus();
        return;
      }
      const amount = readAmount(field('amount'));
      if (amount === null) return;
      const data = {
        name, amount, dueDay: Number(field('day').value), type: readType(), category: category.value as Category,
        installments: Number(field('installments').value) || undefined
      };
      if (await trySave(() => bill ? financeStore.updateBill(bill, data) : financeStore.addBill(data, field('paid').checked))) close();
    });
    form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    this.formSlot.replaceChildren(form);
    field('name').focus();
  }
}
customElements.define('finance-bills', FinanceBills);
