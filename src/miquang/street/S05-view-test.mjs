import assert from 'node:assert/strict';
import {MIQUANG_VERSION} from '../contract.js';
import {createStreetView,createStreetSimulation,stepStreet,streetSnapshot,STREET_VERSION,STREET_LIMITS} from './index.js';
const scene={add(root){root.attached=true;}};let made=0,disposed=0,calls=0,stops=0,positions=[],caps=[];
const assets={createActor(){made++;return {root:{removeFromParent(){}},update(){},dispose(){disposed++;}};}};
const audio={vendorSpeechReady:true,playVendorCall(){calls++;return {setPosition(...p){positions.push(p);},stop(){stops++;}};}};
const view=createStreetView({scene,assets,audio,onCaption:c=>caps.push(c)});
let s=createStreetSimulation({seed:1,routes:{vendor:[[0,0],[100,0]]}});s=stepStreet(s,0,{isHost:true,roundId:'view-round',now:0,phase:'explore',teamLives:3,actors:[],world:{canMove:()=>true,lineOfSight:()=>true}}).state;
const snap=(now=0,revision=0,cues=[])=>({...streetSnapshot(s),now,revision,cues});
const cue=(id,at)=>({kind:'vendor_call',eventId:id,at,expiresAt:at+STREET_LIMITS.vendorCallSeconds,position:{x:0,z:0}});
assert(view.update(snap(0,0,[cue('old',0)]),0,{x:0,z:0}));assert.equal(calls,0,'join baseline silent');
view.update(snap(.1,1,[cue('new',.1)]),.1,{x:0,z:0});assert.equal(calls,1);
view.update(snap(.2,2,[cue('new',.1)]),.1,{x:0,z:0});assert.equal(calls,1,'repeated event silent');
assert(!view.update(snap(.1,2),0,{x:0,z:0}),'backwards host time rejected');
const moving=snap(.3,3,[cue('new',.1)]);moving.vendor.x=10;view.update(moving,.1,{x:0,z:0});assert.equal(positions.at(-1)[0],10,'panner follows moving vendor');
view.update(moving,0,{x:100,z:0});assert.equal(stops,1,'out of range source stopped');
view.update({...snap(.4,4),active:false},.1,{x:0,z:0});assert.equal(disposed,made,'inactive snapshot removes actors');
view.dispose();view.dispose();assert.equal(disposed,made,'idempotent cleanup');
let tries=0;const absent=createStreetView({scene,createActor(){tries++;throw Error('missing');}});
absent.update(snap(),0,{x:0,z:0});absent.update(snap(.1,1),.1,{x:0,z:0});assert.equal(tries,1,'missing kind not retried each frame');assert.deepEqual(absent.diagnostics().missingKinds,['vendor_rider']);absent.dispose();
let fakeCalls=0;const noVoice=createStreetView({scene,assets,audio:{playVendorCall(){fakeCalls++;}}});noVoice.update(snap(),0,{x:0,z:0});noVoice.update(snap(.1,1,[cue('voice',.1)]),.1,{x:0,z:0});assert.equal(fakeCalls,0,'unapproved/nonverbal adapter is not speech');noVoice.dispose();
assert.equal(STREET_VERSION,`${MIQUANG_VERSION}/street1`,'street schema follows the current contract');console.log('PASS street view CPU: silent baseline, dedupe, time ordering, moving source, range stop, missing art, unapproved voice, teardown');

const distantCaps=[];const distant=createStreetView({scene,assets,localActorId:()=> 'me',onCaption:c=>distantCaps.push(c)});distant.update(snap(),0,{x:150,z:0});distant.update(snap(.1,1,[{...cue('far',.1),kind:'convoy_approach',position:{x:0,z:0},actorIds:['me']}]),.1,{x:150,z:0});assert(distantCaps.at(-1)?.text.includes('vỉa hè'),'warning reaches affected actor far from route spawn');distant.dispose();

const malformed=createStreetView({scene,assets});malformed.update(snap(),0,{x:0,z:0});const bad={...cue('bad',.1)};delete bad.kind;assert.equal(malformed.update(snap(.1,1,[bad]),.1,{x:0,z:0}),false,'missing cue kind fails closed');assert.equal(malformed.update(snap(-1,1),0,{x:0,z:0}),false,'negative host time fails closed');malformed.dispose();
