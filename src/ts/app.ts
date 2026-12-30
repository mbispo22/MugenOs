// O que toda página do app tem: o menu, os avisos, o backup diário e o Despertador.

import './alarm-clock.ts';
import './calm-galaxy.ts';
import { openPalette } from './command-shortcut.ts';
import { appHeaderSheet, controlsSheet } from './css.ts';
import './daily-backup.ts';
import { iconHtml } from './icons.ts';
import { MODULES } from './modules.ts';
import './notifications.ts';
import './updates.ts';
import './window-opened.ts';

/** Destaca no menu a página aberta agora. */
function current(page: string): string {
  const name = location.pathname.split('/').pop()?.replace(/\.html$/, '') || 'index';
  return `${name}.html` === page ? ' aria-current="page"' : '';
}

class AppHeader extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, appHeaderSheet];
    this.root.innerHTML = `
      <header class="header">
        <div class="nav">
          <a href="index.html" class="nav-brand" title="Página inicial"${current('index.html')}>MugenOs</a>
          <nav class="nav-links" aria-label="Principal">
            ${MODULES.map(({ page, label, icon }) => `<a href="${page}" title="${label}"${current(page)}>${iconHtml(icon)}<span>${label}</span></a>`).join('')}
          </nav>
          <div class="nav-actions">
            <button type="button" class="btn search-btn" aria-label="Buscar ou criar" aria-keyshortcuts="Control+K" title="Buscar ou criar (Ctrl+K)">${iconHtml('search')}<span>Buscar ou criar</span><kbd>Ctrl K</kbd></button>
            <a href="Settings.html" class="btn icon-btn" aria-label="Configurações" title="Configurações"${current('Settings.html')}>${iconHtml('settings')}</a>
          </div>
        </div>
      </header>`;
    this.root.querySelector('.search-btn')!.addEventListener('click', () => void openPalette());
  }
}
customElements.define('app-header', AppHeader);

// Soltar um arquivo do Windows fora da lista do Editor abriria esse arquivo no lugar do app
for (const type of ['dragover', 'drop'] as const) {
  window.addEventListener(type, event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
  });
}
