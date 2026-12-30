import { invoke, isTauri } from '@tauri-apps/api/core';
import { makeBackup } from './backup.ts';
import { controlsSheet, settingsSheet } from './css.ts';
import { icon } from './icons.ts';
import { button, el, onSubmit } from './dom.ts';

/** Espelha `Backup` em src-tauri/src/backup.rs */
interface Backup {
  name: string;
  path: string;
  size: number;
  created_at: number;
}

/** Espelha `CloudBackup` em src-tauri/src/cloud.rs */
interface CloudBackup {
  id: number;
  name: string;
  size: number;
  created_at: string;
}

const DATE = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const SIZE = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function details(backup: Backup | CloudBackup): string {
  const kb = backup.size / 1024;
  const size = kb < 1024 ? `${SIZE.format(kb)} KB` : `${SIZE.format(kb / 1024)} MB`;
  return `${DATE.format(new Date(backup.created_at))}, ${size}`;
}

class BackupSettings extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private confirmation = el('div');
  private status = el('p');
  private list = el('div');
  private cloud = el('div');

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, settingsSheet];
    this.status.setAttribute('role', 'status');
    this.status.hidden = true;

    const actions = el('div', 'actions',
      button('Fazer backup agora', () => this.create(), 'btn btn-primary', 'archive'),
      button('Abrir a pasta', () => this.run(() => invoke('backup_reveal')), 'btn', 'folder-open'),
      button('Restaurar outro zip', () => this.pick(), 'btn', 'history'));
    const panel = el('section', 'panel',
      el('div', '',
        el('h2', '', icon('archive', 18), 'Backup'),
        el('p', 'description', 'Um zip com Projetos, Editor, Finanças, Radar, Constância, Devocional e Despertador, salvo em Documentos, na pasta MugenOs Backups, e no GitHub, se estiver conectado. Com o app aberto às 23h, ele é feito sozinho. Ficam os dos últimos 30 dias e o último de cada mês. O zip não tem senha: quem abrir vê os seus dados.')),
      actions,
      this.status);
    this.root.append(panel, this.confirmation, el('h3', '', 'Backups neste computador'), this.list, this.cloud);

    if (isTauri()) {
      void this.refresh();
      void this.renderCloud();
      window.addEventListener('backup-created', () => {
        void this.refresh();
        void this.renderCloud();
      });
    } else {
      actions.querySelectorAll('button').forEach(item => { item.disabled = true; });
      this.list.replaceChildren(el('p', 'empty', 'O backup só existe no aplicativo.'));
    }
  }

  /** As mensagens podem ter o nome de um arquivo, então entram como texto. */
  private say(message: string) {
    this.status.textContent = message;
    this.status.hidden = false;
  }

  private async run(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      return true;
    } catch (error) {
      console.warn('Backup:', error);
      this.say(String(error));
      this.status.scrollIntoView({ block: 'center' }); // Os botões ficam longe, mais abaixo
      window.notifications.show('Não deu certo. Veja o motivo na página.', 'error');
      return false;
    }
  }

  private async create() {
    this.say('Fazendo o backup...');
    await this.run(async () => {
      const { name, sent, warning } = await makeBackup();
      if (warning) throw warning;
      this.say(`Backup salvo ${sent ? 'neste computador e no GitHub' : 'neste computador'}: ${name}`);
      window.notifications.show('Backup salvo', 'success');
    });
  }

  private async pick() {
    await this.run(async () => {
      const backup = await invoke<Backup | null>('backup_pick');
      if (backup) this.ask(backup);
    });
  }

  private refresh() {
    return this.run(async () => {
      const backups = await invoke<Backup[]>('backup_list');
      this.list.replaceChildren(backups.length > 0
        ? el('ul', 'panel', ...backups.map(backup => this.renderBackup(backup)))
        : el('p', 'empty', 'Nenhum backup ainda.'));
    });
  }

  private renderBackup(backup: Backup): HTMLElement {
    return el('li', '',
      el('div', '', el('div', 'name', backup.name), el('div', 'details', details(backup))),
      el('div', 'actions',
        button('Mostrar na pasta', () => this.run(() => invoke('backup_reveal', { path: backup.path })), 'btn btn-small', 'folder-open'),
        button('Restaurar', () => this.ask(backup), 'btn btn-small', 'history')));
  }

  private async renderCloud() {
    await this.run(async () => {
      const repo = await invoke<string | null>('cloud_status');
      this.cloud.replaceChildren(el('h3', '', 'Cópia no GitHub'), repo ? this.renderConnected(repo) : this.renderSetup());
    });
  }

  private openPage(page: 'repo' | 'token' | 'backups') {
    return this.run(() => invoke('cloud_open_page', { page }));
  }

  private renderSetup(): HTMLElement {
    const repo = el('input');
    repo.id = 'repo';
    repo.placeholder = 'usuario/mugenos-backup';
    const token = el('input');
    token.id = 'token';
    token.type = 'password';
    const connect = el('button', 'btn btn-primary', 'Conectar');
    connect.type = 'submit';
    const field = (label: string, input: HTMLInputElement) => {
      input.required = true;
      input.autocomplete = 'off';
      input.spellcheck = false;
      const text = el('label', '', label);
      text.htmlFor = input.id;
      return el('div', 'form-group', text, input);
    };
    const form = el('form', 'panel',
      el('p', '', 'Com um repositório privado conectado, todo backup vai também para lá. O app recusa um repositório público.'),
      el('ol', '',
        el('li', '', el('span', '', 'Crie o repositório privado e marque a opção de adicionar um README.'),
          button('Criar repositório', () => this.openPage('repo'), 'btn btn-small', 'external-link')),
        el('li', '', el('span', '', 'Crie o token: em Repository access, escolha Only select repositories e marque só esse repositório.'),
          button('Criar token', () => this.openPage('token'), 'btn btn-small', 'external-link')),
        el('li', '', 'Preencha os dois campos e conecte.')),
      el('div', 'form-row', field('Repositório', repo), field('Token', token)),
      el('p', 'details', 'O token fica no Gerenciador de Credenciais do Windows e não entra no backup.'),
      el('div', 'actions', connect));
    onSubmit(form, async () => {
      connect.disabled = true;
      connect.textContent = 'Conectando...';
      await this.run(async () => {
        await invoke('cloud_connect', { repo: repo.value, token: token.value });
        window.notifications.show('GitHub conectado', 'success');
        await this.renderCloud();
      });
      connect.disabled = false;
      connect.textContent = 'Conectar';
    });
    return form;
  }

  private renderConnected(repo: string): HTMLElement {
    const list = el('div', '', el('p', 'details', 'Procurando os backups...'));
    const refresh = () => this.run(async () => {
      // Se falhar, a lista não pode ficar dizendo que ainda procura.
      list.replaceChildren();
      const backups = await invoke<CloudBackup[]>('cloud_list');
      list.replaceChildren(backups.length > 0
        ? el('ul', '', ...backups.map(backup => el('li', '',
          el('div', '', el('div', 'name', backup.name), el('div', 'details', details(backup))),
          button('Restaurar', () => this.run(async () => {
            this.say('Baixando o backup...');
            const local = await invoke<Backup>('cloud_download', { id: backup.id, name: backup.name });
            this.say('Backup baixado. Confirme a restauração.');
            await this.refresh();
            this.ask(local);
          }), 'btn btn-small', 'history'))))
        : el('p', 'empty', 'Nenhum backup enviado ainda.'));
    });
    void refresh();
    return el('section', 'panel',
      el('p', '', 'Conectado a ', el('strong', '', repo), '. Todo backup também vai para lá, e o app confere antes se o repositório é privado.'),
      el('div', 'actions',
        button('Ver no GitHub', () => this.openPage('backups'), 'btn', 'external-link'),
        button('Desconectar', () => this.run(async () => {
          await invoke('cloud_disconnect');
          await this.renderCloud();
        }), 'btn', 'unlink')),
      list);
  }

  /** Restaurar troca tudo, então pede uma confirmação antes. */
  private ask(backup: Backup) {
    const cancel = button('Cancelar', () => this.confirmation.replaceChildren(), 'btn');
    const confirm = button('Sim, restaurar', async () => {
      cancel.disabled = confirm.disabled = true;
      this.say('Restaurando... O app vai abrir de novo.');
      // Quando dá certo, o app reinicia e esta página deixa de existir.
      if (!await this.run(() => invoke('backup_restore', { path: backup.path }))) {
        this.confirmation.replaceChildren();
        await this.refresh();
      }
    }, 'btn btn-danger');
    const panel = el('section', 'panel confirm',
      el('p', '', 'Restaurar ', el('strong', '', backup.name), ` (${details(backup)})?`),
      el('p', '', 'Tudo que está nos módulos agora será trocado pelo que está no backup. Antes, o app guarda os dados atuais em outro zip. Ele vai fechar, encerrar os terminais e abrir de novo.'),
      el('div', 'actions', confirm, cancel));
    panel.style.marginTop = '16px';
    this.confirmation.replaceChildren(panel);
    cancel.focus();
    panel.scrollIntoView({ block: 'nearest' });
  }
}
customElements.define('backup-settings', BackupSettings);
