// Estilizar: texturas (prontas ou de um arquivo) e desenhos feitos na tela, aplicados na face de cima de uma peça.
import { union, difference, intersection, offset, opening, circle, polygon, rawPolygon, rect, rotate, translate, bbox, strokes, SCALE } from './geom2d.js';
import { decodeShapes, simplify } from './trace.js';
import { rng } from './random.js';
import { layered } from './mesh.js';
import { STYLE_OPTIONS } from './features.js';
import { t } from '../i18n.js';

/* ---------- desenho feito na tela ---------- */
// Texto compacto: "a30:x y x y;e12:x y" — a = pincel, e = borracha; largura em 0,1 mm; pontos em 0,05 mm a partir do
// centro da face.
export const DRAW_MAX = 20000; // caracteres
const UNIT = 20;
const DRAW = /^[ae][1-9]\d{0,2}:-?\d{1,5} -?\d{1,5}(?: -?\d{1,5} -?\d{1,5})*(?:;[ae][1-9]\d{0,2}:-?\d{1,5} -?\d{1,5}(?: -?\d{1,5} -?\d{1,5})*)*$/;
export const isDrawing = (v) => typeof v === 'string' && (v === '' || (v.length <= DRAW_MAX && DRAW.test(v)));

/** Acrescenta um traço (pontos em mm). null se o desenho passar do limite. */
export function addStroke(drawing, { erase, width, points }) {
  const s = simplify(points, 0.06).flat().map((v) => Math.round(v * UNIT));
  const out = `${drawing ? drawing + ';' : ''}${erase ? 'e' : 'a'}${Math.round(width * 10)}:${s.join(' ')}`;
  return out.length <= DRAW_MAX ? out : null;
}
export const undoStroke = (drawing) => drawing.slice(0, Math.max(0, drawing.lastIndexOf(';')));

/** Aplica os traços, na ordem em que foram feitos, sobre a região. */
function applyDrawing(region, drawing, cx, cy) {
  if (!drawing || !isDrawing(drawing)) return region;
  const runs = [];
  for (const s of drawing.split(';')) {
    const [head, body] = s.split(':'), n = body.split(' ').map(Number), points = [];
    for (let i = 0; i < n.length; i += 2) points.push([n[i] / UNIT + cx, n[i + 1] / UNIT + cy]);
    const erase = head[0] === 'e', shape = strokes([points], +head.slice(1) / 10);
    if (runs.at(-1)?.erase === erase) runs.at(-1).shapes.push(shape); else runs.push({ erase, shapes: [shape] });
  }
  return runs.reduce((r, { erase, shapes }) => (erase ? difference(r, union(...shapes)) : union(r, ...shapes)), region);
}

/* ---------- texturas ---------- */
const MAX_POINTS = 150000;
const tooMuch = () => new Error(t('Textura detalhada demais para esta peça. Aumente o tamanho ou o espaço entre os desenhos.'));

const inside = (region, x, y) => {
  let odd = false;
  for (const path of region) for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i], b = path[j];
    if ((a.Y > y * SCALE) !== (b.Y > y * SCALE) && x * SCALE < ((b.X - a.X) * (y * SCALE - a.Y)) / (b.Y - a.Y) + a.X) odd = !odd;
  }
  return odd;
};

/** Gotas de cookie: tamanhos variados, contorno irregular, espalhadas sem encostar na borda nem entre si. */
function cookieChips(face, p) {
  const rand = rng(p.texSeed), b = bbox(face), chips = [];
  const sizes = [1.25, 1, 0.75].map((k) => { const r = (p.texSize * k) / 2; return { r, room: offset(face, -r) }; });
  for (let i = 0; i < 4000 && chips.length < 600; i++) {
    const x = b.x0 + rand() * b.w, y = b.y0 + rand() * b.h, { r, room } = sizes[Math.floor(rand() * 3)], a = rand() * 6.283, c = rand() * 6.283;
    if (chips.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + p.texGap) || !inside(room, x, y)) continue;
    const pts = [];
    for (let k = 0; k < 28; k++) {
      const u = (k / 28) * Math.PI * 2, q = r * (0.92 + 0.05 * Math.sin(2 * u + a) + 0.03 * Math.sin(3 * u + c));
      pts.push([x + Math.cos(u) * q, y + Math.sin(u) * q]);
    }
    chips.push({ x, y, r, shape: polygon(pts) });
  }
  return chips.flatMap((c) => c.shape);
}

