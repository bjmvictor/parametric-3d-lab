// Desfazer e refazer: guarda uma cópia dos valores a cada mudança (textos e imagens são compartilhados, não copiados).
const GAP = 1000; // ms: mudanças seguidas no mesmo campo, dentro desse tempo, contam como uma só

const plain = (v) => v && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));
/** Cópia de listas e objetos simples. */
export const copy = (v) => (Array.isArray(v) ? v.map(copy) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
/** Igualdade por conteúdo. */
export function equal(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if (!plain(a) || !plain(b)) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => x in b && equal(a[x], b[x]));
}

export class History {
  /** @param same (a, b): os dois estados mostram a mesma coisa? */
  constructor(same = equal, limit = 100) { this.same = same; this.limit = limit; this.reset(null); }

  reset(state) { this.past = []; this.future = []; this.now = state; this.key = null; }

  /**
   * Registra o estado depois de uma mudança.
   * @param key identifica um ajuste contínuo (arrastar, digitar): enquanto ele se repete, é um passo só
   * @param held o ajuste ainda está em curso (botão do mouse apertado)
   */
  record(state, key = null, held = false, time = Date.now()) {
    if (this.same(state, this.now)) { this.now = state; return; } // só mudou a seleção
    const merge = key !== null && key === this.key && this.past.length && (held || time - this.time < GAP);
    if (!merge) this.past.push(this.now);
    if (this.past.length > this.limit) this.past.shift();
    this.now = state;
    this.future = [];
    this.key = key;
    this.time = time;
    if (merge && this.same(this.past.at(-1), state)) { this.now = this.past.pop(); this.key = null; } // voltou ao ponto de partida
  }

  /** @returns o estado a restaurar, ou null */
  undo() { return this.move(this.past, this.future); }
  redo() { return this.move(this.future, this.past); }
  move(from, to) {
    if (!from.length) return null;
    to.push(this.now);
    this.key = null;
    return (this.now = from.pop());
  }
}
