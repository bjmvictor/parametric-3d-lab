// Gera o painel de parâmetros a partir do schema do modelo.
import { iconRegion } from './core/icons.js';
import { FONTS, fontName, fontURL, customFonts, addGoogleFont, addUploadedFont, removeCustomFont, googleFontList, googleFontPreview, defaultWeight } from './core/fonts.js';
import { t, num } from './i18n.js';
import { SCALE } from './core/geom2d.js';
import { icon } from './icons.js';
import { fileToDataURL } from './core/image.js';
import { fileToShapes, decodeShapes } from './core/trace.js';
import { snapZ, layerAt, stackColor } from './core/layers.js';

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
const faces = new Set();
const faceStyle = () => (faces.sheet ??= document.head.appendChild(h('style', {})));
/** Família CSS para pré-visualizar a fonte `id` (registrada na primeira vez). */
function fontFamily(id) {
  if (!faces.has(id)) {
    faces.add(id);
    const url = fontURL(id);
    if (url) faceStyle().append(`@font-face{font-family:"p3d-${CSS.escape(id)}";src:url("${url}");font-display:swap}`);
  }
  return `"p3d-${CSS.escape(id)}",sans-serif`;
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

/**
 * Botões de opção. Uma opção pode ter `show: (params) => bool`; escondida, ela some e, se estava
 * escolhida, o campo passa para `fallback` da opção (ou para a primeira visível).
 */
function optionsControl(f, value, set, cls, params = {}) {
  const wrap = h('div', { class: cls });
  let current = value;
  const buttons = f.options.map((o) => {
    const b = h('button', { type: 'button', class: o.value === value ? 'on' : '', title: t(o.label) }, t(o.label));
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      current = o.value;
      set(o.value);
    });
    wrap.append(b);
    return { o, b };
  });
  if (f.options.some((o) => o.show)) {
    wrap._refresh = () => {
      for (const { o, b } of buttons) b.hidden = o.show ? !o.show(params) : false;
      const sel = buttons.find((x) => x.o.value === current);
      if (sel?.b.hidden) {
        const next = buttons.find((x) => x.o.value === sel.o.fallback && !x.b.hidden) || buttons.find((x) => !x.b.hidden);
        if (next) next.b.click();
      }
    };
  }
  return wrap;
}

/** Botões em que dá para marcar mais de uma opção; o valor é a lista separada por vírgulas, na ordem das opções. */
function multiControl(f, value, set, params) {
  const wrap = h('div', { class: 'chips' });
  const picked = new Set(String(value).split(',').filter(Boolean));
  const buttons = f.options.map((o) => {
    const mark = h('span', { class: 'multi-mark' });
    const b = h('button', { type: 'button' }, mark, t(o.label));
    const paint = () => {
      const yes = picked.has(o.value);
      b.classList.toggle('on', yes);
      b.setAttribute('aria-pressed', String(yes));
      mark.replaceChildren(icon(yes ? 'check' : 'plus', { size: 12, stroke: 2.6 }));
    };
    b.addEventListener('click', () => {
      picked.has(o.value) ? picked.delete(o.value) : picked.add(o.value);
      paint();
      set(f.options.filter((x) => picked.has(x.value)).map((x) => x.value).join(','));
    });
    paint();
    wrap.append(b);
    return { o, b };
  });
  wrap._refresh = () => { for (const { o, b } of buttons) b.hidden = o.show ? !o.show(params) : false; };
  return wrap;
}

function iconControl(f, value, set) {
  const wrap = h('div', { class: 'icons' });
  for (const o of f.options) {
    const b = h('button', { type: 'button', class: o.value === value ? 'on' : '', title: t(o.label) });
    b.innerHTML = iconSVG(o.value);
    b.append(h('small', {}, t(o.label)));
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      set(o.value);
    });
    wrap.append(b);
  }
  return wrap;
}

