// CPU only. Optional explicit C2 checkout loads actual GLB geometry/material
// constants through its real adapter; texture image decoding is stripped in
// memory because this process has no browser/GPU. Source GLBs are never edited.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createEconomyView,ECONOMY_VIEW_LIMITS} from '../src/miquang/city/economy-view.js';
import {generateMiquangLevel} from '../src/level.js';
import {buildMiquangAnchors} from '../src/miquang/city/anchors.js';
import {buildMiquangFuelAnchors} from '../src/miquang/city/fuel.js';
import {ITEM_IDS} from '../src/miquang/contract.js';
const c2Root=process.argv[2];
if(!c2Root)throw Error('Pass the explicit C2 checkout to verify actual finished props, no placeholder asset fixture.');
const c2=await import(pathToFileURL(resolve(c2Root,'src/miquang/claude/props/index.js')).href),sourceHashes={};
const {prepareTorchMaterials}=await import(pathToFileURL(resolve(c2Root,'src/miquang/render/torch-materials.js')).href);
for(const p of ['src/miquang/claude/props/index.js','src/miquang/render/torch-materials.js'])sourceHashes[p]=createHash('sha256').update(await readFile(resolve(c2Root,p))).digest('hex');
sourceHashes['economy-view.js']=createHash('sha256').update(await readFile('src/miquang/city/economy-view.js')).digest('hex');
const loader={async loadAsync(url){
 const name=url.split('/').at(-1),raw=await readFile(resolve(c2Root,'public/assets/miquang/claude',name));sourceHashes[name]=createHash('sha256').update(raw).digest('hex');
 assert.equal(raw.readUInt32LE(0),0x46546c67);const jsonLength=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+jsonLength).toString());
 for(const m of json.materials??[]){for(const k of ['normalTexture','occlusionTexture','emissiveTexture'])delete m[k];if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
 delete json.textures;delete json.images;delete json.samplers;
 const text=JSON.stringify(json),j=Buffer.from(text+' '.repeat((4-Buffer.byteLength(text)%4)%4)),bin=raw.subarray(20+jsonLength),header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(20+j.length+bin.length,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);
 const packed=Buffer.concat([header,j,bin]);return new GLTFLoader().parseAsync(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength),'');
}};
const assets=await c2.loadPropAssets({baseUrl:'cpu/',loader}),level=generateMiquangLevel(48271),anchors=buildMiquangAnchors(level),fuelAnchors=buildMiquangFuelAnchors(level,anchors);
const stock=Object.fromEntries(ITEM_IDS.map(k=>[k,4]));
const economy={roundId:'view-round',shops:Object.fromEntries(anchors.shops.map(p=>[p.id,{id:p.id,stock:{...stock}}])),cashSites:Object.fromEntries(anchors.cashSites.map(p=>[p.id,{id:p.id,available:true}])),drops:{}};
const deepFreeze=v=>{if(v&&typeof v==='object'){Object.freeze(v);for(const x of Object.values(v))deepFreeze(x);}return v;};
const labels=[],gaps=[],scene=new THREE.Scene(),calls={created:0,disposed:0,prepared:0,restored:0};
const makeCanvas=()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(t){labels.push(t);}})});
const factory=opts=>{calls.created++;const v=c2.createItemVisual(opts);let disposed=false;return{root:v.root,dispose(){assert(!disposed,'Instance disposed once');disposed=true;calls.disposed++;v.dispose();}};};
const originalHooks=new Map([...assets.ownedMaterials].map(m=>[m,m.onBeforeCompile]));
const prepare=node=>{assert(node.isObject3D);calls.prepared++;const lease=prepareTorchMaterials(node);return{restore(){calls.restored++;lease.restore();}};};
const hash=v=>JSON.stringify(v),before=hash(economy);
const view=createEconomyView({scene,anchors,fuelAnchors,assets,createItemVisual:factory,createCanvas:makeCanvas,prepare,heightAt:(x,z)=>level.visualHeightAt(x,z),onAssetGap:g=>gaps.push(g)});
view.update(deepFreeze(economy));assert.equal(hash(economy),before);assert.equal(view.diagnostics().shops,10);assert.equal(view.diagnostics().cashSites,6);assert.equal(view.diagnostics().liveItemInstances,26);assert.equal(gaps.length,0);assert.equal(labels.length,5);
const sceneStats=()=>{let meshes=0,triangles=0;view.root.traverseVisible(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}assert(!o.isLight);});return{meshes,triangles};};
const initialStats=sceneStats();assert(initialStats.meshes<130);
const countVisibleItem=(shopId,itemId)=>{let n=0;const node=view.root.getObjectByName(`economy-shop:${shopId}`);node.traverse(o=>{if(o.userData.itemId===itemId&&o.parent?.parent?.visible)n++;});return n;};
assert.equal(countVisibleItem('water-bach-dang','bottled_water'),2);
const empty=structuredClone(economy);empty.shops['water-bach-dang'].stock.bottled_water=0;empty.cashSites[anchors.cashSites[0].id].available=false;view.update(deepFreeze(empty));assert.equal(countVisibleItem('water-bach-dang','bottled_water'),0);assert(!view.root.getObjectByName(`economy-cash:${anchors.cashSites[0].id}`).visible);
const one=structuredClone(economy);one.shops['water-bach-dang'].stock.bottled_water=1;view.update(one);assert.equal(countVisibleItem('water-bach-dang','bottled_water'),1);
const dropped=structuredClone(economy);dropped.drops={cash:{id:'cash',siteId:anchors.cashSites[0].id,itemId:null,qty:10000},pot:{id:'pot',siteId:anchors.cashSites[0].id,itemId:'pot',qty:1},wood:{id:'wood',siteId:fuelAnchors[0].id,itemId:'firewood',qty:2},unknown:{id:'unknown',siteId:'not-approved',itemId:null,qty:1000}};
view.update(deepFreeze(dropped));assert.equal(view.diagnostics().visibleDrops,3);assert.equal(view.diagnostics().assetGaps.length,0);
const sites=new Map([...anchors.cashSites,...fuelAnchors].map(p=>[p.id,p])),v=new THREE.Vector3();let vertices=0,maxShopRadius=0,maxPileRadius=0;
function radius(node,p){let max=0;node.updateWorldMatrix(true,true);node.traverse(o=>{if(!o.isMesh)return;const pos=o.geometry.attributes.position;for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);max=Math.max(max,Math.hypot(v.x-p.x,v.z-p.z));vertices++;}});return max;}
for(const p of anchors.shops){const node=view.root.getObjectByName(`economy-shop:${p.id}`);maxShopRadius=Math.max(maxShopRadius,radius(node,p));assert(maxShopRadius<=ECONOMY_VIEW_LIMITS.shopRadius+1e-5);assert(Math.abs(node.position.y-level.visualHeightAt(p.x,p.z))<1e-6);const facing=new THREE.Vector3(0,0,1).applyQuaternion(node.quaternion),to=new THREE.Vector3(p.approach.x-p.x,0,p.approach.z-p.z).normalize();assert(facing.dot(to)>.999,'Stall sign faces approved approach');}
for(const node of view.root.children.filter(p=>p.name.startsWith('economy-cash:')||p.name.startsWith('economy-drop-slot:')&&p.visible)){const p=sites.get(node.userData.cashSiteId??node.userData.siteId);maxPileRadius=Math.max(maxPileRadius,radius(node,p));assert(maxPileRadius<=ECONOMY_VIEW_LIMITS.pileRadius+1e-5);}
const populatedCount=calls.created,prepareCount=calls.prepared;
for(let i=0;i<100;i++){view.update(empty);view.update(dropped);}assert.equal(calls.created,populatedCount,'Stable snapshots reuse instances');assert.equal(calls.prepared,prepareCount,'No per-frame shader leases');
const many=structuredClone(economy);for(let i=0;i<256;i++){const site=[...anchors.cashSites,...fuelAnchors][i%10];many.drops[`d-${i}`]={id:`d-${i}`,siteId:site.id,itemId:i%2?'pot':null,qty:1};}view.update(many,0,{x:455,z:470});assert(view.diagnostics().visibleDrops<=32);assert(view.diagnostics().omittedDrops>0);
for(let i=0;i<50;i++){view.update(empty);view.update(many);}assert(view.diagnostics().liveItemInstances<=58);const bounded=view.diagnostics(),maxStats=sceneStats();assert(maxStats.meshes<200);
const sharedGeometry=[...assets.ownedGeometries][0];let libraryDisposed=0;sharedGeometry.addEventListener('dispose',()=>libraryDisposed++);
const ownedGeometry=new Set(),ownedMaterial=new Set(),ownedTexture=new Set();view.root.traverse(o=>{if(!o.isMesh)return;if(!assets.ownedGeometries.has(o.geometry))ownedGeometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(!assets.ownedMaterials.has(m)){ownedMaterial.add(m);if(m.map)ownedTexture.add(m.map);}});
let gDisposed=0,mDisposed=0,tDisposed=0;for(const g of ownedGeometry)g.addEventListener('dispose',()=>gDisposed++);for(const m of ownedMaterial)m.addEventListener('dispose',()=>mDisposed++);for(const t of ownedTexture)t.addEventListener('dispose',()=>tDisposed++);
view.dispose();view.dispose();assert(!view.root.parent);assert.equal(calls.disposed,calls.created);assert.equal(calls.restored,calls.prepared);assert.equal(libraryDisposed,0);assert.equal(assets.disposed,false);for(const [m,hook]of originalHooks)assert.equal(m.onBeforeCompile,hook,'S04 shader hook restored');assert.equal(gDisposed,ownedGeometry.size);assert.equal(mDisposed,ownedMaterial.size);assert.equal(tDisposed,ownedTexture.size);view.update(economy);assert.equal(view.root.children.length,0);
const absentScene=new THREE.Scene(),missing=[];let failedCalls=0;const absentAssets={items:new Map()};
const absent=createEconomyView({scene:absentScene,anchors,assets:absentAssets,createCanvas:makeCanvas,heightAt:(x,z)=>level.visualHeightAt(x,z),createItemVisual(){failedCalls++;throw Error('pack unavailable');},onAssetGap:g=>missing.push(g)});absent.update(economy);const failCount=failedCalls;for(let i=0;i<30;i++)absent.update(economy);assert.equal(failedCalls,failCount,'Do not retry missing packs per frame');assert(missing.length>0);assert.equal(absent.diagnostics().liveItemInstances,0);absent.dispose();assert.equal(absentScene.children.length,0);
const high=createEconomyView({scene,anchors,assets,quality:'high',createItemVisual:factory,createCanvas:makeCanvas,prepare,heightAt:(x,z)=>level.visualHeightAt(x,z)});high.update(economy);let highRadius=0,highMeshes=0;for(const p of anchors.shops){const node=high.root.getObjectByName(`economy-shop:${p.id}`);highRadius=Math.max(highRadius,radius(node,p));}high.root.traverseVisible(o=>{if(o.isMesh)highMeshes++;});assert(highRadius<=.65+1e-5);assert(highMeshes<180);high.dispose();assert.equal(calls.created,calls.disposed);assert.equal(calls.prepared,calls.restored);
const sibling=c2.createItemVisual({itemId:'pot',assets});assert(sibling.root.children.length>0);sibling.dispose();assets.dispose();assert.equal(libraryDisposed,1);
const report={pass:true,sourceHashes,labels:[...new Set(labels)],highRadius,highMeshes,maxShopRadius,maxPileRadius,verticesChecked:vertices,initialStats,maxStats,bounded,calls,missingAssetRetryBounded:true,ownedGeometryDisposals:gDisposed,ownedMaterialDisposals:mDisposed,ownedTextureDisposals:tDisposed,libraryDisposalAfterView:0,libraryDisposalAfterOwner:libraryDisposed,limits:'CPU Three scene/resource test with actual C2 GLB geometry and material constants. Texture references stripped only in memory; no browser/GPU, appearance, readability, lighting, FPS or final gameplay acceptance.'};
await writeFile('docs/miquang-v2/S01-evidence/economy-view-cpu.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
