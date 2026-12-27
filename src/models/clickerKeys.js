import { roundRect, rect, union, offset, fillHoles, fitInto, bbox, translate } from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { buildClicker, artFields, switchGroup, ringGroup, KEY, PITCH } from '../core/clicker.js';
import { fileSafe } from './common.js';

/** Linhas de teclas: quebra o texto a cada `max` letras e tira os espaços das pontas. */
const keyRows = (text, max) => String(text).split('\n').flatMap((line) => {
  const chars = [...line.trim()], out = [];
  for (let i = 0; i < chars.length; i += max) out.push(chars.slice(i, i + max));
  return out;
});

export default {
  id: 'clicker-keys',
  name: 'Teclado de letras',
  icon: 'keyboard',
  category: 'clickers',
  separable: false,
  description: 'Um mini teclado com uma tecla para cada letra do nome.',
  groups: [
    {
      title: 'Texto',
      fields: [
        { key: 'text', label: 'Texto', type: 'textarea', default: 'MARIA' },
        { key: 'perRow', label: 'Teclas por linha', type: 'range', min: 1, max: 12, step: 1, default: 10 },
        { key: 'font', label: 'Fonte', type: 'font', options: fontOptions, default: 'fredoka' },
        { key: 'size', label: 'Tamanho da letra', type: 'range', min: 4, max: 14, step: 0.5, unit: 'mm', default: 9 },
        ...artFields(),
      ],
    },
    {
      title: 'Formato',
      fields: [
        { key: 'caseShape', label: 'Formato', type: 'segmented', options: [{ value: 'rect', label: 'Retângulo' }, { value: 'rows', label: 'Segue as linhas' }], default: 'rect' },
        { key: 'margin', label: 'Largura da borda', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 2 },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 4 },
        { key: 'gap', label: 'Espaço entre as teclas', type: 'range', min: 0.6, max: 5, step: 0.05, unit: 'mm', default: PITCH - KEY },
        { key: 'keyRadius', label: 'Raio dos cantos das teclas', type: 'range', min: 0, max: 2, step: 0.1, unit: 'mm', default: 1.6 },
        { key: 'bevel', label: 'Chanfro da tampa', type: 'range', min: 0, max: 2, step: 0.2, unit: 'mm', default: 1 },
      ],
    },
    ringGroup(),
    switchGroup(),
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#2b2d42' },
        { key: 'colorCap', label: 'Teclas', type: 'color', default: '#ffffff' },
        { key: 'colorText', label: 'Letras', type: 'color', default: '#ef476f' },
      ],
    },
  ],

  filename: (p) => fileSafe('teclado_' + p.text),

  async build(p) {
    const font = await loadFont(p.font), step = KEY + p.gap;
    let rows = keyRows(p.text, p.perRow);
    if (!rows.length) rows = [[' ']]; // sem texto: uma tecla lisa
    const caps = [], cells = [];
    const side = KEY / 2;
    rows.forEach((row, j) => {
      const y = ((rows.length - 1) / 2 - j) * step, x0 = (-(row.length - 1) / 2) * step;
      const w = (row.length * step - p.gap) / 2;
      cells.push(rect(-w, y - step / 2 - 0.01, w, y + step / 2 + 0.01));
      row.forEach((ch, i) => {
        if (ch === ' ' && row.length > 1) return; // espaço: só a base
        const x = x0 + i * step, letter = fitInto(textRegion(font, ch, { size: p.size }).region, KEY - 3, KEY - 3);
        caps.push({
          outline: roundRect(x - side, y - side, x + side, y + side, p.keyRadius), switches: [[x, y]],
          name: 'Teclas', label: ch.trim() || undefined, colorKey: 'colorCap', bevel: p.bevel,
          art: [{ name: 'Letras', colorKey: 'colorText', region: translate(letter, x, y) }],
        });
      });
    });
    const keys = fillHoles(union(...cells)), b = bbox(keys);
    const plain = p.caseShape === 'rows' ? keys : rect(b.x0, b.y0, b.x1, b.y1);
    const m = p.margin, r = Math.min(p.radius, m + 3);
    // cantos com raio r, sempre sobrando parede em volta dos switches
    return buildClicker(p, { base: offset(offset(plain, m - r), r), caps });
  },
};
