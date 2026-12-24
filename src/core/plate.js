// Distribuição de vários objetos na mesa: lado a lado, com espaço entre eles.

/**
 * @param boxes [{x0, y0, x1, y1} | null] caixa de cada objeto na posição original (null = ainda sem peça)
 * @param o {gap: espaço entre objetos (mm), maxW: largura da fileira antes de começar outra (mm)}
 * @returns [[dx, dy]] deslocamento de cada objeto; o conjunto fica centrado na origem
 */
export function arrange(boxes, { gap = 8, maxW = 230 } = {}) {
  const rows = [];
  boxes.forEach((b, i) => {
    if (!b) return;
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    let row = rows.at(-1);
    if (!row || row.w + gap + w > maxW) rows.push((row = { w: -gap, h: 0, items: [] }));
    row.items.push({ i, b, x: row.w + gap });
    row.w += gap + w;
    row.h = Math.max(row.h, h);
  });
  const out = boxes.map(() => [0, 0]);
  const total = rows.reduce((s, r) => s + r.h, 0) + gap * Math.max(0, rows.length - 1);
  let y = total / 2;
  for (const r of rows) {
    for (const { i, b, x } of r.items) out[i] = [x - r.w / 2 - b.x0, y - r.h / 2 - (b.y0 + b.y1) / 2];
    y -= r.h + gap;
  }
  return out;
}

/** Caixa (vista de cima) de uma lista de geometrias. */
export function footprint(geometries) {
  let out = null;
  for (const g of geometries) {
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    out = out
      ? { x0: Math.min(out.x0, min.x), y0: Math.min(out.y0, min.y), x1: Math.max(out.x1, max.x), y1: Math.max(out.y1, max.y) }
      : { x0: min.x, y0: min.y, x1: max.x, y1: max.y };
  }
  return out;
}
