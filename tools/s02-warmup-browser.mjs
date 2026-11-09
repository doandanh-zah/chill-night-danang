// Local readiness-only HTTP fixture; actual main + Net + NetworkSession browser
// UI, no room allocation, TURN, microphone or public-service acceptance claim.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.DANANG_URL||'http://127.0.0.1:5205',out=process.env.S02_WARMUP_OUT||'raw/verification/S02-warmup-browser';await mkdir(out,{recursive:true});
const report={kind:'actual-browser-cold-start-UI',readinessFixture:'local HTTP; hangs or ready:false',timeoutFixture:'100ms session budget only in timeout case',relay:false,media:false,checks:{},errors:[],requests:[]};let mode='hang',aborted=0;
const service=createServer((req,res)=>{res.setHeader('Access-Control-Allow-Origin',new URL(url).origin);res.setHeader('Content-Type','application/json');report.requests.push({method:req.method,path:req.url});res.on('close',()=>{if(!res.writableEnded)aborted++;});if(req.url==='/readyz'&&req.method==='GET'){if(mode==='hang')return;res.end('{"ready":false,"relayReady":false}');return;}res.statusCode=500;res.end('{}');});await new Promise(r=>service.listen(0,'127.0.0.1',r));
const serviceURL=`http://127.0.0.1:${service.address().port}`;
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
async function page(viewport,touch=false,timeout=false){
 const c=await browser.newContext({viewport,hasTouch:touch,isMobile:touch}),p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,mode:'casual'}));});
 await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await p.route('**/src/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replaceAll('new Net()',`new Net({serviceUrl:${JSON.stringify(serviceURL)},requireRelay:false})`)});});
 if(timeout)await p.route('**/src/web-demo/network/session.js*',async r=>{const response=await r.fetch(),body=await response.text();assert(body.includes('warmupTimeoutMs = 90000'),'Need the new S03 readiness contract');await r.fulfill({response,body:body.replace('warmupTimeoutMs = 90000','warmupTimeoutMs = 100')});});
 await p.goto(url);await p.waitForSelector('#title.show',{timeout:120000});return p;
}
async function warming(p){await p.click('#btn-host');await p.waitForFunction(()=>document.getElementById('title-msg').textContent.includes('máy chủ miễn phí'));assert(await p.locator('#btn-network-cancel').isEnabled());const r=await p.locator('#title-msg').boundingBox();assert(r.y>=0&&r.y+r.height<=p.viewportSize().height+1,'Initial warmup status must be visible without manual scrolling');}
try{
 const p=await page({width:960,height:600});await warming(p);await p.screenshot({path:out+'/desktop-warming.png'});
 await p.click('#btn-lang');await p.waitForFunction(()=>document.getElementById('title-msg').textContent.includes('free server'));assert.equal(await p.locator('#btn-network-cancel').textContent(),'Cancel connection');
 await p.click('#btn-network-cancel');await p.waitForSelector('#btn-network-cancel',{state:'hidden'});assert.equal(await p.locator('#title-msg').textContent(),'');report.checks.desktopCancelAndLanguage=true;
 await p.click('#btn-lang');await p.fill('#code','ABCDE');await p.click('#btn-join');await p.waitForFunction(()=>document.getElementById('title-msg').textContent.includes('máy chủ miễn phí'));
 await p.click('#btn-howto');await p.waitForSelector('#howto.show');await p.click('#howto .back');await p.waitForSelector('#title.show');assert(await p.locator('#btn-network-cancel').isHidden());report.checks.howtoAndBackCancelJoin=true;
 await warming(p);await p.click('#btn-solo');await p.waitForFunction(()=>__cnd.game?.started,null,{timeout:120000});assert(await p.evaluate(()=>__cnd.game.net.solo));report.checks.soloStartsDuringWarmup=true;await p.context().close();
 for(const viewport of [{width:844,height:390},{width:390,height:844}]){
  const p=await page(viewport,true);await warming(p);await p.locator('#btn-network-cancel').scrollIntoViewIfNeeded();
  const r=await p.locator('#btn-network-cancel').boundingBox();assert(r.y>=0&&r.y+r.height<=viewport.height+1&&r.height>=44,'Cancel remains reachable at '+JSON.stringify(viewport));
  await p.screenshot({path:`${out}/touch-${viewport.width}x${viewport.height}-warming.png`});await p.locator('#btn-network-cancel').tap();await p.waitForSelector('#btn-network-cancel',{state:'hidden'});assert(await p.locator('#btn-solo').isEnabled());report.checks['touchCancel'+viewport.width+'x'+viewport.height]=true;await p.context().close();
 }
 mode='not-ready';const timeout=await page({width:960,height:600},false,true);await timeout.click('#btn-host');await timeout.waitForFunction(()=>document.getElementById('title-msg').textContent.includes('Máy chủ chưa khởi động kịp'));
 assert(await timeout.locator('#btn-network-cancel').isHidden());for(const id of ['btn-host','btn-join','btn-solo'])assert(await timeout.locator('#'+id).isEnabled());await timeout.screenshot({path:out+'/startup-timeout.png'});report.checks.timeoutRetryAndSolo=true;await timeout.context().close();
 assert(report.requests.length>0&&report.requests.every(r=>r.method==='GET'&&r.path==='/readyz'),'Readiness cancellation/timeout must not allocate rooms');report.abortedGets=aborted;assert(aborted>=5);assert.deepEqual(report.errors,[]);
}catch(e){report.failure=e.stack;console.error(e);}finally{await browser.close();service.closeAllConnections();await new Promise(r=>service.close(r));await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify(report,null,2));if(report.failure)process.exitCode=1;
