// Clickers com formato próprio. Um estilo novo é só uma função em STYLES que devolve os contornos (veja o comentário lá);
// quem não programa cria o seu com "Meu SVG" e envia para a comunidade.
import {
  circle, rect, union, difference, intersection, offset, closing, regularPolygon, polygon, rawPolygon, strokes, fillHoles, fitInto, bbox,
  translate, roundRect, isEmpty,
} from '../core/geom2d.js';
import { loadFont, textRegion, fontOptions } from '../core/fonts.js';
import { iconRegion, ICON_OPTIONS } from '../core/icons.js';
import { decodeShapes } from '../core/trace.js';
import { rng } from '../core/random.js';
import { buildClicker, coverSwitches, artFields, capFields, baseGroup, lipField, switchGroup, ringGroup, wallPad, KEY } from '../core/clicker.js';
import { t } from '../i18n.js';
import { fileSafe } from './common.js';

/** Círculo irregular, sempre igual para a mesma semente. */
function blob(x, y, r, rand, wobble = 0.05) {
  const a = rand() * 6.283, b = rand() * 6.283, n = Math.max(28, Math.round(r * 6)), pts = [];
  for (let i = 0; i < n; i++) {
    const u = (i / n) * Math.PI * 2, k = r * (1 + wobble * (0.6 * Math.sin(3 * u + a) + 0.4 * Math.sin(5 * u + b)));
    pts.push([x + Math.cos(u) * k, y + Math.sin(u) * k]);
  }
  return polygon(pts);
}

/** Contorno ondulado (forminha de doce). */
function fluted(r, amp, waves) {
  const pts = [], n = waves * 12;
  for (let i = 0; i < n; i++) { const u = (i / n) * Math.PI * 2, k = r + amp * Math.cos(waves * u); pts.push([Math.cos(u) * k, Math.sin(u) * k]); }
  return polygon(pts);
}

/** Desenho em preto e branco → região centrada, com `w` mm no lado maior da imagem. */
function shapeRegion(text, w) {
  const f = decodeShapes(text);
  if (!f) return [];
  const k = w / Math.max(f.w, f.h);
  return union(...f.rings.map((r) => rawPolygon(r.map(([x, y]) => [(x - f.w / 2) * k, (f.h / 2 - y) * k]))));
}

/** Tampa única no centro. d1 e d2: regiões das cores Detalhe 1 e Detalhe 2. */
const single = (outline, d1 = [], d2 = [], o = {}) => ({ outline, d1, d2, ...o });

/** Borda em volta do desenho: cresce com o afunilamento, para ele caber no topo. */
const rim = (p) => Math.max(p.border, p.taper + p.bevel + 0.4);

