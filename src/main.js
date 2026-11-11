import * as THREE from 'three';
import './style.css';
import { AudioEngine } from './audio.js';
import { Input, isTouch } from './input.js';
import { loadTextures, World } from './world.js';
import * as levelAPI from './level.js';
import {sanitizeFailureSummary} from './miquang/gameplay/transport-diagnostics.js';
import {MIQUANG_VERSION} from './miquang/contract.js';
import {loadGameplayProviders,providerGaps} from './miquang/gameplay/providers.js';
import { loadBridgeModel } from './dragon.js';
import { PostFX } from './postfx.js';
import { Net } from './net.js';
import { NETWORK_VERSION } from './web-demo/network/protocol.js';
import { Voice } from './voice.js';
import { Game, escapeHtml } from './game.js';
import { randomSeed } from './rng.js';
import { t, applyI18n, getLang, setLang } from './i18n.js';
import * as i18nAPI from './i18n.js';
import { PLAYER_COLORS, MAX_PLAYERS, CELL } from './config.js';
import { MAP_VERSION } from './geography.js';
import { boundedPixelRatio } from './web-demo/render/quality.js';
import { cullTiny } from './culling.js';

const $ = (id) => document.getElementById(id);

// ---------- settings ----------
const settings = { sens: 1, vol: 0.8, ambVol: 0.6, quality: 'low', fps: isTouch ? 30 : 60, name: '', analog:'light' };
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
  applyAnalogSettings();
  if(game)game.post=post;
  resize();
}
function applyAnalogSettings(){const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;post?.setAnalog?.({enabled:settings.analog!=='off',intensity:({off:0,light:.35,retro:.7})[settings.analog]??.35,reducedMotion});game?.capture?.setReducedMotion(reducedMotion);}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',applyAnalogSettings);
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
let activeRoundId = null;
let pendingGoRoundId=null;
let modules = {};
let integrationGaps = [];
const newRoundId=()=>crypto.randomUUID();
const validRoundId=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{7,95}$/.test(value);
let endingFrozen = false;
let endingNeedsRender=false;
let pendingEndPresentation=null;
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
  i18nAPI.enableMiquangCopy?.();
  applyI18n();
  rebuildPost();
  modules=await loadGameplayProviders();integrationGaps=providerGaps(modules);
  if(typeof levelAPI['generate'+'MiquangLevel']!=='function')integrationGaps.push('city-level');
  const [tex,,bridge,actors,props]=await Promise.all([
    loadTextures(renderer,v=>setBar('boot-bar',v*.4)),audio.load(),loadBridgeModel(),
    modules.actors?.loadMiquangCharacterAssets({onProgress:v=>setBar('boot-bar',.4+v*.5)}),
    modules.props?.loadPropAssets({onProgress:()=>{}})
  ]);
  tex.bridgeModel=bridge;assets={tex,actors,props};
  // Optional until S05's audio implementation is assembled/reviewed. This
  // adapter owns world sound only; the Voice graph is never passed to it.
  if(modules.audio&&typeof audio.installAtmosphere==='function'){
    const atmosphere=modules.audio.createMiquangAudio({engine:audio});await atmosphere.prepare();audio.installAtmosphere(atmosphere);
  }
  $('name').value=settings.name||'';show('title');updateV2Copy();
  if(integrationGaps.length){$('title-msg').textContent='Bản ghép đang chờ mô-đun: '+integrationGaps.join(', ');for(const id of ['btn-solo','btn-host','btn-join'])$(id).disabled=true;}
  setBar('boot-bar',1);
}
// V2 never launches the retired quest as a menu background.
function startAttract(){}
function stopAttract(){}
function updateAttract(){}
function updateV2Copy(){const vi=getLang()==='vi';
 $('mq-title').textContent=vi?'MÌ QUẢNG\nLÚC HAI GIỜ':'MÌ QUẢNG\nAT TWO AM';
 $('mq-fiction').textContent=modules.catalog?.FICTION_NOTICE?.[vi?'vi':'en']||'';
 $('mq-tagline').textContent=vi?'Một đêm Đà Nẵng · 1–8 người · 3 mạng chung':'A Đà Nẵng night · 1–8 players · 3 shared lives';
 $('mq-howto').textContent=vi?'Nhặt tiền gần quầy nước, mua nước rồi tự nhập giá chào bán cho khách. Chia nhau mua đồ nấu mì tôm thịt và dựng bàn thờ trước Cầu Rồng. Đón xe để mua bánh bao. Dâng đủ lễ rồi giữ tương tác 6 giây. Sau 30 giây, ma bắt đầu săn dù đội đang làm gì. Bị bắt, hét giá quá cao hoặc va đoàn xe đều trừ cùng 3 mạng. Đồ và tiền được giữ tại điểm tiền gần đó nhất. WASD đi · Shift chạy · F đèn · E tương tác · J túi đồ · M bản đồ · V tắt mic.':'Collect cash near drink shops; buy water and type an offer to tourists. Split shopping, pork-and-shrimp cooking and altar preparation. Intercept the bun vendor. Offer the meal and bun, then hold Interact for six seconds. Pursuit begins after 30 seconds regardless of progress. Capture, outrageous prices and convoy impacts spend the same three lives. Holdings recover to the nearest cash point. WASD move · Shift sprint · F torch · E interact · J inventory · M map · V mute mic.';
}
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
  setLang(getLang() === 'vi' ? 'en' : 'vi');updateV2Copy();
  updateConnectionCancel();
  if(lastNetworkStatus)renderNetworkStatus(lastNetworkStatus.session,lastNetworkStatus.state);
};
$('btn-map').onclick=e=>{e.stopPropagation();if(game?.started)game.ui.open({type:'map',title:getLang()==='vi'?'Chọn điểm đến':'Choose destination'});};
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
  $('set-analog').value=settings.analog;
  updateQualityNote();
  show('settings');
}
$('set-analog').onchange=e=>{settings.analog=e.target.value;saveSettings();applyAnalogSettings();};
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
  return startSoloRound(randomSeed());
};
async function startSoloRound(seed) {
  cancelPendingConnection();
  connectionAttempt++;
  voice?.close();net?.close();
  const name = playerName();
  net = Net.solo({gameplayVersion:MIQUANG_VERSION});
  voice = null;
  roster = [{ id: 'solo', name, index: 0 }];
  await startRound(seed);
}

