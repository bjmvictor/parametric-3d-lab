import { circle, rect, union, difference, bbox, scale, translate, isEmpty } from '../core/geom2d.js';
import { loadFont, textRegion } from '../core/fonts.js';
import { addLoop, textFields, iconFields, holeMoveFields, holeEdgeFields, holeCutters } from '../core/features.js';
import { layered, getManifold, extrude, toGeometry } from '../core/mesh.js';
import { textureFields, textureColors, decorator } from '../core/texture.js';
import { withIcon, fileSafe } from './common.js';

/** Pino: cone (ponta) + cilindro ao longo de X, no lado `side` (±1), centrado em z. */
function axialPin(M, tipA, coneR, endA, side, z) {
  const cone = M.Manifold.cylinder(coneR, 0, coneR, 40).translate([0, 0, tipA]);
  const cyl = M.Manifold.cylinder(endA - tipA - coneR, coneR, coneR, 40).translate([0, 0, tipA + coneR]);
  return cone.add(cyl).rotate([0, side > 0 ? 90 : -90, 0]).translate([0, 0, z]);
}

/** Partes que a aba Estilizar alcança. */
const STYLED = [{ id: 'disc', label: 'Disco' }, { id: 'frame', label: 'Moldura' }, { id: 'text', label: 'Texto / ícone' }];