function fontControl(f, value, set, params = {}) {
  const btn = h('button', { type: 'button', class: 'font-btn' });
  const list = h('div', { class: 'font-list', hidden: true });
  let current = value;
  const show = (id) => {
    btn.replaceChildren(h('span', { style: `font-family:${fontFamily(id)}` }, fontName(id)), icon('chevron-down', { size: 15, cls: 'chev' }));
  };
  const choose = (id) => { current = id; list.hidden = true; show(id); set(id); };
  const item = (id, name) => {
    const b = h('button', { type: 'button', class: id === current ? 'on' : '', style: `font-family:${fontFamily(id)}` }, name);
    b.addEventListener('click', () => choose(id));
    return b;
  };
  // a lista é montada ao abrir: inclui as fontes adicionadas em qualquer campo
  const fill = () => {
    list.replaceChildren(...f.options.map((o) => item(o.value, o.label)));
    const mine = customFonts();
    if (mine.length) {
      list.append(h('div', { class: 'font-sep' }));
      for (const c of mine) {
        const del = h('button', { type: 'button', class: 'font-del', title: t('Remover fonte') }, icon('x', { size: 13 }));
        del.addEventListener('click', (e) => { e.stopPropagation(); removeCustomFont(c.id); fill(); });
        list.append(h('div', { class: 'font-custom' }, item(c.id, c.name), del));
      }
    }
    const gf = h('button', { type: 'button', class: 'font-add' }, icon('globe', { size: 14 }), t('Adicionar do Google Fonts…'));
    gf.addEventListener('click', () => { list.hidden = true; googleFontDialog(choose, String(params.text ?? '').split('\n')[0].trim()); });
    const up = h('button', { type: 'button', class: 'font-add' }, icon('upload', { size: 14 }), t('Enviar arquivo de fonte (TTF, OTF, WOFF)…'));
    up.addEventListener('click', () => { list.hidden = true; uploadFont(choose); });
    list.append(h('div', { class: 'font-sep' }), gf, up);
  };
  show(value);
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (list.hidden) fill(); list.hidden = !list.hidden; });
  document.addEventListener('click', (e) => { if (!list.contains(e.target)) list.hidden = true; });
  return h('div', { class: 'font-pick' }, btn, list);
}

/** Envio de um arquivo de fonte do computador. */
function uploadFont(onDone) {
  const input = h('input', { type: 'file', accept: '.ttf,.otf,.woff,font/ttf,font/otf,font/woff' });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const { id, persisted } = await addUploadedFont(file);
      if (!persisted) alert(t('A fonte é grande demais para ficar salva neste navegador: ela funciona até você fechar a página.'));
      onDone(id);
    } catch (e) {
      console.error(e);
      alert(t('Não foi possível ler esta fonte. Use um arquivo TTF, OTF ou WOFF (WOFF2 não é suportado).'));
    }
  });
  input.click();
}

const GF_CATEGORIES = [
  ['', 'Todas'], ['display', 'Decorativas'], ['handwriting', 'Manuscritas'], ['sans-serif', 'Sem serifa'], ['serif', 'Com serifa'], ['monospace', 'Monoespaçadas'],
];

/**
 * Lista as famílias do Google Fonts (via CDN do Fontsource), cada uma com uma prévia, e adiciona a escolhida.
 * As prévias só são baixadas quando a linha aparece na tela. `sample`: texto da prévia (vazio = nome da fonte).
 */
