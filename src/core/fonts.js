// Carregamento de fontes (TTF locais, licença OFL) e conversão de texto em regiões 2D.
import { t } from '../i18n.js';
import opentype from 'opentype.js';
import { rawPolygon, union, bbox, translate, SCALE } from './geom2d.js';

export const FONTS = [
  { id: 'roboto', name: 'Roboto Black' },
  { id: 'rubik', name: 'Rubik Bold' },
  { id: 'fredoka', name: 'Fredoka' },
  { id: 'baloo-2', name: 'Baloo' },
  { id: 'titan-one', name: 'Titan One' },
  { id: 'lilita-one', name: 'Lilita One' },
  { id: 'modak', name: 'Modak' },
  { id: 'luckiest-guy', name: 'Luckiest Guy' },
  { id: 'bangers', name: 'Bangers' },
  { id: 'anton', name: 'Anton' },
  { id: 'bebas-neue', name: 'Bebas Neue' },
  { id: 'righteous', name: 'Righteous' },
  { id: 'comfortaa', name: 'Comfortaa' },
  { id: 'orbitron', name: 'Orbitron' },
  { id: 'audiowide', name: 'Audiowide' },
  { id: 'abril-fatface', name: 'Abril Fatface' },
  { id: 'cinzel', name: 'Cinzel Bold' },
  { id: 'bree-serif', name: 'Bree Serif' },
  { id: 'holtwood-one-sc', name: 'Holtwood One SC' },
  { id: 'pacifico', name: 'Pacifico' },
  { id: 'lobster', name: 'Lobster' },
  { id: 'kaushan-script', name: 'Kaushan Script' },
  { id: 'yellowtail', name: 'Yellowtail' },
  { id: 'dancing-script', name: 'Dancing Script' },
  { id: 'courgette', name: 'Courgette' },
  { id: 'great-vibes', name: 'Great Vibes' },
  { id: 'permanent-marker', name: 'Permanent Marker' },
];

export const fontOptions = FONTS.map((f) => ({ value: f.id, label: f.name }));

/* ---------- fontes personalizadas ----------
 * gf:<id>:<peso>  Google Fonts (servidas pela CDN do Fontsource em TTF, que o opentype.js lê)
 * up:<id>         arquivo enviado pelo usuário (TTF, OTF ou WOFF), guardado neste navegador
 */
const CUSTOM_KEY = 'p3dlab.customFonts';
const GF_CDN = 'https://cdn.jsdelivr.net/fontsource/fonts';
const store = (() => { try { return globalThis.localStorage || null; } catch { return null; } })();
let custom = (() => { try { return JSON.parse(store?.getItem(CUSTOM_KEY)) || []; } catch { return []; } })();
const uploads = new Map(); // id → ArrayBuffer (inclusive os que não couberam no localStorage)

function saveCustom() {
  try { store?.setItem(CUSTOM_KEY, JSON.stringify(custom)); return true; } catch { return false; }
}
const b64 = {
  enc(buf) { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); },
  dec(str) { return Uint8Array.from(atob(str), (c) => c.charCodeAt(0)).buffer; },
};

/** Fontes adicionadas pelo usuário: [{id, name, kind: 'google'|'upload'}]. */
export const customFonts = () => custom.map(({ id, name, kind }) => ({ id, name, kind }));

/** Nome legível de qualquer id de fonte. */
export function fontName(id) {
  return FONTS.find((f) => f.id === id)?.name ?? custom.find((f) => f.id === id)?.name
    ?? (String(id).startsWith('gf:') ? String(id).split(':')[1].replace(/-/g, ' ') : id);
}

