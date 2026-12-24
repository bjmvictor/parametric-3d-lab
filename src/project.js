// Projetos: arquivo .p3dlab.json (exportar/importar) e projetos salvos no navegador (localStorage).
import { t } from './i18n.js';
const FORMAT = 'parametric3d-project';
const OLD_FORMATS = ['ultimate3dmaker-project']; // arquivos de versões anteriores continuam abrindo
const KEY = 'p3dlab.projects';

// migra os dados salvos com o nome antigo do app
for (const [from, to] of [['u3dm.projects', KEY], ['u3dm.hideFilamentGuide', 'p3dlab.hideFilamentGuide'], ['u3dm.separate', 'p3dlab.separate']]) {
  try {
    if (localStorage.getItem(from) != null && localStorage.getItem(to) == null) localStorage.setItem(to, localStorage.getItem(from));
  } catch { /* sem localStorage (ex.: Node) */ }
}

/** `items`: [{model, params}]. O primeiro fica no topo do arquivo (formato de um objeto só); os outros, em `extraItems`. */
export function serialize({ id, name, tool, items: [first, ...extra], active = 0 }) {
  return {
    format: FORMAT, version: 1, id, name, tool, ...first,
    ...(extra.length ? { extraItems: extra, active } : {}), savedAt: new Date().toISOString(),
  };
}

/** Objetos de um projeto: [{model, params}]. */
export const itemsOf = (data) => [{ model: data.model, params: data.params }, ...(Array.isArray(data.extraItems) ? data.extraItems : [])];

export function parse(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(t('O arquivo não é um JSON válido.')); }
  if (![FORMAT, ...OLD_FORMATS].includes(data?.format) || typeof data.params !== 'object') throw new Error(t('Este arquivo não é um projeto do Parametric 3D Lab.'));
  return data;
}

/* ---------- navegador ---------- */
export function listSaved() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}

export function saveLocal(project) {
  const all = listSaved().filter((p) => p.id !== project.id);
  all.unshift(project);
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function deleteLocal(id) {
  localStorage.setItem(KEY, JSON.stringify(listSaved().filter((p) => p.id !== id)));
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/* ---------- arquivo ---------- */
export function pickFile(accept = '.json,.p3dlab,.u3dm') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}
