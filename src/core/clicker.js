// Clickers: base com encaixe para switch de teclado (padrão MX) e tampas que se prendem na haste dele.
// Cada modelo só descreve contornos (base, tampas e desenhos); aqui eles viram sólidos, já espalhados na mesa para imprimir. Dois tipos: embutido (a base sobe em volta e a tampa entra nela, escondendo o
// switch) e saltado (a tampa fica toda acima da base).
import {
  union, difference, intersection, offset, opening, closing, circle, rect, roundRect, translate, components, area, strokes, isEmpty, fillHoles, SCALE,
} from './geom2d.js';
import { getManifold, layeredManifold, extrude, toGeometry, scoped } from './mesh.js';
import { loft, texturedBlock, texturedRing, wallOutline, WALL_OPTIONS } from './skin.js';
import { addLoop, holeFields, holeCutters, loopFromParams } from './features.js';
import { arrange } from './plate.js';
import { t } from '../i18n.js';

/** Medidas do switch MX, em mm (alturas a partir da face de cima da placa onde ele encaixa). */
const MX = {
  hole: 14, plate: 1.4, // recorte e espessura em que as travas do switch prendem (1,5 ± 0,1)
  below: 8.3, // corpo (5) + pinos (3,3) abaixo da face da placa
  housing: 15.6, above: 6.6, stem: 10.2, // corpo acima da placa e ponta da haste solta
  travel: 4, cross: 4.05, arm: 1.2,
};
const LOCK = { width: 6, height: 3 }; // rasgo de cada lado, logo abaixo da borda, onde a trava do switch abre
const FLOOR = 1.2; // fundo da base
const BASE_H = FLOOR + MX.below + 0.3; // altura da placa do switch (no tipo saltado, o topo da base)
const LIFT = MX.travel + 0.6; // vão entre a base e a tampa solta (sobra 0,6 mm com ela apertada)
const ROOF = MX.stem + 1 - LIFT; // altura interna da tampa: apertada, passa 0,6 mm acima do corpo do switch
// espaço para o corpo do switch dentro da tampa (lado do quadrado): ele é mais estreito em cima, e a tampa também pode ser
const POCKET = [{ z: 0, s: MX.housing + 1 }, { z: 0.5, s: MX.housing + 1 }, { z: ROOF, s: 13 }];
const WALL = 0.85; // parede mínima em volta desse espaço
const POST = 5.5; // diâmetro do pino que recebe a haste
const SOCKET = [MX.stem - 3.8 - LIFT, MX.stem + 0.2 - LIFT]; // início e fim do encaixe da haste

export const KEY = 18.2; // menor tampa quadrada: o espaço do switch + 0,8 mm de parede
export const PITCH = 19.05; // distância entre teclas vizinhas num teclado comum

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

/** Recuo da borda de cima arredondada com raio r num bloco de altura H (embaixo ele é reto, para firmar na mesa). */
const rounded = (r, H) => (z) => { const d = Math.max(0, r - (H - z)); return r - Math.sqrt(Math.max(0, r * r - d * d)); };

/* ---------- sólidos ---------- */
export const recessed = (p) => p.fit === 'recessed';
/** Folga entre a tampa e a parede da base: a parede começa depois dela. */
export const wallPad = (p) => (recessed(p) ? p.wellGap : 0);

