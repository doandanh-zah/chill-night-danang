import * as THREE from 'three';
import './style.css';
import { AudioEngine } from './audio.js';
import { Input, isTouch } from './input.js';
import { loadTextures, World } from './world.js';
import { loadHuman, MonsterView } from './characters.js';
import { generateLevel } from './level.js';
import { loadBridgeModel } from './dragon.js';
import { PostFX } from './postfx.js';
import { Net } from './net.js';
import { Voice } from './voice.js';
import { Game, escapeHtml } from './game.js';
import { randomSeed } from './rng.js';
import { t, applyI18n, getLang, setLang } from './i18n.js';
import { PLAYER_COLORS, MAX_PLAYERS, CELL } from './config.js';
import { MAP_VERSION } from './geography.js';

const $ = (id) => document.getElementById(id);

// ---------- settings ----------
const settings = { sens: 1, vol: 0.8, ambVol: 0.6, quality: isTouch ? 'low' : 'high', fps: isTouch ? 30 : 60, name: '' };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('cnd.settings') || '{}'));
} catch {}
const saveSettings = () => {
  try {
    localStorage.setItem('cnd.settings', JSON.stringify(settings));
  } catch {}
};

// ---------- renderer ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a12);
// Night murk: distant blocks sink into a cold haze; near streets stay legible.
scene.fog = new THREE.FogExp2(0x0d121c, 0.0016);
scene.add(new THREE.AmbientLight(0x7d8cab, 0.09));
// Near plane 0.12 (was 0.08): 50% more depth precision for distant façades.
const camera = new THREE.PerspectiveCamera(72, 1, 0.12, 18000);
scene.add(camera);

let post = null;
// Dynamic resolution: the render scale drops when frames miss the budget and
// creeps back when there is headroom, so weak or throttling (hot) devices keep
// a steady frame rate instead of stuttering. Base ratios are per quality tier;
// High uses MSAA (postfx.js) instead of a 2x pixel ratio.
const dyn = { scale: 1, acc: 0, n: 0, slow: 0, fast: 0 };
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const base = settings.quality === 'low' ? Math.min(dpr, 1.25) * 0.75 : settings.quality === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
  return Math.max(0.5, base * dyn.scale);
}
function adaptResolution(interval) {
  const budget = 1000 / settings.fps;
  dyn.acc += interval;
  if (++dyn.n < 30) return;
  const avg = dyn.acc / dyn.n;
  dyn.acc = dyn.n = 0;
  const min = settings.quality === 'low' ? 0.6 : 0.55;
  let next = dyn.scale;
  if (avg > budget * 1.2) {
    dyn.fast = 0;
    if (++dyn.slow >= 2) {
      dyn.slow = 0;
      next = Math.max(min, dyn.scale - 0.1);
    }
  } else if (avg < budget * 1.06) {
    dyn.slow = 0;
    if (++dyn.fast >= 6) {
      dyn.fast = 0;
      next = Math.min(1, dyn.scale + 0.05);
    }
  } else dyn.slow = dyn.fast = 0;
  if (next !== dyn.scale) {
    dyn.scale = next;
    resize();
  }
}
function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 85 : 72;
  camera.updateProjectionMatrix();
  post?.setSize(w, h, pixelRatio());
}
function rebuildPost() {
  post?.dispose();
  post = new PostFX(renderer, scene, camera, settings.quality);
  resize();
}
addEventListener('resize', resize);

const audio = new AudioEngine();
audio.panModel = settings.quality === 'low' ? 'equalpower' : 'HRTF';
audio.setVolume(settings.vol);
audio.setAmbientVolume(settings.ambVol);
const input = new Input(canvas);
input.sensitivity = settings.sens;

let assets = null;
let attract = null;
let game = null;
let net = null;
let voice = null;
let roster = [];
let readySet = new Set();
let round = null;
let roundSerial = 0;
let endingFrozen = false;

