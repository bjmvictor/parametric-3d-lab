// Pintura com filamento (estilo HueForge / Chroma Canvas).
// Cada ponto da imagem recebe o número de camadas cuja cor prevista (empilhando filamentos
// translúcidos) é a mais próxima da cor original. As trocas de filamento podem ser otimizadas
// automaticamente. Cada faixa de altura é exportada como uma peça de uma cor.
import { t, num } from '../i18n.js';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getManifold, toGeometry, extrude, persist } from '../core/mesh.js';
import { roundRect, circle, difference } from '../core/geom2d.js';
import { segmentRegions } from '../core/segment.js';
import { decodeImage, demoImage, sampleGrid, cropWindow } from '../core/image.js';
import { rgbToLab, toLinear } from '../core/color.js';
import {
  layerTable, snapZ, layerAt, colorCurve, curveLab, matchLayers, colorSamples, optimizeSchedule, suggestPalette, meanDeltaE,
} from '../core/layers.js';
import { FILAMENT_LIBRARY, libraryByColor } from '../core/filamentLibrary.js';

const MAX_CELLS = 200000;
const lib = (name) => ({ ...FILAMENT_LIBRARY.find((f) => f.name === name), z: 0 });

export const DEFAULT_FILAMENTS = [lib('Preto'), lib('Branco'), lib('Azul'), lib('Magenta'), lib('Amarelo')];

const hashStr = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return `${str.length}:${h}`; };

const hashArr = (a) => { let h = 0; for (let i = 0; i < a.length; i++) h = (h * 31 + a[i]) | 0; return `${a.length}:${h}`; };

/* caches: refazer só o que mudou */
let gridCache = null;  // imagem amostrada na grade
let schedCache = new Map(); // ordem/trocas otimizadas
let segCache = null;   // regiões de cor
const meshCache = new Map(); // por região: sólido recortado + bandas

async function imageGrid(p) {
  const img = p.image ? await decodeImage(p.image) : demoImage();
  const key = JSON.stringify([hashStr(p.image), p.aspect, p.zoom, p.panX, p.panY, p.width, p.pixel, p.brightness, p.contrast, p.saturation, p.smooth]);
  if (gridCache?.key === key) return gridCache;
  const win = cropWindow(img, p);
  const W = p.width, H = W / win.ratio;
  let px = p.pixel;
  if ((W / px) * (H / px) > MAX_CELLS) px = Math.sqrt((W * H) / MAX_CELLS);
  const nx = Math.max(2, Math.round(W / px)), ny = Math.max(2, Math.round(H / px));
  const cols = nx + 1, rows = ny + 1;
  const rgb = sampleGrid(img, win, cols, rows, {
    brightness: p.brightness / 100, contrast: p.contrast / 100, saturation: p.saturation / 100, smooth: p.smooth / (W / nx),
  });
  const lab = new Float32Array(rgb.length);
  for (let i = 0; i < rgb.length; i += 3) lab.set(rgbToLab(rgb[i], rgb[i + 1], rgb[i + 2]), i);
  gridCache = { key, W, H, nx, ny, cols, rows, rgb, lab, samples: colorSamples(rgb) };
  return gridCache;
}

/** Ordem de impressão e camada inicial de cada filamento (automática ou manual). */
function schedule(p, grid, tab) {
  const rows = p.filaments;
  if (p.autoHeights) {
    const key = JSON.stringify([grid.key, rows.map((f) => [f.color, f.td]), tab.N, tab.nMin, tab.lh, tab.fl]);
    if (!schedCache.has(key)) {
      if (schedCache.size > 30) schedCache.clear();
      schedCache.set(key, optimizeSchedule(grid.samples, rows, tab));
    }
    return schedCache.get(key);
  }
  // manual: a linha com altura 0 é a base; as outras começam na camada da sua altura
  const items = rows.map((f, i) => ({ i, k: Math.min(tab.N, layerAt(snapZ(+f.z || 0, p), p)) }))
    .sort((a, b) => a.k - b.k);
  items[0].k = 1;
  const out = [];
  for (const it of items) { if (out.length && out[out.length - 1].k === it.k) out[out.length - 1] = it; else out.push(it); }
  return { order: out.map((x) => x.i), starts: out.map((x) => x.k) };
}

