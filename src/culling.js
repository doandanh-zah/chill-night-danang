import * as THREE from 'three';

// Two ways of drawing only what is on screen, on top of three's own per-object
// frustum test:
//  - splitTiles cuts a district-wide merged mesh (asphalt, paving, kerbs) into
//    square tiles. One mesh with a 4.5 km bounding sphere is always "in view",
//    so all of its triangles were drawn every frame, even those behind the camera.
//  - cullTiny skips objects that would cover less than a couple of pixels
//    (bikes, props and furniture far down the street).

// Triangles go to the tile under their centroid; each tile keeps only the
// vertices it uses. Attributes are copied as-is (normals, uvs, lightmap uvs).
export function splitTiles(geometry, size) {
  if (!(size > 0 && Number.isFinite(size))) throw new RangeError('Tile size must be positive');
  const pos = geometry.attributes.position;
  // Do not silently corrupt morph/grouped/interleaved geometry. Current city
  // ground callers use ordinary single-material attributes.
  if (!pos || Object.keys(geometry.morphAttributes).length || geometry.groups.length ||
      geometry.drawRange.start !== 0 || Number.isFinite(geometry.drawRange.count) ||
      Object.values(geometry.attributes).some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || !a.array)) {
    geometry.computeBoundingSphere();
    return [geometry];
  }
  const index = geometry.index;
  const triCount = (index ? index.count : pos.count) / 3;
  const vert = (i) => (index ? index.getX(i) : i);
  const tiles = new Map();
  for (let t = 0; t < triCount; t++) {
    const a = vert(t * 3),
      b = vert(t * 3 + 1),
      c = vert(t * 3 + 2);
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const k = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    if (!tiles.has(k)) tiles.set(k, []);
    tiles.get(k).push(a, b, c);
  }
  if (tiles.size < 2) return [geometry];
  const out = [];
  for (const verts of tiles.values()) {
    const remap = new Map();
    const newIndex = verts.map((v) => {
      if (!remap.has(v)) remap.set(v, remap.size);
      return remap.get(v);
    });
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const n = attr.itemSize;
      const arr = new attr.array.constructor(remap.size * n);
      for (const [from, to] of remap) for (let j = 0; j < n; j++) arr[to * n + j] = attr.array[from * n + j];
      g.setAttribute(name, new THREE.BufferAttribute(arr, n, attr.normalized));
    }
    g.setIndex(newIndex);
    g.computeBoundingSphere();
    out.push(g);
  }
  geometry.dispose();
  return out;
}

const _c = new THREE.Vector3();
const _spriteSphere = new THREE.Sphere(new THREE.Vector3(), Math.SQRT1_2);
// Weak ownership: never enable an application-disabled camera layer. Detached
// worlds can be collected without an extra global object registry.
const tinyState = new WeakMap();
const updatedInPass = new WeakMap();
let matrixPass = 0;
const DRAWN = 0; // the camera's default layer
const preserveMaterial = m => m && (m.blending === THREE.AdditiveBlending || m.transparent || m.opacity < 1 || m.alphaTest > 0 || m.transmission > 0);

function currentMatrix(o, pass) {
  if (updatedInPass.get(o) === pass) return;
  if (o.parent) currentMatrix(o.parent, pass);
  o.updateWorldMatrix(false, false);
  updatedInPass.set(o, pass);
}

function restoreLayer(o, state) {
  if (state?.hidden) o.layers.enable(DRAWN);
  if (state) state.hidden = false;
}

// Call before handing a scene to a different camera/layer owner, or when turning
// tiny-object culling off. Never changes `visible` or any non-default layer.
export function resetTinyCulling(root) {
  root.traverse((o) => {
    restoreLayer(o, tinyState.get(o));
    tinyState.delete(o);
  });
}

