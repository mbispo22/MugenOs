// Passagem que aparece no meio da galáxia quando o app abre: escrita letra a letra, fica um tempo e some.

import { el } from './dom.ts';
import { drawPassage } from './passages.ts';

const LETTER = 55;
/** Espera a galáxia aparecer antes da primeira letra. */
const DELAY = 900;
/** Quanto a passagem fica depois de toda escrita. */
const STAY = 50_000;
/** Precisa ser igual à transição de `.opening` em home.css. */
const FADE = 2000;

/** Hora em que a passagem some. Vale também ao trocar de página, e só até o app fechar. */
const END_KEY = 'mugenPassageEnd';

/** A passagem desta abertura, ou nada se ela já foi embora. Sem `animated`, ela já aparece escrita. */
export function createOpeningPassage(animated: boolean): HTMLElement | null {
  const { passage, first } = drawPassage('opening');
  const writing = first && animated;
  const written = writing ? DELAY + passage.text.length * LETTER : 0;
  if (first) sessionStorage.setItem(END_KEY, String(Date.now() + written + STAY));
  const left = Number(sessionStorage.getItem(END_KEY)) - Date.now();
  if (left <= 0) return null;

  // Quem usa leitor de tela recebe o texto inteiro, e não letra por letra
  const letters = [...passage.text].map(letter => el('span', '', letter));
  const line = el('span', '', ...letters);
  line.ariaHidden = 'true';
  const cite = el('cite', '', passage.reference);
  const quote = el('blockquote', writing ? 'opening writing' : 'opening', el('p', '', el('span', 'spoken', passage.text), line), cite);

  if (writing) {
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
  }
  setTimeout(() => {
    quote.classList.add('leaving');
    setTimeout(() => quote.remove(), FADE);
  }, left);
  return quote;
}
