// Reproduce current Game shop circles on a CPU Level; no Game/DOM/GPU fixture.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {generateMiquangLevel} from '../../src/level.js';
import {buildMiquangAnchors} from '../../src/miquang/city/anchors.js';
import {buildMiquangFuelAnchors} from '../../src/miquang/city/fuel.js';
import {createMiquangWorldQueries} from '../../src/miquang/city/queries.js';
import {ECONOMY_VIEW_LIMITS} from '../../src/miquang/city/economy-view.js';
import {createNavigator} from '../s02-coop-v2/tactics.mjs';
const level=generateMiquangLevel(48271),anchors=buildMiquangAnchors(level),fuel=buildMiquangFuelAnchors(level,anchors);
level.dynamic.push(...anchors.shops.map(s=>({x:s.x,z:s.z,r:ECONOMY_VIEW_LIMITS.shopRadius})));
const world=createMiquangWorldQueries(level),nav=createNavigator(level,world);
const sites=[...anchors.shops,...anchors.cashSites,...anchors.tourists,...anchors.kitchenSites,...anchors.safeRespawns,...fuel,{...anchors.altar,id:'altar'}];
let approaches=0,routeEdges=0;
for(const site of sites){const target=site.approach??site;assert(world.canMove(target,target,{radius:.3}),`${site.id} approach clips shop`);assert(nav.path(level.spawn,target),`${site.id} disconnected with shops`);approaches++;}
for(const route of [anchors.vendorRoute,...anchors.convoyRoutes])for(let i=1;i<route.length;i++){assert(world.canMove(route[i-1],route[i],{radius:.7}),'Street rider clips current shop circle');routeEdges++;}
const report={pass:true,fixture:'Current Game shop-circle construction reproduced from src/game.js; no actual Game started',seed:48271,shopRadius:ECONOMY_VIEW_LIMITS.shopRadius,shopCircles:level.dynamic.length,approaches,routeEdges,
  limits:'Includes current ten shop circles only, not future PR95 story/spawn anchors or measured ritual/character prop mesh bounds. No network or browser gameplay acceptance.'};
await writeFile('docs/miquang-v2/finalist-map/evidence/dynamic-shops.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
