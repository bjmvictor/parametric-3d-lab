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
import clickerText from './clickerText.js';
import clickerKeys from './clickerKeys.js';
import clickerCustom from './clickerCustom.js';
import phoneCase from './phoneCase.js';
import { scoped } from '../core/mesh.js';

const LIST = [nameKeychain, initialName, flowerKeychain, cheeseKeychain, petTag, spinner, luggageTag, filamentPainting, clickerText, clickerKeys, clickerCustom, phoneCase];
// tudo que uma geração cria no manifold é liberado quando ela termina
export const MODELS = LIST.map((m) => ({ ...m, build: (p) => scoped(() => m.build(p)) }));

export const getModel = (id) => MODELS.find((m) => m.id === id) || MODELS[0];

/**
 * Atualiza valores salvos por versões antigas (projetos, links, presets).
 * model: aplica as heranças dele (`inherit`: campo novo que, se faltar, copia o valor de outro).
 * complete: `p` tem todos os campos (projeto salvo), então um campo ausente ainda não existia naquela versão.
 */
export function upgrade(p, { complete = false, model } = {}) {
  const out = { ...p };
  for (const [k, from] of Object.entries(model?.inherit || {})) if (out[k] === undefined && out[from] !== undefined) out[k] = out[from];
  // antes do ajuste das pontas, engrossar a letra sempre arredondava
  if (complete && out.initBold > 0 && out.initRound === undefined) out.initRound = 100;
  if (out.holeEdge === 'round') out.holeEdge = 'inner';
  else if (out.holeEdge === 'flat') out.holeEdge = 'none';
  return out;
}

/** Valores padrão de todos os campos de um modelo. */
export function defaults(model) {
  const p = {};
  for (const g of model.groups) for (const f of g.fields) if (f.type !== 'note') p[f.key] = f.default;
  return p;
}
