// Sistema de notificações melhorado para MugenOs
import { iconHtml } from './icons.ts';

type NotificationType = 'success' | 'error' | 'warning' | 'info';

/** Botão dentro do aviso, como Desfazer. O clique também fecha o aviso. */
interface NotificationAction {
    label: string;
    run: () => unknown;
}

class NotificationSystem {
    private container = document.createElement('div');
    private notifications: Map<string, HTMLElement> = new Map();

    constructor() {
        this.createContainer();
    }

    private createContainer() {
        this.container.className = 'notifications-container';
        this.container.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 10000;
            display: flex;
            flex-direction: column;
            gap: 10px;
        `;
        document.body.appendChild(this.container);
    }

    show(message: string, type: NotificationType = 'info', duration = 4000, action?: NotificationAction) {
        const id = crypto.randomUUID();
        const notification = this.createNotification(message, type, id);
        if (action) this.addAction(notification, action);
        
        this.notifications.set(id, notification);
        this.container.appendChild(notification);

        // Animação de entrada
        requestAnimationFrame(() => {
            notification.classList.add('show');
        });

        // Auto-remover
        setTimeout(() => {
            this.remove(id);
        }, duration);

        return id;
    }

    private createNotification(message: string, type: NotificationType, id: string): HTMLElement {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.style.cssText = `
            background: var(--bg-default);
            color: var(--fg-default);
            padding: 12px 16px;
            border: 1px solid var(--border-strong);
            border-radius: var(--radius);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
            opacity: 0;
            transform: translateX(100%);
            transition: all 0.3s ease;
            max-width: 350px;
            position: relative;
            cursor: pointer;
        `;

        const icons = {
            success: 'circle-check',
            error: 'circle-x',
            warning: 'triangle-alert',
            info: 'info'
        } as const;

        notification.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px;">
                <span style="display: flex; color: ${this.getTypeColor(type)};">${iconHtml(icons[type], 18)}</span>
                <span class="message" style="flex: 1; min-width: 0; overflow-wrap: anywhere;"></span>
                <button style="background: none; border: none; color: var(--fg-muted); cursor: pointer; display: flex; padding: 0;" aria-label="Fechar aviso">${iconHtml('x')}</button>
            </div>
        `;

        // Entra como texto, porque a mensagem pode ter o nome de um arquivo
        notification.querySelector('.message')!.textContent = message;

        // Remover ao clicar
        notification.addEventListener('click', () => this.remove(id));

        return notification;
    }

    private addAction(notification: HTMLElement, { label, run }: NotificationAction) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'action';
        button.textContent = label;
        button.style.cssText = 'padding: 4px 12px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: none; color: var(--fg-default); font: 500 13px var(--font-sans); cursor: pointer;';
        button.addEventListener('click', () => {
            button.disabled = true; // O aviso ainda leva um instante para sumir
            void run();
        });
        notification.querySelector('.message')!.after(button);
    }

    private getTypeColor(type: NotificationType): string {
        const colors = {
            success: 'var(--success-fg)',
            error: 'var(--danger-fg)',
            warning: 'var(--warning-fg)',
            info: 'var(--info-fg)'
        };
        return colors[type] || colors.info;
    }

    remove(id: string) {
        const notification = this.notifications.get(id);
        if (notification) {
            notification.style.transform = 'translateX(100%)';
            notification.style.opacity = '0';
            
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
                this.notifications.delete(id);
            }, 300);
        }
    }

    clear() {
        this.notifications.forEach((_, id) => this.remove(id));
    }
}

// Instância global
declare global {
    interface Window {
        notifications: NotificationSystem;
    }
}

window.notifications = new NotificationSystem();

// CSS adicional para as notificações
const notificationStyles = `
.notification.show {
    opacity: 1 !important;
    transform: translateX(0) !important;
}
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = notificationStyles;
document.head.appendChild(styleSheet);
