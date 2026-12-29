// Cena da página inicial: o símbolo do MugenOs em 3D, com partículas em volta.
// O mouse gira o símbolo e desloca as partículas conforme a distância de cada uma.

type Point = readonly [x: number, y: number];

/** Metade do símbolo: um laço inteiro, com as duas bordas da fita. */
interface Loop {
  outer: Point[];
  inner: Point[];
}

interface Star {
  x: number;
  y: number;
  depth: number;
  size: number;
  phase: number;
}

const LAYERS = 14;
const LAYER_GAP = 0.034;
const CAMERA = 4.2;
const HALF = Math.PI / 2;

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

function ribbon(from: number, to: number, steps: number): Loop {
  const times = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  return { outer: times.map(t => edge(t, 1)), inner: times.map(t => edge(t, -1)) };
}

const LOOPS = [ribbon(-HALF, HALF, 120), ribbon(HALF, 3 * HALF, 120)];
const OVER = ribbon(HALF - 0.5, HALF + 0.5, 40);
const UNDER = ribbon(3 * HALF - 0.5, 3 * HALF + 0.5, 40);

function createStars(count: number): Star[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: 0.15 + Math.random() ** 2 * 0.85,
    size: 0.5 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2
  }));
}

/** Desenha a cena na tela toda, com o símbolo no centro de `stage`. */
export function startScene(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const context = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  let stars: Star[] = [];
  let width = 0;
  let height = 0;
  let last = 0;
  let frame = 0;

  function drawStars(time: number) {
    context.fillStyle = '#fff';
    const wrap = (value: number, size: number) => ((value % size) + size) % size;
    for (const star of stars) {
      const x = wrap(star.x * width - time * star.depth * 5 - eased.x * star.depth * 60, width);
      const y = wrap(star.y * height - time * star.depth * 2 - eased.y * star.depth * 60, height);
      context.globalAlpha = (0.2 + star.depth * 0.6) * (0.75 + 0.25 * Math.sin(time * 0.9 + star.phase));
      context.beginPath();
      context.arc(x, y, star.size * (0.6 + star.depth * 0.7), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawSymbol(time: number) {
    const box = stage.getBoundingClientRect();
    const size = Math.min(box.width * 0.42, box.height * 0.7);
    if (size <= 0 || box.bottom < 0) return;
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const yaw = -0.3 + eased.x * 0.42 + Math.sin(time * 0.35) * 0.07;
    const pitch = 0.2 + eased.y * 0.32 + Math.cos(time * 0.28) * 0.05;
    const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];

    const project = ([x, y]: Point, z: number): Point => {
      const x1 = x * cosYaw + z * sinYaw;
      const z1 = z * cosYaw - x * sinYaw;
      const y1 = y * cosPitch - z1 * sinPitch;
      const scale = (size * CAMERA) / (CAMERA - (y * sinPitch + z1 * cosPitch));
      return [centerX + x1 * scale, centerY + y1 * scale];
    };
    const line = (path: Path2D, points: Point[], z: number, start: boolean) => points.forEach((point, i) => {
      const [x, y] = project(point, z);
      if (start && i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    });
    const area = ({ outer, inner }: Loop, z: number) => {
      const path = new Path2D();
      line(path, outer, z, true);
      line(path, [...inner].reverse(), z, false);
      path.closePath();
      return path;
    };
    const edges = ({ outer, inner }: Loop, z: number) => {
      const path = new Path2D();
      line(path, outer, z, true);
      line(path, inner, z, true);
      return path;
    };

    // Do fundo para a frente: cada camada cobre a anterior e só a borda aparece
    context.lineJoin = 'round';
    for (let layer = LAYERS; layer > 0; layer--) {
      const z = -layer * LAYER_GAP;
      context.strokeStyle = `rgba(163, 112, 255, ${0.12 + 0.75 * (1 - layer / LAYERS)})`;
      context.lineWidth = 2;
      for (const loop of LOOPS) context.stroke(edges(loop, z));
      context.fillStyle = '#000';
      for (const loop of LOOPS) context.fill(area(loop, z));
    }

    const [left] = project([-1.1, 0], 0);
    const [right] = project([1.1, 0], 0);
    const shine = context.createLinearGradient(left, centerY + size * 0.4, right, centerY - size * 0.4);
    const light = Math.min(0.85, Math.max(0.35, 0.68 + eased.x * 0.2));
    shine.addColorStop(0, '#a79fb8');
    shine.addColorStop(light, '#ffffff');
    shine.addColorStop(1, '#dcd6e8');
    context.fillStyle = shine;
    for (const loop of LOOPS) context.fill(area(loop, 0));

    // No cruzamento, um vão escuro mostra qual lado da fita passa por cima
    context.save();
    context.clip(area(UNDER, 0));
    context.strokeStyle = '#000';
    context.lineWidth = size * 0.05;
    context.stroke(edges(OVER, 0));
    context.restore();
    context.fillStyle = shine;
    context.fill(area(OVER, 0));
  }

  function draw(milliseconds: number) {
    const time = milliseconds / 1000;
    const ease = 1 - Math.exp(-Math.min(0.1, time - last) * 5);
    last = time;
    eased.x += (pointer.x - eased.x) * ease;
    eased.y += (pointer.y - eased.y) * ease;
    context.clearRect(0, 0, width, height);
    drawStars(time);
    drawSymbol(time);
  }

  function loop(milliseconds: number) {
    draw(milliseconds);
    frame = requestAnimationFrame(loop);
  }

  // Quem pediu menos movimento ao sistema vê a cena parada
  function restart() {
    cancelAnimationFrame(frame);
    if (reduced.matches) {
      pointer.x = pointer.y = eased.x = eased.y = 0;
      draw(0);
    } else {
      frame = requestAnimationFrame(loop);
    }
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(420, Math.round((width * height) / 6500));
    if (stars.length !== count) stars = createStars(count);
    restart();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(stage);
  reduced.addEventListener('change', restart);
  window.addEventListener('scroll', () => { if (reduced.matches) draw(0); }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch') return;
    pointer.x = (event.clientX / width) * 2 - 1;
    pointer.y = (event.clientY / height) * 2 - 1;
  });
  document.documentElement.addEventListener('pointerleave', () => { pointer.x = pointer.y = 0; });
}
