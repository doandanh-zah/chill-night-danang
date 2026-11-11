import { validId, validRoundId, validateSnapshotEnvelope } from './validation.js';
import { lifeEventsExtend } from './life-events.js';

// A complete snapshot replaces projected state once. Do not replay transactions,
// inventory grants or damage when applying it. Domain owners validate sections.
export function createSnapshotReceiver({ hostPeerId, roundId = null, sectionValidators } = {}) {
  if (!validId(hostPeerId) || (roundId !== null && !validRoundId(roundId))) throw Error('invalid-snapshot-receiver');
  let currentRound = roundId, revision = -1, closed = false, lifeEvents = [], elapsed = -1;
  return {
    receive(peerId, message) {
      if (closed) return { accepted: false, reason: 'closed' };
      if (peerId !== hostPeerId) return { accepted: false, reason: 'unauthorized-host' };
      const checked = validateSnapshotEnvelope(message, { roundId: currentRound, sectionValidators });
      if (!checked.accepted) return checked;
      if (checked.snapshot.revision <= revision) return { accepted: false, reason: 'snapshot-replayed' };
      if (checked.snapshot.elapsed < elapsed) return { accepted: false, reason: 'snapshot-time-regressed' };
      if (!lifeEventsExtend(lifeEvents, checked.snapshot.lifeEvents)) return { accepted: false, reason: 'life-event-history-rewritten' };
      currentRound = checked.snapshot.roundId; revision = checked.snapshot.revision;
      lifeEvents = checked.snapshot.lifeEvents; elapsed = checked.snapshot.elapsed;
      return checked;
    },
    // Call only from S02's authenticated start/replay handler, never from a
    // client-selected roundId or an unsolicited snapshot for a different round.
    beginRound(nextRound) {
      if (closed || !validRoundId(nextRound) || nextRound === currentRound) return false;
      currentRound = nextRound; revision = -1; lifeEvents = []; elapsed = -1; return true;
    },
    current: () => ({ roundId: currentRound, revision }),
    close: () => { closed = true; },
  };
}
