import {inCarriageway} from '../../street-space.js';
import {createMiquangWorldQueries} from './queries.js';
import {buildMiquangAnchors} from './anchors.js';

// Optional host seed data for S07 take_item, separate from the frozen anchor
// envelope. No quest/action/respawn logic; finite supplies, stable semantic IDs.
export function buildMiquangFuelAnchors(level,anchors=buildMiquangAnchors(level)) {
  const reachable=level.bfs(level.spawnCell),world=createMiquangWorldQueries(level);
  const reserved=[...anchors.shops,...anchors.cashSites,...anchors.tourists,...anchors.kitchenSites,...anchors.safeRespawns,anchors.altar,...anchors.shops.map(p=>p.approach),anchors.altar.approach];
  const clear=(x,z,r=.4)=>{
    if(x<12||z<12||x>level.size.x-12||z>level.size.z-12||level.heightAt(x,z)>.35||inCarriageway(x,z,1))return false;
    if(reserved.some(p=>Math.hypot(p.x-x,p.z-z)<4+r))return false;
    const c=level.openCellAt(x,z),p={x,z};level.collide(p,r);
    return level.isOpen(c)&&reachable[c]<1e9&&!level.solidAt(x,z)&&Math.hypot(p.x-x,p.z-z)<.001;
  };
  const offsets=[];
  for(let dz=-24;dz<=24;dz++)for(let dx=-24;dx<=24;dx++)offsets.push({dx,dz,d:dx*dx+dz*dz});
  offsets.sort((a,b)=>a.d-b.d||a.dz-b.dz||a.dx-b.dx);
  const targets=[['fuel:firewood:west','firewood',455,700],['fuel:charcoal:west','charcoal',395,360],['fuel:firewood:east','firewood',1100,425],['fuel:charcoal:east','charcoal',1250,808]];
  return targets.map(([id,itemId,tx,tz])=>{
    for(const {dx,dz}of offsets){
      const x=tx+dx,z=tz+dz;
      if(![-.5,0,.5].every(a=>[-.5,0,.5].every(b=>clear(x+a,z+b))))continue;
      for(const [ax,az]of [[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]]){
        const approach={x:x+ax,z:z+az};
        if(clear(approach.x,approach.z,.5)&&world.canMove(approach,{x,z})&&world.lineOfSight(approach,{x,z}))return{id,itemId,qty:2,x,z,approach};
      }
    }
    throw Error(`No safe fuel site ${id}`);
  });
}
