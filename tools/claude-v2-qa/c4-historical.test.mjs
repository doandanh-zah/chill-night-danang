// Evidence level: CPU module, HISTORICAL SOURCE. Complete src, server and map data
// extracted from d554c53, the checkpoint these findings were reproduced on. Characterizes
// behaviour that 32eb4b0 (F2, F5) and 963b1c7 (F3) later corrected. A pass here means the
// old defect is still reproducible at the old commit, not that the current source has it.
// Expected behaviour on the current source lives in c4-exits.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness, settle, ghostCapture, warmup, faces, cues, fabric, until, expireIceSoon } from './lib/harness.mjs';
import { pinnedTree } from './lib/pinned-tree.mjs';

const OLD = 'd554c53d7d8067fc8e85d1569ea400967f9f1a10';
const oldRoot = () => pinnedTree(OLD, ['src', 'server', 'public/assets/data', 'package.json']);
const failure = (client) => client.run('lastTransportFailure');
const resumeAdmissions = (host) => host.net.transportTrace.filter((e) => e.reason === 'data-admitted' && e.resumed === true).length;

async function prep(t) {
  const root = oldRoot();
  const h = await createHarness({ root, serviceRoot: root }); t.after(() => h.close());
  const party = await h.party(['host', 'guest']);
  await warmup(party);
  return { h, ...party, ids: Object.fromEntries(party.all.map((c) => [c.name, c.net.id])) };
}

test('[CPU module, historical d554c53] FINDING F2: a guest resuming after the host pressed Again receives nothing and is left in a dead round', async (t) => {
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

test('[CPU module, historical d554c53] FINDING F3: a live capture on the first snapshot after a healthy rotation starts is silently primed', async (t) => {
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

test('[CPU module, historical d554c53] FINDING F3b: a rotation cancels a jumpscare already on screen', async (t) => {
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

test('[CPU module, historical d554c53] FINDING F5: a member-check service outage during a real link loss is reported to the guest as unauthorized and ends the round', async (t) => {
  const { host, guest, ids } = await prep(t);
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).includes('/api/session/member-check') ? Promise.reject(new Error('fixture-service-outage')) : real(url, init));
  t.after(() => { globalThis.fetch = real; });
  const mark = fabric.frames.length;
  guest.net.hostConn.close();
  await until(() => guest.screen === 'title', 12000, 'exit');
  assert.equal(failure(guest).reason, 'host-recovery-exhausted');
  const rejects = fabric.frames.slice(mark).filter((f) => f.type === 'reject').map((f) => f.reason);
  assert.ok(rejects.length >= 1);
  assert.ok(rejects.every((reason) => reason === 'unauthorized'), `resume rejections: ${rejects}`);
  assert.equal(host.game.run.players[ids.guest].connected, true, 'host still holds the seat while the guest has gone');
});
