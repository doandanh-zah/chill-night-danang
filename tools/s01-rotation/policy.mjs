export const PLAN = Object.freeze({
  source: 'ee47be9b77dd9d3891c4194468f2b05df3921045',
  scope: 'one-solo-high30-three-stations-240s', attempts: 1, contexts: 1,
  viewport: {width: 1000, height: 700}, quality: 'high', fps: 30, analog: 'light',
  wallMs: 240000, scenarioMs: 210000, cleanupMs: 30000, turnMs: 10000,
  stations: [
    {id: 'spawn-house-river', x: 470.9, z: 562},
    {id: 'thin-facades-canopy-3309', x: 445.9259, z: 475.0498},
    {id: 'west-bridge-approach', x: 474, z: 600},
  ],
  boundary: 'Local DEV actual Game, real rAF/AI, real UI Solo with random seed recorded, scripted Input only. No human pointer-lock, public/WAN, phone, audio or FPS acceptance.',
});

export function requireGrant(env) {
  if (env.S01_ROTATION_GPU_GRANT !== PLAN.source || env.S01_ROTATION_GPU_SCOPE !== PLAN.scope || env.S01_GPU_SLOT !== 'exclusive') throw Error('Exact source, scope and exclusive root GPU grant required');
  for (const key of ['S01_ROTATION_SOURCE_ROOT', 'S01_ROTATION_OUT']) if (!env[key]) throw Error(`${key} required`);
}

export function requestPolicy(url, method, localOrigin) {
  if (!['GET','HEAD','OPTIONS'].includes(method)) return 'block';
  const u=new URL(url);
  if(u.origin===localOrigin) return 'local-read';
  // Only index.html's exact public font stylesheet gets a deterministic local
  // fallback. Empty CSS causes no font download; no scene/runtime body is edited.
  if(method==='GET' && u.href==='https://fonts.googleapis.com/css2?family=VT323&display=swap') return 'expected-font-fallback';
  return 'block';
}

// Top-left 164x16 pixels of the 1000x700 video: 8 magic + 24 ID + 8 checksum
// bits, 4px cells with a black margin. IDs reference observer samples, not clocks.
export const MARKER = Object.freeze({x: 0, y: 0, width: 164, height: 16, cell: 4, magic: 0xa7});
export function markerBits(id) {
  if (!Number.isInteger(id) || id < 1 || id > 0xffffff) throw Error('Marker ID out of range');
  const bytes = [MARKER.magic, id >>> 16, id >>> 8 & 255, id & 255];
  bytes.push(bytes.reduce((a, b) => a ^ b));
  return bytes.flatMap(b => Array.from({length: 8}, (_, i) => b >>> (7-i) & 1));
}
export function decodeMarker(rgb) {
  if (rgb.length !== MARKER.width * MARKER.height * 3) throw Error('Wrong marker crop size');
  const bytes = [];
  for (let byte = 0; byte < 5; byte++) {
    let n = 0;
    for (let bit = 0; bit < 8; bit++) {
      const x = 2 + (byte*8+bit)*4 + 2, at = (8*MARKER.width+x)*3;
      const v = (rgb[at] + rgb[at+1] + rgb[at+2])/3;
      if (v > 70 && v < 185) return null; // compression ambiguity fails closed
      n = n*2 + (v >= 185 ? 1 : 0);
    }
    bytes.push(n);
  }
  if (bytes[0] !== MARKER.magic || bytes.reduce((a,b) => a^b) !== 0) return null;
  return bytes[1]*65536 + bytes[2]*256 + bytes[3] || null;
}

// A scalar/camera trace alone never grants visual acceptance. Decoded video IDs
// must cover the actual on-screen yaw in every segment without long holds/gaps.
export function assessMapping(samples, frames) {
  const byId = new Map(samples.map(s => [s.id,s])), segments = [];
  const invalid = frames.filter(f => !Number.isInteger(f.id) || !byId.has(f.id));
  let regression = false, previous = 0;
  for (const f of frames) if (byId.has(f.id)) { if (f.id < previous) regression = true; previous = f.id; }
  for (const station of PLAN.stations) for (const torch of [true,false]) {
    const name = `${station.id}:${torch?'on-cw':'off-ccw'}`;
    const rows = frames.filter(f => byId.get(f.id)?.segment === name).map(f => ({...f,s:byId.get(f.id)}));
    const unique = new Set(rows.map(r=>r.id));
    let span = 0, maxGapMs = 0, maxYawStep = 0, maxHoldMs = 0, holdAt = rows[0]?.pts ?? 0;
    for(let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i];
      const d=Math.atan2(Math.sin(b.s.cameraYaw-a.s.cameraYaw),Math.cos(b.s.cameraYaw-a.s.cameraYaw));
      span += d; maxGapMs=Math.max(maxGapMs,(b.pts-a.pts)*1000); maxYawStep=Math.max(maxYawStep,Math.abs(d));
      if(b.id!==a.id){maxHoldMs=Math.max(maxHoldMs,(b.pts-holdAt)*1000);holdAt=b.pts;}
    }
    if(rows.length)maxHoldMs=Math.max(maxHoldMs,(rows.at(-1).pts-holdAt)*1000);
    const signed = torch ? span : -span;
    const pass = unique.size >= 180 && signed >= 6.15 && maxGapMs <= 160 && maxYawStep <= .13 && maxHoldMs <= 200 && rows.every(r=>r.s.flash===torch && r.s.visible && r.s.started && !r.s.recovering && r.s.localTorchOn===torch && r.s.activeTorches>=0 && r.s.activeTorches<=8);
    segments.push({name,pass,frames:rows.length,uniqueIds:unique.size,yawRadians:span,maxGapMs,maxYawStep,maxHoldMs});
  }
  // Boot and cleanup have no marker. Only require valid markers between the first
  // and last marked frames; interrupted/invalid rows within that interval fail.
  const first=frames.findIndex(f=>byId.has(f.id)),last=frames.findLastIndex(f=>byId.has(f.id));
  const middleInvalid=first<0?frames.length:frames.slice(first,last+1).filter(f=>!byId.has(f.id)).length;
  return {mappingPassed:!regression && middleInvalid===0 && segments.every(s=>s.pass),segments,middleInvalid,unmarkedBootCleanup:invalid.length-middleInvalid,regression,visualAcceptance:'pending-human-frame-and-continuous-review',audioRecorded:false};
}
