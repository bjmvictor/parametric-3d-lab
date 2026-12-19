// Gera o painel de parâmetros a partir do schema do modelo.
import { iconRegion } from './core/icons.js';
import { FONTS } from './core/fonts.js';
import { SCALE } from './core/geom2d.js';

const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};

/* ---------- fontes: registra @font-face para pré-visualização ---------- */
let fontsRegistered = false;
function registerFonts() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const css = FONTS.map(
    (f) => `@font-face{font-family:"u3d-${f.id}";src:url("${import.meta.env.BASE_URL}fonts/${f.id}.ttf");font-display:swap}`
  ).join('');
  document.head.append(h('style', {}, css));
}

/* ---------- ícone → SVG ---------- */
const svgCache = new Map();
export function iconSVG(id, size = 22) {
  if (id === 'none') return `<svg viewBox="-10 -10 20 20" width="${size}" height="${size}"><path d="M-6 6L6 -6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle r="8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
  if (!svgCache.has(id)) {
    const r = iconRegion(id, 18);
    const d = r.map((path) => 'M' + path.map((p) => `${(p.X / SCALE).toFixed(2)} ${(-p.Y / SCALE).toFixed(2)}`).join('L') + 'Z').join('');
    svgCache.set(id, d);
  }
  return `<svg viewBox="-11 -11 22 22" width="${size}" height="${size}"><path d="${svgCache.get(id)}" fill="currentColor" fill-rule="nonzero"/></svg>`;
}

/* ---------- controles ---------- */
function rangeControl(f, value, set) {
  const dec = String(f.step ?? 1).split('.')[1]?.length ?? 0;
  const num = h('input', { type: 'number', min: f.min, max: f.max, step: f.step ?? 1, value });
  const rng = h('input', { type: 'range', min: f.min, max: f.max, step: f.step ?? 1, value });
  const paint = () => rng.style.setProperty('--p', `${((rng.value - f.min) / (f.max - f.min)) * 100}%`);
  rng.addEventListener('input', () => { num.value = (+rng.value).toFixed(dec); paint(); set(+rng.value); });
  num.addEventListener('change', () => {
    let v = Math.min(f.max, Math.max(f.min, +num.value || 0));
    num.value = v; rng.value = v; paint(); set(v);
  });
  paint();
  return h('div', { class: 'range' }, rng, h('div', { class: 'num' }, num, f.unit ? h('span', {}, f.unit) : null));
}

function optionsControl(f, value, set, cls) {
  const wrap = h('div', { class: cls });
  for (const o of f.options) {
    const b = h('button', { type: 'button', class: o.value === value ? 'on' : '', title: o.label }, o.label);
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      set(o.value);
    });
    wrap.append(b);
  }
  return wrap;
}

function iconControl(f, value, set) {
  const wrap = h('div', { class: 'icons' });
  for (const o of f.options) {
    const b = h('button', { type: 'button', class: o.value === value ? 'on' : '', title: o.label });
    b.innerHTML = iconSVG(o.value) + `<small>${o.label}</small>`;
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      set(o.value);
    });
    wrap.append(b);
  }
  return wrap;
}

function fontControl(f, value, set) {
  registerFonts();
  const label = (id) => f.options.find((o) => o.value === id)?.label ?? id;
  const btn = h('button', { type: 'button', class: 'font-btn' });
  const list = h('div', { class: 'font-list', hidden: true });
  const show = (id) => { btn.textContent = label(id); btn.style.fontFamily = `"u3d-${id}", sans-serif`; };
  show(value);
  for (const o of f.options) {
    const item = h('button', { type: 'button', class: o.value === value ? 'on' : '', style: `font-family:"u3d-${o.value}",sans-serif` }, o.label);
    item.addEventListener('click', () => {
      list.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      item.classList.add('on');
      list.hidden = true;
      show(o.value);
      set(o.value);
    });
    list.append(item);
  }
  btn.addEventListener('click', (e) => { e.stopPropagation(); list.hidden = !list.hidden; });
  document.addEventListener('click', (e) => { if (!list.contains(e.target)) list.hidden = true; });
  return h('div', { class: 'font-pick' }, btn, list);
}

const SWATCHES = ['#ffffff', '#1b1b1f', '#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#8338ec', '#ff9f1c', '#e5e5e5', '#7f5539'];
function colorControl(f, value, set) {
  const input = h('input', { type: 'color', value });
  input.addEventListener('input', () => set(input.value));
  const sw = SWATCHES.map((c) => {
    const b = h('button', { type: 'button', class: 'sw', style: `background:${c}`, title: c });
    b.addEventListener('click', () => { input.value = c; set(c); });
    return b;
  });
  return h('div', { class: 'color' }, input, h('div', { class: 'swatches' }, sw));
}

function control(f, value, set) {
  switch (f.type) {
    case 'text': {
      const i = h('input', { type: 'text', value: value ?? '', maxlength: f.maxLength });
      i.addEventListener('input', () => set(i.value));
      return i;
    }
    case 'textarea': {
      const t = h('textarea', { rows: Math.min(4, Math.max(1, String(value).split('\n').length)) });
      t.value = value ?? '';
      t.addEventListener('input', () => { t.rows = Math.min(5, Math.max(1, t.value.split('\n').length)); set(t.value); });
      return t;
    }
    case 'range': return rangeControl(f, value, set);
    case 'toggle': {
      const i = h('input', { type: 'checkbox' });
      i.checked = !!value;
      i.addEventListener('change', () => set(i.checked));
      return h('label', { class: 'switch' }, i, h('span'));
    }
    case 'segmented': return optionsControl(f, value, set, 'seg');
    case 'chips': return optionsControl(f, value, set, 'chips');
    case 'icon': return iconControl(f, value, set);
    case 'font': return fontControl(f, value, set);
    case 'color': return colorControl(f, value, set);
    default: return h('span', {}, `?${f.type}`);
  }
}

/**
 * Renderiza o painel do modelo.
 * @param onChange (key, value, field) chamado a cada alteração
 */
export function renderPanel(root, model, params, onChange, openState = {}) {
  root.innerHTML = '';
  const rows = [];
  model.groups.forEach((g, gi) => {
    const det = h('details', { class: 'group', open: openState[g.title] ?? gi < 2 });
    det.addEventListener('toggle', () => (openState[g.title] = det.open));
    det.append(h('summary', {}, g.title));
    const body = h('div', { class: 'group-body' });
    for (const f of g.fields) {
      const row = h('div', { class: `field field-${f.type}` },
        f.type === 'toggle' ? null : h('label', { class: 'lbl' }, f.label),
        control(f, params[f.key], (v) => {
          params[f.key] = v;
          refresh();
          onChange(f.key, v, f);
        }),
        f.type === 'toggle' ? h('span', { class: 'lbl inline' }, f.label) : null
      );
      rows.push({ f, row });
      body.append(row);
    }
    det.append(body);
    root.append(det);
  });
  const refresh = () => {
    for (const { f, row } of rows) row.hidden = f.show ? !f.show(params) : false;
  };
  refresh();
}

export { h };
