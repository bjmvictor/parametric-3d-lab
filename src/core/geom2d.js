// Operações 2D sobre "regiões" (listas de polígonos em coordenadas inteiras do Clipper).
// 1 unidade de entrada = 1 mm; internamente multiplicado por SCALE.
import ClipperLib from 'clipper-lib';

export const SCALE = 1000;
const { Clipper, ClipperOffset, ClipType, PolyType, PolyFillType, JoinType, EndType } = ClipperLib;
const NZ = PolyFillType.pftNonZero;

const pt = (x, y) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) });

/* ---------- primitivas (mm) ---------- */
/** Polígono simples, sempre em sentido anti-horário (preenchido), qualquer que seja a ordem dos pontos. */
export function polygon(points) {
  const path = points.map(([x, y]) => pt(x, y));
  if (!ClipperLib.Clipper.Orientation(path)) path.reverse();
  return [path];
}

/** Polígono preservando a ordem dos pontos (usado para contornos de fontes, onde o sentido define os furos). */
export function rawPolygon(points) {
  return [points.map(([x, y]) => pt(x, y))];
}

export function circle(cx, cy, r, seg) {
  const n = seg || Math.max(24, Math.min(160, Math.round(r * 10)));
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return polygon(p);
}

export function ellipse(cx, cy, rx, ry, rot = 0, seg = 64) {
  const p = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    p.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return polygon(p);
}

