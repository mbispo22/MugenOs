// A galáxia do app, em camadas:
// - uma nebulosa, que é uma imagem pronta e só desliza devagar;
// - as estrelas, que giram e se ligam como sinapses, com pulsos lentos de luz;
// - um véu parado, mais escuro atrás dos textos.
// Com a cena em pausa, tudo para.

import nebulaUrl from '../img/nebulosa.webp';
import { el } from './dom.ts';

/** Estrela distante, fora da galáxia. */
interface Dust {
  x: number;
  y: number;
  alpha: number;
  size: number;
}

/** Estrela da galáxia. As posições são frações do raio dela, vista de cima. */
interface Star {
  x: number;
  y: number;
  /** Altura em relação ao disco: afasta do plano e dá profundidade. */
  height: number;
  size: number;
  color: Color;
  /** Brilho próprio, menor na borda. */
  light: number;
  phase: number;
  screenX: number;
  screenY: number;
}

interface Neuron extends Star {
  links: Neuron[];
  /** Brilho do último pulso, de 1 a 0. */
  flash: number;
}

/** Ponto de luz que segue pela ligação de uma estrela a outra. */
interface Pulse {
  from: Neuron;
  to: Neuron;
  progress: number;
  duration: number;
  hops: number;
}

type Color = 'white' | 'gray';
const RGB: Record<Color, string> = { white: '255, 255, 255', gray: '133, 133, 133' };

/** Raio da galáxia, em partes do maior lado da janela: passa dos cantos em tela cheia. */
const GALAXY_RADIUS = 0.62;
/** O disco visto de lado, e não de cima. */
const GALAXY_TILT = 0.56;
/** Segundos para uma volta completa. */
const GALAXY_TURN = 240;
const ARMS = 2;
const ARM_TWIST = 2.6;
/** Quanto cada estrela passeia em volta do seu lugar, em pixels. */
const WANDER = 7;

const STARS = 1500;
const BRIGHT_STARS = 14;
const NEURONS = 120;
const LINK_DISTANCE = 0.24;

const MAX_PULSES = 7;
const PULSE_INTERVAL = 1.1;

/** Quanto o véu passa dos textos e se desfaz em volta deles, em pixels. */
const VEIL_MARGIN = 20;
const VEIL_BLUR = 26;

/** Tudo é lento, e 30 quadros por segundo bastam. */
const FRAME = 1000 / 30;

/** Sorteio que se repete: a galáxia é a mesma em todas as telas, e trocar de tela não a embaralha. */
let seed = 7;
function random(): number {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
}

function createDust(count: number): Dust[] {
  return Array.from({ length: count }, () => ({
    x: random(),
    y: random(),
    alpha: 0.15 + random() ** 2 * 0.5,
    size: 0.6 + random() * 0.9
  }));
}

/** Posição sorteada em um braço da espiral, com mais estrelas perto do centro. */
function inArm(spread: number): { x: number; y: number; radius: number } {
  const radius = 0.04 + 0.96 * random() ** 0.8;
  const scatter = (random() + random() + random() - 1.5) * spread;
  const angle = Math.floor(random() * ARMS) * ((Math.PI * 2) / ARMS) - Math.log(radius) * ARM_TWIST + scatter;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, radius };
}

function createStar(spread: number, gray: number): Star {
  const { x, y, radius } = inArm(spread);
  return {
    x,
    y,
    height: (random() - 0.5) * 0.16 * (1.2 - radius),
    size: 0.9 + random() ** 2 * 1.5,
    color: random() < gray ? 'gray' : 'white',
    light: (0.5 + random() * 0.5) * (1 - radius * 0.25),
    phase: random() * Math.PI * 2,
    screenX: 0,
    screenY: 0
  };
}

/** A galáxia gira inteira, então as ligações são escolhidas uma vez só. */
function createNeurons(): Neuron[] {
  const neurons = Array.from({ length: NEURONS }, (): Neuron => ({ ...createStar(2.4, 0.5), links: [], flash: 0 }));
  const distance = (a: Star, b: Star) => Math.hypot(a.x - b.x, a.y - b.y, a.height - b.height);
  for (const neuron of neurons) {
    neuron.size += 0.6;
    const near = neurons
      .filter(other => other !== neuron && distance(neuron, other) < LINK_DISTANCE)
      .sort((a, b) => distance(neuron, a) - distance(neuron, b))
      .slice(0, 3);
    for (const other of near) {
      if (!neuron.links.includes(other)) neuron.links.push(other);
      if (!other.links.includes(neuron)) other.links.push(neuron);
    }
  }
  return neurons;
}