async function baseSolid(M, region, caps, switches, loop, p) {
  const H = recessed(p) ? BASE_H + LIFT + p.sink : BASE_H;
  // em cima, a borda justa que segura o switch; embaixo dela, um vão um pouco mais largo com um rasgo em cada um dos 4 lados
  const slot = union(...switches.map((s) => square(s, MX.hole + p.plateGap)));
  const cavity = offset(slot, 0.2), w = LOCK.width / 2, reach = (MX.hole + p.plateGap) / 2 + p.lock;
  const locks = union(cavity, ...switches.flatMap(([x, y]) => [rect(x - reach, y - w, x + reach, y + w), rect(x - w, y - reach, x + w, y + reach)]));
  // paredes finas demais entre dois vãos somem, e eles viram um só
  const well = recessed(p) ? closing(wells(caps, p), 0.4) : [];
  const edge = edgeOf(p), inset = rounded(edge, H);
  let m = null;
  const skin = { type: p.wall, depth: p.wallDepth, size: p.wallSize };
  if (reliefOf(p)) m = texturedBlock(M, region, H, { ...skin, inset, edge });
  if (!m) {
    const n = edge > 0.05 ? 6 : 0, zs = [0, H];
    for (let i = 1; i <= n; i++) { const z = edge * (1 - Math.cos((i / n) * Math.PI / 2)); zs.push(H - z); }
    m = await loft(M, zs.sort((a, b) => a - b).map((z) => ({ z, region: offset(region, -inset(z)) })));
  }
  if (p.hole) {
    // só a argola, mais baixa que a base; o fundo dela também é reto (o arredondamento de baixo cairia sob a mesa)
    const h = Math.min(p.ringT, H), cut = loop.cut && { ...loop.cut, fillet: Math.min(loop.cut.fillet, h * 0.6) };
    let ring = null;
    if (reliefOf(p)) {
      const lip = cut?.outer ? cut.fillet : 0, back = rounded(lip, h);
      ring = texturedRing(M, region, loop.base, h, { ...skin, inset: (z) => Math.max(back(z), inset(z)), edge: lip });
      if (cut) cut.outer = null; // a malha já vem com a borda arredondada
    }
    if (!ring) {
      const out = components(difference(loop.base, region)).filter((c) => area(c) > 0.5);
      ring = extrude(M, intersection(loop.base, offset(union(...out), 1.5 + edge)), 0, h);
    }
    // o furo é feito só na argola: a parede continua inteira atrás dela
    if (ring) {
      ring = ring.subtract(extrude(M, loop.bore, -1, h + 1));
      const cutter = await holeCutters(M, cut, -h - 5, h);
      m = m.add(cutter ? ring.subtract(cutter) : ring);
    }
    // argola movida para cima da base: aí o furo precisa atravessá-la
    if (area(intersection(loop.bore, region)) > 0.05) m = m.subtract(extrude(M, loop.bore, -1, H + 1));
  }
  const holes = await layeredManifold([
    { region: cavity, z0: FLOOR, z1: BASE_H - MX.plate - LOCK.height }, { region: locks, z0: BASE_H - MX.plate - LOCK.height, z1: BASE_H - MX.plate }, { region: slot, z0: BASE_H - MX.plate, z1: BASE_H + (isEmpty(well) ? 1 : 0) },
    { region: well, z0: BASE_H, z1: H + 1 },
  ]);
  // lascas que a ligação da argola pode deixar
  return m.subtract(holes).decompose().reduce((a, b) => (b.volume() > a.volume() ? b : a));
}
/** Raio da borda de cima da base. */
const edgeOf = (p) => Math.min(p.baseEdge, recessed(p) ? 1.6 : 3);
/** Quanto a textura avança para fora da parede. */
const reliefOf = (p) => (p.wall === 'none' ? 0 : p.wallDepth);
const wells = (caps, p) => union(...caps.map((c) => offset(at(c, c.outline), p.wellGap)));
/** Região de uma tampa na posição dela. */
const at = (c, region) => (c.at ? translate(region, ...c.at) : region);

