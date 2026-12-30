// Catálogo de padrões para superfícies planas (o fundo das capinhas). Cada padrão devolve desenhos separados (`cells`), que
// podem ser vazados sem soltar pedaços, ou linhas (`lines`), que viram traços interrompidos quando são vazadas.
import { union, difference, intersection, offset, opening, tidy, circle, polygon, rawPolygon, roundRect, rotate, translate, scale, bbox, strokes, components, regularPolygon, area as areaOf, SCALE } from './geom2d.js';
import { decodeShapes } from './trace.js';
import { iconRegion } from './icons.js';
import { rng } from './random.js';
import { t } from '../i18n.js';

const MAX_CELLS = 7000, TAU = Math.PI * 2;
const tooMuch = () => new Error(t('Textura detalhada demais para esta peça. Aumente o tamanho ou o espaço entre os desenhos.'));

/** Pontos de uma grade que cobre o raio R; shift: deslocamento das fileiras ímpares (fração do passo). */
function lattice(R, px, py, shift = 0) {
  const nx = Math.ceil(R / px) + 1, ny = Math.ceil(R / py) + 1, out = [];
  if ((2 * nx + 1) * (2 * ny + 1) > MAX_CELLS * 2) throw tooMuch();
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = (i + (j % 2 ? shift : 0)) * px, y = j * py;
    if (Math.hypot(x, y) <= R + px + py) out.push({ x, y, i, j });
  }
  if (out.length > MAX_CELLS) throw tooMuch();
  return out;
}
/** O mesmo desenho em cada ponto. */
const stamp = (points, shape) => points.map((c) => ({ ...c, shape }));
const box = (w, h, r) => roundRect(-w / 2, -h / 2, w / 2, h / 2, r);
const deg = (a) => (a * Math.PI) / 180;

/** Linhas de nível de f nos múltiplos de `step`, numa malha quadrada de lado `h`. */
function contours(f, R, step, h) {
  const n = Math.ceil((2 * R) / h), at = (i, j) => [-R + i * h, -R + j * h], v = [];
  for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) row.push(f(...at(i, j)) / step + 1e-7); v.push(row); }
  const links = new Map(), points = new Map(), join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (links.get(p) || links.set(p, []).get(p)).push(q); };
  const cut = (i, j, i2, j2, k) => {
    const key = `${k}:${i},${j},${i2},${j2}`;
    if (!points.has(key)) { const u = v[j][i], w = v[j2][i2], s = (k - u) / (w - u), [x, y] = at(i, j), [x2, y2] = at(i2, j2); points.set(key, [x + (x2 - x) * s, y + (y2 - y) * s]); }
    return key;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // dois triângulos por quadrado: sem casos ambíguos
    for (const tri of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i, j + 1], [i + 1, j + 1]]]) {
      const z = tri.map(([a, b]) => v[b][a]);
      for (let k = Math.ceil(Math.min(...z)); k < Math.max(...z); k++) {
        const e = [];
        for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) if ((z[a] < k) !== (z[b] < k)) e.push(cut(...tri[a], ...tri[b], k));
        if (e.length === 2) join(...e);
      }
    }
  }
  const seen = new Set(), out = [];
  const walk = (start) => {
    const line = [points.get(start)];
    seen.add(start);
    for (let at2 = start; ;) {
      const next = links.get(at2).find((q) => !seen.has(q));
      if (!next) { if (line.length > 2 && links.get(at2).includes(start) && links.get(start).length > 1) line.push(line[0]); break; }
      seen.add(next); line.push(points.get(next)); at2 = next;
    }
    out.push(line);
  };
  for (const [k, l] of links) if (l.length === 1 && !seen.has(k)) walk(k);
  for (const k of links.keys()) if (!seen.has(k)) walk(k);
  return out;
}

/** Relevo suave e irregular, com inclinação em torno de 1 (as linhas ficam a mais ou menos um passo umas das outras). */
function hills(seed, size) {
  const r = rng(seed), w = Array.from({ length: 5 }, () => { const a = r() * TAU, l = size * (0.5 + r()); return { x: Math.cos(a) / l, y: Math.sin(a) / l, p: r() * TAU, k: l / 2.4 }; });
  return (x, y) => w.reduce((s, q) => s + q.k * Math.sin(q.x * x + q.y * y + q.p), 0);
}

const line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

