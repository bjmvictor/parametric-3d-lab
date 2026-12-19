// Ícones gerados proceduralmente como regiões 2D (altura ≈ 1 unidade, depois escalados).
import {
  polygon, circle, ellipse, rect, union, difference, heartShape, starShape,
  scale, center, bbox, opening, rotate, translate,
} from './geom2d.js';

const R = 10; // os ícones são desenhados com ~20 mm e reescalados

const ICONS = {
  heart: () => heartShape(2 * R * 1.1),
  star: () => opening(starShape(R * 1.05, 5, 0.46), 0.6),
  flower: () => {
    const petals = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      petals.push(ellipse(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52, R * 0.48, R * 0.34, a));
    }
    return difference(union(...petals, circle(0, 0, R * 0.42)), circle(0, 0, R * 0.22));
  },
  moon: () => difference(circle(0, 0, R), circle(R * 0.45, R * 0.3, R * 0.82)),
  paw: () =>
    union(
      ellipse(0, -R * 0.35, R * 0.55, R * 0.45),
      ellipse(-R * 0.72, R * 0.18, R * 0.22, R * 0.3, 0.35),
      ellipse(-R * 0.27, R * 0.62, R * 0.22, R * 0.3, 0.12),
      ellipse(R * 0.27, R * 0.62, R * 0.22, R * 0.3, -0.12),
      ellipse(R * 0.72, R * 0.18, R * 0.22, R * 0.3, -0.35)
    ),
  bolt: () =>
    polygon([
      [0.15, 1], [-0.55, -0.08], [-0.05, -0.08], [-0.25, -1], [0.55, 0.15], [0.05, 0.15], [0.35, 1],
    ].map(([x, y]) => [x * R, y * R])),
  crown: () =>
    union(
      polygon([
        [-1, -0.6], [1, -0.6], [1, 0.45], [0.5, 0.0], [0, 0.6], [-0.5, 0.0], [-1, 0.45],
      ].map(([x, y]) => [x * R, y * R])),
      circle(-R, R * 0.5, R * 0.14),
      circle(0, R * 0.68, R * 0.14),
      circle(R, R * 0.5, R * 0.14)
    ),
  music: () =>
    union(
      ellipse(-R * 0.55, -R * 0.65, R * 0.33, R * 0.25, 0.4),
      ellipse(R * 0.55, -R * 0.45, R * 0.33, R * 0.25, 0.4),
      rect(-R * 0.34, -R * 0.65, -R * 0.2, R * 0.65),
      rect(R * 0.76, -R * 0.45, R * 0.9, R * 0.85),
      polygon([[-R * 0.34, R * 0.45], [R * 0.9, R * 0.65], [R * 0.9, R * 0.95], [-R * 0.34, R * 0.75]])
    ),
  sun: () => {
    const rays = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      rays.push(rotate(polygon([[R * 0.62, -R * 0.17], [R * 1.0, 0], [R * 0.62, R * 0.17]]), a));
    }
    return union(circle(0, 0, R * 0.52), ...rays);
  },
  clover: () => {
    const leaves = [];
    for (let i = 0; i < 4; i++) leaves.push(rotate(translate(heartShape(R * 0.95), 0, R * 0.45), (i * Math.PI) / 2 + Math.PI));
    return union(...leaves, rect(-R * 0.06, -R * 1.0, R * 0.06, 0));
  },
  smile: () =>
    difference(
      circle(0, 0, R),
      union(
        ellipse(-R * 0.35, R * 0.3, R * 0.13, R * 0.2),
        ellipse(R * 0.35, R * 0.3, R * 0.13, R * 0.2),
        difference(circle(0, -R * 0.05, R * 0.6), rect(-R, -R * 0.15, R, R))
      )
    ),
  gamepad: () =>
    difference(
      union(
        ellipse(-R * 0.55, -R * 0.05, R * 0.45, R * 0.5),
        ellipse(R * 0.55, -R * 0.05, R * 0.45, R * 0.5),
        rect(-R * 0.6, -R * 0.15, R * 0.6, R * 0.45)
      ),
      union(
        rect(-R * 0.75, R * 0.02, -R * 0.35, R * 0.14),
        rect(-R * 0.61, -R * 0.12, -R * 0.49, R * 0.28),
        circle(R * 0.45, R * 0.12, R * 0.09),
        circle(R * 0.65, -R * 0.05, R * 0.09)
      )
    ),
};

export const ICON_OPTIONS = [
  { value: 'none', label: 'Nenhum' },
  { value: 'heart', label: 'Coração' },
  { value: 'star', label: 'Estrela' },
  { value: 'flower', label: 'Flor' },
  { value: 'moon', label: 'Lua' },
  { value: 'paw', label: 'Pata' },
  { value: 'bolt', label: 'Raio' },
  { value: 'crown', label: 'Coroa' },
  { value: 'music', label: 'Nota musical' },
  { value: 'sun', label: 'Sol' },
  { value: 'clover', label: 'Trevo' },
  { value: 'smile', label: 'Carinha' },
  { value: 'gamepad', label: 'Controle' },
];

const cache = new Map();
/** Região do ícone centralizada na origem com a altura (mm) pedida. */
export function iconRegion(id, height) {
  if (!ICONS[id]) return [];
  if (!cache.has(id)) cache.set(id, center(ICONS[id]()));
  const base = cache.get(id);
  const b = bbox(base);
  return scale(base, height / b.h);
}
