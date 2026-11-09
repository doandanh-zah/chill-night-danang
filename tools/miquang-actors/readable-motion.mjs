import * as THREE from 'three';
import {createMiquangActor, loadMiquangCharacterAssets} from '../../src/miquang/actors/index.js';
import {cpuGLTF} from './verify.mjs';
import {createThighClothProbe} from './robe-checks.mjs';

const groups = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head'];
function centroidProbe(model) {
  const selected = Object.fromEntries(groups.map(name => [name, []])), meshes = [];
  model.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.material.name.includes('25')) return;
    meshes.push(mesh);
    const weights = mesh.geometry.attributes.skinWeight, indices = mesh.geometry.attributes.skinIndex;
    for (let i = 0; i < weights.count; i++) for (let k = 0; k < 4; k++) {
      const name = mesh.skeleton.bones[indices.getComponent(i, k)].name;
      if (selected[name] && weights.getComponent(i, k) > .5) selected[name].push({mesh, index: i});
    }
  });
  const p = new THREE.Vector3(), inverse = new THREE.Matrix4();
  return () => {
    inverse.copy(model.matrixWorld).invert();
    for (const mesh of meshes) mesh.skeleton.update();
    return Object.fromEntries(groups.map(name => {
      const center = new THREE.Vector3(); let minY = Infinity;
      for (const {mesh, index} of selected[name]) {
        mesh.getVertexPosition(index, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse); center.add(p); minY = Math.min(minY, p.y);
      }
      center.divideScalar(selected[name].length);
      return [name, {vertices: selected[name].length, position: center.toArray(), minY}];
    }));
  };
}

function edgeProbe(model) {
  const meshes = [], p = new THREE.Vector3();
  model.traverse(m => { if (m.isSkinnedMesh) meshes.push(m); });
  const positions = mesh => {
    mesh.skeleton.update(); const out = new Float32Array(mesh.geometry.attributes.position.count * 3);
    for (let i = 0; i < out.length / 3; i++) { mesh.getVertexPosition(i, p); p.toArray(out, i * 3); }
    return out;
  };
  const length = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
  const rest = meshes.map(positions), edges = meshes.map((mesh, k) => {
    const out = [], index = mesh.geometry.index;
    for (let i = 0; i < index.count; i += 3) for (let e = 0; e < 3; e++) {
      const a = index.getX(i + e), b = index.getX(i + (e + 1) % 3), before = length(rest[k], a, b);
      if (before >= .002) out.push({a, b, before});
    }
    return out;
  });
  return () => {
    const ratios = [];
    meshes.forEach((mesh, k) => { const now = positions(mesh); for (const {a, b, before} of edges[k]) ratios.push(length(now, a, b) / before); });
    ratios.sort((a, b) => a - b);
    return {checkedEdges: ratios.length, maxStretch: ratios.at(-1), p99Stretch: ratios[Math.floor(ratios.length * .99)], edgesAbove3x: ratios.filter(r => r > 3).length};
  };
}

export async function measureReadableMotion({factory = createMiquangActor} = {}) {
  const assets = await loadMiquangCharacterAssets({loader: {loadAsync: url => cpuGLTF(`public/${url}`)}});
  const report = [];
  for (const quality of ['high', 'low']) for (const [motion, speed] of [['walk', 1.8], ['run', 4.5]]) {
    const actor = factory({kind: 'pursuer', assets, quality}), model = actor.root.children[quality === 'low' ? 1 : 0].children[0];
    const centroid = centroidProbe(model), cloth = createThighClothProbe(model, {frame: model}), edges = edgeProbe(model), samples = [];
    const camera = new THREE.PerspectiveCamera(72, 1000 / 700, .12, 100);
    camera.position.set(0, 1.6, 6); camera.lookAt(0, 1.6, 0); camera.updateMatrixWorld(true);
    let minY = Infinity;
    for (let frame = 0; frame < 180; frame++) {
      actor.update({x: 0, z: speed * frame / 60, yaw: 0, speed, animation: motion, cameraDistance: 6}, 1 / 60);
      if (frame < 60 || frame % 6) continue;
      const centers = centroid();
      for (const name of ['LeftFoot', 'RightFoot']) minY = Math.min(minY, centers[name].minY);
      samples.push({frame, centers, cloth: cloth(), edges: edges()});
    }
    const excursion = {};
    for (const name of groups) {
      const points = samples.map(s => s.centers[name].position);
      const range = axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis]));
      const projected = points.map(p => new THREE.Vector3(...p).project(camera));
      excursion[name] = {vertices: samples[0].centers[name].vertices, rangeMetres: [0, 1, 2].map(range),
        projectedRangePixelsAt6m: [(Math.max(...projected.map(p => p.x)) - Math.min(...projected.map(p => p.x))) * 500,
          (Math.max(...projected.map(p => p.y)) - Math.min(...projected.map(p => p.y))) * 350]};
    }
    const turnSamples = [];
    for (let frame = 180; frame < 192; frame++) {
      const yaw = frame < 186 ? Math.PI / 2 : -Math.PI / 2;
      actor.update({x: 0, z: speed * frame / 60, yaw, speed, animation: motion, cameraDistance: 6}, 1 / 60);
      if (frame % 2 === 0) turnSamples.push({cloth: cloth(), edges: edges()});
    }
    const deformation = [...samples, ...turnSamples];
    report.push({quality, motion, speed, samples: samples.length, combinedTurnSamples: turnSamples.length, excursion, minimumSampledFootVertexY: minY,
      maxThighPenetration: Math.max(...deformation.map(s => s.cloth.maxPenetration)),
      minClothCoverage: Math.min(...deformation.map(s => s.cloth.tested / s.cloth.sampledThighVertices)),
      maxEdgeStretch: Math.max(...deformation.map(s => s.edges.maxStretch)),
      maxP99EdgeStretch: Math.max(...deformation.map(s => s.edges.p99Stretch)),
      maxEdgesAbove3x: Math.max(...deformation.map(s => s.edges.edgesAbove3x)), checkedEdgesPerSample: samples[0].edges.checkedEdges});
    actor.dispose();
  }
  assets.dispose();
  return report;
}
