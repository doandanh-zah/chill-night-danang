import { loadRealismAssets } from './realism-assets.js';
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
import { nt } from './web-demo/gameplay/text.js';
import { Game, escapeHtml } from './game.js';
import { randomSeed } from './rng.js';
import { t, applyI18n, getLang, setLang } from './i18n.js';
import { PLAYER_COLORS, MAX_PLAYERS, CELL } from './config.js';
import { MAP_VERSION } from './geography.js';
import { boundedPixelRatio } from './web-demo/render/quality.js';
import { cullTiny } from './culling.js';

const $ = (id) => document.getElementById(id);

// ---------- settings ----------
const settings = { sens: 1, vol: 0.8, ambVol: 0.6, quality: isTouch ? 'low' : 'high', fps: isTouch ? 30 : 60, name: '', mode:'casual' };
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
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a12);
scene.fog = new THREE.FogExp2(0x101624, 0.00054);
scene.add(new THREE.AmbientLight(0x8b9aba, 0.14));
// Near plane 0.12 (was 0.08): 50% more depth precision for distant façades.
const camera = new THREE.PerspectiveCamera(72, 1, 0.12, 18000);
scene.add(camera);

let post = null;
// Dynamic resolution: the render scale drops when frames miss the budget and
// creeps back when there is headroom, so weak or throttling (hot) devices keep
// a steady frame rate instead of stuttering. Base ratios are per quality tier.
const dyn = { scale: 1, acc: 0, n: 0, slow: 0, fast: 0 };
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const base = settings.quality === 'low' ? Math.min(dpr, 1.25) * 0.75 : settings.quality === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
  return boundedPixelRatio(innerWidth,innerHeight,Math.max(0.5,base*dyn.scale),settings.quality);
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
  if(!game?.me.camOverride)camera.fov = w / h < 1 ? 85 : 72;
  camera.updateProjectionMatrix();
  post?.setSize(w, h, pixelRatio());
  endingNeedsRender=true;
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
let localReady = false;
let roundGeneration = 0;
let activeRoundSeed = null;
let endingFrozen = false;
let endingNeedsRender=false;
let connectionAttempt=0;
let pendingConnection=null;
let lastNetworkStatus=null;
let connectionStatusRevealed=false;
let appInForeground=!document.hidden;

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
    loadRealismAssets(),
  ]);
  tex.bridgeModel = bridge;
  assets = { tex, human };
  console.info('[cnd] animations:', human.clipNames.join(', '));
  startAttract();
  $('name').value = settings.name || '';
  $('night-mode').value=settings.mode==='horror'?'horror':'casual';
  show('title');
}