export default {
  id: 'paint',
  name: 'Pintura com filamento',
  icon: 'layers',
  beta: true,
  separable: false, // peças não se encaixam por cima (print-in-place / camadas)
  description: 'Imagem colorida impressa trocando o filamento camada a camada.',
  groups: [
    {
      title: 'Imagem',
      fields: [
        { key: 'image', label: 'Imagem', type: 'image', default: '' },
        { key: 'aspect', label: 'Proporção', type: 'chips', options: [
          { value: 'original', label: 'Original' }, { value: 'square', label: '1:1' }, { value: '4:3', label: '4:3' },
          { value: '3:4', label: '3:4' }, { value: '16:9', label: '16:9' },
        ], default: 'original' },
        { key: 'zoom', label: 'Zoom (recorte)', type: 'range', min: 1, max: 4, step: 0.05, unit: '×', default: 1 },
        { key: 'panX', label: 'Mover recorte na horizontal', type: 'range', min: -1, max: 1, step: 0.02, default: 0, show: (p) => p.zoom > 1 || p.aspect !== 'original' },
        { key: 'panY', label: 'Mover recorte na vertical', type: 'range', min: -1, max: 1, step: 0.02, default: 0, show: (p) => p.zoom > 1 || p.aspect !== 'original' },
        { key: 'width', label: 'Largura', type: 'range', min: 20, max: 250, step: 1, unit: 'mm', default: 100 },
      ],
    },
    {
      title: 'Ajustes de cor',
      fields: [
        { key: 'brightness', label: 'Brilho', type: 'range', min: -50, max: 50, step: 1, unit: '%', default: 0 },
        { key: 'contrast', label: 'Contraste', type: 'range', min: 50, max: 200, step: 5, unit: '%', default: 100 },
        { key: 'saturation', label: 'Saturação', type: 'range', min: 0, max: 200, step: 5, unit: '%', default: 100 },
        { key: 'smooth', label: 'Suavizar', type: 'range', min: 0, max: 2, step: 0.1, unit: 'mm', default: 0.1 },
        { key: 'mapping', label: 'Altura pela', type: 'segmented', options: [
          { value: 'color', label: 'Cor (mais fiel)' }, { value: 'luma', label: 'Brilho (clássico)' },
        ], default: 'color' },
        { key: 'invert', label: 'Inverter (escuro mais alto)', type: 'toggle', default: false, show: (p) => p.mapping === 'luma' },
      ],
    },
    {
      title: 'Filamentos',
      fields: [
        { key: 'regions', label: 'Regiões de cor', type: 'segmented', options: [
          { value: 1, label: '1 · troca manual' }, { value: 2, label: '2 · AMS' }, { value: 3, label: '3 · AMS' },
        ], default: 1 },
        { key: 'regionsHint1', type: 'note', text: 'Cada camada é impressa com um único filamento; as cores e os tons nascem da sobreposição de camadas finas (como no HueForge).', show: (p) => p.regions === 1 },
        { key: 'regionsHint', type: 'note', text: 'Com 2 ou 3 regiões, cada região tem sua própria ordem de cores e a mesma camada passa a ter vários filamentos (precisa de AMS/multicor).', show: (p) => p.regions > 1 },
        { key: 'regionSmooth', label: 'Limpeza das bordas das regiões', type: 'range', min: 0, max: 5, step: 1, default: 2, show: (p) => p.regions > 1 },
        { key: 'autoHeights', label: 'Trocas automáticas (melhor ordem e camadas)', type: 'toggle', default: true, show: (p) => p.regions === 1 },
        {
          key: 'filaments', label: 'Cores', type: 'filaments', default: DEFAULT_FILAMENTS,
          library: FILAMENT_LIBRARY,
          // sugere cores da biblioteca; mantém as atuais se já forem melhores
          suggest: async (p, k) => {
            const grid = await imageGrid(p);
            const tab = layerTable(p);
            const next = suggestPalette(grid.samples, FILAMENT_LIBRARY, k, tab).map((f) => ({ ...f, z: 0 }));
            const dE = (fils) => { const o = optimizeSchedule(grid.samples, fils, tab); return meanDeltaE(grid.samples, o.order.map((i) => fils[i]), o.starts, tab); };
            const before = dE(p.filaments), after = dE(next);
            return after < before - 0.05 ? { filaments: next, before, after } : { filaments: null, before, after };
          },
        },
      ],
    },
    {
      title: 'Camadas',
      fields: [
        { key: 'layerH', label: 'Altura da camada', type: 'range', min: 0.04, max: 0.2, step: 0.02, unit: 'mm', default: 0.08 },
        { key: 'firstLayer', label: 'Primeira camada', type: 'range', min: 0.08, max: 0.4, step: 0.02, unit: 'mm', default: 0.16 },
        { key: 'baseH', label: 'Espessura mínima (base)', type: 'range', min: 0.16, max: 3, step: 0.04, unit: 'mm', default: 0.48 },
        { key: 'maxH', label: 'Altura máxima', type: 'range', min: 0.8, max: 6, step: 0.04, unit: 'mm', default: 2.4 },
        { key: 'pixel', label: 'Resolução (tamanho do pixel)', type: 'range', min: 0.2, max: 1, step: 0.05, unit: 'mm', default: 0.4 },
      ],
    },
    {
      title: 'Formato',
      fields: [
        { key: 'radius', label: 'Cantos arredondados', type: 'range', min: 0, max: 30, step: 0.5, unit: 'mm', default: 0 },
        { key: 'hole', label: 'Furo para pendurar', type: 'toggle', default: false },
        { key: 'holeD', label: 'Diâmetro do furo', type: 'range', min: 2, max: 12, step: 0.5, unit: 'mm', default: 5, show: (p) => p.hole },
        { key: 'holeM', label: 'Distância da borda', type: 'range', min: 2, max: 30, step: 0.5, unit: 'mm', default: 6, show: (p) => p.hole },
      ],
    },
  ],
  filename: () => t('pintura-filamento'),

  async build(p) {
    const M = await getManifold();
    const tab = layerTable(p);
    const grid = await imageGrid(p);
    const { W, H, nx, ny, cols, rows } = grid;
    const R = Math.max(1, Math.min(3, +p.regions || 1));

    /* ---- regiões de cor e pilha de filamentos de cada uma ---- */
    const segKey = `${grid.key}|${R}|${p.regionSmooth}`;
    if (segCache?.key !== segKey) {
      const reg = segmentRegions(grid.lab, grid.samples, cols, rows, R, p.regionSmooth);
      const regions = Array.from({ length: R }, (_, r) => {
        const sub = [];
        for (let i = 0; i < reg.length; i++) if (reg[i] === r) sub.push(grid.rgb[i * 3], grid.rgb[i * 3 + 1], grid.rgb[i * 3 + 2]);
        return { frac: sub.length / 3 / reg.length, samples: sub.length ? colorSamples(new Float32Array(sub)) : null };
      });
      segCache = { key: segKey, reg, regions, cells: R > 1 ? cellRegions(reg, grid) : null };
    }
    const { reg, regions, cells } = segCache;
    const filKey = JSON.stringify([p.filaments.map((f) => [f.color, f.td]), tab.N, tab.nMin, tab.lh, tab.fl]);
    const stacks = regions.map((rg, r) => {
      if (!rg.samples) return null;
      let order, starts;
      if (R === 1) ({ order, starts } = schedule(p, grid, tab));
      else {
        const key = `${segKey}|${r}|${filKey}`;
        if (!schedCache.has(key)) schedCache.set(key, optimizeSchedule(rg.samples, p.filaments, tab));
        ({ order, starts } = schedCache.get(key));
      }
      const fils = order.map((i) => p.filaments[i]);
      const curve = colorCurve(fils, starts, tab);
      let n;
      if (p.mapping === 'luma') {
        n = new Uint16Array(cols * rows);
        for (let i = 0; i < n.length; i++) {
          let l = 0.2126 * grid.rgb[i * 3] + 0.7152 * grid.rgb[i * 3 + 1] + 0.0722 * grid.rgb[i * 3 + 2];
          if (p.invert) l = 1 - l;
          n[i] = tab.nMin + Math.round(l * (tab.N - tab.nMin));
        }
      } else n = matchLayers(grid.lab, curveLab(curve, tab.N), tab);
      const plan = fils.map((f, j) => ({
        ...f, row: order[j], layer: starts[j], z0: tab.bottom(starts[j]), z1: j + 1 < fils.length ? tab.bottom(starts[j + 1]) : Infinity,
      })).filter((f) => f.layer <= tab.N);
      plan.forEach((f, j) => { if (j + 1 < plan.length) f.z1 = plan[j + 1].z0; else f.z1 = Infinity; });
      const dE = meanDeltaE(rg.samples, fils, starts, tab);
      return { r, frac: rg.frac, fils, starts, curve, n, plan, dE };
    });

    /* ---- sólido de cada região (relevo recortado na região e no formato) ---- */
    const shape = shapeRegion(W, H, p);
    const shapeKey = JSON.stringify([p.radius, p.hole, p.holeD, p.holeM]);
    const parts = [], display = [];
    const nameOf = (f) => t(f.name || libraryByColor(f.color)?.name) || f.color.toUpperCase();
    for (const st of stacks) {
      if (!st) continue;
      const key = `${segKey}|${st.r}|${hashArr(st.n)}|${shapeKey}|${tab.fl}/${tab.lh}`;
      let mc = meshCache.get(st.r);
      if (mc?.key !== key) {
        mc?.solid.delete();
        const raw = cells ? cellSolid(M, grid, st.n, tab, cells, st.r) : heightSolid(M, grid, st.n, tab);
        mc = { key, solid: persist(clipToShape(M, raw, shape, tab)), bands: new Map() };
        meshCache.set(st.r, mc);
      }
      const { solid } = mc;
      if (solid.isEmpty()) continue;
      const sliceBand = (f) => {
        const k = `${f.z0}:${f.z1}`;
        if (!mc.bands.has(k)) {
          let band = f.z0 > 0 ? solid.trimByPlane([0, 0, 1], f.z0) : solid;
          if (Number.isFinite(f.z1)) { const b2 = band.trimByPlane([0, 0, -1], -f.z1); if (band !== solid) band.delete(); band = b2; }
          mc.bands.set(k, toGeometry(band));
          if (band !== solid) band.delete();
        }
        return mc.bands.get(k);
      };
      st.plan.forEach((f, i) => {
        const geometry = sliceBand(f);
        const label = R > 1 ? `R${st.r + 1} · ${nameOf(f)}` : `${i + 1}. ${nameOf(f)}`;
        if (geometry) parts.push({ name: label, colorKey: null, color: f.color, geometry, layer: f.layer, z: f.z0 });
      });
      display.push({ name: 'Pintura', color: '#ffffff', geometry: previewGeometry(solid, st.curve, tab) });
    }
    for (const [r, mc] of meshCache) if (r >= R) { mc.solid.delete(); meshCache.delete(r); }

    /* ---- comparação 2D, resumo e instruções ---- */
    const compare = compareImages(grid, reg, stacks, p);
    const live = stacks.filter(Boolean);
    const dE = live.reduce((a, s) => a + s.dE * s.frac, 0) / Math.max(1e-9, live.reduce((a, s) => a + s.frac, 0));
    const fmt = (z) => num(z, 2);
    const steps = [];
    for (const st of live) {
      if (R > 1) steps.push({ header: t('Região {r} · {p}% da imagem', { r: st.r + 1, p: Math.round(st.frac * 100) }) });
      st.plan.forEach((f, i) => steps.push({
        color: f.color,
        title: i === 0 ? t('Início: {name}', { name: nameOf(f) })
          : t(R > 1 ? 'Camada {n}: {name}' : 'Camada {n}: trocar para {name}', { n: f.layer, name: nameOf(f) }),
        sub: i === 0 ? t('da camada 1 (0 mm)') : t('a partir de {z} mm · {color}', { z: fmt(f.z0), color: f.color.toUpperCase() }),
      }));
    }
    const used = [];
    for (const st of live) for (const f of st.plan) if (!used.some((u) => u.color === f.color)) used.push({ name: nameOf(f), color: f.color });
    const tips = [
      t('Fidelidade de cor: diferença média ΔE {de} ({q}).', {
        de: num(dE, 1), q: t(dE < 6 ? 'ótima' : dE < 10 ? 'boa' : dE < 16 ? 'razoável' : 'baixa: tente outras cores ou mais regiões'),
      }),
      t('Altura de camada {lh} mm e primeira camada {fl} mm (as trocas dependem disso).', { lh: fmt(p.layerH), fl: fmt(p.firstLayer) }),
      t('Preenchimento 100%, sem suportes, imagem para cima.'),
      R > 1
        ? t('Cada região tem sua própria sequência de cores, então a mesma camada usa várias cores: imprima com AMS/multicolor ({n} filamentos). O 3MF já separa as peças por região e altura.', { n: used.length })
        : t('Com AMS/multi-filamento, o 3MF já separa as cores por altura. Sem AMS, pause e troque o filamento nas camadas indicadas.'),
      t('Altura total: {h} mm ({n} camadas).', { h: fmt(tab.top(tab.N)), n: tab.N }),
    ];
    const stepsText = [
      t('Pintura com filamento — ordem das cores'),
      t('Camada: {lh} mm | Primeira camada: {fl} mm | Altura total: {h} mm ({n} camadas)', { lh: p.layerH, fl: p.firstLayer, h: tab.top(tab.N), n: tab.N }),
      R > 1 ? t('{r} regiões de cor: requer impressão multicolor por camada (AMS). Filamentos: {list}.', { r: R, list: used.map((u) => u.name).join(', ') }) : '',
      ...live.flatMap((st) => [
        '',
        ...(R > 1 ? [t('Região {r} ({p}% da imagem):', { r: st.r + 1, p: Math.round(st.frac * 100) })] : []),
        ...st.plan.map((f, i) => (i === 0
          ? t('Camada 1 (0.00 mm): começar com {name} {color} (TD {td})', { name: nameOf(f), color: f.color.toUpperCase(), td: f.td })
          : t(R > 1 ? 'Camada {n} ({z} mm): {name} {color} (TD {td})' : 'Camada {n} ({z} mm): trocar para {name} {color} (TD {td})',
            { n: f.layer, z: f.z0.toFixed(2), name: nameOf(f), color: f.color.toUpperCase(), td: f.td }))),
      ]),
      '',
      t('Preenchimento 100%, sem suportes, imagem para cima.'),
    ].join('\n');

    // altura em que cada linha da lista começa (para a régua; só com uma região)
    const rowStarts = R === 1 && live[0]
      ? p.filaments.map((_, i) => { const f = live[0].plan.find((x) => x.row === i); return f ? f.z0 : null; })
      : null;

    return { parts, display, compare, steps, tips, stepsText, rowStarts, legend: used };
  },
};

