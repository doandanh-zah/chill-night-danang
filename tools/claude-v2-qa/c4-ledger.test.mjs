// Evidence level: CPU module. Real GameAuthority, real generated anchors, real
// S03 validators and reader. No Net, Main, renderer or audio is involved here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAuthorityEnv } from './lib/harness.mjs';
import { LIFE_EVENT_REASONS, MIQUANG_VERSION, TEAM_LIVES } from '../../src/miquang/contract.js';

const env = await loadAuthorityEnv();
const { GameAuthority, anchors, world, modules, validators } = env;
const { network, economy, ritual, street } = modules;
const IDS = ['actor-a', 'actor-b', 'actor-c'];
let serial = 0;

function round(ids = IDS) {
  const roundId = `c4-ledger-round-${++serial}`;
  const authority = new GameAuthority({ seed: 7, roundId, playerIds: ids, anchors, world, modules: { economy, ritual, street, network } });
  for (const p of Object.values(authority.run.players)) Object.assign(p, { x: anchors.spawn?.x ?? 0, z: anchors.spawn?.z ?? 0, yaw: 0, pitch: 0, flash: true, speed: 0, poseSeq: 0 });
  authority.tick(0);
  return { authority, roundId, sectionValidators: validators(ids) };
}
const stepPast = (authority, seconds) => { const dt = 0.25; for (let i = 0; i < seconds / dt; i++) authority.tick(dt); };
function lose(authority, eventId, actorId, reason = 'ghost_capture') { return authority.loseTeamLife({ eventId, actorId, reason, at: authority.now }); }
const GRACE = 11;

function threeLossSnapshots() {
  const r = round(), snaps = [];
  const take = () => snaps.push(network.makeSnapshotEnvelope(r.authority.snapshot()));
  take();
  assert.equal(lose(r.authority, 'loss-1', 'actor-a').accepted, true); take(); stepPast(r.authority, GRACE);
  assert.equal(lose(r.authority, 'loss-2', 'actor-b', 'convoy_hit').accepted, true); take(); stepPast(r.authority, GRACE);
  assert.equal(lose(r.authority, 'loss-3', 'actor-a').accepted, true); take();
  return { ...r, snaps };
}

test('[CPU module] accepted losses append exactly-keyed events in remaining order, final event retained at terminal', () => {
  const { authority } = round();
  assert.deepEqual(authority.run.lifeEvents, []);
  for (const [i, [id, actor]] of [['e1', 'actor-a'], ['e2', 'actor-b'], ['e3', 'actor-c']].entries()) {
    const at = authority.now, result = lose(authority, id, actor);
    assert.equal(result.accepted, true);
    assert.deepEqual(authority.run.lifeEvents[i], { eventId: id, actorId: actor, reason: 'ghost_capture', remaining: TEAM_LIVES - i - 1, at });
    assert.equal(authority.run.lifeEvents.length, TEAM_LIVES - authority.run.teamLives);
    if (i < 2) stepPast(authority, GRACE);
  }
  assert.equal(authority.run.phase, 'lost');
  assert.equal(authority.snapshot().lifeEvents.at(-1).remaining, 0);
});

test('[CPU module] replayed penalty ID spends no life and appends nothing, even after the grace window', () => {
  const { authority } = round();
  assert.equal(lose(authority, 'once', 'actor-a').accepted, true);
  stepPast(authority, GRACE);
  const lives = authority.run.teamLives, revision = authority.run.revision, ledger = JSON.stringify(authority.run.lifeEvents);
  const replay = lose(authority, 'once', 'actor-a');
  assert.deepEqual({ accepted: replay.accepted, reason: replay.reason }, { accepted: false, reason: 'event_replayed' });
  assert.equal(authority.run.teamLives, lives);
  assert.equal(authority.run.revision, revision);
  assert.equal(JSON.stringify(authority.run.lifeEvents), ledger);
});

test('[CPU module] grace-protected, wrong-time, unknown-reason, unknown-actor and post-terminal penalties do not append', () => {
  const { authority } = round();
  assert.equal(lose(authority, 'first', 'actor-a').accepted, true);
  const rejected = [
    () => lose(authority, 'grace', 'actor-a'),
    () => authority.loseTeamLife({ eventId: 'late', actorId: 'actor-b', reason: 'ghost_capture', at: authority.now - 1 }),
    () => lose(authority, 'bad-reason', 'actor-b', 'teleport_trap'),
    () => lose(authority, 'bad-actor', 'nobody'),
  ];
  for (const attempt of rejected) { assert.equal(attempt().accepted, false); assert.equal(authority.run.lifeEvents.length, 1); assert.equal(authority.run.teamLives, 2); }
  stepPast(authority, GRACE); lose(authority, 'second', 'actor-b'); stepPast(authority, GRACE); lose(authority, 'third', 'actor-c');
  assert.equal(authority.run.teamLives, 0);
  stepPast(authority, GRACE);
  assert.equal(lose(authority, 'after-end', 'actor-a').accepted, false);
  assert.equal(authority.run.lifeEvents.length, 3);
});