// ---------- screens ----------
const SCREENS = ['boot', 'title', 'howto', 'settings', 'lobby', 'loading', 'pause', 'end'];
let returnTo = 'title';
function show(name) {
  for (const s of SCREENS) $(s).classList.toggle('show', s === name);
  current = name;
}
let current = 'boot';

function setBar(id, v) {
  $(id).style.width = `${Math.round(v * 100)}%`;
}

// ---------- boot ----------
async function boot() {
  applyI18n();
  rebuildPost();
  let p = [0, 0, 0, 0];
  const upd = () => setBar('boot-bar', p[0] * 0.25 + p[1] * 0.25 + p[2] * 0.2 + p[3] * 0.3);
  const [tex, human, , bridge] = await Promise.all([
    loadTextures(renderer, (v) => ((p[0] = v), upd())),
    loadHuman((v) => ((p[1] = v), upd())),
    audio.load((v) => ((p[2] = v), upd())),
    loadBridgeModel((v) => ((p[3] = v), upd())),
  ]);
  tex.bridgeModel = bridge;
  assets = { tex, human };
  console.info('[cnd] animations:', human.clipNames.join(', '));
  startAttract();
  $('name').value = settings.name || '';
  show('title');
}

// Menu background: a slow walk from the alleys toward the Dragon Bridge, with her standing ahead.
function startAttract() {
  stopAttract();
  const level = generateLevel(randomSeed());
  const world = new World(scene, level, assets.tex, settings.quality);
  const start = level.spawnCell;
  const path = level.path(start, level.exit.cell) || [start];
  const pts = path.map((c) => level.center(c));
  const monster = new MonsterView(assets.human);
  monster.play('idle', 0, 0.5);
  scene.add(monster.root);
  attract = { level, world, pts, s: 0, monster, mIdx: Math.min(pts.length - 1, 7), t: 0 };
  placeAttractMonster();
}
function placeAttractMonster() {
  const a = attract;
  const [x, z] = a.pts[a.mIdx];
  a.monster.root.position.set(x, a.level.heightAt(x, z), z);
  a.monster.root.visible = true;
}
function stopAttract() {
  if (!attract) return;
  attract.world.dispose();
  scene.remove(attract.monster.root);
  attract.monster.dispose();
  attract = null;
}
function updateAttract(dt) {
  const a = attract;
  a.t += dt;
  a.s += dt * 1.1;
  // Walk along the path, cell to cell.
  const seg = Math.floor(a.s / CELL);
  if (seg >= a.pts.length - 2) {
    startAttract();
    return;
  }
  const f = (a.s % CELL) / CELL;
  const [x0, z0] = a.pts[seg];
  const [x1, z1] = a.pts[seg + 1];
  const [x2, z2] = a.pts[Math.min(seg + 2, a.pts.length - 1)];
  const x = x0 + (x1 - x0) * f;
  const z = z0 + (z1 - z0) * f;
  const lx = x1 + (x2 - x1) * f;
  const lz = z1 + (z2 - z1) * f;
  camera.position.set(x, a.level.heightAt(x, z) + 1.6 + Math.sin(a.t * 1.7) * 0.02, z);
  const yaw = Math.atan2(-(lx - x), -(lz - z));
  camera.rotation.set(Math.sin(a.t * 0.3) * 0.04, yaw + Math.sin(a.t * 0.23) * 0.12, 0, 'YXZ');
  const m = a.monster;
  const mp = m.root.position;
  m.root.rotation.y = Math.atan2(x - mp.x, z - mp.z);
  m.update(dt);
  if (Math.hypot(mp.x - x, mp.z - z) < 9 && a.mIdx < a.pts.length - 1) {
    a.world.disturb = 0.5;
    a.mIdx = Math.min(a.pts.length - 1, a.mIdx + 6);
    placeAttractMonster();
  }
  a.world.monsterPos = { x: mp.x, z: mp.z };
  a.world.update(a.t, camera.position);
}

