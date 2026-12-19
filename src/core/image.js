// Imagens para relevo: decodificação (navegador), imagem de exemplo e amostragem em grade.
// Luminância sempre normalizada em 0..1 (0 = preto, 1 = branco).

const cache = new Map();

/** Decodifica uma imagem (data URL) em luminância { w, h, data }. Transparência vira branco. */
export async function decodeLuma(src) {
  if (cache.has(src)) return cache.get(src);
  const blob = await (await fetch(src)).blob();
  const bmp = await createImageBitmap(blob);
  const w = bmp.width, h = bmp.height;
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  const data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
  const out = { w, h, data };
  cache.clear(); // guarda só a última
  cache.set(src, out);
  return out;
}

/** Lê um arquivo de imagem e reduz para no máximo `max` px no maior lado (data URL JPEG). */
export async function fileToDataURL(file, max = 600) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.92);
}

/** Paisagem procedural (céu, sol e montanhas) usada quando nenhuma imagem foi escolhida. */
let demo;
export function demoLuma() {
  if (demo) return demo;
  const w = 360, h = 240, data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      let l = 0.35 + 0.5 * (1 - v);                              // céu: mais claro no alto
      const d = Math.hypot(u - 0.68, (v - 0.34) * 1.0);
      l = Math.max(l, d < 0.1 ? 1 : 1 - (d - 0.1) * 2.2);        // sol com brilho
      const far = 0.56 + 0.07 * Math.sin(u * 9) + 0.04 * Math.sin(u * 23 + 1);
      if (v > far) l = 0.5 - (v - far) * 0.6;                     // serra ao fundo
      const near = 0.74 + 0.06 * Math.sin(u * 6 + 2) + 0.025 * Math.sin(u * 19);
      if (v > near) l = 0.08 + 0.12 * (1 - (v - near) * 3);       // montanha da frente
      data[y * w + x] = Math.min(1, Math.max(0, l));
    }
  }
  return (demo = { w, h, data });
}

/**
 * Amostra a imagem numa grade cols×rows (bilinear), com suavização, brilho/contraste e inversão.
 * smooth = raio do desfoque em células. Linha 0 = topo da imagem.
 */
export function sampleGrid(img, cols, rows, { brightness = 0, contrast = 1, invert = false, smooth = 0 } = {}) {
  const out = new Float32Array(cols * rows);
  const { w, h, data } = img;
  for (let j = 0; j < rows; j++) {
    const fy = Math.min(h - 1, Math.max(0, (j / (rows - 1)) * (h - 1)));
    const y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let i = 0; i < cols; i++) {
      const fx = Math.min(w - 1, Math.max(0, (i / (cols - 1)) * (w - 1)));
      const x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      const a = data[y0 * w + x0] * (1 - tx) + data[y0 * w + x1] * tx;
      const b = data[y1 * w + x0] * (1 - tx) + data[y1 * w + x1] * tx;
      out[j * cols + i] = a * (1 - ty) + b * ty;
    }
  }
  const r = Math.round(smooth);
  if (r > 0) boxBlur(out, cols, rows, r);
  for (let k = 0; k < out.length; k++) {
    let l = (out[k] - 0.5) * contrast + 0.5 + brightness;
    l = Math.min(1, Math.max(0, l));
    out[k] = invert ? 1 - l : l;
  }
  return out;
}

function boxBlur(a, w, h, r) {
  const tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) { // duas passadas ≈ desfoque suave
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } }
      tmp[y * w + x] = s / n;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } }
      a[y * w + x] = s / n;
    }
  }
}