/** URL para pré-visualizar a fonte no navegador (@font-face). */
export function fontURL(id) {
  if (id.startsWith('gf:')) { const [, fid, w] = id.split(':'); return `${GF_CDN}/${fid}@latest/latin-${w || 400}-normal.ttf`; }
  if (id.startsWith('up:')) {
    const buf = uploads.get(id) ?? (() => { const f = custom.find((x) => x.id === id); return f?.data ? b64.dec(f.data) : null; })();
    return buf ? URL.createObjectURL(new Blob([buf])) : null;
  }
  return `${import.meta.env?.BASE_URL ?? '/'}fonts/${id}.ttf`;
}

/** Lista de famílias do Google Fonts (carregada sob demanda). */
let gfList;
export function googleFontList() {
  gfList ??= fetch('https://api.fontsource.org/v1/fonts?type=google')
    .then((r) => r.json())
    .then((all) => all.filter((f) => f.subsets?.includes('latin') && f.styles?.includes('normal'))
      .map((f) => ({ id: f.id, family: f.family, weights: f.weights, category: f.category })))
    .catch((e) => { gfList = null; throw e; }); // permite tentar de novo
  return gfList;
}

/** Peso usado por padrão: 400 ou, se a família não tiver, o primeiro. */
export const defaultWeight = (weights) => (weights.includes(400) ? 400 : weights[0]);

const gfPreviews = new Map();
/** Carrega a prévia de uma família do Google Fonts (WOFF2, bem menor que o TTF) e devolve a família CSS. */
export function googleFontPreview({ id, weights }) {
  if (!gfPreviews.has(id)) {
    const face = new FontFace(`gfp-${id}`, `url("${GF_CDN}/${id}@latest/latin-${defaultWeight(weights)}-normal.woff2")`);
    const p = face.load().then(() => { document.fonts.add(face); return `"gfp-${id}"`; });
    p.catch(() => gfPreviews.delete(id));
    gfPreviews.set(id, p);
  }
  return gfPreviews.get(id);
}

/** Adiciona uma fonte do Google Fonts (valida baixando-a). Retorna o id. */
export async function addGoogleFont(fid, family, weight = 400) {
  const id = `gf:${fid}:${weight}`;
  await loadFont(id);
  if (!custom.some((f) => f.id === id)) {
    custom.push({ id, name: `${family}${weight !== 400 ? ` ${weight}` : ''}`, kind: 'google' });
    saveCustom();
  }
  return id;
}

/** Adiciona um arquivo de fonte enviado. Retorna {id, persisted}. */
export async function addUploadedFont(file) {
  const buf = await file.arrayBuffer();
  const font = opentype.parse(buf.slice(0)); // lança erro se não for uma fonte válida
  const name = font.names.fullName?.en || font.names.fontFamily?.en || file.name.replace(/\.\w+$/, '');
  let h = 0;
  for (const c of new Uint8Array(buf)) h = (h * 31 + c) >>> 0;
  const id = `up:${h.toString(36)}`;
  uploads.set(id, buf);
  cache.set(id, Promise.resolve(font));
  let persisted = true;
  if (!custom.some((f) => f.id === id)) {
    custom.push({ id, name, kind: 'upload', data: b64.enc(buf) });
    if (!saveCustom()) {
      // não coube no armazenamento do navegador: fica só nesta sessão
      custom[custom.length - 1] = { id, name, kind: 'upload' };
      saveCustom();
      persisted = false;
    }
  }
  return { id, persisted };
}

export function removeCustomFont(id) {
  custom = custom.filter((f) => f.id !== id);
  uploads.delete(id);
  cache.delete(id);
  saveCustom();
}

const cache = new Map();
export function loadFont(id) {
  if (!cache.has(id)) {
    let buf;
    if (id.startsWith('up:')) {
      const f = custom.find((x) => x.id === id);
      const data = uploads.get(id) ?? (f?.data ? b64.dec(f.data) : null);
      buf = data ? Promise.resolve(data) : Promise.reject(new Error(t('A fonte enviada "{name}" não está salva neste navegador. Envie o arquivo de novo ou escolha outra fonte.', { name: f?.name ?? id })));
    } else {
      const url = fontURL(id);
      buf = fetch(url).then((r) => {
        if (!r.ok) throw new Error(t('Fonte não encontrada: {name}', { name: fontName(id) }));
        return r.arrayBuffer();
      });
    }
    const p = buf.then((b) => opentype.parse(b));
    p.catch(() => cache.delete(id)); // permite tentar de novo
    cache.set(id, p);
  }
  return cache.get(id);
}

