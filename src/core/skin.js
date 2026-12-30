// Sólidos com paredes inclinadas, arredondadas ou texturizadas, feitos direto como malha (e não em degraus).
import { area, closing, opening, fillHoles, samplePath, union } from './geom2d.js';
import { layeredManifold, regionToPolygons } from './mesh.js';

const signed = (l) => l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0) / 2;
const near = (l, [x, y]) => {
  let at = 0, d = Infinity;
  l.forEach(([u, v], i) => { const q = (u - x) ** 2 + (v - y) ** 2; if (q < d) { d = q; at = i; } });
  return { at, d };
};

/** Malha montada por anéis (contornos fechados numa altura). */
class Rings {
  constructor(M) { this.M = M; this.v = []; this.t = []; }

  /** @returns anel: {pts, id: índice do 1º vértice} */
  add(pts, z) {
    const id = this.v.length / 3;
    for (const p of pts) this.v.push(p[0], p[1], p[2] ?? z);
    return { pts, id };
  }

  /** Superfície plana entre anéis; flip: virada para baixo. */
  fill(rings, flip = false) {
    const ids = rings.flatMap((r) => (r.rev ? r.pts.map((_, i) => r.id + r.pts.length - 1 - i) : r.pts.map((_, i) => r.id + i)));
    const polys = rings.map((r) => (r.rev ? [...r.pts].reverse() : r.pts).map(([x, y]) => [x, y]));
    for (const [a, b, c] of this.M.triangulate(polys)) this.t.push(ids[a], ids[flip ? c : b], ids[flip ? b : c]);
  }

  /** Parede entre o anel de baixo e o de cima, que têm o mesmo sentido: sempre a diagonal mais curta. */
  stitch(a, b) {
    const n = a.pts.length, m = b.pts.length, s = near(b.pts, a.pts[0]).at;
    const A = (i) => a.pts[i % n], B = (j) => b.pts[(s + j) % m], d = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    let i = 0, j = 0;
    while (i < n || j < m) {
      const ai = a.id + (i % n), bj = b.id + ((s + j) % m);
      if (j >= m || (i < n && d(A(i + 1), B(j)) <= d(A(i), B(j + 1)))) { this.t.push(ai, a.id + ((i + 1) % n), bj); i++; }
      else { this.t.push(ai, b.id + ((s + j + 1) % m), bj); j++; }
    }
  }

  build() {
    const m = new this.M.Manifold(new this.M.Mesh({ numProp: 3, vertProperties: new Float32Array(this.v), triVerts: new Uint32Array(this.t) }));
    return m.status() === 'NoError' && m.volume() > 0 ? m : null;
  }
}

/** Par de cada contorno de baixo no de cima, ou null se a forma se divide ou perde uma parte no caminho. */
function pairs(low, high) {
  if (low.length !== high.length) return null;
  const used = new Set(), out = [];
  for (const a of low) {
    let best = null, d = Infinity;
    for (const b of high) {
      if (used.has(b) || signed(a.pts) * signed(b.pts) < 0) continue;
      const q = near(a.pts, b.pts[0]).d;
      if (q < d) { d = q; best = b; }
    }
    if (!best) return null;
    used.add(best);
    out.push([a, best]);
  }
  return out;
}

/**
 * Sólido que passa por várias seções, de baixo para cima, com paredes inclinadas entre elas.
 * Cada seção cabe dentro da vizinha (ou o contrário): são recuos do mesmo contorno.
 * @param sections [{z, region}]
 */
export async function loft(M, sections) {
  const mesh = new Rings(M), list = [];
  for (const { z, region } of sections) {
    const polys = regionToPolygons(region);
    if (!polys.length) break; // afinou até sumir: termina antes
    list.push({ z, region, rings: polys.map((p) => mesh.add(p, z)) });
  }
  if (list.length < 2) return null;
  mesh.fill(list[0].rings, true);
  for (let k = 1; k < list.length; k++) {
    const a = list[k - 1], b = list[k], match = pairs(a.rings, b.rings);
    if (match) { for (const [p, q] of match) mesh.stitch(p, q); continue; }
    const grows = area(b.region) > area(a.region), [big, small] = grows ? [b, a] : [a, b];
    mesh.fill([...big.rings, ...small.rings.map((r) => ({ ...r, rev: true }))], grows);
  }
  mesh.fill(list.at(-1).rings);
  // se a malha não fechar, degraus finos no lugar da rampa
  return mesh.build() || layeredManifold(list.slice(1).map((s, k) => ({ region: area(s.region) < area(list[k].region) ? s.region : list[k].region, z0: list[k].z, z1: s.z })));
}

/**
 * Coluna com o mesmo número de pontos em toda altura: cada ponto do contorno sobe pelo próprio perfil.
 * @param dir (x, y, normal para fora) → direção para onde o ponto se move
 * @param profile (x, y) → [[z, avanço], …], de baixo para cima e sempre com a mesma quantidade
 */
