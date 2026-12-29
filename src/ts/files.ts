export interface FileNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  children?: FileNode[];
}

// Arquivos de demonstração, que aparecem até a pessoa salvar algo pela primeira vez
const demoFiles: FileNode[] = [
  { id: '1', name: 'BoasVindas.md', type: 'file', content: '# MugenOs Editor\n\nSelecione um arquivo para começar.' },
  { 
    id: '2', 
    name: 'Projetos', 
    type: 'folder', 
    children: [
      { id: '3', name: 'Ideias.txt', type: 'file', content: '- Conquistar o mundo\n- Aprender TypeScript\n- Criar o melhor sistema de organização' },
      { 
        id: '4', 
        name: 'Financeiro', 
        type: 'folder', 
        children: [
          { id: '5', name: 'planejamento.md', type: 'file', content: '## Orçamento 2025\n\n### Receitas\n- Salário: R$ 5.000\n- Freelance: R$ 1.500\n\n### Despesas\n- Aluguel: R$ 1.200\n- Alimentação: R$ 800' }
        ]
      }
    ]
  }
];

class FilesStore extends EventTarget {
  private storageKey = 'mugenFilesData';
  private tree: FileNode[] = this.load();

  private load(): FileNode[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || 'null');
      if (Array.isArray(saved)) return saved;
    } catch {
      // Dados ilegíveis: volta para os arquivos de demonstração
    }
    return demoFiles;
  }

  // Grava antes de trocar a árvore: se o armazenamento falhar, nada muda na tela
  private commit(tree: FileNode[]) {
    localStorage.setItem(this.storageKey, JSON.stringify(tree));
    this.tree = tree;
    this.dispatchEvent(new CustomEvent('change'));
  }

  getTree(): FileNode[] {
    return this.tree;
  }

  getById(id: string): FileNode | undefined {
    return findFile(this.tree, id);
  }

  hasRootName(name: string): boolean {
    return this.tree.some(item => item.name.toLowerCase() === name.toLowerCase());
  }

  add(name: string, content: string): FileNode {
    const file: FileNode = { id: crypto.randomUUID(), name, type: 'file', content };
    this.commit([...this.tree, file]);
    return file;
  }

  updateContent(id: string, content: string): FileNode {
    const tree = structuredClone(this.tree);
    const file = findFile(tree, id);
    if (!file) throw new Error(`Arquivo ${id} não encontrado`);
    file.content = content;
    this.commit(tree);
    return file;
  }
}

function findFile(items: FileNode[], id: string): FileNode | undefined {
  for (const item of items) {
    if (item.id === id && item.type === 'file') return item;
    const found = findFile(item.children ?? [], id);
    if (found) return found;
  }
  return undefined;
}

export const filesStore = new FilesStore();
