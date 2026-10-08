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
  c.width = 384; c.height = 512;
  const g = c.getContext('2d');
  // An uneven, smoke-stained face with a narrow jaw. The old round sockets and
  // flat white oval read as a symbol; mottled shadows keep features ambiguous.
  g.beginPath();
  g.moveTo(188, 24);
  g.bezierCurveTo(292, 26, 326, 115, 310, 252);
  g.bezierCurveTo(298, 331, 244, 439, 198, 465);
  g.bezierCurveTo(157, 455, 91, 353, 74, 279);
  g.bezierCurveTo(47, 145, 78, 29, 188, 24);
  g.closePath();
  const skin = g.createLinearGradient(50, 90, 318, 422);
  skin.addColorStop(0, '#626c68'); skin.addColorStop(0.42, '#a5aaa0');
  skin.addColorStop(0.7, '#858b82'); skin.addColorStop(1, '#454e4a');
  g.fillStyle = skin; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 170; i++) {
    const x = 43 + ((i * 73) % 283), y = 39 + ((i * 137) % 432);
    g.fillStyle = i % 3 ? 'rgba(29,36,34,0.055)' : 'rgba(184,184,158,0.07)';
    g.beginPath(); g.ellipse(x, y, 3 + i % 9, 5 + i % 11, i * 0.6, 0, Math.PI * 2); g.fill();
  }
  // Cheek/temple hollows and asymmetric sockets fade rather than round outlines.
  for (const [x, y, w, h] of [[115, 202, 55, 40], [263, 186, 49, 44], [91, 318, 30, 65], [275, 305, 26, 72]]) {
    const shade = g.createRadialGradient(x, y, 2, x, y, Math.max(w, h));
    shade.addColorStop(0, 'rgba(11,16,17,0.9)'); shade.addColorStop(1, 'rgba(27,34,31,0)');
    g.fillStyle = shade; g.beginPath(); g.ellipse(x, y, w, h, x < 180 ? -0.25 : 0.15, 0, Math.PI * 2); g.fill();
  }
  for (const [x, y, tilt] of [[116, 209, -0.14], [258, 195, 0.17]]) {
    g.save(); g.translate(x, y); g.rotate(tilt);
    g.fillStyle = '#080d0e'; g.beginPath();
    g.moveTo(-27, 2); g.quadraticCurveTo(-5, -11, 25, -3);
    g.quadraticCurveTo(4, 13, -27, 2); g.fill();
    g.fillStyle = 'rgba(145,155,146,0.35)';
    g.fillRect(-4, 3, 5, 1); g.restore();
  }
  g.strokeStyle = 'rgba(37,44,40,0.38)'; g.lineWidth = 2;
  for (const [x, y, end] of [[104, 224, 346], [273, 212, 311], [262, 224, 360]]) {
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 9, y + 41, x + 5, end - 35, x - 7, end); g.stroke();
  }
  // Unequal nasolabial folds and an off-centre gaping mouth, with soft edges.
  g.strokeStyle = 'rgba(36,42,37,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(186, 228); g.bezierCurveTo(174, 250, 163, 278, 172, 293); g.stroke();
  g.beginPath(); g.moveTo(204, 289); g.bezierCurveTo(244, 299, 256, 351, 245, 396); g.stroke();
  const mouthShadow = g.createRadialGradient(190, 370, 8, 193, 370, 68);
  mouthShadow.addColorStop(0, '#070a0a'); mouthShadow.addColorStop(0.55, '#111916'); mouthShadow.addColorStop(1, 'rgba(41,48,42,0)');
  g.fillStyle = mouthShadow; g.beginPath(); g.ellipse(191, 369, 48, 72, -0.1, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#070c0b'; g.beginPath(); g.moveTo(171, 319);
  g.bezierCurveTo(193, 306, 214, 325, 216, 351);
  g.bezierCurveTo(225, 391, 206, 425, 180, 414);
  g.bezierCurveTo(154, 389, 160, 343, 171, 319); g.fill();
  // Two indistinct tooth fragments, never a regular smiling row.
  g.fillStyle = 'rgba(124,130,110,0.35)';
  g.beginPath(); g.moveTo(173, 322); g.lineTo(179, 325); g.lineTo(178, 332); g.lineTo(173, 330); g.fill();
  g.beginPath(); g.moveTo(195, 323); g.lineTo(201, 327); g.lineTo(198, 334); g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Local visual framing metadata for the Game-owned lunge; no gameplay state.
export const MONSTER_REVEAL_FRAMING = Object.freeze({
  anchorMinY: 1.78,
  anchorMaxZ: 0.025,
  faceOffsetY: -0.025,
  faceOffsetZ: 0.17,
});

export class MonsterView extends CharacterBase {
  constructor(human) {
    super(human, MONSTER.height, 0.86);
    const skin = new THREE.MeshStandardMaterial({ color: 0xbec6bc, roughness: 0.95, emissive: 0x121a18 });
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
    for (let i = 0; i < 7; i++) strand(-0.11 + i * 0.037, 0.15 + (i % 2) * 0.008, 0.72 + Math.random() * 0.12, 0.026, true);
    for (let i = 0; i < 9; i++) strand(-0.15 + i * 0.037, -0.13 - (i % 2) * 0.01, 0.95 + Math.random() * 0.15, 0.029, false).rotation.y = Math.PI;
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++) strand(sx * 0.15, -0.08 + i * 0.07, 0.8 + Math.random() * 0.1, 0.029, false).rotation.y = (sx * Math.PI) / 2;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), hairMat);
    cap.position.set(0, 0.075, -0.045);
    this.hair.add(cap);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), new THREE.MeshStandardMaterial({ map: ghostFaceTexture(), transparent: true, alphaTest: 0.03, roughness: 1, color: 0xaeb8ae, emissive: 0x090c0b, side: THREE.DoubleSide }));
    this.face.position.set(0, MONSTER_REVEAL_FRAMING.faceOffsetY, MONSTER_REVEAL_FRAMING.faceOffsetZ);
    this.face.visible = false;
    this.hair.add(this.face);
    // The lower jaw is a shallow dimensional silhouette, separate from the
    // face plane. Hair initially hides it; reveal opens it in a delayed snap.
    const jawMat = new THREE.MeshStandardMaterial({ color: 0x6c776e, roughness: 1, emissive: 0x050806 });
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.07, 0.14);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 6), jawMat);
    chin.scale.set(1.7, 0.3, 0.25); chin.position.set(0, -0.102, -0.022);
    this.jaw.add(chin);
    for (const x of [-0.035, 0.035]) {
      const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.055, 6), jawMat);
      edge.position.set(x, -0.08, -0.022); edge.rotation.z = x > 0 ? -0.28 : 0.28;
      this.jaw.add(edge);
    }
    this.jaw.visible = false;
    this.hair.add(this.jaw);
    this.root.add(this.hair);
    this.ownedGeometries = new Set([this.skirt.geometry, ...this.panels.map((p) => p.mesh.geometry)]);
    this.hair.traverse((o) => { if (o.isMesh) this.ownedGeometries.add(o.geometry); });
    this.ownedMaterials = new Set([skin, cloth, hairMat, this.face.material, jawMat]);
    this.revealAge = 0;
    this.revealAmount = 0;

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
    this.revealAge = 0;
    this.face.visible = on;
    this.jaw.visible = on;
    if (!on) this.revealAmount = 0;
  }

  update(dt) {
    this.time += dt;
    this.revealAge += dt;
    this.revealAmount = this.revealed ? Math.min(1, this.revealAge / 0.18) : 0;
    const snap = this.revealed ? Math.max(0, Math.min(1, (this.revealAge - 0.09) / 0.13)) : 0;
    this.face.scale.y = 1 + snap * 0.11;
    this.jaw.rotation.x = -snap * 0.68;
    this.jaw.scale.y = 1 + snap * 0.18;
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
    // Game owns the .75 → .35 m root lunge. A positive full-body lean here
    // previously pushed the head through the camera during the real attack.
    this.model.rotation.x = this.revealed ? -0.08 : s * 0.28;
    // A held crooked posture follows the initial reveal, with one small recoil.
    this.model.rotation.z = this.revealed ? -0.11 + Math.sin(Math.min(this.revealAge, 0.5) * 17) * 0.025 : 0;
    this.root.updateMatrixWorld(true);

    if (this.head) {
      const hp = this.root.worldToLocal(this.head.getWorldPosition(this._v));
      const top = this.headTop ? this.root.worldToLocal(this.headTop.getWorldPosition(this._v2)) : hp.clone().add(new THREE.Vector3(0, 0.3, 0));
      this.hair.position.copy(hp).lerp(top, 0.6);
      // Attack clips may also translate the head locally. Bound the face anchor
      // in reveal mode: face z=.17 plus anchor≤.025 stays inside the root lunge.
      // This changes only local visual geometry, never host monster/root motion.
      if (this.revealed) {
        this.hair.position.z = Math.min(this.hair.position.z, MONSTER_REVEAL_FRAMING.anchorMaxZ);
        // The attack can bow its head below the camera near the end of the
        // lunge. Clamp the recomputed anchor, never accumulate an offset.
        this.hair.position.y = Math.max(this.hair.position.y, MONSTER_REVEAL_FRAMING.anchorMinY);
      }
      this.hair.rotation.set(this.revealAmount * -0.08, this.twitch > 0 && !this.revealed ? this.twitchAxis.y * 0.4 : 0, this.revealAmount * -0.1);
      for (const st of this.hair.children) {
        const u = st.userData;
        if (u.phase === undefined) continue;
        // Gentle sway; streams back when she rushes; the face curtain parts on reveal.
        st.rotation.x = Math.sin(this.time * 1.6 + u.phase) * 0.04 + (u.front ? -s * 0.15 : 0);
        st.position.x = u.x + (u.front ? Math.sign(u.x || 0.01) * 0.06 * this.revealAmount : 0);
        st.rotation.z = u.front ? Math.sign(u.x || 0.01) * 0.1 * this.revealAmount : 0;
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
  // B calls this from Game.destroy after scene.remove(mview.root). Shared FBX
  // mesh geometry/skin textures are deliberately retained for the next round.
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.face.material.map?.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedGeometries.clear();
    this.ownedMaterials.clear();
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
    this.bodyMaterial = mat;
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

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.bodyMaterial.dispose();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    // Sprite geometry is shared inside Three.js; only the owned beam is freed.
    this.beam.geometry.dispose();
    this.beam.material.dispose();
  }

}
