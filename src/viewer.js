// Visualizador 3D (Three.js): mesa de impressão, iluminação e enquadramento automático.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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

    this.model = new THREE.Group();
    scene.add(this.model);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      (this.mode2d ? this.orthoControls : this.controls).update();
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
  fit2d(box = new THREE.Box3().setFromObject(this.model)) {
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
    for (const m of this.model.children) {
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

  boundingBox() { return new THREE.Box3().setFromObject(this.model); }

  /** Substitui as peças exibidas. parts: [{name, color, geometry}] */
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

  setParts(parts, { fit = false } = {}) {
    for (const c of [...this.model.children]) {
      if (c.userData.edges) { c.userData.edges.geometry.dispose(); c.userData.edges.material.dispose(); }
      c.geometry.dispose();
      c.material.dispose();
      this.model.remove(c);
    }
    for (const p of parts) {
      if (!p.geometry) continue;
      const g = p.geometry.clone();
      if (!g.userData.keepNormals) g.computeVertexNormals();
      const vc = !!g.attributes.color; // cores por vértice (pré-visualização de pintura)
      const mat = new THREE.MeshStandardMaterial({ color: vc ? 0xffffff : p.color, vertexColors: vc, roughness: 0.6, metalness: 0.02 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.userData.part = p.name;
      this.model.add(mesh);
    }
    this.updateEdges();
    const box = new THREE.Box3().setFromObject(this.model);
    if (box.isEmpty()) return null;
    if (fit) this.mode2d ? this.fit2d(box) : this.fit(box);
    return box;
  }

  setColor(name, color) {
    for (const m of this.model.children) {
      if (m.userData.part !== name) continue;
      m.material.color.set(color);
      m.userData.edges?.material.color.set(color).multiplyScalar(0.45);
    }
  }

  fit(box = new THREE.Box3().setFromObject(this.model)) {
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z * 2, 20) * 0.5;
    const dist = (r / Math.tan((this.camera.fov * Math.PI) / 360)) * 1.45;
    const dir = new THREE.Vector3(0, -0.85, 1).normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.controls.update();
  }

  view(name) {
    const box = new THREE.Box3().setFromObject(this.model);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const d = this.camera.position.distanceTo(this.controls.target);
    const dirs = { top: [0, -0.001, 1], front: [0, -1, 0.25], iso: [0.7, -0.85, 0.9] };
    const v = new THREE.Vector3(...(dirs[name] || dirs.iso)).normalize();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(v, d);
  }

  screenshot() {
    this.renderer.render(this.scene, this.activeCamera);
    return this.renderer.domElement.toDataURL('image/png');
  }
}