/** Corta uma linha em traços de `on` mm com intervalos de `off` mm. */
function dash(points, on, off, start = 0, vary = null) {
  const out = [];
  let now = [], pen = true, left = on, skip = start % (on + off);
  if (skip >= on) { pen = false; left = on + off - skip; } else left = on - skip;
  if (pen) now.push(points[0]);
  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    let d = Math.hypot(bx - ax, by - ay);
    while (d > left) {
      const f = left / d;
      ax += (bx - ax) * f; ay += (by - ay) * f; d -= left;
      if (pen) { now.push([ax, ay]); out.push(now); now = []; left = off; } else { now = [[ax, ay]]; left = vary ? on * vary() : on; }
      pen = !pen;
    }
    left -= d;
    if (pen) now.push([bx, by]);
  }
  if (now.length > 1) out.push(now);
  return out;
}

/* ---------- padrões ---------- */
// Recebem o tamanho s e o espaço g (mm), o raio R a cobrir e a variação `seed`. size e gap: valores que ficam bem em cada um.
const PATTERNS = {
  weave: { label: 'Trama', size: 9, gap: 1.6, cells: ({ s, g, R }) => {
    const n = 3, w = Math.max(0.6, (s - (n - 1) * g) / n), row = Array.from({ length: n }, (_, k) => translate(box(s, w, w / 2), 0, (k - (n - 1) / 2) * (w + g))).flat(), col = rotate(row, Math.PI / 2);
    return lattice(R, s + g, s + g).map((c) => ({ ...c, shape: (c.i + c.j) % 2 ? row : col }));
  } },
  fingerprint: { label: 'Impressão digital', size: 1.6, gap: 1.8, always: true, seeded: true, lines: ({ s, g, R, seed }) => {
    const step = s + g, r = rng(seed), wob = [r() * TAU, r() * TAU, 0.05 + r() * 0.05];
    return Array.from({ length: Math.ceil((R * 1.35) / step) }, (_, k) => {
      const q = (k + 0.6) * step, n = Math.max(24, Math.ceil(q * 3)), turn = r() * TAU;
      return line(n, (u) => { const a = turn + u * TAU, m = q * (1 + wob[2] * Math.sin(2 * a + wob[0] + q * 0.02) + 0.035 * Math.sin(3 * a + wob[1] + q * 0.05)); return [m * Math.cos(a) * 0.86, m * Math.sin(a) * 1.12]; });
    });
  } },
  triangles: { label: 'Triângulos', size: 12, gap: 1.6, cells: ({ s, g, R }) => {
    const L = s + g * Math.sqrt(3), h = (L * Math.sqrt(3)) / 2, up = offset(regularPolygon(s / Math.sqrt(3), 3, Math.PI / 2), 0), down = scale(up, 1, -1);
    return lattice(R, L, h, 0.5).flatMap((c) => [{ ...c, shape: up }, { ...c, x: c.x + L / 2, y: c.y + h / 3, shape: down }]);
  } },
  halftone: { label: 'Bolinhas em ondas', size: 3.6, gap: 0.9, cells: ({ s, g, R }) => lattice(R, s + g, (s + g) * 0.866, 0.5).map((c) => {
    const u = (c.x + 0.5 * c.y) / (s * 9), k = 0.5 + 0.5 * Math.sin(u * TAU * 0.8 + 1.5 * Math.sin((c.y - 0.3 * c.x) / (s * 5)));
    return { ...c, shape: circle(0, 0, (s / 2) * (0.28 + 0.72 * k), 28) };
  }) },
  voronoi: { label: 'Voronoi', size: 11, gap: 1.6, seeded: true, cells: ({ s, g, R, seed }) => {
    const r = rng(seed), step = s + g, sites = lattice(R + step, step, step * 0.866, 0.5).map((c) => ({ x: c.x + (r() - 0.5) * step * 0.85, y: c.y + (r() - 0.5) * step * 0.75 }));
    const bins = new Map(), key = (x, y) => `${Math.floor(x / step)},${Math.floor(y / step)}`;
    for (const q of sites) (bins.get(key(q.x, q.y)) || bins.set(key(q.x, q.y), []).get(key(q.x, q.y))).push(q);
    return sites.map((c) => {
      let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 2 * step, y * 2 * step]);
      const X = Math.floor(c.x / step), Y = Math.floor(c.y / step);
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const o of bins.get(`${X + i},${Y + j}`) || []) {
        if (o === c) continue;
        const nx = o.x - c.x, ny = o.y - c.y, m = (nx * nx + ny * ny) / 2, side = ([x, y]) => x * nx + y * ny - m, cut = [];
        poly.forEach((a, k) => {
          const b = poly[(k + 1) % poly.length], da = side(a), db = side(b);
          if (da <= 0) cut.push(a);
          if (da * db < 0) { const f = da / (da - db); cut.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
        });
        poly = cut;
      }
      return { ...c, shape: poly.length > 2 ? opening(offset(polygon(poly), -g / 2), s * 0.12) : [] };
    }).filter((c) => c.shape.length);
  } },
  carbon: { label: 'Fibra de carbono', size: 2.4, gap: 0.5, cells: ({ s, g, R }) => {
    const u = s + g, shape = box(s, 2 * u - g, s * 0.18);
    return lattice(R, u, 4 * u).map((c) => ({ ...c, y: c.y + (((c.i % 4) + 4) % 4) * u, shape }));
  } },
  honeycomb: { label: 'Colmeia', size: 8, gap: 1.4, cells: ({ s, g, R }) => stamp(lattice(R, s + g, (s + g) * 0.866, 0.5), regularPolygon(s / Math.sqrt(3), 6, Math.PI / 2)) },
  dots: { label: 'Bolinhas', size: 4, gap: 1.6, cells: ({ s, g, R }) => stamp(lattice(R, s + g, (s + g) * 0.866, 0.5), circle(0, 0, s / 2, 36)) },
  squares: { label: 'Quadrados', size: 6, gap: 1.6, cells: ({ s, g, R }) => stamp(lattice(R, s + g, s + g), box(s, s, s * 0.12)) },
  diamonds: { label: 'Losangos', size: 7, gap: 1.4, cells: ({ s, g, R }) => {
    const shape = polygon([[0, s * 0.85], [s / 2, 0], [0, -s * 0.85], [-s / 2, 0]]), k = g / Math.sin(Math.atan(1.7));
    return stamp(lattice(R, s + k, (s + k) * 0.85, 0.5), shape);
  } },
  bricks: { label: 'Tijolos', size: 4, gap: 1.2, cells: ({ s, g, R }) => stamp(lattice(R, s * 2.4 + g, s + g, 0.5), box(s * 2.4, s, s * 0.1)) },
  herringbone: { label: 'Espinha de peixe', size: 3.4, gap: 1.2, cells: ({ s, g, R }) => {
    const w = s + g, L = 3 * w, flat = box(L - g, s, s * 0.12), up = rotate(flat, Math.PI / 2), out = [], n = Math.ceil(R / w) + 4, m = Math.ceil(R / L) + 2;
    for (let k = -n; k <= n; k++) for (let j = -m; j <= m; j++) {
      const x = k * w + j * L, y = k * w - j * L;
      if (Math.hypot(x, y) > R + 2 * L) continue;
      out.push({ x: x + L / 2, y: y + w / 2, shape: flat }, { x: x + w / 2, y: y - 1.5 * L + w, shape: up });
      if (out.length > MAX_CELLS) throw tooMuch();
    }
    return out.map((c) => ({ ...c, x: (c.x + c.y) * Math.SQRT1_2, y: (c.y - c.x) * Math.SQRT1_2, shape: c.shape === flat ? DIAG(flat) : DIAG(up) }));
  } },
  scales: { label: 'Escamas', size: 9, gap: 1.2, cells: ({ s, g, R }) => {
    const r = (s + g) / 2, full = circle(0, 0, r, 48), next = [-1, 1].flatMap((k) => circle(k * r, -r * 0.9, r, 48));
    return stamp(lattice(R, 2 * r, r * 0.9, 0.5), offset(difference(full, union(next)), -g / 2));
  } },
  plus: { label: 'Cruzes', size: 6, gap: 1.6, cells: ({ s, g, R }) => stamp(lattice(R, s + g, (s + g) * 0.6, 0.5), union(box(s * 0.86, s * 0.28, s * 0.1), box(s * 0.28, s * 0.86, s * 0.1))) },
  confetti: { label: 'Confete', size: 6, gap: 1.6, seeded: true, cells: ({ s, g, R, seed }) => {
    const r = rng(seed), shapes = Array.from({ length: 12 }, (_, k) => rotate(box(s, s * 0.34, s * 0.17), (k / 12) * Math.PI));
    return lattice(R, s + g, (s + g) * 0.866, 0.5).map((c) => ({ ...c, shape: shapes[Math.floor(r() * 12)] }));
  } },
  icons: { label: 'Ícones', size: 9, gap: 3, cells: ({ s, g, R, icon }) => {
    const one = iconRegion(icon, s), b = bbox(one);
    return stamp(lattice(R, s + g, (s + g) * 0.9, 0.5), translate(one, -b.cx, -b.cy));
  } },
  stripes: { label: 'Listras', size: 2, gap: 2.4, lines: ({ s, g, R }) => Array.from({ length: 2 * Math.ceil(R / (s + g)) + 1 }, (_, k) => { const y = (k - Math.ceil(R / (s + g))) * (s + g); return [[-R, y], [R, y]]; }) },
  waves: { label: 'Ondas', size: 1.8, gap: 2.6, lines: ({ s, g, R }) => {
    const step = s + g, n = Math.ceil((R + 3 * step) / step), L = step * 6;
    return Array.from({ length: 2 * n + 1 }, (_, k) => line(Math.ceil(R / 0.4), (u) => { const x = (2 * u - 1) * R; return [x, (k - n) * step + step * 0.9 * Math.sin((x / L) * TAU)]; }));
  } },
  zigzag: { label: 'Zigue-zague', size: 1.8, gap: 2.4, lines: ({ s, g, R }) => {
    const step = (s + g) * Math.SQRT2, a = step * 1.6, m = Math.ceil(R / a) + 1, n = Math.ceil((R + a) / step);
    return Array.from({ length: 2 * n + 1 }, (_, k) => Array.from({ length: 2 * m + 1 }, (__, i) => [(i - m) * a, (k - n) * step + (i % 2 ? a : 0)]));
  } },
  topo: { label: 'Curvas de nível', size: 1, gap: 1.2, seeded: true, lines: ({ s, g, R, seed }) => contours(hills(seed, 9 + (s + g) * 2), R, s + g, Math.max(0.7, R / 110)) },
  truchet: { label: 'Labirinto', size: 2, gap: 2.2, seeded: true, lines: ({ s, g, R, seed }) => {
    const c = (s + g) * 2, r = rng(seed), arc = (x, y, a) => line(10, (u) => { const q = a + (u * Math.PI) / 2; return [x + (Math.cos(q) * c) / 2, y + (Math.sin(q) * c) / 2]; });
    return lattice(R, c, c).flatMap(({ x, y }) => (r() < 0.5 ? [arc(x - c / 2, y - c / 2, 0), arc(x + c / 2, y + c / 2, Math.PI)] : [arc(x + c / 2, y - c / 2, Math.PI / 2), arc(x - c / 2, y + c / 2, -Math.PI / 2)]));
  }, bits: true },
  rings: { label: 'Círculos', size: 1.8, gap: 2.4, lines: ({ s, g, R }) => Array.from({ length: Math.ceil(R / (s + g)) + 1 }, (_, k) => {
    const q = (k + 0.5) * (s + g);
    return line(Math.max(24, Math.ceil(q * 3)), (u) => [q * Math.cos(u * TAU), q * Math.sin(u * TAU)]);
  }) },
};
const DIAG = (r) => rotate(r, -Math.PI / 4);

