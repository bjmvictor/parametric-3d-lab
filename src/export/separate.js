// Peças separadas para encaixe: cada cor vira uma peça própria, a de baixo ganha um bolsão com folga
// e a de cima ganha um "pino" com o mesmo contorno, que entra no bolsão. Depois é só imprimir cada
// peça na sua cor e encaixar (com uma gota de cola, se precisar).
import { getManifold, toGeometry, indexed } from '../core/mesh.js';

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

/**
 * @param parts [{name, color, geometry}] na ordem do modelo (a primeira costuma ser a base)
 * @param o {clearance: folga lateral (mm), depth: profundidade do pino (mm), floor: fundo mínimo (mm),
 *           flip: vira as peças de cima (face visível na mesa), layout: espalha as peças na mesa}
 * @returns {Promise<[{name, color, colorKey, geometry}]>}
 */
export async function separateParts(parts, { clearance = 0.15, depth = 1, floor = 0.6, flip = true, layout = true } = {}) {
  const M = await getManifold();
  const list = parts.filter((p) => p.geometry && p.geometry.attributes.position.count > 0)
    .map((p, i) => {
      const m = toManifold(M, p.geometry);
      const bb = m.boundingBox();
      return { p, i, m, zb: bb.min[2], zt: bb.max[2] };
    });
  // de baixo para cima: cada peça abre o bolsão nas peças que já estão abaixo dela
  const order = [...list].sort((a, b) => a.zb - b.zb || a.i - b.i);
  const done = [];
  for (const it of order) {
    if (done.length) {
      const foot = it.m.project();
      const d = Math.max(0, Math.min(depth, it.zb - floor));
      const grown = foot.offset(clearance, 'Round', 2, 48).simplify(0.002);
      const z0 = it.zb - d;
      const pocket = M.Manifold.extrude(grown, it.zt - z0).translate([0, 0, z0]);
      for (const lower of done) {
        const cut = lower.m.subtract(pocket);
        lower.m.delete();
        lower.m = cut;
      }
      pocket.delete();
      grown.delete();
      if (d > 0.05) {
        // pino: o mesmo contorno da peça, descendo até o fundo do bolsão
        const plug = M.Manifold.extrude(foot, d + 0.02).translate([0, 0, z0]);
        const joined = it.m.add(plug);
        it.m.delete();
        plug.delete();
        it.m = joined;
      }
      foot.delete();
    }
    done.push(it);
  }

  // cada peça apoiada na mesa; as de cima viradas, com a face visível para baixo (acabamento liso)
  const out = list.map((it, k) => {
    let m = it.m;
    if (flip && k > 0) m = m.rotate([180, 0, 0]);
    const bb = m.boundingBox();
    m = m.translate([0, 0, -bb.min[2]]);
    return { m, name: it.p.name, color: it.p.color, colorKey: it.p.colorKey };
  });

  if (layout) {
    // empilha as peças no eixo Y, centralizadas em X, com 6 mm entre elas
    let y = 0;
    for (const o of out) {
      const bb = o.m.boundingBox();
      const cx = (bb.min[0] + bb.max[0]) / 2;
      o.m = o.m.translate([-cx, y - bb.max[1], 0]);
      y -= bb.max[1] - bb.min[1] + 6;
    }
    // centraliza o conjunto na origem (centro da mesa no 3MF)
    const mid = (y + 6) / 2;
    for (const o of out) o.m = o.m.translate([0, -mid, 0]);
  }
  return out.map(({ m, ...rest }) => {
    // remove lascas mínimas deixadas pelas subtrações (evita vértices quase coincidentes no 3MF/STL)
    const clean = m.simplify(0.002);
    m.delete();
    m = clean;
    const geometry = toGeometry(m);
    m.delete();
    return { ...rest, geometry };
  });
}
