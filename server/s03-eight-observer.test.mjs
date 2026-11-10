import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {installEightGameObserver} from '../tools/s03-eight-observer.mjs';
import {createOwnedProcesses} from '../tools/s01-rotation/owned-processes.mjs';

function page(){
 const handlers={},classList={contains:()=>false},element={classList,textContent:''};
 const net={solo:false,session:{ice:{relayReady:true},member:{peerId:'guest'}},id:'guest',closed:false,isHost:false,hostConn:{peer:'host'},gameplayVersion:7,mapVersion:'map',links:new Map(),on:(name,fn)=>{handlers[name]=fn;return()=>{};}};
 const game={started:true,roster:Array.from({length:8},(_,i)=>({id:'p'+i})),net,myId:'a1',seed:'seed',capture:{active:false},run:{roundId:'round',lifeEvents:[],revision:2},voice:{remotes:new Map(),muted:false,stream:null,status:()=>({playbackBlocked:false})},audio:{},elapsed:3};
 const window={__cnd:{game,post:{renderer:{info:{render:{frame:1}}}},renderSettings:{quality:'low',fps:30}},__s03EightTransport:{read:async()=>({pcs:[],bytes:0}),records:[]}};
 return{handlers,window,context:{window,document:{hidden:false,body:{classList},getElementById:()=>element},innerWidth:480,innerHeight:300,setInterval:()=>1,clearInterval(){},crypto,TextEncoder}};
}

// vm has no dynamic-import callback, so any import() in the observer rejects here,
// as the /src/ path does against the bundled QA build.
test('observer installs without a module import and counts starts on the given network version',async()=>{
 const p=page(),install=vm.runInNewContext('('+installEightGameObserver+')',p.context);
 await install({NETWORK_VERSION:'net-9'});
 const start={t:'start',roundId:'round',seed:'seed',gameplay:7,mapVersion:'map'};
 p.handlers.message({...start,network:'net-9'},'host');
 p.handlers.message({...start,network:'other'},'host');
 assert.equal((await p.window.__s03EightGame.read()).validStarts,1);
});

test('ownership snapshot uses the given ps timeout and keeps the shared default',()=>{
 const owned=createOwnedProcesses(process.pid,'',{timeoutMs:3000});
 assert(owned.snapshot().some(r=>r.pid===process.pid));
 assert(createOwnedProcesses(process.pid).snapshot().some(r=>r.pid===process.pid));
 assert.throws(()=>createOwnedProcesses(process.pid,'',{timeoutMs:1}).snapshot(),e=>e.code==='ETIMEDOUT');
});