/**
 * Região de cada célula da grade (maioria dos 4 cantos), sem "beliscões": duas células da mesma região
 * que só se tocam pela quina ganham uma vizinha, para cada região virar um sólido limpo.
 */
function cellRegions(reg, grid) {
  const { nx, ny, cols } = grid;
  const cell = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = reg[j * cols + i], b = reg[j * cols + i + 1], c = reg[(j + 1) * cols + i], d = reg[(j + 1) * cols + i + 1];
    cell[j * nx + i] = a === b || a === c || a === d ? a : b === c || b === d ? b : c === d ? c : a;
  }
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      const A = cell[j * nx + i], B = cell[j * nx + i + 1], C = cell[(j + 1) * nx + i], D = cell[(j + 1) * nx + i + 1];
      if (A === D && B !== A && C !== A) { cell[j * nx + i + 1] = A; changed = true; }
      else if (B === C && A !== B && D !== B) { cell[j * nx + i] = B; changed = true; }
    }
    if (!changed) break;
  }
  return cell;
}

/** Sólido de uma região montado direto das células: topo inclinado, paredes na borda e fundo. */
function cellSolid(M, grid, n, tab, cell, r) {
  const { W, H, nx, ny, cols } = grid;
  const X = (i) => -W / 2 + (i * W) / nx, Y = (j) => H / 2 - (j * H) / ny;
  const topId = new Int32Array(cols * grid.rows).fill(-1), botId = new Int32Array(cols * grid.rows).fill(-1);
  const verts = [], tris = [];
  const vT = (i, j) => { const k = j * cols + i; if (topId[k] < 0) { topId[k] = verts.length / 3; verts.push(X(i), Y(j), tab.top(n[k]) - 0.002); } return topId[k]; };
  const vB = (i, j) => { const k = j * cols + i; if (botId[k] < 0) { botId[k] = verts.length / 3; verts.push(X(i), Y(j), 0); } return botId[k]; };
  const inR = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && cell[j * nx + i] === r;
  const wall = (i0, j0, i1, j1) => { // borda de (i0,j0) a (i1,j1) no sentido horário visto de cima
    const P0 = vT(i0, j0), P1 = vT(i1, j1), B0 = vB(i0, j0), B1 = vB(i1, j1);
    tris.push(P0, B1, B0, P0, P1, B1);
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!inR(i, j)) continue;
    const a = vT(i, j), b = vT(i + 1, j), d = vT(i, j + 1), e = vT(i + 1, j + 1);
    tris.push(a, d, e, a, e, b);
    const ba = vB(i, j), bb = vB(i + 1, j), bd = vB(i, j + 1), be = vB(i + 1, j + 1);
    tris.push(ba, be, bd, ba, bb, be);
    if (!inR(i, j - 1)) wall(i, j, i + 1, j);
    if (!inR(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
    if (!inR(i, j + 1)) wall(i + 1, j + 1, i, j + 1);
    if (!inR(i - 1, j)) wall(i, j + 1, i, j);
  }
  if (!tris.length) return new M.Manifold();
  return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }));
}

