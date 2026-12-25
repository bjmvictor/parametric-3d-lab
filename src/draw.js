// Desenho à mão livre direto na peça: pincel e borracha sobre a face de cima. Cada traço vira parte do modelo.
import { h } from './ui.js';
import { icon } from './icons.js';
import { t, num } from './i18n.js';
import { addStroke, undoStroke } from './core/texture.js';

let current = null; // sessão aberta
let brush = 2, erase = false; // lembra a última ferramenta usada

export const stopDrawing = () => current?.stop();
export const isDrawingNow = () => !!current;

/**
 * Abre o modo de desenho.
 * @param o {viewer, stage, bar, canvas, surface(): {x, y, z} | null (centro da face, na mesa),
 *           get(): desenho atual, set(texto), toast(msg), onStop()}
 */
export function startDrawing(o) {
  stopDrawing();
  const { viewer, stage, bar, canvas } = o;
  const ctx = canvas.getContext('2d');
  let points = null, hover = null, pointer = null;
  const history = new AbortController(), on = { signal: history.signal, capture: true };

  const toWorld = (e) => {
    const s = o.surface(), p = s && viewer.planePoint(e.clientX, e.clientY, s.z);
    return p && [p[0] - s.x, p[1] - s.y];
  };
  const paint = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = stage.clientWidth, H = stage.clientHeight;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = o.surface();
    if (!s) return;
    const px = ([x, y]) => viewer.toScreen(s.x + x, s.y + y, s.z);
    const wide = (p) => { const [a, b] = px(p), [c, d] = px([p[0] + brush, p[1]]); return Math.hypot(c - a, d - b); };
    ctx.lineCap = ctx.lineJoin = 'round';
    if (points) {
      ctx.strokeStyle = erase ? 'rgba(230, 57, 70, .55)' : 'rgba(22, 163, 106, .75)';
      ctx.lineWidth = wide(points[0]);
      ctx.beginPath();
      ctx.moveTo(...px(points[0]));
      for (const p of points.length > 1 ? points.slice(1) : points) ctx.lineTo(...px(p));
      ctx.stroke();
    }
    if (hover) {
      ctx.beginPath();
      ctx.arc(...px(hover), wide(hover) / 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = erase ? '#e63946' : '#16a36a'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  };

  /* ponteiro: o botão esquerdo (ou o dedo) desenha; os outros continuam movendo a câmera */
  const el = viewer.container;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (points) return; // segundo dedo
    const p = toWorld(e);
    if (!p) return;
    e.preventDefault();
    pointer = e.pointerId;
    el.setPointerCapture(pointer);
    points = [p];
    hover = p;
    paint();
  }, on);
  el.addEventListener('pointermove', (e) => {
    if (points && e.pointerId !== pointer) return;
    const p = toWorld(e);
    if (!p) return;
    hover = p;
    if (points) {
      e.stopPropagation();
      const q = points.at(-1);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.08) points.push(p);
    }
    paint();
  }, on);
  const finish = (e, keep) => {
    if (!points || e.pointerId !== pointer) return;
    e.stopPropagation();
    const done = points;
    points = null;
    if (keep) {
      const next = addStroke(o.get(), { erase, width: brush, points: done });
      if (next == null) o.toast(t('O desenho chegou ao limite de detalhes. Apague ou desfaça alguma parte.'));
      else change(next);
    }
    paint();
  };
  el.addEventListener('pointerup', (e) => finish(e, true), on);
  el.addEventListener('pointercancel', (e) => finish(e, false), on);
  el.addEventListener('pointerleave', () => { if (!points) { hover = null; paint(); } }, on);
  el.addEventListener('wheel', () => requestAnimationFrame(paint), { ...on, passive: true });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.stopPropagation(); stop(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.matches?.('input[type=text], textarea')) {
      e.preventDefault();
      undo();
    }
  }, on);

  /* barra de ferramentas */
  const button = (cls, ic, label, fn) => {
    const b = h('button', { type: 'button', class: cls }, icon(ic, { size: 15 }), label);
    b.addEventListener('click', fn);
    return b;
  };
  const pen = button('', 'pencil', t('Pincel'), () => tool(false));
  const rub = button('', 'eraser', t('Borracha'), () => tool(true));
  const tool = (v) => {
    erase = v;
    for (const [b, x] of [[pen, !v], [rub, v]]) { b.classList.toggle('on', x); b.setAttribute('aria-pressed', String(x)); }
  };
  const size = h('input', { type: 'range', min: 0.4, max: 12, step: 0.1, value: brush, 'aria-label': t('Tamanho do pincel') });
  const label = h('span', { class: 'dw-size' });
  const resize = () => {
    brush = +size.value;
    label.textContent = `${num(brush)} mm`;
    size.style.setProperty('--p', `${((brush - 0.4) / 11.6) * 100}%`);
  };
  size.addEventListener('input', resize);
  const undoB = button('ghost', 'undo-2', t('Desfazer'), () => undo());
  const clearB = button('ghost', 'trash-2', t('Limpar'), () => change(''));
  const change = (v) => { o.set(v); undoB.disabled = clearB.disabled = !v; };
  const undo = () => { if (o.get()) change(undoStroke(o.get())); };
  undoB.disabled = clearB.disabled = !o.get();
  resize();
  tool(erase);
  bar.replaceChildren(h('div', { class: 'seg' }, pen, rub), h('label', { class: 'dw-brush' }, size, label), undoB, clearB,
    button('primary', 'check', t('Concluir'), () => stop()),
    h('small', {}, t('Clique para fazer uma bolinha ou arraste para riscar. A roda do mouse dá zoom.')));
  bar.hidden = canvas.hidden = false;
  stage.classList.add('drawing');

  const stop = () => {
    if (current?.stop !== stop) return;
    current = null;
    history.abort();
    bar.hidden = canvas.hidden = true;
    stage.classList.remove('drawing');
    o.onStop?.();
  };
  current = { stop };
}
