import { validId, validRoundId, validateSnapshotEnvelope } from './validation.js';

// A complete snapshot replaces projected state once. Do not replay transactions,
// inventory grants or damage when applying it. Domain owners validate sections.
export function createSnapshotReceiver({ hostPeerId, roundId = null, sectionValidators } = {}) {
  if (!validId(hostPeerId) || (roundId !== null && !validRoundId(roundId))) throw Error('invalid-snapshot-receiver');
  let currentRound = roundId, revision = -1, closed = false;
  return {
    receive(peerId, message) {
      if (closed) return { accepted: false, reason: 'closed' };
      if (peerId !== hostPeerId) return { accepted: false, reason: 'unauthorized-host' };
      const checked = validateSnapshotEnvelope(message, { roundId: currentRound, sectionValidators });
      if (!checked.accepted) return checked;
      if (checked.snapshot.revision <= revision) return { accepted: false, reason: 'snapshot-replayed' };
      currentRound = checked.snapshot.roundId; revision = checked.snapshot.revision;
      return checked;
    },
    // Call only from S02's authenticated start/replay handler, never from a
    // client-selected roundId or an unsolicited snapshot for a different round.
    beginRound(nextRound) {
      if (closed || !validRoundId(nextRound) || nextRound === currentRound) return false;
      currentRound = nextRound; revision = -1; return true;
    },
    current: () => ({ roundId: currentRound, revision }),
    close: () => { closed = true; },
  };
}
