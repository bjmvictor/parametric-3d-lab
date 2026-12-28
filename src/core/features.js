// Recursos reutilizáveis entre modelos: bases, argola/furo e estilos de texto.
import {
  union, difference, intersection, offset, closing, opening, fillHoles, bbox, rect, roundRect,
  circle, polygon, heartShape, translate, rotate, edgePoint, isEmpty, samplePath, convexHull, components, nearestPart, area,
} from './geom2d.js';
import { layered, layeredManifold, getManifold, toGeometry } from './mesh.js';
import { fontOptions } from './fonts.js';
import { ICON_OPTIONS } from './icons.js';

/* ======================= BASES ======================= */
export const BASE_OPTIONS = [
  { value: 'bubble', label: 'Bolha' },
  { value: 'outline', label: 'Contorno' },
  { value: 'tag', label: 'Tag' },
  { value: 'badge', label: 'Insígnia' },
  { value: 'heart', label: 'Coração' },
  { value: 'wave', label: 'Onda' },
  { value: 'circle', label: 'Círculo' },
];

/** Barras finas que garantem que letras/palavras separadas fiquem unidas à base. */
export function connectors(lines, capH) {
  const bars = [];
  const t = Math.max(0.8, capH * 0.3);
  for (const l of lines) {
    const ym = (l.y0 + l.y1) / 2;
    bars.push(rect(l.x0 + capH * 0.1, ym - t / 2, l.x1 - capH * 0.1, ym + t / 2));
  }
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1], b = lines[i];
    const x = (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2;
    bars.push(rect(x - t / 2, (b.y0 + b.y1) / 2, x + t / 2, (a.y0 + a.y1) / 2));
  }
  return union(...bars);
}

function waveShape(b, amp, count) {
  const r = b.h / 2;
  const xs = b.x0 + r, xe = b.x1 - r;
  const len = Math.max(0.01, xe - xs);
  const pts = [];
  const n = Math.max(40, Math.round(len * 4));
  const k = (Math.max(1, Math.round(count)) * Math.PI * 2) / len;
  for (let i = 0; i <= n; i++) {
    const x = xs + (len * i) / n;
    pts.push([x, b.y0 - amp * Math.sin(k * (x - xs))]);
  }
  for (let i = 1; i < 30; i++) {
    const a = -Math.PI / 2 + (i / 30) * Math.PI;
    pts.push([xe + Math.cos(a) * r, b.cy + Math.sin(a) * r]);
  }
  for (let i = n; i >= 0; i--) {
    const x = xs + (len * i) / n;
    pts.push([x, b.y1 + amp * Math.sin(k * (x - xs))]);
  }
  for (let i = 1; i < 30; i++) {
    const a = Math.PI / 2 + (i / 30) * Math.PI;
    pts.push([xs + Math.cos(a) * r, b.cy + Math.sin(a) * r]);
  }
  return polygon(pts);
}

/**
 * Gera a base sob o conteúdo.
 * @param content região do conteúdo (texto + ícone)
 * @param o {type, border, bubble, radius, waveAmp, waveCount, bars, center}
 *   center [x, y]: centro do círculo (padrão: o meio do conteúdo)
 */
