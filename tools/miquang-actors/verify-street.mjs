// Optional CPU-only integration against another owner's checkout, without copying/editing it.
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import crypto from 'node:crypto';import {pathToFileURL} from 'node:url';import * as T from 'three';
import {cpuGLTF} from './verify.mjs';import {loadMiquangCharacterAssets,createMiquangActor} from '../../src/miquang/actors/index.js';
const s05=process.env.S05_DIRECTORY;if(!s05)throw Error('Set S05_DIRECTORY to the reviewed S05 checkout');
const street=await import(pathToFileURL(`${s05}/src/miquang/street/index.js`));
const assets=await loadMiquangCharacterAssets({loader:{loadAsync:url=>cpuGLTF('public/'+url)}});
const scene=new T.Scene(),made=[];const streetAssets={...assets,heightAt:()=>2,createActor:opts=>{const a=createMiquangActor({...opts,assets});made.push(a);return a;}};
const view=street.createStreetView({scene,assets:streetAssets,quality:'low'});
let s=street.createStreetSimulation({seed:42,routes:{vendor:[{x:0,z:0},{x:0,z:100}],convoys:[]},anchors:{tourists:[{id:'t1',x:3,z:4}]}});
const context={isHost:true,roundId:'s06-cpu-fixture',now:0,phase:'explore',teamLives:3,actors:[],world:{canMove:()=>true,lineOfSight:()=>true,escapeFor:()=>null}};
let step=street.stepStreet(s,0,context);assert.ok(step.accepted);s=step.state;
for(let i=0;i<30;i++){step=street.stepStreet(s,.1,{...context,now:s.now+.1});assert.ok(step.accepted);s=step.state;assert.equal(view.update(street.streetSnapshot(s),.1,{position:{x:0,z:0}}),true);}
assert.deepEqual(view.diagnostics().missingKinds,[]);assert.equal(made.length,2);assert.ok(made.every(a=>a.root.position.y===2));assert.ok(made.find(a=>a.kind==='vendor_rider').on);
const tourist=made.find(a=>a.kind==='tourist');assert.match(tourist.assetStatus,/fallback/);
view.dispose();assert.equal(assets.activeActors,0);assets.dispose();assert.ok(assets.disposed);
const hashes={};for(const f of ['view.js','simulation.js','routes.js'])hashes[f]=crypto.createHash('sha256').update(await fs.readFile(`${s05}/src/miquang/street/${f}`)).digest('hex');
const report={scope:'CPU S05 view + actual simulation snapshots + S06 adapters. Fixture roads/collision only, no GPU/audio or real-map acceptance.',sourceDirectory:s05,sourceHashes:hashes,ticks:30,missingKinds:[],createdKinds:made.map(a=>a.kind),groundHeightApplied:true,headlightsExposed:true,cleanupPassed:true};
await fs.writeFile('docs/miquang-v2/s06-evidence/street-cpu-integration.json',JSON.stringify(report,null,2)+'\n');console.log(report);