/** Achata comandos de path (y para baixo) em polígonos (y para cima). */
function commandsToPolys(cmds, steps = 6) {
  const polys = [];
  let cur = [], x = 0, y = 0;
  const push = (px, py) => cur.push([px, -py]);
  for (const c of cmds) {
    switch (c.type) {
      case 'M':
        if (cur.length > 2) polys.push(cur);
        cur = [];
        x = c.x; y = c.y; push(x, y);
        break;
      case 'L':
        x = c.x; y = c.y; push(x, y);
        break;
      case 'Q':
        for (let i = 1; i <= steps; i++) {
          const t = i / steps, u = 1 - t;
          push(u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y);
        }
        x = c.x; y = c.y;
        break;
      case 'C':
        for (let i = 1; i <= steps + 2; i++) {
          const t = i / (steps + 2), u = 1 - t;
          push(
            u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x,
            u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y
          );
        }
        x = c.x; y = c.y;
        break;
      case 'Z':
        if (cur.length > 2) polys.push(cur);
        cur = [];
        break;
    }
  }
  if (cur.length > 2) polys.push(cur);
  return polys;
}

/**
 * Converte texto (pode ter várias linhas) em região 2D centralizada na origem.
 * @param size altura das maiúsculas em mm
 * @param spacing espaçamento extra entre letras em mm
 * @param lineHeight multiplicador do espaçamento entre linhas
 * @returns {{region, lines: Array<{x0,x1,y0,y1}>}}
 */
export function textRegion(font, text, { size = 10, spacing = 0, lineHeight = 1.3, align = 'center' } = {}) {
  const capUnits = font.tables.os2?.sCapHeight || font.unitsPerEm * 0.7;
  const fontSize = (size * font.unitsPerEm) / capUnits;
  const k = fontSize / font.unitsPerEm;
  const lines = String(text ?? '').split('\n');
  const step = size * 1.45 * lineHeight;

  const lineData = lines.map((line, li) => {
    const glyphs = font.stringToGlyphs(line);
    let x = 0;
    const polys = [];
    glyphs.forEach((g, i) => {
      const path = g.getPath(x, 0, fontSize);
      polys.push(...commandsToPolys(path.commands));
      x += (g.advanceWidth || 0) * k + spacing;
      if (i < glyphs.length - 1) x += font.getKerningValue(g, glyphs[i + 1]) * k;
    });
    return { polys, width: Math.max(0, x - spacing), y: -li * step };
  });

  const maxW = Math.max(...lineData.map((l) => l.width), 0);
  let region = [];
  const lineBoxes = [];
  for (const l of lineData) {
    const dx = align === 'left' ? 0 : align === 'right' ? maxW - l.width : (maxW - l.width) / 2;
    const r = union(...l.polys.map((p) => rawPolygon(p.map(([px, py]) => [px + dx, py + l.y]))));
    if (r.length) {
      const b = bbox(r);
      lineBoxes.push({ x0: b.x0, x1: b.x1, y0: l.y, y1: l.y + size });
    }
    region = region.concat(r);
  }
  region = union(region);
  const b = bbox(region);
  const dx = -b.cx, dy = -b.cy;
  return {
    region: translate(region, dx, dy),
    lines: lineBoxes.map((l) => ({ x0: l.x0 + dx, x1: l.x1 + dx, y0: l.y0 + dy, y1: l.y1 + dy })),
    capHeight: size,
  };
}

export { SCALE };
