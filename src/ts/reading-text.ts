import { el } from './dom.ts';
import type { Place, Plan } from './reading-plans.ts';

/** Um parágrafo do livro. Só o itálico vira elemento, o resto entra como texto. */
function paragraph(text: string): HTMLElement {
  if (text.startsWith('# ')) return el('h3', '', text.slice(2));
  const verse = text.match(/^(\d+) (.*)$/s);
  const parts = (verse ? verse[2] : text).split(/<i>(.*?)<\/i>/s).map((part, index) => index % 2 ? el('em', '', part) : part);
  return el('p', '', ...(verse ? [el('sup', '', verse[1])] : []), ...parts);
}

/** O texto de uma leitura, com o livro, o capítulo e os itens. */
export function readingText(plan: Plan, place: Place): HTMLElement[] {
  const chapter = place.ref ? place.chapter.replace(/^(Capítulo|Parte)/, word => word.toLowerCase()) : '';
  return [
    el('p', 'where', [plan.book, chapter].filter(Boolean).join(', ')),
    el('h2', '', place.title),
    ...(place.ref ? [el('p', 'ref', place.ref.charAt(0).toUpperCase() + place.ref.slice(1))] : []),
    el('div', 'text', ...place.text.map(paragraph))
  ];
}
