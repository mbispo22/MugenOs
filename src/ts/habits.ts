import { controlsSheet, habitsSheet } from './css.ts';
import { addDays, daysBetween, longDate, onDayChange, today } from './dates.ts';
import { button, deleteButton, el, onHash, onSubmit, openDialog, revealFromHash, trySave } from './dom.ts';
import { habitsStore, streak, type Habit } from './habits-store.ts';

const SVG = 'http://www.w3.org/2000/svg';
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
/** Cada semana é uma coluna, de domingo a sábado. */
const COLUMN = 20;
const ROW = 16;
/** Altura dos nomes dos meses. */
const TOP = 18;

function draw(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

/** De 0 a 1, sempre o mesmo para o mesmo dia: cada estrela tem o seu tamanho e o seu brilho. */
function chance(seed: string): number {
  let hash = 7;
  for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return hash / 9973;
}

class HabitsPage extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private year = today().slice(0, 4);
  /** Dia que acabou de ser marcado, para a estrela dele nascer na tela. */
  private born = '';

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, habitsSheet];
    this.render();
    habitsStore.addEventListener('change', () => this.render());
    onDayChange(() => {
      this.year = today().slice(0, 4);
      this.render();
    });
    revealFromHash(this.root);
    onHash(/^#novo$/, () => this.openForm());
  }

  private render() {
    const focused = this.root.activeElement?.id;
    const habits = habitsStore.getAll();
    const current = Number(today().slice(0, 4));
    const first = Math.min(current, ...habits.flatMap(habit => [...habit.days].map(day => Number(day.slice(0, 4)))));
    const years = Array.from({ length: current - first + 1 }, (_, index) => String(first + index));
    const choices = el('div', 'actions years', ...years.map(year => {
      const choice = button(year, () => {
        this.year = year;
        this.render();
      });
      choice.id = `year-${year}`;
      choice.setAttribute('aria-pressed', String(year === this.year));
      return choice;
    }));
    this.root.replaceChildren(
      ...(years.length > 1 ? [choices] : []),
      ...(habits.length > 0
        ? habits.map(habit => this.renderHabit(habit))
        : [el('div', 'empty', 'Nenhum hábito ainda. Clique em Novo hábito para acender a primeira estrela.')]));
    this.born = '';
    if (focused) this.root.getElementById(focused)?.focus();
  }

  private renderHabit(habit: Habit): HTMLElement {
    const { id, name, days } = habit;
    const done = days.has(today());
    const mark = button(done ? 'Feito' : 'Feito hoje', () => this.setDone(habit, today(), !done),
      `btn btn-small ${done ? '' : 'btn-primary'}`, 'check');
    mark.id = `mark-${id}`;
    if (done) mark.title = 'Desmarcar hoje';
    const inYear = [...days].filter(day => day.startsWith(this.year)).length;
    const running = streak(habit);
    const reading = el('p');
    reading.setAttribute('role', 'status');
    const card = el('section', 'panel',
      el('div', 'top',
        el('div', 'name', el('h2', '', name), reading),
        el('div', 'numbers',
          number(running, running === 1 ? 'dia seguido' : 'dias seguidos'),
          number(inYear, `${inYear === 1 ? 'dia' : 'dias'} em ${this.year}`)),
        el('div', 'actions', button('Editar', () => this.openForm(habit), 'btn btn-small btn-quiet', 'pencil'), mark)),
      this.renderSky(habit, reading));
    card.dataset.id = id;
    return card;
  }

  /**
   * O ano inteiro. Uma linha liga os dias cumpridos em seguida, e um clique acerta um dia que já passou.
   * `reading` mostra a data do dia escolhido.
   */
  private renderSky(habit: Habit, reading: HTMLElement): HTMLElement {
    const first = `${this.year}-01-01`;
    const total = daysBetween(first, `${Number(this.year) + 1}-01-01`);
    const offset = new Date(`${first}T12:00`).getDay();
    const last = Math.min(total - 1, daysBetween(first, today()));
    const place = (index: number) => ({
      x: Math.floor((index + offset) / 7) * COLUMN + COLUMN / 2,
      y: (index + offset) % 7 * ROW + ROW / 2 + TOP
    });
    const width = Math.ceil((total + offset) / 7) * COLUMN;

    const sky = draw('svg', { viewBox: `0 0 ${width} ${7 * ROW + TOP}`, tabindex: 0, role: 'group', id: `sky-${habit.id}` }) as SVGSVGElement;
    sky.setAttribute('aria-label', `${habit.name} em ${this.year}. As setas escolhem o dia, e o Enter marca ou desmarca.`);
    MONTHS.forEach((month, index) => {
      const start = place(daysBetween(first, `${this.year}-${String(index + 1).padStart(2, '0')}-01`));
      const label = draw('text', { x: start.x + (index > 0 ? COLUMN * 0.6 : -4), y: 8 });
      label.textContent = month;
      sky.append(label);
    });

    const dates = Array.from({ length: total }, (_, index) => addDays(first, index));
    const isDone = (index: number) => index >= 0 && habit.days.has(dates[index]);
    dates.forEach((_, index) => {
      if (!isDone(index) || !isDone(index - 1) || (index + offset) % 7 === 0) return;
      const from = place(index - 1);
      const to = place(index);
      sky.append(draw('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y }));
    });
    dates.forEach((date, index) => {
      const { x, y } = place(index);
      if (isDone(index)) {
        const size = chance(habit.id + date);
        const star = draw('g', { class: this.born === habit.id + date ? 'star born' : 'star' });
        star.append(draw('circle', { cx: x, cy: y, r: 7, class: 'glow' }), draw('circle', { cx: x, cy: y, r: 2.3 + size * 1.3, opacity: 0.78 + size * 0.22 }));
        sky.append(star);
      } else {
        sky.append(draw('circle', { cx: x, cy: y, r: 1.4, class: index > last ? 'future' : 'missed' }));
      }
    });
    if (dates[last] === today()) sky.append(draw('circle', { cx: place(last).x, cy: place(last).y, r: 8, class: 'ring today' }));

    // Dia apontado pelo mouse ou escolhido pelas setas
    const ring = draw('circle', { r: 8, class: 'ring' });
    let chosen = -1;
    const choose = (index: number) => {
      chosen = index >= 0 && index <= last ? index : -1;
      if (chosen < 0) {
        ring.remove();
        reading.textContent = '';
        return;
      }
      ring.setAttribute('cx', String(place(chosen).x));
      ring.setAttribute('cy', String(place(chosen).y));
      sky.append(ring);
      reading.textContent = `${longDate(dates[chosen])}${isDone(chosen) ? ', feito' : ''}`;
    };
    const toggle = () => {
      if (chosen >= 0) void this.setDone(habit, dates[chosen], !isDone(chosen));
    };
    sky.addEventListener('pointermove', event => {
      const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(sky.getScreenCTM()!.inverse());
      const row = Math.floor((y - TOP) / ROW);
      choose(row < 0 || row > 6 ? -1 : Math.floor(x / COLUMN) * 7 + row - offset);
    });
    sky.addEventListener('pointerleave', () => choose(-1));
    sky.addEventListener('click', toggle);
    sky.addEventListener('blur', () => choose(-1));
    sky.addEventListener('keydown', event => {
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
      if (step) choose(chosen < 0 ? last : Math.min(last, Math.max(0, chosen + step)));
      else if (event.key === 'Enter' || event.key === ' ') toggle();
      else return;
      event.preventDefault();
    });
    return el('div', 'sky', sky);
  }

  private async setDone(habit: Habit, date: string, done: boolean) {
    if (done) this.born = habit.id + date;
    if (!await trySave(() => habitsStore.setDone(habit.id, date, done))) this.born = '';
  }

  /** A mesma janela cria, muda o nome e apaga. */
  private openForm(habit?: Habit) {
    const name = el('input');
    name.id = 'name';
    name.required = true;
    name.value = habit?.name ?? '';
    name.placeholder = 'Ler, treinar, estudar';
    const label = el('label', '', 'Nome');
    label.htmlFor = 'name';
    const save = el('button', 'btn btn-primary', habit ? 'Salvar' : 'Criar hábito');
    save.type = 'submit';
    const form = el('form', '', el('div', 'form-group', label, name), el('div', 'form-actions',
      ...(habit ? [deleteButton(async () => { if (await trySave(() => habitsStore.delete(habit.id))) dialog.close(); })] : []),
      button('Cancelar', () => dialog.close(), 'btn'), save));
    form.autocomplete = 'off';
    const dialog = openDialog(this.root, habit ? 'Editar hábito' : 'Novo hábito', form);
    name.select();
    onSubmit(form, async () => {
      name.value = name.value.trim();
      if (!form.reportValidity()) return;
      if (await trySave(() => habit ? habitsStore.rename(habit.id, name.value) : habitsStore.add(name.value))) dialog.close();
    });
  }
}
customElements.define('habits-page', HabitsPage);

function number(value: number, label: string): HTMLElement {
  return el('span', '', el('b', '', String(value)), label);
}
