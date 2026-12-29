// Cena da página inicial, em duas telas sobrepostas:
// - ao fundo, uma galáxia que gira devagar em volta do símbolo. As estrelas se ligam, e
//   pulsos e raios correm entre elas como sinapses. Ela se move sozinha;
// - na frente, o símbolo do MugenOs em 3D, que só se move ao acompanhar o mouse.
// Com a janela escondida, tudo para.

type Point = readonly [x: number, y: number];

/** As duas bordas de um trecho da fita. */
interface Ribbon {
  outer: Point[];
  inner: Point[];
}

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

type Color = 'white' | 'purple';
const RGB: Record<Color, string> = { white: '255, 255, 255', purple: '163, 112, 255' };

const LAYERS = 14;
const LAYER_GAP = 0.034;
const CAMERA = 4.2;
const HALF = Math.PI / 2;

/** Inclinação do símbolo em repouso e quanto o mouse a muda, em radianos. */
const YAW = -0.3;
const PITCH = 0.22;
const YAW_SHIFT = 0.16;
const PITCH_SHIFT = 0.12;

/** Deslocamento máximo com o mouse em cada eixo, em pixels: quanto mais ao fundo, maior. */
const FRONT_SHIFT = 16;
const LINES_SHIFT = 24;
const GALAXY_SHIFT = 32;

/** Raio da galáxia, em partes do maior lado da janela: passa dos cantos em tela cheia. */
const GALAXY_RADIUS = 0.62;
/** O disco visto de lado, e não de cima. */
const GALAXY_TILT = 0.56;
/** Segundos para uma volta completa. */
const GALAXY_TURN = 240;
const ARMS = 2;
const ARM_TWIST = 2.6;

const STARS = 1700;
const NEURONS = 190;
const LINK_DISTANCE = 0.17;

const MAX_PULSES = 18;
const PULSE_INTERVAL = 0.28;
/** De tempos em tempos, um raio mais forte atravessa várias estrelas. */
const BOLT_INTERVAL = 2.6;
/** Parte do caminho em que o raio ainda se apaga, depois de chegar. */
const FADE = 0.6;

/** No máximo 60 quadros por segundo, mesmo em monitores mais rápidos. */
const FRAME = 1000 / 60;

function edge(t: number, side: 1 | -1): Point {
  const at = (u: number): Point => {
    const k = 1 + Math.sin(u) ** 2;
    return [Math.cos(u) / k, (1.36 * Math.sin(u) * Math.cos(u)) / k];
  };
  const [x, y] = at(t);
  const [ax, ay] = at(t - 0.001);
  const [bx, by] = at(t + 0.001);
  const length = Math.hypot(bx - ax, by - ay);
  // A fita é mais larga nas pontas e mais fina no cruzamento
  const width = (0.085 + 0.075 * Math.cos(t) ** 2) * side;
  return [x - ((by - ay) / length) * width, y + ((bx - ax) / length) * width];
}

function ribbon(from: number, to: number, steps: number): Ribbon {
  const times = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  return { outer: times.map(t => edge(t, 1)), inner: times.map(t => edge(t, -1)) };
}

const LOOPS = [ribbon(-HALF, HALF, 90), ribbon(HALF, 3 * HALF, 90)];
const OVER = ribbon(HALF - 0.5, HALF + 0.5, 40);
const UNDER = ribbon(3 * HALF - 0.5, 3 * HALF + 0.5, 40);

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