function googleFontDialog(onDone, sample = '') {
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let rows = [], chosen = null, category = '';

  const search = h('input', { type: 'text', placeholder: t('Ex.: Roboto Slab, Lobster, Poppins'), autocomplete: 'off', spellcheck: 'false', 'aria-label': t('Buscar fonte') });
  const clear = h('button', { type: 'button', class: 'gf-x', title: t('Limpar busca'), 'aria-label': t('Limpar busca'), hidden: true }, icon('x', { size: 15 }));
  const cats = h('div', { class: 'chips' }, GF_CATEGORIES.map(([id, label]) => {
    const b = h('button', { type: 'button', class: id === category ? 'on' : '' }, t(label));
    b.addEventListener('click', () => {
      category = id;
      for (const x of cats.children) x.classList.toggle('on', x === b);
      filter();
    });
    return b;
  }));
  const list = h('div', { class: 'gf-list' });
  const status = h('p', { class: 'muted', role: 'status' }, t('Carregando a lista de fontes…'));

  /* prévia sob demanda: espera um instante, para não baixar o que só passou pela tela na rolagem */
  const timers = new Map();
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      clearTimeout(timers.get(target));
      if (!isIntersecting) continue;
      timers.set(target, setTimeout(() => {
        const row = rows.find((r) => r.el === target);
        seen.unobserve(target);
        googleFontPreview(row.font).then((family) => { row.text.style.fontFamily = family; }, () => { row.text.textContent = t('Prévia indisponível'); })
          .finally(() => target.classList.remove('loading'));
      }, 120));
    }
  }, { root: list, rootMargin: '150px 0px' });

  /* fonte escolhida: nome com X, peso e prévia grande */
  const weight = h('select', { 'aria-label': t('Peso') });
  const name = h('b', {});
  const drop = h('button', { type: 'button', class: 'gf-x', title: t('Remover seleção'), 'aria-label': t('Remover seleção') }, icon('x', { size: 15 }));
  const preview = h('div', { class: 'gf-preview' });
  const picked = h('div', { class: 'gf-picked', hidden: true }, h('div', { class: 'gf-picked-head' }, h('span', { class: 'gf-tag' }, name, drop), weight), preview);
  const showWeight = () => { preview.style.fontFamily = fontFamily(`gf:${chosen.id}:${weight.value}`); };
  const choose = (font) => {
    chosen = font;
    for (const r of rows) { const on = r.font === font; r.el.classList.toggle('on', on); r.el.setAttribute('aria-pressed', String(on)); }
    picked.hidden = !font;
    addBtn.disabled = !font;
    if (!font) return;
    name.textContent = font.family;
    const def = defaultWeight(font.weights);
    weight.replaceChildren(...font.weights.map((w) => h('option', { value: w, selected: w === def }, `${t('Peso')} ${w}`)));
    preview.textContent = sample || font.family;
    showWeight();
  };
  weight.addEventListener('change', showWeight);
  drop.addEventListener('click', () => { choose(null); search.focus(); });

  const filter = () => {
    const q = plain(search.value);
    let n = 0;
    for (const r of rows) {
      const ok = r.key.includes(q) && (!category || r.font.category === category);
      r.el.hidden = !ok;
      if (ok) n++;
    }
    clear.hidden = !search.value;
    list.scrollTop = 0;
    if (rows.length) status.textContent = n ? t('Fontes: {n}. Clique para escolher; clique duplo adiciona.', { n }) : t('Nenhuma fonte encontrada.');
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const first = rows.find((r) => !r.el.hidden);
    if (first && search.value.trim()) choose(first.font);
  });
  clear.addEventListener('click', () => { search.value = ''; filter(); search.focus(); });

  const add = () => {
    if (!chosen) return false;
    status.textContent = t('Baixando a fonte…');
    addGoogleFont(chosen.id, chosen.family, +weight.value)
      .then((id) => { m.close(); onDone(id); })
      .catch(() => { status.textContent = t('Não foi possível baixar esta fonte.'); });
    return false;
  };
  const m = modal(t('Adicionar do Google Fonts'), h('div', { class: 'gf-form' },
    h('div', { class: 'gf-search' }, search, clear), cats, list, status, picked,
    h('p', { class: 'muted' }, t('A fonte é baixada da internet quando o projeto é aberto, então links compartilhados funcionam em qualquer navegador.'))),
  [{ label: t('Cancelar') }, { label: t('Adicionar'), primary: true, action: add }]);
  m.el.classList.add('gf-modal');
  m.el.addEventListener('close', () => { seen.disconnect(); timers.forEach(clearTimeout); });
  const addBtn = m.el.querySelector('.modal-foot .primary');
  addBtn.disabled = true;

  googleFontList().then((all) => {
    rows = all.map((font) => {
      const text = h('span', { class: 'gf-sample' }, sample || font.family);
      const el = h('button', { type: 'button', class: 'gf-row loading', 'aria-pressed': 'false' }, h('small', {}, font.family), text);
      el.addEventListener('click', () => choose(font));
      el.addEventListener('dblclick', add);
      return { font, el, text, key: plain(font.family) };
    });
    list.append(...rows.map((r) => r.el));
    filter();
    for (const r of rows) seen.observe(r.el);
  }).catch(() => { status.textContent = t('Não foi possível carregar a lista. Verifique a conexão com a internet.'); });
  setTimeout(() => search.focus(), 0);
}

export const SWATCHES = ['#ffffff', '#1b1b1f', '#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#8338ec', '#ff9f1c', '#e5e5e5', '#7f5539'];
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
  const pick = h('button', { type: 'button', class: 'ghost small' }, icon('image-up', { size: 14 }), ' ' + t('Escolher imagem'));
  const clear = h('button', { type: 'button', class: 'ghost small', title: t('Voltar para a imagem de exemplo') }, icon('x', { size: 14 }));
  const show = (v) => {
    thumb.replaceChildren(v ? h('img', { src: v, alt: t('Imagem escolhida') }) : h('span', { class: 'muted' }, t('Imagem de exemplo (paisagem)')));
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
    } catch { alert(t('Não foi possível abrir esta imagem.')); }
  });
  show(value);
  return h('div', { class: 'img-pick' }, thumb, h('div', { class: 'img-actions' }, pick, clear), file);
}

/* ---------- catálogo com prévia ---------- */
/**
 * Mostra a opção atual e abre uma janela com a miniatura de todas (`f.tile(id, params)`) e, ao lado, a escolhida aplicada na
 * peça (`f.scene(id, params)`). Só muda o campo ao confirmar.
 */
