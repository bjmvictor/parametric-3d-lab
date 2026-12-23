import { union, difference, offset, bbox, translate, fillHoles } from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { addLoop, buildBase, holeFields, loopFromParams, layeredWithHole } from '../core/features.js';
import { layered } from '../core/mesh.js';
import { fileSafe } from './common.js';

/** Sem borda: desligada ou com largura 0 (initStyle 'bare' = projetos antigos). */
const isBare = (p) => !p.useBorder || p.border <= 0 || p.initStyle === 'bare';

export default {
  id: 'initial',
  name: 'Nome com inicial',
  icon: 'case-upper',
  description: 'Letra inicial grande com o nome sobreposto.',
  groups: [
    {
      title: 'Inicial',
      fields: [
        { key: 'initial', label: 'Letra (vazio = 1ª letra do nome)', type: 'text', default: '', maxLength: 2 },
        { key: 'initFont', label: 'Fonte', type: 'font', options: fontOptions, default: 'titan-one' },
        { key: 'initSize', label: 'Altura da letra', type: 'range', min: 10, max: 70, step: 0.5, unit: 'mm', default: 34 },
        { key: 'initDepth', label: 'Profundidade', type: 'range', min: 0.2, max: 5, step: 0.1, unit: 'mm', default: 1.0 },
      ],
    },
    {
      title: 'Nome',
      fields: [
        { key: 'text', label: 'Nome', type: 'text', default: 'Sofia' },
        { key: 'font', label: 'Fonte', type: 'font', options: fontOptions, default: 'pacifico' },
        { key: 'size', label: 'Altura da letra', type: 'range', min: 3, max: 30, step: 0.5, unit: 'mm', default: 10 },
        { key: 'spacing', label: 'Espaçamento da letra', type: 'range', min: -3, max: 6, step: 0.1, unit: 'mm', default: 0 },
        { key: 'nameY', label: 'Posição vertical', type: 'range', min: -1, max: 1, step: 0.01, default: -0.25 },
        { key: 'nameOutline', label: 'Contorno do nome', type: 'range', min: 0, max: 4, step: 0.1, unit: 'mm', default: 1.2 },
        { key: 'nameDepth', label: 'Profundidade', type: 'range', min: 0.2, max: 6, step: 0.1, unit: 'mm', default: 2.0 },
      ],
    },
    {
      title: 'Base',
      fields: [
        { key: 'baseType', label: 'Formato', type: 'chips', options: [
          { value: 'bubble', label: 'Bolha' }, { value: 'outline', label: 'Contorno' },
          { value: 'circle', label: 'Círculo' }, { value: 'tag', label: 'Tag' },
        ], default: 'outline', show: (p) => !isBare(p) },
        { key: 'useBorder', label: 'Borda ao redor', type: 'toggle', default: true },
        { key: 'border', label: 'Largura da borda', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 2.5, show: (p) => p.useBorder },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 15, step: 0.1, unit: 'mm', default: 4, show: (p) => !isBare(p) && p.baseType === 'tag' },
        { key: 'bareHint', type: 'note', text: 'Sem borda: a própria letra é o fundo da peça, só o nome ganha contorno e a argola fica da cor da inicial.',
          show: (p) => isBare(p) },
        { key: 'baseT', label: 'Espessura da base', type: 'range', min: 0.8, max: 8, step: 0.1, unit: 'mm', default: 2.4 },
      ],
    },
    { title: 'Furo', fields: holeFields({ position: 'top' }) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#ffffff' },
        { key: 'colorInit', label: 'Inicial', type: 'color', default: '#ef476f' },
        { key: 'colorName', label: 'Nome', type: 'color', default: '#073b4c' },
      ],
    },
  ],

  filename: (p) => fileSafe(p.text),

  async build(p) {
    const [fi, fn] = await Promise.all([loadFont(p.initFont), loadFont(p.font)]);
    const letter = (p.initial || p.text || 'A').trim().charAt(0).toUpperCase() || 'A';
    const init = textRegion(fi, letter, { size: p.initSize }).region;
    const ib = bbox(init);
    const nameT = textRegion(fn, p.text, { size: p.size, spacing: p.spacing });
    const name = translate(nameT.region, 0, (p.nameY * ib.h) / 2);
    const nameOut = p.nameOutline > 0 ? fillHoles(offset(name, p.nameOutline)) : name;

    const bare = isBare(p);
    let base = bare
      ? union(init, nameOut) // a letra é o próprio fundo: sem borda ao redor
      : buildBase(union(init, nameOut), {
        type: p.baseType === 'bubble' ? 'bubble' : p.baseType, border: p.border, bubble: 2.5, radius: p.radius,
      });
    const loop = addLoop(base, loopFromParams(p));
    base = loop.base;

    const holeClear = offset(loop.hole, 0.5);
    const initTop = difference(difference(init, nameOut), holeClear);
    const ring = difference(difference(nameOut, name), holeClear);
    const nameTop = difference(name, holeClear);
    const z = p.baseT;
    if (bare) {
      // a letra vai do chão ao topo na cor dela, junto com a argola; a base fica só sob o nome (contorno)
      const ringArea = difference(base, union(init, nameOut));
      const letter = difference(union(difference(init, nameOut), ringArea), loop.hole);
      const under = difference(base, letter);
      return [
        {
          name: 'Base', colorKey: 'colorBase', color: p.colorBase,
          geometry: await layeredWithHole([{ region: under, z0: 0, z1: z }, { region: ring, z0: z, z1: z + p.nameDepth }], loop.cut, 0, z),
        },
        {
          name: 'Inicial', colorKey: 'colorInit', color: p.colorInit,
          geometry: await layeredWithHole([{ region: letter, z0: 0, z1: z + p.initDepth }], loop.cut, 0, z),
        },
        { name: 'Nome', colorKey: 'colorName', color: p.colorName, geometry: await layered([{ region: nameTop, z0: z, z1: z + p.nameDepth }]) },
      ];
    }
    return [
      {
        name: 'Base', colorKey: 'colorBase', color: p.colorBase,
        geometry: await layeredWithHole([{ region: base, z0: 0, z1: z }, { region: ring, z0: z, z1: z + p.nameDepth }], loop.cut, 0, z),
      },
      { name: 'Inicial', colorKey: 'colorInit', color: p.colorInit, geometry: await layered([{ region: initTop, z0: z, z1: z + p.initDepth }]) },
      { name: 'Nome', colorKey: 'colorName', color: p.colorName, geometry: await layered([{ region: nameTop, z0: z, z1: z + p.nameDepth }]) },
    ];
  },
};
