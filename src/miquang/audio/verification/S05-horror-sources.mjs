import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {APPROVED_VENDOR_SPEECH} from '../manifest.js';
const manifest=JSON.parse(readFileSync(new URL('../HORROR-SOURCES.json',import.meta.url))),hash=b=>createHash('sha256').update(b).digest('hex');
for(const asset of manifest.assets){const file=new URL(`../../../../${asset.path}`,import.meta.url),bytes=readFileSync(file);assert.equal(hash(bytes),asset.shippedSHA256,asset.id);assert.equal(bytes.length,asset.bytes);assert.equal(asset.license,'CC0-1.0');assert(asset.sourceURL.startsWith('https://'));}
assert.equal(hash(readFileSync(new URL(APPROVED_VENDOR_SPEECH.url))),APPROVED_VENDOR_SPEECH.sha256);assert.equal(APPROVED_VENDOR_SPEECH.userApproval,'A ok đấy');
console.log(JSON.stringify({pass:true,shippedAssetsPinned:manifest.assets.map(a=>a.id),vendorAUnchanged:true,newDownload:false,scope:'Shipped byte hashes and recorded permissions; no new live license fetch or human hearing in this command'},null,2));
