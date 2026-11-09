// Portable committed-file audit; optional strict primary-cache proof and decoding.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const base=new URL('../audition/',import.meta.url),args=process.argv.slice(2),probe=args.includes('--probe'),paths=args.filter(a=>a!=='--probe');
assert(paths.length===0||paths.length===2,'Usage: verify-vendor.mjs [--probe] [source.mp3 primary-page.html]');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const candidate=JSON.parse(readFileSync(new URL('SOURCE.json',base),'utf8')),context=JSON.parse(readFileSync(new URL('CONTEXT-SOURCE.json',base),'utf8'));
for(const item of [candidate,context]){
 assert.equal(item.author,'SieuAmThanh');assert.equal(item.title,'Bánh Bao Đây');assert.equal(item.license,'CC0-1.0');assert.equal(item.sourceURL,'https://freesound.org/people/SieuAmThanh/sounds/642289/');
 assert.equal(hash(readFileSync(new URL(item.file,base))),item.derivedSHA256,'committed audio must match provenance');
}
assert.equal(candidate.verification.runtimeSpeechEnabled,false);assert.equal(candidate.verification.humanListening,'not performed');assert.equal(candidate.verification.candidateReproducedByteIdentical,true);assert.equal(candidate.verification.userDecision.status,'rejected');assert.equal(context.userDecision.status,'rejected');
let sourceVerified=false;
if(paths.length){assert.equal(hash(readFileSync(paths[0])),candidate.sourceSHA256);const html=readFileSync(paths[1],'utf8');assert.equal(hash(Buffer.from(html)),candidate.licensePageSHA256);assert(html.includes('http://creativecommons.org/publicdomain/zero/1.0/'));assert(html.includes('og:audio:title" content="Bánh Bao Đây"'));assert(html.includes('og:audio:artist" content="SieuAmThanh"'));assert(html.includes(candidate.authorDescribedPhrase));sourceVerified=true;}
const decoded=[];
if(probe)for(const item of [candidate,context]){
 const file=new URL(item.file,base),decode=spawnSync('ffmpeg',['-v','error','-i',fileURLToPath(file),'-f','null','-'],{encoding:'utf8'});assert.equal(decode.status,0,decode.stderr||decode.error?.message);
 const result=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',fileURLToPath(file)],{encoding:'utf8'});assert.equal(result.status,0,result.stderr||result.error?.message);const seconds=Number(result.stdout.trim());assert(Math.abs(seconds-item.edit.duration)<.1);decoded.push({file:item.file,seconds});
}
console.log(JSON.stringify({pass:true,sourceVerified,decodeRequested:probe,decoded,agentListening:'not performed',userDecision:'rejected',intelligibilityApproved:false,runtimeSpeechEnabled:false,scope:'File/provenance/decoder evidence, not confirmation of spoken words'},null,2));
