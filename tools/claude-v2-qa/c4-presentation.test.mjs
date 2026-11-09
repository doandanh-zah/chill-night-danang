// Evidence level: CPU module. Complete src/main.js handlers in a VM per client, real
// Net/NetworkSession/server, real Game constructor and handlers, real MonsterAI and
// createCaptureSignal. The capture view has no WebGL and audio output is a spy, so
// this establishes routing and counts, not visibility, shaders or audible sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness, settle, advance, advanceSafely, ghostCapture, warmup, faces, cues, fabric, until } from './lib/harness.mjs';

async function prep(t, names = ['host', 'guest', 'third'], options) {
  const h = await createHarness(); t.after(() => h.close());
  const party = await h.party(names, options);
  await warmup(party);
  assert.equal(party.host.game.ai.active, true);
  return { h, ...party, ids: Object.fromEntries(party.all.map((c) => [c.name, c.net.id])) };
}
const counts = (c) => ({ faces: faces(c).length, capture: cues(c, 'capture').length, failure: cues(c, 'failure').length });
function resendFrame(client, frame) { client.net.hostConn.emit('data', structuredClone(frame.message)); }

test('[CPU module] ghost capture of a guest: only that guest gets face and capture cue; teammates get caption and generic cue', async (t) => {
  const { host, guest, guests, ids, all } = await prep(t);
  const third = guests[1];
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.equal(event.reason, 'ghost_capture');
  assert.equal(event.actorId, ids.guest);
  assert.deepEqual(counts(guest), { faces: 1, capture: 1, failure: 0 });
  assert.deepEqual(faces(guest), [event.eventId]);
  assert.deepEqual(counts(host), { faces: 0, capture: 0, failure: 1 });
  assert.deepEqual(counts(third), { faces: 0, capture: 0, failure: 1 });
  assert.ok(guest.game.hit > 0.5, 'victim screen hit is local');
  assert.equal(host.game.hit, 0); assert.equal(third.game.hit, 0);
  assert.deepEqual(guest.game.post.analog.filter((k) => k === 'capture'), ['capture']);
  assert.deepEqual(host.game.post.analog.filter((k) => k === 'capture'), []);
  for (const c of all) assert.equal(c.captions.at(-1).includes('2'), true, `${c.name} sees the shared-life caption`);
  const ledgers = all.map((c) => JSON.stringify(c.game.run.lifeEvents));
  assert.equal(new Set(ledgers).size, 1, 'host and guests agree on the ledger');
});

test('[CPU module] ghost capture of the host: host gets the face; a guest teammate does not', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  const event = await ghostCapture(host, ids.host, { guests });
  assert.equal(event.actorId, ids.host);
  assert.deepEqual(counts(host), { faces: 1, capture: 1, failure: 0 });
  assert.deepEqual(counts(guest), { faces: 0, capture: 0, failure: 1 });
});

test('[CPU module] non-ghost penalties never fabricate a face or capture cue, including for the victim', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  const game = host.game;
  for (const [i, reason] of ['convoy_hit', 'tourist_overprice'].entries()) {
    const result = game.loseTeamLife({ eventId: `c4-${reason}`, actorId: ids.guest, reason, at: game.now });
    assert.equal(result.accepted, true);
    game.update(0.05, {}); await settle();
    assert.equal(guest.game.run.lifeEvents.length, i + 1);
    assert.equal(guest.game.hit > 0, true, 'victim still gets local hit feedback');
    advanceSafely(game, 11, 0.25); advance(guest.game, 0.05); await settle();
  }
  assert.deepEqual(counts(guest), { faces: 0, capture: 0, failure: 2 });
  assert.deepEqual(counts(host), { faces: 0, capture: 0, failure: 2 });
  assert.equal(guest.game.finalCapturePresented, false);
});

