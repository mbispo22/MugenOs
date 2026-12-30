import { controlsSheet, notificationsSheet } from './css.ts';
import { button, el } from './dom.ts';
import { icon } from './icons.ts';

const ICONS = { success: 'circle-check', error: 'circle-x', warning: 'triangle-alert', info: 'info' } as const;

/** Botão dentro do aviso, como Desfazer. O clique também fecha o aviso. */
interface NotificationAction {
  label: string;
  run: () => unknown;
}

/** Avisos curtos no canto da tela, que somem sozinhos. */
class Notifications extends HTMLElement {
  private list = el('div');

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [controlsSheet, notificationsSheet];
    this.list.setAttribute('role', 'status');
    root.append(this.list);
  }

  connectedCallback() {
    this.popover = 'manual'; // Fica por cima até de uma janela aberta
  }

  show(message: string, type: keyof typeof ICONS = 'info', duration = 4000, action?: NotificationAction) {
    const close = el('button', 'close', icon('x'));
    close.type = 'button';
    close.setAttribute('aria-label', 'Fechar aviso');
    const notification = el('div', `floating ${type}`, icon(ICONS[type], 18), el('span', 'message', message), close);
    const remove = () => {
      if (notification.classList.contains('leaving')) return;
      notification.classList.add('leaving');
      setTimeout(() => {
        notification.remove();
        if (!this.list.firstChild) this.hidePopover();
      }, 300);
    };
    if (action) {
      close.before(button(action.label, () => {
        remove();
        return action.run();
      }));
    }
    close.addEventListener('click', remove);
    if (!this.list.firstChild) this.showPopover();
    this.list.append(notification);
    setTimeout(remove, duration);
  }
}
customElements.define('app-notifications', Notifications);

declare global {
  interface Window {
    notifications: Notifications;
  }
}

window.notifications = document.createElement('app-notifications') as Notifications;
document.body.append(window.notifications);
