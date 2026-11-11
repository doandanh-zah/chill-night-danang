// C4 QA harness. Evidence level for everything built on this file: CPU module.
//
// Real: src/main.js (complete, in a VM per client), src/net.js, NetworkSession,
// server/network.mjs on loopback, src/game.js constructor and handlers,
// GameAuthority, MonsterAI, generated level, economy/ritual/street/network modules.
// Substituted: PeerJS DataConnection, DOM elements, renderer/post/voice/audio output,
// capture view (the real createCaptureSignal clock is kept, WebGL is not).
// A pass here says nothing about WebRTC, shaders, audible sound or human play.
//
// First import on purpose: game modules are loaded dynamically below and need the PeerJS
// and view substitutions. `node --import .../register.mjs` still works; it is the same module.
import './register.mjs';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { randomBytes, webcrypto } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve as resolvePath, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fabric } from './fake-peerjs.mjs';

export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
// Mutation runs point this at a patched copy outside the repository; default is the checkpoint.
export const SOURCE_ROOT = process.env.C4_SOURCE_ROOT ? resolvePath(process.env.C4_SOURCE_ROOT) + '/' : REPO_ROOT;
export const settle = (ms = 40) => pause(ms);
export { fabric };

function classList() {
  const set = new Set();
  return { contains: (n) => set.has(n), add: (...n) => n.forEach((x) => set.add(x)), remove: (...n) => n.forEach((x) => set.delete(x)),
    toggle(n, on) { if (on ?? !set.has(n)) set.add(n); else set.delete(n); }, items: set };
}
function makeElement(id) {
  const el = { id, value: '', textContent: '', innerHTML: '', style: {}, classList: classList(), children: [], disabled: false,
    previousElementSibling: { textContent: '' }, addEventListener() {}, removeEventListener() {}, querySelector: () => makeElement(`${id}:q`),
    querySelectorAll: () => [], focus() {}, click() { return el.onclick?.(); }, append(...nodes) { el.children.push(...nodes); }, appendChild(node) { el.children.push(node); return node; },
    replaceChildren() { el.children.length = 0; }, scrollIntoView() {} };
  el.firstElementChild = { style: {} };
  return el;
}
function makeDocument() {
  const elements = new Map();
  return { hidden: false, visibilityState: 'visible', body: { classList: classList() }, pointerLockElement: null,
    getElementById(id) { if (!elements.has(id)) elements.set(id, makeElement(id)); return elements.get(id); },
    querySelector: () => makeElement('query'), querySelectorAll: () => [], createElement: (tag) => makeElement(tag),
    addEventListener() {}, removeEventListener() {}, documentElement: { requestFullscreen: async () => {} }, elements };
}

// src/game.js and its imports read these at module load and at runtime. All clients
// in this process share them, so per-client hidden-page state cannot be expressed
// here; tests use Game.setPresentationForeground, the public per-client hook.
export const sharedDocument = makeDocument();
Object.assign(globalThis, {
  document: sharedDocument, window: globalThis, localStorage: { getItem: () => null, setItem() {} },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  requestAnimationFrame: () => 0, cancelAnimationFrame() {}, innerWidth: 1000, innerHeight: 700, devicePixelRatio: 1,
});

class StubRenderer { setPixelRatio() {} setSize() {} setRenderTarget() {} clear() {} render() {} compile() {} }
class StubCamera { constructor(fov) { this.fov = fov; this.position = { x: 0, y: 0, z: 0 }; } updateProjectionMatrix() {} }
class StubScene { add() {} remove() {} }
const STUB_THREE = { WebGLRenderer: StubRenderer, Scene: StubScene, Color: class {}, FogExp2: class {}, AmbientLight: class {}, PerspectiveCamera: StubCamera, ACESFilmicToneMapping: 0 };

