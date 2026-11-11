export const GAME_BENCHMARK_VERSION = 's04-game-render-1';

export function makeGamePlan() {
  const order = [[1,'off'],[8,'light'],[1,'retro'],[8,'off'],[1,'light'],[8,'retro']];
  return {
    version: GAME_BENCHMARK_VERSION,
    seed: 48271, viewport: {width:1000,height:700}, dpr:1,
    dt:1/60, warmupTicks:2100, measuredTicks:240, excludedTicks:30,
    maxCaseWallMs:90000, maxBatchWallMs:480000,
    cases:['low','high'].flatMap(quality => (quality==='high'?order.toReversed():order).map(([torches,analog])=>({id:`${quality}-${torches}-${analog}`,quality,torches,analog}))),
    limits:'One actual solo Game per case, fixed input route and normal AI/street. Seven extra avatars/remote beams in eight-torch cases are kinematic render fixtures outside run.players/network/authority. No win/actions injected. Controlled dev-build frame costs, not 8-network-player, physical-phone or production FPS evidence.',
  };
}

export function summarizeFrames(rows, excludedTicks = 30) {
  const selected=rows.slice(excludedTicks);
  if(!selected.length)throw Error('No measured frames after warmup exclusion');
  const metrics=['updateMs','fixtureMs','cullMs','renderSubmitMs','syncMs','totalMs','calls','triangles'];
  const summary={};
  for(const key of metrics){
    const values=selected.map(row=>row[key]);
    if(values.some(value=>!Number.isFinite(value)||value<0))throw Error(`Invalid frame metric ${key}`);
    values.sort((a,b)=>a-b);
    summary[key]={p50:values[Math.floor((values.length-1)*.5)],p95:values[Math.floor((values.length-1)*.95)]};
  }
  const gpu=selected.map(row=>row.gpuMs).filter(value=>value!==null&&value!==undefined);
  if(gpu.length){
    if(gpu.some(value=>!Number.isFinite(value)||value<0))throw Error('Invalid GPU timing');
    gpu.sort((a,b)=>a-b);
    summary.gpuMs={samples:gpu.length,p50:gpu[Math.floor((gpu.length-1)*.5)],p95:gpu[Math.floor((gpu.length-1)*.95)]};
  }
  return summary;
}

// CPU-only checks. Calling the runner without a grant must fail BEFORE Vite or
// Playwright/browser/context initialization. Previous GPU-DONE is no new grant.
export function requireGameGrant(sourceRef, grant) {
  if(!/^[a-f0-9]{40}$/.test(sourceRef??''))throw Error('Exact 40-character frozen source SHA required');
  if(grant!==sourceRef)throw Error('Wait for a new root GPU grant matching the frozen source SHA');
}

export async function boundedGameCase(task, timeoutMs) {
  if(!(timeoutMs>0))throw Error('GPU batch wall-time budget exhausted');
  let timer;
  try{return await Promise.race([task(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Game render case exceeded its granted wall-time budget')),timeoutMs);})]);}
  finally{clearTimeout(timer);}
}
