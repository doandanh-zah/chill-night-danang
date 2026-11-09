import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import {measureReadableMotion} from './readable-motion.mjs';

test('actual skinned shuffle reads at game scale without breaking the robe, soles or mesh edges', async () => {
  const before = JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/before-readable-motion-6151694.json', 'utf8'));
  const after = await measureReadableMotion();
  const check = (candidate, baseline) => {
    assert.ok(candidate.checkedEdgesPerSample > 30000, 'test complete LOD triangle edges, not only bones');
    assert.ok(candidate.maxEdgeStretch < 3 && candidate.maxEdgesAbove3x === 0, 'no large new edge stretches');
    assert.ok(candidate.maxP99EdgeStretch < 1.15, 'bounded full-mesh deformation');
    assert.ok(candidate.maxThighPenetration <= .005 && candidate.minClothCoverage >= .99, 'existing 5mm front-cloth gate');
    assert.ok(candidate.minimumSampledFootVertexY >= -.005, 'sampled soles do not sink into the floor');
    for (const side of ['Left', 'Right']) {
      const foot = candidate.excursion[`${side}Foot`].projectedRangePixelsAt6m[1];
      const oldFoot = baseline.excursion[`${side}Foot`].projectedRangePixelsAt6m[1];
      assert.ok(foot > 3 && foot > oldFoot * 2, 'foot motion exceeds subpixel/sliding baseline at 6m');
      const hand = candidate.excursion[`${side}Hand`].projectedRangePixelsAt6m[1];
      const oldHand = baseline.excursion[`${side}Hand`].projectedRangePixelsAt6m[1];
      assert.ok(hand > 2.5 && hand > oldHand * 1.5, 'moving hand silhouette exceeds baseline');
    }
    assert.ok(candidate.excursion.Head.projectedRangePixelsAt6m[0] > 4, 'head/torso follow-through reads from frontal game camera');
  };
  for (const candidate of after) {
    const baseline = before.find(b => b.quality === candidate.quality && b.motion === candidate.motion);
    assert.ok(baseline); check(candidate, baseline);
    assert.throws(() => check(baseline, baseline), /foot motion|head\/torso/, 'frozen rigid glide must fail readability gate');
  }
});