/** Tampa sem desenhos, com z = 0 na borda de baixo: afunila até o topo e tem a borda de cima arredondada. */
async function capBody(M, { outline, switches, raise = 0, taper = 0, bevel = 0 }, p) {
  const top = ROOF + p.capT + raise, round = Math.min(bevel, p.capT + 0.2);
  // afunila só até onde o switch ainda cabe dentro
  const last = POCKET.at(-1), need = union(...switches.map((s) => square(s, last.s + WALL * 2, 1)));
  let lean = taper;
  while (lean > 0 && area(difference(need, offset(outline, (-lean * last.z) / top))) > 0.01) lean = Math.max(0, lean - 0.1);
  const side = (z) => (lean * z) / top, sections = [{ z: 0, region: outline }];
  const n = round > 0.05 ? 8 : 0;
  for (let i = 0; i <= n; i++) {
    const a = n ? (i / n) * (Math.PI / 2) : 0, z = top - (n ? round * (1 - Math.sin(a)) : 0);
    sections.push({ z, region: offset(outline, -(side(z) + (n ? round * (1 - Math.cos(a)) : 0))) });
  }
  const outer = await loft(M, sections);
  const inner = await loft(M, [0, ROOF].map((z) => ({ z, region: offset(outline, -(side(z) + 1.6)) })));
  const cuts = await Promise.all(switches.map((s) => loft(M, POCKET.map(({ z, s: w }) => ({ z, region: square(s, w, 1) })))));
  const post = union(...switches.map(([x, y]) => circle(x, y, POST / 2)));
  const L = (MX.cross + p.stemGap) / 2, A = (MX.arm + p.stemGap) / 2;
  const cross = union(...switches.flatMap(([x, y]) => [rect(x - L, y - A, x + L, y + A), rect(x - A, y - L, x + A, y + L)]));
  const stem = await layeredManifold([{ region: difference(post, cross), z0: SOCKET[0], z1: SOCKET[1] }, { region: post, z0: SOCKET[1], z1: ROOF + 0.3 }]);
  const body = outer.subtract(M.Manifold.union([inner, ...cuts].filter(Boolean))).add(stem);
  return { outer, body, top, round, flat: offset(outline, -(lean + round) - 0.02) };
}

/** Desenhos da tampa: acima da face (artRaise > 0), nivelados (0) ou no fundo de um rebaixo (< 0). */
function addArt(M, { outer, body, top, round, flat }, list, p, loose) {
  const raise = Math.max(p.artRaise, -(p.capT - 0.6)), room = p.capT - 0.4 + Math.min(0, raise);
  const face = top + Math.min(0, raise), plain = p.artMode === 'plain';
  // um por cor, sem sobreposição (o último fica por cima)
  let taken = [], cap = body;
  const art = [];
  for (const a of [...list].reverse()) {
    const wide = a.bleed && raise <= 0;
    const region = opening(difference(wide ? a.region : intersection(a.region, offset(flat, -0.2)), taken), 0.05);
    if (isEmpty(region)) continue;
    taken = union(taken, region);
    // o que vai até a borda precisa cobrir também o arredondamento dela
    const low = face - Math.min(room, wide ? Math.max(p.artDepth, round + 0.2) : p.artDepth);
    if (plain) {
      const m = raise ? extrude(M, region, raise > 0 ? top - 0.3 : face, raise > 0 ? top + raise : top + 1) : null;
      if (m) cap = raise > 0 ? cap.add(m) : cap.subtract(m);
      continue;
    }
    cap = cap.subtract(extrude(M, region, low, top + 1));
    const insert = loose.includes(a.name), own = insert ? opening(offset(region, -p.artGap), 0.15) : region;
    let m = extrude(M, own, low, top + raise);
    if (m && wide) m = m.intersect(outer);
    if (m) art.unshift({ ...a, m, count: insert ? m.decompose().length : 0 });
  }
  return { cap, art };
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
 *   caps: [{outline, switches: [[x, y]], at?: [x, y] posição (o contorno e os desenhos ficam em volta da origem), name,
 *           label?: nome do objeto no arquivo, colorKey, taper?: quanto o topo recua, bevel?: raio da borda de cima, raise?: mm a mais de altura,
 *           art: [{name, colorKey, region, bleed?: vai até a borda}]}],
 * }
 * @param o {
 *   loose: nomes dos desenhos que saem como peças próprias, para encaixar na tampa (exportação "Peças separadas"),
 *   flip: imprime essas peças com a face de cima na mesa,
 *   assembled: devolve só as malhas na posição montada, com os switches (para conferir os encaixes nos testes),
 * }
 */
export const buildClicker = (...args) => scoped(() => assemble(...args));