// ---------- title ----------
let connectingNet = null;
function connectingControls(busy) {
  for (const id of ['btn-host', 'btn-join', 'btn-solo', 'code']) $(id).disabled = busy;
  $('btn-cancel-connect').classList.toggle('hidden', !busy);
}
function connectionError(error, attempt) {
  if (error.type === 'peer-unavailable') return t('errRoomMissing');
  if (error.type === 'room-rejected') return t(error.reason === 'map' ? 'errMap' : error.reason === 'full' ? 'errFull' : 'errStarted');
  if (['network', 'socket-error', 'socket-closed', 'server-error', 'signalling-timeout'].includes(error.type)) return t('errSignalling');
  if (error.type === 'browser-incompatible') return t('errBrowser');
  if (!attempt.relay) return t(attempt.relayIssue === 'unconfigured' ? 'errRelayMissing' : 'errRelayUnavailable');
  return t('errConnectNetwork');
}
$('btn-cancel-connect').onclick = () => {
  const attempt = connectingNet;
  connectingNet = null;
  if (net === attempt) net = null;
  attempt?.close();
  connectingControls(false);
  $('title-msg').textContent = '';
};
function playerName() {
  const n = $('name').value.trim().slice(0, 14) || `Wanderer${(Math.random() * 90 + 10) | 0}`;
  settings.name = $('name').value.trim();
  saveSettings();
  return n;
}
function uiClick() {
  audio.resume();
  audio.play('uiclick', { vol: 0.4 });
}
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) uiClick();
});

$('btn-lang').onclick = () => setLang(getLang() === 'vi' ? 'en' : 'vi');
$('btn-map').onclick = (e) => {
  e.stopPropagation();
  if(game?.started)game.navigation.open=!game.navigation.open;
};
$('btn-howto').onclick = () => show('howto');
$('btn-settings').onclick = () => {
  returnTo = 'title';
  openSettings();
};
for (const b of document.querySelectorAll('.back')) b.onclick = () => show(returnTo === 'pause' ? 'pause' : 'title');

function openSettings() {
  $('set-sens').value = settings.sens;
  $('set-vol').value = settings.vol;
  $('set-amb-vol').value = settings.ambVol;
  $('set-quality').value = settings.quality;
  $('set-fps').value = String(settings.fps);
  show('settings');
}
$('set-sens').oninput = (e) => {
  settings.sens = +e.target.value;
  input.sensitivity = settings.sens;
  saveSettings();
};
$('set-vol').oninput = (e) => {
  settings.vol = +e.target.value;
  audio.setVolume(settings.vol);
  voice?.setVolume(settings.vol);
  saveSettings();
};
$('set-amb-vol').oninput = (e) => {
  settings.ambVol = +e.target.value;
  audio.setAmbientVolume(settings.ambVol);
  saveSettings();
};
$('set-quality').onchange = (e) => {
  settings.quality = e.target.value;
  audio.panModel = settings.quality === 'low' ? 'equalpower' : 'HRTF';
  dyn.scale = 1;
  saveSettings();
  rebuildPost();
};
$('set-fps').onchange = (e) => {
  settings.fps = +e.target.value === 30 ? 30 : 60;
  dyn.scale = 1;
  saveSettings();
  resize();
};

$('btn-solo').onclick = () => {
  const name = playerName();
  net = Net.solo();
  voice = null;
  roster = [{ id: 'solo', name, index: 0 }];
  startRound(randomSeed());
};

$('btn-host').onclick = async () => {
  if (connectingNet) return;
  const name = playerName();
  const attempt = new Net();
  connectingNet = net = attempt;
  connectingControls(true);
  $('title-msg').textContent = t('creating');
  try {
    await attempt.host();
  } catch (e) {
    if (net !== attempt) return;
    console.warn(e);
    $('title-msg').textContent = connectionError(e, attempt);
    attempt.close();
    net = null;
    return;
  } finally {
    if (connectingNet === attempt) { connectingNet = null; connectingControls(false); }
  }
  if (net !== attempt) return;
  $('title-msg').textContent = '';
  roster = [{ id: net.id, name, index: 0, host: true }];
  wireNet();
  enterLobby();
};

