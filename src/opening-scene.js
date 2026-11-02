import * as THREE from 'three';
import { openingFrame, endingFrame } from './opening-timeline.js';

// A small, authored film set. It is deliberately separate from the OSM city:
// opening cameras never move players, and borrowed bridge geometry stays owned
// by the asset cache. Everything made here has an explicit teardown owner.
export class OpeningScene {
  constructor(bridgeModel, playerCount) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1422);
    this.scene.fog = new THREE.FogExp2(0x152032, 0.003);
    this.camera = new THREE.PerspectiveCamera(54, 1, 0.05, 700);
    this.geometries = new Set();
    this.materials = new Set();
    this.textures = new Set();
    this.instances = new Set();
    this.ambient = new THREE.HemisphereLight(0x9db3d8, 0x292018, 1.1);
    this.scene.add(this.ambient);
    const moon = new THREE.DirectionalLight(0x9ebbd9, 1.5);
    moon.position.set(-20, 50, -50);
    this.sun = moon;
    this.scene.add(moon);
    this.lamp = new THREE.PointLight(0xffbc70, 35, 15, 2);
    this.lamp.position.set(2.5, 2.6, 0.7);
    this.scene.add(this.lamp);
    const mat = (color, extra = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
      this.materials.add(m);
      return m;
    };
    this.mat = mat;
    this.boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.geometries.add(this.boxGeometry);
    const plaster = mat(0x8b8870), wood = mat(0x483629), dark = mat(0x191d22);
    const tile = mat(0x716e60), cream = mat(0xbcb69c), fabric = mat(0x46535b);
    this.box(0, -0.12, 0, 8, 0.24, 9, tile);
    // Rear wall has an actual window and door opening, rather than a painted view.
    this.box(0, 3.15, 0, 8, 0.15, 9, plaster);
    this.box(-4, 1.55, 0, 0.16, 3.1, 9, plaster);
    this.box(4, 1.55, 0, 0.16, 3.1, 9, plaster);
    this.box(0, 1.55, 4.5, 8, 3.1, 0.16, plaster);
    this.box(-3.55, 1.55, -4, 0.9, 3.1, 0.16, plaster);
    this.box(-1.4, 1.55, -4, 0.8, 3.1, 0.16, plaster);
    this.box(3.2, 1.55, -4, 1.6, 3.1, 0.16, plaster);
    this.box(0.7, 0.48, -4, 3.4, 0.96, 0.16, plaster);
    this.box(0.7, 2.86, -4, 3.4, 0.48, 0.16, plaster);
    this.box(-2.5, 2.78, -4, 1.2, 0.65, 0.16, plaster);
    for (const x of [-1, 0.7, 2.4]) this.box(x, 1.8, -3.9, 0.06, 1.7, 0.14, wood);
    for (const y of [0.99, 2.62]) this.box(0.7, y, -3.9, 3.5, 0.06, 0.14, wood);
    // Door rotates on its hinge, then closes behind the group.
    this.door = new THREE.Group();
    this.door.position.set(-3.1, 0, -3.95);
    this.scene.add(this.door);
    this.box(0.6, 1.15, 0, 1.18, 2.3, 0.09, wood, this.door);
    this.box(1.04, 1.05, 0.09, 0.05, 0.05, 0.12, cream, this.door);
    // Floor joints and a woven mat make the room feel lived in.
    for (let x = -3.5; x < 4; x += 0.5) this.box(x, 0.008, 0, 0.008, 0.006, 9, cream);
    for (let z = -4; z < 4.5; z += 0.5) this.box(0, 0.009, z, 8, 0.006, 0.008, cream);
    this.box(-0.5, 0.025, 1.3, 4.6, 0.04, 3.4, mat(0x685d42));
    // Blankets match party size; no invented extra teammates in solo.
    for (let i = 0; i < Math.min(8, playerCount); i++) {
      const x = -2.5 + (i % 4) * 1.25, z = 1.8 + Math.floor(i / 4) * 1.45;
      this.box(x, 0.085, z, 1, 0.12, 1.2, fabric);
      this.box(x, 0.17, z - 0.4, 0.62, 0.17, 0.32, cream);
      this.box(x, 0.2, z + 0.17, 0.87, 0.16, 0.85, mat(i % 2 ? 0x6a6251 : 0x4a6260));
    }
    // Low table, tea, late-night snacks, luggage, sandals, and a ticking fan.
    this.box(0.8, 0.48, 0.3, 1.7, 0.08, 1.15, wood);
    for (const x of [0.1, 1.5]) for (const z of [-0.1, 0.7]) this.box(x, 0.23, z, 0.07, 0.46, 0.07, wood);
    const cupGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.13, 12);
    this.geometries.add(cupGeo);
    for (const x of [0.2, 0.5, 1.4]) this.mesh(cupGeo, cream, [x, 0.59, -0.05]);
    const leafGeo = new THREE.SphereGeometry(0.2, 10, 6), potGeo = new THREE.CylinderGeometry(0.16, 0.11, 0.26, 10);
    this.geometries.add(leafGeo); this.geometries.add(potGeo);
    const green = mat(0x416d48);
    for (const x of [2.75, -0.75]) {
      this.mesh(potGeo, mat(0x9b7151), [x, 0.16, -3.3]);
      this.mesh(leafGeo, green, [x, 0.52, -3.3]).scale.set(1, 1.6, 0.8);
    }
    this.box(1.2, 0.55, 0.6, 0.35, 0.04, 0.22, mat(0xb49b65));
    for (let i = 0; i < 3; i++) {
      this.box(3.5, 0.42, -2.3 + i * 0.7, 0.45, 0.8, 0.55, mat([0x46515a, 0x6c493b, 0x81725c][i]));
      this.box(3.5, 0.87, -2.3 + i * 0.7, 0.22, 0.08, 0.06, dark);
    }
    for (let i = 0; i < 4; i++) this.box(-2.8 + i * 0.18, 0.05, -3.25, 0.12, 0.08, 0.29, dark);
    this.box(2.8, 0.9, -1.3, 0.07, 1.6, 0.07, cream);
    this.box(2.8, 0.08, -1.3, 0.55, 0.1, 0.4, cream);
    this.fan = new THREE.Group();
    this.fan.position.set(2.8, 1.55, -1.3);
    this.scene.add(this.fan);
    const rimGeo = new THREE.TorusGeometry(0.31, 0.015, 6, 32);
    this.geometries.add(rimGeo);
    this.mesh(rimGeo, dark, [0, 0, 0], this.fan);
    this.rotor = new THREE.Group();
    this.fan.add(this.rotor);
    for (let i = 0; i < 3; i++) {
      const blade = this.box(0, 0, 0, 0.11, 0.48, 0.025, fabric, this.rotor);
      blade.rotation.z = (i / 3) * Math.PI * 2;
    }
    this.box(2.5, 2.82, 0.7, 0.46, 0.16, 0.46, cream);
    // An original canvas drawing, not a downloaded likeness.
    const photo = this.texture(384, 512, (c, w, h) => {
      c.fillStyle = '#b7a584'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#766f57'; c.fillRect(0, h * 0.6, w, h * 0.4);
      c.fillStyle = '#292722'; c.beginPath(); c.ellipse(w / 2, 180, 90, 130, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d1b78f'; c.beginPath(); c.ellipse(w / 2, 165, 57, 76, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#dbd1b5'; c.beginPath(); c.moveTo(113, 260); c.lineTo(271, 260); c.lineTo(330, 480); c.lineTo(54, 480); c.fill();
      c.fillStyle = '#292722'; c.fillRect(168, 162, 9, 5); c.fillRect(212, 162, 9, 5);
      c.strokeStyle = '#c5c9bd'; c.lineWidth = 8; c.beginPath(); c.moveTo(249, 123); c.lineTo(274, 139); c.stroke();
      c.fillStyle = '#4a4438'; c.font = '22px serif'; c.fillText('1998', 27, 490);
    });
    this.box(-3.25, 1.68, -3.83, 0.74, 1, 0.1, wood);
    this.plane(-3.25, 1.68, -3.765, 0.62, 0.84, mat(0xffffff, { map: photo }));
    const screen = this.texture(384, 640, (c, w, h) => {
      c.fillStyle = '#101d24'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f0e9dc'; c.textAlign = 'center'; c.font = '74px monospace'; c.fillText('02:17', w / 2, 260);
      c.font = '23px monospace'; c.fillStyle = '#a5b5bd'; c.fillText('— — —', w / 2, 330);
    });
    this.box(0.8, 0.55, 0.35, 0.2, 0.035, 0.36, dark);
    this.phone = mat(0xffffff, { map: screen, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 0.7 });
    this.phoneScreen = screen;
    const phone = this.plane(0.8, 0.57, 0.35, 0.18, 0.33, this.phone);
    phone.rotation.x = -Math.PI / 2;
    this.keepsake = new THREE.Group();
    this.keepsake.position.set(-2.5, 0.285, 1.4);
    this.scene.add(this.keepsake);
    // Match the straight silver pin and flower used by the in-game keepsake.
    const clipGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8);
    const flowerGeo = new THREE.SphereGeometry(0.018, 8, 6);
    this.geometries.add(clipGeo); this.geometries.add(flowerGeo);
    const silver = mat(0xdde2dd, { metalness: 0.8, roughness: 0.2 });
    this.mesh(clipGeo, silver, [0, 0.015, 0], this.keepsake).rotation.z = Math.PI / 2;
    this.mesh(flowerGeo, silver, [0.075, 0.02, 0], this.keepsake);
    const stainGeo = new THREE.CircleGeometry(0.13, 20);
    this.geometries.add(stainGeo);
    this.mesh(stainGeo, mat(0x334e53, { roughness: 0.15, transparent: true, opacity: 0.55 }), [0, 0, 0], this.keepsake).rotation.x = -Math.PI / 2;
    this.keepsake.visible = false;
    this.buildExterior(bridgeModel);
    this.batchBoxes();
    this.disposed = false;
  }

  mesh(geometry, material, pos, parent = this.scene) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...pos);
    parent.add(m);
    return m;
  }
  box(x, y, z, w, h, d, material, parent) {
    const m = this.mesh(this.boxGeometry, material, [x, y, z], parent);
    m.scale.set(w, h, d);
    return m;
  }
  plane(x, y, z, w, h, material) {
    const geo = new THREE.PlaneGeometry(w, h);
    this.geometries.add(geo);
    return this.mesh(geo, material, [x, y, z]);
  }
  texture(w, h, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    paint(canvas.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.add(tex);
    return tex;
  }
  batchBoxes() {
    const batches = new Map();
    for (const o of [...this.scene.children]) {
      if (!o.isMesh || o.geometry !== this.boxGeometry) continue;
      if (!batches.has(o.material)) batches.set(o.material, []);
      batches.get(o.material).push(o);
    }
    for (const [material, boxes] of batches) {
      const batch = new THREE.InstancedMesh(this.boxGeometry, material, boxes.length);
      boxes.forEach((box, i) => { box.updateMatrix(); batch.setMatrixAt(i, box.matrix); this.scene.remove(box); });
      batch.computeBoundingSphere();
      this.scene.add(batch);
      this.instances.add(batch);
    }
  }
  buildExterior(bridgeModel) {
    const m = this.mat, ground = m(0x4b5155), steel = m(0x353e45);
    this.box(0, -0.15, -8, 160, 0.22, 8, ground);
    this.box(0, -0.2, -2, 160, 0.22, 5, m(0x222a30));
    const water = m(0x1b3745, { metalness: 0.65, roughness: 0.3 });
    this.water = this.box(0, -0.4, -155, 650, 0.08, 286, water);
    for (let x = -80; x <= 80; x += 2) this.box(x, 0.55, -11.6, 0.045, 1.1, 0.045, steel);
    for (const y of [0.3, 1.1]) this.box(0, y, -11.6, 160, 0.045, 0.045, steel);
    this.cityLights = m(0xf9c27c, { emissive: 0xf9c27c, emissiveIntensity: 1.4 });
    const building = m(0x25303c);
    for (let i = 0; i < 30; i++) {
      const x = -160 + i * 12, h = 10 + ((i * 17) % 43);
      this.box(x, h / 2 - 0.5, -210 - (i % 3) * 9, 9, h, 10, building);
      for (let j = 2; j < h; j += 4) for (const dx of [-2.5, 0, 2.5]) this.box(x + dx, j, -204.9 - (i % 3) * 9, 0.8, 1.1, 0.02, this.cityLights);
    }
    // Use the already credited cached GLB, with our own materials only.
    if (bridgeModel) {
      const model = bridgeModel.clone(true);
      const gold = m(0xd3ac42, { emissive: 0xc79729, emissiveIntensity: 0.6, metalness: 0.3 });
      this.bridgeGold = gold;
      model.traverse((o) => { if (o.isMesh) o.material = /than_rong|vay_rong|material/.test(o.material?.name || '') ? gold : ground; });
      model.scale.setScalar(0.003);
      model.updateMatrixWorld(true);
      // Meshopt quantized accessors have loose cached bounds; inspect actual
      // normalized vertices, otherwise the bridge is raised far above the set.
      const bounds = new THREE.Box3().setFromObject(model, true), center = bounds.getCenter(new THREE.Vector3());
      model.position.set(15 - center.x, 3 - bounds.min.y, -58 - center.z);
      this.scene.add(model);
    }
    // Street lamp and reflected streaks establish the city before the blackout.
    this.streetLamp = new THREE.PointLight(0xffcc88, 75, 30, 2);
    this.streetLamp.position.set(-7, 5, -8);
    this.scene.add(this.streetLamp);
    this.box(-7, 2.5, -8, 0.08, 5, 0.08, steel);
    this.box(-6.6, 4.9, -8, 0.9, 0.08, 0.2, this.cityLights);
    const reflection = m(0xbc954c, { emissive: 0xbc954c, emissiveIntensity: 0.4, transparent: true, opacity: 0.25 });
    this.reflection = reflection;
    for (let i = 0; i < 24; i++) this.box(-10 + i * 1.4, -0.345, -18 - i * 1.8, 0.6 + (i % 3), 0.006, 0.4, reflection);
    // Pale shape beside the river, seen once through the window.
    this.figure = new THREE.Group();
    this.figure.position.set(0.7, 0, -10.4);
    this.scene.add(this.figure);
    const dressGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.18, 12);
    const headGeo = new THREE.SphereGeometry(0.13, 12, 8);
    this.geometries.add(dressGeo); this.geometries.add(headGeo);
    const pale = m(0xa9b4ac);
    this.mesh(dressGeo, pale, [0, 0.8, 0], this.figure);
    this.mesh(headGeo, m(0x101719), [0, 1.57, 0], this.figure).scale.set(1, 1.6, 1);
    for (const x of [-0.2, 0.2]) this.box(x, 1.04, 0, 0.09, 0.62, 0.12, pale, this.figure);
    // Bag lies by a bench; it does not hand out quest items in the film.
    this.box(-4.6, 0.43, -9.6, 1.7, 0.09, 0.48, m(0x5e4634));
    for (const x of [-5.2, -4]) this.box(x, 0.2, -9.6, 0.09, 0.4, 0.4, steel);
    this.bag = this.box(-2.5, 0.2, -9.5, 0.55, 0.36, 0.28, m(0x68634d));
    this.bag.rotation.z = 0.18;
    const handleGeo = new THREE.TorusGeometry(0.15, 0.015, 6, 16, Math.PI);
    this.geometries.add(handleGeo);
    this.mesh(handleGeo, m(0x3b3d31), [-2.5, 0.37, -9.5]);
    const wet = m(0x58777b, { roughness: 0.15, metalness: 0.35 });
    for (let i = 0; i < 10; i++) this.box(-2.5 + Math.sin(i * 2) * 0.1, 0.006, -6.2 - i * 0.3, 0.12, 0.005, 0.2, wet);
  }

  render(renderer, time, reducedMotion) {
    if (this.disposed) return;
    const frame = openingFrame(time, reducedMotion);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.fov = innerWidth < innerHeight ? 72 : 54;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(...frame.position);
    this.camera.lookAt(...frame.look);
    // The actual, authoritative blackout happens when a player opens the bag.
    const dark = 0;
    this.lamp.intensity = time > 23 ? 4 : 35;
    this.streetLamp.intensity = 75 * (1 - dark);
    this.cityLights.emissiveIntensity = 1.4 * (1 - dark);
    if (this.bridgeGold) this.bridgeGold.emissiveIntensity = 0.6 * (1 - dark);
    this.reflection.opacity = 0.25 * (1 - dark);
    this.phone.emissiveIntensity = time > 48 ? 0 : 0.7;
    this.door.rotation.y = time >= 33 && time < 42 ? -Math.PI * 0.55 * THREE.MathUtils.smoothstep(time, 33, 35) : 0;
    this.figure.visible = time >= 24 && time < 31;
    if (!reducedMotion && time < 24) this.rotor.rotation.z = time * 8;
    renderer.render(this.scene, this.camera);
    return frame;
  }

  renderEnding(renderer, time, win, reducedMotion) {
    if (this.disposed) return;
    const frame = endingFrame(time, win, reducedMotion);
    if (win && !this.dayPhoneReady) {
      const c = this.phoneScreen.image.getContext('2d');
      c.fillStyle = '#101d24'; c.fillRect(0, 0, 384, 640);
      c.fillStyle = '#f0e9dc'; c.textAlign = 'center'; c.font = '74px monospace'; c.fillText('06:12', 192, 260);
      this.phoneScreen.needsUpdate = true;
      this.dayPhoneReady = true;
    }
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.fov = innerWidth < innerHeight ? 72 : 54;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(...frame.position);
    this.camera.lookAt(...frame.look);
    this.scene.background.set(win ? 0xb9dce9 : 0x0b1422);
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.density = win ? 0.0015 : 0.003;
    this.ambient.color.set(win ? 0xe6f6ff : 0x9db3d8);
    this.ambient.groundColor.set(win ? 0x91a589 : 0x292018);
    this.ambient.intensity = win ? 2.1 : 0.6;
    this.sun.color.set(win ? 0xffefd3 : 0x9ebbd9);
    this.sun.intensity = win ? 2.5 : 0.7;
    this.lamp.intensity = win ? 0 : 10;
    this.streetLamp.intensity = 0;
    this.cityLights.emissiveIntensity = win ? 0 : 0.5;
    this.water.material.color.set(win ? 0x67aab7 : 0x1b3745);
    this.figure.visible = false;
    this.door.rotation.y = 0;
    this.keepsake.visible = win && time >= 13;
    if (!reducedMotion) this.rotor.rotation.z = time * (win ? 6 : 2);
    renderer.render(this.scene, this.camera);
    return frame;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const batch of this.instances) batch.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.scene.clear();
  }
}
