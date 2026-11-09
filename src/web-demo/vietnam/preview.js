import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AudioEngine } from '../../audio.js';
import { createVietnamStreetLife, VONGS } from './index.js';

const $ = s => document.querySelector(s), canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x233b48);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x233b48, 22, 65);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 90); camera.position.set(8, 5.8, 10);
const orbit = new OrbitControls(camera, canvas); orbit.target.set(0, 1, 0); orbit.maxDistance = 24; orbit.minDistance = 4; orbit.maxPolarAngle = Math.PI * .49; orbit.update();
scene.add(new THREE.HemisphereLight(0xb0d2e6, 0x485361, 2)); const moon = new THREE.DirectionalLight(0xd3e6ea, 2); moon.position.set(6, 12, 3); scene.add(moon);
const geo = new THREE.BoxGeometry(1, 1, 1), mats = [];
function block(size, pos, color) { const mat = new THREE.MeshLambertMaterial({ color }); mats.push(mat); const m = new THREE.Mesh(geo, mat); m.scale.set(...size); m.position.set(...pos); scene.add(m); return m; }
block([45, .16, 32], [0, -.18, 0], 0x5b747e); block([45, .02, 7], [0, -.08, 6.5], 0x364c59);
for (let i = -4; i <= 4; i++) block([.025, .015, 11], [i * 2, -.085, -2], 0x748c93);
block([4.6, 3.8, 2], [0, 1.8, -4], 0x536d76); block([5, .12, 3.3], [0, 2.8, -2.9], 0x406d6d);
block([.08, 2.8, .08], [-2.25, 1.3, -1.4], 0xbed0c7); block([.08, 2.8, .08], [2.25, 1.3, -1.4], 0xbed0c7);
block([4, .9, .7], [0, .4, -2.6], 0x7b8074); block([4.2, .08, .9], [0, .9, -2.6], 0xb7c6bd);
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffbd74 }), bulbGeo = new THREE.SphereGeometry(.17, 10, 6);
for (const x of [-1.7, 1.7]) { const bulb = new THREE.Mesh(bulbGeo, bulbMat); bulb.position.set(x, 2.3, -1.5); scene.add(bulb); }
// Warm colour marks this safe stall only. No dynamic light is added.
const anchors = { bao: [[-7, 1.8], [0, 1.8], [7, 1.8]], rowdy: [0, 0], rest: [0, 0] };
const notes = {
  bao: ['Tiếng rao trước khoảng lặng', 'Xe đi qua một tuyến vỉa hè cố định. Tiếng rao có vị trí, phụ đề đi cùng thời điểm. Khi show hoặc blackout bắt đầu, câu chuyện nhường chỗ cho khoảng lặng.'],
  rowdy: ['Làm màu rồi… xếp ghế', 'Ba cậu trai khoe đạo cụ đầu bọc vải như đang quay clip. Cán mắc dây mái hiên, cả nhóm đứng hình. Cô bán nước giao ngay việc xếp ghế. Tiếng cộc nhỏ và nhịp khựng mang câu đùa; không đánh nhau.'],
  rest: ['Hai người, một nhịp thở', 'Hai người ở cạnh quán ít nhất bốn giây mới có câu đùa ngắn. Không thưởng hơi hay tiền, không ép người chơi dừng lại. Có thể giữ khoảnh khắc này để chụp cùng đồng đội.'],
};
let life, audio, muted = true, now = 0, stage = 'prologue', beat = 'bao', paused = false, last = performance.now(), caption = null;
function context() { return { now, stage, players: beat === 'rest' ? [{ id: 'a', x: -.65, z: 0 }, { id: 'b', x: .65, z: 0 }] : [{ id: 'a', x: 0, z: 0 }], listener: { x: 0, z: 1 }, captionsBusy: false }; }
function restart(nextBeat = beat) {
  life?.dispose(); beat = nextBeat; now = 0; stage = beat === 'bao' ? 'prologue' : 'seek';
  life = createVietnamStreetLife({ scene, seed: 48271, isHost: true, anchors, audio, includeStreetFurniture: true, previewActors: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: $('#quality').value, language: () => $('#language').value,
    onCaption: c => { caption = c; $('#caption').textContent = c?.text || ''; },
  });
  life.spawn(context());
  // Focused seek previews represent a group that already heard the vendor.
  if (beat !== 'bao') { const s = life.snapshot(); life.restore({ ...s, counts: { ...s.counts, bao: 1 } }); }
  $('#note-title').textContent = notes[beat][0]; $('#note').textContent = notes[beat][1];
  document.querySelectorAll('[data-beat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.beat === beat)));
}
function draw() {
  life.update(context()); orbit.update(); renderer.render(scene, camera);
  $('#clock').textContent = `00:${Math.floor(now).toString().padStart(2, '0')}`;
  const active = life.snapshot().active;
  $('#beat-label').textContent = stage === 'dark' ? 'Mất điện · nhường thoại nhiệm vụ' : active ? `Đang diễn · ${notes[beat][0]}` : 'Chờ đúng nhịp phố…';
  $('#diagnostic').textContent = `${renderer.info.render.calls} draw calls · ${renderer.info.render.triangles.toLocaleString('vi')} tam giác · ${muted ? 'Âm tắt; phụ đề vẫn hoạt động' : 'Âm phác thảo bật'}`;
}
document.querySelectorAll('[data-beat]').forEach(b => b.addEventListener('click', () => restart(b.dataset.beat)));
$('#blackout').onclick = () => { stage = 'dark'; draw(); };
$('#pause').onclick = () => { paused = !paused; $('#pause').textContent = paused ? 'Tiếp tục' : 'Tạm dừng'; };
$('#quality').onchange = () => { renderer.setPixelRatio($('#quality').value === 'low' ? 1 : Math.min(devicePixelRatio, 1.5)); restart(); };
$('#language').onchange = () => { const s = life.snapshot(); life.restore(s); };
$('#sound').onclick = async () => {
  if (!audio) { audio = new AudioEngine(); await audio.resume(); restart(); }
  muted = !muted; audio.setAmbientVolume(muted ? 0 : .6); audio.setVolume(.65);
  $('#sound').textContent = muted ? 'Bật âm thanh' : 'Tắt âm thanh'; $('#sound').setAttribute('aria-pressed', String(!muted));
};
$('#souls').replaceChildren(...VONGS.map(v => { const a = document.createElement('article'), n = document.createElement('strong'), p = document.createElement('p'); n.textContent = v.name; p.textContent = `${v.occupation} · ${v.food}`; a.append(n, p); return a; }));
const resize = new ResizeObserver(() => { const { width, height } = canvas.getBoundingClientRect(); renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); }); resize.observe(canvas);
restart();
renderer.setAnimationLoop(t => { const dt = Math.min(.1, (t - last) / 1000); last = t; if (!paused && !document.hidden) now += Math.max(0, dt); draw(); });
window.__S05 = { restart, advance(seconds) { now += seconds; draw(); }, snapshot: () => life.snapshot(), get caption() { return caption; }, get renderer() { return renderer; }, get life() { return life; }, get audio() { return audio; }, dispose() { renderer.setAnimationLoop(null); life.dispose(); renderer.render(scene,camera); } };
addEventListener('pagehide', () => { life.dispose(); renderer.setAnimationLoop(null); resize.disconnect(); orbit.dispose(); geo.dispose(); bulbGeo.dispose(); bulbMat.dispose(); mats.forEach(m => m.dispose()); renderer.dispose(); audio?.ctx.close(); }, { once: true });
