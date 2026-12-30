// Visualizador 3D (Three.js): mesa de impressão, iluminação e enquadramento automático.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const ACCENT = 0x16a36a;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Normais suaves nas superfícies curvas, mantendo as quinas: cada canto usa a média (pesada pela área) das faces vizinhas
 * cujo ângulo com a dele tem cosseno maior que `minDot` (0,82 = 35°). Só muda o sombreamento, não a malha.
 */
function smoothNormals(g, minDot) {
  const a = g.attributes.position.array, faces = a.length / 9, n = new Float32Array(faces * 3), len = new Float32Array(faces);
  const at = new Map(), out = new Float32Array(a.length), ids = new Int32Array(faces * 3), lists = [];
  for (let f = 0; f < faces; f++) {
    const o = f * 9, ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = (len[f] = Math.hypot(x, y, z));
    if (l) { n[f * 3] = x / l; n[f * 3 + 1] = y / l; n[f * 3 + 2] = z / l; }
    for (let k = 0; k < 3; k++) {
      const q = o + k * 3, key = `${Math.round(a[q] * 1e3)},${Math.round(a[q + 1] * 1e3)},${Math.round(a[q + 2] * 1e3)}`;
      let id = at.get(key);
      if (id === undefined) { at.set(key, (id = lists.length)); lists.push([]); }
      lists[id].push(f);
      ids[f * 3 + k] = id;
    }
  }
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) {
    const x = n[f * 3], y = n[f * 3 + 1], z = n[f * 3 + 2];
    let sx = 0, sy = 0, sz = 0;
    for (const e of lists[ids[f * 3 + k]]) {
      const p = n[e * 3], q = n[e * 3 + 1], r = n[e * 3 + 2];
      if (p * x + q * y + r * z > minDot) { sx += p * len[e]; sy += q * len[e]; sz += r * len[e]; }
    }
    const l = Math.hypot(sx, sy, sz) || 1, o = f * 9 + k * 3;
    out[o] = sx / l; out[o + 1] = sy / l; out[o + 2] = sz / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

export class Viewer {
  constructor(container) {
    this.container = container;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const scene = (this.scene = new THREE.Scene());
    scene.background = null;

    const camera = (this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000));
    camera.up.set(0, 0, 1);
    camera.position.set(0, -110, 110);

    this.controls = new OrbitControls(camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;

    // vista 2D: câmera ortográfica de cima (sem rotação; arrastar move, roda dá zoom)
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000);
    this.orthoH = 50;
    this.orthoControls = new OrbitControls(this.ortho, renderer.domElement);
    Object.assign(this.orthoControls, { enableRotate: false, enableDamping: true, dampingFactor: 0.12, screenSpacePanning: true, enabled: false });
    this.orthoControls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.orthoControls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.mode2d = false;
    this.onFrame = null; // chamado a cada quadro na vista 2D (desenho das cotas)

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-60, -80, 160);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb8d4ff, 1.0);
    rim.position.set(90, 120, 60);
    scene.add(rim);

    // mesa
    this.grid = new THREE.Group();
    scene.add(this.grid);
    this.setTheme(document.documentElement.dataset.theme === 'dark');

    this.model = new THREE.Group(); // um grupo por objeto (userData: id, box)
    scene.add(this.model);
    this.preview = new THREE.Group(); // pré-visualização temporária, no lugar dos objetos
    scene.add(this.preview);
    this.exploded = false; // cores separadas, uma acima da outra

    // marca do objeto selecionado, na mesa (só com mais de um objeto)
    this.marker = new THREE.Group();
    this.marker.add(
      new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.12, depthWrite: false })),
      new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: ACCENT })),
    );
    this.marker.position.z = 0.03;
    this.marker.visible = false;
    scene.add(this.marker);

    // clique (sem arrastar) num objeto
    this.onPick = null;
    let down = null;
    const cv = renderer.domElement;
    cv.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
    cv.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const id = this.pick(e.clientX, e.clientY);
      if (id != null) this.onPick?.(id);
    });

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      (this.mode2d ? this.orthoControls : this.controls).update();
      this.stepLift();
      renderer.render(scene, this.activeCamera);
      if (this.mode2d) this.onFrame?.();
      requestAnimationFrame(loop);
    };
    loop();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateOrtho();
  }

  get activeCamera() { return this.mode2d ? this.ortho : this.camera; }

  updateOrtho() {
    const { clientWidth: w, clientHeight: h } = this.container;
    const a = w && h ? w / h : 1, H = this.orthoH;
    Object.assign(this.ortho, { left: -H * a, right: H * a, top: H, bottom: -H });
    this.ortho.updateProjectionMatrix();
  }

  /** Liga/desliga a vista 2D (de cima, com contornos). */
  set2D(on) {
    if (this.mode2d === on) return;
    this.mode2d = on;
    this.controls.enabled = !on;
    this.orthoControls.enabled = on;
    this.updateEdges();
    if (on) this.fit2d();
  }

  /** Enquadra a peça na vista 2D, com margem para as cotas. */
  fit2d(box = this.boundingBox()) {
    if (box.isEmpty()) return;
    const { clientWidth: w, clientHeight: h } = this.container;
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const a = w && h ? w / h : 1;
    // ~110 px de margem em cada lado para as linhas de cota e os rótulos
    const mx = Math.max(0.2, 1 - 220 / Math.max(1, w)), my = Math.max(0.2, 1 - 220 / Math.max(1, h));
    this.orthoH = Math.max(size.y / 2 / my, size.x / 2 / a / mx, 5);
    this.ortho.zoom = 1;
    this.ortho.position.set(c.x, c.y, box.max.z + 500);
    this.ortho.up.set(0, 1, 0);
    this.orthoControls.target.set(c.x, c.y, 0);
    this.ortho.lookAt(c.x, c.y, 0);
    this.updateOrtho();
    this.orthoControls.update();
  }

  /** Arestas (contornos) das peças: só na vista 2D. */
  updateEdges() {
    for (const m of this.meshes()) {
      if (m.userData.edges) {
        m.remove(m.userData.edges);
        m.userData.edges.geometry.dispose();
        m.userData.edges.material.dispose();
        m.userData.edges = null;
      }
      const tris = m.geometry.attributes.position.count / 3;
      if (!this.mode2d || tris > 300000) continue;
      const col = new THREE.Color(m.material.color).multiplyScalar(0.45);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: col }));
      m.userData.edges = edges;
      m.add(edges);
    }
  }

  /** Ponto do mundo → pixels do contêiner (na câmera ativa). */
  toScreen(x, y, z = 0) {
    const v = new THREE.Vector3(x, y, z).project(this.activeCamera);
    const { clientWidth: w, clientHeight: h } = this.container;
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  }

  /** Grupos à vista: os objetos ou, durante ela, a pré-visualização. */
  get shown() { return this.preview.children.length ? this.preview.children : this.model.children; }

  /** Todas as peças (malhas) de todos os objetos. */
  meshes() { return [...this.model.children, ...this.preview.children].flatMap((g) => g.children); }

  group(id) { return this.model.children.find((g) => g.userData.id === id); }

  /** Caixa do objeto `id` (ou de tudo que está à vista). lifted: conta a altura das cores separadas. */
  boundingBox(id = null, { lifted = false } = {}) {
    const box = new THREE.Box3();
    for (const g of this.shown) {
      if (id != null && g.userData.id !== id && g.parent !== this.preview) continue;
      if (g.userData.box.isEmpty()) continue;
      const b = g.userData.box.clone().translate(g.position);
      if (lifted && this.exploded && g.parent === this.model) b.max.z += g.userData.maxLift;
      box.union(b);
    }
    return box;
  }

  /** Cores da mesa (grade) para o tema claro ou escuro. */
  setTheme(dark) {
    for (const c of [...this.grid.children]) { this.grid.remove(c); c.geometry.dispose(); c.material.dispose(); }
    const [major, minor, fineC] = dark ? [0x5b6678, 0x323b4a, 0x232a36] : [0x8a94a6, 0xc9d0db, 0xdde2ea];
    const grid = new THREE.GridHelper(260, 26, major, minor);
    grid.rotation.x = Math.PI / 2;
    grid.material.transparent = true;
    grid.material.opacity = dark ? 0.8 : 0.55;
    const fine = new THREE.GridHelper(260, 130, fineC, fineC);
    fine.rotation.x = Math.PI / 2;
    fine.position.z = -0.02;
    fine.material.transparent = true;
    fine.material.opacity = dark ? 0.7 : 0.5;
    this.grid.add(fine, grid);
  }

  /** Troca as malhas de um grupo e calcula a caixa e a altura de cada peça na vista com cores separadas. */
  fill(group, parts) {
    for (const c of [...group.children]) {
      if (c.userData.edges) { c.userData.edges.geometry.dispose(); c.userData.edges.material.dispose(); }
      c.geometry.dispose();
      c.material.dispose();
      group.remove(c);
    }
    const box = (group.userData.box = new THREE.Box3());
    for (const p of parts) {
      if (!p.geometry) continue;
      const g = p.geometry.clone();
      if (p.smooth) smoothNormals(g, p.smooth);
      else if (!g.userData.keepNormals) g.computeVertexNormals();
      const vc = !!g.attributes.color; // cores por vértice (pré-visualização de pintura)
      const mat = new THREE.MeshStandardMaterial({ color: vc ? 0xffffff : p.color, vertexColors: vc, roughness: 0.6, metalness: 0.02 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.userData.part = p.name;
      mesh.userData.object = p.object;
      mesh.userData.ghost = !!p.ghost; // só para mostrar (o celular na capa): não conta nas medidas e some com as cores separadas
      mesh.visible = !(p.ghost && this.exploded);
      g.computeBoundingBox();
      if (!p.ghost) box.union(g.boundingBox);
      group.add(mesh);
    }
    // de baixo para cima: cada cor sobe até ficar toda acima da anterior, com um vão entre elas.
    // Peças soltas (`object`) ficam na mesa, e as cores se separam dentro de cada uma
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const gap = Math.min(12, 80 / Math.max(1, group.children.length), Math.max(6, Math.max(size.x, size.y) * 0.2));
    const order = group.children.filter((m) => !m.userData.ghost).map((m, i) => ({ m, i, z0: m.geometry.boundingBox.min.z, z1: m.geometry.boundingBox.max.z }))
      .sort((p, q) => (Math.abs(p.z0 - q.z0) > 0.01 ? p.z0 - q.z0 : p.i - q.i));
    const tops = new Map();
    let max = 0;
    for (const { m, z0, z1 } of order) {
      const o = m.userData.object, lift = tops.has(o) ? Math.max(0, tops.get(o) + gap - z0) : 0;
      m.userData.lift = lift;
      tops.set(o, z1 + lift);
      max = Math.max(max, z1 + lift);
    }
    group.userData.maxLift = Math.max(0, max - (box.isEmpty() ? 0 : box.max.z));
    this.updateEdges();
  }

  /** Cria ou atualiza as peças do objeto `id`. parts: [{name, color, geometry}]. animate: as cores sobem a partir da peça montada. */
  setItem(id, parts, { animate = false } = {}) {
    let g = this.group(id);
    if (!g) {
      g = new THREE.Group();
      g.userData.id = id;
      this.model.add(g);
    }
    this.fill(g, parts);
    if (this.exploded && !animate) for (const m of g.children) m.position.z = m.userData.lift;
  }

  removeItem(id) {
    const g = this.group(id);
    if (!g) return;
    this.fill(g, []);
    this.model.remove(g);
  }

  /** Posição do objeto na mesa. */
  placeItem(id, x, y) { this.group(id)?.position.set(x, y, 0); }

  /** Mostra `parts` no lugar dos objetos (null volta para eles). */
  setPreview(parts) {
    for (const g of [...this.preview.children]) { this.fill(g, []); this.preview.remove(g); }
    if (parts) {
      const g = new THREE.Group();
      this.preview.add(g);
      this.fill(g, parts);
    }
    this.model.visible = !parts;
    if (!parts) this.onPreviewEnd?.();
  }
  get previewing() { return this.preview.children.length > 0; }

  /** Marca o objeto selecionado na mesa (null = sem marca). */
  setMarker(id) {
    this.marker.visible = false;
    if (id == null || this.previewing) return;
    const box = this.boundingBox(id);
    if (box.isEmpty()) return;
    const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    this.marker.scale.set(s.x + 5, s.y + 5, 1);
    this.marker.position.set(c.x, c.y, 0.03);
    this.marker.visible = true;
  }

  /** Aproxima cada peça da altura que ela deve ter (montada ou com as cores separadas). */
  stepLift() {
    let k = null;
    for (const g of this.model.children) {
      for (const m of g.children) {
        if (m.userData.ghost) { m.visible = !this.exploded; continue; }
        const d = (this.exploded ? m.userData.lift : 0) - m.position.z;
        if (!d) continue;
        k ??= calm() ? 1 : 0.18;
        m.position.z = Math.abs(d) < 0.02 ? m.position.z + d : m.position.z + d * k;
      }
    }
  }

  /** Objeto sob o ponteiro (coordenadas da janela) ou null. */
  pick(clientX, clientY) {
    if (this.previewing) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.activeCamera);
    const hit = ray.intersectObjects(this.model.children.flatMap((g) => g.children).filter((m) => m.visible), false)[0];
    return hit ? hit.object.parent.userData.id : null;
  }

  /** Ponto [x, y] da mesa sob o ponteiro, no plano de altura `z` (ou null). */
  planePoint(clientX, clientY, z) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.activeCamera);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), new THREE.Vector3());
    return p && [p.x, p.y];
  }

  setColor(id, name, color) {
    for (const m of this.group(id)?.children || []) {
      if (m.userData.part !== name) continue;
      m.material.color.set(color);
      m.userData.edges?.material.color.set(color).multiplyScalar(0.45);
    }
  }

  /** Miniatura (canvas) de um objeto, vista de cima com leve inclinação. */
  thumbnail(id, w, h) {
    const g = this.group(id);
    if (!g || g.userData.box.isEmpty()) return null;
    const box = g.userData.box, c = box.getCenter(new THREE.Vector3()).add(g.position), s = box.getSize(new THREE.Vector3());
    const H = Math.max(s.y, (s.x * h) / w, 5) * 0.56;
    const cam = new THREE.OrthographicCamera((-H * w) / h, (H * w) / h, H, -H, 0.1, 2000);
    cam.up.set(0, 0, 1);
    cam.position.set(c.x, c.y - 120, c.z + 400);
    cam.lookAt(c);
    // usa o próprio renderizador: muda o tamanho, desenha só este objeto e volta tudo antes do próximo quadro
    const saved = { ratio: this.renderer.getPixelRatio(), grid: this.grid.visible, marker: this.marker.visible, model: this.model.visible, preview: this.preview.visible };
    const vis = this.model.children.map((x) => x.visible), z = g.children.map((m) => m.position.z);
    this.grid.visible = this.marker.visible = this.preview.visible = false;
    this.model.visible = true;
    this.model.children.forEach((x) => { x.visible = x === g; });
    g.children.forEach((m) => { m.position.z = 0; if (m.userData.edges) m.userData.edges.visible = false; });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, cam);
    const out = Object.assign(document.createElement('canvas'), { width: w, height: h });
    out.getContext('2d').drawImage(this.renderer.domElement, 0, 0);
    this.grid.visible = saved.grid;
    this.marker.visible = saved.marker;
    this.model.visible = saved.model;
    this.preview.visible = saved.preview;
    this.model.children.forEach((x, i) => { x.visible = vis[i]; });
    g.children.forEach((m, i) => { m.position.z = z[i]; if (m.userData.edges) m.userData.edges.visible = true; });
    this.renderer.setPixelRatio(saved.ratio);
    this.resize();
    this.renderer.render(this.scene, this.activeCamera);
    return out;
  }

  fit(box = this.boundingBox(null, { lifted: true }), from = [0, -0.85, 1]) {
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z * 2, 20) * 0.5;
    const dist = (r / Math.tan((this.camera.fov * Math.PI) / 360)) * 1.45;
    const dir = new THREE.Vector3(...from).normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.controls.update();
  }

  view(name) {
    const box = this.boundingBox(null, { lifted: true });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const d = this.camera.position.distanceTo(this.controls.target);
    const dirs = { top: [0, -0.001, 1], front: [0, -1, 0.25], iso: [0.7, -0.85, 0.9] };
    const v = new THREE.Vector3(...(dirs[name] || dirs.iso)).normalize();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(v, d);
  }

  screenshot() {
    const marker = this.marker.visible;
    this.marker.visible = false; // a marca de seleção não vai na imagem
    this.renderer.render(this.scene, this.activeCamera);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.marker.visible = marker;
    return url;
  }
}
