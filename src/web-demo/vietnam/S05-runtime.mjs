// Event presentation/teardown regressions without a browser, WebGL or audio device.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { createVietnamStreetLife, DEFAULT_ANCHORS } from './index.js';
let checks = 0;
const check = (condition, label) => { assert(condition, label); checks++; };
function fixture({ isHost = false, stage = 'prologue', seed = 48271 } = {}) {
  const scene = new THREE.Scene(), packets = [], captions = [], voices = [];
  let language = 'vi';
  const audio = { streetCue(kind, { pos }) {
    const voice = { kind, pos, ended: false, stops: 0, stop() { this.stops++; this.ended = true; }, setPosition(...p) { this.pos = p; } };
    voices.push(voice); return voice;
  } };
  const life = createVietnamStreetLife({ scene, seed, isHost, audio, language: () => language, onEvent: e => packets.push(e), onCaption: c => captions.push(c) });
  life.spawn({ now: 0, stage });
  // Isolate rowdy/rest fixtures from the missed-vendor fallback.
  if (stage === 'seek') { const s = life.snapshot(); life.restore({ ...s, counts: { ...s.counts, bao: 1 } }); }
  const geometry = new Set(), materials = new Set(), disposedGeometry = new Set(), disposedMaterials = new Set();
  life.root.traverse(o => { if (o.geometry) geometry.add(o.geometry); if (o.material) materials.add(o.material); });
  geometry.forEach(g => g.addEventListener('dispose', () => disposedGeometry.add(g)));
  materials.forEach(m => m.addEventListener('dispose', () => disposedMaterials.add(m)));
  return {
    scene, life, packets, captions, voices, setLanguage(value) { language = value; },
    update(now, extra = {}) { life.update({ now, stage, players: [{ id: 'a', x: 451, z: 560 }], listener: { x: 451, z: 560 }, ...extra }); },
    dispose() {
      life.dispose(); life.dispose();
      check(scene.children.length === 0, 'street root removed on repeated dispose');
      check(disposedGeometry.size === geometry.size, 'all owned geometries disposed');
      check(disposedMaterials.size === materials.size, 'all owned materials disposed');
      check(voices.every(v => v.ended && v.stops === 1), 'each playing fake voice stopped once');
    },
  };
}
check(DEFAULT_ANCHORS.bao.every(([x]) => x === 451), 'default route matches S01/S02 corrected corridor');
check(Object.isFrozen(DEFAULT_ANCHORS.bao[0]), 'default route cannot be mutated externally');
const host = fixture({ isHost: true }), guest = fixture();
host.update(10); check(guest.life.applyEvent(host.packets.at(-1)), 'guest applies host start');
for (const now of [10, 10.9, 11, 11.1, 12]) { host.update(now); guest.update(now, { players: [] }); }
check(host.voices.length === 1 && guest.voices.length === 1, 'cue crossing plays once on host and guest');
check(host.voices[0].pos[2] !== 560, 'audio handle follows moving source');
check(host.life.root.children[0].position.equals(guest.life.root.children[0].position), 'guest has same rendered cart pose');
for (let i = 0; i < 10; i++) { check(guest.life.restore(host.life.snapshot()), 'frequent snapshot accepted'); guest.update(12, { players: [] }); }
check(guest.voices.length === 1 && guest.voices[0].stops === 0, 'same-event snapshots do not restart/truncate audio');
const late = fixture(); check(late.life.restore(host.life.snapshot()), 'late guest repairs from snapshot'); late.update(12, { players: [] });
check(late.voices.length === 0 && late.captions.at(-1)?.key === 'bao_call', 'late guest sees current line without replaying audio');
check(late.life.root.children[0].position.equals(host.life.root.children[0].position), 'late guest joins current cart position');
const edge = fixture(); edge.life.restore({ ...host.life.snapshot(), now: 11.01 }); edge.update(11.01, { players: [] });
check(edge.voices.length === 0, 'snapshot never replays a cue even within first 50ms after its boundary');
host.update(12.1, { chaseActive: true }); guest.life.applyEvent(host.packets.at(-1)); guest.update(12.1);
check(!host.life.snapshot().active && !guest.life.snapshot().active, 'chase cancels both peers');
check(host.captions.at(-1) === null && guest.captions.at(-1) === null, 'cancel clears owned captions');
for (const f of [host, guest, late, edge]) f.dispose();
const rowdy = fixture({ isHost: true, stage: 'seek' });
rowdy.update(22, { players: [{ id: 'a', x: 450, z: 550 }], listener: { x: 450, z: 550 } });
check(rowdy.voices.length === 1, 'immediate fresh cue plays');
const immediateLate = fixture({ stage: 'seek' });
check(immediateLate.life.restore(rowdy.life.snapshot()), 'snapshot at cue zero accepted');
immediateLate.update(22.01, { listener: { x: 450, z: 550 } });
check(immediateLate.voices.length === 0, 'snapshot at cue zero does not replay fresh-start audio'); immediateLate.dispose();
for (const delay of [.12, .5]) {
  const delayed = fixture({ stage: 'seek' });
  check(delayed.life.applyEvent(rowdy.packets.at(-1)), 'fresh authoritative rowdy event accepted');
  delayed.update(22 + delay, { listener: { x: 450, z: 550 } });
  check(delayed.voices.length === (delay < .3 ? 1 : 0), `fresh event grace at ${delay}s`);
  delayed.setLanguage('en'); delayed.update(22 + delay + .01, { listener: { x: 450, z: 550 } });
  check(delayed.voices.length === (delay < .3 ? 1 : 0), 'language changes do not duplicate a delayed cue'); delayed.dispose();
}
const snapshot120 = fixture({ stage: 'seek' });
snapshot120.life.restore(rowdy.life.snapshot()); snapshot120.update(22.12, { listener: { x: 450, z: 550 } });
check(snapshot120.voices.length === 0, '120ms snapshot join remains silent'); snapshot120.dispose();
const distantFresh = fixture({ stage: 'seek' });
distantFresh.life.applyEvent(rowdy.packets.at(-1)); distantFresh.update(22.12, { listener: { x: 1000, z: 1000 } });
distantFresh.update(22.2, { listener: { x: 450, z: 550 } });
check(distantFresh.voices.length === 0, 'entering range after missing fresh cue does not replay it'); distantFresh.dispose();
rowdy.setLanguage('en'); rowdy.update(22.01, { listener: { x: 450, z: 550 } });
rowdy.setLanguage('vi'); rowdy.update(22.02, { listener: { x: 450, z: 550 } });
check(rowdy.voices.length === 1, 'language changes never duplicate audio at cue start');
check(rowdy.captions.at(-1)?.text.includes('Quay cho tao'), 'language change refreshes caption');
rowdy.update(23, { listener: { x: 1000, z: 1000 } });
check(rowdy.voices[0].ended && rowdy.captions.at(-1) === null, 'out of audible range stops audio and clears caption');
check(rowdy.life.root.children.every(g => !g.visible), 'offscreen presentation culled');
rowdy.update(40, { listener: { x: 1000, z: 1000 } });
check(rowdy.life.snapshot().active === null, 'offscreen authority still finishes event'); rowdy.dispose();
// A newer fresh event must not inherit an earlier snapshot's silent-join flag.
const sequenceHost = fixture({ isHost: true, stage: 'seek' });
sequenceHost.update(22, { players: [{ id: 'a', x: 450, z: 550 }], listener: { x: 450, z: 550 } });
const repairedThenFresh = fixture({ stage: 'seek' }); repairedThenFresh.life.restore(sequenceHost.life.snapshot());
sequenceHost.update(40); const pairActors = [{ id: 'a', x: 450, z: 550 }, { id: 'b', x: 450, z: 550 }];
sequenceHost.update(200, { players: pairActors }); sequenceHost.update(204, { players: pairActors });
check(sequenceHost.life.snapshot().active?.kind === 'rest', 'later host rest cue available after rowdy cooldown');
check(repairedThenFresh.life.applyEvent(sequenceHost.packets.at(-1)), 'fresh later event accepted after snapshot repair');
repairedThenFresh.update(204.12, { listener: { x: 450, z: 550 } });
check(repairedThenFresh.voices.length === 1 && repairedThenFresh.voices[0].kind === 'stool', '120ms fresh rest cue stays audible after earlier silent snapshot');
sequenceHost.dispose(); repairedThenFresh.dispose();
const missed = fixture({ isHost: true });
missed.update(20, { captionsBusy: true }); missed.update(30, { showActive: true });
missed.update(51, { stage: 'dark' }); missed.update(55, { stage: 'seek', captionsBusy: true });
missed.update(74.9, { stage: 'seek', captionsBusy: true });
check(!missed.life.snapshot().active, 'game-shaped caption/show timeline can skip prologue');
missed.update(75, { stage: 'seek', players: [{ id: 'a', x: 450, z: 550 }], listener: { x: 450, z: 550 } });
missed.update(76, { stage: 'seek', players: [{ id: 'a', x: 450, z: 550 }], listener: { x: 450, z: 550 } });
check(missed.life.snapshot().active?.kind === 'bao', 'quiet seek fallback rendered by the actual runtime');
check(missed.voices.length === 1 && missed.captions.at(-1)?.key === 'bao_seek', 'fallback emits audible-range cue and post-blackout subtitle');
missed.update(76.1, { stage: 'seek', chaseActive: true });
check(missed.voices[0].ended && missed.life.snapshot().active === null, 'real chase gate cancels fallback audio and state'); missed.dispose();
const report = { pass: true, checks, gpuUsed: false, fixture: 'Two in-process peers, real Three geometry, fake audio handles; not network or audible audio evidence', routeX: 451 };
if (process.env.S05_EVIDENCE) await writeFile(process.env.S05_EVIDENCE, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