$('btn-join').onclick = async () => {
  if (connectingNet) return;
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 5) {
    $('code').focus();
    return;
  }
  const name = playerName();
  $('title-msg').textContent = t('connecting');
  const attempt = new Net();
  connectingNet = net = attempt;
  connectingControls(true);
  attempt.on('progress', key => { if (net === attempt) $('title-msg').textContent = t(key); });
  wireNet();
  try {
    await attempt.join(code, { t: 'hello', name, mapVersion: MAP_VERSION });
  } catch (e) {
    if (net !== attempt) return;
    console.warn(e);
    $('title-msg').textContent = connectionError(e, attempt);
    attempt.close();
    net = null;
    return;
  } finally {
    if (connectingNet === attempt) { connectingNet = null; connectingControls(false); }
  }
  if (net !== attempt) return;
  $('title-msg').textContent = '';
  enterLobby();
};
$('code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-join').click();
});

// ---------- lobby ----------
function enterLobby() {
  show('lobby');
  $('lobby-code').textContent = net.code;
  $('lobby-msg').textContent = '';
  if (!voice) {
    voice = new Voice(audio, net.peer, net.id);
    voice.setVolume(settings.vol);
  }
  updateMicButton();
  renderLobby();
}

function renderLobby() {
  const ul = $('lobby-players');
  ul.previousElementSibling.textContent = `${t('players')} (${roster.length}/${MAX_PLAYERS})`;
  // Eight rows must fit short phone screens while leaving Start/Mic reachable.
  ul.style.maxHeight = '30dvh';
  ul.style.overflowY = 'auto';
  ul.style.flexShrink = '0';
  ul.innerHTML = '';
  for (const r of roster) {
    const li = document.createElement('li');
    li.style.borderColor = PLAYER_COLORS[r.index % PLAYER_COLORS.length];
    const tags = [r.id === net.id ? t('you') : '', r.host ? t('hostTag') : ''].filter(Boolean).join(' · ');
    li.innerHTML = `<span>${escapeHtml(r.name)}</span><span class="tag">${tags}</span>`;
    ul.appendChild(li);
  }
  $('btn-start').classList.toggle('hidden', !net.isHost);
  $('lobby-wait').classList.toggle('hidden', net.isHost);
  voice?.connectAll(roster.map((r) => r.id));
}

function updateMicButton() {
  const b = $('btn-mic');
  if (!voice?.stream) b.textContent = t('micAsk');
  else b.textContent = voice.muted ? t('micOff') : t('micOn');
}
$('btn-mic').onclick = async () => {
  audio.resume();
  if (!voice) return;
  if (!voice.stream) {
    const ok = await voice.enableMic();
    if (!ok) $('lobby-msg').textContent = t('micDenied');
  } else voice.setMuted(!voice.muted);
  updateMicButton();
};
$('btn-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(net.code);
    $('btn-copy').textContent = t('copied');
    setTimeout(() => ($('btn-copy').textContent = t('copy')), 1500);
  } catch {}
};
$('btn-leave').onclick = () => leaveAll();

$('btn-start').onclick = () => {
  if (!net?.isHost || current !== 'lobby' || round) return;
  net.locked = true;
  const seed = randomSeed();
  const id = `${net.id}:${++roundSerial}`;
  net.broadcast({ t: 'start', seed, round: id, roster, mapVersion: MAP_VERSION });
  startRound(seed, id);
};

function broadcastLobby() {
  net.broadcast({ t: 'lobby', roster, code: net.code, mapVersion: MAP_VERSION });
  renderLobby();
}

