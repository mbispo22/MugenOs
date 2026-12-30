// Vigia os alarmes em todas as páginas do app e toca quando chega a hora.

import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { playSound } from './alarm-sound.ts';
import { alarmStore, ringsAt, type Alarm } from './alarm-store.ts';
import { showBanner } from './banners.ts';
import { controlsSheet, updateBannerSheet } from './css.ts';
import { button, el, trySave } from './dom.ts';
import { icon } from './icons.ts';

const MINUTE = 60_000;
/** Com o app fechado ou o computador dormindo na hora certa, o alarme ainda toca se o atraso for menor que este. */
const LATE = 10 * MINUTE;

const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const formatTime = (at: number) => TIME.format(at);

/** O nome é opcional. */
export const alarmName = (alarm: Alarm) => alarm.name || 'Alarme';

class AlarmClock extends EventTarget {
  private ringing = new Set<string>();
  /** Toques já respondidos. Se o banco falhar ao gravar, eles não voltam a tocar. */
  private answered = new Set<string>();
  private stopSound?: () => void;

  constructor() {
    super();
    alarmStore.addEventListener('change', () => this.check());
  }

  /** Os alarmes que estão tocando agora. */
  getRinging(): Alarm[] {
    return alarmStore.getAll().filter(alarm => this.ringing.has(alarm.id));
  }

  /** Os alarmes em que os botões da tela cheia agem: os que tocam ou, sem nenhum, o próximo. */
  getTarget(): Alarm[] {
    const ringing = this.getRinging();
    const next = alarmStore.getNext();
    return ringing.length > 0 || !next ? ringing : [next.alarm];
  }

  check() {
    const now = Date.now();
    const due = alarmStore.getAll().filter(alarm => (ringsAt(alarm) ?? Infinity) <= now && !this.answered.has(key(alarm)));
    const missed = due.filter(alarm => now - ringsAt(alarm)! > LATE && !this.ringing.has(alarm.id));
    const ringing = due.filter(alarm => !missed.includes(alarm));
    for (const alarm of missed) this.miss(alarm);

    const started = ringing.some(alarm => !this.ringing.has(alarm.id));
    const changed = started || ringing.length !== this.ringing.size;
    this.ringing = new Set(ringing.map(alarm => alarm.id));
    if (!changed) return;
    if (ringing.length === 0) {
      this.stopSound?.();
      this.stopSound = undefined;
    } else if (!this.stopSound) {
      this.stopSound = playSound(ringing[0].sound, ringing[0].volume);
    }
    this.dispatchEvent(new CustomEvent('change'));
    if (started) void this.ring();
  }

  /** Traz a janela para a frente, porque o app pode estar minimizado ou só no ícone ao lado do relógio, e abre a tela cheia. */
  private async ring() {
    try {
      if (isTauri()) {
        const appWindow = getCurrentWindow();
        await appWindow.show();
        await appWindow.unminimize();
        await appWindow.setFocus();
      }
    } catch (error) {
      console.error(error);
    }
    await openAlarmScreen();
  }

  private miss(alarm: Alarm) {
    this.answered.add(key(alarm));
    const time = formatTime(ringsAt(alarm)!);
    window.notifications.show(`${alarmName(alarm)}, das ${time}, não tocou: o app estava fechado ou o computador dormia.`, 'warning', MINUTE);
    void trySave(() => alarmStore.settle(alarm.id, Date.now()));
  }

  /** Adia só este toque. O alarme continua com a hora e os dias de sempre. */
  async snooze(minutes: number) {
    await this.answer((alarm, at) => alarmStore.settle(alarm.id, at, at + minutes * MINUTE));
  }

  /** Encerra este toque. Um alarme que repete volta no próximo dia marcado. */
  async dismiss() {
    await this.answer((alarm, at) => alarmStore.settle(alarm.id, at));
  }

  private async answer(save: (alarm: Alarm, at: number) => Promise<void>) {
    const now = Date.now();
    for (const alarm of this.getTarget()) {
      const at = ringsAt(alarm);
      if (at === undefined) continue;
      if (at <= now) this.answered.add(key(alarm));
      await trySave(() => save(alarm, Math.max(now, at)));
    }
    this.check();
  }
}

const key = (alarm: Alarm) => `${alarm.id} ${ringsAt(alarm)}`;

export const alarmClock = new AlarmClock();

/** Carregada só quando precisa, porque todas as páginas passam por aqui. */
export async function openAlarmScreen() {
  const { openScreen } = await import('./alarm-screen.ts');
  openScreen();
}

/** Com a tela cheia fechada pelo Esc, o alarme continua tocando, e este aviso deixa responder de qualquer página. */
class AlarmBanner extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, updateBannerSheet];
    const names = alarmClock.getRinging().map(alarmName).join(' e ');
    const banner = el('section', 'banner',
      el('h2', '', icon('alarm-clock', 18), names),
      el('p', '', 'O alarme está tocando.'),
      el('div', 'actions',
        button('+10 min', () => alarmClock.snooze(10), 'btn'),
        button('Desligar', () => alarmClock.dismiss(), 'btn btn-primary')));
    banner.setAttribute('role', 'alert');
    this.root.append(banner);
  }
}
customElements.define('alarm-banner', AlarmBanner);

function updateBanner() {
  document.querySelector('alarm-banner')?.remove();
  if (alarmClock.getRinging().length > 0 && !document.querySelector('alarm-screen')) showBanner(document.createElement('alarm-banner'));
}
window.addEventListener('alarm-screen-closed', updateBanner);
alarmClock.addEventListener('change', () => {
  if (alarmClock.getRinging().length === 0) updateBanner();
});

const timer = new Worker(new URL('./alarm-timer.ts', import.meta.url), { type: 'module' });
timer.addEventListener('message', () => alarmClock.check());
alarmClock.check();