// Cada estilo recebe os parâmetros e devolve single(contorno, detalhe1, detalhe2, {base?: contorno da base, bleed?: detalhes até a
// borda, textArea?: [largura, altura] do texto}) ou {caps, base} para várias teclas.
const STYLES = {
  ball(p) {
    const r = p.size / 2, band = r * 0.13, hub = r * 0.36;
    const line = union(rect(-r * 2, -band, r * 2, band), circle(0, 0, hub));
    const upper = difference(rect(-r * 2, 0, r * 2, r * 2), line);
    return single(circle(0, 0, r), upper, difference(line, circle(0, 0, hub * 0.62)), { bleed: true, textArea: [hub * 0.8, hub * 0.6] });
  },
  stop(p) {
    const oct = regularPolygon(p.size / 2 / Math.cos(Math.PI / 8), 8, Math.PI / 8), k = p.size;
    return single(oct, difference(offset(oct, -k * 0.045 - 0.6), offset(oct, -k * 0.08 - 0.6)), [], { textArea: [k * 0.72, k * 0.4] });
  },
  cookie(p) {
    const r = p.size / 2, rand = rng(p.seed);
    let body = blob(0, 0, r * 0.97, rand, 0.025);
    if (p.bite) {
      const a = 0.75, bites = [-0.42, 0, 0.42].map((d) => circle(Math.cos(a + d) * r * 1.1, Math.sin(a + d) * r * 1.1, r * 0.24));
      body = difference(body, union(...bites));
    }
    const chips = [];
    for (let i = 0; i < 1500 && chips.length < p.chips; i++) {
      const c = { r: r * (0.08 + rand() * 0.055), a: rand() * 6.283, d: Math.sqrt(rand()) * r * 0.82 };
      c.x = Math.cos(c.a) * c.d; c.y = Math.sin(c.a) * c.d;
      if (chips.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < o.r + c.r + r * 0.06)) continue;
      chips.push(c);
    }
    return single(body, intersection(union(...chips.map((c) => blob(c.x, c.y, c.r, rand, 0.1))), offset(body, -r * 0.07)));
  },
  bonbon(p) {
    const r = p.size / 2, zig = [];
    for (let i = 0; i <= 8; i++) zig.push([(i / 4 - 1) * r * 0.62, (i % 2 ? 1 : -1) * r * 0.42]);
    const drizzle = intersection(strokes([zig], r * 0.11), circle(0, 0, r * 0.72));
    return single(circle(0, 0, r), drizzle, [], { base: fluted(r + 1, 1, 24) });
  },
  piano(p) {
    const W = 24, H = 48, g = 0.5, n = p.keys, x0 = -(n * W) / 2, black = KEY;
    // teclas pretas depois de dó, ré, fá, sol e lá
    const blacks = Array.from({ length: n - 1 }, (_, i) => i).filter((i) => [0, 1, 3, 4, 5].includes(i % 7)).map((i) => x0 + (i + 1) * W);
    const keyOf = (x) => roundRect(x - black / 2, H / 2 - 27, x + black / 2, H / 2, 1.2);
    const holes = union(...blacks.map((x) => offset(rect(x - black / 2, H / 2 - 27, x + black / 2, H / 2 + 5), g)));
    const caps = Array.from({ length: n }, (_, i) => ({
      outline: difference(roundRect(x0 + i * W + g / 2, -H / 2, x0 + (i + 1) * W - g / 2, H / 2, 1.2), holes),
      switches: [[x0 + (i + 0.5) * W, -H / 2 + 10.3]], name: 'Teclas brancas', colorKey: 'colorCap', taper: p.taper, bevel: p.bevel, art: [],
    }));
    for (const x of blacks) caps.push({ outline: keyOf(x), switches: [[x, H / 2 - 15]], name: 'Teclas pretas', colorKey: 'color1', taper: p.taper, bevel: p.bevel, raise: 2.5, art: [] });
    return { caps, base: roundRect(x0, -H / 2, -x0, H / 2, 2) };
  },
  icon(p) {
    const b = rim(p), art = iconRegion(p.icon, p.size - p.border * 2);
    return single(closing(fillHoles(offset(art, b)), 2), art);
  },
  svg(p) {
    const a = shapeRegion(p.shape1, p.size), b = shapeRegion(p.shape2, p.size), all = union(a, b);
    if (isEmpty(all)) return single(circle(0, 0, p.size / 2)); // ainda sem arquivo
    const { cx, cy } = bbox(all), move = (r) => translate(r, -cx, -cy);
    const [d1, d2] = [move(difference(a, b)), move(b)];
    return single(closing(fillHoles(offset(move(all), rim(p))), 2), d1, d2);
  },
};

const is = (...ids) => (p) => ids.includes(p.kind);
/** O que muda junto ao trocar de estilo, para cada um começar com a cara dele. */
const LOOKS = {
  ball: { size: 38, text: '', taper: 0, bevel: 1.2, artRaise: 0, colorBase: '#1b1b1f', colorCap: '#ffffff', color1: '#e63946', color2: '#1b1b1f' },
  stop: { size: 40, text: 'STOP', taper: 0.8, bevel: 0.8, artRaise: 1, colorBase: '#4b5563', colorCap: '#d62828', color1: '#ffffff', colorText: '#ffffff' },
  cookie: { size: 42, text: '', taper: 0, bevel: 2.2, artRaise: 1, colorBase: '#7f5539', colorCap: '#c69c6d', color1: '#4a2511' },
  bonbon: { size: 32, text: '', taper: 2, bevel: 2.4, artRaise: 1, colorBase: '#ffd166', colorCap: '#4a2511', color1: '#fff3e0' },
  piano: { text: '', taper: 0.3, bevel: 0.8, artRaise: 0, colorBase: '#7f5539', colorCap: '#ffffff', color1: '#1b1b1f' },
  icon: { size: 40, text: '', taper: 0.8, bevel: 1.2, artRaise: 1, colorBase: '#3a0ca3', colorCap: '#ffafcc', color1: '#ef476f' },
  svg: { size: 40, text: '', taper: 0.6, bevel: 1, artRaise: 1, colorBase: '#1b1b1f', colorCap: '#ffffff', color1: '#1b1b1f', color2: '#ef476f' },
};
/** Parâmetros de um estilo pronto, para os presets. */
export const lookOf = (kind) => ({ kind, ...LOOKS[kind] });

