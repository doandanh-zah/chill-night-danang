import {nearbyTargets,chooseNavigationTarget} from './quest.js';
export class NavigationHud{
 constructor(level,anchors){this.level=level;this.anchors=anchors;this.open=false;this.selected=null;this.lastDraw=-1;}
 update(game,snapshot,lang){
  const targets=nearbyTargets(snapshot,this.anchors,game.me,game.modules,lang);this.targets=targets;
  const target=targets.find(t=>t.id===this.selected)||chooseNavigationTarget(targets,snapshot,game.myId,game.modules)||targets[0];
  const $=id=>document.getElementById(id),panel=$('route-panel');panel.classList.toggle('hidden',!this.open);$('btn-map').setAttribute('aria-expanded',String(this.open));
  if(target){$('nav-target').textContent=target.title;$('nav-detail').textContent=`${Math.round(target.distance)} m`;
   const a=Math.atan2(-(target.x-game.me.x),-(target.z-game.me.z))-game.me.yaw;$('nav-arrow').style.transform=`rotate(${a}rad)`;}
  $('nav-status').textContent=lang==='vi'?'M · Bản đồ / chọn điểm':'M · Map / select destination';
  if(!this.open||game.time-this.lastDraw<.25)return;this.lastDraw=game.time;
  const canvas=$('route-map'),c=canvas.getContext('2d'),w=canvas.width=560,h=canvas.height=420,scale=Math.min(w/this.level.size.x,h/this.level.size.z);c.fillStyle='#11191b';c.fillRect(0,0,w,h);
  c.fillStyle='#384747';for(const cell of this.level.walkable){const[x,z]=this.level.center(cell);c.fillRect(x*scale,z*scale,Math.max(1,4*scale),Math.max(1,4*scale));}
  for(const t of targets){c.beginPath();c.fillStyle=t.id===target?.id?'#fff3b3':'#bc9270';c.arc(t.x*scale,t.z*scale,3,0,Math.PI*2);c.fill();}
  c.fillStyle='#ffffff';c.beginPath();c.arc(game.me.x*scale,game.me.z*scale,4,0,Math.PI*2);c.fill();
 }
 dispose(){this.targets=[];}
}
