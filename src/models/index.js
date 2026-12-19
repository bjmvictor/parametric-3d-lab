// Registro de modelos. Para adicionar um novo item, crie um arquivo em src/models
// exportando { id, name, icon, description, groups, filename(p), build(p) } e inclua-o aqui.
import nameKeychain from './nameKeychain.js';
import initialName from './initialName.js';
import petTag from './petTag.js';
import spinner from './spinner.js';
import luggageTag from './luggageTag.js';
import filamentPainting from './filamentPainting.js';

export const MODELS = [nameKeychain, initialName, petTag, spinner, luggageTag, filamentPainting];

export const getModel = (id) => MODELS.find((m) => m.id === id) || MODELS[0];

/** Valores padrão de todos os campos de um modelo. */
export function defaults(model) {
  const p = {};
  for (const g of model.groups) for (const f of g.fields) p[f.key] = f.default;
  return p;
}
