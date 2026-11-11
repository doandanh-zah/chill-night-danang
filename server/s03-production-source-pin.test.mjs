import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const tool=new URL('../tools/s03-production-preview.mjs',import.meta.url);
const keys=['S03_PREVIEW_SOURCE_SHA','S03_PREVIEW_ENTRY_PATH','S03_PREVIEW_ENTRY_SHA256'];
function run(args=['--prepare'],overrides={}){
 const env={...process.env};for(const key of [...keys,'S03_GPU_RELEASED'])delete env[key];
 return spawnSync(process.execPath,[tool.pathname,...args],{env:{...env,...overrides},encoding:'utf8',timeout:5000});
}
test('prepare pins source588 and root-reviewed entry without browser or HTTP; budgets stay unchanged',()=>{
 const r=run();assert.equal(r.status,0,r.stderr);const p=JSON.parse(r.stdout);
 assert.equal(p.declaredDeployedSource,'588b78cc08a78957963b4d8145e6898cd7dbc1b1');
 assert.deepEqual(p.expectedEntry,{path:'/assets/index-DzknV6DQ.js',sha256:'7e5255fddb639168f326275ed865b43070262c6cd1901dc37947afa1561c9d8c',bytes:466361});
 assert.equal(p.liveRun,false);assert.equal(p.limits.wallMs,120000);assert.equal(p.limits.candidateBytes,24*1024*1024);assert.equal(p.limits.httpBytes,64*1024*1024);
});
test('source overrides require the complete validated same-origin entry/hash triplet',()=>{
 for(const values of [{S03_PREVIEW_SOURCE_SHA:'588b78cc08a78957963b4d8145e6898cd7dbc1b1'},
  {S03_PREVIEW_SOURCE_SHA:'bad',S03_PREVIEW_ENTRY_PATH:'./assets/index.js',S03_PREVIEW_ENTRY_SHA256:'a'.repeat(64)},
  {S03_PREVIEW_SOURCE_SHA:'a'.repeat(40),S03_PREVIEW_ENTRY_PATH:'https://other.example/assets/index.js',S03_PREVIEW_ENTRY_SHA256:'a'.repeat(64)},
  {S03_PREVIEW_SOURCE_SHA:'a'.repeat(40),S03_PREVIEW_ENTRY_PATH:'./assets/index.js?token=private',S03_PREVIEW_ENTRY_SHA256:'a'.repeat(64)}]){
  const r=run(['--prepare'],values);assert.notEqual(r.status,0);assert.equal(r.stdout,'');
 }
 const valid=run(['--prepare'],{S03_PREVIEW_SOURCE_SHA:'a'.repeat(40),S03_PREVIEW_ENTRY_PATH:'./assets/index-future.js',S03_PREVIEW_ENTRY_SHA256:'b'.repeat(64)});
 assert.equal(valid.status,0,valid.stderr);assert.equal(JSON.parse(valid.stdout).expectedEntry.bytes,null);
});
test('a live run still refuses before importing Playwright without a fresh GPU release',()=>{
 const r=run([]);assert.notEqual(r.status,0);assert.match(r.stderr,/root-gpu-release-required/);assert.equal(r.stdout,'');
});
