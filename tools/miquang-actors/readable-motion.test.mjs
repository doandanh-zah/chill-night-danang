import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import {measureReadableMotion} from './readable-motion.mjs';

test('authored suspended glide moves the silhouette without breaking the robe, floor or capture', async () => {
  const before = JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/before-readable-motion-6151694.json', 'utf8'));
  const after = await measureReadableMotion();
  const check = (candidate, baseline) => {
    assert.ok(candidate.checkedEdgesPerSample > 30000, 'test complete LOD triangle edges, not only bones');
    assert.ok(candidate.maxEdgeStretch < 3 && candidate.maxEdgesAbove3x === 0, 'no large new edge stretches');
    assert.ok(candidate.maxP99EdgeStretch < 1.15, 'bounded full-mesh deformation');
    assert.ok(candidate.maxThighPenetration <= .005 && candidate.minClothCoverage >= .99, 'existing 5mm front-cloth gate');
    assert.ok(candidate.minimumSampledFootVertexY >= .008, 'steady glide keeps the soles above the floor');
    for (const side of ['Left', 'Right']) {
      const foot = candidate.excursion[`${side}Foot`].projectedRangePixelsAt6m[1];
      const oldFoot = baseline.excursion[`${side}Foot`].projectedRangePixelsAt6m[1];
      assert.ok(foot > 6 && foot > oldFoot * 2, 'authored buoyancy exceeds subpixel/sliding baseline at 6m');
      const hand = candidate.excursion[`${side}Hand`].projectedRangePixelsAt6m[1];
      const oldHand = baseline.excursion[`${side}Hand`].projectedRangePixelsAt6m[1];
      assert.ok(hand > (side==='Left'?20:10) && hand > oldHand * 1.5, 'leading and trailing arm poses read beyond the small procedural baseline');
      assert.ok(Math.max(...candidate.excursion[`${side}Hand`].relativeToHipsRangeMetres)>.10,'arm articulation must move relative to the body, not only ride the hover');
    }
    assert.ok(candidate.excursion.Head.projectedRangePixelsAt6m[1] > 6, 'head/body suspension reads from frontal game camera');
    if(candidate.captureTransition){assert.ok(candidate.captureTransition.maxStretch<=4);assert.ok(candidate.captureTransition.maxP99Stretch<=2);}
  };
  for (const candidate of after) {
    const baseline = before.find(b => b.quality === candidate.quality && b.motion === candidate.motion);
    assert.ok(baseline); check(candidate, baseline);
    assert.throws(() => check(baseline, baseline), /buoyancy|arm poses|head\/body|soles/, 'frozen rigid glide must fail pose-size gate');
  }
});
