import './styles.css';
import { getModel, defaults, upgrade } from './models/index.js';
import { TOOLS, getTool, toolOfModel } from './tools/index.js';
import { renderPanel, dropdown, modal, h } from './ui.js';
import { Viewer } from './viewer.js';
import { toSTL, to3MF, toOBJ, toSTLZip, download, filamentSlots } from './export/exporters.js';
import { getManifold } from './core/mesh.js';
import * as project from './project.js';
import { icon, hydrateIcons } from './icons.js';
import logoUrl from './assets/logo-128.png';
import { drawDims } from './dims2d.js';
import { helpHTML } from './help.js';
import { t, num, LANGS, getLang, setLang, onLangChange, applyStatic, locale } from './i18n.js';
import { separateParts } from './export/separate.js';

const $ = (s) => document.querySelector(s);
hydrateIcons();
applyStatic();
$('#brand-logo').src = logoUrl;
const viewer = new Viewer($('#viewport'));
getManifold(); // pré-carrega o WASM

/* ======================= ESTADO ======================= */
const UNTITLED = 'Projeto sem título'; // traduzido na exibição enquanto o usuário não renomear
const state = {
  tool: getTool('keychain'),
  model: null,
  params: {}, // valores atuais, por modelo
  baseline: {}, // valores "padrão" por modelo (do app ou do projeto importado)
  open: {}, // grupos abertos, por modelo
  parts: [],
  buildId: 0,
  fitNext: true,
  project: { id: project.newId(), name: UNTITLED, snapshot: null, savedAt: null },
};
state.model = state.tool.models[0];

/** Comparação de valores de campo (listas e objetos por conteúdo). */
const sameVal = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

const baselineOf = (m) => (state.baseline[m.id] ??= defaults(m));
const paramsOf = (m) => (state.params[m.id] ??= { ...baselineOf(m) });

/* ======================= PROJETO ======================= */
function projectData() {
  return project.serialize({
    id: state.project.id, name: state.project.name, tool: state.tool.id, model: state.model.id,
    params: state.params,
  });
}
/** Assinatura do conteúdo: só valores diferentes do padrão do app contam. */
function fingerprint() {
  const p = {};
  for (const [mid, vals] of Object.entries(state.params)) {
    const d = defaults(getModel(mid));
    const diff = Object.keys(vals).filter((k) => !sameVal(vals[k], d[k])).sort().map((k) => [k, vals[k]]);
    if (diff.length) p[mid] = diff;
  }
  return JSON.stringify({ n: state.project.name, p });
}
const isDirty = () => fingerprint() !== state.project.snapshot;
const markClean = () => { state.project.snapshot = fingerprint(); updateHeader(); };

/** Nome exibido do projeto (o nome padrão acompanha o idioma). */
const projectName = () => (state.project.name === UNTITLED ? t(UNTITLED) : state.project.name);

function updateHeader() {
  const nameEl = $('#project-name');
  if (document.activeElement !== nameEl) nameEl.value = projectName();
  const s = $('#save-state');
  s.innerHTML = '';
  if (isDirty()) { s.append(icon('circle-dot', { size: 13 }), ' ' + t('Alterações não salvas')); s.className = 'save-state dirty'; }
  else if (state.project.savedAt) {
    const time = new Date(state.project.savedAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    s.append(icon('check', { size: 13 }), ' ' + t('Salvo às {time}', { time }));
    s.className = 'save-state ok';
  } else { s.textContent = t('Não salvo'); s.className = 'save-state'; }
  document.title = `${projectName()} — Parametric 3D Lab`;
}

$('#project-name').addEventListener('input', (e) => { const v = e.target.value.trim(); state.project.name = !v || v === t(UNTITLED) ? UNTITLED : v; updateHeader(); });
$('#project-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#project-name').addEventListener('blur', updateHeader);

const confirmDiscard = () => !isDirty() || confirm(t('Há alterações não salvas neste projeto. Deseja descartá-las?'));

function newProject() {
  if (!confirmDiscard()) return;
  state.params = {};
  state.baseline = {};
  state.project = { id: project.newId(), name: UNTITLED, snapshot: null, savedAt: null };
  selectModel(state.tool.models[0], { keepHash: false });
  markClean();
  toast(t('Novo projeto criado.'));
}

/** Carrega um projeto: os valores dele passam a ser o "padrão" dos campos. */
function loadProject(data, { keepId }) {
  state.params = {};
  state.baseline = {};
  for (const [mid, p] of Object.entries(data.params || {})) {
    const m = getModel(mid);
    if (m.id !== mid) continue; // modelo desconhecido
    const merged = { ...defaults(m), ...upgrade(p) };
    state.baseline[mid] = { ...merged };
    state.params[mid] = { ...merged };
  }
  state.tool = getTool(data.tool);
  state.project = {
    id: keepId && data.id ? data.id : project.newId(),
    name: data.name || UNTITLED, snapshot: null, savedAt: keepId ? data.savedAt : null,
  };
  selectModel(getModel(data.model), { keepHash: false });
  markClean();
}

function save() {
  const data = projectData();
  project.saveLocal(data);
  state.project.savedAt = data.savedAt;
  markClean();
  toast(t('Projeto salvo neste navegador.'));
}

function saveAs() {
  const input = h('input', { type: 'text', value: state.project.name === UNTITLED ? '' : t('{name} (cópia)', { name: state.project.name }), placeholder: t('Nome do projeto') });
  const m = modal(t('Salvar como'), h('label', { class: 'modal-field' }, t('Nome do projeto'), input), [
    { label: t('Cancelar') },
    { label: t('Salvar'), primary: true, action: () => {
      state.project.id = project.newId();
      state.project.name = input.value.trim() || UNTITLED;
      save();
    } },
  ]);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { m.el.querySelector('.primary').click(); } });
  setTimeout(() => input.select(), 0);
}