function wireNet() {
  const active = net;
  net.on('message', (msg, from) => {
    if (net !== active) return;
    if (net.isHost) {
      if (msg.t === 'hello') {
        if (net.locked) {
          net.sendTo(from, { t: 'reject', reason: 'started' });
          setTimeout(() => net?.kick(from), 300);
          return;
        }
        if (msg.mapVersion !== MAP_VERSION) {
          net.sendTo(from, { t: 'reject', reason: 'map' });
          setTimeout(() => net?.kick(from), 300);
          return;
        }
        if (roster.find((r) => r.id === from)) return;
        const used = new Set(roster.map((r) => r.index));
        let index = 0;
        while (used.has(index)) index++;
        if (index >= MAX_PLAYERS) return net.kick(from);
        roster.push({ id: from, name: String(msg.name || 'Wanderer').slice(0, 14), index });
        broadcastLobby();
        audio.play('uiselect', { vol: 0.5 });
        return;
      }
      if (msg.t === 'ready') {
        if (!round || msg.round !== round.id || !roster.some(r => r.id === from)) return;
        readySet.add(from);
        maybeGo();
        return;
      }
    } else {
      if (msg.t === 'lobby') {
        if (msg.mapVersion !== MAP_VERSION) return leaveAll(t('errMap'));
        roster = msg.roster;
        if (current === 'lobby') renderLobby();
        return;
      }
      if (msg.t === 'reject') {
        leaveAll(msg.reason === 'map' ? t('errMap') : msg.reason === 'full' ? t('errFull') : t('errStarted'));
        return;
      }
      if (msg.t === 'start') {
        if (msg.mapVersion !== MAP_VERSION) return leaveAll(t('errMap'));
        if (typeof msg.round !== 'string' || msg.round === round?.id) return;
        roster = msg.roster;
        startRound(msg.seed, msg.round);
        return;
      }
      if (msg.t === 'go') {
        if (!round?.loaded || msg.round !== round.id || !game || game.started) return;
        beginRound();
        return;
      }
      if (msg.t === 'lobbyback') {
        backToLobby();
        return;
      }
    }
    // Only loading readiness is accepted before the round begins.
    if (game?.started) game.onMessage(msg, from);
  });
  net.on('leave', (id) => {
    if (net !== active) return;
    const r = roster.find((x) => x.id === id);
    roster = roster.filter((x) => x.id !== id);
    voice?.drop(id);
    readySet.delete(id);
    if (game) {
      game.playerLeft(id);
      maybeGo();
    } else if (r && current === 'lobby') broadcastLobby();
    if (!game && net.isHost) net.locked = false;
  });
  net.on('hostlost', () => { if (net === active) leaveAll(t('hostLost')); });
}

// ---------- round ----------
function disposeRound() {
  round = null;
  readySet.clear();
  endingFrozen = false;
  if (!game) return;
  game.destroy();
  game.mview.dispose();
  for (const p of game.players.values()) p.view?.dispose();
  game = null;
}

async function startRound(seed, id = `${net.id}:${++roundSerial}`) {
  show('loading');
  input.enabled = false;
  input.resetTouchState();
  input.keys.clear();
  input.releaseLock();
  setBar('load-bar', 0.2);
  stopAttract();
  disposeRound();
  const active = round = { id, net, loaded: false };
  input.edges.clear();
  await new Promise((r) => setTimeout(r, 30));
  if (round !== active || net !== active.net) return;
  setBar('load-bar', 0.6);
  game = new Game({
    renderer,
    scene,
    camera,
    audio,
    input,
    human: assets.human,
    tex: assets.tex,
    quality: settings.quality,
    net,
    voice,
    roster,
    seed,
    myId: net.id,
    onEnd: (ev) => { if (round === active) onRoundEnd(ev); },
  });
  // Compile shaders up front so the first frames don't hitch.
  renderer.compile(scene, camera);
  setBar('load-bar', 1);
  if (voice && !net.solo) voice.connectAll(roster.map((r) => r.id));
  if (isTouch) {
    // Native WebViews may leave these promises pending. They must never hold
    // up the network loading barrier or resume an abandoned round.
    void (async () => {
      try {
        await document.documentElement.requestFullscreen?.();
        if (round === active) await screen.orientation?.lock?.('landscape');
      } catch {}
    })();
  }
  active.loaded = true;
  if (net.solo) {
    beginRound();
  } else if (net.isHost) {
    readySet.add(net.id);
    maybeGo();
  } else net.send({ t: 'ready', round: id });
}

