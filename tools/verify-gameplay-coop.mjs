import { installIceFixture } from './verify-gameplay-ice-fixture.mjs';
// B: real PeerJS co-op in three browser contexts (host + two clients) on one
// machine. Checks quest/cash/item/bike sync, duplicate and racing requests,
// snapshot repair, a death and a disconnect while carrying items/riding, and
// the gameplay-version gate. Not two physical devices, not voice.
// Positions for multi-player setup are teleports (listed in the report); walking
// and riding through collision is covered by verify-gameplay-solo.mjs. The ghost
// AI is frozen on the host; the "death" is the host's kill event (what the ghost
// emits when it catches someone).
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const URL = process.env.DANANG_URL || 'http://127.0.0.1:5179';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const errors = [],
  teleports = [],
  report = { url: URL };
await mkdir('raw/verification', { recursive: true });
// Local development may intentionally have no TURN secret. Exercise the real
// STUN/direct fallback and report that boundary rather than masking other 503s.
const iceResponse = await fetch(`${URL}/api/ice`);
const iceBody = await iceResponse.json();
const localRelayUnconfigured = iceResponse.status === 503 && iceBody.error === 'relay-not-configured';
assert(iceResponse.ok || localRelayUnconfigured, 'Unexpected ICE service failure');
report.relay = { configured: !localRelayUnconfigured, localFallback: localRelayUnconfigured, expectedConsoleWarnings: [] };

async function tab(name, { oldGameplay = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' })));
  const p = await ctx.newPage();
  await installIceFixture(p);
  if (oldGameplay)
    await p.route('**/src/config.js*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/(export const GAMEPLAY_VERSION\s*=\s*)'[^']+'/, "$1'gameplay-0'") });
    });
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() !== 'error') return;
    const location = m.location().url;
    if (localRelayUnconfigured && location === `${URL}/api/ice` && /503/.test(m.text())) {
      report.relay.expectedConsoleWarnings.push(`${name}: local TURN not configured; STUN/direct path used`);
    } else errors.push(`${name}: ${m.text()} (${location})`);
  });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('#title.show', { timeout: 120000 });
  await p.fill('#name', name);
  p.ctx = ctx;
  return p;
}
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const waitAll = (pages, fn, arg, timeout = 30000) => Promise.all(pages.map((p) => p.waitForFunction(fn, arg, { timeout })));
// Setup teleport: move the local survivor and report the position to the host now.
async function place(p, label, x, z, yaw = 0) {
  teleports.push(label);
  await ev(
    p,
    ({ x, z, yaw }) => {
      const g = __cnd.game;
      g.me.x = x;
      g.me.z = z;
      g.me.yaw = yaw;
      g.local.x = x;
      g.local.z = z;
      // A rider is moved together with the bike it sits on.
      if (g.riding) Object.assign(g.riding.pose, { x, z, speed: 0 });
      if (!g.isHost) g.net.send({ t: 'st', x, z, yaw, pitch: 0, f: 0, v: 0 });
    },
    { x, z, yaw },
  );
}
async function placeClear(p, label, target) {
  const at = await ev(
    p,
    ({ x, z }) => {
      const L = __cnd.game.level;
      for (const radius of [1.3, 1.7, 2.0])
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8,
            p = { x: x + Math.cos(a) * radius, z: z + Math.sin(a) * radius },
            q = { ...p };
          L.collide(q, 0.3);
          if (Math.hypot(p.x - q.x, p.z - q.z) < 0.01 && L.los(p.x, p.z, x, z)) return p;
        }
      throw new Error('No collision-free test approach');
    },
    target,
  );
  await place(p, label, at.x, at.z);
  return at;
}
async function hostSees(host, id, x, z) {
  await host.waitForFunction(
    ({ id, x, z }) => {
      const p = __cnd.game.players.get(id);
      return p && Math.hypot(p.tx - x, p.tz - z) < 0.6;
    },
    { id, x, z },
    { timeout: 30000 },
  );
}
let hostPage;
const qstate = (p) => ev(p, () => __cnd.game.quest.snapshot());

