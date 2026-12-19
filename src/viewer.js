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

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-60, -80, 160);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb8d4ff, 1.0);
    rim.position.set(90, 120, 60);
    scene.add(rim);

    // mesa
    this.grid = new THREE.Group();
    const grid = new THREE.GridHelper(260, 26, 0x8a94a6, 0xc9d0db);
    grid.rotation.x = Math.PI / 2;
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    const fine = new THREE.GridHelper(260, 130, 0xdde2ea, 0xdde2ea);
    fine.rotation.x = Math.PI / 2;
    fine.position.z = -0.02;
    fine.material.transparent = true;
    fine.material.opacity = 0.5;
    this.grid.add(fine, grid);
    scene.add(this.grid);

    this.model = new THREE.Group();
    scene.add(this.model);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      this.controls.update();
      renderer.render(scene, camera);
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
  }

  /** Substitui as peças exibidas. parts: [{name, color, geometry}] */
  setParts(parts, { fit = false } = {}) {
    for (const c of [...this.model.children]) {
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
    const box = new THREE.Box3().setFromObject(this.model);
    if (box.isEmpty()) return null;
    if (fit) this.fit(box);
    return box;
  }

  setColor(name, color) {
    for (const m of this.model.children) if (m.userData.part === name) m.material.color.set(color);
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
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }
}
