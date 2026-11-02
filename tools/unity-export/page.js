// In-page half of tools/export-unity.mjs. Runs inside a booted solo round and
// hands the static city, the quest props and the gameplay data to the Unity
// port (unity/ChillNightDanang) through window.__save(name, base64).
//
// Coordinates stay in this game's space (x east, y up, z south, metres); the
// Unity importer mirrors z. Meshes are baked to world space and merged per
// 128 m tile and per material so Unity gets few, cullable renderers.

const TILE = 128;
const SKIP_GROUPS = /^(drop:|quest-props|Peripheral impression)/;

function b64(buf) {
  const bytes = new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function threeModule() {
  const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\.vite\/deps\/three\.js/.test(n));
  if (!url) throw new Error('three.js dependency URL not found');
  return import(url);
}

export async function exportAll({ chunkBytes = 8 << 20 } = {}) {
  const THREE = await threeModule();
  const g = window.__cnd.game;
  const { world, level: L, scene } = g;
  scene.updateMatrixWorld(true);
  const save = (name, data) => window.__save(name, typeof data === 'string' ? btoa(unescape(encodeURIComponent(data))) : b64(data));

  // ---------------------------------------------------------------- textures
  const textures = [];
  const texIndex = new Map();
  const canvas = document.createElement('canvas');
  async function textureId(tex) {
    if (!tex || !tex.image) return -1;
    const img = tex.image;
    if (texIndex.has(img)) return texIndex.get(img);
    const w = img.width || img.videoWidth, h = img.height || img.videoHeight;
    if (!w || !h) return -1;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (img.data) {
      // DataTexture
      const id = new ImageData(new Uint8ClampedArray(img.data.buffer.slice(0)), w, h);
      ctx.putImageData(id, 0, 0);
    } else ctx.drawImage(img, 0, 0);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const id = textures.length;
    const file = `tex_${id}.png`;
    save(file, new Uint8Array(await blob.arrayBuffer()));
    textures.push({ file, w, h, srgb: tex.colorSpace === 'srgb', repeat: tex.wrapS === THREE.RepeatWrapping || tex.wrapT === THREE.RepeatWrapping });
    texIndex.set(img, id);
    return id;
  }

  // --------------------------------------------------------------- materials
  const materials = [];
  const matIndex = new Map();
  const hex = (c) => (c ? `#${c.getHexString()}` : null);
  async function materialId(m, extra = {}) {
    const map = m.map || null, emap = m.emissiveMap || null;
    const sig = [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, map?.image && (await textureId(map)), emap?.image && (await textureId(emap)),
      m.transparent, m.opacity, m.side, m.alphaTest, m.vertexColors, m.blending, m.metalness, m.depthWrite, extra.kind || ''].join('|');
    if (matIndex.has(sig)) return matIndex.get(sig);
    const id = materials.length;
    materials.push({
      name: m.name || '',
      unlit: m.type === 'MeshBasicMaterial' || m.type === 'SpriteMaterial',
      color: hex(m.color) || '#ffffff',
      emissive: hex(m.emissive) || '#000000',
      emissiveIntensity: m.emissiveIntensity ?? 1,
      map: await textureId(map),
      emissiveMap: await textureId(emap),
      transparent: !!m.transparent,
      additive: m.blending === THREE.AdditiveBlending,
      opacity: m.opacity ?? 1,
      alphaTest: m.alphaTest || 0,
      doubleSided: m.side === THREE.DoubleSide,
      vertexColors: !!m.vertexColors,
      metalness: m.metalness ?? 0,
      roughness: m.roughness ?? 1,
      depthWrite: m.depthWrite !== false,
      kind: extra.kind || '',
    });
    matIndex.set(sig, id);
    return id;
  }

  // -------------------------------------------------------------- geometry
  // A bucket gathers baked triangles for one (tile, material) pair.
  function makeBucket() {
    return { pos: [], nor: [], uv: [], col: [], idx: [], n: 0 };
  }
  const tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3(), tmpUV = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  function bake(bucket, geo, matrix, uvMatrix, flipV, useColor) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = useColor ? geo.attributes.color : null;
    if (!P) return;
    nm.getNormalMatrix(matrix);
    const base = bucket.n;
    const lin2srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    for (let i = 0; i < P.count; i++) {
      tmpV.fromBufferAttribute(P, i).applyMatrix4(matrix);
      bucket.pos.push(tmpV.x, tmpV.y, tmpV.z);
      if (N) tmpN.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      else tmpN.set(0, 1, 0);
      bucket.nor.push(tmpN.x, tmpN.y, tmpN.z);
      if (U) {
        tmpUV.set(U.getX(i), U.getY(i), 1);
        if (uvMatrix) tmpUV.applyMatrix3(uvMatrix);
        bucket.uv.push(tmpUV.x, flipV ? 1 - tmpUV.y : tmpUV.y);
      } else bucket.uv.push(0, 0);
      if (C) {
        const a = C.itemSize > 3 ? C.getW(i) : 1;
        bucket.col.push(lin2srgb(C.getX(i)) * 255, lin2srgb(C.getY(i)) * 255, lin2srgb(C.getZ(i)) * 255, a * 255);
      } else bucket.col.push(255, 255, 255, 255);
    }
    const flip = matrix.determinant() < 0;
    const I = geo.index;
    const triCount = I ? I.count : P.count;
    for (let i = 0; i + 2 < triCount; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
      if (flip) bucket.idx.push(base + a, base + c, base + b);
      else bucket.idx.push(base + a, base + b, base + c);
    }
    bucket.n += P.count;
  }

  function uvTransform(m) {
    const t = m.map || m.emissiveMap;
    if (!t) return { uvMatrix: null, flipV: false };
    t.updateMatrix();
    const ident = t.matrix.elements.every((v, i) => Math.abs(v - [1, 0, 0, 0, 1, 0, 0, 0, 1][i]) < 1e-9);
    return { uvMatrix: ident ? null : t.matrix.clone(), flipV: !t.flipY };
  }

  // Bakes every renderable mesh under root into buckets keyed by `keyOf`.
  async function collect(root, buckets, keyOf, relativeTo = null, kindOf = () => '') {
    const inv = relativeTo ? relativeTo.matrixWorld.clone().invert() : null;
    const meshes = [];
    root.traverse((o) => {
      if (!o.visible && o !== root) return;
      if (o.isMesh) meshes.push(o);
    });
    const im = new THREE.Matrix4(), wm = new THREE.Matrix4();
    let skipped = 0;
    for (const o of meshes) {
      let hidden = false;
      for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) hidden = true;
      if (hidden) continue;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const m0 = mats[0];
      const kind = kindOf(o, m0);
      if (m0.isShaderMaterial && !kind) {
        skipped++;
        continue;
      }
      const mat = m0.isShaderMaterial ? new THREE.MeshBasicMaterial({ color: 0x0b1420 }) : m0;
      const mid = await materialId(mat, { kind });
      const { uvMatrix, flipV } = uvTransform(mat);
      const useColor = !!mat.vertexColors && !!o.geometry.attributes.color;
      const count = o.isInstancedMesh ? o.count : 1;
      for (let k = 0; k < count; k++) {
        wm.copy(o.matrixWorld);
        if (o.isInstancedMesh) {
          o.getMatrixAt(k, im);
          wm.multiply(im);
        }
        if (inv) wm.premultiply(inv);
        const e = wm.elements;
        const key = keyOf(e[12], e[14], o, mid);
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = { mat: mid, key, ...makeBucket() }));
        if (b.n > 600000) {
          // keep meshes well inside 32-bit index limits and Unity's import comfort zone
          const k2 = key + '+';
          let b2 = buckets.get(k2);
          if (!b2) buckets.set(k2, (b2 = { mat: mid, key: k2, ...makeBucket() }));
          b = b2;
        }
        bake(b, o.geometry, wm, uvMatrix, flipV, useColor);
      }
    }
    return skipped;
  }

  // Writes buckets as one binary blob plus a table: per mesh float32 pos/nor,
  // float32 uv, uint8 rgba, uint32 indices, each section 4-byte aligned.
  function writeMeshes(prefix, buckets) {
    const list = [];
    let parts = [], partBytes = 0, partNo = 0;
    const flush = () => {
      if (!parts.length) return;
      const total = parts.reduce((s, p) => s + p.byteLength, 0);
      const out = new Uint8Array(total);
      let o = 0;
      for (const p of parts) {
        out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o);
        o += p.byteLength;
      }
      save(`${prefix}_${partNo}.bytes`, out);
      parts = [];
      partBytes = 0;
      partNo++;
    };
    for (const b of buckets.values()) {
      if (!b.n || !b.idx.length) continue;
      const pos = new Float32Array(b.pos), nor = new Float32Array(b.nor), uv = new Float32Array(b.uv), col = new Uint8Array(b.col), idx = new Uint32Array(b.idx);
      const bytes = pos.byteLength + nor.byteLength + uv.byteLength + col.byteLength + idx.byteLength;
      if (partBytes + bytes > chunkBytes && parts.length) flush();
      list.push({ name: b.key, mat: b.mat, file: `${prefix}_${partNo}.bytes`, offset: partBytes, verts: b.n, indices: b.idx.length });
      parts.push(pos, nor, uv, col, idx);
      partBytes += bytes;
    }
    flush();
    return list;
  }

  // ------------------------------------------------------------- static city
  const waterMesh = new Set();
  world.group.traverse((o) => {
    if (o.isMesh && o.material?.isShaderMaterial && o.material.uniforms?.uLed && o.material.uniforms?.uBridgeZ) waterMesh.add(o);
  });
  const dragonMats = new Set();
  if (world.dragon?.mat) [].concat(world.dragon.mat).forEach((m) => dragonMats.add(m));
  const kindOf = (o, m) => (waterMesh.has(o) ? 'water' : dragonMats.has(m) ? 'dragonLed' : /LED/.test(m.name || '') ? 'dragonLed' : '');

  // Buildings are rebuilt in Unity from per-building data (below), so their
  // merged façade chunks are not baked. Street furniture tiles are hidden by
  // distance from the camera at runtime: show them all, and record their draw
  // distance so Unity can cull the baked tiles the same way.
  const buildingGroups = new Set((world.cityChunks || []).map((c) => c.group));
  const farOf = new Map();
  for (const t of world.propTiles || []) {
    t.mesh.visible = true;
    farOf.set(t.mesh, t.far);
  }
  const cityBuckets = new Map();
  let skippedShader = 0;
  for (const child of world.group.children) {
    if (SKIP_GROUPS.test(child.name || '')) continue;
    if (child.isSprite || child.isLine || child.isPoints) continue;
    if (buildingGroups.has(child)) {
      // Only the M Landmark flag façade stays baked.
      const hidden = [];
      child.traverse((o) => {
        if (o.isMesh && !/^M Landmark/.test(o.name) && o.visible) hidden.push(o);
      });
      for (const o of hidden) o.visible = false;
      skippedShader += await collect(child, cityBuckets, (x, z, o, mid) => `t${Math.floor(x / TILE)}_${Math.floor(z / TILE)}_m${mid}`, null, kindOf);
      for (const o of hidden) o.visible = true;
      continue;
    }
    const far = farOf.get(child);
    skippedShader += await collect(child, cityBuckets, (x, z, o, mid) => `t${Math.floor(x / TILE)}_${Math.floor(z / TILE)}_m${mid}${far ? `_f${Math.round(far)}` : ''}`, null, kindOf);
  }
  const cityMeshes = writeMeshes('city', cityBuckets);
  cityBuckets.clear();

  // Lamp glows (sprites) as points for billboards.
  const glows = [];
  world.group.traverse((o) => {
    if (!o.isSprite) return;
    const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    glows.push({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), s: +o.scale.x.toFixed(2), c: `#${o.material.color.getHexString()}`, o: +o.material.opacity.toFixed(2) });
  });

  // ------------------------------------------------------------ props
  // Each prop root is exported in its own local space with its world pose.
  const props = [];
  const propBuckets = new Map();
  async function prop(name, obj, meta = {}, meshes = true) {
    if (obj && !obj.isObject3D) obj = obj.group;
    if (!obj) return;
    obj.updateMatrixWorld(true);
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    obj.matrixWorld.decompose(pos, q, s);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const wasVisible = obj.visible;
    obj.visible = true;
    if (meshes) await collect(obj, propBuckets, (x, z, o, mid) => `${name}|m${mid}`, obj, kindOf);
    obj.visible = wasVisible;
    props.push({ name, x: pos.x, y: pos.y, z: pos.z, yaw: e.y, ...meta });
  }
  // One shared rental bike split into the parts that move when it is ridden
  // (body, rear wheel, steering group, front wheel inside it, cranks), each in
  // its own space at rest. Unity builds every bike from these.
  const bikeParts = [];
  async function bikeModel(v) {
    const saved = [v.front.rotation.x, v.rear.rotation.x, v.steer.rotation.y, v.crank.rotation.x, v.group.rotation.z];
    v.front.rotation.x = v.rear.rotation.x = v.steer.rotation.y = v.crank.rotation.x = v.group.rotation.z = 0;
    v.group.updateMatrixWorld(true);
    const parts = { rear: [v.rear, v.group], steer: [v.steer, v.group], front: [v.front, v.steer], crank: [v.crank, v.group] };
    const hideAll = (on) => { for (const [o] of Object.values(parts)) o.visible = on; };
    hideAll(false);
    await collect(v.group, propBuckets, (x, z, o, mid) => `bikemodel:body|m${mid}`, v.group, kindOf);
    for (const [k, [o, parent]] of Object.entries(parts)) {
      hideAll(false);
      o.visible = true;
      await collect(o, propBuckets, (x, z, oo, mid) => `bikemodel:${k}|m${mid}`, o, kindOf);
      bikeParts.push({ name: k, parent: parent === v.group ? 'body' : 'steer', x: o.position.x, y: o.position.y, z: o.position.z });
    }
    hideAll(true);
    [v.front.rotation.x, v.rear.rotation.x, v.steer.rotation.y, v.crank.rotation.x, v.group.rotation.z] = saved;
    v.group.updateMatrixWorld(true);
  }
  const P = g.props;
  if (P) {
    await prop('bag', P.bag);
    if (P.bikes?.length) await bikeModel(P.bikes[0]);
    for (const [i, b] of (P.bikes || []).entries()) await prop(`bike${i}`, b.group, { bike: i }, false);
    for (const [i, m] of (P.machines || []).entries()) await prop(`machine${i}`, m, { machine: i });
    for (const [i, c] of (P.containers || []).entries()) await prop(`container${i}`, c, { container: i });
    await prop('hairpin', P.hairpin);
    await prop('lantern', P.lantern);
    // Any remaining static children of the quest root (racks, ferry hut, shrine set).
    const used = new Set();
    for (const v of [P.bag, P.hairpin, P.lantern, ...(P.bikes || []), ...(P.machines || []), ...(P.containers || [])]) if (v) used.add(v.isObject3D ? v : v.group);
    let k = 0;
    for (const c of P.root.children) if (!used.has(c)) await prop(`static${k++}:${c.name}`, c, { static: true });
  }
  for (const child of world.group.children) if (/^drop:/.test(child.name || '')) await prop(child.name, child, { drop: true });
  const propMeshes = writeMeshes('props', propBuckets);
  propBuckets.clear();

  // ------------------------------------------------------------ opening film set
  // src/opening-scene.js builds a small authored set (room, window, riverside,
  // a miniature Dragon Bridge). Static parts are merged per material; the door
  // and fan rotor keep their hinge points; the figure and keepsake toggle.
  // Builds without the opening film (it was bypassed on main) export no set:
  // `opening` is null and `meshes.set` is empty.
  const openingModule = '/src/opening-scene.js'; // a variable, so Vite does not resolve it ahead of time
  const OpeningScene = await import(/* @vite-ignore */ openingModule).then((m) => m.OpeningScene, () => null);
  let setMeshes = [], setNodes = null;
  if (OpeningScene) {
  const set = new OpeningScene(world.tex.bridgeModel, 1);
  set.scene.updateMatrixWorld(true);
  const roles = new Map([[set.phone, 'set:phone'], [set.cityLights, 'set:cityLights'], [set.reflection, 'set:reflection'], [set.water?.material, 'set:water'], [set.bridgeGold, 'set:gold']]);
  const setKind = (o, m) => roles.get(m) || '';
  const setBuckets = new Map();
  const moving = { door: set.door, rotor: set.rotor, figure: set.figure, keepsake: set.keepsake };
  // InstancedMesh batches of the set boxes include the water slab; the original box is detached.
  for (const o of Object.values(moving)) o.visible = false;
  await collect(set.scene, setBuckets, (x, z, o, mid) => `set:static|m${mid}`, null, setKind);
  setNodes = {};
  for (const [k, o] of Object.entries(moving)) {
    o.visible = true;
    const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    // Hinged parts are baked around their own pivot; the others stay in set space.
    const hinged = k === 'door' || k === 'rotor';
    await collect(o, setBuckets, (x, z, oo, mid) => `set:${k}|m${mid}`, hinged ? o : null, setKind);
    setNodes[k] = hinged ? { x: p.x, y: p.y, z: p.z } : { x: 0, y: 0, z: 0 };
  }
  setMeshes = writeMeshes('set', setBuckets);
  set.dispose();
  }

  // ------------------------------------------------------------ level data
  const lmOn = new Uint8Array(world.lm.data);
  const enc = (a) => b64(a instanceof Uint8Array ? a : new Uint8Array(a.buffer));
  // Bridge deck heights, sampled every 0.5 m over the cells that are raised.
  let hx0 = Infinity, hz0 = Infinity, hx1 = -Infinity, hz1 = -Infinity;
  for (let c = 0; c < L.W * L.H; c++) {
    const [x, z] = L.center(c);
    if (L.heightAt(x, z) > 0.01) {
      hx0 = Math.min(hx0, x - 4); hz0 = Math.min(hz0, z - 4); hx1 = Math.max(hx1, x + 4); hz1 = Math.max(hz1, z + 4);
    }
  }
  const step = 0.5, hw = Math.ceil((hx1 - hx0) / step) + 1, hh = Math.ceil((hz1 - hz0) / step) + 1;
  const heights = new Float32Array(hw * hh);
  for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) heights[j * hw + i] = L.heightAt(hx0 + i * step, hz0 + j * step);
  const paving = new Float32Array(hw * hh);

  // ------------------------------------------------------------ buildings
  // Footprints, heights and frontages as the web game derives them
  // (building-massing.js, frontages.js); Unity builds the façades.
  const { CITY } = await import('/src/geography.js');
  const { buildingHeight } = await import('/src/building-massing.js');
  const { FRONTAGES, SIGN_NAMES } = await import('/src/frontages.js');
  const { APEC } = await import('/src/landmark-data.js');
  const notBuilt = new Set([APEC.id, 'way/295178275', 'way/295178280']);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const buildings = [];
  for (const b of CITY.buildings) {
    if (notBuilt.has(b.id)) continue;
    const p = b.points.slice(0, -1);
    if (p.length < 3) continue;
    let tris = [];
    try {
      tris = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []).flat();
    } catch (e) {
      tris = [];
    }
    const f = FRONTAGES.get(b.id) || {};
    buildings.push({
      id: b.id, name: b.name || '', kind: b.kind || '', h: buildingHeight(b), proc: b.procedural ? 1 : 0,
      p: p.map(([x, z]) => [r3(x), r3(z)]), t: tris,
      fe: f.edge ?? 0, fn: f.name || '', fk: f.kind || '', road: f.road || '',
    });
  }
  const streetProps = L.props.map((p) => ({ type: p.type, x: r3(p.x), z: r3(p.z), rot: r3(p.rot || 0), w: p.w, d: p.d, color: p.color }));

  const me = g.me;
  const level = {
    version: 1,
    seed: L.seed,
    W: L.W, H: L.H, cell: 4, size: L.size,
    kind: enc(L.kind), polyCell: enc(L.polyCell), light: enc(L.light),
    lampCells: L.lampCells,
    walkable: L.walkable,
    spawnCell: L.spawnCell,
    exit: L.exit,
    hides: L.hides, fuses: L.fuses, drops: L.drops,
    solids: L.solids.map((s) => ({ p: s.pts.map(([x, z]) => [+x.toFixed(3), +z.toFixed(3)]), b: s.bridge ? 1 : 0, s: s.sight ? 1 : 0 })),
    colliders: L.colliders.map((c) => [c.minx, c.minz, c.maxx, c.maxz, c.kind]),
    heights: { x0: hx0, z0: hz0, step, w: hw, h: hh, data: enc(heights) },
    quest: L.quest,
    frame: { zc: L.frame.zc, halfW: L.frame.halfW, deckX0: L.frame.deckX0, deckX1: L.frame.deckX1, angle: L.frame.angle },
    player: { x: me.x, z: me.z, yaw: me.yaw },
    monster: g.ai ? { x: g.ai.x, z: g.ai.z, yaw: g.ai.yaw } : null,
    lightmap: { on: enc(lmOn) },
    glows,
    fog: { color: `#${scene.fog.color.getHexString()}`, density: scene.fog.density },
    ambient: scene.children.filter((c) => c.isAmbientLight).map((a) => ({ color: `#${a.color.getHexString()}`, intensity: a.intensity })),
    exposure: g.renderer.toneMappingExposure,
    materials, textures,
    meshes: { city: cityMeshes, props: propMeshes, set: setMeshes },
    props,
    buildings,
    signNames: SIGN_NAMES,
    streetProps,
    bikeParts,
    opening: setNodes ? { nodes: setNodes } : null,
  };
  void paving;

  // Dream blackout lightmap: what the city looks like after the bag is opened.
  L.enterDream?.();
  world.power = 0;
  for (let i = 0; i < 4; i++) world.update(g.elapsed + 30 + i * 0.5, g.camera.position);
  level.lightmap.dream = enc(new Uint8Array(world.lm.data));

  save('level.json', JSON.stringify(level));
  return { buildings: buildings.length, streetProps: streetProps.length, textures: textures.length, materials: materials.length, cityMeshes: cityMeshes.length, propMeshes: propMeshes.length, props: props.length, glows: glows.length, skippedShader, heights: [hw, hh] };
}
