import { difference } from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import {
  BASE_OPTIONS, STYLE_OPTIONS, buildBase, addLoop, styledParts, connectors,
  textFields, iconFields, holeFields, loopFromParams,
} from '../core/features.js';
import { withIcon, fileSafe } from './common.js';

export default {
  id: 'name',
  name: 'Chaveiro de nome',
  icon: 'type',
  description: 'Nome em relevo sobre uma base com argola.',
  groups: [
    {
      title: 'Texto',
      fields: [
        ...textFields({ text: 'Maria', font: 'pacifico', size: 12 }),
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 5, step: 0.1, unit: 'mm', default: 1.2 },
        { key: 'style', label: 'Estilo', type: 'segmented', options: STYLE_OPTIONS, default: 'raised' },
      ],
    },
    {
      title: 'Base',
      fields: [
        { key: 'baseType', label: 'Formato', type: 'chips', options: BASE_OPTIONS, default: 'outline' },
        { key: 'border', label: 'Largura da borda', type: 'range', min: 0.5, max: 12, step: 0.1, unit: 'mm', default: 2 },
        { key: 'bubble', label: 'Tamanho das bolhas', type: 'range', min: 0.8, max: 8, step: 0.1, unit: 'mm', default: 3, show: (p) => p.baseType === 'bubble' },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 15, step: 0.1, unit: 'mm', default: 3, show: (p) => p.baseType === 'tag' || p.baseType === 'badge' },
        { key: 'waveAmp', label: 'Altura da onda', type: 'range', min: 0.2, max: 5, step: 0.1, unit: 'mm', default: 0.5, show: (p) => p.baseType === 'wave' },
        { key: 'waveCount', label: 'Número de ondas', type: 'range', min: 1, max: 12, step: 1, default: 2, show: (p) => p.baseType === 'wave' },
        { key: 'baseT', label: 'Espessura da base', type: 'range', min: 0.8, max: 8, step: 0.1, unit: 'mm', default: 2.4 },
      ],
    },
    { title: 'Ícone', fields: iconFields({ icon: 'none' }) },
    { title: 'Furo', fields: holeFields({ position: 'left', mode: 'ring', diameter: 3.5}) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#2b2d42' },
        { key: 'colorText', label: 'Texto / ícone', type: 'color', default: '#ffd166' },
      ],
    },
  ],

  filename: (p) => fileSafe(p.text),

  async build(p) {
    const font = await loadFont(p.font);
    const text = textRegion(font, p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight });
    const { content, lines } = withIcon(text, p);
    let base = buildBase(content, {
      type: p.baseType, border: p.border, bubble: p.bubble, radius: p.radius,
      waveAmp: p.waveAmp, waveCount: p.waveCount, bars: connectors(lines, p.size),
    });
    const loop = addLoop(base, loopFromParams(p));
    base = loop.base;
    const top = difference(content, loop.hole);
    const parts = await styledParts(base, top, { style: p.style, baseT: p.baseT, topT: p.textDepth, cut: loop.cut });
    return [
      { name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry: parts.base },
      { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: parts.top },
    ];
  },
};
