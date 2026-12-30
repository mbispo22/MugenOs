import { isTauri } from '@tauri-apps/api/core';
import { lastBackupDay, makeBackup } from './backup.ts';
import { showBanner } from './banners.ts';
import { controlsSheet, updateBannerSheet } from './css.ts';
import { addDays, formatDate, today } from './dates.ts';
import { button, el } from './dom.ts';
import { icon } from './icons.ts';
import { settingsStore } from './settings-store.ts';

const HOUR = 23;
/** O Editor salva pouco depois da última tecla. Esta espera deixa o texto entrar no backup. */
const SETTLE = 1500;

function saved(sent: boolean): string {
  return sent ? 'Backup salvo neste computador e no GitHub' : 'Backup salvo neste computador';
}

/** Aviso de que falta um backup. Fica em todas as páginas até a pessoa responder. */
class BackupReminder extends HTMLElement {
  heading = '';
  message = '';
  private root = this.attachShadow({ mode: 'open' });

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, updateBannerSheet];
    const message = el('p', '', this.message);
    const later = button('Agora não', async () => {
      this.remove();
      await settingsStore.setDay('backup-ignored', today()).catch(console.warn);
    }, 'btn later');
    const now = button('Fazer agora', async () => {
      later.disabled = now.disabled = true;
      now.textContent = 'Fazendo...';
      try {
        const { sent, warning } = await makeBackup();
        if (warning) throw warning;
        this.remove();
        window.notifications.show(saved(sent), 'success');
      } catch (error) {
        console.warn('Backup:', error);
        message.textContent = String(error);
        later.disabled = now.disabled = false;
        now.textContent = 'Tentar de novo';
      }
    }, 'btn btn-primary');
    const banner = el('section', 'floating banner', el('h2', '', icon('archive', 18), this.heading), message, el('div', 'actions', later, now));
    banner.setAttribute('role', 'status');
    this.root.append(banner);
  }
}
customElements.define('backup-reminder', BackupReminder);

function remind(heading: string, message: string) {
  document.querySelector('backup-reminder')?.remove();
  const reminder = document.createElement('backup-reminder') as BackupReminder;
  reminder.heading = heading;
  reminder.message = message;
  showBanner(reminder);
}

/** Cobre a tela enquanto o backup roda. A página continua atrás, com terminais e textos como estavam. */
async function automatic() {
  // Guardado antes, para uma troca de página no meio não começar outro.
  await settingsStore.setDay('backup-auto', today());
  document.querySelector('backup-reminder')?.remove();
  const dialog: HTMLDialogElement = el('dialog', 'floating',
    el('h2', '', icon('archive', 20), `Backup das ${HOUR}h`),
    el('p', '', 'Salvando seus módulos. Leva alguns segundos, e nada do que está aberto se perde.'),
    // Com a internet lenta, a pessoa não precisa esperar o envio.
    el('div', 'form-actions', button('Continuar usando o app', () => dialog.close(), 'btn')));
  document.body.append(dialog);
  dialog.showModal();
  try {
    await new Promise(resolve => setTimeout(resolve, SETTLE));
    const { sent, warning } = await makeBackup();
    if (warning) throw warning;
    window.notifications.show(saved(sent), 'success', 10_000);
  } catch (error) {
    console.warn('Backup:', error);
    remind(`O backup das ${HOUR}h falhou`, String(error));
  } finally {
    dialog.close();
    dialog.remove();
  }
}

let running = false;

async function check() {
  if (running) return;
  running = true;
  try {
    const day = today();
    if (new Date().getHours() >= HOUR && settingsStore.getDay('backup-auto') !== day) {
      await automatic();
      return;
    }
    let done = settingsStore.getDay('backup-done');
    const isRecent = () => done !== undefined && done >= addDays(day, -1);
    if (isRecent()) {
      // O backup pode ter sido feito pela página de Configurações.
      if (done === day) document.querySelector('backup-reminder')?.remove();
      return;
    }
    if (settingsStore.getDay('backup-ignored') === day || document.querySelector('backup-reminder')) return;
    // A data guardada pode faltar, como depois de restaurar. Antes de avisar, vale olhar os zips.
    const found = await lastBackupDay();
    if (found && (!done || found > done)) done = found;
    if (isRecent()) return;
    remind('Falta fazer o backup', done
      ? `O último backup completo foi em ${formatDate(done)}.`
      : 'O app ainda não registrou nenhum backup completo.');
  } finally {
    running = false;
  }
}

if (isTauri()) {
  const run = () => void check().catch(error => console.warn('Backup:', error));
  run();
  setInterval(run, 30_000);
  window.addEventListener('backup-created', run);
}
