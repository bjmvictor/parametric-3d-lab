// Doações: botão do topo, com Pix (QR Code / copia e cola) e links para páginas de apoio.
import qrcode from 'qrcode-generator';
import { pixCode } from './core/pix.js';
import { h, modal } from './ui.js';
import { icon } from './icons.js';
import { t, locale } from './i18n.js';

/**
 * CONFIGURAÇÃO. O botão só aparece quando houver uma chave Pix ou um link.
 * Este arquivo é público: use uma chave Pix ALEATÓRIA (criada no app do banco), nunca CPF, telefone ou e-mail.
 * O nome do titular aparece para quem paga, como em qualquer Pix.
 */
export const DONATE = {
  pix: {
    key: 'b059397a-e0b0-44b8-974c-1fc9d8172a6e',
    name: 'Benjamin Victor V Silva', // vai no código: até 25 letras (o nome completo não cabe)
    fullName: 'Benjamin Victor Vieira da Silva', // mostrado na janela, para quem paga conferir
    city: 'Palmares', // até 15 letras
  },
  links: [{ name: 'Buy Me a Coffee', url: 'https://buymeacoffee.com/bjmvictor' }],
};

const AMOUNTS = [5, 10, 25, 50, 0]; // reais; 0 = quem paga escolhe
const hasPix = () => !!(DONATE.pix.key && DONATE.pix.name && DONATE.pix.city);
const links = () => DONATE.links.filter((l) => l.url.startsWith('https://'));
export const canDonate = () => hasPix() || links().length > 0;

function qrImage(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return h('img', { src: qr.createDataURL(6, 24), alt: t('QR Code do Pix'), class: 'donate-qr' });
}

function pixSection() {
  let amount = 10, code = '';
  const qr = h('div', {});
  const field = h('input', { type: 'text', readonly: true, 'aria-label': t('Pix copia e cola') });
  const label = h('span', {}, t('Copiar código'));
  const copy = h('button', { type: 'button', class: 'primary' }, icon('copy', { size: 15 }), label);
  const chips = h('div', { class: 'chips' });
  const money = (v) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
  const update = () => {
    code = pixCode({ ...DONATE.pix, amount });
    field.value = code;
    qr.replaceChildren(qrImage(code));
    label.textContent = t('Copiar código');
    [...chips.children].forEach((b, i) => { b.classList.toggle('on', AMOUNTS[i] === amount); b.setAttribute('aria-pressed', String(AMOUNTS[i] === amount)); });
  };
  for (const v of AMOUNTS) {
    const b = h('button', { type: 'button' }, v ? money(v) : t('Outro valor'));
    b.addEventListener('click', () => { amount = v; update(); });
    chips.append(b);
  }
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); label.textContent = t('Copiado!'); } catch { field.select(); }
  });
  update();
  return h('section', { class: 'donate-pix' }, h('h3', {}, 'Pix'), chips, qr,
    h('p', { class: 'muted' }, t('Aponte a câmera do app do seu banco para o QR Code ou use o Pix copia e cola.')),
    h('div', { class: 'donate-copy' }, field, copy),
    h('p', { class: 'muted' }, t('Antes de confirmar, confira se o recebedor é {name}.', { name: DONATE.pix.fullName || DONATE.pix.name })));
}

export function donateDialog() {
  const pages = links();
  const m = modal(t('Me pague um café'), h('div', { class: 'donate' },
    h('p', {}, t('O Parametric 3D Lab é gratuito e de código aberto. Se ele foi útil, uma doação de qualquer valor ajuda a manter o projeto.')),
    hasPix() ? pixSection() : null,
    pages.length ? h('div', { class: 'donate-links' }, pages.map((l) =>
      h('a', { class: 'ghost', href: l.url, target: '_blank', rel: 'noopener noreferrer' }, icon('coffee', { size: 16 }), l.name))) : null,
    h('p', { class: 'muted' }, t('O pagamento acontece no seu banco ou na página de apoio. Este site não recebe nem guarda dados de pagamento.'))));
  m.el.classList.add('donate-modal');
}
