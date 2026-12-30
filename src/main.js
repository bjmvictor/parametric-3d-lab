import './styles.css';
import { getModel, defaults, upgrade } from './models/index.js';
import { TOOLS, getTool, toolOfModel } from './tools/index.js';
import { renderPanel, dropdown, modal, h } from './ui.js';
import { Viewer } from './viewer.js';
import { toSTL, to3MF, toOBJ, toSTLZip, download, filamentSlots } from './export/exporters.js';
import { getManifold, translated } from './core/mesh.js';
import { arrange, footprint } from './core/plate.js';
import { fileSafe } from './models/common.js';
import * as project from './project.js';
import { History, copy, equal } from './core/history.js';
import { icon, hydrateIcons } from './icons.js';
import logoUrl from './assets/logo-128.png';
import { drawDims } from './dims2d.js';
import { helpHTML } from './help.js';
import { t, num, LANGS, getLang, setLang, onLangChange, applyStatic, locale } from './i18n.js';
import { canDonate, donateDialog } from './donate.js';
import { separateParts } from './export/separate.js';
import { renderCommunity, openGallery, submitDialog } from './community/gallery.js';
import { shareable } from './community/schema.js';
import { startDrawing, stopDrawing, isDrawingNow } from './draw.js';
import { version } from '../package.json';

const $ = (s) => document.querySelector(s);
hydrateIcons();
applyStatic();
$('#brand-logo').src = logoUrl;
const viewer = new Viewer($('#viewport'));
getManifold(); // pré-carrega o WASM

/* ======================= ESTADO ======================= */
const UNTITLED = 'Projeto sem título'; // traduzido na exibição enquanto o usuário não renomear
let itemSeq = 0;
/** Um objeto da mesa: cada um tem o próprio modelo, parâmetros e peças. */
const newItem = (model, { params = {}, baseline = {} } = {}) => ({
  id: ++itemSeq,
  model,
  params, // valores atuais, por modelo
  baseline, // valores "padrão" por modelo (do app ou do projeto importado)
  parts: [],
  extra: {},
  offset: [0, 0], // posição na mesa
  rev: 0, // versão pedida e versão gerada: diferentes = falta gerar
  built: 0,
  error: null,
  ms: 0,
  thumb: null,
});
const state = {
  tool: getTool('keychain'),
  items: [],
  active: null, // objeto em edição
  open: {}, // aba aberta no painel de parâmetros
  fitNext: true,
  project: { id: project.newId(), name: UNTITLED, snapshot: null, savedAt: null },
  // atalhos para o objeto em edição
  get model() { return this.active.model; },
  get params() { return this.active.params; },
  get baseline() { return this.active.baseline; },
  get parts() { return this.active.parts; },
  get extra() { return this.active.extra; },
};
state.active = newItem(state.tool.models[0]);
state.items = [state.active];

/** Comparação de valores de campo (listas e objetos por conteúdo). */
const sameVal = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

const baselineOf = (m, it = state.active) => (it.baseline[m.id] ??= defaults(m));
const paramsOf = (m, it = state.active) => (it.params[m.id] ??= { ...baselineOf(m, it) });

/* ======================= PROJETO ======================= */
function projectData() {
  return project.serialize({
    id: state.project.id, name: state.project.name, tool: state.tool.id,
    items: state.items.map((it) => ({ model: it.model.id, params: it.params })), active: state.items.indexOf(state.active),
  });
}
/** Assinatura do conteúdo: só valores diferentes do padrão do app contam. */
function itemDiff(it) {
  const p = {};
  for (const [mid, vals] of Object.entries(it.params)) {
    const d = defaults(getModel(mid));
    const diff = Object.keys(vals).filter((k) => !sameVal(vals[k], d[k])).sort().map((k) => [k, vals[k]]);
    if (diff.length) p[mid] = diff;
  }
  return p;
}
function fingerprint() {
  const many = state.items.length > 1;
  return JSON.stringify({ n: state.project.name, p: state.items.map((it) => (many ? [it.model.id, itemDiff(it)] : itemDiff(it))) });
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
  state.project = { id: project.newId(), name: UNTITLED, snapshot: null, savedAt: null };
  setItems([newItem(state.tool.models[0])]);
  markClean();
  toast(t('Novo projeto criado.'));
}

/** Carrega um projeto: os valores dele passam a ser o "padrão" dos campos. */
function loadProject(data, { keepId }) {
  const items = project.itemsOf(data).map((src) => {
    const it = newItem(getModel(src.model));
    for (const [mid, p] of Object.entries(src.params || {})) {
      const m = getModel(mid);
      if (m.id !== mid) continue; // modelo desconhecido
      const merged = { ...defaults(m), ...upgrade(p, { complete: true, model: m }) };
      it.baseline[mid] = { ...merged };
      it.params[mid] = { ...merged };
    }
    return it;
  });
  state.tool = getTool(data.tool);
  state.project = {
    id: keepId && data.id ? data.id : project.newId(),
    name: data.name || UNTITLED, snapshot: null, savedAt: keepId ? data.savedAt : null,
  };
  setItems(items, data.active);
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

const projectFile = () => new File([JSON.stringify(projectData(), null, 2)],
  `${projectName().replace(/[\\/:*?"<>|]+/g, '_')}.p3dlab.json`, { type: 'application/json' });

function exportProject() {
  const file = projectFile();
  download(file, file.name);
  toast(t('Projeto exportado. Use "Importar projeto" para abri-lo em qualquer navegador.'));
}

/** Manda o arquivo do projeto pela janela de compartilhar do sistema; onde ela não aceita esse tipo, baixa. */
async function shareProject() {
  const file = projectFile(), data = { files: [file], title: projectName() };
  if (navigator.canShare?.(data)) {
    try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } // a pessoa desistiu
  }
  download(file, file.name);
  toast(t('Arquivo baixado. Envie para quem quiser: ele abre em Arquivo → Importar projeto.'));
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
/** Valores de referência dos links (`linkBase`: padrões que mudaram depois de haver links compartilhados). */
const linkDefaults = (m) => ({ ...defaults(m), ...m.linkBase });
/** Valores do objeto que diferem da referência dos links. */
function linkParams(it) {
  const m = it.model, p = paramsOf(m, it), d = linkDefaults(m), diff = {};
  // imagens não vão no link (ficariam enormes)
  const skip = new Set(m.groups.flatMap((g) => g.fields).filter((f) => f.type === 'image').map((f) => f.key));
  // campo herdado: ao abrir o link, a falta dele copia o valor do outro campo
  const ref = (k) => (m.inherit?.[k] ? p[m.inherit[k]] : d[k]);
  for (const k in p) if (!skip.has(k) && !sameVal(p[k], ref(k))) diff[k] = p[k];
  return diff;
}
const toB64 = (json) => encodeURIComponent(btoa(Array.from(new TextEncoder().encode(json), (c) => String.fromCharCode(c)).join('')));
const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(s)), (c) => c.charCodeAt(0)));