function openSaved() {
  const list = project.listSaved();
  const body = h('div', { class: 'saved-list' });
  const render = () => {
    body.innerHTML = '';
    const items = project.listSaved();
    if (!items.length) body.append(h('p', { class: 'muted' }, t('Nenhum projeto salvo neste navegador ainda. Use Arquivo → Salvar (Ctrl+S).')));
    for (const p of items) {
      const m = getModel(p.model);
      const open = h('button', { type: 'button', class: 'saved-open' },
        h('span', { class: 'saved-icon' }, icon(m.icon, { size: 20 })),
        h('span', {}, h('b', {}, p.name === UNTITLED ? t(UNTITLED) : p.name), h('small', {}, `${t(m.name)} · ${new Date(p.savedAt).toLocaleString(locale())}`)));
      open.addEventListener('click', () => {
        if (!confirmDiscard()) return;
        dlg.close();
        loadProject(p, { keepId: true });
        toast(t('Projeto "{name}" aberto.', { name: p.name === UNTITLED ? t(UNTITLED) : p.name }));
      });
      const del = h('button', { type: 'button', class: 'ghost small icon-btn', title: t('Excluir') }, icon('trash-2', { size: 15 }));
      del.addEventListener('click', () => {
        if (confirm(t('Excluir o projeto "{name}"?', { name: p.name }))) { project.deleteLocal(p.id); render(); }
      });
      body.append(h('div', { class: 'saved-item' }, open, del));
    }
  };
  render();
  const dlg = modal(t('Projetos salvos ({n})', { n: list.length }), body);
}

function exportProject() {
  const data = projectData();
  const name = projectName().replace(/[\\/:*?"<>|]+/g, '_');
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${name}.p3dlab.json`);
  toast(t('Projeto exportado. Use "Importar projeto" para abri-lo em qualquer navegador.'));
}

async function importProject() {
  const file = await project.pickFile();
  if (!file) return;
  try {
    const data = project.parse(await file.text());
    if (!confirmDiscard()) return;
    loadProject(data, { keepId: false });
    toast(t('Projeto "{name}" importado. Os valores dele agora são o padrão dos campos.', { name: projectName() }));
  } catch (e) {
    alert(e.message);
  }
}

/* ======================= URL compartilhável ======================= */
function encodeState() {
  const m = state.model, p = paramsOf(m), d = defaults(m), diff = {};
  // imagens não vão no link (ficariam enormes)
  const skip = new Set(m.groups.flatMap((g) => g.fields).filter((f) => f.type === 'image').map((f) => f.key));
  for (const k in p) if (!skip.has(k) && !sameVal(p[k], d[k])) diff[k] = p[k];
  const json = JSON.stringify(diff);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
  return `#${m.id}${json === '{}' ? '' : '/' + encodeURIComponent(b64)}`;
}
function decodeState() {
  const [id, data] = location.hash.slice(1).split('/');
  if (!id) return false;
  const m = getModel(id);
  state.model = m;
  if (data) {
    try {
      const json = new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(data)), (c) => c.charCodeAt(0)));
      state.params[m.id] = { ...baselineOf(m), ...upgrade(JSON.parse(json)) };
    } catch { /* link inválido: usa padrões */ }
  }
  return true;
}
let hashTimer;
const syncHash = () => {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, '', encodeState()), 400);
};

