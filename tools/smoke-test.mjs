// Teste rápido: gera todos os modelos (com variações) no Node e verifica as malhas.
// Uso: node tools/smoke-test.mjs [parte/total]   (ex.: 1/3, 2/3 e 3/3 em paralelo; sem nada, testa tudo)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.fetch = async (u) => {
  const buf = fs.readFileSync(path.join(root, 'public', u));
  return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
};
const { MODELS, defaults } = await import('../src/models/index.js');
const { indexed } = await import('../src/core/mesh.js');
const { toSTL, to3MF, toSTLZip } = await import('../src/export/exporters.js');
const { lookOf } = await import('../src/models/clickerCustom.js');
const { getManifold, scoped } = await import('../src/core/mesh.js');
const { buildCase } = await import('../src/core/phoneCase.js');
const { PHONES } = await import('../src/core/phones.js');
const { PATTERN_OPTIONS, patternDefaults } = await import('../src/core/patterns.js');
const { separateParts } = await import('../src/export/separate.js');

function check(g) {
  const ig = indexed(g);
  const idx = ig.index.array, edges = new Map();
  for (let i = 0; i < idx.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = idx[i + k], b = idx[i + ((k + 1) % 3)];
      const key = a < b ? a + '_' + b : b + '_' + a;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  let open = 0;
  for (const c of edges.values()) if (c !== 2) open++;
  ig.computeBoundingBox();
  const b = ig.boundingBox, s = { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z };
  return { tris: idx.length / 3, open, size: [s.x, s.y, s.z].map((v) => v.toFixed(1)).join('x') };
}

const variants = {
  name: [{}, { baseType: 'outline', text: 'Ana Júlia' }, { baseType: 'tag', icon: 'heart', iconPos: 'left', holePos: 'top' },
    { baseType: 'badge', icon: 'star' }, { baseType: 'heart', text: 'Love', font: 'lobster' }, { baseType: 'wave', icon: 'paw', iconPos: 'top', holePos: 'right' },
    { baseType: 'circle', text: 'Bia', style: 'flush' }, { style: 'engraved', text: 'Linha 1\nLinha 2', holeMode: 'inner', holeEdge: 'round', holeFillet: 1.5 }, { holeEdge: 'round' }, { holeMode: 'simple', holeX: -3, holeZ: 6 }, { baseType: 'heart', holeMode: 'simple', holePos: 'top' }],
  initial: [{}, { baseType: 'bubble' }, { baseType: 'circle', initial: 'K' }, { useBorder: false }, { border: 0, holeMode: 'ring' }, { text: 'Victor', useBorder: false }, { initial: 'W', useBorder: false, holeMode: 'simple' }, { useBorder: false, holeMode: 'simple', holeEdge: 'round', holeX: 5, holeZ: -8 }, { useBorder: false, holeEdge: 'round', holeFillet: 1 }, { text: 'Victor', useBorder: false, holeEdge: 'round', nameRot: -12, nameY: 0.7 }, { useBorder: false, nameLift: 1.2, holeEdge: 'round' }, { text: 'Victor', useBorder: false, nameLift: 2.4 }, { nameRot: 20, nameY: 0.9, holePos: 'left' }],
  flower: [{}, { petals: 12, petalShape: 'pointed', centerT: 0 }, { text: 'Gabriela', fit: false, holeMode: 'ring' }],
  cheese: [{}, { shape: 'block', through: true, bites: 6 }, { shape: 'outline', text: 'Ana\nBia', holeMode: 'simple' }, { holes: 0, bites: 0 }],
  pet: [{}, { holeEdge: 'round' }, { shape: 'circle' }, { shape: 'heart', icon: 'paw' }, { shape: 'hexagon' }, { shape: 'shield', holeMode: 'inner' }],
  spinner: [{}, { back: 'Atrás', icon: 'none', holeEdge: 'round' }],
  luggage: [{}, { slotPos: 'top', align: 'left', style: 'engraved' }],
  paint: [{}, { regions: 1 }, { regions: 2, radius: 8, hole: true, aspect: 'square', zoom: 1.5, panX: 0.5 }, { regions: 1, mapping: 'luma', invert: true, pixel: 0.3 },
    { regions: 1, autoHeights: false, filaments: [{ color: '#000000', td: 0.6, z: 0 }, { color: '#ffffff', td: 2.6, z: 1.2 }] }],
};
// arredondamento externo, profundidade do contorno, encaixe do nome e posição do texto
variants.name.push({ holeEdge: 'both' }, { holeMode: 'ring', holeEdge: 'both', holeFillet: 1.2 }, { holeMode: 'inner', holeEdge: 'both' });
variants.initial.push({ holeEdge: 'both' }, { useBorder: false, holeEdge: 'both', nameLift: 1.5 },
  { outlineDepth: 1, nameDepth: 2.5, nameInset: 0.6 }, { outlineDepth: 3, nameDepth: 1.5, nameInset: 2 }, { nameInset: 0 }, { nameOutline: 0, nameRot: 90 });
variants.initial.push(...['anton', 'bebas-neue', 'orbitron', 'pacifico'].map((initFont, i) => ({ initFont, initial: 'NAKM'[i], initBold: 3, initRound: 0 })),
  { initBold: 2, initRound: 50, initFont: 'anton' }, { initBold: 1.5, initRound: 100 });
variants.name.push({ font: 'bree-serif', text: 'João' }, { font: 'holtwood-one-sc', text: 'João' });
variants.initial.push({ nameRot: 90, nameX: 0.6 }, { nameRot: 90, nameX: -1, useBorder: true, holeEdge: 'both' }, { initBold: 1.5 }, { initBold: 3, useBorder: true, initial: 'A' });
variants.pet.push({ shape: 'shield', textZ: 6, textX: -1, holeEdge: 'both' });
variants.spinner.push({ holeEdge: 'both' });
variants.name.push({ baseType: 'circle', icon: 'star', iconPos: 'top', style: 'flush', textX: 2, textZ: -3 },
  { icon: 'star', iconPos: 'left', textX: 6, textZ: 10 }, { baseType: 'bubble', icon: 'heart', iconPos: 'top', textZ: -8 });
variants.spinner.push({ holeZ: -4 }, { frameW: 2, holeWall: 5 });
variants.luggage.push({ slotX: 110, slotZ: 75, radius: 20 }, { slotX: 20 }, { slotPos: 'top', slotX: -15, slotZ: -8 }, { slotPos: 'top', slotZ: -75 });
// contorno 0 com o nome fora da letra, texturas e desenhos
const mark = '900x900;100 100 100 800 800 800 800 100;300 300 600 300 600 600 300 600';
variants.initial.push({ nameOutline: 0, nameLift: 0.8, nameX: 1 }, { nameOutline: 0, useBorder: true }, { useBorder: true, tex: 'cookie', texMode: 'flush' },
  ...['raised', 'engraved', 'flush'].flatMap((texMode) => [{ texMode, tex: 'cookie' }, { texMode, tex: 'dots', texInvert: true, texDepth: 4 }]),
  { tex: 'stripes', texRot: 30, texMode: 'engraved', holeEdge: 'both' }, { tex: 'file', texFile: mark, texW: 6, texRepeat: true, texGap: 1, texX: 3 },
  { tex: 'file', texFile: mark, texInvert: true, texMode: 'flush', useBorder: true, texDepth: 1 },
  { texDraw: 'a30:-120 150 0 0;a40:100 160;e10:-60 90 -40 60', texMode: 'engraved' });
const doodle = 'a30:-200 40 0 -60 200 40;a50:100 -160;e10:-60 0 -40 30';
for (const id of ['name', 'pet', 'flower', 'spinner']) {
  variants[id].push(...['raised', 'engraved', 'flush'].map((texMode) => ({ texMode, tex: 'cookie', texSize: 1.5, texDraw: doodle })),
    { tex: 'stripes', texMode: 'flush', texDepth: 4, texMargin: 0, holeEdge: 'both' }, { tex: 'dots', texInvert: true, texMode: 'engraved', texMargin: 0 });
}
variants.name.push({ baseType: 'tag', border: 5, style: 'flush', tex: 'dots', texMode: 'flush', texDepth: 0.6 }, { baseType: 'heart', style: 'engraved', tex: 'stripes', texMode: 'engraved' });
variants.pet.push({ shape: 'heart', style: 'flush', tex: 'dots', texMode: 'engraved', texDepth: 0.4 });
variants.flower.push({ centerT: 0, tex: 'dots', texMode: 'flush' });
variants.spinner.push({ thick: 4, back: 'Oi', tex: 'dots', texMode: 'engraved', texDepth: 4 }, { diameter: 60, tex: 'stripes', texDepth: 4, texMargin: 0 });
// estilo em várias partes: o mesmo em todas e um diferente em cada
const SURFACES = { name: ['base', 'text'], pet: ['base', 'text'], flower: ['petals', 'center', 'text'], spinner: ['disc', 'frame', 'text'], initial: ['init', 'base', 'outline', 'name'] };
for (const [id, list] of Object.entries(SURFACES)) {
  const texOn = list.join(), extra = id === 'initial' ? { useBorder: true, nameOutline: 2.5 } : {}, small = { texSize: 0.8, texGap: 0.6, texMargin: 0.2 };
  variants[id].push(...['raised', 'engraved', 'flush'].map((texMode) => ({ ...extra, ...small, texOn, tex: 'dots', texMode, texDepth: texMode === 'flush' ? 4 : 0.6 })),
    { ...extra, texOn, texEach: true, tex: 'cookie', texSize: 1.2, ...Object.fromEntries(list.slice(1).flatMap((s, i) => [[`tex_${s}`, ['dots', 'stripes'][i % 2]], [`texMode_${s}`, ['flush', 'engraved', 'raised'][i]], [`texSize_${s}`, 0.8], [`texMargin_${s}`, 0.2]])) });
}
variants.initial.push({ texOn: 'init,outline,name', tex: 'stripes', texSize: 0.8, texGap: 0.8, texMargin: 0, texMode: 'flush', nameLift: 1 }, { nameOutline: 0, texOn: 'name', tex: 'dots', texSize: 0.8, texMargin: 0.1, texMode: 'engraved', texDepth: 4 });
variants.name.push({ style: 'flush', texOn: 'base,text', tex: 'stripes', texSize: 0.8, texGap: 0.8, texMargin: 0, texMode: 'flush' });
variants.flower.push({ texOn: '' }, { centerT: 0, texOn: 'center,text', tex: 'dots', texSize: 0.8, texMargin: 0.1 });
// clickers: base e tampas soltas, em todos os formatos e estilos de desenho
const MODES = [{}, { artRaise: -1 }, { artRaise: 2, fit: 'raised' }, { artMode: 'plain', artRaise: -3 }, { artRaise: 0, fit: 'raised', wall: 'waves' }];
variants['clicker-text'] = [...MODES, { text: '' }, { text: 'João Ç\nBia', baseType: 'tag', lip: 0, fit: 'raised' }, { text: 'a b', border: 1.5 }, { text: 'Maximiliano', switches: 3, holeEdge: 'inner' },
  ...['bubble', 'badge', 'heart', 'circle'].map((baseType, i) => ({ baseType, text: 'Oi', icon: 'heart', iconPos: ['left', 'right', 'top', 'left'][i] })),
  { hole: false }, { holeMode: 'simple', holeEdge: 'both', holePos: 'top' }, { capT: 1.2, artDepth: 2, bevel: 4, taper: 4 }, { capT: 6, plateGap: 0.6, stemGap: 0.4, artRaise: 5, artMode: 'plain' }, { sink: 8, wellGap: 1.5, baseEdge: 3, lip: 0 },
  ...['ribs', 'waves', 'sea', 'spiral', 'diamond', 'bubbles', 'bricks'].map((wall, i) => ({ wall, wallSize: [2, 6, 20][i % 3], wallDepth: [1, 2.5, 0.2][i % 3], text: 'Bia', holeMode: i % 2 ? 'simple' : 'ring', holeEdge: ['none', 'inner', 'both'][i % 3] })),
  { holeMode: 'simple', holeX: 6, wall: 'waves' }, { lock: 1.5, plateGap: 0.6 }];
variants['clicker-keys'] = [...MODES, { text: '' }, { text: 'W\nASD', caseShape: 'rows' }, { text: 'Maximiliano ab', perRow: 6, margin: 0, radius: 10, split: false }, { text: 'ANA\nBO', splitDepth: 4, margin: 6, wall: 'ribs', gap: 0.6 }, { text: 'AB', taper: 4, bevel: 4, capT: 6, baseEdge: 3 }, { text: 'ÁÇ ?', bevel: 2, keyRadius: 2, capT: 1.2, gap: 8 }, { text: 'gW', size: 14, holeEdge: 'both', holeMode: 'simple' }];
variants['clicker-custom'] = [...['cookie', 'bonbon', 'ball', 'stop', 'piano', 'icon', 'svg'].flatMap((kind) => MODES.map((m) => ({ ...lookOf(kind), ...m }))),
  ...['cookie', 'bonbon', 'ball', 'stop', 'icon'].flatMap((kind) => [{ ...lookOf(kind), size: 24, text: 'João Ç' }, { ...lookOf(kind), size: 100, bevel: 0 }]),
  { ...lookOf('piano'), keys: 8 }, { ...lookOf('piano'), keys: 2, capT: 1.2, bevel: 2.4, taper: 4 }, { ...lookOf('svg'), shape1: mark }, { ...lookOf('svg'), shape1: mark, shape2: '900x900;0 0 200 0 200 200 0 200', border: 1, text: 'Oi'}];
// capinhas: todos os aparelhos, padrões, bordas e protetores
const sizes = (id) => { const d = patternDefaults(id); return d.size ? { patSize: d.size, patGap: d.gap } : {}; };
variants['phone-case'] = [
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, make: ['one', 'swap', 'one', 'test'][i % 4], camGuard: ['ring', 'plate', 'frame'][i % 3], guardH: [0, 1.5][i % 2], camFill: i % 2 > 0 })),
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, camGuard: 'contour', camFill: i % 2 > 0, camFlash: i % 3 > 0, contourCurve: [0, 6, 20][i % 3], contourGap: [0.6, 4, 0][i % 3], guardH: [0, 1.5][(i >> 1) % 2], make: i % 4 ? 'one' : 'swap' })),
  ...PATTERN_OPTIONS.map((o, i) => ({ pattern: o.value, ...sizes(o.value), patMode: ['cut', 'color', 'engraved', 'raised'][i % 4], patRot: i * 7, patFade: ['none', 'up', 'center', 'edge', 'down'][i % 5], patFadeSize: [100, 10, 50][i % 3], patRound: (i % 3) * 50, make: i % 2 ? 'swap' : 'one', patFile: mark, patRepeat: true })),
  ...PATTERN_OPTIONS.map((o, i) => ({ pattern: o.value, ...sizes(o.value), text: 'João Ç', textMode: ['color', 'engraved', 'raised', 'cut'][i % 4], patFile: mark, patSeed: i + 1, patMargin: 1, camClear: 0 })),
  ...['round', 'chamfer', 'flat'].flatMap((edgeType, i) => [{ edgeType, edgeR: 6, bumper: 3, buttons: 'open', bottom: 'open', backColor: true }, { edgeType, wallT: 1, backT: 1.6, lip: 0, guardH: 2 }, { edgeType, wallT: 4, backT: 4, lip: 2, lipH: 3, wall: ['ribs', 'bubbles', 'bricks'][i], bumper: 1.5 }]),
  ...['samsung', 'apple'].flatMap((brand) => [{ camStyle: 'window', camGuard: 'plate', brand }, { make: 'swap', swapPart: 'back', brand }, { make: 'swap', swapPart: 'frame', brand, showPhone: true }, { make: 'swap', guardH: 6, guardW: 8, brand }]),
  ...['one', 'swap'].flatMap((make) => ['righteous', 'pacifico'].map((font) => ({ make, font, text: 'BOA 8&@\nÁgeça', textMode: 'cut', size: 12, textRot: 20, backColor: true }))),
  // vãos, cortes e trava nas quinas em todos os aparelhos
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, buttons: i % 3 ? 'slot' : 'cover', hold: i % 4 ? 'corners' : 'around', relief: i % 5 > 0, reliefAt: i % 2 ? 'sides' : 'top', make: i % 7 === 3 ? 'swap' : 'one', backColor: i % 6 === 0, lip: [0.9, 0, 2][i % 3], midLip: [0.2, 0, 1][(i >> 1) % 3], slotR: [2.5, 0, 5][(i >> 2) % 3], bumper: i % 8 === 5 ? 3 : 0 })),
  { buttons: 'slot', relief: true, reliefW: 8, reliefPos: 20, hold: 'corners', wall: 'ribs', bumper: 3, wallT: 1 }, { brand: 'custom', buttons: 'slot', relief: true, reliefAt: 'top', reliefPos: 20, reliefW: 8, hold: 'corners', cW: 50, cVol: 0, cR: 0.5, lip: 2, slotR: 0 }, { hold: 'corners', lip: 0, midLip: 0, gap: 0 },
  // botões soltos em todos os aparelhos
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, material: 'rigid', gap: [0.2, 0.15, 0][i % 3], keyLoose: true, keyGap: [0.2, 0.1, 0.5][(i >> 1) % 3], keyRise: [0.5, 0.2, 1][(i >> 2) % 3], hold: 'corners', relief: i % 4 > 0, reliefPos: [1, 10, 20][i % 3], bumper: i % 5 ? 0 : 3, wallT: i % 7 ? 1.8 : 4, wall: i % 6 ? 'none' : 'ribs', make: i % 4 === 2 ? 'swap' : 'one', pattern: 'none' })),
  // esqueleto, malha, suporte, anel magnético e logo em todos os aparelhos
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, body: ['bones', 'waist', 'cross'][i % 3], skelW: [7, 4, 16][(i >> 1) % 3], skelGrip: [16, 26, 10][(i >> 2) % 3], pattern: ['lowpoly', 'none', 'dots'][i % 3], patMode: ['engraved', 'color', 'raised'][i % 3], patSize: 6, backColor: i % 5 === 0, text: i % 4 ? '' : 'Bia' })),
  ...PHONES.map((x, i) => ({ brand: x.brand, phone: x.id, ...[{ stand: true, standOpen: i % 2 > 0, pattern: i % 4 ? 'weave' : 'chain', make: i % 5 ? 'one' : 'swap', standLen: [75, 45, 110][i % 3], standW: [42, 30, 56][(i >> 1) % 3] },
    { magnet: true, magBar: i % 4 > 1, pattern: ['none', 'zebra', 'arcs'][i % 3], patMode: 'color', patDepth: 1.5, magDepth: [0.8, 3][(i >> 1) % 2], make: i % 5 ? 'one' : 'swap' }][i % 2] })),
  ...PHONES.filter((x) => x.brand === 'apple').map((x, i) => ({ brand: x.brand, phone: x.id, logo: ['hole', 'cut', 'color', 'engraved', 'raised'][i % 5], pattern: ['tiger', 'weave', 'chain'][i % 3], patMode: i % 3 ? 'cut' : 'color', magnet: true, make: i % 2 ? 'swap' : 'one', backColor: i % 4 === 0 })),
  { pattern: 'chain', patSize: 1, backT: 1.6, text: 'Oi', patRot: 45 }, { pattern: 'chain', patSize: 30, backT: 4, make: 'swap' },
  { brand: 'custom' }, { brand: 'custom', cH: 200, cW: 100, cT: 16, cR: 20, cVolL: 0, cSide: '1', make: 'swap' }, { brand: 'custom', cH: 100, cW: 50, cT: 5, cR: 0.5, cCamW: 40, cCamH: 20, bumper: 3 },
  { gap: 1, dH: 5, dW: -5, dT: 4, camX: 5, camY: -5 }, { gap: 0, patMode: 'color', patInvert: true, backColor: true }];
