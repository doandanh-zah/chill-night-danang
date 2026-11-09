// Local presentation only. The caller must obtain this receipt from accepted
// authority output, never from an unvalidated client packet or a lives delta.
export const CAPTURE_DURATION = 1.1;
const clockOK = t => Number.isFinite(t) && t >= 0 && t <= 1e9;
const identity = s => typeof s === 'string' && s.length > 0 && s.length <= 128;
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const idle = () => ({ active: false, elapsed: 0, remaining: 0, opacity: 0, kick: 0, flash: 0, tear: 0 });

export function createCaptureSignal({ roundId, localActorId, reducedMotion = false } = {}) {
  if (!identity(roundId) || !identity(localActorId)) throw Error('Capture requires round and local actor identity');
  const seen = new Set();
  let clock, start, pending = false, disposed = false, lastStart = -Infinity;
  const api = {
    // Normalized LOCAL receipt; this adds no snapshot or network schema keys.
    trigger(receipt) {
      if (disposed || receipt?.accepted !== true || receipt.roundId !== roundId ||
          receipt.actorId !== localActorId || receipt.reason !== 'ghost_capture' ||
          !identity(receipt.eventId) || seen.has(receipt.eventId) || seen.size >= 256) return false;
      seen.add(receipt.eventId);
      // Consume overlapping receipts too: a replay must never schedule a second scare.
      if (api.active || clock !== undefined && clock - lastStart < 3) return false;
      start = clock; pending = clock === undefined;
      if (!pending) lastStart = start;
      return true;
    },
    sample(t) {
      if (disposed) return idle();
      if (clockOK(t)) clock = Math.max(clock ?? t, t);
      if (clock === undefined) return idle();
      if (pending) { start = clock; lastStart = start; pending = false; }
      if (start === undefined) return idle();
      const elapsed = clock - start;
      if (elapsed >= CAPTURE_DURATION) { start = undefined; return idle(); }
      const opacity = smooth(elapsed / (reducedMotion ? .2 : .04)) * (1 - smooth((elapsed - .7) / .4));
      // One decaying impulse, one dim exposure lift; no periodic/strobe signal.
      const impulse = Math.max(0, 1 - elapsed / .14);
      return { active: true, elapsed, remaining: CAPTURE_DURATION - elapsed, opacity,
        kick: reducedMotion ? 0 : impulse * impulse,
        flash: reducedMotion ? 0 : .045 * Math.max(0, 1 - elapsed / .08),
        tear: reducedMotion ? 0 : 3 * impulse * impulse };
    },
    get active() { return !disposed && (pending || start !== undefined); },
    get timeRemaining() { return !api.active ? 0 : pending ? CAPTURE_DURATION : Math.max(0, CAPTURE_DURATION - (clock - start)); },
    setReducedMotion(value) { reducedMotion = value === true; },
    cancel() { start = undefined; pending = false; },
    dispose() { api.cancel(); disposed = true; seen.clear(); },
  };
  return api;
}
