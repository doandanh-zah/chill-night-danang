import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setImmediate as nextTurn} from 'node:timers/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadMiquangCharacterAssets} from '../../src/miquang/actors/index.js';

const key = url => url.includes('pursuer-high') ? 'high' : url.includes('pursuer-low') ? 'low' : 'player';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return {promise, resolve}; };
function fixture({height = 2, material} = {}) {
  const geometry = new THREE.BoxGeometry(1, height, 1);
  material ||= new THREE.MeshStandardMaterial({map: new THREE.Texture()});
  const scene = new THREE.Group(); scene.add(new THREE.Mesh(geometry, material));
  return {scene, scenes: [scene], animations: []};
}
function disposalCounts(...gltfs) {
  const counts = new Map();
  for (const gltf of gltfs) for (const scene of gltf.scenes) scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const resource of [mesh.geometry, mesh.material, mesh.material.map].filter(Boolean)) {
      if (counts.has(resource)) continue;
      counts.set(resource, 0); resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
    }
  });
  return counts;
}

test('transient retry keeps identical URLs, monotonic progress and deferred/shared disposal', async () => {
  const gltf = fixture(), counts = disposalCounts(gltf), attempts = new Map(), progress = [], callbacks = [];
  const assets = await loadMiquangCharacterAssets({baseUrl: '/same-origin/', onProgress: p => { progress.push(p); if (progress.length === 1) throw Error('UI'); }, loader: {
    async loadAsync(url, onProgress) {
      callbacks.push(onProgress); assert.ok(url.startsWith('/same-origin/assets/'));
      const n = (attempts.get(url) || 0) + 1; attempts.set(url, n);
      onProgress({loaded: n === 1 ? 90 : 10, total: 100});
      if (key(url) === 'high' && n === 1) throw new TypeError('Failed to fetch');
      onProgress({loaded: NaN, total: 100}); onProgress({loaded: 100, total: 100});
      return gltf;
    },
  }});
  assert.deepEqual([...attempts.values()].sort(), [1, 1, 2]);
  assert.ok(progress.every((p, i) => Number.isFinite(p) && p >= 0 && p <= 1 && (i === 0 || p >= progress[i - 1])));
  assert.equal(progress.at(-1), 1);
  const release = assets.acquire(); assets.dispose(); assets.dispose();
  assert.equal(assets.disposed, false); assert.ok([...counts.values()].every(n => n === 0));
  release(); release(); assert.equal(assets.disposed, true); assert.ok([...counts.values()].every(n => n === 1));
  const notifications = progress.length;
  for (const callback of callbacks) callback({loaded: 1, total: 1});
  assert.equal(progress.length, notifications, 'settled/retried requests cannot publish late progress');
});

test('exhausted retries await other real results and clean them exactly once', async () => {
  const exhausted = deferred(), late = deferred(), a = fixture(), b = fixture();
  const counts = disposalCounts(a, b); let attempts = 0, settled = false;
  const pending = loadMiquangCharacterAssets({loader: {async loadAsync(url) {
    if (key(url) === 'high') { if (++attempts === 3) exhausted.resolve(); throw new TypeError('Load failed'); }
    if (key(url) === 'low') { await late.promise; return a; }
    return b;
  }}}).catch(error => { settled = true; return error; });
  await exhausted.promise; await nextTurn();
  assert.equal(settled, false, 'no early rejection/orphan of the pending successful asset');
  late.resolve(); const error = await pending;
  assert.equal(attempts, 3); assert.equal(error.code, 'CHARACTER_ASSET_LOAD_FAILED');
  assert.match(error.message, /pursuer high.*after 3 attempts/); assert.doesNotMatch(error.message, /replacement/);
  assert.ok(error.cause instanceof TypeError); assert.ok([...counts.values()].every(n => n === 1));
});

