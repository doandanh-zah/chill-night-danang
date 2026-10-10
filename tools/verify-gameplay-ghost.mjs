import { installIceFixture } from './verify-gameplay-ice-fixture.mjs';
// B: encounter director and apparition sting in real browsers (host + client
// PeerJS). The ghost is placed far away on the host to force a re-form; the
// dream begins through the bag interaction (fixture placement), and the
// apparition is forced by clearing its schedule. Audio is checked by call, not
// by listening.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const URL = process.env.DANANG_URL || 'http://127.0.0.1:5179';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const errors = [];
async function tab(name) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  await ctx.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' })));
  const p = await ctx.newPage();
  await installIceFixture(p);
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('#title.show', { timeout: 120000 });
  await p.fill('#name', name);
  return p;
}
try {
  const host = await tab('Host'),
    client = await tab('Khach');
  await host.click('#btn-host');
  await host.waitForSelector('#lobby.show', { timeout: 25000 });
  await client.fill('#code', await host.locator('#lobby-code').textContent());
  await client.click('#btn-join');
  await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: 30000 });
  await host.click('#btn-start');
  await Promise.all([host, client].map((p) => p.waitForFunction(() => __cnd.game?.started, null, { timeout: 60000 })));
  // Wake her, then move her to the far east bank so nobody is in contact.
  await host.evaluate(() => {
    const g = __cnd.game,
      ai = g.ai,
      L = g.level;
    const saved = { x: g.me.x, z: g.me.z };
    const bag = { x: g.quest.sites.bag.x, z: g.quest.sites.bag.z };
    Object.assign(g.me, bag);
    Object.assign(g.local, bag);
    g.request({ k: 'bag' });
    Object.assign(g.me, saved); Object.assign(g.local, saved);
    g.elapsed = (g.quest.dreamAt ?? 0) + 40;
    ai.wake([...g.players.values()].map((p) => ({ x: p.x, z: p.z })));
    const [x, z] = L.center(L.cellAt(g.quest.sites.ferry.x, g.quest.sites.ferry.z));
    ai.x = x;
    ai.z = z;
    ai.setState('wander');
    ai.contactT = 45; // stage 0 gap is 48 s; headless game time runs slowly
  });
  await host.waitForFunction(() => __cnd.game.ai.warps > 0, null, { timeout: 120000 });
  const hostWarp = await host.evaluate(() => {
    const g = __cnd.game,
      ai = g.ai;
    const near = Math.min(...[...g.players.values()].map((p) => Math.hypot((p.id === g.myId ? p.x : p.tx) - ai.x, (p.id === g.myId ? p.z : p.tz) - ai.z)));
    return { x: ai.x, z: ai.z, w: ai.warps, state: ai.state, nearest: near };
  });
  assert(hostWarp.nearest < 55, `She re-forms near a survivor (${hostWarp.nearest.toFixed(1)} m)`);
  // The client snaps to the new spot instead of gliding hundreds of metres.
  await client.waitForFunction((w) => __cnd.game.mon.w >= w, hostWarp.w, { timeout: 10000 });
  const clientMon = await client.evaluate(() => ({ x: __cnd.game.mon.x, z: __cnd.game.mon.z, w: __cnd.game.mon.w }));
  const lag = Math.hypot(clientMon.x - hostWarp.x, clientMon.z - hostWarp.z);
  assert(lag < 6, `Client shows her at the re-formed spot right away (${lag.toFixed(1)} m off)`);
  // Apparition: force the next local impression and spy on the audio event.
  const sting = await client.evaluate(async () => {
    const g = __cnd.game,
      calls = [];
    const orig = g.audio.event.bind(g.audio);
    g.audio.event = (kind, opts) => {
      const r = orig(kind, opts);
      calls.push({ kind, played: r, pos: opts?.pos });
      return r;
    };
    // Survive the test: freeze the ghost locally isn't possible on a client, so
    // keep looking for the figure for a few seconds of rendering.
    for (let i = 0; i < 80 && !calls.some((c) => c.kind === 'apparition'); i++) {
      const ap = g.world.apparitions;
      if (ap && !ap.active) ap.nextAt = ap.clock;
      await new Promise((r) => setTimeout(r, 100));
    }
    const ap = g.world.apparitions;
    return { calls: calls.filter((c) => c.kind === 'apparition'), shown: ap?.shown ?? 0, fear: g.fear };
  });
  assert(sting.shown > 0, 'Apparition appeared');
  assert(sting.calls.length >= 1 && sting.calls[0].played && sting.calls[0].pos, 'Apparition sting played at its position');
  assert.equal(errors.length, 0, errors.join(' | '));
  const report = { hostWarp, clientMon, snapLagMetres: +lag.toFixed(2), sting, errors };
  await mkdir('raw/verification', { recursive: true });
  await writeFile('raw/verification/B-gameplay-ghost-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  console.log('verify-gameplay-ghost: OK');
} finally {
  await browser.close();
}