export function buildBase(content, o) {
  const border = Math.max(0.2, o.border ?? 3);
  const joined = union(content, o.bars || []);
  const b0 = bbox(joined);
  const b = { x0: b0.x0 - border, y0: b0.y0 - border, x1: b0.x1 + border, y1: b0.y1 + border };
  b.w = b.x1 - b.x0; b.h = b.y1 - b.y0; b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2;

  switch (o.type) {
    case 'outline': {
      // segue exatamente o contorno do texto; só usa as barras se houver partes soltas
      let r = fillHoles(offset(content, border));
      if (r.length > 1 && o.bars?.length) r = fillHoles(union(r, offset(o.bars, Math.min(border, 1.2))));
      return r;
    }
    case 'tag':
      return roundRect(b.x0, b.y0, b.x1, b.y1, o.radius ?? 3);
    case 'badge': {
      const tip = b.h * 0.35;
      const hex = polygon([
        [b.x0 - tip, b.cy], [b.x0, b.y1], [b.x1, b.y1], [b.x1 + tip, b.cy], [b.x1, b.y0], [b.x0, b.y0],
      ]);
      return opening(hex, Math.min(o.radius ?? 3, b.h / 2 - 0.1));
    }
    case 'heart': {
      const w = Math.max(b.w * 1.3, b.h * 2.1);
      const s = w / 34;
      return translate(heartShape(w), b.cx, b.cy - 4.5 * s);
    }
    case 'wave':
      return waveShape(b, o.waveAmp ?? 1.2, o.waveCount ?? 4);
    case 'circle':
      if (o.center) {
        const [cx, cy] = o.center;
        let r = 0;
        for (const part of components(content)) {
          const c = bbox(part);
          r = Math.max(r, Math.hypot(Math.max(cx - c.x0, c.x1 - cx), Math.max(cy - c.y0, c.y1 - cy)));
        }
        return circle(cx, cy, r + border);
      }
      return circle(b0.cx, b0.cy, Math.hypot(b0.w / 2, b0.h / 2) + border);
    case 'bubble':
    default: {
      // núcleo suave + bolhas (círculos) distribuídas pela borda = contorno ondulado
      const br = Math.max(0.8, o.bubble ?? 2.5);
      const core = fillHoles(closing(offset(joined, Math.max(0.4, border - br * 0.5)), br * 1.5));
      const bubbles = [];
      for (const path of core) for (const [x, y] of samplePath(path, br * 1.5)) bubbles.push(circle(x, y, br, 32));
      return fillHoles(closing(union(core, ...bubbles), br * 0.3));
    }
  }
}

/* ======================= ARGOLA / FURO ======================= */
export const HOLE_POS_OPTIONS = [
  { value: 'left', label: 'Esquerda' },
  { value: 'right', label: 'Direita' },
  { value: 'top', label: 'Topo' },
];

/**
 * Ponto de apoio da argola que não fica sobre um vão: se logo abaixo dela a peça tem partes separadas
 * (ex.: as duas hastes de um V), apoia no centro da parte mais próxima em vez de ficar entre elas.
 */
function solidAnchor(base, dir, e, R, t) {
  const b = bbox(base);
  const vert = dir === 'top';
  // vão = partes ainda separadas numa faixa funda (2,5× o raio); reentrâncias rasas (o vale do coração) não contam
  const d = R * 2.5;
  const near = vert ? rect(e.x - R, e.y - d, e.x + R, e.y + 1)
    : dir === 'left' ? rect(e.x - 1, e.y - R, e.x + d, e.y + R) : rect(e.x - d, e.y - R, e.x + 1, e.y + R);
  const parts = components(intersection(base, near));
  if (parts.length < 2) return e;
  // faixa de mesma profundidade ao longo de toda a borda: a parte que contém o apoio dá o centro
  const band = vert ? rect(b.x0 - 1, e.y - R, b.x1 + 1, e.y + 1)
    : dir === 'left' ? rect(e.x - 1, b.y0 - 1, e.x + R, b.y1 + 1) : rect(e.x - R, b.y0 - 1, e.x + 1, b.y1 + 1);
  const pb = bbox(nearestPart(intersection(base, band), e.x, e.y));
  return vert ? edgePoint(base, dir, pb.cx, t) : edgePoint(base, dir, pb.cy, t);
}

/**
 * Adiciona argola (externa) ou furo (interno) à base.
 * `o.anchor` (opcional): forma usada para posicionar a argola no lugar da base inteira, para que
 * ela não mude de lugar quando outras partes (ex.: o nome) se movem.
 * @returns {{base, hole, bore, cut}} – `hole` deve ser subtraído também de outras peças;
 *   `bore` é o furo sem a folga do arredondamento.
 */
