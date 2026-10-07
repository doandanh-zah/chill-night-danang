import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MONSTER, PLAYER_SKINS } from './config.js';
import { glowTexture, patchLightmap } from './world.js';

const CLIP_PATTERNS = {
  idle: /idle/i,
  walk: /walk/i,
  run: /run/i,
  attack: /punch|attack/i,
  death: /death|die/i,
};

export async function loadHuman(onProgress) {
  const loader = new FBXLoader();
  const fbx = await loader.loadAsync('assets/models/human.fbx', (e) => e.total && onProgress?.(e.loaded / e.total));
  const texLoader = new THREE.TextureLoader();
  const skins = await Promise.all(
    PLAYER_SKINS.map(async (f) => {
      const t = await texLoader.loadAsync(`assets/models/${f}`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      return t;
    })
  );
  const clips = {};
  for (const [k, re] of Object.entries(CLIP_PATTERNS)) clips[k] = fbx.animations.find((a) => re.test(a.name)) || null;
  fbx.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fbx);
  const height = box.max.y - box.min.y;
  return { fbx, clips, skins, height, clipNames: fbx.animations.map((a) => a.name) };
}

class CharacterBase {
  constructor(human, targetHeight, widthScale) {
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(human.fbx);
    const s = targetHeight / human.height;
    this.model.scale.set(s * widthScale, s, s * widthScale);
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [k, clip] of Object.entries(human.clips)) if (clip) this.actions[k] = this.mixer.clipAction(clip);
    if (this.actions.death) {
      this.actions.death.setLoop(THREE.LoopOnce, 1);
      this.actions.death.clampWhenFinished = true;
    }
    if (this.actions.attack) this.actions.attack.setLoop(THREE.LoopRepeat, Infinity);
    this.current = null;
    this.head = null;
    this.model.traverse((o) => {
      if (o.isBone && !this.head && /head/i.test(o.name)) this.head = o;
      if (o.isMesh) {
        o.frustumCulled = false;
        o.castShadow = false;
      }
    });
    this.play('idle');
  }

  play(name, fade = 0.25, timeScale = 1) {
    const a = this.actions[name] || this.actions.idle;
    if (!a) return;
    a.timeScale = timeScale;
    if (this.current === a) return;
    a.reset().fadeIn(fade).play();
    if (this.current) this.current.fadeOut(fade);
    this.current = a;
  }

  update(dt) {
    this.mixer.update(dt);
  }
}

// Bone tweaks layered on top of every animation frame: stretched neck, long arms,
// oversized hands and a forward hunch turn the stock human into something wrong.
const MONSTER_BONES = {
  Neck: [1, 2.1, 1],
  Head: [0.82, 0.9, 0.82],
  LeftArm: [0.9, 1.35, 0.9],
  RightArm: [0.9, 1.35, 0.9],
  LeftForeArm: [0.9, 1.3, 0.9],
  RightForeArm: [0.9, 1.3, 0.9],
  LeftHand: [1.5, 1.7, 1.5],
  RightHand: [1.5, 1.7, 1.5],
};

export class MonsterView extends CharacterBase {
  constructor(human) {
    super(human, MONSTER.height, 0.72);
    // Unlit pure black: reads as a cut-out of nothing, even under the flashlight.
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.model.traverse((o) => {
      if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => mat) : mat;
    });
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
    });
    this.headTop = this.bones.HeadTop_End || null;
    const glow = glowTexture('255,250,235');
    const eyeMat = new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfffbea, fog: false });
    this.eyes = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const sp = new THREE.Sprite(eyeMat);
      sp.scale.setScalar(0.15);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), coreMat);
      g.add(sp, core);
      this.root.add(g);
      this.eyes.push(g);
    }
    this.twitch = 0;
    this.twitchAxis = new THREE.Euler();
    this.nextTwitch = 1;
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._hunch = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0, 0));
  }

  update(dt) {
    super.update(dt);
    for (const [name, sc] of Object.entries(MONSTER_BONES)) this.bones[name]?.scale.set(sc[0], sc[1], sc[2]);
    this.bones.Spine2?.quaternion.multiply(this._hunch);
    // Jerky head: brief random snaps layered on the animation.
    this.nextTwitch -= dt;
    if (this.nextTwitch <= 0) {
      this.nextTwitch = 0.6 + Math.random() * 2.2;
      this.twitch = 0.12 + Math.random() * 0.15;
      this.twitchAxis.set((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.2);
    }
    if (this.head && this.twitch > 0) {
      this.twitch -= dt;
      this._q.setFromEuler(this.twitchAxis);
      this.head.quaternion.multiply(this._q);
    }
    this.root.updateMatrixWorld(true);
    // Eyes sit on the face: between the head joint and the top of the skull, pushed
    // forward along the head's own facing so they follow twitches and the hunch.
    if (this.head && this.headTop) {
      const base = this.head.getWorldPosition(this._v);
      const top = this.headTop.getWorldPosition(this._v2);
      const up = top.clone().sub(base);
      const len = up.length();
      up.normalize();
      const face = base.addScaledVector(up, len * 0.58);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(this._q));
      fwd.addScaledVector(up, -fwd.dot(up));
      // Head bone axes vary; fall back to the body's facing if the guess is degenerate or backwards.
      const bodyFwd = new THREE.Vector3(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y));
      if (fwd.lengthSq() < 0.01) fwd.copy(bodyFwd);
      fwd.normalize();
      if (fwd.dot(bodyFwd) < 0) fwd.negate();
      const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
      for (let i = 0; i < 2; i++) {
        const p = face.clone().addScaledVector(fwd, len * 0.36).addScaledVector(side, (i ? 1 : -1) * len * 0.17);
        this.eyes[i].position.copy(this.root.worldToLocal(p));
      }
    }
  }
}

function nameTag(name, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '36px VT323, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  const w = Math.min(250, g.measureText(name).width + 24);
  g.fillRect(128 - w / 2, 10, w, 44);
  g.fillStyle = color;
  g.fillText(name, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(0.8, 0.2, 1);
  return s;
}

export class PlayerView extends CharacterBase {
  constructor(human, index, name, color, lmUniforms) {
    super(human, 1.75, 1);
    const skin = human.skins[index % human.skins.length];
    const mat = patchLightmap(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.85 }), lmUniforms);
    this.model.traverse((o) => {
      if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => mat) : mat;
    });
    this.tag = nameTag(name, color);
    this.tag.position.y = 2.05;
    this.root.add(this.tag);
    // Visible flashlight beam (cheap additive cone); the real SpotLight is pooled by the game.
    const coneGeo = new THREE.ConeGeometry(1.4, 7, 20, 1, true);
    coneGeo.translate(0, -3.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.beam.position.y = 1.45;
    this.root.add(this.beam);
  }
}
