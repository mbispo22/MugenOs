import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { controlsSheet, terminalPanelSheet, xtermSheet } from './css.ts';

interface TerminalInfo {
  id: number;
  title: string;
}

/** Bytes do shell ou, quando ele termina, o aviso "exit". */
type Output = ArrayBuffer | 'exit';

interface Tab {
  /** Definido quando o shell termina de abrir. */
  id?: number;
  terminal: Terminal;
  fit: FitAddon;
  screen: HTMLElement;
  button: HTMLElement;
  /** Aviso de tamanho novo ao shell, à espera de o tamanho parar de mudar. */
  resizing?: number;
}

/** Milissegundos sem mudar para um tamanho valer. */
const SETTLE_TIME = 100;
const ACTIVE_KEY = 'mugenActiveTerminal';
const CLOSE_ICON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
const PLUS_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5"><path d="M8 3v10M3 8h10"/></svg>';

const THEME = {
  background: '#000000',
  foreground: '#ededed',
  cursor: '#a370ff',
  cursorAccent: '#000000',
  selectionBackground: 'rgba(163, 112, 255, 0.3)',
  black: '#1a1a1a',
  red: '#ff7b7b',
  green: '#4ade80',
  yellow: '#fbbf24',
  blue: '#60a5fa',
  magenta: '#a370ff',
  cyan: '#22d3ee',
  white: '#c4c4c4',
  brightBlack: '#8f8f8f',
  brightRed: '#ffa3a3',
  brightGreen: '#86efac',
  brightYellow: '#fcd34d',
  brightBlue: '#93c5fd',
  brightMagenta: '#c4a1ff',
  brightCyan: '#67e8f9',
  brightWhite: '#ffffff'
};