function catalogControl(f, set, params) {
  const thumb = h('span', { class: 'cat-thumb' }), name = h('b');
  const btn = h('button', { type: 'button', class: 'cat-btn' }, thumb, h('span', { class: 'cat-now' }, name, h('small', { class: 'muted' }, t('Ver catálogo…'))), icon('chevron-right', { size: 16 }));
  btn.addEventListener('click', () => catalogDialog(f, params, set));
  let key;
  btn._refresh = () => {
    const now = JSON.stringify(Object.entries(params).filter(([k]) => k.startsWith('pat')));
    if (now === key) return;
    key = now;
    name.textContent = t(f.options.find((o) => o.value === params[f.key])?.label || '');
    thumb.innerHTML = draw(() => f.tile(params[f.key], params));
  };
  btn._refresh();
  return btn;
}
/** SVG da prévia; vazio se o desenho não couber nas medidas atuais. */
const draw = (fn) => { try { return fn(); } catch { return ''; } };

function catalogDialog(f, params, set) {
  let picked = params[f.key], timer = 0;
  const stage = h('div', { class: 'cat-stage' }), title = h('b', {}), grid = h('div', { class: 'cat-grid', role: 'listbox', 'aria-label': t(f.label) });
  const show = (id) => {
    title.textContent = t(f.options.find((o) => o.value === id).label);
    stage.innerHTML = draw(() => f.scene(id, params));
  };
  const cards = f.options.map((o) => {
    const pic = h('span', { class: 'cat-pic' });
    const b = h('button', { type: 'button', role: 'option', class: 'cat-card' }, pic, h('span', {}, t(o.label)));
    b.addEventListener('click', () => { clearTimeout(timer); picked = o.value; mark(); show(picked); });
    b.addEventListener('dblclick', () => { m.close(); set(o.value); });
    // passar o mouse já mostra a prévia grande; ao sair, volta a escolhida
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(timer); timer = setTimeout(show, 90, o.value); } });
    return { o, b, pic };
  });
  const mark = () => { for (const { o, b } of cards) { const on = o.value === picked; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); } };
  grid.addEventListener('pointerleave', () => { clearTimeout(timer); timer = setTimeout(show, 90, picked); });
  grid.append(...cards.map((c) => c.b));
  const m = modal(t(f.label), h('div', { class: 'cat' }, h('div', { class: 'cat-side' }, stage, title), grid),
    [{ label: t('Cancelar') }, { label: t('Usar este padrão'), primary: true, action: () => { set(picked); } }]);
  m.el.classList.add('cat-modal');
  mark();
  show(picked);
  // uma miniatura por vez, para a janela abrir na hora
  let i = 0;
  const next = () => {
    if (!m.el.open || i >= cards.length) return;
    const { o, pic } = cards[i++];
    pic.innerHTML = draw(() => f.tile(o.value, params));
    setTimeout(next);
  };
  setTimeout(next);
}

/* ---------- textura de um arquivo e desenho na peça ---------- */
function shapesControl(f, value, set) {
  const file = h('input', { type: 'file', accept: '.svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp', hidden: true });
  const thumb = h('div', { class: 'img-thumb shapes-thumb' });
  const pick = h('button', { type: 'button', class: 'ghost small' }, icon('upload', { size: 14 }), ' ' + t('Escolher SVG ou imagem'));
  const clear = h('button', { type: 'button', class: 'ghost small', title: t('Remover arquivo'), 'aria-label': t('Remover arquivo') }, icon('x', { size: 14 }));
  const show = (v) => {
    const d = decodeShapes(v);
    // só números entram aqui: o arquivo original não vai para a página
    if (d) thumb.innerHTML = `<svg viewBox="0 0 ${d.w} ${d.h}"><path fill-rule="evenodd" d="${d.rings.map((r) => `M${r.map((p) => p.join(' ')).join('L')}Z`).join('')}"/></svg>`;
    else thumb.replaceChildren(h('span', { class: 'muted' }, t('O preto vira o desenho e o branco fica vazio.')));
    clear.hidden = !d;
  };
  pick.addEventListener('click', () => file.click());
  clear.addEventListener('click', () => { show(''); set(''); });
  file.addEventListener('change', async () => {
    const fl = file.files[0];
    file.value = '';
    if (!fl) return;
    let v;
    try { v = await fileToShapes(fl); } catch (e) { console.error(e); alert(t('Não foi possível ler este arquivo. Use um SVG, PNG ou JPG em preto e branco, sem detalhes demais.')); return; }
    if (!v) { alert(t('Não achei nenhuma parte preta neste arquivo.')); return; }
    show(v);
    set(v);
  });
  show(value);
  return h('div', { class: 'img-pick' }, thumb, h('div', { class: 'img-actions' }, pick, clear), file);
}

