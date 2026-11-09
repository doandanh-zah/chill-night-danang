import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {ctx,run,element} from './s02-main-lifecycle.mjs';
const order=[];ctx.captureOrder=order;
const setup=()=>{
 order.length=0;
 run(`disposeRound();document.hidden=false;appInForeground=true;current=null;
 game={run:{roundId:'capture-main'},fear:.4,finished:true,updates:0,
 capture:{active:true,cancel(){this.active=false;captureOrder.push('cancel');},render(){captureOrder.push('capture');},setReducedMotion(value){this.reduced=value;}},
 update(){this.updates++;},destroy(){this.capture.cancel();}};
 post.render=()=>captureOrder.push('post');audio.atmosphere={stop(options){captureOrder.push(options.preserveCapture?'stop-preserve':'stop');}};
 audio.stopAmbience=()=>{throw Error('Unconditional stop would truncate capture');};
 audio.event=()=>{throw Error('Round-end must not fabricate a new life event');};`);
 order.length=0;
};
test('final local face runs after frozen post without simulation; tail preserved and result deferred',()=>{
 setup();run('onRoundEnd({win:false,time:55});');assert.equal(run('current'),null);assert.equal(run('input.enabled'),false);
 assert.equal(order[0],'stop-preserve');run('step(true);step(true);');
 assert.deepEqual(order.slice(1),['post','capture','post','capture']);assert.equal(run('game.updates'),0);
 run('game.capture.active=false;step(true);');assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 assert.match(element('end-title').textContent,/Hết mạng/);
});
test('remote loss and win show immediately, with no synthetic post-stop failure',()=>{
 setup();run('game.capture.active=false;onRoundEnd({win:false,time:1});');assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 setup();run('onRoundEnd({win:true,time:1});');assert.equal(run('current'),'end');assert.equal(order[0],'stop');
});
test('background cancels final presentation; replay generation cancels pending callback',async()=>{
 setup();run('onRoundEnd({win:false,time:1});appForeground(false);');assert.equal(run('game.capture.active'),false);assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 setup();run('onRoundEnd({win:false,time:1});disposeRound();current="title";');await pause(1150);assert.equal(run('current'),'title');assert.equal(run('pendingEndPresentation'),null);
});
test('watchdog reveals result within bounded wall time without rendered frames',async()=>{
 setup();run('onRoundEnd({win:false,time:1});');assert.equal(run('current'),null);await pause(1150);
 assert.equal(run('current'),'end');assert.equal(run('game.capture.active'),false);assert.equal(run('pendingEndPresentation'),null);
 run('disposeRound();delete audio.atmosphere;');
});
