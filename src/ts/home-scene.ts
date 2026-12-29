// Cena da página inicial: o símbolo do MugenOs em 3D, com partículas em volta.
// Com o mouse, as linhas de trás se deslocam e o símbolo da frente quase não sai do lugar.
// Nada é redesenhado com o mouse parado.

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
  alpha: number;
}

const LAYERS = 14;
const LAYER_GAP = 0.034;
const CAMERA = 4.2;
const HALF = Math.PI / 2;

/** Inclinação fixa do símbolo, em radianos. */
const YAW = -0.3;
const PITCH = 0.22;

/** Deslocamento máximo em cada eixo, em pixels. O símbolo da frente vai para o lado oposto. */
const LINES_SHIFT = 12;
const FRONT_SHIFT = -2;
const STARS_SHIFT = 20;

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
    alpha: 0.6 + Math.random() * 0.4
  }));
}

interface Shapes {
  /** Camadas roxas, da mais distante para a mais próxima. */
  layers: { edges: Path2D[]; areas: Path2D[]; color: string; shift: number }[];
  front: Path2D[];
  over: Path2D;
  overEdges: Path2D;
  under: Path2D;
  shine: CanvasGradient;
  gap: number;
}

/** Calcula os contornos uma vez por tamanho, em volta do ponto 0,0. Mover é só deslocar. */
function createShapes(context: CanvasRenderingContext2D, size: number): Shapes {
  const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(YAW), Math.cos(YAW), Math.sin(PITCH), Math.cos(PITCH)];
  const project = ([x, y]: Point, z: number): Point => {
    const x1 = x * cosYaw + z * sinYaw;
    const z1 = z * cosYaw - x * sinYaw;
    const y1 = y * cosPitch - z1 * sinPitch;
    const scale = (size * CAMERA) / (CAMERA - (y * sinPitch + z1 * cosPitch));
    return [x1 * scale, y1 * scale];
  };
  const line = (path: Path2D, points: Point[], z: number, start: boolean) => points.forEach((point, i) => {
    const [x, y] = project(point, z);
    if (start && i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  const area = ({ outer, inner }: Loop, z = 0) => {
    const path = new Path2D();
    line(path, outer, z, true);
    line(path, [...inner].reverse(), z, false);
    path.closePath();
    return path;
  };
  const edges = ({ outer, inner }: Loop, z = 0) => {
    const path = new Path2D();
    line(path, outer, z, true);
    line(path, inner, z, true);
    return path;
  };

  const layers = Array.from({ length: LAYERS }, (_, i) => {
    const distance = (LAYERS - i) / LAYERS;
    const z = -distance * LAYERS * LAYER_GAP;
    return {
      edges: LOOPS.map(loop => edges(loop, z)),
      areas: LOOPS.map(loop => area(loop, z)),
      color: `rgba(163, 112, 255, ${0.12 + 0.75 * (1 - distance)})`,
      shift: LINES_SHIFT * distance
    };
  });
  const [left] = project([-1.1, 0], 0);
  const [right] = project([1.1, 0], 0);
  const shine = context.createLinearGradient(left, size * 0.4, right, -size * 0.4);
  shine.addColorStop(0, '#a79fb8');
  shine.addColorStop(0.68, '#ffffff');
  shine.addColorStop(1, '#dcd6e8');
  return { layers, front: LOOPS.map(loop => area(loop)), over: area(OVER), overEdges: edges(OVER), under: area(UNDER), shine, gap: size * 0.05 };
}

/** Desenha a cena na tela toda, com o símbolo no centro de `stage`. */
export function startScene(canvas: HTMLCanvasElement, stage: HTMLElement, parallax: boolean) {
  const context = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const target = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  let stars: Star[] = [];
  let shapes: Shapes;
  let shapesSize = -1;
  let width = 0;
  let height = 0;
  let last = 0;
  let frame = 0;

  function drawStars() {
    context.fillStyle = '#fff';
    for (const star of stars) {
      context.globalAlpha = (0.2 + star.depth * 0.6) * star.alpha;
      context.beginPath();
      context.arc(
        star.x * width + eased.x * star.depth * STARS_SHIFT,
        star.y * height + eased.y * star.depth * STARS_SHIFT,
        star.size * (0.6 + star.depth * 0.7), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawSymbol() {
    const box = stage.getBoundingClientRect();
    const size = Math.min(box.width * 0.42, box.height * 0.7);
    if (size <= 0 || box.bottom < 0) return;
    if (size !== shapesSize) {
      shapes = createShapes(context, size);
      shapesSize = size;
    }
    const moved = (shift: number, paint: () => void) => {
      context.save();
      context.translate(box.left + box.width / 2 + eased.x * shift, box.top + box.height / 2 + eased.y * shift);
      paint();
      context.restore();
    };

    // Do fundo para a frente: cada camada cobre a anterior e só a borda aparece
    context.lineJoin = 'round';
    context.lineWidth = 2;
    for (const layer of shapes.layers) {
      moved(layer.shift, () => {
        context.strokeStyle = layer.color;
        for (const path of layer.edges) context.stroke(path);
        context.fillStyle = '#000';
        for (const path of layer.areas) context.fill(path);
      });
    }
    moved(FRONT_SHIFT, () => {
      context.fillStyle = shapes.shine;
      for (const path of shapes.front) context.fill(path);
      // No cruzamento, um vão escuro mostra qual lado da fita passa por cima
      context.save();
      context.clip(shapes.under);
      context.strokeStyle = '#000';
      context.lineWidth = shapes.gap;
      context.stroke(shapes.overEdges);
      context.restore();
      context.fill(shapes.over);
    });
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    drawStars();
    drawSymbol();
  }

  function animate(now: number) {
    const elapsed = now - last;
    if (elapsed < FRAME - 2) {
      frame = requestAnimationFrame(animate);
      return;
    }
    last = now;
    const ease = 1 - Math.exp(-Math.min(elapsed, 50) / 320);
    eased.x += (target.x - eased.x) * ease;
    eased.y += (target.y - eased.y) * ease;
    // Falta menos de um décimo de pixel: chega ao lugar e para
    const arrived = Math.abs(target.x - eased.x) < 0.004 && Math.abs(target.y - eased.y) < 0.004;
    if (arrived) Object.assign(eased, target);
    draw();
    frame = arrived ? 0 : requestAnimationFrame(animate);
  }

  function moveTo(x: number, y: number) {
    if (!parallax || reduced.matches) return;
    target.x = Math.max(-1, Math.min(1, x));
    target.y = Math.max(-1, Math.min(1, y));
    if (frame) return;
    last = performance.now() - FRAME;
    frame = requestAnimationFrame(animate);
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
    draw();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(stage);
  // Na janela estreita a página rola, e o símbolo vai junto
  window.addEventListener('scroll', () => { if (!frame) draw(); }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') moveTo((event.clientX / width) * 2 - 1, (event.clientY / height) * 2 - 1);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => moveTo(0, 0));
  reduced.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    target.x = target.y = eased.x = eased.y = 0;
    draw();
  });
}
