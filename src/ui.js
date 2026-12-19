// Gera o painel de parâmetros a partir do schema do modelo.
import { iconRegion } from './core/icons.js';
import { FONTS } from './core/fonts.js';
import { SCALE } from './core/geom2d.js';
import { icon } from './icons.js';
import { fileToDataURL } from './core/image.js';
import { snapZ, layerAt, distribute, stackColor } from './core/layers.js';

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

/* ---------- imagem ---------- */
function imageControl(f, value, set) {
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp', hidden: true });
  const thumb = h('div', { class: 'img-thumb' });
  const pick = h('button', { type: 'button', class: 'ghost small' }, icon('image-up', { size: 14 }), ' Escolher imagem');
  const clear = h('button', { type: 'button', class: 'ghost small', title: 'Voltar para a imagem de exemplo' }, icon('x', { size: 14 }));
  const show = (v) => {
    thumb.replaceChildren(v ? h('img', { src: v, alt: 'Imagem escolhida' }) : h('span', { class: 'muted' }, 'Imagem de exemplo (paisagem)'));
    clear.hidden = !v;
  };
  pick.addEventListener('click', () => file.click());
  clear.addEventListener('click', () => { show(''); set(''); });
  file.addEventListener('change', async () => {
    const fl = file.files[0];
    file.value = '';
    if (!fl) return;
    try {
      const url = await fileToDataURL(fl);
      show(url);
      set(url);
    } catch { alert('Não foi possível abrir esta imagem.'); }
  });
  show(value);
  return h('div', { class: 'img-pick' }, thumb, h('div', { class: 'img-actions' }, pick, clear), file);
}

