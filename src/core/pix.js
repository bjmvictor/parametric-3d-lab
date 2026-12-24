// Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central). Só monta o texto do QR Code:
// nenhum pagamento passa pelo app, quem paga confirma tudo no próprio banco.

const field = (id, value) => id + String(value.length).padStart(2, '0') + value;
/** Só ASCII, sem acentos, no tamanho máximo do padrão. */
const ascii = (s, max) => s.normalize('NFD').replace(/[^\x20-\x7e]/g, '').trim().slice(0, max);

/** CRC-16/CCITT-FALSE, exigido no fim do código. */
export function crc16(text) {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * @param o {key: chave Pix, name: nome do recebedor (até 25), city: cidade (até 15), amount: valor em reais (0 = quem paga escolhe)}
 */
export function pixCode({ key, name, city, amount = 0 }) {
  const body = field('00', '01')
    + field('26', field('00', 'br.gov.bcb.pix') + field('01', key.trim()))
    + field('52', '0000')
    + field('53', '986')
    + (amount > 0 ? field('54', amount.toFixed(2)) : '')
    + field('58', 'BR')
    + field('59', ascii(name, 25))
    + field('60', ascii(city, 15))
    + field('62', field('05', '***'))
    + '6304';
  return body + crc16(body);
}
