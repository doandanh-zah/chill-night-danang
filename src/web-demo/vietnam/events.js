export const STREET_VERSION = 'vietnam-street-v1';
export const STREET_BUDGET = Object.freeze({ activeEvents: 1, actors: 3, drawCalls: 18, dynamicLights: 0, shadows: 0, maxAudioVoices: 2, audibleRadius: 22, renderDistanceLow: 42, renderDistanceHigh: 75, snapshotBytes: 2400 });
export const DEFAULT_ANCHORS = Object.freeze({
  bao: Object.freeze([Object.freeze([451, 560]), Object.freeze([451, 584]), Object.freeze([451, 608])]),
  rowdy: Object.freeze([450, 550]), rest: Object.freeze([450, 550]),
});
const DURATIONS = { bao: 40, rowdy: 17, rest: 10 };
const STAGES = ['prologue', 'dark', 'seek', 'lantern', 'call', 'dawn'];
const finite = n => Number.isFinite(n) && Math.abs(n) < 1e7;
const point = p => Array.isArray(p) && p.length === 2 && p.every(finite);
const dist = (p, q) => Math.hypot(p.x - q[0], p.z - q[1]);
const clone = x => JSON.parse(JSON.stringify(x));

export function validateAnchors(a) {
  return a && Array.isArray(a.bao) && a.bao.length >= 2 && a.bao.length <= 8 && a.bao.every(point)
    && point(a.rowdy) && point(a.rest) && a.bao.every((p, i) => !i || Math.hypot(p[0] - a.bao[i - 1][0], p[1] - a.bao[i - 1][1]) <= 40);
}

export function eventPose(event, now) {
  const age = Math.max(0, now - event.at), progress = Math.min(1, age / event.duration);
  if (event.kind !== 'bao') return { x: event.path[0][0], z: event.path[0][1], yaw: 0, age, progress };
  const lengths = event.path.slice(1).map((p, i) => Math.hypot(p[0] - event.path[i][0], p[1] - event.path[i][1]));
  let distance = lengths.reduce((a, b) => a + b, 0) * progress;
  for (let i = 0; i < lengths.length; i++) {
    const a = event.path[i], b = event.path[i + 1];
    if (distance <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? Math.min(1, distance / lengths[i]) : 0;
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), age, progress };
    }
    distance -= lengths[i];
  }
}

export function eventCues(event) {
  if (event.kind === 'bao') return [
    { at: 1, duration: 5, key: event.stage === 'dawn' ? 'bao_dawn' : event.stage === 'seek' ? 'bao_seek' : 'bao_call', sound: 'bao' },
    { at: 17, duration: 6, key: event.stage === 'seek' ? 'bao_seek_reply' : 'bao_reply', sound: 'cart' },
  ];
  if (event.kind === 'rowdy') return [
    { at: 0, duration: 5, key: 'rowdy_pose', sound: 'scooter' },
    { at: 5, duration: 3, key: 'rowdy_bonk', sound: 'bonk' },
    { at: 8, duration: 5, key: 'rowdy_aunt', sound: 'stool' },
    { at: 13, duration: 4, key: 'rowdy_help' },
  ];
  return [{ at: 0, duration: 5, key: 'rest', sound: 'stool' }, { at: 5, duration: 5, key: 'rest_answer' }];
}

