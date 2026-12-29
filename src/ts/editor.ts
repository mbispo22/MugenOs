import { invoke, isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { CodeEditor } from './code-editor.ts';
import { controlsSheet, fileViewerSheet, markdownSheet, repositorySidebarSheet } from './css.ts';
import { button, deleteButton, el, once, trySave } from './dom.ts';
import { filesStore, type FileNode } from './files.ts';
import { renderFile } from './markdown.ts';

declare global {
  interface WindowEventMap {
    /** Pedido para abrir um arquivo. */
    'open-file': CustomEvent<{ id: string; editing: boolean }>;
    /** O arquivo que está aberto agora, ou null. */
    'file-opened': CustomEvent<{ id: string | null }>;
  }
}

const icon = (path: string) => `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3">${path}</svg>`;
const FILE_ICON = icon('<path d="M9 1.8H4v12.4h8V4.8L9 1.8Zm0 0v3h3"/>');
const FOLDER_ICON = icon('<path d="M1.8 3.3h4.4l1.4 1.6h6.6v8H1.8v-9.6Z"/>');
const TRASH_ICON = icon('<path d="M2.5 4.2h11M6 4V2.3h4V4M4 4.4l.6 9.3h6.8l.6-9.3M6.8 6.8v4.4M9.2 6.8v4.4"/>');
const PLUS_ICON = icon('<path d="M8 3v10M3 8h10"/>');
const NEW_FOLDER_ICON = icon('<path d="M1.8 3.3h4.4l1.4 1.6h6.6v8H1.8v-9.6ZM8 7v4M6 9h4"/>');
const PENCIL_ICON = icon('<path d="m2.5 13.5.7-3L10.5 3.2l2.3 2.3-7.3 7.3-3 .7Z"/>');
const IMPORT_ICON = icon('<path d="M8 10.2v-8M4.8 5 8 1.8 11.2 5M2.5 9.5v4h11v-4"/>');
const CHEVRON = icon('<path d="M6 4l4 4-4 4"/>');
const COPY_ICON = icon('<path d="M5.5 5.5h8v8h-8zM10.5 5V2.5h-8v8H5"/>');
const SAVE_ICON = icon('<path d="M8 2v8M4.8 7 8 10.2 11.2 7M2.5 13.5h11"/>');
const SPLIT_ICONS = [
  icon('<path d="M2 2.500h12v11H2z"/>'),
  icon('<path d="M2 2.500h12v11H2zM8 2.500v11"/>'),
  icon('<path d="M2 2.500h12v11H2zM8 2.500v6.500M2 9h12"/>')
];
const SPLIT_LABELS = ['Tela única', 'Dividir em 2: texto e resultado', 'Dividir em 3: texto, resultado e terminal'];

const SAVE_DELAY = 400;
const SPLIT_KEY = 'mugenEditorSplit';

const requestOpen = (id: string, editing = false) =>
  window.dispatchEvent(new CustomEvent('open-file', { detail: { id, editing } }));

const CLOSED_KEY = 'mugenEditorClosedFolders';

const createFileIn = (parentId?: string) => trySave(async () => {
  requestOpen(await filesStore.add('file', filesStore.freeName(parentId), parentId), true);
});
const createFile = once(() => createFileIn());

const ROOT = 'raiz';
const EXTENSION = /\.(md|markdown|txt)$/i;

/** O Editor trabalha só com .md: "nota" e "nota.txt" viram "nota.md". */
const markdownName = (name: string) => /\.(md|markdown)$/i.test(name) ? name : `${name.replace(EXTENSION, '')}.md`;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.error(error);
    window.notifications.show('Não foi possível copiar', 'error');
    return false;
  }
}

async function exportFile(format: 'md' | 'pdf', fileName: string, content: string) {
  if (!isTauri()) {
    window.notifications.show('Exportar funciona só no aplicativo.', 'info');
    return;
  }
  const name = fileName.replace(EXTENSION, '');
  // O WebView imprime a página inteira; print.css deixa só este elemento
  const page = el('article', 'markdown print-page');
  try {
    let saved: string;
    if (format === 'md') {
      saved = await invoke<string>('export_markdown', { name, content });
    } else {
      renderFile(page, fileName, content);
      document.body.append(page);
      saved = await invoke<string>('export_pdf', { name });
    }
    window.notifications.show(`Salvo em Downloads: ${saved}`, 'success');
  } catch (error) {
    console.error(error);
    window.notifications.show('Não foi possível exportar o arquivo', 'error');
  } finally {
    page.remove();
  }
}

