// Pintura com filamento: camadas, troca de filamento e mistura de cores por transmissão (TD).
// TD (transmission distance) = espessura em mm em que o filamento deixa passar ~10% da luz.
//
// A ideia (como HueForge/Chroma Canvas): com uma sequência de filamentos e as camadas onde cada um
// começa, cada altura (nº de camadas) produz uma cor vista de cima. Cada pixel recebe a altura cuja
// cor prevista é a mais próxima da cor original (em Lab). As trocas são otimizadas para minimizar o erro.
import { hexToRgb, rgbToLab, luminance } from './color.js';

export { luminance };

/** Tabela de camadas: N camadas até maxH, nMin camadas de base. Camada k (1..N). */
export function layerTable(p) {
  const fl = p.firstLayer, lh = p.layerH;
  const N = Math.max(2, Math.floor((p.maxH - fl) / lh + 1e-6) + 1);
  const nMin = Math.min(N - 1, Math.max(1, Math.round((p.baseH - fl) / lh) + 1));
  return {
    N, nMin, fl, lh,
    top: (k) => +(fl + (k - 1) * lh).toFixed(4),
    bottom: (k) => (k <= 1 ? 0 : +(fl + (k - 2) * lh).toFixed(4)),
  };
}

/** Altura (mm) arredondada para a borda de camada mais próxima. 0 = início da peça. */
export function snapZ(z, { firstLayer, layerH }) {
  if (z <= 1e-6) return 0;
  return +(firstLayer + Math.max(0, Math.round((z - firstLayer) / layerH)) * layerH).toFixed(4);
}

/** Número (1 = primeira) da camada que começa na altura z. */
export function layerAt(z, { firstLayer, layerH }) {
  if (z <= 1e-6) return 1;
  return Math.round((z - firstLayer) / layerH) + 2;
}

/**
 * Cor (sRGB) vista de cima para cada número de camadas n = 1..N.
 * fils: filamentos em ordem de impressão; starts[j] = camada em que o filamento j começa (starts[0] = 1).
 * Retorna Float32Array (N+1)*3 (índice 0 sem uso).
 */
export function colorCurve(fils, starts, tab) {
  const out = new Float32Array((tab.N + 1) * 3);
  const rgb = fils.map((f) => hexToRgb(f.color));
  const T = fils.map((f) => Math.pow(10, -tab.lh / Math.max(0.05, +f.td || 1)));
  let j = 0, r = rgb[0][0], g = rgb[0][1], b = rgb[0][2];
  for (let k = 1; k <= tab.N; k++) {
    while (j + 1 < fils.length && starts[j + 1] <= k) j++;
    const c = rgb[j];
    if (k === 1) { r = c[0]; g = c[1]; b = c[2]; }
    else { const t = T[j]; r = r * t + c[0] * (1 - t); g = g * t + c[1] * (1 - t); b = b * t + c[2] * (1 - t); }
    out[k * 3] = r; out[k * 3 + 1] = g; out[k * 3 + 2] = b;
  }
  return out;
}

export function curveLab(curve, N) {
  const lab = new Float32Array((N + 1) * 3);
  for (let k = 1; k <= N; k++) lab.set(rgbToLab(curve[k * 3], curve[k * 3 + 1], curve[k * 3 + 2]), k * 3);
  return lab;
}

/** Para cada ponto (Lab), o nº de camadas em [nMin, N] com a cor prevista mais próxima. */
export function matchLayers(lab, cLab, tab) {
  const n = lab.length / 3, out = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const L = lab[i * 3], A = lab[i * 3 + 1], B = lab[i * 3 + 2];
    let best = Infinity, bk = tab.nMin;
    for (let k = tab.nMin; k <= tab.N; k++) {
      const dl = L - cLab[k * 3], da = A - cLab[k * 3 + 1], db = B - cLab[k * 3 + 2];
      const d = dl * dl + da * da + db * db;
      if (d < best) { best = d; bk = k; }
    }
    out[i] = bk;
  }
  return out;
}

/** Amostras de cor representativas (Lab + peso), agrupando cores parecidas. */
export function colorSamples(rgb, max = 400) {
  const bins = new Map();
  for (let i = 0; i < rgb.length; i += 3) {
    const key = (Math.round(rgb[i] * 31) << 10) | (Math.round(rgb[i + 1] * 31) << 5) | Math.round(rgb[i + 2] * 31);
    let e = bins.get(key);
    if (!e) bins.set(key, (e = [0, 0, 0, 0]));
    e[0] += rgb[i]; e[1] += rgb[i + 1]; e[2] += rgb[i + 2]; e[3]++;
  }
  const list = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, max);
  const lab = new Float32Array(list.length * 3), w = new Float32Array(list.length);
  list.forEach((e, i) => { lab.set(rgbToLab(e[0] / e[3], e[1] / e[3], e[2] / e[3]), i * 3); w[i] = e[3]; });
  return { lab, w };
}

function cost(samples, fils, starts, tab) {
  const cLab = curveLab(colorCurve(fils, starts, tab), tab.N);
  const { lab, w } = samples;
  let sum = 0;
  for (let i = 0; i < w.length; i++) {
    const L = lab[i * 3], A = lab[i * 3 + 1], B = lab[i * 3 + 2];
    let best = Infinity;
    for (let k = tab.nMin; k <= tab.N; k++) {
      const dl = L - cLab[k * 3], da = A - cLab[k * 3 + 1], db = B - cLab[k * 3 + 2];
      const d = dl * dl + da * da + db * db;
      if (d < best) best = d;
    }
    sum += Math.sqrt(best) * w[i];
  }
  return sum;
}

