// As leituras do Devocional. Os textos ficam em src/readings, já divididos, para funcionar sem internet.
// O andamento guarda a posição na lista: dividir os textos de outro jeito tira a pessoa do lugar.

import { today } from './dates.ts';
import { settingsStore } from './settings-store.ts';

export interface Reading {
  title: string;
  /** Itens ou questões do livro. Vazio nos Evangelhos, em que o título já diz o capítulo. */
  ref: string;
  /** Parágrafos, com <i> para o itálico. "# " começa um subtítulo. */
  text: string[];
}

interface Chapter {
  name: string;
  readings: Reading[];
}

/** Uma leitura com o seu lugar no livro. */
export interface Place extends Reading {
  chapter: string;
  /** Primeira leitura do capítulo, para a lista de capítulos. */
  first: boolean;
}

export interface Plan {
  id: string;
  name: string;
  description: string;
  book: string;
  credit: string;
  load(): Promise<{ default: Chapter[] }>;
}

const KARDEC = 'de Allan Kardec, na tradução de Guillon Ribeiro (1875-1943), em domínio público no Brasil.';

/** Textos copiados de kardecpedia.com, sem as notas dos revisores, e de ebible.org (porbr2018), sem os colchetes das palavras acrescentadas. */
export const PLANS: Plan[] = [
  {
    id: 'evangelho-kardec',
    name: 'Evangelho com Kardec',
    description: 'O trecho do Evangelho e, em seguida, o comentário de Kardec.',
    book: 'O Evangelho segundo o Espiritismo',
    credit: `O Evangelho segundo o Espiritismo, ${KARDEC}`,
    load: () => import('../readings/evangelho-kardec.json')
  },
  {
    id: 'evangelhos',
    name: 'Os quatro Evangelhos',
    description: 'Mateus, Marcos, Lucas e João, um capítulo por dia.',
    book: 'Bíblia Livre',
    credit: 'Bíblia Livre, de Diego Santos, Mario Sérgio e Marco Teles, com a licença Creative Commons Atribuição 3.0 Brasil (creativecommons.org/licenses/by/3.0/br).',
    load: () => import('../readings/evangelhos.json')
  },
  {
    id: 'livro-dos-espiritos',
    name: 'O Livro dos Espíritos',
    description: 'As perguntas de Kardec e as respostas dos Espíritos, algumas por dia.',
    book: 'O Livro dos Espíritos',
    credit: `O Livro dos Espíritos, ${KARDEC}`,
    load: () => import('../readings/livro-dos-espiritos.json')
  }
];

/** O roteiro da semana lê o mesmo livro em ordem, com um andamento só dele. */
export const AT_HOME: Plan = { ...PLANS[0], id: 'evangelho-no-lar', name: 'Evangelho no Lar' };

export function currentPlan(): Plan {
  return PLANS.find(plan => plan.id === settingsStore.readingPlan) ?? PLANS[0];
}

export async function loadPlaces(plan: Plan): Promise<Place[]> {
  const { default: chapters } = await plan.load();
  return chapters.flatMap(chapter => chapter.readings.map((reading, index) => ({ ...reading, chapter: chapter.name, first: index === 0 })));
}

/** A leitura de hoje. A concluída continua até o dia virar, e depois do fim o livro recomeça. */
export function readProgress(plan: Plan, total: number): { index: number; done: boolean } {
  const [position, doneOn] = (settingsStore.getReading(plan.id) ?? '0').split(' ');
  const done = doneOn === today();
  const index = Number(position) + (doneOn && !done ? 1 : 0);
  return { index: index < total ? index : 0, done };
}

export async function saveProgress(plan: Plan, index: number, done: boolean) {
  await settingsStore.setReading(plan.id, done ? `${index} ${today()}` : String(index));
}