$('btn-host').onclick = async () => {
  if(current!=='title')return;
  const attempt=++connectionAttempt;
  net?.close();const candidate=new Net({gameplayVersion:MIQUANG_VERSION});net=candidate;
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
  net?.close();const candidate=new Net({gameplayVersion:MIQUANG_VERSION});net=candidate;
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
  let guestDataGap=false;
  const markDataGap=()=>{if(!guestDataGap)game?.resetLifePresentationBaseline?.();guestDataGap=true;};
  // A make-before-break rotation still delivers authenticated live snapshots.
  // Prime only after a real gap; keep an on-screen capture during healthy swaps.
  net.on('transport',event=>{if(net===session&&!session.isHost&&event.reason==='data-channel-closed'&&session.hostConn?.open===false)markDataGap();});
  net.on('status',state=>{
    if(net!==session)return;
    if(!session.isHost){
      if(state.phase==='reconnecting-data'&&session.hostConn?.open===false)markDataGap();
      if(state.phase==='joined'&&state.resumed===true){if(guestDataGap)game?.resetLifePresentationBaseline?.();guestDataGap=false;}
    }
    lastNetworkStatus={session,state};renderNetworkStatus(session,state);
  });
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
  const roundId=newRoundId();
  net.broadcast({ t: 'start', seed, roundId, roster, gameplay:MIQUANG_VERSION, mapVersion: MAP_VERSION });
  startRound(seed,roundId);
};

function broadcastLobby() {
  net.broadcast({ t: 'lobby', roster, code: net.code, mapVersion: MAP_VERSION });
  renderLobby();
}

