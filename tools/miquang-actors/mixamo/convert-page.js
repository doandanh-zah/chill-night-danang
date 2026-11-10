import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const parse = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new FBXLoader().parse(a.buffer, ''); };
const clean = n => { const b = n.replace(/^mixamorig\d*:?/, ''); return b === 'Spine2' ? 'Chest' : b; };
const waitTexture = t => new Promise(res => { if (!t || t.image?.complete || t.image?.width) return res(); const i = setInterval(() => { if (t.image?.complete || t.image?.width) { clearInterval(i); res(); } }, 30); });
window.convert = async (charB64, clipB64, inPlace, trim = {}, speed = {}) => {
  const log = {}, source = parse(charB64); source.updateMatrixWorld(true);
  const first = new Map(), meshes = [];
  source.traverse(o => { if (o.isBone && !first.has(o.name)) first.set(o.name, o); if (o.isSkinnedMesh) meshes.push(o); });
  // Which bones actually carry skin, plus their ancestors.
  const used = new Set();
  for (const m of meshes) { const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let v = 0; v < si.count; v++) for (let k = 0; k < 4; k++) if (sw.getComponent(v, k) > 1e-3) used.add(m.skeleton.bones[si.getComponent(v, k)].name); }
  for (const n of [...used]) { let p = first.get(n)?.parent; while (p?.isBone) { used.add(p.name); p = p.parent; } }
  const bones = [], unified = new Map();
  for (const [name, b] of first) { if (!used.has(name)) continue; const u = new THREE.Bone(); u.name = clean(name); u.position.copy(b.position).multiplyScalar(.01); u.quaternion.copy(b.quaternion); unified.set(name, u); bones.push(u); }
  for (const [name, u] of unified) { const p = first.get(name).parent; if (p?.isBone) unified.get(p.name).add(u); }
  const rootBone = unified.get('mixamorigHips');
  const group = new THREE.Group(); group.name = 'ZombieGirl'; group.add(rootBone); group.updateMatrixWorld(true);
  // The T-pose scene pose must equal the FBX bind pose, otherwise rebuilt inverses would be wrong.
  let bindError = 0; for (const m of meshes) m.skeleton.bones.forEach((b, i) => { const u = unified.get(b.name); if (!u) return; const w = m.skeleton.boneInverses[i].clone().invert(), p = new THREE.Vector3().setFromMatrixPosition(w).multiplyScalar(.01), q = new THREE.Vector3().setFromMatrixPosition(u.matrixWorld); bindError = Math.max(bindError, p.distanceTo(q)); });
  log.bindErrorMetres = bindError;
  const byMaterial = new Map();
  const tmp = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of meshes) {
    const g = m.geometry, A = g.attributes, mats = [].concat(m.material), groups = g.groups.length ? g.groups : [{ start: 0, count: (g.index?.count ?? A.position.count), materialIndex: 0 }];
    nm.getNormalMatrix(m.bindMatrix);
    for (const gr of groups) {
      const mat = mats[gr.materialIndex] ?? mats[0];
      if (!byMaterial.has(mat.name)) byMaterial.set(mat.name, { source: mat, p: [], n: [], u: [], si: [], sw: [] });
      const t = byMaterial.get(mat.name);
      for (let i = gr.start; i < gr.start + gr.count; i++) {
        const v = g.index ? g.index.getX(i) : i;
        tmp.fromBufferAttribute(A.position, v).applyMatrix4(m.bindMatrix).multiplyScalar(.01); t.p.push(tmp.x, tmp.y, tmp.z);
        tmp.fromBufferAttribute(A.normal, v).applyMatrix3(nm).normalize(); t.n.push(tmp.x, tmp.y, tmp.z);
        t.u.push(A.uv.getX(v), A.uv.getY(v));
        for (let k = 0; k < 4; k++) { const w = A.skinWeight.getComponent(v, k), n = m.skeleton.bones[A.skinIndex.getComponent(v, k)].name; t.si.push(w > 1e-3 ? bones.indexOf(unified.get(n)) : 0); t.sw.push(w > 1e-3 ? w : 0); }
      }
    }
  }
  const skeleton = new THREE.Skeleton(bones); log.joints = bones.length; log.parts = [];
  const textures = new Set();
  for (const [name, t] of byMaterial) {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t.u, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(t.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(t.sw, 4));
    g = mergeVertices(g, 1e-5);
    const s = t.source; await waitTexture(s.map); await waitTexture(s.normalMap);
    const cut = /ZombieGirl_Material/.test(name);
    const mat = new THREE.MeshStandardMaterial({ name, map: s.map, normalMap: s.normalMap, roughness: .88, metalness: 0, color: 0xffffff, side: cut ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cut ? .5 : 0, transparent: false });
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace; textures.add(s.map); textures.add(s.normalMap);
    const mesh = new THREE.SkinnedMesh(g, mat); mesh.name = name; group.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
    log.parts.push({ name, tris: g.index.count / 3, verts: g.attributes.position.count, map: s.map?.image?.width, normal: s.normalMap?.image?.width });
  }
  const animations = []; log.clips = {};
  const valid = new Set(bones.map(b => b.name + '.quaternion').concat('Hips.position'));
  for (const [name, b64] of Object.entries(clipB64)) {
    const raw = parse(b64).animations[0], tracks = [];
    for (const tr of raw.tracks) {
      const [node, prop] = tr.name.split('.'), n = `${clean(node)}.${prop}`; if (!valid.has(n)) continue;
      const c = tr.clone(); c.name = n;
      if (prop === 'position') {
        for (let i = 0; i < c.values.length; i++) c.values[i] *= .01;
        const count = c.times.length;
        const drift = [c.values[(count - 1) * 3] - c.values[0], c.values[(count - 1) * 3 + 2] - c.values[2]];
        log.clips[name] = { duration: +raw.duration.toFixed(3), naturalSpeed: +(Math.hypot(...drift) / raw.duration).toFixed(3) };
        if (inPlace.includes(name)) for (let i = 0; i < count; i++) { const a = i / (count - 1); c.values[i * 3] -= drift[0] * a; c.values[i * 3 + 2] -= drift[1] * a; }
      }
      tracks.push(c);
    }
    const rate = speed[name] ?? 1; for (const t of tracks) { t.times = t.times.slice(); for (let i = 0; i < t.times.length; i++) t.times[i] /= rate; } if (rate !== 1) log.clips[name].playbackRate = rate; let clip = new THREE.AnimationClip(name, raw.duration / rate, tracks); if (trim[name]) { clip = THREE.AnimationUtils.subclip(clip, name, Math.round(trim[name][0] * 30), Math.round(trim[name][1] * 30), 30); log.clips[name].trimmed = clip.duration; } clip.optimize(); animations.push(clip);
  }
  const run = animations.find(c => c.name === 'run'); const chase = run.clone(); chase.name = 'chase'; animations.push(chase);
  const buf = await new GLTFExporter().parseAsync(group, { binary: true, animations, maxTextureSize: 2048 });
  const bytes = new Uint8Array(buf); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return { glb: btoa(s), log };
};
