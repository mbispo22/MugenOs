import { finishRadarItem, registerContact } from './actions.ts';
import { controlsSheet, radarSheet } from './css.ts';
import { daysBetween, formatDate, onDayChange, plural, today } from './dates.ts';
import { button, el, onHash, onSubmit, revealFromHash, trySave } from './dom.ts';
import { icon, type IconName } from './icons.ts';
import { radarStore, type RadarColumn, type RadarItem } from './radar-store.ts';

interface Field {
  name: 'title' | 'date' | 'repeats' | 'who' | 'since' | 'lastContact' | 'nextStep';
  label: string;
  type: 'text' | 'date' | 'select';
  options?: [value: string, label: string][];
  required?: boolean;
  /** Datas que já aconteceram: não aceitam o futuro. */
  past?: boolean;
  initial?: () => string;
}

interface Column {
  title: string;
  icon: IconName;
  description: string;
  empty: string;
  fields: Field[];
  /** Linhas do item e a cor de destaque. */
  describe(item: RadarItem): { tone: '' | 'warning' | 'danger'; lines: HTMLElement[] };
}

const TITLE: Field = { name: 'title', label: 'Título', type: 'text', required: true };

function deadline(date: string): string {
  const days = daysBetween(today(), date);
  if (days === 0) return 'vence hoje';
  if (days < 0) return `venceu há ${plural(-days)}`;
  return `${days === 1 ? 'falta' : 'faltam'} ${plural(days)}`;
}

const COLUMNS: Record<RadarColumn, Column> = {
  vence: {
    title: 'Vence',
    icon: 'calendar-clock',
    description: 'Prazos externos com data.',
    empty: 'Nenhum prazo.',
    fields: [
      TITLE,
      { name: 'date', label: 'Data', type: 'date', required: true },
      { name: 'repeats', label: 'Repetir', type: 'select', options: [['', 'Não repete'], ['mes', 'Todo mês'], ['ano', 'Todo ano']] }
    ],
    describe(item) {
      const days = daysBetween(today(), item.date!);
      return {
        tone: days <= 2 ? 'danger' : days <= 7 ? 'warning' : '',
        lines: [
          el('div', 'highlight', deadline(item.date!)),
          el('div', 'date', `${formatDate(item.date!)}${item.repeats ? `, todo ${item.repeats === 'mes' ? 'mês' : 'ano'}` : ''}`)
        ]
      };
    }
  },
  espera: {
    title: 'Espera',
    icon: 'hourglass',
    description: 'O que depende de outra pessoa.',
    empty: 'Ninguém te devendo resposta.',
    fields: [
      TITLE,
      { name: 'who', label: 'Quem', type: 'text', required: true },
      { name: 'since', label: 'Esperando desde', type: 'date', required: true, past: true, initial: today },
      { name: 'lastContact', label: 'Último contato (opcional)', type: 'date', past: true }
    ],
    describe(item) {
      const days = daysBetween(item.since!, today());
      return {
        tone: '',
        lines: [
          el('div', 'highlight', days === 0 ? 'esperando desde hoje' : `esperando há ${plural(days)}`),
          el('div', '', item.who!),
          el('div', 'date', `Desde ${formatDate(item.since!)}`),
          el('div', 'date', item.lastContact ? `Último contato ${formatDate(item.lastContact)}` : 'Sem contato registrado')
        ]
      };
    }
  },
  decidi: {
    title: 'Decidi e não executei',
    icon: 'git-fork',
    description: 'Decisão tomada, falta fazer.',
    empty: 'Nenhuma decisão parada.',
    fields: [TITLE, { name: 'nextStep', label: 'Próximo passo', type: 'text' }],
    describe(item) {
      return item.nextStep
        ? { tone: '', lines: [el('div', '', item.nextStep)] }
        : { tone: 'danger', lines: [el('div', 'highlight', 'Falta o próximo passo')] };
    }
  }
};

class RadarColumnElement extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private name = this.getAttribute('name') as RadarColumn;
  private column = COLUMNS[this.name];
  private formSlot = el('div');
  private list = el('div', 'list');

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, radarSheet];
    const add = button('Adicionar', () => this.openForm(), 'btn btn-small', 'plus');
    add.setAttribute('aria-label', `Adicionar em ${this.column.title}`);
    this.root.append(
      el('div', 'heading', el('h2', '', icon(this.column.icon, 18), this.column.title), add),
      el('p', 'description', this.column.description),
      this.formSlot,
      this.list);
    this.render();
    radarStore.addEventListener('change', () => this.render());
    onDayChange(() => this.render());
    revealFromHash(this.root);
    // O Ctrl+K manda para Radar.html#vence=<título> quando falta escolher a data
    onHash(new RegExp(`^#${this.name}=(.*)$`), title => this.openForm(undefined, title));
  }

  private render() {
    const items = radarStore.getColumn(this.name);
    this.list.replaceChildren(...items.length > 0
      ? items.map(item => this.renderItem(item))
      : [el('div', 'empty', this.column.empty)]);
  }

  private renderItem(item: RadarItem): HTMLElement {
    const { tone, lines } = this.column.describe(item);
    const card = el('article', `panel card ${tone}`,
      el('h3', '', item.title),
      ...lines,
      el('div', 'actions',
        button('Concluir', () => finishRadarItem(item), 'btn btn-small', 'check'),
        ...(this.name === 'espera' ? [button('Cobrei', () => registerContact(item), 'btn btn-small', 'bell')] : []),
        button('Editar', () => this.openForm(item), 'btn btn-small', 'pencil')));
    card.dataset.id = item.id;
    return card;
  }

  private openForm(item?: RadarItem, title = '') {
    const form = el('form', 'panel');
    form.autocomplete = 'off';
    const inputs = this.column.fields.map(field => {
      const input = field.options ? el('select', '', ...field.options.map(([value, text]) => new Option(text, value))) : el('input');
      input.id = field.name;
      input.required = !!field.required;
      if (input instanceof HTMLInputElement) input.type = field.type;
      if (input instanceof HTMLInputElement && field.type === 'date') input.max = field.past ? today() : '9999-12-31';
      input.value = item ? item[field.name] ?? '' : field.initial?.() ?? '';
      const label = el('label', '', field.label);
      label.htmlFor = field.name;
      form.append(el('div', 'form-group', label, input));
      return input;
    });

    const close = () => this.formSlot.replaceChildren();
    const save = el('button', 'btn btn-primary', 'Salvar');
    save.type = 'submit';
    form.append(el('div', 'form-actions', button('Cancelar', close, 'btn'), save));

    onSubmit(form, async () => {
      const blank = inputs.find(input => input.required && !input.value.trim());
      if (blank) {
        window.notifications?.show('Preencha os campos obrigatórios', 'error');
        blank.focus();
        return;
      }
      // Um campo vazio fica sem valor
      const values = Object.fromEntries(inputs.map(input => [input.id, input.value.trim() || undefined]));
      const data = { ...values, column: this.name } as Omit<RadarItem, 'id'>;
      if (data.repeats) data.repeatDay = item?.date === data.date && item?.repeatDay || Number(data.date!.slice(8));
      if (await trySave(() => item ? radarStore.update({ ...data, id: item.id }) : radarStore.add(data))) close();
    });
    form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    this.formSlot.replaceChildren(form);
    if (title) inputs[0].value = title;
    inputs[title ? 1 : 0].focus();
  }
}
customElements.define('radar-column', RadarColumnElement);
