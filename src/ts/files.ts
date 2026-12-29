import { execute, select } from './db.ts';

export interface FileNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  children?: FileNode[];
}

type FileRow = Omit<FileNode, 'children'> & { parentId?: string };

class FilesStore extends EventTarget {
  private rows: FileRow[] = [];

  async load() {
    this.rows = await select<FileRow>('SELECT id, parent_id AS parentId, name, type, content FROM files ORDER BY rowid');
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
    const rows = this.rows.filter(row => row.parentId === parentId).sort((a, b) =>
      a.type === b.type ? stem(a).localeCompare(stem(b), 'pt-BR', { numeric: true }) : a.type === 'folder' ? -1 : 1);
    return rows.map(({ id, name, type, content }) =>
      type === 'folder' ? { id, name, type, children: this.getTree(id) } : { id, name, type, content });
  }

  getById(id: string): FileNode | undefined {
    return this.rows.find(row => row.id === id && row.type === 'file');
  }

  /** Arquivo ou pasta. */
  getItem(id: string): FileNode | undefined {
    return this.rows.find(row => row.id === id);
  }

  /** Arquivos dentro de uma pasta, contando as pastas internas. */
  countFiles(folderId: string): number {
    return this.rows.filter(row => row.parentId === folderId)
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
    return this.rows.some(row => row.id !== exceptId && row.parentId === parentId && row.name.toLowerCase() === name.toLowerCase());
  }

  /** "Sem título.md" ou, se já existir na pasta, "Sem título 2.md". */
  freeName(parentId?: string, base = 'Sem título'): string {
    let name = `${base}.md`;
    for (let number = 2; this.isNameTaken(name, parentId); number++) name = `${base} ${number}.md`;
    return name;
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

  async updateContent(id: string, content: string) {
    await execute('UPDATE files SET content = $2 WHERE id = $1', [id, content]);
    this.show(this.rows.map(row => row.id === id ? { ...row, content } : row));
  }

  async rename(id: string, name: string) {
    await execute('UPDATE files SET name = $2 WHERE id = $1', [id, name]);
    this.show(this.rows.map(row => row.id === id ? { ...row, name } : row));
  }

  /** Apaga um arquivo ou uma pasta com tudo o que está dentro. */
  async delete(id: string) {
    await execute(`
      WITH RECURSIVE inside (id) AS (
        SELECT $1 UNION ALL SELECT files.id FROM files JOIN inside ON files.parent_id = inside.id
      ) DELETE FROM files WHERE id IN (SELECT id FROM inside)`, [id]);
    const removed = new Set([id]);
    // Uma pasta interna pode vir antes ou depois da que a contém
    for (let size = 0; size !== removed.size;) {
      size = removed.size;
      for (const row of this.rows) if (row.parentId && removed.has(row.parentId)) removed.add(row.id);
    }
    this.show(this.rows.filter(row => !removed.has(row.id)));
  }
}

export const filesStore = new FilesStore();
await filesStore.load();
