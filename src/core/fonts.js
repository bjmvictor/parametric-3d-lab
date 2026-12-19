// Carregamento de fontes (TTF locais, licença OFL) e conversão de texto em regiões 2D.
import opentype from 'opentype.js';
import { rawPolygon, union, bbox, translate, SCALE } from './geom2d.js';

export const FONTS = [
  { id: 'roboto', name: 'Roboto Black' },
  { id: 'fredoka', name: 'Fredoka' },
  { id: 'baloo-2', name: 'Baloo' },
  { id: 'titan-one', name: 'Titan One' },
  { id: 'luckiest-guy', name: 'Luckiest Guy' },
  { id: 'bangers', name: 'Bangers' },
  { id: 'anton', name: 'Anton' },
  { id: 'bebas-neue', name: 'Bebas Neue' },
  { id: 'righteous', name: 'Righteous' },
  { id: 'comfortaa', name: 'Comfortaa' },
  { id: 'orbitron', name: 'Orbitron' },
  { id: 'audiowide', name: 'Audiowide' },
  { id: 'pacifico', name: 'Pacifico' },
  { id: 'lobster', name: 'Lobster' },
  { id: 'dancing-script', name: 'Dancing Script' },
  { id: 'courgette', name: 'Courgette' },
  { id: 'great-vibes', name: 'Great Vibes' },
  { id: 'permanent-marker', name: 'Permanent Marker' },
];

export const fontOptions = FONTS.map((f) => ({ value: f.id, label: f.name }));

const cache = new Map();
export function loadFont(id) {
  if (!cache.has(id)) {
    const url = `${import.meta.env?.BASE_URL ?? "/"}fonts/${id}.ttf`;
    cache.set(
      id,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`Fonte não encontrada: ${id}`);
          return r.arrayBuffer();
        })
        .then((buf) => opentype.parse(buf))
    );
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