function drawingControl(f, value, set, api) {
  const draw = h('button', { type: 'button', class: 'ghost small' });
  // o mesmo botão abre e fecha o modo de desenho
  const label = () => {
    const on = !!api.isDrawing?.();
    draw.classList.toggle('on', on);
    draw.setAttribute('aria-pressed', String(on));
    draw.replaceChildren(icon(on ? 'x' : 'pencil', { size: 14 }), ' ' + t(on ? 'Parar de desenhar' : value ? 'Continuar o desenho' : 'Desenhar na peça'));
  };
  label();
  draw.addEventListener('click', () => api.draw?.(f.key));
  const clear = h('button', { type: 'button', class: 'ghost small', title: t('Apagar o desenho'), 'aria-label': t('Apagar o desenho'), hidden: !value }, icon('trash-2', { size: 14 }));
  clear.addEventListener('click', () => api.setField(f.key, ''));
  const root = h('div', { class: 'img-actions' }, draw, clear);
  root._drawing = label;
  return root;
}

/* ---------- lista de filamentos (pintura com filamento) ---------- */
let openPop = null;
document.addEventListener('pointerdown', (e) => { if (openPop && !openPop.contains(e.target)) { openPop.remove(); openPop = null; } });

/** Popover com a biblioteca de filamentos + cor personalizada. */
function filamentPicker(anchor, library, current, onPick) {
  openPop?.remove();
  const custom = h('input', { type: 'color', value: current?.color || '#ffffff' });
  const pop = h('div', { class: 'fil-pop' },
    h('div', { class: 'fil-pop-grid' }, library.map((f) => {
      const b = h('button', { type: 'button', class: current?.color === f.color ? 'on' : '', title: `${t(f.name)} · TD ${f.td}` },
        h('i', { style: `background:${f.color}` }), h('span', {}, t(f.name)));
      b.addEventListener('click', () => { pop.remove(); openPop = null; onPick({ name: f.name, color: f.color, td: f.td }); });
      return b;
    })),
    h('label', { class: 'fil-pop-custom' }, custom, h('span', {}, t('Cor personalizada'))));
  custom.addEventListener('change', () => { pop.remove(); openPop = null; onPick({ name: '', color: custom.value, td: current?.td ?? 2 }); });
  anchor.after(pop);
  openPop = pop;
}

