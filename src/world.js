import { realismTextures } from './realism-assets.js';
import * as THREE from 'three';
import { CELL, MAP } from './config.js';
import { BUILDING, STREET, ALLEY, PROMENADE, WATER, BRIDGE, PIER, LIGHT_OFF, LIGHT_FLICKER, PROPS } from './level.js';
import { mulberry32 } from './rng.js';
import { shutterTexture, windowTexture, signTexture, wardrobeTexture, heartTexture, glowTexture, smokeTexture } from './textures.js';
import { DragonBridge } from './dragon.js';
import { buildSky } from './sky.js';
import { CITY } from './geography.js';
import { buildCityGround, buildCityBuildings, buildCityBanks, polygonGeometry } from './city.js';
import { buildLandmarks, buildCarp } from './landmarks.js';
import { SIGN_NAMES, SIGN_COLUMNS } from './frontages.js';
import { buildDrops } from './drops.js';
import { splitTiles } from './culling.js';
import { scooterGeometry } from './scooter.js';
import { buildParkProps } from './park-props.js';
import { Apparitions } from './apparitions.js';
import { buildShrine, updateShrine } from './shrines.js';
import { Night1Environment } from './web-demo/map/night-look.js';
import { splitStaticInstances } from './web-demo/render/static-instances.js';
import { foliageMaterial } from './web-demo/map/foliage.js';

export { glowTexture };

const FLOOR_H = 3.3;

