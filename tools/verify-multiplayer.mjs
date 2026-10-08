// Real two-tab PeerJS data transport. Does not exercise physical devices or voice.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});
const errors = [],
  contexts = [];
async function tab(incompatible = false) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 640 } });
  contexts.push(context);
  await context.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' })));
  const p = await context.newPage();
  if (incompatible)
    await p.route('**/src/geography.js*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('danang-3-', 'incompatible-') });
    });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') console.log(m.type(), m.text());
  });
  await p.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179');
  await p.waitForSelector('#title.show', { timeout: 60000 });
  return p;
}
try {
  const host = await tab(),
    client = await tab();
  await host.click('#btn-host');
  await host.waitForSelector('#lobby.show', { timeout: 25000 });
  const code = await host.locator('#lobby-code').textContent();
  await client.fill('#code', code);
  await client.click('#btn-join');
  await client.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: 25000 });
  await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: 15000 });
  const bad = await tab(true);
  await bad.fill('#code', code);
  await bad.click('#btn-join');
  await bad.waitForFunction(() => /Map versions|Phiên bản/.test(document.querySelector('#title-msg').textContent), null, {
    timeout: 20000,
  });
  await bad.close();
  await host.click('#btn-start');
  await Promise.all([host, client].map((p) => p.waitForFunction(() => __cnd.game?.started, null, { timeout: 60000 })));
  const summary = (p) =>
    p.evaluate(() => {
      const g = __cnd.game,
        L = g.level;
      return {
        seed: L.seed,
        spawn: L.spawnCell,
        altars: L.fuses,
        quest: L.quest,
        hides: L.hides,
        exit: L.exit,
        drops: L.drops,
        players: g.players.size,
        started: g.started,
      };
    });
  const [a, b] = await Promise.all([summary(host), summary(client)]);
  assert.deepEqual(a, b, 'Peers have identical map and objectives');
  // First story step: the client opens the wet bag; the host validates and both
  // peers advance the quest and agree on who carries the hairpin.
  await client.evaluate(() => {
    const g = __cnd.game,
      f = g.quest.sites.bag;
    g.me.x = f.x;
    g.me.z = f.z + 0.9;
    g.net.send({ t: 'st', x: g.me.x, z: g.me.z, yaw: 0, pitch: 0, f: 0, v: 0 });
  });
  await host.waitForFunction(
    () => {
      const g = __cnd.game,
        f = g.quest.sites.bag,
        p = [...g.players.values()].find((p) => p.id !== g.myId);
      return Math.hypot(p.tx - f.x, p.tz - f.z) < 2;
    },
    null,
    { timeout: 10000 },
  );
  await client.evaluate(() => __cnd.game.request({ k: 'bag' }));
  await Promise.all([host, client].map((p) => p.waitForFunction(() => __cnd.game.quest.stage === 'bike', null, { timeout: 10000 })));
  const [hc, cc] = await Promise.all(
    [host, client].map((p) =>
      p.evaluate(() => ({ stage: __cnd.game.quest.stage, hairpin: __cnd.game.quest.holderOf('hairpin'), ghost: __cnd.game.mon.s })),
    ),
  );
  assert.equal(hc.stage, cc.stage);
  assert.equal(hc.hairpin, cc.hairpin);
  assert.equal(hc.hairpin, await client.evaluate(() => __cnd.game.myId), 'The client who opened the bag carries the hairpin');
  // Real client requests: host arbitration removes each drop on both peers.
  async function pickup(type) {
    const id = await client.evaluate((type) => {
      const g = __cnd.game,
        d = g.level.drops.find((d) => d.type === type);
      g.me.x = d.x;
      g.me.z = d.z + 0.6;
      g.me.yaw = 0;
      g.net.send({ t: 'st', x: g.me.x, z: g.me.z, yaw: 0, pitch: 0, f: 0, v: 0 });
      return d.id;
    }, type);
    await host.waitForFunction(
      (id) => {
        const g = __cnd.game,
          d = g.level.drops[id],
          p = [...g.players.values()].find((p) => p.id !== g.myId);
        return Math.hypot(p.tx - d.x, p.tz - d.z) < 1;
      },
      id,
      { timeout: 10000 },
    );
    await client.evaluate((id) => __cnd.game.request({ k: 'drop', id }), id);
    await Promise.all(
      [host, client].map((p) => p.waitForFunction((id) => __cnd.game.collectedDrops.has(id), id, { timeout: 10000 })),
    );
    return id;
  }
  const mapId = await pickup('map');
  const mapStates = await Promise.all(
    [host, client].map((p) =>
      p.evaluate((id) => ({ until: __cnd.game.mapUntil, visible: __cnd.game.world.drops.get(id).visible }), mapId),
    ),
  );
  assert(mapStates[0].until > 0);
  assert.deepEqual(mapStates[0], mapStates[1]);
  assert.equal(mapStates[0].visible, false);
  await host.evaluate(() => {
    __cnd.game.me.stamina = 0.05;
  });
  await client.evaluate(() => {
    __cnd.game.me.stamina = 0.1;
    __cnd.game.me.exhausted = true;
  });
  await pickup('water');
  const clientWater = await client.evaluate(() => ({ stamina: __cnd.game.me.stamina, exhausted: __cnd.game.me.exhausted }));
  assert.equal(clientWater.stamina, 1);
  assert.equal(clientWater.exhausted, false);
  assert((await host.evaluate(() => __cnd.game.me.stamina)) < 0.95, 'Only the recipient receives the water refill');
  await client.evaluate((id) => __cnd.game.request({ k: 'drop', id }), mapId);
  await host.waitForTimeout(250);
  assert.equal(await host.evaluate(() => __cnd.game.collectedDrops.size), 2);
  assert.equal(await host.evaluate(() => __cnd.game.mapUntil), mapStates[0].until);
  assert.equal(errors.length, 0);
  await mkdir('raw/verification', { recursive: true });
  await writeFile(
    'raw/verification/multiplayer-report.json',
    JSON.stringify(
      {
        code,
        seed: a.seed,
        players: a.players,
        identicalMap: true,
        clientBagRequestSynced: true,
        clientDropRequestsSynced: true,
        teamMapReveal: true,
        waterOnlyRecipient: true,
        rejectedIncompatibleMap: true,
        host: hc,
        client: cc,
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      seed: a.seed,
      players: a.players,
      identicalMap: true,
      clientBagRequestSynced: true,
      clientDropRequestsSynced: true,
      teamMapReveal: true,
      waterOnlyRecipient: true,
      rejectedIncompatibleMap: true,
      errors,
    }),
  );
} catch (e) {
  console.log(
    'Failure states',
    await Promise.all(
      contexts.map(async (c) => {
        const p = c.pages()[0];
        return p ? await p.locator('body').innerText() : '';
      }),
    ),
  );
  throw e;
} finally {
  await browser.close();
}
