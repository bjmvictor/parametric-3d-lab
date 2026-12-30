// Extras das capinhas: esqueleto (só quinas e um fundo fino), cota de malha, suporte articulado, encaixe do anel magnético e
// logo. Mesmas coordenadas de phoneCase.js: vista por trás, d = profundidade a partir da face de fora do fundo.
import { union, difference, intersection, offset, opening, closing, tidy, circle, ellipse, rect, roundRect, polygon, strokes, bbox, area, components, translate, rotate, scale, isEmpty } from './geom2d.js';
import { extrude } from './mesh.js';

const biggest = (r) => components(r).reduce((a, b) => (area(b) > area(a) ? b : a), []);
const line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

/* ---------- esqueleto ---------- */
/** Forma do fundo e das garras, vista por trás: {shape, grips}. */
export function skeleton(p, { W, H, keep }) {
  const rib = p.skelW, grip = p.skelGrip, cam = isEmpty(keep) ? [] : offset(keep, rib * 0.75), y1 = isEmpty(keep) ? H * 0.5 : bbox(cam).y0;
  const grips = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sy) => circle(sx * (W - 1), sy * (H - 1), grip, 64)));
  // silhueta: cintura no meio, abrindo até as quinas; shift tira o eixo do centro
  const body = (half, shift) => {
    const side = (k) => line(80, (u) => { const v = 2 * u - 1; return [W * Math.max(-1, Math.min(1, shift(v) + k * half(v))), v * H]; });
    const hull = polygon([...side(1), ...side(-1).reverse()]), arch = [-1, 1].flatMap((s) => ellipse(0, s * H, Math.max(4, W - grip * 0.8), H * 0.15));
    return difference(hull, arch);
  };
  const flare = (v) => 0.62 * Math.max(0, (Math.abs(v) - 0.6) / 0.4) ** 1.5;
  let solid, holes = [];
  if (p.body === 'cross') {
    const c = Math.min(0, y1 - W * 0.4), r = W * 0.34;
    const arm = (sx, sy) => line(24, (u) => { const k = u ** 1.35; return [sx * W * k, c + (sy * H - c) * u]; });
    solid = union(strokes([arm(1, 1), arm(-1, 1), arm(1, -1), arm(-1, -1)], rib * 1.7), circle(0, c, r + rib, 72));
    holes = circle(0, c, r, 72);
  } else if (p.body === 'waist') {
    const r = W * 0.36, c = Math.min(0, y1 - r - rib * 0.6);
    solid = union(body((v) => 0.5 + 0.1 * Math.cos(v * Math.PI * 2) + flare(v), () => 0), circle(0, c, r + rib, 72));
    holes = union(circle(0, c, r, 72), opening(difference(offset(solid, -rib), circle(0, c, r + rib, 72)), 4));
  } else {
    const shift = (v) => 0.17 * Math.sin(v * 5.2 + 0.4) * (1 - v * v);
    solid = body((v) => 0.5 + 0.07 * Math.cos(v * 9) + flare(v), shift);
    const bean = (v, dx, rx, ry, tilt) => translate(rotate(ellipse(0, 0, rx, ry), tilt), W * (shift(v) + dx), H * v);
    holes = intersection(union(
      ...[-0.5, -0.24, 0.02, 0.28].map((v, i) => bean(v, i % 2 ? 0.05 : -0.05, W * 0.3, H * 0.09, i % 2 ? -0.5 : 0.45)),
      bean(-0.78, -0.42, W * 0.27, H * 0.065, 0.75), bean(-0.78, 0.42, W * 0.27, H * 0.065, -0.75), bean(0.66, 0.42, W * 0.17, H * 0.14, -0.45),
    ), offset(solid, -rib * 0.75));
    holes = opening(holes, 2.5);
  }
  const free = difference(holes, cam);
  const shape = biggest(tidy(difference(closing(union(solid, grips, cam), 7), components(free).filter((c) => area(c) > 25).flat())));
  return { shape, grips };
}

