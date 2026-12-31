// Capinhas de celular. As contas são feitas com a capa vista POR TRÁS: x para a direita, y para cima e d = profundidade a partir
// da face de fora do fundo (d cresce em direção à tela; negativo = o que passa do fundo para fora). No fim, a malha é
// espelhada: para imprimir, o fundo fica na mesa; na tela, ele fica para cima.
import {
  union, difference, intersection, fillHoles, offset as grow, opening as open2d, tidy, closing, circle, rect, roundRect, bbox, area, components, translate, rotate, isEmpty,
} from './geom2d.js';
import { getManifold, extrude, toGeometry } from './mesh.js';
import { loft, column, texturedBlock, wallOutline } from './skin.js';
import { loadFont, textRegion } from './fonts.js';
import { arrange } from './plate.js';
import { phoneOf, phoneOutline, cameraRegions } from './phones.js';
import { patternRegion, attached } from './patterns.js';
import { skeleton, chainMail, standLayout, kickstand, STAND_BACK, magnetRing, logoRegion } from './caseExtras.js';
import { t } from '../i18n.js';

// contornos sempre enxutos, para as contas em 3D ficarem rápidas
const offset = (r, d) => tidy(grow(r, d)), opening = (r, d) => tidy(open2d(r, d));

const USB = { w: 12.8, h: 7, r: 3.4 }; // recorte que a Apple recomenda para o conector (12,45 × 6,6), com folga
const PLAY = 0.1; // folga entre a tela e a aba
const SWAP = { ledge: 2.6, min: 0.8 }; // fundo trocável: largura do apoio e espessura mínima de cada degrau
export const TEST_WALL = 1.6; // parede do teste de encaixe
const TEST = { back: 0.8, wall: 2.4, ring: 4 }; // teste de encaixe
const SILL = 0.6; // o que sobra da lateral, acima do fundo, nos vãos e cortes
const KEY = { flange: 0.8, slack: 0.2, grip: 1, ledge: 0.9, out: 0.8 }; // botão solto: aba que o prende por dentro, sobra atrás dela, quanto ela passa do furo, parede que a segura e saliência
const COLOR = 0.6; // profundidade das cores rentes no fundo

export const isSwap = (p) => p.make === 'swap';
export const isBare = (p) => p.make === 'one' && p.body !== 'full'; // só quinas e fundo fino
export const isChain = (p) => p.pattern === 'chain' && !isBare(p);
export const hasStand = (p) => p.stand && !isBare(p) && p.make !== 'test';
/** O anel fica escondido entre o celular e a capa: precisa de um fundo sem furos. */
export const canMagnet = (p) => !isBare(p) && !hasStand(p) && p.make !== 'test' && !isChain(p) && (p.pattern === 'none' || p.patMode !== 'cut');
export const canLogo = (p) => p.brand === 'apple' && !isBare(p) && !hasStand(p) && p.make !== 'test';
/** Botões em peças à parte, presos por dentro pela aba e pelo próprio celular. */
export const looseKeys = (p) => p.keyLoose && p.buttons === 'cover' && !isBare(p) && p.make !== 'test';
/** Lateral mais fina que ainda segura os botões soltos. */
export const keyWall = (p) => Math.ceil((p.keyRise + KEY.slack + KEY.flange + KEY.ledge - p.gap) * 10 - 1e-6) / 10;
/** Ajusta o que uma opção exige das outras. */
export function tuned(p) {
  const q = { ...p };
  if (hasStand(p)) q.backT = Math.max(p.backT, STAND_BACK);
  if (looseKeys(p)) q.wallT = Math.max(p.wallT, keyWall(p));
  if (isBare(p)) Object.assign(q, { buttons: 'slot', relief: false }, (p.patMode === 'cut' || p.pattern === 'chain') && { pattern: 'none' });
  return q;
}
/** Maior raio (ou chanfro) da borda de trás que ainda deixa 0,8 mm de parede no canto. */
export function edgeLimit(p) {
  const w = p.wallT, b = p.backT;
  if (p.edgeType === 'chamfer') return Math.max(0, w + b - 1.13);
  let r = 0;
  while (r < 6 && (r <= Math.min(w, b) || Math.hypot(Math.max(0, r - w), Math.max(0, r - b)) <= r - 0.8)) r += 0.1;
  return Math.max(0, r - 0.1);
}

