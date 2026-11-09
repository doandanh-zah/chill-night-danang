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
 await page.evaluate(()=>window.ui.open({type:'inventory',title:'Túi đồ & đồng đội'}));assert.ok(await page.getByText('Đặt xuống Nước đóng chai (1)',{exact:true}).isVisible());
 await mkdir('docs/miquang-v2/s02-evidence',{recursive:true});await page.screenshot({path:`docs/miquang-v2/s02-evidence/dom-${width}x${height}.png`});
 results.push({width,height,pass:true,checks:['modal focus','invalid negative price','risk requires confirmation','90k typed offer','Escape returns controls','inventory','dialog bounds'],boundary:'DOM only; GPU/WebGL disabled; fixture game object'});await page.close();
}await writeFile('docs/miquang-v2/s02-evidence/dom-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));}finally{await browser.close();}