// um objeto: #modelo/parâmetros; vários: #multi/{active, items: [[modelo, parâmetros]]}
const MULTI = 'multi';
function encodeState() {
  if (state.items.length > 1) {
    return `#${MULTI}/${toB64(JSON.stringify({ active: state.items.indexOf(state.active), items: state.items.map((it) => [it.model.id, linkParams(it)]) }))}`;
  }
  return itemHash(state.active);
}
function itemHash(it) {
  const json = JSON.stringify(linkParams(it));
  return `#${it.model.id}${json === '{}' ? '' : '/' + toB64(json)}`;
}
/** Lê o link: { items, active } ou null. */
function decodeState() {
  const [id, data] = location.hash.slice(1).split('/');
  if (!id) return null;
  const make = (mid, params) => {
    const m = getModel(mid);
    return newItem(m, params || m.linkBase ? { params: { [m.id]: { ...linkDefaults(m), ...upgrade(params || {}, { model: m }) } } } : {});
  };
  try {
    if (id === MULTI) {
      const { active, items } = JSON.parse(fromB64(data));
      return items.length ? { items: items.map(([mid, p]) => make(mid, p)), active } : null;
    }
    return { items: [make(id, data ? JSON.parse(fromB64(data)) : null)], active: 0 };
  } catch { // link inválido: usa padrões
    return { items: [make(id)], active: 0 };
  }
}
let hashTimer;
/** Depois de cada mudança: atualiza o link e o histórico (`key`: ajuste contínuo de um campo, ver History.record). */
const syncHash = (key) => {
  record(key);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, '', encodeState()), 400);
};

/* ======================= DESFAZER / REFAZER ======================= */
const snapshot = () => ({
  active: state.active,
  items: state.items.map((it) => ({ it, model: it.model, params: copy(it.params), baseline: copy(it.baseline) })),
});
/** Mesmos objetos, modelos e valores (os de um modelo ainda não aberto não contam). */
const sameState = (a, b) => a.items.length === b.items.length && a.items.every((x, i) => {
  const y = b.items[i];
  return x.it === y.it && x.model === y.model && Object.keys(x.params).every((m) => !(m in y.params) || equal(x.params[m], y.params[m]));
});
const timeline = new History(sameState);
let held = false; // botão do mouse (ou dedo) apertado: arrastar um controle é um passo só
document.addEventListener('pointerdown', () => { held = true; }, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { held = false; }, true);

function record(key) {
  timeline.record(snapshot(), key && `${state.active.id}:${key}`, held);
  updateHistoryButtons();
}
function updateHistoryButtons() {
  for (const [id, label, keys, list] of [['#undo', 'Desfazer', 'Ctrl+Z', timeline.past], ['#redo', 'Refazer', 'Ctrl+Y', timeline.future]]) {
    $(id).disabled = !list.length;
    $(id).title = `${t(label)} (${keys})`;
    $(id).setAttribute('aria-label', t(label));
  }
}

/** Volta a mesa ao estado guardado; só os objetos que mudaram são gerados de novo. */
function restore(snap) {
  if (!snap) return;
  viewer.setPreview(null);
  const before = new Map(state.items.map((it) => [it, { model: it.model, params: it.params }])), scroll = $('#params .tab-panels')?.scrollTop;
  const changed = [];
  let fit = snap.items.length !== state.items.length;
  for (const it of state.items) if (!snap.items.some((x) => x.it === it)) viewer.removeItem(it.id);
  for (const { it, model, params, baseline } of snap.items) {
    const old = before.get(it), now = params[model.id], was = old?.params[model.id];
    if (!old || old.model !== model || !equal(was, now)) changed.push(it);
    if (!old || old.model !== model) { it.thumb = null; fit = true; }
    Object.assign(it, { model, params: copy(params), baseline: copy(baseline) });
  }
  const active = state.active;
  state.items = snap.items.map((x) => x.it);
  // mostra o objeto em que a mudança aconteceu
  state.active = changed.length === 1 ? changed[0] : state.items.includes(snap.active) ? snap.active : state.items[0];
  if (fit) state.fitNext = true;
  placeItems();
  showActive();
  if (state.active === active && scroll) $('#params .tab-panels').scrollTop = scroll;
  rebuild(0, changed);
  syncHash();
}
const undo = () => restore(timeline.undo());
const redo = () => restore(timeline.redo());
$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);

/* ======================= PAINEL DIREITO (ferramenta) ======================= */
/** Etiqueta dos modelos que ainda estão em teste. */
const betaTag = (on) => (on ? h('span', { class: 'beta', title: t('Em teste: o resultado impresso pode sair diferente do esperado.') }, t('Beta')) : '');
const inBeta = (tl) => tl.models?.length > 0 && tl.models.every((m) => m.beta);