export function column(M, region, dir, profile) {
  const mesh = new Rings(M);
  for (const path of region) {
    const { pts, normal, n } = sampled(path, 6), ways = pts.map(([x, y], i) => dir(x, y, normal[i])), levels = pts.map(([x, y]) => profile(x, y));
    const rings = levels[0].map((_, k) => mesh.add(pts.map(([x, y], i) => { const [z, s] = levels[i][k]; return [x + ways[i][0] * s, y + ways[i][1] * s, z]; })));
    mesh.fill([rings[0]], true);
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = rings[k - 1].id, b = rings[k].id;
      mesh.t.push(a + i, a + j, b + i, a + j, b + j, b + i);
    }
    mesh.fill([rings.at(-1)]);
  }
  return mesh.build();
}

/* ---------- textura na parede ---------- */
export const WALL_OPTIONS = [
  { value: 'none', label: 'Lisa' }, { value: 'ribs', label: 'Ondas verticais' }, { value: 'waves', label: 'Ondas horizontais' },
  { value: 'sea', label: 'Ondas do mar' }, { value: 'spiral', label: 'Ondas diagonais' }, { value: 'diamond', label: 'Losangos' },
  { value: 'bubbles', label: 'Bolhas' }, { value: 'bricks', label: 'Tijolos' },
];
const TAU = Math.PI * 2, wave = (x) => 0.5 + 0.5 * Math.cos(TAU * x);
const tri = (x) => Math.abs(2 * (x - Math.floor(x)) - 1);
const ramp = (x) => Math.min(1, Math.max(0, x));
/** Altura do relevo, de 0 a 1. u: posição no contorno e v: altura, as duas em desenhos; s: tamanho do desenho em mm. */
const WALLS = {
  ribs: (u) => wave(u),
  waves: (u, v) => wave(v),
  sea: (u, v) => wave(v + 0.3 * Math.sin(TAU * u * 0.5)),
  spiral: (u, v) => wave(u + v),
  diamond: (u, v) => Math.min(tri(u + v / 2), tri(u - v / 2)),
  bubbles(u, v) {
    const y = v / 0.866, row = Math.floor(y);
    let best = 0;
    for (const j of [row, row + 1]) {
      const x = u + (j % 2 ? 0.5 : 0), dx = x - Math.round(x), dy = (y - j) * 0.866, q = 1 - (dx * dx + dy * dy) / 0.2;
      if (q > best) best = q;
    }
    return best * (2 - best); // cúpula sem degrau no pé
  },
  bricks(u, v, s) {
    const y = v * 2, row = Math.floor(y), x = u + (row % 2 ? 0.5 : 0), dx = (0.5 - Math.abs(x - Math.floor(x) - 0.5)) * s, dy = (0.5 - Math.abs(y - row - 0.5)) * s / 2;
    return ramp((Math.min(dx, dy) - 0.25) / 0.35);
  },
};

/** Contorno que a parede texturizada segue: cantos para dentro mais abertos que o relevo, para ela não se cruzar. */
export const wallOutline = (region, depth, edge = 0) => opening(closing(fillHoles(region), depth + 0.5), Math.max(SINK, edge));
const SINK = 0.5; // quanto a malha da argola entra na base, longe dela