// Menu background: a slow walk from the alleys toward the Dragon Bridge, with her standing ahead.
function startAttract() {
  stopAttract();
  camera.fov=innerWidth/innerHeight<1?85:72;camera.updateProjectionMatrix();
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

$('night-mode').onchange=()=>{settings.mode=$('night-mode').value;saveSettings();};
addEventListener('keydown',e=>{if(game?.naming){if(['1','2','3'].includes(e.key)){e.preventDefault();game.hideNaming();game.request({k:'name',pick:Number(e.key)-1});}else if(e.key==='Tab'){const b=[...$('night-naming').querySelectorAll('button')];const i=b.indexOf(document.activeElement);e.preventDefault();b[(i+(e.shiftKey?-1:1)+b.length)%b.length]?.focus();}else if(e.key==='Escape')game.hideNaming();}});
// ---------- title ----------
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

$('btn-lang').onclick = () => {
  setLang(getLang() === 'vi' ? 'en' : 'vi');
  updateConnectionCancel();
  if(lastNetworkStatus)renderNetworkStatus(lastNetworkStatus.session,lastNetworkStatus.state);
};
$('btn-map').onclick = (e) => {
  e.stopPropagation();
  if(game?.started)game.navigation.open=!game.navigation.open;
};
$('btn-howto').onclick = () => {cancelPendingConnection();show('howto');};
$('btn-settings').onclick = () => {
  cancelPendingConnection();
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
  updateQualityNote();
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
function updateQualityNote(){
  $('quality-note').textContent=game&&game.quality!==settings.quality?(getLang()==='vi'?'Hiệu ứng và độ phân giải đã đổi. Chi tiết cảnh áp dụng từ vòng sau.':'Effects and resolution updated. Scene detail applies next round.') : '';
}
$('set-quality').onchange = (e) => {
  if(!['low','medium','high'].includes(e.target.value))return;
  settings.quality = e.target.value;
  audio.panModel = settings.quality === 'low' ? 'equalpower' : 'HRTF';
  dyn.scale = 1;
  saveSettings();
  rebuildPost();
  if(!game&&assets)startAttract();
  updateQualityNote();
};
$('set-fps').onchange = (e) => {
  settings.fps = +e.target.value === 30 ? 30 : 60;
  dyn.scale = 1;
  saveSettings();
  resize();
};

function updateConnectionCancel(){
  $('btn-network-cancel').classList.toggle('hidden',!pendingConnection);
  $('btn-network-cancel').textContent=getLang()==='vi'?'Hủy kết nối':'Cancel connection';
}
function finishConnectionAttempt(candidate){
  if(pendingConnection===candidate){pendingConnection=null;updateConnectionCancel();}
  $('title-msg').classList.remove('pending');
}
function cancelPendingConnection(){
  if(!pendingConnection)return;
  const candidate=pendingConnection;
  connectionAttempt++;pendingConnection=null;lastNetworkStatus=null;
  if(net===candidate)net=null;
  updateConnectionCancel();candidate.close();
  $('title-msg').textContent='';$('title-msg').classList.remove('pending');
}
$('btn-network-cancel').onclick=cancelPendingConnection;
addEventListener('keydown',e=>{if(e.key==='Escape'&&current==='title'&&pendingConnection){e.preventDefault();cancelPendingConnection();}});

$('btn-solo').onclick = () => {
  if(current!=='title')return;
  cancelPendingConnection();
  connectionAttempt++;
  voice?.close();net?.close();
  const name = playerName();
  net = Net.solo();
  voice = null;
  roster = [{ id: 'solo', name, index: 0 }];
  startRound(randomSeed());
};

$('btn-host').onclick = async () => {
  if(current!=='title')return;
  const attempt=++connectionAttempt;
  net?.close();const candidate=new Net();net=candidate;
  pendingConnection=candidate;lastNetworkStatus=null;connectionStatusRevealed=false;updateConnectionCancel();
  const name = playerName();
  $('title-msg').textContent = t('creating');
  try {
    wireNetworkStatus();
    await candidate.host();
    if(attempt!==connectionAttempt||net!==candidate){candidate.close();return;}
  } catch (e) {
    candidate.close();
    if(attempt!==connectionAttempt||net!==candidate)return;
    finishConnectionAttempt(candidate);
    console.warn(e);
    $('title-msg').textContent = networkError(e);
    net?.close();
    net = null;
    return;
  }
  finishConnectionAttempt(candidate);
  $('title-msg').textContent = '';
  roster = [{ id: net.id, name, index: 0, host: true }];
  wireNet();
  enterLobby();
};

$('btn-join').onclick = async () => {
  if(current!=='title')return;
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 5) {
    $('code').focus();
    return;
  }
  const name = playerName();
  $('title-msg').textContent = t('connecting');
  const attempt=++connectionAttempt;
  net?.close();const candidate=new Net();net=candidate;
  pendingConnection=candidate;lastNetworkStatus=null;connectionStatusRevealed=false;updateConnectionCancel();
  wireNetworkStatus();
  wireNet();
  try {
    await candidate.join(code, { t: 'hello', name, mapVersion: MAP_VERSION });
    if(attempt!==connectionAttempt||net!==candidate){candidate.close();return;}
  } catch (e) {
    candidate.close();
    if(attempt!==connectionAttempt||net!==candidate)return;
    finishConnectionAttempt(candidate);
    console.warn(e);
    $('title-msg').textContent = networkError(e);
    net?.close();
    net = null;
    return;
  }
  finishConnectionAttempt(candidate);
  $('title-msg').textContent = '';
  roster = [];
  enterLobby();
};
$('code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-join').click();
});

// ---------- lobby ----------
function enterLobby() {
  $('lobby').querySelector('.panel').append($('voice-options'));
  show('lobby');
  $('lobby-code').textContent = net.code;
  $('lobby-msg').textContent = '';
  if (!voice) {
    voice = new Voice(audio, net.peer, net.id);
    voice.setForeground?.(appInForeground&&!document.hidden);
    voice.setVolume(settings.vol);
    voice.onStatus=renderVoiceStatus;
  }
  updateMicButton();
  renderVoiceStatus();
  renderLobby();
}

