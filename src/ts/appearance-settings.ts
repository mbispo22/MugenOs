import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import { icon } from './icons.ts';
import { BIBLE_CREDIT } from './passages.ts';
import { settingsStore } from './settings-store.ts';

class AppearanceSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const entrance = this.option('Entrada do relógio', 'Ao abrir o app, o relógio surge aos poucos, e a passagem vem depois.',
      () => settingsStore.motion.symbol, on => settingsStore.setMotion({ symbol: on }));
    entrance.hidden = !settingsStore.clock;
    const panel = el('section', 'panel',
      el('h2', '', icon('house', 18), 'Página inicial'),
      this.option('Relógio e passagem', 'Mostra a hora, a data e uma passagem da Bíblia. Desligado, fica só a galáxia.',
        () => settingsStore.clock, async on => {
          await settingsStore.setClock(on);
          entrance.hidden = !on;
        }),
      entrance,
      this.option('Efeitos de imagem', 'Uma galáxia viva ao fundo, com sinapses e raios. O mouse realça as partículas.',
        () => settingsStore.motion.effects, on => settingsStore.setMotion({ effects: on })),
      el('p', 'details', BIBLE_CREDIT));
    if (settingsStore.systemReducesMotion) {
      panel.append(el('p', 'details', 'O Windows está com os efeitos de animação desligados. O que você escolher aqui vale mesmo assim.'));
    }
    this.root.append(panel);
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
