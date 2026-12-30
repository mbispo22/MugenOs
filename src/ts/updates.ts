import { invoke, isTauri } from '@tauri-apps/api/core';
import { check } from '@tauri-apps/plugin-updater';
import { showBanner } from './banners.ts';
import { controlsSheet, updateBannerSheet } from './css.ts';
import { iconHtml } from './icons.ts';

/** Guardado só até o app fechar, para não procurar de novo a cada troca de página. */
const STATE_KEY = 'mugenUpdate';
const CHECK_INTERVAL = 4 * 60 * 60 * 1000;

interface UpdateState {
  checkedAt: number;
  version: string | null;
}

class UpdateBanner extends HTMLElement {
  version = '';
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, updateBannerSheet];
    this.root.innerHTML = `
      <section class="floating banner" role="status">
        <h2>${iconHtml('download', 18)}<span></span></h2>
        <p>Salve o que estiver aberto no Editor. O app vai fechar, encerrar os terminais e abrir de novo atualizado.</p>
        <div class="actions">
          <button type="button" class="btn later">Depois</button>
          <button type="button" class="btn btn-primary install">Atualizar</button>
        </div>
      </section>`;
    this.root.querySelector('h2 span')!.textContent = `MugenOs ${this.version} disponível`;
    this.root.querySelector('.later')!.addEventListener('click', () => {
      saveState({ checkedAt: Date.now(), version: null });
      this.remove();
    });
    this.root.querySelector('.install')!.addEventListener('click', () => void this.install());
  }

  private async install() {
    const buttons = this.root.querySelectorAll('button');
    const button = this.root.querySelector('.install')!;
    buttons.forEach(item => { item.disabled = true; });
    button.textContent = 'Baixando...';
    try {
      const update = await check();
      if (!update) {
        saveState({ checkedAt: Date.now(), version: null });
        this.remove();
        return;
      }
      await invoke('reopen_visible');
      let total = 0;
      let received = 0;
      // No Windows, o instalador fecha o app e o abre de novo no fim.
      await update.downloadAndInstall(event => {
        if (event.event === 'Started') total = event.data.contentLength ?? 0;
        if (event.event === 'Progress') received += event.data.chunkLength;
        if (event.event === 'Finished') button.textContent = 'Instalando...';
        else if (total > 0) button.textContent = `Baixando ${Math.round((received / total) * 100)}%`;
      });
    } catch (error) {
      console.warn('Atualização:', error);
      window.notifications.show('Não foi possível atualizar. Tente de novo mais tarde.', 'error');
      buttons.forEach(item => { item.disabled = false; });
      button.textContent = 'Atualizar';
    }
  }
}
customElements.define('update-banner', UpdateBanner);

function readState(): UpdateState | null {
  const saved = sessionStorage.getItem(STATE_KEY);
  return saved ? JSON.parse(saved) as UpdateState : null;
}

function saveState(state: UpdateState) {
  sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
}

async function findUpdate(): Promise<string | null> {
  const state = readState();
  if (state && Date.now() - state.checkedAt < CHECK_INTERVAL) return state.version;
  const version = (await check({ timeout: 15_000 }))?.version ?? null;
  saveState({ checkedAt: Date.now(), version });
  return version;
}

async function showUpdate() {
  try {
    const version = await findUpdate();
    if (!version || document.querySelector('update-banner')) return;
    const banner = document.createElement('update-banner') as UpdateBanner;
    banner.version = version;
    showBanner(banner);
  } catch (error) {
    // Sem internet, por exemplo. Tenta de novo depois, sem incomodar.
    console.info('Não foi possível procurar atualizações:', error);
    saveState({ checkedAt: Date.now(), version: null });
  }
}

if (isTauri()) {
  void showUpdate();
  // O app fica aberto por dias ao lado do relógio, sem trocar de página
  window.addEventListener('window-opened', () => void showUpdate());
}
