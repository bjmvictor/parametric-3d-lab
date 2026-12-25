import { union, difference, offset, embolden, bbox, translate, rotate, fillHoles } from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { addLoop, buildBase, holeFields, loopFromParams, layeredWithHole } from '../core/features.js';
import { layered } from '../core/mesh.js';
import { textureFields, textureColors, decorator } from '../core/texture.js';
import { fileSafe } from './common.js';

/** Sem borda: desligada ou com largura 0 (initStyle 'bare' = projetos antigos). */
const isBare = (p) => !p.useBorder || p.border <= 0 || p.initStyle === 'bare';
const hasOutline = (p) => p.nameOutline > 0;

/** Partes que a aba Estilizar alcança. */
const STYLED = [
  { id: 'init', label: 'Inicial' }, { id: 'base', label: 'Base', show: (p) => !isBare(p) },
  { id: 'outline', label: 'Contorno do nome', show: hasOutline }, { id: 'name', label: 'Nome' },
];

export default {
  id: 'initial',
  name: 'Nome com inicial',
  icon: 'case-upper',
  description: 'Letra inicial grande com o nome sobreposto.',
  // o contorno do nome já usou a cor da base: o que foi salvo sem a cor dele continua igual
  inherit: { colorOutline: 'colorBase' },
  groups: [
    {
      title: 'Inicial',
      fields: [
        { key: 'initial', label: 'Letra (vazio = 1ª letra do nome)', type: 'text', default: '', maxLength: 2 },
        { key: 'initFont', label: 'Fonte', type: 'font', options: fontOptions, default: 'titan-one' },
        { key: 'initSize', label: 'Tamanho da letra', type: 'range', min: 10, max: 70, step: 0.5, unit: 'mm', default: 34 },
        { key: 'initBold', label: 'Engrossar a letra', type: 'range', min: 0, max: 3, step: 0.05, unit: 'mm', default: 0 },
        { key: 'initRound', label: 'Arredondar as pontas', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 0, show: (p) => p.initBold > 0 },
        { key: 'initDepth', label: 'Profundidade', type: 'range', min: 0.2, max: 5, step: 0.1, unit: 'mm', default: 1.0 },
      ],
    },
    {
      title: 'Nome',
      fields: [
        { key: 'text', label: 'Nome', type: 'text', default: 'Victor' },
        { key: 'font', label: 'Fonte', type: 'font', options: fontOptions, default: 'pacifico' },
        { key: 'size', label: 'Tamanho da letra', type: 'range', min: 3, max: 30, step: 0.5, unit: 'mm', default: 10 },
        { key: 'spacing', label: 'Espaçamento da letra', type: 'range', min: -3, max: 6, step: 0.1, unit: 'mm', default: 0 },
        { key: 'nameX', label: 'Posição horizontal', type: 'range', min: -1, max: 1, step: 0.01, default: 0 },
        { key: 'nameY', label: 'Posição vertical', type: 'range', min: -1, max: 1, step: 0.01, default: 0 },
        { key: 'nameRot', label: 'Rotação', type: 'range', min: -90, max: 90, step: 1, unit: '°', default: 0 },
        { key: 'nameOutline', label: 'Contorno do nome', type: 'range', min: 0, max: 4, step: 0.1, unit: 'mm', default: 1.2 },
        { key: 'nameDepth', label: 'Profundidade', type: 'range', min: 0.2, max: 6, step: 0.1, unit: 'mm', default: 2.0 },
        { key: 'outlineDepth', label: 'Profundidade do contorno', type: 'range', min: 0.2, max: 6, step: 0.1, unit: 'mm', default: 2.0,
          show: (p) => p.nameOutline > 0 },
        { key: 'nameInset', label: 'Encaixe do nome no contorno', type: 'range', min: 0, max: 5, step: 0.1, unit: 'mm', default: 1.0,
          show: (p) => p.nameOutline > 0 },
        { key: 'nameLift', label: 'Altura do nome acima da mesa', type: 'range', min: 0, max: 8, step: 0.1, unit: 'mm', default: 3,
          show: (p) => isBare(p) },
        { key: 'nameLiftHint', type: 'note', text: 'Acima de 0, o contorno do nome fica suspenso: sobre a letra ele se apoia nela, e fora dela fica sem nada embaixo. Nas peças separadas, a letra ganha só um encaixe para o nome.',
          show: (p) => isBare(p) },
      ],
    },
    {
      title: 'Base',
      fields: [
        { key: 'baseType', label: 'Formato', type: 'chips', options: [
          { value: 'bubble', label: 'Bolha' }, { value: 'outline', label: 'Contorno' },
          { value: 'circle', label: 'Círculo' }, { value: 'tag', label: 'Tag' },
        ], default: 'outline', show: (p) => !isBare(p) },
        { key: 'useBorder', label: 'Borda ao redor', type: 'toggle', default: false },
        { key: 'border', label: 'Largura da borda', type: 'range', min: 0, max: 10, step: 0.1, unit: 'mm', default: 2.5, show: (p) => p.useBorder },
        { key: 'radius', label: 'Raio dos cantos', type: 'range', min: 0, max: 15, step: 0.1, unit: 'mm', default: 4, show: (p) => !isBare(p) && p.baseType === 'tag' },
        { key: 'bareHint', type: 'note', text: 'Sem borda: a própria letra é o fundo da peça, só o nome ganha contorno e a argola fica da cor da inicial.',
          show: (p) => isBare(p) },
        { key: 'baseT', label: 'Espessura da base', type: 'range', min: 0.8, max: 8, step: 0.1, unit: 'mm', default: 2.4 },
      ],
    },
    { title: 'Estilizar', fields: textureFields(STYLED) },
    { title: 'Furo', fields: holeFields({ position: 'top' }) },
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base (borda da inicial)', type: 'color', default: '#ffffff', show: (p) => !isBare(p) },
        { key: 'colorInit', label: 'Inicial', type: 'color', default: '#ef476f' },
        ...textureColors(STYLED),
        { key: 'colorOutline', label: 'Contorno do nome', type: 'color', default: '#ffffff', show: hasOutline },
        { key: 'colorName', label: 'Nome', type: 'color', default: '#073b4c' },
      ],
    },
  ],

  filename: (p) => fileSafe(p.text),

  async build(p) {
    const [fi, fn] = await Promise.all([loadFont(p.initFont), loadFont(p.font)]);
    const letter = (p.initial || p.text || 'A').trim().charAt(0).toUpperCase() || 'A';
    // negrito: engrossa o traço da letra igualmente para todos os lados
    const raw = textRegion(fi, letter, { size: p.initSize }).region;
    const init = embolden(raw, p.initBold, p.initRound / 100);
    const ib = bbox(init);
    const nameT = textRegion(fn, p.text, { size: p.size, spacing: p.spacing });
    // rotação em graus (positivo = sentido horário), em torno do centro do nome
    const rot = p.nameRot ? rotate(nameT.region, (-p.nameRot * Math.PI) / 180) : nameT.region;
    const name = translate(rot, (p.nameX * ib.w) / 2, (p.nameY * ib.h) / 2);
    const outlined = hasOutline(p);
    const nameOut = outlined ? fillHoles(offset(name, p.nameOutline)) : name;

    const bare = isBare(p);
    const body = bare
      ? union(init, nameOut) // a letra é o próprio fundo: sem borda ao redor
      : buildBase(union(init, nameOut), {
        type: p.baseType === 'bubble' ? 'bubble' : p.baseType, border: p.border, bubble: 2.5, radius: p.radius,
      });
    // a argola se posiciona pela inicial (com a borda dela), não pelo nome: mover ou girar o nome não a desloca.
    // Tag e círculo são molduras rígidas em volta de tudo, então ali ela segue a moldura.
    const rigid = !bare && (p.baseType === 'tag' || p.baseType === 'circle');
    const anchor = bare ? init : rigid ? body : buildBase(init, { type: p.baseType, border: p.border, bubble: 2.5, radius: p.radius });
    const loop = addLoop(body, { ...loopFromParams(p), anchor });
    const base = loop.base;

    const holeClear = offset(loop.hole, 0.5);
    const initTop = difference(difference(init, nameOut), holeClear);
    const ring = difference(difference(nameOut, name), holeClear);
    const nameTop = difference(name, holeClear);
    const z = p.baseT;
    // com contorno, o nome fica encaixado nele (nameInset mm para dentro), em vez de atravessá-lo até a base:
    // o contorno é maciço por baixo do nome e, nas peças separadas, o nome ganha só um encaixe raso
    const zo = z + (outlined ? p.outlineDepth ?? p.nameDepth : 0);
    const zn = z + p.nameDepth;
    const zb = outlined ? Math.max(z, Math.min(zo - (p.nameInset ?? 1), zn - 0.2)) : z;
    const outlineLayers = [
      ...(zb - z > 0.05 ? [{ region: difference(nameOut, holeClear), z0: z, z1: zb }] : []),
      ...(outlined && zo - zb > 0.05 ? [{ region: ring, z0: zb, z1: zo }] : []),
    ];
    const nameLayer = [{ region: nameTop, z0: zb, z1: zn }];
    const zt = z + p.initDepth;
    // sobre a base, dá para gravar até a cor dela; sem base, sobra um fundo de 0,6 mm
    const deco = decorator(p, STYLED, { center: ib, loop });
    const onInit = deco.apply('init', { face: initTop, top: zt, deepest: bare ? zt - 0.6 : p.initDepth });
    const onBase = deco.apply('base', { face: difference(body, union(init, nameOut)), top: z, deepest: z - 0.6 });
    const zr = zo - zb > 0.05 ? zo : zb; // topo do contorno
    const onOutline = deco.apply('outline', { face: ring, top: zr, deepest: zr - z });
    const onName = deco.apply('name', { face: nameTop, top: zn, deepest: zn - zb });
    const { parts: texture, draw } = await deco.finish();
    if (bare) {
      // a letra vai do chão ao topo na cor dela, junto com a argola; a base fica só sob o nome
      const ringArea = difference(base, union(init, nameOut));
      // só o furo em si (sem a folga do arredondamento): o arredondamento é esculpido na própria letra
      const letter = difference(union(difference(init, nameOut), ringArea), loop.bore);
      const under = difference(base, letter);
      // nome elevado: abaixo dessa altura só existe a letra (com a argola); o contorno do nome fica suspenso,
      // apoiado na letra onde passa por cima dela e sem nada embaixo fora dela
      const lift = Math.max(0, Math.min(p.nameLift || 0, z));
      const letterLayers = lift > 0.05
        ? [{ region: difference(union(init, ringArea), loop.bore), z0: 0, z1: lift }, { region: letter, z0: lift, z1: zt }]
        : [{ region: letter, z0: 0, z1: zt }];
      // o que sustenta o nome é da cor do contorno; sem contorno, faz parte do próprio nome
      const support = z - lift > 0.05 ? [{ region: under, z0: lift, z1: z }] : [];
      return {
        draw,
        parts: [
          ...(outlined ? [{
            name: 'Contorno', colorKey: 'colorOutline', color: p.colorOutline,
            geometry: await layeredWithHole(onOutline.style([...support, ...outlineLayers]), loop.cut, lift, z),
          }] : []),
          {
            name: 'Inicial', colorKey: 'colorInit', color: p.colorInit,
            geometry: await layeredWithHole(onInit.style(letterLayers), loop.cut, 0, zt),
          },
          {
            name: 'Nome', colorKey: 'colorName', color: p.colorName,
            geometry: outlined ? await layered(onName.style(nameLayer)) : await layeredWithHole(onName.style([...support, ...nameLayer]), loop.cut, lift, z),
          },
          ...texture,
        ],
      };
    }
    return {
      draw,
      parts: [
        { name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry: await layeredWithHole(onBase.style([{ region: base, z0: 0, z1: z }]), loop.cut, 0, z) },
        { name: 'Inicial', colorKey: 'colorInit', color: p.colorInit, geometry: await layered(onInit.style([{ region: initTop, z0: z, z1: zt }])) },
        ...(outlined ? [{ name: 'Contorno', colorKey: 'colorOutline', color: p.colorOutline, geometry: await layered(onOutline.style(outlineLayers)) }] : []),
        { name: 'Nome', colorKey: 'colorName', color: p.colorName, geometry: await layered(onName.style(nameLayer)) },
        ...texture,
      ],
    };
  },
};