/** Todas as formas planas da capa. */
export function layout(p) {
  p = tuned(p);
  const ph = phoneOf(p), outline = phoneOutline(ph), cams = cameraRegions(ph);
  const cavity = offset(outline, p.gap), plain = offset(cavity, p.wallT), W = ph.w / 2, H = ph.h / 2;
  let outer = plain;
  if (p.bumper > 0) {
    const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => circle(sx * (W - 4), sy * (H - 4), 17))).flat();
    outer = tidy(closing(union(plain, intersection(offset(plain, p.bumper), corners)), 12));
  }
  const edge = p.edgeType === 'flat' ? 0.4 : Math.min(p.edgeR, edgeLimit(p));

  /* câmeras: a parte alta em volta delas (ilha) sempre fica de fora */
  const g = p.camGap, hull = bbox(cams.all);
  const window = isEmpty(cams.all) ? [] : union(roundRect(hull.x0 - g, hull.y0 - g, hull.x1 + g, hull.y1 + g, 6 + g), offset(cams.all, g));
  // paredes entre lentes com menos de 1,2 mm não aguentam o uso: os furos se juntam, sem pontas finas
  // contorno: a linha que acompanha as lentes (e o flash); quanto maior a curva, mais ela alisa os vãos entre elas
  const traced = p.camGuard === 'contour' && !isEmpty(cams.all) ? tidy(closing(offset(p.camFlash ? cams.all : cams.main, g + p.contourGap), p.contourCurve)) : [];
  const apart = closing(offset(cams.all, g), 0.6), hollow = !p.camFill; // sem fundo dentro do protetor
  let holes = isEmpty(cams.all) ? [] : p.camStyle === 'window' || (p.camGuard === 'frame' && hollow) ? window : p.camGuard === 'contour' && hollow ? union(traced, apart) : apart;
  holes = tidy(intersection(holes, offset(outline, -0.4)));
  const around = isEmpty(holes) ? [] : p.camGuard === 'ring' ? difference(offset(holes, p.guardW), holes)
    : p.camGuard === 'plate' ? difference(offset(closing(union(holes, window), 3), p.guardW), holes)
    : p.camGuard === 'frame' ? difference(offset(window, p.guardW), union(window, holes))
    : p.camGuard === 'contour' ? difference(offset(traced, p.guardW), union(traced, holes)) : [];

  /* fundo */
  const flat = offset(outer, -edge - 0.05), step = offset(cavity, -SWAP.ledge);
  const plate = isSwap(p) ? largest(opening(difference(offset(step, -p.swapGap), holes), 0.5)) : null;
  const face = plate || flat;
  const guard = opening(intersection(around, plate || offset(outer, -0.3)), 0.25);
  const keep = fillHoles(union(guard, holes));
  let room = difference(intersection(face, offset(outline, -p.patMargin)), offset(keep, isEmpty(keep) ? 0 : p.camClear));
  if (plate) room = intersection(room, offset(plate, -1.2));
  /* extras: cada um abre espaço no padrão */
  const spot = { ph, W, H, keep }, bare = isBare(p) ? skeleton(p, spot) : null;
  if (bare) room = intersection(intersection(face, offset(outline, -Math.min(1, p.patMargin))), difference(offset(bare.shape, -0.8), offset(keep, 0.6)));
  const stand = hasStand(p) ? standLayout(p, spot) : null;
  if (hasStand(p) && !stand) throw new Error(t('O suporte não cabe com estas medidas. Diminua a largura ou aumente o comprimento.'));
  if (stand) room = difference(room, offset(stand.window, 3));
  const logo = canLogo(p) && p.logo !== 'none' ? intersection(logoRegion(p, ph), offset(face, -1)) : [];
  if (!isEmpty(logo)) room = difference(room, offset(p.logo === 'hole' ? logo : fillHoles(closing(logo, 2)), 1.8));
  const magnet = canMagnet(p) && p.magnet ? intersection(magnetRing(p, spot), offset(plate || outline, -1.5)) : [];
  return { ph, outline, cams, cavity, outer, edge, holes, guard, face, step, plate, room, W, H, bare, stand, logo, magnet };
}
const largest = (r) => components(r).reduce((a, b) => (area(b) > area(a) ? b : a), []);

/** Desenho do fundo dentro da área livre, sem cobrir o texto. */
export function drawing(p, L, text = [], id = p.pattern) {
  const cut = p.patMode === 'cut';
  const free = isEmpty(text) ? L.room : difference(L.room, offset(closing(text, 2), 1.6));
  let art = patternRegion(opening(free, 0.6), {
    id, size: p.patSize, gap: p.patGap, rot: p.patRot, x: p.patX, y: p.patY, seed: p.patSeed, icon: p.patIcon, fade: p.patFade, fadeSize: p.patFadeSize, round: p.patRound,
    cut, file: p.patFile, fileW: p.patW, repeat: p.patRepeat,
  });
  if (p.patInvert && !cut && !isEmpty(art)) art = opening(difference(opening(free, 0.6), art), 0.15);
  if (!cut || isEmpty(art)) return art;
  // preso é o que chega à borda da capa, que pode ser mais fina que o protetor ou o texto
  const whole = fillHoles(L.face), rim = difference(offset(whole, 4), offset(whole, -0.2)), fixed = (solid) => attached(union(solid, rim));
  // o protetor da câmera não pode ficar solto: se o recorte passar em volta dele todo, sobra uma ponte até o topo
  if (!isEmpty(L.guard)) {
    const base = fixed(difference(L.face, art));
    if (area(difference(L.guard, base)) > 0.05) { const b = bbox(L.guard); art = difference(art, rect(b.x0, b.cy, b.x1, L.H + 10)); }
  }
  // nem o texto: a base dele ganha uma faixa até os dois lados
  if (!isEmpty(text)) {
    const base = fixed(difference(L.face, art));
    for (const c of components(offset(closing(text, 2), 1.6))) {
      if (area(difference(intersection(c, text), base)) > 0.05) { const b = bbox(c); art = difference(art, rect(-L.W - 10, b.cy - 1.5, L.W + 10, b.cy + 1.5)); }
    }
  }
  // o que ficaria solto no meio de um recorte sai junto com ele
  const solid = difference(L.face, art);
  return tidy(union(art, difference(solid, fixed(solid))));
}

