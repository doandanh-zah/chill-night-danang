// Evidence level: CPU module. Real src/main.js handlers, Net, NetworkSession, loopback
// network service, Game constructor/handlers and MonsterAI. The DataConnection is an
// in-process stand-in: no WebRTC, ICE, TURN or wall-clock 9 minute run occurred here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness, settle, advance, advanceSafely, ghostCapture, warmup, faces, cues, fabric, until, expireIceSoon } from './lib/harness.mjs';
import { NetworkSession } from '../../src/web-demo/network/session.js';
import { NETWORK_VERSION } from '../../src/web-demo/network/protocol.js';

async function prep(t, names = ['host', 'guest'], options) {
  const h = await createHarness(options); t.after(() => h.close());
  const party = await h.party(names);
  await warmup(party);
  return { h, ...party, ids: Object.fromEntries(party.all.map((c) => [c.name, c.net.id])) };
}

function assertStillPlaying(guest, game, label) {
  assert.equal(guest.screen, null, `${label}: guest remains in the round`);
  assert.equal(guest.game, game, `${label}: same Game instance`);
  assert.equal(guest.net.closed, false, `${label}: Net stays open`);
  assert.equal(guest.net.hostConn.open, true, `${label}: a data link is open`);
}
const resumeAdmissions = (host) => host.net.transportTrace.filter((e) => e.reason === 'data-admitted' && e.resumed === true).length;
const framesSince = (mark, type) => fabric.frames.slice(mark).filter((f) => f.type === type);
function assertNoExitFrames(mark, label) {
  assert.equal(framesSince(mark, '_bye').length, 0, `${label}: no _bye`);
  assert.equal(framesSince(mark, 'reject').length, 0, `${label}: no reject`);
}

test('[CPU module] guest heartbeat ICE rotation resumes through the same Game with a canonical directed start', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => resumeAdmissions(host) === 1, 2000, 'resume admission');
  await settle(60);
  assertStillPlaying(guest, game, 'rotation');
  assertNoExitFrames(mark, 'rotation');
  const start = framesSince(mark, 'start')[0];
  assert.ok(start, 'host sent a directed start');
  assert.equal(start.message.network, NETWORK_VERSION);
  assert.equal(start.message.roundId, game.run.roundId);
  assert.equal(framesSince(mark, 'ready').length, 1, 'guest answered through the real same-round branch');
  assert.ok(framesSince(mark, 'go').length >= 1);
  assert.ok(framesSince(mark, 'mq_snapshot').length >= 1, 'directed full snapshot followed');
  assert.equal(host.net.counters.rejected, 0);
  assert.equal(guest.net.counters.rejected, 0);
  assert.equal(guest.run('lastTransportFailure'), null);
});

test('[CPU module] host heartbeat ICE rotation reaches the guest through _ice and resumes the same round', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  expireIceSoon(host.net);
  await host.net.session.heartbeat();
  await until(() => resumeAdmissions(host) >= 1, 2000, 'resume admission');
  await settle(60);
  assert.ok(framesSince(mark, '_ice').length >= 1, 'host notified the admitted guest');
  assertStillPlaying(guest, game, '_ice path');
  assertNoExitFrames(mark, '_ice path');
});

test('[CPU module] guest and host rotating in the same heartbeat cycle both resume without leaving', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  expireIceSoon(guest.net); expireIceSoon(host.net);
  await Promise.all([guest.net.session.heartbeat(), host.net.session.heartbeat()]);
  await until(() => resumeAdmissions(host) >= 1, 2000, 'resume admission');
  await settle(120);
  assertStillPlaying(guest, game, 'concurrent');
  assertNoExitFrames(mark, 'concurrent');
});

test('[CPU module] repeated rotations keep the round, revision monotonic, no resend-driven exits', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  let previous = game.run.revision;
  for (let i = 1; i <= 4; i++) {
    expireIceSoon(guest.net);
    await guest.net.session.heartbeat();
    await until(() => resumeAdmissions(host) === i, 2000, `resume ${i}`);
    await settle(60);
    advanceSafely(host.game, 0.5, 0.05); await settle(40);
    assert.ok(game.run.revision > previous, 'guest keeps taking newer authority snapshots');
    previous = game.run.revision;
  }
  assertStillPlaying(guest, game, 'repeated');
  assertNoExitFrames(mark, 'repeated');
});

test('[CPU module] a real link loss inside the 12 s grace resumes the same round', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  guest.net.hostConn.close();
  await until(() => resumeAdmissions(host) === 1, 5000, 'resume admission');
  await settle(60);
  assertStillPlaying(guest, game, 'link loss');
  assertNoExitFrames(mark, 'link loss');
  assert.equal(host.game.run.players[guest.net.id].connected, true);
});