/** Brilho pronto para carimbar, bem mais leve que desfocar a cada quadro. */
function createGlow(color: Color): HTMLCanvasElement {
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const context = glow.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, `rgba(${RGB[color]}, 0.9)`);
  gradient.addColorStop(0.2, `rgba(${RGB[color]}, 0.35)`);
  gradient.addColorStop(1, `rgba(${RGB[color]}, 0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return glow;
}

export interface Scene {
  /** Liga ou desliga a galáxia. Sem ela, ficam só algumas estrelas paradas. */
  setEffects(on: boolean): void;
  /** Para tudo onde está, ou continua. */
  setPaused(paused: boolean): void;
  /** Refaz o véu, quando os textos mudam de lugar ou de tamanho. */
  updateVeil(): void;
  /** Encerra a cena, quando a tela dela fecha. */
  stop(): void;
}

export interface SceneOptions {
  /** A galáxia se move. Sem isso, ela some na página inicial e fica parada nas outras telas. */
  effects: boolean;
  /** Os textos da página inicial que não ficam sobre o vidro: o véu fica quase preto atrás deles. */
  texts?: () => Element[];
  /** Os pulsos de luz nas ligações. */
  pulses?: boolean;
}

export interface Layers {
  nebula: HTMLElement;
  stars: HTMLCanvasElement;
  veil: HTMLCanvasElement;
}

export function createLayers(): Layers {
  const layer = (name: string) => {
    const canvas = el('canvas', name);
    canvas.ariaHidden = 'true';
    return canvas;
  };
  const nebula = el('div', 'nebula');
  nebula.style.backgroundImage = `url(${nebulaUrl})`;
  return { nebula, stars: layer('stars'), veil: layer('veil') };
}

/** Estrela grande, com um brilho em cruz. */
function createFlare(color: Color): HTMLCanvasElement {
  const flare = document.createElement('canvas');
  flare.width = flare.height = 96;
  const context = flare.getContext('2d')!;
  context.globalCompositeOperation = 'lighter';
  context.drawImage(createGlow(color), 24, 24, 48, 48);
  context.translate(48, 48);
  for (let i = 0; i < 2; i++) {
    const gradient = context.createLinearGradient(-48, 0, 48, 0);
    gradient.addColorStop(0, `rgba(${RGB[color]}, 0)`);
    gradient.addColorStop(0.5, `rgba(${RGB[color]}, 1)`);
    gradient.addColorStop(1, `rgba(${RGB[color]}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(-48, -1, 96, 2);
    context.rotate(Math.PI / 2);
  }
  return flare;
}