let lastTransportFailure=null;
function wireNet() {
  const session=net;
  net.on('message', (msg, from) => {
    if(net!==session)return;
    if(!net.isHost&&from!==(net.hostConn?.peer||net.session?.member.hostId))return;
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
        if (msg.seed !== activeRoundSeed || msg.roundId!==activeRoundId || !roster.some((r) => r.id === from)) return;
        readySet.add(from);
        if(game?.started){net.sendTo(from,{t:'go',seed:activeRoundSeed,roundId:activeRoundId});game.publish(from);}else maybeGo();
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
        const rejection=['map','full','started','version-mismatch','unauthorized','resume-expired'].includes(msg.reason)?msg.reason:'other';
        try{lastTransportFailure=Object.freeze({...sanitizeFailureSummary(session.failureSummary?.('admission-rejected')??{reason:'admission-rejected'}),applicationReject:rejection});}
        catch{lastTransportFailure=Object.freeze({...sanitizeFailureSummary({reason:'admission-rejected'}),applicationReject:rejection});}
        leaveAll(msg.reason==='version-mismatch'?(getLang()==='vi'?'Phiên bản trò chơi không khớp. Hãy tải lại cả hai máy.':'Game versions do not match. Reload both clients.'):msg.reason === 'map' ? t('errMap') : msg.reason === 'full' ? t('errFull') : t('errStarted'));
        return;
      }
      if (msg.t === 'start') {
        if (msg.mapVersion !== MAP_VERSION) return leaveAll(t('errMap'));
        roster = msg.roster;
        if(msg.gameplay!==MIQUANG_VERSION||!validRoundId(msg.roundId)||!Number.isSafeInteger(msg.seed))return;
        if(msg.roundId===activeRoundId){if(localReady)net.send({t:'ready',seed:activeRoundSeed,roundId:activeRoundId});return;}
        startRound(msg.seed,msg.roundId);
        return;
      }
      if (msg.t === 'go') {
        if(msg.seed===activeRoundSeed&&msg.roundId===activeRoundId){pendingGoRoundId=msg.roundId;if(game&&localReady)beginRound();}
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
  net.on('reconnected',id=>{
    if(net!==session||!net.isHost||!net.admissions?.has(id))return;
    // A guest can miss Again while its link is down. Replay the current lobby
    // transition before its roster, rather than leaving the guest in an old run.
    if(!activeRoundId){
      net.sendTo(id,{t:'lobbyback'});
      net.sendTo(id,{t:'lobby',roster,code:net.code,mapVersion:MAP_VERSION});
      return;
    }
    net.sendTo(id,{t:'start',network:NETWORK_VERSION,seed:activeRoundSeed,roundId:activeRoundId,roster:game?.roster??roster,gameplay:MIQUANG_VERSION,mapVersion:MAP_VERSION});
    game?.reconnect(id);
    if(game?.started)net.sendTo(id,{t:'go',seed:activeRoundSeed,roundId:activeRoundId});
  });
  net.on('hostlost', summary => {
    if(net!==session)return;
    // Capture the bounded S03 summary before leaveAll closes and discards Net.
    try{lastTransportFailure=sanitizeFailureSummary(summary??session.failureSummary?.('host-disconnected'));}
    catch{lastTransportFailure=sanitizeFailureSummary(null);}
    leaveAll(t('hostLost')||(getLang()==='vi'?'Mất kết nối với chủ phòng.':'Lost connection to the host.'));
  });
}

// ---------- round ----------
function disposeRound() {
  if(pendingEndPresentation)clearTimeout(pendingEndPresentation.timer);
  pendingEndPresentation=null;
  endingFrozen = false;
  endingNeedsRender=false;
  roundGeneration++;
  activeRoundSeed = null;
  activeRoundId=null;
  pendingGoRoundId=null;
  localReady = false;
  if (!game) return;
  game.destroy();
  game = null;
}

async function startRound(seed,roundId=newRoundId()) {
 let generation;
 try {
  if(integrationGaps.length)throw Error('Missing V2 modules: '+integrationGaps.join(', '));
  if(!validRoundId(roundId))throw Error('Invalid round identity');
  show('loading');
  setBar('load-bar', 0.2);
  stopAttract();
  disposeRound();
  generation = roundGeneration;
  activeRoundSeed = seed;
  activeRoundId=roundId;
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
    actorAssets:assets.actors,propAssets:assets.props,modules,roundId,
    level:levelAPI['generate'+'MiquangLevel'](seed),post,
    tex: assets.tex,
    quality: settings.quality,
    reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
    presentationInForeground:appInForeground,
    net,
    voice,
    roster,
    seed,
    myId: net.id,
    onEnd: (ev) => { if (generation === roundGeneration) onRoundEnd(ev); },
  });
  // Compile shaders up front so the first frames don't hitch.
  let ready=true;const loadingAt=performance.now();
  const loadingText=()=>{if(generation===roundGeneration&&game&&net)$('load-status').textContent=(getLang()==='vi'?'Đang chuẩn bị cảnh và ánh đèn… ':'Preparing the scene and lighting… ')+Math.floor((performance.now()-loadingAt)/1000)+' s';};
  loadingText();const loadingTimer=setInterval(loadingText,500);
  try{
   const preparingGame=game;
   ready=await preparingGame.preparePresentation();
   if(generation!==roundGeneration||game!==preparingGame||!net)return;
   if(ready!==false){if(post.compileSceneAsync)ready=await post.compileSceneAsync(scene,camera);
   else if(renderer.compileAsync)await renderer.compileAsync(scene,camera);else renderer.compile(scene,camera);}
  }finally{clearInterval(loadingTimer);}
  if(!ready||generation!==roundGeneration||!game||!net)return;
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
  else{net.send({t:'ready',seed,roundId});if(pendingGoRoundId===roundId)beginRound();}
 }catch(error){if(generation!==undefined&&generation!==roundGeneration)return;console.error(error);disposeRound();input.enabled=false;show('title');$('title-msg').textContent=error.message; if(net?.isHost)net.locked=false;}
}