/** Pontes de estêncil: prendem o miolo das letras (O, A, e…) que cairia num texto vazado. */
export function stencil(region, size) {
  const text = closing(region, 0.3); // letras quase coladas deixariam uma parede fina demais
  const b = bbox(text), w = Math.min(2.4, Math.max(1.2, size * 0.12)), bridges = [];
  for (const core of components(difference(fillHoles(text), text))) {
    const { cx } = bbox(core), near = offset(core, 0.05);
    // só os traços encostados no miolo, em cima e embaixo dele
    bridges.push(...components(intersection(text, rect(cx - w / 2, b.y0 - 1, cx + w / 2, b.y1 + 1))).filter((c) => !isEmpty(intersection(c, near))).flat());
  }
  return bridges.length ? opening(difference(text, bridges), 0.15) : text;
}

async function label(p, L) {
  if (!p.text.trim()) return [];
  const { region: plain } = textRegion(await loadFont(p.font), p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight });
  if (isEmpty(plain)) return [];
  const region = p.textMode === 'cut' ? stencil(plain, p.size) : plain;
  const b = bbox(region), a = (p.textRot * Math.PI) / 180;
  return intersection(translate(rotate(translate(region, -b.cx, -b.cy), a), p.textX, p.textY), difference(L.bare ? intersection(L.face, offset(L.bare.shape, -0.6)) : offset(L.face, -0.6), union(offset(union(L.holes, L.guard), 0.8), L.stand ? offset(L.stand.window, 2) : [], isEmpty(L.logo) ? [] : offset(L.logo, 1))));
}

/* ---------- sólidos (em x, y, d) ---------- */
/** Recuo da borda de fora em cada profundidade. */
function profile(p, edge, H) {
  const top = Math.min(p.edgeType === 'flat' ? 0.4 : 1, p.wallT * 0.6);
  const arc = (r, x) => (x >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - x) ** 2)));
  const back = (d) => (p.edgeType === 'round' ? arc(edge, d) : Math.max(0, edge - d));
  return { inset: (d) => Math.max(back(d), arc(top, H - d)), top };
}

async function shell(M, L, p, H) {
  const { inset, top } = profile(p, L.edge, H), zs = new Set([0, L.edge, H - top, H]);
  const n = p.edgeType === 'round' ? 8 : 1;
  for (let i = 1; i < n; i++) zs.add(L.edge * (1 - Math.cos((i / n) * (Math.PI / 2))));
  for (let i = 1; i < 4; i++) zs.add(H - top * (1 - Math.cos((i / 4) * (Math.PI / 2))));
  let m = await loft(M, [...zs].sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 1e-3).map((z) => ({ z, region: offset(L.outer, -inset(z)) })));
  if (p.wall !== 'none' && p.wallDepth > 0) {
    const skin = texturedBlock(M, wallOutline(L.outer, p.wallDepth, 1), H, { type: p.wall, depth: p.wallDepth, size: p.wallSize, edge: top, inset });
    if (skin) {
      // lisa em volta dos botões e das aberturas de baixo e de cima
      const x = L.W + 20, calm = [
        ...L.ph.buttons.map((b) => (b.side < 0 ? rect(-x, L.H - b.b - 5, 0, L.H - b.a + 5) : rect(0, L.H - b.b - 5, x, L.H - b.a + 5))),
        ...ports(L, p).map((q) => rect(q.x - q.w / 2 - 3, q.top ? 0 : -L.H - 20, q.x + q.w / 2 + 3, q.top ? L.H + 20 : 0)),
      ];
      m = m.add(skin.subtract(extrude(M, union(...calm), -1, H + 1)));
    }
  }
  return m;
}

/** Aberturas de baixo e de cima: {x, w, d0, d1, top}. */
function ports(L, p) {
  const { ph } = L, mid = p.backT + ph.t / 2, clip = (h) => Math.min(h, ph.t - 0.6) / 2;
  const slot = (x, w, h, top) => ({ x, w, d0: mid - clip(h), d1: mid + clip(h), top });
  const low = ph.bottom.map(([x, w]) => slot(x, w, 3.2, false)), ends = [...low.flatMap((s) => [s.x - s.w / 2, s.x + s.w / 2]), -USB.w / 2, USB.w / 2];
  const x0 = Math.min(...ends), x1 = Math.max(...ends);
  return [
    ...(p.bottom === 'open' ? [slot((x0 + x1) / 2, x1 - x0, USB.h, false)] : [slot(0, USB.w, USB.h, false), ...low]),
    ...ph.top.map(([x, w]) => slot(x, w, 3.2, true)),
  ];
}