function renderToolPanel() {
  const tl = state.tool;
  $('#tool-title').replaceChildren(icon(tl.icon, { size: 18 }), ` ${t(tl.name)} `, betaTag(inBeta(tl)));
  $('#tool-desc').textContent = t(tl.description);

  const nav = $('#models');
  nav.innerHTML = '';
  for (const m of tl.models) {
    const b = h('button', { type: 'button', class: m === state.model ? 'model-card on' : 'model-card' },
      h('span', { class: 'model-icon' }, icon(m.icon, { size: 20 })),
      h('span', { class: 'txt' }, h('b', {}, `${t(m.name)} `, betaTag(m.beta)), h('small', {}, t(m.description))));
    b.addEventListener('click', () => selectModel(m));
    nav.append(b);
  }

  const box = $('#presets');
  box.innerHTML = '';
  const mine = tl.presets.filter((p) => p.model === state.model.id);
  const card = (pr) => {
    const m = getModel(pr.model);
    const vals = { ...defaults(m), ...upgrade(pr.params, { model: m }) };
    const colors = m.groups.flatMap((g) => g.fields).flatMap((f) =>
      f.type === 'color' ? (!f.show || f.show(vals) ? [vals[f.key]] : []) : f.type === 'filaments' ? vals[f.key].map((x) => x.color) : []);
    const b = h('button', { type: 'button', class: 'preset', title: t('Aplicar preset em "{name}"', { name: t(m.name) }) },
      h('span', { class: 'dots' }, colors.map((c) => h('i', { style: `background:${c}` }))),
      h('span', { class: 'txt' }, h('b', {}, t(pr.name)), h('small', {}, t(m.name))));
    b.addEventListener('click', () => applyPreset(pr));
    return b;
  };
  if (mine.length) box.append(h('div', { class: 'preset-grid' }, mine.map(card)));
  else box.append(h('p', { class: 'muted' }, t('Nenhum preset para este modelo ainda.')));

  $('#community-section').hidden = !shareable(state.model);
  if (shareable(state.model)) renderCommunity($('#community'), community);
}

const APP_URL = 'https://bjmvictor.github.io/parametric-3d-lab/';
const community = {
  toast,
  modelId: () => state.model.id,
  current: () => ({ model: state.model, params: { ...paramsOf(state.model) }, link: APP_URL + itemHash(state.active) }),
  open(m, params, message) {
    state.params[m.id] = params;
    if (!state.tool.models.includes(m)) state.tool = toolOfModel(m) || state.tool;
    selectModel(m);
    toast(message);
  },
};

function applyPreset(pr) {
  const m = getModel(pr.model);
  // imagens escolhidas pelo usuário continuam (o preset muda só o resto), e também os campos que o modelo pede (`keep`)
  const cur = state.params[m.id] || {};
  const keep = Object.fromEntries(m.groups.flatMap((g) => g.fields)
    .filter((f) => (f.type === 'image' && cur[f.key]) || (m.keep?.includes(f.key) && f.key in cur)).map((f) => [f.key, cur[f.key]]));
  state.params[m.id] = { ...defaults(m), ...upgrade(keep), ...upgrade(pr.params, { model: m }) };
  selectModel(m);
  toast(t('Preset "{name}" aplicado.', { name: t(pr.name) }));
}

/* ======================= OBJETOS NA MESA ======================= */
const itemLabel = (it) => String(paramsOf(it.model, it).text ?? '').split('\n')[0].trim() || t(it.model.name);

