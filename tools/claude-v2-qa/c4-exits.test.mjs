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
function failMemberCheck(t) {
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).includes('/api/session/member-check') ? Promise.reject(new Error('fixture-service-outage')) : real(url, init));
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

test('[CPU module] exit C: restarting the network service ends the round for every client despite healthy data links', async (t) => {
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

test('[CPU module] exit E: a member-check service outage during a real link loss is reported to the guest as unauthorized and ends the round', async (t) => {
  const { host, guest, ids } = await prep(t);
  failMemberCheck(t);
  const mark = fabric.frames.length;
  guest.net.hostConn.close();
  await until(() => guest.screen === 'title', 12000, 'exit');
  assert.equal(failure(guest).reason, 'host-recovery-exhausted');
  const rejects = fabric.frames.slice(mark).filter((f) => f.type === 'reject').map((f) => f.reason);
  assert.ok(rejects.length >= 1);
  assert.ok(rejects.every((reason) => reason === 'unauthorized'), `resume rejections: ${rejects}`);
  assert.equal(host.game.run.players[ids.guest].connected, true, 'host still holds the seat while the guest has gone');
});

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

test('[CPU module] FINDING F2: a guest resuming after the host pressed Again receives nothing and is left in a dead round', async (t) => {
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
  fabric.connectFilter = null;
  await until(() => resumeAdmissions(host) === 1, 9000, 'resume admission');
  const mark = fabric.frames.length;
  await settle(1200);
  const delivered = fabric.frames.slice(mark).filter((f) => ['start', 'go', 'lobby', 'lobbyback', 'mq_snapshot'].includes(f.type)).map((f) => f.type);
  assert.deepEqual(delivered, [], 'host sends nothing to the resumed guest');
  assert.equal(guest.screen, null, 'guest stays on a round screen, not the lobby or title');
  assert.notEqual(guest.game, null);
  assert.equal(guest.game.finished, false);
  assert.equal(guest.game.run.phase, 'explore');
  assert.equal(guest.game.run.teamLives, 1, 'guest still shows a life the host round no longer has');
  assert.equal(guest.net.hostConn.open, true, 'link is healthy so no hostlost ever fires');
});

test('[CPU module] FINDING F3: a live capture on the first snapshot after a healthy rotation starts is silently primed', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  fabric.connectFilter = (from, to, metadata) => (metadata?.resume ? 'drop' : undefined);
  guest.net.recoverHost();
  assert.equal(guest.game.lifePresentationNeedsPrime, true);
  assert.equal(guest.net.hostConn.open, true, 'old data link is still healthy and delivering');
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.run.lifeEvents.at(-1).eventId, event.eventId, 'event was received live on the healthy link');
  assert.deepEqual(faces(guest), [], 'no face');
  assert.equal(cues(guest, 'capture').length, 0, 'no cue');
});

test('[CPU module] FINDING F3b: a rotation cancels a jumpscare already on screen', async (t) => {
  const { host, guest, guests, ids } = await prep(t);
  await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.capture.active, true);
  const cancels = guest.captureView.cancels;
  expireIceSoon(guest.net);
  await guest.net.session.heartbeat();
  await until(() => resumeAdmissions(host) === 1, 2000, 'resume admission');
  await settle(60);
  assert.ok(guest.captureView.cancels > cancels);
  assert.equal(guest.game.capture.active, false);
  assert.equal(guest.screen, null);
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
