// Projetos: arquivo .u3dm.json (exportar/importar) e projetos salvos no navegador (localStorage).
const FORMAT = 'ultimate3dmaker-project';
const KEY = 'u3dm.projects';

export function serialize({ id, name, tool, model, params }) {
  return { format: FORMAT, version: 1, id, name, tool, model, params, savedAt: new Date().toISOString() };
}

export function parse(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('O arquivo não é um JSON válido.'); }
  if (data?.format !== FORMAT || typeof data.params !== 'object') throw new Error('Este arquivo não é um projeto do Ultimate3DMaker.');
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
export function pickFile(accept = '.json,.u3dm') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}
