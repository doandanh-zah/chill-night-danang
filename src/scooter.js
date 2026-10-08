import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Parked step-through scooter in metres, nose along local +z.
export function scooterGeometry() {
  const parts = { body: [], dark: [], metal: [], lens: [] };
  const add = (kind, g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
    g.scale(sx, sy, sz);
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, y, z);
    parts[kind].push(g);
  };
  const ellipsoid = (kind, x, y, z, sx, sy, sz) => add(kind, new THREE.SphereGeometry(1, 12, 8), x, y, z, sx, sy, sz);
  const panel = (kind, profile, width) => {
    const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(-z, y)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.035,
      bevelSegments: 2,
      steps: 1,
    });
    g.translate(0, 0, -width / 2);
    g.rotateY(Math.PI / 2);
    parts[kind].push(g);
  };
  for (const z of [-0.67, 0.72]) {
    add('dark', new THREE.TorusGeometry(0.215, 0.065, 6, 16), 0, 0.28, z, 1, 1, 1, 0, Math.PI / 2);
    // Torus axle is local z: turn about y to match the wheel hubs along x.
    const tire = parts.dark.at(-1);
    tire.translate(0, -0.28, -z);
    tire.rotateY(Math.PI / 2);
    tire.translate(0, 0.28, z);
    const rim = new THREE.TorusGeometry(0.15, 0.014, 4, 12);
    rim.rotateY(Math.PI / 2);
    add('metal', rim, 0, 0.28, z);
    add('metal', new THREE.CylinderGeometry(0.045, 0.045, 0.1, 8), 0, 0.28, z, 1, 1, 1, 0, Math.PI / 2);
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI * 2) / 5;
      add('metal', new THREE.BoxGeometry(0.045, 0.025, 0.28), 0, 0.28, z, 1, 1, 1, a);
    }
  }
  panel(
    'body',
    [
      [-0.9, 0.47],
      [-0.88, 0.68],
      [-0.7, 0.78],
      [-0.12, 0.78],
      [0.04, 0.56],
      [-0.12, 0.43],
      [-0.64, 0.4],
    ],
    0.42,
  );
  panel(
    'body',
    [
      [0.35, 0.36],
      [0.33, 0.6],
      [0.41, 0.91],
      [0.47, 1.01],
      [0.61, 0.99],
      [0.7, 0.66],
      [0.63, 0.37],
    ],
    0.38,
  );
  ellipsoid('body', 0, 0.5, 0.7, 0.18, 0.12, 0.28);
  add('body', new THREE.BoxGeometry(0.4, 0.09, 0.68), 0, 0.33, 0.03);
  panel(
    'dark',
    [
      [-0.85, 0.8],
      [-0.78, 0.88],
      [-0.16, 0.88],
      [-0.08, 0.82],
      [-0.12, 0.79],
    ],
    0.4,
  );
  add('dark', new THREE.BoxGeometry(0.32, 0.035, 0.5), 0, 0.385, 0.04);
  add('metal', new THREE.CylinderGeometry(0.025, 0.025, 0.68, 6), 0.085, 0.64, 0.64, 1, 1, 1, -0.25);
  add('metal', new THREE.CylinderGeometry(0.025, 0.025, 0.68, 6), -0.085, 0.64, 0.64, 1, 1, 1, -0.25);
  ellipsoid('body', 0, 1.04, 0.57, 0.26, 0.105, 0.13);
  add('dark', new THREE.BoxGeometry(0.7, 0.055, 0.055), 0, 1.04, 0.57);
  ellipsoid('lens', 0, 1.065, 0.69, 0.135, 0.055, 0.025);
  for (const side of [-1, 1]) {
    add('metal', new THREE.CylinderGeometry(0.013, 0.013, 0.22, 5), side * 0.29, 1.16, 0.55, 1, 1, 1, 0, -side * 0.3);
    ellipsoid('dark', side * 0.325, 1.27, 0.55, 0.085, 0.055, 0.028);
    add('metal', new THREE.BoxGeometry(0.07, 0.055, 0.27), side * 0.245, 0.34, -0.36);
  }
  add('metal', new THREE.CylinderGeometry(0.05, 0.05, 0.44, 8), 0.23, 0.34, -0.58, 1, 1, 1, Math.PI / 2);
  add('dark', new THREE.BoxGeometry(0.18, 0.14, 0.035), 0, 0.52, -0.91);
  add('lens', new THREE.BoxGeometry(0.15, 0.08, 0.03), 0, 0.71, -0.87);
  return Object.fromEntries(
    Object.entries(parts).map(([key, list]) => {
      const triangles = list.map((g) => (g.index ? g.toNonIndexed() : g));
      const g = mergeGeometries(triangles);
      triangles.forEach((p, i) => {
        if (p !== list[i]) p.dispose();
      });
      list.forEach((p) => p.dispose());
      return [key, g];
    }),
  );
}
