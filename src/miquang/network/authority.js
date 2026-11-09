import { MIQUANG_VERSION } from '../contract.js';
import { ROOM_LIMIT } from '../../web-demo/network/protocol.js';
import { WIRE_LIMITS, RESULT_TYPE, validId, validEventId, validRoundId, nonnegativeInt, validateActionEnvelope, validateRunHeader } from './validation.js';

function validContext(ctx, actorId, roundId) {
  const alive = ctx?.alivePlayers;
  return ctx?.roundId === roundId && Number.isFinite(ctx.now) && ctx.now >= 0 &&
    [ctx.playerPos?.x, ctx.playerPos?.z].every((n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000) &&
    ((Array.isArray(alive) && alive.includes(actorId)) || (alive instanceof Set && alive.has(actorId)));
}

// Game owns state/economic rules/life changes. This gate only authenticates,
// serializes and deduplicates host commits. Keep it alive through reconnects.
export function createHostActionGate({ roundId, getRun, actorForPeer, buildContext, applyAction, payloadValidators,
  maxActionsPerActor = WIRE_LIMITS.actionsPerActor } = {}) {
  if (!validRoundId(roundId) || ![getRun, actorForPeer, buildContext, applyAction].every((f) => typeof f === 'function') ||
    !Number.isInteger(maxActionsPerActor) || maxActionsPerActor < 1 || maxActionsPerActor > WIRE_LIMITS.actionsPerActor) throw Error('invalid-host-gate');
  let closed = false, tail = Promise.resolve();
  const abort = new AbortController();
  const ledgers = new Map();
  const result = (actionId, accepted, reason) => {
    let revision = 0; try { const n = getRun()?.revision; if (nonnegativeInt(n)) revision = n; } catch {}
    return { t: RESULT_TYPE, version: MIQUANG_VERSION, roundId, actionId, accepted, ...(reason && { reason }), revision };
  };
  function dispatch(peerId, input) {
    const checked = validateActionEnvelope(input, { roundId, payloadValidators });
    if (!checked.accepted) return Promise.resolve({ accepted: false, reason: checked.reason });
    const action = checked.action;
    if (closed) return Promise.resolve(result(action.actionId, false, 'closed'));
    let actorId; try { actorId = actorForPeer(peerId); } catch {}
    if (!validId(actorId)) return Promise.resolve(result(action.actionId, false, 'unauthorized-peer'));
    let ledger = ledgers.get(actorId);
    if (!ledger) {
      if (ledgers.size >= ROOM_LIMIT) return Promise.resolve(result(action.actionId, false, 'actor-limit'));
      ledgers.set(actorId, ledger = new Set());
    }
    if (ledger.has(action.actionId)) return Promise.resolve(result(action.actionId, false, 'action-replayed'));
    if (ledger.size >= maxActionsPerActor) return Promise.resolve(result(action.actionId, false, 'action-ledger-full'));
    // Reserve synchronously, before any awaited host callback. Never evict a
    // spent ID in this round: old packets must not become spendable again.
    ledger.add(action.actionId);
    const task = tail.then(async () => {
      if (closed) return result(action.actionId, false, 'closed');
      if (actorForPeer(peerId) !== actorId) return result(action.actionId, false, 'unauthorized-peer');
      const run = getRun(), header = validateRunHeader(run, roundId);
      if (!header.accepted) return result(action.actionId, false, header.reason);
      if (['won', 'lost'].includes(run.phase)) return result(action.actionId, false, 'round-ended');
      // Only host code builds proximity, time, alive state and shop/vendor facts.
      const context = buildContext(actorId, action);
      if (!validContext(context, actorId, roundId)) return result(action.actionId, false, 'host-context-missing');
      const revision = run.revision;
      const applied = await applyAction(actorId, action, { ...context, signal: abort.signal,
        isCurrentRound: () => !closed && getRun()?.roundId === roundId });
      if (!applied || typeof applied.accepted !== 'boolean') return result(action.actionId, false, 'invalid-host-result');
      const after = getRun();
      if (!validateRunHeader(after, roundId).accepted || after.revision < revision || (applied.accepted && after.revision <= revision)) return result(action.actionId, false, 'invalid-host-revision');
      return result(action.actionId, applied.accepted, applied.accepted ? null : /^[a-z][a-z0-9_-]{0,63}$/.test(applied.reason || '') ? applied.reason : 'action-refused');
    }).catch(() => result(action.actionId, false, 'host-action-failed'));
    tail = task.then(() => {});
    return task;
  }
  return { dispatch, idle: () => tail, close: () => { closed = true; abort.abort(); },
    counts: () => ({ actors: ledgers.size, actions: [...ledgers.values()].reduce((n, s) => n + s.size, 0) }) };
}

// For host-generated capture/overprice/convoy event IDs only. This does not own
// a life counter or accept life-loss messages from clients. Saturation fails closed.
export function createRoundEventGate({ roundId, maxEvents = WIRE_LIMITS.eventsPerRound } = {}) {
  if (!validRoundId(roundId) || !Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > WIRE_LIMITS.eventsPerRound) throw Error('invalid-event-gate');
  const seen = new Set(); let closed = false;
  return {
    once(event, commit) {
      if (closed || event?.roundId !== roundId || !validEventId(event?.eventId) || typeof commit !== 'function' || commit.constructor?.name === 'AsyncFunction') return { accepted: false, reason: 'invalid-host-event' };
      if (seen.has(event.eventId)) return { accepted: false, reason: 'event-replayed' };
      if (seen.size >= maxEvents) return { accepted: false, reason: 'event-ledger-full' };
      seen.add(event.eventId);
      try { const value = commit();
        if (value && typeof value.then === 'function') { Promise.resolve(value).catch(() => {}); return { accepted: false, reason: 'async-host-event-unsupported' }; }
        return { accepted: true, result: value }; } catch { return { accepted: false, reason: 'host-event-failed' }; }
    },
    close: () => { closed = true; }, count: () => seen.size,
  };
}