test('[CPU module] final life on a guest: face first, end panel deferred only for the victim, terminal state once and immediate', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  await ghostCapture(host, ids.guest, { guests });
  await ghostCapture(host, ids.host, { guests });
  const ends = { host: 0, guest: 0 };
  for (const [name, client] of [['host', host], ['guest', guest]]) { const original = client.game.onEnd; client.game.onEnd = (e) => { ends[name]++; original(e); }; }
  const before = guest.captureView.shown.length;
  const final = await ghostCapture(host, ids.guest, { guests });
  assert.equal(final.remaining, 0);
  assert.equal(host.game.run.phase, 'lost'); assert.equal(guest.game.run.phase, 'lost');
  assert.equal(host.game.run.teamLives, 0);
  assert.equal(guest.captureView.shown.length, before + 1);
  assert.equal(host.game.finished, true, 'loss is not deferred for presentation');
  assert.equal(guest.game.finished, true);
  assert.equal(host.screen, 'end', 'teammate result is immediate');
  assert.notEqual(guest.screen, 'end', 'victim result waits for the local reveal');
  assert.equal(guest.game.capture.active, true);
  const started = Date.now(), now = guest.game.now;
  let steps = 0;
  while (guest.screen !== 'end' && Date.now() - started < 1400) { guest.run('step(true)'); steps++; await settle(16); }
  assert.equal(guest.screen, 'end');
  const held = Date.now() - started;
  assert.ok(held >= 900 && held <= 1600, `reveal held ${held} ms over ${steps} frames`);
  assert.equal(guest.game.now, now, 'authority time does not advance during the reveal');
  assert.deepEqual(ends, { host: 1, guest: 1 }, 'no second terminal transition');
  const dead = host.game.run.teamLives;
  host.game.update(0.05, {}); assert.equal(host.game.run.teamLives, dead);
});

test('[CPU module] final-life reveal with no rendered frames still ends through the bounded watchdog', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  await ghostCapture(host, ids.host, { guests }); await ghostCapture(host, ids.guest, { guests });
  await ghostCapture(host, ids.guest, { guests });
  const returned = Date.now();
  assert.notEqual(guest.screen, 'end');
  await until(() => guest.screen === 'end', 2000, 'watchdog');
  assert.ok(Date.now() - returned <= 1600, 'bounded end-screen presentation (watchdog is 1100 ms)');
});

test('[CPU module] leaving during the final reveal clears the pending end panel', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  await ghostCapture(host, ids.host, { guests }); await ghostCapture(host, ids.guest, { guests });
  await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.capture.active, true);
  const view = guest.captureView;
  guest.run("leaveAll('quit')");
  assert.equal(view.disposed, true);
  await settle(1250);
  assert.equal(guest.screen, 'title');
  assert.equal(guest.run('pendingEndPresentation'), null);
});

test('[CPU module] retransmitted and later-revision snapshots do not replay the face, the cue or spend a life', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  const event = await ghostCapture(host, ids.guest, { guests });
  assert.deepEqual(counts(guest), { faces: 1, capture: 1, failure: 0 });
  const frames = fabric.framesOfType('mq_snapshot').filter((f) => f.message.lifeEvents?.some((e) => e.eventId === event.eventId));
  assert.ok(frames.length > 0);
  for (const frame of frames) resendFrame(guest, frame);
  await settle();
  assert.deepEqual(counts(guest), { faces: 1, capture: 1, failure: 0 });
  host.game.publish(); host.game.publish(); await settle();
  assert.deepEqual(counts(guest), { faces: 1, capture: 1, failure: 0 }, 'newer revision with the same ledger is silent');
  assert.equal(host.game.run.teamLives, 2);
  assert.equal(guest.game.run.teamLives, 2);
  assert.equal(guest.game.lifeEventReader.current().count, 1);
});

test('[CPU module] backgrounded client stays silent and is not retro-scared on foreground; next capture plays once', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest']);
  guest.game.setPresentationForeground(false);
  await ghostCapture(host, ids.guest, { guests });
  assert.deepEqual(counts(guest), { faces: 0, capture: 0, failure: 0 });
  guest.game.setPresentationForeground(true);
  host.game.publish(); await settle();
  assert.deepEqual(counts(guest), { faces: 0, capture: 0, failure: 0 });
  advanceSafely(host.game, 11, 0.25); await settle();
  const later = await ghostCapture(host, ids.guest, { guests });
  assert.deepEqual(faces(guest), [later.eventId]);
  assert.equal(cues(guest, 'capture').length, 1);
});

test('[CPU module] reduced motion from the Main media query reaches the capture clock: no kick, tear or flash on a real capture', async (t) => {
  const { host, guest, guests, ids } = await prep(t, ['host', 'guest'], { beforeStart: (clients) => { for (const c of clients) c.vm.matchMedia = () => ({ matches: true, addEventListener() {} }); } });
  await ghostCapture(host, ids.guest, { guests });
  assert.equal(guest.game.capture.active, true);
  const t0 = guest.game.time;
  let peak = 0;
  for (let i = 0; i <= 10; i++) {
    const s = guest.game.capture.render(t0 + i * 0.03);
    assert.deepEqual([s.kick, s.flash, s.tear], [0, 0, 0]);
    peak = Math.max(peak, s.opacity);
  }
  assert.ok(peak > 0.2, 'face still fades in');
});