/* ======================= PAINEL DIREITO (ferramenta) ======================= */
function renderToolPanel() {
  const tl = state.tool;
  $('#tool-title').replaceChildren(icon(tl.icon, { size: 18 }), ` ${t(tl.name)}`);
  $('#tool-desc').textContent = t(tl.description);

  const nav = $('#models');
  nav.innerHTML = '';
  for (const m of tl.models) {
    const b = h('button', { type: 'button', class: m === state.model ? 'model-card on' : 'model-card' },
      h('span', { class: 'model-icon' }, icon(m.icon, { size: 20 })),
      h('span', { class: 'txt' }, h('b', {}, t(m.name)), h('small', {}, t(m.description))));
    b.addEventListener('click', () => selectModel(m));
    nav.append(b);
  }

  const box = $('#presets');
  box.innerHTML = '';
  const mine = tl.presets.filter((p) => p.model === state.model.id);
  const card = (pr) => {
    const m = getModel(pr.model);
    const vals = { ...defaults(m), ...upgrade(pr.params) };
    const colors = m.groups.flatMap((g) => g.fields).flatMap((f) =>
      f.type === 'color' ? [vals[f.key]] : f.type === 'filaments' ? vals[f.key].map((x) => x.color) : []);
    const b = h('button', { type: 'button', class: 'preset', title: t('Aplicar preset em "{name}"', { name: t(m.name) }) },
      h('span', { class: 'dots' }, colors.map((c) => h('i', { style: `background:${c}` }))),
      h('span', { class: 'txt' }, h('b', {}, t(pr.name)), h('small', {}, t(m.name))));
    b.addEventListener('click', () => applyPreset(pr));
    return b;
  };
  if (mine.length) box.append(h('div', { class: 'preset-grid' }, mine.map(card)));
  else box.append(h('p', { class: 'muted' }, t('Nenhum preset para este modelo ainda.')));
}

function applyPreset(pr) {
  const m = getModel(pr.model);
  // imagens escolhidas pelo usuário continuam (o preset muda só o resto)
  const cur = state.params[m.id] || {};
  const keep = Object.fromEntries(m.groups.flatMap((g) => g.fields)
    .filter((f) => f.type === 'image' && cur[f.key]).map((f) => [f.key, cur[f.key]]));
  state.params[m.id] = { ...defaults(m), ...upgrade(keep), ...upgrade(pr.params) };
  selectModel(m);
  toast(t('Preset "{name}" aplicado.', { name: t(pr.name) }));
}

/* ======================= PAINEL ESQUERDO (parâmetros) ======================= */
function selectModel(m, { keepHash = true } = {}) {
  state.model = m;
  state.tool = toolOfModel(m) || state.tool;
  state.fitNext = true;
  renderToolPanel();
  renderParams();
  rebuild(0);
  updateHeader();
  if (keepHash) syncHash(); else history.replaceState(null, '', encodeState());
}

function renderParams() {
  const m = state.model;
  $('#model-title').replaceChildren(icon(m.icon, { size: 18 }), ` ${t(m.name)}`);
  $('#model-desc').textContent = t(m.description);
  state.panel = renderPanel($('#params'), m, paramsOf(m), {
    baseline: baselineOf(m),
    openState: (state.open[m.id] ??= {}),
    onChange: (key, value, field) => {
      if (field.type === 'color') {
        const part = state.parts.find((pt) => pt.colorKey === key);
        if (part) { part.color = value; viewer.setColor(part.name, value); refreshLegendColors(); }
      } else rebuild();
      syncHash();
      updateHeader();
    },
  });
}

/* ======================= GERAÇÃO ======================= */
let timer;
function rebuild(delay = 140) {
  clearTimeout(timer);
  timer = setTimeout(doBuild, delay);
  $('#status').classList.add('busy');
}

