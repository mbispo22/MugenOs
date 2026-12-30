import { isTauri } from '@tauri-apps/api/core';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { controlsSheet, settingsSheet } from './css.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';

/** O próprio Windows guarda esta escolha, então ela não vai para o banco nem para o backup. */
class StartupSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  async connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    const input = el('input');
    input.type = 'checkbox';
    input.disabled = true;
    this.root.append(el('section', 'panel',
      el('h2', '', icon('settings', 18), 'Windows'),
      el('p', '', 'O X da janela só esconde o MugenOs. Ele continua no ícone ao lado do relógio, com os alarmes e o backup das 23h funcionando. Para fechar de verdade, clique com o botão direito no ícone e escolha Fechar.'),
      el('label', 'check', input, el('span', '', 'Iniciar com o Windows',
        el('small', 'details', 'O MugenOs abre só no ícone ao lado do relógio quando você liga o computador.')))));
    if (!isTauri()) return;
    try {
      input.checked = await isEnabled();
      input.disabled = false;
    } catch (error) {
      console.error(error);
    }
    input.addEventListener('change', async () => {
      const on = input.checked;
      try {
        await (on ? enable() : disable());
        window.notifications.show(`Iniciar com o Windows: ${on ? 'ligado' : 'desligado'}`, 'success');
      } catch (error) {
        console.error(error);
        input.checked = !on;
        window.notifications.show('O Windows não aceitou a mudança', 'error');
      }
    });
  }
}
customElements.define('startup-settings', StartupSettings);
