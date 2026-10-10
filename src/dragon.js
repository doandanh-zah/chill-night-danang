import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BRIDGE_MODEL } from './config.js';
import { DRAGON_AXIS } from './geography.js';
import { buildDragonHead, DRAGON_HEAD_START, maskDragonEmissionAboveDeck } from './dragon-head.js';

// The Dragon Bridge (Cầu Rồng) from the "SMS CAU RONG" model by lenhnvl (CC BY 4.0),
// Yellow paint stays fixed; subtle LEDs above the roadway cycle independently
// of the fire show at the head (east end).
export const LED_PALETTE = [
  [1.0, 0.68, 0.15],
  [0.12, 1.0, 0.25],
  [0.12, 0.38, 1.0],
];
export const LED_HOLD_SECONDS = 12;
export const LED_FADE_SECONDS = 3;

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
    this.ledColor = new THREE.Color(...LED_PALETTE[0]);
    this.fire = false;
    this.fireLevel = 0;
    this.group = new THREE.Group();
    world.add(this.group);

    const t = world.tex;
    this.mat = new THREE.MeshStandardMaterial({ color: 0xe8b72c, metalness: 0.25, roughness: 0.55, emissive: this.ledColor.clone(), emissiveIntensity: 0.14, side: THREE.DoubleSide });
    // The CAD dragon curves below the road. Mask emission by deck clearance,
    // including fragments of triangles that cross the roadway height.
    maskDragonEmissionAboveDeck(this.mat);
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

    const originalHeadBounds = new THREE.Box3();
    // Own the extra attribute per World; leave the cached GLB intact for replay.
    model.traverse((o) => {
      if (!o.isMesh || o.material !== this.mat) return;
      o.geometry = o.geometry.clone();
      const pos = o.geometry.attributes.position;
      const clearance = new Float32Array(pos.count);
      const along = new Float32Array(pos.count);
      const vertex = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        vertex.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        along[i] = f.local(vertex.x, vertex.z).s;
        const s = THREE.MathUtils.clamp(along[i], f.start, f.end);
        const deck = f.world(s);
        clearance[i] = vertex.y - f.heightAt(deck.x, deck.z);
      }
      o.geometry.setAttribute('dragonDeckClearance', new THREE.BufferAttribute(clearance, 1));
      // The CAD head is a separate island beyond 268.388 m. Remove only its
      // triangles from this World-owned clone; keep the original neck/body.
      const index = o.geometry.index;
      const kept = [];
      let removed = 0;
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        const a = index ? index.getX(i) : i;
        const b = index ? index.getX(i + 1) : i + 1;
        const c = index ? index.getX(i + 2) : i + 2;
        if (Math.min(along[a], along[b], along[c]) >= DRAGON_HEAD_START) {
          removed++;
          for (const j of [a,b,c]) {
            vertex.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld);
            const local=f.local(vertex.x,vertex.z);
            originalHeadBounds.expandByPoint(new THREE.Vector3(local.s,vertex.y,local.d));
          }
        }
        else kept.push(a, b, c);
      }
      if (removed) o.geometry.setIndex(kept);
      o.geometry.userData.replacedHeadTriangles = removed;
    });

    this.head = buildDragonHead(f, this.ledColor, originalHeadBounds);
    this.group.add(this.head.group);
    this.mouth = this.head.mouth;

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
    const duration = LED_HOLD_SECONDS + LED_FADE_SECONDS;
    const cycle = duration * LED_PALETTE.length;
    const phase = ((t % cycle) + cycle) % cycle;
    const i = Math.floor(phase / duration);
    const blend = THREE.MathUtils.smoothstep(phase % duration, LED_HOLD_SECONDS, duration);
    const a = LED_PALETTE[i], b = LED_PALETTE[(i + 1) % LED_PALETTE.length];
    this.ledColor.setRGB(...a.map((c, channel) => c + (b[channel] - c) * blend));
    this.mat.emissive.copy(this.ledColor);
    this.head.ledMaterial.emissive.copy(this.ledColor);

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
