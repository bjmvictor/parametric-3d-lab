// Formato dos modelos da comunidade e a validação deles. Sem DOM: o app usa ao abrir e ao enviar um
// modelo, e a automação do repositório parametric-3d-lab-models usa antes de publicar.
// Regras completas em docs/biblioteca-comunidade.md.
import { MODELS, defaults, upgrade } from '../models/index.js';
import { FONTS } from '../core/fonts.js';
import { isShapes } from '../core/trace.js';
import { isDrawing } from '../core/texture.js';

export const SCHEMA = 1;
export const LANG_IDS = ['pt', 'en', 'es', 'fr', 'de', 'zh', 'ja', 'ko'];
export const CATEGORIES = [
  { value: 'nomes', label: 'Nomes' }, { value: 'animais', label: 'Animais' }, { value: 'esportes', label: 'Esportes' },
  { value: 'datas', label: 'Datas especiais' }, { value: 'escola', label: 'Escola' }, { value: 'clickers', label: 'Clickers' }, { value: 'capinhas', label: 'Capinhas' }, { value: 'casa', label: 'Casa' },
  { value: 'outros', label: 'Outros' },
];
export const LICENSES = [
  { value: 'CC-BY-4.0', label: 'CC BY 4.0: pode usar, modificar e vender, com crédito', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { value: 'CC-BY-NC-4.0', label: 'CC BY-NC 4.0: pode usar e modificar com crédito, sem vender', url: 'https://creativecommons.org/licenses/by-nc/4.0/' },
];
const ID = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;
export const isId = (v) => typeof v === 'string' && ID.test(v);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Modelos que aceitam presets da comunidade (os que usam imagem ficam de fora). */
export const shareable = (model) => !model.groups.some((g) => g.fields.some((f) => f.type === 'image'));

/** Endereço https válido e sem usuário/senha, ou null. */
export function safeUrl(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 200 ? u.href : null;
  } catch { return null; }
}

/** Texto de uma linha, sem caracteres de controle. */
const cleanText = (v) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim() : '');

const fontOk = (v) => FONTS.some((f) => f.id === v) || /^gf:[a-z0-9-]{1,60}:[1-9]00$/.test(v);

/** Problema do valor de um campo, ou null. */
function fieldProblem(f, v) {
  switch (f.type) {
    case 'range': return typeof v === 'number' && v >= f.min && v <= f.max ? null : `deve ser um número de ${f.min} a ${f.max}`;
    case 'color': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? null : 'deve ser uma cor como #ff8800';
    case 'toggle': return typeof v === 'boolean' ? null : 'deve ser verdadeiro ou falso';
    case 'font': return typeof v === 'string' && fontOk(v) ? null : 'deve ser uma fonte do app ou do Google Fonts';
    case 'text': return typeof v === 'string' && v.length <= (f.maxLength || 80) && !/\p{Cc}/u.test(v) ? null : `deve ter até ${f.maxLength || 80} caracteres`;
    case 'textarea': return typeof v === 'string' && v.length <= 200 && !/[^\P{Cc}\n]/u.test(v) ? null : 'deve ter até 200 caracteres';
    case 'multi': {
      const list = typeof v === 'string' ? v.split(',') : null;
      return v === '' || (list && new Set(list).size === list.length && list.every((x) => f.options.some((o) => o.value === x))) ? null : 'opção desconhecida';
    }
    case 'segmented': case 'chips': case 'icon': case 'catalog': return f.options.some((o) => o.value === v) ? null : 'opção desconhecida';
    case 'shapes': return isShapes(v) ? null : 'tem contornos inválidos ou grandes demais';
    case 'drawing': return isDrawing(v) ? null : 'tem traços inválidos ou grandes demais';
    default: return 'tipo de campo não aceito';
  }
}

/**
 * Confere um preset vindo de fora.
 * @returns {{model, params, errors: string[]}} `params` sempre completo: o que falta ou é inválido fica no padrão.
 */
export function checkPreset(preset) {
  const model = MODELS.find((m) => m.id === preset?.model);
  if (!model || !shareable(model)) return { model: null, params: {}, errors: ['modelo desconhecido ou que não aceita presets da comunidade'] };
  if (!isObj(preset.params)) return { model, params: defaults(model), errors: ['faltam os parâmetros'] };
  const params = defaults(model), given = upgrade(preset.params, { model }), errors = [];
  for (const f of model.groups.flatMap((g) => g.fields)) {
    if (f.type === 'note' || !own(given, f.key)) continue;
    const bad = fieldProblem(f, given[f.key]);
    if (bad) errors.push(`"${f.label}" ${bad}`); else params[f.key] = given[f.key];
  }
  return { model, params, errors };
}

/** Textos por idioma: só os idiomas conhecidos, já limpos. */
function localized(v, max, what, errors) {
  const out = {};
  for (const l of LANG_IDS) {
    const s = isObj(v) && own(v, l) ? cleanText(v[l]) : '';
    if (s.length > max) errors.push(`${what} deve ter até ${max} caracteres`);
    else if (s) out[l] = s;
  }
  if (!Object.keys(out).length) errors.push(`falta ${what}`);
  return out;
}

/** Confere os dados que o autor informa (nome, descrição, categoria, autor, licença). */
export function checkInfo(src) {
  const errors = [], s = isObj(src) ? src : {};
  const tags = Array.isArray(s.tags) ? [...new Set(s.tags.map((x) => cleanText(x).toLowerCase()).filter(Boolean))] : [];
  const author = isObj(s.author) ? s.author : {};
  const info = {
    name: localized(s.name, 40, 'o nome', errors),
    description: localized(s.description, 160, 'a descrição', errors),
    category: s.category,
    tags,
    author: { name: cleanText(author.name) },
    license: s.license,
  };
  if (!CATEGORIES.some((c) => c.value === s.category)) errors.push('categoria desconhecida');
  if (tags.length > 6 || tags.some((x) => x.length > 24)) errors.push('use até 6 etiquetas, de até 24 caracteres cada');
  if (!info.author.name || info.author.name.length > 40) errors.push('o nome do autor deve ter de 1 a 40 caracteres');
  if (/\S@\S+\.\S|\d{4}[\s.-]?\d{4}/.test(info.author.name)) errors.push('não use e-mail nem telefone no nome do autor');
  if (author.url) {
    const url = safeUrl(author.url);
    if (url) info.author.url = url; else errors.push('o link do autor deve começar com https://');
  }
  if (!LICENSES.some((l) => l.value === s.license)) errors.push('licença desconhecida');
  return { info, errors };
}

/** a versão `v` atende à mínima `min`? (1.10.0 > 1.9.0) */
export function atLeast(v, min) {
  const a = String(v).split('.').map(Number), b = String(min).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}

/** Entrada do index.json pronta para exibir, ou null se não servir (id ruim, tipo novo, dados inválidos). */
export function checkEntry(e, appVersion) {
  if (!isObj(e) || !isId(e.id) || e.type !== 'preset') return null;
  const model = MODELS.find((m) => m.id === e.model);
  if (!model || !shareable(model) || (e.minApp && !atLeast(appVersion, e.minApp))) return null;
  const { info, errors } = checkInfo(e);
  return errors.length ? null : { ...info, id: e.id, type: e.type, model: e.model, version: Number(e.version) || 1, createdAt: String(e.createdAt || '') };
}
