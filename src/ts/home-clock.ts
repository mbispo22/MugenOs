// Relógio da página inicial, pela hora do computador, com a data em cima e uma passagem embaixo.
// Os algarismos são traços largos desenhados aqui: altos, estreitos e de espessura igual.

import { el } from './dom.ts';
import type { Passage } from './passages.ts';

const HEIGHT = 300;
const STROKE = 40;
/** Espaço de cada algarismo, já com o intervalo até o próximo. */
const ADVANCE = 130;
const NARROW_ADVANCE = 84;
const COLON_ADVANCE = 58;
const GAP = 14;

const DIGITS = [
  'M20 66A38 46 0 0 1 96 66V234A38 46 0 0 1 20 234Z',
  'M8 74L52 26V300',
  'M20 100V66A38 46 0 0 1 96 66V92C96 150 22 200 22 280H108',
  'M20 92V66A38 46 0 0 1 96 66V100Q96 144 52 144Q96 144 96 190V234A38 46 0 0 1 20 234V208',
  'M72 0L20 212H116M82 130V300',
  'M102 20H24V138Q34 116 58 116Q96 116 96 164V234A38 46 0 0 1 20 234V208',
  'M96 92V66A38 46 0 0 0 20 66V234A38 46 0 0 0 96 234V172A38 44 0 0 0 20 172',
  'M6 20H94Q92 70 70 146T48 300',
  'M58 144Q22 144 22 100V64A36 44 0 0 1 94 64V100Q94 144 58 144Q20 144 20 192V234A38 46 0 0 0 96 234V192Q96 144 58 144Z',
  'M20 208V234A38 46 0 0 0 96 234V66A38 46 0 0 0 20 66V128A38 44 0 0 0 96 128'
];

const DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

function drawTime(time: string): string {
  let x = 0;
  const shapes = [...time].map(character => {
    const start = x;
    if (character === ':') {
      x += COLON_ADVANCE;
      return [100, 212].map(y => `<circle cx="${start + 22}" cy="${y}" r="22"/>`).join('');
    }
    x += character === '1' ? NARROW_ADVANCE : ADVANCE;
    return `<path transform="translate(${start})" d="${DIGITS[Number(character)]}"/>`;
  });
  // A ponta do 1 passa um pouco da borda esquerda
  return `<svg aria-hidden="true" viewBox="-10 0 ${x - GAP + 10} ${HEIGHT}" stroke-width="${STROKE}">${shapes.join('')}</svg>`;
}

/** Com `entering`, o relógio surge de um desfoque e a passagem vem depois. */
export function createClock(passage: Passage, entering: boolean): HTMLElement {
  const date = el('p', 'date');
  const time = el('time', 'time');
  const clock = el('div', entering ? 'clock entering' : 'clock', date, time,
    el('blockquote', 'passage', el('p', '', passage.text), el('cite', '', passage.reference)));

  let shown = '';
  const update = () => {
    const now = new Date();
    const text = [now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
    const day = DATE.format(now);
    if (shown === day + text) return;
    shown = day + text;
    date.textContent = day;
    time.innerHTML = drawTime(text);
    time.dateTime = text;
    time.setAttribute('aria-label', text);
  };
  update();
  // Conferir a cada segundo acerta a hora também depois de o computador dormir
  setInterval(update, 1000);
  return clock;
}
