// Clickers: base com encaixe para switch de teclado (padrão MX) e tampas que se prendem na haste dele.
// Cada modelo só descreve contornos (base, tampas e desenhos); aqui eles viram sólidos, na posição montada (para ver)
// e espalhados na mesa (para imprimir). As tampas são impressas com a face para baixo, sem suportes.
import {
  union, difference, intersection, offset, opening, circle, rect, roundRect, bbox, components, area, strokes, isEmpty, SCALE,
} from './geom2d.js';
import { getManifold, layeredManifold, toGeometry, merge } from './mesh.js';
import { addLoop, holeFields, holeCutters, loopFromParams } from './features.js';
import { arrange } from './plate.js';
import { t } from '../i18n.js';

/** Medidas do switch MX, em mm (alturas a partir da face de cima da placa onde ele encaixa). */
const MX = {
  hole: 14, plate: 1.5, // recorte e espessura em que as travas do switch prendem
  below: 8.3, // corpo (5) + pinos (3,3) abaixo da face da placa
  housing: 15.6, above: 6.6, stem: 10.2, // corpo acima da placa e ponta da haste solta
  travel: 4, cross: 4.05, arm: 1.2,
};
const FLOOR = 1.2; // fundo da base
const BASE_H = FLOOR + MX.below + 0.3; // altura da base: a face de cima é a placa do switch
const LIFT = MX.travel + 0.6; // vão entre a base e a tampa solta (sobra 0,6 mm com ela apertada)
const ROOF = MX.stem + 1 - LIFT; // altura interna da tampa: apertada, passa 0,6 mm acima do corpo do switch
const POCKET = MX.housing + 1; // espaço para o corpo do switch dentro da tampa
const POST = 5.5; // diâmetro do pino que recebe a haste
const SOCKET = [MX.stem - 3.8 - LIFT, MX.stem + 0.2 - LIFT]; // início e fim do encaixe da haste

export const KEY = 18.2; // menor tampa quadrada: o espaço do switch + 0,8 mm de parede
export const PITCH = 19.05; // distância entre teclas vizinhas

const square = ([x, y], s, r = 0) => roundRect(x - s / 2, y - s / 2, x + s / 2, y + s / 2, r);

/** Junta partes soltas à maior delas com barras, para a peça sair inteira. */
export function connect(region, width = 5) {
  let [main, ...rest] = components(region).sort((a, b) => area(b) - area(a));
  if (!rest.length) return region;
  const xy = (p) => [p.X / SCALE, p.Y / SCALE];
  while (rest.length) {
    let best = { d: Infinity };
    for (const part of rest) for (const q of part[0]) for (const path of main) for (const m of path) {
      const d = (q.X - m.X) ** 2 + (q.Y - m.Y) ** 2;
      if (d < best.d) best = { d, part, line: [xy(m), xy(q)] };
    }
    main = union(main, best.part, strokes([best.line], width));
    rest = rest.filter((x) => x !== best.part);
  }
  return main;
}

/** Contorno de tampa que cobre os switches, numa peça só. */
export const coverSwitches = (region, switches, size = KEY + 0.8) => connect(union(region, ...switches.map((s) => square(s, size, 3))));

/* ---------- sólidos ---------- */
async function baseSolid(region, switches, loop, p) {
  const cavity = union(...switches.map((s) => square(s, MX.hole + 1)));
  const slot = union(...switches.map((s) => square(s, MX.hole + p.plateGap)));
  const body = difference(region, loop.bore);
  let m = await layeredManifold([
    { region: body, z0: 0, z1: FLOOR },
    { region: difference(body, cavity), z0: FLOOR, z1: BASE_H - MX.plate },
    { region: difference(body, slot), z0: BASE_H - MX.plate, z1: BASE_H },
    // a argola é mais baixa que a base
    ...(p.hole ? [{ region: difference(loop.base, cavity), z0: 0, z1: p.ringT }] : []),
  ]);
  const cutter = p.hole && await holeCutters(await getManifold(), loop.cut, 0, p.ringT);
  if (cutter) m = m.subtract(cutter);
  return m;
}

/**
 * Tampa e desenhos dela, com z = 0 na borda de baixo.
 * @returns {{cap: Manifold, art: [{...desenho, m: Manifold, count: partes soltas}]}}
 */
