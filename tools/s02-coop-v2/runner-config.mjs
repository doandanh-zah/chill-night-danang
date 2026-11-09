// CPU-only launch configuration; no browser, HTTP or service creation.
import {isAbsolute,resolve} from 'node:path';
import {requireGrant} from './plan.mjs';
import {sha256,validateFixturePlan} from '../s04-render/capture-game-policy.mjs';
export const RUN_BUDGET=Object.freeze({bootMs:120000,cleanupMs:90000});
export function requireRunConfig(env){
 requireGrant({sourceRef:env.S02_COOP_SOURCE_REF,grant:env.S02_COOP_GPU_GRANT});
 for(const key of ['S02_COOP_SOURCE_ROOT','S02_COOP_OUT','S02_COOP_FIXTURE_PLAN'])if(!isAbsolute(env[key]||''))throw Error(`Absolute ${key} required`);
 if(!/^[a-f0-9]{64}$/.test(env.S02_COOP_FIXTURE_SHA256||''))throw Error('Reviewed S03 fixture SHA256 required');
 const root=resolve(env.S02_COOP_SOURCE_ROOT),out=resolve(env.S02_COOP_OUT);
 if(out===root||out.startsWith(root+'/'))throw Error('Evidence must be outside frozen source');
 return{root,out,sourceRef:env.S02_COOP_SOURCE_REF,fixturePath:env.S02_COOP_FIXTURE_PLAN,fixtureHash:env.S02_COOP_FIXTURE_SHA256};
}
export function readBrokerPlan(bytes,expectedHash){
 if(!/^[a-f0-9]{64}$/.test(expectedHash||'')||sha256(bytes)!==expectedHash)throw Error('S03 fixture plan hash mismatch');
 return validateFixturePlan(JSON.parse(bytes));
}
export function frontendOptions({root,out,network}){
 return{root,configFile:false,envFile:false,cacheDir:resolve(out,'vite-cache'),logLevel:'error',
  define:{'import.meta.env.VITE_NETWORK_URL':JSON.stringify(network.serviceUrl),'import.meta.env.VITE_NETWORK_MODE':JSON.stringify('managed'),'import.meta.env.VITE_FORCE_RELAY':JSON.stringify('false')},
  server:{host:'127.0.0.1',port:network.port,strictPort:true,hmr:false}};
}