try {
  // Check the version gate first, while only the host is running a scene.
  const host = await tab('Host');
  hostPage = host;
  await host.click('#btn-host');
  await host.waitForSelector('#lobby.show', { timeout: 25000 });
  const code = await host.locator('#lobby-code').textContent();
  const old = await tab('Old', { oldGameplay: true });
  await old.fill('#code', code);
  await old.click('#btn-join');
  await old.waitForFunction(() => /Map versions|Phiên bản/.test(document.querySelector('#title-msg').textContent), null, { timeout: 45000 });
  report.rejectedOldGameplay = true;
  await old.ctx.close();
  const a = await tab('An'),
    b = await tab('Binh');
  for (const c of [a, b]) {
    await c.fill('#code', code);
    await c.click('#btn-join');
  }
  await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 3, null, { timeout: 25000 });

  await host.click('#btn-start');
  const all = [host, a, b];
  await waitAll(all, () => __cnd.game?.started, null, 60000);
  await ev(host, () => (__cnd.game.ai.update = () => {}));
  const ids = Object.fromEntries(await Promise.all(all.map(async (p, i) => [['host', 'a', 'b'][i], await ev(p, () => __cnd.game.myId)])));
  const layouts = await Promise.all(
    all.map((p) =>
      ev(p, () => JSON.stringify({ q: __cnd.game.level.quest, d: __cnd.game.level.drops, f: __cnd.game.level.fuses, interiors: __cnd.game.level.interiors })),
    ),
  );
  assert(
    layouts.every((l) => l === layouts[0]),
    'All peers generate the same quest sites',
  );
  const S = await ev(host, () => {
    const q = __cnd.game.quest;
    return { ...q.sites, machineFront: q.machineFront(), stationFront: q.stationFront() };
  });

  // --- A opens the bag (client request, real host arbitration) ---
  await place(a, 'a@bag', S.bag.x, S.bag.z + 0.9);
  await hostSees(host, ids.a, S.bag.x, S.bag.z + 0.9);
  await ev(a, () => __cnd.game.request({ k: 'bag' }));
  await waitAll(all, (id) => __cnd.game.quest.stage === 'home' && __cnd.game.quest.holderOf('hairpin') === id, ids.a);
  const seqAfterBag = (await qstate(host)).seq;
  await place(b, 'b@bag', S.bag.x + 0.8, S.bag.z);
  await hostSees(host, ids.b, S.bag.x + 0.8, S.bag.z);
  await Promise.all([ev(a, () => __cnd.game.request({ k: 'bag' })), ev(b, () => __cnd.game.request({ k: 'bag' }))]);
  await host.waitForTimeout(500);
  assert.equal((await qstate(host)).seq, seqAfterBag, 'Repeated bag requests change nothing');

  const homeFront = await ev(host, () => __cnd.game.quest.homeFront());
  await place(host, 'host@home', homeFront.x, homeFront.z);
  await ev(host, () => __cnd.game.request({ k: 'home' }));
  await waitAll(all, () => __cnd.game.quest.stage === 'bike');

  // --- Pickup race: A and B take the same water at the same moment ---
  const note = await ev(host, () => __cnd.game.level.drops.find((d) => d.type === 'water'));
  await place(a, 'a@note', note.x, note.z + 0.7);
  await place(b, 'b@note', note.x + 0.7, note.z);
  await hostSees(host, ids.a, note.x, note.z + 0.7);
  await hostSees(host, ids.b, note.x + 0.7, note.z);
  await Promise.all([a, b].map((p) => ev(p, (id) => __cnd.game.request({ k: 'drop', id }), note.id)));
  await waitAll(all, (id) => __cnd.game.collectedDrops.has(id), note.id);
  await host.waitForTimeout(400);
  const wallets = await Promise.all(all.map((p) => ev(p, () => __cnd.game.quest.wallet)));
  assert.deepEqual(wallets, [30000, 30000, 30000], 'Water pickup leaves the brought wallet unchanged');

  // --- Host buys water; then three people try to pay for two bikes ---
  await place(host, 'host@machine', S.machineFront.x, S.machineFront.z);
  await ev(host, () => __cnd.game.request({ k: 'machine' }));
  const expected = 25000;
  await waitAll(all, (w) => __cnd.game.quest.wallet === w && __cnd.game.quest.shaken, expected);
  const bikesAffordable = Math.floor(expected / 10000);
  const sf = S.stationFront;
  await place(host, 'host@station', sf.x, sf.z);
  await place(a, 'a@station', sf.x + 0.6, sf.z + 0.3);
  await place(b, 'b@station', sf.x - 0.6, sf.z + 0.3);
  await hostSees(host, ids.a, sf.x + 0.6, sf.z + 0.3);
  await hostSees(host, ids.b, sf.x - 0.6, sf.z + 0.3);
  await Promise.all(all.map((p) => ev(p, () => __cnd.game.request({ k: 'rent' }))));
  await host.waitForTimeout(800);
  const rent = await Promise.all(
    all.map((p) =>
      ev(p, () => ({
        wallet: __cnd.game.quest.wallet,
        riders: __cnd.game.quest.bikes
          .filter((b) => b.rider)
          .map((b) => b.rider)
          .sort(),
        riding: !!__cnd.game.riding,
      })),
    ),
  );
  assert.equal(rent[0].riders.length, bikesAffordable, `Exactly ${bikesAffordable} rentals for ${expected}đ`);
  assert(
    rent.every((r) => r.wallet === expected - bikesAffordable * 10000 && JSON.stringify(r.riders) === JSON.stringify(rent[0].riders)),
    'Rentals identical on all peers',
  );
  const ridersNow = rent[0].riders;
  for (const [i, p] of all.entries()) assert.equal(rent[i].riding, ridersNow.includes(ids[['host', 'a', 'b'][i]]), 'Local riding state matches host ownership');
  report.rentRace = { wallet: expected, rentals: ridersNow.length, riders: ridersNow };

  // --- A (or whoever got a bike among the clients) rides; others see the bike move ---
  const rider = ridersNow.includes(ids.a) ? a : b;
  const riderId = ridersNow.includes(ids.a) ? ids.a : ids.b;
  const rode = await ev(rider, async () => {
    const { Driver } = await import('/tools/verify-gameplay-driver.js');
    const g = __cnd.game;
    const D = new Driver(g, { freezeGhost: false });
    const s = { x: g.me.x, z: g.me.z };
    const target = g.quest.sites.bag;
    await D.rideTo(target, 4, 'coop-ride');
    // Keep reporting the stopped pose for a moment.
    await D.idle(0.5);
    D.restore();
    return { from: s, to: { x: g.me.x, z: g.me.z }, metres: D.metrics.ridden };
  });
  assert(rode.metres > 15, 'Client rode through collision');
  await host.waitForFunction(
    ({ id, to }) => {
      const b = __cnd.game.quest.bikeOf(id);
      return b && Math.hypot(b.x - to.x, b.z - to.z) < 1.5;
    },
    { id: riderId, to: rode.to },
    { timeout: 30000 },
  );
  const other = rider === a ? b : a;
  await other.waitForFunction(
    ({ id, to }) => {
      const b = __cnd.game.quest.bikeOf(id);
      const p = __cnd.game.players.get(id);
      return b && Math.hypot(b.x - to.x, b.z - to.z) < 1.5 && Math.hypot(p.x - to.x, p.z - to.z) < 1.5;
    },
    { id: riderId, to: rode.to },
    { timeout: 30000 },
  );
  report.clientRide = { metres: Math.round(rode.metres), hostAndPeerSeeBike: true };

  // --- Snapshot repair: the other client silently drops the next quest event ---
  await ev(other, () => {
    const g = __cnd.game,
      orig = g.handleEvent.bind(g);
    let dropped = false;
    g.handleEvent = (e) => {
      if (!dropped && e.k === 'q') {
        dropped = true;
        window.__droppedEvent = e.a;
        return;
      }
      orig(e);
    };
  });
  await ev(rider, () => {
    const g = __cnd.game;
    g.requestDismount();
  });
  await waitAll([host, rider], (id) => !__cnd.game.quest.bikeOf(id), riderId);
  await other.waitForFunction((id) => window.__droppedEvent === 'park' && !__cnd.game.quest.bikeOf(id), riderId, { timeout: 5000 });
  const [hq, oq] = await Promise.all([qstate(host), qstate(other)]);
  assert.deepEqual(oq, hq, 'Missed event repaired by the next quest snapshot');
  report.snapshotRepair = { dropped: 'park', converged: true };

  // --- Mandatory interior chain and simultaneous cords over real PeerJS ---
  for (const p of all)
    if (await ev(p, () => !!__cnd.game.riding)) {
      await ev(p, () => __cnd.game.requestDismount());
      await p.waitForFunction(() => !__cnd.game.riding);
    }
  await place(b, 'b@ferry', S.ferry.x, S.ferry.z);
  await hostSees(host, ids.b, S.ferry.x, S.ferry.z);
  await waitAll(all, () => __cnd.game.quest.stage === 'search');
  for (const c of S.ferry.containers) {
    const at = await placeClear(b, `b@container-${c.id}`, c);
    await hostSees(host, ids.b, at.x, at.z);
    await ev(b, (id) => __cnd.game.request({ k: 'search', id }), c.id);
    await waitAll(all, (id) => __cnd.game.quest.searched.includes(id), c.id);
  }
  await waitAll(all, () => __cnd.game.quest.stage === 'interiors');
  const houses = await ev(host, () => __cnd.game.level.interiors);
  const budget = await ev(host, () => __cnd.game.quest.evidenceBudget);
  for (const h of houses) {
    await place(b, `b@door-${h.id}`, h.door.outside.x, h.door.outside.z);
    await hostSees(host, ids.b, h.door.outside.x, h.door.outside.z);
    if (h.id === 0) {
      const seq = (await qstate(host)).seq;
      await place(host, 'host@door-without-key', h.door.outside.x, h.door.outside.z);
      await ev(host, (id) => __cnd.game.request({ k: 'unlock', id }), h.id);
      assert.equal((await qstate(host)).seq, seq, 'Pre-positioned host cannot use client key remotely');
      await waitAll(all, (id) => __cnd.game.quest.holderOf('key') === id, ids.b);
    }
    await ev(b, (id) => __cnd.game.request({ k: 'unlock', id }), h.id);
    await waitAll(all, (id) => __cnd.game.quest.unlocked.includes(id), h.id);
    for (const slot of [0, 2, 4, 1, 3, 5].slice(0, budget)) {
      const p = h.searches[slot];
      await place(b, `b@room-${h.id}-${slot}`, p.x, p.z);
      await hostSees(host, ids.b, p.x, p.z);
      await ev(b, ({ id, slot }) => __cnd.game.request({ k: 'roomSearch', id, slot }), { id: h.id, slot });
      await waitAll(all, (k) => __cnd.game.quest.evidence.includes(k), `${h.id}:${slot}`);
    }
  }
  await waitAll(all, () => __cnd.game.quest.stage === 'assemble');
  const last = houses.at(-1);
  await place(b, 'b@evidence-desk', last.desk.x, last.desk.z);
  await hostSees(host, ids.b, last.desk.x, last.desk.z);
  await ev(b, () => __cnd.game.request({ k: 'assemble', order: 'bell,depart,sink' }));
  await waitAll(all, () => __cnd.game.quest.stage === 'vigil');
  for (const [i, p] of all.entries()) {
    const pad = last.pads[i];
    await place(p, `cord-player-${i}`, pad.x, pad.z);
    if (i) await hostSees(host, ids[i === 1 ? 'a' : 'b'], pad.x, pad.z);
  }
  // All three controllers run the real Game hold path, using a fixed timestep.
  // This accelerates simulation time; all placement above is explicitly teleported.
  for (const p of all)
    await ev(p, async () => {
      const { Driver } = await import('/tools/verify-gameplay-driver.js');
      const g = __cnd.game;
      window.__cordDriver = new Driver(g, { freezeGhost: false, dt: 0.05 });
      __cordDriver.input.interactHeld = true;
      g.interactTarget = g.findInteractTarget();
      if (g.interactTarget?.kind !== 'cord') throw new Error('Cord prompt missing');
      __cordDriver.step({ interact: true });
    });
  const steps = async (n) => {
    for (let i = 0; i < n; i++)
      await Promise.all(
        all.map((p) =>
          ev(p, () => {
            for (let j = 0; j < 4; j++) __cordDriver.step();
          }),
        ),
      );
  };
  await steps(18);
  assert((await qstate(host)).vigilProgress > 1, 'Distinct remote holds make progress');
  await ev(a, () => {
    __cordDriver.input.interactHeld = false;
    __cordDriver.step();
  });
  await steps(4);
  assert.equal((await qstate(host)).vigilProgress, 0, 'One client releasing resets the shared hold');
  await ev(a, () => {
    __cordDriver.input.interactHeld = true;
    __cordDriver.step({ interact: true });
  });
  await steps(70);
  await waitAll(all, () => __cnd.game.quest.stage === 'shrine');
  for (const p of all) await ev(p, () => __cordDriver.restore());
  report.interiors = { houses: houses.length, evidencePerHouse: budget, sharedUnlocks: true, simultaneousPlayers: 3, releaseReset: true, stage: 'shrine' };

  // --- A dies while riding and carrying the hairpin ---
  await place(a, 'a@remount', rode.to.x, rode.to.z);
  const bikeId = await ev(host, () => __cnd.game.quest.bikes.find((b) => !b.locked && b.rider === null).id);
  const bk = await ev(host, (id) => __cnd.game.quest.bikes[id], bikeId);
  const mountAt = await placeClear(a, 'a@bike', bk);
  await hostSees(host, ids.a, mountAt.x, mountAt.z);
  await ev(a, (id) => __cnd.game.request({ k: 'mount', bike: id }), bikeId);
  await waitAll(all, ({ id, bike }) => __cnd.game.quest.bikes[bike].rider === id, { id: ids.a, bike: bikeId });
  assert(await ev(a, () => !!__cnd.game.riding));
  const aPos = await ev(a, () => ({ x: __cnd.game.me.x, z: __cnd.game.me.z }));
  await hostSees(host, ids.a, aPos.x, aPos.z);
  await ev(host, (id) => __cnd.game.hostEvent({ k: 'kill', id }), ids.a);
  await waitAll(
    all,
    ({ id, bike }) => {
      const g = __cnd.game,
        q = g.quest;
      return !g.players.get(id).alive && q.bikes[bike].rider === null && q.items.hairpin.ground && q.holderOf('hairpin') === null;
    },
    { id: ids.a, bike: bikeId },
  );
  const dropAt = await ev(host, () => __cnd.game.quest.items.hairpin);
  assert(Math.hypot(dropAt.x - aPos.x, dropAt.z - aPos.z) < 1.5, 'Hairpin falls where the rider was caught');
  assert(!(await ev(a, () => !!__cnd.game.riding)), 'Dead rider is off the bike locally');
  // B picks it up through a real request.
  const recoverAt = await placeClear(b, 'b@hairpin', dropAt);
  await hostSees(host, ids.b, recoverAt.x, recoverAt.z);
  await ev(b, () => __cnd.game.request({ k: 'take', item: 'hairpin' }));
  await waitAll([host, a, b], (id) => __cnd.game.quest.holderOf('hairpin') === id, ids.b);
  report.death = { bikeParked: true, hairpinDropped: true, recoveredBy: 'b' };

  // --- B disconnects while riding and holding the hairpin ---
  const free = await ev(host, () => __cnd.game.quest.bikes.find((b) => !b.locked && b.rider === null));
  const remountAt = await placeClear(b, 'b@bike', free);
  await hostSees(host, ids.b, remountAt.x, remountAt.z);
  await ev(b, (id) => __cnd.game.request({ k: 'mount', bike: id }), free.id);
  await waitAll([host, a], ({ id, bike }) => __cnd.game.quest.bikes[bike].rider === id, { id: ids.b, bike: free.id });
  const closedAt = Date.now();
  await b.ctx.close();
  await waitAll(
    [host, a],
    ({ id, bike }) => {
      const q = __cnd.game.quest;
      return !__cnd.game.players.get(id).alive && q.bikes[bike].rider === null && q.items.hairpin.ground;
    },
    { id: ids.b, bike: free.id },
    90000,
  );
  const lost = await ev(host, () => __cnd.game.quest.items.hairpin);
  if (await ev(host, () => !!__cnd.game.riding)) {
    await ev(host, () => __cnd.game.requestDismount());
    await host.waitForFunction(() => !__cnd.game.riding, null, { timeout: 5000 });
  }
  await placeClear(host, 'host@hairpin', lost);
  await ev(host, () => __cnd.game.request({ k: 'take', item: 'hairpin' }));
  await waitAll([host, a], (id) => __cnd.game.quest.holderOf('hairpin') === id, ids.host);
  report.disconnect = {
    bikeParked: true,
    hairpinDropped: true,
    recoveredBy: 'host',
    detectedAfterMs: Date.now() - closedAt,
    feed: await host.locator('#feed').innerText(),
  };
  const [fh, fa] = await Promise.all([qstate(host), qstate(a)]);
  assert.deepEqual(fa, fh, 'Remaining peers agree on the final quest state');
  assert.equal(errors.length, 0, errors.join(' | '));
  report.teleports = teleports;
  report.errors = errors;
  await writeFile('raw/verification/B-gameplay-coop-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, disconnect: { ...report.disconnect, feed: undefined } }));
  console.log('verify-gameplay-coop: OK');
} catch (e) {
  report.failure = e.message;
  if (hostPage && !hostPage.isClosed())
    report.hostAtFailure = await ev(hostPage, () => ({
      q: __cnd.game?.quest.snapshot(),
      players: [...(__cnd.game?.players.values() || [])].map((p) => ({
        id: p.id,
        x: p.tx,
        z: p.tz,
        alive: p.alive,
        hidden: p.hidden,
        heardAge: performance.now() / 1000 - p.heard,
      })),
    })).catch(() => null);
  report.errors = errors;
  report.teleports = teleports;
  await writeFile('raw/verification/B-gameplay-coop-report.json', JSON.stringify(report, null, 2));
  throw e;
} finally {
  await browser.close();
}
