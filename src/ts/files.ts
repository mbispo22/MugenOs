import { execute, select } from './db.ts';

export interface FileNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  children?: FileNode[];
}

type FileRow = Omit<FileNode, 'children'> & {
  parentId?: string;
  /** Quando foi para a Lixeira. Só o item apagado tem a data: o que está dentro de uma pasta vai com ela. */
  deletedAt?: string;
};

/** Texto que um arquivo já teve. */
export interface FileVersion {
  id: string;
  content: string;
  savedAt: string;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ago = (time: number) => new Date(Date.now() - time).toISOString();

/** Depois deste prazo, o que está na Lixeira some de vez. */
export const TRASH_DAYS = 30;
/** Quem escreve sem parar ganha uma versão a cada intervalo destes. */
const VERSION_INTERVAL = 10 * MINUTE;
/** As versões dos últimos dias ficam todas. Das mais antigas, fica a última de cada dia. */
const VERSION_DAYS = 2;
const MAX_VERSIONS = 60;

/** O item e tudo o que está dentro dele. */
const INSIDE = `WITH RECURSIVE inside (id) AS (
  SELECT $1 UNION ALL SELECT files.id FROM files JOIN inside ON files.parent_id = inside.id)`;

class FilesStore extends EventTarget {
  private rows: FileRow[] = [];

  async load() {
    this.rows = await select<FileRow>('SELECT id, parent_id AS parentId, name, type, content, deleted_at AS deletedAt FROM files ORDER BY rowid');
  }

  // Chamado só depois de gravar: se o banco falhar, nada muda na tela
  private show(rows: FileRow[]) {
    this.rows = rows;
    this.dispatchEvent(new CustomEvent('change'));
  }

  getTree(parentId?: string): FileNode[] {
    // Sem a extensão, "nota.md" vem antes de "nota 2.md"
    const stem = (row: FileRow) => row.name.replace(/\.[^.]+$/, '');
    // Pastas primeiro e depois arquivos, em ordem alfabética
    const rows = this.rows.filter(row => row.parentId === parentId && !row.deletedAt).sort((a, b) =>
      a.type === b.type ? stem(a).localeCompare(stem(b), 'pt-BR', { numeric: true }) : a.type === 'folder' ? -1 : 1);
    return rows.map(({ id, name, type, content }) =>
      type === 'folder' ? { id, name, type, children: this.getTree(id) } : { id, name, type, content });
  }

  getById(id: string): FileNode | undefined {
    const item = this.getItem(id);
    return item?.type === 'file' ? item : undefined;
  }

  /** Arquivo ou pasta, desde que não esteja na Lixeira. */
  getItem(id: string): FileNode | undefined {
    return this.isTrashed(id) ? undefined : this.rows.find(row => row.id === id);
  }

  private isTrashed(id: string): boolean {
    return [id, ...this.foldersAround(id)].some(around => this.rows.find(row => row.id === around)?.deletedAt);
  }

  /** O que está na Lixeira, do último apagado ao primeiro. */
  getTrash(): FileNode[] {
    return this.rows.filter(row => row.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!));
  }

  /** Pasta com esse nome dentro de outra, ou na raiz. */
  findFolder(name: string, parentId?: string): string | undefined {
    return this.rows.find(row => row.type === 'folder' && !row.deletedAt && row.parentId === parentId && row.name === name)?.id;
  }

  findFile(name: string, parentId?: string): string | undefined {
    return this.rows.find(row => row.type === 'file' && !row.deletedAt && row.parentId === parentId && row.name === name)?.id;
  }

  /** Arquivos dentro de uma pasta, contando as pastas internas. */
  countFiles(folderId: string): number {
    return this.rows.filter(row => row.parentId === folderId && !row.deletedAt)
      .reduce((total, row) => total + (row.type === 'folder' ? this.countFiles(row.id) : 1), 0);
  }

  parentOf(id: string): string | undefined {
    return this.rows.find(row => row.id === id)?.parentId;
  }

  /** Pastas em volta de um item, da mais próxima até a raiz. */
  foldersAround(id: string): string[] {
    const parentId = this.parentOf(id);
    return parentId ? [parentId, ...this.foldersAround(parentId)] : [];
  }

  /** Já existe outro item com esse nome na pasta (ou na raiz, sem pasta). */
  isNameTaken(name: string, parentId?: string, exceptId?: string): boolean {
    return this.rows.some(row => row.id !== exceptId && !row.deletedAt && row.parentId === parentId && row.name.toLowerCase() === name.toLowerCase());
  }

  /** "Sem título.md" ou, se já existir na pasta, "Sem título 2.md". */
  freeName(parentId?: string, base = 'Sem título'): string {
    return this.uniqueName(`${base}.md`, parentId);
  }

  private uniqueName(name: string, parentId?: string): string {
    const [, stem, extension] = name.match(/^(.*?)(\.[^.]+)?$/)!;
    let unique = name;
    for (let number = 2; this.isNameTaken(unique, parentId); number++) unique = `${stem} ${number}${extension ?? ''}`;
    return unique;
  }

