import { realismModel, fitRealismModel } from './realism-assets.js';
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MONSTER, PLAYER_OUTFITS } from './config.js';
import { patchLightmap } from './world.js';

const CLIP_PATTERNS = {
  idle: /idle/i,
  walk: /walk/i,
  run: /run/i,
  attack: /punch|attack/i,
  death: /death|die/i,
};

// Palette rows of the stock human texture (v measured from the top, 32 rows).
const PALETTE_ROWS = { skin: [0, 6], brows: [6, 11], hair: [11, 17], shirt: [17, 23], trousers: [23, 29], shoes: [29, 32] };
const FOOT_BONES = /^(Left|Right)(Foot|ToeBase|Toe_End|Leg)$/;

function outfitTexture(o) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const fill = { ...o, brows: '#151210' };
  for (const [k, [a, b]] of Object.entries(PALETTE_ROWS)) {
    g.fillStyle = fill[k];
    g.fillRect(0, a, 32, b - a);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

// The stock model is barefoot: its feet and ankles sample the skin row. Point
// those vertices at the shoe row instead (shared geometry, done once).
function shoeFeet(fbx) {
  fbx.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const { uv, skinIndex, skinWeight } = m.geometry.attributes;
    const bones = m.skeleton.bones;
    const shoeV = 1 - (PALETTE_ROWS.shoes[0] + 1.5) / 32;
    for (let i = 0; i < uv.count; i++) {
      if ((1 - uv.getY(i)) * 32 >= PALETTE_ROWS.skin[1]) continue;
      let best = 0, bw = -1;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > bw) (bw = w), (best = skinIndex.getComponent(i, k));
      }
      if (FOOT_BONES.test(bones[best]?.name ?? '')) uv.setY(i, shoeV);
    }
    uv.needsUpdate = true;
  });
}

export async function loadHuman(onProgress) {
  const loader = new FBXLoader();
  const fbx = await loader.loadAsync('assets/models/human.fbx', (e) => e.total && onProgress?.(e.loaded / e.total));
  shoeFeet(fbx);
  const skins = PLAYER_OUTFITS.map(outfitTexture);
  const clips = {};
  for (const [k, re] of Object.entries(CLIP_PATTERNS)) clips[k] = fbx.animations.find((a) => re.test(a.name)) || null;
  fbx.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fbx);
  const height = box.max.y - box.min.y;
  const legacy = { fbx, clips, skins, height, clipNames: fbx.animations.map((a) => a.name) };
  const loadRealistic = async role => {
    const gltf = await new GLTFLoader().loadAsync(`assets/models/realism/${role}.glb`);
    const clips = {};
    for (const [key, pattern] of Object.entries(CLIP_PATTERNS)) clips[key] = gltf.animations.find(a => pattern.test(a.name)) || null;
    const mixer = new THREE.AnimationMixer(gltf.scene);
    mixer.clipAction(clips.idle).play(); mixer.update(0);
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
    return { fbx: gltf.scene, clips, skins, height: box.max.y-box.min.y,
      realistic: true, floor: box.min.y, clipNames: gltf.animations.map(a => a.name) };
  };
  const [player, ghost] = await Promise.all(['player', 'ghost'].map(loadRealistic));
  return { ...player, legacy, ghost };

}