/** Prisma de cantos redondos deitado: retângulo [a0, a1] × [d0, d1] levado de `from` a `to` no eixo x ou y. */
function bar(M, axis, a0, a1, d0, d1, r, from, to) {
  const m = extrude(M, roundRect(a0, d0, a1, d1, Math.min(r, (d1 - d0) / 2, (a1 - a0) / 2)), Math.min(from, to), Math.max(from, to));
  // (a, d, h) → x: (h, a, d); y: (a, h, d)
  return axis === 'x' ? m.rotate([90, 0, 90]) : m.mirror([0, 0, 1]).rotate([90, 0, 0]);
}

/** Região (y, d) levada de `from` a `to` no eixo x. */
const across = (M, r, from, to) => extrude(M, r, Math.min(from, to), Math.max(from, to)).rotate([90, 0, 90]);
/** Posição x da face de fora da lateral `side`, entre as alturas y0 e y1. */
function sideAt(L, side, y0, y1) {
  const b = bbox(intersection(L.outer, side < 0 ? rect(-L.W - 30, y0, 0, y1) : rect(0, y0, L.W + 30, y1)));
  return side < 0 ? b.x0 : b.x1;
}

/** Recortes e teclas da lateral: {cut, add}. */
function sides(M, L, p, H) {
  const { ph } = L, mid = p.backT + ph.t / 2, cut = [], add = [];
  for (const g of gaps(L, p)) {
    const x = g.axis === 'x', at = (x ? L.W : L.H) + p.gap, box = bbox(L.outer), far = (x ? box.w : box.h) / 2;
    const from = g.side * (at - p.lip - p.gap - 1), to = g.side * (far + 5), d0 = p.backT + SILL;
    if (!g.slot) { cut.push(bar(M, g.axis, g.a, g.b, d0, H + 6, 2, from, to)); continue; }
    // vão dos botões: a lateral desce e sobe em curva, e a quina de fora fica arredondada
    const R = Math.max(0.05, p.slotR), low = Math.min(R, (H - d0) / 2, (g.b - g.a) / 2), w = R + 6, mid = (g.a + g.b) / 2;
    const block = difference(rect(g.a - w - 10, d0 - 20, g.b + w + 10, H), roundRect(g.a, d0, g.b, H + 20, low));
    // cada lado tem a sua curva: uma parede estreita até o corte ou o vão vizinho pede uma menor
    const wall = union(...g.wall.map((free, i) => intersection(open2d(block, Math.max(0.05, Math.min(R, H - d0 - low, free / 2 - 0.4))), i ? rect(mid, -50, g.b + 50, H + 50) : rect(g.a - 50, -50, mid, H + 50))));
    const dip = tidy(difference(rect(g.a - w, d0 - 1, g.b + w, H + 6), wall)), face = Math.abs(sideAt(L, g.side, g.a, g.b)), r = Math.min(0.6, p.wallT * 0.35);
    cut.push(across(M, dip, from, to));
    for (let i = 0; i < 4; i++) cut.push(across(M, tidy(grow(dip, r * (1 - Math.sqrt(1 - ((4 - i) / 4) ** 2)))), g.side * (face - (r * i) / 4 - r / 4), to));
  }
  if (p.buttons !== 'slot') for (const b of ph.buttons) {
    const s = b.side, y0 = L.H - b.b, y1 = L.H - b.a, x = L.W + p.gap, out = bbox(L.outer).w / 2;
    if (p.buttons === 'open' || b.kind === 'open') {
      const h = Math.min(6, ph.t - 0.8) / 2;
      cut.push(bar(M, 'x', y0 - 1.5, y1 + 1.5, mid - h, mid + h, 2.5, s * (x - 1.5), s * (out + 5)));
      // boca mais larga por fora, para o dedo entrar
      const lip = Math.min(1, p.wallT * 0.5);
      cut.push(bar(M, 'x', y0 - 2.5, y1 + 2.5, mid - h - 0.6, mid + h + 0.6, 3, s * (x + p.wallT - lip), s * (out + 5)));
    } else if (looseKeys(p)) {
      // furo do tamanho do botão e, por dentro, um rebaixo maior onde fica a aba
      const k = keyShape(L, p, b), g = p.keyGap;
      cut.push(bar(M, 'x', y0 - g, y1 + g, mid - 1.5 - g, mid + 1.5 + g, 1.4 + g, s * (x - 1), s * (out + 5)), bar(M, 'x', k.a - g, k.b + g, mid - k.half - g, mid + k.half + g, 1, s * (x - 1), s * k.ledge));
    } else {
      const deep = Math.min(0.8, p.wallT - 0.7);
      if (deep > 0.05) cut.push(bar(M, 'x', y0 - 0.6, y1 + 0.6, mid - 1.9, mid + 1.9, 1.5, s * (x - 1), s * (x + deep)));
      add.push(bar(M, 'x', y0, y1, mid - 1.5, mid + 1.5, 1.4, s * (x + p.wallT - 0.5), s * (out + 0.35)), bar(M, 'x', y0 + 0.35, y1 - 0.35, mid - 1.15, mid + 1.15, 1.1, s * (x + p.wallT - 0.5), s * (out + 0.7)));
    }
  }
  for (const q of ports(L, p)) {
    const s = q.top ? 1 : -1, y = L.H + p.gap;
    cut.push(bar(M, 'y', q.x - q.w / 2, q.x + q.w / 2, q.d0, q.d1, USB.r, s * (y - 1.5), s * (y + 25)));
  }
  return { cut, add };
}

