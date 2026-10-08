import * as THREE from 'three';
import { MAP, CELL } from './config.js';
import { skylineTexture, glowTexture } from './textures.js';
import { mulberry32 } from './rng.js';

// Night sky, moon, far districts that still have power, Sơn Trà mountain to the
// north-east, and the lit Han River Bridge / Trần Thị Lý bridge up and down the river.
export function buildSky(parent, level) {
  const g = new THREE.Group();
  parent.add(g);
  const cx = level.size.x / 2;
  const cz = level.size.z / 2;
  const rng = mulberry32(level.seed ^ 0x5ca1e);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 zen = vec3(0.006, 0.01, 0.025);
          vec3 hor = vec3(0.05, 0.06, 0.1);
          vec3 glow = vec3(0.16, 0.09, 0.05);
          vec3 c = mix(hor, zen, smoothstep(0.0, 0.45, h));
          c += glow * exp(-max(h, 0.0) * 14.0);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  sky.position.set(cx, 0, cz);
  sky.renderOrder = -10;
  g.add(sky);

  // Stars
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = rng() * Math.PI * 2;
    const y = 0.15 + rng() * 0.85;
    const r = Math.sqrt(1 - y * y);
    starPos.push(cx + Math.cos(a) * r * 400, y * 400, cz + Math.sin(a) * r * 400);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));

  // Moon
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('220,230,255'), fog: false, depthWrite: false, transparent: true }));
  moon.scale.setScalar(70);
  moon.position.set(cx - 160, 210, cz - 300);
  g.add(moon);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0xe9eefc, fog: false }));
  disc.position.copy(moon.position);
  disc.lookAt(cx, 0, cz);
  g.add(disc);
  const hemi = new THREE.HemisphereLight(0x3c4a6e, 0x0a0806, 0.55);
  g.add(hemi);

  // Far skyline: lit towers outside the blackout.
  const tex = skylineTexture();
  const skyMat = new THREE.MeshBasicMaterial({ map: tex, fog: false, color: 0x9a9a9a });
  const riverX0 = MAP.riverX0 * CELL - 4;
  const riverX1 = (MAP.riverX1 + 1) * CELL + 4;
  const towers = [];
  for (let i = 0; i < 160; i++) {
    const a = rng() * Math.PI * 2;
    const d = 130 + rng() * 140;
    const x = cx + Math.cos(a) * d * 1.2;
    const z = cz + Math.sin(a) * d;
    if (x > riverX0 - 10 && x < riverX1 + 10) continue; // keep the river corridor open
    const w = 10 + rng() * 22;
    const h = 14 + rng() * (rng() < 0.15 ? 90 : 40);
    towers.push([x, z, w, h]);
  }
  for (const [x, z, w, h] of towers) {
    const geo = new THREE.BoxGeometry(w, h, w);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 20), uv.getY(i) * (h / 40));
    const m = new THREE.Mesh(geo, skyMat);
    m.position.set(x, h / 2 - 2, z);
    g.add(m);
    if (h > 60) {
      const blink = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('255,40,40'), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
      blink.scale.setScalar(5);
      blink.position.set(x, h, z);
      g.add(blink);
    }
  }

  // Sơn Trà peninsula: dark ridge to the north-east.
  const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x04060a, fog: false });
  for (const [x, z, r, h] of [
    [cx + 230, cz - 260, 120, 70],
    [cx + 320, cz - 210, 90, 95],
    [cx + 150, cz - 300, 80, 45],
  ]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), ridgeMat);
    m.position.set(x, h / 2 - 3, z);
    m.scale.z = 0.6;
    g.add(m);
  }

  // Bridges up and down the river, still lit.
  const lights = new THREE.SpriteMaterial({ map: glowTexture('255,220,160'), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
  const blue = new THREE.SpriteMaterial({ map: glowTexture('120,170,255'), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
  const bridgeAt = (z, mat, pylon) => {
    for (let x = riverX0 - 20; x <= riverX1 + 20; x += 3) {
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(2.4);
      s.position.set(x, 4, z);
      g.add(s);
    }
    if (pylon) {
      for (let i = 0; i < 18; i++) {
        const s = new THREE.Sprite(mat);
        s.scale.setScalar(2);
        s.position.set((riverX0 + riverX1) / 2 + Math.sin(i * 0.2) * 3, 4 + i * 3, z);
        g.add(s);
      }
    }
  };
  bridgeAt(-170, lights, false); // Cầu Sông Hàn
  bridgeAt(level.size.z + 170, blue, true); // Cầu Trần Thị Lý

  return g;
}