function renderLobby() {
  const ul = $('lobby-players');
  ul.previousElementSibling.textContent = `${t('players')} (${roster.length}/${MAX_PLAYERS})`;
  // Eight rows must fit short phone screens while leaving Start/Mic reachable.
  ul.style.maxHeight = '30dvh';
  ul.style.overflowY = 'auto';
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

function networkError(e){
  const vi=getLang()==='vi';const code=e?.message||e?.code||String(e);
  const msgs={
    'network-service-startup-timeout':vi?'Máy chủ chưa khởi động kịp. Hãy thử lại hoặc chơi một mình.':'The server did not start in time. Retry or play solo.',
    'relay-provider-unavailable':vi?'Máy chủ chuyển tiếp đang gián đoạn. Hãy thử lại hoặc chơi một mình.':'Relay service unavailable. Retry or play solo.',
    closed:vi?'Đã hủy kết nối.':'Connection cancelled.',
    'network-service-unavailable':vi?'Chưa kết nối được máy chủ phòng. Thử lại hoặc chơi một mình.':'Room service unavailable. Retry or play solo.',
    'relay-not-configured':vi?'Máy chủ chưa sẵn sàng chuyển tiếp kết nối internet. Chơi một mình vẫn hoạt động.':'Internet relay is not configured. Solo remains available.',
    'relay-unavailable':vi?'Máy chủ chưa có relay internet.':'Internet relay is unavailable.',
    'origin-denied':vi?'Máy chủ phòng chưa cho phép địa chỉ web này.':'Room service does not allow this website yet.',
    'room-full':t('errFull'),'room-started':t('errStarted'),'room-not-found':t('errJoin'),
  };return msgs[code]||(vi?'Kết nối phòng chưa thành công':'Room connection failed')+' · '+code;
}
function renderNetworkStatus(session,state){
  if(net!==session)return;
  const vi=getLang()==='vi';
  const labels={
    'connecting-service':vi?'Đang kết nối máy chủ phòng…':'Connecting to room service…',
    'service-ready':vi?'Máy chủ đã sẵn sàng. Đang nối phòng…':'Server ready. Connecting to the room…',
    'connecting-signaling':vi?'Đang nối phòng…':'Connecting to the room…',
    hosting:vi?'Phòng đã sẵn sàng.':'Room ready.',joined:vi?'Đã vào phòng.':'Joined room.',
    'reconnecting-signaling':vi?'Đang nối lại phòng…':'Reconnecting to the room…',
    'service-interrupted':vi?'Kết nối máy chủ đang gián đoạn.':'Room service interrupted.',
    'development-direct':vi?'Kết nối thử nghiệm local.':'Local development connection.',
    expired:vi?'Phiên phòng đã hết hạn.':'Room session expired.',
  };
  let text=labels[state.phase]||(vi?'Đang cập nhật kết nối phòng…':'Updating room connection…');
  if(state.phase==='warming-service'){
    const limit=Number.isFinite(state.timeoutMs)&&state.timeoutMs>0?Math.ceil(state.timeoutMs/1000):90;
    const elapsed=Number.isFinite(state.elapsedMs)?Math.min(limit,Math.max(0,Math.floor(state.elapsedMs/1000))):0;
    text=(vi?'Đang kết nối máy chủ miễn phí… Lần đầu có thể mất khoảng một phút.':'Connecting to the free server… The first connection may take about a minute.')+` (${elapsed}/${limit} s)`;
  }
  const el=current==='lobby'?$('lobby-msg'):current==='loading'?$('load-status'):$('title-msg');
  el.textContent=text;
  if(state.phase==='warming-service'&&current==='title'&&pendingConnection&&!connectionStatusRevealed){
    connectionStatusRevealed=true;el.scrollIntoView?.({block:'nearest'});
  }
  el.classList.toggle('pending',['connecting-service','warming-service','service-ready','connecting-signaling'].includes(state.phase));
}
function wireNetworkStatus(){
  const session=net;
  net.on('status',state=>{if(net!==session)return;lastNetworkStatus={session,state};renderNetworkStatus(session,state);});
}
function updateMicButton() {
  const b=$('btn-mic');b.textContent=!voice?.stream?t('micAsk'):voice.muted?t('micOff'):t('micOn');
}
function renderVoiceStatus(){
  if(!voice)return;const s=voice.status?.();if(!s)return;
  $('btn-deafen').textContent=voice.deafened?'Bật nghe / Undeafen':'Tắt nghe / Deafen';
  const parts=[s.micState||s.mic,s.micError||s.error,s.playbackBlocked?'Nhấn Thử phát âm / Retry audio':'',s.deviceError].filter(Boolean);
  $('voice-status').textContent=parts.join(' · ');$('voice-output').disabled=!s.outputSelectionSupported;updateMicButton();
}
$('btn-deafen').onclick=()=>{if(voice)voice.setDeafened(!voice.deafened);renderVoiceStatus();};
$('btn-audio-retry').onclick=async()=>{audio.resume();await voice?.retryPlayback?.();voice?.retry?.();renderVoiceStatus();};
$('btn-voice-devices').onclick=async()=>{
  try{const devices=await voice?.devices?.()||[];for(const [id,kind] of [['voice-input','audioinput'],['voice-output','audiooutput']]){
    const el=$(id),selected=el.value;el.replaceChildren(new Option('Mặc định / Default',''),...devices.filter(d=>d.kind===kind).map((d,i)=>new Option(d.label||`${kind} ${i+1}`,d.deviceId)));el.value=selected;
  }}catch{$('voice-status').textContent='Không đọc được thiết bị / Devices unavailable';}
};
$('voice-input').onchange=async e=>{await voice?.setInputDevice?.(e.target.value);renderVoiceStatus();};
$('voice-output').onchange=async e=>{await voice?.setOutputDevice?.(e.target.value);renderVoiceStatus();};
$('btn-mic').onclick = async () => {
  audio.resume();
  if (!voice) return;
  if (!voice.stream) {
    const ok = await voice.enableMic();
    if (!ok) $('lobby-msg').textContent = t('micDenied');
  } else voice.setMuted(!voice.muted);
  updateMicButton();renderVoiceStatus();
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
  if (!net?.isHost) return;
  net.locked = true;
  const seed = randomSeed();
  net.broadcast({ t: 'start', seed, roster, mode:settings.mode, mapVersion: MAP_VERSION });
  startRound(seed);
};

function broadcastLobby() {
  net.broadcast({ t: 'lobby', roster, code: net.code, mapVersion: MAP_VERSION });
  renderLobby();
}

function wireNet() {
  const session=net;
  net.on('message', (msg, from) => {
    if(net!==session)return;
    if (net.isHost) {
      if (msg.t === 'hello') {
        if (net.locked) {
          net.sendTo(from, { t: 'reject', reason: 'started' });
          setTimeout(() => {if(net===session)session.kick(from);}, 300);
          return;
        }
        if (msg.mapVersion !== MAP_VERSION) {
          net.sendTo(from, { t: 'reject', reason: 'map' });
          setTimeout(() => {if(net===session)session.kick(from);}, 300);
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
        if (msg.seed !== activeRoundSeed || !roster.some((r) => r.id === from)) return;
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
        roster = msg.roster;
        settings.mode=msg.mode==='horror'?'horror':'casual';
        startRound(msg.seed);
        return;
      }
      if (msg.t === 'go') {
        if (game && msg.seed === activeRoundSeed && localReady) beginRound();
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
    if(net!==session)return;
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
  net.on('reconnected',id=>{if(net!==session)return;const p=game?.players.get(id);if(p)p.heard=performance.now()/1000;if(game?.started&&net.isHost)net.sendTo(id,game.makeSnap(true));});
  net.on('hostlost', () => {if(net===session)leaveAll(t('hostLost'));});
}

// ---------- round ----------
function disposeRound() {
  endingFrozen = false;
  endingNeedsRender=false;
  roundGeneration++;
  activeRoundSeed = null;
  localReady = false;
  if (!game) return;
  game.destroy();
  game = null;
}

async function startRound(seed) {
  show('loading');
  setBar('load-bar', 0.2);
  stopAttract();
  disposeRound();
  const generation = roundGeneration;
  activeRoundSeed = seed;
  readySet = new Set();
  input.enabled = false;
  input.releaseLock();
  input.keys.clear();
  input.edges.clear();
  input.resetTouchState();
  await new Promise((r) => setTimeout(r, 30));
  if (generation !== roundGeneration || !net) return;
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
    mode:settings.mode,
    net,
    voice,
    roster,
    seed,
    myId: net.id,
    onEnd: (ev) => { if (generation === roundGeneration) onRoundEnd(ev); },
  });
  // Compile shaders up front so the first frames don't hitch.
  renderer.compile(scene, camera);
  setBar('load-bar', 1);
  if (voice && !net.solo) voice.connectAll(roster.map((r) => r.id));
  if (isTouch) {
    try {
      await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } catch {}
  }
  if (generation !== roundGeneration || !game) return;
  localReady = true;
  if (net.solo) beginRound();
  else if (net.isHost) { readySet.add(net.id); maybeGo(); }
  else net.send({ t: 'ready', seed });
}

function maybeGo() {
  if (!net?.isHost || !game || game.started || !localReady) return;
  if (roster.every((r) => readySet.has(r.id))) {
    net.broadcast({ t: 'go', seed: activeRoundSeed });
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
  if (game && game.started && !game.finished && current === null && !input.locked){if(game.journalOpen)game.toggleJournal();else if(!game.naming)input.requestLock();}
});
input.onLockChange = (locked) => {
  $('lock-hint').classList.add('hidden');
  if (!game || !game.started || game.finished) return;
  if (!locked && current === null && !game.naming && !game.journalOpen) openPause();
};

function openPause() {
  input.enabled = false;
  input.keys.clear();input.edges.clear();input.resetTouchState();game?.cancelHold();
  if(voice)$('pause').querySelector('.panel').append($('voice-options'));
  show('pause');
}
$('btn-resume').onclick = () => enterPlay();
// Silence a background tab/webview while preserving mute choice and the room.
function appForeground(active){
  appInForeground=!!active&&!document.hidden;
  input.resetTouchState();input.keys.clear();
  voice?.setForeground?.(appInForeground);
  if(audio.setForeground)audio.setForeground(appInForeground);
  else if(!appInForeground)audio.ctx?.suspend().catch(()=>{});
  else audio.resume();
}
document.addEventListener('visibilitychange',()=>appForeground(!document.hidden));
addEventListener('chillnight:background',()=>appForeground(false));
addEventListener('chillnight:foreground',()=>appForeground(!document.hidden));
$('btn-pause-settings').onclick = () => {
  returnTo = 'pause';
  openSettings();
};
$('btn-quit').onclick = () => leaveAll();

function onRoundEnd(ev) {
  if (!game) return;
  endingFrozen = true;
  endingNeedsRender=true;
  const generation = roundGeneration;
  const showResult = () => {
    if (generation !== roundGeneration || !game) return;
    $('end-title').textContent = nt(ev.win?'ending_winTitle':'ending_loseTitle');
    $('end-title').style.color = ev.win ? 'var(--accent)' : 'var(--danger)';
    const mm = String((ev.time / 60) | 0).padStart(2, '0');
    const ss = String(ev.time % 60).padStart(2, '0');
    let book=[];try{const parsed=JSON.parse(localStorage.getItem('cnd.namebook')||'[]');book=Array.isArray(parsed)?[...new Set(parsed.filter(id=>['hanh','loc','sunja','donghyun'].includes(id)))]:[];}catch{}
    $('end-stats').innerHTML = `<p>${escapeHtml(nt(ev.win?'ending_win':'ending_lose'))}</p><p>${t('time')}: ${mm}:${ss}</p><p>${escapeHtml(nt('soTen',{n:book.length}))}${book.length>=4?' · '+escapeHtml(nt('soTenAll')):''}${game.storageUnavailable?' · Trình duyệt chưa cho lưu tiến trình.':''}</p>`;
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
  $('night-rim').style.opacity=0;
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
  connectionAttempt++;pendingConnection=null;lastNetworkStatus=null;updateConnectionCancel();
  $('title-msg').classList.remove('pending');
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
if (import.meta.env.DEV) window.__cnd = { get game() { return game; }, get post(){return post;}, get renderSettings(){return {...settings,scale:dyn.scale,pixelRatio:pixelRatio()};}, input, audio, renderNow: () => step(true), renderScene:()=>{renderer.setRenderTarget(null);renderer.clear();renderer.render(scene,camera);} };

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
  if (endingFrozen) {
    input.takeActions();
    if(render&&endingNeedsRender){post?.render(elapsed,game?.fear??0,0,0);endingNeedsRender=false;}
    return;
  }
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
      chasing: game.mon.s === 'chase' || game.mon.s === 'grab',
      hidden: !!game.me.hidden,
      enabled: false,
      realMonster: game.mon.s === 'dormant' ? null : game.mon,
      questStage: game.quest?.stage ?? null,
    });
    if (render) {
      // Skip what would cover under a couple of pixels (far bikes, props, furniture).
      cullTiny(scene, camera, innerHeight, settings.quality === 'low' ? 3 : settings.quality === 'medium' ? 2 : 1.5);
      post.render(elapsed, game.fear, game.hit, game.deadFx);
    }
  } else {
    input.takeActions();
    if (attract && render) updateAttract(dt);
    if (render) post?.render(elapsed, 0.08, 0, 0);
  }
}
// Frame cap (30/60 in Settings): uncapped 90–144 Hz displays doubled the GPU
// work and made laptops and phones run hot for no visible gain.
let nextFrame = 0,
  lastFrame = 0;
let lastRaf = 0;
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