async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes); // Arquivos antigos do Windows
  }
  return text.replace(/\r\n?/g, '\n');
}

/** Copia arquivos .md do computador para dentro do Editor. Os originais não mudam. */
async function importFiles(files: File[], parentId?: string) {
  const accepted = files.filter(file => /\.(md|markdown)$/i.test(file.name));
  if (accepted.length < files.length) window.notifications.show('O Editor importa só arquivos .md', 'warning');
  let first: string | undefined;
  let total = 0;
  const saved = await trySave(async () => {
    for (const file of accepted) {
      const content = await readText(file);
      const name = filesStore.freeName(parentId, file.name.replace(EXTENSION, ''));
      const id = await filesStore.add('file', name, parentId, content);
      first ??= id;
      total++;
    }
  });
  if (first) requestOpen(first);
  if (saved && total) window.notifications.show(total === 1 ? 'Arquivo importado' : `${total} arquivos importados`, 'success');
}

function iconButton(svg: string, label: string, key: string, onClick: () => unknown, className = ''): HTMLButtonElement {
  const element = el('button', `icon-btn ${className}`);
  element.type = 'button';
  element.innerHTML = svg;
  element.title = label;
  element.dataset.key = key;
  element.setAttribute('aria-label', label);
  element.addEventListener('click', once(onClick));
  return element;
}

/** Nome sendo digitado na lista: de uma pasta nova (sem id) ou de um item que já existe. */
interface Naming {
  type: FileNode['type'];
  id?: string;
  parentId?: string;
  input: HTMLInputElement;
}