async function doBuild() {
  const id = ++state.buildId;
  const m = state.model, p = { ...paramsOf(m) };
  const t0 = performance.now();
  try {
    const res = await m.build(p);
    if (id !== state.buildId) return; // resultado obsoleto
    // o modelo pode devolver só as peças ou { parts, display, steps, tips, stepsText }
    const extra = Array.isArray(res) ? {} : res;
    state.parts = (Array.isArray(res) ? res : res.parts).filter((pt) => pt.geometry);
    state.extra = extra;
    const box = viewer.setParts(extra.display || state.parts, { fit: state.fitNext });
    state.fitNext = false;
    if (box) {
      const s = box.max.clone().sub(box.min);
      $('#dims').textContent = `${num(s.x)} × ${num(s.y)} × ${num(s.z)} mm`;
    }
    $('#time').textContent = `${Math.round(performance.now() - t0)} ms`;
    $('#error').hidden = true;
    renderLegend();
    renderNotes();
    state.panel?.notify(extra);
    setCompare(extra.compare);
  } catch (e) {
    console.error(e);
    if (id !== state.buildId) return;
    $('#error').hidden = false;
    $('#error').textContent = t('Não foi possível gerar o modelo com esses parâmetros:') + ' ' + (e.message || e);
  } finally {
    if (id === state.buildId) $('#status').classList.remove('busy');
  }
}

// cores comuns de filamento para a troca rápida
const QUICK_COLORS = [
  '#ffffff', '#e5e5e5', '#9ca3af', '#4b5563', '#1b1b1f', '#7f5539', '#c69c6d', '#ffd166',
  '#ff9f1c', '#f97316', '#e63946', '#ef476f', '#ff8fab', '#ffafcc', '#c77dff', '#8338ec',
  '#3a0ca3', '#073b4c', '#118ab2', '#4cc9f0', '#06d6a0', '#2a9d8f', '#80b918', '#2d6a4f',
];
let closePalette = null;

/** Legenda de cores sobre o visualizador: clicar numa cor abre a paleta para trocá-la na hora. */
function renderLegend() {
  closePalette?.();
  const el = $('#legend');
  el.innerHTML = '';
  const m = state.model;
  const colorFields = new Set(m.groups.flatMap((g) => g.fields).filter((f) => f.type === 'color').map((f) => f.key));
  for (const pt of state.extra?.legend || state.parts) {
    const editable = pt.colorKey && colorFields.has(pt.colorKey);
    if (!editable) {
      el.append(h('span', { class: 'chip' }, h('i', { style: `background:${pt.color}` }), t(pt.name)));
      continue;
    }
    const chip = h('button', { type: 'button', class: 'chip chip-btn', title: t('Trocar a cor'), 'data-key': pt.colorKey },
      h('i', { style: `background:${pt.color}` }), t(pt.name));
    const wrap = h('span', { class: 'chip-wrap' }, chip);
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = chip.classList.contains('active');
      closePalette?.();
      if (!wasOpen) openPalette(wrap, chip, pt.colorKey);
    });
    el.append(wrap);
  }
}

/** Atualiza só as bolinhas de cor da legenda (sem fechar a paleta aberta). */
function refreshLegendColors() {
  if (state.extra?.legend) return renderLegend();
  const params = paramsOf(state.model);
  for (const chip of document.querySelectorAll('#legend .chip-btn')) {
    const c = params[chip.dataset.key];
    if (c) chip.querySelector('i').style.background = c;
  }
  const pop = document.querySelector('#legend .palette-pop');
  if (pop) {
    const key = pop.closest('.chip-wrap').querySelector('.chip-btn').dataset.key;
    const cur = String(params[key] || '').toLowerCase();
    for (const b of pop.querySelectorAll('.sw')) b.classList.toggle('on', b.title === cur);
  }
}

function openPalette(wrap, chip, key) {
  const params = paramsOf(state.model);
  const current = String(params[key] || '').toLowerCase();
  const set = (c) => state.panel.setField(key, c);
  const custom = h('input', { type: 'color', value: current || '#ffffff', title: t('Outra cor') });
  custom.addEventListener('input', () => set(custom.value));
  const grid = h('div', { class: 'palette-grid' }, QUICK_COLORS.map((c) => {
    const b = h('button', { type: 'button', class: 'sw' + (c === current ? ' on' : ''), style: `background:${c}`, title: c });
    b.addEventListener('click', () => { set(c); closePalette?.(); });
    return b;
  }));
  const pop = h('div', { class: 'palette-pop', role: 'dialog' }, grid,
    h('label', { class: 'palette-custom' }, custom, h('span', {}, t('Outra cor'))));
  pop.addEventListener('click', (e) => e.stopPropagation());
  wrap.append(pop);
  chip.classList.add('active');
  const onDoc = () => closePalette?.();
  const onKey = (e) => { if (e.key === 'Escape') closePalette?.(); };
  setTimeout(() => document.addEventListener('click', onDoc), 0);
  document.addEventListener('keydown', onKey);
  closePalette = () => {
    pop.remove();
    chip.classList.remove('active');
    document.removeEventListener('click', onDoc);
    document.removeEventListener('keydown', onKey);
    closePalette = null;
  };
}

