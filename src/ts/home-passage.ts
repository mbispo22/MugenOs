// Passagem no meio da galáxia da página inicial, escrita letra a letra.

import '@fontsource/crimson-pro/latin-300.css';
import '@fontsource/crimson-pro/latin-300-italic.css';
import { el } from './dom.ts';
import type { Passage } from './passages.ts';

const LETTER = 55;
/** Espera a galáxia aparecer antes da primeira letra. */
const DELAY = 900;

/** Sem `animated`, a passagem já aparece escrita. */
export function createHomePassage({ text, reference }: Passage, animated: boolean): HTMLElement {
  // Quem usa leitor de tela recebe o texto inteiro, e não letra por letra
  const letters = [...text].map(letter => el('span', '', letter));
  const line = el('span', '', ...letters);
  line.ariaHidden = 'true';
  const cite = el('cite', '', reference);
  const quote = el('blockquote', animated ? 'passage writing' : 'passage', el('p', '', el('span', 'spoken', text), line), cite);
  if (!animated) return quote;

  const start = performance.now() + DELAY;
  let shown = 0;
  // Pelo tempo que passou, para a escrita não atrasar se o computador engasgar
  const timer = setInterval(() => {
    const due = Math.min(letters.length, Math.floor((performance.now() - start) / LETTER));
    while (shown < due) letters[shown++].className = 'on';
    if (shown < letters.length) return;
    clearInterval(timer);
    cite.className = 'on';
  }, LETTER / 2);
  return quote;
}