export const PATTERN_OPTIONS = [
  { value: 'none', label: 'Liso' }, ...Object.entries(PATTERNS).map(([value, { label }]) => ({ value, label })), { value: 'file', label: 'Meu SVG' },
];
export const isLined = (id) => !!PATTERNS[id]?.lines;
export const isSeeded = (id) => !!PATTERNS[id]?.seeded;
/** Tamanho e espaço em que o padrão fica bem. */
export const patternDefaults = (id) => (PATTERNS[id] ? { size: PATTERNS[id].size, gap: PATTERNS[id].gap } : {});

/** O ponto está dentro da região? */
const inside = (region, x, y) => region.reduce((odd, path) => {
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i], b = path[j], Y = y * SCALE;
    if ((a.Y > Y) !== (b.Y > Y) && x * SCALE < ((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X) odd = !odd;
  }
  return odd;
}, false);

/** Quanto o desenho encolhe em cada ponto do fundo (x e y de -1 a 1): 0 = inteiro, 1 = some. */
const FADES = { none: null, up: (x, y) => (1 + y) / 2, down: (x, y) => (1 - y) / 2, center: (x, y) => 1 - Math.min(1, Math.hypot(x, y)), edge: (x, y) => Math.min(1, Math.hypot(x, y)) };
export const FADE_OPTIONS = [
  { value: 'none', label: 'Igual' }, { value: 'up', label: 'Some para cima' }, { value: 'down', label: 'Some para baixo' },
  { value: 'center', label: 'Some no centro' }, { value: 'edge', label: 'Some nas bordas' },
];

