import * as THREE from 'three';
import { MAP } from './config.js';
import { scaleTexture } from './textures.js';

// The Dragon Bridge (Cầu Rồng): deck, piers, railings, and the golden dragon whose body
// arches over the roadway in three humps, head facing the sea on the east bank. Its LEDs
// cycle colours at night; when the last incense is lit it breathes fire.
export const LED_PALETTE = [
  [1.0, 0.68, 0.15],
  [0.15, 0.45, 1.0],
  [1.0, 0.12, 0.1],
  [0.7, 0.2, 1.0],
  [0.2, 1.0, 0.45],
  [1.0, 0.95, 0.85],
];

export function dragonPoints(level) {
  const b = level.bridge;
  const L = b.x1 - b.x0;
  const zm = (b.z0 + b.z1) / 2;
  const P = (x, y) => new THREE.Vector3(b.x0 + x, y, zm);
  return [
    P(-5.5, 0.45),
    P(-3.6, 1.5),
    P(-1.6, 0.95),
    P(L / 6, 6.4),
    P(L / 3, 0.95),
    P(L / 2, 6.6),
    P((2 * L) / 3, 0.95),
    P((5 * L) / 6, 6.4),
    P(L - 1, 2.4),
    P(L + 0.6, 5.3),
    P(L + 1.4, 7.0),
  ];
}

