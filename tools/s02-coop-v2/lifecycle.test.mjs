import test from 'node:test';
import assert from 'node:assert/strict';
import {controllerSessionState,collectGameEvidence} from './lifecycle.mjs';
test('disposed/replaced Game is immediately closed even when stale started/phase stay true',()=>{
 const g={started:true,finished:false,destroyed:false};assert.equal(controllerSessionState(g,g).closed,false);
 g.destroyed=true;assert.equal(controllerSessionState(g,null).reason,'game-disposed');
 g.destroyed=false;assert.equal(controllerSessionState(g,{}).reason,'game-replaced');
});
test('final evidence retains last canonical projection and closed Net diagnostics after main clears Game',async()=>{
 const snapshot={roundId:'retained',phase:'explore',teamLives:2},g={started:true,destroyed:true,elapsed:541,mon:{s:'wander'},projection:()=>snapshot,net:{diagnostics:async()=>({closed:true,peers:0,counters:{rejected:0}})}};
 const evidence=await collectGameEvidence(g,null);assert.equal(evidence.final,snapshot);assert.equal(evidence.finalSource,'retained-disposed-game');assert.equal(evidence.lifecycle.activeGameMatches,false);assert.equal(evidence.diagnostics.closed,true);assert.equal(evidence.ai.elapsed,541);
 g.net.diagnostics=()=>{throw Error('closed diagnostic unavailable');};assert.match((await collectGameEvidence(g,null)).diagnosticsError,/unavailable/);
});
