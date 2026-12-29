import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import { settingsStore } from './settings-store.ts';

class AppearanceSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const input = el('input');
    input.type = 'checkbox';
    input.checked = settingsStore.parallax;
    input.addEventListener('change', async () => {
      const on = input.checked;
      if (await trySave(() => settingsStore.setParallax(on))) {
        window.notifications.show(on ? 'Parallax ligado' : 'Parallax desligado', 'success');
      } else {
        input.checked = settingsStore.parallax;
      }
    });
    this.root.append(el('section', 'panel',
      el('div', '',
        el('h2', '', 'Página inicial'),
        el('p', 'description', 'As linhas atrás do símbolo acompanham o mouse. Se o Windows estiver com os efeitos de animação desligados, elas ficam paradas de qualquer jeito.')),
      el('label', 'check', input, 'Parallax do símbolo')));
  }
}
customElements.define('appearance-settings', AppearanceSettings);