/** Medidas de um botão solto: aba de `a` a `b` (em y) com meia altura `half`, e a face da parede que a segura. */
function keyShape(L, p, b) {
  const { ph } = L, near = ph.buttons.filter((o) => o !== b && o.side === b.side);
  // botões vizinhos: sobra pelo menos 0,8 mm de parede entre os rebaixos
  const room = (dist, o) => Math.min(KEY.grip, Math.max(0.3, o.kind === 'open' ? dist - 3.3 - p.keyGap : (dist - 0.8) / 2 - p.keyGap));
  const up = Math.min(KEY.grip, ...near.filter((o) => o.b <= b.a).map((o) => room(b.a - o.b, o))), low = Math.min(KEY.grip, ...near.filter((o) => o.a >= b.b).map((o) => room(o.a - b.b, o)));
  return { a: L.H - b.b - low, b: L.H - b.a + up, half: Math.min(1.5 + KEY.grip, ph.t / 2 - 0.25 - p.keyGap), ledge: L.W + p.keyRise + KEY.slack + KEY.flange };
}

/** Botões soltos: {print} deitado sobre a aba e {m} já no lugar. */
async function looseButtons(M, L, p) {
  const mid = p.backT + L.ph.t / 2, out = [];
  for (const b of L.ph.buttons.filter((x) => x.kind !== 'open')) {
    const k = keyShape(L, p, b), y0 = L.H - b.b, y1 = L.H - b.a, from = k.ledge - KEY.flange;
    const top = Math.abs(sideAt(L, b.side, y0, y1)) + KEY.out - from;
    const flange = roundRect(k.a, mid - k.half, k.b, mid + k.half, 0.9), head = roundRect(y0, mid - 1.5, y1, mid + 1.5, 1.4);
    // a borda de baixo é recuada: a primeira camada costuma alargar
    const print = (await loft(M, [{ z: 0, region: offset(flange, -0.2) }, { z: 0.2, region: flange }, { z: KEY.flange, region: flange }]))
      .add(await loft(M, [{ z: KEY.flange / 2, region: head }, { z: top - 0.4, region: head }, { z: top, region: offset(head, -0.4) }]));
    const m = print.rotate([90, 0, 90]).translate([from, 0, 0]);
    out.push({ print, m: b.side < 0 ? m.mirror([1, 0, 0]) : m });
  }
  return out;
}

/** Vãos e cortes que atravessam a lateral até a tela: {axis, side, a, b}, com a e b em x ou y. */
function gaps(L, p) {
  const { ph } = L, out = [], ext = typeof ph.corner === 'number' ? ph.corner : ph.corner[0][1];
  if (p.buttons === 'slot') for (const side of [-1, 1]) {
    // botões bem próximos dividem o mesmo vão: a parede entre eles seria curta demais para aguentar
    let last = null;
    for (const b of ph.buttons.filter((x) => x.side === side).sort((x, y) => x.a - y.a)) {
      if (last && b.a - last.end < 9) last.end = Math.max(last.end, b.b);
      else out.push(last = { axis: 'x', slot: true, side, start: b.a, end: b.b });
    }
  }
  for (const g of out) { g.a = L.H - g.end - 1.5; g.b = L.H - g.start + 1.5; }
  if (p.relief) for (const side of [-1, 1]) {
    const top = p.reliefAt === 'top';
    let b = (top ? L.W : L.H) - ext - p.reliefPos, a = b - p.reliefW;
    if (top) { out.push({ axis: 'y', side: 1, a: side < 0 ? -b : a, b: side < 0 ? -a : b }); continue; }
    // os dois lados são cortados na mesma altura; só se cair em cima de um botão ele sobe, até ficar a 3 mm dele
    for (const k of ph.buttons.filter((x) => x.side === side).sort((x, y) => y.a - x.a)) {
      const room = p.buttons === 'open' || k.kind === 'open' ? 4 : 3; // a abertura é mais larga que o botão
      if (b > L.H - k.b - room && a < L.H - k.a + room) { a = L.H - k.a + room; b = a + p.reliefW; }
    }
    if (b <= L.H - ext && a > ext - L.H) out.push({ axis: 'x', side, a, b });
  }
  // parede que sobra de cada lado do vão até o vizinho: as curvas não podem comê-la
  for (const g of out) {
    const near = out.filter((o) => o !== g && o.axis === g.axis && o.side === g.side);
    g.wall = [Math.min(99, ...near.filter((o) => o.b <= g.a).map((o) => g.a - o.b)), Math.min(99, ...near.filter((o) => o.a >= g.b).map((o) => o.a - g.b))];
  }
  return out;
}

/**
 * Abertura da tela com a trava mais forte nas quinas: a borda cresce aos poucos, do meio dos lados até o canto,
 * sobe em 45° (imprime sem suportes) e termina com o topo arredondado.
 */
