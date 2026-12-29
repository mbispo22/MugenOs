import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import type { Motion } from './home-scene.ts';
import { settingsStore } from './settings-store.ts';

class AppearanceSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const panel = el('section', 'panel',
      el('h2', '', 'Página inicial'),
      this.option('symbol', 'Animação do símbolo', 'O símbolo acompanha o mouse, e pulsos de luz branca percorrem as linhas.'),
      this.option('effects', 'Efeitos de imagem', 'Uma galáxia discreta ao fundo, com estrelas brancas e roxas que se ligam.'));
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
