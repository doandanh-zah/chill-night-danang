// Run Claude's independent C1 behaviour cases against this committed checkout.
// These use fixture anchors, not a browser playthrough or chase timing.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const sourceRoot=fileURLToPath(new URL('../',import.meta.url));
process.env.QA_ROOT??=sourceRoot;
process.env.QA_C1_ROOT??=sourceRoot;
const {suite}=await import('./miquang-claude-qa-c1.mjs');
const results=await suite.run();
assert.equal(results.length,12,'Expected all twelve independent behaviour cases');
for(const result of results)assert.equal(result.status,'PASS',`${result.id}: ${result.detail??result.title}`);
console.log(JSON.stringify({pass:true,cases:results.length,sourceRoot:process.env.QA_ROOT,catalogRoot:process.env.QA_C1_ROOT,boundary:'C1 data through actual S07/S08 using labelled CPU fixture anchors; no browser, travel, AI or microphone proof'}));