class RepositorySidebar extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private list = el('ul', 'file-tree');
  private openId: string | null = null;
  private deletingId: string | null = null;
  private naming: Naming | null = null;
  private draggingId: string | null = null;
  private rendering = false;
  private picker = el('input');
  private importTo?: string;
  private closed = new Set<string>(JSON.parse(sessionStorage.getItem(CLOSED_KEY) ?? '[]') as string[]);

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, repositorySidebarSheet];
    const importBtn = el('button', 'btn btn-small');
    importBtn.id = 'importBtn';
    importBtn.type = 'button';
    importBtn.title = 'Importar arquivos .md para a Raiz';
    importBtn.innerHTML = `${IMPORT_ICON}Importar`;
    importBtn.addEventListener('click', () => this.chooseImport());
    this.picker.type = 'file';
    this.picker.id = 'importInput';
    this.picker.accept = '.md,.markdown';
    this.picker.multiple = true;
    this.picker.hidden = true;
    this.picker.addEventListener('change', () => {
      const files = [...this.picker.files ?? []];
      this.picker.value = ''; // Para poder escolher o mesmo arquivo de novo
      void importFiles(files, this.importTo);
    });
    this.root.replaceChildren(el('div', 'sidebar-header', el('span', '', 'Arquivos'), importBtn), this.list, this.picker);
    this.list.addEventListener('contextmenu', event => this.openMenu(event));
    this.acceptDrop(this.list);
    this.render();
    filesStore.addEventListener('change', () => this.render());
    window.addEventListener('file-opened', event => {
      this.openId = event.detail.id;
      // O arquivo aberto precisa aparecer na lista
      if (this.openId) for (const folder of [ROOT, ...filesStore.foldersAround(this.openId)]) this.closed.delete(folder);
      this.saveClosed();
      this.render();
    });
  }

  private render() {
    // O salvamento automático redesenha a lista; o foco volta para onde estava
    const focused = (this.root.activeElement as HTMLElement | null)?.dataset.key;
    this.rendering = true;
    const items = this.renderFolder(undefined, filesStore.getTree());
    const row = el('li', '', this.renderRoot());
    if (!this.closed.has(ROOT)) row.append(el('ul', 'nested', ...(items.length ? items : [el('li', 'empty', 'Nenhum arquivo ainda.')])));
    this.list.replaceChildren(row);
    if (focused) this.focusKey(focused);
    this.rendering = false;
  }

  private focusKey(key: string) {
    this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
  }

  private renderFolder(id: string | undefined, items: FileNode[]): HTMLElement[] {
    const rows = items.map(item => {
      const row = el('li', '', this.deletingId === item.id ? this.renderConfirmation(item) : this.renderItem(item));
      if (item.type === 'folder' && !this.closed.has(item.id)) row.append(el('ul', 'nested', ...this.renderFolder(item.id, item.children ?? [])));
      if (item.type === 'folder') this.acceptDrop(row, item.id);
      return row;
    });
    const naming = this.naming;
    return naming && !naming.id && naming.parentId === id ? [el('li', '', this.renderNaming(naming)), ...rows] : rows;
  }

  /** A Raiz não é uma pasta gravada: ela mostra o que não está em pasta nenhuma. */
  private renderRoot(): HTMLElement {
    const label = el('button', 'file-item folder');
    label.type = 'button';
    label.dataset.key = `open-${ROOT}`;
    label.innerHTML = CHEVRON + FOLDER_ICON;
    label.append(el('span', 'name', 'Raiz'));
    label.setAttribute('aria-expanded', String(!this.closed.has(ROOT)));
    label.addEventListener('click', () => this.toggle(ROOT));
    const addFolder = iconButton(NEW_FOLDER_ICON, 'Nova pasta', 'new-folder', () => this.startNaming('folder'));
    addFolder.id = 'newFolderBtn';
    const addFile = iconButton(PLUS_ICON, 'Novo arquivo', 'new-file', createFile);
    addFile.id = 'newFileBtn';
    return el('div', 'row', label, addFolder, addFile);
  }

  private renderNaming(naming: Naming): HTMLElement {
    const row = el('div', 'file-item naming', naming.input);
    row.insertAdjacentHTML('afterbegin', naming.type === 'folder' ? FOLDER_ICON : FILE_ICON);
    return row;
  }

  private renderItem(item: FileNode): HTMLElement {
    const isFile = item.type === 'file';
    if (this.naming?.id === item.id) return this.renderNaming(this.naming);

    const label = el('button', `file-item ${item.type}`);
    label.type = 'button';
    label.title = item.name;
    label.dataset.id = item.id;
    label.dataset.key = `open-${item.id}`;
    label.innerHTML = isFile ? FILE_ICON : CHEVRON + FOLDER_ICON;
    label.append(el('span', 'name', item.name));
    if (!isFile) label.setAttribute('aria-expanded', String(!this.closed.has(item.id)));
    label.addEventListener('click', () => isFile ? requestOpen(item.id) : this.toggle(item.id));
    label.addEventListener('keydown', event => {
      if (event.key === 'Delete') this.askToDelete(item.id);
      if (event.key === 'F2') this.rename(item);
    });

    const row = el('div', `row ${this.openId === item.id ? 'active' : ''}`, label);
    if (!isFile) {
      row.append(
        iconButton(PENCIL_ICON, `Renomear ${item.name}`, `rename-${item.id}`, () => this.rename(item), 'extra'),
        iconButton(NEW_FOLDER_ICON, `Nova pasta em ${item.name}`, `folder-${item.id}`, () => this.startNaming('folder', item.id), 'extra'),
        iconButton(PLUS_ICON, `Novo arquivo em ${item.name}`, `file-${item.id}`, () => createFileIn(item.id)));
    }
    row.append(iconButton(TRASH_ICON, `Apagar ${item.name}`, `delete-${item.id}`, () => this.askToDelete(item.id), 'delete'));

    row.draggable = true;
    row.addEventListener('dragstart', event => {
      this.draggingId = item.id;
      event.dataTransfer!.effectAllowed = 'move';
      event.dataTransfer!.setData('text/plain', item.name);
    });
    row.addEventListener('dragend', () => { this.draggingId = null; });
    return row;
  }

  private rename(item: FileNode) {
    this.startNaming(item.type, filesStore.parentOf(item.id), item);
  }

  private chooseImport(parentId?: string) {
    this.importTo = parentId;
    this.picker.click();
  }

  /** Menu do botão direito. Fora de um item, vale para a Raiz. */
  private openMenu(event: MouseEvent) {
    const target = event.target as Element;
    if (target.closest('input, .confirm')) return; // No campo de nome, fica o menu de colar
    event.preventDefault();
    const id = target.closest('.row')?.querySelector<HTMLElement>('[data-id]')?.dataset.id;
    const item = id ? filesStore.getItem(id) : undefined;
    const folderId = item?.type === 'folder' ? item.id : undefined;
    const content = item?.content ?? '';

    const actions: [string, () => unknown][] = item?.type === 'file'
      ? [
          ['Abrir', () => requestOpen(item.id)],
          ['Editar', () => requestOpen(item.id, true)],
          ['Copiar texto', async () => { if (await copyText(content)) window.notifications.show('Texto copiado', 'success'); }],
          ['Exportar .md', () => exportFile('md', item.name, content)],
          ['Exportar .pdf', () => exportFile('pdf', item.name, content)]
        ]
      : [
          ['Novo arquivo', () => createFileIn(folderId)],
          ['Nova pasta', () => this.startNaming('folder', folderId)],
          ['Importar .md', () => this.chooseImport(folderId)]
        ];
    if (item) {
      if (filesStore.parentOf(item.id)) actions.push(['Mover para a Raiz', () => this.move(item.id)]);
      actions.push(['Renomear', () => this.rename(item)], ['Apagar', () => this.askToDelete(item.id)]);
    }

    const menu = el('div', 'menu');
    menu.popover = 'auto'; // Fecha sozinho com Esc ou um clique fora
    menu.setAttribute('role', 'menu');
    menu.append(...actions.map(([label, run]) => {
      const option = el('button', label === 'Apagar' ? 'danger' : '', label);
      option.type = 'button';
      option.setAttribute('role', 'menuitem');
      option.addEventListener('click', () => {
        menu.hidePopover();
        void run();
      });
      return option;
    }));
    menu.addEventListener('toggle', toggled => { if ((toggled as ToggleEvent).newState === 'closed') menu.remove(); });
    menu.addEventListener('keydown', key => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[key.key];
      if (!step) return;
      key.preventDefault();
      const options = [...menu.children] as HTMLElement[];
      options[(options.indexOf(this.root.activeElement as HTMLElement) + step + options.length) % options.length].focus();
    });
    this.root.append(menu);
    menu.showPopover();
    menu.style.left = `${Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)}px`;
    menu.style.top = `${Math.max(8, Math.min(event.clientY, innerHeight - menu.offsetHeight - 8))}px`;
    (menu.firstElementChild as HTMLElement).focus();
  }

  private toggle(id: string) {
    if (!this.closed.delete(id)) this.closed.add(id);
    this.saveClosed();
    this.render();
  }

  private saveClosed() {
    sessionStorage.setItem(CLOSED_KEY, JSON.stringify([...this.closed]));
  }

  /** Abre o campo de nome: de uma pasta nova dentro de parentId ou do item indicado. */
  private startNaming(type: FileNode['type'], parentId?: string, item?: FileNode) {
    const label = type === 'folder' ? 'Nome da pasta' : 'Novo nome do arquivo';
    const input = el('input');
    input.value = item?.name ?? '';
    input.placeholder = label;
    input.spellcheck = false;
    input.dataset.key = 'naming';
    input.setAttribute('aria-label', label);
    const naming: Naming = { type, id: item?.id, parentId, input };
    const commit = once(() => this.commitNaming(naming));
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') void commit();
      if (event.key === 'Escape') this.stopNaming();
    });
    // Redesenhar a lista também tira o foco do campo, mas não é a pessoa saindo dele
    input.addEventListener('blur', () => { if (!this.rendering) void commit(); });
    this.naming = naming;
    if (!item) this.closed.delete(parentId ?? ROOT);
    this.saveClosed();
    this.render();
    input.focus();
    input.setSelectionRange(0, type === 'file' ? input.value.replace(EXTENSION, '').length : input.value.length);
  }

  private stopNaming() {
    this.naming = null;
    this.render();
  }

  private async commitNaming({ type, id, parentId, input }: Naming) {
    if (this.naming?.input !== input) return;
    const typed = input.value.trim();
    const name = type === 'file' && typed && typed !== filesStore.getItem(id!)?.name ? markdownName(typed) : typed;
    if (!name) {
      this.stopNaming();
      return;
    }
    if (filesStore.isNameTaken(name, parentId, id)) {
      window.notifications.show('Já existe um item com esse nome', 'error');
      return;
    }
    if (await trySave(() => id ? filesStore.rename(id, name) : filesStore.add('folder', name, parentId))
      && this.naming?.input === input) this.stopNaming();
  }

  /** Recebe um item arrastado. Sem folderId, ele vai para a raiz. */
  private acceptDrop(target: HTMLElement, folderId?: string) {
    const canDrop = () => {
      const id = this.draggingId;
      // Uma pasta não pode ir para dentro dela mesma
      return id && id !== folderId && !(folderId && filesStore.foldersAround(folderId).includes(id));
    };
    const hasFiles = (event: DragEvent) => !this.draggingId && event.dataTransfer?.types.includes('Files');
    target.addEventListener('dragover', event => {
      if (!this.draggingId && !hasFiles(event)) return;
      event.stopPropagation(); // Vale a pasta mais interna sob o mouse
      this.root.querySelectorAll('.drop').forEach(other => { if (other !== target) other.classList.remove('drop'); });
      if (this.draggingId && !canDrop()) return;
      event.preventDefault();
      target.classList.add('drop');
    });
    target.addEventListener('dragleave', event => {
      if (!target.contains(event.relatedTarget as Node | null)) target.classList.remove('drop');
    });
    target.addEventListener('drop', event => {
      if (!this.draggingId && !hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      target.classList.remove('drop');
      if (!this.draggingId) void importFiles([...event.dataTransfer!.files], folderId);
      else if (canDrop()) void this.move(this.draggingId, folderId);
    });
  }

  private async move(id: string, folderId?: string) {
    if (filesStore.parentOf(id) === folderId) return;
    const name = filesStore.getItem(id)?.name ?? '';
    if (filesStore.isNameTaken(name, folderId, id)) {
      window.notifications.show('Já existe um item com esse nome na pasta', 'error');
      return;
    }
    await trySave(() => filesStore.move(id, folderId));
  }

  private renderConfirmation(item: FileNode): HTMLElement {
    const count = item.type === 'folder' ? filesStore.countFiles(item.id) : 0;
    const inside = count === 1 ? ' e o arquivo dentro dela' : count > 1 ? ` e os ${count} arquivos dentro dela` : '';
    const confirm = button('Sim, apagar', () => trySave(() => filesStore.delete(item.id)), 'btn btn-small btn-danger');
    confirm.dataset.key = `confirm-${item.id}`;
    const cancel = button('Cancelar', () => {
      this.deletingId = null;
      this.render();
      this.focusKey(`delete-${item.id}`);
    });
    cancel.dataset.key = `cancel-${item.id}`;
    const box = el('div', 'confirm', el('p', '', `Apagar ${item.name}${inside}?`), el('div', 'confirm-actions', confirm, cancel));
    box.addEventListener('keydown', event => { if (event.key === 'Escape') cancel.click(); });
    return box;
  }

  private askToDelete(id: string) {
    this.deletingId = id;
    this.render();
    this.focusKey(`cancel-${id}`);
  }
}
customElements.define('repository-sidebar', RepositorySidebar);

