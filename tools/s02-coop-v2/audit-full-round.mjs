// Read-only actual trace + labelled CPU geometry/LocalPlayer follow-up. Never
// instantiates Game, opens a browser, advances authority or modifies played data.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {execFileSync} from 'node:child_process';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const evidence=resolve(process.env.S02_AUDIT_EVIDENCE||'docs/miquang-v2/s02-evidence/full-round-588b78c');
const report=JSON.parse(await readFile(resolve(evidence,'report.json'),'utf8')),manifest=JSON.parse(await readFile(resolve(evidence,'raw-copy-sha256.json'),'utf8'));
const rawRoot=resolve(process.env.S02_AUDIT_RAW_ROOT||manifest.original),actors=await Promise.all([0,1].map(async i=>{const name=`actor-${i}.json`,bytes=await readFile(resolve(rawRoot,name));if(createHash('sha256').update(bytes).digest('hex')!==manifest.unchangedCopies[name])throw Error('Raw trace hash mismatch: '+name);return JSON.parse(bytes);}));
if(!process.env.S02_AUDIT_SOURCE_ROOT||!process.env.S02_AUDIT_OUT)throw Error('Explicit SSD source and output required');
const root=resolve(process.env.S02_AUDIT_SOURCE_ROOT),source=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();if(source!==report.sourceRef)throw Error('Audit requires exact played source');
execFileSync('git',['diff','--exit-code','HEAD','--'],{cwd:root});
const at=p=>import(pathToFileURL(resolve(root,p)).href);
const [city,anchorAPI,queryAPI,economyView,player,tactics,three]=await Promise.all([at('src/level.js'),at('src/miquang/city/anchors.js'),at('src/miquang/city/queries.js'),at('src/miquang/city/economy-view.js'),at('src/player.js'),at('tools/s02-coop-v2/tactics.mjs'),import('three')]);
const {createNavigator,drivePath}=tactics;
const level=city.generateMiquangLevel(report.baseline[0].seed),anchors=anchorAPI.buildMiquangAnchors(level),world=queryAPI.createMiquangWorldQueries(level);
level.dynamic.push(...anchors.shops.map(s=>({x:s.x,z:s.z,r:economyView.ECONOMY_VIEW_LIMITS.shopRadius})));
const chef=actors[0],sampleAt=t=>chef.trace.samples.reduce((best,s)=>Math.abs(s.at-t)<Math.abs(best.at-t)?s:best,chef.trace.samples[0]);
const cases=[];
for(const time of [725,900,910]){
 const sample=sampleAt(time),target=[...anchors.shops.map(s=>({...s,...s.approach})),...anchors.kitchenSites].find(s=>s.id===sample.target);if(!target)throw Error('Recorded target missing: '+sample.target);
 const navigator=createNavigator(level,world),route=navigator.path(sample.p,target);let previous=sample.p,clear=!!route;
 for(const p of route?.points||[]){clear&&=world.canMove(previous,p,{radius:.3});previous=p;}
 const me=new player.LocalPlayer(level,new three.PerspectiveCamera(),{play(){}},{noise(){}});Object.assign(me,sample.p);me.vx=me.vz=0;
 const input={keys:new Set(),lookDX:0,get move(){return{x:0,y:this.keys.has('KeyW')?-1:0};},get sprint(){return false;}};
 let path=[],arrived=false,seconds=0,nextReplan=0,corrections=0;
 for(let tick=0;tick<60*220;tick++){
  if(seconds>=nextReplan||!path.length){path=navigator.path(me,target)?.points||[];nextReplan=seconds+5;}if(!path.length)break;
  arrived=drivePath({me,path,input,world});if(arrived)break;me.look(input.lookDX,0);input.lookDX=0;me.update(1/60,input,seconds,false);seconds+=1/60;
  const p={x:me.x,z:me.z};level.collide(p,.3);corrections=Math.max(corrections,dist(p,me));
 }
 cases.push({recordedAt:sample.at,intent:sample.intent,target:sample.target,from:sample.p,to:{x:target.x,z:target.z},directClear:world.canMove(sample.p,target,{radius:.3}),recomputedRoutePoints:route?.points.length??0,recomputedRouteSweptClear:clear,localPlayerFixture:{arrived,seconds,end:{x:me.x,z:me.z},remaining:dist(me,target),maxExtraCollisionCorrection:corrections},boundary:'Recomputed route with normal standing LocalPlayer and5s replanning; no original cached waypoint/input/velocity trace, scan/threat/dialog timing or exact control replay.'});
}
const ui=chef.trace.events.filter(e=>e.kind==='ui-intent'),stockTrips=['bottled_water','pork','shrimp','seasoning'].map(itemId=>{const buy=ui.find(e=>e.intent.kind==='shop_buy'&&e.intent.itemId===itemId),put=ui.find(e=>e.intent.kind==='add_ingredient'&&e.intent.itemId===itemId);return{itemId,buyAt:buy?.at,addAt:put?.at,secondsBuyToAdd:buy&&put?put.at-buy.at:null,walletAfterBuy:buy&&chef.trace.samples.find(s=>s.at>buy.at)?.wallet,inventoryAfterBuy:buy&&chef.trace.samples.find(s=>s.at>buy.at)?.inv};});
const routes=chef.trace.events.filter(e=>e.kind==='route'),routeTargets=[];for(const e of routes)if(routeTargets.at(-1)?.target!==e.target)routeTargets.push({at:e.at,target:e.target});
const output={source,seed:report.baseline[0].seed,roundId:report.baseline[0].roundId,classification:'partial; Root requested shopping-policy review; no command channel, natural180s guard ended the run',stopReason:report.stopReason,wallSeconds:(report.endedEpoch-report.roundStartEpoch)/1000,fullPlaythrough:false,stockTrips,routeTargets,routeStalls:chef.trace.events.filter(e=>e.kind==='route-stall'),cases,final:{wallets:chef.final.economy.wallets,kitchen:chef.final.ritual.kitchen,altar:chef.final.ritual.altar,lifeEvents:chef.final.lifeEvents},transport:actors.map(a=>({counters:a.diagnostics?.counters,trace:a.diagnostics?.transportTrace,links:a.diagnostics?.links?.map(l=>({state:l.state,ice:l.ice,localType:l.localType,remoteType:l.remoteType,protocol:l.protocol})),failure:a.transportFailure})),cleanup:{browserClosed:report.browserClosed,viteClosed:report.viteClosed,roomLeaseReleaseConfirmed:report.roomLeaseReleaseConfirmed},boundary:'Trace evidence is actual; LocalPlayer geometry is post-run CPU fixture only. Not a new playthrough, AI/balance verdict or complete collision-path equivalence proof.'};
await writeFile(process.env.S02_AUDIT_OUT,JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify({source,stockTrips,routeTargets,routeStalls:output.routeStalls,cases},null,2));
