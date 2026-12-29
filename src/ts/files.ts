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
    return this.rows.filter(row => row.parentId === parentId).map(({ id, name, type, content }) =>
      type === 'folder' ? { id, name, type, children: this.getTree(id) } : { id, name, type, content });
  }

  getById(id: string): FileNode | undefined {
    return this.rows.find(row => row.id === id && row.type === 'file');
  }

  /** Arquivos dentro de uma pasta, contando as pastas internas. */
  countFiles(folderId: string): number {
    return this.rows.filter(row => row.parentId === folderId)
      .reduce((total, row) => total + (row.type === 'folder' ? this.countFiles(row.id) : 1), 0);
  }

  /** Outro item com o mesmo nome no mesmo lugar. */
  isNameTaken(name: string, id?: string): boolean {
    const parentId = this.rows.find(row => row.id === id)?.parentId;
    return this.rows.some(row => row.id !== id && row.parentId === parentId && row.name.toLowerCase() === name.toLowerCase());
  }

  /** "Sem título.md" ou, se já existir, "Sem título 2.md". */
  freeName(): string {
    let name = 'Sem título.md';
    for (let number = 2; this.isNameTaken(name); number++) name = `Sem título ${number}.md`;
    return name;
  }

  async add(name: string, content: string): Promise<FileNode> {
    const file: FileRow = { id: crypto.randomUUID(), name, type: 'file', content };
    await execute("INSERT INTO files (id, name, type, content) VALUES ($1, $2, 'file', $3)", [file.id, name, content]);
    this.show([...this.rows, file]);
    return file;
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
