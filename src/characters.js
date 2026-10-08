import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MONSTER, PLAYER_SKINS } from './config.js';
import { patchLightmap } from './world.js';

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

// Ma nữ áo trắng: the stock human, slimmed and floating, in a white áo dài with long
// black hair hanging over her face. She glides rather than walks.
const GHOST_BONES = {
  Head: [0.92, 0.95, 0.92],
  LeftArm: [0.85, 1.12, 0.85],
  RightArm: [0.85, 1.12, 0.85],
  LeftForeArm: [0.85, 1.12, 0.85],
  RightForeArm: [0.85, 1.12, 0.85],
};

function ghostFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 150, 20, 128, 160, 150);
  grd.addColorStop(0, '#f4f1ea');
  grd.addColorStop(0.7, '#cfd2d0');
  grd.addColorStop(1, 'rgba(160,170,170,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(128, 160, 100, 140, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#050505';
  for (const x of [88, 168]) {
    g.beginPath();
    g.ellipse(x, 135, 24, 30, 0, 0, Math.PI * 2);
    g.fill();
  }
  // tears of something dark
  g.strokeStyle = 'rgba(20,0,0,0.85)';
  g.lineWidth = 5;
  for (const x of [84, 172]) {
    g.beginPath();
    g.moveTo(x, 160);
    g.bezierCurveTo(x - 4, 200, x + 6, 230, x, 280);
    g.stroke();
  }
  g.fillStyle = '#0a0000';
  g.beginPath();
  g.ellipse(128, 238, 26, 48, 0, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class MonsterView extends CharacterBase {
  constructor(human) {
    super(human, MONSTER.height, 0.86);
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.9, emissive: 0x2a2c30 });
    this.model.traverse((o) => {
      if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => skin) : skin;
    });
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
    });
    this.headTop = this.bones.HeadTop_End || null;
    this.hips = this.bones.Hips || null;

    const cloth = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.85, emissive: 0x30333a, side: THREE.DoubleSide, transparent: true, opacity: 0.94 });
    // Áo dài: a flared skirt plus the long front and back panels (tà áo).
    this.skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.36, 1, 18, 1, true), cloth);
    this.root.add(this.skirt);
    this.panels = [];
    for (const side of [1, -1]) {
      const geo = new THREE.PlaneGeometry(0.42, 1, 1, 6);
      geo.translate(0, -0.5, 0);
      const p = new THREE.Mesh(geo, cloth);
      this.root.add(p);
      this.panels.push({ mesh: p, side, base: geo.attributes.position.array.slice() });
    }

    // Hair: curtains of strands hanging straight down under gravity: over the face to
    // the chest, down the back to the waist, and a lock on each side.
    const hairMat = new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.DoubleSide });
    this.hair = new THREE.Group();
    this.front = [];
    const strand = (x, z, len, w, front) => {
      const geo = new THREE.PlaneGeometry(w, len, 1, 4);
      geo.translate(0, -len / 2 + 0.12, 0);
      const m = new THREE.Mesh(geo, hairMat);
      m.position.set(x, 0, z);
      m.userData = { phase: Math.random() * 6, x, z, front };
      this.hair.add(m);
      if (front) this.front.push(m);
      return m;
    };
    for (let i = 0; i < 7; i++) strand(-0.11 + i * 0.037, 0.15 + (i % 2) * 0.008, 0.72 + Math.random() * 0.12, 0.05, true);
    for (let i = 0; i < 9; i++) strand(-0.15 + i * 0.037, -0.13 - (i % 2) * 0.01, 0.95 + Math.random() * 0.15, 0.05, false).rotation.y = Math.PI;
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++) strand(sx * 0.15, -0.08 + i * 0.07, 0.8 + Math.random() * 0.1, 0.05, false).rotation.y = (sx * Math.PI) / 2;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), hairMat);
    cap.position.y = 0.06;
    this.hair.add(cap);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), new THREE.MeshBasicMaterial({ map: ghostFaceTexture(), transparent: true }));
    this.face.position.set(0, -0.02, 0.13);
    this.face.visible = false;
    this.hair.add(this.face);
    this.root.add(this.hair);

    this.revealed = false;
    this.speedFactor = 0;
    this.time = Math.random() * 10;
    this.twitch = 0;
    this.twitchAxis = new THREE.Euler();
    this.nextTwitch = 1;
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, 0.32));
  }

  // Jumpscare: the hair parts to show the face.
  reveal(on) {
    this.revealed = on;
    this.face.visible = on;
  }

  update(dt) {
    this.time += dt;
    super.update(dt);
    for (const [name, sc] of Object.entries(GHOST_BONES)) this.bones[name]?.scale.set(sc[0], sc[1], sc[2]);
    // Head hangs to one side; random snaps on top.
    this.bones.Neck?.quaternion.multiply(this._tilt);
    this.nextTwitch -= dt;
    if (this.nextTwitch <= 0) {
      this.nextTwitch = 0.8 + Math.random() * 2.5;
      this.twitch = 0.1 + Math.random() * 0.12;
      this.twitchAxis.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.3);
    }
    if (this.head && this.twitch > 0) {
      this.twitch -= dt;
      this._q.setFromEuler(this.twitchAxis);
      this.head.quaternion.multiply(this._q);
    }
    // Float and lean into the glide.
    const s = this.speedFactor;
    this.model.position.y = 0.16 + Math.sin(this.time * 1.4) * 0.05;
    this.model.rotation.x = s * 0.28;
    this.root.updateMatrixWorld(true);

    if (this.head) {
      const hp = this.root.worldToLocal(this.head.getWorldPosition(this._v));
      const top = this.headTop ? this.root.worldToLocal(this.headTop.getWorldPosition(this._v2)) : hp.clone().add(new THREE.Vector3(0, 0.3, 0));
      this.hair.position.copy(hp).lerp(top, 0.6);
      this.hair.rotation.set(0, this.twitch > 0 ? this.twitchAxis.y * 0.4 : 0, 0);
      for (const st of this.hair.children) {
        const u = st.userData;
        if (u.phase === undefined) continue;
        // Gentle sway; streams back when she rushes; the face curtain parts on reveal.
        st.rotation.x = Math.sin(this.time * 1.6 + u.phase) * 0.04 + (u.front ? -s * 0.5 : 0);
        st.position.x = u.x + (this.revealed && u.front ? Math.sign(u.x || 0.01) * 0.12 : 0);
        st.rotation.z = this.revealed && u.front ? Math.sign(u.x || 0.01) * 0.35 : 0;
      }
    }
    if (this.hips) {
      const hp = this.root.worldToLocal(this.hips.getWorldPosition(this._v));
      const h = Math.max(0.5, hp.y + 0.05);
      this.skirt.scale.set(1, h, 1);
      this.skirt.position.set(hp.x, h / 2 - 0.02, hp.z);
      for (const pnl of this.panels) {
        const m = pnl.mesh;
        m.position.set(hp.x, hp.y + 0.12, hp.z + pnl.side * 0.2);
        m.scale.y = h + 0.12;
        // Ripple the panel; it trails behind when gliding fast.
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const y = pnl.base[i * 3 + 1];
          const k = -y;
          pos.setZ(i, pnl.side * (k * k * 0.12) + Math.sin(this.time * 3 + y * 6 + pnl.side) * 0.04 * k - s * k * k * 0.5);
        }
        pos.needsUpdate = true;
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
