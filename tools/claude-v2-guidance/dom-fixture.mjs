// DOM-only guidance fixture: WebGL disabled, no Game, no city or models. Real
// index.html + style.css + GameplayUI, fed states from the real reducers.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import assert from 'node:assert/strict';
import {view,STAGES,createRound,setWallet,give} from './harness.mjs';

const root=process.cwd(),outDir=process.env.GUIDANCE_SHOTS||'/Volumes/ChillNightDev/tmp/c6-guidance-shots';
const MIME={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const html=(await readFile('index.html','utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link[^>]*href="https:[^>]*>/g,'');
const css=await readFile('src/style.css','utf8');
const server=createServer(async(req,res)=>{try{const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname));if(path==='/fixture'){res.writeHead(200,{'content-type':'text/html'});res.end(html);return;}const body=await readFile(join(root,path));res.writeHead(200,{'content-type':MIME[extname(path)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;

const longest=(()=>{const g=createRound(2);setWallet(g,'p1',90000);give(g,'p0',{bottled_water:1});return g;})();
const CASES={start:STAGES.start(),sell:longest,stove:STAGES.rich(),cooking:STAGES.cooking(),offer:STAGES.readyToOffer(),ritual:STAGES.readyForRitual()};
const states=Object.fromEntries(Object.entries(CASES).map(([name,g])=>[name,view(g)]));
const SIZES=[[1440,900,false],[844,390,true],[390,844,true]];
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-webgl','--disable-features=Vulkan']});
const results=[];
try{
 await mkdir(outDir,{recursive:true});
 for(const [width,height,touch] of SIZES){
  const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/fixture');await page.addStyleTag({content:css});await page.addStyleTag({content:'#fade,#grain,#vignette,#night-rim,#hide-overlay{display:none!important}#game{opacity:0}body{background:linear-gradient(120deg,#3b2f2a,#20303c 55%,#463a2c)!important}'});
  await page.evaluate(async()=>{
   const {setLang}=await import('/src/i18n.js');setLang('vi');
   const {GameplayUI}=await import('/src/miquang/gameplay/ui.js');
   window.game={myId:'p0',now:0,run:{players:{}},players:new Map(),input:{enabled:true,keys:new Set(),resetTouchState(){},releaseLock(){},requestLock(){}},cancelHold(){},projection:()=>window.current,request:async()=>({accepted:true}),isHost:true,finished:false};
   window.ui=new GameplayUI(window.game);
   document.querySelectorAll('.screen').forEach(e=>e.classList.remove('show'));document.getElementById('hud').classList.remove('hidden');if(matchMedia('(pointer: coarse)').matches)document.getElementById('touch').classList.remove('hidden');
   document.getElementById('nav-target').textContent='Quầy nước Bạch Đằng';document.getElementById('nav-detail').textContent='95 m';document.getElementById('nav-status').textContent='M · Bản đồ / chọn điểm';
   document.getElementById('feed').textContent='Mất một mạng chung. Đồ đang ở điểm tiền đầu tiên, cả đội cùng đi lấy trước khi quay lại bếp.';
  });
  for(const [name,state] of Object.entries(states)){
   await page.evaluate(({snapshot,objectives,now})=>{window.current=snapshot;window.game.now=now;window.ui.update(snapshot,objectives);},state);
   const boxes=await page.evaluate(()=>{const ids=['mq-team','mq-progress','inv','objective','nav-guide','feed','btn-inventory','joy'];const rect=el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom};};return{...Object.fromEntries(ids.map(id=>[id,rect(document.getElementById(id))])),touch:[...document.querySelectorAll('#touch .tbtn:not(.hidden)')].map(el=>({name:el.dataset.act,...rect(el)})),objectiveScroll:[document.getElementById('objective').scrollHeight,document.getElementById('objective').clientHeight],pageOverflow:[document.documentElement.scrollWidth,innerWidth],title:document.querySelector('#objective .mq-guide-title')?.textContent,wallet:document.getElementById('mq-wallet').textContent,lives:document.getElementById('mq-lives').textContent,titleSize:parseFloat(getComputedStyle(document.querySelector('#objective .mq-guide-title')).fontSize),detailSize:document.querySelector('#objective .mq-guide-detail')?parseFloat(getComputedStyle(document.querySelector('#objective .mq-guide-detail')).fontSize):null};});
   const clear=(a,b)=>Math.min(a.right,b.right)-Math.max(a.x,b.x)<=1||Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)<=1;
   const obj=boxes.objective;
   assert.ok(obj.x>=0&&obj.y>=0&&obj.right<=width+1&&obj.bottom<=height+1,`${width}x${height} ${name}: card outside viewport ${JSON.stringify(obj)}`);
   assert.ok(boxes.objectiveScroll[0]<=boxes.objectiveScroll[1]+1,`${width}x${height} ${name}: card clipped`);
   assert.ok(boxes.pageOverflow[0]<=boxes.pageOverflow[1],`${width}x${height} ${name}: page overflow`);
   for(const other of ['mq-team','mq-progress','inv','nav-guide','feed','btn-inventory','joy'])assert.ok(clear(obj,boxes[other]),`${width}x${height} ${name}: card overlaps ${other} ${JSON.stringify([obj,boxes[other]])}`);
   for(const button of boxes.touch)assert.ok(clear(obj,button),`${width}x${height} ${name}: card overlaps touch ${button.name}`);
   assert.match(boxes.wallet,/^Ví của bạn · /);assert.match(boxes.lives,/Mạng chung cả đội/);
   assert.ok(boxes.titleSize>=14&&(boxes.detailSize===null||boxes.detailSize>=12),`${width}x${height} ${name}: text too small`);
   await page.screenshot({path:join(outDir,`guide-${width}x${height}-${name}.png`)});
   results.push({width,height,name,title:boxes.title,cardBottom:Math.round(obj.bottom)});
  }
  // Yield: the capture presentation hides the card and the ghost-timing hint with it.
  const yielded=await page.evaluate(({snapshot,objectives,now})=>{window.game.capture={active:true};window.current=snapshot;window.ui.update(snapshot,objectives);const during=getComputedStyle(document.getElementById('objective')).visibility;const hint=getComputedStyle(document.getElementById('night-hint')).display;window.game.capture={active:false};window.ui.update(snapshot,objectives);const after=getComputedStyle(document.getElementById('objective')).visibility;
   window.game.finished=true;window.ui.close(false);const finished=getComputedStyle(document.getElementById('objective')).visibility;window.game.finished=false;return{during,hint,after,finished};},states.ritual);
  assert.deepEqual(yielded,{during:'hidden',hint:'none',after:'visible',finished:'hidden'});
  await page.evaluate(({snapshot,objectives})=>{window.game.capture={active:true};window.ui.update(snapshot,objectives);},states.ritual);
  await page.screenshot({path:join(outDir,`guide-${width}x${height}-capture-yield.png`)});
  assert.deepEqual(errors,[]);await page.close();
 }
 await writeFile('/Volumes/ChillNightDev/tmp/c6-dom-results.json',JSON.stringify(results,null,1));
 console.log(`pass ${results.length} state/viewport combinations`);
}finally{await browser.close();server.close();}