function cornerHold(M, L, p, floor, H) {
  const { corner } = L.ph, r = typeof corner === 'number' ? corner : corner[0][1], c = Math.max(10, r), { x1: W, y1: T } = bbox(L.cavity);
  const slope = p.lip + p.gap, rim = Math.min(p.midLip, p.lip) + p.gap, nose = Math.min(0.6, H - floor - slope);
  // canto fechado demais para seguir a normal: os pontos vão em direção ao centro
  const dir = r > slope + 1 ? (x, y, n) => [-n[0], -n[1]] : (x, y) => [-x / W, -y / T];
  return column(M, L.cavity, dir, (x, y) => {
    const k = Math.min(1, Math.max(0, (c + 8 - Math.max(T - Math.abs(y), W - Math.abs(x))) / 14));
    const s = Math.max(0.02, rim + (slope - rim) * k * k * (3 - 2 * k)), q = Math.min(nose, s);
    const top = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [H - q + q * Math.sin(a), s - q + q * Math.cos(a)]; });
    return [[floor - 0.5, 0], [floor, 0], [floor + s, s], ...top, [H + 1, s - q]];
  });
}

/** Celular simples, só para a visualização. */
async function phoneGhost(M, L, p) {
  const { ph } = L, e = Math.min(ph.edge, 1.5), b = p.backT, body = offset(L.outline, -0.03);
  const parts = [await loft(M, [[b + 0.03, e], [b + e * 0.3, e * 0.35], [b + e, 0], [b + ph.t - 0.5, 0], [b + ph.t, 0.5]].map(([z, i]) => ({ z, region: offset(body, -i) })))];
  const isl = isEmpty(L.cams.island) ? 0 : ph.bump * 0.5;
  if (isl) parts.push(extrude(M, L.cams.island, b - isl, b + 1));
  const lenses = sum(M, ph.cams.map(([, , d], i) => extrude(M, L.cams.holes[i], b - (d > 11 ? ph.bump : isl + 0.1), b + 1)));
  return { body: less(sum(M, parts), lenses), lenses };
}

const sum = (M, list) => { const l = list.filter(Boolean); return l.length ? M.Manifold.union(l) : null; };
const less = (m, c) => (c && m ? m.subtract(c) : m);
/** Só o maior pedaço: tira lascas que um recorte pode soltar. */
const solidOnly = (m) => m.decompose().reduce((a, b) => (b.volume() > a.volume() ? b : a));

