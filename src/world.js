import * as THREE from 'three';
import { CELL, WALL_H, WALL_T, DOOR_H } from './config.js';
import { LIGHT_OFF, LIGHT_FLICKER, PROPS } from './level.js';

const TEX_SCALE = 1.8; // metres per wallpaper/carpet repeat

// Shared uniforms for the grid lightmap: every lit cell is one texel, so lights can
// flicker and die at runtime without hundreds of real light sources.
export function createLightmapUniforms(level) {
  const data = new Uint8Array(level.W * level.H * 4);
  const tex = new THREE.DataTexture(data, level.W, level.H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return {
    data,
    tex,
    uniforms: {
      uLightMap: { value: tex },
      uLMWorld: { value: new THREE.Vector2(level.size.x, level.size.z) },
      uLMColor: { value: new THREE.Color(1.0, 0.88, 0.62) },
      uLMStrength: { value: 0.78 },
    },
  };
}

export function patchLightmap(mat, uniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'varying vec3 vLMPos;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 lmw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lmw = instanceMatrix * lmw;
        #endif
        vLMPos = (modelMatrix * lmw).xyz;`
      );
    shader.fragmentShader =
      'uniform sampler2D uLightMap; uniform vec2 uLMWorld; uniform vec3 uLMColor; uniform float uLMStrength; varying vec3 vLMPos;\n' +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float lmv = texture2D(uLightMap, vLMPos.xz / uLMWorld).r;
        float lmh = mix(0.45, 1.0, clamp(vLMPos.y / 3.0, 0.0, 1.0));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uLMColor * (lmv * lmv * lmh * uLMStrength);`
      );
  };
  mat.customProgramCacheKey = () => 'lightmap';
  return mat;
}

// ---------- geometry helpers ----------

