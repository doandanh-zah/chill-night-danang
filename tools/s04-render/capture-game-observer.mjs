// Serialized only after source/fixture/grant validation. Observation rAF never
// steps/renders Game. Controller writes only normal Input keys/look deltas.
export async function installCaptureGameObserver({ role, profile = false }) {
  const g = window.__cnd?.game;
  if (!g?.started || !g.capture || !Array.isArray(g.run.lifeEvents)) throw Error('Final Game capture/lifeEvents binding missing');
  if (window.__s04CaptureGame) throw Error('Single installation per fresh round');
  const { createNavigator, drivePath } = await import('/tools/s02-coop-v2/tactics.mjs');
  const nav = createNavigator(g.level, g.worldAuthority);
  const data = { role, id: g.myId, roundId: g.run.roundId, seed: g.seed, events: [], samples: [], latest: null, stopReason: null,
    videoSamples: [], endOverlap: false, boundary: 'Debug pose observations drive normal Input; not trusted public pointer-lock acceptance.' };
  // Same 40-bit checksummed format as S01. This joins decoded video PTS to
  // observations; performance.now() is never treated as a video timestamp.
  const marker = document.createElement('canvas'); marker.width = 164; marker.height = 16;
  marker.style.cssText = 'position:fixed;left:0;top:0;width:164px;height:16px;z-index:2147483647;pointer-events:none';
  marker.id = 's04-video-timecode'; document.body.append(marker);
  const markerContext = marker.getContext('2d', { alpha: false });
  let lastRender = -1;
  const measure = (name, start) => { if (profile) {
    performance.measure(name, { start, end: performance.now() }); performance.clearMeasures(name);
  } };
  let raf, timer, previousFace = false, previousEnd = false, previousAudio = 0, previousLedger = '', faceEventId = null;
  let lastSample = -Infinity, previousGhost = null, aiDistance = 0, path = [], pathAt = -Infinity, targetKey = '', routeFailures = 0;
  const gait = data.gaitObservation = { status: role === 'guest' ? 'pending' : 'not-applicable', targetMs: 4000 };
  const stamp = () => ({ epochMs: Date.now(), perfMs: performance.now(), gameSeconds: g.elapsed, authorityMs: g.now });
  const event = (kind, fields = {}) => {
    data.events.push({ kind, ...stamp(), ...fields });
    if (profile) { const name = `s04:${role}:${kind}`; performance.mark(name); performance.clearMarks(name); }
  };
  const ghostDistance = () => { const d = Math.hypot(g.me.x - g.mon?.x, g.me.z - g.mon?.z); return Number.isFinite(d) ? d : null; };
  function endGait(reason) {
    if (!['pending', 'observing'].includes(gait.status)) return;
    gait.durationMs = gait.status === 'observing' ? performance.now() - gait.startedPerfMs : 0;
    gait.status = gait.status === 'observing' ? 'ended' : 'not-observed'; gait.endReason = reason;
    event('gait-end', { reason, distanceMetres: ghostDistance(), durationMs: gait.durationMs,
      minDistanceMetres: gait.minDistanceMetres ?? null, maxDistanceMetres: gait.maxDistanceMetres ?? null });
    path = []; targetKey = '';
  }
  function stop(reason) { if (data.stopReason) return; if (role === 'guest') endGait(reason); data.stopReason = reason; clearInterval(timer); g.input.keys.clear(); g.input.lookDX = 0; }
  function read() {
    if (window.__cnd.game !== g || g.destroyed) throw Error('Actual Game instance replaced/destroyed during observation');
    const run = g.run, audio = g.audio.atmosphere?.diagnostics();
    if (!audio || typeof audio.captureCount !== 'number') throw Error('Final horror diagnostics unavailable');
    const ghost = g.mon;
    if (ghost && Number.isFinite(ghost.x) && Number.isFinite(ghost.z)) {
      if (previousGhost) aiDistance += Math.hypot(ghost.x - previousGhost.x, ghost.z - previousGhost.z);
      previousGhost = { x: ghost.x, z: ghost.z };
    }
    return { ...stamp(), roundId: run.roundId, phase: run.phase, teamLives: run.teamLives,
      lifeEvents: run.lifeEvents.map(({ eventId, actorId, reason, remaining, at }) => ({ eventId, actorId, reason, remaining, at })),
      me: { x: g.me.x, z: g.me.z, recoverUntil: run.players[g.myId]?.recoverUntil ?? 0 },
      ghost: ghost ? { x: ghost.x, z: ghost.z, state: ghost.s } : null, aiDistance,
      ghostDistanceMetres: ghostDistance(), gaitObserving: gait.status === 'observing',
      faceActive: g.capture.active, faceRemaining: g.capture.timeRemaining,
      captureAssetStatus: g.capture.assetStatus,
      renderSettings: window.__cnd.renderSettings, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      endVisible: !!document.querySelector('#end.show'), inputEnabled: g.input.enabled,
      pointerLocked: document.pointerLockElement === g.input.canvas, documentVisible: !document.hidden,
      audio: { ...audio, ctxState: g.audio.ctx.state, ctxSeconds: g.audio.ctx.currentTime },
    };
  }
  function observe() {
    const observerStart = performance.now();
    try {
      if (role === 'guest' && g.run.lifeEvents.length > 1) endGait('life-event-before-or-during-observation');
      const s = read(); data.latest = s;
      const renderFrame = window.__cnd.post.renderer.info.render.frame;
      if (renderFrame !== lastRender) {
        lastRender = renderFrame;
        const id = data.videoSamples.length + 1;
        if (id > 6000) { stop('video-observation-budget'); return; }
        data.videoSamples.push({ id, perfMs: s.perfMs, epochMs: s.epochMs, gameSeconds: s.gameSeconds, renderFrame,
          me: { ...s.me, yaw: g.me.yaw }, ghost: s.ghost, ghostDistanceMetres: s.ghostDistanceMetres,
          gaitObserving: s.gaitObserving, faceActive: s.faceActive, endVisible: s.endVisible,
          cameraPosition: g.camera.position.toArray(), cameraQuaternion: g.camera.quaternion.toArray() });
        const bytes = [0xa7, id >>> 16, id >>> 8 & 255, id & 255]; bytes.push(bytes.reduce((a, b) => a ^ b));
        markerContext.fillStyle = '#000'; markerContext.fillRect(0, 0, 164, 16);
        bytes.forEach((b, j) => { for (let i = 0; i < 8; i++) {
          markerContext.fillStyle = (b >>> (7 - i) & 1) ? '#fff' : '#000';
          markerContext.fillRect(2 + (j * 8 + i) * 4, 2, 4, 12);
        } });
      }
      if (gait.status === 'observing' && s.ghostDistanceMetres !== null) {
        gait.minDistanceMetres = Math.min(gait.minDistanceMetres, s.ghostDistanceMetres);
        gait.maxDistanceMetres = Math.max(gait.maxDistanceMetres, s.ghostDistanceMetres);
      }
      const ledger = JSON.stringify(s.lifeEvents);
      if (ledger !== previousLedger) { event('ledger', { lifeEvents: s.lifeEvents }); previousLedger = ledger; }
      if (s.faceActive && !previousFace) {
        faceEventId = [...s.lifeEvents].reverse().find(e => e.actorId === g.myId && e.reason === 'ghost_capture')?.eventId ?? null;
        event('face-start', { eventId: faceEventId, remaining: s.faceRemaining });
      }
      if (!s.faceActive && previousFace) event('face-end', { eventId: faceEventId });
      if (s.audio.captureCount !== previousAudio) event('capture-audio-count', { count: s.audio.captureCount, eventId: faceEventId, ctxSeconds: s.audio.ctxSeconds });
      if (s.endVisible && !previousEnd) event('end-panel');
      if (s.faceActive && s.endVisible) data.endOverlap = true;
      previousFace = s.faceActive; previousEnd = s.endVisible; previousAudio = s.audio.captureCount;
      if (s.perfMs - lastSample >= 100) { data.samples.push(s); lastSample = s.perfMs; }
      if (data.samples.length > 2000 || data.events.length > 256) { stop('observation-budget'); return; }
      raf = requestAnimationFrame(observe);
    } catch (error) { event('observer-error', { message: error.message }); stop('observer-error'); }
    finally { measure(`s04:${role}:observer`, observerStart); }
  }
  function control() {
    const controlStart = performance.now();
    try {
      if (data.stopReason) return;
      const run = g.run, input = g.input;
      if (['lost', 'won'].includes(run.phase)) { stop('terminal'); return; }
      if (document.hidden || !input.enabled || g.dialogOpen) { if (gait.status === 'observing') endGait('input-unavailable'); input.keys.clear(); return; }
      if (run.players[g.myId]?.recoverUntil > g.now) { if (gait.status === 'observing') endGait('recovery'); input.keys.clear(); return; }
      const ghost = g.mon;
      if (!ghost || !Number.isFinite(ghost.x) || !Number.isFinite(ghost.z)) { input.keys.clear(); return; }
      // Deterministic desired order, achieved by movement only. The authority
      // can choose otherwise; that is a failed scenario, never repaired by injection.
      const desired = run.lifeEvents.length === 0 ? 'host' : 'guest';
      const lure = role === desired;
      // One unprotected world-motion view before the second shared-life loss.
      // Backpedalling cannot sprint in LocalPlayer; do not fake the speed/range
      // if the live ghost closes sooner. Side-step only when the back is blocked.
      if (role === 'guest' && run.lifeEvents.length === 1) {
        const distance = ghostDistance(), visible = g.worldAuthority.lineOfSight(g.me, ghost);
        if (gait.status === 'pending' && g.elapsed >= 30 && distance >= 6 && distance <= 10 && visible) {
          gait.status = 'observing'; gait.startedPerfMs = performance.now();
          gait.minDistanceMetres = gait.maxDistanceMetres = distance;
          event('gait-start', { distanceMetres: distance, targetMs: gait.targetMs });
        }
        if (gait.status === 'observing') {
          if (performance.now() - gait.startedPerfMs >= gait.targetMs) endGait('window-elapsed');
          else if (!visible) endGait('line-of-sight-lost');
          else {
            const yaw = Math.atan2(-(ghost.x - g.me.x), -(ghost.z - g.me.z)), delta = g.me.yaw - yaw;
            input.lookDX = Math.atan2(Math.sin(delta), Math.cos(delta)); input.keys.clear();
            const back = { x: g.me.x + Math.sin(yaw) * .8, z: g.me.z + Math.cos(yaw) * .8 };
            if (g.worldAuthority.canMove(g.me, back, { radius: .3 })) { input.keys.add('KeyS'); return; }
            for (const side of [1, -1]) {
              const point = { x: g.me.x + Math.cos(yaw) * .8 * side, z: g.me.z - Math.sin(yaw) * .8 * side };
              if (g.worldAuthority.canMove(g.me, point, { radius: .3 })) { input.keys.add(side === 1 ? 'KeyD' : 'KeyA'); return; }
            }
            endGait('movement-blocked');
          }
        }
      }
      let target;
      if (lure) target = { x: ghost.x, z: ghost.z };
      else {
        const dx = g.me.x - ghost.x, dz = g.me.z - ghost.z, length = Math.hypot(dx, dz) || 1;
        const far = { x: g.me.x + dx / length * 16, z: g.me.z + dz / length * 16 };
        const cell = g.level.openCellAt(far.x, far.z), [x, z] = g.level.center(cell); target = { x, z };
      }
      const key = `${desired}:${Math.floor(target.x / 3)}:${Math.floor(target.z / 3)}`;
      if (!path.length || targetKey !== key || performance.now() - pathAt > 1500) {
        targetKey = key; pathAt = performance.now();
        path = nav.path(g.me, target, { now: g.elapsed, cap: 6000 })?.points ?? [];
        if (!path.length) { routeFailures++; if (routeFailures % 10 === 1) event('route-unavailable', { desired, lure, target }); }
      }
      if (path.length) drivePath({ me: g.me, path, input, world: g.worldAuthority, sprint: !lure, arrival: .3 });
      else input.keys.clear();
    } catch (error) { event('controller-error', { message: error.message }); stop('controller-error'); }
    finally { measure(`s04:${role}:controller`, controlStart); }
  }
  window.__s04CaptureGame = {
    status: () => ({ id: data.id, role, roundId: data.roundId, latest: data.latest, events: data.events.slice(-16), stopReason: data.stopReason }),
    export: () => data,
    stop() { stop('cleanup'); cancelAnimationFrame(raf); marker.remove(); },
  };
  observe(); timer = setInterval(control, 100);
  return { id: data.id, role, roundId: data.roundId };
}
