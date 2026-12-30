// Luz dos painéis de vidro da página inicial: a borda acesa de um lado, que some na direção
// do outro, e a poeira de estrelas no topo. É um desenho parado, refeito só quando o painel muda de tamanho.

import { el } from './dom.ts';

/** Quanto o desenho passa do painel, para o brilho não ser cortado. O mesmo valor está em home.css. */
const MARGIN = 40;
const RADIUS = 22;
const DUST = 420;

const white = (alpha: number) => `rgba(255, 255, 255, ${alpha})`;

interface LightOptions {
  /** Lado de onde a luz vem. */
  side: 'left' | 'right';
  /** De 0 a 1. */
  strength: number;
}

/** Vai dentro do painel, atrás do texto. */
export function createPanelLight({ side, strength }: LightOptions): HTMLCanvasElement {
  const canvas = el('canvas', 'light');
  canvas.ariaHidden = 'true';
  canvas.style.opacity = String(strength);
  new ResizeObserver(() => {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.clientWidth > MARGIN * 2) draw(canvas, side === 'right');
  }).observe(canvas);
  return canvas;
}

function draw(canvas: HTMLCanvasElement, mirrored: boolean) {
  const context = canvas.getContext('2d')!;
  const scale = canvas.width / canvas.clientWidth;
  const width = canvas.clientWidth - MARGIN * 2;
  const height = canvas.clientHeight - MARGIN * 2;
  context.scale(scale, scale);
  context.translate(MARGIN, MARGIN);
  // Tudo é desenhado com a luz à esquerda
  if (mirrored) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }

  const glow = (x: number, y: number, radius: number, alpha: number) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, white(alpha));
    gradient.addColorStop(1, white(0));
    return gradient;
  };
  const edge = new Path2D();
  edge.roundRect(0.6, 0.6, width - 1.2, height - 1.2, RADIUS);

  context.save();
  context.clip(edge);
  for (const light of [glow(20, -10, 170, 0.13), glow(20, height + 8, 110, 0.08)]) {
    context.fillStyle = light;
    context.fillRect(0, 0, width, height);
  }
  context.fillStyle = '#fff';
  for (let i = 0; i < DUST; i++) {
    const x = Math.random() * width * 0.95;
    const y = Math.random() ** 2.4 * height * 0.6;
    const size = 0.35 + Math.random() * 0.65;
    context.globalAlpha = (0.12 + Math.random() * 0.6) * (1 - x / width) ** 0.7 * (1 - y / (height * 0.62));
    context.fillRect(x, y, size, size);
  }
  context.restore();

  const stroke = (style: CanvasGradient, lineWidth: number, blur = 0) => {
    context.save();
    // O desfoque não segue a escala da tela
    if (blur > 0) context.filter = `blur(${blur * scale}px)`;
    context.strokeStyle = style;
    context.lineWidth = lineWidth;
    context.stroke(edge);
    context.restore();
  };
  const fade = context.createLinearGradient(0, 0, width, 0);
  fade.addColorStop(0, white(0.62));
  fade.addColorStop(0.35, white(0.48));
  fade.addColorStop(1, white(0.05));
  // Os cantos do lado aceso brilham mais que o resto da borda
  stroke(glow(26, 4, 120, 0.75), 7, 11);
  stroke(glow(30, height - 2, 120, 0.95), 7, 11);
  stroke(glow(26, 4, 130, 0.7), 3, 3);
  stroke(glow(30, height - 2, 130, 0.85), 3, 3);
  stroke(fade, 1.1);
  stroke(glow(26, 2, 150, 0.9), 1.3);
  stroke(glow(30, height, 150, 1), 1.4);

  // Estrelas maiores, sempre longe do texto
  const at = 0.28 + Math.random() * 0.14;
  drawStar(width * at, 0.6, 17, 0.95);
  drawStar(width * (at + 0.3 + Math.random() * 0.1), 0.6, 10, 0.75);
  drawStar(width * 0.92, 12, 4, 0.45);

  function drawStar(x: number, y: number, size: number, alpha: number) {
    context.save();
    context.translate(x, y);
    context.globalAlpha = alpha;
    for (const [radius, light] of [[size * 0.32, 1], [size * 0.9, 0.25]]) {
      context.fillStyle = glow(0, 0, radius, light);
      context.fillRect(-size, -size, size * 2, size * 2);
    }
    context.fillStyle = glow(0, 0, 1, 1);
    for (const [scaleX, scaleY] of [[size, 0.5], [0.5, size]]) {
      context.save();
      context.scale(scaleX, scaleY);
      context.fillRect(-1, -1, 2, 2);
      context.restore();
    }
    context.restore();
  }
}