  async add(type: FileNode['type'], name: string, parentId?: string, content = ''): Promise<string> {
    const row: FileRow = { id: crypto.randomUUID(), parentId, name, type, content: type === 'file' ? content : undefined };
    await execute('INSERT INTO files (id, parent_id, name, type, content) VALUES ($1, $2, $3, $4, $5)',
      [row.id, parentId, name, type, row.content]);
    this.show([...this.rows, row]);
    return row.id;
  }

  async move(id: string, parentId?: string) {
    await execute('UPDATE files SET parent_id = $2 WHERE id = $1', [id, parentId]);
    this.show(this.rows.map(row => row.id === id ? { ...row, parentId } : row));
  }

  /** Com `replacing`, o texto de antes sempre vira uma versão. */
  async updateContent(id: string, content: string, replacing = false) {
    await this.keepVersion(id, content, replacing);
    await execute('UPDATE files SET content = $2 WHERE id = $1', [id, content]);
    this.show(this.rows.map(row => row.id === id ? { ...row, content } : row));
  }

  async rename(id: string, name: string) {
    await execute('UPDATE files SET name = $2 WHERE id = $1', [id, name]);
    this.show(this.rows.map(row => row.id === id ? { ...row, name } : row));
  }

  /**
   * Guarda o texto que está para ser trocado. O salvamento é a cada pausa na digitação, então
   * só entra uma versão por intervalo, ou quando mais da metade do texto some de uma vez.
   */
  private async keepVersion(id: string, next: string, always: boolean) {
    const old = this.rows.find(row => row.id === id)?.content ?? '';
    if (!old.trim() || old === next) return;
    const since = always || next.length < old.length / 2 ? new Date().toISOString() : ago(VERSION_INTERVAL);
    await execute(`
      INSERT INTO file_versions (id, file_id, content, saved_at)
      SELECT $1, $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM file_versions WHERE file_id = $2 AND saved_at >= $5)`,
      [crypto.randomUUID(), id, old, new Date().toISOString(), since]);
    await execute(`
      DELETE FROM file_versions WHERE file_id = $1 AND id NOT IN (
        SELECT id FROM (
          SELECT id, saved_at,
                 row_number() OVER (PARTITION BY substr(saved_at, 1, 10) ORDER BY saved_at DESC) AS of_day,
                 row_number() OVER (ORDER BY saved_at DESC) AS newest
          FROM file_versions WHERE file_id = $1)
        WHERE newest <= $3 AND (of_day = 1 OR saved_at >= $2))`,
      [id, ago(VERSION_DAYS * DAY), MAX_VERSIONS]);
  }

  /** Lidas só quando a pessoa pede, da mais nova à mais antiga. */
  getVersions(id: string): Promise<FileVersion[]> {
    return select<FileVersion>('SELECT id, content, saved_at AS savedAt FROM file_versions WHERE file_id = $1 ORDER BY saved_at DESC', [id]);
  }

  /** Leva um arquivo ou uma pasta inteira para a Lixeira. */
  async trash(id: string) {
    const deletedAt = new Date().toISOString();
    await execute('UPDATE files SET deleted_at = $2 WHERE id = $1', [id, deletedAt]);
    this.show(this.rows.map(row => row.id === id ? { ...row, deletedAt } : row));
  }

  /** Volta para a pasta de antes ou, se ela não existe mais, para a raiz. */
  async restore(id: string) {
    const row = this.rows.find(row => row.id === id)!;
    const parentId = row.parentId && this.getItem(row.parentId) ? row.parentId : undefined;
    const name = this.uniqueName(row.name, parentId);
    await execute('UPDATE files SET deleted_at = NULL, parent_id = $2, name = $3 WHERE id = $1', [id, parentId, name]);
    this.show(this.rows.map(old => old.id === id ? { ...old, deletedAt: undefined, parentId, name } : old));
  }

  /** Apaga de vez um item da Lixeira, com o que está dentro dele e as versões. */
  async purge(id: string) {
    // O que já estava na Lixeira por conta própria continua lá
    await execute(`${INSIDE} UPDATE files SET parent_id = NULL WHERE id <> $1 AND deleted_at IS NOT NULL AND parent_id IN (SELECT id FROM inside)`, [id]);
    await execute(`${INSIDE} DELETE FROM file_versions WHERE file_id IN (SELECT id FROM inside)`, [id]);
    await execute(`${INSIDE} DELETE FROM files WHERE id IN (SELECT id FROM inside)`, [id]);
    await this.load();
    this.show(this.rows);
  }

  /** O que passou do prazo na Lixeira. */
  async purgeOld() {
    const limit = ago(TRASH_DAYS * DAY);
    for (const row of this.rows.filter(row => row.deletedAt && row.deletedAt < limit)) await this.purge(row.id);
  }
}

export const filesStore = new FilesStore();
await filesStore.load();
