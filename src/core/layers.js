// Pintura com filamento: troca de cor por camada e mistura de cores por transmissão (TD).
// TD (transmission distance) = espessura em mm em que o filamento deixa passar ~10% da luz.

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
 * Ordem de impressão: filamentos ordenados pela altura de início, alinhados às camadas.
 * Retorna [{color, td, z0, z1, layer}] (z1 = início do próximo; o último vai até o topo).
 * Filamentos que começam acima de maxH são descartados.
 */
export function printPlan(p) {
  const list = (p.filaments || [])
    .map((f, i) => ({ color: f.color, td: Math.max(0.05, +f.td || 1), z0: i === 0 ? 0 : snapZ(+f.z || 0, p) }))
    .sort((a, b) => a.z0 - b.z0);
  if (!list.length) return [];
  list[0].z0 = 0;
  const out = [];
  for (const f of list) {
    if (out.length && Math.abs(out[out.length - 1].z0 - f.z0) < 1e-6) out[out.length - 1] = f; // mesma camada: vale o último
    else out.push(f);
  }
  const used = out.filter((f) => f.z0 < p.maxH - 1e-6);
  used.forEach((f, i) => { f.z1 = used[i + 1]?.z0 ?? Infinity; f.layer = layerAt(f.z0, p); });
  return used;
}

export const hexToRgb = (hex) => {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};
export const luminance = (hex) => { const [r, g, b] = hexToRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** Cor (sRGB 0..1) vista de cima numa coluna impressa até a altura z. */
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

/**
 * Distribui as alturas de início: ordena as cores da mais escura para a mais clara
 * (a primeira continua sendo a base) e espaça os inícios por igual entre base e altura máxima.
 */
export function distribute(filaments, p) {
  if (filaments.length < 2) return filaments.map((f) => ({ ...f }));
  const [base, ...rest] = filaments;
  rest.sort((a, b) => luminance(a.color) - luminance(b.color));
  const span = p.maxH - p.baseH;
  return [{ ...base, z: 0 }, ...rest.map((f, i) => ({ ...f, z: snapZ(p.baseH + (i * span) / rest.length, p) }))];
}