/** Recorta um sólido no formato (cantos arredondados / furo). */
function clipToShape(M, solid, shape, tab) {
  if (!shape) return solid;
  const cutter = extrude(M, shape, -1, tab.top(tab.N) + 1);
  if (!cutter) { solid.delete(); return new M.Manifold(); }
  const out = solid.intersect(cutter);
  solid.delete(); cutter.delete();
  return out;
}

/** Relevo como malha fechada (grade do topo + paredes + fundo), recortado no formato escolhido. */
function heightSolid(M, grid, n, tab) {
  const { W, H, nx, ny, cols, rows } = grid;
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
    vp[k * 3 + 2] = tab.top(n[k]) - 0.002; // 2 µm abaixo: o topo nunca coincide com um plano de corte das faixas
  }
  perim.forEach((t, k) => { const b = (nTop + k) * 3; vp[b] = vp[t * 3]; vp[b + 1] = vp[t * 3 + 1]; vp[b + 2] = 0; });
  const center = nTop + np; // centro do fundo (z = 0)

  const tv = new Uint32Array((nx * ny * 2 + np * 3) * 3);
  let c = 0;
  const tri = (a, b, d) => { tv[c++] = a; tv[c++] = b; tv[c++] = d; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
    tri(a, d, e); tri(a, e, b);
  }
  for (let k = 0; k < np; k++) {
    const k1 = (k + 1) % np, P0 = perim[k], P1 = perim[k1], B0 = nTop + k, B1 = nTop + k1;
    tri(P0, B1, B0); tri(P0, P1, B1); tri(center, B0, B1);
  }
  return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: vp, triVerts: tv }));
}

