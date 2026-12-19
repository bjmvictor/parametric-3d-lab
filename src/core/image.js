// Imagens para relevo: decodificação (navegador), imagem de exemplo, recorte e amostragem em grade.
// Cores sempre em sRGB 0..1, três valores por pixel.

const cache = new Map();

/** Decodifica uma imagem (data URL) em { w, h, rgb }. Transparência vira branco. */
export async function decodeImage(src) {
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
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { rgb[i * 3] = px[i * 4] / 255; rgb[i * 3 + 1] = px[i * 4 + 1] / 255; rgb[i * 3 + 2] = px[i * 4 + 2] / 255; }
  const out = { w, h, rgb };
  cache.clear(); // guarda só a última
  cache.set(src, out);
  return out;
}

/** Lê um arquivo de imagem e reduz para no máximo `max` px no maior lado (data URL JPEG). */
export async function fileToDataURL(file, max = 800) {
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

/** Pôr do sol procedural (céu em degradê, sol, montanhas, lago) usado quando não há imagem. */
let demo;
export function demoImage() {
  if (demo) return demo;
  const w = 420, h = 280, rgb = new Float32Array(w * h * 3);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
  const top = [0.07, 0.12, 0.38], mid = [0.78, 0.25, 0.48], hor = [1, 0.62, 0.22];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      const sky = (vv) => (vv < 0.32 ? mix(top, mid, vv / 0.32) : mix(mid, hor, (vv - 0.32) / 0.28));
      let c = sky(v);
      const d = Math.hypot(u - 0.62, v - 0.46);
      if (d < 0.09) c = [1, 0.93, 0.55];
      else c = mix(c, [1, 0.85, 0.45], 0.6 - (d - 0.09) * 4);
      const far = 0.5 + 0.06 * Math.sin(u * 9) + 0.04 * Math.sin(u * 23 + 1);
      if (v > far) c = mix([0.42, 0.2, 0.42], [0.25, 0.1, 0.3], (v - far) * 6);
      const near = 0.62 + 0.05 * Math.sin(u * 6 + 2) + 0.025 * Math.sin(u * 19);
      if (v > near) c = mix([0.12, 0.06, 0.16], [0.05, 0.03, 0.08], (v - near) * 5);
      const lake = 0.74;
      if (v > lake) { // reflexo no lago
        const rv = lake - (v - lake) * 1.6;
        const r = sky(Math.max(0, rv));
        c = mix(mix(r, [0.1, 0.15, 0.35], 0.45), [1, 0.85, 0.5], Math.abs(u - 0.62) < 0.05 + (v - lake) * 0.3 && Math.sin(v * 160) > 0 ? 0.6 : 0);
      }
      rgb.set(c, (y * w + x) * 3);
    }
  }
  return (demo = { w, h, rgb });
}

export const ASPECTS = { original: 0, square: 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9 };

/**
 * Janela de recorte normalizada {x0, y0, x1, y1} e proporção final (largura/altura).
 * zoom ≥ 1 aproxima; pan (-1..1) desloca a janela dentro da imagem.
 */
export function cropWindow(img, { aspect = 'original', zoom = 1, panX = 0, panY = 0 } = {}) {
  const a = img.w / img.h;
  const r = ASPECTS[aspect] || a;
  let ww = 1, wh = 1; // fração da imagem
  if (r > a) wh = a / r; else ww = r / a;
  ww /= zoom; wh /= zoom;
  const cx = 0.5 + (panX * (1 - ww)) / 2, cy = 0.5 + (panY * (1 - wh)) / 2;
  return { x0: cx - ww / 2, y0: cy - wh / 2, x1: cx + ww / 2, y1: cy + wh / 2, ratio: r };
}

/**
 * Amostra a janela da imagem numa grade cols×rows (bilinear) com suavização, brilho, contraste e saturação.
 * smooth = raio do desfoque em células. Linha 0 = topo da imagem. Retorna Float32Array cols*rows*3.
 */
export function sampleGrid(img, win, cols, rows, { brightness = 0, contrast = 1, saturation = 1, smooth = 0 } = {}) {
  const out = new Float32Array(cols * rows * 3);
  const { w, h, rgb } = img;
  for (let j = 0; j < rows; j++) {
    const fy = Math.min(h - 1, Math.max(0, (win.y0 + (j / (rows - 1)) * (win.y1 - win.y0)) * h - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let i = 0; i < cols; i++) {
      const fx = Math.min(w - 1, Math.max(0, (win.x0 + (i / (cols - 1)) * (win.x1 - win.x0)) * w - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const a = rgb[(y0 * w + x0) * 3 + c] * (1 - tx) + rgb[(y0 * w + x1) * 3 + c] * tx;
        const b = rgb[(y1 * w + x0) * 3 + c] * (1 - tx) + rgb[(y1 * w + x1) * 3 + c] * tx;
        out[(j * cols + i) * 3 + c] = a * (1 - ty) + b * ty;
      }
    }
  }
  const r = Math.round(smooth);
  if (r > 0) for (let c = 0; c < 3; c++) boxBlur(out, cols, rows, r, c);
  for (let k = 0; k < out.length; k += 3) {
    const l = 0.2126 * out[k] + 0.7152 * out[k + 1] + 0.0722 * out[k + 2];
    for (let c = 0; c < 3; c++) {
      let v = l + (out[k + c] - l) * saturation;
      v = (v - 0.5) * contrast + 0.5 + brightness;
      out[k + c] = Math.min(1, Math.max(0, v));
    }
  }
  return out;
}

function boxBlur(a, w, h, r, c) {
  const src = new Float32Array(w * h), tmp = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) src[i] = a[i * 3 + c];
  for (let pass = 0; pass < 2; pass++) { // duas passadas ≈ desfoque suave
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += src[y * w + xx]; n++; } }
      tmp[y * w + x] = s / n;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } }
      src[y * w + x] = s / n;
    }
  }
  for (let i = 0; i < w * h; i++) a[i * 3 + c] = src[i];
}