/** Repete `make(x, y)` numa grade que cobre o raio R em volta da origem. */
function grid(R, px, py, points, make, hex = false) {
  const nx = Math.ceil(R / px) + 1, ny = Math.ceil(R / py) + 1;
  const cells = [];
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = (i + (hex && j % 2 ? 0.5 : 0)) * px, y = j * py;
    if (Math.hypot(Math.max(0, Math.abs(x) - px), Math.max(0, Math.abs(y) - py)) <= R) cells.push([x, y]);
    if (cells.length * points > MAX_POINTS) throw tooMuch();
  }
  return cells.flatMap(([x, y]) => make(x, y));
}

/** Textura centrada na origem, cobrindo o raio R (o cookie é espalhado dentro da própria face). */
function pattern(p, face, R) {
  const s = p.texSize, step = s + p.texGap;
  switch (p.tex) {
    case 'cookie': return cookieChips(face, p);
    case 'dots': return grid(R, step, step * 0.866, 24, (x, y) => circle(x, y, s / 2, 24), true);
    case 'stripes': return grid(R, R * 4, step, 4, (x, y) => (x ? [] : rect(-R * 2, y - s / 2, R * 2, y + s / 2)));
    case 'file': {
      const f = decodeShapes(p.texFile);
      if (!f) return [];
      const k = p.texW / f.w, count = f.rings.reduce((n, r) => n + r.length, 0);
      const one = union(...f.rings.map((r) => rawPolygon(r.map(([x, y]) => [(x - f.w / 2) * k, (f.h / 2 - y) * k]))));
      return p.texRepeat ? grid(R, p.texW + p.texGap, f.h * k + p.texGap, count, (x, y) => translate(one, x, y)) : one;
    }
    default: return [];
  }
}

export const hasTexture = (p) => (!!p.tex && p.tex !== 'none') || !!p.texDraw;

/** Região estilizada da face de cima: textura (invertida ou não) mais o desenho, dentro da margem. cx, cy: centro de referência. */
export function textureRegion(p, face, { cx, cy } = bbox(face)) {
  if (!hasTexture(p) || !face.length) return [];
  const area = offset(face, -p.texMargin);
  if (!area.length) return [];
  let out = [];
  if (p.tex !== 'none') {
    const b = bbox(area), x = cx + p.texX, y = cy + p.texY;
    const R = Math.hypot(Math.max(Math.abs(b.x0 - x), Math.abs(b.x1 - x)), Math.max(Math.abs(b.y0 - y), Math.abs(b.y1 - y)));
    out = translate(rotate(union(pattern(p, translate(area, -cx, -cy), R)), (-p.texRot * Math.PI) / 180), x, y);
    if (p.texInvert && out.length) out = difference(area, out);
  }
  out = intersection(applyDrawing(out, p.texDraw, cx, cy), area);
  return opening(out, 0.05); // tira fiapos finos demais para imprimir
}

/** Corta `region` das camadas acima de `z`. */
export function carve(layers, region, z) {
  return layers.flatMap((l) => {
    if (l.z1 <= z + 1e-6) return [l];
    const top = { region: difference(l.region, region), z0: Math.max(l.z0, z), z1: l.z1 };
    return l.z0 < z - 1e-6 ? [{ ...l, z1: z }, top] : [top];
  });
}

/* ---------- onde aplicar ---------- */
// Cada modelo lista as partes que podem ser estilizadas: [{id, label, show?(p)}]. O campo texOn guarda as escolhidas
// ('petals,center'). Normalmente todas usam os mesmos campos (tex, texMode…); com texEach, cada parte tem os seus: a
// primeira da lista usa os comuns e as outras, os mesmos nomes com o id no fim (tex_center).
const setKey = (surfaces, s, key) => (surfaces[0] === s ? key : `${key}_${s.id}`);
const chosen = (p, surfaces) => surfaces.filter((s) => String(p.texOn).split(',').includes(s.id) && (!s.show || s.show(p)));
/** Parte cujos campos valem para `s`. */
const source = (p, surfaces, s) => (p.texEach ? s : surfaces[0]);
/** Campos de estilo que valem para a parte `s`, com os nomes comuns. */
const styleOf = (p, surfaces, s) => Object.fromEntries(STYLE_KEYS.map((k) => [k, p[setKey(surfaces, source(p, surfaces, s), k)]]));

