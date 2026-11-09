// Read-only CPU integration with actual city/module sources. No WebGL context.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
import {economyAnchors,collisionAuthority} from '../src/miquang/gameplay/adapters.js';
import {createSectionValidators} from '../src/miquang/gameplay/validation.js';
import {MonsterAI} from '../src/monsterAI.js';
import {mulberry32} from '../src/rng.js';
const root=process.env.MIQUANG_OWNER_ROOT||resolve(process.cwd(),'..');
const at=(owner,file)=>import(pathToFileURL(resolve(root,owner,file)).href);
const [city,anchorAPI,economy,ritual,street,network]=await Promise.all([at('s01','src/level.js'),at('s01','src/miquang/city/anchors.js'),at('s07','src/miquang/economy/index.js'),at('s08','src/miquang/ritual/state.js'),at('s05','src/miquang/street/index.js'),at('s03','src/miquang/network/index.js')]);
const seed=31415,level=city.generateMiquangLevel(seed),anchors=economyAnchors(anchorAPI.buildMiquangAnchors(level),street),world=collisionAuthority(level,anchors),playerIds=Array.from({length:8},(_,i)=>'p'+i);
const g=new GameAuthority({seed,roundId:'round-city-cpu',playerIds,anchors,modules:{economy,ritual,street},world});g.isHost=true;
const spawn=level.spawn??{x:level.center(level.spawnCell)[0],z:level.center(level.spawnCell)[1]};
for(const p of Object.values(g.run.players))Object.assign(p,{...spawn,yaw:0,pitch:0,flash:true,speed:0,poseSeq:0});
g.tick(0);const ai=new MonsterAI(level,mulberry32(seed),{anchors});
for(let i=0;i<1810;i++){g.tick(1/60);ai.update(1/60,Object.values(g.run.players),{now:g.now,phase:g.run.phase});}
assert.equal(ai.active,true);const snapshot=g.snapshot(),validators=createSectionValidators({anchors,playerIds,streetVersion:street.STREET_VERSION});
const checked=network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators});assert.equal(checked.accepted,true,checked.reason);
assert.equal(g.notifications.some(e=>e.kind==='street_tick_rejected'),false);
console.log(JSON.stringify({pass:true,boundary:'actual source CPU only; no rendering or browser gameplay',seed,elapsed:g.now/1000,phase:g.run.phase,sharedLives:g.run.teamLives,ghost:ai.state,shops:anchors.shops.length,cash:anchors.cashSites.length,tourists:anchors.tourists.length,vendorRoute:anchors.vendorRoute.length,vendor:snapshot.street.vendor.state,snapshotBytes:Buffer.byteLength(JSON.stringify(snapshot)),legacyCityQuest:!!level.quest,legacyFuses:level.fuses.length},null,2));