function maybeGo() {
  if (!net?.isHost || !game || game.started || !localReady) return;
  if (roster.every((r) => readySet.has(r.id))) {
    net.broadcast({ t: 'go', seed: activeRoundSeed,roundId:activeRoundId });
    beginRound();
  }
}

function beginRound() {
  if (!game || game.started || game.finished) return;
  post?.resetAnalog?.();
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
  if (game && game.started && !game.finished && current === null && !input.locked){if(!game.dialogOpen)input.requestLock();}
});
input.onLockChange = (locked) => {
  $('lock-hint').classList.add('hidden');
  if (!game || !game.started || game.finished) return;
  if (!locked && current === null && !game.dialogOpen) openPause();
};

function openPause() {
  game?.ui.close(false);
  input.enabled = false;
  input.keys.clear();input.edges.clear();input.resetTouchState();game?.cancelHold();
  if(voice)$('pause').querySelector('.panel').append($('voice-options'));
  show('pause');
}
$('btn-resume').onclick = () => enterPlay();
// Silence a background tab/webview while preserving mute choice and the room.
function appForeground(active){
  appInForeground=!!active&&!document.hidden;
  game?.setPresentationForeground?.(appInForeground);
  if(!appInForeground){game?.capture?.cancel();audio.atmosphere?.stop();finishEndPresentation();}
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
    const vi=getLang()==='vi';
    $('end-title').textContent=ev.win?(vi?'Đêm đã qua':'The night is over'):(vi?'Hết mạng chung':'No shared lives left');
    $('end-title').style.color=ev.win?'var(--accent)':'var(--danger)';
    const mm=String(Math.floor(ev.time/60)).padStart(2,'0'),ss=String(ev.time%60).padStart(2,'0');
    $('end-stats').textContent=(ev.win?(vi?'Mì Quảng và bánh bao đã dâng đủ.':'The meal and bun have been offered.'):(vi?'Cả đội đã dùng hết ba mạng.':'The team used all three lives.'))+` ${mm}:${ss}`;
    show('end');
  };
  input.enabled = false;
  input.releaseLock();
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('lock-hint').classList.add('hidden');
  $('big').className = 'hidden';
  $('hide-overlay').className = 'hidden';
  $('fade').style.opacity = 0;
  if(audio.atmosphere)audio.atmosphere.stop({preserveCapture:!ev.win});else audio.stopAmbience();
  audio.setTension(0, false);
  if(!ev.win&&ev.localFinalCapture&&appInForeground&&game.capture?.active){
    const round=game;
    pendingEndPresentation={generation,round,showResult,timer:setTimeout(finishEndPresentation,1100)};
  }else showResult();
}

