import {
  union, circle, rect, polygon, heartShape, regularPolygon, opening, bbox, translate, fitInto, difference,
} from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { addLoop, styledParts, topFace, STYLE_OPTIONS, holeFields, loopFromParams, iconTransformFields, rotateIcon } from '../core/features.js';
import { iconRegion, ICON_OPTIONS } from '../core/icons.js';
import { textureFields, textureColors, decorator } from '../core/texture.js';
import { fileSafe } from './common.js';

const SHAPES = [
  { value: 'circle', label: 'Círculo' },
  { value: 'bone', label: 'Osso' },
  { value: 'heart', label: 'Coração' },
  { value: 'hexagon', label: 'Hexágono' },
  { value: 'shield', label: 'Escudo' },
];

/** Forma do pingente + área útil para o texto. */
function tagShape(type, w) {
  switch (type) {
    case 'bone': {
      const h = w * 0.5, r = h * 0.3;
      const xb = w / 2 - r;
      return {
        region: union(rect(-xb, -h * 0.3, xb, h * 0.3), circle(-xb, h * 0.22, r), circle(-xb, -h * 0.22, r),
          circle(xb, h * 0.22, r), circle(xb, -h * 0.22, r)),
        area: [w * 0.66, h * 0.5],
      };
    }
    case 'heart':
      return { region: heartShape(w), area: [w * 0.62, w * 0.42], cy: w * 0.03 };
    case 'hexagon':
      return { region: opening(regularPolygon(w / 2, 6, 0), 1.5), area: [w * 0.72, w * 0.55] };
    case 'shield': {
      const h = w * 1.15, pts = [];
      pts.push([-w / 2, h * 0.45], [w / 2, h * 0.45]);
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        pts.push([w / 2 * (1 - t * t), h * 0.45 - h * 0.35 * Math.sin(t * Math.PI / 2) - h * 0.55 * t * t]);
      }
      for (let i = 23; i >= 1; i--) {
        const t = i / 24;
        pts.push([-w / 2 * (1 - t * t), h * 0.45 - h * 0.35 * Math.sin(t * Math.PI / 2) - h * 0.55 * t * t]);
      }
      return { region: opening(polygon(pts), 2), area: [w * 0.72, h * 0.5], cy: h * 0.08 };
    }
    case 'circle':
    default:
      return { region: circle(0, 0, w / 2), area: [w * 0.74, w * 0.55] };
  }
}

/** Partes que a aba Estilizar alcança (texto gravado não tem face própria). */
const STYLED = [{ id: 'base', label: 'Base' }, { id: 'text', label: 'Texto', show: (p) => p.style !== 'engraved' }];

