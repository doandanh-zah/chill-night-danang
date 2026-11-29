// Validate an existing capture on CPU; never launch a browser or render again.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';
import {generateMiquangLevel} from '../../src/level.js';
import {createMiquangWorldQueries} from '../../src/miquang/city/queries.js';

const input=resolve(process.argv[2]??'../finalist-map-artifacts/baseline-455bf4c-attempt2');
const output=resolve('docs/miquang-v2/finalist-map/evidence/baseline-455bf4c');
await mkdir(output,{recursive:true});
const report=JSON.parse(await readFile(resolve(input,'report.json')));
assert.equal(report.completed,true);assert.equal(report.runtimeUnchanged,true);assert.deepEqual(report.errors,[]);
for(const key of ['browserClosed','httpClosed','lockReleased'])assert.equal(report.cleanup[key],true);
const hash=b=>createHash('sha256').update(b).digest('hex');
for(const[p,h]of Object.entries(report.sourceHashes))assert.equal(hash(await readFile(p)),h,`Current source differs: ${p}`);
const quantile=(values,q)=>{const a=[...values].sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*q)-1)];};
const level=generateMiquangLevel(48271),world=createMiquangWorldQueries(level),files={};let observations=0,shots=0;
async function preserve(name){
  assert.equal(basename(name),name,'Flat evidence filenames only');const data=await readFile(resolve(input,name));
  files[name]={bytes:data.length,sha256:hash(data)};await copyFile(resolve(input,name),resolve(output,name));
}
assert.equal(report.profiles.length,2);
const csv=['quality,station,samples,frame_p50_ms,frame_p95_ms,submit_p50_ms,submit_p95_ms,calls_p50,calls_p95,triangles_p50,triangles_p95'];
for(const profile of report.profiles){
  assert(profile.renderer.includes('Metal'));assert.equal(profile.settings.seed,48271);assert.equal(profile.stations.length,9);
  for(const s of profile.stations){
    const {station,samples}=JSON.parse(await readFile(resolve(input,s.raw)));assert.equal(station.id,s.id);assert.equal(samples.length,s.samples);
    assert(samples.length>=60);let maxDisplacement=0;
    for(let i=0;i<samples.length;i++){
      const row=samples[i];assert(Object.values(row).flat().every(Number.isFinite),'Nonfinite raw observation');
      assert(row.frameMs>0&&row.calls>0&&row.triangles>0);const p={x:row.position[0],z:row.position[2]};
      assert(world.canMove(p,p,{radius:.3}),'Camera feet clip static collision');
      assert(Math.abs(row.position[1]-level.visualHeightAt(p.x,p.z)-1.62)<1e-6);
      if(i){const previous=samples[i-1];assert(world.canMove({x:previous.position[0],z:previous.position[2]},p,{radius:.3}));assert(row.yaw>=previous.yaw);}
      maxDisplacement=Math.max(maxDisplacement,Math.hypot(p.x-station.x,p.z-station.z));
    }
    assert(maxDisplacement>3.99,'Continuous outward/back movement missing');
    assert(samples.at(-1).yaw-samples[0].yaw>6.24,'Near-full continuous turn missing');
    for(const [raw,summary]of [['frameMs','frameMs'],['submitMs','submitMs'],['calls','calls'],['triangles','triangles']])for(const [key,q]of [['p50',.5],['p95',.95]])assert.equal(quantile(samples.map(r=>r[raw]),q),s[summary][key],`${s.id} ${summary}.${key}`);
    const png=await sharp(await readFile(resolve(input,s.screenshot))).metadata();assert.equal(png.width,1280);assert.equal(png.height,720);
    observations+=samples.length;shots++;await preserve(s.raw);await preserve(s.screenshot);
    csv.push([profile.quality,s.id,s.samples,s.frameMs.p50,s.frameMs.p95,s.submitMs.p50,s.submitMs.p95,s.calls.p50,s.calls.p95,s.triangles.p50,s.triangles.p95].join(','));
  }
  const video=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration,size','-show_entries','stream=codec_name,width,height,r_frame_rate','-of','json',resolve(input,profile.video)],{encoding:'utf8'}));
  assert(+video.format.duration>67.5);assert.equal(video.streams.length,1);assert.equal(video.streams[0].width,1280);assert.equal(video.streams[0].height,720);
  profile.videoProbe=video;await preserve(profile.video);
}
await preserve('report.json');
const validation={pass:true,verifiedAt:new Date().toISOString(),source:report.source,observations,shots,videos:2,files,
  videoProbes:report.profiles.map(p=>({quality:p.quality,...p.videoProbe})),
  limits:'CPU raw-value/percentile/hash/image-decode/video-container/static-swept-collision checks. Video 25 fps cannot establish native display cadence or pop-in absence. Capture is World diagnostic, not actual Game traversal.'};
await writeFile(resolve(output,'validation.json'),JSON.stringify(validation,null,2)+'\n');
await writeFile(resolve(output,'summary.csv'),csv.join('\n')+'\n');
console.log(JSON.stringify({pass:true,observations,shots,videos:2,source:report.source}));
