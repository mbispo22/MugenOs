// Ctrl+K em qualquer tela do app e Ctrl+Alt+K em qualquer programa do Windows.
// O campo só é carregado no primeiro uso, porque lê os dados de todos os módulos.

import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { settingsStore } from './settings-store.ts';

export async function openPalette(onCancel?: () => void) {
  // Um alarme tocando ou o backup das 23h já ocupam a tela
  if (document.querySelector('alarm-screen, dialog[open], command-palette')) return;
  const { showPalette } = await import('./command-palette.ts');
  showPalette(onCancel);
}

// Na captura, para o Terminal e o Editor não receberem a tecla antes
window.addEventListener('keydown', event => {
  if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.key.toLowerCase() !== 'k') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const open = document.querySelector('command-palette');
  if (open) open.remove();
  else if (!event.repeat) void openPalette();
}, true);

/** Liga ou desliga o atalho no Windows. Falha se outro programa já usa a combinação. */
export const setGlobalShortcut = (on: boolean) => invoke('shortcut_set', { on });

if (isTauri()) {
  // `payload` diz como a janela estava. Quem desiste volta para o programa em que estava.
  listen<'hidden' | 'minimized' | null>('open-palette', ({ payload }) =>
    openPalette(payload ? () => invoke('window_put_back', { minimized: payload === 'minimized' }) : undefined)).catch(console.error);
  if (settingsStore.globalShortcut) setGlobalShortcut(true).catch(console.warn);
}
