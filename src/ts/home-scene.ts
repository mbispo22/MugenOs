// Cena da página inicial e, na versão calma, do Despertador, em camadas:
// - uma nebulosa, que é uma imagem pronta e só desliza devagar;
// - as estrelas da galáxia, que giram e se ligam como sinapses, com pulsos e raios. Elas se
//   movem sozinhas, e o mouse só realça as que estão perto dele;
// - um véu parado, quase preto atrás dos textos.
// Com a cena em pausa, tudo para.
// A versão calma tem menos estrelas, ligações mais longas e só pulsos lentos, sem raios nem mouse.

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

/** Raio que corre de uma estrela a outra e se apaga depois de chegar. */
interface Pulse {
  from: Neuron;
  to: Neuron;
  progress: number;
  duration: number;
  hops: number;
  strength: number;
  /** Desvios do traço, trocados várias vezes por segundo. */
  zigzag: number[];
  nextZigzag: number;
}

/** Partícula solta pelo mouse. */
interface Spark {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  age: number;
  life: number;
  size: number;
  color: Color;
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

const STARS = 3800;
const BRIGHT_STARS = 46;
const NEURONS = 330;
const LINK_DISTANCE = 0.13;

const MAX_PULSES = 26;
const PULSE_INTERVAL = 0.2;
/** De tempos em tempos, um raio mais forte atravessa várias estrelas. */
const BOLT_INTERVAL = 1.8;
/** Parte do caminho em que o raio ainda se apaga, depois de chegar. */
const FADE = 0.6;

/** Raio em pixels em que o mouse realça a galáxia. */
const REACH = 190;
/** Faíscas que nascem por onde o mouse passa: uma a cada tantos pixels. */
const SPARK_STEP = 2.5;
const MAX_SPARKS = 420;

/** No máximo 60 quadros por segundo, mesmo em monitores mais rápidos. */
const FRAME = 1000 / 60;

/** Na versão calma tudo é lento, e metade dos quadros basta. */
const CALM = {
  frame: 1000 / 30,
  stars: 1500,
  brightStars: 14,
  neurons: 120,
  linkDistance: 0.24,
  maxPulses: 7,
  pulseInterval: 1.1
};

function createDust(count: number): Dust[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    alpha: 0.15 + Math.random() ** 2 * 0.5,
    size: 0.6 + Math.random() * 0.9
  }));
}

/** Posição sorteada em um braço da espiral, com mais estrelas perto do centro. */
function inArm(spread: number): { x: number; y: number; radius: number } {
  const radius = 0.04 + 0.96 * Math.random() ** 0.8;
  const scatter = (Math.random() + Math.random() + Math.random() - 1.5) * spread;
  const angle = Math.floor(Math.random() * ARMS) * ((Math.PI * 2) / ARMS) - Math.log(radius) * ARM_TWIST + scatter;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, radius };
}

function createStar(spread: number, gray: number): Star {
  const { x, y, radius } = inArm(spread);
  return {
    x,
    y,
    height: (Math.random() - 0.5) * 0.16 * (1.2 - radius),
    size: 0.9 + Math.random() ** 2 * 1.5,
    color: Math.random() < gray ? 'gray' : 'white',
    light: (0.5 + Math.random() * 0.5) * (1 - radius * 0.25),
    phase: Math.random() * Math.PI * 2,
    screenX: 0,
    screenY: 0
  };
}