/** Faixa acima dos parâmetros: um cartão por objeto e um espaço vazio que adiciona outro. */
function renderItems() {
  const el = $('#items');
  const many = state.items.length > 1;
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  el.replaceChildren(...state.items.map((it, i) => {
    const on = it === state.active, name = itemLabel(it);
    const main = h('button', { type: 'button', class: 'item-main', 'aria-pressed': String(on), title: t('Editar "{name}"', { name }), 'data-focus': `main-${it.id}` },
      h('span', { class: 'item-thumb' }, it.thumb || icon(it.model.icon, { size: 22 })),
      h('span', { class: 'item-name' }, many ? `${i + 1}. ${name}` : name));
    main.addEventListener('click', () => selectItem(it));
    const act = (ic, label, fn) => {
      const b = h('button', { type: 'button', class: 'item-act', title: label, 'aria-label': label }, icon(ic, { size: 12 }));
      b.addEventListener('click', fn);
      return b;
    };
    return h('div', { class: 'item' + (on ? ' on' : '') }, main, h('div', { class: 'item-acts' },
      act('copy', `${t('Duplicar objeto')} (Ctrl+D)`, () => duplicateItem(it)),
      many ? act('x', t('Remover objeto'), () => removeItem(it)) : null));
  }), (() => {
    const add = h('button', { type: 'button', class: 'item-add', title: t('Adicionar outro objeto'), 'data-focus': 'add' }, icon('plus', { size: 20 }), h('span', {}, t('Adicionar')));
    add.addEventListener('click', addItem);
    return add;
  })());
  if (focused) el.querySelector(`[data-focus="${focused}"]`)?.focus({ preventScroll: true });
}
const revealActive = () => $('#items .item.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

/** Mostra no painel (parâmetros, legenda, modelos, medidas) o objeto em edição. */
function showActive() {
  const it = state.active;
  state.tool = toolOfModel(it.model) || state.tool;
  renderToolPanel();
  renderParams();
  renderItems();
  revealActive();
  showResult();
  updateHeader();
}

function selectItem(it) {
  if (it === state.active) return;
  viewer.setPreview(null);
  state.active = it;
  showActive();
  syncHash();
}

/** Troca todos os objetos (projeto novo, aberto ou link). */
function setItems(items, active = 0) {
  viewer.setPreview(null);
  for (const it of state.items) viewer.removeItem(it.id);
  state.items = items;
  state.active = items[active] || items[0];
  state.fitNext = true;
  showActive();
  rebuildAll();
  clearTimeout(hashTimer);
  history.replaceState(null, '', encodeState());
  timeline.reset(snapshot()); // outro projeto: não há o que desfazer
  updateHistoryButtons();
}

function insertItem(it, index) {
  state.items.splice(index, 0, it);
  viewer.setPreview(null);
  state.active = it;
  state.fitNext = true;
  showActive();
  rebuild(0);
  syncHash();
}
const addItem = () => insertItem(newItem(state.model), state.items.length);
const duplicateItem = (src) => insertItem(newItem(src.model, structuredClone({ params: src.params, baseline: src.baseline })), state.items.indexOf(src) + 1);

function removeItem(it, { ask = false } = {}) {
  if (state.items.length < 2) { if (ask) toast(t('Este é o único objeto. Adicione outro antes de remover.')); return; }
  const changed = Object.keys(itemDiff(it)).length > 0;
  if ((ask || changed) && !confirm(t(changed ? 'Remover "{name}"? Os ajustes dele serão perdidos.' : 'Remover "{name}"?', { name: itemLabel(it) }))) return;
  const i = state.items.indexOf(it);
  state.items.splice(i, 1);
  viewer.setPreview(null);
  viewer.removeItem(it.id);
  if (it === state.active) state.active = state.items[Math.min(i, state.items.length - 1)];
  placeItems();
  viewer.mode2d ? viewer.fit2d() : viewer.fit();
  showActive();
  syncHash();
}

/** Distribui os objetos lado a lado na mesa. Um objeto só fica na posição original. */
function placeItems() {
  const boxes = state.items.map((it) => footprint(it.parts.map((p) => p.geometry)));
  const at = state.items.length > 1 ? arrange(boxes) : [[0, 0]];
  state.items.forEach((it, i) => { it.offset = at[i]; viewer.placeItem(it.id, ...at[i]); });
}

viewer.onPick = (id) => { const it = state.items.find((x) => x.id === id); if (it) selectItem(it); };

/* miniaturas dos cartões */
let thumbTimer;
const thumbQueue = new Set();
function queueThumb(it) {
  thumbQueue.add(it);
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => {
    for (const x of thumbQueue) if (state.items.includes(x)) x.thumb = viewer.thumbnail(x.id, 144, 96) || x.thumb;
    thumbQueue.clear();
    renderItems();
  }, 200);
}

/* ======================= PAINEL ESQUERDO (parâmetros) ======================= */
/** Troca o modelo do objeto em edição. */
function selectModel(m) {
  viewer.setPreview(null);
  if (state.active.model !== m) state.active.thumb = null;
  state.active.model = m;
  state.fitNext = true;
  showActive();
  rebuild(0);
  syncHash();
}

function renderParams() {
  const m = state.model;
  $('#model-title').replaceChildren(icon(m.icon, { size: 18 }), ` ${t(m.name)} `, betaTag(m.beta));
  $('#model-desc').textContent = t(m.description);
  stopDrawing(); // outro objeto ou outro modelo
  state.panel = renderPanel($('#params'), m, paramsOf(m), {
    baseline: baselineOf(m),
    openState: state.open,
    onDraw: drawOn,
    isDrawing: isDrawingNow,
    onChange: (key, value, field) => {
      restoreView();
      if (['texOn', 'texEach', 'texEdit'].includes(key)) stopDrawing(); // o desenho em curso é de outra parte
      if (field.type === 'color') {
        for (const part of state.parts.filter((pt) => pt.colorKey === key)) { part.color = value; viewer.setColor(state.active.id, part.name, value); }
        refreshLegendColors();
        queueThumb(state.active);
      } else {
        rebuild();
      }
      if (key === 'text') renderItems();
      syncHash(['range', 'text', 'textarea', 'color', 'filaments'].includes(field.type) ? key : null);
      updateHeader();
    },
  });
}

/** Desenho à mão livre na face de cima do objeto em edição, guardado no campo `key`. Se já estiver aberto, fecha. */
function drawOn(key) {
  if (isDrawingNow()) { stopDrawing(); return; }
  const it = state.active, m = it.model;
  if (it.error || !it.extra.draw?.[key]) { toast(t('Aguarde: ainda gerando os objetos.')); return; }
  restoreView();
  showCompare(false);
  set2D(false);
  if ($('#explode').checked) $('#explode').click(); // com as cores separadas, a face fica em outra altura
  viewer.fit(viewer.boundingBox(it.id), [0, -0.001, 1]);
  startDrawing({
    viewer, stage: $('.stage'), bar: $('#draw-bar'), canvas: $('#draw'), toast,
    surface: () => { const s = it.extra.draw?.[key]; return s && { x: s.x + it.offset[0], y: s.y + it.offset[1], z: s.z }; },
    get: () => paramsOf(m, it)[key],
    set: (v) => state.panel.setField(key, v),
    onStop: () => { viewer.fit(); state.panel.drawingChanged(); },
  });
  state.panel.drawingChanged();
}

/* ======================= GERAÇÃO ======================= */
let timer, building = false;
const isPending = (it) => it.rev !== it.built;

function rebuild(delay = 140, items = [state.active]) {
  for (const it of items) it.rev++;
  clearTimeout(timer);
  timer = setTimeout(runBuilds, delay);
  $('#status').classList.add('busy');
}
const rebuildAll = () => rebuild(0, state.items);

/** Gera, um de cada vez, os objetos que mudaram (o que está em edição primeiro). */
async function runBuilds() {
  if (building) return; // a rodada em andamento pega as mudanças novas
  building = true;
  try {
    for (;;) {
      const it = isPending(state.active) ? state.active : state.items.find(isPending);
      if (!it) break;
      await buildItem(it);
      await new Promise((r) => setTimeout(r)); // deixa a tela atualizar entre um objeto e outro
    }
  } finally {
    building = false;
    $('#status').classList.remove('busy');
  }
  state.fitNext = false;
}

