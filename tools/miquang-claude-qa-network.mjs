// S03 envelope/gate behaviour. Data-only; no sockets, no microphones, no second device.
import { Suite, load, assert, eq, blocked } from './miquang-claude-qa-lib.mjs';
export const suite = new Suite('network');
const ROUND = 'round-qa-network';
const opts = { requires: ['network'], fixture: 'Scripted in-process peers; no network, not physical-device evidence' };
const net = () => load('network');
const validators = async () => (await net()).createPayloadValidators();
async function fixture() {
  const { MIQUANG_VERSION: VERSION } = await load('network', 'src/miquang/contract.js');
  return {
    version: VERSION,
    buy: (id, extra = {}) => ({ t: 'mq_action', version: VERSION, roundId: ROUND, actionId: id, kind: 'shop_buy', shopId: 'shop-1', itemId: 'bottled_water', qty: 1, expectedRevision: 0, ...extra }),
    // Domain sections are intentionally permissive in these envelope-only cases.
    snap: (patch = {}) => ({ t: 'mq_snapshot', version: VERSION, roundId: ROUND, revision: 5, phase: 'explore', teamLives: 3, elapsed: 0, lifeEvents: [], economy: {}, ritual: {}, street: {}, players: { p1: { id: 'p1' } }, ...patch }),
  };
}

async function gate(applyAction, more = {}) {
  const m = await net(), { version, buy } = await fixture(); const run = { version, roundId: ROUND, revision: 0, phase: 'explore', teamLives: 3 }; const applied = [];
  const g = m.createHostActionGate({ roundId: ROUND, getRun: () => run, actorForPeer: p => ({ peerA: 'p1', peerB: 'p2' })[p], buildContext: () => ({ roundId: ROUND, now: 1, playerPos: { x: 0, z: 0 }, alivePlayers: ['p1', 'p2'] }),
    applyAction: applyAction ?? (async (actor, action) => { applied.push([actor, action.actionId]); run.revision++; return { accepted: true }; }), payloadValidators: await validators(), ...more });
  return { g, run, applied, buy };
}
suite.case('N01', 'Replayed packet is applied once per actor', { ...opts, severity: 'critical' }, async () => {
  const { g, applied, buy } = await gate();
  const first = await g.dispatch('peerA', buy('a1')); assert(first.accepted, 'first accepted', first);
  const again = await g.dispatch('peerA', buy('a1')); eq(again.reason, 'action-replayed', 'replay refused by actor ledger');
  eq(applied.length, 1, 'applied once');
  const other = await g.dispatch('peerB', buy('a1')); assert(other.accepted, 'action ids are per-actor', other);
});
suite.case('N02', 'Client cannot author identity, position, time, money or lives', { ...opts, severity: 'critical' }, async () => {
  const { g, applied, buy } = await gate();
  for (const key of ['actorId', 'x', 'z', 'now', 'wallet', 'balance', 'teamLives', 'context', 'position', 'revision']) {
    const r = await g.dispatch('peerA', buy(`f-${key}`, { [key]: 1 })); eq(r.reason, 'client-authority-field', `${key} refused as authority field`);
  }
  eq(applied.length, 0, 'none applied');
});
suite.case('N03', 'Unknown peer and over-limit ledgers fail closed', { ...opts, severity: 'high' }, async () => {
  const { g, applied, buy } = await gate(undefined, { maxActionsPerActor: 3 });
  eq((await g.dispatch('stranger', buy('s1'))).reason, 'unauthorized-peer', 'unknown peer refused');
  for (let i = 0; i < 3; i++) await g.dispatch('peerA', buy(`l${i}`));
  const r = await g.dispatch('peerA', buy('l4')); eq(r.reason, 'action-ledger-full', 'saturates closed');
  eq(applied.length, 3, 'nothing beyond the limit applied');
});
suite.case('N04', 'Snapshot schema: one life integer 0..3, no per-player lives, ≤8 players', { ...opts, severity: 'critical' }, async () => {
  const m = await net(), ok = () => true, sectionValidators = { players: ok, economy: ok, ritual: ok, street: ok };
  const { snap } = await fixture();
  const check = s => m.validateSnapshotEnvelope(s, { roundId: ROUND, sectionValidators });
  assert(check(snap()).accepted, 'valid snapshot', check(snap()));
  eq(check(snap({ teamLives: 4 })).reason, 'invalid-team-lives', '4 lives refused');
  eq(check(snap({ teamLives: 0 })).reason, 'invalid-team-lives', 'zero lives requires phase lost');
  eq(check(snap({ players: { p1: { id: 'p1', lives: 3 } } })).reason, 'invalid-snapshot-players', 'per-player lives refused');
  const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, { id: `p${i}` }]));
  eq(check(snap({ players: nine })).reason, 'invalid-snapshot-players', '9 players refused');
  assert(!check({ ...snap(), sdp: 'v=0' }).accepted, 'no SDP/secrets in snapshot');
});
suite.case('N05', 'Snapshot receiver trusts only the host and only rising revisions', { ...opts, severity: 'high' }, async () => {
  const m = await net(), ok = () => true, sectionValidators = { players: ok, economy: ok, ritual: ok, street: ok };
  const { snap: snapshot } = await fixture(), snap = revision => snapshot({ revision });
  const rx = m.createSnapshotReceiver({ hostPeerId: 'host', roundId: ROUND, sectionValidators });
  assert(rx.receive('host', snap(5)).accepted, 'host accepted');
  eq(rx.receive('other', snap(6)).reason, 'unauthorized-host', 'non-host refused');
  eq(rx.receive('host', snap(5)).reason, 'snapshot-replayed', 'repeat revision refused');
  eq(rx.receive('host', snap(4)).reason, 'snapshot-replayed', 'older revision refused');
  assert(rx.receive('host', snap(6)).accepted, 'newer accepted');
});

