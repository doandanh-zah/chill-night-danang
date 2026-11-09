// Evidence level: CPU module. Control runs of the recorded defect: complete main.js
// and net.js extracted from pinned commits, real loopback service, in-process
// DataConnection, stub Game. Proves this harness detects the original signature,
// and which of the two source sides closes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHarness, primeMapData, settle, fabric, until, expireIceSoon, REPO_ROOT } from './lib/harness.mjs';

const TMP = process.env.C4_TMP || '/Volumes/ChillNightDev/tmp/c4';
const RECORDED = '2fb660908656b07246a8d1008ce54080c6fa91ce';
const FIX = '3aacaee3894bd450e710f2d9125b9a3c7663f1c5';
function tree(sha) {
  const dir = join(TMP, `tree-${sha.slice(0, 7)}`);
  if (!existsSync(join(dir, 'src/main.js'))) {
    mkdirSync(dir, { recursive: true });
    const tar = execFileSync('git', ['-C', REPO_ROOT, 'archive', sha, 'src', 'public/assets/data', 'package.json'], { maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '-C', dir], { input: tar, maxBuffer: 1 << 30 });
  }
  if (!existsSync(join(dir, 'node_modules'))) symlinkSync(realpathSync(join(REPO_ROOT, 'node_modules')), join(dir, 'node_modules'));
  return dir;
}

class StubGame {
  constructor(options) { Object.assign(this, options); this.started = false; this.finished = false; this.run = { roundId: options.roundId }; this.me = { camOverride: false }; this.reconnects = 0; this.players = new Map(); }
  async preparePresentation() { return true; } begin() { this.started = true; } update() {} destroy() { this.destroyed = true; }
  reconnect() { this.reconnects++; } publish() {} onMessage() {} playerLeft() {} caption() {} resetLifePresentationBaseline() {} setPresentationForeground() {}
}

async function scenario(t, mainRoot, netRoot, rotate) {
  await primeMapData(netRoot);
  const { Net } = await import(pathToFileURL(join(netRoot, 'src/net.js')).href);
  const h = await createHarness({ root: mainRoot, realGame: false, mainOverrides: {
    Net, Game: StubGame, escapeHtml: (s) => String(s), levelAPI: { generateMiquangLevel: () => ({}) },
  } });
  t.after(() => h.close());
  const { host, guest } = await h.party(['host', 'guest']);
  const game = guest.game, mark = fabric.frames.length;
  guest.run("setLang('vi')");
  const { net: guestNet } = guest;
  if (rotate === 'guest') { expireIceSoon(guest.net); await guest.net.session.heartbeat(); }
  else { expireIceSoon(host.net); await host.net.session.heartbeat(); }
  await until(() => host.net.transportTrace.some((e) => e.reason === 'data-admitted' && e.resumed === true), 3000, 'resume admission');
  await settle(120);
  const frames = fabric.frames.slice(mark), trace = host.net.transportTrace;
  return { host, guest, game, guestNet, frames, trace,
    start: frames.find((f) => f.type === 'start'),
    bye: frames.some((f) => f.type === '_bye' && f.from === guestNet.id), ready: frames.some((f) => f.type === 'ready') };
}

function assertDefect(r) {
  assert.equal(Object.hasOwn(r.start.message, 'network'), false, 'directed start carries no network header');
  assert.equal(r.guest.screen, 'title');
  assert.equal(r.guest.title, 'Ván đã bắt đầu.', 'the exact string in the recorded guest screenshot');
  assert.equal(r.bye, true, 'guest announces _bye on the newly admitted link');
  assert.equal(r.ready, false);
  assert.equal(r.host.net.counters.rejected, 0, 'host rejected counter stays 0, as recorded');
  assert.equal(r.guestNet.counters.rejected, 0, 'guest rejected counter stays 0, as recorded');
  const admitted = r.trace.findIndex((e) => e.reason === 'data-admitted' && e.resumed === true);
  const bye = r.trace.findIndex((e) => e.reason === 'remote-bye');
  assert.ok(admitted >= 0 && bye > admitted, 'admission then remote-bye, as recorded');
}
function assertClosed(r) {
  assert.equal(r.guest.screen, null);
  assert.equal(r.guest.game, r.game);
  assert.equal(r.guest.net.closed, false);
  assert.equal(r.bye, false);
  assert.equal(r.ready, true, 'same-round start reached the real Main handler and it replied ready');
  assert.equal(r.start.message.network !== undefined, true);
}

test('[CPU module] control main@2fb6609 + net@2fb6609, guest-initiated rotation: reproduces the recorded exit', async (t) => {
  assertDefect(await scenario(t, tree(RECORDED), tree(RECORDED), 'guest'));
});
test('[CPU module] control main@2fb6609 + net@2fb6609, host-initiated rotation: reproduces the same exit', async (t) => {
  assertDefect(await scenario(t, tree(RECORDED), tree(RECORDED), 'host'));
});
test('[CPU module] control main@2fb6609 + net@3aacaee: the sender fix alone closes the path', async (t) => {
  assertClosed(await scenario(t, tree(RECORDED), tree(FIX), 'guest'));
});
test('[CPU module] control main@checkpoint + net@2fb6609: main sending the header alone also closes the path', async (t) => {
  assertClosed(await scenario(t, REPO_ROOT, tree(RECORDED), 'guest'));
});
test('[CPU module] control main@checkpoint + net@checkpoint, guest-initiated rotation: closed', async (t) => {
  assertClosed(await scenario(t, REPO_ROOT, REPO_ROOT, 'guest'));
});
