// Two full game contexts against local S03 signaling. Deliberate local-only
// fixture: requireRelay:false + empty ICE servers. No TURN/internet/mic claims.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
const count=Math.max(2,Math.min(8,Number(process.env.S02_PLAYERS)||2));
const fixture=process.env.S02_FIXTURE==='true';
const serviceURL=process.env.S02_SERVICE_URL||'http://127.0.0.1:8789';
const modes=(process.env.S02_MODES||'casual,horror').split(',');
const report={kind:count+'-context-local-PeerJS-'+(fixture?'authority-position-fixture':'controller-full-game'),snapshotClock:'wall-clock throttle at 15Hz while host simulation is accelerated',relay:false,media:false,ai:'active',clock:'host scripted dt .05, client renders real time',runs:[],errors:[]};await mkdir('docs/web-demo/s02-evidence',{recursive:true});
async function page(mode,name){
 const c=await browser.newContext({viewport:{width:800,height:520}}),p=await c.newPage();
 p.on('pageerror',e=>report.errors.push(name+': '+e.message));
 await p.addInitScript(({mode,fixture})=>{if(fixture){const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),150);}
 localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,mode}));const PC=window.RTCPeerConnection;window.RTCPeerConnection=class extends PC{constructor(config,...rest){super({...config,iceServers:[]},...rest);}};},{mode,fixture});
 await p.route('**/src/main.js*',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:((await r.text())+(fixture?'\n':'')).replace('const scene = new THREE.Scene();',fixture?'renderer.render=()=>{};renderer.compile=()=>{};\nconst scene = new THREE.Scene();':'const scene = new THREE.Scene();').replaceAll('randomSeed()','48271').replaceAll('new Net()',`new Net({serviceUrl:${JSON.stringify(serviceURL)},requireRelay:false})`)});});
 await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await p.goto((process.env.DANANG_URL||'http://127.0.0.1:5202'));await p.waitForSelector('#title.show',{timeout:120000});await p.fill('#name',name);console.log(name,'title ready');return p;
}
try{for(const mode of modes){
 const host=await page(mode,'Host'),clients=[];for(let i=1;i<count;i++)clients.push(await page(mode,'Guest'+i));const client=clients[0];
 await host.click('#btn-host');await host.waitForSelector('#lobby.show',{timeout:30000});const code=await host.locator('#lobby-code').textContent();
 for(const guest of clients){await guest.fill('#code',code);await guest.click('#btn-join');await guest.waitForSelector('#lobby.show',{timeout:30000});}await host.waitForFunction(n=>document.querySelectorAll('#lobby-players li').length===n,count,{timeout:30000});
 await host.locator('#btn-start').evaluate(b=>b.click());await Promise.all([host,...clients].map(p=>p.waitForFunction(()=>__cnd?.game?.started,null,{timeout:120000})));
 console.log('All',count,'games started');
 if(fixture)for(const guest of clients)await guest.evaluate(()=>{__cnd.game.renderer.render=()=>{};});
 const initial=await Promise.all([host,...clients].map(p=>p.evaluate(()=>{const q=__cnd.game.quest;return{mode:q.mode,soul:q.vongId,clues:q.clues,patrols:q.patrols,river:q.river};})));for(const state of initial)assert.deepEqual(state,initial[0]);
 await host.evaluate(async()=>{const {NightDriver}=await import('/tools/s02-driver.js');const g=__cnd.game,broadcast=g.net.broadcast.bind(g.net);let last=0;g.net.broadcast=m=>{if(m.t==='snap'){const now=performance.now();if(now-last<66)return;last=now;}broadcast(m);};window.driver=new NightDriver(g);});
 let result;
 if(fixture){
   const setup=await host.evaluate(async()=>{const {partyToCall}=await import('/tools/s02-party-driver.js');return partyToCall(driver);});
   await Promise.all(clients.map(p=>p.waitForFunction(()=>__cnd.game?.quest.stage==='call',null,{timeout:30000})));
   const seq=await host.evaluate(()=>__cnd.game.quest.seq);
   await client.evaluate(()=>__cnd.game.request({k:'name',pick:0}));await new Promise(r=>setTimeout(r,200));assert.equal(await host.evaluate(()=>__cnd.game.quest.seq),seq,'Guest cannot name without lantern');
   await client.evaluate(()=>{__cnd.game.quest.stage='dark';__cnd.game.quest.seq=-1;});await host.evaluate(()=>__cnd.game.net.broadcast(__cnd.game.makeSnap(true)));
   await client.waitForFunction(()=>__cnd.game.quest.stage==='call'&&__cnd.game.quest.seq>=0,null,{timeout:10000});
   result=await host.evaluate(async()=>{const {partyEnd}=await import('/tools/s02-party-driver.js');return partyEnd(driver);});result.unauthorizedRejected=true;result.snapshotRepair=true;result.guestRendering='TEST ONLY: renderer.render/compile bypassed on all eight contexts; full Game/World/physics/AI/network/DOM still constructed and updated';
 }else result=await host.evaluate(async()=>driver.round());
 console.log('host full route',mode,result.stage,result.aiMeters);console.log('guest state',await client.evaluate(()=>({stage:__cnd.game?.quest.stage,diag:__cnd.game?.net.counters})));await Promise.all(clients.map(p=>p.waitForSelector('#end.show',{timeout:30000})));
 const final=await Promise.all([host,...clients].map(p=>p.evaluate(()=>({stage:__cnd.game.quest.stage,finished:__cnd.game.finished,seq:__cnd.game.quest.seq,players:[...__cnd.game.players.values()].map(p=>({alive:p.alive,escaped:p.escaped})),book:JSON.parse(localStorage.getItem('cnd.namebook')||'[]'),errors:document.querySelector('#end-title').textContent}))));
 assert.equal(final[1].stage,'dawn');assert(final.every(x=>x.finished));assert(final.every(x=>x.players.every(p=>p.alive)));for(const state of final)assert.deepEqual(state.book,final[0].book);
 report.runs.push({mode,initial:initial[0],result,final});await client.screenshot({path:`docs/web-demo/s02-evidence/coop-${mode}-guest-end.png`});
 await host.click('#btn-again');await Promise.all([host,...clients].map(p=>p.waitForSelector('#lobby.show',{timeout:30000})));report.runs.at(-1).coOpReplayLobby=true;await host.context().close();for(const guest of clients)await guest.context().close();
}assert.deepEqual(report.errors,[]);}catch(e){report.failure=e.stack;console.error(e);for(const c of browser.contexts())for(const p of c.pages())console.log(await p.evaluate(()=>({title:document.querySelector('#title-msg').textContent,lobby:document.querySelector('#lobby-msg').textContent,stage:window.__cnd?.game?.quest.stage})).catch(()=>null));}finally{await writeFile('docs/web-demo/s02-evidence/'+(count===2?'coop':'party')+'.json',JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify(report,null,2));if(report.failure)process.exitCode=1;