test('[CPU module] a capture before rotation is not replayed by the directed start, snapshot or ready round-trip', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.deepEqual(faces(guest), [event.eventId]);
  const lives = host.game.run.teamLives;
  for (let i = 1; i <= 2; i++) {
    expireIceSoon(guest.net);
    await guest.net.session.heartbeat();
    await until(() => resumeAdmissions(host) === i, 2000, `resume ${i}`);
    await settle(80);
    advance(host.game, 0.5, 0.05, () => {}); await settle(40);
  }
  assert.deepEqual(faces(guest), [event.eventId], 'no second face');
  assert.equal(cues(guest, 'capture').length, 1, 'no second cue');
  assert.equal(host.game.run.teamLives, lives, 'no life spent by reconnect');
  assert.equal(guest.game.lifeEventReader.current().count, 1);
  assert.equal(host.game.run.lifeEvents.length, 1);
});

test('[CPU module] a capture missed during a link gap is primed silently; the next capture plays exactly once', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.hostConn.close();
  await settle(20);
  const missed = await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.run.lifeEvents.length, 0, 'guest has not seen it yet');
  fabric.connectFilter = null;
  await until(() => resumeAdmissions(host) === 1, 9000, 'resume admission');
  await settle(100);
  assert.equal(guest.game.run.lifeEvents.length, 1, 'ledger converged through the directed snapshot');
  assert.deepEqual(faces(guest), [], 'missed history does not scare after the fact');
  assert.equal(cues(guest, 'capture').length, 0);
  advanceSafely(host.game, 11, 0.25); await settle(40);
  const later = await ghostCapture(host, ids.guest, { guests });
  assert.notEqual(later.eventId, missed.eventId);
  assert.deepEqual(faces(guest), [later.eventId]);
  assert.equal(cues(guest, 'capture').length, 1);
});

test('[CPU module] action retransmit across a resume cannot spend again', async (t) => {
  const { host, guest } = await prep(t);
  const siteId = guest.game.anchors.cashSites[0].id;
  await guest.game.request({ kind: 'cash_pickup', cashSiteId: siteId });
  await settle(60);
  const sent = fabric.framesOfType('mq_action').at(-1);
  assert.ok(sent, 'real guest action reached the wire');
  const originalResult = fabric.framesOfType('mq_result').at(-1);
  assert.equal(originalResult.message.actionId, sent.message.actionId);
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => resumeAdmissions(host) === 1, 2000, 'resume admission');
  await settle(60);
  host.net.conns.get(guest.net.id).emit('data', structuredClone(sent.message));
  await settle(60);
  const retry = fabric.framesOfType('mq_result').at(-1);
  assert.equal(retry.message.actionId, sent.message.actionId);
  assert.deepEqual({ accepted: retry.message.accepted, reason: retry.message.reason }, { accepted: false, reason: 'action-replayed' });
  assert.equal(host.game.run.teamLives, 3);
});

test('[CPU module] NetworkSession with the shipped 600 s TTL and 90 s lease first refreshes ICE at the 540 s heartbeat', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_700_000_000_000 });
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const ice = () => ({ relayReady: true, iceServers: [], expiresAt: Date.now() + 600000 });
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname; calls.push({ path, at: Date.now() });
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path === '/readyz') return json({ ready: true, relayReady: true });
    if (path === '/api/ice') return json(ice());
    if (path === '/api/session/heartbeat') return json({ expiresAt: Date.now() + 90000 });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    return json({ network: NETWORK_VERSION, peerId: 'p', hostId: 'h', token: 't'.repeat(43), leaseMs: 90000, code: 'ABCDE', signal: { path: '/peerjs', key: 'k' }, signalToken: 's', ice: ice() });
  };
  const rotations = [];
  const session = new NetworkSession({ serviceUrl: 'https://fixture.example', gameplay: 'g', mapVersion: 'm', onIce: () => rotations.push(Date.now()) });
  const opened = Date.now();
  await session.open();
  t.after(() => session.close());
  for (let elapsed = 0; elapsed < 600000 && rotations.length === 0; elapsed += 15000) {
    t.mock.timers.tick(15000);
    for (let i = 0; i < 12; i++) await new Promise((done) => setImmediate(done));
  }
  assert.equal(rotations.length, 1);
  assert.equal(rotations[0] - opened, 540000, 'first rotation at exactly the 36th 15 s heartbeat');
  assert.equal(calls.filter((c) => c.path === '/api/ice').length, 1);
});