export function createStreetEvents({ seed, isHost = false, anchors = DEFAULT_ANCHORS, onEvent = () => {} }) {
  if (!Number.isInteger(seed) || !validateAnchors(anchors)) throw new TypeError('Street seed/anchors invalid');
  anchors = clone(anchors);
  const jitter = ((seed >>> 0) * 1664525 + 1013904223) >>> 0;
  let state, disposed = false;
  const initial = (now, stage) => ({ version: STREET_VERSION, seed, seq: 0, now, stage, stageAt: now, nextAt: now + 4 + jitter % 5, active: null, counts: { bao: 0, rowdy: 0, rest: 0 }, dwell: null });
  function validState(s) {
    try { if (new TextEncoder().encode(JSON.stringify(s)).length > STREET_BUDGET.snapshotBytes) return false; } catch { return false; }
    if (!s || !Object.hasOwn(s, 'active') || s.version !== STREET_VERSION || s.seed !== seed || !Number.isSafeInteger(s.seq) || s.seq < 0 || !finite(s.now) || !finite(s.nextAt) || !finite(s.stageAt) || s.stageAt > s.now || !STAGES.includes(s.stage)) return false;
    if (!s.counts || Object.keys(DURATIONS).some(k => !Number.isInteger(s.counts[k]) || s.counts[k] < 0 || s.counts[k] > (k === 'bao' ? 2 : 1))) return false;
    if (s.dwell !== null && (!s.dwell || typeof s.dwell.key !== 'string' || s.dwell.key.length > 260 || !finite(s.dwell.at) || s.dwell.at > s.now)) return false;
    const e = s.active;
    return e === null || (e && e.id === `${seed}:${s.seq}` && Object.hasOwn(DURATIONS, e.kind) && e.duration === DURATIONS[e.kind] && finite(e.at) && e.at >= s.stageAt && e.at <= s.now && s.now < e.at + e.duration && e.stage === s.stage && Array.isArray(e.path) && e.path.length >= (e.kind === 'bao' ? 2 : 1) && e.path.length <= 8 && e.path.every(point));
  }
  function publish(kind) {
    state.seq++;
    if (state.active) state.active.id = `${seed}:${state.seq}`;
    const event = { version: STREET_VERSION, seed, seq: state.seq, kind, state: clone(state) };
    onEvent(event);
    return event;
  }
  function start(kind, now, route) {
    state.counts[kind]++;
    state.active = { kind, at: now, stage: state.stage, duration: DURATIONS[kind], path: clone(kind === 'bao' ? (route || (jitter % 2 ? [...anchors.bao].reverse() : anchors.bao)) : [anchors[kind]]) };
    return publish('start');
  }
  const api = {
    spawn({ now = 0, stage = 'prologue' } = {}) {
      if (disposed || !finite(now) || !STAGES.includes(stage)) return false;
      state = initial(now, stage); return true;
    },
    update({ now, stage = state?.stage, players = [], showActive = false, chaseActive = false, captionsBusy = false } = {}) {
      if (disposed || !state || !isHost || !finite(now) || now < state.now || !STAGES.includes(stage)) return null;
      state.now = now;
      const stageChanged = stage !== state.stage;
      if (stageChanged) { state.stage = stage; state.stageAt = now; state.dwell = null; }
      const blocked = showActive || chaseActive || captionsBusy || !['prologue', 'seek', 'dawn'].includes(stage);
      if (state.active && (blocked || stageChanged || now - state.active.at >= state.active.duration)) {
        state.active = null; state.nextAt = now + 80 + jitter % 41;
        return publish(blocked || stageChanged ? 'cancel' : 'finish');
      }
      // Stage entry is synced even if no street event is running.
      if (stageChanged) return publish('stage');
      if (blocked || state.active) { state.dwell = null; return null; }
      const nearby = players.slice(0, 8).filter(p => p && (typeof p.id === 'string' || Number.isSafeInteger(p.id)) && String(p.id).length <= 100 && finite(p.x) && finite(p.z) && !p.fainted && !p.escaped);
      const ids = [...new Set(nearby.filter(p => dist(p, anchors.rest) <= 2.8).map(p => String(p.id)))].sort().slice(0, 2), pair = JSON.stringify(ids);
      if (stage === 'seek' && !state.counts.rest && ids.length === 2 && now - state.stageAt >= 12) {
        if (state.dwell?.key !== pair) state.dwell = { key: pair, at: now };
        if (now - state.dwell.at >= 4 && now >= state.nextAt) return start('rest', now);
      } else state.dwell = null;
      if (now < state.nextAt) return null;
      if (['prologue', 'dawn'].includes(stage) && state.counts.bao < (stage === 'dawn' ? 2 : 1) && now - state.stageAt >= (stage === 'dawn' ? 12 : 0) && nearby.some(p => anchors.bao.some(q => dist(p, q) < 25))) return start('bao', now);
      // An optional quiet seek window rescues a missed prologue pass. The host
      // chooses the nearest endpoint so the first call is audible on approach;
      // the full route is in the event, never chosen independently by guests.
      if (stage === 'seek' && !state.counts.bao && !state.dwell && now - state.stageAt >= 12 && nearby.some(p => anchors.bao.some(q => dist(p, q) < 25))) {
        const first = Math.min(...nearby.map(p => dist(p, anchors.bao[0])));
        const last = Math.min(...nearby.map(p => dist(p, anchors.bao.at(-1))));
        const reverse = last < first || (last === first && jitter % 2);
        return start('bao', now, reverse ? [...anchors.bao].reverse() : anchors.bao);
      }
      if (stage === 'seek' && !state.counts.rowdy && now - state.stageAt >= 22 && nearby.some(p => dist(p, anchors.rowdy) < 20)) return start('rowdy', now);
      return null;
    },
    snapshot() { return state ? clone(state) : null; },
    restore(snapshot) {
      if (disposed || !validState(snapshot) || (state && (snapshot.seq < state.seq || (snapshot.seq === state.seq && snapshot.now < state.now)))) return false;
      state = clone(snapshot); return true;
    },
    applyEvent(event) {
      if (isHost || !event || event.version !== STREET_VERSION || event.seed !== seed || !['start', 'finish', 'cancel', 'stage'].includes(event.kind) || event.seq !== event.state?.seq || (state && event.seq <= state.seq)) return false;
      return api.restore(event.state);
    },
    get active() { return state?.active ? clone(state.active) : null; },
    dispose() { disposed = true; state = null; },
  };
  return api;
}
