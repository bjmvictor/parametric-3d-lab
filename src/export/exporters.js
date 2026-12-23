// Exportação: STL binário, 3MF (uma peça por cor, montadas como um único objeto) e OBJ.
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

/**
 * Metadata/model_settings.config (formato do Bambu Studio / OrcaSlicer): diz em qual filamento
 * cada peça é impressa. É lido mesmo quando o fatiador importa só a geometria.
 */
function modelSettings(asmId, title, list, slots) {
  const parts = list.map((p, i) =>
    `    <part id="${i + 2}" subtype="normal_part">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="extruder" value="${slots[i]}"/>\n    </part>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="${asmId}">
    <metadata key="name" value="${esc(title)}"/>
    <metadata key="extruder" value="1"/>
${parts}
  </object>
</config>
`;
}

/** model_settings.config com um objeto por peça (peças soltas na mesa). */
function separateSettings(list, slots) {
  const objs = list.map((p, i) => `  <object id="${i + 2}">
    <metadata key="name" value="${esc(p.name)}"/>
    <metadata key="extruder" value="${slots[i]}"/>
    <part id="${i + 2}" subtype="normal_part">
      <metadata key="name" value="${esc(p.name)}"/>
      <metadata key="extruder" value="${slots[i]}"/>
    </part>
  </object>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${objs}\n</config>\n`;
}

function meshXML(p) {
  const g = indexed(p.geometry);
  const pos = g.attributes.position.array;
  const idx = g.index.array;
  const v = [];
  for (let k = 0; k < pos.length; k += 3) v.push(`<vertex x="${f(pos[k])}" y="${f(pos[k + 1])}" z="${f(pos[k + 2])}"/>`);
  const t = [];
  for (let k = 0; k < idx.length; k += 3) {
    if (idx[k] === idx[k + 1] || idx[k + 1] === idx[k + 2] || idx[k] === idx[k + 2]) continue;
    t.push(`<triangle v1="${idx[k]}" v2="${idx[k + 1]}" v3="${idx[k + 2]}"/>`);
  }
  return `<mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh>`;
}

/**
 * 3MF com uma peça por cor.
 * Padrão: as peças montadas como um único objeto (impressão multicor).
 * separate: cada peça é um objeto solto na mesa (impressão em peças para encaixar depois).
 */
export function to3MF(parts, title = 'Modelo', { separate = false } = {}) {
  const list = valid(parts);
  const { slots } = filamentSlots(list);
  let objects = '';
  let comps = '';
  let items = '';
  const mats = list.map((p) => `<base name="${esc(p.name)}" displaycolor="${p.color.toUpperCase()}FF"/>`).join('');
  list.forEach((p, i) => {
    const id = i + 2;
    objects += `<object id="${id}" name="${esc(p.name)}" type="model" pid="1" pindex="${i}">${meshXML(p)}</object>`;
    comps += `<component objectid="${id}"/>`;
    items += `<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 128 128 0"/>`;
  });
  const asmId = list.length + 2;
  const resources = separate
    ? `<resources><basematerials id="1">${mats}</basematerials>${objects}</resources>\n<build>${items}</build>`
    : `<resources><basematerials id="1">${mats}</basematerials>${objects}<object id="${asmId}" name="${esc(title)}" type="model"><components>${comps}</components></object></resources>
<build><item objectid="${asmId}" transform="1 0 0 0 1 0 0 0 1 128 128 0"/></build>`;
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${esc(title)}</metadata>
<metadata name="Application">Parametric 3D Lab</metadata>
${resources}
</model>`;
  const files = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    '3D/3dmodel.model': strToU8(model),
    'Metadata/model_settings.config': strToU8(separate ? separateSettings(list, slots) : modelSettings(asmId, title, list, slots)),
  };
  return new Blob([zipSync(files, { level: 6 })], { type: 'model/3mf' });
}

/** ZIP com um STL por peça. */
export async function toSTLZip(parts, title = 'modelo') {
  const files = {};
  const used = new Set();
  for (const p of valid(parts)) {
    let n = `${title}_${p.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_');
    while (used.has(n)) n += '_';
    used.add(n);
    files[`${n}.stl`] = new Uint8Array(await toSTL([p]).arrayBuffer());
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