/** Ordem de impressão / dicas que o modelo devolve (ex.: trocas de filamento). */
function renderNotes() {
  const el = $('#notes');
  const { steps, tips } = state.extra || {};
  el.hidden = !steps?.length;
  if (el.hidden) return;
  el.replaceChildren(
    h('h3', { class: 'rb-section' }, t('Ordem das cores')),
    h('ol', { class: 'steps' }, steps.map((s) => s.header ? h('li', { class: 'steps-head' }, s.header) : h('li', {},
      h('i', { class: 'swatch-inline', style: `background:${s.color}` }), h('span', {}, h('b', {}, s.title), h('small', {}, s.sub))))),
    tips?.length ? h('ul', { class: 'tips' }, tips.map((t) => h('li', {}, t))) : null,
    state.extra.stepsText ? h('button', { type: 'button', class: 'ghost small', onclick: exportAs.txt }, icon('file-text', { size: 14 }), ' ' + t('Baixar instruções (TXT)')) : null,
  );
}

/* ======================= EXPORTAÇÃO 3D ======================= */
const fname = () => state.model.filename?.(paramsOf(state.model)) || state.model.id;
/** Peças com o nome no idioma atual (vai para o 3MF/OBJ e para o fatiador). */
const named = (parts) => parts.map((p) => ({ ...p, name: t(p.name) }));
const exportAs = {
  '3mf': () => {
    download(to3MF(named(state.parts), fname()), `${fname()}.3mf`);
    showFilamentGuide();
  },
  stl: () => download(toSTL(state.parts), `${fname()}.stl`),
  txt: () => download(new Blob([state.extra?.stepsText || ''], { type: 'text/plain;charset=utf-8' }), `${fname()}-${t('trocas')}.txt`),
  obj: () => download(toOBJ(named(state.parts), fname()), `${fname()}.obj`),
  png: () => {
    const a = document.createElement('a');
    a.href = viewer.screenshot();
    a.download = `${fname()}.png`;
    a.click();
  },
};
const canSeparate = () => state.model.separable !== false && state.parts.filter((p) => p.geometry).length > 1;
const exportItems = () => [
  { header: t('Modelo 3D') },
  { icon: 'palette', label: t('3MF (multicor)'), hint: t('recomendado'), action: exportAs['3mf'] },
  { icon: 'triangle', label: 'STL', hint: t('peça única'), action: exportAs.stl },
  { icon: 'box', label: 'OBJ', action: exportAs.obj },
  ...(canSeparate() ? [{ icon: 'puzzle', label: t('Peças separadas (encaixe)…'), hint: '3MF / STL', action: separateDialog }] : []),
  'sep',
  { header: t('Imagem') },
  { icon: 'image', label: t('PNG da visualização'), action: exportAs.png },
  ...(state.extra?.stepsText ? ['sep', { header: t('Impressão') }, { icon: 'file-text', label: t('Instruções de troca (TXT)'), action: exportAs.txt }] : []),
];
dropdown($('#export'), exportItems, { align: 'right', up: true });