function maybeGo() {
  if (!net?.isHost || !round?.loaded || !game || game.started) return;
  if (roster.every((r) => readySet.has(r.id))) {
    net.broadcast({ t: 'go', round: round.id });
    beginRound();
  }
}

function beginRound() {
  if (!game || game.started) return;
  game.begin();
  enterPlay();
}

function enterPlay() {
  show(null);
  input.enabled = true;
  input.resetTouchState();
  if (!isTouch) {
    input.requestLock();
    $('lock-hint').classList.toggle('hidden', input.locked);
  }
}

canvas.addEventListener('click', () => {
  audio.resume();
  if (game && game.started && !game.finished && current === null && !input.locked) input.requestLock();
});
input.onLockChange = (locked) => {
  $('lock-hint').classList.add('hidden');
  if (!game || !game.started || game.finished) return;
  if (!locked && current === null) openPause();
};

function openPause() {
  input.enabled = false;
  show('pause');
}
$('btn-resume').onclick = () => enterPlay();
// Preserve mute preference and networking while silencing a background app.
function appForeground(active) {
  input.resetTouchState();
  input.keys.clear();
  voice?.setForeground(active);
  if (!active) audio.ctx?.suspend().catch(() => {});
  else audio.resume();
}
document.addEventListener('visibilitychange', () => appForeground(!document.hidden));
addEventListener('chillnight:background', () => appForeground(false));
addEventListener('chillnight:foreground', () => appForeground(!document.hidden));
$('btn-pause-settings').onclick = () => {
  returnTo = 'pause';
  openSettings();
};
$('btn-quit').onclick = () => leaveAll();

function onRoundEnd(ev) {
  if (!game || game.destroyed) return;
  endingFrozen = true;
  const ended = game;
  const showResult = () => {
    if (game !== ended || ended.destroyed) return;
    $('end-title').textContent = ev.win ? t('win') : t('lose');
    $('end-title').style.color = ev.win ? 'var(--accent)' : 'var(--danger)';
    const mm = String((ev.time / 60) | 0).padStart(2, '0');
    const ss = String(ev.time % 60).padStart(2, '0');
    $('end-stats').innerHTML = `<p>${t(ev.win ? 'ending_saved' : 'ending_trapped')}</p><p>${t('time')}: ${mm}:${ss}</p><p>${t('survivors')}: ${ev.escaped.length}/${ev.total}${ev.escaped.length ? ` — ${ev.escaped.map(escapeHtml).join(', ')}` : ''}</p>`;
    show('end');
  };
  input.enabled = false;
  input.releaseLock();
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('lock-hint').classList.add('hidden');
  $('big').className = 'hidden';
  $('hide-overlay').className = 'hidden';
  $('journal').classList.add('hidden');
  $('fade').style.opacity = 0;
  audio.stopAmbience();
  audio.setTension(0, false);
  game.mbreath?.setVol(0);
  audio.event(ev.win ? 'escape' : 'failure', { id: `round-end:${game.seed}:${ev.win}` });
  showResult();
}

$('btn-again').onclick = () => {
  if (net?.solo) {
    startRound(randomSeed());
    return;
  }
  if (net?.isHost) net.broadcast({ t: 'lobbyback' });
  backToLobby();
};
$('btn-end-menu').onclick = () => leaveAll();

