import { union, bbox, translate, isEmpty } from '../core/geom2d.js';
import { iconRegion } from '../core/icons.js';
import { rotateIcon } from '../core/features.js';

/** Posiciona o ícone ao lado do texto. Retorna {content, icon, lines}. */
export function withIcon(text, p) {
  const tb = bbox(text.region);
  if (!p.icon || p.icon === 'none') return { content: text.region, icon: [], lines: text.lines };
  let icon = rotateIcon(iconRegion(p.icon, p.iconSize), p.iconRot);
  const ib = bbox(icon);
  const gap = 1.5; // afastamento inicial; o ajuste fino é feito pela posição X/Z
  let dx = 0, dy = 0;
  if (isEmpty(text.region)) dx = dy = 0;
  else if (p.iconPos === 'left') { dx = tb.x0 - gap - ib.w / 2; dy = tb.cy; }
  else if (p.iconPos === 'top') { dx = tb.cx; dy = tb.y1 + gap + ib.h / 2; }
  else { dx = tb.x1 + gap + ib.w / 2; dy = tb.cy; }
  dx += p.iconX || 0;
  dy += p.iconZ || 0;
  icon = translate(icon, dx - ib.cx, dy - ib.cy);
  // conecta o ícone ao texto com uma barra virtual
  const lines = [...text.lines];
  if (!isEmpty(text.region)) {
    if (p.iconPos === 'top') lines.push({ x0: dx - 0.5, x1: dx + 0.5, y0: tb.cy, y1: dy });
    else lines.push({ x0: Math.min(dx, tb.cx), x1: Math.max(dx, tb.cx), y0: dy - 1, y1: dy + 1 });
  }
  return { content: union(text.region, icon), icon, lines };
}

export const fileSafe = (s) =>
  String(s || 'modelo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').slice(0, 40) || 'modelo';
