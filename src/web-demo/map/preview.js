// Isolated, deterministic map inspection. Deliberately does not start gameplay,
// public signaling, microphone access or a moving AI.
import * as THREE from 'three';
import { generateLevel } from '../../level.js';
import { World, loadTextures } from '../../world.js';
import { loadBridgeModel } from '../../dragon.js';

// Asset paths in the game are document relative, so anchor at the app root.
const base = document.createElement('base'); base.href = '/'; document.head.prepend(base);
const quality = new URLSearchParams(location.search).get('quality') || 'high';
const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x101624, 0.00054);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.1, 20000);
const [tex, bridgeModel] = await Promise.all([loadTextures(renderer), loadBridgeModel()]);
tex.bridgeModel = bridgeModel;
const level = generateLevel(48271), world = new World(scene, level, tex, quality);
const status = document.querySelector('#status');
const views = {
  spawn: [[470.9, 1.8, 562], [494, 8, 628]],
  view: [[482, 1.8, 640], [880, 18, 595]],
  clearView: [[494, 1.8, 628], [1054.4, 23.5, 585.8]],
  stalls: [[458, 3, 558], [450, 1.2, 548]],
  bridge: [[477, 3.3, 615], [580, 5, 590]],
  head: [[1054, 30, 650], [1054, 25, 585]],
  overview: [[265, 265, 690], [480, 0, 435]],
};
function render({ stage = 'prologue', showTime = -1, dawn = 0, view = 'view', time = 0 } = {}) {
  world.setNight1State({ stage, showTime, dawn });
  const [from, to] = views[view]; camera.position.fromArray(from); camera.lookAt(...to); camera.updateMatrixWorld();
  // Isolate each capture rather than carrying a frozen fire jet into smoke.
  for (const p of world.dragon.particles) { p.life = 0; p.s.visible = false; }
  for (const p of world.dragon.nightEffects.smoke) { p.life = 0; p.s.visible = false; }
  world.dragon.fireLevel = 0;
  // Simulated frames let bounded fire/smoke pools fill at a chosen age.
  world.dragon.lastT = time - 0.05;
  const frames = showTime >= 6.3 && showTime < 8.5 ? 90 : 16;
  for (let i = 0; i < frames; i++) world.update(time + i / 60, camera.position);
  renderer.render(scene, camera);
  status.textContent = `S01 • ${quality} • ${view} • ${stage} • show ${showTime.toFixed(2)}s • dawn ${dawn.toFixed(2)} (map fixture)`;
  return { state: world.night1.visual, fog: scene.fog.density, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}
window.__s01 = { world, level, scene, renderer, camera, render, views, dispose: () => { world.dispose(); renderer.dispose(); } };
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.render(scene, camera); });
render();
status.dataset.ready = 'true';
