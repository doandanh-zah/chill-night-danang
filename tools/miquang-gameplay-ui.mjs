// DOM-only integration test: WebGL disabled, no city/model render or FPS claim.
import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.S02_UI_URL||'http://127.0.0.1:5102';
const html=(await readFile('index.html','utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link[^>]*href="https:[^>]*>/g,'');
const css=await readFile('src/style.css','utf8');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-webgl','--disable-features=Vulkan']});
const results=[];
try{for(const [width,height] of [[1280,800],[390,844],[844,390]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
 page.setDefaultTimeout(10000);await page.route('**/s02-dom-fixture',route=>route.fulfill({contentType:'text/html',body:html}));await page.goto(base+'/s02-dom-fixture');await page.addStyleTag({content:css});
 await page.evaluate(async()=>{
  const {setLang}=await import('/src/i18n.js');setLang('vi');
  const {GameplayUI}=await import('/src/miquang/gameplay/ui.js');
  const snapshot={phase:'explore',elapsed:31,teamLives:3,players:{p0:{id:'p0',connected:true},p1:{id:'p1',connected:true}},economy:{revision:1,wallets:{p0:5000,p1:0},inventories:{p0:{bottled_water:1}},tourists:{t0:{offer:null}},shops:{s0:{stock:{bottled_water:2}}},items:{bottled_water:{price:5000}},limits:{price:1000000,riskyAbove:60000}},ritual:{altar:{items:[]}}};
  window.sent=[];window.inputResets=0;window.game={myId:'p0',run:{players:{}},players:new Map([['p1',{name:'Teammate'}]]),input:{enabled:true,keys:new Set(),resetTouchState(){window.inputResets++;},releaseLock(){},requestLock(){}},cancelHold(){},projection:()=>snapshot,request:async a=>{window.sent.push(a);return{accepted:true};},isHost:true,finished:false};
  window.ui=new GameplayUI(window.game);window.ui.open({type:'tourist',id:'t0',title:'Chào bán nước'});
 });
 const dialog=page.locator('#mq-dialog');await dialog.waitFor({state:'visible'});
 assert.equal(await page.locator('input[name=price]').evaluate(el=>el===document.activeElement),true);
 await page.locator('input[name=price]').fill('-100');await page.getByRole('button',{name:'Chào giá',exact:true}).click();assert.equal(await page.evaluate(()=>window.sent.length),0);assert.match(await page.locator('#mq-error').textContent(),/Nhập giá/);
 await page.locator('input[name=price]').fill('90000');await page.getByRole('button',{name:'Chào giá',exact:true}).click();assert.equal(await page.evaluate(()=>window.sent.length),0);await page.locator('input[name=risk]').check();
 const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify(box));
 const focused=await page.locator('input[name=risk]').boundingBox();assert.ok(focused.x>=0&&focused.x+focused.width<=width);
 await page.getByRole('button',{name:'Chào giá',exact:true}).click();assert.equal(await page.evaluate(()=>window.sent[0]?.confirmRisk),true);assert.equal(await page.evaluate(()=>window.sent[0]?.price),90000);
 await page.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.equal(await page.evaluate(()=>window.game.input.enabled),true);
 await page.evaluate(()=>{
  const snap=window.game.projection();Object.assign(snap.economy.inventories.p0,{rice_noodles:1,pork:1,shrimp:1,seasoning:1,herbs:1});
  window.ui.update(snap,{kitchen:{complete:false,stage:'setup',steps:[{label:'Thêm nước, tôm thịt và nêm nước dùng'}]},altar:{complete:false},final:{ready:false}});
  document.querySelectorAll('.screen').forEach(e=>e.classList.remove('show'));document.getElementById('hud').classList.remove('hidden');
  document.getElementById('feed').textContent='One shared life lost. Holdings are at the first cash point. Collect them together before returning to the kitchen.';
  document.getElementById('nav-target').textContent='Quầy nước Bạch Đằng';document.getElementById('nav-detail').textContent='95 m';document.getElementById('nav-status').textContent='M · Bản đồ / chọn điểm';
 });
 const hud=await page.evaluate(()=>{const ids=['mq-team','mq-progress','inv','objective','night-hint','nav-guide','feed'];return Object.fromEntries(ids.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return[id,{x:r.x,y:r.y,right:r.right,bottom:r.bottom}];}));});
 for(const [a,b] of [['mq-team','inv'],['mq-team','mq-progress'],['mq-progress','objective'],['objective','night-hint'],['objective','nav-guide'],['night-hint','nav-guide'],['night-hint','feed'],['objective','feed'],['inv','feed'],['mq-team','feed'],['mq-progress','feed'],['nav-guide','feed']]){const x=hud[a],y=hud[b];assert.ok(Math.min(x.right,y.right)-Math.max(x.x,y.x)<=1||Math.min(x.bottom,y.bottom)-Math.max(x.y,y.y)<=1,`${width}x${height}: ${a} overlaps ${b}`);}
 const feed=await page.locator('#feed').boundingBox();assert(feed.x>=0&&feed.y>=0&&feed.x+feed.width<=width+1&&feed.y+feed.height<=height+1,`${width}x${height}: notice outside viewport`);
 assert(await page.locator('#feed').evaluate(el=>el.scrollHeight<=el.clientHeight+1),`${width}x${height}: populated notice clipped`);
 await page.screenshot({path:`docs/miquang-v2/s02-evidence/dom-hud-${width}x${height}.png`});
 await page.evaluate(()=>window.ui.open({type:'inventory',title:'Túi đồ & đồng đội'}));assert.ok(await page.getByText('Đặt xuống Nước đóng chai (1)',{exact:true}).isVisible());
 await mkdir('docs/miquang-v2/s02-evidence',{recursive:true});await page.screenshot({path:`docs/miquang-v2/s02-evidence/dom-${width}x${height}.png`});
 const live=await page.evaluate(async()=>{
  const s=game.projection(),base={kitchen:{complete:false,stage:'setup',steps:[]},altar:{complete:false},final:{ready:false}};
  ui.open({type:'tourist',id:'t0',title:'Chào bán nước'});const price=document.querySelector('input[name=price]');price.value='90000';price.dispatchEvent(new Event('input'));document.querySelector('input[name=risk]').checked=true;price.focus();const quoted=ui.quoteRevision;s.economy.wallets.p1=5000;s.economy.revision++;ui.update(s,base);
  const unrelatedKeptNode=document.querySelector('input[name=price]')===price;const unrelatedKeepsQuote=ui.quoteRevision===quoted;await ui.send({kind:'offer_water',touristId:'t0',price:90000,confirmRisk:true});const sentOriginalQuote=window.sent.at(-1).expectedRevision===quoted;document.querySelector('input[name=risk]').checked=true;s.economy.inventories.p0.bottled_water=2;s.economy.revision++;ui.update(s,base);const next=document.querySelector('input[name=price]');const focusedDraftSurvives=next.value==='90000'&&document.activeElement===next;const changedHoldingsCancelRisk=!document.querySelector('input[name=risk]').checked;
  ui.open({type:'shop',id:'s0',title:'Quầy nước'});s.economy.shops.s0.stock.bottled_water=0;ui.update(s,base);const emptyDisabled=document.querySelector('#mq-form button').disabled;s.economy.shops.s0.stock.bottled_water=2;ui.update(s,base);const restockEnabled=!document.querySelector('#mq-form button').disabled;
  game.now=0;game.modules={ritual:{getObjectives:r=>r.objectives}};s.ritual.kitchen={stage:'cooking',readyAt:1000};s.ritual.objectives={...base,kitchen:{stage:'cooking',steps:[{kind:'wait',readyAt:1000,label:'Đang nấu'}]}};
  ui.open({type:'kitchen',id:'k0',title:'Bếp'});const wait=document.querySelector('[data-wait-until]'),before=wait.textContent;game.now=1000;ui.update(s,s.ritual.objectives);const countdownChanged=wait.textContent!==before&&wait.textContent.includes('0s');
  s.ritual.kitchen.stage='ready';s.ritual.kitchen.readyAt=null;delete s.economy.inventories.p0.herbs;s.economy.inventories.p0.bowl_set=1;s.ritual.objectives.kitchen={stage:'ready',steps:[{kind:'serve',itemId:'bowl_set',label:'Múc mì vào tô'}]};ui.update(s,s.ritual.objectives);const readyActionVisible=document.querySelector('#mq-form button').textContent.includes('Múc mì')&&!document.querySelector('#mq-form button').disabled;
  s.economy.tourists.t0.offer={id:'offer0',actorId:'p0',counterPrice:12000,expiresAt:1500};ui.open({type:'tourist',id:'t0',title:'Khách'});const hadCounter=document.querySelector('#mq-form button').textContent==='Đồng ý';s.economy.tourists.t0.offer=null;ui.update(s,base);const expiredCounterRemoved=!!document.querySelector('input[name=price]');
  const draft=document.querySelector('input[name=price]');draft.value='20000';draft.focus();delete s.economy.inventories.p0.bottled_water;ui.update(s,base);
  const missingWaterExplained=document.querySelector('[data-mq-trade-availability]')?.textContent.includes('hết nước'),sellBlockedWithoutWater=document.querySelector('#mq-form button').disabled;
  const sends=sent.length;document.querySelector('#mq-form button').click();const disabledSaleSendsNothing=sent.length===sends;
  ui.feedback({accepted:false,reason:'stale_revision'});const failedFeedbackKeepsSaleBlocked=document.querySelector('#mq-form button').disabled;
  s.economy.inventories.p0.bottled_water=1;ui.update(s,base);const recoveredWaterEnablesSale=!document.querySelector('#mq-form button').disabled&&!document.querySelector('[data-mq-trade-availability]')&&document.querySelector('input[name=price]').value==='20000';
  s.economy.tourists.t0.offer={id:'offer1',actorId:'p0',counterPrice:12000,expiresAt:2000};delete s.economy.inventories.p0.bottled_water;ui.update(s,base);const counterButtons=[...document.querySelectorAll('#mq-form button')],counterAcceptBlocked=counterButtons[0].disabled&&!counterButtons[1].disabled;
  s.economy.tourists.t0.offer=null;s.economy.inventories.p0.bottled_water=1;ui.update(s,base);
  const first=document.querySelector('#mq-form').firstChild;for(let i=0;i<15;i++)ui.update(s,base);const noRepeatedFormRebuild=document.querySelector('#mq-form').firstChild===first;ui.close();ui.dispose();const sentinel=document.createElement('button');sentinel.disabled=true;document.querySelector('#mq-form').replaceChildren(sentinel);ui.feedback({accepted:false,reason:'closed'});const disposedFeedbackDoesNotTouchNextUI=sentinel.disabled;
  return{missingWaterExplained,sellBlockedWithoutWater,disabledSaleSendsNothing,failedFeedbackKeepsSaleBlocked,recoveredWaterEnablesSale,counterAcceptBlocked,disposedFeedbackDoesNotTouchNextUI,unrelatedKeptNode,unrelatedKeepsQuote,sentOriginalQuote,changedHoldingsCancelRisk,focusedDraftSurvives,emptyDisabled,restockEnabled,countdownChanged,readyActionVisible,hadCounter,expiredCounterRemoved,noRepeatedFormRebuild};
 });
 for(const [check,pass] of Object.entries(live))assert.equal(pass,true,`${width}x${height}: ${check}`);
 results.push({width,height,pass:true,checks:['modal focus','invalid negative price','risk requires confirmation','90k typed offer','Escape returns controls','inventory','dialog bounds','HUD panel separation with six items and populated multiline recovery notice','live cooking/stock/counter updates','focused draft preserved','no 15Hz form rebuild','missing-water explanation/disabled sale and counter accept','recovered water restores typed offer'],boundary:'DOM only; GPU/WebGL disabled; fixture game object'});await page.close();
}await writeFile('docs/miquang-v2/s02-evidence/dom-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));}finally{await browser.close();}
