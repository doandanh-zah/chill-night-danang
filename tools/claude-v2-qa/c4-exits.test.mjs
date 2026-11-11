// Evidence level: CPU module. Characterises every way an in-round guest can still be
// removed from a round at the checkpoint, through real Main/Net/NetworkSession/server.
// A pass means the stated behaviour was reproduced, not that the behaviour is desired.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness, settle, advance, advanceSafely, ghostCapture, warmup, faces, cues, fabric, until, expireIceSoon } from './lib/harness.mjs';
import { NETWORK_VERSION } from '../../src/web-demo/network/protocol.js';

async function prep(t, names = ['host', 'guest']) {
  const h = await createHarness(); t.after(() => h.close());
  const party = await h.party(names);
  await warmup(party);
  return { h, ...party, ids: Object.fromEntries(party.all.map((c) => [c.name, c.net.id])) };
}
const failure = (client) => client.run('lastTransportFailure');
const resumeAdmissions = (host) => host.net.transportTrace.filter((e) => e.reason === 'data-admitted' && e.resumed === true).length;
function failMemberCheck(t, respond = () => Promise.reject(new Error('fixture-service-outage'))) {
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).includes('/api/session/member-check') ? Promise.resolve().then(respond) : real(url, init));
  t.after(() => { globalThis.fetch = real; });
  return () => { globalThis.fetch = real; };
}

test('[CPU module] exit A: dead link plus three dropped resume attempts leaves through hostlost to the title screen', async (t) => {
  const { guest } = await prep(t);
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  const lost = guest.run("t('hostLost')");
  guest.net.hostConn.close();
  await until(() => guest.screen === 'title', 12000, 'exit');
  assert.equal(guest.title, lost);
  assert.equal(failure(guest).reason, 'host-recovery-exhausted');
  assert.equal(guest.game, null);
  assert.equal(guest.net, null);
});

test('[CPU module] exit B: a 401 heartbeat after the member is removed leaves through session-expired', async (t) => {
  const { host, guest, ids } = await prep(t);
  await host.net.session.removeMember(ids.guest);
  await guest.net.session.heartbeat();
  await until(() => guest.screen === 'title', 2000, 'exit');
  assert.equal(failure(guest).reason, 'session-expired');
  assert.equal(guest.title, guest.run("t('hostLost')"));
});

test('[CPU module] exit C, F1 documented limit: restarting the network service ends the round for every client despite healthy data links', async (t) => {
  const { h, host, guest } = await prep(t);
  assert.equal(guest.net.hostConn.open, true);
  await h.restartService();
  await guest.net.session.heartbeat();
  await host.net.session.heartbeat();
  await until(() => guest.screen === 'title' && host.screen === 'title', 2000, 'exit');
  assert.equal(failure(guest).reason, 'session-expired');
  assert.equal(failure(host).reason, 'session-expired');
});

test('[CPU module] exit D: a host-side close the guest cannot see expires the guest after the 12 s grace', async (t) => {
  const { host, guest, ids } = await prep(t);
  host.net.conns.get(ids.guest).severLocally();
  assert.equal(guest.net.hostConn.open, true, 'guest cannot observe the loss');
  await settle(12400);
  assert.equal(host.net.admissions.has(ids.guest), false, 'host dropped the admission after its grace');
  assert.equal(guest.screen, null, 'guest still believes it is playing until its next heartbeat');
  await guest.net.session.heartbeat();
  await until(() => guest.screen === 'title', 2000, 'exit');
  assert.equal(failure(guest).reason, 'session-expired');
});

test('[CPU module] exit E, F5 expected: a member-check outage during a real link loss is classified as service-unavailable, not unauthorized, and still ends the round fail-closed', async (t) => {
  const { host, guest, ids } = await prep(t);
  failMemberCheck(t);
  const mark = fabric.frames.length;
  guest.net.hostConn.close();
  await until(() => guest.screen === 'title', 12000, 'exit');
  assert.equal(failure(guest).reason, 'host-recovery-exhausted');
  const rejects = fabric.frames.slice(mark).filter((f) => f.type === 'reject').map((f) => f.reason);
  assert.equal(rejects.length, 3, `every bounded attempt is answered: ${rejects}`);
  assert.ok(rejects.every((reason) => reason === 'network-service-unavailable'), `resume rejections: ${rejects}`);
  assert.equal(host.game.run.players[ids.guest].connected, true, 'host still holds the seat while the guest has gone');
});

