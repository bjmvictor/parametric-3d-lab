// Confere as traduções: todo idioma tem todos os textos, com as mesmas {variáveis}, e a Ajuda completa.
// Uso: node tools/check-locales.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LOCALES, EXTRA_LANGS } from '../src/locales.js';
import { LANGS, setLang } from '../src/i18n.js';
import { helpHTML } from '../src/help.js';
import { TOOLS } from '../src/tools/index.js';
import { LANG_IDS } from '../src/community/schema.js';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const problems = [], keys = Object.keys(LOCALES.en);
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

for (const { id } of LANGS) {
  if (!LANG_IDS.includes(id)) problems.push(`${id}: falta em LANG_IDS (community/schema.js)`);
  if (id === 'pt') continue;
  const L = LOCALES[id] || {};
  for (const k of keys) {
    if (!L[k]) problems.push(`${id}: falta "${k}"`);
    else if (vars(L[k]) !== vars(k)) problems.push(`${id}: variáveis diferentes em "${k}"`);
  }
  for (const k in L) if (!keys.includes(k)) problems.push(`${id}: "${k}" não existe em locales.js`);
}

// textos usados no código: t('…'), data-i18n e os nomes e rótulos dos modelos e ferramentas
const files = fs.readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js') && !/locales|i18n/.test(f)).map((f) => path.join(src, f));
const used = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)) used.add(m[1].replace(/\\(.)/g, '$1'));
for (const m of fs.readFileSync(path.join(src, '../index.html'), 'utf8').matchAll(/data-i18n(?:-title|-aria)?="([^"]+)"/g)) used.add(m[1]);
const same = new Set(); // iguais em todos os idiomas (nomes próprios): sem tradução de propósito
const label = (s) => { if (s && !LOCALES.en[s]) same.add(s); };
for (const tool of TOOLS) {
  label(tool.name); label(tool.description);
  for (const pr of tool.presets || []) label(pr.name);
  for (const m of tool.models || []) {
    label(m.name); label(m.description);
    for (const g of m.groups) { label(g.title); for (const f of g.fields) { label(f.label); if (typeof f.text === 'string') label(f.text); for (const o of f.options || []) label(o.label); } }
  }
}
for (const s of used) label(s);

const size = (o) => ['usage', 'after', 'keys', 'print', 'about'].map((k) => o[k]?.length).join();
for (const [id, { help }] of Object.entries(EXTRA_LANGS)) if (size(help) !== size(EXTRA_LANGS.fr.help)) problems.push(`${id}: ajuda incompleta`);
for (const { id } of LANGS) {
  setLang(id);
  for (const k of ['usage', 'shortcuts', 'print', 'about']) if (/undefined/.test(helpHTML(k))) problems.push(`${id}: ajuda "${k}" com erro`);
}

console.log(`${keys.length} textos em ${LANGS.length} idiomas. Sem tradução (iguais em todos): ${[...same].join(', ')}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(problems.length ? 1 : 0);
