import * as THREE from 'three';
import { waterBottle, foldedMap, cashNotes } from './item-models.js';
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
  for (const p of w.level.drops) {
    const g = new THREE.Group();
    g.name = `drop:${p.type}:${p.id}`;
    g.add(p.type === 'cash' ? cashNotes(w, p.value, p.id) : p.type === 'water' ? waterBottle(w) : foldedMap(w));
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
    ring.position.y = 0.012;
    g.add(ring);
    const hint = new THREE.Sprite(icons[p.type]);
    hint.position.y = 0.9;
    hint.scale.setScalar(0.35);
    hint.visible = false;
    g.add(hint);
    w.dropHints.push({ hint, x: p.x, z: p.z });
    // On the drawn paving (raised sidewalks), not the 0 m collision ground.
    g.position.set(p.x, w.level.visualHeightAt(p.x, p.z), p.z);
    w.add(g);
    w.drops.set(p.id, g);
  }
}