/** Pontos do contorno a passos iguais, com a normal para fora. */
function sampled(path, size) {
  const pts = samplePath(path, Math.min(0.5, size / 12)), n = pts.length;
  const normal = pts.map((_, i) => {
    const [ax, ay] = pts[(i + n - 2) % n], [bx, by] = pts[(i + 2) % n], l = Math.hypot(bx - ax, by - ay) || 1;
    return [(by - ay) / l, (ax - bx) / l];
  });
  const step = pts.map((p, i) => { const q = pts[(i + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  return { pts, normal, n, step, around: step.reduce((a, b) => a + b, 0) };
}
/** Desenhos por volta: quantidade inteira e par, para os alternados fecharem. */
const turns = (around, size) => Math.max(2, 2 * Math.round(around / size / 2));

/** Avanço da parede em (u, z). No pé fica uma faixa reta, com o relevo todo, para apoiar inteira na mesa. */
function reliefAt({ type, depth, size }, H) {
  const f = WALLS[type];
  return (u, z) => {
    const r = f(u, z / size, size), foot = type === 'ribs' ? 0 : 1 - ramp((z - 0.6) / 0.8);
    return depth * ramp((H - z) / 0.8) * (r + (1 - r) * foot);
  };
}

/** Acrescenta à malha um bloco fechado com o contorno amostrado; shift(i, z): avanço de cada ponto pela normal. */
function skinned(mesh, { pts, normal, n }, H, { size, edge, shift }) {
  const steps = Math.ceil(H / Math.min(0.4, size / 12));
  const zs = [...Array.from({ length: steps + 1 }, (_, k) => (k / steps) * H), ...[0.15, 0.3, 0.5, 0.75].map((k) => H - edge * k)].sort((a, b) => a - b)
    .filter((z, i, l) => !i || z - l[i - 1] > 0.02 || z === H);
  const rings = zs.map((z) => mesh.add(pts.map(([x, y], i) => {
    const k = shift(i, z);
    return [x + normal[i][0] * k, y + normal[i][1] * k];
  }), z));
  const gap = (a, b) => [0, 1, 2].reduce((s, k) => s + (mesh.v[a * 3 + k] - mesh.v[b * 3 + k]) ** 2, 0);
  mesh.fill([rings[0]], true);
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[k - 1].id, b = rings[k].id;
    // a diagonal mais curta acompanha as cristas do desenho (sem serrilhado)
    if (gap(a + i, b + j) <= gap(a + j, b + i)) mesh.t.push(a + i, a + j, b + j, a + i, b + j, b + i);
    else mesh.t.push(a + i, a + j, b + i, a + j, b + j, b + i);
  }
  mesh.fill([rings.at(-1)]);
}

/**
 * Bloco de altura H com a parede de fora texturizada (relevo para fora) e a borda de cima arredondada.
 * @param outline contorno de `wallOutline`
 * @param o {type, depth: relevo em mm, size: tamanho do desenho em mm, edge: raio da borda, inset(z): recuo dela}
 */
export function texturedBlock(M, outline, H, { inset, edge = 0, ...skin }) {
  const mesh = new Rings(M), relief = reliefAt(skin, H);
  for (const path of outline) {
    if (area([path]) < 1) continue;
    const line = sampled(path, skin.size), count = turns(line.around, skin.size);
    skinned(mesh, line, H, { size: skin.size, edge, shift: (i, z) => relief((i / line.n) * count, z) - inset(z) });
  }
  return mesh.build();
}

/**
 * Argola (sem o furo) com a mesma textura da parede: nas pontas da ligação o relevo é o da parede naquele ponto,
 * e daí ele segue sem emenda em volta dela. Longe da argola, a malha passa por dentro da base.
 * @param outline o mesmo contorno dado a `texturedBlock`
 * @param shape base com a argola
 * @param o como em `texturedBlock`, com o recuo da borda da argola em `inset`
 */
export function texturedRing(M, outline, shape, H, { inset, edge = 0, ...skin }) {
  const { type, size, depth } = skin, relief = reliefAt(skin, H);
  const biggest = (r) => [...r].sort((a, b) => area([b]) - area([a]))[0];
  const wall = sampled(biggest(outline), size), count = turns(wall.around, size);
  const line = sampled(biggest(fillHoles(closing(union(outline, shape), depth + 0.5))), size), { pts, n, step } = line;
  // posição de cada ponto no contorno da parede
  const u = [], dist = [];
  for (const [x, y] of pts) {
    let best = Infinity, at = 0;
    for (let i = 0; i < wall.n; i++) {
      const [ax, ay] = wall.pts[i], [bx, by] = wall.pts[(i + 1) % wall.n], dx = bx - ax, dy = by - ay;
      const f = ramp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)), q = (ax + f * dx - x) ** 2 + (ay + f * dy - y) ** 2;
      if (q < best) { best = q; at = i + f; }
    }
    u.push((at / wall.n) * count);
    dist.push(Math.sqrt(best));
  }
  // trechos fora da parede: a argola e a ligação
  const off = dist.map((d) => d > 0.05), start = off.findIndex((o, i) => !o && off[(i + 1) % n]);
  if (start < 0) return null; // a argola ficou toda dentro da base
  const sink = Array(n).fill(Infinity), period = type === 'sea' ? 2 : 1;
  for (let a = start, seen = 0; seen < n;) {
    let len = 1, L = step[a];
    while (off[(a + len) % n]) { L += step[(a + len) % n]; len++; }
    const b = (a + len) % n;
    if (len > 1) {
      if (Math.max(...Array.from({ length: len }, (_, k) => dist[(a + k) % n])) > 0.3) {
        // a quantidade de desenhos em volta da argola termina no ponto em que a parede continua
        const span = (((u[b] - u[a]) % count) + count) % count;
        let total = span + period * Math.round((L / size - span) / period);
        if (total <= 0) total += period;
        for (let k = 1, s = step[a]; k < len; k++) { const i = (a + k) % n; u[i] = u[a] + (total * s) / L; sink[i] = 0; s += step[i]; }
        for (const dir of [1, -1]) for (let i = dir > 0 ? b : a, s = 0; s < 2.5; i = (i + dir + n) % n) { sink[i] = Math.min(sink[i], (SINK * s) / 2.5); s += step[i]; }
      }
    }
    seen += len;
    a = b;
  }
  const mesh = new Rings(M);
  skinned(mesh, line, H, { size, edge, shift: (i, z) => relief(u[i], z) - Math.max(inset(z), Math.min(SINK, sink[i])) });
  return mesh.build();
}