function createStar(spread: number, purple: number): Star {
  const { x, y, radius } = inArm(spread);
  return {
    x,
    y,
    height: (Math.random() - 0.5) * 0.16 * (1.2 - radius),
    size: 0.7 + Math.random() ** 2 * 1.3,
    color: Math.random() < purple ? 'purple' : 'white',
    light: (0.35 + Math.random() * 0.65) * (1 - radius * 0.45),
    phase: Math.random() * Math.PI * 2,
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

/** A névoa dos braços, pintada uma vez e depois só girada. */
function createNebula(glows: Record<Color, HTMLCanvasElement>): HTMLCanvasElement {
  const nebula = document.createElement('canvas');
  nebula.width = nebula.height = 768;
  const context = nebula.getContext('2d')!;
  context.globalCompositeOperation = 'lighter';
  // Poucas manchas e bem visíveis: muitas quase transparentes arredondam para cinza
  for (let i = 0; i < 210; i++) {
    const { x, y, radius } = inArm(0.45);
    const size = 34 + Math.random() * 60 * (0.6 + radius);
    context.globalAlpha = 0.13 * (1.08 - radius);
    context.drawImage(glows.purple, 384 + x * 340 - size, 384 + y * 340 - size, size * 2, size * 2);
  }
  context.globalAlpha = 0.35;
  context.drawImage(glows.white, 304, 304, 160, 160);
  return nebula;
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

/** O que se move na cena. */
export interface Motion {
  /** O símbolo acompanha o mouse. */
  symbol: boolean;
  /** Estrelas ligadas, com pulsos. Sem isso, ficam só estrelas paradas. */
  effects: boolean;
}

export interface Scene {
  setMotion(motion: Motion): void;
  /** Para tudo onde está, ou continua. */
  setPaused(paused: boolean): void;
}

/** Desenha as estrelas na tela toda e o símbolo no centro de `stage`. */
export function startScene(starsCanvas: HTMLCanvasElement, symbolCanvas: HTMLCanvasElement, stage: HTMLElement, motion: Motion): Scene {
  const context = starsCanvas.getContext('2d')!;
  const symbol = symbolCanvas.getContext('2d')!;
  const glows = { white: createGlow('white'), purple: createGlow('purple') };
  const target = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  const nebula = createNebula(glows);
  const stars = Array.from({ length: STARS }, () => createStar(0.95, 0.35));
  const neurons = createNeurons();
  const dust = createDust(260);
  let pulses: Pulse[] = [];
  let width = 0;
  let height = 0;
  /** Segundos de movimento. Não conta o tempo com a janela escondida. */
  let time = 0;
  let nextPulse = 0;
  let nextBolt = 1;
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
    const centerX = box.left + box.width / 2 + eased.x * GALAXY_SHIFT;
    const centerY = box.top + box.height / 2 + eased.y * GALAXY_SHIFT;
    const radius = Math.max(width, height) * GALAXY_RADIUS;
    const angle = (time / GALAXY_TURN) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];

    context.save();
    context.translate(centerX, centerY);
    context.scale(1, GALAXY_TILT);
    context.rotate(angle);
    context.drawImage(nebula, -radius * 1.13, -radius * 1.13, radius * 2.26, radius * 2.26);
    context.restore();

    const place = (star: Star) => {
      const x = star.x * cos - star.y * sin;
      const y = star.x * sin + star.y * cos;
      // Quem está na frente do disco, mais embaixo, fica maior e se desloca mais com o mouse
      const near = 1 + y * 0.18;
      star.screenX = centerX + x * near * radius + eased.x * GALAXY_SHIFT * y * 0.3;
      star.screenY = centerY + (y * near * GALAXY_TILT - star.height) * radius + eased.y * GALAXY_SHIFT * y * 0.3;
    };
    for (const star of stars) {
      place(star);
      if (!onScreen(star)) continue;
      context.globalAlpha = star.light * (0.65 + 0.35 * Math.sin(time * 1.4 + star.phase));
      context.fillStyle = `rgb(${RGB[star.color]})`;
      context.fillRect(star.screenX, star.screenY, star.size, star.size);
    }
    neurons.forEach(place);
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
    dimBehindText(box);
    context.globalAlpha = 1;
  }

  /** Os textos ficam em volta do símbolo: ali a galáxia aparece mais fraca, para dar para ler. */
  function dimBehindText({ left, right, bottom }: DOMRect) {
    const fade = (x: number, y: number, toX: number, toY: number, area: [number, number, number, number]) => {
      const gradient = context.createLinearGradient(x, y, toX, toY);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      context.fillStyle = gradient;
      context.fillRect(...area);
    };
    context.globalAlpha = 1;
    if (left > 100) {
      fade(left, 0, left * 0.6, 0, [0, 0, left, height]);
      fade(right, 0, right + (width - right) * 0.4, 0, [right, 0, width - right, height]);
    }
    fade(0, bottom, 0, bottom + 40, [0, bottom, width, height - bottom]);
  }

  function drawLinks() {
    context.lineWidth = 1;
    context.strokeStyle = `rgb(${RGB.purple})`;
    for (const neuron of neurons) {
      for (const other of neuron.links) {
        // Cada ligação está nas duas pontas, e basta desenhar uma vez
        if (neuron.phase > other.phase || !(onScreen(neuron) || onScreen(other))) continue;
        context.globalAlpha = 0.28 * Math.min(neuron.light, other.light) + 0.3 * Math.max(neuron.flash, other.flash);
        context.beginPath();
        context.moveTo(neuron.screenX, neuron.screenY);
        context.lineTo(other.screenX, other.screenY);
        context.stroke();
      }
    }
  }

  /** Traço em zigue-zague da origem até a ponta, com um halo roxo e o miolo branco. */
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
    context.strokeStyle = `rgb(${RGB.purple})`;
    context.globalAlpha = alpha * 0.35;
    context.lineWidth = 5 * strength;
    context.stroke(path);
    context.strokeStyle = '#efe6ff';
    context.globalAlpha = alpha * 0.9;
    context.lineWidth = 1.1 * strength;
    context.stroke(path);
    if (progress < 1) stamp('white', x, y, 9 * strength, 1);
  }

  const newZigzag = () => Array.from({ length: 5 }, () => (Math.random() - 0.5) * 0.24);

  function fire(from: Neuron, hops: number, strength: number, previous?: Neuron) {
    const options = from.links.filter(other => other !== previous);
    if (options.length === 0 || pulses.length >= MAX_PULSES) return;
    from.flash = 1;
    pulses.push({
      from,
      to: options[Math.floor(Math.random() * options.length)],
      progress: 0,
      duration: strength > 1 ? 0.13 : 0.35 + Math.random() * 0.4,
      hops,
      strength,
      zigzag: newZigzag(),
      nextZigzag: 0
    });
  }

  /** Cada raio acende a estrela onde chega e quase sempre segue para outra. */
  function movePulses(elapsed: number) {
    for (const neuron of neurons) neuron.flash = Math.max(0, neuron.flash - elapsed / 0.9);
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
      nextPulse = time + PULSE_INTERVAL * (0.5 + Math.random());
      const from = start();
      if (from) fire(from, 4, 1);
    }
    if (time > nextBolt) {
      nextBolt = time + BOLT_INTERVAL * (0.6 + Math.random());
      const from = start();
      if (from) fire(from, 7, 1.7);
    }
  }

  function drawSymbol() {
    symbol.clearRect(0, 0, width, height);
    const mouse = motion.symbol ? eased : { x: 0, y: 0 };
    const box = stage.getBoundingClientRect();
    const size = Math.min(box.width * 0.37, box.height * 0.6);
    if (size <= 0 || box.bottom < 0) return;
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const yaw = YAW + mouse.x * YAW_SHIFT;
    const pitch = PITCH + mouse.y * PITCH_SHIFT;
    const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];

    const project = (points: Point[], z: number, shift: number): Point[] => points.map(([x, y]) => {
      const x1 = x * cosYaw + z * sinYaw;
      const z1 = z * cosYaw - x * sinYaw;
      const y1 = y * cosPitch - z1 * sinPitch;
      const scale = (size * CAMERA) / (CAMERA - (y * sinPitch + z1 * cosPitch));
      return [centerX + mouse.x * shift + x1 * scale, centerY + mouse.y * shift + y1 * scale];
    });
    const shape = ({ outer, inner }: Ribbon, z = 0, shift = FRONT_SHIFT) => {
      const [first, second] = [project(outer, z, shift), project(inner, z, shift)];
      const edges = new Path2D();
      const area = new Path2D();
      first.forEach(([x, y], i) => { edges[i ? 'lineTo' : 'moveTo'](x, y); area[i ? 'lineTo' : 'moveTo'](x, y); });
      second.forEach(([x, y], i) => edges[i ? 'lineTo' : 'moveTo'](x, y));
      for (let i = second.length - 1; i >= 0; i--) area.lineTo(...second[i] as [number, number]);
      area.closePath();
      return { edges, area };
    };

    // Do fundo para a frente: cada camada cobre a anterior e só a borda aparece
    symbol.lineJoin = 'round';
    symbol.lineWidth = 2;
    for (let layer = LAYERS; layer > 0; layer--) {
      const distance = layer / LAYERS;
      const shapes = LOOPS.map(loop => shape(loop, -layer * LAYER_GAP, FRONT_SHIFT + (LINES_SHIFT - FRONT_SHIFT) * distance));
      symbol.strokeStyle = `rgba(${RGB.purple}, ${0.12 + 0.75 * (1 - distance)})`;
      for (const { edges } of shapes) symbol.stroke(edges);
      symbol.fillStyle = '#000';
      for (const { area } of shapes) symbol.fill(area);
    }

    const shine = symbol.createLinearGradient(centerX - size * 1.1, centerY + size * 0.4, centerX + size * 1.1, centerY - size * 0.4);
    shine.addColorStop(0, '#a79fb8');
    shine.addColorStop(Math.min(0.9, Math.max(0.3, 0.6 - yaw * 0.7)), '#ffffff');
    shine.addColorStop(1, '#dcd6e8');
    symbol.fillStyle = shine;
    for (const loop of LOOPS) symbol.fill(shape(loop).area);
    // No cruzamento, um vão escuro mostra qual lado da fita passa por cima
    const over = shape(OVER);
    symbol.save();
    symbol.clip(shape(UNDER).area);
    symbol.strokeStyle = '#000';
    symbol.lineWidth = size * 0.05;
    symbol.stroke(over.edges);
    symbol.restore();
    symbol.fill(over.area);
  }

  function drawStars() {
    context.clearRect(0, 0, width, height);
    drawDust();
    if (motion.effects) drawGalaxy();
  }

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    if (now - last < FRAME - 2) return;
    // Depois de uma pausa, continua de onde parou, sem salto
    const elapsed = Math.min(now - last, 50) / 1000;
    last = now;

    const following = Math.abs(target.x - eased.x) > 0.004 || Math.abs(target.y - eased.y) > 0.004;
    if (following) {
      const ease = 1 - Math.exp(-elapsed / 0.32);
      eased.x += (target.x - eased.x) * ease;
      eased.y += (target.y - eased.y) * ease;
      if (motion.symbol) drawSymbol();
    }
    if (motion.effects) {
      time += elapsed;
      movePulses(elapsed);
      drawStars();
    } else if (!following) {
      // Nada mais se move: só volta a desenhar com o mouse
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function wake() {
    if (frame || paused) return;
    last = performance.now() - FRAME;
    frame = requestAnimationFrame(animate);
  }

  function setMotion(next: Motion) {
    motion = next;
    if (!motion.symbol && !motion.effects) target.x = target.y = eased.x = eased.y = 0;
    drawStars();
    drawSymbol();
    wake();
  }

  function setPaused(on: boolean) {
    paused = on;
    cancelAnimationFrame(frame);
    frame = 0;
    wake();
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = starsCanvas.clientWidth;
    height = starsCanvas.clientHeight;
    for (const layer of [context, symbol]) {
      layer.canvas.width = Math.round(width * ratio);
      layer.canvas.height = Math.round(height * ratio);
      layer.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    drawStars();
    drawSymbol();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(starsCanvas);
  observer.observe(stage);
  // Na janela estreita a página rola, e o símbolo vai junto
  window.addEventListener('scroll', () => {
    drawStars();
    drawSymbol();
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if ((!motion.symbol && !motion.effects) || event.pointerType === 'touch') return;
    target.x = (event.clientX / width) * 2 - 1;
    target.y = (event.clientY / height) * 2 - 1;
    wake();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    target.x = target.y = 0;
    wake();
  });
  wake();
  return { setMotion, setPaused };
}