// Hides (from the camera layer, not `visible`, so game logic keeps control of
// visibility) every object whose bounding sphere projects to fewer than minPx
// pixels. Runs right before render with current world/camera matrices.
// Characters, beams and particles that opt out with frustumCulled = false are
// left alone, as are additive glows that read as points of light far away.
export function cullTiny(scene, camera, viewHeight, minPx) {
  if (!(viewHeight > 0 && minPx > 0) || !camera.layers.isEnabled(DRAWN)) {
    resetTinyCulling(scene);
    return 0;
  }
  // Refresh only pixel-cull candidates below; large static chunks cannot be
  // subpixel inside camera.far. Three updates the full scene during rendering.
  const pass = ++matrixPass;
  currentMatrix(camera, pass);
  const focal = camera.isPerspectiveCamera ? viewHeight * Math.abs(camera.projectionMatrix.elements[5]) / 2 : 0;
  const orthoScale = camera.isOrthographicCamera ? viewHeight * Math.abs(camera.projectionMatrix.elements[5]) / 2 : 0;
  let culled = 0;
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isLine || o.isSprite)) return;
    let state = tinyState.get(o);
    const mat = o.material;
    // Transparent glass, alpha foliage and thin facade overlays must not blink
    // out as a solid building turns edge-on. Keep native frustum/depth handling;
    // screen-size culling is deliberately reserved for opaque detail props.
    const delicate = Array.isArray(mat) ? mat.some(preserveMaterial) : preserveMaterial(mat);
    // Animated skin bounds can grow without geometry/instance buffer changes.
    // Keep them on Three's own (or the character's explicit) culling path.
    if (o.frustumCulled === false || o.userData.keepVisible || o.isSkinnedMesh || delicate) {
      restoreLayer(o, state);
      return;
    }
    if (!state) tinyState.set(o, state = { hidden: false, instanceVersion: -1, count: -1 });
    if (!state.hidden && !o.layers.isEnabled(DRAWN)) return;
    // An InstancedMesh's own sphere covers all instances; its geometry's only one.
    // Moving instances MUST mark instanceMatrix.needsUpdate after setMatrixAt.
    if (o.isInstancedMesh && (!o.boundingSphere || state.instanceVersion !== o.instanceMatrix.version || state.count !== o.count)) {
      o.computeBoundingSphere();
      state.instanceVersion = o.instanceMatrix.version;
      state.count = o.count;
    }
    const sphere = o.isSprite ? _spriteSphere : o.isInstancedMesh ? o.boundingSphere : o.geometry?.boundingSphere || (o.geometry?.computeBoundingSphere(), o.geometry?.boundingSphere);
    if (!sphere || !Number.isFinite(sphere.radius) || sphere.radius < 0) {
      restoreLayer(o, state);
      return;
    }
    const oldRadius = sphere.radius * o.matrixWorld.getMaxScaleOnAxis();
    // A stale large scale may keep an extra mesh for a frame, which is safe.
    // Objects that COULD be hidden always refresh current ancestor transforms.
    const minimumPixels = camera.isOrthographicCamera ? 2 * oldRadius * orthoScale : 2 * oldRadius * focal / camera.far;
    if (minimumPixels >= minPx * 1.15) {
      restoreLayer(o, state);
      return;
    }
    currentMatrix(o, pass);
    _c.copy(sphere.center).applyMatrix4(o.matrixWorld);
    const r = sphere.radius * o.matrixWorld.getMaxScaleOnAxis();
    _c.applyMatrix4(camera.matrixWorldInverse);
    const depth = -_c.z;
    // Exact sphere-projection diameter on the larger screen axis. Radial
    // distance underestimates edge props; a linear margin overdraws too many.
    const denominator = depth * depth - r * r;
    const offset2 = Math.max(_c.x * _c.x, _c.y * _c.y);
    const pixels = camera.isOrthographicCamera ? 2 * r * orthoScale : depth > r && focal ? 2 * r * focal * Math.sqrt(depth * depth + offset2 - r * r) / denominator : Infinity;
    // A small hysteresis band avoids flicker along the threshold during travel.
    const tiny = pixels < minPx * (state.hidden ? 1.15 : 1);
    if (tiny) {
      o.layers.disable(DRAWN);
      state.hidden = true;
      culled++;
    } else restoreLayer(o, state);
  });
  return culled;
}