/**
 * Desenho do padrão dentro de `area`.
 * @param o {id, size, gap, rot (graus), x, y, seed, icon, fade, fadeSize (% do fundo que o degradê ocupa), round, cut: vai ser vazado, file, fileW, repeat}
 */
export function patternRegion(area, o) {
  if (o.id === 'none' || !area.length) return [];
  const b = bbox(area), cx = b.cx + o.x, cy = b.cy + o.y;
  const R = Math.hypot(Math.max(cx - b.x0, b.x1 - cx), Math.max(cy - b.y0, b.y1 - cy));
  const a = deg(o.rot), c = Math.cos(a), s = Math.sin(a), place = ([x, y]) => [cx + x * c - y * s, cy + x * s + y * c];
  const near = (x, y, m) => x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;
  const touches = (l) => { const xs = l.map((q) => q[0]), ys = l.map((q) => q[1]); return Math.max(...xs) > b.x0 - 5 && Math.min(...xs) < b.x1 + 5 && Math.max(...ys) > b.y0 - 5 && Math.min(...ys) < b.y1 + 5; };
  const def = PATTERNS[o.id], arg = { s: o.size, g: o.gap, R, seed: o.seed, icon: o.icon };
  let out;
  if (o.id === 'file') {
    const f = decodeShapes(o.file);
    if (!f) return [];
    const k = o.fileW / f.w, one = union(...f.rings.map((r) => rawPolygon(r.map(([x, y]) => [(x - f.w / 2) * k, (f.h / 2 - y) * k]))));
    const at = o.repeat ? lattice(R, o.fileW + o.gap, f.h * k + o.gap) : [{ x: 0, y: 0 }], turned = rotate(one, a);
    if (at.length * f.rings.reduce((n, r) => n + r.length, 0) > 150000) throw tooMuch();
    out = union(...at.map((q) => translate(turned, ...place([q.x, q.y]))));
  } else if (def.lines) {
    const lines = def.lines(arg), on = Math.max(7, o.size * 5), off = Math.max(o.size + 1.4, o.size + o.gap * 0.7), r = rng(o.seed + 7);
    // vazado: interrompe as linhas, para as partes de dentro continuarem presas
    const list = def.always ? lines.flatMap((l) => dash(l, on * 0.9, off, r() * on, () => 0.35 + r() * 1.6))
      : !o.cut ? lines : def.bits ? lines.map((l) => l.slice(2, -2)) : lines.flatMap((l, i) => dash(l, on, off, i % 2 ? (on + off) / 2 : 0));
    out = strokes(list.map((l) => l.map(place)).filter(touches), o.size);
  } else {
    const fade = FADES[o.fade], span = (o.fadeSize ?? 100) / 100, turned = new Map(), sizes = new Map(), parts = [], inner = offset(area, -o.size);
    for (const cell of def.cells(arg)) {
      const [x, y] = place([cell.x, cell.y]);
      if (!near(x, y, o.size * 3)) continue;
      if (!turned.has(cell.shape)) turned.set(cell.shape, rotate(o.round > 0 ? opening(cell.shape, (o.round / 100) * o.size * 0.24) : cell.shape, a));
      const k = fade ? 1.12 - 1.05 * Math.max(0, 1 - (1 - fade(((x - b.cx) / b.w) * 2, ((y - b.cy) / b.h) * 2)) / span) : 1;
      if (k < 0.18) continue;
      const one = translate(k < 1 ? scale(turned.get(cell.shape), k) : turned.get(cell.shape), x, y);
      if (inside(inner, x, y)) { parts.push(one); continue; }
      // na margem, o pedaço que sobra precisa ter pelo menos um quarto do desenho
      if (!sizes.has(cell.shape)) sizes.set(cell.shape, areaOf(cell.shape));
      const rest = intersection(one, area);
      if (areaOf(rest) > Math.max(0.5, sizes.get(cell.shape) * Math.min(1, k) ** 2 * 0.25)) parts.push(rest);
    }
    out = union(...parts);
  }
  out = tidy(opening(intersection(out, area), 0.12)); // tira os fiapos que a margem deixa
  return def?.lines ? components(out).filter((c) => areaOf(c) > o.size ** 2 * 1.3).flat() : out;
}

/** Tira de `solid` os pedaços que ficariam soltos: só fica o que está preso ao maior. */
export function attached(solid) {
  const parts = components(solid);
  return parts.length < 2 ? solid : parts.reduce((x, y) => (areaOf(y) > areaOf(x) ? y : x));
}

/** Região → atributo `d` de um <path> SVG (y para baixo). */
export const svgPath = (region) => region.map((p) => `M${p.map((v) => `${(v.X / SCALE).toFixed(2)} ${(-v.Y / SCALE).toFixed(2)}`).join('L')}Z`).join('');