/* ======================= PEÇAS SEPARADAS PARA ENCAIXE ======================= */
const SEP_KEY = 'p3dlab.separate';
function separateDialog() {
  const saved = { clearance: 0.15, depth: 1, flip: true, ...JSON.parse(localStorage.getItem(SEP_KEY) || '{}') };
  const num = (v, min, max, step) => h('input', { type: 'number', value: v, min, max, step });
  const clearance = num(saved.clearance, 0, 1, 0.05);
  const depth = num(saved.depth, 0, 5, 0.1);
  const flip = h('input', { type: 'checkbox' });
  flip.checked = saved.flip;
  const read = () => {
    const o = { clearance: Math.max(0, +clearance.value || 0), depth: Math.max(0, +depth.value || 0), flip: flip.checked };
    localStorage.setItem(SEP_KEY, JSON.stringify(o));
    return o;
  };
  const run = async (kind) => {
    try {
      toast(t('Separando as peças…'));
      const parts = named(await separateParts(state.parts, read()));
      if (kind === 'preview') {
        viewer.setParts(parts, { fit: true });
        toast(t('Pré-visualização das peças separadas. Altere qualquer campo para voltar ao modelo montado.'));
      } else if (kind === '3mf') {
        download(to3MF(parts, fname(), { separate: true }), `${fname()}-${t('pecas')}.3mf`);
        toast(t('3MF exportado: uma peça por cor, cada uma no seu filamento.'));
      } else {
        download(await toSTLZip(parts, fname()), `${fname()}-${t('pecas')}.zip`);
        toast(t('ZIP exportado: um STL por peça.'));
      }
    } catch (e) {
      console.error(e);
      alert(t('Não foi possível separar as peças:') + ' ' + (e.message || e));
    }
  };
  modal(t('Peças separadas para encaixe'), h('div', { class: 'sep-form prose' },
    h('p', {}, t('Cada cor vira uma peça própria. A peça de baixo ganha um rebaixo com folga e a de cima ganha um pino com o mesmo contorno, que encaixa nele. Imprima cada peça na sua cor e encaixe depois.')),
    h('div', { class: 'row' },
      h('label', { class: 'modal-field' }, t('Folga do encaixe (mm)'), clearance),
      h('label', { class: 'modal-field' }, t('Profundidade do pino (mm)'), depth)),
    h('label', { class: 'check-line' }, flip, ' ' + t('Virar as peças coloridas (face de cima apoiada na mesa)')),
    h('p', { class: 'muted' }, t('Folga de 0,1 a 0,2 mm dá um encaixe justo na maioria das impressoras. Se ficar apertado, aumente a folga.'))),
  [
    { label: t('Pré-visualizar'), action: () => { run('preview'); } },
    { label: 'STL (ZIP)', action: () => { run('stl'); } },
    { label: t('Baixar 3MF'), primary: true, action: () => { run('3mf'); } },
  ]);
}

/** Depois de exportar o 3MF: mostra qual cor vai em cada filamento do fatiador. */
function showFilamentGuide() {
  if (localStorage.getItem('p3dlab.hideFilamentGuide')) { toast(t('3MF exportado.')); return; }
  const { slots, colors } = filamentSlots(state.parts);
  const rows = colors.map((c, i) => {
    const names = state.parts.filter((_, k) => slots[k] === i + 1).map((p) => t(p.name)).join(', ');
    return h('tr', {}, h('td', {}, h('b', {}, t('Filamento {n}', { n: i + 1 }))),
      h('td', {}, h('span', { class: 'swatch-inline', style: `background:${c}` }), ` ${c.toUpperCase()}`), h('td', { class: 'muted' }, names));
  });
  const dont = h('input', { type: 'checkbox' });
  modal(t('3MF exportado'), h('div', { class: 'prose' },
    h('p', {}, t('Cada cor já vai separada como peça, no seu filamento e com a cor definida. Se o fatiador não mostrar as cores, ajuste os filamentos para estas:')),
    h('table', { class: 'kbd-table' }, rows),
    h('p', { class: 'muted' }, t('O fatiador não recebe a cor em si, só a posição do filamento. Se o projeto tiver menos filamentos do que cores, adicione os que faltam no painel de filamentos.')),
    h('label', { class: 'check-line' }, dont, ' ' + t('Não mostrar novamente'))),
  [{ label: t('Entendi'), primary: true, action: () => { if (dont.checked) localStorage.setItem('p3dlab.hideFilamentGuide', '1'); } }]);
}

/* ======================= MENUS DO CABEÇALHO ======================= */
dropdown($('#menu-file'), () => [
  { icon: 'file-plus', label: t('Novo projeto'), action: newProject },
  { icon: 'folder-open', label: t('Abrir projeto salvo…'), hint: 'Ctrl+O', action: openSaved },
  'sep',
  { icon: 'save', label: t('Salvar'), hint: 'Ctrl+S', action: save },
  { icon: 'file-pen', label: t('Salvar como…'), hint: 'Ctrl+Shift+S', action: saveAs },
  'sep',
  { icon: 'file-up', label: t('Importar projeto…'), action: importProject },
  { icon: 'file-down', label: t('Exportar projeto (.p3dlab.json)'), action: exportProject },
  'sep',
  ...exportItems().map((it) => (it.header ? { header: t('Exportar: {what}', { what: it.header.toLowerCase() }) } : it)),
]);

