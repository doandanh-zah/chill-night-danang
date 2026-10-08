import * as THREE from 'three';
export const MAP_REVEAL_SECONDS = 90;
export function buildDrops(w) {
  w.drops = new Map();
  w.dropHints = [];
  const icon = (type) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    c.strokeStyle = type === 'map' ? '#f0d488' : type === 'cash' ? '#b9e3a1' : '#a7d3df';
    c.lineWidth = 4;
    if (type === 'cash') {
      c.strokeRect(8, 18, 48, 28);
      c.font = 'bold 26px Arial';
      c.fillStyle = '#b9e3a1';
      c.textAlign = 'center';
      c.fillText('đ', 32, 41);
    } else if (type === 'map') {
      c.strokeRect(13, 10, 38, 44);
      c.beginPath();
      c.moveTo(25, 12);
      c.lineTo(25, 52);
      c.moveTo(39, 12);
      c.lineTo(39, 52);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(32, 8);
      c.bezierCurveTo(24, 24, 12, 31, 14, 42);
      c.bezierCurveTo(17, 60, 47, 60, 50, 42);
      c.bezierCurveTo(52, 31, 40, 24, 32, 8);
      c.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  };
  const icons = { map: icon('map'), water: icon('water'), cash: icon('cash') };
  const paper = w.mat({ color: 0xe5d6ae, roughness: 0.9, emissive: 0x68552c, emissiveIntensity: 0.22 });
  const water = w.mat({ color: 0x537a93, roughness: 0.25, metalness: 0.1, emissive: 0x183741, emissiveIntensity: 0.2 });
  const white = w.mat({ color: 0xe4e8db, roughness: 0.7 });
  const bottle = new THREE.CylinderGeometry(0.075, 0.085, 0.3, 10),
    cap = new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8);
  // Polymer notes: 10.000đ is a warm brown-red, 5.000đ blue-grey (stylised, no artwork).
  const note = new THREE.BoxGeometry(0.15, 0.004, 0.07);
  const noteMats = { 10000: w.mat({ color: 0xb06a4c, roughness: 0.6 }), 5000: w.mat({ color: 0x6f8798, roughness: 0.6 }) };
  const page = new THREE.BoxGeometry(0.38, 0.025, 0.28),
    ink = new THREE.MeshBasicMaterial({ color: 0x6c715e });
  for (const p of w.level.drops) {
    const g = new THREE.Group();
    g.name = `drop:${p.type}:${p.id}`;
    if (p.type === 'cash') {
      const mat = noteMats[p.value] || noteMats[5000];
      for (let i = 0; i < 3; i++) {
        const n = new THREE.Mesh(note, mat);
        n.position.set((i - 1) * 0.05, 0.01 + i * 0.005, (i % 2) * 0.03);
        n.rotation.y = i * 0.7 + p.id;
        g.add(n);
      }
    } else if (p.type === 'water') {
      const b = new THREE.Mesh(bottle, water);
      b.position.y = 0.23;
      g.add(b);
      const top = new THREE.Mesh(cap, white);
      top.position.y = 0.4;
      g.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.09, 10), white);
      band.position.y = 0.23;
      g.add(band);
    } else {
      const mesh = new THREE.Mesh(page, paper);
      mesh.position.y = 0.17;
      mesh.rotation.z = 0.12;
      g.add(mesh);
      for (const x of [-0.1, 0, 0.1]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.005, 0.19), ink);
        line.position.set(x, 0.192, 0);
        g.add(line);
      }
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.25, 20),
      new THREE.MeshBasicMaterial({
        color: p.type === 'map' ? 0xd1b25e : p.type === 'cash' ? 0x9fd68a : 0x6cbbc5,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    g.add(ring);
    const hint = new THREE.Sprite(icons[p.type]);
    hint.position.y = 0.9;
    hint.scale.setScalar(0.35);
    hint.visible = false;
    g.add(hint);
    w.dropHints.push({ hint, x: p.x, z: p.z });
    g.position.set(p.x, w.level.heightAt(p.x, p.z), p.z);
    w.add(g);
    w.drops.set(p.id, g);
  }
}