/** Desenha a galáxia na tela toda, em volta do centro de `stage`. */
export function startScene({ nebula, ...canvases }: Layers, stage: HTMLElement, options: SceneOptions): Scene {
  const { texts, pulses: withPulses = true } = options;
  let { effects } = options;
  const context = canvases.stars.getContext('2d')!;
  const veil = canvases.veil.getContext('2d')!;
  const glows = { white: createGlow('white'), gray: createGlow('gray') };
  const flares = { white: createFlare('white'), gray: createFlare('gray') };
  const stars = Array.from({ length: STARS }, () => createStar(2.2, 0.35));
  const brightStars = Array.from({ length: BRIGHT_STARS }, () => createStar(4, 0.5));
  const neurons = createNeurons();
  const dust = createDust(260);
  let pulses: Pulse[] = [];
  let width = 0;
  let height = 0;
  /** Segundos de movimento. Não conta o tempo com a janela escondida. */
  let time = 0;
  let nextPulse = 0;
  let last = 0;
  let frame = 0;
  let paused = false;

  function drawDust() {
    context.fillStyle = '#fff';
    for (const { x, y, alpha, size } of dust) {
      context.globalAlpha = alpha;
      context.fillRect(x * width, y * height, size, size);
    }
    context.globalAlpha = 1;
  }

  const onScreen = ({ screenX, screenY }: Star) => screenX > -20 && screenX < width + 20 && screenY > -20 && screenY < height + 20;

  function stamp(color: Color, x: number, y: number, radius: number, alpha: number) {
    context.globalAlpha = alpha;
    context.drawImage(glows[color], x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawGalaxy() {
    const box = stage.getBoundingClientRect();
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const radius = Math.max(width, height) * GALAXY_RADIUS;
    const angle = (time / GALAXY_TURN) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];

    const place = (star: Star) => {
      const x = star.x * cos - star.y * sin;
      const y = star.x * sin + star.y * cos;
      // Quem está na frente do disco, mais embaixo, fica maior
      const near = 1 + y * 0.18;
      star.screenX = centerX + x * near * radius + Math.sin(time * 0.5 + star.phase) * WANDER;
      star.screenY = centerY + (y * near * GALAXY_TILT - star.height) * radius + Math.cos(time * 0.37 + star.phase * 2) * WANDER;
    };
    for (const star of stars) {
      place(star);
      if (!onScreen(star)) continue;
      context.globalAlpha = star.light * (0.65 + 0.35 * Math.sin(time * 1.4 + star.phase));
      context.fillStyle = `rgb(${RGB[star.color]})`;
      context.fillRect(star.screenX, star.screenY, star.size, star.size);
    }
    for (const star of brightStars) {
      place(star);
      if (!onScreen(star)) continue;
      const size = 14 + star.size * 9;
      context.globalAlpha = 0.55 + 0.45 * Math.sin(time * 0.9 + star.phase);
      context.drawImage(flares[star.color], star.screenX - size, star.screenY - size, size * 2, size * 2);
    }
    for (const neuron of neurons) place(neuron);
    drawLinks();
    for (const neuron of neurons) {
      if (!onScreen(neuron)) continue;
      context.globalAlpha = Math.min(1, neuron.light + 0.2 + neuron.flash);
      context.fillStyle = `rgb(${RGB[neuron.color]})`;
      context.beginPath();
      context.arc(neuron.screenX, neuron.screenY, neuron.size * (0.8 + neuron.flash * 0.7), 0, Math.PI * 2);
      context.fill();
      if (neuron.flash > 0.02) stamp(neuron.color, neuron.screenX, neuron.screenY, 10 + neuron.size * 6, neuron.flash);
    }
    for (const pulse of pulses) drawPulse(pulse);
    context.globalAlpha = 1;
  }

  const black = (alpha: number) => `rgba(0, 0, 0, ${alpha})`;

  function drawVeil() {
    veil.clearRect(0, 0, width, height);
    drawCenterVeil();
    if (!texts) return;
    veil.save();
    // O desfoque não segue a escala da tela
    veil.filter = `blur(${VEIL_BLUR * veil.getTransform().a}px)`;
    veil.fillStyle = black(0.88);
    veil.beginPath();
    for (const text of texts()) {
      const area = text.getBoundingClientRect();
      veil.rect(area.left - VEIL_MARGIN, area.top - VEIL_MARGIN, area.width + VEIL_MARGIN * 2, area.height + VEIL_MARGIN * 2);
    }
    veil.fill();
    veil.restore();
  }

  /** Só um pouco escuro no centro. */
  function drawCenterVeil() {
    const { left, top, width: across, height: tall } = stage.getBoundingClientRect();
    const radius = across * 0.42;
    veil.save();
    veil.translate(left + across / 2, top + tall / 2);
    veil.scale(1, 0.6);
    const gradient = veil.createRadialGradient(0, 0, 0, 0, 0, radius);
    gradient.addColorStop(0, black(0.55));
    gradient.addColorStop(0.55, black(0.42));
    gradient.addColorStop(1, black(0));
    veil.fillStyle = gradient;
    veil.fillRect(-radius, -radius, radius * 2, radius * 2);
    veil.restore();
  }

  function drawLinks() {
    context.lineWidth = 1;
    context.strokeStyle = `rgb(${RGB.gray})`;
    for (const neuron of neurons) {
      for (const other of neuron.links) {
        // Cada ligação está nas duas pontas, e basta desenhar uma vez
        if (neuron.phase > other.phase || !(onScreen(neuron) || onScreen(other))) continue;
        context.globalAlpha = 0.36 * Math.min(neuron.light, other.light) + 0.3 * Math.max(neuron.flash, other.flash);
        context.beginPath();
        context.moveTo(neuron.screenX, neuron.screenY);
        context.lineTo(other.screenX, other.screenY);
        context.stroke();
      }
    }
  }

  /** Ponto de luz que segue pela linha, com um rastro curto. */
  function drawPulse({ from, to, progress }: Pulse) {
    const at = (share: number): [number, number] =>
      [from.screenX + (to.screenX - from.screenX) * share, from.screenY + (to.screenY - from.screenY) * share];
    const head = at(progress);
    const tail = at(Math.max(0, progress - 0.3));
    const gradient = context.createLinearGradient(...tail, ...head);
    gradient.addColorStop(0, `rgba(${RGB.white}, 0)`);
    gradient.addColorStop(1, `rgba(${RGB.white}, 0.8)`);
    context.globalAlpha = 1;
    context.strokeStyle = gradient;
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(...tail);
    context.lineTo(...head);
    context.stroke();
    stamp('white', ...head, 8, 0.9);
  }

  function fire(from: Neuron, hops: number, previous?: Neuron) {
    const options = from.links.filter(other => other !== previous);
    if (options.length === 0 || pulses.length >= MAX_PULSES) return;
    from.flash = 1;
    pulses.push({
      from,
      to: options[Math.floor(Math.random() * options.length)],
      progress: 0,
      duration: 2.5 + Math.random() * 2,
      hops
    });
  }

  /** Cada pulso acende a estrela onde chega e quase sempre segue para outra. */
  function movePulses(elapsed: number) {
    for (const neuron of neurons) neuron.flash = Math.max(0, neuron.flash - elapsed / 2.5);
    for (const pulse of pulses) pulse.progress += elapsed / pulse.duration;
    const arrived = pulses.filter(({ progress }) => progress >= 1);
    pulses = pulses.filter(({ progress }) => progress < 1);
    for (const { from, to, hops } of arrived) {
      to.flash = 1;
      if (hops > 0) fire(to, hops - 1, from);
    }
    if (time < nextPulse) return;
    nextPulse = time + PULSE_INTERVAL * (0.5 + Math.random());
    const visible = neurons.filter(neuron => onScreen(neuron) && neuron.links.length > 1);
    if (visible.length > 0) fire(visible[Math.floor(Math.random() * visible.length)], 4);
  }

  function drawStars() {
    context.clearRect(0, 0, width, height);
    if (effects || !texts) drawGalaxy();
    else drawDust();
  }

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    if (now - last < FRAME - 2) return;
    // Depois de uma pausa, continua de onde parou, sem salto
    const elapsed = Math.min(now - last, 50) / 1000;
    last = now;

    time += elapsed;
    if (withPulses) movePulses(elapsed);
    drawStars();
  }

  /** A nebulosa se move por CSS, que não ocupa o processador, e para junto com as estrelas. */
  function updateNebula() {
    nebula.hidden = !effects && texts !== undefined;
    nebula.classList.toggle('moving', effects && !paused);
  }

  function wake() {
    if (frame || paused || !effects) return;
    last = performance.now() - FRAME;
    frame = requestAnimationFrame(animate);
  }

  function setEffects(on: boolean) {
    effects = on;
    cancelAnimationFrame(frame);
    frame = 0;
    updateNebula();
    drawStars();
    wake();
  }

  function setPaused(on: boolean) {
    if (paused === on) return;
    paused = on;
    cancelAnimationFrame(frame);
    frame = 0;
    updateNebula();
    wake();
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = canvases.stars.clientWidth;
    height = canvases.stars.clientHeight;
    for (const layer of [context, veil]) {
      layer.canvas.width = Math.round(width * ratio);
      layer.canvas.height = Math.round(height * ratio);
      layer.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    drawStars();
    drawVeil();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvases.stars);
  observer.observe(stage);
  const ended = new AbortController();
  // Na janela estreita a página inicial rola, e o centro da galáxia vai junto
  if (texts) {
    window.addEventListener('scroll', () => {
      drawStars();
      drawVeil();
    }, { passive: true, signal: ended.signal });
  }
  updateNebula();
  wake();
  return {
    setEffects,
    setPaused,
    updateVeil: drawVeil,
    stop() {
      setPaused(true);
      observer.disconnect();
      ended.abort();
    }
  };
}