// A lista interna é a fonte da verdade; para fora sempre vai uma cópia (o painel guarda o valor).
function filamentsControl(f, value, set, params, api) {
  const list = value.map((x) => ({ ...x }));
  const emit = () => set(list.map((x) => ({ name: x.name || '', color: x.color, td: x.td, z: x.z })));
  const library = f.library || [];
  let autoStarts = null; // alturas calculadas pelo modo automático (por linha)
  const wrap = h('div', { class: 'filaments' });
  const rowsEl = h('div', { class: 'fil-rows' });
  let rowRefs = [];

  /* régua: 0 → altura máxima; faixas com a cor pura embaixo e a mistura resultante em cima */
  const mix = h('div', { class: 'fil-mix' });
  const bands = h('div', { class: 'fil-bands' });
  const baseMark = h('div', { class: 'fil-basemark', title: t('Espessura mínima: abaixo daqui não há imagem') });
  const handles = h('div', { class: 'fil-handles' });
  const ruler = h('div', { class: 'fil-ruler' }, mix, bands, baseMark, handles);
  const scale = h('div', { class: 'fil-scale' });
  const status = h('p', { class: 'fil-status' });

  const zOf = (i) => {
    if (params.autoHeights) return autoStarts?.[i] ?? null;
    return snapZ(+list[i].z || 0, params);
  };
  const planOf = () => {
    const plan = list.map((x, i) => ({ color: x.color, td: +x.td || 1, z0: zOf(i) })).filter((x) => x.z0 != null).sort((a, b) => a.z0 - b.z0);
    if (!plan.length) return null;
    plan[0].z0 = 0;
    plan.forEach((x, i) => { x.z1 = plan[i + 1]?.z0 ?? Infinity; });
    return plan;
  };
  const pct = (z) => `${Math.min(100, Math.max(0, (z / params.maxH) * 100))}%`;

  const paintRuler = () => {
    const plan = planOf();
    if (plan) {
      const stops = [];
      for (let k = 0; k <= 40; k++) {
        const z = (k / 40) * params.maxH;
        const c = stackColor(plan, snapZ(z, params)).map((v) => Math.round(v * 255));
        stops.push(`rgb(${c}) ${(k / 40) * 100}%`);
      }
      mix.style.background = `linear-gradient(90deg, ${stops.join(',')})`;
      bands.replaceChildren(...plan.filter((x) => x.z0 < params.maxH).map((x) => h('i', {
        style: `left:${pct(x.z0)};width:calc(${pct(Math.min(x.z1, params.maxH))} - ${pct(x.z0)});background:${x.color}`,
      })));
    }
    const multi = params.regions > 1;
    ruler.hidden = scale.hidden = multi;
    wrap.classList.toggle('multi', multi);
    baseMark.style.left = pct(params.baseH);
    list.forEach((x, i) => {
      const hd = rowRefs[i]?.handle;
      if (!hd) return;
      const z = zOf(i);
      hd.hidden = z == null || z === 0; // a base (altura 0) não se move
      if (z != null) hd.style.left = pct(z);
      hd.style.setProperty('--c', x.color);
    });
    scale.replaceChildren(h('span', {}, '0 mm'), h('span', {}, `${num(params.maxH, 2)} mm`));
    status.textContent = multi
      ? t('Com várias regiões, cada uma recebe automaticamente a melhor ordem e camadas destas cores. Veja a ordem de cada região no painel à direita.')
      : params.autoHeights
      ? t('Ordem e camadas de troca calculadas automaticamente para ficar o mais parecido com a imagem. Arraste um número na régua para ajustar à mão.')
      : t('Ajuste manual: arraste os números na régua ou digite onde cada cor começa.');
  };

  const updateRow = (i) => {
    const r = rowRefs[i], x = list[i];
    if (!r) return;
    const zz = zOf(i);
    r.z.disabled = params.autoHeights;
    if (document.activeElement !== r.z) r.z.value = zz == null ? '' : zz;
    const over = zz != null && zz >= params.maxH;
    r.info.textContent = zz == null ? (params.autoHeights ? t('calculando…') : '')
      : zz === 0 ? t('Base · camada 1') : over ? t('Acima da altura máxima: não será usada') : t('Camada {n}', { n: layerAt(zz, params) });
    r.info.classList.toggle('warn', over);
    r.name.textContent = t(x.name) || x.color.toUpperCase();
    r.swatch.style.background = x.color;
  };
  let wasAuto = params.autoHeights;
  const refresh = () => {
    if (wasAuto && !params.autoHeights) {
      // saiu do automático: as alturas calculadas viram o ponto de partida do ajuste manual
      wasAuto = false;
      if (autoStarts) { list.forEach((x, i) => { x.z = autoStarts[i] ?? params.maxH; }); emit(); }
    }
    wasAuto = params.autoHeights;
    list.forEach((_, i) => updateRow(i));
    paintRuler();
  };

  /** Sai do modo automático (as alturas atuais são mantidas, veja refresh). */
  const toManual = () => { if (params.autoHeights) api?.setField('autoHeights', false); };

  /* arrastar as alças da régua */
  const dragHandle = (i) => {
    const hd = h('button', { type: 'button', class: 'fil-handle', title: t('Arraste para mudar onde esta cor começa (setas: uma camada)') }, String(i + 1));
    const limits = () => { // não passa das alças vizinhas (mantém a ordem)
      const z = zOf(i);
      const others = list.map((_, k) => zOf(k)).filter((v, k) => k !== i && v != null && v > 0);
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
      toManual();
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
      toManual();
      range = limits();
      moveTo(zOf(i) + d * params.layerH);
      emit();
    });
    return hd;
  };

  const render = () => {
    rowsEl.replaceChildren();
    handles.replaceChildren();
    rowRefs = list.map((x, i) => {
      const swatch = h('button', { type: 'button', class: 'fil-swatch', title: t('Escolher filamento') });
      swatch.addEventListener('click', () => filamentPicker(swatch, library, x, (nf) => {
        Object.assign(x, nf);
        td.value = x.td;
        autoStarts = null;
        refresh();
        emit();
      }));
      const name = h('span', { class: 'fil-name' });
      const td = h('input', { type: 'number', min: 0.1, max: 20, step: 0.1, value: x.td, title: t('TD: espessura (mm) em que o filamento fica quase opaco. Veja na embalagem ou em bancos de dados de TD.') });
      td.addEventListener('change', () => { x.td = Math.min(20, Math.max(0.1, +td.value || 1)); td.value = x.td; paintRuler(); emit(); });
      const z = h('input', { type: 'number', min: 0, max: params.maxH, step: params.layerH, title: t('Altura em que esta cor começa') });
      z.addEventListener('change', () => { x.z = snapZ(Math.max(0, +z.value || 0), params); refresh(); emit(); });
      const info = h('small', { class: 'fil-layer' });
      const del = h('button', { type: 'button', class: 'icon-btn', title: t('Remover cor'), disabled: list.length <= 2 }, icon('trash-2', { size: 14 }));
      del.addEventListener('click', () => { list.splice(i, 1); if (!list.some((x) => !(+x.z > 0))) list.reduce((a, b) => (+a.z <= +b.z ? a : b)).z = 0; autoStarts = null; render(); emit(); });
      rowsEl.append(h('div', { class: 'fil-row' },
        h('span', { class: 'fil-n' }, String(i + 1)), swatch,
        h('div', { class: 'fil-mid' }, name, h('label', { class: 'fil-num' }, h('span', {}, 'TD'), td)),
        h('label', { class: 'fil-num fil-start' }, h('span', {}, t('Início')), z, h('em', {}, 'mm')),
        del, info));
      const handle = dragHandle(i);
      handles.append(handle);
      return { z, info, handle, name, swatch };
    });
    add.disabled = list.length >= 8;
    refresh();
  };

  const add = h('button', { type: 'button', class: 'ghost small' }, icon('plus', { size: 14 }), ' ' + t('Adicionar cor'));
  add.addEventListener('click', () => {
    if (list.length >= 8) return;
    filamentPicker(add, library, null, (nf) => {
      const zs = list.map((_, i) => zOf(i) ?? 0);
      let z = snapZ((Math.max(...zs) + params.maxH) / 2, params);
      if (zs.includes(z) || z >= params.maxH) z = snapZ(params.maxH - params.layerH, params);
      list.push({ ...nf, z });
      autoStarts = null;
      render();
      emit();
    });
  });
  const suggest = h('button', { type: 'button', class: 'ghost small', title: t('Escolhe da biblioteca as cores que melhor reproduzem a imagem (mesma quantidade de cores)') },
    icon('wand-sparkles', { size: 14 }), ' ' + t('Sugerir cores'));
  suggest.addEventListener('click', async () => {
    if (!f.suggest) return;
    suggest.disabled = true;
    suggest.lastChild.textContent = ' ' + t('Calculando…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const out = await f.suggest({ ...params }, list.length);
      const fmt = (v) => num(v, 1);
      if (!out.filaments) {
        note.textContent = t('As cores atuais já são as melhores que encontrei para esta imagem (ΔE {v}).', { v: fmt(out.before) });
        return;
      }
      note.textContent = t('Cores sugeridas: diferença de cor caiu de ΔE {a} para {b}.', { a: fmt(out.before), b: fmt(out.after) });
      list.splice(0, list.length, ...out.filaments.map((x) => ({ ...x })));
      autoStarts = null;
      if (!params.autoHeights) api?.setField('autoHeights', true);
      render();
      emit();
    } finally {
      suggest.disabled = false;
      suggest.lastChild.textContent = ' ' + t('Sugerir cores');
    }
  });

  const note = h('p', { class: 'fil-status' });
  render();
  wrap.append(ruler, scale, status, rowsEl, h('div', { class: 'fil-actions' }, add, suggest), note,
    h('p', { class: 'muted' }, t('Faixa de baixo da régua: filamento; de cima: cor resultante. TD menor = mais opaco. Os TDs da biblioteca são aproximados: use o do seu filamento para mais fidelidade.')));
  wrap._refresh = refresh;
  wrap._extra = (extra) => { autoStarts = extra?.rowStarts || null; refresh(); };
  return wrap;
}