/* ---------- lista de filamentos (pintura com filamento) ---------- */
// A lista interna é a fonte da verdade; para fora sempre vai uma cópia (o painel guarda o valor).
function filamentsControl(f, value, set, params) {
  const list = value.map((x) => ({ ...x }));
  const emit = () => set(list.map((x) => ({ color: x.color, td: x.td, z: x.z })));
  const wrap = h('div', { class: 'filaments' });
  const rowsEl = h('div', { class: 'fil-rows' });
  let rowRefs = [];

  /* régua: 0 → altura máxima; faixas com a cor pura embaixo e a mistura resultante em cima */
  const mix = h('div', { class: 'fil-mix' });
  const bands = h('div', { class: 'fil-bands' });
  const baseMark = h('div', { class: 'fil-basemark', title: 'Espessura da base: abaixo daqui não há imagem' });
  const handles = h('div', { class: 'fil-handles' });
  const ruler = h('div', { class: 'fil-ruler' }, mix, bands, baseMark, handles);
  const scale = h('div', { class: 'fil-scale' });

  const zOf = (x, i) => (i === 0 ? 0 : snapZ(+x.z || 0, params));
  const planOf = () => {
    const plan = list.map((x, i) => ({ color: x.color, td: +x.td || 1, z0: zOf(x, i) })).sort((a, b) => a.z0 - b.z0);
    plan.forEach((x, i) => { x.z1 = plan[i + 1]?.z0 ?? Infinity; });
    return plan;
  };
  const pct = (z) => `${Math.min(100, Math.max(0, (z / params.maxH) * 100))}%`;

  const paintRuler = () => {
    const plan = planOf(), stops = [];
    for (let k = 0; k <= 40; k++) {
      const z = (k / 40) * params.maxH;
      const c = stackColor(plan, snapZ(z, params)).map((v) => Math.round(v * 255));
      stops.push(`rgb(${c}) ${(k / 40) * 100}%`);
    }
    mix.style.background = `linear-gradient(90deg, ${stops.join(',')})`;
    bands.replaceChildren(...plan.filter((x) => x.z0 < params.maxH).map((x) => h('i', {
      style: `left:${pct(x.z0)};width:calc(${pct(Math.min(x.z1, params.maxH))} - ${pct(x.z0)});background:${x.color}`,
    })));
    baseMark.style.left = pct(params.baseH);
    list.forEach((x, i) => { const hd = rowRefs[i]?.handle; if (hd) { hd.style.left = pct(zOf(x, i)); hd.style.setProperty('--c', x.color); } });
    scale.replaceChildren(h('span', {}, '0 mm'), h('span', {}, `${String(params.maxH).replace('.', ',')} mm`));
  };

  const updateRow = (i) => {
    const r = rowRefs[i], x = list[i];
    if (!r) return;
    const zz = zOf(x, i), over = zz >= params.maxH;
    if (document.activeElement !== r.z) r.z.value = i === 0 ? 0 : zz;
    r.info.textContent = i === 0 ? 'Base · camada 1' : over ? 'Acima da altura máxima: não será usada' : `Camada ${layerAt(zz, params)}`;
    r.info.classList.toggle('warn', over);
  };
  const refresh = () => { list.forEach((_, i) => updateRow(i)); paintRuler(); };

  /* arrastar as alças da régua */
  const dragHandle = (i) => {
    const hd = h('button', { type: 'button', class: 'fil-handle', title: 'Arraste para mudar onde esta cor começa (setas: uma camada)' }, String(i + 1));
    const limits = () => { // não passa das alças vizinhas (mantém a ordem)
      const z = zOf(list[i], i);
      const others = list.map(zOf).filter((_, k) => k !== i && k !== 0);
      const below = others.filter((v) => v < z), above = others.filter((v) => v > z);
      const lo = below.length ? Math.max(...below) + params.layerH : params.firstLayer;
      const hi = above.length ? Math.min(...above) - params.layerH : params.maxH - params.layerH;
      return [lo, Math.max(lo, hi)];
    };
    let range = null;
    const moveTo = (z) => {
      z = snapZ(Math.min(range[1], Math.max(range[0], z)), params);
      if (z === list[i].z) return;
      list[i].z = z;
      updateRow(i);
      paintRuler();
    };
    hd.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hd.setPointerCapture(e.pointerId);
      range = limits();
      hd.classList.add('drag');
      const rect = ruler.getBoundingClientRect();
      const move = (ev) => moveTo(((ev.clientX - rect.left) / rect.width) * params.maxH);
      const up = () => {
        hd.removeEventListener('pointermove', move);
        hd.removeEventListener('pointerup', up);
        hd.removeEventListener('pointercancel', up);
        hd.classList.remove('drag');
        emit();
      };
      hd.addEventListener('pointermove', move);
      hd.addEventListener('pointerup', up);
      hd.addEventListener('pointercancel', up);
    });
    hd.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      range = limits();
      moveTo(zOf(list[i], i) + d * params.layerH);
      emit();
    });
    return hd;
  };

  const render = () => {
    rowsEl.replaceChildren();
    handles.replaceChildren();
    rowRefs = list.map((x, i) => {
      const color = h('input', { type: 'color', value: x.color, title: 'Cor do filamento' });
      color.addEventListener('input', () => { x.color = color.value; paintRuler(); emit(); });
      const td = h('input', { type: 'number', min: 0.1, max: 20, step: 0.1, value: x.td, title: 'TD: espessura (mm) em que o filamento fica quase opaco. Veja na embalagem ou em bancos de dados de TD.' });
      td.addEventListener('change', () => { x.td = Math.min(20, Math.max(0.1, +td.value || 1)); td.value = x.td; paintRuler(); emit(); });
      const z = h('input', { type: 'number', min: 0, max: params.maxH, step: params.layerH, value: x.z, disabled: i === 0, title: 'Altura em que esta cor começa' });
      z.addEventListener('change', () => { x.z = snapZ(Math.max(0, +z.value || 0), params); refresh(); emit(); });
      const info = h('small', { class: 'fil-layer' });
      const del = h('button', { type: 'button', class: 'icon-btn', title: 'Remover cor', disabled: list.length <= 2 }, icon('trash-2', { size: 14 }));
      del.addEventListener('click', () => { list.splice(i, 1); list[0].z = 0; render(); emit(); });
      rowsEl.append(h('div', { class: 'fil-row' },
        h('span', { class: 'fil-n' }, String(i + 1)), color,
        h('label', { class: 'fil-num' }, h('span', {}, 'TD'), td),
        h('label', { class: 'fil-num' }, h('span', {}, 'Início'), z, h('em', {}, 'mm')),
        del, info));
      const handle = i === 0 ? null : dragHandle(i);
      if (handle) handles.append(handle);
      return { z, info, handle };
    });
    add.disabled = list.length >= 8;
    refresh();
  };

  const add = h('button', { type: 'button', class: 'ghost small' }, icon('plus', { size: 14 }), ' Adicionar cor');
  add.addEventListener('click', () => {
    if (list.length >= 8) return;
    const zs = list.map(zOf);
    const last = Math.max(...zs);
    let z = snapZ((last + params.maxH) / 2, params);
    if (zs.includes(z) || z >= params.maxH) z = snapZ(params.maxH - params.layerH, params);
    list.push({ color: '#ffffff', td: 2.5, z });
    render();
    emit();
  });
  const auto = h('button', { type: 'button', class: 'ghost small', title: 'Ordena da cor mais escura para a mais clara e espaça as trocas por igual' }, icon('wand-sparkles', { size: 14 }), ' Distribuir');
  auto.addEventListener('click', () => { list.splice(0, list.length, ...distribute(list, params)); render(); emit(); });

  render();
  wrap.append(ruler, scale, rowsEl, h('div', { class: 'fil-actions' }, add, auto),
    h('p', { class: 'muted' }, 'Arraste os números na régua para mudar onde cada cor começa. Faixa de baixo: filamento; de cima: cor resultante. A primeira cor é a base; TD menor = mais opaco.'));
  wrap._refresh = refresh;
  return wrap;
}

function control(f, value, set, params) {
  switch (f.type) {
    case 'image': return imageControl(f, value, set);
    case 'filaments': return filamentsControl(f, value, set, params);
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

const same = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9)
  || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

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
      let ctl = control(f, params[f.key], set, params);
      const reset = h('button', { type: 'button', class: 'reset-field', title: 'Voltar ao valor padrão' }, icon('rotate-ccw', { size: 13, stroke: 2.4 }));
      reset.addEventListener('click', () => {
        const v = baseline[f.key];
        const fresh = control(f, v, set, params);
        ctl.replaceWith(fresh);
        ctl = fresh;
        set(v);
      });
      const label = h('span', { class: f.type === 'toggle' ? 'lbl inline' : 'lbl' }, f.label);
      const row = f.type === 'toggle'
        ? h('div', { class: 'field field-toggle' }, ctl, label, reset)
        : h('div', { class: `field field-${f.type}` }, h('div', { class: 'field-head' }, label, reset), ctl);
      rows.push({ f, row, ctl: () => ctl });
      body.append(row);
    }
    groups.push({ g, badge });
    det.append(body);
    root.append(det);
  });
  const refresh = () => {
    const count = {};
    for (const { f, row, ctl } of rows) {
      row.hidden = f.show ? !f.show(params) : false;
      ctl()._refresh?.();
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
