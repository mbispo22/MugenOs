// Evangelho no Lar: o roteiro da semana, um passo por vez, sozinho ou em família.
// A ordem segue o roteiro da Federação Espírita do Estado de São Paulo.

import { controlsSheet, devotionalSheet } from './css.ts';
import { button, el, trySave } from './dom.ts';
import { icon } from './icons.ts';
import { markReadingDay } from './reading-habit.ts';
import { ReadingNote } from './reading-note.ts';
import { AT_HOME, readProgress, saveProgress, type Place } from './reading-plans.ts';
import { readingText } from './reading-text.ts';

/** Mateus 6:9-13, da Bíblia Livre, como em src/readings/evangelhos.json. */
const LORDS_PRAYER = [
  'Pai nosso, que estás nos céus, santificado seja o teu nome.',
  'Venha o teu Reino. Seja feita tua vontade, assim na terra, como no céu.',
  'O pão nosso de cada dia nos dá hoje.',
  'E perdoa-nos nossas dívidas, assim como nós perdoamos aos nossos devedores.',
  'E não nos induzas à tentação, mas livra-nos do mal. Porque teu é o Reino, o poder, e a glória, para sempre, Amém.'
];

interface Step {
  title: string;
  content: () => HTMLElement[];
}

export class GospelAtHome extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private step = 0;
  private readonly place: Place;
  private readonly index: number;
  private readonly note: ReadingNote;
  private readonly steps: Step[];

  constructor(places: Place[]) {
    super();
    this.index = readProgress(AT_HOME, places.length).index;
    this.place = places[this.index];
    this.note = new ReadingNote(AT_HOME, this.place);
    this.steps = [
      {
        title: 'Prece inicial',
        content: () => [
          el('p', 'guide', 'Faça uma prece simples, com as suas palavras, pedindo a presença de Jesus e dos bons Espíritos. Se preferir, diga o Pai-Nosso devagar.'),
          this.prayer()]
      },
      {
        title: 'Leitura',
        content: () => [el('p', 'guide', 'Leia em voz alta, mesmo se estiver só.'), el('article', '', ...readingText(AT_HOME, this.place))]
      },
      {
        title: 'Comentário',
        content: () => [
          el('p', 'guide', 'Cada um diz, em poucas palavras, o que a leitura trouxe para a própria vida. Sem críticas e sem discussão.'),
          this.note.field,
          this.note.status]
      },
      {
        title: 'Vibrações',
        content: () => [
          el('p', 'guide', 'Envie pensamentos de paz e de amor para a família, para quem sofre e para toda a humanidade.'),
          el('p', 'guide', 'Depois, fique um minuto em silêncio e peça força e coragem para o que você está vivendo.')]
      },
      {
        title: 'Prece final',
        content: () => [
          el('p', 'guide', 'Agradeça pela leitura e peça ajuda para colocar em prática o que ela ensina.'),
          this.prayer()]
      }
    ];
  }

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, devotionalSheet];
    this.render();
  }

  private prayer(): HTMLElement {
    return el('details', '', el('summary', '', icon('chevron-right', 15), 'Pai-Nosso'),
      el('div', 'text', ...LORDS_PRAYER.map(line => el('p', '', line))),
      el('p', 'credit', 'Mateus 6:9-13, Bíblia Livre'));
  }

  private async go(step: number) {
    if (!await this.note.save()) return;
    this.step = step;
    this.render();
    this.root.querySelector('h2')!.focus();
    window.scrollTo({ top: 0 });
  }

  private async close(finished: boolean) {
    if (!await this.note.save()) return;
    if (finished) {
      const saved = await trySave(async () => {
        await saveProgress(AT_HOME, this.index, true);
        await markReadingDay();
      });
      if (!saved) return;
    }
    if (finished) window.notifications.show('Evangelho no Lar concluído. Na próxima vez, a leitura continua daqui.', 'success');
    this.dispatchEvent(new CustomEvent('close'));
  }

  private render() {
    const { title, content } = this.steps[this.step];
    const last = this.step === this.steps.length - 1;
    const heading = el('h2', '', title);
    heading.tabIndex = -1; // Recebe o foco ao mudar de passo, para o leitor de tela anunciar
    const back = button('Voltar', () => this.go(this.step - 1), 'btn');
    back.disabled = this.step === 0;
    this.root.replaceChildren(
      el('div', 'toolbar', button('Sair', () => this.close(false), 'btn')),
      el('section', 'panel at-home',
        el('p', 'where', `Evangelho no Lar, passo ${this.step + 1} de ${this.steps.length}`),
        heading,
        ...content(),
        el('nav', 'pager', back, last
          ? button('Encerrar', () => this.close(true), 'btn btn-primary', 'check')
          : button('Continuar', () => this.go(this.step + 1), 'btn btn-primary')),
        ...(this.step === 0 ? [this.tip()] : [])));
  }

  private tip(): HTMLElement {
    const link = el('a', '', 'Despertador');
    link.href = 'Alarm.html';
    return el('p', 'status', 'Leva de 15 a 30 minutos. Escolha um dia e uma hora fixos na semana. Um alarme no ', link, ' ajuda a lembrar.');
  }
}
customElements.define('gospel-at-home', GospelAtHome);
