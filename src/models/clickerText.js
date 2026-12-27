import { offset, isEmpty } from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import { BASE_OPTIONS, buildBase, connectors, textFields, iconFields } from '../core/features.js';
import { buildClicker, coverSwitches, artFields, capFields, baseGroup, lipField, switchGroup, ringGroup, wallPad } from '../core/clicker.js';
import { withIcon, fileSafe } from './common.js';

export default {
  id: 'clicker-text',
  name: 'Clicker de texto',
  icon: 'type',
  category: 'clickers',
  separable: false, // já sai em peças
  description: 'Um texto que clica: base com o switch e tampa com o nome.',
  groups: [
    { title: 'Texto', fields: [...textFields({ text: 'CLICK', font: 'luckiest-guy', size: 14, spacing: 0.3 }), ...artFields()] },
    {
      title: 'Formato',
      fields: [
        { key: 'baseType', label: 'Formato', type: 'chips', options: BASE_OPTIONS.filter((o) => o.value !== 'wave'), default: 'outline' },
        { key: 'border', label: 'Largura da borda', type: 'range', min: 1.5, max: 12, step: 0.1, unit: 'mm', default: 3 },
        { key: 'bubble', label: 'Tamanho das bolhas', type: 'range', min: 0.8, max: 8, step: 0.1, unit: 'mm', default: 3, show: (p) => p.baseType === 'bubble' },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 15, step: 0.1, unit: 'mm', default: 4, show: (p) => p.baseType === 'tag' || p.baseType === 'badge' },
        ...capFields(),
        { key: 'switches', label: 'Quantidade de switches', type: 'range', min: 1, max: 4, step: 1, default: 1 },
      ],
    },
    { title: 'Ícone', fields: iconFields({ icon: 'none', iconPos: 'left' }) },
    baseGroup({ size: [lipField()] }),
    ringGroup(),
    switchGroup(),
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#1b1b1f' },
        { key: 'colorCap', label: 'Tampa', type: 'color', default: '#06d6a0' },
        { key: 'colorText', label: 'Texto / ícone', type: 'color', default: '#ffffff' },
      ],
    },
  ],

  filename: (p) => fileSafe('clicker_' + p.text),

  async build(p) {
    const text = textRegion(await loadFont(p.font), p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight });
    const { content, lines } = withIcon(text, p);
    // a borda cresce com o afunilamento, para o texto caber no topo
    const border = Math.max(p.border, p.taper + p.bevel + 0.6);
    const shape = isEmpty(content) ? [] : buildBase(content, { type: p.baseType, border, bubble: p.bubble, radius: p.radius, bars: connectors(lines, p.size) });
    // switches espalhados na largura do texto, sem ficarem um em cima do outro
    const xs = lines.length ? [Math.min(...lines.map((l) => l.x0)), Math.max(...lines.map((l) => l.x1))] : [0, 0];
    const n = p.switches, step = Math.max(20, (xs[1] - xs[0]) / n), mid = (xs[0] + xs[1]) / 2;
    const switches = Array.from({ length: n }, (_, i) => [mid + (i - (n - 1) / 2) * step, 0]);
    const outline = coverSwitches(shape, switches);
    return buildClicker(p, {
      base: offset(outline, p.lip + wallPad(p)),
      caps: [{ outline, switches, name: 'Tampa', colorKey: 'colorCap', taper: p.taper, bevel: p.bevel, art: [{ name: 'Texto', colorKey: 'colorText', region: content }] }],
    });
  },
};
