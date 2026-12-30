import { notifyUndo } from './actions.ts';
import { alarmName } from './alarm-clock.ts';
import { alarmStore } from './alarm-store.ts';
import { commandPaletteSheet, controlsSheet } from './css.ts';
import { formatDate, today } from './dates.ts';
import { el, once, trySave } from './dom.ts';
import { filesStore, type FileNode } from './files.ts';
import { financeStore, formatMoney, parseMoney, type EntryType } from './finance-store.ts';
import { habitsStore, streak } from './habits-store.ts';
import { icon, type IconName } from './icons.ts';
import { MODULES } from './modules.ts';
import { radarStore } from './radar-store.ts';
import { projectsStore } from './store.ts';
import { plain } from './text.ts';

const MAX_RESULTS = 7;

interface Command {
  icon: IconName;
  title: string;
  detail: string;
  run: () => unknown;
}

interface Searchable extends Command {
  /** Textos em que a busca procura, além do título. */
  texts: (string | undefined)[];
}

/** "45 mercado" é uma saída e "+1500 cliente", uma entrada. */
export function parseEntry(text: string): { amount: number; type: EntryType; description: string } | null {
  const [, plus, value, description] = text.match(/^(\+)?\s*(?:R\$\s*)?(\d[\d.,]*)(?:\s+(.*))?$/i) ?? [];
  const amount = value ? parseMoney(value) : null;
  if (!amount) return null;
  const type = plus ? 'entrada' : 'saida';
  return { amount, type, description: description?.trim() || (plus ? 'Entrada' : 'Saída') };
}

/** "Renovar domínio 10/01" vira título e data. Sem o ano, vale a próxima vez que o dia chega. */
export function parseDeadline(text: string, now = today()): { title: string; date: string } | null {
  const [, title, day, month, year] = text.match(/^(.+?)\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/) ?? [];
  if (!title) return null;
  const on = (y: number) => {
    const date = new Date(Date.UTC(y, Number(month) - 1, Number(day)));
    // 31/02 viraria março
    return date.getUTCDate() === Number(day) && date.getUTCMonth() === Number(month) - 1 ? date.toISOString().slice(0, 10) : null;
  };
  if (year) {
    const date = on(Number(year));
    return date ? { title, date } : null;
  }
  const first = Number(now.slice(0, 4));
  // 29/02 pode levar até 8 anos para voltar
  for (let y = first; y <= first + 8; y++) {
    const date = on(y);
    if (date && date >= now) return { title, date };
  }
  return null;
}

