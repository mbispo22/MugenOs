// Passagens da página inicial, uma por abertura do app. Ficam aqui para funcionar sem internet.

import { settingsStore } from './settings-store.ts';

export interface Passage {
  text: string;
  reference: string;
}

export const BIBLE_CREDIT = 'As passagens são da Bíblia Livre, de Diego Santos, Mario Sérgio e Marco Teles, com a licença Creative Commons Atribuição 3.0 Brasil (creativecommons.org/licenses/by/3.0/br).';

const PASSAGES: Passage[] = [
  { text: 'Deus é nosso refúgio e força; socorro oportuno nas angústias.', reference: 'Salmo 46:1' }
];

/** Guardada só até o app fechar: a passagem não muda ao voltar para a página inicial. */
const OPENING_KEY = 'mugenPassage';

/** A passagem desta abertura, e se é a primeira vez que a página aparece nela. */
export function openingPassage(): { passage: Passage; first: boolean } {
  const current = sessionStorage.getItem(OPENING_KEY);
  if (current !== null) return { passage: PASSAGES[Number(current)], first: false };
  // Em ordem, para nenhuma se repetir antes de todas aparecerem
  const next = (settingsStore.passage + 1) % PASSAGES.length;
  sessionStorage.setItem(OPENING_KEY, String(next));
  settingsStore.setPassage(next).catch(console.warn);
  return { passage: PASSAGES[next], first: true };
}
