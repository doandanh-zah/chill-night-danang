import test from 'node:test';import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {chefDemand,remainingCost,selectIntent,canonicalSaleObserved,requireGrant,SETUP,STOCK,GARNISH,ALTAR} from './plan.mjs';
import {observeThreat,createNavigator,interceptSignalPoint,threatRisk,chooseCover,chooseBackoff} from './tactics.mjs';
function fixture(){
 const items=Object.fromEntries([...SETUP,...GARNISH,...ALTAR,'bottled_water','pork','shrimp','seasoning','bowl_set','banh_bao'].map(item=>[item,{price:1000}]));
 items.stove_frame.price=10000;items.pot.price=10000;items.lighter.price=2000;items.bottled_water.price=4000;
 const s={elapsed:0,phase:'explore',teamLives:3,players:{c:{connected:true},p:{connected:true}},economy:{wallets:{c:0,p:0},inventories:{c:{},p:{}},items,shops:{shop:{stock:Object.fromEntries(Object.keys(items).map(i=>[i,4]))}},tourists:{tourist:{availableAt:0,offer:null}}},ritual:{kitchen:{stove:false,pot:false,fuel:null,lit:false,served:false,stage:'setup',ingredients:[]},altar:{items:[],offerings:[]}},street:{vendor:{id:'street:banh-bao',x:10,z:0,yaw:0,state:'driving',speed:3.2,crossing:true},tourists:[]}};
 const targets=[{id:'wood',type:'drop',itemId:'firewood',x:0,z:10,distance:10,action:{kind:'take_item',dropId:'wood',qty:1}},{id:'cash',type:'cash',x:0,z:0,distance:0,action:{kind:'cash_pickup',cashSiteId:'cash'}},{id:'shop',type:'shop',x:0,z:0,distance:0},{id:'tourist',type:'tourist',x:0,z:0,distance:0},{id:'kitchen',type:'kitchen',x:0,z:0,distance:0},{id:'altar',type:'altar',x:0,z:0,distance:0}];
 return{s,targets,id:'c',chefId:'c',role:'chef',memory:{}};
}
test('no grant fails before server/browser imports; prepare launches no GPU',()=>{
 assert.throws(()=>requireGrant({sourceRef:'a'.repeat(40),grant:''}),/No GPU launch/);assert.throws(()=>requireGrant({sourceRef:'abc',grant:'abc'}));
 const env={...process.env};delete env.S02_COOP_GPU_GRANT;delete env.S02_COOP_SOURCE_REF;
 const run=fileURLToPath(new URL('./run.mjs',import.meta.url)),denied=spawnSync(process.execPath,[run],{env,encoding:'utf8'});assert.notEqual(denied.status,0);assert.match(denied.stderr,/No GPU launch/);
 const prepared=spawnSync(process.execPath,[run,'--prepare'],{env,encoding:'utf8'});assert.equal(prepared.status,0);assert.equal(JSON.parse(prepared.stdout).gpuLaunched,false);
});
test('chef opens south with finite fuel, then waits for an affordable cookware batch',()=>{
 const f=fixture();assert.equal(selectIntent(f).target.id,'wood');f.s.economy.inventories.c.firewood=1;
 assert.equal(selectIntent(f).kind,'wait-funds');f.s.economy.wallets.c=22000;assert.equal(selectIntent(f).action.itemId,'stove_frame');
 f.s.economy.inventories.c.stove_frame=1;f.s.economy.wallets.c=12000;assert.equal(selectIntent(f).action.itemId,'pot');
 f.s.economy.inventories.c.pot=1;f.s.economy.wallets.c=2000;assert.equal(selectIntent(f).action.itemId,'lighter');
 f.s.economy.inventories.c.lighter=1;assert.equal(selectIntent(f).action.kind,'place_stove');
});
test('cooking window plans four garnishes plus a bowl while keeping the reusable lighter: six slots',()=>{
 const f=fixture(),k=f.s.ritual.kitchen;Object.assign(k,{stove:true,pot:true,fuel:'firewood',lit:true,stage:'cooking',ingredients:['bottled_water','pork','shrimp','seasoning']});f.s.economy.inventories.c={lighter:1};
 assert.deepEqual(new Set(chefDemand(f.s,'c')),new Set([...GARNISH,'bowl_set']));assert.equal(Object.keys(f.s.economy.inventories.c).length+chefDemand(f.s,'c').length,6);
 k.served=true;k.stage='served';assert.deepEqual(chefDemand(f.s,'c'),[]);
});
test('provisioner needs a canonical observed typed sale, reserves water money and uses UI bank transfers',()=>{
 const f=fixture();Object.assign(f,{role:'provisioner',id:'p'});f.s.economy.wallets.p=10000;
 const transfer=selectIntent(f);assert.equal(transfer.kind,'transfer');assert.equal(transfer.amount,6000);assert.equal(transfer.recipientId,'c');
 f.s.economy.wallets.c=100000;f.s.economy.wallets.p=4000;assert.equal(selectIntent(f).action.itemId,'bottled_water');
 f.s.economy.inventories.p.bottled_water=1;assert.equal(selectIntent(f).kind,'trade');
});
test('funding excludes delivered/held supplies without inventing cash or replaying the recipe',()=>{
 const f=fixture(),before=remainingCost(f.s);f.s.economy.inventories.c.stove_frame=1;assert.equal(before-remainingCost(f.s),10000);f.s.ritual.kitchen.stove=true;delete f.s.economy.inventories.c.stove_frame;assert.equal(before-remainingCost(f.s),10000);
});
test('altar/bun belong to provisioner; cooked meal belongs to chef; final hold is normal input intent',()=>{
 const f=fixture();f.s.ritual.kitchen.served=true;Object.assign(f.s.ritual.kitchen,{stove:true,pot:true,lit:true});f.s.economy.inventories.c.mi_quang=1;f.s.ritual.altar.items=[...ALTAR];
 assert.equal(selectIntent(f).action.itemId,'mi_quang');f.s.ritual.altar.offerings=['mi_quang','banh_bao'];assert.equal(selectIntent(f).kind,'hold');f.role='provisioner';f.id='p';assert.equal(selectIntent(f).kind,'lookout');
});
test('hidden/behind-camera/grace-period ghost poses never become navigation knowledge',()=>{
 const base={me:{x:0,z:0,yaw:0},mon:{x:0,z:-10,v:4.5},elapsed:40,world:{lineOfSight:()=>true}};
 assert.equal(observeThreat({...base,elapsed:29}),null);assert.equal(observeThreat({...base,mon:{x:0,z:10}}),null);assert.equal(observeThreat({...base,world:{lineOfSight:()=>false}}),null);
 const seen=observeThreat(base);assert.equal(seen.source,'camera-los');assert.equal(threatRisk({x:0,z:-10},seen,61,base.world),0,'Stale observations expire');
});
test('interception candidate satisfies actual front/side/braking geometry without stopping the vendor',()=>{
 const v={x:10,z:10,yaw:.8,speed:3.2},p=interceptSignalPoint(v),dx=p.x-v.x,dz=p.z-v.z,front=dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw),side=Math.abs(dx*Math.cos(v.yaw)-dz*Math.sin(v.yaw));
 assert(front>v.speed*v.speed/12+2.1&&front<9);assert(side<1.3);assert.equal(v.speed,3.2);
});
function grid(){const W=11,H=11,wall=p=>p.x>4.4&&p.x<5.6&&p.z<8.5,world={lineOfSight(a,b){const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*4);for(let i=0;i<=n;i++)if(wall({x:a.x+(b.x-a.x)*i/(n||1),z:a.z+(b.z-a.z)*i/(n||1)}))return false;return true;},canMove(a,b){return this.lineOfSight(a,b);}};const level={W,H,center:c=>[c%W,(c/W)|0],openCellAt:(x,z)=>Math.max(0,Math.min(H-1,Math.round(z)))*W+Math.max(0,Math.min(W-1,Math.round(x))),neighbours(c){return[c-W,c+W,c%W?c-1:-1,c%W<W-1?c+1:-1].filter(c=>c>=0&&c<W*H&&!wall({x:c%W,z:(c/W)|0}));}};return{level,world};}
test('weighted path and cover use collision-valid geometry, with no position writes',()=>{
 const{level,world}=grid(),navigator=createNavigator(level,world),me={x:3,z:7},seen={x:1,z:6,at:40};
 const route=navigator.path(me,{x:8,z:7},{seen,now:40});assert(route?.points.length);let previous=me;for(const p of route.points){assert(world.canMove(previous,p));previous=p;}
 const cover=chooseCover({me,seen,now:40,navigator});assert(cover);assert.equal(world.lineOfSight(seen,cover.point),false);assert.deepEqual(me,{x:3,z:7});
});

