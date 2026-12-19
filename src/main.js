import './styles.css';
import { getModel, defaults } from './models/index.js';
import { TOOLS, getTool, toolOfModel } from './tools/index.js';
import { renderPanel, dropdown, modal, h } from './ui.js';
import { Viewer } from './viewer.js';
import { toSTL, to3MF, toOBJ, download, filamentSlots } from './export/exporters.js';
import { getManifold } from './core/mesh.js';
import * as project from './project.js';
import { icon, hydrateIcons } from './icons.js';
import logoUrl from './assets/logo-128.png';

const $ = (s) => document.querySelector(s);
hydrateIcons();
$('#brand-logo').src = logoUrl;
const viewer = new Viewer($('#viewport'));
getManifold(); // pré-carrega o WASM

/* ======================= ESTADO ======================= */
const UNTITLED = 'Projeto sem título';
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

function updateHeader() {
  const nameEl = $('#project-name');
  if (document.activeElement !== nameEl) nameEl.value = state.project.name;
  const s = $('#save-state');
  s.innerHTML = '';
  if (isDirty()) { s.append(icon('circle-dot', { size: 13 }), ' Alterações não salvas'); s.className = 'save-state dirty'; }
  else if (state.project.savedAt) {
    s.append(icon('check', { size: 13 }), ` Salvo às ${new Date(state.project.savedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
    s.className = 'save-state ok';
  } else { s.textContent = 'Não salvo'; s.className = 'save-state'; }
  $('#tool-badge').replaceChildren(icon(state.tool.icon, { size: 14 }), ` ${state.tool.name}`);
  document.title = `${state.project.name} — Ultimate3DMaker`;
}

$('#project-name').addEventListener('input', (e) => { state.project.name = e.target.value.trim() || UNTITLED; updateHeader(); });
$('#project-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#project-name').addEventListener('blur', updateHeader);

const confirmDiscard = () => !isDirty() || confirm('Há alterações não salvas neste projeto. Deseja descartá-las?');

function newProject() {
  if (!confirmDiscard()) return;
  state.params = {};
  state.baseline = {};
  state.project = { id: project.newId(), name: UNTITLED, snapshot: null, savedAt: null };
  selectModel(state.tool.models[0], { keepHash: false });
  markClean();
  toast('Novo projeto criado.');
}

/** Carrega um projeto: os valores dele passam a ser o "padrão" dos campos. */
function loadProject(data, { keepId }) {
  state.params = {};
  state.baseline = {};
  for (const [mid, p] of Object.entries(data.params || {})) {
    const m = getModel(mid);
    if (m.id !== mid) continue; // modelo desconhecido
    const merged = { ...defaults(m), ...p };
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
  toast('Projeto salvo neste navegador.');
}

function saveAs() {
  const input = h('input', { type: 'text', value: state.project.name === UNTITLED ? '' : `${state.project.name} (cópia)`, placeholder: 'Nome do projeto' });
  const m = modal('Salvar como', h('label', { class: 'modal-field' }, 'Nome do projeto', input), [
    { label: 'Cancelar' },
    { label: 'Salvar', primary: true, action: () => {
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
    if (!items.length) body.append(h('p', { class: 'muted' }, 'Nenhum projeto salvo neste navegador ainda. Use Arquivo → Salvar (Ctrl+S).'));
    for (const p of items) {
      const m = getModel(p.model);
      const open = h('button', { type: 'button', class: 'saved-open' },
        h('span', { class: 'saved-icon' }, icon(m.icon, { size: 20 })),
        h('span', {}, h('b', {}, p.name), h('small', {}, `${m.name} · ${new Date(p.savedAt).toLocaleString('pt-BR')}`)));
      open.addEventListener('click', () => {
        if (!confirmDiscard()) return;
        dlg.close();
        loadProject(p, { keepId: true });
        toast(`Projeto "${p.name}" aberto.`);
      });
      const del = h('button', { type: 'button', class: 'ghost small icon-btn', title: 'Excluir' }, icon('trash-2', { size: 15 }));
      del.addEventListener('click', () => {
        if (confirm(`Excluir o projeto "${p.name}"?`)) { project.deleteLocal(p.id); render(); }
      });
      body.append(h('div', { class: 'saved-item' }, open, del));
    }
  };
  render();
  const dlg = modal(`Projetos salvos (${list.length})`, body);
}

function exportProject() {
  const data = projectData();
  const name = state.project.name.replace(/[\\/:*?"<>|]+/g, '_');
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${name}.u3dm.json`);
  toast('Projeto exportado. Use "Importar projeto" para abri-lo em qualquer navegador.');
}

async function importProject() {
  const file = await project.pickFile();
  if (!file) return;
  try {
    const data = project.parse(await file.text());
    if (!confirmDiscard()) return;
    loadProject(data, { keepId: false });
    toast(`Projeto "${state.project.name}" importado. Os valores dele agora são o padrão dos campos.`);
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
      state.params[m.id] = { ...baselineOf(m), ...JSON.parse(json) };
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
  const t = state.tool;
  $('#tool-title').replaceChildren(icon(t.icon, { size: 18 }), ` ${t.name}`);
  $('#tool-desc').textContent = t.description;

  const nav = $('#models');
  nav.innerHTML = '';
  for (const m of t.models) {
    const b = h('button', { type: 'button', class: m === state.model ? 'model-card on' : 'model-card' },
      h('span', { class: 'model-icon' }, icon(m.icon, { size: 20 })),
      h('span', { class: 'txt' }, h('b', {}, m.name), h('small', {}, m.description)));
    b.addEventListener('click', () => selectModel(m));
    nav.append(b);
  }

  const box = $('#presets');
  box.innerHTML = '';
  const mine = t.presets.filter((p) => p.model === state.model.id);
  const card = (pr) => {
    const m = getModel(pr.model);
    const vals = { ...defaults(m), ...pr.params };
    const colors = m.groups.flatMap((g) => g.fields).flatMap((f) =>
      f.type === 'color' ? [vals[f.key]] : f.type === 'filaments' ? vals[f.key].map((x) => x.color) : []);
    const b = h('button', { type: 'button', class: 'preset', title: `Aplicar preset em "${m.name}"` },
      h('span', { class: 'dots' }, colors.map((c) => h('i', { style: `background:${c}` }))),
      h('span', { class: 'txt' }, h('b', {}, pr.name), h('small', {}, m.name)));
    b.addEventListener('click', () => applyPreset(pr));
    return b;
  };
  if (mine.length) box.append(h('div', { class: 'preset-grid' }, mine.map(card)));
  else box.append(h('p', { class: 'muted' }, 'Nenhum preset para este modelo ainda.'));
}

function applyPreset(pr) {
  const m = getModel(pr.model);
  // imagens escolhidas pelo usuário continuam (o preset muda só o resto)
  const cur = state.params[m.id] || {};
  const keep = Object.fromEntries(m.groups.flatMap((g) => g.fields)
    .filter((f) => f.type === 'image' && cur[f.key]).map((f) => [f.key, cur[f.key]]));
  state.params[m.id] = { ...defaults(m), ...keep, ...pr.params };
  selectModel(m);
  toast(`Preset "${pr.name}" aplicado.`);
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
  $('#model-title').replaceChildren(icon(m.icon, { size: 18 }), ` ${m.name}`);
  $('#model-desc').textContent = m.description;
  state.panel = renderPanel($('#params'), m, paramsOf(m), {
    baseline: baselineOf(m),
    openState: (state.open[m.id] ??= {}),
    onChange: (key, value, field) => {
      if (field.type === 'color') {
        const part = state.parts.find((pt) => pt.colorKey === key);
        if (part) { part.color = value; viewer.setColor(part.name, value); renderLegend(); }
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
      $('#dims').textContent = `${s.x.toFixed(1)} × ${s.y.toFixed(1)} × ${s.z.toFixed(1)} mm`;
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
    $('#error').textContent = 'Não foi possível gerar o modelo com esses parâmetros: ' + (e.message || e);
  } finally {
    if (id === state.buildId) $('#status').classList.remove('busy');
  }
}

function renderLegend() {
  const el = $('#legend');
  el.innerHTML = '';
  for (const pt of state.extra?.legend || state.parts)
    el.append(h('span', { class: 'chip' }, h('i', { style: `background:${pt.color}` }), pt.name));
}

/** Ordem de impressão / dicas que o modelo devolve (ex.: trocas de filamento). */
function renderNotes() {
  const el = $('#notes');
  const { steps, tips } = state.extra || {};
  el.hidden = !steps?.length;
  if (el.hidden) return;
  el.replaceChildren(
    h('h3', { class: 'rb-section' }, 'Ordem das cores'),
    h('ol', { class: 'steps' }, steps.map((s) => s.header ? h('li', { class: 'steps-head' }, s.header) : h('li', {},
      h('i', { class: 'swatch-inline', style: `background:${s.color}` }), h('span', {}, h('b', {}, s.title), h('small', {}, s.sub))))),
    tips?.length ? h('ul', { class: 'tips' }, tips.map((t) => h('li', {}, t))) : null,
    state.extra.stepsText ? h('button', { type: 'button', class: 'ghost small', onclick: exportAs.txt }, icon('file-text', { size: 14 }), ' Baixar instruções (TXT)') : null,
  );
}

/* ======================= EXPORTAÇÃO 3D ======================= */
const fname = () => state.model.filename?.(paramsOf(state.model)) || state.model.id;
const exportAs = {
  '3mf': () => {
    download(to3MF(state.parts, fname()), `${fname()}.3mf`);
    showFilamentGuide();
  },
  stl: () => download(toSTL(state.parts), `${fname()}.stl`),
  txt: () => download(new Blob([state.extra?.stepsText || ''], { type: 'text/plain;charset=utf-8' }), `${fname()}-trocas.txt`),
  obj: () => download(toOBJ(state.parts, fname()), `${fname()}.obj`),
  png: () => {
    const a = document.createElement('a');
    a.href = viewer.screenshot();
    a.download = `${fname()}.png`;
    a.click();
  },
};
const exportItems = () => [
  { header: 'Modelo 3D' },
  { icon: 'palette', label: '3MF (multicor)', hint: 'recomendado', action: exportAs['3mf'] },
  { icon: 'triangle', label: 'STL', hint: 'peça única', action: exportAs.stl },
  { icon: 'box', label: 'OBJ', action: exportAs.obj },
  'sep',
  { header: 'Imagem' },
  { icon: 'image', label: 'PNG da visualização', action: exportAs.png },
  ...(state.extra?.stepsText ? ['sep', { header: 'Impressão' }, { icon: 'file-text', label: 'Instruções de troca (TXT)', action: exportAs.txt }] : []),
];
dropdown($('#export'), exportItems, { align: 'right', up: true });

/** Depois de exportar o 3MF: mostra qual cor vai em cada filamento do fatiador. */
function showFilamentGuide() {
  if (localStorage.getItem('u3dm.hideFilamentGuide')) { toast('3MF exportado.'); return; }
  const { slots, colors } = filamentSlots(state.parts);
  const rows = colors.map((c, i) => {
    const names = state.parts.filter((_, k) => slots[k] === i + 1).map((p) => p.name).join(', ');
    return h('tr', {}, h('td', {}, h('b', {}, `Filamento ${i + 1}`)),
      h('td', {}, h('span', { class: 'swatch-inline', style: `background:${c}` }), ` ${c.toUpperCase()}`), h('td', { class: 'muted' }, names));
  });
  const dont = h('input', { type: 'checkbox' });
  modal('3MF exportado', h('div', { class: 'prose' },
    h('p', {}, 'Cada cor já vai separada como peça e atribuída a um filamento. No Bambu Studio ou no OrcaSlicer, ajuste as cores dos filamentos para estas:'),
    h('table', { class: 'kbd-table' }, rows),
    h('p', { class: 'muted' }, 'O fatiador não recebe a cor em si, só a posição do filamento. Se o projeto tiver menos filamentos do que cores, adicione os que faltam no painel de filamentos.'),
    h('label', { class: 'check-line' }, dont, ' Não mostrar novamente')),
  [{ label: 'Entendi', primary: true, action: () => { if (dont.checked) localStorage.setItem('u3dm.hideFilamentGuide', '1'); } }]);
}

/* ======================= MENUS DO CABEÇALHO ======================= */
dropdown($('#menu-file'), () => [
  { icon: 'file-plus', label: 'Novo projeto', action: newProject },
  { icon: 'folder-open', label: 'Abrir projeto salvo…', hint: 'Ctrl+O', action: openSaved },
  'sep',
  { icon: 'save', label: 'Salvar', hint: 'Ctrl+S', action: save },
  { icon: 'file-pen', label: 'Salvar como…', hint: 'Ctrl+Shift+S', action: saveAs },
  'sep',
  { icon: 'file-up', label: 'Importar projeto…', action: importProject },
  { icon: 'file-down', label: 'Exportar projeto (.u3dm.json)', action: exportProject },
  'sep',
  ...exportItems().map((it) => (it.header ? { header: `Exportar ${it.header.toLowerCase()}` } : it)),
]);

dropdown($('#menu-tools'), () => TOOLS.map((t) => ({
  icon: t.icon, label: t.name, hint: t.soon ? 'em breve' : '', disabled: !!t.soon, checked: t.id === state.tool.id,
  action: () => { state.tool = getTool(t.id); selectModel(state.tool.models[0]); },
})));

dropdown($('#menu-help'), [
  { icon: 'circle-help', label: 'Como usar', action: helpUsage },
  { icon: 'keyboard', label: 'Atalhos do teclado', action: helpShortcuts },
  { icon: 'printer', label: 'Dicas de impressão', action: helpPrint },
  'sep',
  { icon: 'info', label: 'Sobre o Ultimate3DMaker', action: helpAbout },
]);

const html = (s) => { const d = h('div', { class: 'prose' }); d.innerHTML = s; return d; };
function helpUsage() {
  modal('Como usar', html(`
    <ol>
      <li>Escolha um <b>modelo</b> ou um <b>preset</b> no painel da direita.</li>
      <li>Ajuste os <b>parâmetros</b> no painel da esquerda. A visualização atualiza na hora.</li>
      <li>Campos alterados ficam <span class="hl">destacados</span>. Clique na seta de voltar ao lado para voltar só aquele campo ao padrão.</li>
      <li>Clique em <b>Exportar</b> e escolha o formato. O <b>3MF</b> já separa as cores em peças.</li>
      <li>Use <b>Arquivo → Salvar</b> para guardar o projeto neste navegador, ou <b>Exportar projeto</b> para levá-lo a outro computador.</li>
    </ol>
    <p>Ao <b>importar</b> ou <b>abrir</b> um projeto, os valores dele passam a ser o padrão dos campos.</p>`));
}
function helpShortcuts() {
  modal('Atalhos do teclado', html(`
    <table class="kbd-table">
      <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>Salvar projeto</td></tr>
      <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd></td><td>Salvar como…</td></tr>
      <tr><td><kbd>Ctrl</kbd>+<kbd>O</kbd></td><td>Abrir projeto salvo</td></tr>
      <tr><td><kbd>Ctrl</kbd>+<kbd>E</kbd></td><td>Exportar 3MF</td></tr>
      <tr><td>Arrastar / roda do mouse</td><td>Girar / zoom na visualização</td></tr>
      <tr><td>Botão direito + arrastar</td><td>Mover a visualização</td></tr>
    </table>`));
}
function helpPrint() {
  modal('Dicas de impressão', html(`
    <ul>
      <li><b>3MF multicor:</b> no Bambu Studio ou no OrcaSlicer, cada cor vira uma peça do mesmo objeto. É só escolher o filamento de cada uma.</li>
      <li><b>Uma cor só com troca de filamento:</b> use o estilo <i>Relevo</i> e pause na camada onde o texto começa (na altura da espessura da base).</li>
      <li><b>Spinner:</b> imprima sem suportes. Se travar, aumente a "Folga do pino". Depois de imprimir, gire com firmeza para soltar o disco.</li>
      <li><b>Argola:</b> uma parede de 2 mm ou mais deixa a argola resistente.</li>
    </ul>`));
}
function helpAbout() {
  modal('Sobre o Ultimate3DMaker', html(`
    <p>Ferramentas gratuitas para criar objetos 3D personalizados, direto no navegador. Não precisa de assinatura nem de cadastro, e nada é enviado para servidores.</p>
    <p>Feito com Three.js, opentype.js, Clipper e manifold-3d. As fontes são do Google Fonts (licença SIL OFL).</p>`));
}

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
    toast('Link copiado! Quem abrir verá este mesmo modelo.');
  } catch {
    toast('Copie o endereço da barra do navegador para compartilhar.');
  }
});
for (const v of ['top', 'front', 'iso']) $(`#view-${v}`).addEventListener('click', () => { showCompare(false); viewer.view(v); });
$('#view-fit').addEventListener('click', () => { showCompare(false); viewer.fit(); });
$('#view-2d').addEventListener('click', () => showCompare(true));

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