dropdown($('#menu-tools'), () => TOOLS.map((tl) => ({
  icon: tl.icon, label: t(tl.name), hint: tl.soon ? t('em breve') : '', disabled: !!tl.soon, checked: tl.id === state.tool.id,
  action: () => { state.tool = getTool(tl.id); selectModel(state.tool.models[0]); },
})));

dropdown($('#menu-help'), () => [
  { icon: 'circle-help', label: t('Como usar'), action: helpUsage },
  { icon: 'keyboard', label: t('Atalhos do teclado'), action: helpShortcuts },
  { icon: 'printer', label: t('Dicas de impressão'), action: helpPrint },
  'sep',
  { icon: 'info', label: t('Sobre o Parametric 3D Lab'), action: helpAbout },
]);

/* ======================= TEMA (claro/escuro) ======================= */
// Sem escolha salva, segue o modo do sistema (e acompanha quando ele muda). A lua liga o modo escuro; o sol, o claro.
const THEME_KEY = 'p3dlab.theme';
const themeBtn = $('#theme');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const savedTheme = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch { return null; } };
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  viewer.setTheme(theme === 'dark');
  renderThemeButton();
}
function renderThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const label = t(dark ? 'Modo claro' : 'Modo escuro');
  themeBtn.replaceChildren(icon(dark ? 'sun' : 'moon', { size: 16 }));
  themeBtn.title = label;
  themeBtn.setAttribute('aria-label', label);
}
themeBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch { /* sem armazenamento */ }
  applyTheme(next);
});
systemDark.addEventListener('change', (e) => { if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light'); });
applyTheme(savedTheme() || (systemDark.matches ? 'dark' : 'light'));

/* ======================= IDIOMA ======================= */
function renderLangButton() {
  const cur = LANGS.find((l) => l.id === getLang());
  langBtn.replaceChildren(icon('languages', { size: 15 }), h('span', { class: 'lang-name' }, cur.label), h('b', {}, cur.short),
    icon('chevron-down', { size: 13 }));
}
const langBtn = $('#lang');
dropdown(langBtn, () => LANGS.map((l) => ({ label: l.label, hint: l.short, checked: l.id === getLang(), action: () => setLang(l.id) })), { align: 'right' });
renderLangButton();
onLangChange(() => {
  applyStatic();
  renderLangButton();
  renderThemeButton();
  renderToolPanel();
  renderParams();
  renderLegend();
  updateHeader();
  rebuild(0); // textos gerados pelo modelo (ordem das cores, dicas)
  if (viewer.mode2d) { dimsKey = ''; redrawDims(); }
});

const html = (s) => { const d = h('div', { class: 'prose' }); d.innerHTML = s; return d; };
const helpUsage = () => modal(t('Como usar'), html(helpHTML('usage')));
const helpShortcuts = () => modal(t('Atalhos do teclado'), html(helpHTML('shortcuts')));
const helpPrint = () => modal(t('Dicas de impressão'), html(helpHTML('print')));
const helpAbout = () => modal(t('Sobre o Parametric 3D Lab'), html(helpHTML('about')));

/* ======================= AÇÕES GERAIS ======================= */
$('#reset').addEventListener('click', () => {
  state.params[state.model.id] = { ...baselineOf(state.model) };
  renderParams();
  rebuild(0);
  syncHash();
  updateHeader();
});
$('#share').addEventListener('click', async () => {
  history.replaceState(null, '', encodeState());
  try {
    await navigator.clipboard.writeText(location.href);
    toast(t('Link copiado! Quem abrir verá este mesmo modelo.'));
  } catch {
    toast(t('Copie o endereço da barra do navegador para compartilhar.'));
  }
});
for (const v of ['top', 'front', 'iso']) $(`#view-${v}`).addEventListener('click', () => { showCompare(false); set2D(false); viewer.view(v); });
$('#view-fit').addEventListener('click', () => { showCompare(false); viewer.mode2d ? viewer.fit2d() : viewer.fit(); });
$('#view-2d').addEventListener('click', () => { set2D(false); showCompare(true); });
$('#view-flat').addEventListener('click', () => { showCompare(false); set2D(true); });

/* ======================= VISTA 2D COM COTAS ======================= */
function set2D(on) {
  viewer.set2D(on);
  $('#dims2d').hidden = !on;
  $('#view-flat').classList.toggle('on', on);
  if (on) redrawDims();
}
let dimsKey = '';
function redrawDims() {
  const box = viewer.boundingBox();
  const c = viewer.ortho;
  // só redesenha quando a câmera, o tamanho ou a peça mudam
  const key = [c.position.x, c.position.y, c.zoom, c.top, c.right, box.min.x, box.max.x, box.min.y, box.max.y, box.max.z,
    $('#dims2d').clientWidth, $('#dims2d').clientHeight].map((v) => v.toFixed(3)).join();
  if (key === dimsKey) return;
  dimsKey = key;
  drawDims($('#dims2d'), box, (x, y, z) => viewer.toScreen(x, y, z));
}
viewer.onFrame = redrawDims;

/* ======================= COMPARAÇÃO 2D (original × resultado) ======================= */
const cmp = { data: null, split: 0.5, imgs: null, box: null };
state.view2d = {}; // por modelo: mostra a comparação 2D?

function setCompare(data) {
  cmp.data = data || null;
  cmp.imgs = null;
  $('#view-2d').hidden = !data;
  showCompare(!!data && state.view2d[state.model.id] !== false, { remember: false });
}

function showCompare(on, { remember = true } = {}) {
  if (on && !cmp.data) on = false;
  if (on) set2D(false);
  if (remember && cmp.data) state.view2d[state.model.id] = on;
  $('#compare').hidden = !on;
  $('#view-2d').classList.toggle('on', on);
  if (on) drawCompare();
}

function drawCompare() {
  const wrap = $('#compare'), cv = wrap.querySelector('canvas');
  if (wrap.hidden || !cmp.data) return;
  const { w, h, original, result } = cmp.data;
  if (!cmp.imgs) {
    cmp.imgs = [original, result].map((px) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
      return c;
    });
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = wrap.clientWidth, H = wrap.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const k = Math.min((W - 80) / w, (H - 150) / h);
  const bw = w * k, bh = h * k, x0 = (W - bw) / 2, y0 = (H - bh) / 2 + 10;
  cmp.box = { x0, bw };
  const sx = x0 + bw * cmp.split;
  ctx.imageSmoothingQuality = 'high';
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.drawImage(cmp.imgs[1], x0, y0, bw, bh); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0 - 2, sx - x0, bh + 4); ctx.clip();
  ctx.clearRect(x0, y0, bw, bh); ctx.drawImage(cmp.imgs[0], x0, y0, bw, bh); ctx.restore();
  ctx.fillStyle = '#fff'; ctx.fillRect(sx - 1, y0 - 8, 2, bh + 16);
  ctx.beginPath(); ctx.arc(sx, y0 + bh / 2, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
  ctx.fillStyle = '#334'; ctx.font = '600 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('↔', sx, y0 + bh / 2 + 1);
  const tags = wrap.querySelectorAll('.cmp-tag');
  tags[0].style.cssText = `left:${x0}px;top:${y0 - 30}px`;
  tags[1].style.cssText = `left:${x0 + bw}px;top:${y0 - 30}px;transform:translateX(-100%)`;
}

{
  const wrap = $('#compare');
  const setSplit = (e) => {
    if (!cmp.box) return;
    const r = wrap.getBoundingClientRect();
    cmp.split = Math.min(1, Math.max(0, (e.clientX - r.left - cmp.box.x0) / cmp.box.bw));
    drawCompare();
  };
  wrap.addEventListener('pointerdown', (e) => { wrap.setPointerCapture(e.pointerId); setSplit(e); wrap.onpointermove = setSplit; });
  wrap.addEventListener('pointerup', () => { wrap.onpointermove = null; });
  new ResizeObserver(drawCompare).observe(wrap);
}

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); e.shiftKey ? saveAs() : save(); }
  else if (k === 'o') { e.preventDefault(); openSaved(); }
  else if (k === 'e') { e.preventDefault(); exportAs['3mf'](); }
});
window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2800);
}

/* ======================= INÍCIO ======================= */
markClean(); // projeto vazio = "limpo"
decodeState();
selectModel(state.model);
window.addEventListener('hashchange', () => {
  if (location.hash !== encodeState() && decodeState()) selectModel(state.model);
});