class TerminalPanel extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private tabs: Tab[] = [];
  private active: Tab | null = null;
  private fontFamily = 'monospace';

  async connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, xtermSheet, terminalPanelSheet];
    if (!isTauri()) {
      this.root.innerHTML = '<div class="message"><p>O terminal funciona no aplicativo do MugenOs para Windows, e não no navegador.</p></div>';
      return;
    }

    this.root.innerHTML = `
      <div class="bar">
        <div class="tabs"></div>
        <button type="button" class="new" aria-label="Novo terminal" title="Novo terminal">${PLUS_ICON}</button>
      </div>
      <div class="screens"></div>
      <div class="message" hidden>
        <p>Nenhum terminal aberto.</p>
        <button type="button" class="btn new-empty">Abrir terminal</button>
      </div>`;
    this.element('.new').addEventListener('click', () => void this.create());
    this.element('.new-empty').addEventListener('click', () => void this.create());
    new ResizeObserver(() => this.fitActive()).observe(this.element('.screens'));

    // O xterm mede a letra ao abrir, então a fonte precisa estar carregada.
    this.fontFamily = getComputedStyle(this).getPropertyValue('--font-mono').trim() || 'monospace';
    await document.fonts.load(`14px ${this.fontFamily}`).catch(() => []);
    await this.settleSize();
    await this.restore();
  }

  /**
   * Espera o espaço do terminal parar de mudar: o cabeçalho depende do banco e pode chegar depois.
   * A cada mudança de tamanho o Windows redesenha o shell, e o que estava na tela se perde.
   */
  private async settleSize() {
    await customElements.whenDefined('app-header');
    const { clientWidth, clientHeight } = this.element('.screens');
    await new Promise(resolve => setTimeout(resolve, SETTLE_TIME));
    const now = this.element('.screens');
    if (now.clientWidth !== clientWidth || now.clientHeight !== clientHeight) await this.settleSize();
  }

  /** Volta aos shells que continuaram abertos enquanto a pessoa estava em outra página. */
  private async restore() {
    try {
      const open = await invoke<TerminalInfo[]>('terminal_list');
      if (open.length === 0) {
        await this.create();
        return;
      }
      const lastActive = Number(sessionStorage.getItem(ACTIVE_KEY));
      const tabs = open.map(info => {
        const tab = this.addTab(info.title);
        tab.id = info.id;
        return tab;
      });
      this.activate(tabs.find(tab => tab.id === lastActive) ?? tabs[tabs.length - 1]);
      for (const tab of tabs) await invoke('terminal_attach', { id: tab.id, output: this.listen(tab, true) });
    } catch (error) {
      this.fail(error);
    }
  }

  private async create() {
    const tab = this.addTab('Terminal');
    this.activate(tab);
    try {
      const { cols, rows } = tab.terminal;
      const info = await invoke<TerminalInfo>('terminal_create', { cols, rows, output: this.listen(tab, false) });
      if (!this.tabs.includes(tab)) return;
      tab.id = info.id;
      this.setTitle(tab, info.title);
      this.activate(this.active ?? tab);
      // A janela pode ter mudado de tamanho enquanto o shell abria.
      void this.resize(tab);
    } catch (error) {
      this.removeTab(tab);
      this.fail(error);
    }
  }

  private listen(tab: Tab, hasHistory: boolean): Channel<Output> {
    let replaying = hasHistory;
    tab.terminal.onData(data => {
      // O histórico repete perguntas que o shell já fez; responder de novo digitaria lixo.
      if (!replaying) void this.send(tab, data);
    });

    let first = hasHistory;
    return new Channel<Output>(message => {
      if (message === 'exit') {
        this.removeTab(tab);
      } else if (first) {
        first = false;
        tab.terminal.write(new Uint8Array(message), () => { replaying = false; });
      } else {
        tab.terminal.write(new Uint8Array(message));
      }
    });
  }

  private async send(tab: Tab, data: string) {
    if (tab.id === undefined) {
      // O shell pergunta a posição do cursor antes de a criação responder.
      setTimeout(() => { if (this.tabs.includes(tab)) void this.send(tab, data); }, 10);
      return;
    }
    await invoke('terminal_write', { id: tab.id, data }).catch(error => this.fail(error));
  }

  private addTab(title: string): Tab {
    const terminal = new Terminal({
      theme: THEME,
      fontFamily: this.fontFamily,
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      scrollback: 5000
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);

    const screen = document.createElement('div');
    screen.className = 'screen';
    this.element('.screens').append(screen);

    const button = document.createElement('div');
    button.className = 'tab';
    button.innerHTML = `<button type="button" class="select"></button><button type="button" class="close">${CLOSE_ICON}</button>`;
    this.element('.tabs').append(button);

    const tab: Tab = { terminal, fit, screen, button };
    this.setTitle(tab, title);
    button.querySelector('.select')!.addEventListener('click', () => this.activate(tab));
    button.querySelector('.close')!.addEventListener('click', () => {
      if (tab.id !== undefined) void invoke('terminal_close', { id: tab.id }).catch(error => this.fail(error));
    });

    terminal.open(screen);
    terminal.onResize(() => {
      clearTimeout(tab.resizing);
      tab.resizing = setTimeout(() => void this.resize(tab), SETTLE_TIME);
    });
    terminal.attachCustomKeyEventHandler(event => this.handleShortcut(terminal, event));
    this.tabs.push(tab);
    return tab;
  }

  /** Copiar e colar como no VS Code: Ctrl+C copia se houver seleção; senão, interrompe o comando. */
  private handleShortcut(terminal: Terminal, event: KeyboardEvent): boolean {
    if (!event.ctrlKey || event.altKey) return true;
    const key = event.key.toLowerCase();
    // O navegador cola sozinho no xterm quando a tecla não vai para o shell.
    if (key === 'v') return false;
    if (key === 'c' && (event.shiftKey || terminal.hasSelection())) {
      event.preventDefault();
      if (event.type === 'keydown' && terminal.hasSelection()) {
        void navigator.clipboard.writeText(terminal.getSelection()).catch(error => this.fail(error));
        terminal.clearSelection();
      }
      return false;
    }
    return true;
  }

  private setTitle(tab: Tab, title: string) {
    tab.button.querySelector('.select')!.textContent = title;
    tab.button.querySelector('.close')!.setAttribute('aria-label', `Fechar ${title}`);
  }

  private activate(tab: Tab) {
    this.active = tab;
    for (const other of this.tabs) {
      const isActive = other === tab;
      other.screen.hidden = !isActive;
      other.button.classList.toggle('active', isActive);
      other.button.querySelector('.select')!.setAttribute('aria-pressed', String(isActive));
    }
    if (tab.id !== undefined) sessionStorage.setItem(ACTIVE_KEY, String(tab.id));
    this.updateEmptyState();
    this.fitActive();
    if (!this.isTypingElsewhere()) tab.terminal.focus();
  }

  /** No Editor, o shell pode terminar de abrir enquanto a pessoa já escreve no arquivo. */
  private isTypingElsewhere(): boolean {
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    return focused instanceof HTMLElement && focused.getRootNode() !== this.root
      && (focused.isContentEditable || focused.matches('input, textarea'));
  }

  private removeTab(tab: Tab) {
    const index = this.tabs.indexOf(tab);
    if (index < 0) return;
    this.tabs.splice(index, 1);
    tab.terminal.dispose();
    tab.screen.remove();
    tab.button.remove();
    if (this.active !== tab) return;
    this.active = null;
    const next = this.tabs[Math.min(index, this.tabs.length - 1)];
    if (next) this.activate(next);
    else this.updateEmptyState();
  }

  private updateEmptyState() {
    const isEmpty = this.tabs.length === 0;
    this.element('.message').hidden = !isEmpty;
    this.element('.screens').hidden = isEmpty;
  }

  private fitActive() {
    this.active?.fit.fit();
  }

  private async resize(tab: Tab) {
    if (tab.id === undefined) return;
    const { cols, rows } = tab.terminal;
    await invoke('terminal_resize', { id: tab.id, cols, rows }).catch(error => this.fail(error));
  }

  private fail(error: unknown) {
    console.error(error);
    window.notifications.show('O terminal encontrou um erro. Tente abrir outro.', 'error');
  }

  private element(selector: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(selector)!;
  }
}
customElements.define('terminal-panel', TerminalPanel);