function shapeRegion(W, H, p) {
  if (!(p.radius > 0) && !p.hole) return null;
  let r = roundRect(-W / 2, -H / 2, W / 2, H / 2, p.radius || 0);
  if (p.hole) r = difference(r, circle(0, H / 2 - p.holeM, p.holeD / 2));
  return r;
}

/** Geometria colorida para o visualizador: cada vértice com a cor da sua altura (nº de camadas). */
function previewGeometry(solid, curve, tab) {
  const g = toGeometry(solid);
  const pos = g.attributes.position.array;
  const col = new Float32Array(pos.length);
  const lin = curve.map(toLinear);
  for (let v = 0; v < pos.length; v += 3) {
    const z = pos[v + 2];
    const k = z < tab.fl * 0.5 ? 1 : Math.min(tab.N, Math.max(1, Math.round((z - tab.fl) / tab.lh) + 1));
    col[v] = lin[k * 3]; col[v + 1] = lin[k * 3 + 1]; col[v + 2] = lin[k * 3 + 2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const out = toCreasedNormals(g, Math.PI / 4);
  out.userData.keepNormals = true;
  return out;
}

/** Imagens RGBA (original e resultado previsto) na resolução da grade, com o formato aplicado. */
function compareImages(grid, reg, stacks, p) {
  const { cols: w, rows: h, W, H, rgb } = grid;
  const original = new Uint8ClampedArray(w * h * 4), result = new Uint8ClampedArray(w * h * 4);
  const r = Math.max(0, Math.min(p.radius || 0, W / 2, H / 2));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    const x = -W / 2 + (i / (w - 1)) * W, y = H / 2 - (j / (h - 1)) * H;
    let inside = true;
    if (r > 0) {
      const dx = Math.max(0, Math.abs(x) - (W / 2 - r)), dy = Math.max(0, Math.abs(y) - (H / 2 - r));
      inside = dx * dx + dy * dy <= r * r;
    }
    if (p.hole && Math.hypot(x, y - (H / 2 - p.holeM)) < p.holeD / 2) inside = false;
    const st = stacks[reg[k]] || stacks.find(Boolean);
    const a = inside ? 255 : 0;
    for (let c = 0; c < 3; c++) {
      original[k * 4 + c] = rgb[k * 3 + c] * 255;
      result[k * 4 + c] = st.curve[st.n[k] * 3 + c] * 255;
    }
    original[k * 4 + 3] = a; result[k * 4 + 3] = a;
  }
  return { w, h, original, result };
}
