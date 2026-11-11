// CPU-only decoder reuses S01's checksummed format, without rotation assertions.
// node capture-game-decode.mjs /absolute/attempt host|guest
import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MARKER, decodeMarker } from '../s01-rotation/policy.mjs';

const out = resolve(process.argv[2] ?? '.'), actor = process.argv[3];
if (!['host', 'guest'].includes(actor)) throw Error('Select host or guest');
const report = JSON.parse(await readFile(resolve(out, 'report.json'), 'utf8'));
const samples = report.traces?.find(t => t?.role === actor)?.videoSamples;
if (!samples?.length || samples.length > 6000) throw Error('Bounded actual Game videoSamples required');
const byId = new Map(samples.map(s => [s.id, s]));
const video = resolve(out, `${actor}-continuous.webm`);
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_frames',
  '-show_entries', 'frame=best_effort_timestamp_time', '-show_entries', 'stream=width,height', '-of', 'json', video],
{ maxBuffer: 8 * 1024 * 1024, timeout: 60000 }));
if (probe.streams[0].width !== 1000 || probe.streams[0].height !== 700) throw Error('Expected exact 1000x700 recording');
const pts = probe.frames.map(f => Number(f.best_effort_timestamp_time));
if (!pts.length || pts.length > 6500 || pts.some((p, i) => !Number.isFinite(p) || (i && p < pts[i - 1]))) throw Error('PTS budget/order invalid');
const size = MARKER.width * MARKER.height * 3, frames = [];
let pending = Buffer.alloc(0), stderr = '';
const decoder = spawn('ffmpeg', ['-v', 'error', '-hwaccel', 'none', '-threads', '1', '-i', video, '-map', '0:v:0',
  '-vf', `crop=${MARKER.width}:${MARKER.height}:0:0`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
{ stdio: ['ignore', 'pipe', 'pipe'] });
const exited = new Promise((done, reject) => { decoder.once('error', reject); decoder.once('close', done); });
const timer = setTimeout(() => decoder.kill('SIGKILL'), 60000);
try {
  decoder.stderr.on('data', b => { stderr = (stderr + b.toString()).slice(-2000); });
  for await (const chunk of decoder.stdout) {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= size) {
      if (frames.length >= 6500) throw Error('Decode frame cap');
      const id = decodeMarker(pending.subarray(0, size));
      frames.push({ index: frames.length, pts: pts[frames.length], id }); pending = pending.subarray(size);
    }
  }
  const code = await exited;
  if (code !== 0 || pending.length || frames.length !== pts.length) throw Error(`Decode/PTS mismatch: ${code} ${stderr}`);
} finally { clearTimeout(timer); if (decoder.exitCode === null) decoder.kill('SIGKILL'); }
const known = frames.filter(f => byId.has(f.id)), first = known[0]?.index, last = known.at(-1)?.index;
const unknownMiddle = frames.filter(f => f.index >= first && f.index <= last && !byId.has(f.id)).length;
const intervals = [];
for (const f of known) {
  const previous = intervals.at(-1);
  if (previous?.id === f.id && previous.lastIndex === f.index - 1) { previous.lastPts = f.pts; previous.lastIndex = f.index; }
  else intervals.push({ id: f.id, firstPts: f.pts, lastPts: f.pts, firstIndex: f.index, lastIndex: f.index, sample: byId.get(f.id) });
}
const regression = known.some((f, i) => i > 0 && f.id < known[i - 1].id);
const result = { method: 'Visible checksummed IDs join native video PTS to observations; no clock offset.', actor,
  knownFrames: known.length, unknownMiddle, regression, frames, intervals, visualAccepted: false, fpsAcceptance: false, audioRecorded: false };
await writeFile(resolve(out, `${actor}-video-mapping.json`), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ actor, knownFrames: known.length, unknownMiddle, regression, intervals: intervals.length, visualAccepted: false }));
if (!known.length || unknownMiddle || regression) process.exitCode = 1;