/* ---------- cota de malha ---------- */
/** Medidas do elo: a = meio lado, w = barra, d = passo na diagonal. O canto de cada elo passa por dentro do vizinho. */
export function link(size) {
  const a = Math.max(6.5, size) / 2, w = Math.min(2, Math.max(0.9, a * 0.28));
  return { a, w, d: a + (a - 2 * w) / 3 };
}
function spots(p, region) {
  const { d } = link(p.patSize), b = bbox(region), cx = b.cx + p.patX, cy = b.cy + p.patY, R = Math.hypot(b.w, b.h) / 2 + Math.hypot(p.patX, p.patY), n = Math.ceil(R / d) + 1;
  const t = (p.patRot * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), out = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if ((i + j) % 2 === 0) out.push([cx + i * d * c - j * d * s, cy + i * d * s + j * d * c]);
  return { list: out.filter(([x, y]) => x > b.x0 - 3 * d && x < b.x1 + 3 * d && y > b.y0 - 3 * d && y < b.y1 + 3 * d), turn: t };
}
/** Desenho da malha, para as prévias: as barras de cima cobrem as de baixo. */
export function chainDrawing(p, region) {
  const { a, w } = link(p.patSize), { list, turn } = spots(p, region);
  const put = (r) => { const q = rotate(r, turn); return union(...list.map(([x, y]) => translate(q, x, y))); };
  const high = put(union(rect(-a, -a, w - a, a), rect(a - w, -a, a, a))), low = put(union(rect(-a, -a, a, w - a), rect(-a, a - w, a, a)));
  return intersection(union(high, difference(low, offset(high, w * 0.3))), region);
}
/** Elos em 3D: `free` soltos dentro de `region`, `fixed` os que encostam na borda e ficam presos nela. */
export function chainMail(M, p, region, limit, B) {
  const { a, w } = link(p.patSize), { list, turn } = spots(p, region), gap = Math.min(0.5, B * 0.2), h = (B - gap) / 2, e = a - w;
  const corners = [[-a, -a], [e, -a], [-a, e], [e, e]].flatMap(([x, y]) => rect(x, y, x + w, y + w));
  const one = M.Manifold.union([
    extrude(M, corners, 0, B), extrude(M, union(rect(-a, -a, a, -e), rect(-a, e, a, a)), 0, h), extrude(M, union(rect(-a, -a, -e, a), rect(e, -a, a, a)), h + gap, B),
  ]).rotate([0, 0, (turn * 180) / Math.PI]);
  const box = rotate(rect(-a, -a, a, a), turn), room = rotate(rect(-a - 0.35, -a - 0.35, a + 0.35, a + 0.35), turn), free = [], fixed = [];
  for (const [x, y] of list) {
    if (isEmpty(difference(translate(room, x, y), region))) free.push(one.translate([x, y, 0]));
    else if (area(intersection(translate(box, x, y), region)) > 0.5) fixed.push(one.translate([x, y, 0]));
  }
  return { free, fixed: fixed.length ? M.Manifold.union(fixed).intersect(extrude(M, limit, 0, B)) : null };
}

/* ---------- suporte articulado ---------- */
export const STAND_BACK = 3.2; // fundo mínimo: abaixo disso os pinos ficam pequenos demais
const ARM = 7;
/** Medidas do suporte: haste presa no alto da janela (ya) e perna em U presa na ponta dela (yp). null = não cabe. */
export function standLayout(p, { W, H, keep }) {
  const c = p.standGap, r = p.backT / 2, y0 = 11 - H, top = isEmpty(keep) ? H - 12 : Math.min(H - 12, bbox(keep).y0 - 5);
  const len = Math.min(p.standLen, top - y0), half = Math.min(p.standW / 2, W - 8), hs = half - ARM - c;
  if (len < 40 || hs < 4) return null;
  const y1 = y0 + len, ya = y1 - r - c - 0.15, bar = y0 + c + ARM, yp = bar + c + r + 0.15, Ls = ya - yp, La = Ls * 0.66;
  const window = union(rect(-hs - c, yp, hs + c, y1), rect(-half - c, y0, half + c, yp + La + c), roundRect(-7, y0 - 4, 7, y0 + 2, 2));
  return { c, r, y0, y1, ya, yp, bar, Ls, La, half, hs, window };
}
/** Perfil deitado em y, com as pontas sextavadas, levado de x0 a x1. */
function slab(M, y0, y1, B, x0, x1, k0, k1) {
  const m = extrude(M, polygon([[y0 + k0, 0], [y1 - k1, 0], [y1, k1], [y1, B - k1], [y1 - k1, B], [y0 + k0, B], [y0, B - k0], [y0, k0]]), x0, x1);
  return m.rotate([90, 0, 90]);
}
/** Cone deitado em x, a partir de x, no sentido dir; `sink` entra um pouco na peça. */
function cone(M, x, y, d, dir, h, r0, r1, sink) {
  const m = M.Manifold.cylinder(h, r0, r1, 40).add(M.Manifold.cylinder(sink + 0.01, r0, r0, 40).translate([0, 0, -sink]));
  return m.rotate([0, dir * 90, 0]).translate([x, y, d]);
}
/** {cut: o que sai do fundo, parts: haste e perna fechadas, open: as mesmas abertas}. */
export function kickstand(M, S, B) {
  const { c, r, y0, ya, yp, bar, Ls, La, half, hs, window } = S, k = r * 0.586, tight = c * 0.85;
  const pin = (x, y, dir, base, h) => cone(M, x, y, r, dir, h, base, base - h, 0.4), dimple = (x, y, dir, base, h) => cone(M, x, y, r, dir, h + tight, base + tight * 1.414, base + tight * 0.414 - h, 0.01);
  const R = r - 0.3, hp = R - 0.15, snap = c + 0.2, sides = [-1, 1];
  // haste, com furos para gastar menos e dar para segurar
  const hole = Math.min(hs - 3.5, 10), room = Ls - 2 * r - 6, n = Math.max(0, Math.floor((room + 4) / (2 * hole + 4)));
  let strut = slab(M, yp - r, ya + r, B, -hs, hs, k, k).add(M.Manifold.union(sides.flatMap((s) => [pin(s * hs, ya, s, R, hp), pin(s * hs, yp, s, R, hp)])));
  if (n && hole > 2) strut = strut.subtract(extrude(M, Array.from({ length: n }, (_, i) => circle(0, yp + r + 3 + (room * (i + 0.5)) / n, hole, 64)).flat(), -1, B + 1));
  // perna em U: abraça a haste e gira na ponta dela
  let leg = slab(M, y0 + c, yp + La, B, -half, half, 0.4, k);
  leg = leg.subtract(extrude(M, union(rect(-hs - c, bar, hs + c, yp + La + 1), roundRect(-hs * 0.6, y0 + c + 2.2, hs * 0.6, y0 + c + 4.4, 1)), -1, B + 1));
  leg = leg.subtract(M.Manifold.union(sides.map((s) => dimple(s * hs, yp, s, R, hp)))).add(M.Manifold.union(sides.map((s) => pin(s * half, y0 + c + ARM / 2, s, snap + 0.25, snap))));
  const cut = M.Manifold.union([extrude(M, window, -1, B + 1), ...sides.flatMap((s) => [dimple(s * hs, ya, s, R, hp), dimple(s * half, y0 + c + ARM / 2, s, snap + 0.25, snap)])]);
  // aberto: a ponta da perna trava entre o celular e a borda de baixo da janela
  const l2 = La - r, base = ya - (y0 + r), th = Math.acos((Ls * Ls + base * base - l2 * l2) / (2 * Ls * base)), P = [ya - Ls * Math.cos(th), r - Ls * Math.sin(th)];
  const turn = (m, y, a) => m.translate([0, -y, -r]).rotate([(a * 180) / Math.PI, 0, 0]);
  const open = [turn(strut, ya, th).translate([0, ya, r]), turn(leg, yp, Math.atan2(r - P[1], y0 + r - P[0])).translate([0, P[0], P[1]])];
  return { cut, parts: [strut, leg], open };
}