test('no nearby cover backs away on a swept-clear segment instead of continuing toward the observed ghost',()=>{const me={x:0,z:0},seen={x:0,z:-20},world={canMove:(a,b)=>b.z>=0};const p=chooseBackoff({me,seen,world});assert(p&&p.z>1);assert.deepEqual(me,{x:0,z:0});});

test('one held fuel alternative suppresses the other original pile',()=>{const f=fixture();f.targets.push({id:'coal',type:'drop',itemId:'charcoal',x:1,z:1,distance:1,action:{kind:'take_item',dropId:'coal',qty:1}});f.s.economy.inventories.c.firewood=1;assert.equal(selectIntent(f).kind,'wait-funds');});
test('a clear world-space shop approach is usable when the nearest grid connector clips a stand',()=>{
 const level={W:3,H:3,center:c=>[(c%3)*4,Math.floor(c/3)*4],openCellAt:(x,z)=>Math.round(z/4)*3+Math.round(x/4),neighbours:c=>[c-3,c+3,c%3?c-1:-1,c%3<2?c+1:-1].filter(n=>n>=0&&n<9)};
 const world={lineOfSight:()=>true,canMove(a,b){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((1-a.x)*dx-a.z*dz)/(dx*dx+dz*dz||1)));return Math.hypot(a.x+dx*t-1,a.z+dz*t)>=.95;}};
 const from={x:0,z:8},to={x:1,z:1.8};assert(world.canMove(from,to));assert.equal(world.canMove({x:0,z:0},to),false);const route=createNavigator(level,world).path(from,to);assert.deepEqual(route.points,[to]);
});