export function addLoop(base, o) {
  if (!o.enabled || isEmpty(base)) return { base, hole: [], bore: [] };
  const ref = o.anchor && !isEmpty(o.anchor) ? o.anchor : base;
  const r = Math.max(0.5, o.diameter / 2);
  const wall = Math.max(0.6, o.wall);
  const R = r + wall;
  const dir = o.position || 'left';
  const inner = o.mode === 'inner';
  const t = inner ? 0.3 : R * 0.9;
  const dx = o.dx || 0, dy = o.dy || 0;
  const v = { left: [-1, 0], right: [1, 0], top: [0, 1] }[dir];
  // deslocamento ao longo da borda: a argola acompanha o contorno da base
  let e = edgePoint(ref, dir, undefined, t);
  if (!inner) e = solidAnchor(ref, dir, e, R, t);
  const e0 = e;
  if (v[0] && dy) e = edgePoint(ref, dir, e.y + dy, t);
  if (v[1] && dx) e = edgePoint(ref, dir, e.x + dx, t);
  // centro do furo: dentro da base (interno) ou fora (argola externa) + deslocamento perpendicular
  const simple = o.mode === 'simple';
  if (simple) e = e0; // argola simples: deslocamento livre, sem seguir a borda
  const gap = o.gap || 0;
  const dist = inner ? -(R + (o.inset ?? 0)) : r + wall * 0.15 + gap;
  let cx = e.x + v[0] * dist + (simple || v[0] ? dx : 0), cy = e.y + v[1] * dist + (simple || v[1] ? dy : 0);
  if (simple) {
    // se o anel ficou solto, aproxima-o da borda até ele encostar firme na peça (sobreposição ≥ parede/2)
    const grip = offset(base, gap - wall / 2);
    const ax = e.x - v[0] * wall, ay = e.y - v[1] * wall;
    const len = Math.hypot(cx - ax, cy - ay);
    for (let s = 0; s < len && isEmpty(intersection(circle(cx, cy, R, 32), grip)); s += 0.25) {
      cx += ((ax - cx) / Math.max(1e-6, len - s)) * 0.25;
      cy += ((ay - cy) / Math.max(1e-6, len - s)) * 0.25;
    }
  }
  const hole = circle(cx, cy, r);
  let out = base;
  if (simple) {
    // só o anel: não cria aba nem arredonda a junção, a forma da peça fica intacta
    out = union(base, circle(cx, cy, R));
  } else if (!inner) {
    const ring = circle(cx, cy, R);
    // aba de ligação: fecho convexo entre a argola e o trecho da base logo abaixo dela
    // (só a parte conectada ao apoio: a aba não atravessa vãos, como o meio de um V)
    const foot = nearestPart(intersection(base, circle(e.x - v[0] * wall, e.y - v[1] * wall, R * 1.5)), e.x, e.y);
    const tab = convexHull(union(ring, foot));
    const joined = union(base, ring, tab);
    // arredonda só a junção da argola com a parte onde ela se apoia, sem fechar vãos vizinhos
    const cr = Math.min(3, R * 0.7);
    const near = offset(union(ring, tab), cr * 1.5);
    const local = nearestPart(intersection(base, near), e.x, e.y);
    const merged = union(joined, intersection(closing(union(ring, tab, local), cr), near));
    // preenche só frestas pequenas que sobram entre a argola e a peça (vãos grandes da forma ficam)
    const baseHoles = difference(fillHoles(base), base);
    const pockets = components(difference(difference(fillHoles(merged), merged), baseHoles))
      .filter((pk) => area(pk) < Math.PI * R * R);
    const added = union(merged, intersection(union(...pockets), near));
    // o que a argola acrescenta à peça, sem as lascas microscópicas que o arredondamento deixa rente à borda
    out = union(base, ...components(difference(added, base)).filter((c) => area(c) > 0.01));
  }
  // furo arredondado: a área livre nas outras peças cresce junto com o arredondamento
  const edge = edgeMode(o.edge);
  const fillet = edge !== 'none' ? Math.max(0, o.fillet ?? 0.8) : 0;
  let cut = fillet > 0 ? { cx, cy, r, fillet } : null;
  if (cut && edge === 'both' && simple) {
    // borda externa da argola: arredonda o anel inteiro, até encostar no resto da peça (que não é tocado)
    // "resto da peça" = a peça original (mesmo sob o disco da argola) + aba/junção fora do anel
    const others = union(base, difference(out, circle(cx, cy, R)));
    cut.outer = { R, mask: difference(circle(cx, cy, R + 1), offset(others, 0.02)) };
    if (isEmpty(cut.outer.mask)) delete cut.outer;
  }
  return { base: difference(out, hole), hole: fillet > 0 ? offset(hole, fillet) : hole, bore: hole, cut };
}