async function assemble(p, { base, caps }, { loose = [], flip: down = false, assembled = false } = {}) {
  const M = await getManifold();
  const switches = caps.flatMap((c) => c.switches.map(([x, y]) => [x + (c.at?.[0] || 0), y + (c.at?.[1] || 0)]));
  let region = connect(fillHoles(union(base, ...switches.map((s) => square(s, MX.hole + p.plateGap + 2 * p.lock + 2.4, 1)), recessed(p) ? offset(wells(caps, p), 1.2) : [])));
  if (reliefOf(p)) region = wallOutline(region, p.wallDepth, edgeOf(p));
  const loop = addLoop(region, { ...loopFromParams(p), gap: reliefOf(p) }); // o furo da argola fica para fora do relevo da parede
  const pieces = [{ object: 'base', objectName: t('Base'), solids: [{ name: 'Base', colorKey: 'colorBase', m: await baseSolid(M, region, caps, switches, loop, p) }], up: 0 }];
  const bodies = new Map(); // teclas iguais são calculadas uma vez só
  const up = BASE_H + LIFT;
  let count = 1;
  for (const [i, c] of caps.entries()) {
    if (!bodies.has(c.outline)) bodies.set(c.outline, await capBody(M, c, p));
    const { cap, art } = addArt(M, bodies.get(c.outline), c.art, p, loose);
    const put = (m) => (c.at ? m.translate([...c.at, 0]) : m);
    const label = c.label || t(c.name), marks = art.map((a) => ({ ...a, m: put(a.m) }));
    // com relevo na própria tampa, a face de cima não apoia na mesa: ela vai em pé
    const flip = !(p.artRaise > 0 && c.art.some((a) => !loose.includes(a.name) && !isEmpty(a.region)));
    pieces.push({ object: `cap${i}`, objectName: label, flip, up, solids: [{ name: c.name, colorKey: c.colorKey, m: put(cap) }, ...marks.filter((a) => !a.count)] });
    for (const a of marks) if (a.count) pieces.push({ object: `cap${i}-${a.colorKey}`, objectName: `${label} · ${t(a.name)}`, flip: down, up, solids: [a] });
    count += 1 + marks.reduce((s, a) => s + a.count, 0);
  }
  const style = (s) => ({ name: s.name, colorKey: s.colorKey, color: p[s.colorKey], smooth: s.name === 'Base' && p.wall !== 'none' ? 0.45 : 0.82 });
  if (assembled) {
    return [...pieces.flatMap(({ solids, up: z }) => solids.map((s) => ({ ...style(s), geometry: toGeometry(s.m.translate([0, 0, z])) }))),
      { name: 'Switch', geometry: toGeometry(M.Manifold.union(switches.map((s) => switchGhost(M, s)))) }];
  }

  /** Peças lado a lado, cada uma apoiada em z = 0. turn: as de topo liso viram de cabeça para baixo (posição de impressão). */
  const lay = (turn) => {
    const laid = pieces.map(({ solids, flip }) => {
      const ms = solids.map((s) => (turn && flip ? s.m.rotate([180, 0, 0]) : s.m)), bs = ms.map((m) => m.boundingBox());
      const lo = [0, 1, 2].map((k) => Math.min(...bs.map((b) => b.min[k]))), hi = [0, 1].map((k) => Math.max(...bs.map((b) => b.max[k])));
      return { ms, z: -lo[2], box: { x0: lo[0], y0: lo[1], x1: hi[0], y1: hi[1] } };
    });
    const spots = arrange(laid.map((l) => l.box), { gap: 5, maxW: 170 });
    return pieces.flatMap(({ object, objectName, solids }, i) => solids.map((s, k) => ({
      ...style(s), object, objectName, geometry: toGeometry(laid[i].ms[k].translate([...spots[i], laid[i].z])),
    })));
  };
  const colors = p.artMode === 'plain' ? [] : [...new Set(pieces.flatMap((x) => x.solids.slice(1).map((s) => s.name)))];
  return {
    parts: lay(true),
    pieces: count,
    // na tela, todas com a face para cima, para o desenho aparecer
    ...(pieces.some((x) => x.flip) ? { display: lay(false) } : {}),
    // cores que podem sair soltas, e as peças com elas fora da tampa
    loose: colors,
    separate: ({ clearance, depth, flip, keep = [] }) => buildClicker({ ...p, artGap: clearance, artDepth: Math.max(0.4, depth) }, { base, caps }, { loose: colors.filter((n) => !keep.includes(n)), flip }),
    assembled: () => buildClicker(p, { base, caps }, { assembled: true }),
  };
}