const NOTHING = { region: [], up: 0, style: (layers) => layers };

/**
 * Textura e desenhos nas faces de cima das partes escolhidas, longe do furo e do arredondamento dele.
 * Use `apply` em cada parte e, no fim, `finish`.
 * @param o {center: {cx, cy} de referência do desenho, loop: resultado de addLoop}
 */
export function decorator(p, surfaces, { center, loop: mainLoop }) {
  const done = [];
  return {
    /**
     * @param o {face: região livre (ou função que a calcula a partir do estilo), top: altura dela, deepest: até onde dá para gravar}
     * @returns {{region, up: altura do relevo, sunk: fundo do recorte, style(layers): camadas da parte já recortadas}}
     */
    apply(id, { face, top, deepest, loop = mainLoop }) {
      const s = chosen(p, surfaces).find((x) => x.id === id);
      if (!s || deepest < 0.05) return NOTHING;
      const q = styleOf(p, surfaces, s), hole = loop?.hole || [], smooth = loop?.cut ? loop.cut.fillet : 0;
      const free = typeof face === 'function' ? face(q) : face;
      const region = textureRegion(q, hole.length ? difference(free, offset(hole, 0.5 + smooth)) : free, center);
      const raised = q.texMode === 'raised', sunk = top - Math.min(q.texDepth, deepest);
      done.push({ s, q, region, top, layer: { region, ...(raised ? { z0: top, z1: top + q.texDepth } : { z0: sunk, z1: top }) } });
      return { region, sunk, up: raised ? q.texDepth : 0, style: (layers) => (region.length && !raised ? carve(layers, region, sunk) : layers) };
    },
    /** @returns {{parts: peças da textura, draw: {campo do desenho: centro da face onde se desenha}}} */
    async finish() {
      done.sort((a, b) => surfaces.indexOf(a.s) - surfaces.indexOf(b.s));
      const parts = [], draw = {}, named = (s) => `${t('Textura')} (${t(s.label)})`;
      for (const d of done) draw[setKey(surfaces, source(p, surfaces, d.s), 'texDraw')] ??= { x: center.cx, y: center.cy, z: d.top };
      const visible = done.filter((d) => d.region.length && d.q.texMode !== 'engraved');
      if (p.texEach) {
        for (const d of visible) parts.push({ name: named(d.s), colorKey: setKey(surfaces, d.s, 'colorTex'), color: d.q.colorTex, geometry: await layered([d.layer]) });
      } else if (visible.length) {
        parts.push({
          name: 'Textura', colorKey: 'colorTex', color: p.colorTex, geometry: await layered(visible.map((d) => d.layer)),
          // em alturas diferentes: nas peças separadas, cada trecho se encaixa na parte dele
          ...(visible.length > 1 && { split: await Promise.all(visible.map(async (d) => ({ name: named(d.s), geometry: await layered([d.layer]) }))) }),
        });
      }
      return { parts, draw };
    },
  };
}