/** 'none' | 'inner' | 'both' (aceita os valores antigos 'flat' e 'round'). */
export const edgeMode = (v) => (v === 'round' ? 'inner' : v === 'inner' || v === 'both' ? v : 'none');

/** Polígono no sentido anti-horário (o CrossSection do manifold espera área positiva). */
function ccw(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return a < 0 ? pts.reverse() : pts;
}

/**
 * Sólido que arredonda a borda externa da argola (em cima e embaixo), limitado à parte livre do anel.
 * Deve ser subtraído da peça entre z0 e z1.
 */
async function outerFilletSolid(M, cut, z0, z1) {
  const H = z1 - z0;
  const f = Math.min(cut.fillet, H / 2 - 0.05);
  if (f <= 0.05 || !cut.outer) return null;
  const { R } = cut.outer, e = 0.05, n = 10;
  const bottom = [[R - f, -e], [R + e, -e], [R + e, f]];
  for (let i = 0; i <= n; i++) { const a = -(i / n) * (Math.PI / 2); bottom.push([R - f + f * Math.cos(a), f + f * Math.sin(a)]); }
  const top = bottom.map(([x, y]) => [x, H - y]);
  const cs = new M.CrossSection([ccw(bottom), ccw(top)], 'NonZero');
  const ring = M.Manifold.revolve(cs, 64).translate([cut.cx, cut.cy, z0]);
  cs.delete();
  const mask = await layeredManifold([{ region: cut.outer.mask, z0: z0 - 1, z1: z1 + 1 }]);
  if (!mask) { ring.delete(); return null; }
  const solid = ring.intersect(mask);
  ring.delete();
  mask.delete();
  return solid;
}

/** Tudo o que o arredondamento do furo/argola remove da peça entre z0 e z1 (ou null). */
export async function holeCutters(M, cut, z0, z1) {
  if (!cut) return null;
  const inner = holeFilletSolid(M, cut, z0, z1);
  const outer = await outerFilletSolid(M, cut, z0, z1);
  if (inner && outer) { const u = inner.add(outer); inner.delete(); outer.delete(); return u; }
  return inner || outer;
}

/**
 * Sólido de revolução que arredonda a borda interna do furo (perfil de toro) em cima e embaixo.
 * Deve ser subtraído da peça entre z0 e z1.
 */
