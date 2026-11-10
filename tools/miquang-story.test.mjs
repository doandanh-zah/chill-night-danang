// Round setup for scattered starts and the story fragments each shrine holds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {assignPlayerSpawns,assignClues,STORY_FRAGMENTS,SPAWN_LIMITS} from '../src/miquang/story/index.js';
import {mulberry32} from '../src/rng.js';
const points=Array.from({length:12},(_,i)=>({id:`spawn-${i}`,x:i*70,z:i%3*60}));
test('players start at different points and the choice follows the shared seed',()=>{
 const a=assignPlayerSpawns({points,count:8,rng:mulberry32(7)}),b=assignPlayerSpawns({points,count:8,rng:mulberry32(7)}),c=assignPlayerSpawns({points,count:8,rng:mulberry32(99)});
 assert.deepEqual(a,b);assert.equal(new Set(a.map(p=>p.id)).size,8);assert.notDeepEqual(a.map(p=>p.id),c.map(p=>p.id));
});
test('every story fragment reaches exactly one player at every party size',()=>{
 for(let count=1;count<=8;count++){
  const held=assignClues({count,rng:mulberry32(count)}).flatMap(h=>h.fragments.map(f=>f.id)).sort();
  assert.deepEqual(held,STORY_FRAGMENTS.map(f=>f.id).sort());
 }
});
test('a party of eight has no empty-handed player',()=>{assert.ok(STORY_FRAGMENTS.length>=8);for(const h of assignClues({count:8,rng:mulberry32(3)}))assert.ok(h.fragments.length>=1);});
test('the first spawn keeps the team within walking range when points allow it',()=>{const [first,...rest]=assignPlayerSpawns({points,count:5,rng:mulberry32(11)});for(const p of rest)assert.ok(Math.hypot(p.x-first.x,p.z-first.z)<=SPAWN_LIMITS.teamRadius);});