test('a detoured approach connects to a neighbouring clear node when the nearest centre clips the stand',()=>{
 const W=5,H=4,level={W,H,center:c=>[(c%W)*4,Math.floor(c/W)*4],openCellAt:(x,z)=>Math.round(z/4)*W+Math.round(x/4),neighbours:c=>[c-W,c+W,c%W?c-1:-1,c%W<W-1?c+1:-1].filter(n=>n>=0&&n<W*H)};
 const blocked=p=>Math.hypot(p.x-1,p.z)<.95||p.x>3&&p.x<5&&p.z>3&&p.z<7;
 const world={lineOfSight:()=>true,canMove(a,b){const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.1));for(let i=0;i<=n;i++)if(blocked({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}))return false;return true;}};
 const from={x:8,z:8},to={x:1,z:1.8};assert.equal(world.canMove(from,to),false);assert.equal(world.canMove({x:0,z:0},to),false);const result=createNavigator(level,world).path(from,to);assert(result?.points.length);let p=from;for(const q of result.points){assert(world.canMove(p,q));p=q;}assert.deepEqual(result.points.at(-1),to);
});
test('sale proof handles deletion of the last bottle and requires a recent completed tourist window',()=>{
 const f=fixture(),baseline={at:190.2878,touristId:'tourist',window:0,bottles:1,wallet:0};f.s.elapsed=190.3534;f.s.economy.wallets.p=13000;f.s.economy.tourists.tourist.window=1;
 assert.equal(canonicalSaleObserved({baseline,s:f.s,id:'p'}),true);f.s.players.p.recoverUntil=193000;assert.equal(canonicalSaleObserved({baseline,s:f.s,id:'p'}),false);
 f.s.players.p.recoverUntil=0;f.s.economy.tourists.tourist.window=0;assert.equal(canonicalSaleObserved({baseline,s:f.s,id:'p'}),false);
 f.s.economy.tourists.tourist.window=1;f.s.elapsed=201;assert.equal(canonicalSaleObserved({baseline,s:f.s,id:'p'}),false);
});