const [part, total] = (process.argv[2] || '1/1').split('/').map(Number);
let fail = 0, turn = 0;
for (const m of MODELS) {
  for (const v of variants[m.id] || [{}]) {
    if (turn++ % total !== part - 1) continue;
    const p = { ...defaults(m), ...v };
    const t0 = performance.now();
    try {
      const res = await m.build(p);
      const parts = Array.isArray(res) ? res : res.parts;
      const ms = (performance.now() - t0).toFixed(0);
      const info = parts.filter((x) => x.geometry).map((x) => `${x.name}:${JSON.stringify(check(x.geometry))}`);
      toSTL(parts); to3MF(parts);
      // clicker: também com as cores soltas da tampa
      const layouts = res.loose?.length ? [res, await res.separate({ clearance: 0.15, depth: 1, flip: turn % 2 === 0 })] : [res];
      if (res.pieces) for (const [k, { parts, pieces }] of layouts.entries()) { // peças soltas: a quantidade prometida, todas apoiadas na mesa e sem se sobrepor
        const M = await getManifold(), groups = new Map();
        for (const x of parts) {
          const g = indexed(x.geometry), mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(g.attributes.position.array), triVerts: new Uint32Array(g.index.array) });
          mesh.merge();
          groups.set(x.object, [...(groups.get(x.object) || []), new M.Manifold(mesh)]);
        }
        const solids = [...groups.values()].map((l) => M.Manifold.union(l));
        const n = solids.reduce((s, m2) => s + m2.decompose().filter((d) => d.volume() > 0.01).length, 0);
        const all = M.Manifold.union(solids), overlap = solids.reduce((s, m2) => s + m2.volume(), 0) - all.volume();
        const high = solids.filter((m2) => Math.abs(m2.boundingBox().min[2]) > 0.001).length, open = parts.reduce((s, x) => s + check(x.geometry).open, 0);
        console.log(`    peças: ${n}`);
        if (!k && res.assembled) { // montado: a tampa não encosta na base, solta nem apertada (4 mm)
          const solid = (x) => { const g = indexed(x.geometry), mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(g.attributes.position.array), triVerts: new Uint32Array(g.index.array) }); mesh.merge(); return new M.Manifold(mesh); };
          const shown = await res.assembled();
          const cap = M.Manifold.union(shown.filter((x) => !['Base', 'Switch'].includes(x.name)).map(solid)), [body, sw] = ['Base', 'Switch'].map((k) => solid(shown.find((x) => x.name === k)));
          const hit = [cap, cap.translate([0, 0, -4]), sw].map((x) => x.intersect(body).volume());
          if (hit.some((x) => x > 0.05)) { fail++; console.log(`ERR ${m.id} ${JSON.stringify(v)}: colisão com a base ${hit.map((x) => x.toFixed(2))}`); }
        }
        if (n !== pieces || (k && pieces <= res.pieces) || overlap > 0.01 || high || open) { fail++; console.log(`ERR ${m.id} ${JSON.stringify(v)}: ${k ? 'cores soltas, ' : ''}${n} peças em vez de ${pieces}, sobreposição ${overlap.toFixed(2)}, ${high} fora da mesa, ${open} arestas abertas`); }
      }
      console.log(`OK  ${m.id} ${JSON.stringify(v)} ${ms}ms\n    ${info.join('\n    ')}`);
      if (m.id === 'phone-case' && p.make !== 'test') { // o celular entra sem encostar, e as peças não ocupam o mesmo lugar
        const [hit, over] = await scoped(async () => {
          const k = await buildCase(p, { bare: true }), all = [k.frame, k.back, ...k.marks.map((x) => x.m)].filter(Boolean);
          return [all.reduce((s, x) => s + x.intersect(k.ghost).volume(), 0), all.reduce((s, a, i) => s + all.slice(i + 1).reduce((q, b) => q + a.intersect(b).volume(), 0), 0)];
        });
        if ((p.gap > 0 && hit > 0.5) || over > 0.05) { fail++; console.log(`ERR ${m.id} ${JSON.stringify(v)}: capa × celular ${hit.toFixed(2)} mm³, peças sobrepostas ${over.toFixed(2)} mm³`); }
      }
      if (m.separable !== false && parts.filter((x) => x.geometry).length > 1) {
        const sep = await separateParts(parts, { clearance: 0.15, depth: 1 });
        to3MF(sep, 'x', { separate: true }); await toSTLZip(sep, 'x');
        // cada combinação de cores que ficam juntas: malhas fechadas e a cor escolhida sozinha na peça dela
        const names = parts.filter((x) => x.geometry).map((x) => x.name);
        if (names.length > 2) for (const alone of names) {
          const keep = names.filter((n) => n !== alone);
          const g = await separateParts(parts, { keep });
          const open = g.reduce((s, x) => s + check(x.geometry).open, 0);
          const count = parts.reduce((n, x) => n + (x.geometry ? x.split?.length ?? 1 : 0), 0);
          if (g.length !== count || g.filter((x) => x.name === alone && g.some((y) => y !== x && y.piece === x.piece)).length || open) {
            fail++; console.log(`ERR separar só ${alone}: ${open} arestas abertas`);
          }
          console.log(`    só ${alone}: ${[...new Set(g.map((x) => x.piece))].map((k) => g.filter((x) => x.piece === k).map((x) => x.name).join('+')).join(' | ')}`);
        }
        console.log(`    separadas: ${sep.map((x) => `${x.name}:${JSON.stringify(check(x.geometry))}`).join(' ')}`);
      }
    } catch (e) { fail++; console.log(`ERR ${m.id} ${JSON.stringify(v)}`, e.stack); }
  }
}
process.exit(fail ? 1 : 0);
