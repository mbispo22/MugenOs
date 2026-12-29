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

  hasRootName(name: string): boolean {
    return this.rows.some(row => !row.parentId && row.name.toLowerCase() === name.toLowerCase());
  }

  async add(name: string, content: string): Promise<FileNode> {
    const file: FileRow = { id: crypto.randomUUID(), name, type: 'file', content };
    await execute("INSERT INTO files (id, name, type, content) VALUES ($1, $2, 'file', $3)", [file.id, name, content]);
    this.show([...this.rows, file]);
    return file;
  }

  async updateContent(id: string, content: string): Promise<FileNode> {
    const current = this.getById(id);
    if (!current) throw new Error(`Arquivo ${id} não encontrado`);
    await execute('UPDATE files SET content = $2 WHERE id = $1', [id, content]);
    const file = { ...current, content };
    this.show(this.rows.map(row => row.id === id ? file : row));
    return file;
  }
}

export const filesStore = new FilesStore();
await filesStore.load();