test('[CPU module] F5 expected: a transient member-check failure spends one attempt and a later attempt resumes the same Game', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game, mark = fabric.frames.length;
  const restore = failMemberCheck(t);
  guest.net.hostConn.close();
  await until(() => fabric.frames.slice(mark).some((f) => f.type === 'reject'), 5000, 'first refusal');
  restore();
  await until(() => resumeAdmissions(host) === 1, 9000, 'resume admission');
  await settle(60);
  assert.equal(fabric.frames.slice(mark).find((f) => f.type === 'reject').reason, 'network-service-unavailable');
  assert.equal(guest.screen, null);
  assert.equal(guest.game, game);
  assert.equal(guest.net.hostConn.open, true);
  assert.equal(failure(guest), null);
});

for (const [label, reason, respond] of [
  ['HTTP 503', 'network-service-unavailable', () => new Response('{}', { status: 503 })],
  ['HTTP 429', 'network-service-unavailable', () => new Response('{}', { status: 429 })],
  ['HTTP 403', 'unauthorized', () => new Response('{"error":"host-required"}', { status: 403 })],
  ['HTTP 401', 'unauthorized', () => new Response('{"error":"unauthorized"}', { status: 401 })],
  ['allowed:false', 'unauthorized', () => new Response('{"allowed":false}', { status: 200 })],
]) {
  test(`[CPU module] F5 expected: member-check ${label} on resume is reported as ${reason}`, async (t) => {
    const { guest } = await prep(t);
    failMemberCheck(t, respond);
    const mark = fabric.frames.length;
    guest.net.hostConn.close();
    await until(() => fabric.frames.slice(mark).some((f) => f.type === 'reject'), 5000, 'first refusal');
    assert.equal(fabric.frames.slice(mark).find((f) => f.type === 'reject').reason, reason);
  });
}

test('[CPU module] no exit: the same service outage during a healthy make-before-break rotation keeps the guest playing', async (t) => {
  const { host, guest } = await prep(t);
  const game = guest.game;
  failMemberCheck(t);
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await settle(1400);
  assert.equal(guest.screen, null);
  assert.equal(guest.game, game);
  assert.equal(guest.net.hostConn.open, true);
  assert.ok(guest.net.transportTrace.some((e) => e.reason === 'resume-attempt-failed'), 'resume attempts were refused');
  assert.equal(resumeAdmissions(host), 0);
});

test('[CPU module] exit F: a mismatched stamped header still leaves, with the version message rather than the started one', async (t) => {
  const { host, guest } = await prep(t);
  fabric.transform = (wire, from) => (wire.t === 'start' && from === host.net.id ? { ...wire, network: 'cnd-internet-0' } : wire);
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => guest.screen === 'title', 2000, 'exit');
  assert.notEqual(guest.title, guest.run("t('errStarted')"));
  assert.equal(failure(guest).applicationReject, 'version-mismatch');
  assert.ok(fabric.framesOfType('_bye').length >= 1, 'guest announces its leave');
});

test('[CPU module] only the host Again button returns a guest to the actual lobby', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  for (const victim of [ids.host, ids.guest, ids.host]) await ghostCapture(host, victim, { guests });
  await until(() => host.screen === 'end', 2000, 'host end panel');
  await until(() => guest.screen === 'end', 2000, 'guest end panel');
  host.el('btn-again').onclick();
  await until(() => guest.screen === 'lobby', 2000, 'guest lobby');
  assert.equal(guest.game, null);
  assert.equal(host.screen, 'lobby');
});

test('[CPU module] a guest that missed the final snapshot converges to the end panel on resume, silently', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  await ghostCapture(host, ids.host, { guests });
  await ghostCapture(host, ids.guest, { guests });
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.hostConn.close();
  await settle(20);
  const facesBefore = faces(guest).length;
  await ghostCapture(host, ids.guest, { guests });
  assert.notEqual(guest.game.run.phase, 'lost');
  fabric.connectFilter = null;
  await until(() => guest.screen === 'end', 9000, 'guest end panel');
  assert.equal(guest.game.run.lifeEvents.length, 3);
  assert.equal(faces(guest).length, facesBefore, 'missed final life is not replayed as a jumpscare');
  assert.equal(guest.game.finalCapturePresented, false);
});

