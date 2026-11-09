// Drives the real S02 GameAuthority over the real S07/S08/S05 reducers, so every
// guidance fixture is a state those reducers actually produced.
import {GameAuthority} from '../../src/miquang/gameplay/authority.js';
import {economyAnchors} from '../../src/miquang/gameplay/adapters.js';
import {MIQUANG_VERSION} from '../../src/miquang/contract.js';
import * as economy from '../../src/miquang/economy/index.js';
import * as ritual from '../../src/miquang/ritual/state.js';
import * as street from '../../src/miquang/street/index.js';

const raw={shops:['water','ingredients','cookware','fuel','altar'].map((kind,i)=>({id:'s'+i,kind,x:0,z:0,approach:{x:0,z:0}})),cashSites:[{id:'cash0',x:0,z:0},{id:'cash1',x:0,z:0}],tourists:[{id:'tourist0',x:0,z:0}],kitchenSites:[{id:'kitchen0',x:0,z:0}],altar:{x:0,z:0,approach:{x:0,z:0}},safeRespawns:[{id:'safe0',x:0,z:0}],vendorRoute:[{x:20,z:0},{x:40,z:0}],convoyRoutes:[[{x:0,z:15},{x:20,z:15}]]};
const anchors=economyAnchors(raw,street),world={canMove:()=>true,lineOfSight:()=>true,escapeFor:()=>null};
const ECONOMIC=['cash_pickup','shop_buy','vendor_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash'];
let serial=0;

export function createRound(count=1){
 const game=new GameAuthority({seed:3,roundId:'round-0001',playerIds:Array.from({length:count},(_,i)=>'p'+i),anchors,world,modules:{economy,ritual,street}});
 game.isHost=true;for(const p of Object.values(game.run.players))Object.assign(p,{yaw:0,pitch:0,flash:true,speed:0,poseSeq:0});game.tick(0);return game;
}
export function advance(game,ms){for(let left=ms;left>0;left-=Math.min(50,left))game.tick(Math.min(50,left)/1000);}
export function act(game,kind,payload={},actor='p0'){
 advance(game,300);
 const result=game.action(actor,{version:MIQUANG_VERSION,roundId:game.run.roundId,actionId:'g'+ ++serial,kind,...(ECONOMIC.includes(kind)?{expectedRevision:game.run.economy.revision}:{}),...payload});
 if(!result.accepted)throw new Error(`${kind} refused: ${result.reason}`);return result;
}
// Host-internal S07 primitive: stands in for many repetitive purchases.
export function give(game,actor,items){const r=economy.applyInventoryTransaction(game.run.economy,{take:[],give:Object.entries(items).map(([itemId,qty])=>({ownerId:actor,itemId,qty}))});if(!r.accepted)throw new Error(r.reason);game.run.economy=r.state;}
export function setWallet(game,actor,amount){game.run.economy={...game.run.economy,wallets:{...game.run.economy.wallets,[actor]:amount}};}
export const view=game=>{const snapshot=game.snapshot();return{snapshot,objectives:ritual.getObjectives(snapshot.ritual,snapshot.economy),now:game.now};};

const KITCHEN_SHOP='s2',FUEL_SHOP='s3';
export const shops={water:'s0',ingredients:'s1',cookware:KITCHEN_SHOP,fuel:FUEL_SHOP,altar:'s4'};
export const STAGES={
 start:()=>createRound(1),
 oneCoin(g=createRound(1)){act(g,'cash_pickup',{cashSiteId:'cash0'});return g;},
 holdingWater(g=createRound(1)){setWallet(g,'p0',5000);act(g,'shop_buy',{shopId:'s0',itemId:'bottled_water',qty:1});return g;},
 rich(g=createRound(1)){setWallet(g,'p0',500000);return g;},
 stoveBuilt(g=createRound(1)){setWallet(g,'p0',500000);give(g,'p0',{stove_frame:1});act(g,'place_stove',{siteId:'kitchen0'});return g;},
 lit(g=STAGES.stoveBuilt()){give(g,'p0',{pot:1,firewood:1,lighter:1});act(g,'place_pot');act(g,'add_fuel',{itemId:'firewood'});act(g,'light_stove');return g;},
 stocked(g=STAGES.lit()){give(g,'p0',{bottled_water:1,pork:1,shrimp:1,seasoning:1});for(const itemId of ['bottled_water','pork','shrimp','seasoning'])act(g,'add_ingredient',{itemId});return g;},
 cooking(g=STAGES.stocked()){act(g,'cook_start');return g;},
 assembly(g=STAGES.cooking()){advance(g,46000);return g;},
 garnished(g=STAGES.assembly()){give(g,'p0',{rice_noodles:1,herbs:1,peanuts:1,sesame_cracker:1});for(const itemId of ['rice_noodles','herbs','peanuts','sesame_cracker'])act(g,'add_ingredient',{itemId});return g;},
 finishing(g=STAGES.garnished()){act(g,'cook_start');return g;},
 ready(g=STAGES.finishing()){advance(g,9000);return g;},
 served(g=STAGES.ready()){give(g,'p0',{bowl_set:1});act(g,'serve');return g;},
 tabled(g=STAGES.rich()){give(g,'p0',{altar_table:1});act(g,'place_altar',{itemId:'altar_table'});return g;},
 altarDone(g=STAGES.tabled()){give(g,'p0',{incense:1,candles:1,flowers:1,offering_plate:1});for(const itemId of ['incense','candles','flowers','offering_plate'])act(g,'place_altar',{itemId});return g;},
 readyToOffer(g=STAGES.altarDone(STAGES.tabled(STAGES.served()))){give(g,'p0',{banh_bao:1});return g;},
 readyForRitual(g=STAGES.readyToOffer()){act(g,'place_offering',{itemId:'mi_quang'});act(g,'place_offering',{itemId:'banh_bao'});return g;},
};
