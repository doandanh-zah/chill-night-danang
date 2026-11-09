// Real Vite macro/module discovery. No main.js, model load, audio or WebGL.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {chromium} from 'playwright';
const root=resolve(process.env.S02_TEST_ROOT||process.cwd());let server,browser;
try{
 server=await createServer({root,configFile:false,cacheDir:`/tmp/s02-provider-discovery-${process.pid}`,server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false},logLevel:'error'});await server.listen();const origin='http://127.0.0.1:'+server.httpServer.address().port;
 browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-webgl','--disable-features=Vulkan']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/__s02_provider_probe',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Module discovery only</title>'}));await page.goto(origin+'/__s02_provider_probe');
 const result=await page.evaluate(async()=>{const api=await import('/src/miquang/gameplay/providers.js'),p=await api.loadGameplayProviders();return{gaps:api.providerGaps(p),keys:Object.keys(p),exports:{economy:typeof p.economy?.reduceEconomy,ritual:typeof p.ritual?.reduceRitual,street:typeof p.street?.stepStreet,network:typeof p.network?.createHostActionGate,actors:typeof p.actors?.createMiquangActor,city:typeof p.city?.buildMiquangAnchors,cityQueries:typeof p.cityQueries?.createMiquangWorldQueries,render:typeof p.render?.createFlashlightPool,audio:typeof p.audio?.createMiquangAudio,props:typeof p.props?.createItemVisual,cityFuel:typeof p.cityFuel?.buildMiquangFuelAnchors,worldFuel:typeof p.worldFuel?.seedWorldFuelOnce,cityEconomy:typeof p.cityEconomy?.createEconomyView,catalog:typeof p.catalog?.assertValidCatalogBundle}};});
 assert.deepEqual(result.gaps,[]);for(const [name,type]of Object.entries(result.exports))assert.equal(type,'function',`Missing complete integration provider ${name}`);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({pass:true,boundary:'Actual Vite provider discovery; WebGL disabled; no game/assets/RTC/voice started',root,...result},null,2));
}finally{await browser?.close();await server?.close();}