class CommandPalette extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private input = el('input');
  private list = el('div', 'list');
  private dialog: HTMLDialogElement;
  private commands: Command[] = [];
  onCancel?: () => void;
  private options: HTMLElement[] = [];
  private selected = 0;
  private items = this.collect();

  constructor() {
    super();
    this.root.adoptedStyleSheets = [controlsSheet, commandPaletteSheet];
    this.input.placeholder = 'Buscar ou criar';
    this.input.spellcheck = false;
    this.input.autocomplete = 'off';
    this.input.setAttribute('aria-label', 'Buscar ou criar');
    this.input.setAttribute('role', 'combobox');
    this.input.setAttribute('aria-expanded', 'true');
    this.input.setAttribute('aria-controls', 'list');
    this.list.id = 'list';
    this.list.setAttribute('role', 'listbox');
    this.dialog = el('dialog', 'floating',
      el('div', 'field', icon('search', 20), this.input, el('kbd', '', 'Esc')),
      this.list,
      el('footer', '', el('span', '', '↑ ↓ escolher'), el('span', '', 'Enter confirmar'), el('span', '', '45 mercado lança uma saída, +45 uma entrada')));
    this.dialog.setAttribute('aria-label', 'Buscar ou criar');
  }

  connectedCallback() {
    this.root.append(this.dialog);
    this.dialog.showModal();
    this.dialog.addEventListener('close', () => { // Esc
      this.remove();
      this.onCancel?.();
    });
    this.dialog.addEventListener('click', event => { if (event.target === this.dialog) this.dialog.close(); });
    // Os atalhos da página de baixo não valem aqui
    this.dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      this.onKey(event);
    });
    this.input.addEventListener('input', () => this.render());
    this.render();
    this.input.focus();
  }

  private onKey(event: KeyboardEvent) {
    if (event.isComposing) return; // O Enter ainda está confirmando um acento
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && this.commands.length > 0) {
      event.preventDefault();
      this.select((this.selected + step + this.commands.length) % this.commands.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) this.options[this.selected]?.click();
    }
  }

  private select(index: number) {
    this.selected = index;
    this.options.forEach((option, position) => option.setAttribute('aria-selected', String(position === index)));
    if (this.options[index]) this.input.setAttribute('aria-activedescendant', this.options[index].id);
    else this.input.removeAttribute('aria-activedescendant');
    this.options[index]?.scrollIntoView({ block: 'nearest' });
  }

  private render() {
    const text = this.input.value.trim();
    const groups: [string, Command[]][] = text
      ? [['Encontrado', this.search(text)], ['Criar', this.create(text)]]
      : [['Ir para', this.modules()]];
    // Um valor no começo quase sempre é um lançamento, então ele vem primeiro
    if (parseEntry(text)) groups.reverse();
    const shown = groups.filter(([, commands]) => commands.length > 0);
    this.commands = shown.flatMap(([, commands]) => commands);
    this.options = this.commands.map((command, index) => {
      const option = el('div', 'option', icon(command.icon, 17), el('strong', '', command.title), el('span', '', command.detail));
      option.id = `option-${index}`;
      option.setAttribute('role', 'option');
      option.addEventListener('click', once(command.run));
      option.addEventListener('pointermove', () => { if (this.selected !== index) this.select(index); });
      return option;
    });
    let start = 0;
    this.list.replaceChildren(...shown.map(([title, commands]) => {
      const group = el('div', '', el('h2', '', title), ...this.options.slice(start, start += commands.length));
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', title);
      return group;
    }));
    this.select(0);
  }

  /** Clica em um link de verdade: é por ele que o Editor sabe que precisa gravar antes de sair. */
  private go(href: string) {
    const link = el('a');
    link.href = href;
    document.body.append(link);
    this.remove();
    link.click();
    link.remove();
  }

  private modules(): Command[] {
    return [
      { page: 'index.html', label: 'Página inicial', icon: 'house' as const },
      { page: 'Editor.html#hoje', label: 'Nota do dia', icon: 'notebook-pen' as const },
      ...MODULES,
      { page: 'Settings.html', label: 'Configurações', icon: 'settings' as const }
    ].map(({ page, label, icon }) => ({ icon, title: label, detail: '', run: () => this.go(page) }));
  }

  private create(text: string): Command[] {
    const commands: Command[] = [];
    const entry = parseEntry(text);
    if (entry) {
      const income = entry.type === 'entrada';
      commands.push({
        icon: 'wallet',
        title: `Lançar ${income ? 'entrada' : 'saída'} de ${formatMoney(entry.amount)}, “${entry.description}”`,
        detail: 'Finanças, hoje',
        run: async () => {
          let id = '';
          if (!await trySave(async () => { id = await financeStore.addEntry({ ...entry, date: today() }); })) return;
          this.done(`${income ? 'Entrada' : 'Saída'} de ${formatMoney(entry.amount)} lançada`, () => financeStore.deleteEntry(id));
        }
      });
    }
    const deadline = parseDeadline(text);
    commands.push(deadline
      ? {
        icon: 'radar',
        title: `Criar prazo “${deadline.title}”`,
        detail: `Radar, ${formatDate(deadline.date)}`,
        run: async () => {
          let id = '';
          if (!await trySave(async () => { id = await radarStore.add({ column: 'vence', ...deadline }); })) return;
          this.done(`Prazo criado para ${formatDate(deadline.date)}`, () => radarStore.remove(id));
        }
      }
      : {
        icon: 'radar',
        title: `Criar prazo “${text}”`,
        detail: 'Radar, escolher a data',
        run: () => this.go(`Radar.html#vence=${encodeURIComponent(text)}`)
      });
    commands.push({
      icon: 'folder-kanban',
      title: `Criar projeto “${text}”`,
      detail: 'Projetos, escolher o prazo',
      run: () => this.go(`Project.html#novo=${encodeURIComponent(text)}`)
    }, {
      icon: 'file-plus',
      title: `Criar nota “${text}”`,
      detail: 'Editor',
      run: async () => {
        let id = '';
        if (await trySave(async () => { id = await filesStore.add('file', filesStore.freeName(undefined, text)); })) this.go(`Editor.html#editar-${id}`);
      }
    });
    return commands;
  }

  private done(message: string, undo: () => Promise<unknown>) {
    this.remove();
    notifyUndo(message, undo);
  }

  /** Tudo o que a busca alcança, lido uma vez ao abrir. */
  private collect(): Searchable[] {
    const files = (nodes: FileNode[]): FileNode[] =>
      nodes.flatMap(node => node.type === 'folder' ? files(node.children ?? []) : [node]);
    const open = (page: string, id: string) => () => this.go(`${page}#item-${id}`);
    const entries = financeStore.getEntries().reverse();
    return [
      ...this.modules().map(command => ({ ...command, detail: 'Abrir', texts: [] })),
      ...projectsStore.getAll().map(({ id, name, description, steps }) => ({
        icon: 'folder-kanban' as const, title: name, detail: 'Projetos',
        texts: [description, ...steps.map(step => step.text)], run: open('Project.html', id)
      })),
      ...files(filesStore.getTree()).map(({ id, name, content }) => ({
        icon: 'file' as const, title: name, detail: 'Editor', texts: [content], run: () => this.go(`Editor.html#arquivo-${id}`)
      })),
      ...radarStore.getAll().map(({ id, title, date, who, nextStep }) => ({
        icon: 'radar' as const, title, detail: date ? `Radar, ${formatDate(date)}` : who ? `Radar, ${who}` : 'Radar',
        texts: [who, nextStep], run: open('Radar.html', id)
      })),
      ...financeStore.getBills().map(({ id, name, amount, dueDay, type, category }) => ({
        icon: 'receipt-text' as const, title: `${name}, ${formatMoney(amount)}`, detail: `Finanças, todo dia ${dueDay}`,
        texts: type === 'saida' ? [category] : [], run: open('Finance.html', id)
      })),
      ...entries.map(({ id, description, amount, date, settled }) => ({
        icon: 'wallet' as const, title: `${description}, ${formatMoney(amount)}`, detail: `Finanças, ${formatDate(settled ?? date)}`,
        texts: [], run: open('Finance.html', id)
      })),
      ...habitsStore.getAll().map(habit => {
        const { id, name, days } = habit;
        const date = today();
        const mark = async () => {
          if (!await trySave(() => habitsStore.setDone(id, date, true))) return;
          const count = streak(habitsStore.getAll().find(habit => habit.id === id)!);
          this.done(`${name}: feito hoje, ${count === 1 ? '1 dia seguido' : `${count} dias seguidos`}`, () => habitsStore.setDone(id, date, false));
        };
        return {
          icon: 'star' as const, title: name, detail: days.has(date) ? 'Constância, feito hoje' : 'Marcar como feito hoje',
          texts: [], run: days.has(date) ? open('Habits.html', id) : mark
        };
      }),
      ...alarmStore.getAll().map(alarm => ({
        icon: 'alarm-clock' as const, title: `${alarmName(alarm)}, ${alarm.time}`, detail: 'Despertador',
        texts: [], run: open('Alarm.html', alarm.id)
      }))
    ];
  }

  /** Quem começa com o texto vem antes de quem só o tem no meio, e o título vale mais que o conteúdo. */
  private search(text: string): Command[] {
    // Em "45 mercado", o que se procura é "mercado"
    const words = plain(parseEntry(text)?.description ?? text).split(/\s+/);
    const found: { item: Command; score: number }[] = [];
    for (const item of this.items) {
      const title = plain(item.title);
      if (words.every(word => title.includes(word))) {
        found.push({ item, score: title.startsWith(words[0]) ? 0 : 1 });
        continue;
      }
      const content = item.texts.find(content => content && words.every(word => plain(content).includes(word)));
      if (content) found.push({ item: { ...item, detail: `${item.detail}, “${excerpt(content, words[0])}”` }, score: 2 });
    }
    return found.sort((a, b) => a.score - b.score).slice(0, MAX_RESULTS).map(({ item }) => item);
  }
}
customElements.define('command-palette', CommandPalette);

/** A linha em que a palavra está, cortada em volta dela. */
function excerpt(content: string, word: string): string {
  const line = content.split('\n').find(line => plain(line).includes(word))?.trim() ?? '';
  if (line.length <= 40) return line;
  const start = Math.max(0, plain(line).indexOf(word) - 14);
  return `${start > 0 ? '…' : ''}${line.slice(start, start + 38).trim()}…`;
}

/** `onCancel` só é chamado quando a pessoa sai sem escolher nada. */
export function showPalette(onCancel?: () => void) {
  if (document.querySelector('command-palette')) return;
  const palette = new CommandPalette();
  palette.onCancel = onCancel;
  document.body.append(palette);
}