/* ---------- campos ---------- */
const on = (q) => q.tex !== 'none', ready = (q) => ['cookie', 'dots', 'stripes'].includes(q.tex), file = (q) => q.tex === 'file';
const STYLE_FIELDS = [
  { key: 'tex', label: 'Textura', type: 'chips', options: [
    { value: 'none', label: 'Nenhuma' }, { value: 'cookie', label: 'Cookie' }, { value: 'dots', label: 'Bolinhas' },
    { value: 'stripes', label: 'Listras' }, { value: 'file', label: 'Meu SVG' },
  ], default: 'none' },
  { key: 'texFile', label: 'Arquivo em preto e branco', type: 'shapes', default: '', show: file },
  { key: 'texDraw', label: 'Desenho na peça', type: 'drawing', default: '' },
  { key: 'texMode', label: 'Efeito', type: 'segmented', options: STYLE_OPTIONS, default: 'raised', show: hasTexture },
  { key: 'texDepth', label: 'Profundidade', type: 'range', min: 0.2, max: 4, step: 0.1, unit: 'mm', default: 0.8, show: hasTexture },
  { key: 'texInvert', label: 'Inverter (trocar cheio por vazio)', type: 'toggle', default: false, show: on },
  { key: 'texW', label: 'Largura do desenho', type: 'range', min: 2, max: 100, step: 0.5, unit: 'mm', default: 20, show: file },
  { key: 'texRepeat', label: 'Repetir lado a lado', type: 'toggle', default: false, show: file },
  { key: 'texSize', label: 'Tamanho', type: 'range', min: 0.5, max: 12, step: 0.1, unit: 'mm', default: 2.5, show: ready },
  { key: 'texGap', label: 'Espaço entre os desenhos', type: 'range', min: 0, max: 12, step: 0.1, unit: 'mm', default: 1.5,
    show: (q) => ready(q) || (file(q) && q.texRepeat) },
  { key: 'texSeed', label: 'Variação (sorteio)', type: 'range', min: 1, max: 100, step: 1, default: 1, show: (q) => q.tex === 'cookie' },
  { key: 'texX', label: 'Posição X (horizontal)', type: 'range', min: -40, max: 40, step: 0.1, unit: 'mm', default: 0, show: on },
  { key: 'texY', label: 'Posição Y (vertical)', type: 'range', min: -40, max: 40, step: 0.1, unit: 'mm', default: 0, show: on },
  { key: 'texRot', label: 'Rotação', type: 'range', min: -180, max: 180, step: 1, unit: '°', default: 0, show: on },
  { key: 'texMargin', label: 'Margem até a borda', type: 'range', min: 0, max: 5, step: 0.1, unit: 'mm', default: 0.6, show: hasTexture },
];
const STYLE_KEYS = [...STYLE_FIELDS.map((f) => f.key), 'colorTex'];

/** Campos da aba Estilizar; a primeira parte da lista já vem escolhida. */
export function textureFields(surfaces) {
  // campos à mostra: os comuns ou, com um estilo por parte, os da parte em edição
  const editing = (p) => {
    const list = chosen(p, surfaces);
    return list.length ? source(p, surfaces, list.find((s) => s.id === p.texEdit) || list[0]) : null;
  };
  return [
    { key: 'texOn', label: 'Onde aplicar', type: 'multi', options: surfaces.map(({ id, label, show }) => ({ value: id, label, show })), default: surfaces[0].id },
    { key: 'texNone', type: 'note', text: 'Escolha pelo menos uma parte da peça.', show: (p) => !chosen(p, surfaces).length },
    { key: 'texEach', label: 'Um estilo para cada parte', type: 'toggle', default: false, show: (p) => p.texEach || chosen(p, surfaces).length > 1,
      // ao ligar, as outras partes começam com o estilo que já estavam mostrando
      also: (v, p) => (v ? Object.assign({}, ...chosen(p, surfaces).filter((s) => s !== surfaces[0] && !hasTexture(styleOf({ ...p, texEach: true }, surfaces, s)))
        .map((s) => Object.fromEntries(STYLE_KEYS.map((k) => [setKey(surfaces, s, k), p[k]])))) : {}) },
    { key: 'texEdit', label: 'Parte em edição', type: 'chips', default: surfaces[0].id,
      options: surfaces.map(({ id, label }) => ({ value: id, label, show: (p) => !p.texEach || chosen(p, surfaces).some((s) => s.id === id) })),
      show: (p) => p.texEach && chosen(p, surfaces).length > 1 },
    ...surfaces.flatMap((s) => STYLE_FIELDS.map((f) => ({
      ...f, key: setKey(surfaces, s, f.key),
      show: (p) => editing(p) === s && (!f.show || f.show(styleOf({ ...p, texEach: true }, surfaces, s))),
    }))),
  ];
}

/** Cores da textura: uma só ou, com um estilo por parte, a de cada uma. */
export const textureColors = (surfaces) => surfaces.map((s) => ({
  key: setKey(surfaces, s, 'colorTex'), label: 'Textura', type: 'color', default: '#5c3317',
  part: (p) => (p.texEach ? s.label : ''),
  show: (p) => chosen(p, surfaces).some((x) => source(p, surfaces, x) === s && ((q) => hasTexture(q) && q.texMode !== 'engraved')(styleOf(p, surfaces, x))),
}));
