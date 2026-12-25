import { t } from '../i18n.js';
// Chaveiro flor: pétalas ao redor de um miolo, com o nome no centro (3 cores).
import { union, difference, circle, ellipse, polygon, closing, fitInto, translate, bbox, isEmpty } from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import { addLoop, textFields, holeFields, loopFromParams, layeredWithHole } from '../core/features.js';
import { layered } from '../core/mesh.js';
import { textureFields, textureColors, decorator } from '../core/texture.js';
import { fileSafe } from './common.js';

/** Pétala apontando no ângulo `a`, entre os raios r0 e r1, com meia-largura w. */
function petal(shape, a, r0, r1, w) {
  const rl = (r1 - r0) / 2, d = r0 + rl;
  if (shape === 'round') return ellipse(Math.cos(a) * d, Math.sin(a) * d, rl, w, a, 48);
  // gota: base arredondada perto do miolo e ponta para fora
  const pts = [];
  const n = 36;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = Math.cos(t), y = Math.sin(t);
    // estreita a metade externa (x > 0) para formar a ponta
    const k = shape === 'pointed' ? (x > 0 ? 1 - 0.85 * x * x : 1) : 1;
    const px = d + x * rl, py = y * w * k;
    pts.push([px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)]);
  }
  return polygon(pts);
}

/** Partes que a aba Estilizar alcança. */
const STYLED = [{ id: 'petals', label: 'Pétalas' }, { id: 'center', label: 'Miolo', show: (p) => p.centerT > 0 }, { id: 'text', label: 'Texto' }];

export default {
  id: 'flower',
  name: 'Flor',
  icon: 'flower-2',
  description: 'Nome no miolo de uma flor, com pétalas e miolo em cores diferentes.',
  groups: [
    {
      title: 'Texto',
      fields: [
        ...textFields({ text: 'Lia', font: 'fredoka', size: 8, multiline: false, lineHeight: false }),
        { key: 'fit', label: 'Ajustar texto ao miolo', type: 'toggle', default: true },
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 3, step: 0.1, unit: 'mm', default: 0.8 },
      ],
    },
    {
      title: 'Flor',
      fields: [
        { key: 'diameter', label: 'Diâmetro da flor', type: 'range', min: 25, max: 90, step: 0.5, unit: 'mm', default: 50 },
        { key: 'petals', label: 'Número de pétalas', type: 'range', min: 4, max: 14, step: 1, default: 6 },
        { key: 'petalShape', label: 'Pétala', type: 'segmented', options: [
          { value: 'round', label: 'Redonda' }, { value: 'pointed', label: 'Pontuda' },
        ], default: 'round' },
        { key: 'petalW', label: 'Largura das pétalas', type: 'range', min: 0.4, max: 1.4, step: 0.05, unit: '×', default: 1 },
        { key: 'center', label: 'Tamanho do miolo', type: 'range', min: 0.3, max: 0.75, step: 0.01, unit: '×', default: 0.5 },
        { key: 'baseT', label: 'Espessura das pétalas', type: 'range', min: 1, max: 6, step: 0.1, unit: 'mm', default: 2.4 },
        { key: 'centerT', label: 'Altura do miolo', type: 'range', min: 0, max: 3, step: 0.1, unit: 'mm', default: 0.8 },
        { key: 'rotation', label: 'Rotação das pétalas', type: 'range', min: 0, max: 60, step: 1, unit: '°', default: 0 },
      ],
    },
    { title: 'Estilizar', fields: textureFields(STYLED) },
    { title: 'Furo', fields: holeFields({ position: 'top', mode: 'simple', diameter: 4, wall: 2 }) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorPetals', label: 'Pétalas', type: 'color', default: '#ff8fab' },
        ...textureColors(STYLED),
        { key: 'colorCenter', label: 'Miolo', type: 'color', default: '#ffd166' },
        { key: 'colorText', label: 'Texto', type: 'color', default: '#7b2cbf' },
      ],
    },
  ],

  filename: (p) => fileSafe(t('flor') + '_' + p.text),

  async build(p) {
    const font = await loadFont(p.font);
    const R = p.diameter / 2, rc = R * p.center;
    const n = Math.round(p.petals);
    const r0 = rc * 0.45;
    const gap = (2 * Math.PI * (r0 + (R - r0) / 2)) / n; // arco disponível por pétala
    const w = Math.min((R - r0) / 2, gap * 0.62) * p.petalW;
    const rot = (p.rotation * Math.PI) / 180 + Math.PI / 2;
    const petals = [];
    for (let i = 0; i < n; i++) petals.push(petal(p.petalShape, rot + (i / n) * Math.PI * 2, r0, R, w));
    const core = circle(0, 0, rc, 96);
    const flower = closing(union(core, ...petals), 0.6);

    let text = textRegion(font, p.text, { size: p.size, spacing: p.spacing }).region;
    if (!isEmpty(text)) {
      const b = bbox(text);
      text = p.fit ? fitInto(text, rc * 1.7, rc * 1.15) : translate(text, -b.cx, -b.cy);
    }

    const loop = addLoop(flower, loopFromParams(p));
    const coreTop = difference(core, loop.hole);
    const textTop = difference(text, loop.hole);
    const z = p.baseT, zc = z + p.centerT;
    // sem altura no miolo, a face das pétalas é a flor inteira
    const face = difference(flower, p.centerT > 0 ? union(core, text) : text);
    const deco = decorator(p, STYLED, { center: { cx: 0, cy: 0 }, loop });
    const onPetals = deco.apply('petals', { face, top: z, deepest: z - 0.6 });
    const onCenter = deco.apply('center', { face: difference(coreTop, text), top: zc, deepest: p.centerT });
    const onText = deco.apply('text', { face: textTop, top: zc + p.textDepth, deepest: p.textDepth });
    const { parts: texture, draw } = await deco.finish();
    return {
      draw,
      parts: [
        { name: 'Pétalas', colorKey: 'colorPetals', color: p.colorPetals,
          geometry: await layeredWithHole(onPetals.style([{ region: loop.base, z0: 0, z1: z }]), loop.cut, 0, z) },
        { name: 'Miolo', colorKey: 'colorCenter', color: p.colorCenter, geometry: await layered(onCenter.style([{ region: coreTop, z0: z, z1: zc }])) },
        { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: await layered(onText.style([{ region: textTop, z0: zc, z1: zc + p.textDepth }])) },
        ...texture,
      ],
    };
  },
};