class StubPostFX {
  constructor() { this.analog = []; this.renders = 0; }
  setSize() {} setAnalog() {} resetAnalog() {} dispose() {} render() { this.renders++; } triggerAnalog(kind) { this.analog.push(kind); }
  async compileSceneAsync() { return true; }
}
class StubInput {
  constructor() { this.keys = new Set(); this.edges = new Set(); this.enabled = false; this.interactHeld = false; this.locked = false; }
  takeLook() { return [0, 0]; } takeActions() { return {}; } releaseLock() {} requestLock() {} resetTouchState() {}
}
class AudioSpy {
  constructor() { this.events = []; this.ctx = { state: 'running', suspend: async () => {} }; this.panModel = ''; this.tension = []; }
  event(kind, options) { this.events.push({ kind, id: options?.id ?? null }); return true; }
  setVolume() {} setAmbientVolume() {} resume() {} startAmbience() {} stopAmbience() {} setTension() {} updateListener() {} heartbeat() {} play() {} async load() {}
}
class VoiceStub {
  constructor() { this.stream = null; this.muted = false; }
  setForeground() {} setVolume() {} connectAll() {} drop() {} close() {} setMuted() {} sample() { return 0; } status() { return {}; }
}
function autoStub() { return class { constructor() {} }; }

function parseImports(source) {
  const bindings = []; const statements = [];
  const re = /^import\s+(?:(.+?)\s+from\s+)?['"]([^'"]+)['"];?[ \t]*\n/gm;
  let m;
  while ((m = re.exec(source))) {
    statements.push(m[0]);
    if (!m[1]) continue;
    const specifier = m[2];
    let clause = m[1].trim();
    const namespace = clause.match(/\*\s+as\s+(\w+)/);
    if (namespace) { bindings.push({ specifier, imported: '*', local: namespace[1] }); clause = clause.replace(namespace[0], ''); }
    const named = clause.match(/\{([^}]*)\}/);
    if (named) {
      for (const part of named[1].split(',').map((p) => p.trim()).filter(Boolean)) {
        const [imported, local] = part.split(/\s+as\s+/).map((s) => s.trim());
        bindings.push({ specifier, imported, local: local || imported });
      }
      clause = clause.replace(named[0], '');
    }
    const fallback = clause.replace(/,/g, '').trim();
    if (fallback) bindings.push({ specifier, imported: 'default', local: fallback });
  }
  return { bindings, statements };
}

const REAL_MAIN_IMPORTS = new Set(['./net.js', './miquang/contract.js', './web-demo/network/protocol.js', './geography.js', './config.js',
  './miquang/gameplay/transport-diagnostics.js', './i18n.js', './level.js']);

async function loadRoundModules(root) {
  const at = (p) => import(pathToFileURL(join(root, p)).href);
  const [economy, ritual, street, network, anchors, queries, signal] = await Promise.all([
    at('src/miquang/economy/index.js'), at('src/miquang/ritual/index.js'), at('src/miquang/street/index.js'), at('src/miquang/network/index.js'),
    at('src/miquang/city/anchors.js'), at('src/miquang/city/queries.js'), at('src/miquang/render/capture-signal.js'),
  ]);
  return { economy, ritual, street, network, anchors, queries, signal };
}

// Exactly one window per Game. The view is absent (no WebGL); the receipt, dedupe,
// cooldown and clock are the shipped createCaptureSignal.
function makeCaptureView(createCaptureSignal, options, registry) {
  const signal = createCaptureSignal({ roundId: options.roundId, localActorId: options.localActorId, reducedMotion: options.reducedMotion });
  const view = {
    triggers: [], shown: [], cancels: 0, disposed: false, assetStatus: 'cpu-signal-only-no-webgl',
    async prepare() { return true; },
    trigger(receipt) { const shown = signal.trigger(receipt); view.triggers.push({ eventId: receipt.eventId, shown }); if (shown) view.shown.push(receipt.eventId); return shown; },
    render(t) { return signal.sample(t); },
    cancel() { view.cancels++; signal.cancel(); },
    dispose() { view.disposed = true; signal.dispose(); },
    setReducedMotion(v) { signal.setReducedMotion(v); },
    get active() { return signal.active; },
    get timeRemaining() { return signal.timeRemaining; },
  };
  registry.push(view);
  return view;
}

