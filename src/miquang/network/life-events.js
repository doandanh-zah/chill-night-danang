import { ROOM_LIMIT } from '../../web-demo/network/protocol.js';
import { validId, validRoundId, validateLifeEventLedger, freezeData, fail } from './validation.js';

// Internal comparison for already validated immutable ledgers. A later full
// snapshot can append, but cannot erase/rewrite an earlier accepted life event.
export function lifeEventsExtend(previous, next) {
  return next.length >= previous.length && previous.every((event, i) =>
    ['eventId','actorId','reason','remaining','at'].every(key => event[key] === next[i][key]));
}

// Presentation only: never applies damage, resources, movement or end state.
// peerId comes from the admitted transport, never a field in the packet.
export function createLifeEventReader({ hostPeerId, roundId, localActorId, playerIds } = {}) {
  if (!validId(hostPeerId) || !validRoundId(roundId) || !validId(localActorId) ||
    !Array.isArray(playerIds) || playerIds.length < 1 || playerIds.length > ROOM_LIMIT ||
    playerIds.some(id => !validId(id)) || new Set(playerIds).size !== playerIds.length || !playerIds.includes(localActorId)) throw Error('invalid-life-event-reader');
  const roster = [...playerIds]; let currentRound = roundId, revision = -1, elapsed = -1, ledger = [], initialized = false, closed = false;
  function accept(peerId, snapshot, silent) {
    if (closed) return fail('closed');
    if (peerId !== hostPeerId) return fail('unauthorized-host');
    const checked = validateLifeEventLedger(snapshot, { roundId: currentRound });
    if (!checked.accepted) return checked;
    if (checked.members.length !== roster.length || checked.members.some(id => !roster.includes(id))) return fail('life-event-roster-mismatch');
    if (checked.revision <= revision) return fail('snapshot-replayed');
    if (checked.elapsed < elapsed) return fail('snapshot-time-regressed');
    if (!lifeEventsExtend(ledger, checked.lifeEvents)) return fail('life-event-history-rewritten');
    const primed = silent || !initialized;
    const events = freezeData(primed ? [] : checked.lifeEvents.slice(ledger.length));
    ledger = checked.lifeEvents; revision = checked.revision; elapsed = checked.elapsed; initialized = true;
    return { accepted: true, primed, events,
      captureEvents: freezeData(events.filter(event => event.actorId === localActorId && event.reason === 'ghost_capture')) };
  }
  return {
    receive: (peerId, snapshot) => accept(peerId, snapshot, false),
    // Use first authenticated full projection after reconnect/background to
    // consume history silently, even if the reader survived the data reconnect.
    prime: (peerId, snapshot) => accept(peerId, snapshot, true),
    // Only an authenticated start/replay handler may change the bound round.
    beginRound(nextRound) {
      if (closed || !validRoundId(nextRound) || nextRound === currentRound) return false;
      currentRound = nextRound; revision = -1; elapsed = -1; ledger = []; initialized = false; return true;
    },
    current: () => ({ roundId: currentRound, revision, count: ledger.length, initialized, closed }),
    close() { closed = true; ledger = []; },
  };
}
