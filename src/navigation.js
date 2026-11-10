import {nearbyTargets} from './quest.js';
// The map stays blank until someone walks past a place, so routes are found on foot.
const REMEMBERED=new Set(['shop','kitchen','altar']),DISCOVER_RADIUS=30,COLORS={shop:'#bc9270',kitchen:'#e0883f',altar:'#fff3b3'};
export class NavigationHud{
 constructor(level,anchors){this.level=level;this.anchors=anchors;this.open=false;this.selected=null;this.lastDraw=-1;this.seen=new Map();}
 update(game,snapshot,lang){
  this.targets=nearbyTargets(snapshot,this.anchors,game.me,game.modules,lang);
  for(const t of this.targets)if(REMEMBERED.has(t.type)&&t.distance<=DISCOVER_RADIUS)this.seen.set(t.id,t);
  const $=id=>document.getElementById(id);$('route-panel').classList.toggle('hidden',!this.open);$('btn-map').setAttribute('aria-expanded',String(this.open));
  if(!this.open||game.time-this.lastDraw<.25)return;this.lastDraw=game.time;
  const canvas=$('route-map'),c=canvas.getContext('2d'),w=canvas.width=560,h=canvas.height=420,scale=Math.min(w/this.level.size.x,h/this.level.size.z);c.fillStyle='#11191b';c.fillRect(0,0,w,h);
  c.fillStyle='#384747';for(const cell of this.level.walkable){const[x,z]=this.level.center(cell);c.fillRect(x*scale,z*scale,Math.max(1,4*scale),Math.max(1,4*scale));}
  for(const t of this.seen.values()){c.beginPath();c.fillStyle=COLORS[t.type];c.arc(t.x*scale,t.z*scale,3.5,0,Math.PI*2);c.fill();}
  c.fillStyle='#ffffff';c.beginPath();c.arc(game.me.x*scale,game.me.z*scale,4,0,Math.PI*2);c.fill();
 }
 dispose(){this.targets=[];this.seen.clear();}
}