/* ---------- anel magnético ---------- */
/** Rebaixo para o anel e a barra de alinhamento, sem passar por cima da câmera. */
export function magnetRing(p, { ph, keep }) {
  const R = p.magOD / 2, r = Math.min(p.magID / 2, R - 1), { y } = magnetSpot(p, { ph, keep });
  const ring = difference(circle(p.magX, y, R, 128), circle(p.magX, y, r, 128));
  const bar = p.magBar ? roundRect(p.magX - 3.6, y - R - 23, p.magX + 3.6, y - R - 4, 0.8) : [];
  return opening(difference(union(ring, bar), isEmpty(keep) ? [] : offset(keep, 1)), 0.5);
}
/** iPhone: o ímã do aparelho fica no centro. Nos outros, o anel desce até sair de baixo da câmera. */
export function magnetSpot(p, { ph, keep }) {
  return { y: (ph.brand === 'apple' || isEmpty(keep) ? 0 : Math.min(0, bbox(keep).y0 - p.magOD / 2 - 2)) + p.magY };
}

/* ---------- logo ---------- */
/** Maçã mordida com 1 mm de altura, centrada. */
const APPLE = (() => {
  const half = [[0, 0.4], [0.1, 0.44], [0.235, 0.468], [0.37, 0.43], [0.465, 0.32], [0.5, 0.14], [0.482, -0.06], [0.42, -0.26], [0.33, -0.43], [0.235, -0.548], [0.15, -0.566], [0.07, -0.54], [0, -0.528]];
  const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])], n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    for (let s = 0; s < 8; s++) { const t = s / 8; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
  }
  // em escala 20× para o recorte não perder a curva
  const K = 20, up = (l) => l.map(([x, y]) => [x * K, y * K]);
  const body = difference(polygon(up(out)), circle(0.585 * K, 0.125 * K, 0.24 * K, 96));
  const leaf = intersection(circle(0.255 * K, 0.5 * K, 0.262 * K, 96), circle(-0.02 * K, 0.775 * K, 0.262 * K, 96));
  const all = union(opening(body, 0.012 * K), leaf), b = bbox(all);
  return scale(translate(all, -b.cx, -b.cy), 1); // altura em b.h
})();
const APPLE_H = bbox(APPLE).h;
/** Logo ou furo redondo, no lugar da logo do aparelho. */
export function logoRegion(p, ph) {
  const y = (ph.logoY || 0) + p.logoY;
  if (p.logo === 'hole') return circle(p.logoX, y, p.logoHole / 2, 96);
  // o centro óptico é o do corpo, um pouco abaixo do centro da folha
  return translate(scale(APPLE, p.logoSize / APPLE_H), p.logoX, y);
}