async function buildItem(it) {
  const rev = it.rev;
  const t0 = performance.now();
  let res = null, error = null;
  try {
    res = await it.model.build({ ...paramsOf(it.model, it) });
  } catch (e) {
    console.error(e);
    error = e;
  }
  it.built = rev;
  if (it.rev !== rev || !state.items.includes(it)) return; // resultado obsoleto
  it.error = error;
  if (res) {
    // o modelo pode devolver só as peças ou { parts, display, pieces, loose, separate, steps, tips, stepsText }
    it.extra = Array.isArray(res) ? {} : res;
    it.parts = (Array.isArray(res) ? res : res.parts).filter((pt) => pt.geometry);
    it.ms = Math.round(performance.now() - t0);
    viewer.setPreview(null);
    viewer.setItem(it.id, shownParts(it));
    placeItems();
    if (state.fitNext) viewer.mode2d ? viewer.fit2d() : viewer.fit();
    queueThumb(it);
  }
  if (it === state.active) showResult(); else showStatus();
}

/**
 * Peças exibidas: a prévia do modelo, se houver. Com as cores separadas, a da pintura (uma malha só) dá lugar às
 * peças reais; a do clicker (`pieces`) já tem as mesmas peças, só que com a face para cima.
 */
const shownParts = (it) => (viewer.exploded && !it.extra.pieces ? it.parts : it.extra.display || it.parts);

/** Medidas do objeto em edição, marca na mesa e aviso de erro. */
function showStatus() {
  const it = state.active, n = state.items.length;
  viewer.setMarker(n > 1 ? it.id : null);
  const box = viewer.boundingBox(it.id);
  if (box.isEmpty()) $('#dims').textContent = '—';
  else {
    const s = box.max.clone().sub(box.min);
    const dims = `${num(s.x)} × ${num(s.y)} × ${num(s.z)} mm`;
    $('#dims').textContent = n > 1 ? `${t('Objeto {i} de {n}', { i: state.items.indexOf(it) + 1, n })} · ${dims}` : dims;
  }
  $('#time').textContent = it.ms ? `${it.ms} ms` : '';
  $('#error').hidden = !it.error;
  if (it.error) $('#error').textContent = t('Não foi possível gerar o modelo com esses parâmetros:') + ' ' + (it.error.message || it.error);
}

/** Tudo que depende do resultado gerado do objeto em edição. */
function showResult() {
  showStatus();
  renderLegend();
  renderNotes();
  state.panel?.notify(state.extra);
  setCompare(state.extra.compare);
}

/* ======================= CORES SEPARADAS ("explodir") ======================= */
$('#explode').checked = false; // alguns navegadores lembram o valor ao recarregar
$('#explode').addEventListener('change', (e) => {
  viewer.setPreview(null);
  if (e.target.checked) stopDrawing();
  viewer.exploded = e.target.checked;
  // a pintura mostra uma peça única colorida: troca pelas peças de cada cor (e vice-versa)
  for (const it of state.items) if (it.extra.display && !it.extra.pieces) viewer.setItem(it.id, shownParts(it), { animate: true });
  if (viewer.exploded) { showCompare(false); set2D(false); }
  showStatus();
});