export class DragonBridge {
  constructor(world) {
    this.world = world;
    const level = world.level;
    const b = level.bridge;
    this.ledColor = new THREE.Color(1, 0.7, 0.2);
    this.fire = false;
    this.fireLevel = 0;
    this.group = new THREE.Group();
    world.add(this.group);
    const concrete = world.mat({ map: world.tex.concrete_color, normalMap: world.tex.concrete_normal, color: 0x8a877f });
    const steel = world.mat({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.35 });

    // Deck underside and piers.
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 1.3, b.z1 - b.z0), concrete);
    deck.position.set((b.x0 + b.x1) / 2, -0.66, (b.z0 + b.z1) / 2);
    this.group.add(deck);
    const L = b.x1 - b.x0;
    for (const f of [1 / 3, 2 / 3]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6, (b.z1 - b.z0) * 0.7), concrete);
      p.position.set(b.x0 + L * f, MAP.waterY - 2.4, (b.z0 + b.z1) / 2);
      this.group.add(p);
    }
    // Railings on both long edges.
    const railGeo = [];
    for (const z of [b.z0 + 0.12, b.z1 - 0.12]) {
      for (const y of [0.6, 1.1]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 0.06), steel);
        r.position.set(b.x0 + L / 2, y, z);
        railGeo.push(r);
      }
      for (let x = b.x0; x <= b.x1; x += 1.6) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.14, 0.08), steel);
        p.position.set(x, 0.57, z);
        railGeo.push(p);
      }
    }
    for (const r of railGeo) this.group.add(r);

    // Dragon body.
    const scales = scaleTexture();
    scales.repeat.set(200, 5);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xc9a227,
      metalness: 0.65,
      roughness: 0.4,
      emissive: new THREE.Color(1, 0.7, 0.2),
      emissiveMap: scales,
      emissiveIntensity: 0.9,
    });
    const curve = new THREE.CatmullRomCurve3(dragonPoints(level), false, 'centripetal');
    this.curve = curve;
    const body = new THREE.Mesh(new THREE.TubeGeometry(curve, 260, 0.62, 14), this.mat);
    this.group.add(body);
    // Dorsal spikes along the spine.
    const n = 80;
    const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.7, 5), this.mat, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const t = 0.04 + (i / n) * 0.9;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tan, up).normalize();
      const normal = new THREE.Vector3().crossVectors(side, tan).normalize();
      q.setFromUnitVectors(up, normal.clone().addScaledVector(tan, -0.5).normalize());
      m.compose(p.clone().addScaledVector(normal, 0.65), q, new THREE.Vector3(1, 1 - Math.abs(i / n - 0.5), 1));
      spikes.setMatrixAt(i, m);
    }
    this.group.add(spikes);
    // Tail tip.
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.4, 10), this.mat);
    const tp = curve.getPointAt(0);
    tail.position.copy(tp).add(new THREE.Vector3(-1.1, -0.05, 0));
    tail.rotation.z = Math.PI / 2 + 0.2;
    this.group.add(tail);

    // Head, facing +x (east, toward the sea).
    const head = new THREE.Group();
    const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0, mat = this.mat) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      head.add(o);
      return o;
    };
    add(new THREE.BoxGeometry(1.8, 1.15, 1.25), 0.5, 0, 0);
    add(new THREE.BoxGeometry(1.5, 0.6, 0.95), 1.8, -0.1, 0);
    add(new THREE.BoxGeometry(1.5, 0.22, 0.85), 1.65, -0.75, 0, 0, 0, -0.38);
    for (const z of [-0.42, 0.42]) {
      add(new THREE.ConeGeometry(0.12, 1.9, 6), -0.5, 0.95, z, z * 0.6, 0, 1.15);
      add(new THREE.ConeGeometry(0.09, 0.9, 5), 2.3, 0.35, z * 0.9, 0, 0, -0.9);
      for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.05, 0.25, 4), 1.4 + i * 0.25, -0.45, z * 0.95, Math.PI, 0, 0);
    }
    for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.18, 0.9, 5), -0.3 - i * 0.35, 0.35 - i * 0.1, 0, 0, 0, 1.0 + i * 0.12);
    // Whiskers
    const wmat = new THREE.MeshBasicMaterial({ color: 0xffd36a });
    for (const z of [-0.5, 0.5]) {
      const wc = new THREE.CatmullRomCurve3([new THREE.Vector3(2.4, -0.05, z * 0.8), new THREE.Vector3(2.9, 0.3, z * 1.8), new THREE.Vector3(3.2, -0.4, z * 2.6)]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(wc, 16, 0.03, 5), wmat));
    }
    const eyeMat = new THREE.SpriteMaterial({ map: world.tex.glowRed, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (const z of [-0.64, 0.64]) {
      const e = new THREE.Sprite(eyeMat);
      e.scale.setScalar(0.7);
      e.position.set(1.15, 0.25, z);
      head.add(e);
    }
    const end = curve.getPointAt(1);
    head.position.copy(end).add(new THREE.Vector3(0.2, 0.1, 0));
    this.group.add(head);
    this.mouth = head.position.clone().add(new THREE.Vector3(2.7, -0.45, 0));

    // Fire: pooled additive sprites + a light that only burns when lit.
    this.fireLight = new THREE.PointLight(0xff7a20, 0, 30, 1.4);
    this.fireLight.position.copy(this.mouth);
    this.group.add(this.fireLight);
    this.particles = [];
    const fireMat = new THREE.SpriteMaterial({ map: world.tex.glowWarm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (let i = 0; i < 120; i++) {
      const s = new THREE.Sprite(fireMat.clone());
      s.visible = false;
      this.group.add(s);
      this.particles.push({ s, life: 0, v: new THREE.Vector3() });
    }
    this.lastT = 0;
  }

  setFire(on) {
    this.fire = on;
  }

  update(t) {
    const dt = Math.min(0.05, t - this.lastT);
    this.lastT = t;
    // LED cycle; blood red pulse once the dragon is awake.
    if (this.fire) {
      const p = 0.6 + Math.sin(t * 5) * 0.4;
      this.ledColor.setRGB(1 * p, 0.08 * p, 0.04 * p);
    } else {
      const seg = (t / 6) % LED_PALETTE.length;
      const i = Math.floor(seg);
      const f = THREE.MathUtils.smoothstep(seg - i, 0.7, 1);
      const a = LED_PALETTE[i];
      const b = LED_PALETTE[(i + 1) % LED_PALETTE.length];
      this.ledColor.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    }
    this.mat.emissive.copy(this.ledColor);
    this.mat.emissiveMap.offset.x = -t * 0.08;

    // Fire bursts: like the weekend show, in pulses.
    const burst = this.fire && t % 4 < 2.6;
    this.fireLevel += ((burst ? 1 : 0) - this.fireLevel) * Math.min(1, dt * 6);
    this.fireLight.intensity = this.fireLevel * (90 + Math.random() * 40);
    for (const p of this.particles) {
      if (p.life <= 0) {
        if (burst && Math.random() < 0.85) {
          p.life = 0.9 + Math.random() * 0.4;
          p.s.position.copy(this.mouth);
          p.v.set(13 + Math.random() * 7, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2.2);
          p.s.visible = true;
        } else {
          p.s.visible = false;
          continue;
        }
      }
      p.life -= dt;
      p.s.position.addScaledVector(p.v, dt);
      p.v.y += dt * 2.5;
      const k = 1 - p.life / 1.3;
      p.s.scale.setScalar(0.35 + k * 2.6);
      p.s.material.opacity = Math.max(0, 1 - k) * 0.9;
      p.s.material.color.setRGB(1, 0.85 - k * 0.6, 0.4 - k * 0.4);
    }
  }
}
