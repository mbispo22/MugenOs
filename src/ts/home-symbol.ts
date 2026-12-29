// O símbolo do MugenOs: um infinito só de linhas finas, com pontos de luz que correm por elas.
// As linhas ficam em volta de um tubo achatado e giram ao longo dele, o que junta umas nas
// bordas e abre outras no meio.

export interface Offset {
  x: number;
  y: number;
}

/** Onde desenhar, e o mouse de -1 a 1: a frente responde antes que o fundo. */
export interface View {
  centerX: number;
  centerY: number;
  size: number;
  front: Offset;
  back: Offset;
}

/** Ponto de luz que dá uma volta inteira no laço. */
interface Pulse {
  /** Linha por onde corre, de 0 a 1. */
  path: (part: number) => Point;
  start: number;
  born: number;
  size: number;
  light: number;
}

type Projected = [x: number, y: number, depth: number];

const TURN = Math.PI * 2;
const LINES = 46;
const STEPS = 180;

/** Meia largura do tubo no plano do símbolo e em profundidade. */
const TUBE_WIDTH = 0.15;
const TUBE_DEPTH = 0.3;

/** Inclinação do símbolo, em radianos. */
const CAMERA = 4.2;
const YAW = -0.3;
const PITCH = 0.24;
const ROLL = -0.05;

/** Deslocamento máximo com o mouse, em pixels. */
const FRONT_SHIFT = 6;
const BACK_SHIFT = 10;

/** Do roxo escuro, embaixo e atrás, ao claro, onde a curva pega luz. */
const SHADES = Array.from({ length: 12 }, (_, i) => {
  const light = i / 11;
  const mix = (dark: number, bright: number) => Math.round(dark + (bright - dark) * light);
  return `rgba(${mix(58, 164)}, ${mix(38, 106)}, ${mix(140, 240)}, ${(0.16 + 0.62 * light).toFixed(2)})`;
});

/** Segundos de uma volta e entre um pulso e outro. Juntos, mantêm de 3 a 5 pulsos ao mesmo tempo. */
const LAP = 14;
const MIN_GAP = 2.9;
const MAX_GAP = 4.5;
/** Tamanho do rastro e trecho em que o pulso nasce e some, em partes da volta. */
const TRAIL = 0.075;
const TRAIL_STEPS = 18;
const FADE = 0.07;

function center(t: number): [number, number] {
  const k = 1 + Math.sin(t) ** 2;
  return [Math.cos(t) / k, (1.45 * Math.sin(t) * Math.cos(t)) / k];
}

type Point = [x: number, y: number, z: number];

/** Meio do laço na posição `t` e a direção que atravessa o tubo. */
function spine(t: number) {
  const [x, y] = center(t);
  const [ax, ay] = center(t - 0.001);
  const [bx, by] = center(t + 0.001);
  const length = Math.hypot(bx - ax, by - ay);
  // Mais fino no cruzamento, para o laço continuar legível
  const width = TUBE_WIDTH * (0.62 + 0.38 * Math.cos(t) ** 2);
  return { t, x, y, acrossX: (-(by - ay) / length) * width, acrossY: ((bx - ax) / length) * width };
}

/** Ponto da linha `angle` em um trecho do laço. */
function linePoint(angle: number, { t, x, y, acrossX, acrossY }: ReturnType<typeof spine>): Point {
  const side = Math.cos(angle + t);
  return [x + acrossX * side, y + acrossY * side, Math.sin(angle + t) * TUBE_DEPTH];
}

const SPINE = Array.from({ length: STEPS + 1 }, (_, step) => spine((step / STEPS) * TURN));
const WIREFRAME = Array.from({ length: LINES }, (_, line) => SPINE.map(part => linePoint((line / LINES) * TURN, part)));

function projector({ centerX, centerY, size, front, back }: View): (point: Point) => Projected {
  const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(YAW), Math.cos(YAW), Math.sin(PITCH), Math.cos(PITCH)];
  const [sinRoll, cosRoll] = [Math.sin(ROLL), Math.cos(ROLL)];
  return ([x, y, z]) => {
    const x1 = x * cosYaw + z * sinYaw;
    const z1 = z * cosYaw - x * sinYaw;
    const y1 = y * cosPitch - z1 * sinPitch;
    const scale = (size * CAMERA) / (CAMERA - (y * sinPitch + z1 * cosPitch));
    const depth = (1 - z / TUBE_DEPTH) / 2;
    const shift = (axis: 'x' | 'y') =>
      (front[axis] + (back[axis] - front[axis]) * depth) * (FRONT_SHIFT + (BACK_SHIFT - FRONT_SHIFT) * depth);
    return [
      centerX + (x1 * cosRoll - y1 * sinRoll) * scale + shift('x'),
      centerY + (x1 * sinRoll + y1 * cosRoll) * scale + shift('y'),
      depth
    ];
  };
}

