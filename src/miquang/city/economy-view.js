import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const ECONOMY_VIEW_LIMITS=Object.freeze({shops:16,cashSites:8,drops:32,dropsPerSite:8,shopRadius:.65,pileRadius:.35});
const STYLES={
  water:{label:'NƯỚC MÁT',items:['bottled_water','bottled_water','bottled_water']},
  ingredients:{label:'MÌ • THỊT • TÔM',items:['rice_noodles','shrimp','herbs']},
  cookware:{label:'NỒI • TÔ • BẾP',items:['pot','bowl_set','stove_frame']},
  fuel:{label:'CỦI • THAN',items:['firewood','charcoal']},
  altar:{label:'NHANG • HOA • NẾN',items:['incense','flowers','candles']},
};
const keys=Object.keys(STYLES),point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const id=p=>typeof p?.id==='string'&&p.id.length>0&&p.id.length<=96;
const own=(o,k)=>Object.hasOwn(o??{},k);
const entries=o=>o&&typeof o==='object'&&!Array.isArray(o)?Object.entries(o):[];

// Render-only adapter. Factories/library stay caller-owned; no gameplay imports,
// networking, collider creation, prices, stock mutation or fabricated shop IDs.
export function createEconomyView({scene,anchors,fuelAnchors=[],assets={},createItemVisual=assets.createItemVisual,quality='low',heightAt,prepare=()=>{},onAssetGap=()=>{},createCanvas=()=>globalThis.document?.createElement('canvas')}={}) {
  if(!scene?.add||!Array.isArray(anchors?.shops)||!Array.isArray(anchors?.cashSites)||typeof heightAt!=='function')throw Error('Economy view needs scene, approved S01 anchors and visual ground heightAt');
  const root=new THREE.Group();root.name='miquang-economy';root.visible=false;scene.add(root);
  const ownedGeometries=new Set(),ownedMaterials=new Set(),textures=new Set(),leases=[],preparedMaterials=new Set(),gaps=new Set();
  const shops=[],cash=[],pool=[],sites=new Map();let disposed=false,omittedDrops=0;
  const gap=(itemId,reason)=>{const key=`${reason}:${itemId}`;if(gaps.has(key)||gaps.size>=64)return;gaps.add(key);try{onAssetGap({itemId,reason});}catch{}};
  const prep=node=>{
    const mats=new Set();node.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)mats.add(m);});
    if(![...mats].some(m=>!preparedMaterials.has(m)))return;
    try{const lease=prepare(node);if(lease)leases.push(lease);}catch{gap('materials','material_prepare_failed');}for(const m of mats)preparedMaterials.add(m);
  };
  const geometry=g=>{ownedGeometries.add(g);return g;};
  const material=opts=>{const m=new THREE.MeshStandardMaterial({roughness:.88,...opts});ownedMaterials.add(m);return m;};
  const wood=material({color:0x655344}),paint=material({color:0x48615b}),cloth=material({color:0x5b3947,side:THREE.DoubleSide}),linen=material({color:0xbeb499,side:THREE.DoubleSide});
  const parts=[[],[],[],[]];
  const box=(bucket,w,h,d,x,y,z)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);parts[bucket].push(g);};
  // Real wooden slats, shelf, legs, uprights, striped cloth roof and valance.
  for(const x of [-.43,.43])for(const z of [-.22,.22])box(0,.055,.81,.055,x,.405,z);
  for(let i=0;i<5;i++)box(0,.98,.045,.095,0,.82,(i-2)*.1);
  for(let i=0;i<3;i++)box(0,.91,.035,.12,0,.22,(i-1)*.14);
  for(const x of [-.43,.43])box(0,.038,1.57,.038,x,.785,-.25);
  for(let i=0;i<3;i++)box(1,.29,.47,.025,(i-1)*.31,.52,.255);
  box(0,.95,.285,.035,0,1.255,-.225);
  for(let i=0;i<6;i++){
    const x=-.52+i*(1.04/6),w=1.04/6;
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([x,1.59,-.3,x+w,1.59,-.3,x+w,1.51,.3,x,1.51,.3],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));g.setIndex([0,2,1,0,3,2]);g.computeVertexNormals();parts[2+i%2].push(g);
    box(2+i%2,w,.085,.015,x+w/2,1.4675,.3);
  }
  const shell=parts.map(p=>{const g=geometry(mergeGeometries(p));for(const v of p)v.dispose();g.computeBoundingSphere();return g;});
  const signGeometry=new Map();let atlas;
  try{
    const canvas=createCanvas();canvas.width=1024;canvas.height=128*keys.length;const c=canvas.getContext('2d');if(!c)throw Error('2d context');
    for(let i=0;i<keys.length;i++){
      c.fillStyle='#d8cbaa';c.fillRect(0,i*128,1024,128);c.strokeStyle='#7b302d';c.lineWidth=5;c.strokeRect(10,i*128+9,1004,110);
      c.fillStyle='#34271f';c.textAlign='center';c.textBaseline='middle';c.font='bold 54px serif';c.fillText(STYLES[keys[i]].label,512,i*128+65,960);
    }
    atlas=new THREE.CanvasTexture(canvas);atlas.colorSpace=THREE.SRGBColorSpace;textures.add(atlas);
  }catch{gap('shop_sign','sign_canvas_unavailable');}
  const signMat=material({color:atlas?0xffffff:0xd8cbaa,map:atlas??null,roughness:1});
  for(let row=0;row<keys.length;row++){
    const g=geometry(new THREE.PlaneGeometry(.9,.235)),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setY(i,1-(row+1)/keys.length+uv.getY(i)/keys.length);
    signGeometry.set(keys[row],g);
  }
  const ground=p=>{try{const y=heightAt(p.x,p.z);if(Number.isFinite(y))return y;}catch{}gap('world','invalid_visual_ground_height');return null;};
  const instantiate=(slot,itemId,maxSize)=>{
    if(slot.visual&&slot.itemId===itemId)return slot.visual;
    if(slot.visual){slot.visual.root.removeFromParent();slot.visual.dispose();slot.holder?.removeFromParent();slot.visual=null;}
    const token=assets.items?.size??assets.version??0;
    if(slot.failedItem===itemId&&slot.failedToken===token)return null;
    let visual;
    try{
      visual=createItemVisual?.({itemId,assets,quality});
      if(!visual?.root?.isObject3D||typeof visual.dispose!=='function')throw Error('Finished prop missing');
      const bounds=new THREE.Box3().setFromObject(visual.root),size=bounds.getSize(new THREE.Vector3());
      if(bounds.isEmpty()||!size.toArray().every(Number.isFinite))throw Error('Invalid prop bounds');
      const scale=Math.min(maxSize[0]/Math.max(size.x,.001),maxSize[1]/Math.max(size.y,.001),maxSize[2]/Math.max(size.z,.001));
      const holder=new THREE.Group();visual.root.scale.multiplyScalar(scale);visual.root.position.add(new THREE.Vector3(-(bounds.min.x+bounds.max.x)*.5*scale,-bounds.min.y*scale,-(bounds.min.z+bounds.max.z)*.5*scale));holder.add(visual.root);slot.node.add(holder);
      slot.holder=holder;slot.visual=visual;slot.itemId=itemId;prep(holder);return visual;
    }catch{
      visual?.root?.removeFromParent();visual?.dispose?.();slot.holder?.removeFromParent();slot.holder=null;slot.failedItem=itemId;slot.failedToken=token;gap(itemId,'finished_prop_unavailable');return null;
    }
  };
  const resetVisual=slot=>{slot.visual?.root.removeFromParent();slot.visual?.dispose();slot.holder?.removeFromParent();slot.visual=null;slot.holder=null;};
  const seenShops=new Set();
  for(const anchor of anchors.shops){
    if(shops.length>=ECONOMY_VIEW_LIMITS.shops)break;
    if(!id(anchor)||!point(anchor)||seenShops.has(anchor.id)||anchor.kind==='vendor')continue;
    const kind=anchor.kind==='drinks'?'water':anchor.kind==='kitchen'?'cookware':anchor.kind,style=STYLES[kind];if(!style)continue;const y=ground(anchor);if(y===null)continue;seenShops.add(anchor.id);
    const node=new THREE.Group();node.name=`economy-shop:${anchor.id}`;node.userData={shopId:anchor.id,visualOnly:true};node.position.set(anchor.x,y,anchor.z);node.rotation.y=point(anchor.approach)?Math.atan2(anchor.approach.x-anchor.x,anchor.approach.z-anchor.z):0;root.add(node);
    for(let i=0;i<shell.length;i++)node.add(new THREE.Mesh(shell[i],[wood,paint,cloth,linen][i]));
    const sign=new THREE.Mesh(signGeometry.get(kind),signMat);sign.position.set(0,1.255,-.205);node.add(sign);
    const goods=style.items.slice(0,quality==='low'?2:3).map((itemId,i)=>{
      const mount=new THREE.Group();mount.position.set(i===2?0:i===0?-.245:.245,.846,i===2?-.16:.05);node.add(mount);
      const slot={node:mount,itemId:null,visual:null,want:itemId,occurrence:style.items.slice(0,i).filter(v=>v===itemId).length};instantiate(slot,itemId,[.34,.38,.32]);mount.visible=false;return slot;
    });shops.push({id:anchor.id,node,goods});
  }
  const addSite=p=>{if(id(p)&&point(p)&&!sites.has(p.id))sites.set(p.id,p);};
  for(const p of anchors.cashSites.slice(0,ECONOMY_VIEW_LIMITS.cashSites)){
    if(!id(p)||!point(p)||sites.has(p.id))continue;const y=ground(p);if(y===null)continue;addSite(p);
    const node=new THREE.Group();node.name=`economy-cash:${p.id}`;node.userData={cashSiteId:p.id,visualOnly:true};node.position.set(p.x,y+.025,p.z);root.add(node);
    const slot={id:p.id,node,visual:null};instantiate(slot,'cash_drop',[.22,.09,.22]);node.visible=false;cash.push(slot);
  }
  for(const p of fuelAnchors.slice(0,16))addSite(p);
  for(let i=0;i<ECONOMY_VIEW_LIMITS.drops;i++){const node=new THREE.Group();node.name=`economy-drop-slot:${i}`;node.visible=false;root.add(node);pool.push({node,key:null,itemId:null,visual:null});}
  prep(root);
  const offsets=[[-.12,-.12],[0,-.12],[.12,-.12],[-.12,0],[.12,0],[-.12,.12],[0,.12],[.12,.12]];
  return{
    root,
    update(snapshot,dt=0,camera){
      if(disposed)return;const economy=snapshot?.economy??snapshot;root.visible=!!economy;if(!economy)return;
      for(const shop of shops){const stock=own(economy.shops,shop.id)?economy.shops[shop.id]?.stock:null;for(const slot of shop.goods){if(!slot.visual)instantiate(slot,slot.want,[.34,.38,.32]);slot.node.visible=!!slot.visual&&Number.isFinite(stock?.[slot.want])&&stock[slot.want]>slot.occurrence;}}
      for(const slot of cash){if(!slot.visual)instantiate(slot,'cash_drop',[.22,.09,.22]);slot.node.visible=!!slot.visual&&economy.cashSites?.[slot.id]?.available===true;}
      const wanted=entries(economy.drops).filter(([key,d])=>d&&key===d.id&&sites.has(d.siteId)&&Number.isFinite(d.qty)&&d.qty>0&&(d.itemId===null||typeof d.itemId==='string'));
      const cp=camera?.position??camera;
      // The per-site cap can hide piles; the cooked meal has no shop, so it is never the one left out.
      const meal=d=>d.itemId==='mi_quang'?0:1;
      wanted.sort((a,b)=>{if(point(cp)){const p=sites.get(a[1].siteId),q=sites.get(b[1].siteId),delta=Math.hypot(p.x-cp.x,p.z-cp.z)-Math.hypot(q.x-cp.x,q.z-cp.z);if(delta)return delta;}return meal(a[1])-meal(b[1])||(a[0]<b[0]?-1:a[0]>b[0]?1:0);});
      const selected=[],perSite=new Map();for(const row of wanted){const n=perSite.get(row[1].siteId)??0;if(selected.length>=pool.length||n>=ECONOMY_VIEW_LIMITS.dropsPerSite)continue;perSite.set(row[1].siteId,n+1);selected.push({key:row[0],drop:row[1],offset:offsets[n]});}
      omittedDrops=wanted.length-selected.length;const used=new Set();for(const slot of pool)slot.node.visible=false;
      for(const row of selected){const itemId=row.drop.itemId??'cash_drop';let slot=pool.find(s=>!used.has(s)&&s.key===row.key&&s.itemId===itemId)??pool.find(s=>!used.has(s)&&s.itemId===itemId)??pool.find(s=>!used.has(s)&&!s.visual)??pool.find(s=>!used.has(s));used.add(slot);
        if(slot.itemId!==itemId)resetVisual(slot);slot.key=row.key;const p=sites.get(row.drop.siteId),position={x:p.x+row.offset[0],z:p.z+row.offset[1]},y=ground(position);if(y===null)continue;slot.node.position.set(position.x,y+.025,position.z);slot.node.userData={dropId:row.key,siteId:p.id,itemId:row.drop.itemId,visualOnly:true};
        slot.node.visible=!!instantiate(slot,itemId,[.19,.18,.19]);
      }
    },
    diagnostics(){return{disposed,shops:shops.length,cashSites:cash.length,dropSlots:pool.length,liveItemInstances:shops.reduce((n,s)=>n+s.goods.filter(p=>p.visual).length,0)+cash.filter(s=>s.visual).length+pool.filter(s=>s.visual).length,visibleDrops:pool.filter(s=>s.node.visible).length,omittedDrops,preparedMaterials:preparedMaterials.size,assetGaps:[...gaps]};},
    dispose(){if(disposed)return;disposed=true;for(const s of shops)for(const v of s.goods)resetVisual(v);for(const v of [...cash,...pool])resetVisual(v);for(const lease of leases){if(typeof lease==='function')lease();else if(lease.restore)lease.restore();else lease.dispose?.();}for(const g of ownedGeometries)g.dispose();for(const m of ownedMaterials)m.dispose();for(const t of textures)t.dispose();root.removeFromParent();root.clear();preparedMaterials.clear();}
  };
}
