// Medidas dos celulares, em mm, sempre vistos POR TRÁS: x a partir do centro (negativo = esquerda), y a partir do topo.
// src diz de onde vieram:
//   official: desenho técnico da Apple (Accessory Design Guidelines) ou modelo 3D publicado pela Samsung;
//   photo: estimadas em fotos de catálogo, com a escala dada pelo tamanho oficial do aparelho (erro de até ~1 mm).
import { polygon, circle, roundRect, union, difference, intersection, isEmpty, convexHull } from './geom2d.js';

/* ---------- cantos ---------- */
// Recuos (dx, dy) do canto até a diagonal; a outra metade é o espelho. O 1º ponto é onde o lado reto termina.
const S25 = [[0, 12.5], [0.21, 7.15], [0.5, 5.91], [0.99, 4.71], [1.68, 3.57]];
const S25P = [[0, 13], [0.33, 7.08], [0.74, 5.86], [1.29, 4.68], [1.98, 3.6]];
const S25U = [[0, 7.5], [0.22, 3.87], [0.43, 3.15], [0.72, 2.56], [1.08, 2.02]];
const S24 = [[0, 12.5], [0.25, 7.12], [0.65, 5.69], [1.19, 4.46], [2.35, 2.82]];
const S24P = [[0, 13], [0.27, 7.65], [0.55, 6.41], [1.57, 4.25], [2.33, 3.24]];
const S26 = [[0, 11.5], [0.2, 6.2], [0.6, 4.74], [1.02, 3.83], [1.88, 2.59]];
/** Lista da Apple: o ponto i é (d[i], d[n - i]). */
const apple = (...d) => d.map((v, i) => [v, d[d.length - 1 - i]]);
const A13 = apple(0, 0.07, 0.92, 3.31, 7.04, 11.43, 15.89), A14 = apple(0, 0.06, 0.86, 3.22, 6.97, 11.38, 15.89);
const A15 = apple(0, 0.04, 0.59, 2.29, 5.24, 9.06, 13.21, 17.4), A15P = apple(0, 0.05, 0.9, 3.48, 7.58, 12.36, 17.24);
const A16P = apple(0, 0.04, 0.89, 3.74, 8.36, 13.75, 19.23), A17 = apple(0, 0.02, 0.48, 2.26, 5.56, 9.87, 14.53, 19.23);
const A17P = apple(0, 0.04, 0.92, 3.8, 8.46, 13.9, 19.43), AIR = apple(0, 0.04, 0.91, 3.78, 8.43, 13.85, 19.4);

/* ---------- atalhos para escrever a tabela ---------- */
const btn = (side, a, b, kind = 'press') => ({ side, a, b, kind });
const mid = (side, c, half, kind) => btn(side, c - half, c + half, kind);
/** Volume e liga/desliga do mesmo lado (Android), à esquerda de quem olha por trás. */
const right = (v0, v1, p0, p1) => [btn(-1, v0, v1), btn(-1, p0, p1)];
/** iPhone: ação (ou chave) e volumes de um lado, lateral e controle da câmera do outro. */
const iphone = ({ act, key, v1, v2, vh = 5.6, side, sh = 8.85, cam }) => [
  key ? mid(1, ...key, 'open') : mid(1, ...act), mid(1, v1, vh), mid(1, v2, vh), mid(-1, side, sh), ...(cam ? [mid(-1, cam, 8.55, 'open')] : []),
];
/** Ilha da câmera: x0, x1 a partir da borda esquerda. */
const isle = (w, x0, x1, y0, y1, r) => ({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, r });
const pill = (x, y0, y1, w) => ({ x, y: (y0 + y1) / 2, w, h: y1 - y0, r: w / 2 });
/** Lentes [x a partir da borda esquerda, y, diâmetro] → a partir do centro. */
const left = (w, ...l) => l.map(([x, y, d]) => [x - w / 2, y, d]);
const column = (x, ys, d) => ys.map((y) => [x, y, d]);

// furos de baixo e de cima: [x, largura]; o conector fica sempre no centro
const SAMSUNG = { bottom: [[-16.6, 13], [15.9, 23]], top: [[-12.4, 7]] };
const APPLE = { bottom: [[-14.5, 14], [14.5, 14]], top: [] };
const GUESS = { bottom: [[-17, 15], [17, 15]], top: [[-11, 8], [11, 8]] }; // lado do alto-falante e do microfone não conferido: abre os dois

