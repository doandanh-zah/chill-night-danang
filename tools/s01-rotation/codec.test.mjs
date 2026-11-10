// CPU codec integration: real VP8/YUV420 compression and ffprobe/ffmpeg PTS join.
// Synthetic marker pixels only; this is not a browser or game-visual test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {MARKER,markerBits} from './policy.mjs';
test('CPU VP8 marker decode preserves IDs, repetitions and actual timestamps',async()=>{
  const out=await mkdtemp('/Volumes/ChillNightDev/tmp/s01-rotation-codec-');
  const ids=[1,2,2,2,16,255,256,65536,0xffffff],pixels=[];
  for(const id of ids){const rgb=Buffer.alloc(1000*700*3,32);markerBits(id).forEach((b,i)=>{for(let y=2;y<14;y++)for(let x=2+i*4;x<6+i*4;x++){const at=(y*1000+x)*3;rgb[at]=rgb[at+1]=rgb[at+2]=b?255:0;}});pixels.push(rgb);}
  execFileSync('ffmpeg',['-v','error','-threads','1','-f','rawvideo','-pix_fmt','rgb24','-s','1000x700','-r','25','-i','pipe:0','-c:v','libvpx','-b:v','1M','-deadline','realtime','-cpu-used','8','-pix_fmt','yuv420p',resolve(out,'solo-continuous.webm')],{input:Buffer.concat(pixels),timeout:30000});
  await writeFile(resolve(out,'trace.json'),JSON.stringify({samples:[...new Set(ids)].map(id=>({id}))}));
  // Structural rotation assessment must fail for this short synthetic fixture,
  // but the decoder must still retain the exact pixel-derived IDs and PTS.
  try{execFileSync(process.execPath,[new URL('./decode.mjs',import.meta.url).pathname,out],{timeout:30000,stdio:'pipe'});}catch(e){assert.equal(e.status,1,e.stderr?.toString());}
  const result=JSON.parse(await readFile(resolve(out,'video-mapping.json'),'utf8'));
  assert.deepEqual(result.frames.map(f=>f.id),ids);
  assert.deepEqual(result.frames.map(f=>f.pts),ids.map((_,i)=>i*.04));
  assert.equal(result.mappingPassed,false);assert.equal(MARKER.width,164);
});
