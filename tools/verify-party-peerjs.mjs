// Real PeerJS/public signalling + WebRTC: 8 lobby/voice contexts, then 6 round contexts, one machine.
// Chromium fake microphone input: measures RTP, never physical microphones/NAT.
// No repository source mutation: main.js route disables continuous 3D render
// (eight simultaneous scenes overload the test machine) and appends test accessors. E's spawn
// patch is in production source; the harness does not inject spawn changes.
import { installIceFixture } from './verify-gameplay-ice-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const roundPlayers = Number(process.env.PARTY_ROUND_PLAYERS || 6);
assert([6, 8].includes(roundPlayers));
const expectedSpawns = Number(process.env.PARTY_EXPECT_UNIQUE_SPAWNS || roundPlayers);
const url = process.env.DANANG_URL || 'http://127.0.0.1:5179';
const relayOnly = process.env.RELAY_ONLY === '1';
const browser = await chromium.launch({ headless: true,
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...(process.env.PARTY_AUDIO_FILE ? [`--use-file-for-fake-audio-capture=${process.env.PARTY_AUDIO_FILE}`] : [])] });
// Derive each link's bitrate from its own RTCStats timestamps, so staggered
// getStats calls under CPU load cannot inflate the measured upload.
const report = { url, relayOnly, contexts: 8, physicalDevices: false, fakeMicrophone: true, renderMode: 'backdrop disposed; continuous 3D and shader precompile disabled in harness; game logic/HUD/PeerJS/WebRTC unchanged; no FPS claim', errors: [] };
const pages = [];
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const waitAll = (all, fn, arg, timeout = 60000) => Promise.all(all.map((p) => p.waitForFunction(fn, arg, { timeout })));
const log = (s) => console.log(new Date().toISOString(), s);
await mkdir('raw/verification', { recursive: true });
async function tab(name, old = false) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 }, permissions: ['microphone'] });
  await ctx.addInitScript(({relayOnly}) => {
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' }));
    if (relayOnly) {
      const Original = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Original {
        constructor(config, ...args) { super({...config, iceTransportPolicy:'relay'}, ...args); }
      };
    }
  }, {relayOnly});
  const p = await ctx.newPage(); p.ctx = ctx;
  await installIceFixture(p);
  await p.route('**/src/main.js*', async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()).replace('  step(true);\n}\nconst ticker', '  step(false);\n}\nconst ticker').replace('  renderer.compile(scene, camera);', '  /* shader precompile skipped by transport harness */') + '\nwindow.__party = {stopBackdrop: stopAttract, get net(){return net}, get voice(){return voice}, get roster(){return roster}};\n' });
  });
  if (old) await p.route('**/src/config.js*', async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()).replace(/(export const GAMEPLAY_VERSION\s*=\s*)'[^']+'/, "$1'gameplay-0'") });
  });
  p.on('pageerror', (e) => report.errors.push(`${name}: ${e.message}`));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#title.show', { timeout: 120000 });
  await ev(p, () => __party.stopBackdrop());
  await p.fill('#name', name);
  log(`${name}: title loaded`);
  return p;
}
async function join(p, code) { await p.fill('#code', code); await p.click('#btn-join'); }
async function mesh(all, n) {
  await waitAll(all, (n) => __party.voice?.remotes.size === n && [...__party.voice.remotes.values()].every((r) => r.src && r.call.peerConnection?.connectionState === 'connected'), n - 1, 90000);
  const stats = await Promise.all(all.map((p) => ev(p, () => __party.voice.diagnostics())));
  assert(stats.every((s) => s.length === n - 1));
  const result = { pairs: stats.reduce((s, r) => s + r.length, 0) / 2, perPeer: stats.map((s) => s.length) };
  if (relayOnly) {
    const candidates = await Promise.all(all.map(p => ev(p, async () => {
      const connections = Object.values(__party.net.peer.connections).flat().filter(c => c.peerConnection?.connectionState === 'connected');
      return Promise.all(connections.map(async c => {
        const rows = await c.peerConnection.getStats();
        return [...rows.values()].filter(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated).map(s => ({type:c.type, local:rows.get(s.localCandidateId)?.candidateType, remote:rows.get(s.remoteCandidateId)?.candidateType}));
      }));
    })));
    const pairs = candidates.flat(2);
    assert(pairs.length && pairs.every(s => s.local === 'relay' && s.remote === 'relay'));
    assert(pairs.filter(s => s.type === 'media').length >= n * (n - 1));
    assert(pairs.filter(s => s.type === 'data').length >= 2 * (n - 1));
    result.allDataAndVoiceRelay = true;
  }
  return result;
}
try {
  const host = await tab('Host'); pages.push(host);
  await host.click('#btn-host'); await host.waitForSelector('#lobby.show', { timeout: 30000 });
  const code = await host.locator('#lobby-code').textContent();
  // Real PeerServer response for a missing destination. This formerly left the
  // startup error listener armed and destroyed the entire established Peer.
  report.nonfatalPeerError = await ev(host, async () => {
    const peer = __party.net.peer;
    const error = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No peer-unavailable response')), 15000);
      peer.once('error', (e) => { clearTimeout(timer); resolve(e.type); });
    });
    const call = peer.call(`missing-party-${crypto.randomUUID()}`, __party.voice.silentStream());
    const type = await error;
    call.close();
    return { type, peerAlive: !peer.destroyed };
  });
  assert.equal(report.nonfatalPeerError.type, 'peer-unavailable');
  assert(report.nonfatalPeerError.peerAlive);
  const old = await tab('Old', true); await join(old, code);
  await old.waitForFunction(() => /Phiên bản|Map versions/.test(document.querySelector('#title-msg').textContent), null, { timeout: 30000 });
  await old.ctx.close(); report.versionGate = true;
  for (let i = 1; i < 6; i++) {
    const p = await tab(`Player${i}`); pages.push(p); await join(p, code);
    await p.waitForFunction((n) => __party.roster.length === n, i + 1, { timeout: 30000 });
  }
  report.sixMesh = await mesh(pages, 6); log('6-context mesh connected');
  // Race three real handshakes for the last two slots.
  const race = [];
  for (let i = 6; i < 9; i++) race.push(await tab(`Race${i}`));
  await Promise.all(race.map((p) => join(p, code)));
  await host.waitForFunction(() => __party.roster.length === 8, null, { timeout: 45000 });
  await waitAll(race, () => __party.roster.length === 8 || /đầy|full/i.test(document.querySelector('#title-msg').textContent));
  const accepted = [], rejected = [];
  for (const p of race) (await ev(p, () => __party.roster.length === 8) ? accepted : rejected).push(p);
  assert.equal(accepted.length, 2); assert.equal(rejected.length, 1);
  pages.push(...accepted); await rejected[0].ctx.close();
  await waitAll(pages, () => __party.roster.length === 8);
  report.capRace = { accepted: 2, rejectedFull: 1, hostDataConnections: await ev(host, () => __party.net.conns.size) };
  assert.equal(report.capRace.hostDataConnections, 7);
  report.eightMesh = await mesh(pages, 8); log('8-context mesh connected; 9th rejected');
  const rosters = await Promise.all(pages.map((p) => ev(p, () => __party.roster)));
  assert(rosters.every((r) => JSON.stringify(r) === JSON.stringify(rosters[0])));
  assert.deepEqual(rosters[0].map((r) => r.index).sort(), [0,1,2,3,4,5,6,7]);
  report.uniqueRosterIndices = true;
  // Repeated roster updates must not multiply MediaConnections.
  await ev(host, () => { for (let i = 0; i < 5; i++) __party.voice.connectAll(__party.roster.map((r) => r.id)); });
  assert.equal((await mesh(pages, 8)).pairs, 28);
  // Check a closed outgoing call reconnects once without creating duplicates.
  const caller = host;
  const redial = await ev(caller, () => {
    const v = __party.voice;
    const r = [...v.remotes].find(([id]) => v.myId < id);
    if (!r) return false;
    r[1].call.close(); return true;
  });
  if (!redial) {
    await ev(pages[1], () => [...__party.voice.remotes.values()][0].call.close());
  }
  await mesh(pages, 8); report.voiceReconnect = true;
  // Disconnection in lobby frees a slot; a new participant reuses its colour.
  const left = pages.pop(), leftIndex = await ev(left, () => __party.roster.find((r) => r.id === __party.net.id).index);
  await left.click('#btn-leave'); await left.ctx.close();
  await waitAll(pages, () => __party.roster.length === 7);
  await mesh(pages, 7);
  const replacement = await tab('Replacement'); await join(replacement, code); pages.push(replacement);
  await waitAll(pages, () => __party.roster.length === 8);
  assert.equal(await ev(replacement, () => __party.roster.find((r) => r.id === __party.net.id).index), leftIndex);
  await mesh(pages, 8); report.lobbyLeaveRejoin = true;
  // Phone lobby: all rows reachable by scrolling and start/mic controls visible.
  await host.setViewportSize({ width: 844, height: 390 });
  await host.locator('#lobby-players').scrollIntoViewIfNeeded();
  report.lobbyLayout = await ev(host, () => {
    const ul = document.querySelector('#lobby-players'); ul.scrollTop = ul.scrollHeight;
    const row = ul.lastElementChild.getBoundingClientRect(), box = ul.getBoundingClientRect();
    const buttons = ['btn-start', 'btn-mic'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, top: r.top, bottom: r.bottom }; });
    return { rows: ul.children.length, scrollHeight: ul.scrollHeight, clientHeight: ul.clientHeight,
      lastRowVisible: row.bottom <= box.bottom + 1 && row.top >= box.top - 1, buttons, viewport: innerHeight };
  });
  assert(report.lobbyLayout.lastRowVisible);
  report.lobbyLayout.controlsReachable = [];
  for (const id of ['btn-start', 'btn-mic']) {
    await host.locator(`#${id}`).scrollIntoViewIfNeeded();
    const visible = await host.locator(`#${id}`).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert(visible); report.lobbyLayout.controlsReachable.push(id);
  }
  await host.screenshot({ path: 'raw/verification/party-lobby-8.png' });
  await host.setViewportSize({ width: 640, height: 400 });
  // Real getUserMedia with Chromium's fake device, replacing already-connected silent tracks.
  for (const p of pages) await p.click('#btn-mic');
  await waitAll(pages, () => !!__party.voice.stream);
  log('Lobby rejoin/layout passed; fake microphones enabled');
  const before = await Promise.all(pages.map((p) => ev(p, () => __party.voice.diagnostics()))), start = Date.now();
  await new Promise((r) => setTimeout(r, 8000));
  const after = await Promise.all(pages.map((p) => ev(p, () => __party.voice.diagnostics()))), seconds = (Date.now() - start) / 1000;
  report.voice = { seconds, pairs: 28, peers: after.map((rows, i) => ({
    connected: rows.length, uploadKbps: rows.reduce((s, r) => { const b = before[i].find((b) => b.id === r.id); return s + (r.sent - b.sent) * 8 / (r.sentAt - b.sentAt); }, 0),
    downloadKbps: rows.reduce((s, r) => { const b = before[i].find((b) => b.id === r.id); return s + (r.received - b.received) * 8 / (r.receivedAt - b.receivedAt); }, 0),
    packetsLost: rows.reduce((s, r) => s + r.packetsLost - before[i].find((b) => b.id === r.id).packetsLost, 0), maxBitrates: rows.map((r) => r.maxBitrates), codecs: rows[0].codecs,
  })) };
  assert(report.voice.peers.every((p) => p.uploadKbps > 0 && p.downloadKbps > 0));
  assert(report.voice.peers.every((p) => p.maxBitrates.every((b) => b.length === 1 && b[0] === 24000)));
  await ev(host, () => __party.voice.setMuted(true));
  assert(await ev(host, () => __party.voice.stream.getAudioTracks().every((t) => !t.enabled)));
  await ev(host, () => __party.voice.setMuted(false)); report.mute = true;
  log(`Voice bandwidth measured; checking a ${roundPlayers}-player round`);
  for (let i = 0; i < 8 - roundPlayers; i++) {
    const p = pages.pop();
    await ev(p, () => __party.net.close()); await p.ctx.close();
  }
  await waitAll(pages, (n) => __party.roster.length === n, roundPlayers);
  await mesh(pages, roundPlayers);
  report.roundContexts = roundPlayers;
  // DOM click invokes the real start handler without waiting for a composited
  // pointer response while six worlds are being constructed on one machine.
  await ev(host, () => document.querySelector('#btn-start').click());
  await waitAll(pages, () => __cnd.game?.started, null, 120000);
  await ev(host, () => { __cnd.game.ai.update = () => {}; }); // deterministic authority/death setup only
  report.round = await Promise.all(pages.map((p) => ev(p, () => ({ players: __cnd.game.players.size, seed: __cnd.game.seed,
    ai: !!__cnd.game.ai, skins: __cnd.game.human.skins.length, me: { x: __cnd.game.me.x, z: __cnd.game.me.z },
    dataPCs: Object.values(__party.net.peer.connections).flat().filter((c) => c.type === 'data').length,
    mediaPCs: Object.values(__party.net.peer.connections).flat().filter((c) => c.type === 'media').length }))));
  assert(report.round.every((r) => r.players === roundPlayers && r.seed === report.round[0].seed && r.skins === 8 && r.mediaPCs === roundPlayers - 1));
  assert.deepEqual(report.round.map((r) => r.dataPCs), Array.from({length:roundPlayers}, (_,i)=>i ? 1 : roundPlayers - 1));
  report.snapshotBytes = await ev(host, () => new TextEncoder().encode(JSON.stringify(__cnd.game.makeSnap())).length);
  assert.deepEqual(report.round.map((r) => r.ai), Array.from({length:roundPlayers}, (_,i)=>i===0));
  report.spawnIntegration = { uniqueLocalPositions: new Set(report.round.map((r) => `${r.me.x.toFixed(2)},${r.me.z.toFixed(2)}`)).size,
    expected: expectedSpawns, integrated: 'game.js and player.js both use partySpawnOffset; no injected spawn patch' };
  assert.equal(report.spawnIntegration.uniqueLocalPositions, expectedSpawns);
  report.questScaling = await ev(host, () => __cnd.game.quest.playerCount == null ? null : ({ count: __cnd.game.quest.playerCount, evidence: __cnd.game.quest.evidenceBudget, quorum: __cnd.game.quest.quorum([...__cnd.game.players.values()]) }));
  if (report.questScaling) {
    assert.equal(report.questScaling.count, roundPlayers);
    assert.equal(report.questScaling.evidence, 6);
    assert.equal(report.questScaling.quorum, 4);
  }
  const victim = pages[1], victimId = await ev(victim, () => __cnd.game.myId);
  await ev(host, () => { const g = __cnd.game; g.ai.setState('chase'); g.ai.x = g.me.x + 40; g.ai.z = g.me.z + 40; g.ai.targetId = g.myId; });
  await waitAll(pages.slice(1), () => __cnd.game.mon.s === 'chase');
  const scale6 = await ev(host, () => ({ ctx: __cnd.game.aiCtx(), chase: __cnd.game.ai.ctxSpeed(__cnd.game.aiCtx()) }));
  assert.equal(scale6.ctx.playerCount, roundPlayers);
  await ev(host, (id) => __cnd.game.hostEvent({ k: 'kill', id }), victimId);
  await waitAll(pages, (id) => !__cnd.game.players.get(id).alive, victimId);
  await ev(victim, () => { __cnd.game.jumpscare = null; });
  report.spectator = await ev(victim, (n) => {
    const g = __cnd.game, ids = [];
    for (let i = 0; i < n - 1; i++) { g.spectateIdx = i; g.updateSpectator(); ids.push(g.spectateTarget().id); }
    g.spectateIdx = n - 1; g.updateSpectator();
    return { uniqueTargets: new Set(ids).size, wrap: g.spectateTarget().id === ids[0], text: document.querySelector('#spectate').textContent };
  }, roundPlayers);
  assert.equal(report.spectator.uniqueTargets, roundPlayers - 1); assert(report.spectator.wrap && report.spectator.text);
  await victim.screenshot({ path: `raw/verification/party-spectator-${roundPlayers}.png` });
  const scale5 = await ev(host, () => ({ ctx: __cnd.game.aiCtx(), chase: __cnd.game.ai.ctxSpeed(__cnd.game.aiCtx()) }));
  assert.equal(scale5.ctx.playerCount, roundPlayers - 1); assert(scale5.chase < scale6.chase);
  // Peer state reaches host and all other clients through normal snapshots.
  const mover = pages[2], moverId = await ev(mover, () => __cnd.game.myId);
  const target = await ev(mover, () => { const g = __cnd.game; g.me.x += 0.5; return { x: g.me.x, z: g.me.z }; });
  await waitAll([host, ...pages.slice(3)], ({ id, x, z }) => { const p = __cnd.game.players.get(id); return Math.hypot(p.x - x, p.z - z) < 0.2; }, { id: moverId, ...target });
  report.snapshotMovement = true;
  const disconnect = pages.pop(), disconnectId = await ev(disconnect, () => __cnd.game.myId);
  await ev(disconnect, () => __party.net.close()); await disconnect.ctx.close();
  await waitAll(pages, (id) => !__cnd.game.players.get(id).alive, disconnectId, 90000);
  await mesh(pages, roundPlayers - 1);
  const scale4 = await ev(host, () => __cnd.game.aiCtx()); assert.equal(scale4.playerCount, roundPlayers - 2);
  report.liveDifficulty = { initial: scale6, afterDeath: scale5, afterDisconnect: scale4 };
  report.hostAuthority = true;
  assert.equal(report.errors.length, 0, report.errors.join('\n'));
  log('All party checks passed');
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  report.failure = e.stack;
  report.failureStates = await Promise.all(pages.filter((p) => !p.isClosed()).map((p) => ev(p, () => ({
    roster: window.__party?.roster?.length,
    media: [...(window.__party?.voice?.remotes || [])].map(([id, r]) => ({ id, stream: !!r.src, state: r.call.peerConnection?.connectionState })),
    started: window.__cnd?.game?.started,
  })).catch(() => null)));
  console.error(e);
  throw e;
} finally {
  await writeFile(`raw/verification/party-peerjs${relayOnly ? '-relay' : ''}.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
