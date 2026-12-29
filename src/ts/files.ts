export interface FileNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  children?: FileNode[];
}

// Arquivos de demonstração, usados pelo Editor e pelo menu lateral
export const demoFiles: FileNode[] = [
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
