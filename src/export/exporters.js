// Exportação: STL binário, 3MF (uma peça por cor, montadas como um único objeto, cada uma no seu filamento) e OBJ.
import { zipSync, strToU8 } from 'fflate';
import { indexed } from '../core/mesh.js';

const valid = (parts) => parts.filter((p) => p.geometry && p.geometry.attributes.position.count > 0);

export function toSTL(parts) {
  const list = valid(parts);
  const tris = list.reduce((n, p) => n + p.geometry.attributes.position.count / 3, 0);
  const buf = new ArrayBuffer(84 + tris * 50);
  const dv = new DataView(buf);
  const header = 'Parametric 3D Lab STL';
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, tris, true);
  let o = 84;
  for (const { geometry } of list) {
    const a = geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 9) {
      const ux = a[i + 3] - a[i], uy = a[i + 4] - a[i + 1], uz = a[i + 5] - a[i + 2];
      const vx = a[i + 6] - a[i], vy = a[i + 7] - a[i + 1], vz = a[i + 8] - a[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
      o += 12;
      for (let k = 0; k < 9; k++, o += 4) dv.setFloat32(o, a[i + k], true);
      o += 2;
    }
  }
  return new Blob([buf], { type: 'model/stl' });
}

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const f = (n) => +n.toFixed(4);

/**
 * Posições de filamento por cor: a 1ª cor distinta é o filamento 1, a próxima o 2...
 * Peças da mesma cor compartilham o filamento.
 */
export function filamentSlots(parts) {
  const order = [];
  const slots = valid(parts).map((p) => {
    const c = p.color.toLowerCase();
    if (!order.includes(c)) order.push(c);
    return order.indexOf(c) + 1;
  });
  return { slots, colors: order };
}

/** Malha indexada de uma peça, sem triângulos degenerados. */
function meshData(p) {
  const g = indexed(p.geometry);
  const pos = g.attributes.position.array, idx = g.index.array;
  const tris = [];
  for (let k = 0; k < idx.length; k += 3) {
    if (idx[k] === idx[k + 1] || idx[k + 1] === idx[k + 2] || idx[k] === idx[k + 2]) continue;
    tris.push(idx[k], idx[k + 1], idx[k + 2]);
  }
  return { pos, tris };
}

/**
 * Junta várias peças numa única malha (formato do PrusaSlicer: cada peça é uma faixa de triângulos).
 * Cada triângulo leva a cor da peça (pid/p1, padrão do 3MF), lida por visualizadores genéricos.
 * @returns {{xml, ranges: {first, last}[]}}
 */
function combinedMesh(list, matIndex) {
  const v = [], t = [], ranges = [];
  let vOff = 0, tOff = 0;
  list.forEach((p, i) => {
    const { pos, tris } = meshData(p);
    for (let k = 0; k < pos.length; k += 3) v.push(`<vertex x="${f(pos[k])}" y="${f(pos[k + 1])}" z="${f(pos[k + 2])}"/>`);
    for (let k = 0; k < tris.length; k += 3)
      t.push(`<triangle v1="${tris[k] + vOff}" v2="${tris[k + 1] + vOff}" v3="${tris[k + 2] + vOff}" pid="1" p1="${matIndex[i]}"/>`);
    const n = tris.length / 3;
    ranges.push({ first: tOff, last: tOff + n - 1 });
    vOff += pos.length / 3;
    tOff += n;
  });
  return { xml: `<mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh>`, ranges };
}

/**
 * Metadata/Slic3r_PE_model.config (PrusaSlicer, Anycubic Slicer, Bambu Studio, OrcaSlicer, Anycubic Slicer Next):
 * cada objeto com suas peças (faixas de triângulos) e o filamento (extruder) de cada uma.
 */
