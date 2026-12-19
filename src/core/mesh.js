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
      return wasm;
    })();
  }
  return modPromise;
}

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

export function indexed(g) {
  return mergeVertices(clean(g.clone()), 1e-4);
}