function backToLobby() {
  disposeRound();
  input.enabled = false;
  input.releaseLock();
  if (net?.isHost) {
    net.locked = false;
    broadcastLobby();
  }
  startAttract();
  enterLobby();
}

function leaveAll(msg) {
  disposeRound();
  voice?.close();
  voice = null;
  net?.close();
  net = null;
  roster = [];
  input.enabled = false;
  input.releaseLock();
  if (!attract) startAttract();
  show('title');
  $('title-msg').textContent = msg || '';
}

// Dev-only handle for automated testing in the browser console.
if (import.meta.env.DEV) window.__cnd = { get game() { return game; }, input, audio, renderNow: () => step(true) };

// ---------- loop ----------
// rAF drives rendering. When the tab is hidden, browsers stop rAF, which would freeze
// the host's simulation for the whole room, so a worker timer keeps ticking logic.
let last = performance.now();
let elapsed = 0;
const NO_ACTIONS = {};
function step(render) {
  const now = performance.now();
  // A slow frame is simulated in two halves rather than in slow motion, so
  // timers, riding and hold actions behave the same on a struggling phone.
  const raw = Math.min(0.1, (now - last) / 1000);
  const steps = raw > 0.05 ? 2 : 1;
  const dt = raw / steps;
  last = now;
  elapsed += raw;
  // Keep the finished round frozen behind the result panel.
  if (endingFrozen) { input.takeActions(); return; }
  if (game && game.started) {
    const actions = input.takeActions();
    if (actions.menu && isTouch) openPause();
    for (let i = 0; i < steps; i++) game.update(dt, i === 0 ? actions : NO_ACTIONS);
    const dragon=game.world.dragon;
    if(dragon.show.mode==='water'&&dragon.lastWaterAudioKey!==dragon.show.key){
      dragon.lastWaterAudioKey=dragon.show.key;
      audio.waterWhoosh(dragon.mouth.x,dragon.mouth.y,dragon.mouth.z);
    }
    game.world.updateHorror(dt, camera, {
      viewerId: game.myId,
      alive: game.local.alive && !game.local.escaped && !game.jumpscare,
      chasing: ['alert', 'chase', 'grab'].includes(game.mon.s),
      hidden: !!game.me.hidden,
      enabled: render && current === null && !document.hidden && !game.over && game.quest.stage !== 'arrive',
      realMonster: game.mon.s === 'dormant' ? null : game.mon,
      questStage: game.quest?.stage ?? null,
    });
    if (render) post.render(elapsed, game.fear, game.hit, game.deadFx);
  } else {
    input.takeActions();
    if (attract && render) updateAttract(dt);
    if (render) post?.render(elapsed, 0.08, 0, 0);
  }
}
// Frame cap (30/60 in Settings): uncapped 90–144 Hz displays doubled the GPU
// work and made laptops and phones run hot for no visible gain.
let nextFrame = 0,
  lastFrame = 0,
  lastRaf = 0;
function frame(now) {
  requestAnimationFrame(frame);
  lastRaf = performance.now();
  const budget = 1000 / settings.fps;
  if (now < nextFrame - 1.5) return;
  nextFrame = Math.max(nextFrame + budget, now - budget);
  if (lastFrame && !document.hidden) adaptResolution(Math.min(250, now - lastFrame));
  lastFrame = now;
  step(true);
}
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50);'], { type: 'text/javascript' })));
ticker.onmessage = () => {
  // Only while rAF is really stalled; some embedded views report hidden but keep
  // painting, and stepping from both doubled the simulation rate.
  if (document.hidden && performance.now() - lastRaf > 200) step(false);
};

boot()
  .then(() => requestAnimationFrame(frame))
  .catch((e) => {
    console.error(e);
    $('boot').querySelector('.dim').textContent = `Error: ${e.message}`;
  });
