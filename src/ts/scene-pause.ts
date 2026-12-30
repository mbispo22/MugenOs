import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { Scene } from './home-scene.ts';

/** Avisa que a tela cheia do Despertador abriu ou fechou. */
export const SCREEN_EVENTS = ['alarm-screen-opened', 'alarm-screen-closed'];

/**
 * Para a cena quando a janela é minimizada, escondida ou perde o foco, ou quando a tela cheia do Despertador
 * cobre a página. Só a perda do foco conta: o app pode abrir sem ele, como depois de atualizar, e
 * a cena precisa se mover mesmo assim. A função devolvida encerra a vigia.
 */
export function pauseWhenAway(scene: Scene, onAlarmScreen = false): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  const appWindow = isTauri() ? getCurrentWindow() : undefined;
  let timer = 0;
  let lostFocus = false;
  const update = async () => {
    const [minimized, focused, visible] = appWindow
      ? await Promise.all([appWindow.isMinimized(), appWindow.isFocused(), appWindow.isVisible()])
      : [false, false, true];
    if (signal.aborted) return;
    // O Windows pode dar o foco à janela ou só à página dentro dela: basta um dos dois
    if (focused || document.hasFocus()) lostFocus = false;
    const covered = !onAlarmScreen && document.querySelector('alarm-screen') !== null;
    const away = minimized || lostFocus || !visible;
    scene.setPaused(away || covered);
    // Confere até a janela voltar: a cena não pode ficar parada se o aviso de volta se perder
    clearTimeout(timer);
    if (away) timer = setTimeout(update, 500);
  };
  const leave = () => {
    lostFocus = true;
    void update();
  };
  // Aberto junto com o Windows, o app começa escondido, e nenhum aviso chega
  if (appWindow) void update();
  const listening = appWindow ? [
    appWindow.onResized(update),
    appWindow.listen('window-hidden', update),
    appWindow.onFocusChanged(({ payload: focused }) => focused ? void update() : leave())
  ] : [];
  window.addEventListener('blur', leave, { signal });
  window.addEventListener('focus', update, { signal });
  for (const name of SCREEN_EVENTS) window.addEventListener(name, update, { signal });
  // O mouse sobre a janela mostra que a pessoa está olhando para ela
  window.addEventListener('pointermove', () => {
    if (!lostFocus) return;
    lostFocus = false;
    void update();
  }, { passive: true, signal });
  return () => {
    ended.abort();
    clearTimeout(timer);
    for (const item of listening) void item.then(unlisten => unlisten());
  };
}
