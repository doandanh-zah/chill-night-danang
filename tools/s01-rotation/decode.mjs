// CPU only: map each *decoded* video PTS to a visible, checksummed sample ID.
// No FPS-based perf/game-clock offset or frame interpolation is used.
import {spawn,execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {MARKER,decodeMarker,assessMapping} from './policy.mjs';
const out=resolve(process.argv[2]??'.'),video=resolve(out,'solo-continuous.webm');
const trace=JSON.parse(await readFile(resolve(out,'trace.json'),'utf8'));
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time','-show_entries','stream=width,height','-of','json',video],{maxBuffer:8*1024*1024,timeout:60000}));
if(probe.streams[0].width!==1000||probe.streams[0].height!==700)throw Error('Timecode requires exact recorded 1000x700 pixels');
const pts=probe.frames.map(f=>Number(f.best_effort_timestamp_time));
if(pts.length>6500||!pts.length||pts.some((p,i)=>!Number.isFinite(p)||(i&&p<pts[i-1])))throw Error('Video frame/timestamp budget invalid');
const size=MARKER.width*MARKER.height*3,frames=[];let pending=Buffer.alloc(0),stderr='';
const decoder=spawn('ffmpeg',['-v','error','-hwaccel','none','-threads','1','-i',video,'-map','0:v:0','-vf',`crop=${MARKER.width}:${MARKER.height}:${MARKER.x}:${MARKER.y}`,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{stdio:['ignore','pipe','pipe']});
const exited=new Promise((done,reject)=>{decoder.once('error',reject);decoder.once('close',done);});
const timeout=setTimeout(()=>decoder.kill('SIGKILL'),60000);
try {
  decoder.stderr.on('data',b=>stderr=(stderr+b.toString()).slice(-2000));
  for await(const chunk of decoder.stdout){pending=Buffer.concat([pending,chunk]);while(pending.length>=size){if(frames.length>=6500){decoder.kill('SIGKILL');throw Error('Decode frame cap');}frames.push({index:frames.length,pts:pts[frames.length],id:decodeMarker(pending.subarray(0,size))});pending=pending.subarray(size);}}
  const code=await exited;if(code!==0||pending.length||frames.length!==pts.length)throw Error(`Decode/PTS mismatch: ${code} ${frames.length}/${pts.length} ${stderr}`);
}finally{clearTimeout(timeout);}
const assessment=assessMapping(trace.samples,frames);
await writeFile(resolve(out,'video-mapping.json'),JSON.stringify({method:'Visible 40-bit marker decoded from CPU video pixels; sample ID joins native PTS to observed camera pose. No inferred clock offset.',...assessment,frames},null,2)+'\n');
console.log(JSON.stringify(assessment,null,2));process.exitCode=assessment.mappingPassed?0:1;