function control(f, value, set, params, api) {
  switch (f.type) {
    case 'image': return imageControl(f, value, set);
    case 'shapes': return shapesControl(f, value, set);
    case 'drawing': return drawingControl(f, value, set, api);
    case 'catalog': return catalogControl(f, set, params);
    case 'filaments': return filamentsControl(f, value, set, params, api);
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
    case 'segmented': return optionsControl(f, value, set, 'seg', params);
    case 'chips': return optionsControl(f, value, set, 'chips', params);
    case 'multi': return multiControl(f, value, set, params);
    case 'icon': return iconControl(f, value, set);
    case 'font': return fontControl(f, value, set, params);
    case 'color': return colorControl(f, value, set);
    default: return h('span', {}, `?${f.type}`);
  }
}

const same = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9)
  || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

/** Ícone da aba de cada grupo (um grupo pode definir o seu com `icon`). */
const GROUP_ICONS = {
  Texto: 'type', Nome: 'type', Inicial: 'case-upper', Base: 'shapes', Formato: 'shapes', 'Ícone': 'smile', Furo: 'circle-dot', Estilizar: 'wand-sparkles',
  Cores: 'palette', Flor: 'flower-2', Queijo: 'cheese', 'Furos do queijo': 'circle-dashed', Etiqueta: 'tag', Fenda: 'rectangle-horizontal',
  'Disco e moldura': 'disc-3', Imagem: 'image', 'Ajustes de cor': 'sliders-horizontal', Filamentos: 'droplets', Camadas: 'layers',
};

/**
 * Renderiza o painel do modelo: uma barra com as abas (grupos) e, ao lado, os campos da aba escolhida.
 * Campos diferentes de `baseline` ficam destacados com uma seta que restaura só aquele campo.
 * @param opts {baseline, onChange(key, value, field), openState, onDraw(key): abre ou fecha o desenho na peça, isDrawing()}
 */
