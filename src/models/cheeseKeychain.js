import { t } from '../i18n.js';
// Chaveiro queijo: nome em relevo sobre um "queijo" cheio de furos e mordidas na borda.
import {
  union, difference, intersection, offset, fillHoles, circle, polygon, roundRect, opening, bbox, isEmpty,
} from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import { addLoop, textFields, holeFields, loopFromParams, layeredWithHole, connectors } from '../core/features.js';
import { layered } from '../core/mesh.js';
import { fileSafe } from './common.js';

/** Gerador pseudoaleatório com semente (mesma semente = mesmos furos). */
function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const area = (r) => r.reduce((s, path) => {
  let a = 0;
  for (let i = 0; i < path.length; i++) { const p = path[i], q = path[(i + 1) % path.length]; a += p.X * q.Y - q.X * p.Y; }
  return s + a / 2;
}, 0);

function cheeseShape(type, content, border, radius) {
  const b0 = bbox(content);
  const x0 = b0.x0 - border, x1 = b0.x1 + border, y0 = b0.y0 - border, y1 = b0.y1 + border;
  switch (type) {
    case 'outline': return fillHoles(offset(content, border));
    case 'wedge': {
      // fatia: lado esquerdo inclinado, como uma fatia de queijo vista de frente
      const h = y1 - y0;
      return opening(polygon([[x0 - h * 0.7, y0], [x1, y0], [x1, y1], [x0, y1]]), Math.min(radius, h / 3));
    }
    case 'block':
    default:
      return roundRect(x0, y0, x1, y1, radius);
  }
}

export default {
  id: 'cheese',
  name: 'Queijo',
  icon: 'cheese',
  description: 'Nome sobre um queijo com furos aleatórios e mordidas na borda.',
  // padrões antigos: os links guardam só o que difere deles, então os já compartilhados continuam iguais
  linkBase: { text: 'Queijo', shape: 'wedge', holes: 14, bites: 3, through: false, seed: 7 },
  groups: [
    {
      title: 'Texto',
      fields: [
        ...textFields({ text: 'Pedro', font: 'luckiest-guy', size: 10 }),
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 4, step: 0.1, unit: 'mm', default: 1.2 },
      ],
    },
    {
      title: 'Queijo',
      fields: [
        { key: 'shape', label: 'Formato', type: 'chips', options: [
          { value: 'block', label: 'Bloco' }, { value: 'wedge', label: 'Fatia' }, { value: 'outline', label: 'Contorno' },
        ], default: 'block' },
        { key: 'border', label: 'Margem ao redor do texto', type: 'range', min: 2, max: 20, step: 0.5, unit: 'mm', default: 7 },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 3, show: (p) => p.shape !== 'outline' },
        { key: 'baseT', label: 'Espessura', type: 'range', min: 1.2, max: 8, step: 0.1, unit: 'mm', default: 3 },
      ],
    },
    {
      title: 'Furos do queijo',
      fields: [
        { key: 'holes', label: 'Quantidade de furos', type: 'range', min: 0, max: 40, step: 1, default: 20 },
        { key: 'holeMin', label: 'Furo menor', type: 'range', min: 0.8, max: 6, step: 0.1, unit: 'mm', default: 1.2 },
        { key: 'holeMax', label: 'Furo maior', type: 'range', min: 1, max: 10, step: 0.1, unit: 'mm', default: 3 },
        { key: 'bites', label: 'Mordidas na borda', type: 'range', min: 0, max: 10, step: 1, default: 4 },
        { key: 'through', label: 'Furos vazados', type: 'toggle', default: true },
        { key: 'floor', label: 'Fundo dos furos', type: 'range', min: 0.4, max: 4, step: 0.1, unit: 'mm', default: 1, show: (p) => !p.through },
        { key: 'seed', label: 'Variação (sorteio)', type: 'range', min: 1, max: 100, step: 1, default: 21 },
      ],
    },
    { title: 'Furo', fields: holeFields({ position: 'left', diameter: 4.5, wall: 2 }) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Queijo', type: 'color', default: '#ffc93c' },
        { key: 'colorText', label: 'Texto', type: 'color', default: '#8a4b08' },
      ],
    },
  ],

  filename: (p) => fileSafe(t('queijo') + '_' + p.text),

  async build(p) {
    const font = await loadFont(p.font);
    const t = textRegion(font, p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight });
    const content = t.region;
    let shape = cheeseShape(p.shape, isEmpty(content) ? circle(0, 0, 5) : content, p.border, p.radius);
    if (p.shape === 'outline' && shape.length > 1) shape = fillHoles(union(shape, offset(connectors(t.lines, p.size), 1.2)));
    const loop = addLoop(shape, loopFromParams(p));

    // áreas proibidas: texto (com folga) e argola
    const keep = union(offset(content, 1.2), loop.hole.length ? offset(loop.hole, p.holeWall + 1.2) : []);
    const rand = rng(p.seed);
    const b = bbox(shape);
    const lo = Math.min(p.holeMin, p.holeMax), hi = Math.max(p.holeMin, p.holeMax);
    const placed = [];
    const free = (x, y, r) => placed.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + r + 0.8);

    // mordidas: círculos centrados na borda externa, comendo um pedaço do queijo
    const bites = [];
    for (let i = 0, tries = 0; i < p.bites && tries < 300; tries++) {
      const r = hi * (1 + rand() * 0.8);
      const x = b.x0 + rand() * b.w, y = b.y0 + rand() * b.h;
      const c = circle(x, y, r, 40);
      if (!isEmpty(intersection(c, keep)) || !free(x, y, r)) continue;
      // precisa cruzar a borda: parte dentro, parte fora (parece mordida, não buraco)
      const inside = area(intersection(c, shape)) / area(c);
      if (inside > 0.55 || inside < 0.2) continue;
      bites.push(c); placed.push({ x, y, r }); i++;
    }

    // furos internos: totalmente dentro, com parede mínima até a borda
    const holes = [];
    const inner = offset(difference(shape, union(...bites)), -0.9);
    for (let i = 0, tries = 0; i < p.holes && tries < 1500; tries++) {
      const r = lo + rand() * (hi - lo);
      const x = b.x0 + rand() * b.w, y = b.y0 + rand() * b.h;
      if (!free(x, y, r)) continue;
      const c = circle(x, y, r, 32);
      if (!isEmpty(difference(c, inner)) || !isEmpty(intersection(c, keep))) continue;
      holes.push(c); placed.push({ x, y, r }); i++;
    }

    const base = difference(loop.base, union(...bites));
    const holeR = union(...holes);
    const z = p.baseT;
    const layers = p.through || !holes.length
      ? [{ region: difference(base, holeR), z0: 0, z1: z }]
      : [{ region: base, z0: 0, z1: Math.min(p.floor, z - 0.4) }, { region: difference(base, holeR), z0: Math.min(p.floor, z - 0.4), z1: z }];
    return [
      { name: 'Queijo', colorKey: 'colorBase', color: p.colorBase, geometry: await layeredWithHole(layers, loop.cut, 0, z) },
      { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: await layered([{ region: difference(content, loop.hole), z0: z, z1: z + p.textDepth }]) },
    ];
  },
};
