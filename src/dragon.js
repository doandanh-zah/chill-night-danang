import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BRIDGE_MODEL } from './config.js';
import { DRAGON_AXIS } from './geography.js';

// The Dragon Bridge (Cầu Rồng) from the "SMS CAU RONG" model by lenhnvl (CC BY 4.0),
// placed with bridgeFrame() from level.js. Its LEDs cycle colours at night; when the
// last incense is lit it turns blood red and breathes fire from the head (east end).
export const LED_PALETTE = [
  [1.0, 0.68, 0.15],
  [0.15, 0.45, 1.0],
  [1.0, 0.12, 0.1],
  [0.7, 0.2, 1.0],
  [0.2, 1.0, 0.45],
  [1.0, 0.95, 0.85],
];

export async function loadBridgeModel(onProgress) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(BRIDGE_MODEL.url, (e) => e.total && onProgress?.(e.loaded / e.total));
  return gltf.scene;
}

// The source model uses CAD layer colours; map each layer to a believable material.
const GOLD = /^(than_rong|vay_rong|material)$/;
const CONCRETE = /^(be_tong_cau_to|be_tong_chan_rong|be_tong_chan_cau|bo_via)$/;

export class DragonBridge {
  constructor(world) {
    this.world = world;
    const level = world.level;
    const f = level.frame;
    this.ledColor = new THREE.Color(1, 0.7, 0.2);
    this.fire = false;
    this.fireLevel = 0;
    this.group = new THREE.Group();
    world.add(this.group);

    const t = world.tex;
    this.mat = new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 0.7, roughness: 0.35, emissive: new THREE.Color(1, 0.7, 0.2), emissiveIntensity: 0.55, side: THREE.DoubleSide });
    const mats = {
      gold: this.mat,
      concrete: world.mat({ map: t.concrete_color, normalMap: t.concrete_normal, color: 0xa29e96, side: THREE.DoubleSide }),
      asphalt: world.mat({ map: t.road_color, color: 0x6a6a6a, side: THREE.DoubleSide }),
      marking: world.mat({ color: 0xcfcfc5, roughness: 0.8, side: THREE.DoubleSide }),
      tile: world.mat({ color: 0x8a5040, roughness: 0.85, side: THREE.DoubleSide }),
      steel: world.mat({ color: 0x8c9196, metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }),
    };
    const pick = (name) => {
      if (GOLD.test(name)) return mats.gold;
      if (CONCRETE.test(name)) return mats.concrete;
      if (name === 'nhua_duong') return mats.asphalt;
      if (name === 'vach_ke_duong') return mats.marking;
      if (name === 'ach_do_lat_ngai_troi') return mats.tile;
      return mats.steel;
    };

    const model = t.bridgeModel.clone(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = pick(o.material?.name || '');
      o.frustumCulled = true;
    });
    // Centimetres → real metres, aligned to the two OSM carriageways.
    model.scale.set(f.k * 0.01, f.k * 0.01, BRIDGE_MODEL.kz * 0.01);
    model.rotation.z = f.theta;
    model.rotation.y = f.angle;
    model.position.set(f.offX, f.offY, f.offZ);
    this.group.add(model);
    model.updateMatrixWorld(true);

    // Find the head: the gold vertices furthest east.
    const v = new THREE.Vector3();
    let maxX = -Infinity;
    const pts = [];
    model.traverse((o) => {
      if (!o.isMesh || o.material !== this.mat) return;
      const pos = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 4000));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        pts.push(v.clone());
        if (v.x > maxX) maxX = v.x;
      }
    });
    const head = pts.filter((p) => p.x > maxX - 2.5);
    const top = head.reduce((a, p) => (p.y > a.y ? p : a), head[0] || new THREE.Vector3(f.deckX1, 3, f.zc));
    this.mouth = new THREE.Vector3(maxX + 0.3, Math.max(1.6, top.y - 0.6), head.length ? head.reduce((s,p)=>s+p.z,0)/head.length : top.z);

    // Fire: pooled additive sprites + a light that only burns when lit.
    this.fireLight = new THREE.PointLight(0xff7a20, 0, 30, 1.4);
    this.fireLight.position.copy(this.mouth);
    this.group.add(this.fireLight);
    this.particles = [];
    const fireMat = new THREE.SpriteMaterial({ map: t.glowWarm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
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

    // Fire bursts, like the weekend show.
    const burst = this.fire && t % 4 < 2.6;
    this.fireLevel += ((burst ? 1 : 0) - this.fireLevel) * Math.min(1, dt * 6);
    this.fireLight.intensity = this.fireLevel * (90 + Math.random() * 40);
    for (const p of this.particles) {
      if (p.life <= 0) {
        if (burst && Math.random() < 0.85) {
          p.life = 0.9 + Math.random() * 0.4;
          p.s.position.copy(this.mouth);
          const speed = 13 + Math.random() * 7, spread = (Math.random() - 0.5) * 2.2;
          p.v.set(DRAGON_AXIS.ux * speed - DRAGON_AXIS.uz * spread, 0.5 + Math.random() * 1.5, DRAGON_AXIS.uz * speed + DRAGON_AXIS.ux * spread);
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