test('[CPU module] F2 expected: a guest resuming after the host pressed Again is replayed into the current lobby and can play the next round', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  await ghostCapture(host, ids.host, { guests });
  await ghostCapture(host, ids.guest, { guests });
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.hostConn.close();
  await settle(20);
  await ghostCapture(host, ids.host, { guests });
  await until(() => host.screen === 'end', 3000, 'host end panel');
  host.el('btn-again').onclick();
  assert.equal(host.run('activeRoundId'), null);
  const mark = fabric.frames.length;
  fabric.connectFilter = null;
  await until(() => resumeAdmissions(host) === 1, 9000, 'resume admission');
  await until(() => guest.screen === 'lobby', 3000, 'guest reaches the lobby');
  const delivered = fabric.frames.slice(mark).filter((f) => ['start', 'go', 'lobby', 'lobbyback', 'mq_snapshot'].includes(f.type));
  assert.deepEqual(delivered.map((f) => f.type), ['lobbyback', 'lobby'], 'lobby transition first, then the roster, and no stale round state');
  const lobby = delivered[1].message;
  assert.equal(lobby.network, NETWORK_VERSION);
  assert.equal(lobby.mapVersion, guest.net.mapVersion);
  assert.deepEqual(new Set(lobby.roster.map((p) => p.id)), new Set([ids.host, ids.guest]));
  assert.equal(guest.game, null, 'the dead round is gone');
  assert.equal(guest.net.closed, false);
  assert.equal(guest.net.hostConn.open, true);
  assert.equal(failure(guest), null);
  host.el('btn-start').onclick();
  await until(() => host.game?.started && guest.game?.started, 8000, 'next round started on both');
  assert.equal(guest.game.run.roundId, host.game.run.roundId);
  assert.equal(guest.game.run.teamLives, 3, 'fresh lives, not the stale one');
});

test('[CPU module] F3 expected: a live capture during a pending healthy rotation is presented once and not re-presented', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.recoverHost();
  assert.equal(guest.game.lifePresentationNeedsPrime, false, 'a healthy rotation does not prime');
  assert.equal(guest.net.hostConn.open, true, 'old data link is still healthy and delivering');
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.run.lifeEvents.at(-1).eventId, event.eventId, 'event was received live on the healthy link');
  assert.deepEqual(faces(guest), [event.eventId], 'face');
  assert.equal(cues(guest, 'capture').length, 1, 'cue');
  host.game.publish();
  await settle(40);
  assert.deepEqual(faces(guest), [event.eventId], 'a later snapshot does not replay it');
  assert.equal(cues(guest, 'capture').length, 1);
});

test('[CPU module] F3 expected: a completed healthy rotation leaves a jumpscare on screen running', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.capture.active, true);
  const game = guest.game, cancels = guest.captureView.cancels, mark = fabric.frames.length;
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => resumeAdmissions(host) === 1, 2000, 'resume admission');
  await settle(60);
  assert.equal(guest.captureView.cancels, cancels, 'not cancelled');
  assert.equal(guest.game.capture.active, true);
  assert.equal(guest.game, game);
  assert.equal(guest.screen, null);
  assert.deepEqual(faces(guest), [event.eventId], 'resume does not start a second face');
  assert.equal(cues(guest, 'capture').length, 1);
  assert.equal(fabric.frames.slice(mark).filter((f) => f.type === '_bye').length, 0);
});

test('[CPU module] F3 expected, boundary: a link that dies while a replacement is pending still primes silently, and the next capture plays once', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.recoverHost();
  guest.net.hostConn.close();
  assert.equal(guest.game.lifePresentationNeedsPrime, true, 'a real gap primes');
  const missed = await ghostCapture(host, ids.guest, { guests: [] });
  fabric.connectFilter = null;
  await until(() => resumeAdmissions(host) === 1, 9000, 'resume admission');
  await settle(100);
  assert.equal(guest.game.run.lifeEvents.at(-1).eventId, missed.eventId, 'ledger converged');
  assert.deepEqual(faces(guest), [], 'missed history does not scare after the fact');
  assert.equal(cues(guest, 'capture').length, 0);
  const later = await ghostCapture(host, ids.guest, { guests });
  assert.deepEqual(faces(guest), [later.eventId]);
  assert.equal(cues(guest, 'capture').length, 1);
});

test('[CPU module] directed starts stay canonical for every resumed round message', async (t) => {
  const { host, guest } = await prep(t);
  const mark = fabric.frames.length;
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => resumeAdmissions(host) === 1, 2000, 'resume admission');
  await settle(60);
  const start = fabric.frames.slice(mark).find((f) => f.type === 'start');
  assert.equal(start.message.network, NETWORK_VERSION);
  assert.equal(start.message.gameplay, guest.net.gameplayVersion);
  assert.equal(start.message.mapVersion, guest.net.mapVersion);
  assert.equal(guest.run('lastTransportFailure'), null);
});
