// Tela cheia do Despertador. Abre por cima de qualquer página, sem sair dela, para nada aberto se perder.

import '@fontsource/crimson-pro/latin-300.css';
import '@fontsource/crimson-pro/latin-300-italic.css';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { alarmClock, alarmName, formatTime } from './alarm-clock.ts';
import { alarmStore, ringsAt } from './alarm-store.ts';
import './calm-galaxy.ts';
import { alarmScreenSheet, controlsSheet } from './css.ts';
import { button, el } from './dom.ts';
import { createMugenMark } from './mugen-mark.ts';
import { passageOfHour } from './passages.ts';
import { settingsStore } from './settings-store.ts';

/** Quanto os botões ficam depois que o mouse para. */
const IDLE = 4000;
/** Precisa ser igual à transição de `.passage` em alarm-screen.css. */
const FADE = 1500;

const DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

class AlarmScreen extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private date = el('p', 'date');
  private time = el('time', 'time');
  private ticks = Array.from({ length: 60 }, () => el('span'));
  private passage = el('blockquote', 'passage');
  private target = el('p', 'target');
  private controls = el('div', 'controls');
  private dialog: HTMLDialogElement;
  private ended = new AbortController();
  private tickTimer = 0;
  private idleTimer = 0;
  private reference = '';
  private wasFullscreen = false;
  private wakeLock?: WakeLockSentinel;

  constructor() {
    super();
    const seconds = el('div', 'seconds', ...this.ticks);
    seconds.ariaHidden = 'true';
    const galaxy = document.createElement('calm-galaxy');
    galaxy.setAttribute('alarm-screen', '');
    this.target.setAttribute('role', 'status');
    this.dialog = el('dialog', '', galaxy,
      el('div', 'center', this.date, this.time, seconds, this.passage),
      el('footer', '', this.target, this.controls),
      createMugenMark());
    this.dialog.setAttribute('aria-label', 'Despertador em tela cheia');
    // O foco fica na tela, e não em um botão, para uma tecla qualquer não adiar o alarme
    this.dialog.tabIndex = -1;
    this.dialog.autofocus = true;
    this.controls.append(
      button('+10 min', () => alarmClock.snooze(10), 'btn'),
      button('+30 min', () => alarmClock.snooze(30), 'btn'),
      button('+1h', () => alarmClock.snooze(60), 'btn'),
      button('Desligar', () => alarmClock.dismiss(), 'btn off'));
  }

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, alarmScreenSheet];
    this.root.append(this.dialog);
    this.passage.hidden = !settingsStore.showsPassage;
    this.dialog.showModal();
    this.dialog.addEventListener('close', () => this.remove()); // Esc
    // Os atalhos da página de baixo não valem aqui
    this.dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      this.wake();
    });
    let last = '';
    this.dialog.addEventListener('pointermove', ({ screenX, screenY }) => {
      // O navegador também avisa quando a tela muda embaixo do mouse parado
      const position = `${screenX} ${screenY}`;
      if (last && last !== position) this.wake();
      last = position;
    });
    this.dialog.addEventListener('pointerdown', () => this.wake());
    const { signal } = this.ended;
    const update = () => {
      this.renderTarget();
      this.wake(); // Mostra o efeito do botão por alguns segundos
    };
    alarmClock.addEventListener('change', update, { signal });
    alarmStore.addEventListener('change', update, { signal });
    document.addEventListener('visibilitychange', () => void this.keepAwake(), { signal });
    this.tick();
    this.renderTarget();
    void this.keepAwake();
    void this.fillMonitor();
    window.dispatchEvent(new CustomEvent('alarm-screen-opened'));
  }

  disconnectedCallback() {
    this.ended.abort();
    clearTimeout(this.tickTimer);
    clearTimeout(this.idleTimer);
    void this.wakeLock?.release();
    if (isTauri() && !this.wasFullscreen) getCurrentWindow().setFullscreen(false).catch(console.error);
    window.dispatchEvent(new CustomEvent('alarm-screen-closed'));
  }

  private async fillMonitor() {
    if (!isTauri()) return;
    try {
      const appWindow = getCurrentWindow();
      this.wasFullscreen = await appWindow.isFullscreen();
      if (this.isConnected) await appWindow.setFullscreen(true);
    } catch (error) {
      console.error(error);
    }
  }

  /** Sem isto, o Windows apagaria a tela e o computador poderia dormir antes do alarme. */
  private async keepAwake() {
    if (document.visibilityState !== 'visible' || this.wakeLock?.released === false) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.isConnected) this.wakeLock = lock;
      else await lock.release();
    } catch (error) {
      console.warn('A tela pode apagar sozinha:', error);
    }
  }

  private tick() {
    const now = new Date();
    this.date.textContent = DATE.format(now);
    const time = formatTime(now.getTime());
    if (this.time.textContent !== time) this.time.textContent = this.time.dateTime = time;
    this.ticks.forEach((item, second) => item.classList.toggle('on', second <= now.getSeconds()));
    this.renderPassage(now);
    this.tickTimer = setTimeout(() => this.tick(), 1000 - now.getMilliseconds());
  }

  /** Troca de hora em hora: a passagem antiga some, e a nova aparece no lugar. */
  private renderPassage(now: Date) {
    const { text, reference } = passageOfHour(now);
    if (this.reference === reference) return;
    const show = () => {
      this.passage.replaceChildren(el('p', '', text), el('cite', '', `— ${reference}`));
      this.passage.classList.remove('leaving');
    };
    if (this.reference) {
      this.passage.classList.add('leaving');
      setTimeout(show, FADE);
    } else {
      show();
    }
    this.reference = reference;
  }

  /** Diz em qual alarme os botões agem. Sem nenhum ligado, não há botões. */
  private renderTarget() {
    const ringing = alarmClock.getRinging().length > 0;
    const alarms = alarmClock.getTarget();
    this.dialog.classList.toggle('ringing', ringing);
    this.controls.hidden = alarms.length === 0;
    const names = alarms.map(alarmName).join(' e ');
    const at = alarms[0] && ringsAt(alarms[0]);
    this.target.textContent = ringing ? names
      : at ? `Próximo: ${names}, ${dayName(at)} às ${formatTime(at)}`
      : 'Nenhum alarme ligado';
  }

  private wake() {
    this.dialog.classList.add('awake');
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.dialog.classList.remove('awake'), IDLE);
  }
}
customElements.define('alarm-screen', AlarmScreen);

function dayName(at: number): string {
  const date = new Date(at);
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  if (at < midnight.getTime()) return 'hoje';
  midnight.setDate(midnight.getDate() + 1);
  return at < midnight.getTime() ? 'amanhã' : new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(date);
}

export function openScreen() {
  if (!document.querySelector('alarm-screen')) document.body.append(document.createElement('alarm-screen'));
}