function evenStarts(k, tab) {
  const s = [1];
  const span = tab.N - tab.nMin;
  for (let j = 1; j < k; j++) s.push(Math.min(tab.N, tab.nMin + 1 + Math.round(((j - 1) * span) / Math.max(1, k - 1))));
  for (let j = 1; j < k; j++) if (s[j] <= s[j - 1]) s[j] = s[j - 1] + 1; // estritamente crescente
  return s;
}

/** Ajusta as camadas de início (descida por coordenadas) para uma ordem fixa de filamentos. */
function fitStarts(samples, fils, tab, passes = 4) {
  const k = fils.length;
  let s = evenStarts(k, tab);
  if (s[k - 1] > tab.N) return { starts: s, cost: Infinity };
  let best = cost(samples, fils, s, tab);
  for (let pass = 0; pass < passes; pass++) {
    let improved = false;
    for (let j = 1; j < k; j++) {
      // acima de N = filamento não usado (só os últimos da ordem podem ficar de fora)
      const lo = s[j - 1] + 1, hi = j + 1 < k ? s[j + 1] - 1 : tab.N + 1;
      for (let v = lo; v <= hi; v++) {
        if (v === s[j]) continue;
        const old = s[j];
        s[j] = v;
        const c = cost(samples, fils, s, tab);
        if (c < best - 1e-9) { best = c; improved = true; } else s[j] = old;
      }
    }
    if (!improved) break;
  }
  return { starts: s, cost: best };
}

/**
 * Melhor ordem e camadas de troca para os filamentos escolhidos.
 * Busca local na ordem (trocando pares) a partir de duas sementes: do mais escuro ao mais claro, e
 * "branco por baixo" (escuro, depois o mais claro, depois as cores), que deixa as cores mais vivas.
 * Retorna { order: [índices da lista], starts, cost }.
 */
export function optimizeSchedule(samples, filaments, tab) {
  const k = filaments.length;
  const memo = new Map();
  const fit = (order) => {
    const key = order.join(',');
    if (!memo.has(key)) memo.set(key, { order, ...fitStarts(samples, order.map((i) => filaments[i]), tab, 3) });
    return memo.get(key);
  };
  const byLum = filaments.map((_, i) => i).sort((a, b) => luminance(filaments[a].color) - luminance(filaments[b].color));
  const seeds = [byLum];
  if (k >= 3) seeds.push([byLum[0], byLum[k - 1], ...byLum.slice(1, k - 1)]);
  let best = null;
  for (const seed of seeds) {
    let cur = fit(seed);
    for (let round = 0; round < 6; round++) {
      let next = cur;
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        const o = [...cur.order];
        [o[i], o[j]] = [o[j], o[i]];
        const r = fit(o);
        if (r.cost < next.cost) next = r;
      }
      if (next === cur) break;
      cur = next;
    }
    if (!best || cur.cost < best.cost) best = cur;
  }
  return best;
}

/** Diferença média de cor (ΔE em Lab) entre as amostras e a melhor cor alcançável. */
export function meanDeltaE(samples, fils, starts, tab) {
  const total = samples.w.reduce((a, b) => a + b, 0);
  return cost(samples, fils, starts, tab) / total;
}

/**
 * Sugere k filamentos da biblioteca que melhor reproduzem as cores da imagem.
 * Escolha gulosa: o melhor par escuro → claro e depois, a cada passo, o filamento que mais reduz o erro
 * (avaliado com o otimizador completo sobre as cores mais frequentes).
 */
export function suggestPalette(samples, library, k, tab) {
  const m = Math.min(samples.w.length, 120);
  const sub = { lab: samples.lab.slice(0, m * 3), w: samples.w.slice(0, m) };
  let chosen = null, bestC = Infinity;
  for (const a of library) for (const b of library) {
    if (luminance(a.color) >= luminance(b.color)) continue;
    const c = cost(sub, [a, b], evenStarts(2, tab), tab);
    if (c < bestC) { bestC = c; chosen = [a, b]; }
  }
  while (chosen.length < k) {
    let pick = null, pc = Infinity;
    for (const f of library) {
      if (chosen.includes(f)) continue;
      const c = optimizeSchedule(sub, [...chosen, f], tab).cost;
      if (c < pc) { pc = c; pick = f; }
    }
    if (!pick) break;
    chosen = [...chosen, pick];
  }
  return chosen.sort((a, b) => luminance(a.color) - luminance(b.color));
}

/** Cor (sRGB 0..1) vista de cima numa coluna impressa até a altura z, com plano [{color, td, z0, z1}]. */
export function stackColor(plan, z) {
  let c = hexToRgb(plan[0].color);
  for (let i = 1; i < plan.length; i++) {
    const f = plan[i];
    if (z <= f.z0 + 1e-6) break;
    const t = Math.min(z, f.z1) - f.z0;
    const T = Math.pow(10, -t / f.td);
    const k = hexToRgb(f.color);
    c = [c[0] * T + k[0] * (1 - T), c[1] * T + k[1] * (1 - T), c[2] * T + k[2] * (1 - T)];
  }
  return c;
}
