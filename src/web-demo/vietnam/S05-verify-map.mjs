import assert from 'node:assert/strict';
import { generateLevel } from '../../level.js';
import { DEFAULT_ANCHORS } from './events.js';
const L = generateLevel(48271), anchors = DEFAULT_ANCHORS;
assert(L.night1?.stalls, 'S05 map test requires the S01 Night 1 map integration; standalone S05 commit only supports content/runtime/preview tests');
assert(anchors.bao.every(([x]) => x === 451), 'vendor defaults must match final S01/S02 x451 corridor');
let samples = 0;
for (let i = 1; i < anchors.bao.length; i++) {
  const a = anchors.bao[i - 1], b = anchors.bao[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let t = 0; t <= length; t += .25) for (const offset of [-.8, 0, .8]) {
    const x = a[0] + (b[0] - a[0]) * t / length + offset, z = a[1] + (b[1] - a[1]) * t / length;
    assert(!L.solidAt(x, z), `vendor sweep solid at ${x},${z}`);
    const p = { x, z }; L.collide(p, .2); assert(Math.hypot(p.x - x, p.z - z) < .05, `vendor sweep collides at ${x},${z}`); samples++;
  }
}
for (const key of ['rowdy', 'rest']) {
  const [x, z] = anchors[key];
  for (const dx of [-1.8, 0, 1.8]) for (const dz of [-.8, 0, .8]) assert(!L.solidAt(x + dx, z + dz), `${key} footprint clear`);
  assert(Math.hypot(x - L.night1.stalls[0].x, z - L.night1.stalls[0].z) < 6, `${key} inside existing safe stall bubble`);
}
console.log(JSON.stringify({ pass: true, mapSeed: 48271, sweepSamples: samples, sweepWidth: 1.6, anchors, height: 0 }, null, 2));
