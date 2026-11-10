import { inCarriageway } from '../../street-space.js';
import { compactRoadSamples, smoothRoadSamples } from './routes.js';

// Anchor IDs are semantic and stable. Selection is deterministic against the
// shared collision map, never the client camera or rendered visibility.
const shopTargets = [
  ['water-bach-dang','water',452,470], ['ingredients-tran-phu','ingredients',380,360],
  ['cookware-west','cookware',320,760], ['fuel-west','fuel',160,550],
  ['altar-supplies-west','altar',400,850], ['water-east','water',1120,420],
  ['ingredients-east','ingredients',1250,800], ['cookware-east','cookware',1370,470],
  ['fuel-east','fuel',1420,950], ['altar-supplies-east','altar',1330,240],
];
const offsets=[];
for(let dz=-40;dz<=40;dz++)for(let dx=-40;dx<=40;dx++)offsets.push({dx,dz,d:dx*dx+dz*dz});
offsets.sort((a,b)=>a.d-b.d||a.dz-b.dz||a.dx-b.dx);
function clear(level,x,z,r,allowBridge=false) {
  if(x<12||z<12||x>level.size.x-12||z>level.size.z-12||(!allowBridge&&level.heightAt(x,z)>.35))return false;
  if(!level.isOpen(level.openCellAt(x,z)))return false;
  const p={x,z};level.collide(p,r);
  return Math.hypot(p.x-x,p.z-z)<.001&&!level.solidAt(x,z);
}
function site(level,target,{radius=.4,footprint=0,offRoad=true,onRoad=false,separateFrom=[],separation=1}={}) {
  for(const {dx,dz} of offsets) {
    const x=Math.round(target[0])+dx,z=Math.round(target[1])+dz;
    if(separateFrom.some(p=>Math.hypot(x-p.x,z-p.z)<separation))continue;
    if(offRoad&&inCarriageway(x,z,footprint+.6))continue;
    if(onRoad&&!inCarriageway(x,z,-1))continue;
    if(!clear(level,x,z,radius))continue;
    let free=true;
    if(footprint)for(let a=-footprint;a<=footprint+.01;a+=.5)for(let b=-footprint;b<=footprint+.01;b+=.5)if(!clear(level,x+a,z+b,.35)||(offRoad&&inCarriageway(x+a,z+b,.35)))free=false;
    if(!free)continue;
    return{x,z};
  }
  throw new Error(`No clear city anchor near ${target}`);
}

const clearSite=(level,target,options)=>{try{return site(level,target,options);}catch{return null;}};

// Contract revision 1: pure data, no quest/economy/story/Three objects. One
// coherent 1600×1200m district, distributed across both banks and bridge.
export function buildMiquangAnchors(level) {
  return buildAnchors(level,'bridge');
}

// Explicit opt-in review only. The citywide path is intentionally NOT selected
// for the demo: a long patrol makes a missed vendor take too long to return.
export function buildMiquangVendorRouteOption(level,mode) {
  if(!['local','bridge','citywide'].includes(mode))throw Error('Unknown vendor route option');
  return buildAnchors(level,mode).vendorRoute;
}