/** Monta a capa. `bare`: só as malhas em (x, y, d), para conferir o encaixe nos testes. */
export async function buildCase(p, { bare = false } = {}) {
  p = tuned(p);
  const M = await getManifold(), L = layout(p), { ph, cavity, holes } = L;
  const swap = isSwap(p), test = p.make === 'test', B = p.backT, floor = B + ph.t + PLAY;
  const slope = p.lip + p.gap, H = floor + Math.max(p.lipH, slope + 0.4);
  if (area(L.room) < 1 && !test) throw new Error(t('Medidas pequenas demais para esta capa.'));

  // a borda de dentro segue o arredondamento do aparelho e, na tela, entra em 45° para imprimir sem suportes
  const er = Math.min(ph.edge, B, 1.5) * 0.8, base = offset(cavity, -er);
  const inside = await loft(M, [
    ...[0, 0.12, 0.35, 0.65].map((k) => ({ z: B + er * k, region: offset(cavity, -er * (1 - Math.sqrt(1 - (1 - k) ** 2))) })),
    { z: B + er, region: cavity }, { z: floor, region: cavity },
    ...(p.hold === 'corners' && !test ? [] : [{ z: floor + slope, region: offset(cavity, -slope) }, { z: H + 1, region: offset(cavity, -slope) }]),
  ]);
  const space = p.hold === 'corners' && !test ? inside.add(cornerHold(M, L, p, floor, H)) : inside;
  if (test) return testPiece(M, L, p);

  const raised = isEmpty(L.guard) ? 0 : p.guardH;
  // furo da câmera, com a boca levemente chanfrada quando a lente não chega até ela
  const chamfer = B - ph.bump + raised > 0.3 ? 0.25 : 0;
  const lens = isEmpty(holes) ? null : chamfer
    ? await loft(M, [{ z: -raised - 1, region: offset(holes, chamfer) }, { z: -raised, region: offset(holes, chamfer) }, { z: -raised + chamfer, region: holes }, { z: B + 2, region: holes }])
    : extrude(M, holes, -raised - 1, B + 2);

  const text = await label(p, L), art = isChain(p) ? [] : drawing(p, L, text), cutArt = p.patMode === 'cut';
  const outer = await shell(M, L, p, H), { cut, add } = sides(M, L, p, H);
  const keys = sum(M, add);
  let frame = (keys ? outer.add(keys) : outer).subtract(space);
  frame = less(frame, sum(M, cut));

  /* o fundo: da própria capa, de outra cor ou uma peça à parte */
  const colorBack = !swap && p.backColor, step = Math.max(SWAP.min, B / 2);
  let back;
  if (swap) {
    const seat = offset(base, -p.swapGap), open = union(L.step, holes);
    // o apoio perde as pontas finas em volta da câmera
    const hollow = intersection(union(open, closing(open, 0.7)), base);
    frame = less(frame, sum(M, [extrude(M, base, step, B + 0.5), extrude(M, hollow, -1, step + 0.01)]));
    const flange = largest(opening(difference(seat, holes), 0.5));
    back = sum(M, [extrude(M, L.plate, 0, step + 0.01), extrude(M, flange, step, B)]);
  } else if (colorBack) {
    // só a parte maior: um canto isolado pela câmera fica com a capa
    const panel = largest(opening(difference(intersection(offset(L.outer, -L.edge - 0.2), offset(L.outline, -1)), holes), 0.4));
    back = extrude(M, panel, 0, B);
    frame = frame.subtract(back);
  }
  const host = back ? 'back' : 'frame', solids = { frame, back };

  /* detalhes no fundo: cada um tira o lugar dele e, se tiver cor própria, vira uma peça */
  const marks = [], deepest = Math.max(0.2, B - 0.4);
  const mark = (name, colorKey, region, mode, depth) => {
    if (isEmpty(region)) return;
    if (mode === 'cut') { solids[host] = less(solids[host], extrude(M, region, -1, B + 1)); return; }
    const d = Math.min(depth, deepest);
    if (mode === 'raised') { marks.push({ name, colorKey, m: extrude(M, region, -depth, 0.02).subtract(extrude(M, region, 0, 1)) }); return; }
    solids[host] = less(solids[host], extrude(M, region, -1, d));
    if (mode === 'color') marks.push({ name, colorKey, m: extrude(M, region, 0, d) });
  };
  mark('Padrão', 'colorPattern', art, cutArt ? 'cut' : p.patMode, p.patDepth);
  mark('Texto', 'colorText', text, p.textMode, p.textDepth);
  mark('Logo', 'colorLogo', L.logo, p.logo === 'hole' ? 'cut' : p.logo, p.logoDepth);
  if (!isEmpty(L.magnet)) {
    // sobra uma pele de pelo menos 0,4 mm atrás do anel, fora o que o desenho já tira
    const taken = Math.max(p.pattern !== 'none' && ['color', 'engraved'].includes(p.patMode) ? p.patDepth : 0, text.length && ['color', 'engraved'].includes(p.textMode) ? p.textDepth : 0, ['color', 'engraved'].includes(p.logo) && canLogo(p) ? p.logoDepth : 0);
    const deep = Math.min(p.magDepth, B - Math.min(taken, deepest) - 0.4);
    if (deep > 0.15) solids[host] = solids[host].subtract(extrude(M, L.magnet, B - deep, B + 0.01));
  }
  if (!isEmpty(L.guard)) {
    // perto da borda arredondada o fundo já curvou: o anel desce até encontrar a capa
    const over = !swap && area(difference(L.guard, L.face)) > 0.05, low = raised ? Math.min(over ? Math.max(COLOR, L.edge) : COLOR, B + 1) : COLOR;
    let ring = extrude(M, L.guard, raised ? -Math.max(0, raised - 0.5) : 0, low);
    if (raised) {
      const lip = Math.min(0.5, raised), top = await loft(M, [{ z: -raised, region: offset(L.guard, -Math.min(lip, p.guardW * 0.3)) }, { z: -raised + lip, region: L.guard }, { z: 0.01, region: L.guard }]);
      ring = top ? ring.add(top) : ring;
    } else ring = ring.intersect(outer);
    ring = less(less(ring, swap ? null : space), lens);
    for (const k of ['frame', 'back']) if (solids[k] && (k === host || !swap)) solids[k] = solids[k].subtract(ring);
    marks.push({ name: 'Protetor de câmera', colorKey: 'colorGuard', m: ring });
  }
  let stand = null;
  if (L.stand) {
    stand = kickstand(M, L.stand, B);
    solids[host] = solids[host].subtract(stand.cut);
  }
  if (L.bare) {
    // fora das garras, só o fundo
    const zone = sum(M, [extrude(M, L.bare.shape, -20, B), extrude(M, intersection(L.bare.shape, L.bare.grips), -20, H + 5)]);
    for (const k of ['frame', 'back']) if (solids[k]) solids[k] = solids[k].intersect(zone);
  }
  for (const k of ['frame', 'back']) if (solids[k]) solids[k] = solidOnly(less(solids[k], lens));
  let links = 0;
  if (isChain(p)) {
    // os elos da borda ficam presos no fundo; os outros, só uns nos outros
    const net = tidy(opening(isEmpty(text) ? L.room : difference(L.room, offset(closing(text, 2), 1.6)), 0.6));
    const mail = chainMail(M, p, net, difference(intersection(offset(net, 1), offset(L.face, -0.5)), union(holes, L.guard)), B);
    // um elo cortado pela borda só fica se o pedaço estiver preso no fundo (ou na base do texto)
    const base = solids[host].subtract(extrude(M, net, -1, B + 1)), kept = sum(M, [base, mail.fixed]).decompose().filter((m) => m.intersect(base).volume() > 0.01);
    solids[host] = sum(M, [...kept, ...mail.free]);
    links = kept.length + mail.free.length - 1;
  }
  if (stand) stand.parts.forEach((m, i) => marks.push({ name: 'Suporte', colorKey: 'colorStand', m, shown: p.standOpen ? stand.open[i] : m }));

  const buttons = looseKeys(p) && !(swap && p.swapPart === 'back') ? await looseButtons(M, L, p) : [];
  if (bare) return { ...solids, marks: [...marks, ...buttons], ghost: Object.values(await phoneGhost(M, L, p)).filter(Boolean).reduce((a, b) => a.add(b)), H };
  const main = { name: swap ? 'Moldura' : 'Capa', colorKey: 'colorFrame', m: solids.frame };
  const own = marks.filter((x) => x.m && !x.m.isEmpty() && x.m.volume() > 0.01);
  const pieces = swap ? [
    ...(p.swapPart !== 'back' ? [{ object: 'frame', objectName: t('Moldura'), solids: [main] }] : []),
    // o degrau do fundo é a parte larga: ele imprime com a face de dentro na mesa
    ...(p.swapPart !== 'frame' ? [{ object: 'back', objectName: t('Fundo'), up: true, solids: [{ name: 'Fundo', colorKey: 'colorBack', m: solids.back }, ...own] }] : []),
  ] : [{ object: 'case', objectName: t('Capa'), solids: [main, ...(back ? [{ name: 'Fundo', colorKey: 'colorBack', m: solids.back }] : []), ...own] }];
  // botões soltos: na mesa, cada um é uma peça; na tela, aparecem no lugar
  const look = { name: 'Botões', colorKey: 'colorKeys' };
  if (buttons.length) pieces[0].mounted = buttons.map(({ m }) => ({ ...look, m }));
  pieces.push(...buttons.map(({ print }, i) => ({ object: `key${i + 1}`, objectName: `${t('Botão')} ${i + 1}`, plateOnly: true, solids: [{ ...look, m: print }] })));
  // elos e suporte saem soltos, mas já montados
  const loose = swap && p.swapPart === 'frame' ? 0 : links + (stand ? 2 : 0);
  return finish(p, pieces, p.showPhone && !(swap && p.swapPart === 'back') ? await phoneGhost(M, L, p) : null, loose);
}