export function rect(x0, y0, x1, y1) {
  return polygon([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
}

export function roundRect(x0, y0, x1, y1, r) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
  if (r <= 0.01) return rect(x0, y0, x1, y1);
  return offset(rect(x0 + r, y0 + r, x1 - r, y1 - r), r);
}

/* ---------- booleanas ---------- */
function exec(type, a, b) {
  const c = new Clipper();
  if (a && a.length) c.AddPaths(a, PolyType.ptSubject, true);
  if (b && b.length) c.AddPaths(b, PolyType.ptClip, true);
  const out = [];
  c.Execute(type, out, NZ, NZ);
  return out;
}

export function union(...regions) {
  const all = regions.flat().filter((p) => p && p.length > 2);
  return exec(ClipType.ctUnion, all, null);
}
export const difference = (a, b) => exec(ClipType.ctDifference, a, b);
export const intersection = (a, b) => exec(ClipType.ctIntersection, a, b);

export function offset(region, d, join = JoinType.jtRound, miterLimit = 2) {
  if (!region.length) return [];
  if (Math.abs(d) < 1e-6) return region;
  const co = new ClipperOffset(miterLimit, 0.015 * SCALE);
  co.AddPaths(union(region), join, EndType.etClosedPolygon);
  const out = [];
  co.Execute(out, d * SCALE);
  return out;
}

/** Tira pontos que quase não mudam o contorno (desvio de até `tol` mm) e lascas: recuos em sequência multiplicam os dois. */
export const tidy = (region, tol = 0.01) => Clipper.CleanPolygons(region, tol * SCALE).filter((p) => p.length > 2 && Math.abs(Clipper.Area(p)) > 0.01 * SCALE * SCALE);

/**
 * Engrossa a região `d` mm para todos os lados. round: 0 mantém as quinas vivas, 1 arredonda com raio `d`.
 * Pontas muito agudas são cortadas (limite 3×) para não virarem espinhos.
 */
export function embolden(region, d, round = 0) {
  if (!(d > 0)) return region;
  const r = d * Math.min(1, Math.max(0, round));
  return offset(offset(region, d - r, JoinType.jtMiter, 3), r);
}

/** Arredonda cantos côncavos (closing) e convexos (opening). */
export const closing = (r, d) => (d > 0 ? offset(offset(r, d), -d) : r);
export const opening = (r, d) => (d > 0 ? offset(offset(r, -d), d) : r);

/** Remove furos internos, mantendo apenas os contornos externos. */
export function fillHoles(region) {
  return union(union(region).filter((p) => Clipper.Orientation(p)));
}

/** Partes desconectadas da região: cada uma com seu contorno externo e os furos dele. */
export function components(region) {
  const u = union(region);
  const outers = u.filter((p) => Clipper.Orientation(p));
  const holes = u.filter((p) => !Clipper.Orientation(p));
  return outers.map((o) => [o, ...holes.filter((hp) => Clipper.PointInPolygon(hp[0], o) !== 0)]);
}

/** Área da região em mm². */
export const area = (region) => union(region).reduce((sum, p) => sum + Clipper.Area(p), 0) / (SCALE * SCALE);

/** Parte da região mais próxima do ponto (x, y) (vazia se a região for vazia). */
export function nearestPart(region, x, y) {
  let best = [], bd = Infinity;
  for (const c of components(region)) {
    let d = Infinity;
    for (const pt of c[0]) d = Math.min(d, Math.hypot(pt.X / SCALE - x, pt.Y / SCALE - y));
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Traços com pontas redondas: linhas [[x, y], …] com `width` mm de largura (um ponto só = um círculo). */
export function strokes(lines, width) {
  const co = new ClipperOffset(2, 0.015 * SCALE), dots = [];
  for (const l of lines) {
    if (l.length > 1) co.AddPath(l.map(([x, y]) => pt(x, y)), JoinType.jtRound, EndType.etOpenRound);
    else dots.push(...circle(l[0][0], l[0][1], width / 2));
  }
  const out = [];
  co.Execute(out, (width / 2) * SCALE);
  return union(out, dots);
}

/* ---------- transformações ---------- */
export function transform(region, fn) {
  return region.map((path) =>
    path.map((p) => {
      const [x, y] = fn(p.X / SCALE, p.Y / SCALE);
      return pt(x, y);
    })
  );
}
export const translate = (r, dx, dy) => transform(r, (x, y) => [x + dx, y + dy]);
export const scale = (r, sx, sy = sx) => {
  const out = transform(r, (x, y) => [x * sx, y * sy]);
  return sx * sy < 0 ? out.map((p) => p.reverse()) : out;
};
export const rotate = (r, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return transform(r, (x, y) => [x * c - y * s, x * s + y * c]);
};

/* ---------- medidas ---------- */
export function bbox(region) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const path of region)
    for (const p of path) {
      if (p.X < x0) x0 = p.X;
      if (p.X > x1) x1 = p.X;
      if (p.Y < y0) y0 = p.Y;
      if (p.Y > y1) y1 = p.Y;
    }
  if (x0 === Infinity) return { x0: 0, y0: 0, x1: 0, y1: 0, w: 0, h: 0, cx: 0, cy: 0 };
  const b = { x0: x0 / SCALE, y0: y0 / SCALE, x1: x1 / SCALE, y1: y1 / SCALE };
  b.w = b.x1 - b.x0;
  b.h = b.y1 - b.y0;
  b.cx = (b.x0 + b.x1) / 2;
  b.cy = (b.y0 + b.y1) / 2;
  return b;
}

export const isEmpty = (r) => !r || r.length === 0;

/** Centraliza a região na origem. */
export function center(region) {
  const b = bbox(region);
  return translate(region, -b.cx, -b.cy);
}

/** Reduz a região (mantendo proporção) para caber em maxW × maxH. */
export function fitInto(region, maxW, maxH) {
  const b = bbox(region);
  const s = Math.min(1, maxW / (b.w || 1), maxH / (b.h || 1));
  return s < 1 ? scale(translate(region, -b.cx, -b.cy), s) : translate(region, -b.cx, -b.cy);
}

/**
 * Ponto mais externo da borda numa faixa de meia-largura `t` (para posicionar argolas).
 * Usar a largura da argola evita encaixá-la em reentrâncias (ex.: o vale do coração).
 */
export function edgePoint(region, dir, at, t = 0.3) {
  const b = bbox(region);
  if (dir === 'left' || dir === 'right') {
    // por padrão, na altura do ponto mais largo da forma
    const xs = dir === 'left' ? b.x0 : b.x1 - 0.5;
    const y = at ?? bbox(intersection(region, rect(xs, b.y0 - 1, xs + 0.5, b.y1 + 1))).cy;
    const s = bbox(intersection(region, rect(b.x0 - 1, y - t, b.x1 + 1, y + t)));
    return { x: dir === 'left' ? s.x0 : s.x1, y };
  }
  const x = at ?? b.cx;
  const s = bbox(intersection(region, rect(x - t, b.y0 - 1, x + t, b.y1 + 1)));
  return { x, y: dir === 'top' ? s.y1 : s.y0 };
}

/** Fecho convexo (monotone chain) de todos os vértices da região. */
export function convexHull(region) {
  const pts = region.flat().map((p) => [p.X, p.Y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return [];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  const hull = half(pts).concat(half([...pts].reverse()));
  return [hull.map(([X, Y]) => ({ X, Y }))];
}

/** Pontos igualmente espaçados (~step mm) ao longo de um contorno fechado. */
export function samplePath(path, step) {
  const pts = path.map((p) => [p.X / SCALE, p.Y / SCALE]);
  const seg = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const total = seg.reduce((a, b) => a + b, 0);
  const n = Math.max(3, Math.round(total / step));
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const d = (k * total) / n;
    while (acc + seg[i] < d && i < seg.length - 1) acc += seg[i++];
    const t = seg[i] ? (d - acc) / seg[i] : 0;
    const p = pts[i], q = pts[(i + 1) % pts.length];
    out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  return out;
}

/* ---------- formas paramétricas ---------- */
export function heartShape(width, seg = 120) {
  const p = [];
  for (let i = 0; i < seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    p.push([x, y]);
  }
  const s = width / 34;
  return polygon(p.map(([x, y]) => [x * s, (y + 2.5) * s]));
}

export function starShape(rOuter, points = 5, inner = 0.45, rotOffset = Math.PI / 2) {
  const p = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? rOuter * inner : rOuter;
    const a = rotOffset + (i * Math.PI) / points;
    p.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return polygon(p);
}

export function regularPolygon(r, n, rot = 0) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    p.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return polygon(p);
}