const samsung = (id, name, h, w, t, corner, o) => ({ id, name, brand: 'samsung', h, w, t, corner, src: 'official', edge: 0.6, ...SAMSUNG, ...o });
const iph = (id, name, h, w, t, corner, o) => ({ id, name, brand: 'apple', h, w, t, corner, src: 'official', edge: 1.2, ...APPLE, ...o });
const photo = (brand, id, name, h, w, t, r, o) => ({ id, name, brand, h, w, t, corner: r, src: 'photo', edge: 1, bump: 2.5, ...GUESS, ...o });

/**
 * bump: quanto a lente mais alta passa das costas; island: parte elevada em volta das câmeras (a capa abre nela toda);
 * cams: lentes, flash e sensores [x, y, diâmetro]; buttons: {side: -1 esquerda | 1 direita, a, b: início e fim, kind};
 * edge: arredondamento entre as costas e a lateral.
 */
export const PHONES = [
  samsung('galaxy-s25', 'Galaxy S25', 146.9, 70.5, 7.26, S25, { bump: 1.84, cams: [...column(-22.63, [12.59, 28.65, 44.71], 14.54), [-8.42, 20.62, 4.42]], buttons: right(26.69, 46.7, 56.18, 67.19) }),
  samsung('galaxy-s25-plus', 'Galaxy S25+', 158.4, 75.8, 7.37, S25P, { bump: 1.84, cams: [...column(-24.97, [12.92, 29.9, 46.88], 15.45), [-10.21, 21.42, 4.42]], buttons: right(28.33, 48.42, 57.84, 68.93) }),
  samsung('galaxy-s25-ultra', 'Galaxy S25 Ultra', 162.8, 77.6, 8.26, S25U, { bump: 2.44, bottom: [[-16.6, 20], [15.9, 23], [32.5, 8]],
    cams: [...column(-24.64, [14.18, 32.43, 50.68], 16.38), [-7.85, 32.43, 9.37], [-7.85, 14.18, 9.95], [-7.82, 23.32, 4.42]], buttons: right(31.07, 52.11, 61.56, 73.22) }),
  samsung('galaxy-s26', 'Galaxy S26', 149.55, 71.68, 7.2, S26, { bump: 3.24, island: pill(-21.99, 3.7, 56.12, 20.31), cams: [...column(-21.99, [13.85, 29.91, 45.97], 14.6), [-6.49, 21.88, 4.3]], buttons: right(25.81, 45.83, 55.32, 68.68) }),
  samsung('galaxy-s26-plus', 'Galaxy S26+', 158.45, 75.79, 7.3, S26, { bump: 3.24, island: pill(-24.39, 3.46, 56.06, 20.13), cams: [...column(-24.39, [13.51, 29.76, 46.01], 14.6), [-8.88, 21.63, 4.3]], buttons: right(26.02, 46.02, 55.52, 68.88) }),
  samsung('galaxy-s26-ultra', 'Galaxy S26 Ultra', 163.6, 78.06, 7.95, S26, { bump: 4.45, island: pill(-24.2, 4.16, 61.96, 21.41), bottom: [[-16.6, 20], [15.9, 23], [32.5, 8]],
    cams: [...column(-24.17, [14.86, 33.07, 51.27], 16.92), [-6.17, 33.06, 9.37], [-6.17, 14.87, 9.37], [-6.17, 24, 3.9]], buttons: right(30.96, 50.97, 60.46, 73.83) }),
  samsung('galaxy-s24', 'Galaxy S24', 147, 70.6, 7.6, S24, { bump: 1.58, cams: [...column(-22.6, [12.63, 28.72, 44.79], 14.5), [-8.92, 20.68, 4.31]], buttons: right(26.72, 46.78, 56.22, 67.26) }),
  samsung('galaxy-s24-plus', 'Galaxy S24+', 158.5, 75.88, 7.7, S24P, { bump: 1.6, cams: [...column(-25.02, [12.91, 30.11, 47.32], 14.6), [-11.11, 21.54, 4.7]], buttons: right(28.75, 48.7, 58.25, 69.21) }),
  samsung('galaxy-s24-ultra', 'Galaxy S24 Ultra', 162.3, 79, 8.7, 0.9, { bump: 2.05, edge: 2, bottom: [[-16.6, 20], [15.9, 23], [32.5, 8]],
    cams: [...column(-24.63, [13.9, 32.15, 50.4], 15.6), [-7.84, 13.9, 9.34], [-7.84, 32.15, 9.34], [-7.84, 23.01, 4.82]], buttons: right(30.74, 51.81, 61.25, 72.24) }),
  photo('samsung', 'galaxy-a56', 'Galaxy A56', 162.2, 77.5, 7.4, 10.5, { island: pill(-23.3, 5.7, 51.7, 17.2), cams: [...column(-23.3, [14.2, 28.7, 43.2], 13.5), [-8.6, 21.9, 4]], buttons: right(28.6, 48.6, 58.7, 69) }),
  photo('samsung', 'galaxy-a55', 'Galaxy A55', 161.1, 77.4, 8.2, 10.5, { cams: [...column(-25.4, [13, 29.6, 46.2], 14), [-12.6, 21.3, 4.2]], buttons: right(28.3, 48.6, 58.3, 69) }),
  photo('samsung', 'galaxy-a36', 'Galaxy A36', 162.9, 78.2, 7.4, 10.5, { island: pill(-23.95, 6.6, 52.2, 17.4), cams: [...column(-23.95, [15.3, 29.4, 43.5], 13.5), [-8.85, 22.4, 4.2]], buttons: right(28.1, 48.7, 58.7, 69.2) }),
  photo('samsung', 'galaxy-a26', 'Galaxy A26', 164, 77.5, 7.7, 10, { island: pill(-23.6, 6.4, 52.2, 17.7), cams: [...column(-23.6, [15.2, 29.3, 43.4], 13), [-8.6, 22.1, 4]], buttons: right(28.5, 48.6, 57.5, 71.5) }),
  photo('samsung', 'galaxy-a16', 'Galaxy A16', 164.4, 77.9, 7.9, 10, { cams: [...column(-25.7, [13.2, 29.2, 45.2], 13.8), [-12.7, 21.2, 4.2]], buttons: right(28, 48.6, 57.5, 71.5) }),

  iph('iphone-17-pro-max', 'iPhone 17 Pro Max', 163.43, 77.98, 8.75, A17P, { bump: 4.43, island: isle(77.98, 1.2, 76.78, 1.2, 48.5, 14),
    cams: left(77.98, [14.37, 14.37, 16.2], [14.37, 33.61, 16.2], [32.36, 23.99, 16.2], [64.16, 13.82, 6.8], [64.16, 34.16, 6.65]), buttons: iphone({ act: [34.28, 3.45], v1: 48.43, v2: 62.63, side: 55.53, cam: 111.82 }) }),
  iph('iphone-17-pro', 'iPhone 17 Pro', 150.01, 71.85, 8.75, A17P, { bump: 4.43, island: isle(71.85, 1.2, 70.65, 1.2, 48.5, 14),
    cams: left(71.85, [14.37, 14.37, 16.2], [14.37, 33.61, 16.2], [32.36, 23.99, 16.2], [58.03, 13.82, 6.8], [58.03, 34.16, 6.65]), buttons: iphone({ act: [34.28, 3.45], v1: 48.43, v2: 62.63, side: 55.53, cam: 98.4 }) }),
  iph('iphone-air', 'iPhone Air', 156.18, 74.7, 5.64, AIR, { bump: 5.68, island: isle(74.7, 2, 72.7, 2, 34.5, 15), bottom: [[-9.5, 9], [9.5, 9]],
    cams: left(74.7, [16.29, 16.29, 15.82], [51.34, 16.29, 2.3], [58.42, 16.29, 6.3]), buttons: iphone({ act: [34.08, 3.45], v1: 48.23, v2: 62.43, side: 55.33, sh: 8.9, cam: 104.77 }) }),
  iph('iphone-17', 'iPhone 17', 149.61, 71.45, 7.95, A17, { bump: 3.45, island: isle(71.45, 1.18, 26.06, 1.34, 43.62, 12.4),
    cams: left(71.45, [13.62, 13.62, 16], [13.62, 31.34, 16], [30.41, 22.48, 6.28]), buttons: iphone({ act: [34.08, 3.45], v1: 48.23, v2: 62.43, side: 55.32, cam: 98.2 }) }),
  iph('iphone-16-pro-max', 'iPhone 16 Pro Max', 163.03, 77.58, 8.25, A16P, { bump: 4.28, island: isle(77.58, 1.04, 45.22, 1.04, 46.54, 13.1),
    cams: left(77.58, [14.17, 14.17, 16.2], [14.17, 33.41, 16.2], [32.16, 23.79, 16.2], [32.16, 10.22, 6.92]), buttons: iphone({ act: [34.08, 3.45], v1: 48.23, v2: 62.43, side: 55.33, cam: 111.62 }) }),
  iph('iphone-16-pro', 'iPhone 16 Pro', 149.61, 71.45, 8.25, A16P, { bump: 4.28, island: isle(71.45, 1.04, 45.22, 1.04, 46.54, 13.1),
    cams: left(71.45, [14.17, 14.17, 16.2], [14.17, 33.41, 16.2], [32.16, 23.79, 16.2], [32.16, 10.22, 6.92]), buttons: iphone({ act: [34.08, 3.45], v1: 48.23, v2: 62.43, side: 55.33, cam: 98.19 }) }),
  iph('iphone-16', 'iPhone 16', 147.64, 71.63, 7.81, A15, { bump: 3.48, island: isle(71.63, 1.09, 26.16, 1.25, 43.72, 12.5),
    cams: left(71.63, [13.62, 13.62, 16], [13.62, 31.34, 16], [30.01, 22.48, 6.28]), buttons: iphone({ act: [34.08, 3.45], v1: 48.23, v2: 62.43, side: 55.33, cam: 96.23 }) }),
  iph('iphone-16e', 'iPhone 16e', 146.71, 71.52, 7.8, A14, { bump: 1.68, cams: left(71.52, [13.32, 13.32, 14.97], [24.3, 13.32, 2], [29.88, 13.32, 3.75]),
    buttons: iphone({ act: [31.28, 3.77], v1: 45.43, v2: 59.63, vh: 5.92, side: 52.53, sh: 9.17 }) }),
  iph('iphone-15-pro-max', 'iPhone 15 Pro Max', 159.86, 76.73, 8.25, A15P, { bump: 4.07, island: isle(76.73, 1.04, 45.22, 1.04, 46.54, 13.1),
    cams: left(76.73, [14.17, 14.17, 16.2], [14.17, 33.41, 16.2], [32.16, 23.79, 16.2], [32.16, 10.22, 6.92]), buttons: iphone({ act: [31.67, 3.02], v1: 45.22, v2: 59.42, side: 56.17 }) }),
  iph('iphone-15-pro', 'iPhone 15 Pro', 146.61, 70.6, 8.25, A15P, { bump: 3.78, island: isle(70.6, 1.04, 45.22, 1.04, 46.54, 13.1),
    cams: left(70.6, [14.17, 14.17, 16.2], [14.17, 33.41, 16.2], [32.16, 23.79, 16.2], [32.16, 10.22, 6.92]), buttons: iphone({ act: [31.67, 3.02], v1: 45.22, v2: 59.42, side: 56.17 }) }),
  iph('iphone-15', 'iPhone 15', 147.64, 71.63, 7.81, A15, { bump: 3.48, island: isle(71.63, 1.22, 37.15, 1.22, 37.15, 11.5),
    cams: left(71.63, [12.73, 12.73, 15.07], [25.64, 25.64, 15.07], [27.32, 11.06, 6.28]), buttons: iphone({ key: [32.83, 2.96], v1: 46.27, v2: 60.47, side: 53.37 }) }),
  iph('iphone-14', 'iPhone 14', 146.71, 71.52, 7.8, A14, { bump: 3.42, island: isle(71.52, 1.15, 35.9, 1.15, 35.9, 10.7),
    cams: left(71.52, [11.88, 11.88, 14.38], [24.63, 24.63, 14.38], [26.3, 10.21, 6.28]), buttons: iphone({ key: [31.98, 2.96], v1: 45.43, v2: 59.63, vh: 5.92, side: 52.53, sh: 9.17 }) }),
  iph('iphone-13', 'iPhone 13', 146.7, 71.52, 7.65, A13, { bump: 2.59, island: isle(71.52, 1.15, 35.12, 1.15, 35.12, 10.7),
    cams: left(71.52, [11.88, 11.88, 13.69], [24.24, 24.24, 13.69], [26.11, 10.01, 6.28]), buttons: iphone({ key: [32.22, 2.9], v1: 45.53, v2: 59.53, vh: 5.82, side: 52.53, sh: 9.07 }) }),

  photo('xiaomi', 'redmi-note-14-5g', 'Redmi Note 14 5G', 162.4, 75.7, 8, 10, { island: { x: -9.85, y: 29.15, w: 46, h: 47.3, r: 8 }, cams: [[-20, 17.8, 19.5], [-20, 39.4, 19.5], [1.9, 28.6, 14]], buttons: right(38.8, 59, 65.8, 76) }),
  photo('xiaomi', 'redmi-note-14-pro-5g', 'Redmi Note 14 Pro 5G', 162.3, 74.4, 8.4, 9, { island: { x: 0, y: 32.7, w: 48.9, h: 49.4, r: 18 }, cams: [[-10.5, 21.8, 17], [10.5, 21.8, 17], [-10.5, 42.9, 17], [10.5, 42.9, 17]], buttons: right(39.5, 59.5, 66.6, 76.5) }),
  photo('xiaomi', 'redmi-note-13-5g', 'Redmi Note 13 5G', 161.1, 75, 7.6, 7, { island: { x: -11.25, y: 27.2, w: 42.3, h: 44.6, r: 5 }, cams: [[-20.6, 16.4, 17.5], [-20.6, 37.6, 17.5], [1.4, 37.6, 8.6]], buttons: right(37, 57.5, 63.3, 76.3) }),
  photo('xiaomi', 'redmi-note-13-4g', 'Redmi Note 13 4G', 162.2, 75.7, 8, 9.5, { top: [[24, 9], [10, 9], [-9, 6], [-20.5, 5]],
    cams: [[-20.7, 16.3, 20.2], [-20.7, 38.3, 20.2], [0.3, 16.3, 10.2], [0.3, 38.3, 9.6]], buttons: right(37.4, 58.6, 64.5, 76.2) }),
  photo('xiaomi', 'poco-x7-pro', 'Poco X7 Pro', 160.8, 75.2, 8.3, 9.5, { island: pill(-20.35, 5.6, 50.5, 22.7), top: [[13.5, 7], [-9, 6], [-22, 6]],
    cams: [[-20.35, 16.6, 19.5], [-20.35, 39, 19.5], [-0.9, 16.9, 6.5]], buttons: right(35.2, 55.2, 62.2, 72.3) }),
  photo('xiaomi', 'xiaomi-15', 'Xiaomi 15', 152.3, 71.2, 8.1, 11, { island: { x: -9.1, y: 26.9, w: 43.5, h: 43.7, r: 10 }, bump: 3.5, cams: [[-18.6, 17.4, 14], [-18.6, 35.6, 14], [-0.8, 35.6, 14], [-0.8, 17.4, 14]], buttons: right(35, 55, 61.7, 72) }),

  photo('motorola', 'moto-g56', 'Moto G56', 165.8, 76.3, 8.4, 10, { island: { x: -14, y: 24.8, w: 44.5, h: 45.6, r: 9 }, cams: [[-23.2, 14.8, 16.5], [-23.2, 35.6, 16.5], [-4.1, 14.8, 13.5], [-4.1, 35.6, 13.5]], buttons: right(34.3, 54, 62, 75) }),
  photo('motorola', 'moto-g85', 'Moto G85', 161.9, 73.1, 7.6, 7, { edge: 2, island: { x: -19, y: 25.4, w: 33, h: 48.3, r: 6 }, cams: [[-21.2, 15.2, 17.5], [-21.2, 35.4, 17.5], [-7.6, 35.5, 7]], buttons: right(32, 51.5, 59.3, 69) }),
  photo('motorola', 'edge-50-fusion', 'Edge 50 Fusion', 161.9, 73.1, 7.9, 7, { edge: 2, island: { x: -19, y: 25.4, w: 33, h: 48.3, r: 6 }, cams: [[-20.2, 16, 17.7], [-20.2, 36, 17.7], [-7.2, 36, 8.5]], buttons: right(31, 50, 58, 67.5) }),

  photo('google', 'pixel-9', 'Pixel 9', 152.8, 72, 8.5, 13.5, { island: { x: 0, y: 24, w: 64.9, h: 21.1, r: 10.5 }, bump: 3.5, cams: [[-22.3, 24, 10], [-6, 24, 14], [21.6, 24, 5]], buttons: right(42, 53, 60.8, 82) }),
  photo('google', 'pixel-9a', 'Pixel 9a', 154.7, 73.3, 8.9, 13.5, { island: { x: -13.6, y: 24, w: 31.1, h: 18.1, r: 9 }, bump: 1, cams: [[-20.3, 24, 10], [-6.6, 24, 11], [9.8, 23.8, 6]], buttons: right(42.8, 54.6, 61.8, 83.3) }),
];

