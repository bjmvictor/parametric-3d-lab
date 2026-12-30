import { roundRect, rect, union, offset, closing, fillHoles, fitInto, bbox, translate } from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { buildClicker, artFields, capFields, baseGroup, switchGroup, ringGroup, wallPad, KEY, PITCH } from '../core/clicker.js';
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
        ...capFields({ taper: 2, bevel: 1.4, capT: 3 }),
        { key: 'gap', label: 'Espaço entre as teclas', type: 'range', min: 0.6, max: 8, step: 0.05, unit: 'mm', default: 2.6 },
        { key: 'keyRadius', label: 'Raio dos cantos das teclas', type: 'range', min: 0, max: 2, step: 0.1, unit: 'mm', default: 1.6 },
      ],
    },
    baseGroup({ also: (v) => ({ gap: v === 'recessed' ? 2.6 : PITCH - KEY }), size: [
      { key: 'caseShape', label: 'Formato', type: 'segmented', options: [{ value: 'rect', label: 'Retângulo' }, { value: 'rows', label: 'Segue as linhas' }], default: 'rect' },
      { key: 'margin', label: 'Largura da parede da base', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 2.4 },
      { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 4, show: (p) => !p.split },
      { key: 'split', label: 'Divisão entre as teclas', type: 'toggle', default: true },
      { key: 'splitDepth', label: 'Profundidade da divisão', type: 'range', min: 0.3, max: 4, step: 0.1, unit: 'mm', default: 1.6, show: (p) => p.split },
    ] }),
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
    const caps = [], cells = [], lobes = [];
    const side = KEY / 2, outline = roundRect(-side, -side, side, side, p.keyRadius), m = p.margin + wallPad(p);
    const top = KEY - 2 * (p.taper + p.bevel) - 1, longest = (Math.max(...rows.map((r) => r.length)) - 1) / 2 * step;
    rows.forEach((row, j) => {
      const y = ((rows.length - 1) / 2 - j) * step, x0 = (-(row.length - 1) / 2) * step;
      const w = (row.length * step - p.gap) / 2;
      cells.push(rect(-w, y - step / 2 - 0.01, w, y + step / 2 + 0.01));
      row.forEach((ch, i) => {
        const x = x0 + i * step;
        // no retângulo, as teclas das pontas de uma linha curta alargam a base até a borda
        const wide = p.caseShape === 'rect' ? longest + x0 : 0;
        lobes.push([x - side - (i ? 0 : wide), y - side, x + side + (i < row.length - 1 ? 0 : wide), y + side]);
        if (ch === ' ' && row.length > 1) return; // espaço: só a base
        const letter = fitInto(textRegion(font, ch, { size: p.size }).region, Math.max(5, top), Math.max(5, top));
        caps.push({
          outline, switches: [[0, 0]], at: [x, y], taper: p.taper,
          name: 'Teclas', label: ch.trim() || undefined, colorKey: 'colorCap', bevel: p.bevel,
          art: [{ name: 'Letras', colorKey: 'colorText', region: letter }],
        });
      });
    });
    const keys = fillHoles(union(...cells)), b = bbox(keys);
    const plain = p.caseShape === 'rows' ? keys : rect(b.x0, b.y0, b.x1, b.y1);
    if (p.split) {
      // um bloco arredondado por tecla: onde dois se encontram, a parede faz uma curva para dentro com a profundidade pedida
      const over = Math.max(0, m - p.gap / 2), dip = (r) => (r > over ? r - Math.sqrt(r * r - (r - over) ** 2) : 0);
      let r = 1;
      while (r < m + 7 && dip(r) < Math.min(p.splitDepth, m)) r += 0.1;
      const blocks = lobes.map(([x, y, u, v]) => roundRect(x - m, y - m, u + m, v + m, r));
      return buildClicker(p, { base: fillHoles(closing(union(plain, ...blocks), 1.2)), caps });
    }
    const r = Math.min(p.radius, m + 3); // sempre sobra parede em volta dos switches
    return buildClicker(p, { base: offset(offset(plain, m - r), r), caps });
  },
};