function prusaConfig(objects) {
  const md = (type, key, value) => `   <metadata type="${type}" key="${key}" value="${esc(value)}"/>`;
  const body = objects.map((o) => [
    ` <object id="${o.id}" instances_count="1">`,
    md('object', 'name', o.name).replace(/^   /, '  '),
    ...(o.extruder ? [md('object', 'extruder', o.extruder).replace(/^   /, '  ')] : []),
    ...o.volumes.map((vol) => [
      `  <volume firstid="${vol.first}" lastid="${vol.last}">`,
      md('volume', 'name', vol.name),
      md('volume', 'volume_type', 'ModelPart'),
      md('volume', 'extruder', vol.extruder),
      '  </volume>',
    ].join('\n')),
    ' </object>',
  ].join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${body}\n</config>\n`;
}

/**
 * Metadata/model_settings.config (Bambu Studio, OrcaSlicer, Anycubic Slicer Next): o filamento de cada peça.
 * `objects`: [{ id, name, parts: [{ id, name, extruder }] }]
 */
function bambuConfig(objects) {
  const body = objects.map((o) => [
    `  <object id="${o.id}">`,
    `    <metadata key="name" value="${esc(o.name)}"/>`,
    `    <metadata key="extruder" value="${o.parts[0].extruder}"/>`,
    ...o.parts.map((pt) => `    <part id="${pt.id}" subtype="normal_part">\n      <metadata key="name" value="${esc(pt.name)}"/>\n      <metadata key="extruder" value="${pt.extruder}"/>\n    </part>`),
    '  </object>',
  ].join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${body}\n</config>\n`;
}

/**
 * 3MF com uma peça por cor, cada uma já no seu filamento.
 * Padrão: um único objeto com as peças montadas (impressão multicor).
 * separate: cada peça é um objeto solto na mesa (impressão em peças para encaixar depois).
 * Peças com o mesmo `object` (vários objetos na mesa) formam um objeto próprio, chamado `objectName`.
 *
 * Compatibilidade: cada peça é um objeto-malha, agrupado por um objeto de componentes. O filamento vai em
 * dois arquivos: model_settings.config (Bambu Studio / OrcaSlicer / Anycubic Slicer Next, que lê as
 * peças pelos componentes) e Slic3r_PE_model.config (PrusaSlicer / Anycubic Slicer, um objeto por malha).
 * Cada triângulo leva a cor do material (pid/p1, padrão do 3MF) para visualizadores genéricos.
 * Não há project_settings.config: os fatiadores da linha Bambu/Orca o carregam como a configuração inteira
 * do projeto, e um arquivo só com as cores zera o resto (ex.: Anycubic Slicer Next passa a exigir
 * "G92 E0" no G-code de camada e não fatia). As cores dos filamentos ficam com o perfil do usuário.
 */
export function to3MF(parts, title = 'Modelo', { separate = false } = {}) {
  const list = valid(parts);
  const { slots, colors } = filamentSlots(list);
  // um material por filamento: peças da mesma cor compartilham o material
  const mats = colors.map((c, i) => `<base name="${esc(t3mfName(list, slots, i + 1))}" displaycolor="${c.toUpperCase()}FF"/>`).join('');
  const meshes = list.map((p, i) => combinedMesh([p], [slots[i] - 1]));
  let objects = '';
  list.forEach((p, i) => {
    objects += `<object id="${i + 2}" name="${esc(p.name)}" type="model" pid="1" pindex="${slots[i] - 1}">${meshes[i].xml}</object>`;
  });
  const groups = objectGroups(list, separate);
  let items = '';
  const bambu = [];
  // PrusaSlicer / Anycubic Slicer leem cada objeto-malha como um objeto e oferecem juntá-los numa peça multicor
  const prusa = list.map((p, i) => ({
    id: i + 2, name: p.name, extruder: slots[i], volumes: [{ ...meshes[i].ranges[0], name: p.name, extruder: slots[i] }],
  }));
  groups.forEach((g, k) => {
    const id = list.length + 2 + k;
    const name = list[g[0]].objectName ?? (separate ? list[g[0]].name : title);
    objects += `<object id="${id}" name="${esc(name)}" type="model"><components>${g.map((i) => `<component objectid="${i + 2}"/>`).join('')}</components></object>`;
    items += `<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 128 128 0"/>`;
    bambu.push({ id, name, parts: g.map((i) => ({ id: i + 2, name: list[i].name, extruder: slots[i] })) });
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06">
<metadata name="Title">${esc(title)}</metadata>
<metadata name="Application">Parametric 3D Lab</metadata>
<metadata name="slic3rpe:Version3mf">1</metadata>
<resources><basematerials id="1">${mats}</basematerials>${objects}</resources>
<build>${items}</build>
</model>`;
  const files = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    '3D/3dmodel.model': strToU8(model),
    'Metadata/model_settings.config': strToU8(bambuConfig(bambu)),
    'Metadata/Slic3r_PE_model.config': strToU8(prusaConfig(prusa)),
  };
  return new Blob([zipSync(files, { level: 6 })], { type: 'model/3mf' });
}

/** Nome do material de um filamento: as peças que usam aquela cor. */
function t3mfName(list, slots, slot) {
  return list.filter((p, i) => slots[i] === slot).map((p) => p.name).join(' + ');
}

/** Índices das peças de cada objeto: por `object`; sem ele, todas juntas (ou cada uma sozinha, se `separate`). */
function objectGroups(list, separate) {
  const groups = new Map();
  list.forEach((p, i) => {
    const key = p.object ?? (separate ? `peca-${i}` : '');
    groups.set(key, [...(groups.get(key) || []), i]);
  });
  return [...groups.values()];
}

/** ZIP com um STL por peça (peças com o mesmo `object` vão juntas). */
export async function toSTLZip(parts, title = 'modelo') {
  const files = {};
  const used = new Set();
  const list = valid(parts);
  for (const g of objectGroups(list, true)) {
    const p = list[g[0]];
    let n = `${title}_${p.objectName ?? p.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_');
    while (used.has(n)) n += '_';
    used.add(n);
    files[`${n}.stl`] = new Uint8Array(await toSTL(g.map((i) => list[i])).arrayBuffer());
  }
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}

export function toOBJ(parts, title = 'Modelo') {
  const out = [`# Parametric 3D Lab - ${title}`];
  let offset = 1;
  for (const p of valid(parts)) {
    const g = indexed(p.geometry);
    const pos = g.attributes.position.array, idx = g.index.array;
    out.push(`o ${p.name.replace(/\s+/g, '_')}`);
    for (let k = 0; k < pos.length; k += 3) out.push(`v ${f(pos[k])} ${f(pos[k + 1])} ${f(pos[k + 2])}`);
    for (let k = 0; k < idx.length; k += 3) out.push(`f ${idx[k] + offset} ${idx[k + 1] + offset} ${idx[k + 2] + offset}`);
    offset += pos.length / 3;
  }
  return new Blob([out.join('\n')], { type: 'text/plain' });
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
