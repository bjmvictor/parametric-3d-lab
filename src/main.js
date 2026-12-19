import './styles.css';
import { MODELS, getModel, defaults } from './models/index.js';
import { renderPanel, h } from './ui.js';
import { Viewer } from './viewer.js';
import { toSTL, to3MF, toOBJ, download } from './export/exporters.js';
import { getManifold } from './core/mesh.js';

const $ = (s) => document.querySelector(s);
const viewer = new Viewer($('#viewport'));
getManifold(); // pré-carrega o WASM

/* ---------- estado ---------- */
const state = {
  model: MODELS[0],
  params: {}, // por modelo
  open: {}, // grupos abertos por modelo
  parts: [],
  buildId: 0,
  fitNext: true,
};
const paramsOf = (m) => (state.params[m.id] ??= defaults(m));

/* ---------- URL compartilhável ---------- */
function encodeState() {
  const m = state.model, p = paramsOf(m), d = defaults(m), diff = {};
  for (const k in p) if (p[k] !== d[k]) diff[k] = p[k];
  const json = JSON.stringify(diff);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
  return `#${m.id}${json === '{}' ? '' : '/' + encodeURIComponent(b64)}`;
}
function decodeState() {
  const [id, data] = location.hash.slice(1).split('/');
  if (!id) return;
  const m = getModel(id);
  state.model = m;
  if (data) {
    try {
      const json = new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(data)), (c) => c.charCodeAt(0)));
      state.params[m.id] = { ...defaults(m), ...JSON.parse(json) };
    } catch { /* link inválido: usa padrões */ }
  }
}
let hashTimer;
const syncHash = () => {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, '', encodeState()), 400);
};

/* ---------- seletor de modelos ---------- */
function renderModels() {
  const nav = $('#models');
  nav.innerHTML = '';
  for (const m of MODELS) {
    const b = h('button', { type: 'button', class: m === state.model ? 'model on' : 'model', title: m.description },
      h('span', { class: 'emoji' }, m.emoji), h('span', { class: 'name' }, m.name));
    b.addEventListener('click', () => selectModel(m));
    nav.append(b);
  }
}

function selectModel(m) {
  state.model = m;
  state.fitNext = true;
  renderModels();
  renderParams();
  rebuild(0);
  syncHash();
}

function renderParams() {
  const m = state.model;
  $('#model-title').textContent = m.name;
  $('#model-desc').textContent = m.description;
  renderPanel($('#params'), m, paramsOf(m), (key, value, field) => {
    if (field.type === 'color') {
      const part = state.parts.find((pt) => pt.colorKey === key);
      if (part) { part.color = value; viewer.setColor(part.name, value); renderLegend(); }
    } else rebuild();
    syncHash();
  }, (state.open[m.id] ??= {}));
}

/* ---------- geração ---------- */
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
    const parts = await m.build(p);
    if (id !== state.buildId) return; // resultado obsoleto
    state.parts = parts.filter((pt) => pt.geometry);
    const box = viewer.setParts(state.parts, { fit: state.fitNext });
    state.fitNext = false;
    const ms = Math.round(performance.now() - t0);
    if (box) {
      const s = box.max.clone().sub(box.min);
      $('#dims').textContent = `${s.x.toFixed(1)} × ${s.y.toFixed(1)} × ${s.z.toFixed(1)} mm`;
    }
    $('#time').textContent = `${ms} ms`;
    $('#error').hidden = true;
    renderLegend();
  } catch (e) {
    console.error(e);
    if (id !== state.buildId) return;
    $('#error').hidden = false;
    $('#error').textContent = 'Não foi possível gerar o modelo com esses parâmetros: ' + (e.message || e);
  } finally {
    if (id === state.buildId) $('#status').classList.remove('busy');
  }
}

function renderLegend() {
  const el = $('#legend');
  el.innerHTML = '';
  for (const pt of state.parts)
    el.append(h('span', { class: 'chip' }, h('i', { style: `background:${pt.color}` }), pt.name));
}

/* ---------- ações ---------- */
const fname = () => state.model.filename?.(paramsOf(state.model)) || state.model.id;

$('#export-stl').addEventListener('click', () => download(toSTL(state.parts), `${fname()}.stl`));
$('#export-3mf').addEventListener('click', () => download(to3MF(state.parts, fname()), `${fname()}.3mf`));
$('#export-obj').addEventListener('click', () => download(toOBJ(state.parts, fname()), `${fname()}.obj`));
$('#export-png').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = viewer.screenshot();
  a.download = `${fname()}.png`;
  a.click();
});
$('#reset').addEventListener('click', () => {
  state.params[state.model.id] = defaults(state.model);
  renderParams();
  rebuild(0);
  syncHash();
});
$('#share').addEventListener('click', async () => {
  history.replaceState(null, '', encodeState());
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Link copiado! Quem abrir verá este mesmo modelo.');
  } catch {
    toast('Copie o endereço da barra do navegador para compartilhar.');
  }
});
for (const v of ['top', 'front', 'iso']) $(`#view-${v}`).addEventListener('click', () => viewer.view(v));
$('#view-fit').addEventListener('click', () => viewer.fit());

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2600);
}

/* ---------- início ---------- */
decodeState();
renderModels();
renderParams();
rebuild(0);
window.addEventListener('hashchange', () => {
  if (location.hash !== encodeState()) { decodeState(); state.fitNext = true; renderModels(); renderParams(); rebuild(0); }
});
