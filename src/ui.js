// Gera o painel de parâmetros a partir do schema do modelo.
import { iconRegion } from './core/icons.js';
import { FONTS } from './core/fonts.js';
import { SCALE } from './core/geom2d.js';
import { icon } from './icons.js';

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
  const show = (id) => {
    btn.replaceChildren(h('span', { style: `font-family:"u3d-${id}",sans-serif` }, label(id)), icon('chevron-down', { size: 15, cls: 'chev' }));
  };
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

const same = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9);

/**
 * Renderiza o painel do modelo.
 * Campos diferentes de `baseline` ficam destacados com uma seta que restaura só aquele campo.
 * @param opts {baseline, onChange(key, value, field), openState}
 */
export function renderPanel(root, model, params, { baseline, onChange, openState = {} }) {
  root.innerHTML = '';
  const rows = [];
  const groups = [];
  // acordeão: só um grupo aberto por vez (lembrado por modelo)
  if (!model.groups.some((g) => g.title === openState.current)) openState.current = model.groups[0]?.title;
  const all = [];
  model.groups.forEach((g) => {
    const det = h('details', { class: 'group', open: g.title === openState.current });
    all.push(det);
    det.addEventListener('toggle', () => {
      if (det.open) {
        openState.current = g.title;
        for (const d of all) if (d !== det) d.open = false;
      } else if (openState.current === g.title) openState.current = null;
    });
    const badge = h('span', { class: 'badge', title: 'Campos alterados neste grupo' });
    det.append(h('summary', {}, h('span', {}, g.title), badge, icon('chevron-down', { size: 16, cls: 'chev' })));
    const body = h('div', { class: 'group-body' });
    for (const f of g.fields) {
      const set = (v) => {
        params[f.key] = v;
        refresh();
        onChange(f.key, v, f);
      };
      let ctl = control(f, params[f.key], set);
      const reset = h('button', { type: 'button', class: 'reset-field', title: 'Voltar ao valor padrão' }, icon('rotate-ccw', { size: 13, stroke: 2.4 }));
      reset.addEventListener('click', () => {
        const v = baseline[f.key];
        const fresh = control(f, v, set);
        ctl.replaceWith(fresh);
        ctl = fresh;
        set(v);
      });
      const label = h('span', { class: f.type === 'toggle' ? 'lbl inline' : 'lbl' }, f.label);
      const row = f.type === 'toggle'
        ? h('div', { class: 'field field-toggle' }, ctl, label, reset)
        : h('div', { class: `field field-${f.type}` }, h('div', { class: 'field-head' }, label, reset), ctl);
      rows.push({ f, row });
      body.append(row);
    }
    groups.push({ g, badge });
    det.append(body);
    root.append(det);
  });
  const refresh = () => {
    const count = {};
    for (const { f, row } of rows) {
      row.hidden = f.show ? !f.show(params) : false;
      const changed = !same(params[f.key], baseline[f.key]);
      row.classList.toggle('changed', changed);
      if (changed && !row.hidden) count[f.key] = 1;
    }
    for (const { g, badge } of groups) {
      const n = g.fields.filter((f) => count[f.key]).length;
      badge.textContent = n ? String(n) : '';
      badge.hidden = !n;
    }
  };
  refresh();
}

/* ---------- menus suspensos ---------- */
let openMenu = null;
document.addEventListener('click', () => { openMenu?.close(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openMenu?.close(); });

/**
 * Cria um botão com menu suspenso.
 * items: [{label, hint, icon, action, disabled, checked} | 'sep' | {header}]
 * `items` pode ser uma função (recalculada a cada abertura).
 */
export function dropdown(button, items, { align = 'left', up = false } = {}) {
  const wrap = h('div', { class: 'dd' });
  button.replaceWith(wrap);
  wrap.append(button);
  const menu = h('div', { class: `dd-menu ${align} ${up ? 'up' : ''}`, hidden: true, role: 'menu' });
  wrap.append(menu);
  const api = {
    close() { menu.hidden = true; button.classList.remove('active'); if (openMenu === api) openMenu = null; },
    open() {
      openMenu?.close();
      menu.innerHTML = '';
      for (const it of typeof items === 'function' ? items() : items) {
        if (it === 'sep') { menu.append(h('div', { class: 'dd-sep' })); continue; }
        if (it.header) { menu.append(h('div', { class: 'dd-header' }, it.header)); continue; }
        const b = h('button', { type: 'button', role: 'menuitem', class: it.checked ? 'checked' : '', disabled: !!it.disabled },
          h('span', { class: 'dd-icon' }, it.icon ? icon(it.icon, { size: 16 }) : ''), h('span', { class: 'dd-label' }, it.label),
          it.hint ? h('span', { class: 'dd-hint' }, it.hint) : null);
        b.addEventListener('click', (e) => { e.stopPropagation(); api.close(); it.action?.(); });
        menu.append(b);
      }
      menu.hidden = false;
      button.classList.add('active');
      openMenu = api;
    },
  };
  button.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden ? api.open() : api.close(); });
  menu.addEventListener('click', (e) => e.stopPropagation());
  return api;
}

/* ---------- janela modal ---------- */
export function modal(title, content, actions = []) {
  const dlg = h('dialog', { class: 'modal' });
  const close = () => { dlg.close(); dlg.remove(); };
  const foot = h('div', { class: 'modal-foot' });
  for (const a of actions) {
    const b = h('button', { type: 'button', class: a.primary ? 'primary' : 'ghost' }, a.label);
    b.addEventListener('click', () => { if (a.action?.() !== false) close(); });
    foot.append(b);
  }
  const x = h('button', { type: 'button', class: 'modal-x', title: 'Fechar' }, icon('x', { size: 18 }));
  x.addEventListener('click', close);
  dlg.append(h('div', { class: 'modal-head' }, h('h2', {}, title), x), h('div', { class: 'modal-body' }, content), actions.length ? foot : null);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return { close, el: dlg };
}

export { h };