class CharacterBase {
  constructor(human, targetHeight, widthScale) {
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(human.fbx);
    const s = targetHeight / human.height;
    this.model.scale.set(s * widthScale, s, s * widthScale);
    this.model.position.y = -(human.floor || 0) * s;
    this.baseY = this.model.position.y;
    this.realistic = !!human.realistic;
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

// MPFB female apparition with white clothing and animated long robe panels.
// The robe is an interpretation, not a scanned traditional garment.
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
    super(human.ghost || human.legacy || human, MONSTER.height, 0.86);
    const skin = new THREE.MeshStandardMaterial({ color: 0xbec6bc, roughness: 0.95, emissive: 0x121a18 });
    const bodyMaterials = new Set([skin]);
    const converted = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      const convert = original => {
        if (!this.realistic) return skin;
        if (!converted.has(original)) {
          const m = original.clone();
          if (/casualsuit|shoes/i.test(m.name)) {
            m.map = null; m.color.set(0xb7bab1); m.roughness = .96;
          } else if (/body|skin|asian/i.test(m.name)) { m.color.set(0x81988a); m.roughness = .92; }
          else if (/long01/i.test(m.name)) m.color.set(0x171b19);
          converted.set(original, m); bodyMaterials.add(m);
        }
        return converted.get(original);
      };
      o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
    });
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
    });
    this.headTop = this.bones.HeadTop_End || null;
    this.hips = this.bones.Hips || null;

    const cloth = new THREE.MeshStandardMaterial({ color: 0xb7bab1, roughness: 0.95, emissive: 0x080a09, side: THREE.DoubleSide });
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
    cap.visible = !this.realistic;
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
    this.hair.visible = !this.realistic; // MPFB supplies fitted hair and a dimensional face.
    this.root.add(this.hair);
    this.ownedGeometries = new Set([this.skirt.geometry, ...this.panels.map((p) => p.mesh.geometry)]);
    this.hair.traverse((o) => { if (o.isMesh) this.ownedGeometries.add(o.geometry); });
    this.ownedMaterials = new Set([...bodyMaterials, cloth, hairMat, this.face.material, jawMat]);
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
    if (!this.realistic) for (const [name, sc] of Object.entries(GHOST_BONES)) this.bones[name]?.scale.set(sc[0], sc[1], sc[2]);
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
    this.model.position.y = this.baseY + 0.16 + Math.sin(this.time * 1.4) * 0.05;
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

// ---------------- procedural posing for survivors ----------------
// All maths in world space on top of whatever clip just played, so the Mixamo
// bind pose never matters. Survivor models are uniformly scaled; the crouch
// squash is the one approximation.
const _v = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3());
const _r = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()); // reach() only
const _q = new THREE.Quaternion(),
  _pq = new THREE.Quaternion(),
  _wq = new THREE.Quaternion();
const FLIP_Y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function setWorldQuat(bone, q) {
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(q));
  bone.updateMatrixWorld(true);
}

// Turn a bone (about its own origin) so world direction `from` becomes `to`.
function turnBone(bone, from, to, amount = 1) {
  _q.setFromUnitVectors(from, to);
  if (amount < 1) _q.slerp(_wq.identity(), 1 - amount);
  bone.getWorldQuaternion(_wq);
  setWorldQuat(bone, _wq.premultiply(_q));
}

function spinBone(bone, axis, angle) {
  _q.setFromAxisAngle(axis, angle);
  bone.getWorldQuaternion(_wq);
  setWorldQuat(bone, _wq.premultiply(_q));
}

// Analytic two-bone IK: put `end` on `target`, bending toward `pole`.
function reach(upper, lower, end, target, pole) {
  const [A, B, C, dir, perp, Bt] = _r;
  upper.getWorldPosition(A);
  lower.getWorldPosition(B);
  end.getWorldPosition(C);
  const l1 = A.distanceTo(B),
    l2 = B.distanceTo(C);
  dir.subVectors(target, A);
  const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-3, dir.length()));
  dir.normalize();
  perp.subVectors(pole, A);
  perp.addScaledVector(dir, -perp.dot(dir));
  if (perp.lengthSq() < 1e-8) {
    perp.subVectors(B, A);
    perp.addScaledVector(dir, -perp.dot(dir));
  }
  perp.normalize();
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  Bt.copy(A).addScaledVector(dir, cosA * l1).addScaledVector(perp, Math.sqrt(1 - cosA * cosA) * l1);
  turnBone(upper, B.sub(A).normalize(), Bt.sub(A).normalize());
  lower.getWorldPosition(B);
  end.getWorldPosition(C);
  turnBone(lower, C.sub(B).normalize(), A.addScaledVector(dir, d).sub(B).normalize());
}

