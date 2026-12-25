// Teste rápido: gera todos os modelos (com variações) no Node e verifica as malhas.
// Uso: node tools/smoke-test.mjs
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
let fail = 0;
for (const m of MODELS) {
  for (const v of variants[m.id] || [{}]) {
    const p = { ...defaults(m), ...v };
    const t0 = performance.now();
    try {
      const res = await m.build(p);
      const parts = Array.isArray(res) ? res : res.parts;
      const ms = (performance.now() - t0).toFixed(0);
      const info = parts.filter((x) => x.geometry).map((x) => `${x.name}:${JSON.stringify(check(x.geometry))}`);
      toSTL(parts); to3MF(parts);
      console.log(`OK  ${m.id} ${JSON.stringify(v)} ${ms}ms\n    ${info.join('\n    ')}`);
      if (m.separable !== false && parts.filter((x) => x.geometry).length > 1) {
        const sep = await separateParts(parts, { clearance: 0.15, depth: 1 });
        to3MF(sep, 'x', { separate: true }); await toSTLZip(sep, 'x');
        // cada combinação de cores que ficam juntas: malhas fechadas e a cor escolhida sozinha na peça dela
        const names = parts.filter((x) => x.geometry).map((x) => x.name);
        if (names.length > 2) for (const alone of names) {
          const keep = names.filter((n) => n !== alone);
          const g = await separateParts(parts, { keep });
          const open = g.reduce((s, x) => s + check(x.geometry).open, 0);
          if (g.length !== names.length || g.filter((x) => x.name === alone && g.some((y) => y !== x && y.piece === x.piece)).length || open) {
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