/** A galáxia gira inteira, então as ligações são escolhidas uma vez só. */
function createNeurons(count: number, reach: number): Neuron[] {
  const neurons = Array.from({ length: count }, (): Neuron => ({ ...createStar(2.4, 0.5), links: [], flash: 0 }));
  const distance = (a: Star, b: Star) => Math.hypot(a.x - b.x, a.y - b.y, a.height - b.height);
  for (const neuron of neurons) {
    neuron.size += 0.6;
    const near = neurons
      .filter(other => other !== neuron && distance(neuron, other) < reach)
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
  /** Encerra a cena, quando a tela dela fecha. */
  stop(): void;
}

export interface SceneOptions {
  /** A galáxia se move. Sem isso, ela fica parada na versão calma e some na página inicial. */
  effects: boolean;
  /** Atalhos com fundo próprio: a galáxia aparece em volta deles. */
  shortcuts?: HTMLElement;
  calm?: boolean;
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
  const { shortcuts, calm = false, pulses: withPulses = true } = options;
  let { effects } = options;
  const context = canvases.stars.getContext('2d')!;
  const veil = canvases.veil.getContext('2d')!;
  const glows = { white: createGlow('white'), gray: createGlow('gray') };
  const flares = { white: createFlare('white'), gray: createFlare('gray') };
  const stars = Array.from({ length: calm ? CALM.stars : STARS }, () => createStar(2.2, 0.35));
  const brightStars = Array.from({ length: calm ? CALM.brightStars : BRIGHT_STARS }, () => createStar(4, 0.5));
  const neurons = calm ? createNeurons(CALM.neurons, CALM.linkDistance) : createNeurons(NEURONS, LINK_DISTANCE);
  const frameTime = calm ? CALM.frame : FRAME;
  const dust = createDust(260);
  /** `power` é a força do realce: sobe quando o mouse se move na página e cai quando ele para ou sai. */
  const mouse = { x: 0, y: 0, power: 0, movedAt: -Infinity };
  let sparks: Spark[] = [];
  let pulses: Pulse[] = [];
  let width = 0;
  let height = 0;
  /** Segundos de movimento. Não conta o tempo com a janela escondida. */
  let time = 0;
  let nextPulse = 0;
  let nextBolt = 1;
  let nextTouch = 0;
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

  /** De 0, longe do mouse, a 1, embaixo dele. */
  function touch(x: number, y: number): number {
    if (mouse.power < 0.01) return 0;
    const distance = Math.hypot(x - mouse.x, y - mouse.y);
    return distance < REACH ? (1 - distance / REACH) ** 1.5 * mouse.power : 0;
  }

  function drawGalaxy() {
    const box = stage.getBoundingClientRect();
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const radius = Math.max(width, height) * GALAXY_RADIUS;
    const angle = (time / GALAXY_TURN) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];

    const place = (star: Star): number => {
      const x = star.x * cos - star.y * sin;
      const y = star.x * sin + star.y * cos;
      // Quem está na frente do disco, mais embaixo, fica maior
      const near = 1 + y * 0.18;
      star.screenX = centerX + x * near * radius + Math.sin(time * 0.5 + star.phase) * WANDER;
      star.screenY = centerY + (y * near * GALAXY_TILT - star.height) * radius + Math.cos(time * 0.37 + star.phase * 2) * WANDER;
      const lit = touch(star.screenX, star.screenY);
      if (lit > 0) {
        star.screenX += Math.sin(time * 7 + star.phase * 5) * 6 * lit;
        star.screenY += Math.cos(time * 6 + star.phase * 3) * 6 * lit;
      }
      return lit;
    };
    if (mouse.power > 0.01) stamp('gray', mouse.x, mouse.y, REACH, 0.3 * mouse.power);
    for (const star of stars) {
      const lit = place(star);
      if (!onScreen(star)) continue;
      context.globalAlpha = Math.min(1, star.light * (0.65 + 0.35 * Math.sin(time * 1.4 + star.phase)) + lit);
      context.fillStyle = `rgb(${RGB[star.color]})`;
      const size = star.size * (1 + lit);
      context.fillRect(star.screenX, star.screenY, size, size);
      if (lit > 0.25) stamp(star.color, star.screenX, star.screenY, 9, lit);
    }
    for (const star of brightStars) {
      const lit = place(star);
      if (!onScreen(star)) continue;
      const size = 14 + star.size * 9 + lit * 14;
      context.globalAlpha = Math.min(1, 0.55 + 0.45 * Math.sin(time * 0.9 + star.phase) + lit);
      context.drawImage(flares[star.color], star.screenX - size, star.screenY - size, size * 2, size * 2);
    }
    for (const neuron of neurons) neuron.flash = Math.max(neuron.flash, place(neuron) * 0.9);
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
    for (const pulse of pulses) calm ? drawCalmPulse(pulse) : drawPulse(pulse);
    drawSparks();
    context.globalAlpha = 1;
  }

  function drawSparks() {
    context.lineWidth = 1;
    for (const { x, y, speedX, speedY, age, life, size, color } of sparks) {
      const alpha = (1 - age / life) ** 1.5;
      context.strokeStyle = context.fillStyle = `rgb(${RGB[color]})`;
      context.globalAlpha = alpha * 0.5;
      context.beginPath();
      context.moveTo(x - speedX * 0.12, y - speedY * 0.12);
      context.lineTo(x, y);
      context.stroke();
      context.globalAlpha = alpha;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }

  /** O rastro do mouse: faíscas que se soltam dele e se apagam. */
  function addSparks(fromX: number, fromY: number) {
    const count = Math.min(24, Math.ceil(Math.hypot(mouse.x - fromX, mouse.y - fromY) / SPARK_STEP));
    for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
      const at = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const speed = 12 + Math.random() ** 2 * 90;
      sparks.push({
        x: fromX + (mouse.x - fromX) * at + Math.cos(angle) * 12 * Math.random(),
        y: fromY + (mouse.y - fromY) * at + Math.sin(angle) * 12 * Math.random(),
        speedX: Math.cos(angle) * speed,
        speedY: Math.sin(angle) * speed,
        age: 0,
        life: 0.9 + Math.random() * 1.5,
        size: 1.2 + Math.random() * 1.7,
        color: Math.random() < 0.5 ? 'gray' : 'white'
      });
    }
  }

  function moveMouse(elapsed: number) {
    // Parado sobre a galáxia, o realce diminui, mas não some
    const wanted = mouse.movedAt === -Infinity ? 0 : time - mouse.movedAt < 0.6 ? 1 : 0.45;
    mouse.power += (wanted - mouse.power) * (1 - Math.exp(-elapsed / 0.25));
    const drag = Math.exp(-elapsed / 0.6);
    for (const spark of sparks) {
      spark.age += elapsed;
      spark.x += spark.speedX * elapsed;
      spark.y += spark.speedY * elapsed;
      spark.speedX *= drag;
      spark.speedY *= drag;
    }
    sparks = sparks.filter(({ age, life }) => age < life);
    if (time < nextTouch || wanted < 1) return;
    nextTouch = time + 0.16;
    const near = neurons.filter(({ screenX, screenY }) => touch(screenX, screenY) > 0.1);
    if (near.length > 0) fire(near[Math.floor(Math.random() * near.length)], 2, 1);
  }

  const black = (alpha: number) => `rgba(0, 0, 0, ${alpha})`;

  /** Quase preto atrás dos textos, que ficam em volta do relógio, e só um pouco escuro atrás dele. Só muda com a janela. */
  function drawVeil() {
    const { left, right, top, bottom, width: across, height: tall } = stage.getBoundingClientRect();
    const fade = (x: number, y: number, toX: number, toY: number, area: [number, number, number, number]) => {
      const gradient = veil.createLinearGradient(x, y, toX, toY);
      gradient.addColorStop(0, black(0));
      gradient.addColorStop(0.5, black(0.55));
      gradient.addColorStop(1, black(0.95));
      veil.fillStyle = gradient;
      veil.fillRect(...area);
    };
    veil.clearRect(0, 0, width, height);
    if (calm) {
      drawCenterVeil();
      return;
    }
    if (left > 100) {
      const soft = across * 0.13;
      fade(left + soft, 0, left, 0, [0, 0, left + soft, height]);
      fade(right - soft, 0, right, 0, [right - soft, 0, width - right + soft, height]);
      if (shortcuts) openVeil(shortcuts);
    }
    const soft = tall * 0.08;
    fade(0, top + soft, 0, top, [0, 0, width, top + soft]);
    fade(0, bottom - soft, 0, bottom, [0, bottom - soft, width, height - bottom + soft]);
    drawCenterVeil();
  }

  /** Os atalhos têm fundo próprio, então a galáxia pode aparecer entre eles. */
  function openVeil(element: HTMLElement) {
    const area = element.getBoundingClientRect();
    veil.save();
    veil.globalCompositeOperation = 'destination-out';
    veil.translate(area.left + area.width / 2, area.top + area.height / 2);
    veil.scale(area.width, area.height);
    const opening = veil.createRadialGradient(0, 0, 0, 0, 0, 1);
    opening.addColorStop(0, black(0.85));
    opening.addColorStop(0.6, black(0.64));
    opening.addColorStop(1, black(0));
    veil.fillStyle = opening;
    veil.fillRect(-1, -1, 2, 2);
    veil.restore();
  }

  /** Só um pouco escuro atrás do relógio. */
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

  /** Traço em zigue-zague da origem até a ponta, com um halo cinza e o miolo branco. */
  function drawPulse({ from, to, progress, zigzag, strength }: Pulse) {
    if (!onScreen(from) && !onScreen(to)) return;
    const [dx, dy] = [to.screenX - from.screenX, to.screenY - from.screenY];
    const reach = Math.min(1, progress);
    const alpha = progress <= 1 ? 1 : 1 - (progress - 1) / FADE;
    const path = new Path2D();
    path.moveTo(from.screenX, from.screenY);
    zigzag.forEach((offset, i) => {
      const at = (i + 1) / (zigzag.length + 1);
      if (at < reach) path.lineTo(from.screenX + dx * at - dy * offset, from.screenY + dy * at + dx * offset);
    });
    const [x, y] = [from.screenX + dx * reach, from.screenY + dy * reach];
    path.lineTo(x, y);
    context.lineJoin = 'round';
    context.strokeStyle = `rgb(${RGB.gray})`;
    context.globalAlpha = alpha * 0.35;
    context.lineWidth = 5 * strength;
    context.stroke(path);
    context.strokeStyle = '#e9e9e9';
    context.globalAlpha = alpha * 0.9;
    context.lineWidth = 1.1 * strength;
    context.stroke(path);
    if (progress < 1) stamp('white', x, y, 9 * strength, 1);
  }

  /** Ponto de luz que segue pela linha, com um rastro curto. */
  function drawCalmPulse({ from, to, progress }: Pulse) {
    if (progress >= 1) return;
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

  const newZigzag = () => Array.from({ length: 5 }, () => (Math.random() - 0.5) * 0.24);

  function fire(from: Neuron, hops: number, strength: number, previous?: Neuron) {
    const options = from.links.filter(other => other !== previous);
    if (options.length === 0 || pulses.length >= (calm ? CALM.maxPulses : MAX_PULSES)) return;
    from.flash = 1;
    pulses.push({
      from,
      to: options[Math.floor(Math.random() * options.length)],
      progress: 0,
      duration: calm ? 2.5 + Math.random() * 2 : strength > 1 ? 0.13 : 0.35 + Math.random() * 0.4,
      hops,
      strength,
      zigzag: newZigzag(),
      nextZigzag: 0
    });
  }

  /** Cada raio acende a estrela onde chega e quase sempre segue para outra. */
  function movePulses(elapsed: number) {
    for (const neuron of neurons) neuron.flash = Math.max(0, neuron.flash - elapsed / (calm ? 2.5 : 0.9));
    for (const pulse of [...pulses]) {
      const before = pulse.progress;
      // Depois de chegar, todos se apagam no mesmo ritmo
      pulse.progress += elapsed / (before < 1 ? pulse.duration : 0.5);
      if (time > pulse.nextZigzag) {
        pulse.zigzag = newZigzag();
        pulse.nextZigzag = time + 0.07;
      }
      if (before < 1 && pulse.progress >= 1) {
        pulse.to.flash = 1;
        if (pulse.hops > 0) fire(pulse.to, pulse.hops - 1, pulse.strength, pulse.from);
      }
    }
    pulses = pulses.filter(pulse => pulse.progress < 1 + FADE);

    const start = () => {
      const visible = neurons.filter(neuron => onScreen(neuron) && neuron.links.length > 1);
      return visible[Math.floor(Math.random() * visible.length)];
    };
    if (time > nextPulse) {
      nextPulse = time + (calm ? CALM.pulseInterval : PULSE_INTERVAL) * (0.5 + Math.random());
      const from = start();
      if (from) fire(from, 4, 1);
    }
    if (!calm && time > nextBolt) {
      nextBolt = time + BOLT_INTERVAL * (0.6 + Math.random());
      const from = start();
      if (from) fire(from, 7, 1.7);
    }
  }

  function drawStars() {
    context.clearRect(0, 0, width, height);
    if (effects || calm) drawGalaxy();
    else drawDust();
  }

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    if (now - last < frameTime - 2) return;
    // Depois de uma pausa, continua de onde parou, sem salto
    const elapsed = Math.min(now - last, 50) / 1000;
    last = now;

    time += elapsed;
    moveMouse(elapsed);
    if (withPulses) movePulses(elapsed);
    drawStars();
  }

  /** A nebulosa se move por CSS, que não ocupa o processador, e para junto com as estrelas. */
  function updateNebula() {
    nebula.hidden = !effects && !calm;
    nebula.classList.toggle('moving', effects && !paused);
  }

  function wake() {
    if (frame || paused || !effects) return;
    last = performance.now() - frameTime;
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
  if (shortcuts) observer.observe(shortcuts);
  const ended = new AbortController();
  // Na janela estreita a página rola, e o centro da galáxia vai junto
  window.addEventListener('scroll', () => {
    drawStars();
    drawVeil();
  }, { passive: true, signal: ended.signal });
  if (!calm) window.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
    if (!effects || paused || pointerType === 'touch') return;
    const [fromX, fromY] = mouse.movedAt === -Infinity ? [clientX, clientY] : [mouse.x, mouse.y];
    Object.assign(mouse, { x: clientX, y: clientY, movedAt: time });
    addSparks(fromX, fromY);
  }, { passive: true, signal: ended.signal });
  document.documentElement.addEventListener('pointerleave', () => { mouse.movedAt = -Infinity; }, { signal: ended.signal });
  updateNebula();
  wake();
  return {
    setEffects,
    setPaused,
    stop() {
      setPaused(true);
      observer.disconnect();
      ended.abort();
    }
  };
}