// Soft volumetric flashlight beam: bright near the lens, gone by the tip, and
// faded at the silhouette so it reads as lit dust rather than a solid cone.
const BEAM_LEN = 6;
function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xffe6bd) }, uStrength: { value: 0.16 }, uLen: { value: BEAM_LEN } },
    vertexShader: /* glsl */ `
      uniform float uLen;
      varying float vT; varying vec3 vN; varying vec3 vV; varying float vDist;
      void main() {
        vT = position.z / uLen;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = cameraPosition - wp.xyz;
        vDist = length(vV);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength;
      varying float vT; varying vec3 vN; varying vec3 vV; varying float vDist;
      void main() {
        float facing = abs(dot(normalize(vN), vV / vDist));
        float along = smoothstep(0.0, 0.05, vT) * pow(1.0 - vT, 2.2);
        float far = 1.0 - smoothstep(16.0, 36.0, vDist);
        // Close to the camera the cone wall fills the screen; let it thin out.
        float near = smoothstep(0.4, 2.2, vDist);
        gl_FragColor = vec4(uColor * uStrength * pow(facing, 2.5) * along * far * near, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

let glowTex = null;
function lensGlow() {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,246,225,1)');
    r.addColorStop(0.18, 'rgba(255,226,170,0.55)');
    r.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
    glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return glowTex;
}

const HEAD_SCALE = 0.87; // the stock human is cartoon-proportioned (≈5.5 heads tall)

export class PlayerView extends CharacterBase {
  constructor(human, index, name, color, lmUniforms) {
    super(human, 1.75, 1);
    const skin = human.skins[index % human.skins.length];
    const mat = patchLightmap(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.85 }), lmUniforms);
    this.bodyMaterials = new Set();
    const converted = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      const convert = original => {
        if (!human.realistic) return mat;
        if (!converted.has(original)) {
          const m = patchLightmap(original.clone(), lmUniforms);
          // Preserve the photographed garment texture while distinguishing teammates.
          if (/casualsuit/.test(m.name)) m.color.multiply(new THREE.Color(PLAYER_OUTFITS[index % PLAYER_OUTFITS.length].shirt)).lerp(new THREE.Color(0xffffff), .32);
          converted.set(original, m); this.bodyMaterials.add(m);
        }
        return converted.get(original);
      };
      o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
    });
    if (human.realistic) mat.dispose(); else this.bodyMaterials.add(mat);
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
    });
    this.fingerRest = new Map();
    if (this.realistic) for (const [name, bone] of Object.entries(this.bones)) {
      if (/Hand(Index|Middle|Ring|Pinky|Thumb)[123]$/.test(name)) this.fingerRest.set(name, bone.quaternion.clone());
    }
    this.tag = nameTag(name, color);
    this.tag.position.y = 2.05;
    this.root.add(this.tag);

    // Hand torch: a short dark body with a warm lens and glow.
    this.torch = new THREE.Group();
    this.torchMats = [
      new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.45, metalness: 0.6 }),
      new THREE.MeshBasicMaterial({ color: 0xfff3da }),
      new THREE.SpriteMaterial({ map: lensGlow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    ];
    this.torchGeos = [new THREE.CylinderGeometry(0.019, 0.025, 0.17, 10).rotateX(Math.PI / 2), new THREE.CircleGeometry(0.021, 12)];
    this.torch.add(new THREE.Mesh(this.torchGeos[0], this.torchMats[0]));
    const lens = new THREE.Mesh(this.torchGeos[1], this.torchMats[1]);
    lens.position.z = 0.086;
    this.torch.add(lens);
    const scannedTorch = realismModel('torch', params => patchLightmap(new THREE.MeshStandardMaterial(params), lmUniforms));
    if (scannedTorch) {
      const fitted = fitRealismModel(scannedTorch, [.078, .044, .18]);
      fitted.position.y = -.022;
      this.torch.clear();
      this.torch.add(fitted);
      scannedTorch.traverse(o => {
        if (o.isMesh) {
          this.torchGeos.push(o.geometry);
          this.torchMats.push(...(Array.isArray(o.material) ? o.material : [o.material]));
        }
      });
    }
    this.root.add(this.torch);
    this.glow = new THREE.Sprite(this.torchMats[2]);
    this.root.add(this.glow);

    // Visible beam (the real SpotLight is pooled by the game). Apex at the
    // origin, opening along +z.
    const coneGeo = new THREE.ConeGeometry(0.85, BEAM_LEN, 28, 1, true);
    coneGeo.translate(0, -BEAM_LEN / 2, 0);
    coneGeo.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(coneGeo, beamMaterial());
    this.beam.frustumCulled = false;
    this.root.add(this.beam);

    this.hold = 0; // 0 = arm free with the clip, 1 = torch raised
    this.last = null;
    this.speed = 0;
    this.lightOrigin = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
  }

  // Per-frame pose. s = {x, y, z, yaw, pitch, crouch, flash, bike, eye, dt}.
  // bike is QuestProps' bike view when riding. Returns true when a light shines
  // from lightOrigin along lightDir.
  pose(s) {
    const dt = s.dt;
    const b = this.bones;
    if (this.last) {
      const sp = Math.hypot(s.x - this.last.x, s.z - this.last.z) / Math.max(dt, 1e-4);
      this.speed = this.speed * 0.85 + sp * 0.15;
    } else this.last = new THREE.Vector3();
    this.last.set(s.x, 0, s.z);
    const riding = !!s.bike;
    const k = riding ? 1 : s.crouch ? 0.72 : 1;
    this.model.scale.y = this.model.scale.x * k;

    if (riding) {
      this.play('idle', 0.3);
      super.update(dt);
      this.ride(s);
    } else {
      this.root.position.set(s.x, s.y, s.z);
      this.root.quaternion.setFromAxisAngle(this.root.up, s.yaw + Math.PI);
      if (this.speed > 3.9) this.play('run', 0.2, 1);
      else if (this.speed > 0.3) this.play('walk', 0.2, s.crouch ? 0.6 : Math.min(1.4, this.speed / 2.4));
      else this.play('idle', 0.3);
      super.update(dt);
      this.root.updateMatrixWorld(true);
      this.relaxArms();
      this.lookAround(s.yaw, s.pitch, s.yaw);
    }
    b.Head?.scale.setScalar(this.realistic ? 1 : HEAD_SCALE);

    // The torch comes up when switched on and goes back down to swing.
    this.hold += ((s.flash && !riding ? 1 : 0) - this.hold) * Math.min(1, dt * 6);
    if (!riding && this.hold > 0.01) this.holdTorch(s);
    if (this.realistic) {
      this.gripHand('Left', riding ? 1 : .08);
      this.gripHand('Right', riding ? 1 : this.hold);
    }
    this.torch.visible = !riding && this.hold > 0.3;
    const lit = riding || (s.flash && this.hold > 0.6);
    this.beam.visible = this.glow.visible = lit;
    if (!lit) return false;

    // Beam and glow in root space from the world origin/direction.
    const o = _v[6].copy(this.lightOrigin),
      d = _v[7].copy(this.lightDir);
    this.root.worldToLocal(o);
    this.root.getWorldQuaternion(_wq).invert();
    d.applyQuaternion(_wq);
    this.beam.position.copy(o);
    this.beam.quaternion.setFromUnitVectors(Z_AXIS, d);
    this.glow.position.copy(o).addScaledVector(d, 0.01);
    // The lens only glares at people it points toward.
    const toEye = _v[5].subVectors(s.eye, this.lightOrigin);
    const dist = toEye.length();
    const facing = Math.max(0, toEye.dot(this.lightDir) / Math.max(dist, 1e-3));
    this.torchMats[2].opacity = 0.15 + facing * facing * 0.85;
    this.glow.scale.setScalar((riding ? 0.32 : 0.22) * (0.6 + facing * 0.8));
    this.beam.material.uniforms.uStrength.value = riding ? 0.13 : 0.16;
    return true;
  }

  // Finger tracks are absent in the stock motions. Always rebuild from the
  // imported rest pose so a held grip cannot accumulate across frames.
  gripHand(side, amount) {
    for (const [name, rest] of this.fingerRest) {
      if (!name.startsWith(side)) continue;
      const bone = this.bones[name];
      const thumb = name.includes('Thumb');
      const joint = Number(name.at(-1));
      bone.quaternion.copy(rest);
      bone.rotateX(amount * (thumb ? .3 : joint === 1 ? .85 : 1.15));
    }
    this.bones[side+'Hand']?.updateMatrixWorld(true);
  }

  // Idle/walk clips hold the arms out like a wrestler; tuck them in a little.
  relaxArms() {
    if (this.realistic) return; // MPFB clips already have a relaxed arm posture.
    const b = this.bones;
    const fwd = _v[0].set(0, 0, 1).applyQuaternion(this.root.quaternion);
    for (const [arm, sign] of [
      [b.LeftArm, 1],
      [b.RightArm, -1],
    ])
      if (arm) spinBone(arm, fwd, sign * 0.22);
  }

  // Head (and a little neck) follow where the player is looking.
  lookAround(yaw, pitch, bodyYaw) {
    const b = this.bones;
    if (!b.Head || !b.Neck) return;
    let dy = yaw - bodyYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    dy = Math.max(-1.1, Math.min(1.1, dy));
    const up = _v[0].set(0, 1, 0).applyQuaternion(this.root.quaternion);
    spinBone(b.Neck, up, dy * 0.4);
    spinBone(b.Head, up, dy * 0.6);
    const right = _v[1].set(-1, 0, 0).applyQuaternion(this.root.quaternion);
    spinBone(b.Head, right, Math.max(-0.6, Math.min(0.5, pitch)) * 0.7);
  }

  lookDir(yaw, pitch, out) {
    return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  // Right hand holds the torch out in front of the chest, aimed where the
  // player looks; blended with the clip so it can come up and go down.
  holdTorch(s) {
    const b = this.bones;
    if (!b.RightArm || !b.RightForeArm || !b.RightHand) return;
    const look = this.lookDir(s.yaw, Math.max(-0.7, Math.min(0.7, s.pitch)), _v[2]);
    const q = this.root.quaternion;
    const right = _v[3].set(-1, 0, 0).applyQuaternion(q);
    const down = _v[4].set(0, -1, 0);
    const animArm = b.RightArm.quaternion.clone(),
      animFore = b.RightForeArm.quaternion.clone();
    const sh = b.RightArm.getWorldPosition(new THREE.Vector3());
    const target = sh.clone().addScaledVector(look, 0.42).addScaledVector(right, -0.07).addScaledVector(down, 0.12);
    const pole = sh.clone().addScaledVector(down, 0.6).addScaledVector(right, 0.5).addScaledVector(look, -0.2);
    reach(b.RightArm, b.RightForeArm, b.RightHand, target, pole);
    if (this.hold < 0.999) {
      b.RightArm.quaternion.copy(animArm).slerp(b.RightArm.quaternion, this.hold);
      b.RightForeArm.quaternion.copy(animFore).slerp(b.RightForeArm.quaternion, this.hold);
      b.RightArm.updateMatrixWorld(true);
    }
    // Torch in the fist, pointing along the look direction.
    const wrist = b.RightHand.getWorldPosition(_v[5]);
    const elbow = b.RightForeArm.getWorldPosition(_v[6]);
    const fist = wrist.clone().addScaledVector(wrist.clone().sub(elbow).normalize(), 0.07);
    const lens = fist.clone().addScaledVector(look, 0.09);
    this.lightOrigin.copy(lens);
    this.lightDir.copy(look);
    this.torch.position.copy(this.root.worldToLocal(fist));
    this.torch.quaternion.setFromUnitVectors(Z_AXIS, look.clone().applyQuaternion(this.root.getWorldQuaternion(_wq).invert()));
  }

  // Seated on a QuestProps bike: hips on the saddle, hands on the grips, feet
  // on the turning pedals, torso leaning in, head up toward the road.
  ride(s) {
    const bk = s.bike;
    const b = this.bones;
    bk.group.updateMatrixWorld(true);
    bk.group.getWorldPosition(this.root.position);
    bk.group.getWorldQuaternion(this.root.quaternion).multiply(FLIP_Y);
    this.root.updateMatrixWorld(true);
    if (!b.Hips || !b.Spine || !b.Neck) return;
    const q = this.root.quaternion;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const m = bk.marks;
    const P = (o) => o.getWorldPosition(new THREE.Vector3());

    // Feet stay flat and the face level: keep the idle clip's world
    // orientation for them through the lean and the IK.
    const footQ = [b.LeftFoot, b.RightFoot].map((f) => f?.getWorldQuaternion(new THREE.Quaternion()));
    const headQ = b.Head?.getWorldQuaternion(new THREE.Quaternion());

    // Pelvis on the saddle, a touch behind its centre.
    const seat = P(m.seat).addScaledVector(up, 0.07).addScaledVector(fwd, -0.03);
    b.Hips.position.copy(b.Hips.parent.worldToLocal(seat));
    b.Hips.updateMatrixWorld(true);
    // Upright city-bike lean: spine tips forward, neck brings the face level.
    const spineTop = P(b.Neck).sub(P(b.Spine)).normalize();
    turnBone(b.Spine, spineTop, up.clone().multiplyScalar(Math.cos(0.32)).addScaledVector(fwd, Math.sin(0.32)));
    if (b.Head) {
      const neckDir = P(b.Head).sub(P(b.Neck)).normalize();
      turnBone(b.Neck, neckDir, up.clone().multiplyScalar(Math.cos(0.2)).addScaledVector(fwd, Math.sin(0.2)));
      setWorldQuat(b.Head, headQ);
    }

    // Hands to the grips: rider's left is the bike's -x grip.
    const elbowOut = (side) => P(b.Spine2 || b.Spine).addScaledVector(left, side * 0.55).addScaledVector(fwd, -0.25).addScaledVector(up, -0.35);
    if (b.LeftArm) reach(b.LeftArm, b.LeftForeArm, b.LeftHand, P(m.gripL).addScaledVector(fwd, -0.05), elbowOut(1));
    if (b.RightArm) reach(b.RightArm, b.RightForeArm, b.RightHand, P(m.gripR).addScaledVector(fwd, -0.05), elbowOut(-1));
    // Ankles just behind and above the pedals; knees forward and up.
    const knee = (side) => P(b.Hips).addScaledVector(fwd, 1).addScaledVector(up, 0.2).addScaledVector(left, side * 0.08);
    const ankle = (pedal) => P(pedal).addScaledVector(up, 0.075).addScaledVector(fwd, -0.06);
    if (b.LeftUpLeg) reach(b.LeftUpLeg, b.LeftLeg, b.LeftFoot, ankle(m.pedalL), knee(1));
    if (b.RightUpLeg) reach(b.RightUpLeg, b.RightLeg, b.RightFoot, ankle(m.pedalR), knee(-1));
    if (footQ[0]) setWorldQuat(b.LeftFoot, footQ[0]);
    if (footQ[1]) setWorldQuat(b.RightFoot, footQ[1]);

    this.lookAround(s.yaw, s.pitch, s.bikeYaw);
    // The bike's own lamp lights the way while someone rides it.
    m.lamp.getWorldPosition(this.lightOrigin);
    m.lamp.getWorldDirection(this.lightDir);
    this.lightDir.addScaledVector(up, -0.12).normalize();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    for (const mat of this.bodyMaterials) mat.dispose();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    // Sprite geometry is shared inside Three.js; the lens glow texture is module-wide.
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    for (const g of this.torchGeos) g.dispose();
    for (const m of this.torchMats) m.dispose();
  }
}
