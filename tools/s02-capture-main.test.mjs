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
 post.render=()=>captureOrder.push('post');audio.atmosphere={stop(options={}){captureOrder.push(options.preserveCapture?'stop-preserve':'stop');}};
 audio.stopAmbience=()=>{throw Error('Unconditional stop would truncate capture');};
 audio.event=()=>{throw Error('Round-end must not fabricate a new life event');};`);
 order.length=0;
};
test('final local face runs after frozen post without simulation; tail preserved and result deferred',()=>{
 setup();run('onRoundEnd({win:false,localFinalCapture:true,time:55});');assert.equal(run('current'),null);assert.equal(run('input.enabled'),false);
 assert.equal(order[0],'stop-preserve');run('step(true);step(true);');
 assert.deepEqual(order.slice(1),['post','capture','post','capture']);assert.equal(run('game.updates'),0);
 run('game.capture.active=false;step(true);');assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 assert.match(element('end-title').textContent,/Hết mạng/);
});
test('remote loss and win show immediately, with no synthetic post-stop failure',()=>{
 setup();run('onRoundEnd({win:false,localFinalCapture:false,time:1});');assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 setup();run('onRoundEnd({win:true,time:1});');assert.equal(run('current'),'end');assert.equal(order[0],'stop');
});
test('background cancels final presentation; replay generation cancels pending callback',async()=>{
 setup();run('onRoundEnd({win:false,localFinalCapture:true,time:1});appForeground(false);');assert.equal(run('game.capture.active'),false);assert.equal(run('current'),'end');assert.equal(run('pendingEndPresentation'),null);
 setup();run('onRoundEnd({win:false,localFinalCapture:true,time:1});disposeRound();current="title";');await pause(1150);assert.equal(run('current'),'title');assert.equal(run('pendingEndPresentation'),null);
});
test('watchdog reveals result within bounded wall time without rendered frames',async()=>{
 setup();run('onRoundEnd({win:false,localFinalCapture:true,time:1});');assert.equal(run('current'),null);await pause(1150);
 assert.equal(run('current'),'end');assert.equal(run('game.capture.active'),false);assert.equal(run('pendingEndPresentation'),null);
 run('disposeRound();delete audio.atmosphere;');
});

test('capture preparation gates readiness and obsolete loading cannot compile a replacement round',async()=>{
 run(`delete audio.atmosphere;disposeRound();net=new Net();net.id='guest';net.isHost=false;roster=[{id:'guest'}];assets={actors:{},props:{},tex:{}};
 window.compiles=0;renderer.compileAsync=async()=>{window.compiles++;};
 Game.prototype.preparePresentation=function(){return new Promise(resolve=>window.finishCapturePrepare=resolve);};`);
 const loading=run("startRound(5,'capture-prepare-round');");await pause(50);
 assert.equal(run('localReady'),false);assert.equal(run('window.compiles'),0);
 run("disposeRound();current='title';window.finishCapturePrepare(true);");await loading;
 assert.equal(run('window.compiles'),0);assert.equal(run('game'),null);assert.equal(run('current'),'title');
});

test('healthy guest rotation preserves presentation; only closed-link gaps prime, stale sessions do not',()=>{
 run(`disposeRound();current='title';game={resets:0,foreground:null,resetLifePresentationBaseline(){this.resets++;},setPresentationForeground(active){this.foreground=active;},destroy(){}};net=new Net();net.isHost=false;net.hostConn={open:true};wireNetworkStatus();`);
 const session=run('net');session.fire('status',{phase:'reconnecting-signaling'});assert.equal(run('game.resets'),0);
 session.fire('status',{phase:'reconnecting-data'});session.fire('status',{phase:'joined',resumed:true});assert.equal(run('game.resets'),0);
 run('net.hostConn.open=false;');session.fire('transport',{reason:'data-channel-closed'});session.fire('status',{phase:'reconnecting-data'});assert.equal(run('game.resets'),1);
 run('net.hostConn={open:true};');session.fire('status',{phase:'joined',resumed:true});assert.equal(run('game.resets'),2);
 run('net=new Net();net.isHost=false;wireNetworkStatus();');session.fire('status',{phase:'joined',resumed:true});assert.equal(run('game.resets'),2);
 run('appForeground(false);');assert.equal(run('game.foreground'),false);run('appForeground(true);');assert.equal(run('game.foreground'),true);
 run('disposeRound();');
});
