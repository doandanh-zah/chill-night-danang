const nonnegative = (value, name) => {
  if (!Number.isFinite(value) || value < 0) throw Error(`Nonfinite/negative benchmark metric: ${name}`);
};
function finiteNumbers(value, path) {
  if (typeof value==='number' && !Number.isFinite(value)) throw Error(`Nonfinite benchmark number: ${path}`);
  if (value && typeof value==='object') for (const [key,child] of Object.entries(value)) finiteNumbers(child,`${path}.${key}`);
}

export function createStreetMotionTracker() {
  let previous = new Map(), distance = 0, samples = 0;
  const ids = new Set();
  return {
    sample(snapshot) {
      if (snapshot?.active !== true || !Array.isArray(snapshot.tourists) || !Array.isArray(snapshot.convoy?.riders)) throw Error('Active canonical street snapshot required');
      nonnegative(snapshot.now, 'street.now');
      const current = new Map();
      const actors = [['vendor', snapshot.vendor], ...snapshot.tourists.map(a => ['tourist', a]), ...snapshot.convoy.riders.filter(a => a?.active === true).map(a => ['convoy', a])];
      // Validate every pose before changing any totals. Never silently omit an
      // unidentified raw route-progress record or serialize NaN as null.
      for (const [kind, actor] of actors) {
        if (typeof actor?.id !== 'string' || !actor.id) throw Error(`Unidentified street pose: ${kind}`);
        const key = `${kind}:${actor.id}`;
        if (!Number.isFinite(actor.x) || !Number.isFinite(actor.z)) throw Error(`Street pose lacks finite x/z: ${key}; use streetSnapshot, not raw reducer state`);
        if (current.has(key)) throw Error(`Duplicate street pose: ${key}`);
        current.set(key, [actor.x, actor.z]);
      }
      let delta = 0;
      for (const [key, pose] of current) {
        const before = previous.get(key);
        if (before) delta += Math.hypot(pose[0] - before[0], pose[1] - before[1]);
      }
      nonnegative(delta, 'street.motionDelta');
      const nextDistance = distance + delta;
      nonnegative(nextDistance, 'street.motionTotal');
      for (const key of current.keys()) ids.add(key);
      previous = current; distance = nextDistance; samples++;
      return distance;
    },
    snapshot() { return {distance, samples, actorIds: [...ids].sort(), coordinateSource: 'modules.street.streetSnapshot(run.street)'}; },
  };
}

export function validateGameRun(run, config) {
  finiteNumbers(run,'run');
  if (!Array.isArray(run.rows) || run.rows.length !== config.measuredTicks) throw Error('Incomplete measured frame count');
  for (const key of ['roundLoadMs', 'fixtureCompileMs', 'wallMs', 'distance']) nonnegative(run[key], key);
  if (run.distance < 1) throw Error('Actual controller did not walk');
  if (!Array.isArray(run.compile) || !run.compile.length) throw Error('Missing actual compile timing');
  for (const value of run.compile) nonnegative(value, 'compile');
  for (const key of ['updates','distance','activeDistance','measuredUpdates','measuredDistance','measuredActiveDistance']) nonnegative(run.ai?.[key], `ai.${key}`);
  if (run.ai.measuredUpdates !== config.measuredTicks || run.ai.measuredActiveDistance <= 0) throw Error('AI must update and move normally');
  nonnegative(run.street?.distance, 'street.distance');
  if (run.street.distance <= 0 || !Array.isArray(run.street.actorIds) || !run.street.actorIds.length) throw Error('No identified actual street motion');
  if (run.street.coordinateSource !== 'modules.street.streetSnapshot(run.street)') throw Error('Unidentified street coordinate source');
  nonnegative(run.street.samples, 'street.samples');
  nonnegative(run.street.revision, 'street.revision'); nonnegative(run.measuredStart?.streetRevision, 'start.streetRevision');
  nonnegative(run.measuredStart?.elapsed, 'start.elapsed'); nonnegative(run.end?.elapsed, 'end.elapsed');
  if (run.measuredStart.elapsed <= 30 || Math.abs(run.end.elapsed-run.measuredStart.elapsed-config.measuredTicks*config.dt)>1e-6) throw Error('Measured simulation interval differs from the normal post-grace interval');
  if (['won','lost'].includes(run.end.phase)) throw Error('Terminal round is not a render benchmark');
  const environment = run.environment;
  if (typeof environment?.renderer!=='string' || !environment.renderer || typeof environment.vendor!=='string' || !environment.vendor) throw Error('Missing actual renderer/backend identity');
  if (typeof environment?.gpuTimerAvailable !== 'boolean') throw Error('Unknown native GPU timer availability');
  nonnegative(environment.disjointSamples, 'gpu.disjointSamples');
  if (environment.disjointSamples !== 0) throw Error('Disjoint native GPU timings invalidate this case');
  if (!Array.isArray(environment.canvas) || environment.canvas.length!==2 || environment.canvas.some(v=>!Number.isSafeInteger(v)||v<=0)) throw Error('Invalid actual canvas');
  nonnegative(environment.dpr, 'canvas.dpr'); if (!environment.dpr || environment.quality!==config.quality) throw Error('Invalid actual render settings');
  for (const key of ['programs','passes']) nonnegative(environment[key], `renderer.${key}`);
  for (const key of ['geometries','textures']) nonnegative(environment.memory?.[key], `renderer.memory.${key}`);
  if (!Array.isArray(run.path) || run.path.length!==config.measuredTicks || run.path.some(p=>!Array.isArray(p)||p.length!==3||p.some(v=>!Number.isFinite(v)))) throw Error('Nonfinite/incomplete actual controller path');
  let lastElapsed = run.measuredStart.elapsed;
  for (const [i,row] of run.rows.entries()) {
    for (const key of ['updateMs','fixtureMs','cullMs','renderSubmitMs','syncMs','totalMs','calls','triangles','elapsed']) nonnegative(row[key], `frame[${i}].${key}`);
    if (i===0 ? row.rafIntervalMs!==null : !Number.isFinite(row.rafIntervalMs)||row.rafIntervalMs<0) throw Error('Invalid rAF interval');
    if (row.step!==i || row.torches!==config.torches || !Number.isSafeInteger(row.lives) || row.lives<1 || row.lives>3) throw Error('Invalid frame workload/life state');
    if (!['grace','wander','chase','investigate','idle'].includes(row.aiState)) throw Error('Missing actual AI state');
    if (Math.abs(row.elapsed-lastElapsed-config.dt)>1e-6) throw Error('Actual simulation frame clock diverged');
    lastElapsed = row.elapsed;
    if (environment.gpuTimerAvailable) nonnegative(row.gpuMs, `frame[${i}].nativeGpuMs`);
    else if (row.gpuMs!==null) throw Error('GPU timing claimed without timer support');
  }
  if (run.glError!==0 || run.errors?.length) throw Error('GL/page/shader failure');
  return true;
}

export function validateBootMetrics(boot) {
  finiteNumbers(boot,'boot');
  nonnegative(boot.bootMs, 'bootMs');
  if (!Array.isArray(boot.resources)) throw Error('Missing boot resource timings');
  for (const [i,resource] of boot.resources.entries()) for (const key of ['duration','transferSize','decodedBodySize']) nonnegative(resource[key], `boot.resource[${i}].${key}`);
  return true;
}
