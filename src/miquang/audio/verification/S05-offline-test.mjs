import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const output=resolve(process.argv[2]??'raw/verification/miquang-s05-audio');await mkdir(output,{recursive:true});
const server=spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe']});let browser,watchdog;
const ready=new Promise((resolveReady,reject)=>{const timer=setTimeout(()=>reject(Error('HTTP fixture startup timeout')),5000);server.once('error',reject);server.once('exit',code=>{clearTimeout(timer);reject(Error(`HTTP fixture exited ${code}`));});server.stdout.on('data',chunk=>{const found=String(chunk).match(/port (\d+)/);if(found){clearTimeout(timer);resolveReady(`http://127.0.0.1:${found[1]}`);}});});
try{
 const baseURL=await ready;
 browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-software-rasterizer']});const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.goto(`${baseURL}/src/miquang/audio/verification/fixture.html`);await page.waitForFunction(()=>typeof window.runAudioFixture==='function');
 const result=await Promise.race([page.evaluate(()=>window.runAudioFixture()),new Promise((_,reject)=>{watchdog=setTimeout(()=>reject(Error('OfflineAudioContext fixture exceeded55s watchdog')),55000);})]);clearTimeout(watchdog);await writeFile(resolve(output,'S05-horror-lifecycle.wav'),Buffer.from(result.horrorWav,'base64'));await writeFile(resolve(output,'S05-approved-A-vendor-lifecycle.wav'),Buffer.from(result.vendorWav,'base64'));await writeFile(resolve(output,'S05-before-legacy.wav'),Buffer.from(result.beforeWav,'base64'));await writeFile(resolve(output,'S05-approved-A-mix.wav'),Buffer.from(result.wav,'base64'));await writeFile(resolve(output,'S05-offline-results.json'),JSON.stringify(result.summary,null,2)+'\n');console.log(JSON.stringify({...result.summary,audition:resolve(output,'S05-approved-A-mix.wav')},null,2));
}finally{clearTimeout(watchdog);try{await browser?.close();}finally{server.kill();}}
