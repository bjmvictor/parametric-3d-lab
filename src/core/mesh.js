// Geometria 3D: extrusões e booleanas com manifold-3d (WASM), que garante malhas
// fechadas (manifold) para impressão. Regiões 2D vêm do Clipper (geom2d.js).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import ClipperLib from 'clipper-lib';
import { SCALE } from './geom2d.js';

const { Clipper, PolyTree, PolyType, ClipType, PolyFillType } = ClipperLib;
const MIN_AREA = 0.0005 * SCALE * SCALE; // 0,0005 mm²

/* ---------- carregamento do manifold ---------- */
let modPromise;
export function getManifold() {
  if (!modPromise) {
    modPromise = (async () => {
      const Module = (await import('manifold-3d')).default;
      const opts = {};
      if (typeof window !== 'undefined') {
        const wasmUrl = (await import('manifold-3d/manifold.wasm?url')).default;
        opts.locateFile = () => wasmUrl;
      }
      const wasm = await Module(opts);
      wasm.setup();
      return watch(wasm);
    })();
  }
  return modPromise;
}

/* ---------- memória ---------- */
// O WASM não tem coletor de lixo: cada sólido intermediário ocupa memória até o delete(). Dentro de `scoped`, tudo que é
// criado fica anotado e é liberado no fim; sem isso, umas 80 gerações de uma peça grande esgotam a memória.
let depth = 0;
const born = new Set();

/** Anota os sólidos e seções criados por construtores, funções e métodos do manifold. */
function watch(wasm) {
  const kinds = ['Manifold', 'CrossSection'].map((k) => wasm[k]);
  const note = (r) => {
    if (depth) for (const x of Array.isArray(r) ? r : [r]) if (kinds.some((K) => x instanceof K)) born.add(x);
    return r;
  };
  const wrap = (o, skip) => {
    for (const k of Object.getOwnPropertyNames(o)) {
      const d = Object.getOwnPropertyDescriptor(o, k);
      if (typeof d.value !== 'function' || !d.writable || skip.includes(k)) continue;
      o[k] = Object.assign(function (...a) { return note(d.value.apply(this, a)); }, d.value);
    }
  };
  for (const K of kinds) {
    wrap(K, ['prototype']);
    // os métodos podem estar num protótipo acima de K.prototype (é o caso do Manifold)
    let proto = K.prototype;
    while (!Object.hasOwn(proto, 'delete') && proto !== Object.prototype) {
      wrap(proto, ['constructor']);
      proto = Object.getPrototypeOf(proto);
    }
  }
  for (const [i, k] of ['Manifold', 'CrossSection'].entries()) wasm[k] = new Proxy(kinds[i], { construct: (K, a) => note(Reflect.construct(K, a)) });
  return wasm;
}

/** Roda `fn` e libera todos os sólidos criados nela. Só geometrias e regiões podem sair daqui (veja `persist`). */
export async function scoped(fn) {
  depth++;
  try { return await fn(); } finally {
    // com outra geração em andamento, espera ela também terminar
    if (!--depth) { for (const m of born) if (!m.isDeleted()) m.delete(); born.clear(); }
  }
}

/** Sólido guardado entre uma geração e outra: quem guarda libera. */
export const persist = (m) => { born.delete(m); return m; };

/* ---------- 2D → 3D ---------- */
/** Região → polígonos [[x,y],...] (externos anti-horários, furos horários). */
export function regionToPolygons(region) {
  const c = new Clipper();
  c.AddPaths(region, PolyType.ptSubject, true);
  const out = [];
  c.Execute(ClipType.ctUnion, out, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  return out
    .filter((p) => Math.abs(Clipper.Area(p)) >= MIN_AREA)
    .map((p) => p.map((v) => [v.X / SCALE, v.Y / SCALE]));
}

/** Extruda uma região entre z0 e z1 como Manifold (ou null se vazia). */
export function extrude(M, region, z0, z1) {
  if (!region?.length || z1 - z0 <= 1e-4) return null;
  const polys = regionToPolygons(region);
  if (!polys.length) return null;
  const cs = new M.CrossSection(polys, 'Positive');
  const m = M.Manifold.extrude(cs, z1 - z0).translate([0, 0, z0]);
  cs.delete();
  return m.isEmpty() ? null : m;
}

/** Manifold → BufferGeometry não indexada (só posição). */
/**
 * Topologia original do manifold (vértices + índices) de cada geometria gerada por toGeometry.
 * A exportação usa essa malha em vez de juntar vértices por posição: onde duas partes de uma peça só se
 * tocam num ponto, o manifold mantém vértices separados (malha válida), e juntá-los criaria uma aresta
 * com 4 faces.
 */
const topology = new WeakMap();

export function toGeometry(manifold) {
  if (!manifold || manifold.isEmpty()) return null;
  const { vertProperties: vp, triVerts: tv, numProp } = manifold.getMesh();
  const pos = new Float32Array(tv.length * 3);
  for (let i = 0; i < tv.length; i++) {
    const v = tv[i] * numProp;
    pos[i * 3] = vp[v]; pos[i * 3 + 1] = vp[v + 1]; pos[i * 3 + 2] = vp[v + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const nv = vp.length / numProp;
  const verts = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) verts[i * 3 + k] = vp[i * numProp + k];
  topology.set(g, { verts, tris: new Uint32Array(tv) });
  return g;
}

/** União de camadas [{region, z0, z1}] → Manifold. */
export async function layeredManifold(layers) {
  const M = await getManifold();
  const parts = layers.map((l) => extrude(M, l.region, l.z0, l.z1)).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : M.Manifold.union(parts);
}

/** União de camadas [{region, z0, z1}] → BufferGeometry fechada. */
export async function layered(layers) {
  return toGeometry(await layeredManifold(layers));
}

/* ---------- utilidades ---------- */
export function clean(g) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position') out.deleteAttribute(k);
  out.clearGroups();
  return out;
}

export function merge(geoms) {
  const list = geoms.filter(Boolean).map(clean);
  if (!list.length) return null;
  return list.length === 1 ? list[0] : mergeGeometries(list, false);
}

/** Geometria indexada: a malha do manifold quando existe, senão juntando vértices por posição. */
export function indexed(g) {
  const t = topology.get(g);
  if (t) {
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(t.verts, 3));
    out.setIndex(new THREE.BufferAttribute(t.tris, 1));
    return out;
  }
  return mergeVertices(clean(g.clone()), 1e-4);
}

/** Cópia deslocada em X/Y, preservando a topologia do manifold usada na exportação. */
export function translated(g, dx, dy) {
  const move = (a) => {
    const out = new Float32Array(a);
    for (let i = 0; i < out.length; i += 3) { out[i] += dx; out[i + 1] += dy; }
    return out;
  };
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(move(g.attributes.position.array), 3));
  if (g.index) out.setIndex(g.index.clone());
  const t = topology.get(g);
  if (t) topology.set(out, { verts: move(t.verts), tris: t.tris });
  return out;
}
