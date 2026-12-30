import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import { icon } from './icons.ts';
import { KARDEC_CREDIT } from './kardec-passages.ts';
import { BIBLE_CREDIT } from './passages.ts';
import { settingsStore, type PassageSource } from './settings-store.ts';

const SOURCES: Record<PassageSource, string> = { kardec: 'Livros de Kardec', bible: 'Bíblia' };
const CREDITS: Record<PassageSource, string> = { kardec: KARDEC_CREDIT, bible: BIBLE_CREDIT };

class AppearanceSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private credit = el('p', 'details', CREDITS[settingsStore.passageSource]);

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const panel = el('section', 'panel',
      el('h2', '', icon('house', 18), 'Página inicial'),
      this.option('Mostrar passagem', 'Fica no meio da galáxia e muda cada vez que você volta para a página inicial. Também aparece na tela cheia do Despertador.',
        () => settingsStore.showsPassage, on => settingsStore.setShowsPassage(on)),
      this.sourceField(),
      this.option('Entrada animada', 'A passagem da página inicial é escrita letra a letra.',
        () => settingsStore.motion.symbol, on => settingsStore.setMotion({ symbol: on })),
      this.option('Efeitos de imagem', 'Uma galáxia viva ao fundo, com sinapses que se movem devagar.',
        () => settingsStore.motion.effects, on => settingsStore.setMotion({ effects: on })),
      this.credit);
    if (settingsStore.systemReducesMotion) {
      panel.append(el('p', 'details', 'O Windows está com os efeitos de animação desligados. O que você escolher aqui vale mesmo assim.'));
    }
    this.root.append(panel);
  }

  private sourceField(): HTMLElement {
    const select = el('select', '', ...Object.entries(SOURCES).map(([value, label]) => new Option(label, value)));
    select.id = 'source';
    select.value = settingsStore.passageSource;
    select.addEventListener('change', async () => {
      const source = select.value as PassageSource;
      if (await trySave(() => settingsStore.setPassageSource(source))) {
        this.credit.textContent = CREDITS[source];
        window.notifications.show(`Passagens: ${SOURCES[source]}`, 'success');
      } else {
        select.value = settingsStore.passageSource;
      }
    });
    const label = el('label', '', 'De onde vêm as passagens');
    label.htmlFor = select.id;
    return el('div', 'form-group', label, select);
  }

  private option(label: string, description: string, read: () => boolean, save: (on: boolean) => Promise<void>): HTMLElement {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = read();
    input.addEventListener('change', async () => {
      const on = input.checked;
      if (await trySave(() => save(on))) {
        window.notifications.show(`${label}: ${on ? 'ligado' : 'desligado'}`, 'success');
      } else {
        input.checked = read();
      }
    });
    return el('label', 'check', input, el('span', '', label, el('small', 'details', description)));
  }
}
customElements.define('appearance-settings', AppearanceSettings);
