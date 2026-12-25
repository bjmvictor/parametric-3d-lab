// Internacionalização. As chaves são o próprio texto em português (idioma de origem do código):
// t('Altura da letra') → 'Letter height' em inglês. Texto sem tradução aparece em português.
// Variáveis: t('Camada {n}', { n: 3 }).
import { LOCALES } from './locales.js';

export const LANGS = [
  { id: 'pt', label: 'Português', short: 'PT', locale: 'pt-BR' },
  { id: 'en', label: 'English', short: 'EN', locale: 'en-US' },
  { id: 'es', label: 'Español', short: 'ES', locale: 'es-ES' },
  { id: 'fr', label: 'Français', short: 'FR', locale: 'fr-FR' },
  { id: 'de', label: 'Deutsch', short: 'DE', locale: 'de-DE' },
  { id: 'zh', label: '简体中文', short: 'ZH', locale: 'zh-CN' },
  { id: 'ja', label: '日本語', short: 'JA', locale: 'ja-JP' },
  { id: 'ko', label: '한국어', short: 'KO', locale: 'ko-KR' },
];
const KEY = 'p3dlab.lang';
const store = (() => { try { return globalThis.localStorage || null; } catch { return null; } })();

function initial() {
  const saved = store?.getItem(KEY);
  if (LANGS.some((l) => l.id === saved)) return saved;
  // Idiomas preferidos do navegador/sistema, em ordem (ex.: ['pt-BR', 'en-US']); o primeiro suportado vence.
  const nav = globalThis.navigator;
  const prefs = [...(nav?.languages || []), nav?.language, nav?.userLanguage]
    .concat((() => { try { return Intl.DateTimeFormat().resolvedOptions().locale; } catch { return null; } })());
  for (const p of prefs) {
    const id = String(p || '').slice(0, 2).toLowerCase();
    if (LANGS.some((l) => l.id === id)) return id;
  }
  return 'en';
}

let lang = initial();
const listeners = new Set();

export const getLang = () => lang;
export const locale = () => LANGS.find((l) => l.id === lang).locale;

export function setLang(id) {
  if (!LANGS.some((l) => l.id === id) || id === lang) return;
  lang = id;
  try { store?.setItem(KEY, id); } catch { /* sem armazenamento */ }
  if (globalThis.document) document.documentElement.lang = locale();
  for (const fn of listeners) fn(id);
}

/** Chamado sempre que o idioma muda. */
export const onLangChange = (fn) => listeners.add(fn);

/** Traduz `s` para o idioma atual, substituindo {variáveis}. */
export function t(s, vars) {
  if (s == null) return s;
  let out = lang === 'pt' ? s : LOCALES[lang]?.[s] ?? s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return out;
}

/** Número formatado no idioma atual (vírgula ou ponto decimal). */
export const num = (v, digits = 1) =>
  new Intl.NumberFormat(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);

/** Aplica traduções nos elementos estáticos: data-i18n (texto), data-i18n-title, data-i18n-aria. */
export function applyStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

if (globalThis.document) document.documentElement.lang = locale();
