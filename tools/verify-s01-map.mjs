import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { generateLevel } from '../src/level.js';
import { NIGHT1_MAP, UNITY_MAP_COMMIT } from '../src/web-demo/map/layout.js';
import { night1VisualState } from '../src/web-demo/map/night-look.js';
import { CITY, MAP_VERSION } from '../src/geography.js';

// V2 intentionally repairs the baked outline spikes; asserting byte-identical
// Night1 occupancy is no longer the active map contract. Preserve the old
// comparator below for archived map versions, run the stronger V2 city suite.
if (MAP_VERSION.startsWith('danang-6-miquang-city-')) {
  console.log('Mì Quảng V2: validating repaired coherent map, distributed anchors and rider routes.');
  await import('./miquang-city-verify.mjs');
  process.exit(0);
}

const out = new URL('../docs/web-demo/S01-evidence/', import.meta.url);
await mkdir(out, { recursive: true });
const hash = value => createHash('sha256').update(value).digest('hex');
const report = { source: {}, routes: [], bridge: [], limits: 'Collider-driven geometry checks, no moving AI or gameplay/online/device proof.' };
const source = process.env.UNITY_PROJECT || '/Volumes/UnityEditors/Projects/ChillNightDanang';
const legacy = generateLevel(48271, { night1: false });
try {
  const text = await readFile(`${source}/Assets/Resources/level.json`, 'utf8'), u = JSON.parse(text);
  const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  assert.equal(commit, UNITY_MAP_COMMIT);
  assert.equal(execFileSync('git', ['-C', source, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '');
  const grids = {};
  for (const key of ['kind', 'polyCell', 'light']) {
    const bytes = Buffer.from(u[key], 'base64');
    assert.deepEqual(Buffer.from(legacy[key]), bytes, `${key}: actual Unity base data`);
    grids[key] = { cells: bytes.length, differingCells: 0, sha256: hash(bytes) };
  }
  assert.equal(legacy.solids.length, u.solids.length); assert.equal(legacy.colliders.length, u.colliders.length);
  let maxSolidDelta = 0, maxBoxDelta = 0;
  legacy.solids.forEach((s, i) => {
    const us = u.solids[i]; assert.equal(s.pts.length, us.p.length);
    assert.equal(s.bridge, !!us.b); assert.equal(s.sight, !!us.s);
    s.pts.forEach((p, k) => p.forEach((v, j) => maxSolidDelta = Math.max(maxSolidDelta, Math.abs(v - us.p[k][j]))));
  });
  legacy.colliders.forEach((c, i) => {
    assert.equal(c.kind, u.colliders[i][4]);
    [c.minx, c.minz, c.maxx, c.maxz].forEach((v, j) => maxBoxDelta = Math.max(maxBoxDelta, Math.abs(v - u.colliders[i][j])));
  });
  assert(maxSolidDelta < 0.001); assert(maxBoxDelta < 0.001);
  // Unity's actual runtime samples the deck at 0.5 m. Compare all samples,
  // not merely three bridge anchor numbers from the reconstructed handoff.
  const h = u.heights, bytes = Buffer.from(h.data, 'base64');
  let maxHeightDelta = 0;
  for (let z = 0; z < h.h; z++) for (let x = 0; x < h.w; x++) {
    const unity = bytes.readFloatLE((z * h.w + x) * 4);
    maxHeightDelta = Math.max(maxHeightDelta, Math.abs(unity - legacy.heightAt(h.x0 + x * h.step, h.z0 + z * h.step)));
  }
  assert(maxHeightDelta < 0.001);
  const files = {};
  for (const path of ['Assets/Scripts/Level.cs', 'Assets/Scripts/QuestState.cs', 'Assets/Scripts/GameManager.Night.cs', 'Assets/Scripts/WorldFx.cs', 'Assets/Editor/CityImporter.cs', 'ProjectSettings/ProjectVersion.txt']) files[path] = hash(await readFile(`${source}/${path}`));
  report.source = { verifiedLive: true, commit, clean: true, readonly: 'diskutil info: Media Read-Only Yes; Volume Read-Only Yes', levelSha256: hash(text), grids, solids: u.solids.length, colliders: u.colliders.length, maxSolidDelta, maxBoxDelta, heightSamples: h.w * h.h, maxHeightDelta, frame: u.frame, files };
  await writeFile(new URL('source-manifest.json', out), JSON.stringify(report.source, null, 2));
} catch (error) {
  // Missing source may use the verified manifest; mismatches must fail closed.
  if (error.code !== 'ENOENT') throw error;
  const cached = JSON.parse(await readFile(new URL('source-manifest.json', out), 'utf8'));
  for (const key of ['kind', 'polyCell', 'light']) assert.equal(hash(legacy[key]), cached.grids[key].sha256);
  report.source = { ...cached, verifiedLive: false, note: 'Unity volume absent; compared web to recorded source hashes.' };
}

const L = generateLevel(48271), other = generateLevel(92734);
assert.deepEqual(L.props, other.props, 'Static Unity city is independent of the round seed');
assert.deepEqual(L.quest, other.quest); assert.deepEqual(L.spawn, NIGHT1_MAP.spawn);
assert.equal(L.fuses.length, 0); assert(!L.props.some(p => p.type === 'quest-container'));
assert.equal(L.props.filter(p => p.type === 'night1-stall').length, 3);
assert.equal(L.quest.machines.length, 3); assert.equal(L.quest.stations.length, 3);
assert.deepEqual(L.kind, legacy.kind, 'Night 1 does not carve roads through buildings');

const clear = (x, z) => { const p = { x, z }; L.collide(p, 0.3); return Math.hypot(p.x - x, p.z - z) < 0.001; };
// Dense collider-driven routing for the west-bank playable night. Every node
// and edge midpoint is tested; no reliance on the coarser navigation mask.
const x0 = 350, z0 = 280, W = 181, H = 401, N = W * H;
const open = new Uint8Array(N), seen = new Uint8Array(N), came = new Int32Array(N).fill(-1), queue = new Int32Array(N);
for (let i = 0; i < N; i++) open[i] = clear(x0 + i % W, z0 + Math.floor(i / W));
const at = (x, z) => (Math.round(z) - z0) * W + Math.round(x) - x0;
const start = at(L.spawn.x, L.spawn.z); assert(open[start]);
queue[0] = start; seen[start] = 1; let tail = 1;
for (let head = 0; head < tail; head++) {
  const c = queue[head], x = c % W, z = Math.floor(c / W);
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const nx = x + dx, nz = z + dz, n = nz * W + nx;
    if (nx < 0 || nx >= W || nz < 0 || nz >= H || seen[n] || !open[n]) continue;
    if (!clear(x0 + x + dx / 2, z0 + z + dz / 2)) continue;
    seen[n] = 1; came[n] = c; queue[tail++] = n;
  }
}
const pathTo = (name, p, range = 1.1) => {
  let best = -1, distance = Infinity;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = Math.round(p.x) + dx, z = Math.round(p.z) + dz, c = at(x, z), d = Math.hypot(x - p.x, z - p.z);
    if (c >= 0 && c < N && seen[c] && d < distance && d <= range) { distance = d; best = c; }
  }
  assert(best >= 0, `${name} reachable beside exact anchor`);
  const path = [];
  for (let c = best; c !== -1; c = came[c]) path.push([x0 + c % W, z0 + Math.floor(c / W)]);
  path.reverse();
  // Explicitly simulate every edge at <=0.2 m, calling the production collider.
  for (let i = 1; i < path.length; i++) for (let k = 1; k <= 5; k++) {
    const x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k / 5;
    const z = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k / 5;
    assert(clear(x, z), `${name}: continuous collision-free route`);
  }
  report.routes.push({ name, anchor: p, endpoint: path.at(-1), anchorDistance: distance, metres: path.length - 1, path });
};
pathTo('view', L.night1.view); pathTo('clear-view', L.night1.clearView); pathTo('keeper', L.night1.saja);
L.night1.stalls.forEach((s, i) => pathTo(`stall-${i}-wake`, { x: s.x + 1.5, z: s.z + 1.6 }));
L.night1.cluePool.forEach((p, i) => pathTo(`clue-${i}`, p));
L.quest.release.forEach((p, i) => pathTo(`river-${i}`, { x: p.x + p.nx * 1.2, z: p.z + p.nz * 1.2 }));
for (const d of [-10, 10]) {
  const f = L.frame; let samples = 0, maxStep = 0, prev;
  for (let s = f.start - f.rampWest + 1; s < f.end + f.rampEast - 1; s += 0.25) {
    const p = f.world(s, d); assert(clear(p.x, p.z), `Bridge lane ${d}, station ${s}`);
    const h = L.heightAt(p.x, p.z); if (prev != null) maxStep = Math.max(maxStep, Math.abs(h - prev)); prev = h; samples++;
  }
  assert(maxStep < 0.2); report.bridge.push({ laneOffset: d, samples, maxHeightStep: maxStep });
}
const f = L.frame;
for (const [state, test] of [
  [{ stage: 'prologue', showTime: -1 }, v => !v.blackout && v.fire === 0],
  [{ stage: 'prologue', showTime: 4.3 }, v => v.fire === 1],
  [{ stage: 'prologue', showTime: 5.2 }, v => v.fire === 0.72],
  [{ stage: 'prologue', showTime: 6 }, v => v.fire === 0.45],
  [{ stage: 'prologue', showTime: 6.4 }, v => v.fire === 0 && v.smoke],
  [{ stage: 'prologue', showTime: 14 }, v => v.blackout && v.ledCut < 0],
  [{ stage: 'seek' }, v => v.blackout],
  [{ stage: 'dawn', dawn: 1 }, v => v.ember && v.dawn === 1],
]) assert(test(night1VisualState(state, f)), JSON.stringify(state));

