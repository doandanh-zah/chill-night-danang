// Actual-city/LocalPlayer CPU geometry preflight, not a Game/AI/economy round.
// Normal controller physics is advanced in a labelled CPU fixture. No browser,
// GPU, authority reducers or successful playthrough are created here.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {createNavigator,drivePath,chooseCover,chooseRetreat,chooseBackoff,observeThreat,chooseVendorStage,interceptSignalPoint} from './tactics.mjs';
const root=resolve(process.env.S02_COOP_CPU_ROOT||process.cwd()),git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim(),sourceRef=git('rev-parse','HEAD');
const load=p=>import(pathToFileURL(resolve(root,p)));
const[city,anchorAPI,queries,fuel,player,space,routes,three]=await Promise.all([load('src/level.js'),load('src/miquang/city/anchors.js'),load('src/miquang/city/queries.js'),load('src/miquang/city/fuel.js'),load('src/player.js'),load('src/street-space.js'),load('src/miquang/street/routes.js'),import('three')]);
const seed=31415,level=city.generateMiquangLevel(seed),anchors=anchorAPI.buildMiquangAnchors(level),world=queries.createMiquangWorldQueries(level),sites=fuel.buildMiquangFuelAnchors(level,anchors);
const radius=.65;level.dynamic.push(...anchors.shops.map(s=>({x:s.x,z:s.z,r:radius})));
const navigator=createNavigator(level,world,{roadPenalty:p=>space.inCarriageway(p.x,p.z,.4)?2:0}),report={sourceRef,seed,boundary:'CPU geometry and normal LocalPlayer fixture only; no Game/AI/economy/browser/GPU; no playthrough or capture-avoidance acceptance',legs:[],cover:[],vendor:null,gpuLaunched:false};
const input={keys:new Set(),lookDX:0,get move(){return{x:0,y:this.keys.has('KeyW')?-1:0};},get sprint(){return this.keys.has('ShiftLeft');}};
const camera=new three.PerspectiveCamera(),actor=new player.LocalPlayer(level,camera,{play(){}},{noise(){}});let elapsed=0;
const wood=sites.find(s=>s.itemId==='firewood'&&s.x<800),cookware=anchors.shops.find(s=>s.id==='cookware-west'),ingredients=anchors.shops.find(s=>s.id==='ingredients-tran-phu'),altarShop=anchors.shops.find(s=>s.id==='altar-supplies-west');
for(const [name,target]of [['south-wood',wood],['cookware-batch',cookware.approach],['kitchen-setup',anchors.kitchenSites[0]],['ingredients',ingredients.approach],['return-kitchen',anchors.kitchenSites[0]],['altar-supplies',altarShop.approach],['altar',anchors.altar.approach]]){
 const from={x:actor.x,z:actor.z},route=navigator.path(from,target),started=elapsed;assert(route,`No collision-valid path to ${name}`);let length=0,last=from,arrived=false,stuck=0;
 for(let tick=0;tick<60*300;tick++){
  arrived=drivePath({me:actor,path:route.points,input,world,shortcut:true});if(arrived)break;actor.look(input.lookDX,0);input.lookDX=0;actor.update(1/60,input,elapsed,false);elapsed+=1/60;const moved=Math.hypot(actor.x-last.x,actor.z-last.z);length+=moved;last={x:actor.x,z:actor.z};stuck=moved<.002?stuck+1:0;if(stuck>180)break;
 }
 report.legs.push({name,from,to:target,arrived,seconds:elapsed-started,distance:length,end:{x:actor.x,z:actor.z},remaining:Math.hypot(actor.x-target.x,actor.z-target.z)});
 if(!arrived){report.routeFailure=name;break;}
}
for(const shop of anchors.shops.filter(s=>s.x<800)){
 const me={...shop.approach,yaw:0},cell=level.openCellAt(me.x+16,me.z+4),[x,z]=level.center(cell),mon={x,z,v:4.5};me.yaw=Math.atan2(-(x-me.x),-(z-me.z));
 const seen=observeThreat({me,mon,elapsed:40,world,horizontalFov:Math.PI/2});if(!seen)continue;const cover=chooseCover({me,seen,now:40,navigator}),retreat=cover?null:chooseRetreat({me,seen,now:40,navigator});report.cover.push({shop:shop.id,observed:seen,found:!!cover,point:cover?.point,routePoints:cover?.route.points.length,retreatFound:!!retreat,retreatPoint:retreat?.point,backoff:!cover&&!retreat?chooseBackoff({me,seen,world}):null});
}
const vendor={...anchors.vendorRoute[0]},stage=chooseVendorStage({vendor,anchors,me:anchors.altar.approach,world,inRoad:space.inCarriageway,routeGeometry:routes.routeGeometry,routePose:routes.routePose});assert(stage,'No off-road vendor staging candidate');
const route=navigator.path(anchors.altar.approach,stage);report.vendor={stage,reachable:!!route,road:false,pathPoints:route?.points.length,signalExample:interceptSignalPoint({...vendor,yaw:0,speed:3.2})};
assert.equal(space.inCarriageway(stage.x,stage.z,.5),false);assert(route,'Vendor stage has no swept grid route');
assert.equal(git('rev-parse','HEAD'),sourceRef,'CPU source moved');report.pass=!report.routeFailure&&report.cover.some(c=>c.found);
const out=resolve(process.env.S02_COOP_CPU_OUT||'docs/miquang-v2/s02-evidence/coop-controller-cpu.json');await mkdir(resolve(out,'..'),{recursive:true});await writeFile(out,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
