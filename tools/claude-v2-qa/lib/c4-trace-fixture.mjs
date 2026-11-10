// Fixture for the browser assessment: the two page traces of a coherent three-capture
// round, in the shapes the S04 observer and the C4 tracker produce. Not browser evidence.
export const LEDGER = Object.freeze([
  { eventId: 'e1', actorId: 'host', reason: 'ghost_capture', remaining: 2, at: 30000 },
  { eventId: 'e2', actorId: 'guest', reason: 'ghost_capture', remaining: 1, at: 50000 },
  { eventId: 'e3', actorId: 'guest', reason: 'ghost_capture', remaining: 0, at: 78000 },
]);

export function presentedEvents(faces) {
  return faces.flatMap((eventId, i) => [{ kind: 'face-start', eventId, epochMs: 1000 + i }, { kind: 'capture-audio-count', count: i + 1, eventId, epochMs: 1000 + i }]);
}

export function makeTrace(id, faces) {
  return { id, events: presentedEvents(faces), latest: { lifeEvents: LEDGER.map((entry) => ({ ...entry })) }, captureCueCount: faces.length, gameInstanceStable: true, leftRound: false, errors: [], transport: [], presentationGaps: [] };
}

export function passingTrace() {
  const host = makeTrace('host', ['e1']);
  host.transport = [{ reason: 'data-admitted', resumed: true, at: 60000 }];
  return { host, guest: makeTrace('guest', ['e2', 'e3']), startedAtMs: 0 };
}
