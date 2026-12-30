import { isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { forgetOpeningPassage } from './passages.ts';

// O X só esconde a janela (src-tauri/src/tray.rs). Ao voltar pelo ícone, o app avisa a página com `window-opened`.
if (isTauri()) {
  listen('window-opened', () => {
    forgetOpeningPassage();
    window.dispatchEvent(new Event('window-opened'));
  }).catch(console.error);
}