test('chef buys the whole affordable stock load before returning with its first ingredient',()=>{
 const f=fixture();Object.assign(f.s.ritual.kitchen,{stove:true,pot:true,fuel:'firewood',lit:true});f.s.economy.inventories.c={lighter:1};f.s.economy.wallets.c=20000;
 for(const item of STOCK){const intent=selectIntent(f);assert.equal(intent.kind,'buy');assert.equal(intent.action.itemId,item);f.s.economy.inventories.c[item]=1;f.s.economy.wallets.c-=f.s.economy.items[item].price;}
 assert.equal(selectIntent(f).action.kind,'add_ingredient');assert.equal(Object.keys(f.s.economy.inventories.c).length,5);
});
test('garnish and bowl batch fits six slots and then delivers; full bags/insufficient funds do not wait on held ingredients',()=>{
 const f=fixture(),k=f.s.ritual.kitchen;Object.assign(k,{stove:true,pot:true,fuel:'firewood',lit:true,stage:'assembly',ingredients:[...STOCK]});f.s.economy.inventories.c={lighter:1};f.s.economy.wallets.c=20000;
 for(const item of [...GARNISH,'bowl_set']){const intent=selectIntent(f);assert.equal(intent.kind,'buy');assert.equal(intent.action.itemId,item);f.s.economy.inventories.c[item]=1;f.s.economy.wallets.c-=f.s.economy.items[item].price;}
 assert.equal(Object.keys(f.s.economy.inventories.c).length,6);assert.equal(selectIntent(f).action.kind,'add_ingredient');
 f.s.economy.inventories.c={lighter:1,herbs:1};f.s.economy.wallets.c=0;assert.equal(selectIntent(f).action.itemId,'herbs');
 f.s.economy.inventories.c={lighter:1,herbs:1,pork:1,pot:1,firewood:1,incense:1};f.s.economy.wallets.c=100000;assert.equal(selectIntent(f).action.itemId,'herbs');
});
test('setup finishes held equipment before detouring to a recovered stock item',()=>{
 const f=fixture();Object.assign(f.s.ritual.kitchen,{stove:true});f.s.economy.inventories.c={pot:1,lighter:1,firewood:1};f.targets.unshift({id:'recovered-water',type:'drop',itemId:'bottled_water',action:{kind:'take_item',dropId:'recovered-water',qty:1}});
 assert.equal(selectIntent(f).action.kind,'place_pot');
});
test('partial altar loads buy remaining affordable batch first, but place held table when the rest is unaffordable',()=>{
 const f=fixture();Object.assign(f,{id:'p',role:'provisioner',memory:{tradeCompleted:true}});f.s.ritual.kitchen.served=true;f.s.ritual.altar.offerings=['mi_quang'];f.s.economy.wallets.c=100000;f.s.economy.wallets.p=100000;f.s.economy.inventories.p={altar_table:1};
 assert.equal(selectIntent(f).kind,'buy');f.s.economy.wallets.p=0;assert.equal(selectIntent(f).action.kind,'place_altar');
});
test('recorded650s pork purchase keeps shopping shrimp/seasoning with actual15000 remaining instead of a141s kitchen detour',async()=>{
 const raw=JSON.parse(await readFile(new URL('../../docs/miquang-v2/s02-evidence/full-round-588b78c/actor-0.json',import.meta.url),'utf8')),s=structuredClone(raw.final),id=Object.keys(s.economy.wallets)[0];
 s.elapsed=651;Object.assign(s.ritual.kitchen,{ingredients:['bottled_water']});s.economy.inventories[id]={lighter:1,pork:1};s.economy.wallets[id]=15000;
 const targets=[{id:'ingredients-tran-phu',type:'shop',distance:0},{id:'kitchen-0',type:'kitchen',distance:300},{id:'altar',type:'altar'}],args={s,id,chefId:id,role:'chef',targets,memory:{}};
 const first=selectIntent(args);assert.equal(first.kind,'buy');assert.equal(first.action.itemId,'shrimp');s.economy.inventories[id].shrimp=1;s.economy.wallets[id]=3000;
 assert.equal(selectIntent(args).action.itemId,'seasoning');s.economy.inventories[id].seasoning=1;s.economy.wallets[id]=0;assert.equal(selectIntent(args).action.kind,'add_ingredient');
});

test('a cheaper missing ingredient at another store is still batched when the nearest item exceeds funds',()=>{
 const f=fixture();Object.assign(f.s.ritual.kitchen,{stove:true,pot:true,fuel:'firewood',lit:true});f.s.economy.inventories.c={lighter:1,pork:1};f.s.economy.wallets.c=1000;
 f.s.economy.shops.shop.stock={bottled_water:4};f.s.economy.shops.spice={stock:{seasoning:4}};f.targets.push({id:'spice',type:'shop',distance:10});
 const intent=selectIntent(f);assert.equal(intent.kind,'buy');assert.equal(intent.action.itemId,'seasoning');assert.equal(intent.action.shopId,'spice');
});
