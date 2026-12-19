// Pintura com filamento (estilo HueForge): a imagem vira um relevo onde partes claras ficam mais altas.
// Imprimindo camadas finas e trocando de filamento em alturas definidas, as cores translúcidas
// se misturam e formam a imagem. Cada faixa de altura é exportada como uma peça de uma cor.
import * as THREE from 'three';
import { getManifold, toGeometry } from '../core/mesh.js';
import { decodeLuma, demoLuma, sampleGrid } from '../core/image.js';
import { printPlan, stackColor, snapZ } from '../core/layers.js';

const MAX_CELLS = 200000;

// Cache: trocar cor ou TD não refaz a malha nem as fatias (só recolore a prévia).
let meshCache = null; // { key, vp, tv, nTop, topIdx, solid }
let bandCache = new Map(); // "z0:z1" → geometria da faixa (da malha atual)
const hashStr = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return `${str.length}:${h}`; };

export const DEFAULT_FILAMENTS = [
  { color: '#1b1b1f', td: 0.6, z: 0 },
  { color: '#1f6fb2', td: 2.5, z: 0.56 },
  { color: '#ff9f1c', td: 3, z: 1.04 },
  { color: '#f5f5f5', td: 2.6, z: 1.44 },
];

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

export default {
  id: 'paint',
  name: 'Pintura com filamento',
  icon: 'layers',
  description: 'Imagem em relevo colorida pela troca de filamento camada a camada.',
  groups: [
    {
      title: 'Imagem',
      fields: [
        { key: 'image', label: 'Imagem', type: 'image', default: '' },
        { key: 'width', label: 'Largura', type: 'range', min: 20, max: 250, step: 1, unit: 'mm', default: 100 },
        { key: 'invert', label: 'Inverter (escuro mais alto)', type: 'toggle', default: false },
        { key: 'brightness', label: 'Brilho', type: 'range', min: -50, max: 50, step: 1, unit: '%', default: 0 },
        { key: 'contrast', label: 'Contraste', type: 'range', min: 50, max: 200, step: 5, unit: '%', default: 100 },
        { key: 'smooth', label: 'Suavizar', type: 'range', min: 0, max: 2, step: 0.1, unit: 'mm', default: 0 },
      ],
    },
    {
      title: 'Camadas e relevo',
      fields: [
        { key: 'layerH', label: 'Altura da camada', type: 'range', min: 0.04, max: 0.2, step: 0.02, unit: 'mm', default: 0.08 },
        { key: 'firstLayer', label: 'Primeira camada', type: 'range', min: 0.08, max: 0.4, step: 0.02, unit: 'mm', default: 0.16 },
        { key: 'baseH', label: 'Espessura da base', type: 'range', min: 0.16, max: 3, step: 0.04, unit: 'mm', default: 0.48 },
        { key: 'maxH', label: 'Altura máxima', type: 'range', min: 0.8, max: 6, step: 0.04, unit: 'mm', default: 2.4 },
        { key: 'pixel', label: 'Resolução (tamanho do pixel)', type: 'range', min: 0.2, max: 1, step: 0.05, unit: 'mm', default: 0.4 },
      ],
    },
    {
      title: 'Filamentos',
      fields: [
        { key: 'filaments', label: 'Cores (de baixo para cima)', type: 'filaments', default: DEFAULT_FILAMENTS },
      ],
    },
  ],
  filename: () => 'pintura-filamento',

  async build(p) {
    const M = await getManifold();
    const maxH = Math.max(p.maxH, p.baseH + p.layerH);
    const meshKey = JSON.stringify([hashStr(p.image), p.width, p.pixel, p.brightness, p.contrast, p.smooth, p.invert, p.baseH, maxH]);
    if (meshCache?.key !== meshKey) {
      meshCache?.solid.delete();
      meshCache = { key: meshKey, ...(await buildMesh(M, p, maxH)) };
      bandCache = new Map();
    }
    const { vp, tv, nTop, topIdx, solid } = meshCache;

    /* ---- uma peça por filamento: fatias horizontais alinhadas às camadas ---- */
    const plan = printPlan({ ...p, maxH });
    const sliceBand = (f) => {
      const key = `${f.z0}:${f.z1}`;
      if (!bandCache.has(key)) {
        let band = f.z0 > 0 ? solid.trimByPlane([0, 0, 1], f.z0) : solid;
        if (Number.isFinite(f.z1)) { const b2 = band.trimByPlane([0, 0, -1], -f.z1); if (band !== solid) band.delete(); band = b2; }
        bandCache.set(key, toGeometry(band));
        if (band !== solid) band.delete();
        if (bandCache.size > 40) bandCache.delete(bandCache.keys().next().value);
      }
      return bandCache.get(key);
    };
    const parts = [];
    plan.forEach((f, i) => {
      const geometry = sliceBand(f);
      if (geometry) parts.push({ name: `Cor ${i + 1}`, colorKey: null, color: f.color, geometry, layer: f.layer, z: f.z0 });
    });

    /* ---- pré-visualização: cores misturadas por vértice ---- */
    const { top, sides } = previewGeometry(vp, tv, nTop, topIdx, plan, p);
    const display = [{ name: 'Pintura', color: '#ffffff', geometry: top }, { name: 'Pintura', color: '#ffffff', geometry: sides }];

    const fmt = (z) => z.toFixed(2).replace('.', ',');
    const steps = plan.map((f, i) => ({
      color: f.color,
      title: i === 0 ? `Início: ${f.color.toUpperCase()}` : `Camada ${f.layer}: trocar para ${f.color.toUpperCase()}`,
      sub: i === 0 ? `da camada 1 (0 mm)` : `a partir de ${fmt(f.z0)} mm`,
    }));
    const tips = [
      `Altura de camada ${fmt(p.layerH)} mm e primeira camada ${fmt(p.firstLayer)} mm (as trocas dependem disso).`,
      'Preenchimento 100%, sem suportes, imagem para cima.',
      'Com AMS/multi-filamento, o 3MF já separa as cores por altura. Sem AMS, use pausa/troca de filamento nas camadas indicadas.',
      `Altura total: ${fmt(maxH)} mm.`,
    ];
    const stepsText = [
      'Pintura com filamento — ordem das trocas',
      `Camada: ${p.layerH} mm | Primeira camada: ${p.firstLayer} mm | Altura total: ${maxH} mm`,
      '',
      ...plan.map((f, i) => (i === 0
        ? `Camada 1 (0.00 mm): começar com ${f.color.toUpperCase()} (TD ${f.td})`
        : `Camada ${f.layer} (${f.z0.toFixed(2)} mm): trocar para ${f.color.toUpperCase()} (TD ${f.td})`)),
      '',
      'Preenchimento 100%, sem suportes, imagem para cima.',
    ].join('\n');

    return { parts, display, steps, tips, stepsText };
  },
};