export const BRANDS = [
  { value: 'samsung', label: 'Samsung' }, { value: 'apple', label: 'iPhone' }, { value: 'xiaomi', label: 'Xiaomi' },
  { value: 'motorola', label: 'Motorola' }, { value: 'google', label: 'Google Pixel' }, { value: 'custom', label: 'Outro celular' },
];

/** Aparelho escolhido, já com os ajustes finos. Em "Outro celular", tudo vem dos campos. */
export function phoneOf(p) {
  let ph;
  if (p.brand === 'custom') {
    const yes = (side, a, len) => (len > 0 ? [btn(side, a, a + len)] : []);
    ph = {
      id: 'custom', name: '', brand: 'custom', src: 'custom', w: p.cW, h: p.cH, t: p.cT, corner: p.cR, edge: 1, bump: p.cBump, ...GUESS,
      island: { x: p.cCamX + p.cCamW / 2 - p.cW / 2, y: p.cCamY + p.cCamH / 2, w: p.cCamW, h: p.cCamH, r: p.cCamR }, cams: [],
      buttons: [...yes(+p.cSide, p.cVol, p.cVolL), ...yes(+p.cSide, p.cPow, p.cPowL)],
    };
  } else ph = PHONES.find((x) => x.id === p.phone && x.brand === p.brand) || PHONES.find((x) => x.brand === p.brand) || PHONES[0];
  return { ...ph, w: ph.w + p.dW, h: ph.h + p.dH, t: ph.t + p.dT, camX: p.camX, camY: p.camY };
}