function buildAnchors(level,vendorMode) {
  const shops=shopTargets.map(([id,kind,x,z])=>{
    const p=site(level,[x,z],{footprint:.65});
    let approach;
    for(const [dx,dz]of [[1.8,0],[-1.8,0],[0,1.8],[0,-1.8]])if(clear(level,p.x+dx,p.z+dz,.45)&&!inCarriageway(p.x+dx,p.z+dz,.3)){approach={x:p.x+dx,z:p.z+dz};break;}
    if(!approach)throw new Error(`No clear shop approach ${id}`);
    return{id,kind,...p,approach};
  });
  const cashSites=[];
  shops.filter(s=>s.kind==='water').forEach((s,i)=>{for(let k=0;k<3;k++)cashSites.push({id:`cash-${i}-${k}`,...site(level,[s.approach.x+2+k*1.2,s.approach.z+3],{radius:.35,separateFrom:cashSites,separation:1.1})});});
  const tourists=[[470,350],[470,500],[480,700],[1100,400],[1150,740],[1250,1000]].map((p,i)=>({id:`tourist-${i}`,...site(level,p,{radius:.5})}));
  const kitchenSites=[[480,650],[1110,420]].map((p,i)=>({id:`kitchen-${i}`,...site(level,p,{radius:.5,footprint:2,separateFrom:shops,separation:5})}));
  const altarAt=site(level,[494,628],{radius:.5,footprint:2});
  const altar={...altarAt,heading:Math.atan2(800-altarAt.x,594.354-altarAt.z),approach:site(level,[altarAt.x-3,altarAt.z+3],{radius:.5})};
  // Separate starts for each player; assignPlayerSpawns picks from these per round.
  const playerSpawns=[[470.9,562],[450,330],[280,800],[470,430],[380,620],[520,760],[330,470],[1120,430],[1320,800],[1100,620],[1240,560],[1180,920],[560,640],[420,720],[1020,500],[1260,720]].flatMap(p=>{const found=clearSite(level,p,{radius:1.3,footprint:1.3}),clue=found&&clearSite(level,[found.x+3,found.z+3],{radius:.4,footprint:.5});return found&&clue?[{start:found,clue}]:[];}).map(({start,clue},i)=>({id:`spawn-${i}`,...start,clue}));
  const clueSites=playerSpawns.map(({id,clue})=>({id:id.replace('spawn','clue'),spawnId:id,...clue}));for(const s of playerSpawns)delete s.clue;
  const safeRespawns=[[470.9,562],[450,330],[280,800],[1120,430],[1320,800]].map((p,i)=>({id:`respawn-${i}`,...site(level,p,{radius:1.3,footprint:1.3})}));
  // Road-centre routes are resolved through the actual navigation/collider
  // graph below; do not interpolate a guessed straight line through houses.
  const roadPath=(id,targets,allowBridge=false)=>{
    const out=[];
    const allowed=new Map(), edgeCache=new Map();
    const roadCell=c=>{
      if(allowed.has(c))return allowed.get(c);
      const[x,z]=level.center(c),ok=level.isOpen(c)&&inCarriageway(x,z,-.8)&&clear(level,x,z,.8,allowBridge);
      allowed.set(c,ok);return ok;
    };
    const roadSpan=(a,b)=>{
      const {x,z}=a,{x:xx,z:zz}=b;
      const len=Math.hypot(xx-x,zz-z),ux=(xx-x)/len,uz=(zz-z)/len;
      if(len<.01)return false;
      const steps=Math.ceil(len/.25);
      let previousHeight=level.heightAt(x,z);
      for(let i=0;i<=steps;i++){
        const t=i/steps;
        const px=x+(xx-x)*t,pz=z+(zz-z)*t;
        const height=level.heightAt(px,pz);
        if(Math.abs(height-previousHeight)>len/steps*.5||!clear(level,px,pz,.8,allowBridge)||!inCarriageway(px,pz,-.5)||!clear(level,px+ux*.9,pz+uz*.9,.35,allowBridge)||!clear(level,px-ux*.9,pz-uz*.9,.35,allowBridge))return false;
        previousHeight=height;
      }
      return true;
    };
    const roadEdge=(a,b)=>{
      const key=a<b?`${a}:${b}`:`${b}:${a}`;
      if(edgeCache.has(key))return edgeCache.get(key);
      const[x,z]=level.center(a),[xx,zz]=level.center(b),ok=roadSpan({x,z},{x:xx,z:zz});
      edgeCache.set(key,ok);return ok;
    };
    const nearestRoad=p=>{
      let best,bd=Infinity;
      for(const c of level.walkable){if(!roadCell(c))continue;const[x,z]=level.center(c),d=Math.hypot(p[0]-x,p[1]-z);if(d<bd){bd=d;best=c;}}
      return best;
    };
    for(let i=0;i<targets.length;i++) {
      const targetCell=nearestRoad(targets[i]),[x,z]=level.center(targetCell),p={x,z};
      if(!out.length){out.push({id:`${id}-0`,...p});continue;}
      const a=out.at(-1),start=level.cellAt(a.x,a.z),came=new Map([[start,null]]),queue=[start];
      for(let head=0;head<queue.length&&!came.has(targetCell);head++)for(const n of level.neighbours(queue[head]))if(!came.has(n)&&roadCell(n)&&roadEdge(queue[head],n)){came.set(n,queue[head]);queue.push(n);}
      if(!came.has(targetCell))throw new Error(`Unreachable road route ${id} toward ${targets[i]}`);
      const path=[];for(let c=targetCell;c!==start;c=came.get(c))path.push(c);path.reverse();
      for(const cell of path){const[x,z]=level.center(cell);out.push({id:`${id}-${out.length}`,x,z});}
    }
    return allowBridge?smoothRoadSamples(out,roadSpan):out;
  };
  // Cover both banks via the real Dragon Bridge ramps. Grid stairs can become
  // diagonal spans only after a full collision/asphalt sweep (within 8m of the
  // sampled path); cap edges at 64m for S05's 512-point input budget.
  const targets=vendorMode==='local'?[[450,210],[440,440],[450,560]]:vendorMode==='bridge'?[[480,610],[1250,580]]:[[450,210],[440,440],[450,560],[1200,610],[1250,250],[1400,450],[1380,950],[1120,950],[1100,650]];
  const sampledVendor=roadPath('vendor',targets,vendorMode!=='local');
  const vendorRoute=vendorMode==='local'?sampledVendor:compactRoadSamples(sampledVendor);
  if(vendorRoute.length>512)throw new Error('City vendor route exceeds S05 point budget');
  const convoyRoutes=[roadPath('convoy-west',[[380,280],[365,480],[350,720]]),roadPath('convoy-east',[[1110,240],[1130,480],[1150,820]])];
  return{shops,cashSites,tourists,kitchenSites,altar,vendorRoute,convoyRoutes,safeRespawns,playerSpawns,clueSites};
}