export default {
  id: 'clicker-custom',
  name: 'Clicker personalizado',
  icon: 'wand-sparkles',
  category: 'clickers',
  separable: false,
  description: 'Cookie, bombom, piano e outros formatos que clicam, ou um desenho seu em SVG.',
  groups: [
    {
      title: 'Formato',
      fields: [
        { key: 'kind', label: 'Formato', type: 'chips', default: 'cookie', also: (v) => LOOKS[v], options: [
          { value: 'cookie', label: 'Cookie' }, { value: 'bonbon', label: 'Bombom' }, { value: 'ball', label: 'Bola de captura' },
          { value: 'stop', label: 'Botão de stop' }, { value: 'piano', label: 'Piano' }, { value: 'icon', label: 'Ícone' }, { value: 'svg', label: 'Meu SVG' },
        ] },
        { key: 'shape1', label: 'Desenho em preto e branco', type: 'shapes', default: '', show: is('svg') },
        { key: 'shape2', label: 'Desenho da segunda cor (opcional)', type: 'shapes', default: '', show: is('svg') },
        { key: 'svgNote', type: 'note', text: 'A tampa segue o contorno do desenho. Para usar duas cores, exporte os dois arquivos com a mesma área de desenho.', show: is('svg') },
        { key: 'icon', label: 'Ícone', type: 'icon', options: ICON_OPTIONS.filter((o) => o.value !== 'none'), default: 'paw', show: is('icon') },
        { key: 'size', label: 'Tamanho', type: 'range', min: 24, max: 100, step: 0.5, unit: 'mm', default: LOOKS.cookie.size, show: (p) => p.kind !== 'piano' },
        { key: 'border', label: 'Largura da borda', type: 'range', min: 1, max: 12, step: 0.1, unit: 'mm', default: 3, show: is('icon', 'svg') },
        { key: 'chips', label: 'Gotas de chocolate', type: 'range', min: 0, max: 40, step: 1, default: 14, show: is('cookie') },
        { key: 'bite', label: 'Mordida', type: 'toggle', default: true, show: is('cookie') },
        { key: 'seed', label: 'Variação (sorteio)', type: 'range', min: 1, max: 100, step: 1, default: 4, show: is('cookie') },
        { key: 'keys', label: 'Teclas brancas', type: 'range', min: 2, max: 8, step: 1, default: 5, show: is('piano') },
        ...capFields(LOOKS.cookie),
        ...artFields(),
      ],
    },
    {
      title: 'Texto',
      fields: [
        { key: 'text', label: 'Texto', type: 'text', maxLength: 40, default: '', show: (p) => p.kind !== 'piano' },
        { key: 'font', label: 'Fonte', type: 'font', options: fontOptions, default: 'anton', show: (p) => p.kind !== 'piano' },
        { key: 'textSize', label: 'Tamanho da letra', type: 'range', min: 3, max: 30, step: 0.5, unit: 'mm', default: 12, show: (p) => p.kind !== 'piano' },
        { key: 'pianoNote', type: 'note', text: 'O piano não tem texto.', show: is('piano') },
      ],
    },
    baseGroup({ size: [lipField()] }),
    ringGroup({ position: 'top' }),
    switchGroup(),
    {
      title: 'Cores',
      fields: [
        { key: 'colorBase', label: 'Base', type: 'color', default: LOOKS.cookie.colorBase },
        { key: 'colorCap', label: 'Tampa', type: 'color', default: LOOKS.cookie.colorCap },
        { key: 'color1', label: 'Detalhe 1', type: 'color', default: LOOKS.cookie.color1 },
        { key: 'color2', label: 'Detalhe 2', type: 'color', default: '#ef476f', show: is('ball', 'svg') },
        { key: 'colorText', label: 'Texto', type: 'color', default: '#ffffff', show: (p) => p.kind !== 'piano' },
      ],
    },
  ],

  filename: (p) => fileSafe(`clicker_${p.kind}${p.text ? `_${p.text}` : ''}`),

  async build(p) {
    const s = STYLES[p.kind](p);
    if (s.caps) return buildClicker(p, { caps: s.caps, base: offset(s.base, p.lip + wallPad(p)) });
    const switches = [[0, 0]], outline = coverSwitches(s.outline, switches), b = bbox(s.outline);
    let text = [];
    if (p.text.trim()) text = fitInto(textRegion(await loadFont(p.font), p.text, { size: p.textSize }).region, ...(s.textArea || [b.w * 0.7, b.h * 0.45]));
    // em volta do texto, um respiro na cor da tampa
    const clear = (r) => (isEmpty(text) ? r : difference(r, offset(text, 0.8)));
    return buildClicker(p, {
      base: offset(union(s.base || [], outline), p.lip + wallPad(p)),
      caps: [{ outline, switches, name: 'Tampa', label: t('Tampa'), colorKey: 'colorCap', taper: p.taper, bevel: p.bevel, art: [
        { name: 'Detalhe 1', colorKey: 'color1', region: clear(s.d1), bleed: s.bleed },
        { name: 'Detalhe 2', colorKey: 'color2', region: clear(s.d2), bleed: s.bleed },
        { name: 'Texto', colorKey: 'colorText', region: text },
      ] }],
    });
  },
};