export default {
  id: 'pet',
  name: 'Pet tag',
  icon: 'paw-print',
  description: 'Plaquinha de identificação para coleira.',
  groups: [
    {
      title: 'Formato',
      fields: [
        { key: 'shape', label: 'Formato', type: 'chips', options: SHAPES, default: 'bone' },
        { key: 'width', label: 'Largura', type: 'range', min: 20, max: 70, step: 0.5, unit: 'mm', default: 40 },
        { key: 'baseT', label: 'Espessura', type: 'range', min: 1, max: 6, step: 0.1, unit: 'mm', default: 2.4 },
      ],
    },
    {
      title: 'Texto',
      fields: [
        { key: 'text', label: 'Nome do pet', type: 'text', default: 'Thor' },
        { key: 'line2', label: 'Linha 2 (telefone)', type: 'text', default: '(81) 99999-0000' },
        { key: 'font', label: 'Fonte do nome', type: 'font', options: fontOptions, default: 'luckiest-guy' },
        { key: 'font2', label: 'Fonte da linha 2', type: 'font', options: fontOptions, default: 'roboto' },
        { key: 'size', label: 'Tamanho do nome', type: 'range', min: 3, max: 25, step: 0.5, unit: 'mm', default: 9 },
        { key: 'size2', label: 'Tamanho da linha 2', type: 'range', min: 2, max: 12, step: 0.25, unit: 'mm', default: 3.5 },
        { key: 'spacing', label: 'Espaçamento da letra', type: 'range', min: -2, max: 4, step: 0.1, unit: 'mm', default: 0.2 },
        { key: 'gap', label: 'Espaço entre linhas', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 2 },
        { key: 'fit', label: 'Ajustar texto ao formato', type: 'toggle', default: true },
        { key: 'textX', label: 'Posição X (horizontal)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0 },
        { key: 'textZ', label: 'Posição Z (vertical)', type: 'range', min: -30, max: 30, step: 0.1, unit: 'mm', default: 0 },
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 3, step: 0.1, unit: 'mm', default: 0.8 },
        { key: 'style', label: 'Estilo', type: 'segmented', options: STYLE_OPTIONS, default: 'raised' },
      ],
    },
    {
      title: 'Ícone',
      fields: [
        { key: 'icon', label: 'Ícone acima do nome', type: 'icon', options: ICON_OPTIONS, default: 'none' },
        { key: 'iconSize', label: 'Tamanho', type: 'range', min: 3, max: 20, step: 0.5, unit: 'mm', default: 6, show: (p) => p.icon !== 'none' },
        ...iconTransformFields(),
      ],
    },
    { title: 'Estilizar', fields: textureFields(STYLED) },
    { title: 'Furo', fields: holeFields({ fixedPos: true, diameter: 4, wall: 2 }) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: '#118ab2' },
        ...textureColors(STYLED),
        { key: 'colorText', label: 'Texto', type: 'color', default: '#ffffff' },
      ],
    },
  ],

  filename: (p) => fileSafe('pet_' + p.text),

  async build(p) {
    const [f1, f2] = await Promise.all([loadFont(p.font), loadFont(p.font2)]);
    const shape = tagShape(p.shape, p.width);
    const parts = [];
    const add = (r) => { if (r.length) parts.push(r); };
    let y = 0;
    const stack = [];
    if (p.icon !== 'none') stack.push({ icon: true, r: rotateIcon(iconRegion(p.icon, p.iconSize), p.iconRot) });
    if (p.text) stack.push({ r: textRegion(f1, p.text, { size: p.size, spacing: p.spacing }).region });
    if (p.line2) stack.push({ r: textRegion(f2, p.line2, { size: p.size2, spacing: p.spacing * 0.5 }).region });
    for (const { r, icon } of stack) {
      const b = bbox(r);
      add(translate(r, -b.cx + (icon ? p.iconX || 0 : 0), y - b.y1 + (icon ? p.iconZ || 0 : 0)));
      y -= b.h + p.gap;
    }
    let content = union(...parts);
    content = p.fit ? fitInto(content, ...shape.area) : translate(content, -bbox(content).cx, -bbox(content).cy);
    // deslocamento livre do texto (ex.: subir o nome para a parte larga do escudo)
    content = translate(content, p.textX || 0, (shape.cy || 0) + (p.textZ || 0));

    const loop = addLoop(shape.region, loopFromParams(p, 'top'));
    const top = difference(content, loop.hole);
    const height = { style: p.style, baseT: p.baseT, topT: p.textDepth };
    const deco = decorator(p, STYLED, { center: bbox(shape.region), loop });
    const onBase = deco.apply('base', { face: difference(shape.region, top), top: p.baseT, deepest: p.baseT - 0.6 });
    const onText = deco.apply('text', topFace(loop.base, top, height));
    const out = await styledParts(loop.base, top, { ...height, cut: loop.cut, finish: onBase.style, finishTop: onText.style });
    const { parts: texture, draw } = await deco.finish();
    return {
      draw,
      parts: [
        { name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry: out.base },
        { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: out.top },
        ...texture,
      ],
    };
  },
};
