import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGamePlan,requireGameGrant,summarizeFrames,boundedGameCase} from './miquang-game-plan.mjs';

test('bounded plan covers exactly Low/High x1/8 torches xOff/Light/Retro',()=>{
  const p=makeGamePlan();assert.equal(p.cases.length,12);assert.equal(new Set(p.cases.map(c=>c.id)).size,12);
  for(const quality of ['low','high'])for(const torches of [1,8])for(const analog of ['off','light','retro'])assert(p.cases.some(c=>c.quality===quality&&c.torches===torches&&c.analog===analog));
  assert(p.warmupTicks*p.dt>30);assert(p.measuredTicks>p.excludedTicks);assert.match(p.limits,/render fixtures/);
});
test('fresh exact GPU grant required; old DONE or absent/short SHA cannot launch',()=>{
  const sha='a'.repeat(40);assert.throws(()=>requireGameGrant(sha,undefined));assert.throws(()=>requireGameGrant(sha,'done'));assert.throws(()=>requireGameGrant('a5afd83','a5afd83'));assert.doesNotThrow(()=>requireGameGrant(sha,sha));
});
test('CPU/barrier and optional native GPU timings remain separate and invalid samples fail closed',()=>{
  const rows=Array.from({length:20},(_,i)=>({updateMs:i,fixtureMs:i,cullMs:i,renderSubmitMs:i,syncMs:i,totalMs:i,calls:i,triangles:i,gpuMs:i%2?null:i/2}));
  const s=summarizeFrames(rows,10);assert.equal(s.totalMs.p50,14);assert.equal(s.totalMs.p95,18);assert.equal(s.gpuMs.samples,5);assert.equal(s.gpuMs.p50,7);
  assert.throws(()=>summarizeFrames([],0));rows.at(-1).totalMs=NaN;assert.throws(()=>summarizeFrames(rows,10),/Invalid frame metric/);
});
test('wall-time gate rejects a stalled case without invoking later work',async()=>{
  assert.equal(await boundedGameCase(async()=>7,100),7);
  await assert.rejects(boundedGameCase(()=>new Promise(()=>{}),1),/wall-time budget/);
  let invoked=false;await assert.rejects(boundedGameCase(()=>{invoked=true;},0),/exhausted/);assert.equal(invoked,false);
});
