import * as THREE from 'three';
import { shutterTexture } from './textures.js';

// Riverside park and walking-street furniture placed by level.js
// (addRiversidePark): palms, benches, bollards, shuttered kiosks, food carts
// and the walking-street sign. Instanced per tile like the other street props.

const M = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
function merge(parts) {
  const geos = parts.map(({ geo, matrix }) => {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count * 2) | 0), 2));
    return g;
  });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3,
      arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[name].count * size, 0));
    let o = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
// Pseudo-random but stable per instance index.
const hash = (i, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// One palm frond: a strip drooping from the crown along +z.
function frondGeometry() {
  const g = new THREE.PlaneGeometry(0.75, 3.4, 1, 6);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 1.7);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      t = z / 3.4;
    // Narrow tip, arched droop and a shallow V across the leaf.
    p.setX(i, p.getX(i) * (1 - t * 0.75));
    p.setY(i, 0.55 * Math.sin(t * Math.PI * 0.6) - 1.9 * t * t + Math.abs(p.getX(i)) * 0.35);
  }
  g.computeVertexNormals();
  return g;
}

export function buildParkProps(w) {
  const L = w.level,
    by = (t) => L.props.filter((p) => p.type === t),
    ground = (p) => L.heightAt(p.x, p.z);

  const palms = by('palm');
  if (palms.length) {
    // Lean and size vary per palm; trunk and crown share one transform.
    const xf = (p, i) => {
      const s = 0.85 + hash(i) * 0.35;
      return M(p.x, ground(p), p.z, hash(i, 1) * Math.PI * 2, (hash(i, 2) - 0.5) * 0.12, (hash(i, 3) - 0.5) * 0.12, s);
    };
    const trunk = new THREE.CylinderGeometry(0.13, 0.2, 7.2, 7, 4).translate(0, 3.6, 0);
    w.instTiles(trunk, palms, w.mat({ color: 0x6b5d4b, roughness: 1 }), xf, 600);
    const fronds = [];
    for (let k = 0; k < 9; k++)
      fronds.push({ geo: frondGeometry(), matrix: M(0, 7.15, 0, (k / 9) * Math.PI * 2 + (k % 2) * 0.2, -0.15 - (k % 3) * 0.12) });
    fronds.push({ geo: new THREE.SphereGeometry(0.32, 7, 5), matrix: M(0, 7.1, 0) });
    w.instTiles(merge(fronds), palms, w.mat({ color: 0x2c4a22, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }), xf, 600);
  }

  const benches = by('bench');
  if (benches.length) {
    // Seat faces local +z (rot + 90° turns it toward the river), back rest behind.
    const wood = merge([
      ...[-0.15, 0, 0.15].map((z) => ({ geo: new THREE.BoxGeometry(1.6, 0.04, 0.12), matrix: M(0, 0.45, z) })),
      ...[0.55, 0.72].map((y) => ({ geo: new THREE.BoxGeometry(1.6, 0.11, 0.035), matrix: M(0, y, -0.25, 0, -0.18) })),
    ]);
    const iron = merge(
      [-0.68, 0.68].flatMap((x) => [
        { geo: new THREE.BoxGeometry(0.06, 0.45, 0.5), matrix: M(x, 0.22, 0) },
        { geo: new THREE.BoxGeometry(0.05, 0.45, 0.05), matrix: M(x, 0.65, -0.27, 0, -0.18) },
      ]),
    );
    const xf = (p) => M(p.x, ground(p), p.z, p.rot + Math.PI / 2);
    w.instTiles(wood, benches, w.mat({ color: 0x6e4a2e, roughness: 0.85 }), xf, 260);
    w.instTiles(iron, benches, w.mat({ color: 0x1d2224, metalness: 0.6, roughness: 0.5 }), xf, 260);
  }

  const bollards = by('bollard');
  if (bollards.length) {
    const g = merge([
      { geo: new THREE.CylinderGeometry(0.1, 0.11, 0.9, 10), matrix: M(0, 0.45, 0) },
      { geo: new THREE.SphereGeometry(0.1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), matrix: M(0, 0.9, 0) },
    ]);
    w.instTiles(g, bollards, w.mat({ color: 0x2f3437, metalness: 0.5, roughness: 0.45 }), (p) => M(p.x, ground(p), p.z), 300);
    const band = new THREE.CylinderGeometry(0.112, 0.112, 0.07, 10).translate(0, 0.72, 0);
    w.instTiles(band, bollards, w.mat({ color: 0xd8d2b0, emissive: 0x2a2616, roughness: 0.3 }), (p) => M(p.x, ground(p), p.z), 300);
  }

  // Shuttered kiosks: the counter side (local +x * side) faces the street centre.
  const kiosks = by('kiosk');
  if (kiosks.length) {
    const xf = (p) => M(p.x, ground(p), p.z, p.rot + (p.side < 0 ? Math.PI : 0));
    const body = merge([
      { geo: new THREE.BoxGeometry(1.7, 2.3, 2.5), matrix: M(0, 1.15, 0) },
      { geo: new THREE.BoxGeometry(2.2, 0.14, 3.0), matrix: M(0.15, 2.4, 0) },
      { geo: new THREE.BoxGeometry(0.3, 0.08, 2.4), matrix: M(0.95, 1.0, 0) },
    ]);
    w.instTiles(body, kiosks, w.mat({ color: 0x7d9a8c, roughness: 0.75 }), xf, 400);
    const awning = new THREE.BoxGeometry(0.9, 0.05, 2.7).translate(1.25, 2.12, 0).rotateZ(0);
    w.instTiles(awning, kiosks, w.mat({ color: 0x9c3b32, roughness: 0.8 }), xf, 400);
    const shutter = new THREE.PlaneGeometry(2.1, 1.25).rotateY(Math.PI / 2).translate(0.86, 1.68, 0);
    w.instTiles(shutter, kiosks, w.mat({ map: shutterTexture(), roughness: 0.6, metalness: 0.3 }), xf, 400);
  }

  const carts = by('cart');
  if (carts.length) {
    const xf = (p) => M(p.x, ground(p), p.z, p.rot);
    const cart = merge([
      { geo: new THREE.BoxGeometry(0.95, 0.85, 1.7), matrix: M(0, 0.75, 0) },
      { geo: new THREE.BoxGeometry(0.9, 0.45, 1.1), matrix: M(0, 1.4, 0.2) },
      ...[-0.5, 0.5].map((x) => ({ geo: new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12), matrix: M(x, 0.28, -0.35, 0, 0, Math.PI / 2) })),
      { geo: new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), matrix: M(0, 1.6, -0.6) },
    ]);
    w.instTiles(cart, carts, w.mat({ color: 0xb9b2a2, metalness: 0.35, roughness: 0.5 }), xf, 300);
    const umbrella = new THREE.ConeGeometry(1.25, 0.5, 10, 1, true).translate(0, 2.85, -0.6);
    w.instTiles(umbrella, carts, w.mat({ color: 0x2f5f86, roughness: 0.8, side: THREE.DoubleSide }), xf, 300);
  }

  if (L.walkingStreet) buildWalkingStreetSign(w, L.walkingStreet);
}

function buildWalkingStreetSign(w, s) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const g = canvas.getContext('2d');
  g.fillStyle = '#7a2f22';
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#e6c983';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 496, 144);
  g.fillStyle = '#f3e6c4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 50px Arial';
  g.fillText('PHỐ ĐI BỘ', 256, 58, 470);
  g.font = 'bold 40px Arial';
  g.fillText('BẠCH ĐẰNG', 256, 112, 470);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Beside the bollards on the river side, facing traffic coming from the bridge.
  const nx = -s.uz,
    nz = s.ux;
  const x = s.x - nx * (s.width / 2 + 1.2),
    z = s.z - nz * (s.width / 2 + 1.2),
    y = w.level.heightAt(x, z);
  const face = Math.atan2(-s.ux, -s.uz);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), w.mat({ map: texture, side: THREE.DoubleSide, roughness: 0.6 }));
  board.position.set(x, y + 2.3, z);
  board.rotation.y = face;
  w.add(board);
  const postMat = w.mat({ color: 0x2b2b2b, metalness: 0.5, roughness: 0.5 });
  for (const o of [-1.1, 1.1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6), postMat);
    post.position.set(x + Math.cos(face) * o, y + 1.35, z - Math.sin(face) * o);
    w.add(post);
  }
}