/** Molde fino para conferir tamanho, cantos, câmeras e botões gastando pouco. */
function testPiece(M, L, p) {
  const { ph, cavity, holes } = L, { back, wall, ring } = TEST, ringOut = offset(cavity, TEST_WALL);
  const pads = isEmpty(holes) ? [] : intersection(offset(closing(holes, 4), 3), ringOut);
  const plate = difference(union(difference(ringOut, offset(cavity, -ring)), pads), holes);
  let m = sum(M, [extrude(M, plate, 0, back), extrude(M, difference(ringOut, cavity), 0, back + wall)]);
  // vãos na parede onde ficam os botões e o conector
  const x = L.W + 6, gaps = [...ph.buttons.map((b) => (b.side < 0 ? rect(-x, L.H - b.b, -L.W + 0.5, L.H - b.a) : rect(L.W - 0.5, L.H - b.b, x, L.H - b.a))), rect(-USB.w / 2, -L.H - 6, USB.w / 2, -L.H + 0.5)];
  m = solidOnly(m.subtract(extrude(M, union(...gaps), back, back + wall + 1)));
  return finish(p, [{ object: 'test', objectName: t('Teste de encaixe'), solids: [{ name: 'Teste', colorKey: 'colorFrame', m }] }], null);
}

/** Põe as peças na mesa (`parts`) e prepara a vista com o fundo para cima (`display`). */
function finish(p, pieces, ghost, loose = 0) {
  const lay = (print) => {
    const shown = pieces.filter((x) => print || !x.plateOnly), laid = shown.map(({ solids: own, up, mounted = [] }) => {
      const solids = print ? own : [...own, ...mounted];
      const list = !print && ghost && solids[0].colorKey === 'colorFrame' ? [...solids, { name: 'Celular', ghost: true, color: '#aab3c2', m: ghost.body }, ...(ghost.lenses ? [{ name: 'Celular', ghost: true, color: '#20242c', m: ghost.lenses }] : [])] : solids;
      // x espelhado: fundo na mesa; d espelhado: fundo para cima
      const ms = list.map((s) => ((!print && s.shown) || s.m).mirror(print && !up ? [1, 0, 0] : [0, 0, 1])), bs = ms.map((m) => m.boundingBox());
      const lo = [0, 1, 2].map((k) => Math.min(...bs.map((b) => b.min[k]))), hi = [0, 1].map((k) => Math.max(...bs.map((b) => b.max[k])));
      return { list, ms, z: -lo[2], box: { x0: lo[0], y0: lo[1], x1: hi[0], y1: hi[1] } };
    });
    const spots = arrange(laid.map((l) => l.box), { gap: 6, maxW: 240 });
    return shown.flatMap(({ object, objectName }, i) => laid[i].list.map((s, k) => ({
      name: s.name, colorKey: s.colorKey, color: s.color || p[s.colorKey], smooth: 0.86, ...(s.ghost && { ghost: true }), ...(pieces.length > 1 && { object, objectName }),
      geometry: toGeometry(laid[i].ms[k].translate([...spots[i], laid[i].z])),
    })));
  };
  return { parts: lay(true), display: lay(false), pieces: pieces.length + loose };
}