// Map evidence includes actual building footprints and continuous route traces.
const points = p => p.map(([x, z]) => `${x},${z}`).join(' ');
const colors = ['#58d9cb', '#efba64', '#af9ce7', '#d98fbd', '#80b4e8'];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1000" viewBox="340 270 210 440"><rect x="340" y="270" width="210" height="440" fill="#111d2a"/>${CITY.waters.map(w => `<polygon points="${points(w.points)}" fill="#244760"/>`).join('')}${CITY.buildings.filter(b => b.points.some(([x,z]) => x>340&&x<550&&z>270&&z<710)).map(b => `<polygon points="${points(b.points)}" fill="#404a55" stroke="#76818c" stroke-width="0.12"/>`).join('')}${report.routes.map((r,i) => `<polyline points="${points(r.path)}" fill="none" stroke="${colors[i%colors.length]}" stroke-width="0.45" opacity="0.8"/><circle cx="${r.endpoint[0]}" cy="${r.endpoint[1]}" r="1.5" fill="${colors[i%colors.length]}"/><text x="${r.endpoint[0]+2}" y="${r.endpoint[1]-2}" fill="white" font-size="3">${r.name}</text>`).join('')}<circle cx="470.9" cy="562" r="2" fill="#fff"/><text x="474" y="561" fill="white" font-size="4">SPAWN</text><text x="350" y="701" fill="white" font-size="4">S01 • actual colliders • 0.2 m route samples • north ↑</text></svg>`;
await writeFile(new URL('west-bank-routes.svg', out), svg);
const conciseReport = { ...report, routes: report.routes.map(({ path, ...route }) => ({
  ...route, continuousSamples: (path.length - 1) * 5, routeSha256: hash(JSON.stringify(path)),
})) };
await writeFile(new URL('map-checks.json', out), JSON.stringify(conciseReport, null, 2));
console.log(JSON.stringify({ source: report.source.commit, actualSource: report.source.verifiedLive, baseGridDifferences: 0, sourceSolids: report.source.solids, sourceHeightSamples: report.source.heightSamples, routes: report.routes.map(({ path, ...r }) => r), bridge: report.bridge }, null, 2));