/** Relevo da imagem como malha fechada (grade do topo + paredes + fundo). */
async function buildMesh(M, p, maxH) {
  const img = p.image ? await decodeLuma(p.image) : demoLuma();
  const W = p.width, H = (W * img.h) / img.w;
  let px = p.pixel;
  if ((W / px) * (H / px) > MAX_CELLS) px = Math.sqrt((W * H) / MAX_CELLS);
  const nx = Math.max(2, Math.round(W / px)), ny = Math.max(2, Math.round(H / px));
  const cols = nx + 1, rows = ny + 1;
  const lum = sampleGrid(img, cols, rows, {
    brightness: p.brightness / 100, contrast: p.contrast / 100, invert: p.invert, smooth: p.smooth / (W / nx),
  });

  /* ---- malha fechada: grade do topo + paredes + fundo ---- */
  const nTop = cols * rows;
  const perim = [];
  for (let i = 0; i < nx; i++) perim.push(i);                       // borda de cima, →
  for (let j = 0; j < ny; j++) perim.push(j * cols + nx);           // direita, ↓
  for (let i = nx; i > 0; i--) perim.push(ny * cols + i);           // de baixo, ←
  for (let j = ny; j > 0; j--) perim.push(j * cols);                // esquerda, ↑
  const np = perim.length;
  const vp = new Float32Array((nTop + np + 1) * 3);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    vp[k * 3] = -W / 2 + (i * W) / nx;
    vp[k * 3 + 1] = H / 2 - (j * H) / ny;
    vp[k * 3 + 2] = p.baseH + lum[k] * (maxH - p.baseH);
  }
  perim.forEach((t, k) => { const b = (nTop + k) * 3; vp[b] = vp[t * 3]; vp[b + 1] = vp[t * 3 + 1]; vp[b + 2] = 0; });
  const center = nTop + np; // centro do fundo (z = 0, já zerado)

  const tv = new Uint32Array((nx * ny * 2 + np * 3) * 3);
  let n = 0;
  const tri = (a, b, c) => { tv[n++] = a; tv[n++] = b; tv[n++] = c; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * cols + i, b = a + 1, d = a + cols, c = d + 1;
    tri(a, d, c); tri(a, c, b);
  }
  for (let k = 0; k < np; k++) {
    const k1 = (k + 1) % np, P0 = perim[k], P1 = perim[k1], B0 = nTop + k, B1 = nTop + k1;
    tri(P0, B1, B0); tri(P0, P1, B1); tri(center, B0, B1);
  }

  const solid = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: vp, triVerts: tv }));
  return { vp, tv, nTop, topIdx: nx * ny * 2 * 3, solid };
}

/** Geometria colorida para o visualizador (cada vértice com a cor resultante da pilha de camadas). */
function previewGeometry(vp, tv, nTop, topIdx, plan, p) {
  const nv = vp.length / 3;
  const col = new Float32Array(nv * 3);
  const cache = new Map();
  for (let v = 0; v < nv; v++) {
    const z = snapZ(vp[v * 3 + 2], p); // simula o degrau das camadas
    let c = cache.get(z);
    if (!c) { c = stackColor(plan, z).map(toLinear); cache.set(z, c); }
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
  }
  // topo indexado (normais suaves); paredes e fundo com vértices próprios (arestas vivas)
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.BufferAttribute(vp, 3));
  top.setAttribute('color', new THREE.BufferAttribute(col, 3));
  top.setIndex(new THREE.BufferAttribute(tv.slice(0, topIdx), 1));
  top.computeVertexNormals();
  const rest = tv.slice(topIdx);
  const pos = new Float32Array(rest.length * 3), c2 = new Float32Array(rest.length * 3);
  for (let i = 0; i < rest.length; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = vp[rest[i] * 3 + k]; c2[i * 3 + k] = col[rest[i] * 3 + k]; }
  const sides = new THREE.BufferGeometry();
  sides.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sides.setAttribute('color', new THREE.BufferAttribute(c2, 3));
  sides.computeVertexNormals();
  return { top, sides };
}