export default {
  id: 'spinner',
  name: 'Spinner',
  icon: 'disc-3',
  separable: false, // peças não se encaixam por cima (print-in-place / camadas)
  description: 'Disco giratório impresso já montado dentro da moldura.',
  groups: [
    {
      title: 'Texto',
      fields: [
        ...textFields({ text: 'Lucas', font: 'luckiest-guy', size: 7, lineHeight: false, multiline: false }),
        { key: 'fit', label: 'Ajustar texto ao disco', type: 'toggle', default: true },
        { key: 'textDepth', label: 'Profundidade do texto', type: 'range', min: 0.2, max: 2, step: 0.1, unit: 'mm', default: 0.8 },
        { key: 'back', label: 'Texto no verso (gravado)', type: 'text', default: '' },
      ],
    },
    { title: 'Ícone', fields: iconFields({ icon: 'star', iconPos: 'top', iconSize: 7 }) },
    {
      title: 'Disco e moldura',
      fields: [
        { key: 'diameter', label: 'Diâmetro do disco', type: 'range', min: 20, max: 70, step: 0.5, unit: 'mm', default: 34 },
        { key: 'thick', label: 'Espessura', type: 'range', min: 4, max: 10, step: 0.1, unit: 'mm', default: 6 },
        { key: 'frameW', label: 'Largura da moldura', type: 'range', min: 2, max: 8, step: 0.1, unit: 'mm', default: 3.5 },
        { key: 'gap', label: 'Folga extra', type: 'range', min: 0, max: 3, step: 0.05, unit: 'mm', default: 0.4 },
        { key: 'pinR', label: 'Raio do pino', type: 'range', min: 1, max: 3, step: 0.1, unit: 'mm', default: 1.8 },
        { key: 'clear', label: 'Folga do pino', type: 'range', min: 0.15, max: 0.8, step: 0.05, unit: 'mm', default: 0.35 },
      ],
    },
    { title: 'Estilizar', fields: textureFields(STYLED) },
    {
      title: 'Furo',
      fields: [
        { key: 'hole', label: 'Adicionar argola', type: 'toggle', default: true },
        { key: 'holeD', label: 'Diâmetro', type: 'range', min: 2, max: 12, step: 0.1, unit: 'mm', default: 5, show: (p) => p.hole },
        { key: 'holeWall', label: 'Parede', type: 'range', min: 1, max: 6, step: 0.1, unit: 'mm', default: 2.5, show: (p) => p.hole },
        ...holeEdgeFields({ outer: false }),
        ...holeMoveFields(),
      ],
    },
    {
      title: 'Cores',
      fields: [
        { key: 'colorFrame', label: 'Moldura', type: 'color', default: '#3a86ff' },
        { key: 'colorDisc', label: 'Disco', type: 'color', default: '#ffffff' },
        ...textureColors(STYLED),
        { key: 'colorText', label: 'Texto / ícone', type: 'color', default: '#ff006e' },
      ],
    },
  ],

  filename: (p) => fileSafe('spinner_' + p.text),

  async build(p) {
    const font = await loadFont(p.font);
    const R = p.diameter / 2, T = p.thick, th = p.textDepth;

    // conteúdo do disco
    const t = textRegion(font, p.text, { size: p.size, spacing: p.spacing });
    let { content } = withIcon(t, p);
    if (!isEmpty(content)) {
      const b = bbox(content);
      content = translate(content, -b.cx, -b.cy);
      const maxR = Math.hypot(b.w / 2, b.h / 2);
      if (p.fit && maxR > R - 2) content = scale(content, (R - 2) / maxR);
    }
    /** Maior distância ao eixo de giro (X), para um relevo de altura `up` sobre o disco. */
    const reach = (region, up) => {
      if (isEmpty(region)) return 0;
      const b = bbox(region);
      return Math.hypot(Math.max(Math.abs(b.y0), Math.abs(b.y1)), T / 2 + up);
    };

    const rp = Math.min(p.pinR, T / 2 - 0.8);
    const c = p.clear;
    const aIn = R - 0.8; // onde o cilindro do pino termina dentro do disco

    /** Textura gravada ou nivelada desvia dos pinos e dos encaixes deles (sobra 0,6 mm acima). */
    const clearOfPins = (face) => (q) => {
      const h = T / 2 - q.texDepth - 0.6; // altura do fundo permitido, a partir do eixo
      if (q.texMode === 'raised' || h >= rp + c) return face;
      const w = (h > 0 ? Math.sqrt((rp + c) ** 2 - h * h) : rp + c) + 0.3, x = aIn - rp - c * 1.5 - 0.3, far = R * 3;
      return difference(face, union(rect(x, -w, far, w), rect(-far, -w, -x, w)));
    };
    const backDepth = Math.min(0.8, T / 3);
    const deco = decorator(p, STYLED, { center: { cx: 0, cy: 0 } });
    const onDisc = deco.apply('disc', { face: clearOfPins(difference(circle(0, 0, R), content)), top: T, deepest: T - 0.6 - (p.back ? backDepth : 0) });
    const onText = deco.apply('text', { face: content, top: T + th, deepest: th });
    const sink = (m, { region, up, sunk }) => (isEmpty(region) || up ? m : m.subtract(extrude(M, region, sunk, T + 1)));

    // folga mínima para o disco girar sem tocar a moldura
    const sweep = Math.max(Math.hypot(R, T / 2), reach(content, th), reach(onDisc.region, onDisc.up), reach(onText.region, th + onText.up));
    const gap = sweep - R + p.gap;
    const Ri = R + gap, Ro = Ri + p.frameW;

    // moldura + argola
    const rim = difference(circle(0, 0, Ro), circle(0, 0, Ri));
    let frame = rim, loop = null;
    if (p.hole) {
      loop = addLoop(rim, { enabled: true, mode: 'ring', position: 'top', diameter: p.holeD, wall: p.holeWall,
        dx: p.holeX, dy: p.holeZ, edge: p.holeEdge, fillet: p.holeFillet });
      // a argola só encosta por fora: nada dela (nem da junção) entra na área de giro do disco
      frame = difference(loop.base, circle(0, 0, Ri));
    }
    const onFrame = deco.apply('frame', { face: clearOfPins(rim), top: T, deepest: T - 0.6, loop });
    const { parts: texture, draw } = await deco.finish();

    const M = await getManifold();

    // moldura + pinos
    let frameM = extrude(M, frame, 0, T);
    for (const s of [1, -1]) frameM = frameM.add(axialPin(M, aIn - rp, rp, Ri + 0.8, s, T / 2));
    const fillet = await holeCutters(M, loop?.cut, 0, T);
    if (fillet) frameM = frameM.subtract(fillet);
    frameM = sink(frameM, onFrame);

    // disco − encaixes (− texto gravado no verso, espelhado)
    let discM = extrude(M, circle(0, 0, R), 0, T);
    for (const s of [1, -1]) discM = discM.subtract(axialPin(M, aIn - rp - c * 1.5, rp + c, R + 1, s, T / 2));
    if (p.back) {
      let bk = textRegion(font, p.back, { size: p.size, spacing: p.spacing }).region;
      const bb = bbox(bk);
      const m = Math.hypot(bb.w / 2, bb.h / 2);
      if (m > R - 2) bk = scale(bk, (R - 2) / m);
      bk = scale(translate(bk, -bb.cx, -bb.cy), -1, 1);
      discM = discM.subtract(extrude(M, bk, -1, backDepth));
    }
    discM = sink(discM, onDisc);

    return {
      draw,
      parts: [
        { name: 'Moldura', colorKey: 'colorFrame', color: p.colorFrame, geometry: toGeometry(frameM) },
        { name: 'Disco', colorKey: 'colorDisc', color: p.colorDisc, geometry: toGeometry(discM) },
        { name: 'Texto', colorKey: 'colorText', color: p.colorText, geometry: await layered(onText.style([{ region: content, z0: T, z1: T + th }])) },
        ...texture,
      ],
    };
  },
};
