import test from 'node:test';
import assert from 'node:assert/strict';
import {localGhostThreat} from '../src/miquang/gameplay/presentation.js';
const base={actorId:'local',elapsed:40,now:40000,player:{x:0,z:0,connected:true},ghost:{x:4,z:0,s:'chase',t:'local'}};
test('horror threat follows local target/proximity rather than distant teammate chase',()=>{
 assert.equal(localGhostThreat(base),'chase');
 assert.equal(localGhostThreat({...base,ghost:{...base.ghost,t:'teammate'}}),'near');
 assert.equal(localGhostThreat({...base,ghost:{...base.ghost,x:100,t:'teammate'}}),'calm');
 assert.equal(localGhostThreat({...base,ghost:{...base.ghost,x:100}}),'calm');
 assert.equal(localGhostThreat({...base,ghost:{...base.ghost,s:'wander',t:null}}),'near');
});
test('grace, recovery, protection, hiding and background suppress local chase presentation',()=>{
 for(const mutation of [{hidden:true},{elapsed:29.999},{ghost:{...base.ghost,s:'grace'}},...['recoverUntil','protectedUntil','interactionSafeUntil'].map(key=>({player:{...base.player,[key]:40001}})),{player:{...base.player,hidden:'shelter'}},{player:{...base.player,connected:false}}])assert.equal(localGhostThreat({...base,...mutation}),'calm');
});