export class Client {
  constructor(harness, name) { this.harness = harness; this.name = name; }
  async load() {
    const { root } = this.harness;
    const source = await readFile(join(root, 'src/main.js'), 'utf8');
    const { bindings, statements } = parseImports(source);
    let body = source;
    for (const s of statements) body = body.replace(s, '');
    if (/^import\s/m.test(body)) throw Error('Unparsed import statement in src/main.js');
    const end = body.lastIndexOf('\nboot()');
    if (end < 0) throw Error('boot() call not found');
    body = body.slice(0, end).replaceAll('import.meta.env.DEV', 'false');

    this.document = makeDocument();
    this.windowEvents = new Map();
    this.captureViews = [];
    const context = {
      console: { ...console, warn() {}, error: (...args) => this.harness.consoleErrors.push(args.map(String).join(' ')) },
      setTimeout, clearTimeout, setInterval, clearInterval, performance, TextEncoder, crypto: webcrypto, Blob: class {},
      URL: Object.assign(function () {}, { createObjectURL: () => 'blob:fixture' }), Worker: class {},
      window: { devicePixelRatio: 1 }, document: this.document, localStorage: { getItem: () => null, setItem() {} },
      innerWidth: 1000, innerHeight: 700, requestAnimationFrame: () => 0,
      addEventListener: (type, fn) => { if (!this.windowEvents.has(type)) this.windowEvents.set(type, []); this.windowEvents.get(type).push(fn); },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      navigator: {},
    };
    const roundModules = this.harness.roundModules;
    const realModuleCache = new Map();
    const realModule = async (specifier) => {
      if (!realModuleCache.has(specifier)) realModuleCache.set(specifier, await import(pathToFileURL(join(root, 'src', specifier.replace(/^\.\//, ''))).href));
      return realModuleCache.get(specifier);
    };
    const level = this.harness.level;
    const overrides = { randomSeed: () => this.harness.seed, Voice: VoiceStub, AudioEngine: AudioSpy, Input: StubInput, isTouch: false, PostFX: StubPostFX, boundedPixelRatio: (w, h, p) => p, cullTiny() {}, ...this.harness.mainOverrides };
    for (const b of bindings) {
      if (Object.hasOwn(overrides, b.local)) { context[b.local] = overrides[b.local]; continue; }
      if (b.specifier === 'three') { context[b.local] = STUB_THREE; continue; }
      if (b.local === 'levelAPI') { const real = await realModule('./level.js'); context.levelAPI = { ...real, generateMiquangLevel: (seed) => level(seed, real) }; continue; }
      if (b.specifier === './game.js') { const real = await this.harness.gameModule(); context[b.local] = real[b.imported]; continue; }
      if (REAL_MAIN_IMPORTS.has(b.specifier)) { const real = await realModule(b.specifier); context[b.local] = b.imported === '*' ? real : real[b.imported]; continue; }
      context[b.local] = autoStub();
    }
    this.vm = vm.createContext(context);
    vm.runInContext(body, this.vm, { filename: `main.js (${this.name})` });
    if (roundModules) {
      this.vm.__modules = this.harness.gameModules((options) => makeCaptureView(roundModules.signal.createCaptureSignal, options, this.captureViews));
      this.run("assets={tex:{},actors:{},props:{}};modules=__modules;integrationGaps=[];rebuildPost();show('title');");
    } else this.run("assets={tex:{},actors:{},props:{}};integrationGaps=[];rebuildPost();show('title');");
    this.el('name').value = this.name;
    return this;
  }
  run(code) { return vm.runInContext(code, this.vm); }
  el(id) { return this.document.getElementById(id); }
  get net() { return this.run('net'); }
  get game() { return this.run('game'); }
  get screen() { return this.run('current'); }
  get audio() { return this.run('audio'); }
  get captureView() { return this.captureViews.at(-1); }
  get title() { return this.el('title-msg').textContent; }
  // main.js reports a failed host only through title-msg and a console.warn this VM silences.
  async host() {
    await this.el('btn-host').onclick(); await settle();
    if (!this.net) throw Error(`host failed for ${this.name}: ${this.title || 'no title-msg'}`);
    return this.net.code;
  }
  async join(code) { this.el('code').value = code; await this.el('btn-join').onclick(); await settle(); }
  captionLog() { return this.captions ??= []; }
}

// src/map-data.js selects its Node file loader when `document` is undefined at first
// evaluation, so the map has to load before this harness's DOM globals are visible.
export async function primeMapData(root) {
  const saved = globalThis.document;
  delete globalThis.document;
  try { await import(pathToFileURL(join(root, 'src/map-data.js')).href); }
  finally { globalThis.document = saved; }
}

export async function createHarness({ root = SOURCE_ROOT, serviceRoot = REPO_ROOT, seed = 31415, realGame = true, mainOverrides = {}, config: configOverrides = {} } = {}) {
  fabric.reset();
  await primeMapData(root);
  const { createNetworkService } = await import(pathToFileURL(join(serviceRoot, 'server/network.mjs')).href);
  const { readConfig } = await import(pathToFileURL(join(serviceRoot, 'server/network-config.mjs')).href);
  const config = readConfig({ NETWORK_ORIGINS: 'http://127.0.0.1:9', TURN_HOST: 'turn.c4.invalid', TURN_SHARED_SECRET: randomBytes(32).toString('hex'), ...configOverrides });
  const service = createNetworkService(config);
  await new Promise((done) => service.server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${service.server.address().port}`;
  globalThis.location = { origin };
  let roundModules = null, levels = new Map();
  if (realGame) roundModules = await loadRoundModules(root);
  const harness = {
    root, seed, service, origin, mainOverrides, clients: [], consoleErrors: [], roundModules,
    level(s, real) { if (!levels.has(s)) levels.set(s, real.generateMiquangLevel(s)); return levels.get(s); },
    gameModule: () => import(pathToFileURL(join(root, 'src/game.js')).href),
    gameModules(createCapturePresentation) {
      const { economy, ritual, street, network, anchors, queries } = roundModules;
      const view = () => ({ root: { visible: false }, lightOrigin: { x: 0, y: 0, z: 0 }, lightDir: { x: 0, y: 0, z: -1 }, update() {}, dispose() {} });
      return { economy, ritual, network, street: { ...street, createStreetView: () => ({ update() {}, dispose() {}, lightSources: () => [] }) },
        city: anchors, cityQueries: queries, actors: { createMiquangActor: view },
        render: { createFlashlightPool: () => ({ prepare() {}, update() {}, dispose() {} }), createCapturePresentation } };
    },
    async client(name) { const client = await new Client(harness, name).load(); harness.clients.push(client); return client; },
    async party(names = ['host', 'guest'], { beforeStart } = {}) {
      const [host, ...guests] = await Promise.all(names.map((n) => harness.client(n)));
      const code = await host.host();
      for (const guest of guests) await guest.join(code);
      await settle();
      beforeStart?.([host, ...guests]);
      host.el('btn-start').onclick();
      const all = [host, ...guests];
      await until(() => all.every((c) => c.game?.started), 8000, 'all clients started');
      for (const c of all) c.captions = wrapCaption(c.game);
      return { host, guests, guest: guests[0], all };
    },
    // A fresh process starts with empty rooms/tokens: every lease it does not know is a 401.
    async restartService() {
      const port = harness.service.server.address().port;
      await harness.service.close();
      harness.service = createNetworkService(config);
      await new Promise((done) => harness.service.server.listen(port, '127.0.0.1', done));
    },
    async close() {
      for (const client of harness.clients) { try { client.run('disposeRound();voice?.close();net?.close();net=null;'); } catch {} }
      fabric.reset();
      await harness.service.close();
    },
  };
  return harness;
}

function wrapCaption(game) {
  const log = [], original = game.caption.bind(game);
  game.caption = (text) => { log.push(text); return original(text); };
  return log;
}

export async function until(check, timeoutMs = 3000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await pause(5);
  }
  throw Error(`timed out waiting for ${label}`);
}

// Main samples the capture clock every rendered frame; the harness does the same.
function frame(game, dt) { game.update(dt, {}); game.capture?.render?.(game.time); }

export function advance(game, seconds, dt = 0.05, afterStep) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) { frame(game, dt); afterStep?.(i); }
}

function placeFarFromGhost(game) {
  const ghost = game.ai.snapshot();
  for (const id of Object.keys(game.run.players)) {
    if (id === game.myId) { game.me.x = ghost.x + 180; game.me.z = ghost.z + 180; }
    else Object.assign(game.run.players[id], { x: ghost.x + 180, z: ghost.z + 180 });
  }
}

// Advances a host round with nobody in reach of the ghost, so no unplanned capture.
export function advanceSafely(game, seconds, dt = 0.05) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) { placeFarFromGhost(game); frame(game, dt); }
}

// Runs real Game.update + real MonsterAI until the AI itself emits a capture that the
// authority accepts. The only harness write is the victim's position, placed in kill
// range; distance, LOS, retreat, grace, ledger and publication are all shipped code.
// Past the 30 s ghost grace at a real-time-compatible send rate (see ghostCapture).
export async function warmup({ host, guests }, seconds = 31) {
  const dt = 0.25;
  for (let i = 0, steps = Math.ceil(seconds / dt); i < steps; i++) {
    advanceSafely(host.game, dt, dt);
    for (const guest of guests) advance(guest.game, dt, dt);
    if (i % 8 === 7) await settle(40);
  }
  await settle(60);
}

export async function ghostCapture(host, victimId, { guests = [], limit = 150 } = {}) {
  const game = host.game, before = game.run.lifeEvents.length;
  const place = (id, x, z) => { if (id === game.myId) { game.me.x = x; game.me.z = z; } else Object.assign(game.run.players[id], { x, z }); };
  // Coarse steps while the ghost cannot act, so simulated time stays inside the real
  // host-state rate budget of an admitted link (240 frames, 120 per second refill).
  const waiting = () => game.run.players[victimId].protectedUntil > game.now || game.run.players[victimId].recoverUntil > game.now || game.ai.time < game.ai.retreatUntil;
  for (let elapsed = 0, step = 0; elapsed < limit && game.run.lifeEvents.length === before; step++) {
    const dt = waiting() ? 0.25 : 0.05;
    const ghost = game.ai.snapshot();
    if (game.ai.active) for (const id of Object.keys(game.run.players)) {
      if (id === victimId) place(id, ghost.x + 0.2, ghost.z); else place(id, ghost.x + 180, ghost.z + 180);
    }
    frame(game, dt);
    for (const guest of guests) if (guest.game) frame(guest.game, dt);
    elapsed += dt;
    if (step % 10 === 9) await settle(1);
  }
  if (game.run.lifeEvents.length === before) throw Error('real AI produced no accepted capture within the limit');
  await settle();
  for (const client of [host, ...guests]) if (client.net?.counters?.stateThrottled) throw Error('harness exceeded the real host-state budget; result would be an artifact');
  return game.run.lifeEvents.at(-1);
}

export function faces(client) { return client.captureViews.flatMap((v) => v.shown); }
export function cues(client, kind) { return client.audio.events.filter((e) => e.kind === kind); }

// Fixture only: shortens the lease so the next heartbeat crosses the 60 s refresh lead.
export function expireIceSoon(net) { net.session.ice = { ...net.session.ice, expiresAt: Date.now() + 30000 }; }

export async function loadAuthorityEnv(root = SOURCE_ROOT, seed = 31415) {
  await primeMapData(root);
  const at = (p) => import(pathToFileURL(join(root, p)).href);
  const [{ GameAuthority }, adapters, gameplayValidation, level, modules] = await Promise.all([
    at('src/miquang/gameplay/authority.js'), at('src/miquang/gameplay/adapters.js'), at('src/miquang/gameplay/validation.js'), at('src/level.js'), loadRoundModules(root),
  ]);
  const generated = level.generateMiquangLevel(seed), anchors = adapters.economyAnchors(modules.anchors.buildMiquangAnchors(generated), modules.street);
  const world = modules.queries.createMiquangWorldQueries(generated);
  return { GameAuthority, anchors, world, modules, validators: (playerIds) => gameplayValidation.createSectionValidators({ anchors, playerIds, streetVersion: modules.street.STREET_VERSION, networkValidators: modules.network }) };
}

export function resolveFromRepo(...parts) { return resolvePath(REPO_ROOT, ...parts); }
