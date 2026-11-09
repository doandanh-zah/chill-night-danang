import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {generateMiquangLevel} from '../src/level.js';
import {buildMiquangFuelAnchors} from '../src/miquang/city/fuel.js';
import {createMiquangWorldQueries} from '../src/miquang/city/queries.js';
import {inCarriageway} from '../src/street-space.js';
const level=generateMiquangLevel(48271),world=createMiquangWorldQueries(level),fuelAnchors=buildMiquangFuelAnchors(level),dist=level.bfs(level.spawnCell);
assert.deepEqual(fuelAnchors,buildMiquangFuelAnchors(generateMiquangLevel(7)));
assert.equal(new Set(fuelAnchors.map(p=>p.id)).size,4);
let footprintSamples=0;
for(const p of fuelAnchors){
 assert(['firewood','charcoal'].includes(p.itemId));assert.equal(p.qty,2);assert(p.approach&&Math.hypot(p.x-p.approach.x,p.z-p.approach.z)<2);
 assert(world.canMove(p.approach,p));assert(world.lineOfSight(p.approach,p));
 for(const dx of [-.5,0,.5])for(const dz of [-.5,0,.5]){const q={x:p.x+dx,z:p.z+dz};assert(world.canMove(q,q,{radius:.4}));assert(!inCarriageway(q.x,q.z,1));assert(dist[level.openCellAt(q.x,q.z)]<1e9);assert(level.heightAt(q.x,q.z)<=.35);footprintSamples++;}
}
const report={pass:true,fuelAnchors,footprintSamples,limits:'CPU reachable 1x1m footprint and approach/LOS proof. S07 host must seed once using approved IDs; S03 must validate optional fuelSites before root enables it. Existing take_item only, finite supply, no new mission/refill/penalty action. Final rendered piles and prop collisions require integration acceptance.'};
await writeFile('docs/miquang-v2/S01-evidence/fuel.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