function finishEndPresentation(){
  const pending=pendingEndPresentation;if(!pending)return;
  pendingEndPresentation=null;clearTimeout(pending.timer);
  if(pending.generation!==roundGeneration||game!==pending.round)return;
  game.capture?.cancel();endingNeedsRender=true;pending.showResult();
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

// Manual stepping is confined to a private DEV solo session. Normal rAF stays
// alive so the benchmark can await frames without a second simulation driver.
let benchmarkManualFrames=false;
function manualBenchmarkActive(){return import.meta.env.DEV&&benchmarkManualFrames&&(!net||net.solo);}
function resetFrameSchedule(){last=performance.now();lastFrame=0;nextFrame=0;lastRaf=last;dyn.acc=dyn.n=dyn.slow=dyn.fast=0;}
// Dev-only handle for automated testing in the browser console.
if (import.meta.env.DEV) window.__cnd = {get transportFailure(){return lastTransportFailure;},benchmarkV1:{
 version:1,
 setManualFrames(enabled){
  if(typeof enabled!=='boolean')throw new TypeError('Manual frames requires a boolean');
  if(enabled&&net&&!net.solo)throw new Error('Manual frames requires a solo session');
  benchmarkManualFrames=enabled;resetFrameSchedule();
 },
 async startSolo({seed}={}){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new TypeError('Benchmark seed must be uint32');
  if(net&&!net.solo)throw new Error('Benchmark start requires a solo session');
  await startSoloRound(seed);
  if(!game?.started||game.seed!==seed||!net?.solo)throw new Error('Benchmark solo start did not complete');
 },
}, get game() { return game; }, get post(){return post;}, get renderSettings(){return {...settings,scale:dyn.scale,pixelRatio:pixelRatio()};}, input, audio, renderNow: () => step(true), renderScene:()=>{renderer.setRenderTarget(null);renderer.clear();renderer.render(scene,camera);} };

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
    if(render&&(endingNeedsRender||game?.capture?.active)){post?.render(elapsed,game?.fear??0,0,0);endingNeedsRender=false;game?.capture?.render(elapsed);}
    if(pendingEndPresentation&&!game?.capture?.active)finishEndPresentation();
    return;
  }
  // Loading UI remains responsive while shader variants compile. Avoid a
  // concurrent HDR render of the same unfinished scene during compileAsync.
  if(current==='loading'&&game&&!game.started){input.takeActions();return;}
  if (game && game.started) {
    const actions = input.takeActions();
    if (actions.menu && isTouch) openPause();
    for (let i = 0; i < steps; i++) game.update(dt, i === 0 ? actions : NO_ACTIONS);
    if (render) {
      // Skip what would cover under a couple of pixels (far bikes, props, furniture).
      cullTiny(scene, camera, innerHeight, settings.quality === 'low' ? 3 : settings.quality === 'medium' ? 2 : 1.5);
      post.render(elapsed, game.fear, game.hit, game.deadFx);
      game.capture?.render(elapsed);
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
  if(manualBenchmarkActive())return;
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
  if (!manualBenchmarkActive() && document.hidden && performance.now() - lastRaf > 200) step(false);
};

addEventListener('beforeunload',()=>{disposeRound();voice?.close();net?.close();audio.atmosphere?.dispose();assets?.actors?.dispose();assets?.props?.dispose?.();post?.dispose();});

boot()
  .then(() => requestAnimationFrame(frame))
  .catch((e) => {
    console.error(e);
    $('boot').querySelector('.dim').textContent = `Error: ${e.message}`;
  });