async function capSolid(cap, p) {
  const { outline, switches } = cap;
  const top = ROOF + p.capT + (cap.raise || 0);
  const bevel = Math.min(cap.bevel || 0, p.capT + 0.4);
  const depth = Math.min(p.artDepth, p.capT - 0.6);
  const inner = union(offset(outline, -1.6), ...switches.map((s) => square(s, POCKET, 1)));
  const post = union(...switches.map(([x, y]) => circle(x, y, POST / 2)));
  const L = (MX.cross + p.stemGap) / 2, A = (MX.arm + p.stemGap) / 2;
  const cross = union(...switches.flatMap(([x, y]) => [rect(x - L, y - A, x + L, y + A), rect(x - A, y - L, x + A, y + L)]));
  /** Contorno na altura z, com a borda de cima chanfrada a 45°. */
  const at = (z) => (z > top - bevel ? offset(outline, -(z - top + bevel)) : outline);

  // desenhos: um por cor, sem sobreposição (o último fica por cima)
  let taken = [];
  const art = [];
  for (const a of [...cap.art].reverse()) {
    const inside = intersection(a.region, a.bleed ? outline : offset(outline, -bevel - 0.5));
    const region = opening(difference(inside, taken), 0.05);
    if (isEmpty(region)) continue;
    taken = union(taken, region);
    art.unshift({ ...a, region });
  }

  const cuts = new Set([0, SOCKET[0], SOCKET[1], ROOF, top - depth, top]);
  for (let z = top - bevel; z < top - 0.01; z += 0.2) cuts.add(z);
  const zs = [...cuts].sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 1e-3);
  const slabs = zs.slice(1).map((z1, i) => ({ z0: zs[i], z1, region: at((zs[i] + z1) / 2) }));
  const cavity = (z) => (z > ROOF ? [] : z < SOCKET[0] ? inner : z < SOCKET[1] ? difference(inner, difference(post, cross)) : difference(inner, post));
  const layers = slabs.map((s) => {
    const z = (s.z0 + s.z1) / 2;
    return { ...s, region: difference(s.region, z > top - depth ? taken : cavity(z)) };
  });

  const out = [];
  if (p.artMode !== 'engraved') for (const a of art) {
    const insert = p.artMode === 'insert';
    const region = insert ? opening(offset(a.region, -p.artGap), 0.15) : a.region;
    const m = await layeredManifold(insert ? [{ region, z0: top - depth, z1: top + p.artRaise }]
      : slabs.filter((s) => s.z1 > top - depth + 1e-3).map((s) => ({ ...s, region: intersection(region, s.region) })));
    if (m) out.push({ ...a, m, count: components(region).length });
  }
  return { cap: await layeredManifold(layers), art: out };
}

/** Desenho simples do switch, só para a visualização. */
function switchGhost(M, [x, y]) {
  const box = (s, h, z, k = 1) => M.Manifold.extrude(M.CrossSection.square([s, s], true), h, 0, 0, [k, k]).translate([x, y, z]);
  const arm = (a, b) => M.Manifold.cube([a, b, 3.6], true).translate([x, y, BASE_H + MX.above + 1.8]);
  return M.Manifold.union([
    box(MX.hole - 0.2, 5, BASE_H - 5), box(MX.housing, 1, BASE_H), box(MX.housing - 1, MX.above - 1, BASE_H + 1, 0.78), arm(4, 1.1), arm(1.1, 4),
  ]);
}

/**
 * Monta o clicker.
 * @param o {
 *   base: contorno da base,
 *   caps: [{outline, switches: [[x, y]], name, label?: nome do objeto no arquivo, colorKey, bevel?, raise?: mm a mais de altura,
 *           art: [{name, colorKey, region, bleed?: vai até a borda}]}],
 * }
 */
