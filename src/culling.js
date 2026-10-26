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
  const pos = geometry.attributes.position;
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
const DRAWN = 0; // the camera's default layer

// Hides (from the camera layer, not `visible`, so game logic keeps control of
// visibility) every object whose bounding sphere projects to fewer than minPx
// pixels. Runs right before the render; matrices are at most one frame old.
// Characters, beams and particles that opt out with frustumCulled = false are
// left alone, as are additive glows that read as points of light far away.
export function cullTiny(scene, camera, viewHeight, minPx) {
  if (!(viewHeight > 0)) return 0;
  const focal = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const cam = camera.position;
  let culled = 0;
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isLine || o.isSprite) || o.frustumCulled === false || o.userData.keepVisible) return;
    if (o.material?.blending === THREE.AdditiveBlending) return;
    // An InstancedMesh's own sphere covers all instances; its geometry's only one.
    if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
    const sphere = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
    if (!sphere || sphere.radius < 0) return;
    _c.copy(sphere.center).applyMatrix4(o.matrixWorld);
    const r = sphere.radius * o.matrixWorld.getMaxScaleOnAxis();
    const d = _c.distanceTo(cam) - r;
    const tiny = d > 0 && (2 * r * focal) / d < minPx;
    if (tiny) {
      o.layers.disable(DRAWN);
      culled++;
    } else o.layers.enable(DRAWN);
  });
  return culled;
}
