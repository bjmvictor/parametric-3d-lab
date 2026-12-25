import { difference, union, translate, rect, bbox, isEmpty } from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import {
  BASE_OPTIONS, STYLE_OPTIONS, buildBase, addLoop, styledParts, topFace, connectors,
  textFields, iconFields, holeFields, loopFromParams,
} from '../core/features.js';
import { textureFields, textureColors, decorator } from '../core/texture.js';
import { withIcon, fileSafe } from './common.js';

/** Bases que seguem o contorno do conteúdo; as outras são molduras, dentro das quais o texto se move. */
const follows = (p) => p.baseType === 'outline' || p.baseType === 'bubble';
const canMove = (p) => p.icon !== 'none' || !follows(p);

/** Partes que a aba Estilizar alcança (texto gravado não tem face própria). */
const STYLED = [{ id: 'base', label: 'Base' }, { id: 'text', label: 'Texto / ícone', show: (p) => p.style !== 'engraved' }];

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
        { key: 'textX', label: 'Posição X (horizontal)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0, show: canMove },
        { key: 'textZ', label: 'Posição Z (vertical)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0, show: canMove },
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
    { title: 'Estilizar', fields: textureFields(STYLED) },
    { title: 'Furo', fields: holeFields({ position: 'left', mode: 'ring', diameter: 3.5}) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#2b2d42' },
        ...textureColors(STYLED),
        { key: 'colorText', label: 'Texto / ícone', type: 'color', default: '#ffd166' },
      ],
    },
  ],

  filename: (p) => fileSafe(p.text),

  async build(p) {
    const font = await loadFont(p.font);
    const text = textRegion(font, p.text, { size: p.size, spacing: p.spacing, lineHeight: p.lineHeight });
    const { content: still, icon, lines } = withIcon(text, p);
    // o texto se move sozinho: o ícone fica onde está (ele tem a própria posição)
    const dx = canMove(p) ? p.textX || 0 : 0, dy = canMove(p) ? p.textZ || 0 : 0;
    const moved = dx || dy;
    const content = moved ? union(translate(text.region, dx, dy), icon) : still;
    const tb = bbox(text.region);
    // círculo com ícone acima: centraliza pelo texto, e não pelo conjunto (que deixaria o texto embaixo)
    const center = p.icon !== 'none' && p.iconPos === 'top' && !isEmpty(text.region) ? [tb.cx, tb.cy] : null;
    let bars = connectors(lines, p.size);
    if (moved && follows(p) && !isEmpty(text.region)) {
      // liga o texto movido ao ícone por um "L", para a peça não se dividir em duas
      const ib = bbox(icon), tx = tb.cx + dx, ty = tb.cy + dy, h = Math.max(0.4, p.size * 0.15);
      bars = union(translate(connectors(text.lines, p.size), dx, dy),
        rect(Math.min(tx, ib.cx) - h, ib.cy - h, Math.max(tx, ib.cx) + h, ib.cy + h),
        rect(tx - h, Math.min(ty, ib.cy) - h, tx + h, Math.max(ty, ib.cy) + h));
    }
    const body = buildBase(follows(p) ? content : still, {
      type: p.baseType, border: p.border, bubble: p.bubble, radius: p.radius,
      waveAmp: p.waveAmp, waveCount: p.waveCount, bars, center,
    });
    const loop = addLoop(body, loopFromParams(p));
    const top = difference(content, loop.hole);
    const height = { style: p.style, baseT: p.baseT, topT: p.textDepth };
    const deco = decorator(p, STYLED, { center: bbox(body), loop });
    const onBase = deco.apply('base', { face: difference(body, top), top: p.baseT, deepest: p.baseT - 0.6 });
    const onText = deco.apply('text', topFace(loop.base, top, height));
    const parts = await styledParts(loop.base, top, { ...height, cut: loop.cut, finish: onBase.style, finishTop: onText.style });
    const { parts: texture, draw } = await deco.finish();
    return {
      draw,
      parts: [
        { name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry: parts.base },
        { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: parts.top },
        ...texture,
      ],
    };
  },
};