test('[CPU module] a guest action cannot carry or request a life event through the real host gate', async () => {
  const { authority, roundId } = round();
  const gate = network.createHostActionGate({ roundId, getRun: () => authority.run, actorForPeer: (p) => (authority.run.players[p] ? p : null),
    buildContext: (actor) => ({ roundId, now: authority.now, playerPos: { x: 0, z: 0 }, alivePlayers: IDS }),
    applyAction: () => ({ accepted: false, reason: 'unreached' }), payloadValidators: network.createPayloadValidators() });
  const forged = [
    { t: 'mq_action', version: MIQUANG_VERSION, roundId, actionId: 'a:1', kind: 'life_loss_requested', reason: 'ghost_capture' },
    { t: 'mq_action', version: MIQUANG_VERSION, roundId, actionId: 'a:2', kind: 'ghost_capture', eventId: 'x' },
    { t: 'mq_action', version: MIQUANG_VERSION, roundId, actionId: 'a:3', kind: 'cash_pickup', cashSiteId: 'c', lifeEvents: [{ eventId: 'x' }] },
    { t: 'mq_action', version: MIQUANG_VERSION, roundId, actionId: 'a:4', kind: 'cash_pickup', cashSiteId: 'c', teamLives: 0, expectedRevision: 1 },
  ];
  for (const message of forged) {
    const result = await gate.dispatch('actor-b', message);
    assert.equal(result.accepted, false, `${message.kind} must be refused`);
  }
  assert.equal(authority.run.teamLives, 3);
  assert.equal(authority.run.lifeEvents.length, 0);
});

test('[CPU module] the wire validator rejects every malformed ledger shape', () => {
  const { snaps, roundId, sectionValidators } = threeLossSnapshots();
  const base = snaps[3];
  const check = (mutate) => { const s = structuredClone(base); mutate(s); return network.validateSnapshotEnvelope(s, { roundId, sectionValidators }); };
  assert.equal(check(() => {}).accepted, true, 'unmodified real terminal snapshot is valid');
  const cases = {
    'missing lifeEvents': (s) => delete s.lifeEvents,
    'non-array': (s) => { s.lifeEvents = {}; },
    'length differs from lives': (s) => { s.lifeEvents.pop(); },
    'more than three': (s) => { s.lifeEvents.push({ ...s.lifeEvents[0], eventId: 'x4' }); },
    'duplicate eventId': (s) => { s.lifeEvents[1].eventId = s.lifeEvents[0].eventId; },
    'unknown actor': (s) => { s.lifeEvents[0].actorId = 'nobody'; },
    'unknown reason': (s) => { s.lifeEvents[0].reason = 'monster_touch'; },
    'remaining out of order': (s) => { s.lifeEvents[0].remaining = 0; },
    'extra key': (s) => { s.lifeEvents[0].x = 1; },
    'missing key': (s) => { delete s.lifeEvents[0].at; },
    'nan time': (s) => { s.lifeEvents[0].at = null; },
    'negative time': (s) => { s.lifeEvents[0].at = -1; },
    'decreasing time': (s) => { s.lifeEvents[2].at = 0; s.lifeEvents[1].at = 5; },
    'future time': (s) => { s.lifeEvents[2].at = s.elapsed * 1000 + 1; },
    'teamLives disagrees': (s) => { s.teamLives = 1; },
  };
  for (const [name, mutate] of Object.entries(cases)) assert.equal(check(mutate).accepted, false, name);
  assert.equal(LIFE_EVENT_REASONS.length, 3);
});

function makeReader(roundId, local = 'actor-a', ids = IDS) { return network.createLifeEventReader({ hostPeerId: 'host-peer', roundId, localActorId: local, playerIds: ids }); }