const STILL = { x: 0, y: 0 };

/** Posições da linha a distâncias iguais na tela, para a velocidade do pulso ser constante. */
function evenPath(angle: number): (part: number) => Point {
  const project = projector({ centerX: 0, centerY: 0, size: 1, front: STILL, back: STILL });
  const points = SPINE.map(part => project(linePoint(angle, part)));
  const lengths = [0];
  for (let i = 1; i <= STEPS; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return part => {
    const wanted = (part - Math.floor(part)) * lengths[STEPS];
    const next = Math.max(1, lengths.findIndex(length => length > wanted));
    const between = (wanted - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
    return linePoint(angle, spine(((next - 1 + between) / STEPS) * TURN));
  };
}

/** As linhas de cada tom vão em um traço só: são poucos traços por quadro. */
export function drawWireframe(context: CanvasRenderingContext2D, view: View) {
  const project = projector(view);
  const paths = SHADES.map(() => new Path2D());
  for (const line of WIREFRAME) {
    let [x, y, depth] = project(line[0]);
    let current = -1;
    for (let i = 1; i < line.length; i++) {
      const [nextX, nextY, nextDepth] = project(line[i]);
      const high = 0.5 - (y - view.centerY) / (view.size * 1.3);
      const light = 0.62 * (1 - depth) + 0.42 * high;
      const shade = Math.max(0, Math.min(SHADES.length - 1, Math.round(light * (SHADES.length - 1))));
      if (shade !== current) paths[shade].moveTo(x, y);
      paths[shade].lineTo(nextX, nextY);
      current = shade;
      [x, y, depth] = [nextX, nextY, nextDepth];
    }
  }
  context.lineJoin = 'round';
  context.lineWidth = Math.max(0.6, view.size / 560);
  paths.forEach((path, i) => {
    context.strokeStyle = SHADES[i];
    context.stroke(path);
  });
}

export class Pulses {
  private pulses: Pulse[] = [];
  private next = 0.8;
  private glows: Record<'white' | 'purple', HTMLCanvasElement>;

  /** Já começa com alguns no caminho, para o símbolo não abrir vazio. */
  constructor(glows: Record<'white' | 'purple', HTMLCanvasElement>) {
    this.glows = glows;
    for (const age of [0.7, 0.44, 0.17]) this.add(-age * LAP);
  }

  /** `time` são os segundos de movimento, sem contar as pausas. */
  move(time: number) {
    this.pulses = this.pulses.filter(({ born }) => time - born < LAP);
    if (time < this.next) return;
    this.add(time);
    this.next = time + MIN_GAP + Math.random() * (MAX_GAP - MIN_GAP);
  }

  /** Todos têm a mesma velocidade, então quem nasce longe dos outros continua longe. */
  private add(born: number) {
    const distance = (start: number) => Math.min(1, ...this.pulses.map(pulse => {
      const gap = Math.abs(start - (pulse.start + (born - pulse.born) / LAP)) % 1;
      return Math.min(gap, 1 - gap);
    }));
    const start = Array.from({ length: 5 }, Math.random).reduce((best, other) => distance(other) > distance(best) ? other : best);
    this.pulses.push({
      path: evenPath(Math.random() * TURN),
      start,
      born,
      size: 0.75 + Math.random() * 0.5,
      light: 0.7 + Math.random() * 0.3
    });
  }

  draw(context: CanvasRenderingContext2D, view: View, time: number) {
    const project = projector(view);
    const unit = Math.max(0.8, view.size / 300);
    context.lineCap = 'butt';
    for (const { path, start, born, size, light } of this.pulses) {
      const age = (time - born) / LAP;
      const alpha = light * Math.max(0, Math.min(1, age / FADE, (1 - age) / FADE));
      const at = (part: number) => project(path(start + part));
      let [x, y] = at(age - TRAIL);
      context.strokeStyle = '#f1e9ff';
      for (let i = 1; i <= TRAIL_STEPS; i++) {
        const near = i / TRAIL_STEPS;
        const [nextX, nextY] = at(age - TRAIL * (1 - near));
        context.globalAlpha = alpha * near ** 2.2 * 0.9;
        context.lineWidth = unit * size * (0.5 + 1.7 * near);
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(nextX, nextY);
        context.stroke();
        [x, y] = [nextX, nextY];
      }
      context.globalAlpha = alpha;
      for (const [glow, radius] of [[this.glows.purple, 20], [this.glows.white, 8]] as const) {
        const halo = radius * unit * size;
        context.drawImage(glow, x - halo, y - halo, halo * 2, halo * 2);
      }
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(x, y, 1.9 * unit * size, 0, TURN);
      context.fill();
    }
    context.globalAlpha = 1;
  }
}