export async function buildClicker(p, { base, caps }) {
  const M = await getManifold();
  const switches = caps.flatMap((c) => c.switches);
  const region = connect(union(base, ...switches.map((s) => square(s, MX.hole + 1 + 3.6, 1))));
  const loop = addLoop(region, loopFromParams(p));
  const pieces = [{ object: 'base', objectName: t('Base'), solids: [{ name: 'Base', colorKey: 'colorBase', m: await baseSolid(region, switches, loop, p) }], up: 0 }];
  let count = 1;
  for (const [i, c] of caps.entries()) {
    const { cap, art } = await capSolid(c, p);
    const label = c.label || t(c.name), body = { name: c.name, colorKey: c.colorKey, m: cap };
    const insert = p.artMode === 'insert';
    pieces.push({ object: `cap${i}`, objectName: label, flip: true, up: BASE_H + LIFT, solids: insert ? [body] : [body, ...art] });
    // encaixadas: uma peça por cor, impressa em pé
    if (insert) for (const a of art) pieces.push({ object: `cap${i}-${a.colorKey}`, objectName: `${label} · ${t(a.name)}`, up: BASE_H + LIFT, solids: [a] });
    count += 1 + (insert ? art.reduce((s, a) => s + a.count, 0) : 0);
  }

  // na mesa: cada peça apoiada em z = 0, com a tampa virada
  const laid = pieces.map(({ solids, flip }) => {
    const ms = solids.map((s) => (flip ? s.m.rotate([180, 0, 0]) : s.m)), bs = ms.map((m) => m.boundingBox());
    const lo = [0, 1, 2].map((k) => Math.min(...bs.map((b) => b.min[k]))), hi = [0, 1].map((k) => Math.max(...bs.map((b) => b.max[k])));
    return { ms, z: -lo[2], box: { x0: lo[0], y0: lo[1], x1: hi[0], y1: hi[1] } };
  });
  const spots = arrange(laid.map((l) => l.box), { gap: 5, maxW: 170 });
  const style = (s) => ({ name: s.name, colorKey: s.colorKey, color: p[s.colorKey] });
  const parts = pieces.flatMap(({ object, objectName, solids }, i) => solids.map((s, k) => ({
    ...style(s), object, objectName, geometry: toGeometry(laid[i].ms[k].translate([...spots[i], laid[i].z])),
  })));

  // montado: uma malha por nome, mais os switches (que não são exportados)
  const groups = new Map();
  for (const { solids, up } of pieces) for (const s of solids) {
    if (!groups.has(s.name)) groups.set(s.name, { ...style(s), list: [] });
    groups.get(s.name).list.push(toGeometry(s.m.translate([0, 0, up])));
  }
  const assembled = [...groups.values()].map(({ list, ...s }) => ({ ...s, geometry: merge(list) }));
  assembled.splice(1, 0, { name: 'Switch', color: '#5b6472', geometry: toGeometry(M.Manifold.union(switches.map((s) => switchGhost(M, s)))) });
  return { parts, pieces: count, ...(p.view === 'parts' ? {} : { display: assembled, assembly: true }) };
}

/* ---------- campos comuns ---------- */
export const ART_MODES = [
  { value: 'flush', label: 'Nivelado (multicor)' },
  { value: 'engraved', label: 'Gravado' },
  { value: 'insert', label: 'Peça encaixada' },
];

export const artFields = () => [
  { key: 'artMode', label: 'Estilo', type: 'segmented', options: ART_MODES, default: 'flush' },
  { key: 'artDepth', label: 'Profundidade do desenho', type: 'range', min: 0.2, max: 2, step: 0.1, unit: 'mm', default: 0.8 },
  { key: 'artRaise', label: 'Altura do relevo', type: 'range', min: 0, max: 4, step: 0.1, unit: 'mm', default: 0.8, show: (p) => p.artMode === 'insert' },
  { key: 'artGap', label: 'Folga do desenho encaixado', type: 'range', min: 0, max: 0.4, step: 0.01, unit: 'mm', default: 0.1, show: (p) => p.artMode === 'insert' },
];

export const switchGroup = () => ({
  title: 'Switch e montagem',
  icon: 'puzzle',
  fields: [
    { key: 'view', label: 'Mostrar', type: 'segmented', options: [{ value: 'assembled', label: 'Montado' }, { value: 'parts', label: 'Peças para imprimir' }], default: 'assembled' },
    { key: 'switchNote', type: 'note', text: 'Use um switch de teclado mecânico no padrão MX (Cherry, Gateron, Kailh, Outemu…), comprado à parte. Ele encaixa na base e a tampa entra na haste dele.' },
    { key: 'plateGap', label: 'Folga do switch na base', type: 'range', min: 0, max: 0.6, step: 0.01, unit: 'mm', default: 0.1 },
    { key: 'stemGap', label: 'Folga da haste na tampa', type: 'range', min: 0, max: 0.4, step: 0.01, unit: 'mm', default: 0.1 },
    { key: 'capT', label: 'Espessura do topo da tampa', type: 'range', min: 1.2, max: 5, step: 0.1, unit: 'mm', default: 2 },
    { key: 'fitNote', type: 'note', text: 'As folgas mudam de uma impressora para outra: imprima antes o preset "Teste de encaixe".' },
  ],
});

/** Argola da base (o furo interno não serve: ali fica o switch). */
export const ringGroup = (o = {}) => ({
  title: 'Argola',
  icon: 'circle-dot',
  fields: [
    ...holeFields({ position: 'left', mode: 'ring', diameter: 4.5, ...o }).map((f) => (
      f.key === 'hole' ? { ...f, label: 'Argola para chaveiro' } : f.key === 'holeMode' ? { ...f, options: f.options.filter((x) => x.value !== 'inner') } : f)),
    { key: 'ringT', label: 'Espessura da argola', type: 'range', min: 1.5, max: 8, step: 0.1, unit: 'mm', default: 3.5, show: (p) => p.hole },
  ],
});