test('[CPU module] reader: first receive primes silently, later entries once in ledger order, captureEvents local ghost only', () => {
  const { snaps, roundId } = threeLossSnapshots();
  const reader = makeReader(roundId);
  const first = reader.receive('host-peer', snaps[1]);
  assert.deepEqual({ accepted: first.accepted, primed: first.primed, events: first.events.length }, { accepted: true, primed: true, events: 0 }, 'historical entry is not played');
  const second = reader.receive('host-peer', snaps[2]);
  assert.deepEqual(second.events.map((e) => e.eventId), ['loss-2']);
  assert.equal(second.captureEvents.length, 0, 'convoy_hit is not a capture');
  const third = reader.receive('host-peer', snaps[3]);
  assert.deepEqual(third.events.map((e) => e.eventId), ['loss-3']);
  assert.deepEqual(third.captureEvents.map((e) => e.eventId), ['loss-3']);
  const other = makeReader(roundId, 'actor-c');
  other.receive('host-peer', snaps[0]);
  assert.deepEqual(other.receive('host-peer', snaps[3]).events.map((e) => e.eventId), ['loss-1', 'loss-2', 'loss-3'], 'three appended at once are emitted in order');
  assert.equal(other.current().count, 3);
});

test('[CPU module] reader refuses replayed revision, regressing clock, rewritten history, wrong host, wrong round and roster drift', () => {
  const { snaps, roundId } = threeLossSnapshots();
  const reader = makeReader(roundId);
  reader.prime('host-peer', snaps[2]);
  const before = reader.current();
  assert.equal(reader.receive('host-peer', snaps[2]).reason, 'snapshot-replayed');
  assert.equal(reader.receive('host-peer', snaps[1]).reason, 'snapshot-replayed');
  assert.equal(reader.receive('intruder', snaps[3]).reason, 'unauthorized-host');
  const rewritten = structuredClone(snaps[3]); rewritten.lifeEvents[0].eventId = 'forged-first';
  assert.equal(reader.receive('host-peer', rewritten).reason, 'life-event-history-rewritten');
  const regressed = structuredClone(snaps[3]); regressed.elapsed = 0.25; regressed.lifeEvents.forEach((e) => { e.at = 0; });
  assert.equal(reader.receive('host-peer', regressed).accepted, false);
  const wrongRound = structuredClone(snaps[3]); wrongRound.roundId = 'c4-other-round-id';
  assert.equal(reader.receive('host-peer', wrongRound).accepted, false);
  const roster = makeReader(roundId, 'actor-a', ['actor-a', 'actor-b']);
  assert.equal(roster.receive('host-peer', snaps[0]).reason, 'life-event-roster-mismatch');
  assert.deepEqual(reader.current(), before, 'no refused input moved the cursor');
  const after = reader.receive('host-peer', snaps[3]);
  assert.deepEqual(after.events.map((e) => e.eventId), ['loss-3'], 'a refused high revision does not poison later valid traffic');
});

test('[CPU module] explicit prime requires a fresh projection; beginRound is the only round reset and close is final', () => {
  const { snaps, roundId } = threeLossSnapshots();
  const reader = makeReader(roundId);
  reader.receive('host-peer', snaps[1]);
  assert.equal(reader.prime('host-peer', snaps[1]).reason, 'snapshot-replayed', 'a cached projection cannot satisfy prime');
  const fresh = reader.prime('host-peer', snaps[2]);
  assert.deepEqual({ accepted: fresh.accepted, primed: fresh.primed, events: fresh.events.length }, { accepted: true, primed: true, events: 0 });
  assert.deepEqual(reader.receive('host-peer', snaps[3]).events.map((e) => e.eventId), ['loss-3']);
  assert.equal(reader.beginRound(roundId), false, 'same round cannot be reset');
  reader.close();
  assert.equal(reader.receive('host-peer', snaps[3]).reason, 'closed');
  assert.equal(reader.beginRound('c4-other-round-id'), false);
});

test('[CPU module] full snapshot receiver: invalid high revision does not advance, wrong host and rewritten history are refused', () => {
  const { snaps, roundId, sectionValidators } = threeLossSnapshots();
  const receiver = network.createSnapshotReceiver({ hostPeerId: 'host-peer', roundId, sectionValidators });
  assert.equal(receiver.receive('host-peer', snaps[1]).accepted, true);
  const invalid = structuredClone(snaps[3]); invalid.lifeEvents[2].actorId = 'nobody';
  assert.equal(receiver.receive('host-peer', invalid).accepted, false);
  assert.equal(receiver.receive('intruder', snaps[2]).reason, 'unauthorized-host');
  const rewrite = structuredClone(snaps[2]); rewrite.lifeEvents[0].reason = 'convoy_hit';
  assert.equal(receiver.receive('host-peer', rewrite).reason, 'life-event-history-rewritten');
  assert.equal(receiver.receive('host-peer', snaps[2]).accepted, true, 'valid traffic still advances after refusals');
  assert.equal(receiver.receive('host-peer', snaps[2]).reason, 'snapshot-replayed');
});