// ---------- lightmap ----------
// One RGB texel per cell. Street lamps, alley bulbs and the pier hearts
// write colour into it every frame; materials add it as indirect light, so hundreds of
// lamps can flicker and die without hundreds of real light sources.
// Dragon LEDs belong to the upper dragon mesh; the deck is not a light emitter.
export function createLightmapUniforms(level) {
  const data = new Uint8Array(level.W * level.H * 4);
  for (let c = 0; c < level.W * level.H; c++) {
    const [x, z] = level.center(c);
    data[c * 4 + 3] = Math.max(0, Math.min(255, Math.round((level.heightAt(x, z) / 64) * 255)));
  }
  const tex = new THREE.DataTexture(data, level.W, level.H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return {
    data,
    tex,
    uniforms: {
      uLightMap: { value: tex },
      uLMWorld: { value: new THREE.Vector2(level.size.x, level.size.z) },
      uLMSize: { value: new THREE.Vector2(level.W, level.H) },
      uLMStrength: { value: 1.2 },
      // 1: B-spline filtered (4 taps) so 4 m light cells read as soft pools
      // instead of diamond-shaped bilinear blocks; 0 on low quality.
      uLMSmooth: { value: 1 },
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
        vLMPos = (modelMatrix * lmw).xyz;`,
      );
    shader.fragmentShader =
      `uniform sampler2D uLightMap; uniform vec2 uLMWorld; uniform vec2 uLMSize; uniform float uLMStrength; uniform float uLMSmooth; varying vec3 vLMPos;
      vec4 lmCubic(float v) {
        vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
        vec4 c = n * n * n;
        float x = c.x, y = c.y - 4.0 * c.x, z = c.z - 4.0 * c.y + 6.0 * c.x;
        return vec4(x, y, z, 6.0 - x - y - z) * (1.0 / 6.0);
      }
      vec4 lmSample(vec2 uv) {
        if (uLMSmooth < 0.5) return texture2D(uLightMap, uv);
        vec2 tc = uv * uLMSize - 0.5;
        vec2 f = fract(tc);
        tc -= f;
        vec4 xc = lmCubic(f.x), yc = lmCubic(f.y);
        vec4 c = tc.xxyy + vec2(-0.5, 1.5).xyxy;
        vec4 w = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
        vec4 o = (c + vec4(xc.yw, yc.yw) / w) / uLMSize.xxyy;
        vec4 s0 = texture2D(uLightMap, o.xz), s1 = texture2D(uLightMap, o.yz), s2 = texture2D(uLightMap, o.xw), s3 = texture2D(uLightMap, o.yw);
        float sx = w.x / (w.x + w.y), sy = w.z / (w.z + w.w);
        return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
      }
` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec4 lm = lmSample(vLMPos.xz / uLMWorld);
        vec3 lmc = lm.rgb;
        float lmh = clamp(1.1 - max(0.0, vLMPos.y - lm.a * 64.0 - 4.0) / 6.0, 0.08, 1.1);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lmc * lmc * lmh * uLMStrength;`,
      );
  };
  mat.customProgramCacheKey = () => 'lightmap-height-v3';
  return mat;
}

// ---------- geometry builder ----------
export class GeoBuilder {
  constructor(withColor = false) {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = withColor ? [] : null;
    this.idx = [];
  }
  quad(bl, br, tr, tl, n, uvs, color) {
    const i = this.pos.length / 3;
    for (const p of [bl, br, tr, tl]) this.pos.push(p[0], p[1], p[2]);
    for (let k = 0; k < 4; k++) this.nor.push(n[0], n[1], n[2]);
    for (const t of uvs) this.uv.push(t[0], t[1]);
    // color: one THREE.Color, or four (bl, br, tr, tl) for a gradient.
    if (this.col)
      for (let k = 0; k < 4; k++) {
        const c = Array.isArray(color) ? color[k] : color;
        this.col.push(c.r, c.g, c.b);
      }
    const ab = br.map((v,k)=>v-bl[k]), ac = tr.map((v,k)=>v-bl[k]);
    const cross = [ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    if (cross[0]*n[0]+cross[1]*n[1]+cross[2]*n[2] < 0)
      this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
    else this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Axis-aligned box; faces: any of 'xXzZyY' (lower = negative side). s = metres per UV unit.
  box(x0, y0, z0, x1, y1, z1, faces = 'xXzZyY', s = 1, color) {
    const u = (a) => a / s;
    if (faces.includes('X'))
      this.quad(
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [1, 0, 0],
        [
          [u(-z1), u(y0)],
          [u(-z0), u(y0)],
          [u(-z0), u(y1)],
          [u(-z1), u(y1)],
        ],
        color,
      );
    if (faces.includes('x'))
      this.quad(
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
        [-1, 0, 0],
        [
          [u(z0), u(y0)],
          [u(z1), u(y0)],
          [u(z1), u(y1)],
          [u(z0), u(y1)],
        ],
        color,
      );
    if (faces.includes('Z'))
      this.quad(
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
        [0, 0, 1],
        [
          [u(x0), u(y0)],
          [u(x1), u(y0)],
          [u(x1), u(y1)],
          [u(x0), u(y1)],
        ],
        color,
      );
    if (faces.includes('z'))
      this.quad(
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [0, 0, -1],
        [
          [u(-x1), u(y0)],
          [u(-x0), u(y0)],
          [u(-x0), u(y1)],
          [u(-x1), u(y1)],
        ],
        color,
      );
    if (faces.includes('y'))
      this.quad(
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
        [0, -1, 0],
        [
          [u(x0), u(z0)],
          [u(x1), u(z0)],
          [u(x1), u(z1)],
          [u(x0), u(z1)],
        ],
        color,
      );
    if (faces.includes('Y'))
      this.quad(
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
        [0, 1, 0],
        [
          [u(x0), u(z1)],
          [u(x1), u(z1)],
          [u(x1), u(z0)],
          [u(x0), u(z0)],
        ],
        color,
      );
  }
  // Quad on a building face. Frame: n = outward normal, right = (nz, -nx).
  face(cx, cz, n, u0, u1, y0, y1, out, uv = [0, 0, 1, 1], color) {
    const rx = n[1];
    const rz = -n[0];
    const px = cx + n[0] * out;
    const pz = cz + n[1] * out;
    const P = (u, y) => [px + rx * u, y, pz + rz * u];
    const [a, b, c, d] = uv;
    this.quad(
      P(u0, y0),
      P(u1, y0),
      P(u1, y1),
      P(u0, y1),
      [n[0], 0, n[1]],
      [
        [a, b],
        [c, b],
        [c, d],
        [a, d],
      ],
      color,
    );
  }
  get empty() {
    return this.idx.length === 0;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Merges simple primitive geometries (with transforms) into one, for instancing.
function mergeParts(parts) {
  const b = new GeoBuilder();
  for (const { geo, matrix } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(matrix);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const uv = g.attributes.uv?.array;
    for (let i = 0; i < p.length / 3; i++) {
      b.pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      b.nor.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
      b.uv.push(uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0);
      b.idx.push(b.idx.length);
    }
  }
  return b.build();
}
const M = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));

// ---------- textures ----------
export async function loadTextures(renderer, onProgress) {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const names = ['road', 'paving', 'plaster', 'concrete', 'steel'];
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
      }),
    ),
  );
  out.shutter = shutterTexture();
  out.window = windowTexture();
  out.sign = signTexture(SIGN_NAMES, SIGN_COLUMNS);
  out.wardrobe = wardrobeTexture();
  out.heart = heartTexture();
  out.glowWarm = glowTexture('255,170,80');
  out.glowRed = glowTexture('255,60,40');
  out.smoke = smokeTexture();
  return out;
}

const HOUSE_COLORS = ['#e8d29a', '#efe6cf', '#a9c6d8', '#b9d6b8', '#e6b9b4', '#f0efe9', '#d9b06a', '#bdbdb5', '#d6c4e0', '#f2d7a6'].map(
  (c) => new THREE.Color(c),
);
const BIKE_COLORS = ['#b8202a', '#1d3f8f', '#202020', '#d8d8d8', '#7a1f6e'].map((c) => new THREE.Color(c));

