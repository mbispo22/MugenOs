import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import { icon } from './icons.ts';
import { BIBLE_CREDIT } from './passages.ts';
import { settingsStore, type Motion } from './settings-store.ts';

class AppearanceSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const panel = el('section', 'panel',
      el('h2', '', icon('house', 18), 'Página inicial'),
      this.option('symbol', 'Entrada do relógio', 'Ao abrir o app, o relógio surge aos poucos, e a passagem vem depois.'),
      this.option('effects', 'Efeitos de imagem', 'Uma galáxia viva ao fundo, com sinapses e raios. O mouse realça as partículas.'),
      el('p', 'details', BIBLE_CREDIT));
    if (settingsStore.systemReducesMotion) {
      panel.append(el('p', 'details', 'O Windows está com os efeitos de animação desligados. O que você escolher aqui vale mesmo assim.'));
    }
    this.root.append(panel);
  }

  private option(key: keyof Motion, label: string, description: string): HTMLElement {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = settingsStore.motion[key];
    input.addEventListener('change', async () => {
      const on = input.checked;
      if (await trySave(() => settingsStore.setMotion({ [key]: on }))) {
        window.notifications.show(`${label}: ${on ? 'ligado' : 'desligado'}`, 'success');
      } else {
        input.checked = settingsStore.motion[key];
      }
    });
    return el('label', 'check', input, el('span', '', label, el('small', 'details', description)));
  }
}
customElements.define('appearance-settings', AppearanceSettings);