test('404 and invalid bounds are permanent, accurately named, and returned/extra scenes are cleaned', async () => {
  const invalid = fixture({height: 0}), valid = fixture({material: invalid.scene.children[0].material}), extra = fixture();
  valid.scenes.push(extra.scene);
  const counts = disposalCounts(invalid, valid), attempts = {}, progress = [];
  const http404 = Object.assign(new Error('Not found'), {response: new Response(null, {status: 404})});
  await assert.rejects(loadMiquangCharacterAssets({onProgress: p => progress.push(p), loader: {async loadAsync(url, onProgress) {
    const k = key(url); attempts[k] = (attempts[k] || 0) + 1; onProgress({loaded: 100, total: 100});
    if (k === 'player') throw http404;
    return k === 'high' ? invalid : valid;
  }}}), error => {
    assert.match(error.message, /player \(assets\/models\/realism\/player.glb\): HTTP 404 after 1 attempt/);
    assert.match(error.message, /pursuer high.*invalid character data/);
    assert.equal(error.failures.find(f => f.key === 'high').stage, 'validation'); return true;
  });
  assert.deepEqual(attempts, {high: 1, low: 1, player: 1});
  assert.ok(progress.at(-1) < 1, 'download completion is not validation completion');
  assert.ok([...counts.values()].every(n => n === 1), 'invalid bounds and non-default scene resources included');
});

test('parse/type/abort/rate-limit errors are not blindly retried', async () => {
  const permanent = [new SyntaxError('Invalid GLB JSON'), new TypeError('Cannot read properties of undefined'),
    new DOMException('Cancelled', 'AbortError'), Object.assign(new Error('Rate limited'), {response: new Response(null, {status: 429})}),
    Object.assign(new Error('Explicit server backoff'), {response: new Response(null, {status: 503, headers: {'Retry-After': '30'}})})];
  for (const failure of permanent) {
    let attempts = 0; const gltf = fixture(), counts = disposalCounts(gltf);
    await assert.rejects(loadMiquangCharacterAssets({loader: {async loadAsync(url) {
      if (key(url) === 'player') { attempts++; throw failure; } return gltf;
    }}}), error => error.cause === failure && /player.*after 1 attempt/.test(error.message));
    assert.equal(attempts, 1); assert.ok([...counts.values()].every(n => n === 1));
  }
});

function minimalGlb() {
  const binary = Buffer.from(new Float32Array([-.5, 0, 0, .5, 0, 0, 0, 2, 0]).buffer);
  const document = {asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0]}], nodes: [{mesh: 0}],
    meshes: [{primitives: [{attributes: {POSITION: 0}}]}], buffers: [{byteLength: binary.length}],
    bufferViews: [{buffer: 0, byteLength: binary.length}], accessors: [{bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-.5, 0, 0], max: [.5, 2, 0]}]};
  const json = Buffer.from(JSON.stringify(document)), padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const header = Buffer.alloc(20), chunk = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + padded.length + binary.length, 8);
  header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  chunk.writeUInt32LE(binary.length); chunk.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([header, padded, chunk, binary]); return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

test('installed FileLoader/GLTFLoader expose Response status and fetch errors; malformed GLB is not retried', async t => {
  const bytes = minimalGlb(), observed = [], real = new GLTFLoader(); let mode = 'recover', attempts = {};
  t.mock.method(globalThis, 'fetch', async request => {
    const k = key(request.url), n = attempts[k] = (attempts[k] || 0) + 1;
    if (mode === 'recover' && n === 1) {
      if (k === 'high') return new Response(null, {status: 503});
      if (k === 'player') throw new TypeError('Failed to fetch');
    }
    const data = mode === 'invalid' && k === 'low' ? new TextEncoder().encode('invalid glb').buffer : bytes;
    // Exercise FileLoader's documented no-stream branch without a DOM progress polyfill.
    return {status: 200, body: undefined, arrayBuffer: async () => data};
  });
  const loader = {loadAsync: (url, progress) => real.loadAsync(url, progress).catch(error => { observed.push(error); throw error; })};
  const assets = await loadMiquangCharacterAssets({baseUrl: 'https://fixture.invalid/', loader});
  assert.deepEqual(attempts, {high: 2, low: 1, player: 2});
  assert.ok(observed.some(e => e.response?.status === 503)); assert.ok(observed.some(e => e.name === 'TypeError'));
  assets.dispose(); mode = 'invalid'; attempts = {};
  await assert.rejects(loadMiquangCharacterAssets({baseUrl: 'https://fixture.invalid/', loader}), /pursuer low.*after 1 attempt/);
  assert.deepEqual(attempts, {high: 1, low: 1, player: 1}); assert.ok(observed.at(-1) instanceof SyntaxError);
});
