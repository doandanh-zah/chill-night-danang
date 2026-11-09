// Actual C1→S02→S07/S08 CPU integration, no GUI/AI/travel claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {selectCatalogTrial} from '../src/miquang/gameplay/adapters.js';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
const root=resolve(process.env.S02_TEST_ROOT||process.cwd()),at=p=>import(pathToFileURL(resolve(root,p)).href);
const [C,E,R,S]=await Promise.all([at('src/miquang/claude/catalog/index.js'),at('src/miquang/economy/index.js'),at('src/miquang/ritual/state.js'),at('src/miquang/street/index.js')]);
const anchors={shops:['drinks','ingredients','kitchen','altar','vendor'].map((kind,i)=>({id:'shop'+i,kind,x:0,z:0})),cashSites:[{id:'cash0',x:0,z:0}],tourists:[{id:'tourist0',x:0,z:0}],kitchenSites:[{id:'k0',x:0,z:0}],altar:{x:0,z:0},safeRespawns:[{x:0,z:0}],vendorRoute:[{x:20,z:0},{x:40,z:0}],convoyRoutes:[]};
test('validated C1 trial drives actual cash/water purchase and exact S08 recipe',()=>{
 const trial=selectCatalogTrial(C),g=new GameAuthority({...trial,seed:3,roundId:'catalog-trial-round',playerIds:['p0'],anchors,modules:{economy:E,ritual:R,street:S},world:{canMove:()=>true,lineOfSight:()=>true}});g.tick(0);
 const act=(kind,payload,id)=>g.action('p0',{version:MIQUANG_VERSION,roundId:g.run.roundId,actionId:id,kind,expectedRevision:g.run.economy.revision,...payload});
 assert.equal(act('cash_pickup',{cashSiteId:'cash0'},'cash').accepted,true);g.tick(.25);g.tick(.05);assert.equal(act('shop_buy',{shopId:'shop0',itemId:'bottled_water',qty:1},'water').accepted,true);
 assert.equal(g.run.economy.wallets.p0,5000-C.CLAUDE_CATALOG.items.bottled_water.price);assert.equal(g.run.economy.wallets.p0,1000);assert.equal(g.run.economy.inventories.p0.bottled_water,1);assert.deepEqual(g.run.ritual.recipe,C.CLAUDE_RECIPE);
});
test('invalid candidate fails closed before any owner reducer is constructed',()=>{
 const bad=structuredClone(C.CATALOG_BUNDLE);bad.catalog.items.bottled_water.price=-1;assert.throws(()=>selectCatalogTrial({...C,CATALOG_BUNDLE:bad}),/Invalid C1 catalog bundle/);assert.deepEqual(selectCatalogTrial(undefined),{});
});
