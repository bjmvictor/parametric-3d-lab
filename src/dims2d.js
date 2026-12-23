// Cotas da vista 2D: largura, altura e espessura da peça em mm, desenhadas sobre o visualizador.
import { t as tr, num } from './i18n.js';

const fmt = (v) => `${num(v, 1)} mm`;

/** Seta (ponta) em (x, y) apontando no ângulo `a`. */
function arrow(ctx, x, y, a) {
  const s = 7;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - s * Math.cos(a - 0.4), y - s * Math.sin(a - 0.4));
  ctx.lineTo(x - s * Math.cos(a + 0.4), y - s * Math.sin(a + 0.4));
  ctx.closePath();
  ctx.fill();
}

/** Rótulo em pílula centrado em (x, y). */
function pill(ctx, text, x, y, { rotate = 0, strong = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotate);
  ctx.font = `${strong ? 700 : 600} 12.5px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 16, h = 22;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(29,36,51,.18)';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 11);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1d2433';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0.5);
  ctx.restore();
}

/** Linha de cota de (x0,y0) a (x1,y1), com pontas e rótulo no meio. */
function dimLine(ctx, x0, y0, x1, y1, label, vertical) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  arrow(ctx, x0, y0, a + Math.PI);
  arrow(ctx, x1, y1, a);
  pill(ctx, label, (x0 + x1) / 2, (y0 + y1) / 2, { rotate: vertical ? -Math.PI / 2 : 0, strong: true });
}

/**
 * Desenha as cotas da caixa envolvente `box` (THREE.Box3) usando `toScreen(x, y, z)` do visualizador.
 */
export function drawDims(canvas, box, toScreen) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!box || box.isEmpty()) return;

  const { min, max } = box;
  const z = max.z;
  const [X0, Y1] = toScreen(min.x, min.y, z); // canto inferior esquerdo (y da tela cresce para baixo)
  const [X1, Y0] = toScreen(max.x, max.y, z);
  const w = max.x - min.x, h = max.y - min.y, t = max.z - min.z;

  const col = '#16a36a';
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 1.25;

  // caixa envolvente tracejada
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(22,163,106,.55)';
  ctx.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
  ctx.restore();

  // largura: abaixo da peça
  const gy = Y1 + 34;
  ctx.beginPath();
  ctx.moveTo(X0, Y1 + 4); ctx.lineTo(X0, gy + 6);
  ctx.moveTo(X1, Y1 + 4); ctx.lineTo(X1, gy + 6);
  ctx.stroke();
  dimLine(ctx, X0, gy, X1, gy, fmt(w), false);

  // altura: à esquerda da peça
  const gx = X0 - 34;
  ctx.beginPath();
  ctx.moveTo(X0 - 4, Y0); ctx.lineTo(gx - 6, Y0);
  ctx.moveTo(X0 - 4, Y1); ctx.lineTo(gx - 6, Y1);
  ctx.stroke();
  dimLine(ctx, gx, Y1, gx, Y0, fmt(h), true);

  // espessura: rótulo acima, à direita
  pill(ctx, tr('Espessura {v}', { v: fmt(t) }), (X0 + X1) / 2, Y0 - 24);
}