/* ---------- campos comuns ---------- */
export const ART_MODES = [
  { value: 'color', label: 'Multicor' },
  { value: 'plain', label: 'Cor da tampa' },
];

export const artFields = () => [
  { key: 'artRaise', label: 'Altura do relevo (negativo = gravado)', type: 'range', min: -3, max: 5, step: 0.1, unit: 'mm', default: 1 },
  { key: 'artMode', label: 'Estilo', type: 'segmented', options: ART_MODES, default: 'color' },
  { key: 'artDepth', label: 'Profundidade da cor na tampa', type: 'range', min: 0.2, max: 3, step: 0.1, unit: 'mm', default: 0.8, show: (p) => p.artMode !== 'plain' },
  { key: 'artNote', type: 'note', text: 'Com relevo, a tampa sai em pé e precisa de suportes por dentro. Para imprimir sem suportes, deixe a altura em 0 ou exporte em "Peças separadas".',
    show: (p) => p.artRaise > 0 },
];

/** Forma da tampa: do pé até o topo. */
export const capFields = ({ taper = 0.6, bevel = 1, capT = 2.4 } = {}) => [
  { key: 'taper', label: 'Afunilamento (topo menor que a base)', type: 'range', min: 0, max: 4, step: 0.1, unit: 'mm', default: taper },
  { key: 'bevel', label: 'Arredondamento da borda de cima', type: 'range', min: 0, max: 4, step: 0.1, unit: 'mm', default: bevel },
  { key: 'capT', label: 'Espessura do topo da tampa', type: 'range', min: 1.2, max: 6, step: 0.1, unit: 'mm', default: capT },
];

const textured = (p) => p.wall !== 'none';
/** @param o {also(v): campos que mudam junto com o tipo, size: campos do modelo para o tamanho da base} */
export const baseGroup = ({ also, size = [] } = {}) => ({
  title: 'Base',
  fields: [
    { key: 'fit', label: 'Tipo', type: 'segmented', options: [{ value: 'recessed', label: 'Embutido' }, { value: 'raised', label: 'Saltado' }], default: 'recessed', also },
    { key: 'sink', label: 'Quanto a tampa entra na base', type: 'range', min: 0.5, max: 8, step: 0.1, unit: 'mm', default: 3, show: recessed },
    { key: 'wellGap', label: 'Folga entre a tampa e a base', type: 'range', min: 0.2, max: 1.5, step: 0.05, unit: 'mm', default: 0.5, show: recessed },
    ...size,
    { key: 'baseEdge', label: 'Arredondamento da borda de cima', type: 'range', min: 0, max: 3, step: 0.1, unit: 'mm', default: 0.8 },
    { key: 'wall', label: 'Textura da parede', type: 'chips', options: WALL_OPTIONS, default: 'none' },
    { key: 'wallSize', label: 'Tamanho do desenho', type: 'range', min: 2, max: 20, step: 0.5, unit: 'mm', default: 6, show: textured },
    { key: 'wallDepth', label: 'Relevo da textura', type: 'range', min: 0.2, max: 2.5, step: 0.1, unit: 'mm', default: 1, show: textured },
  ],
});

/** Largura da parede da base, medida a partir da tampa. */
export const lipField = (v = 2.2) => ({ key: 'lip', label: 'Largura da parede da base', type: 'range', min: 0, max: 8, step: 0.1, unit: 'mm', default: v });

export const switchGroup = () => ({
  title: 'Switch e montagem',
  icon: 'puzzle',
  fields: [
    { key: 'switchNote', type: 'note', text: 'Use um switch de teclado mecânico no padrão MX (Cherry, Gateron, Kailh, Outemu…), comprado à parte. Ele encaixa na base e a tampa entra na haste dele.' },
    { key: 'plateGap', label: 'Folga do switch na base', type: 'range', min: 0, max: 0.6, step: 0.01, unit: 'mm', default: 0.15 },
    { key: 'lock', label: 'Profundidade do rasgo da trava', type: 'range', min: 0.4, max: 1.5, step: 0.1, unit: 'mm', default: 1 },
    { key: 'stemGap', label: 'Folga da haste na tampa', type: 'range', min: 0, max: 0.4, step: 0.01, unit: 'mm', default: 0.15 },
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
