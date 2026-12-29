import MarkdownIt from 'markdown-it';

// O app tem acesso ao PowerShell: com html desligado, tags escritas no arquivo aparecem
// como texto e links "javascript:" são recusados. Não ligue essa opção.
const markdown = new MarkdownIt({ html: false, linkify: true });

// Caixas de tarefa: "- [ ] texto" e "- [x] texto"
markdown.core.ruler.after('inline', 'tasks', ({ tokens, Token }) => {
  tokens.forEach((token, index) => {
    if (token.type !== 'inline' || tokens[index - 1]?.type !== 'paragraph_open' || tokens[index - 2]?.type !== 'list_item_open') return;
    const first = token.children?.[0];
    const mark = first?.type === 'text' ? first.content.match(/^\[([ xX])\]\s+/) : null;
    if (!first || !mark) return;
    first.content = first.content.slice(mark[0].length);
    const checkbox = new Token('html_inline', '', 0);
    checkbox.content = `<input type="checkbox" disabled${mark[1] === ' ' ? '' : ' checked'}> `;
    token.children!.unshift(checkbox);
    tokens[index - 2].attrJoin('class', 'task');
  });
});

/** Mostra o conteúdo de um arquivo: Markdown formatado ou, nos outros tipos, o texto como está. */
export function renderFile(target: HTMLElement, name: string, content: string) {
  const isMarkdown = !/\.txt$/i.test(name);
  target.classList.toggle('plain', !isMarkdown);
  if (isMarkdown) target.innerHTML = markdown.render(content);
  else target.textContent = content;
}
