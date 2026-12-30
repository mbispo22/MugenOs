import { invoke, isTauri } from '@tauri-apps/api/core';
import { setGlobalShortcut } from './command-shortcut.ts';
import { controlsSheet, settingsSheet } from './css.ts';
import { el, trySave } from './dom.ts';
import { icon } from './icons.ts';
import { settingsStore } from './settings-store.ts';

class StartupSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    this.root.append(el('section', 'panel',
      el('h2', '', icon('settings', 18), 'Windows'),
      el('p', '', 'O X da janela só esconde o MugenOs. Ele continua no ícone ao lado do relógio, com os alarmes e o backup das 23h funcionando. Para fechar de verdade, clique com o botão direito no ícone e escolha Fechar.'),
      // O próprio Windows guarda esta escolha, então ela não vai para o banco nem para o backup
      this.option('Iniciar com o Windows', 'O MugenOs abre só no ícone ao lado do relógio quando você liga o computador.',
        () => invoke<boolean>('startup_enabled'), on => invoke('startup_set', { on })),
      this.option('Ctrl+Alt+K em qualquer programa', 'Abre o campo de buscar ou criar por cima do que você estiver usando.',
        async () => settingsStore.globalShortcut, async on => {
          await setGlobalShortcut(on);
          await trySave(() => settingsStore.setGlobalShortcut(on));
        })));
  }

  private option(label: string, description: string, read: () => Promise<boolean>, write: (on: boolean) => Promise<unknown>): HTMLElement {
    const input = el('input');
    input.type = 'checkbox';
    input.disabled = true;
    if (isTauri()) {
      read().then(on => {
        input.checked = on;
        input.disabled = false;
      }).catch(console.error);
    }
    input.addEventListener('change', async () => {
      const on = input.checked;
      try {
        await write(on);
        window.notifications.show(`${label}: ${on ? 'ligado' : 'desligado'}`, 'success');
      } catch (error) {
        console.error(error);
        input.checked = !on;
        window.notifications.show('O Windows não aceitou a mudança', 'error');
      }
    });
    return el('label', 'check', input, el('span', '', label, el('small', 'details', description)));
  }
}
customElements.define('startup-settings', StartupSettings);