export function holeFilletSolid(M, cut, z0, z1) {
  const H = z1 - z0;
  const f = Math.min(cut.fillet, H / 2 - 0.05);
  if (f <= 0.05) return null;
  const { r } = cut, e = 0.05, n = 10;
  const pts = [[0, -e], [r + f + e, -e], [r + f + e, 0]];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - (i / n) * (Math.PI / 2); pts.push([r + f + f * Math.cos(a), f + f * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * (Math.PI / 2); pts.push([r + f + f * Math.cos(a), H - f - f * Math.sin(a)]); }
  pts.push([r + f + e, H], [r + f + e, H + e], [0, H + e]);
  const cs = new M.CrossSection([pts], 'Positive');
  const solid = M.Manifold.revolve(cs, 64).translate([cut.cx, cut.cy, z0]);
  cs.delete();
  return solid;
}

/** Camadas → geometria, com o arredondamento do furo aplicado entre z0 e z1. */
export async function layeredWithHole(layers, cut, z0, z1) {
  if (!cut) return layered(layers);
  const M = await getManifold();
  let m = await layeredManifold(layers);
  const solid = m && await holeCutters(M, cut, z0, z1);
  if (solid) m = m.subtract(solid);
  return toGeometry(m);
}

/* ======================= ESTILO DO TEXTO ======================= */
export const STYLE_OPTIONS = [
  { value: 'raised', label: 'Relevo' },
  { value: 'engraved', label: 'Gravado' },
  { value: 'flush', label: 'Nivelado (multicor)' },
];

/** Face de cima do texto: {face, top, deepest: espessura dele}. */
export const topFace = (baseRegion, topRegion, { style, baseT, topT }) => (style === 'raised'
  ? { face: topRegion, top: baseT + topT, deepest: topT }
  : { face: intersection(topRegion, offset(baseRegion, -0.4)), top: baseT, deepest: Math.min(topT, baseT - 0.6) });

/**
 * Gera as peças base + topo conforme o estilo.
 * `finish` e `finishTop` (opcionais): recebem as camadas da base e do topo e devolvem as definitivas (ex.: recorte da textura).
 * @returns {Promise<{base: BufferGeometry, top: BufferGeometry|null}>}
 */
export async function styledParts(baseRegion, topRegion, { style = 'raised', baseT, topT, cut = null, finish = (layers) => layers, finishTop = (layers) => layers }) {
  if (style === 'raised' || isEmpty(topRegion)) {
    return {
      base: await layeredWithHole(finish([{ region: baseRegion, z0: 0, z1: baseT }]), cut, 0, baseT),
      top: await layered(finishTop([{ region: topRegion, z0: baseT, z1: baseT + topT }])),
    };
  }
  const depth = Math.min(topT, baseT - 0.6);
  const zc = baseT - depth;
  // o bolsão fica sempre 0,4 mm dentro da base: parede mínima e malha fechada
  const top = intersection(topRegion, offset(baseRegion, -0.4));
  return {
    base: await layeredWithHole(finish([
      { region: baseRegion, z0: 0, z1: zc },
      { region: difference(baseRegion, top), z0: zc, z1: baseT },
    ]), cut, 0, baseT),
    top: style === 'flush' ? await layered(finishTop([{ region: top, z0: zc, z1: baseT }])) : null,
  };
}

/* ======================= SCHEMAS COMUNS ======================= */

export const textFields = (o = {}) => [
  { key: o.textKey || 'text', label: o.textLabel || 'Texto', type: o.multiline === false ? 'text' : 'textarea', default: o.text ?? 'Maria' },
  { key: o.fontKey || 'font', label: 'Fonte', type: 'font', options: fontOptions, default: o.font || 'pacifico' },
  { key: o.sizeKey || 'size', label: 'Tamanho da letra', type: 'range', min: 3, max: 40, step: 0.5, unit: 'mm', default: o.size ?? 12 },
  { key: o.spacingKey || 'spacing', label: 'Espaçamento da letra', type: 'range', min: -3, max: 6, step: 0.1, unit: 'mm', default: o.spacing ?? 0 },
  ...(o.lineHeight === false ? [] : [
    { key: 'lineHeight', label: 'Espaçamento entre linhas', type: 'range', min: 0.6, max: 2, step: 0.05, unit: '×', default: 1 },
  ]),
];

export const iconFields = (o = {}) => [
  { key: 'icon', label: 'Ícone', type: 'icon', options: ICON_OPTIONS, default: o.icon || 'none' },
  { key: 'iconPos', label: 'Posição', type: 'segmented', options: [
    { value: 'left', label: 'Esquerda' }, { value: 'right', label: 'Direita' }, { value: 'top', label: 'Acima' },
  ], default: o.iconPos || 'right', show: (p) => p.icon !== 'none' },
  { key: 'iconSize', label: 'Tamanho', type: 'range', min: 4, max: 40, step: 0.5, unit: 'mm', default: o.iconSize ?? 12, show: (p) => p.icon !== 'none' },
  ...iconTransformFields(),
];

export const iconTransformFields = () => [
  { key: 'iconRot', label: 'Rotação', type: 'range', min: -180, max: 180, step: 1, unit: '°', default: 0, show: (p) => p.icon !== 'none' },
  { key: 'iconX', label: 'Posição X (horizontal)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0, show: (p) => p.icon !== 'none' },
  { key: 'iconZ', label: 'Posição Z (vertical)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0, show: (p) => p.icon !== 'none' },
];

/** Aplica rotação ao ícone (graus, positivo = sentido horário). */
export const rotateIcon = (icon, deg) => (deg ? rotate(icon, (-deg * Math.PI) / 180) : icon);

export const holeFields = (o = {}) => [
  { key: 'hole', label: 'Adicionar furo', type: 'toggle', default: o.enabled ?? true },
  { key: 'holeMode', label: 'Tipo', type: 'segmented', options: [
    { value: 'simple', label: 'Argola simples' }, { value: 'ring', label: 'Argola unida' }, { value: 'inner', label: 'Furo interno' },
  ], default: o.mode || 'simple', show: (p) => p.hole },
  ...(o.fixedPos ? [] : [{ key: 'holePos', label: 'Posição', type: 'segmented', options: HOLE_POS_OPTIONS, default: o.position || 'left', show: (p) => p.hole }]),
  { key: 'holeD', label: 'Diâmetro', type: 'range', min: 2, max: 12, step: 0.1, unit: 'mm', default: o.diameter ?? 4.5, show: (p) => p.hole },
  { key: 'holeWall', label: 'Parede', type: 'range', min: 1, max: 6, step: 0.1, unit: 'mm', default: o.wall ?? 2, show: (p) => p.hole },
  ...holeEdgeFields(),
  ...holeMoveFields(),
];

export const holeEdgeFields = (o = {}) => [
  { key: 'holeEdge', label: 'Arredondamento', type: 'segmented', options: [
    { value: 'none', label: 'Nenhum' }, { value: 'inner', label: 'Interno' },
    // por fora só a argola simples: na unida (e no furo interno) a ligação com a peça não teria como acompanhar
    ...(o.outer === false ? [] : [{ value: 'both', label: 'Ambos', show: (p) => (p.holeMode ?? 'simple') === 'simple', fallback: 'inner' }]),
  ], default: 'none', show: (p) => p.hole },
  { key: 'holeFillet', label: 'Raio do arredondamento', type: 'range', min: 0.2, max: 2, step: 0.05, unit: 'mm', default: 0.8,
    show: (p) => p.hole && edgeMode(p.holeEdge) !== 'none' },
];

export const holeMoveFields = () => [
  { key: 'holeX', label: 'Posição X (horizontal)', type: 'range', min: -40, max: 40, step: 0.1, unit: 'mm', default: 0, show: (p) => p.hole },
  { key: 'holeZ', label: 'Posição Z (vertical)', type: 'range', min: -40, max: 40, step: 0.1, unit: 'mm', default: 0, show: (p) => p.hole },
];

export const loopFromParams = (p, pos) => ({
  enabled: p.hole, mode: p.holeMode, position: pos || p.holePos, diameter: p.holeD, wall: p.holeWall,
  dx: p.holeX || 0, dy: p.holeZ || 0, edge: p.holeEdge, fillet: p.holeFillet,
});
