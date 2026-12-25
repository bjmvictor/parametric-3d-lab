// Imagem em preto e branco (SVG, PNG, JPG) → contornos. O arquivo é só desenhado como imagem, nunca inserido
// na página, então nada dentro de um SVG é executado. O resultado é um texto compacto, só com números:
//   "LxA;x y x y x y;…"  (largura x altura em pixels; cada trecho é um contorno fechado, com y para baixo)

export const SHAPES_MAX = 30000; // caracteres
const SHAPES = /^[1-9]\d{0,3}x[1-9]\d{0,3}(?:;\d{1,4}(?: \d{1,4})+)+$/;
export const isShapes = (v) => typeof v === 'string' && (v === '' || (v.length <= SHAPES_MAX && SHAPES.test(v)));

/** Simplifica uma linha (Douglas–Peucker): tira os pontos a menos de `tol` da reta. */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
    let best = tol, at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > best) { best = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const ringArea = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;

/**
 * Contornos (marching squares, com interpolação) das áreas em que ink > 0,5.
 * @param ink Float32Array w*h, de 0 (branco) a 1 (preto)
 * @returns [[[x, y], …]] contornos fechados; os furos saem no sentido contrário ao de fora
 */
export function traceInk(ink, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : ink[y * w + x]);
  const W = w + 2, next = new Map(); // aresta de entrada → [aresta de saída, ponto]
  const H = (x, y) => ((y + 1) * W + x + 1) * 2, V = (x, y) => H(x, y) + 1; // aresta à direita / abaixo do ponto (x, y)
  const cut = (a, b) => (0.5 - a) / (b - a);
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1);
    const k = (a > 0.5 ? 8 : 0) | (b > 0.5 ? 4 : 0) | (c > 0.5 ? 2 : 0) | (d > 0.5 ? 1 : 0);
    if (!k || k === 15) continue;
    const T = [H(x, y), () => [x + cut(a, b), y]], R = [V(x + 1, y), () => [x + 1, y + cut(b, c)]];
    const B = [H(x, y + 1), () => [x + cut(d, c), y + 1]], L = [V(x, y), () => [x, y + cut(a, d)]];
    // o preto fica sempre do mesmo lado de quem percorre
    const go = (p, q) => next.set(p[0], [q[0], p[1]()]);
    switch (k) {
      case 1: go(B, L); break; case 2: go(R, B); break; case 3: go(R, L); break; case 4: go(T, R); break;
      case 5: go(T, R); go(B, L); break; case 6: go(T, B); break; case 7: go(T, L); break; case 8: go(L, T); break;
      case 9: go(B, T); break; case 10: go(L, T); go(R, B); break; case 11: go(R, T); break;
      case 12: go(L, R); break; case 13: go(B, R); break; case 14: go(L, B); break;
    }
  }
  const rings = [];
  while (next.size) {
    const ring = [];
    let e = next.keys().next().value;
    while (next.has(e)) { const [to, p] = next.get(e); next.delete(e); ring.push(p); e = to; }
    if (ring.length > 2) rings.push(ring);
  }
  return rings;
}

/** Contornos → texto, simplificando o necessário para caber no limite. '' se não houver nada. */
export function encodeShapes(rings, w, h) {
  const big = rings.filter((r) => Math.abs(ringArea(r)) >= 6);
  for (let tol = 0.5; tol < 12; tol *= 1.4) {
    const out = [];
    for (const r of big) {
      // abre o contorno em duas metades: a simplificação precisa de pontas fixas
      const m = r.length >> 1;
      const s = [...simplify(r.slice(0, m + 1), tol), ...simplify([...r.slice(m), r[0]], tol).slice(1, -1)]
        .map(([x, y]) => [Math.min(w, Math.max(0, Math.round(x))), Math.min(h, Math.max(0, Math.round(y)))]);
      if (s.length > 2 && Math.abs(ringArea(s)) >= 2) out.push(s.map((p) => p.join(' ')).join(' '));
    }
    if (!out.length) return '';
    const text = `${w}x${h};${out.join(';')}`;
    if (text.length <= SHAPES_MAX) return text;
  }
  throw new Error('detalhe demais');
}

/** Texto → { w, h, rings }. */
export function decodeShapes(text) {
  if (!text || !isShapes(text)) return null;
  const [size, ...rest] = text.split(';');
  const [w, h] = size.split('x').map(Number);
  const rings = rest.map((s) => {
    const n = s.split(' ').map(Number), r = [];
    for (let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i + 1]]);
    return r;
  }).filter((r) => r.length > 2);
  return { w, h, rings };
}

const loadImage = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error('imagem inválida'));
  img.src = src;
});

/** Um SVG pode vir sem tamanho em pixels: define um, com o lado maior em `max`. */
function sizedSVG(text, max) {
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg') throw new Error('SVG inválido');
  let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || !(vb[2] > 0 && vb[3] > 0)) {
    vb = [0, 0, parseFloat(root.getAttribute('width')) || 300, parseFloat(root.getAttribute('height')) || 150];
    root.setAttribute('viewBox', vb.join(' '));
  }
  const k = max / Math.max(vb[2], vb[3]);
  root.setAttribute('width', Math.max(1, Math.round(vb[2] * k)));
  root.setAttribute('height', Math.max(1, Math.round(vb[3] * k)));
  return new XMLSerializer().serializeToString(root);
}

/** Lê o arquivo (navegador) e devolve os contornos das partes escuras. '' se não achar nenhuma. */
export async function fileToShapes(file, max = 900) {
  const svg = /svg/.test(file.type) || /\.svg$/i.test(file.name);
  const url = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sizedSVG(await file.text(), max))}` : URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const dark = new Float32Array(w * h), solid = new Float32Array(w * h);
    let clear = false;
    for (let i = 0; i < w * h; i++) {
      const a = px[i * 4 + 3] / 255;
      dark[i] = a * (1 - (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255);
      solid[i] = a;
      if (a < 0.5) clear = true;
    }
    // sem nada escuro, mas com fundo transparente: vale a silhueta (ex.: ícone branco)
    return encodeShapes(traceInk(dark, w, h), w, h) || (clear ? encodeShapes(traceInk(solid, w, h), w, h) : '');
  } finally {
    if (!svg) URL.revokeObjectURL(url);
  }
}