/** Sai da pré-visualização das peças de encaixe. */
function restoreView() {
  if (!viewer.previewing) return;
  viewer.setPreview(null);
  showStatus();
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
  // várias peças podem ter o mesmo nome (as teclas de um teclado): uma entrada para todas
  for (const pt of state.extra?.legend || new Map(state.parts.map((x) => [x.name, x])).values()) {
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
const itemFile = (it) => it.model.filename?.(paramsOf(it.model, it)) || it.model.id;
/** Nome do arquivo: o do objeto ou, com vários, o do projeto (sem nome: o do primeiro objeto e a quantidade). */
const fname = () => {
  const n = state.items.length;
  if (n === 1) return itemFile(state.active);
  return state.project.name === UNTITLED ? `${itemFile(state.items[0])}_x${n}` : fileSafe(state.project.name);
};
/** Peças com o nome no idioma atual (vai para o 3MF/OBJ e para o fatiador). */
const named = (parts) => parts.map((p) => ({ ...p, name: t(p.name) }));
/** Nome de cada objeto no arquivo exportado, sem repetir. */
function objectNames() {
  const used = new Set();
  return state.items.map((it) => {
    const base = itemLabel(it);
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base} (${k})`;
    used.add(name);
    return name;
  });
}
/** Peças de todos os objetos, já na posição da mesa. */
function plateParts() {
  if (state.items.length === 1) return named(state.parts);
  const names = objectNames();
  return state.items.flatMap((it, i) => named(it.parts).map((p) => ({
    ...p, name: `${names[i]} · ${p.name}`, geometry: translated(p.geometry, ...it.offset),
    // peças soltas de um mesmo modelo (base e tampas de um clicker) continuam sendo objetos diferentes
    object: p.object ? `${it.id}/${p.object}` : it.id, objectName: p.object ? `${names[i]} · ${p.objectName}` : names[i],
  })));
}
/** Só exporta com tudo gerado (senão faltaria objeto no arquivo). */
const whenReady = (fn) => () => {
  if (state.items.some(isPending)) { toast(t('Aguarde: ainda gerando os objetos.')); return; }
  const bad = state.items.find((it) => it.error);
  if (bad) { toast(t('"{name}" está com erro. Corrija os parâmetros antes de exportar.', { name: itemLabel(bad) })); return; }
  fn();
};
const exportAs = {
  '3mf': whenReady(() => {
    const parts = plateParts();
    download(to3MF(parts, fname()), `${fname()}.3mf`);
    showFilamentGuide(parts);
  }),
  stl: whenReady(() => download(toSTL(plateParts()), `${fname()}.stl`)),
  stlZip: whenReady(async () => { download(await toSTLZip(plateParts(), fname()), `${fname()}-${t('pecas')}.zip`); toast(t('ZIP exportado: um STL por peça.')); }),
  txt: () => download(new Blob([state.extra?.stepsText || ''], { type: 'text/plain;charset=utf-8' }), `${itemFile(state.active)}-${t('trocas')}.txt`),
  obj: whenReady(() => download(toOBJ(plateParts(), fname()), `${fname()}.obj`)),
  png: () => {
    const a = document.createElement('a');
    a.href = viewer.screenshot();
    a.download = `${fname()}.png`;
    a.click();
  },
};
/** Partes que podem sair como peças próprias. `loose`: o modelo já sai em peças e diz quais cores ainda dá para soltar. */
const sepNames = (it) => it.extra.loose ?? (it.model.separable === false || it.parts.length < 2 ? [] : it.parts.map((p) => p.name));
const itemSeparable = (it) => sepNames(it).length > 0;
const canSeparate = () => state.items.some(itemSeparable);
const exportItems = () => [
  { header: t('Modelo 3D') },
  { icon: 'palette', label: t('3MF (multicor)'), hint: t('recomendado'), action: exportAs['3mf'] },
  { icon: 'triangle', label: 'STL', hint: state.items.length > 1 || state.parts.some((p) => p.object) ? t('todos juntos') : t('peça única'), action: exportAs.stl },
  ...(state.parts.some((p) => p.object) ? [{ icon: 'puzzle', label: 'STL (ZIP)', hint: t('um por peça'), action: exportAs.stlZip }] : []),
  { icon: 'box', label: 'OBJ', action: exportAs.obj },
  ...(canSeparate() ? [{ icon: 'puzzle', label: t('Peças separadas (encaixe)…'), hint: '3MF / STL', action: whenReady(separateDialog) }] : []),
  'sep',
  { header: t('Imagem') },
  { icon: 'image', label: t('PNG da visualização'), action: exportAs.png },
  ...(state.extra?.stepsText ? ['sep', { header: t('Impressão') }, { icon: 'file-text', label: t('Instruções de troca (TXT)'), action: exportAs.txt }] : []),
];
dropdown($('#export'), exportItems, { align: 'right', up: true });

/* ======================= PEÇAS SEPARADAS PARA ENCAIXE ======================= */
const SEP_KEY = 'p3dlab.separate';
const sepSaved = () => {
  try {
    const s = JSON.parse(localStorage.getItem(SEP_KEY)) || {}, mine = s.keep?.initial;
    // até a v1.2.0 o contorno do nome fazia parte da base: quem deixava a base junto continua com os dois
    if (!s.v && mine?.includes('Base')) s.keep.initial = [...mine, 'Contorno'];
    return s;
  } catch { return {}; }
};
/** Partes do objeto que ficam juntas numa peça só (o resto sai separado). Lembra a última escolha de cada modelo. */
const keptParts = (it) => {
  const names = sepNames(it);
  return (it.keep ?? sepSaved().keep?.[it.model.id] ?? []).filter((n) => names.includes(n));
};
const splits = (it, keep = keptParts(it)) => itemSeparable(it) && keep.length < sepNames(it).length;

/** Peças de encaixe de todos os objetos, uma coluna por objeto. Os que não são separados vão montados. */
async function separateAll(opts) {
  const names = objectNames(), many = state.items.length > 1, columns = [];
  for (const [i, it] of state.items.entries()) {
    const label = (s) => (many ? `${names[i]} · ${s}` : s);
    if (!splits(it)) {
      columns.push(named(it.parts).map((p) => ({
        ...p, name: label(p.name), object: p.object ? `${it.id}/${p.object}` : it.id, objectName: p.object ? label(p.objectName) : names[i],
      })));
      continue;
    }
    if (it.extra.separate) {
      const { parts } = await it.extra.separate({ ...opts, keep: keptParts(it) });
      columns.push(named(parts).map((p) => ({ ...p, name: label(p.name), object: `${it.id}/${p.object}`, objectName: label(p.objectName) })));
      continue;
    }
    const parts = named(await separateParts(it.parts, { ...opts, keep: keptParts(it) }));
    columns.push(parts.map((p) => ({
      ...p, name: label(p.name), object: `${it.id}/${p.piece}`,
      objectName: label(parts.filter((x) => x.piece === p.piece).map((x) => x.name).join(' + ')),
    })));
  }
  if (!many) return columns[0];
  const at = arrange(columns.map((c) => footprint(c.map((p) => p.geometry))));
  return columns.flatMap((c, i) => c.map((p) => ({ ...p, geometry: translated(p.geometry, ...at[i]) })));
}

const exportSeparated = {
  '3mf': (parts) => {
    download(to3MF(parts, fname(), { separate: true }), `${fname()}-${t('pecas')}.3mf`);
    toast(t('3MF exportado: cada peça é um objeto, com as cores nos seus filamentos.'));
  },
  stl: async (parts) => {
    download(await toSTLZip(parts, fname()), `${fname()}-${t('pecas')}.zip`);
    toast(t('ZIP exportado: um STL por peça.'));
  },
};

function separateDialog() {
  stopDrawing();
  const saved = { clearance: 0.15, depth: 1, flip: true, ...sepSaved() };
  const num = (v, min, max, step) => h('input', { type: 'number', value: v, min, max, step });
  const clearance = num(saved.clearance, 0, 1, 0.05);
  const depth = num(saved.depth, 0, 5, 0.1);
  const flip = h('input', { type: 'checkbox' });
  flip.checked = saved.flip;

  // quais cores saem separadas; com um objeto de duas cores não há o que escolher
  const single = state.items.length === 1;
  const names = objectNames();
  const choices = state.items.map((it, i) => ({ it, name: names[i] })).filter(({ it }) => itemSeparable(it) && !(single && sepNames(it).length < (it.extra.loose ? 2 : 3)));
  for (const c of choices) {
    let keep = keptParts(c.it);
    if (single && !splits(c.it, keep)) keep = []; // tudo junto não separa nada: volta ao padrão
    c.boxes = sepNames(c.it).map((n) => c.it.parts.find((p) => p.name === n)).map((p) => {
      const box = h('input', { type: 'checkbox' });
      box.checked = !keep.includes(p.name);
      box.addEventListener('change', () => { problem.hidden = true; });
      return { p, box };
    });
  }
  const problem = h('p', { class: 'com-error', role: 'alert', hidden: true }, t('Marque pelo menos uma cor para separar.'));
  const choose = choices.length ? h('div', { class: 'sep-parts' },
    h('b', {}, t('Quais cores separar?')),
    choices.map((c) => h('div', { role: 'group', 'aria-label': c.name },
      single ? null : h('small', { class: 'muted' }, c.name),
      h('div', { class: 'sep-list' }, c.boxes.map(({ p, box }) => h('label', { class: 'sep-part' }, box,
        h('span', { class: 'swatch-inline', style: `background:${p.color}` }), t(p.name)))))),
    h('p', { class: 'muted' }, t('As desmarcadas ficam juntas numa peça só. Se não se encostarem, saem como peças diferentes.')),
    problem) : null;

  /** Guarda as escolhas; null se não sobrar nada para separar. */
  const read = () => {
    const keeps = choices.map((c) => c.boxes.filter((b) => !b.box.checked).map((b) => b.p.name));
    if (choices.length && !choices.some((c, i) => splits(c.it, keeps[i]))) { problem.hidden = false; return null; }
    const keep = { ...sepSaved().keep };
    choices.forEach((c, i) => { c.it.keep = keeps[i]; keep[c.it.model.id] = keeps[i]; });
    if (single && !choices.length) state.active.keep = [];
    const o = { clearance: Math.max(0, +clearance.value || 0), depth: Math.max(0, +depth.value || 0), flip: flip.checked };
    try { localStorage.setItem(SEP_KEY, JSON.stringify({ ...o, keep, v: 2 })); } catch { /* sem armazenamento */ }
    return o;
  };
  const revisions = () => state.items.map((it) => `${it.id}:${it.rev}`).join();
  const run = (kind) => {
    const opts = read();
    if (!opts) return false; // mantém a janela aberta
    (async () => {
      try {
        toast(t('Separando as peças…'));
        const rev = revisions();
        const parts = await separateAll(opts);
        if (kind !== 'preview') await exportSeparated[kind](parts);
        else if (rev === revisions()) { // o modelo pode ter mudado enquanto separava
          showCompare(false);
          set2D(false);
          viewer.setPreview(parts);
          viewer.setMarker(null);
          viewer.fit();
          showPreviewBar(parts);
        }
      } catch (e) {
        console.error(e);
        alert(t('Não foi possível separar as peças:') + ' ' + (e.message || e));
      }
    })();
    return true;
  };
  modal(t('Peças separadas para encaixe'), h('div', { class: 'sep-form prose' },
    h('p', {}, t('Cada cor marcada vira uma peça própria. A peça de baixo ganha um rebaixo com folga e a de cima ganha um encaixe com o mesmo contorno, que entra nele. Imprima as peças e encaixe depois.')),
    choose,
    h('div', { class: 'row' },
      h('label', { class: 'modal-field' }, t('Folga do encaixe (mm)'), clearance),
      h('label', { class: 'modal-field' }, t('Profundidade do encaixe (mm)'), depth)),
    h('label', { class: 'check-line' }, flip, ' ' + t('Virar as peças coloridas (face de cima apoiada na mesa)')),
    h('p', { class: 'muted' }, t('Folga de 0,1 a 0,2 mm dá um encaixe justo na maioria das impressoras. Se ficar apertado, aumente a folga.'))),
  [
    { label: t('Pré-visualizar'), action: () => run('preview') },
    { label: 'STL (ZIP)', action: () => run('stl') },
    { label: t('Baixar 3MF'), primary: true, action: () => run('3mf') },
  ]);
}

/** Barra da pré-visualização: exporta exatamente o que está na tela, sem abrir a janela de novo. */
function showPreviewBar(parts) {
  const pieces = [...new Map(parts.map((p) => [p.object, p.objectName])).values()];
  const btn = (cls, ic, label, fn) => {
    const b = h('button', { type: 'button', class: cls }, icon(ic, { size: 15 }), label);
    b.addEventListener('click', fn);
    return b;
  };
  const close = h('button', { type: 'button', class: 'modal-x', title: t('Voltar ao modelo montado'), 'aria-label': t('Voltar ao modelo montado') }, icon('x', { size: 16 }));
  close.addEventListener('click', () => { restoreView(); viewer.fit(); });
  $('#toast').hidden = true;
  $('#preview-bar').replaceChildren(
    h('div', { class: 'pv-info' }, h('b', {}, t('Pré-visualização: {n} peças', { n: pieces.length })), h('small', { title: pieces.join(' | ') }, pieces.join(' | '))),
    btn('ghost', 'sliders-horizontal', t('Ajustar'), whenReady(separateDialog)),
    btn('ghost', 'download', 'STL (ZIP)', whenReady(() => exportSeparated.stl(parts))),
    btn('primary', 'download', t('Exportar 3MF'), whenReady(() => exportSeparated['3mf'](parts))),
    close);
  $('#preview-bar').hidden = false;
}
viewer.onPreviewEnd = () => { $('#preview-bar').hidden = true; };

/** Depois de exportar o 3MF: mostra qual cor vai em cada filamento do fatiador. */
function showFilamentGuide(parts) {
  if (localStorage.getItem('p3dlab.hideFilamentGuide')) { toast(t('3MF exportado.')); return; }
  const { slots, colors } = filamentSlots(parts);
  const rows = colors.map((c, i) => {
    const names = parts.filter((_, k) => slots[k] === i + 1).map((p) => p.name).join(', ');
    return h('tr', {}, h('td', {}, h('b', {}, t('Filamento {n}', { n: i + 1 }))),
      h('td', {}, h('span', { class: 'swatch-inline', style: `background:${c}` }), ` ${c.toUpperCase()}`), h('td', { class: 'muted' }, names));
  });
  const dont = h('input', { type: 'checkbox' });
  modal(t('3MF exportado'), h('div', { class: 'prose' },
    h('p', {}, t('Cada cor já vai separada como peça e atribuída a um filamento. No fatiador, ajuste as cores dos filamentos para estas:')),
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
  icon: tl.icon, label: t(tl.name), hint: tl.soon ? t('em breve') : inBeta(tl) ? t('Beta') : '', disabled: !!tl.soon, checked: tl.id === state.tool.id,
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
dropdown($('#lang'), () => LANGS.map((l) => ({ label: l.label, hint: l.short, checked: l.id === getLang(), action: () => setLang(l.id) })), { align: 'right' });
function renderVersion() {
  $('#version').textContent = `v${version}`;
  $('#version').title = t('Versão {v}: ver o que mudou', { v: version });
}
renderVersion();
onLangChange(() => {
  applyStatic();
  renderVersion();
  renderThemeButton();
  updateHistoryButtons();
  renderToolPanel();
  renderParams();
  renderItems();
  showResult();
  updateHeader();
  rebuildAll(); // textos gerados pelo modelo (ordem das cores, dicas)
  if (viewer.mode2d) { dimsKey = ''; redrawDims(); }
});

const html = (s) => { const d = h('div', { class: 'prose' }); d.innerHTML = s; return d; };
const helpUsage = () => modal(t('Como usar'), html(helpHTML('usage')));
const helpShortcuts = () => modal(t('Atalhos do teclado'), html(helpHTML('shortcuts')));
const helpPrint = () => modal(t('Dicas de impressão'), html(helpHTML('print')));
const helpAbout = () => modal(t('Sobre o Parametric 3D Lab'), html(helpHTML('about')));

/* ======================= AÇÕES GERAIS ======================= */
$('#donate').hidden = !canDonate();
$('#donate').addEventListener('click', donateDialog);
$('#reset').addEventListener('click', () => {
  state.params[state.model.id] = { ...baselineOf(state.model) };
  renderParams();
  renderItems();
  rebuild(0);
  syncHash();
  updateHeader();
});
async function copyLink() {
  history.replaceState(null, '', encodeState());
  try {
    await navigator.clipboard.writeText(location.href);
    toast(t('Link copiado! Quem abrir verá este mesmo modelo.'));
  } catch {
    toast(t('Copie o endereço da barra do navegador para compartilhar.'));
  }
}
dropdown($('#share'), () => [
  { icon: 'copy', label: t('Copiar link'), action: copyLink },
  { icon: 'upload', label: t('Enviar para a comunidade'), action: () => submitDialog(community) },
  { icon: 'file-down', label: t('Compartilhar arquivo (.p3dlab.json)'), action: shareProject },
], { align: 'right', up: true });
for (const v of ['top', 'front', 'iso']) $(`#view-${v}`).addEventListener('click', () => { showCompare(false); set2D(false); viewer.view(v); });
$('#view-fit').addEventListener('click', () => { showCompare(false); viewer.mode2d ? viewer.fit2d() : viewer.fit(); });
$('#view-2d').addEventListener('click', () => { set2D(false); showCompare(true); });
$('#view-flat').addEventListener('click', () => { restoreView(); showCompare(false); set2D(true); });

/* ======================= VISTA 2D COM COTAS ======================= */
function set2D(on) {
  if (on) stopDrawing();
  viewer.set2D(on);
  $('#dims2d').hidden = !on;
  $('#view-flat').classList.toggle('on', on);
  if (on) redrawDims();
}
let dimsKey = '';
function redrawDims() {
  const box = viewer.boundingBox(state.active.id); // cotas do objeto em edição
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

/** O foco está num campo em que Delete apaga texto? */
const typing = (el) => el.isContentEditable || el.matches?.('textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=color], [type=button])');
document.addEventListener('keydown', (e) => {
  const inDialog = !!document.querySelector('dialog[open]');
  if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    if (e.repeat || inDialog || typing(e.target)) return;
    e.preventDefault();
    removeItem(state.active, { ask: true });
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (!e.shiftKey && !e.altKey && ['d', 'k', 'l'].includes(k)) {
    e.preventDefault(); // no navegador: favoritos, busca e barra de endereço
    if (e.repeat || inDialog) return;
    k === 'd' ? duplicateItem(state.active) : openGallery(community);
    return;
  }
  if (!e.altKey && (k === 'z' || (k === 'y' && !e.shiftKey))) {
    // digitando, vale o desfazer do próprio campo; desenhando, o do desenho
    if (inDialog || typing(e.target) || isDrawingNow()) return;
    e.preventDefault();
    k === 'y' || e.shiftKey ? redo() : undo();
    return;
  }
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
{
  const link = decodeState();
  setItems(link?.items || state.items, link?.active);
}
window.addEventListener('hashchange', () => {
  if (location.hash === encodeState()) return;
  const link = decodeState();
  if (!link) return;
  if (state.items.length > 1 && !confirmDiscard()) { history.replaceState(null, '', encodeState()); return; }
  setItems(link.items, link.active);
});
