import '@fontsource/crimson-pro/latin-300.css';
import '@fontsource/crimson-pro/latin-300-italic.css';
import { controlsSheet, devotionalSheet } from './css.ts';
import { onDayChange, today } from './dates.ts';
import { button, el, onSubmit, openDialog, trySave } from './dom.ts';
import { GospelAtHome } from './gospel-at-home.ts';
import { markReadingDay, readingHabit, unmarkReadingDay } from './reading-habit.ts';
import { ReadingNote } from './reading-note.ts';
import { AT_HOME, currentPlan, loadPlaces, PLANS, readProgress, saveProgress, type Place, type Plan } from './reading-plans.ts';
import { readingText } from './reading-text.ts';
import { settingsStore } from './settings-store.ts';

class DevotionalPage extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private plan!: Plan;
  private places: Place[] = [];
  /** A leitura na tela, que pode não ser a de hoje. */
  private index = 0;
  private note?: ReadingNote;

  async connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, devotionalSheet];
    await this.open(currentPlan());
    // Quem está escrevendo à meia-noite continua na mesma leitura
    onDayChange(() => { if (!this.root.querySelector('gospel-at-home') && this.root.activeElement !== this.note?.field) this.showToday(); });
  }

  private async open(plan: Plan) {
    this.places = await loadPlaces(plan);
    this.plan = plan;
    this.showToday();
  }

  private showToday() {
    this.show(readProgress(this.plan, this.places.length).index);
  }

  private show(index: number) {
    void this.note?.save();
    this.index = index;
    this.note = new ReadingNote(this.plan, this.places[index]);
    this.render();
  }

  private async turnTo(index: number) {
    if (this.note && !await this.note.save()) return;
    this.show(index);
    window.scrollTo({ top: 0 });
  }

  private render() {
    const article = el('article', 'panel',
      ...readingText(this.plan, this.places[this.index]),
      this.pager(),
      el('p', 'credit', this.plan.credit));
    this.root.replaceChildren(
      el('div', 'toolbar', button('Evangelho no Lar', () => this.gather(), 'btn'), button('Trocar leitura', () => this.choose(), 'btn')),
      el('div', 'grid', article, el('aside', '', this.notes(), this.progress())));
  }

  /** O roteiro semanal ocupa a página até a pessoa sair dele. */
  private async gather() {
    if (this.note && !await this.note.save()) return;
    const guide = new GospelAtHome(await loadPlaces(AT_HOME));
    guide.addEventListener('close', () => this.showToday());
    this.root.replaceChildren(guide);
  }

  private pager(): HTMLElement {
    const previous = button('Anterior', () => this.turnTo(this.index - 1));
    const next = button('Próxima', () => this.turnTo(this.index + 1));
    previous.disabled = this.index === 0;
    next.disabled = this.index === this.places.length - 1;
    return el('nav', 'pager', previous, next);
  }

  private notes(): HTMLElement {
    const { index, done } = readProgress(this.plan, this.places.length);
    const finished = done && index === this.index;
    const save = async (isDone: boolean) => {
      if (this.note && !await this.note.save()) return;
      const saved = await trySave(async () => {
        await saveProgress(this.plan, this.index, isDone);
        await (isDone ? markReadingDay() : unmarkReadingDay());
      });
      if (saved) this.render();
    };
    const actions = finished
      ? el('div', 'done', el('span', '', 'Leitura de hoje concluída'), button('Desfazer', () => save(false)))
      // Reler uma antiga não muda onde a pessoa está, a não ser que ela peça
      : this.index < index ? button('Continuar daqui', () => save(false), 'btn')
      : button('Concluir leitura', () => save(true), 'btn btn-primary', 'check');
    const section = el('section', 'panel notes',
      el('h2', '', 'Minhas anotações'),
      el('p', '', 'O que esta leitura diz para o meu dia?'),
      this.note!.field,
      this.note!.status,
      actions);
    const habit = readingHabit();
    if (finished && habit?.days.has(today())) {
      const link = el('a', '', 'Constância');
      link.href = `Habits.html#item-${habit.id}`;
      section.append(el('p', 'status', 'O dia ganhou uma estrela na ', link, '.'));
    }
    if (finished && index === this.places.length - 1) section.append(el('p', '', 'Você terminou esta leitura. Amanhã ela recomeça do início, ou escolha outra em Trocar leitura.'));
    return section;
  }

  private progress(): HTMLElement {
    const current = readProgress(this.plan, this.places.length);
    const total = this.places.length;
    const read = current.index + (current.done ? 1 : 0);
    const fill = el('div');
    fill.style.width = `${(read / total) * 100}%`;
    const bar = el('div', 'bar', fill);
    bar.setAttribute('aria-hidden', 'true');
    const section = el('section', 'panel', el('h2', '', this.plan.name), bar, el('p', '', `Leitura ${this.index + 1} de ${total}`));
    if (current.index !== this.index) section.append(button('Voltar para a de hoje', () => this.turnTo(current.index)));
    return section;
  }

  /** Escolhe o livro e o capítulo por onde começar. Cada livro lembra onde a pessoa parou. */
  private async choose() {
    if (this.note && !await this.note.save()) return;
    const form = el('form');
    const chapter = el('select');
    chapter.id = 'chapter';
    let places = this.places;
    const fill = async (plan: Plan) => {
      const loaded = await loadPlaces(plan);
      if (selected() !== plan) return; // A pessoa já escolheu outro
      places = loaded;
      const { index } = readProgress(plan, places.length);
      chapter.replaceChildren(
        new Option(settingsStore.getReading(plan.id) ? 'De onde parei' : 'Do início', String(index)),
        ...places.flatMap((place, position) => {
          // Nos Evangelhos cada leitura já é um capítulo
          const label = place.ref ? place.first && place.chapter : place.title;
          return label ? [new Option(label, String(position))] : [];
        }));
    };
    const radios = PLANS.map(plan => {
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'plan';
      radio.value = plan.id;
      radio.checked = plan === this.plan;
      radio.addEventListener('change', () => void fill(plan));
      return radio;
    });
    const selected = () => PLANS.find(plan => plan.id === radios.find(radio => radio.checked)!.value)!;
    await fill(this.plan);
    const label = el('label', '', 'Começar em');
    label.htmlFor = chapter.id;
    const submit = el('button', 'btn btn-primary', 'Ler');
    form.append(
      el('div', 'plans', ...PLANS.map((plan, index) => el('label', 'plan', radios[index], el('span', '', plan.name, el('small', '', plan.description))))),
      el('div', 'form-group', label, chapter),
      el('div', 'form-actions', button('Cancelar', () => dialog.close(), 'btn'), submit));
    const dialog = openDialog(this.root, 'Trocar leitura', form);
    onSubmit(form, async () => {
      const plan = selected();
      const index = Number(chapter.value);
      const saved = await trySave(async () => {
        // "De onde parei" mantém a leitura já concluída hoje
        if (index !== readProgress(plan, places.length).index) await saveProgress(plan, index, false);
        await settingsStore.setReadingPlan(plan.id);
      });
      if (!saved) return;
      dialog.close();
      await this.open(plan);
      window.scrollTo({ top: 0 });
    });
  }
}
customElements.define('devotional-page', DevotionalPage);
