// Peças separadas para encaixe: cada cor escolhida vira uma peça própria. A de baixo ganha um rebaixo com
// folga e a de cima ganha um encaixe com o mesmo contorno, que entra no rebaixo. Cores que ficam juntas
// formam uma peça só (multicor). Depois é só imprimir cada peça e encaixar (com uma gota de cola, se precisar).
import { getManifold, toGeometry, indexed, scoped } from '../core/mesh.js';

function toManifold(M, geometry) {
  const g = indexed(geometry);
  const mesh = new M.Mesh({
    numProp: 3,
    vertProperties: new Float32Array(g.attributes.position.array),
    triVerts: new Uint32Array(g.index.array),
  });
  mesh.merge();
  return new M.Manifold(mesh);
}

/** Volume comum a duas peças (mm³). */
function common(a, b) {
  const x = a.intersect(b);
  const v = x.volume();
  x.delete();
  return v;
}

/** As duas peças se encostam em pelo menos ~1 mm² (por cima, por baixo ou de lado)? */
function touching(a, b) {
  const e = 0.02;
  return [[0, 0, -e], [0, 0, e], [e, 0, 0], [-e, 0, 0], [0, e, 0], [0, -e, 0]].some((d) => {
    const moved = b.translate(d);
    const v = common(a, moved);
    moved.delete();
    return v > e;
  });
}

/**
 * Número da peça de cada item. As cores de `keep` ficam juntas, mas só as que se encostam:
 * partes soltas no ar não formam uma peça que dê para imprimir.
 */
function assignPieces(list, keep) {
  list.forEach((it, i) => { it.piece = i; });
  const kept = list.filter((it) => keep.includes(it.of));
  for (const [i, a] of kept.entries()) {
    for (const b of kept.slice(i + 1)) {
      if (a.piece === b.piece || !touching(a.m, b.m)) continue;
      const to = Math.min(a.piece, b.piece), from = Math.max(a.piece, b.piece);
      for (const it of kept) if (it.piece === from) it.piece = to;
    }
  }
}

/**
 * @param parts [{name, color, geometry}] na ordem do modelo (a primeira costuma ser a base)
 * @param o {clearance: folga lateral (mm), depth: profundidade do encaixe (mm), floor: fundo mínimo (mm),
 *           flip: vira as peças de cima (face visível na mesa), layout: espalha as peças na mesa,
 *           keep: nomes das partes que ficam juntas numa peça só (padrão: nenhuma, uma peça por cor)}
 * @returns {Promise<[{name, color, colorKey, geometry, piece}]>} itens com o mesmo `piece` são uma peça só
 */
export const separateParts = (parts, options) => scoped(() => separate(parts, options));

async function separate(parts, { clearance = 0.15, depth = 1, floor = 0.6, flip = true, layout = true, keep = [] } = {}) {
  const M = await getManifold();
  // uma parte com trechos em alturas diferentes (`split`) vira uma peça por trecho
  const list = parts.flatMap((p) => (p.split ? p.split.map((s) => ({ p: { ...p, ...s }, of: p.name })) : [{ p, of: p.name }]))
    .filter(({ p }) => p.geometry && p.geometry.attributes.position.count > 0)
    .map(({ p, of }, i) => {
      const m = toManifold(M, p.geometry);
      const bb = m.boundingBox();
      return { p, of, i, m, zb: bb.min[2], zt: bb.max[2] };
    });
  assignPieces(list, keep);
  // de baixo para cima: cada parte abre o rebaixo nas outras peças que já estão abaixo dela
  const order = [...list].sort((a, b) => a.zb - b.zb || a.i - b.i);
  const done = [];
  for (const it of order) {
    const own = done.filter((x) => x.piece === it.piece);
    const others = done.filter((x) => x.piece !== it.piece);
    if (others.length) {
      const foot = it.m.project();
      const d = Math.max(0, Math.min(depth, it.zb - floor));
      const grown = foot.offset(clearance, 'Round', 2, 48).simplify(0.002);
      const z0 = it.zb - d;
      let plug = null;
      if (d > 0.05) {
        // encaixe: o mesmo contorno da parte, descendo até o fundo do rebaixo
        plug = M.Manifold.extrude(foot, d + 0.02).translate([0, 0, z0]);
        if (own.length) {
          // já apoiada na própria peça: só desce onde passa por cima de outra
          if (others.some((x) => common(plug, x.m) > 0.02)) {
            for (const x of own) {
              const rest = plug.subtract(x.m);
              plug.delete();
              plug = rest;
            }
          } else {
            plug.delete();
            plug = null;
          }
        }
      }
      // sem encaixe, o rebaixo começa na própria parte (só a folga lateral)
      const from = plug ? z0 : it.zb;
      const pocket = M.Manifold.extrude(grown, it.zt - from).translate([0, 0, from]);
      for (const lower of others) {
        const cut = lower.m.subtract(pocket);
        lower.m.delete();
        lower.m = cut;
      }
      pocket.delete();
      grown.delete();
      if (plug) {
        const joined = it.m.add(plug);
        it.m.delete();
        plug.delete();
        it.m = joined;
      }
      foot.delete();
    }
    done.push(it);
  }

  // cada peça apoiada na mesa. As de cima vão viradas, com a face visível para baixo (acabamento liso);
  // peças com mais de uma cor não viram, porque o relevo ficaria embaixo
  const pieces = [...new Set(list.map((it) => it.piece))].map((id) => list.filter((it) => it.piece === id));
  const box = (piece) => {
    const bs = piece.map((it) => it.m.boundingBox());
    return {
      min: [0, 1, 2].map((k) => Math.min(...bs.map((b) => b.min[k]))),
      max: [0, 1, 2].map((k) => Math.max(...bs.map((b) => b.max[k]))),
    };
  };
  const move = (piece, v) => { for (const it of piece) it.m = it.m.translate(v); };
  pieces.forEach((piece, k) => {
    if (flip && k > 0 && piece.length === 1) piece[0].m = piece[0].m.rotate([180, 0, 0]);
    move(piece, [0, 0, -box(piece).min[2]]);
  });

  if (layout) {
    // empilha as peças no eixo Y, centralizadas em X, com 6 mm entre elas
    let y = 0;
    for (const piece of pieces) {
      const bb = box(piece);
      move(piece, [-(bb.min[0] + bb.max[0]) / 2, y - bb.max[1], 0]);
      y -= bb.max[1] - bb.min[1] + 6;
    }
    // centraliza o conjunto na origem (centro da mesa no 3MF)
    move(list, [0, -(y + 6) / 2, 0]);
  }
  return pieces.flatMap((piece, k) => piece.map(({ p, m }) => {
    // remove lascas mínimas deixadas pelas subtrações (evita vértices quase coincidentes no 3MF/STL)
    const clean = m.simplify(0.002);
    m.delete();
    const geometry = toGeometry(clean);
    clean.delete();
    return { name: p.name, color: p.color, colorKey: p.colorKey, geometry, piece: k };
  }));
}
