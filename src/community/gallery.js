// Comunidade: lista os modelos publicados em parametric-3d-lab-models e prepara o envio de novos.
// O envio abre um formulário do GitHub já preenchido: o app não manda nada sozinho.
import { h, modal } from '../ui.js';
import { icon } from '../icons.js';
import { t, getLang, locale } from '../i18n.js';
import { version } from '../../package.json';
import { SCHEMA, CATEGORIES, LICENSES, checkEntry, checkInfo, checkPreset, shareable } from './schema.js';

const REPO = 'https://github.com/bjmvictor/parametric-3d-lab-models';
const BASE = (import.meta.env.VITE_COMMUNITY_URL || 'https://bjmvictor.github.io/parametric-3d-lab-models').replace(/\/$/, '');
const AUTHOR_KEY = 'p3dlab.communityAuthor';
const MAX_URL = 7500; // endereços maiores que isso são recusados pelo GitHub

const getJSON = async (url) => {
  const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

let list; // Promise<entrada[]>
function load() {
  list ??= getJSON(`${BASE}/index.json`)
    .then((d) => (Array.isArray(d?.models) ? d.models : []).map((e) => checkEntry(e, version)).filter(Boolean)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    .catch((e) => { list = null; throw e; }); // permite tentar de novo
  return list;
}

/** Texto no idioma atual, ou no primeiro que existir. */
const inLang = (o) => o[getLang()] || o.en || o.pt || Object.values(o)[0];
const nonCommercial = (e) => e.license === 'CC-BY-NC-4.0';

async function openEntry(e, open) {
  const { model, params, errors } = checkPreset(await getJSON(`${BASE}/models/${e.id}/preset.json`));
  if (!model || model.id !== e.model) throw new Error('modelo inválido');
  if (errors.length) console.warn(`Comunidade: ${e.id}`, errors); // o que não serve ficou no padrão
  open(model, params, t(nonCommercial(e) ? '"{name}", por {author}. Uso não comercial.' : '"{name}", por {author}.', { name: inLang(e.name), author: e.author.name }));
}

function card(e, ctx, done) {
  const lic = LICENSES.find((l) => l.value === e.license);
  const img = h('img', { src: `${BASE}/models/${e.id}/cover.png?v=${e.version}`, alt: '', loading: 'lazy' });
  img.addEventListener('error', () => img.remove());
  const main = h('button', { type: 'button', class: 'com-open', title: inLang(e.description) },
    h('span', { class: 'com-cover' }, img), h('b', {}, inLang(e.name)));
  main.addEventListener('click', async () => {
    main.disabled = true;
    try { await openEntry(e, ctx.open); done?.(); } catch (err) { console.error(err); ctx.toast(t('Não foi possível abrir este modelo agora.')); }
    main.disabled = false;
  });
  const by = t('por {author}', { author: e.author.name });
  return h('article', { class: 'com-card' }, main, h('small', {},
    e.author.url ? h('a', { href: e.author.url, target: '_blank', rel: 'noopener noreferrer nofollow ugc' }, by) : by, ' · ',
    h('a', { href: lic.url, target: '_blank', rel: 'noopener noreferrer', title: t(lic.label) }, nonCommercial(e) ? 'CC BY-NC' : 'CC BY'),
    nonCommercial(e) ? h('span', { class: 'com-nc' }, t('não pode ser vendido')) : null));
}

const submitButton = (ctx, cls) => {
  const b = h('button', { type: 'button', class: cls }, icon('upload', { size: 14 }), t('Enviar meu modelo'));
  b.addEventListener('click', () => submitDialog(ctx));
  return b;
};

/** Seção do painel direito: os mais novos do modelo atual e o acesso à galeria. */
export async function renderCommunity(root, ctx) {
  const run = (root._run = (root._run || 0) + 1); // descarta respostas de uma renderização anterior
  const actions = [submitButton(ctx, 'ghost small')];
  let body;
  try {
    const all = await load();
    const mine = all.filter((e) => e.model === ctx.modelId()).slice(0, 4);
    if (all.length) {
      const b = h('button', { type: 'button', class: 'ghost small', title: 'Ctrl+K' }, icon('globe', { size: 14 }), t('Ver todos ({n})', { n: all.length }));
      b.addEventListener('click', () => galleryDialog(all, ctx));
      actions.unshift(b);
    }
    body = mine.length ? h('div', { class: 'com-grid' }, mine.map((e) => card(e, ctx)))
      : h('p', { class: 'muted' }, t(all.length ? 'Ninguém publicou este tipo de modelo ainda. Que tal o seu?' : 'Ainda não há modelos da comunidade. O primeiro pode ser o seu!'));
  } catch {
    body = h('p', { class: 'muted' }, t('A biblioteca da comunidade está indisponível agora.'));
  }
  if (run === root._run) root.replaceChildren(body, h('div', { class: 'com-actions' }, actions));
}

/** Abre a galeria direto (atalho do teclado), de qualquer modelo. */
export async function openGallery(ctx) {
  let all;
  try { all = await load(); } catch { ctx.toast(t('A biblioteca da comunidade está indisponível agora.')); return; }
  if (!document.querySelector('dialog[open]')) galleryDialog(all, ctx);
}

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function galleryDialog(all, ctx) {
  let cat = '';
  const q = h('input', { type: 'text', placeholder: t('Buscar por nome, autor ou etiqueta'), 'aria-label': t('Buscar por nome, autor ou etiqueta') });
  const grid = h('div', { class: 'com-grid' });
  const chips = h('div', { class: 'chips' });
  const used = [{ value: '', label: 'Todas' }, ...CATEGORIES.filter((c) => all.some((e) => e.category === c.value))];
  const update = () => {
    const words = fold(q.value).split(/\s+/).filter(Boolean);
    const found = all.filter((e) => (!cat || e.category === cat)
      && words.every((w) => fold([...Object.values(e.name), ...Object.values(e.description), e.author.name, ...e.tags].join(' ')).includes(w)));
    grid.replaceChildren(...(found.length ? found.map((e) => card(e, ctx, () => m.close())) : [h('p', { class: 'muted' }, t(all.length ? 'Nenhum modelo encontrado.' : 'Ainda não há modelos da comunidade. O primeiro pode ser o seu!'))]));
    [...chips.children].forEach((b, i) => { b.classList.toggle('on', used[i].value === cat); b.setAttribute('aria-pressed', String(used[i].value === cat)); });
  };
  for (const c of used) {
    const b = h('button', { type: 'button' }, t(c.label));
    b.addEventListener('click', () => { cat = c.value; update(); });
    chips.append(b);
  }
  q.addEventListener('input', update);
  const m = modal(t('Comunidade'), h('div', { class: 'com-gallery' }, q, chips, grid,
    h('p', { class: 'muted' }, t('Encontrou algo errado ou copiado?'), ' ',
      h('a', { href: `${REPO}/issues/new?template=denuncia.yml`, target: '_blank', rel: 'noopener noreferrer' }, t('Denunciar um modelo')))));
  m.el.classList.add('com-modal');
  update();
  q.focus();
}

const savedAuthor = () => { try { return JSON.parse(localStorage.getItem(AUTHOR_KEY)) || {}; } catch { return {}; } };

export function submitDialog(ctx) {
  const { model, params, link } = ctx.current();
  if (!shareable(model)) { ctx.toast(t('Este modelo usa uma imagem sua e ainda não pode ser enviado.')); return; }
  const preset = checkPreset({ model: model.id, params });
  if (preset.errors.length) {
    const custom = Object.values(params).some((v) => typeof v === 'string' && v.startsWith('up:'));
    ctx.toast(t(custom ? 'Fontes enviadas do computador não podem ser publicadas. Troque por uma do app ou do Google Fonts.' : 'Alguns valores deste modelo não podem ser publicados.'));
    console.warn('Comunidade:', preset.errors);
    return;
  }
  const saved = savedAuthor();
  const input = (props) => h('input', { type: 'text', required: true, ...props });
  const select = (opts) => h('select', {}, opts.map((o) => h('option', { value: o.value }, t(o.label))));
  const f = {
    name: input({ maxlength: 40, placeholder: t('Ex.: Gato dorminhoco') }),
    description: input({ maxlength: 160, placeholder: t('Para que serve e o que tem de especial') }),
    category: select(CATEGORIES),
    tags: input({ maxlength: 120, required: false, placeholder: t('gato, pet, presente') }),
    author: input({ maxlength: 40, value: saved.name || '' }),
    url: h('input', { type: 'url', maxlength: 200, value: saved.url || '', placeholder: 'https://' }),
    license: select(LICENSES),
  };
  if (model.category) f.category.value = model.category;
  const field = (label, el, hint) => h('label', { class: 'modal-field' }, h('span', {}, t(label)), el, hint ? h('small', { class: 'muted' }, t(hint)) : null);
  const problem = h('p', { class: 'com-error', role: 'alert', hidden: true });
  const say = (s) => { problem.textContent = s; problem.hidden = !s; };
  const form = h('form', { class: 'com-form' },
    h('p', { class: 'muted' }, t('Seu modelo atual será enviado para análise. Se for aprovado, aparece aqui para todo mundo, com o seu nome. A resposta sai em até 7 dias.')),
    field('Nome do modelo', f.name), field('Descrição', f.description), field('Categoria', f.category),
    field('Etiquetas (opcional)', f.tags, 'Separe com vírgulas.'),
    field('Seu nome ou apelido', f.author, 'Fica público. Não use e-mail nem telefone.'),
    field('Seu link (opcional)', f.url, 'Sua página, loja ou rede social. Vazio: seu perfil do GitHub.'),
    field('Licença', f.license), problem,
    h('p', { class: 'muted' }, t('O texto que está no modelo ("{text}") também fica público: não deixe telefone nem dados pessoais nele.', { text: String(params.text ?? '').split('\n')[0] })),
    h('p', { class: 'muted' }, t('O próximo passo abre o GitHub, onde você confere e confirma. É preciso ter uma conta gratuita lá.')));
  form.addEventListener('submit', (e) => { e.preventDefault(); if (send()) m.close(); });

  function send() {
    say('');
    if (!form.reportValidity()) return false;
    const lang = getLang();
    const { info, errors } = checkInfo({
      name: { [lang]: f.name.value }, description: { [lang]: f.description.value }, category: f.category.value,
      tags: f.tags.value.split(/[,，、]/), // vírgulas do chinês e do japonês também
      author: { name: f.author.value, url: f.url.value.trim() }, license: f.license.value,
    });
    if (errors.length) { say(t('Confira os campos: {list}.', { list: new Intl.ListFormat(locale()).format(errors.map((x) => t(x))) })); return false; }
    try { localStorage.setItem(AUTHOR_KEY, JSON.stringify(info.author)); } catch { /* sem armazenamento */ }
    const data = JSON.stringify({ schema: SCHEMA, type: 'preset', ...info, preset: { model: model.id, params: preset.params } });
    const q = { template: 'novo-modelo.yml', title: `[Modelo] ${inLang(info.name)}`, link, dados: data };
    const make = (o) => `${REPO}/issues/new?${new URLSearchParams(o)}`;
    let url = make(q);
    if (url.length > MAX_URL) {
      // não coube no endereço: a pessoa cola os dados no formulário
      url = make({ template: q.template, title: q.title });
      navigator.clipboard?.writeText(data).then(() => ctx.toast(t('Dados copiados: cole no campo "Dados do modelo" do formulário.')), () => {});
    }
    window.open(url, '_blank', 'noopener');
    return true;
  }
  const m = modal(t('Enviar meu modelo'), form, [{ label: t('Cancelar') }, { label: t('Continuar no GitHub'), primary: true, action: send }]);
  f.name.focus();
}
