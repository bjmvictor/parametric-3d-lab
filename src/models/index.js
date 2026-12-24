// Registro de modelos. Para adicionar um novo item, crie um arquivo em src/models
// exportando { id, name, icon, description, groups, filename(p), build(p) } e inclua-o aqui.
import nameKeychain from './nameKeychain.js';
import initialName from './initialName.js';
import petTag from './petTag.js';
import spinner from './spinner.js';
import luggageTag from './luggageTag.js';
import filamentPainting from './filamentPainting.js';
import flowerKeychain from './flowerKeychain.js';
import cheeseKeychain from './cheeseKeychain.js';

export const MODELS = [nameKeychain, initialName, flowerKeychain, cheeseKeychain, petTag, spinner, luggageTag, filamentPainting];

export const getModel = (id) => MODELS.find((m) => m.id === id) || MODELS[0];

/** Valores padrão de todos os campos de um modelo. */
/** Atualiza valores salvos por versões antigas (projetos, links, presets). */
export function upgrade(p) {
  const out = { ...p };
  if (out.holeEdge === 'round') out.holeEdge = 'inner';
  else if (out.holeEdge === 'flat') out.holeEdge = 'none';
  return out;
}

export function defaults(model) {
  const p = {};
  for (const g of model.groups) for (const f of g.fields) if (f.type !== 'note') p[f.key] = f.default;
  return p;
}