export class World {
  constructor(scene, level, tex, quality) {
    this.scene = scene;
    this.level = level;
    this.tex = tex;
    this.quality = quality;
    this.lm = createLightmapUniforms(level);
    this.lm.uniforms.uLMSmooth.value = quality === 'low' ? 0 : 1;
    const N = level.W * level.H;
    this.emit = new Float32Array(N * 3);
    this.lightValue = new Float32Array(N);
    this.flickerSeed = Float32Array.from({ length: N }, (_, i) => ((i * 2654435761) % 1000) / 1000);
    this.disturb = 0;
    this.monsterPos = null;
    this.power = false;
    this.rng = mulberry32(level.seed ^ 0xa11ce);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.anim = []; // per-frame callbacks
    this.build();
    this.lightSources = [];
    const targets = new Set();
    for (let c = 0; c < N; c++)
      // Level's bridge flag is a gameplay signal, not a lamp on every deck cell.
      // Keep the blacked-out deck/columns under ambient light and the flashlight.
      if (level.light[c] && level.kind[c] !== BRIDGE) {
        this.lightSources.push(c);
        targets.add(c);
        const x = c % level.W,
          z = Math.floor(c / level.W);
        for (const [dx, dz] of SPREAD) if (x + dx >= 0 && x + dx < level.W && z + dz >= 0 && z + dz < level.H) targets.add((z + dz) * level.W + x + dx);
      }
    this.lightTargets = [...targets];
    this.nextLightUpdate = -1;
    if (level.night1) {
      this.night1 = new Night1Environment(this);
      // Include stall pixels in the reset/spread set so repaint never accumulates.
      const cells = new Set(this.lightTargets);
      for (const s of level.night1.stalls) {
        const cx = Math.floor(s.x / CELL), cz = Math.floor(s.z / CELL);
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx, z = cz + dz;
          if (x >= 0 && z >= 0 && x < level.W && z < level.H) cells.add(z * level.W + x);
        }
      }
      this.lightTargets = [...cells];
    }
  }

  mat(params) {
    if (this.quality === 'low') {
      // Phones: Lambert skips the per-light GGX specular of every street pixel,
      // the single largest GPU cost; the lightmap pools look the same.
      const { roughness, metalness, roughnessMap, metalnessMap, envMapIntensity, ...rest } = params;
      return patchLightmap(new THREE.MeshLambertMaterial(rest), this.lm.uniforms);
    }
    return patchLightmap(new THREE.MeshStandardMaterial(params), this.lm.uniforms);
  }

  add(obj) {
    this.group.add(obj);
    return obj;
  }

  // District-wide ground layers are split into tiles after the build (their
  // y offsets are set after add), so tiles off screen are frustum-culled.
  // A finite `far` hides fine detail (kerbs, markings) beyond that distance;
  // layers drawn to the horizon get larger tiles to keep draw calls down.
  addTiled(mesh, far = Infinity) {
    (this.tileQueue ||= []).push({ mesh, far });
    return this.add(mesh);
  }

  splitQueuedTiles() {
    for (const { mesh, far } of this.tileQueue || []) {
      const parts = splitTiles(mesh.geometry, far < Infinity ? 250 : 700);
      if (parts.length < 2) continue;
      for (const geo of parts) {
        const tile = new THREE.Mesh(geo, mesh.material);
        tile.position.copy(mesh.position);
        tile.name = mesh.name;
        this.add(tile);
        if (far < Infinity) (this.propTiles ||= []).push({ mesh: tile, far: this.quality === 'low' ? far * 0.6 : far });
      }
      this.group.remove(mesh);
    }
    this.tileQueue = null;
  }

  // Street furniture instanced per 160 m tile instead of one mesh for the whole
  // district: tiles behind the camera are frustum-culled and distant ones
  // skipped (world.update), where one InstancedMesh drew all 1,600 lamps and
  // 120 scooters every frame. fn(item, index) returns the instance matrix.
  instTiles(geo, list, mat, fn, far) {
    const tiles = new Map();
    list.forEach((p, i) => {
      const k = `${Math.floor(p.x / 160)},${Math.floor(p.z / 160)}`;
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(i);
    });
    const out = [];
    for (const idx of tiles.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, idx.length);
      idx.forEach((i, j) => mesh.setMatrixAt(j, fn(list[i], i)));
      mesh.computeBoundingSphere();
      this.add(mesh);
      (this.propTiles ||= []).push({ mesh, far: this.quality === 'low' ? far * 0.6 : far });
      out.push({ mesh, idx });
    }
    return out;
  }

  build() {
    this.buildGround();
    this.buildWater();
    this.buildBuildings();
    buildLandmarks(this);
    this.buildLamps();
    this.buildStreetProps();
    this.buildHides();
    this.buildAltars();
    buildDrops(this);
    this.dragon = new DragonBridge(this);
    this.sky = buildSky(this.group, this.level, this.tex);
    this.splitQueuedTiles();
    // Real point lights near the camera add falloff and specular on top of the lightmap.
    this.pool = [];
    const count = this.quality === 'low' ? 0 : this.quality === 'medium' ? 3 : 7;
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffa850, 0, this.quality === 'high' ? 15 : 11, 1.5);
      this.scene.add(l);
      this.pool.push(l);
    }
  }

  // ---------------- ground ----------------
  buildGround() {
    buildCityGround(this);
  }

  // ---------------- river ----------------
  buildWater() {
    const L = this.level;
    const river = CITY.waters.find((p) => p.id === 'relation/1891359');
    const geo = polygonGeometry(river.points, river.holes);
    this.waterU = {
      time: { value: 0 },
      uLed: { value: new THREE.Color(1, 0.7, 0.2) },
      uBridgeZ: { value: L.frame.zc },
      uFire: { value: 0 },
      uDawn: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.waterU },
      fog: true,
      vertexShader: `
        varying vec3 vW;
        #include <fog_pars_vertex>
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float time; uniform vec3 uLed; uniform float uBridgeZ; uniform float uFire; uniform float uDawn;
        varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vW.xz;
          float r = n(p*0.35 + vec2(time*0.15, time*0.05)) * 0.6 + n(p*1.3 - vec2(0.0, time*0.4)) * 0.4;
          vec3 col = vec3(0.012, 0.02, 0.035) + vec3(0.02, 0.03, 0.05) * r;
          // Broken, wavering reflection of the bridge LEDs and the dragon's fire.
          float dz = abs(vW.z - uBridgeZ);
          float streak = exp(-dz * 0.06) * smoothstep(0.55, 0.95, n(vec2(p.x * 0.25, p.y * 2.2 + time * 1.5)));
          col += uLed * streak * 0.55;
          col += vec3(1.0, 0.45, 0.1) * uFire * exp(-dz * 0.04) * smoothstep(0.5, 0.9, n(vec2(p.x*0.3, p.y*1.8 - time)));
          // Sparkles from the far city.
          col += vec3(0.9, 0.75, 0.5) * pow(n(p * 3.0 + time * 0.8), 18.0) * 0.6;
          col = mix(col, vec3(0.16,0.25,0.31) + vec3(0.04,0.05,0.05)*r, uDawn * 0.85);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const water = new THREE.Mesh(geo, mat);
    water.position.y = MAP.waterY;
    this.add(water);

    for (const lake of CITY.waters) {
      if (lake === river) continue;
      const mesh = new THREE.Mesh(polygonGeometry(lake.points, lake.holes), mat);
      mesh.position.y = MAP.waterY;
      this.add(mesh);
    }
    buildCityBanks(this);
  }

  // ---------------- buildings ----------------
  buildBuildings() {
    buildCityBuildings(this);
  }

  // AABB for a slab hanging off a building face, in face coordinates (u along the face, out from it).
  frameBox(fx, fz, n, u0, u1, y0, y1, out0, out1) {
    const rx = n[1];
    const rz = -n[0];
    const xs = [fx + rx * u0 + n[0] * out0, fx + rx * u1 + n[0] * out0, fx + rx * u0 + n[0] * out1, fx + rx * u1 + n[0] * out1];
    const zs = [fz + rz * u0 + n[1] * out0, fz + rz * u1 + n[1] * out0, fz + rz * u0 + n[1] * out1, fz + rz * u1 + n[1] * out1];
    return [Math.min(...xs), y0, Math.min(...zs), Math.max(...xs), y1, Math.max(...zs)];
  }

  // ---------------- lamps, poles, wires ----------------
  buildLamps() {
    const L = this.level;
    const lamps = L.props.filter((p) => p.type === 'lamp');
    const poles = L.props.filter((p) => p.type === 'pole');
    // Tall cobra-head street lamps on streets; short globe posts on promenade/bridge.
    const tallParts = [
      { geo: new THREE.CylinderGeometry(0.06, 0.1, 6.5, 8), matrix: M(0, 3.25, 0) },
      { geo: new THREE.BoxGeometry(0.06, 0.06, 1.6), matrix: M(0, 6.4, 0.75) },
    ];
    const shortParts = [{ geo: new THREE.CylinderGeometry(0.05, 0.08, 3.6, 8), matrix: M(0, 1.8, 0) }];
    const tall = [];
    const short = [];
    for (const p of lamps) {
      const k = L.kind[L.cellAt(p.x, p.z)];
      (k === STREET ? tall : short).push(p);
    }
    const poleMat = this.mat({ color: 0x3a3c3e, metalness: 0.6, roughness: 0.5 });
    const inst = (geo, list, mat, fn, far = 700) => (list.length ? this.instTiles(geo, list, mat, fn, far) : []);
    inst(mergeParts(tallParts), tall, poleMat, (p) => M(p.x, L.heightAt(p.x, p.z), p.z, p.rot), 500);
    inst(mergeParts(shortParts), short, poleMat, (p) => M(p.x, L.heightAt(p.x, p.z), p.z), 500);
    // Lamp heads glow per their cell's light value (updated each frame). They
    // stay visible further than the posts: distant lights draw the city.
    this.lampHeads = [];
    const headGeo = new THREE.BoxGeometry(0.42, 0.12, 0.26);
    const globeGeo = new THREE.SphereGeometry(0.22, 10, 6);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const th = inst(headGeo, tall, headMat, (p) => M(p.x + Math.sin(p.rot) * 1.5, L.heightAt(p.x, p.z) + 6.35, p.z + Math.cos(p.rot) * 1.5, p.rot), 1400);
    const sh = inst(globeGeo, short, headMat, (p) => M(p.x, L.heightAt(p.x, p.z) + 3.75, p.z), 1400);
    for (const { mesh, idx } of th) this.lampHeads.push({ mesh, cells: idx.map((i) => L.cellAt(tall[i].x, tall[i].z)) });
    for (const { mesh, idx } of sh) this.lampHeads.push({ mesh, cells: idx.map((i) => L.cellAt(short[i].x, short[i].z)) });
    for (const h of this.lampHeads) h.cells.forEach((_, i) => h.mesh.setColorAt(i, new THREE.Color(0.1, 0.1, 0.1)));

    // Concrete power poles + tangled wires between poles, lamps and facades.
    inst(new THREE.CylinderGeometry(0.1, 0.16, 8, 8).translate(0, 4, 0), poles, this.mat({ color: 0x8a877f, roughness: 0.95 }), (p) =>
      M(p.x, L.heightAt(p.x, p.z), p.z),
    );
    const anchors = [...poles.map((p) => [p.x, L.heightAt(p.x, p.z) + 7.6, p.z]), ...tall.map((p) => [p.x, L.heightAt(p.x, p.z) + 6.2, p.z])];
    const segs = [];
    const sag = (a, b, drop, n = 10) => {
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * drop, a[2] + (b[2] - a[2]) * t];
        segs.push(...P(t0), ...P(t1));
      }
    };
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const near = anchors
        .map((b, j) => [Math.hypot(b[0] - a[0], b[2] - a[2]), j])
        .filter(([d, j]) => j > i && d > 1 && d < 11)
        .sort((p, q) => p[0] - q[0])
        .slice(0, 2);
      for (const [, j] of near) {
        const b = anchors[j];
        const wires = 2 + this.rng.int(4);
        for (let w = 0; w < wires; w++) sag([a[0], a[1] - w * 0.18, a[2]], [b[0], b[1] - w * 0.15, b[2]], 0.5 + this.rng() * 0.9);
      }
      // A few drops into the nearest facade.
      if (this.rng() < 0.6) {
        const c = L.cellAt(a[0], a[2]);
        const side = L.solidSides(c).find(([nx, nz]) => L.kindAt((c % L.W) - nx, ((c / L.W) | 0) - nz) === BUILDING);
        if (side) {
          const [cx, cz] = L.center(c);
          sag(a, [cx - side[0] * 2, 4 + this.rng() * 2, cz - side[1] * 2 + this.rng.range(-1.5, 1.5)], 0.4, 6);
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    this.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x050505 })));
  }

  // ---------------- trees, benches, bikes, statue ----------------
  buildStreetProps() {
    const L = this.level;
    const by = (t) => L.props.filter((p) => p.type === t);
    const trees = by('tree');
    if (trees.length) {
      this.instTiles(new THREE.CylinderGeometry(0.12, 0.2, 3.2, 7).translate(0, 1.6, 0), trees, this.mat({ color: 0x3b2f24, roughness: 1 }), (p) => M(p.x, L.heightAt(p.x, p.z), p.z), 600);
      const clumps = trees.flatMap((p, i) => [0, 1, 2].map((k) => ({ x: p.x, z: p.z, i, k })));
      this.instTiles(new THREE.IcosahedronGeometry(1, 1), clumps, foliageMaterial(this), ({ x, z, i, k }) => {
        const a = (k / 3) * Math.PI * 2 + i;
        return M(x + Math.cos(a) * 0.6, L.heightAt(x, z) + 3.4 + k * 0.5, z + Math.sin(a) * 0.6, a, 0, 0, 1.1 + ((i * 7 + k) % 5) * 0.12);
      }, 600);
    }
    buildParkProps(this);
    const bikes = by('bike');
    if (bikes.length) {
      const geometries=scooterGeometry();
      const colors={body:0xffffff,dark:0x151a20,metal:0x9da7af,lens:0xc4c8b1};
      for (const [kind, geometry] of Object.entries(geometries)) {
        const mat = this.mat({color:colors[kind],metalness:kind==='metal'?0.8:0.2,roughness:kind==='dark'?0.85:0.4});
        // ~800 triangles each: only the scooters near the camera are drawn.
        const tiles = this.instTiles(geometry, bikes, mat, (p) => M(p.x, L.heightAt(p.x, p.z) + 0.13, p.z, p.rot), 260);
        if (kind === 'body') for (const { mesh, idx } of tiles) idx.forEach((i, j) => mesh.setColorAt(j, BIKE_COLORS[bikes[i].color % BIKE_COLORS.length]));
      }
    }
    buildCarp(this);
  }

  // ---------------- hiding spots ----------------
  buildHides() {
    // S04: only these immutable furniture buffers. Lamp head/color buffers
    // retain their indexed references; dynamic actors are never split here.
    const addStatic = mesh => {
      const chunks = splitStaticInstances(mesh, 320);
      for (const chunk of chunks) this.add(chunk);
      if (!chunks.includes(mesh)) mesh.dispose();
    };
    const L = this.level;
    const { LOCKER, DESK } = PROPS;
    const lockers = L.hides.filter((s) => s.type === 'locker');
    const desks = L.hides.filter((s) => s.type === 'desk');
    const place = (s) => M(s.x, L.heightAt(s.x, s.z), s.z, Math.atan2(s.nx, s.nz));
    if (lockers.length) {
      const body = new GeoBuilder();
      body.box(-LOCKER.w / 2, 0, -LOCKER.d / 2, LOCKER.w / 2, LOCKER.h, LOCKER.d / 2, 'xXzY', 1);
      const front = new GeoBuilder();
      front.quad(
        [-LOCKER.w / 2, 0.02, LOCKER.d / 2 + 0.002],
        [LOCKER.w / 2, 0.02, LOCKER.d / 2 + 0.002],
        [LOCKER.w / 2, LOCKER.h, LOCKER.d / 2 + 0.002],
        [-LOCKER.w / 2, LOCKER.h, LOCKER.d / 2 + 0.002],
        [0, 0, 1],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      const bm = new THREE.InstancedMesh(body.build(), this.mat({ color: 0x4a2f1a, roughness: 0.8 }), lockers.length);
      const fm = new THREE.InstancedMesh(front.build(), this.mat({ map: this.tex.wardrobe, roughness: 0.7 }), lockers.length);
      lockers.forEach((s, i) => {
        bm.setMatrixAt(i, place(s));
        fm.setMatrixAt(i, place(s));
      });
      addStatic(bm);
      addStatic(fm);
    }
    if (desks.length) {
      const top = [{ geo: new THREE.BoxGeometry(DESK.w, 0.03, DESK.d), matrix: M(0, DESK.h, 0) }];
      for (const [lx, lz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        top.push({ geo: new THREE.CylinderGeometry(0.02, 0.02, DESK.h, 6), matrix: M((lx * DESK.w) / 2.3, DESK.h / 2, (lz * DESK.d) / 2.4) });
      const tm = new THREE.InstancedMesh(mergeParts(top), this.mat({ color: 0xc8ccd0, metalness: 0.9, roughness: 0.25 }), desks.length);
      // Red plastic stools around the table.
      const stoolGeo = mergeParts([
        { geo: new THREE.CylinderGeometry(0.17, 0.2, 0.06, 12), matrix: M(0, 0.42, 0) },
        { geo: new THREE.CylinderGeometry(0.2, 0.24, 0.39, 12, 1, true), matrix: M(0, 0.2, 0) },
      ]);
      const sm = new THREE.InstancedMesh(stoolGeo, this.mat({ color: 0xc0262b, roughness: 0.5, side: THREE.DoubleSide }), desks.length * 3);
      desks.forEach((s, i) => {
        tm.setMatrixAt(i, place(s));
        const rx = s.nz;
        const rz = -s.nx;
        const spots = [
          [rx * 0.85, rz * 0.85],
          [-rx * 0.85, -rz * 0.85],
          [s.nx * 0.65 + rx * 0.3, s.nz * 0.65 + rz * 0.3],
        ];
        spots.forEach(([ox, oz], k) => sm.setMatrixAt(i * 3 + k, M(s.x + ox, 0, s.z + oz, k)));
      });
      addStatic(tm);
      addStatic(sm);
    }
  }

  // ---------------- altars ----------------
  buildAltars() {
    this.altars = [];
    for (const f of this.level.fuses) this.altars.push(buildShrine(this, f));
  }

  collectFuse(id) {
    const a = this.altars.find((x) => x.id === id);
    if (!a) return;
    a.setLit(true);
  }

  setPower(on) {
    this.power = on;
    this.dragon.setFire(on);
  }

  // Visual-only state: callers supply authoritative show age and dawn progress.
  // Reapplying a snapshot is safe; this never changes quest stage or timers.
  setNight1State(state) { this.night1?.set(state); }
  setBlackout(on) {
    if (!this.night1) return;
    this.night1.applyBlackout(!!on);
    this.night1.applyDawn(this.night1.visual?.dawn || 0);
    this.dragon.night1State = { ...this.dragon.night1State, blackout: !!on, ledCut: on ? -1e6 : 1e6, fire: 0, smoke: false };
  }
  setDawn(progress) { this.night1?.set({ stage: 'dawn', dawn: progress }); }

  // B supplies authoritative state; these effects never write it back.
  updateHorror(dt, camera, state) {
    if (!this.apparitions) this.apparitions = new Apparitions(this.group, this.level, state.viewerId);
    this.apparitions.update(dt, camera, state);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.night1?.dispose();
    this.apparitions?.dispose();
    this.scene.remove(this.group);
    for (const light of this.pool) this.scene.remove(light);
    const sharedGeometry = new Set();
    this.tex.bridgeModel.traverse((o) => {
      if (o.geometry) sharedGeometry.add(o.geometry);
    });
    const sharedTextures = new Set([...Object.values(this.tex).filter((t) => t?.isTexture), ...realismTextures]);
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !sharedGeometry.has(o.geometry)) geometries.add(o.geometry);
      for (const mat of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
        materials.add(mat);
        for (const value of Object.values(mat)) if (value?.isTexture && !sharedTextures.has(value)) textures.add(value);
      }
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    this.lm.tex.dispose();
  }

  // ---------------- per-frame ----------------
  update(t, camPos) {
    for(const p of this.dropHints || [])p.hint.visible=!!camPos && Math.hypot(camPos.x-p.x,camPos.z-p.z)<18;
    const L = this.level;
    const N = L.W * L.H;
    const lv = this.lightValue;
    const em = this.emit;
    const mp = this.monsterPos;
    this.disturb = Math.max(0, this.disturb - 0.016);
    this.dragon.update(t, camPos);
    const led = this.dragon.ledColor;
    this.waterU.time.value = t;
    this.waterU.uLed.value.copy(led);
    if (this.night1?.blackout) this.waterU.uLed.value.setRGB(0, 0, 0);
    this.waterU.uFire.value = this.dragon.fireLevel;

    if (camPos)
      for (const t of this.propTiles || []) {
        const b = t.mesh.boundingSphere || t.mesh.geometry.boundingSphere;
        t.mesh.visible = Math.hypot(b.center.x - camPos.x, b.center.z - camPos.z) < t.far + b.radius;
      }
    for (const chunk of this.cityChunks || []) {
      const distance = camPos ? Math.hypot(chunk.cx - camPos.x, chunk.cz - camPos.z) : 0;
      chunk.group.visible = distance < (this.quality === 'low' ? 1800 : 3300);
      chunk.detail.visible = distance < (this.quality === 'low' ? 350 : 650);
      if (chunk.fine) chunk.fine.visible = distance < (this.quality === 'low' ? 210 : 380);
    }
    if (t >= this.nextLightUpdate) {
      this.nextLightUpdate = t + (this.quality === 'low' ? 1 / 10 : 1 / 15);
      // Stall emit colours are written for the point pool after the grid pass.
      // Clear them before the next pass to avoid a second/additive warm source.
      for (const s of this.level.night1?.stalls || []) {
        const c = L.cellAt(s.x, s.z); lv[c] = 0;
        em.fill(0, c * 3, c * 3 + 3);
      }
      // 1. Emitters per cell.
      for (const c of this.lightSources) {
        const k = L.kind[c];
        const s = L.light[c];
        let v = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        if (k === PIER) {
          v = 0.6;
          r = 1;
          g = 0.18;
          b = 0.25;
        } else if (s !== LIGHT_OFF) {
          v = 1;
          if (k === ALLEY) {
            r = 1;
            g = 0.78;
            b = 0.5;
            v = 0.75;
          } else {
            r = this.night1 ? 0.64 : 1;
            g = this.night1 ? 0.70 : 0.55;
            b = this.night1 ? 0.75 : 0.2;
          }
          const seed = this.flickerSeed[c];
          if (s === LIGHT_FLICKER) {
            const n = Math.sin(t * 13 + seed * 50) * Math.sin(t * 7.3 + seed * 20) + Math.sin(t * 31 + seed * 9) * 0.3;
            v *= n > 0.35 ? 0.1 : n < -0.8 ? 0.4 : 1;
          }
          if (mp) {
            const [cx, cz] = L.center(c);
            const d = Math.hypot(cx - mp.x, cz - mp.z);
            if (d < 12) {
              const kk = 1 - d / 12;
              const n = Math.sin(t * 40 + seed * 70) + Math.sin(t * 17 + seed * 31);
              if (n > 1.2 - kk * 1.6) v *= 0.06;
              else v *= 1 - kk * 0.5;
            }
          }
          if (this.disturb > 0 && Math.sin(t * 60 + seed * 100) > 1 - this.disturb * 2) v *= 0.05;
        }
        // Orange is reserved for actual safe stalls, lanterns and dragon fire.
        if (this.night1 && k === ALLEY) { r = 0.82; g = 0.80; b = 0.74; }
        if (this.night1?.blackout) v = 0;
        lv[c] = v;
        em[c * 3] = r * v;
        em[c * 3 + 1] = g * v;
        em[c * 3 + 2] = b * v;
      }
      // 2. Spread to neighbours (light pools spill into alleys and onto facades).
      const data = this.lm.data;
      for (const c of this.lightTargets) {
        const x = c % L.W,
          z = Math.floor(c / L.W);
        let r = em[c * 3];
        let g = em[c * 3 + 1];
        let b = em[c * 3 + 2];
        for (const [dx, dz, w] of SPREAD) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= L.W || nz >= L.H) continue;
          const n = nz * L.W + nx;
          r += em[n * 3] * w;
          g += em[n * 3 + 1] * w;
          b += em[n * 3 + 2] * w;
        }
        data[c * 4] = Math.min(255, r * 200);
        data[c * 4 + 1] = Math.min(255, g * 200);
        data[c * 4 + 2] = Math.min(255, b * 200);
      }
      this.night1?.paintStalls();
      this.lm.tex.needsUpdate = true;

      // 3. Lamp heads follow their cell.
      const col = new THREE.Color();
      for (const h of this.lampHeads) {
        h.cells.forEach((c, i) => {
          const v = lv[c];
          if (this.night1) col.setRGB(0.04 + v * 1.8, 0.05 + v * 1.9, 0.06 + v * 2.1);
          else col.setRGB(0.08 + v * 2.2, 0.07 + v * 1.25, 0.05 + v * 0.45);
          h.mesh.setColorAt(i, col);
        });
        h.mesh.instanceColor.needsUpdate = true;
      }
      if (this.neonMat) {
        const on = !this.night1?.blackout && Math.sin(t * 9) + Math.sin(t * 23) > -0.6;
        this.neonMat.color.setRGB(on ? 2.2 : 0.25, on ? 0.6 : 0.1, on ? 1.6 : 0.2);
      }

      // 4. Point light pool at the nearest working lamps.
      if (this.pool.length && camPos) {
        const near = [];
        const cc = L.cellAt(camPos.x, camPos.z);
        const cx0 = cc % L.W;
        const cz0 = (cc / L.W) | 0;
        const R = this.pool.length > 5 ? 3 : 2;
        for (let dz = -R; dz <= R; dz++)
          for (let dx = -R; dx <= R; dx++) {
            const x = cx0 + dx;
            const z = cz0 + dz;
            if (x < 0 || z < 0 || x >= L.W || z >= L.H) continue;
            const c = z * L.W + x;
            if (lv[c] < 0.05) continue;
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
          const c = n[1];
          l.position.set(n[2], L.heightAt(n[2], n[3]) + 5.5, n[3]);
          l.color.setRGB(em[c * 3] / Math.max(0.01, lv[c]), em[c * 3 + 1] / Math.max(0.01, lv[c]), em[c * 3 + 2] / Math.max(0.01, lv[c]));
          l.intensity = lv[c] * 22;
        });
      }
    } // throttled grid lights

    // 5. Altars: candles flicker; lit incense smokes.
    const dt = this.lastVisualTime == null ? 0 : Math.max(0, Math.min(0.1, t - this.lastVisualTime));
    this.lastVisualTime = t;
    for (const a of this.altars) updateShrine(a, t, dt);
  }

  lightAt(x, z) {
    const c = this.level.cellAt(x, z);
    const d = this.lm.data;
    return Math.min(1, (d[c * 4] + d[c * 4 + 1] + d[c * 4 + 2]) / 450);
  }
}

const SPREAD = [
  [1, 0, 0.45],
  [-1, 0, 0.45],
  [0, 1, 0.45],
  [0, -1, 0.45],
  [1, 1, 0.18],
  [-1, 1, 0.18],
  [1, -1, 0.18],
  [-1, -1, 0.18],
];

export { BUILDING, WATER, PIER };