export function renderPanel(root, model, params, { baseline, onChange, openState = {}, onDraw, isDrawing }) {
  root.innerHTML = '';
  const rows = [];
  // api para controles e para quem chamou: mudar outro campo e repassar resultados da geração
  const api = {
    setField(key, v) {
      const r = rows.find((x) => x.f.key === key);
      if (!r) return;
      params[key] = v;
      r.replace(v);
      refresh();
      onChange(key, v, r.f);
    },
    draw: onDraw,
    isDrawing,
    /** O modo de desenho abriu ou fechou. */
    drawingChanged() { for (const r of rows) r.ctl()._drawing?.(); },
    notify(extra) { for (const r of rows) r.ctl()._extra?.(extra); },
  };
  const groups = [];
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-orientation': 'vertical' });
  const panels = h('div', { class: 'tab-panels' });
  root.append(tabs, panels);
  if (!model.groups.some((g) => g.title === openState.current)) openState.current = model.groups[0]?.title;
  const showTab = (title, focus = false) => {
    openState.current = title;
    for (const { g, tab, body } of groups) {
      const on = g.title === title;
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      body.hidden = !on;
      if (on && focus) tab.focus();
    }
    panels.scrollTop = 0;
  };
  tabs.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = groups.findIndex((x) => x.g.title === openState.current);
    showTab(groups[(i + d + groups.length) % groups.length].g.title, true);
  });
  model.groups.forEach((g, gi) => {
    const badge = h('span', { class: 'badge', title: t('Campos alterados neste grupo') });
    const tab = h('button', { type: 'button', class: 'tab', role: 'tab', id: `tab-${gi}`, 'aria-controls': `tab-panel-${gi}` },
      icon(g.icon || GROUP_ICONS[g.title] || 'sliders-horizontal', { size: 20 }), h('span', {}, t(g.title)), badge);
    tab.addEventListener('click', () => showTab(g.title));
    tabs.append(tab);
    const body = h('div', { class: 'group-body', role: 'tabpanel', id: `tab-panel-${gi}`, 'aria-labelledby': `tab-${gi}` },
      h('h2', { class: 'group-title' }, t(g.title)));
    for (const f of g.fields) {
      if (f.type === 'note') {
        // texto explicativo, sem valor; pode depender dos campos: text(params) já traduzido
        const row = h('p', { class: 'field field-note muted' }, typeof f.text === 'string' ? t(f.text) : '');
        if (typeof f.text === 'function') row._refresh = () => { row.textContent = f.text(params); };
        rows.push({ f, row, ctl: () => row, replace() {} });
        body.append(row);
        continue;
      }
      const set = (v) => {
        // `also`: outros campos que mudam junto
        for (const [k, x] of Object.entries(f.also?.(v, params) || {})) { params[k] = x; rows.find((r) => r.f.key === k)?.replace(x); }
        params[f.key] = v;
        refresh();
        onChange(f.key, v, f);
      };
      let ctl = control(f, params[f.key], set, params, api);
      const reset = h('button', { type: 'button', class: 'reset-field', title: t('Voltar ao valor padrão') }, icon('rotate-ccw', { size: 13, stroke: 2.4 }));
      reset.addEventListener('click', () => {
        const v = baseline[f.key];
        const fresh = control(f, v, set, params, api);
        ctl.replaceWith(fresh);
        ctl = fresh;
        set(v);
      });
      const label = h('span', { class: f.type === 'toggle' ? 'lbl inline' : 'lbl' }, t(f.label));
      const row = f.type === 'toggle'
        ? h('div', { class: 'field field-toggle' }, ctl, label, reset)
        : h('div', { class: `field field-${f.type}` }, h('div', { class: 'field-head' }, label, reset), ctl);
      rows.push({ f, row, label, ctl: () => ctl, replace: (v) => { const fresh = control(f, v, set, params, api); ctl.replaceWith(fresh); ctl = fresh; } });
      body.append(row);
    }
    groups.push({ g, badge, tab, body });
    panels.append(body);
  });
  showTab(openState.current);
  const refresh = () => {
    const count = {};
    for (const { f, row, ctl, label } of rows) {
      if (f.part) label.textContent = t(f.label) + (f.part(params) ? ` (${t(f.part(params))})` : '');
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
  return api;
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
      menu.style.translate = '';
      menu.hidden = false;
      // em telas estreitas, puxa o menu para dentro da janela
      const { left, right } = menu.getBoundingClientRect(), W = document.documentElement.clientWidth;
      const dx = left < 8 ? 8 - left : Math.min(0, W - 8 - right);
      if (dx) menu.style.translate = `${dx}px 0`;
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
  const x = h('button', { type: 'button', class: 'modal-x', title: t('Fechar') }, icon('x', { size: 18 }));
  x.addEventListener('click', close);
  dlg.append(h('div', { class: 'modal-head' }, h('h2', {}, title), x), h('div', { class: 'modal-body' }, content), ...(actions.length ? [foot] : []));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return { close, el: dlg };
}

export { h };
