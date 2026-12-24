import { roundRect, difference, offset, bbox, translate, fitInto, union, isEmpty } from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { styledParts, STYLE_OPTIONS } from '../core/features.js';
import { fileSafe } from './common.js';

/** Desloca a fenda sem deixá-la sair da etiqueta: sobra sempre uma parede mínima até a borda. */
function moveSlot(slot, dx, dy, base) {
  if (!dx && !dy) return slot;
  const wall = 1.5, area = bbox(offset(base, -wall)), b = bbox(slot);
  const clamp = (d, lo, hi) => (lo > hi ? 0 : Math.min(hi, Math.max(lo, d)));
  let x = clamp(dx, area.x0 - b.x0, area.x1 - b.x1), y = clamp(dy, area.y0 - b.y0, area.y1 - b.y1);
  // cantos arredondados: recua em direção ao centro até caber
  const inner = offset(base, -wall + 0.01);
  for (let i = 0; i < 80 && !isEmpty(difference(translate(slot, x, y), inner)); i++) {
    x += (-b.cx - x) * 0.03;
    y += (-b.cy - y) * 0.03;
  }
  return translate(slot, x, y);
}

export default {
  id: 'luggage',
  name: 'Tag de bagagem',
  icon: 'luggage',
  description: 'Etiqueta de mala com fenda para a alça.',
  groups: [
    {
      title: 'Texto',
      fields: [
        { key: 'text', label: 'Texto (uma linha por linha)', type: 'textarea', default: 'JOÃO SILVA\n(81) 99999-0000\nRecife - PE' },
        { key: 'font', label: 'Fonte', type: 'font', options: fontOptions, default: 'roboto' },
        { key: 'size', label: 'Tamanho da letra', type: 'range', min: 2, max: 15, step: 0.25, unit: 'mm', default: 5 },
        { key: 'spacing', label: 'Espaçamento da letra', type: 'range', min: -2, max: 4, step: 0.1, unit: 'mm', default: 0.2 },
        { key: 'lineHeight', label: 'Espaçamento entre linhas', type: 'range', min: 0.6, max: 2, step: 0.05, unit: '×', default: 1 },
        { key: 'align', label: 'Alinhamento', type: 'segmented', options: [
          { value: 'left', label: 'Esquerda' }, { value: 'center', label: 'Centro' }, { value: 'right', label: 'Direita' },
        ], default: 'center' },
        { key: 'fit', label: 'Ajustar texto à etiqueta', type: 'toggle', default: true },
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 3, step: 0.1, unit: 'mm', default: 0.8 },
        { key: 'style', label: 'Estilo', type: 'segmented', options: STYLE_OPTIONS, default: 'raised' },
      ],
    },
    {
      title: 'Etiqueta',
      fields: [
        { key: 'width', label: 'Largura', type: 'range', min: 40, max: 120, step: 1, unit: 'mm', default: 80 },
        { key: 'height', label: 'Altura', type: 'range', min: 25, max: 80, step: 1, unit: 'mm', default: 45 },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 20, step: 0.5, unit: 'mm', default: 6 },
        { key: 'baseT', label: 'Espessura', type: 'range', min: 1.2, max: 6, step: 0.1, unit: 'mm', default: 2.4 },
        { key: 'border', label: 'Moldura em relevo', type: 'range', min: 0, max: 5, step: 0.1, unit: 'mm', default: 1.5 },
      ],
    },
    {
      title: 'Fenda',
      fields: [
        { key: 'slotW', label: 'Comprimento da fenda', type: 'range', min: 5, max: 40, step: 0.5, unit: 'mm', default: 22 },
        { key: 'slotH', label: 'Largura da fenda', type: 'range', min: 2, max: 10, step: 0.1, unit: 'mm', default: 4.5 },
        { key: 'slotPos', label: 'Posição', type: 'segmented', options: [
          { value: 'left', label: 'Esquerda' }, { value: 'top', label: 'Topo' },
        ], default: 'left' },
        { key: 'slotX', label: 'Posição X (horizontal)', type: 'range', min: -110, max: 110, step: 0.1, unit: 'mm', default: 0 },
        { key: 'slotZ', label: 'Posição Z (vertical)', type: 'range', min: -75, max: 75, step: 0.1, unit: 'mm', default: 0 },
      ],
    },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#ff9f1c' },
        { key: 'colorText', label: 'Texto / moldura', type: 'color', default: '#1d3557' },
      ],
    },
  ],

  filename: (p) => fileSafe('tag_' + String(p.text).split('\n')[0]),

  async build(p) {
    const font = await loadFont(p.font);
    const W = p.width, H = p.height;
    const base0 = roundRect(-W / 2, -H / 2, W / 2, H / 2, p.radius);
    const m = 3; // margem da fenda
    const slot0 = p.slotPos === 'top'
      ? roundRect(-p.slotW / 2, H / 2 - m - p.slotH, p.slotW / 2, H / 2 - m, p.slotH / 2)
      : roundRect(-W / 2 + m, -p.slotW / 2, -W / 2 + m + p.slotH, p.slotW / 2, p.slotH / 2);
    const slot = moveSlot(slot0, p.slotX || 0, p.slotZ || 0, base0);
    const base = difference(base0, slot);

    // área livre para o texto
    const inset = p.border + 2.5;
    let ax0 = -W / 2 + inset, ax1 = W / 2 - inset, ay0 = -H / 2 + inset, ay1 = H / 2 - inset;
    // o texto fica no lado com mais espaço em relação à fenda
    const sb = bbox(slot);
    if (p.slotPos === 'top') { if (sb.cy >= -0.01) ay1 = sb.y0 - inset; else ay0 = sb.y1 + inset; }
    else if (sb.cx <= 0.01) ax0 = sb.x1 + inset; else ax1 = sb.x0 - inset;

    let text = textRegion(font, p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight, align: p.align }).region;
    text = p.fit ? fitInto(text, ax1 - ax0, ay1 - ay0) : text;
    const tb = bbox(text);
    const tx = p.align === 'left' ? ax0 - tb.x0 : p.align === 'right' ? ax1 - tb.x1 : (ax0 + ax1) / 2 - tb.cx;
    text = translate(text, tx, (ay0 + ay1) / 2 - tb.cy);

    let top = text;
    if (p.border > 0) {
      const fr = difference(
        roundRect(-W / 2 + 1, -H / 2 + 1, W / 2 - 1, H / 2 - 1, Math.max(0, p.radius - 1)),
        roundRect(-W / 2 + 1 + p.border, -H / 2 + 1 + p.border, W / 2 - 1 - p.border, H / 2 - 1 - p.border, Math.max(0, p.radius - 1 - p.border))
      );
      top = union(top, fr);
    }
    const out = await styledParts(base, difference(top, slot), { style: p.style, baseT: p.baseT, topT: p.textDepth });
    return [
      { name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry: out.base },
      { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: out.top },
    ];
  },
};