class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.idx = [];
  }
  quad(bl, br, tr, tl, n, uvs) {
    const i = this.pos.length / 3;
    for (const p of [bl, br, tr, tl]) this.pos.push(p[0], p[1], p[2]);
    for (let k = 0; k < 4; k++) this.nor.push(n[0], n[1], n[2]);
    for (const t of uvs) this.uv.push(t[0], t[1]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // faces: string containing any of 'xXzZyY' (lower = negative side, upper = positive side)
  box(x0, y0, z0, x1, y1, z1, faces = 'xXzZ', s = TEX_SCALE) {
    const u = (a) => a / s;
    if (faces.includes('X'))
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[u(-z1), u(y0)], [u(-z0), u(y0)], [u(-z0), u(y1)], [u(-z1), u(y1)]]);
    if (faces.includes('x'))
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[u(z0), u(y0)], [u(z1), u(y0)], [u(z1), u(y1)], [u(z0), u(y1)]]);
    if (faces.includes('Z'))
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[u(x0), u(y0)], [u(x1), u(y0)], [u(x1), u(y1)], [u(x0), u(y1)]]);
    if (faces.includes('z'))
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[u(-x1), u(y0)], [u(-x0), u(y0)], [u(-x0), u(y1)], [u(-x1), u(y1)]]);
    if (faces.includes('y'))
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[u(x0), u(z0)], [u(x1), u(z0)], [u(x1), u(z1)], [u(x0), u(z1)]]);
    if (faces.includes('Y'))
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[u(x0), u(z1)], [u(x1), u(z1)], [u(x1), u(z0)], [u(x0), u(z0)]]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(color = '255,200,120') {
  return canvasTexture(128, 128, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, `rgba(${color},1)`);
    grd.addColorStop(0.25, `rgba(${color},0.45)`);
    grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

// ---------- textures ----------

export async function loadTextures(renderer, onProgress) {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const names = ['carpet', 'wall', 'ceil'];
  const maps = ['color', 'normal', 'rough'];
  const out = {};
  let done = 0;
  const total = names.length * maps.length;
  await Promise.all(
    names.flatMap((n) =>
      maps.map(async (m) => {
        const t = await loader.loadAsync(`assets/tex/${n}_${m}.jpg`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
        if (m === 'color') t.colorSpace = THREE.SRGBColorSpace;
        out[`${n}_${m}`] = t;
        onProgress?.(++done / total);
      })
    )
  );
  return out;
}

// ---------- world ----------

export class World {
  constructor(scene, level, tex, quality) {
    this.scene = scene;
    this.level = level;
    this.quality = quality;
    this.lm = createLightmapUniforms(level);
    this.lightValue = new Float32Array(level.W * level.H);
    this.flickerSeed = Float32Array.from({ length: level.W * level.H }, (_, i) => ((i * 2654435761) % 1000) / 1000);
    this.disturb = 0; // global flicker burst (monster wake-up, fuse pickups)
    this.monsterPos = null;
    this.power = false;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.build(tex);
  }

  mat(params) {
    return patchLightmap(new THREE.MeshStandardMaterial(params), this.lm.uniforms);
  }

  build(tex) {
    const L = this.level;
    const sx = L.size.x;
    const sz = L.size.z;

    // Floor
    const carpet = this.mat({
      map: tex.carpet_color,
      normalMap: tex.carpet_normal,
      roughnessMap: tex.carpet_rough,
      color: new THREE.Color(0.86, 0.78, 0.52),
      normalScale: new THREE.Vector2(0.6, 0.6),
    });
    const floorB = new GeoBuilder();
    floorB.box(0, 0, 0, sx, 0, sz, 'Y', TEX_SCALE * 0.9);
    const floor = new THREE.Mesh(floorB.build(), carpet);
    this.group.add(floor);

    // Ceiling: 6×6 tiles per texture repeat → 0.6 m tiles aligned with the cell grid.
    const ceilMat = this.mat({
      map: tex.ceil_color,
      normalMap: tex.ceil_normal,
      roughnessMap: tex.ceil_rough,
      color: new THREE.Color(0.78, 0.72, 0.52),
    });
    const ceilB = new GeoBuilder();
    ceilB.box(0, WALL_H, 0, sx, WALL_H, sz, 'y', CELL);
    this.group.add(new THREE.Mesh(ceilB.build(), ceilMat));

    // Walls, pillars, lintels, baseboards
    const wallMat = this.mat({
      map: tex.wall_color,
      normalMap: tex.wall_normal,
      roughnessMap: tex.wall_rough,
      color: new THREE.Color(0.86, 0.7, 0.32),
      normalScale: new THREE.Vector2(0.8, 0.8),
    });
    const wallB = new GeoBuilder();
    const baseB = new GeoBuilder();
    const t = WALL_T / 2;
    for (const b of L.wallBoxes()) {
      if (b.lintel) {
        const { axis, line, a0, a1 } = b;
        if (axis === 'h') wallB.box(a0, DOOR_H, line - t, a1, WALL_H, line + t, 'zZy');
        else wallB.box(line - t, DOOR_H, a0, line + t, WALL_H, a1, 'xXy');
        continue;
      }
      const [x0, z0, x1, z1] = b;
      wallB.box(x0, 0, z0, x1, WALL_H, z1, 'xXzZ');
      baseB.box(x0 - 0.015, 0, z0 - 0.015, x1 + 0.015, 0.1, z1 + 0.015, 'xXzZY', 1);
    }
    for (const p of L.pillars) {
      const s = p.s / 2;
      wallB.box(p.x - s, 0, p.z - s, p.x + s, WALL_H, p.z + s, 'xXzZ');
      baseB.box(p.x - s - 0.015, 0, p.z - s - 0.015, p.x + s + 0.015, 0.1, p.z + s + 0.015, 'xXzZY', 1);
    }
    this.group.add(new THREE.Mesh(wallB.build(), wallMat));
    this.group.add(new THREE.Mesh(baseB.build(), this.mat({ color: 0x6b5a33, roughness: 0.7 })));

    this.buildLightPanels();
    this.buildProps();
    this.buildFuses();
    this.buildExit();

    // Real point lights near the camera add falloff and specular on top of the lightmap.
    this.pool = [];
    const count = this.quality === 'low' ? 0 : this.quality === 'medium' ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffe2a8, 0, 7.5, 1.6);
      this.scene.add(l);
      this.pool.push(l);
    }
  }

  buildLightPanels() {
    const L = this.level;
    const geo = new THREE.PlaneGeometry(1.2, 0.6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, L.W * L.H);
    const m = new THREE.Matrix4();
    for (let c = 0; c < L.W * L.H; c++) {
      const [x, z] = L.center(c);
      // Offset by half a tile so the panel sits exactly on two 0.6 m ceiling tiles.
      m.makeTranslation(x, WALL_H - 0.005, z + 0.3);
      mesh.setMatrixAt(c, m);
      mesh.setColorAt(c, new THREE.Color(0.2, 0.2, 0.2));
    }
    this.panels = mesh;
    this.group.add(mesh);
  }

  buildProps() {
    const L = this.level;
    const lockers = L.hides.filter((s) => s.type === 'locker');
    const desks = L.hides.filter((s) => s.type === 'desk');
    const { LOCKER, DESK } = PROPS;

    // Locker: body + vented door, local facing +z.
    const lb = new GeoBuilder();
    lb.box(-LOCKER.w / 2, 0, -LOCKER.d / 2, LOCKER.w / 2, LOCKER.h, LOCKER.d / 2, 'xXzY', 1);
    const doorB = new GeoBuilder();
    doorB.quad(
      [-LOCKER.w / 2 + 0.02, 0.04, LOCKER.d / 2 + 0.002],
      [LOCKER.w / 2 - 0.02, 0.04, LOCKER.d / 2 + 0.002],
      [LOCKER.w / 2 - 0.02, LOCKER.h - 0.04, LOCKER.d / 2 + 0.002],
      [-LOCKER.w / 2 + 0.02, LOCKER.h - 0.04, LOCKER.d / 2 + 0.002],
      [0, 0, 1],
      [[0, 0], [1, 0], [1, 1], [0, 1]]
    );
    const doorTex = canvasTexture(128, 384, (g, w, h) => {
      g.fillStyle = '#5d6455';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b1d18';
      for (let i = 0; i < 6; i++) g.fillRect(28, 26 + i * 12, w - 56, 5);
      for (let i = 0; i < 6; i++) g.fillRect(28, h - 100 + i * 12, w - 56, 5);
      g.fillStyle = '#8a8f80';
      g.fillRect(w - 26, h * 0.48, 10, 40);
      g.strokeStyle = '#3b4036';
      g.lineWidth = 4;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = 'rgba(70,40,10,0.35)';
      for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 8, 2 + Math.random() * 6);
    });
    const bodyMat = this.mat({ color: 0x59604f, metalness: 0.5, roughness: 0.55 });
    const doorMat = this.mat({ map: doorTex, metalness: 0.45, roughness: 0.5 });
    const lockerBody = new THREE.InstancedMesh(lb.build(), bodyMat, Math.max(1, lockers.length));
    const lockerDoor = new THREE.InstancedMesh(doorB.build(), doorMat, Math.max(1, lockers.length));
    lockerBody.count = lockerDoor.count = lockers.length;

    // Desk: top, side panels, modesty panel at the back.
    const db = new GeoBuilder();
    db.box(-DESK.w / 2, DESK.h - 0.04, -DESK.d / 2, DESK.w / 2, DESK.h, DESK.d / 2, 'xXzZyY', 1);
    db.box(-DESK.w / 2, 0, -DESK.d / 2, -DESK.w / 2 + 0.04, DESK.h - 0.04, DESK.d / 2, 'xXzZ', 1);
    db.box(DESK.w / 2 - 0.04, 0, -DESK.d / 2, DESK.w / 2, DESK.h - 0.04, DESK.d / 2, 'xXzZ', 1);
    db.box(-DESK.w / 2 + 0.04, 0.2, -DESK.d / 2 + 0.02, DESK.w / 2 - 0.04, DESK.h - 0.04, -DESK.d / 2 + 0.04, 'zZ', 1);
    const deskMesh = new THREE.InstancedMesh(db.build(), this.mat({ color: 0x8c7e62, roughness: 0.75 }), Math.max(1, desks.length));
    deskMesh.count = desks.length;

    const m = new THREE.Matrix4();
    const place = (s) => m.makeRotationY(Math.atan2(s.nx, s.nz)).setPosition(s.x, 0, s.z);
    lockers.forEach((s, i) => {
      place(s);
      lockerBody.setMatrixAt(i, m);
      lockerDoor.setMatrixAt(i, m);
    });
    desks.forEach((s, i) => {
      place(s);
      deskMesh.setMatrixAt(i, m);
    });
    this.group.add(lockerBody, lockerDoor, deskMesh);
  }

  buildFuses() {
    this.fuseMeshes = [];
    const glow = glowTexture('255,150,60');
    const glass = new THREE.MeshStandardMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0 });
    const cap = new THREE.MeshStandardMaterial({ color: 0xb8b8b0, metalness: 0.9, roughness: 0.3 });
    const core = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
    for (const f of this.level.fuses) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 12), glass);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), core);
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12), cap);
      const c2 = c1.clone();
      c1.position.y = 0.12;
      c2.position.y = -0.12;
      const inner = new THREE.Group();
      inner.add(body, wire, c1, c2);
      inner.rotation.z = Math.PI / 2;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sprite.scale.setScalar(0.9);
      g.add(inner, sprite);
      g.position.set(f.x, 0.35, f.z);
      g.userData = { inner, sprite, id: f.id };
      this.group.add(g);
      this.fuseMeshes.push(g);
    }
  }

  buildExit() {
    const e = this.level.exit;
    const g = new THREE.Group();
    const frame = new GeoBuilder();
    frame.box(-0.7, 0, 0, -0.6, 2.3, 0.08, 'xXzZ', 1);
    frame.box(0.6, 0, 0, 0.7, 2.3, 0.08, 'xXzZ', 1);
    frame.box(-0.7, 2.2, 0, 0.7, 2.3, 0.08, 'xXzZy', 1);
    g.add(new THREE.Mesh(frame.build(), this.mat({ color: 0x4a4436, metalness: 0.6, roughness: 0.5 })));
    const doorTex = canvasTexture(256, 512, (c, w, h) => {
      c.fillStyle = '#5a1f1a';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#3a120f';
      c.fillRect(20, 20, w - 40, h - 40);
      c.fillStyle = '#c9c2a8';
      c.fillRect(30, h * 0.47, w - 60, 22);
      c.fillStyle = 'rgba(0,0,0,0.3)';
      for (let i = 0; i < 60; i++) c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 4);
    });
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.05), this.mat({ map: doorTex, metalness: 0.4, roughness: 0.6 }));
    door.position.set(0, 1.1, 0.03);
    g.add(door);
    this.exitSignCanvas = document.createElement('canvas');
    this.exitSignCanvas.width = 256;
    this.exitSignCanvas.height = 96;
    this.exitSignTex = new THREE.CanvasTexture(this.exitSignCanvas);
    this.exitSignTex.colorSpace = THREE.SRGBColorSpace;
    this.drawExitSign(false);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.07), [
      new THREE.MeshBasicMaterial({ color: 0x222222 }),
      new THREE.MeshBasicMaterial({ color: 0x222222 }),
      new THREE.MeshBasicMaterial({ color: 0x222222 }),
      new THREE.MeshBasicMaterial({ color: 0x222222 }),
      new THREE.MeshBasicMaterial({ map: this.exitSignTex }),
      new THREE.MeshBasicMaterial({ color: 0x222222 }),
    ]);
    sign.position.set(0, 2.55, 0.06);
    g.add(sign);
    this.exitGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('255,40,30'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.exitGlow.scale.set(2.6, 1.6, 1);
    this.exitGlow.position.set(0, 2.55, 0.25);
    g.add(this.exitGlow);
    g.position.set(e.x + e.nx * (WALL_T / 2 + 0.005), 0, e.z + e.nz * (WALL_T / 2 + 0.005));
    g.rotation.y = Math.atan2(e.nx, e.nz);
    this.exitGroup = g;
    this.group.add(g);
  }

  drawExitSign(on) {
    const c = this.exitSignCanvas.getContext('2d');
    c.fillStyle = on ? '#2a0000' : '#141010';
    c.fillRect(0, 0, 256, 96);
    c.font = 'bold 72px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = on ? '#ff3b2f' : '#3a2a28';
    if (on) {
      c.shadowColor = '#ff2010';
      c.shadowBlur = 18;
    }
    c.fillText('EXIT', 128, 52);
    this.exitSignTex.needsUpdate = true;
  }

  setPower(on) {
    this.power = on;
    this.drawExitSign(on);
    this.exitGlow.material.opacity = on ? 0.9 : 0;
  }

  collectFuse(id) {
    const m = this.fuseMeshes.find((f) => f.userData.id === id);
    if (m) m.visible = false;
  }

  // Per-frame lighting: flicker, monster interference, lightmap upload, point light pool.
  update(t, camPos) {
    const L = this.level;
    const lv = this.lightValue;
    const mp = this.monsterPos;
    this.disturb = Math.max(0, this.disturb - 0.016);
    for (let c = 0; c < L.W * L.H; c++) {
      const s = L.light[c];
      let v = 0;
      if (s !== LIGHT_OFF) {
        v = 1;
        const seed = this.flickerSeed[c];
        if (s === LIGHT_FLICKER) {
          const n = Math.sin(t * 13 + seed * 50) * Math.sin(t * 7.3 + seed * 20) + Math.sin(t * 31 + seed * 9) * 0.3;
          v = n > 0.35 ? 0.15 : n < -0.8 ? 0.4 : 1;
        }
        if (mp) {
          const [cx, cz] = L.center(c);
          const d = Math.hypot(cx - mp.x, cz - mp.z);
          if (d < 9) {
            const k = 1 - d / 9;
            const n = Math.sin(t * 40 + seed * 70) + Math.sin(t * 17 + seed * 31);
            if (n > 1.2 - k * 1.6) v *= 0.08;
            else v *= 1 - k * 0.45;
          }
        }
        if (this.disturb > 0 && Math.sin(t * 60 + seed * 100) > 1 - this.disturb * 2) v *= 0.05;
      }
      lv[c] = v;
    }
    const data = this.lm.data;
    const col = new THREE.Color();
    for (let c = 0; c < L.W * L.H; c++) {
      const v = lv[c];
      data[c * 4] = Math.round(v * 255);
      const on = L.light[c] !== LIGHT_OFF;
      col.setRGB(on ? 0.25 + v * 1.9 : 0.12, on ? 0.24 + v * 1.8 : 0.12, on ? 0.2 + v * 1.45 : 0.11);
      this.panels.setColorAt(c, col);
    }
    this.lm.tex.needsUpdate = true;
    this.panels.instanceColor.needsUpdate = true;

    // Assign pooled point lights to the nearest lit panels.
    if (this.pool.length && camPos) {
      const near = [];
      const cc = L.cellAt(camPos.x, camPos.z);
      const cx0 = cc % L.W;
      const cz0 = (cc / L.W) | 0;
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = cx0 + dx;
          const z = cz0 + dz;
          if (x < 0 || z < 0 || x >= L.W || z >= L.H) continue;
          const c = z * L.W + x;
          if (L.light[c] === LIGHT_OFF) continue;
          const [px, pz] = L.center(c);
          near.push([Math.hypot(px - camPos.x, pz - camPos.z), c, px, pz]);
        }
      near.sort((a, b) => a[0] - b[0]);
      this.pool.forEach((l, i) => {
        const n = near[i];
        if (!n) {
          l.intensity = 0;
          return;
        }
        l.position.set(n[2], WALL_H - 0.3, n[3]);
        l.intensity = lv[n[1]] * 5.5;
      });
    }

    // Fuses bob and pulse.
    for (const f of this.fuseMeshes) {
      if (!f.visible) continue;
      f.userData.inner.rotation.y = t * 0.8;
      f.position.y = 0.35 + Math.sin(t * 2 + f.userData.id) * 0.05;
      f.userData.sprite.material.opacity = 0.6 + Math.sin(t * 5 + f.userData.id * 2) * 0.25;
    }
    if (this.power) this.exitGlow.material.opacity = 0.7 + Math.sin(t * 6) * 0.25;
  }

  lightAt(x, z) {
    return this.lightValue[this.level.cellAt(x, z)];
  }
}