class FileViewer extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private editor!: CodeEditor;
  private fileId: string | null = null;
  private editing = false;
  private split = 1;
  private savedText = '';
  private shownName = '';
  private saveTimer = 0;
  private naming: Promise<boolean> | null = null;

  connectedCallback() {
    this.root.adoptedStyleSheets = [controlsSheet, markdownSheet, fileViewerSheet];
    this.root.innerHTML = `
      <div class="container">
        <div class="header">
          <span class="title" id="title"></span>
          <input id="fileName" class="name-input" aria-label="Nome do arquivo" spellcheck="false">
          <span class="status" id="status" role="status"></span>
          <div class="header-actions">
            <button type="button" class="btn btn-small" id="editBtn">Editar</button>
            <button type="button" class="btn btn-small btn-primary" id="saveBtn" title="O texto é salvo sozinho">Concluir</button>
            <button type="button" class="btn btn-small" id="copyBtn" title="Copiar o texto do arquivo">${COPY_ICON}<span>Copiar</span></button>
            <button type="button" class="btn btn-small" id="exportMd" title="Salvar em .md na pasta Downloads">${SAVE_ICON}.md</button>
            <button type="button" class="btn btn-small" id="exportPdf" title="Salvar em .pdf na pasta Downloads">${SAVE_ICON}.pdf</button>
            <span id="deleteSlot"></span>
          </div>
          <div class="splits" role="group" aria-label="Divisão da tela">
            ${SPLIT_ICONS.map((svg, index) => `<button type="button" data-split="${index + 1}" title="${SPLIT_LABELS[index]}" aria-label="${SPLIT_LABELS[index]}">${svg}</button>`).join('')}
          </div>
        </div>
        <div class="workspace">
          <div class="panes">
            <div class="source" id="source"></div>
            <div class="divider vertical" id="divideColumns" role="separator" aria-orientation="vertical" aria-label="Largura do texto" tabindex="0"></div>
            <div class="preview" id="preview" tabindex="0" role="region" aria-label="Resultado"><article class="markdown" id="content"></article></div>
          </div>
          <div class="empty-state" id="empty"><p>Selecione um arquivo ou crie um novo.</p><button type="button" class="btn" id="emptyNew">Novo arquivo</button></div>
          <div class="divider horizontal" id="divideRows" role="separator" aria-orientation="horizontal" aria-label="Altura do terminal" tabindex="0"></div>
          <div class="terminal" id="terminal"></div>
        </div>
        <div class="footer"><div class="stats" id="stats"></div></div>
      </div>`;

    this.editor = new CodeEditor(this.element('#source'), this.root, () => this.onInput());
    this.on('#editBtn', () => this.setEditing(true));
    this.on('#saveBtn', () => this.finish());
    this.on('#copyBtn', () => this.copy());
    this.on('#exportMd', () => this.export('md'));
    this.on('#exportPdf', () => this.export('pdf'));
    this.on('#emptyNew', createFile);
    this.root.querySelectorAll<HTMLElement>('[data-split]').forEach(option =>
      option.addEventListener('click', () => this.setSplit(Number(option.dataset.split))));

    const name = this.element<HTMLInputElement>('#fileName');
    name.addEventListener('change', () => void this.commitName());
    name.addEventListener('keydown', event => { if (event.key === 'Enter') this.editor.focus(); });

    this.setUpDivider(this.element('#divideColumns'), '--source-size');
    this.setUpDivider(this.element('#divideRows'), '--panes-size');
    this.followScroll();
    this.element('#preview').addEventListener('click', event => this.openLink(event));
    this.element('#preview').addEventListener('auxclick', event => this.openLink(event));

    window.addEventListener('open-file', event => void this.open(event.detail.id, event.detail.editing));
    filesStore.addEventListener('change', () => this.onStoreChange());
    window.addEventListener('blur', () => void this.save());
    window.addEventListener('keydown', event => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return;
      event.preventDefault(); // Senão o WebView tenta salvar a página
      void this.save();
    });
    // Trocar de módulo carrega outra página: espera gravar o que acabou de ser digitado
    document.addEventListener('click', event => {
      const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
      if (!link || event.composedPath().includes(this) || !this.isUnsaved()) return;
      event.preventDefault();
      void this.save().then(saved => { if (saved) location.href = link.href; });
    }, true);

    this.setSplit(Number(sessionStorage.getItem(SPLIT_KEY)) || 1);
  }

  private async open(id: string, editing: boolean) {
    if (id === this.fileId) {
      if (editing) this.setEditing(true);
      return;
    }
    if (!await this.save()) return; // O aviso já apareceu; trocar agora perderia o texto
    const file = filesStore.getById(id);
    if (!file) return;
    this.fileId = id;
    this.editing = editing;
    this.editor.open(file.content ?? '', !editing);
    this.savedText = this.editor.text; // O editor uniformiza as quebras de linha
    this.element('#status').textContent = '';
    this.element('#preview').scrollTop = 0;
    this.element('#deleteSlot').replaceChildren(deleteButton(() => trySave(() => filesStore.delete(id))));
    this.shownName = '';
    this.update();
    if (editing) {
      const name = this.element<HTMLInputElement>('#fileName');
      name.focus();
      name.setSelectionRange(0, file.name.replace(/\.[^.]+$/, '').length);
    }
    window.dispatchEvent(new CustomEvent('file-opened', { detail: { id } }));
  }

  private onStoreChange() {
    if (!this.fileId) return;
    if (filesStore.getById(this.fileId)) {
      this.update();
      return;
    }
    // O arquivo aberto foi apagado
    clearTimeout(this.saveTimer);
    this.fileId = null;
    this.editing = false;
    this.savedText = '';
    this.editor.open('', true);
    this.update();
    window.dispatchEvent(new CustomEvent('file-opened', { detail: { id: null } }));
  }

  private setEditing(editing: boolean) {
    this.editing = editing;
    this.editor.lock(!editing);
    this.update();
    if (editing) this.editor.focus();
  }

  private async finish() {
    if (!await this.commitName()) {
      this.element('#fileName').focus();
      return;
    }
    if (await this.save()) this.setEditing(false);
  }

  private setSplit(split: number) {
    this.split = split;
    sessionStorage.setItem(SPLIT_KEY, String(split));
    this.root.querySelectorAll<HTMLElement>('[data-split]').forEach(option =>
      option.setAttribute('aria-pressed', String(Number(option.dataset.split) === split)));
    this.update();
    if (split === 3) void this.showTerminal();
  }

  /** O PowerShell só abre quando a pessoa pede o terminal. Depois, ele continua ligado. */
  private async showTerminal() {
    await import('./terminal.ts');
    const slot = this.element('#terminal');
    if (!slot.firstChild) slot.append(document.createElement('terminal-panel'));
  }

  /** Ajusta a tela ao arquivo aberto, ao modo de edição e à divisão escolhida. */
  private update() {
    const file = this.fileId ? filesStore.getById(this.fileId) : undefined;
    const isSplit = this.split > 1;
    const show = (selector: string, visible: boolean) => { this.element(selector).hidden = !visible; };
    show('#title', !this.editing);
    show('#fileName', this.editing);
    show('#editBtn', !this.editing);
    show('#saveBtn', this.editing);
    show('#status', this.editing);
    show('.header-actions', !!file);
    show('.panes', !!file);
    show('#empty', !file);
    show('.footer', !!file);
    show('#source', this.editing || isSplit);
    show('#divideColumns', isSplit);
    show('#preview', !this.editing || isSplit);
    show('#divideRows', this.split === 3);
    show('#terminal', this.split === 3);
    this.element('#title').textContent = file?.name ?? 'Nenhum arquivo aberto';
    if (file && file.name !== this.shownName) {
      // Só quando o nome muda, para não apagar o que está sendo digitado no campo
      this.shownName = file.name;
      this.element<HTMLInputElement>('#fileName').value = file.name;
    }
    this.renderText();
  }

  private renderText() {
    const file = this.fileId ? filesStore.getById(this.fileId) : undefined;
    const text = this.editor.text;
    if (!this.element('#preview').hidden) {
      const content = this.element('#content');
      if (text.trim()) renderFile(content, file?.name ?? '', text);
      else content.replaceChildren(el('p', 'blank', 'Arquivo vazio'));
    }
    const count = (total: number, one: string, many: string) => el('span', '', `${total.toLocaleString('pt-BR')} ${total === 1 ? one : many}`);
    this.element('#stats').replaceChildren(
      count(text.length, 'caractere', 'caracteres'),
      count(text.trim() ? text.trim().split(/\s+/).length : 0, 'palavra', 'palavras'),
      count(text ? text.split('\n').length : 0, 'linha', 'linhas'));
  }

  private onInput() {
    this.renderText();
    this.element('#status').textContent = 'Salvando…';
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), SAVE_DELAY);
  }

  private isUnsaved(): boolean {
    return this.fileId !== null && this.editor.text !== this.savedText;
  }

  /** Grava o texto se ele mudou. Devolve false se o banco recusar. */
  private async save(): Promise<boolean> {
    clearTimeout(this.saveTimer);
    const id = this.fileId;
    const text = this.editor.text;
    if (id && this.isUnsaved()) {
      const saved = await trySave(async () => {
        await filesStore.updateContent(id, text);
        if (this.fileId === id) this.savedText = text;
      });
      if (!saved) {
        this.element('#status').textContent = 'Não salvo';
        return false;
      }
    }
    if (!this.isUnsaved()) this.element('#status').textContent = 'Salvo';
    return true;
  }

  /** Grava o nome digitado. O campo avisa ao perder o foco e o botão Concluir pede de novo. */
  private commitName(): Promise<boolean> {
    this.naming ??= this.rename().finally(() => { this.naming = null; });
    return this.naming;
  }

  private async rename(): Promise<boolean> {
    const id = this.fileId;
    const input = this.element<HTMLInputElement>('#fileName');
    const typed = input.value.trim();
    if (!id) return true;
    const isSame = typed === filesStore.getById(id)?.name;
    const name = typed && !isSame ? markdownName(typed) : typed;
    if (name === filesStore.getById(id)?.name) {
      input.value = name;
      return true;
    }
    if (!name || filesStore.isNameTaken(name, filesStore.parentOf(id), id)) {
      window.notifications.show(name ? 'Já existe um arquivo com esse nome' : 'Dê um nome ao arquivo', 'error');
      return false;
    }
    const saved = await trySave(() => filesStore.rename(id, name));
    if (saved && this.fileId === id) input.value = name;
    return saved;
  }

  private async copy() {
    if (!await copyText(this.editor.text)) return;
    const label = this.element('#copyBtn span');
    label.textContent = 'Copiado';
    setTimeout(() => { label.textContent = 'Copiar'; }, 1500);
  }

  private async export(format: 'md' | 'pdf') {
    if (!await this.commitName()) return;
    const file = this.fileId ? filesStore.getById(this.fileId) : undefined;
    if (file) await exportFile(format, file.name, this.editor.text);
  }

  /** Links abrem no navegador; dentro do app, eles tirariam a pessoa do MugenOs. */
  private openLink(event: MouseEvent) {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    event.preventDefault();
    if (!/^(https?|mailto):/i.test(link.getAttribute('href') ?? '')) return;
    if (!isTauri()) {
      window.open(link.href, '_blank', 'noopener');
      return;
    }
    openUrl(link.href).catch(error => {
      console.error(error);
      window.notifications.show('Não foi possível abrir o link', 'error');
    });
  }

  /** O resultado acompanha a rolagem do texto, na mesma proporção. */
  private followScroll() {
    // O CodeMirror troca o conteúdo, mas mantém o elemento que rola
    const source = this.editor.scroller;
    const preview = this.element('#preview');
    source.addEventListener('scroll', () => {
      const range = source.scrollHeight - source.clientHeight;
      if (preview.hidden || range <= 0) return;
      preview.scrollTop = source.scrollTop / range * (preview.scrollHeight - preview.clientHeight);
    });
  }

  /** Divisória que muda de lugar com o mouse ou com as setas. */
  private setUpDivider(divider: HTMLElement, property: string) {
    const isColumn = divider.classList.contains('vertical');
    const area = divider.parentElement!;
    const key = `mugenEditor${property}`;
    let size = Number(sessionStorage.getItem(key)) || (isColumn ? 50 : 62);
    const apply = (value: number) => {
      size = Math.min(80, Math.max(20, value));
      area.style.setProperty(property, `${size}%`);
      divider.setAttribute('aria-valuenow', String(Math.round(size)));
      sessionStorage.setItem(key, String(size));
    };
    apply(size);
    divider.addEventListener('pointerdown', event => {
      event.preventDefault();
      divider.setPointerCapture(event.pointerId);
    });
    divider.addEventListener('pointermove', event => {
      if (!divider.hasPointerCapture(event.pointerId)) return;
      const box = area.getBoundingClientRect();
      apply(isColumn ? (event.clientX - box.left) / box.width * 100 : (event.clientY - box.top) / box.height * 100);
    });
    divider.addEventListener('keydown', event => {
      const step = { ArrowLeft: -5, ArrowUp: -5, ArrowRight: 5, ArrowDown: 5 }[event.key];
      if (!step) return;
      event.preventDefault();
      apply(size + step);
    });
  }

  private on(selector: string, action: () => unknown) {
    this.element(selector).addEventListener('click', once(action));
  }

  private element<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }
}
customElements.define('file-viewer', FileViewer);

// A folha impressa no PDF fica fora dos componentes e usa os mesmos estilos de Markdown
document.adoptedStyleSheets.push(markdownSheet);

// Editor.html#arquivo-3 abre o arquivo escolhido em outra tela
function openFromHash() {
  const id = location.hash.match(/^#arquivo-(.+)$/)?.[1];
  if (id) requestOpen(id);
}
openFromHash();
window.addEventListener('hashchange', openFromHash);