suite.case('N06', 'Incompatible action/run/snapshot versions and missing life-ledger fields fail closed', { ...opts, severity: 'critical' }, async () => {
  const { g, applied, buy, run } = await gate(), { snap, version: current } = await fixture(), m = await net();
  const ok = () => true, sectionValidators = { players: ok, economy: ok, ritual: ok, street: ok };
  for (const version of ['cnd-mi-quang-1', 'qa-unsupported-version', undefined]) {
    assert(version !== current, 'negative version must differ from current contract');
    const action = buy('retry', { version }), snapshot = snap({ version });
    if (version === undefined) { delete action.version; delete snapshot.version; }
    eq((await g.dispatch('peerA', action)).reason, 'gameplay-version-mismatch', 'action version refused');
    eq(m.validateRunHeader({ ...run, version }, ROUND).reason, 'gameplay-version-mismatch', 'run version refused');
    eq(m.validateSnapshotEnvelope(snapshot, { sectionValidators }).reason, version === undefined ? 'invalid-snapshot-envelope' : 'gameplay-version-mismatch', 'snapshot version/header refused');
  }
  eq(applied.length, 0, 'incompatible versions never reach host commit');
  assert((await g.dispatch('peerA', buy('retry'))).accepted, 'current-version retry with same id accepted');
  eq(applied.length, 1, 'only current action committed');
  for (const key of ['elapsed', 'lifeEvents']) {
    const incomplete = snap(); delete incomplete[key];
    eq(m.validateSnapshotEnvelope(incomplete, { sectionValidators }).reason, 'invalid-snapshot-envelope', `missing ${key} refused`);
  }
  eq(m.validateSnapshotEnvelope(snap({ teamLives: 2 }), { sectionValidators }).reason, 'invalid-snapshot-life-events', 'life count without ledger refused');
  assert(m.validateSnapshotEnvelope(snap(), { sectionValidators }).accepted, 'complete current snapshot still accepted');
});