/** Curva suave pelos pontos medidos. */
function smooth(pts, n = 5) {
  const out = [], at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // passos centrípetos: não passa do ponto onde o espaçamento muda
    const k = (u, v) => Math.max(1e-6, Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1])));
    const t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d);
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n;
      out.push([0, 1].map((j) => {
        const mix = (u, v, x, y) => (u * (y - t) + v * (t - x)) / (y - x);
        const A = mix(a[j], b[j], 0, t1), B = mix(b[j], c[j], t1, t2), C = mix(c[j], d[j], t2, t3);
        return Math.max(0, mix(mix(A, B, 0, t2), mix(B, C, t1, t3), t1, t2));
      }));
    }
  }
  return [...out, pts.at(-1)];
}

/** Contorno do aparelho, centrado na origem. */
export function phoneOutline({ w, h, corner }) {
  if (typeof corner === 'number') return roundRect(-w / 2, -h / 2, w / 2, h / 2, corner);
  // a lista da Samsung vai só até a diagonal; a da Apple já é completa
  const last = corner.at(-1), pts = smooth(last[1] < last[0] ? corner : [...corner, ...corner.map(([x, y]) => [y, x]).reverse().filter(([x]) => x > last[0])]);
  const back = [...pts].reverse(), W = w / 2, H = h / 2;
  return polygon([
    ...pts.map(([x, y]) => [-W + x, H - y]), ...back.map(([x, y]) => [W - x, H - y]),
    ...pts.map(([x, y]) => [W - x, -H + y]), ...back.map(([x, y]) => [-W + x, -H + y]),
  ].filter((q, i, l) => Math.hypot(q[0] - l[(i + 1) % l.length][0], q[1] - l[(i + 1) % l.length][1]) > 1e-3));
}

/** Câmeras como regiões: {holes: um furo por lente, island, all}. */
export function cameraRegions(ph) {
  const X = (x) => x + ph.camX, Y = (y) => ph.h / 2 - y + ph.camY;
  const holes = ph.cams.map(([x, y, d]) => circle(X(x), Y(y), d / 2, 72));
  const i = ph.island, island = i ? roundRect(X(i.x) - i.w / 2, Y(i.y) - i.h / 2, X(i.x) + i.w / 2, Y(i.y) + i.h / 2, i.r) : [];
  // flash e sensores pequenos fora da parte alta
  const small = ph.cams.map(([, , d], k) => (d <= 7 && isEmpty(intersection(holes[k], island)) ? holes[k] : [])).flat();
  return { holes, island, small, main: difference(union(island, ...holes), small), all: union(island, ...holes), hull: convexHull(union(island, ...holes)) };
}
