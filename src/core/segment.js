// Separa a imagem em regiões de cor (k-means em Lab + filtro de maioria para regiões contínuas).
// Cada região recebe sua própria pilha de filamentos (impressão multicolor por camada, ex.: AMS).

/** k-means ponderado sobre amostras Lab; retorna os centros. */
function kmeans({ lab, w }, R) {
  const m = w.length;
  if (m <= R) return Array.from({ length: R }, (_, r) => [...lab.slice((r % m) * 3, (r % m) * 3 + 3)]);
  // início k-means++ determinístico: a amostra mais frequente, depois a mais distante (ponderada)
  let first = 0;
  for (let i = 1; i < m; i++) if (w[i] > w[first]) first = i;
  const cen = [[...lab.slice(first * 3, first * 3 + 3)]];
  while (cen.length < R) {
    let best = 0, bd = -1;
    for (let i = 0; i < m; i++) {
      let d = Infinity;
      for (const c of cen) d = Math.min(d, (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2);
      if (d * w[i] > bd) { bd = d * w[i]; best = i; }
    }
    cen.push([...lab.slice(best * 3, best * 3 + 3)]);
  }
  for (let it = 0; it < 25; it++) {
    const acc = cen.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < m; i++) {
      const r = nearest(cen, lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
      acc[r][0] += lab[i * 3] * w[i]; acc[r][1] += lab[i * 3 + 1] * w[i]; acc[r][2] += lab[i * 3 + 2] * w[i]; acc[r][3] += w[i];
    }
    acc.forEach((a, r) => { if (a[3]) cen[r] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  return cen.sort((a, b) => a[0] - b[0]); // do mais escuro ao mais claro (ordem estável)
}

function nearest(cen, L, A, B) {
  let b = 0, bd = Infinity;
  for (let r = 0; r < cen.length; r++) {
    const d = (L - cen[r][0]) ** 2 + (A - cen[r][1]) ** 2 + (B - cen[r][2]) ** 2;
    if (d < bd) { bd = d; b = r; }
  }
  return b;
}

/**
 * Região de cada ponto da grade (Uint8Array cols*rows).
 * smooth = raio do filtro de maioria em pontos (remove manchas pequenas e bordas serrilhadas).
 */
export function segmentRegions(lab, samples, cols, rows, R, smooth = 2) {
  const n = cols * rows, out = new Uint8Array(n);
  if (R <= 1) return out;
  const cen = kmeans(samples, R);
  for (let i = 0; i < n; i++) out[i] = nearest(cen, lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
  if (smooth > 0) {
    const tmp = new Uint8Array(n), cnt = new Uint16Array(R);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        cnt.fill(0);
        for (let dy = -smooth; dy <= smooth; dy++) {
          const y = j + dy; if (y < 0 || y >= rows) continue;
          for (let dx = -smooth; dx <= smooth; dx++) { const x = i + dx; if (x >= 0 && x < cols) cnt[out[y * cols + x]]++; }
        }
        let b = out[j * cols + i];
        for (let r = 0; r < R; r++) if (cnt[r] > cnt[b]) b = r;
        tmp[j * cols + i] = b;
      }
      out.set(tmp);
    }
  }
  return out;
}
