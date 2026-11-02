import { OpeningScene } from './opening-scene.js';
import { OPENING_DURATION, ENDING_DURATION, openingFrame, endingFrame } from './opening-timeline.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);

class OpeningAudio {
  constructor(audio) {
    this.audio = audio;
    this.nodes = new Set();
    this.sources = new Set();
    this.cues = new Set();
    const c = audio.ctx;
    this.ambient = c.createGain();
    this.ambient.gain.value = 0.08;
    this.ambient.connect(audio.ambLevel);
    this.nodes.add(this.ambient);
    this.effects = c.createGain();
    this.effects.connect(audio.sfx);
    this.nodes.add(this.effects);
    const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = c.createBufferSource();
    wind.buffer = buffer; wind.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 500;
    wind.connect(filter); filter.connect(this.ambient);
    this.sources.add(wind); this.nodes.add(filter);
    wind.start();
  }
  cue(name, volume, rate = 1) {
    const c = this.audio.ctx, buffer = this.audio.buffers[name];
    if (!buffer) return;
    const src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer; src.playbackRate.value = rate;
    gain.gain.value = volume;
    src.connect(gain); gain.connect(this.effects);
    this.sources.add(src); this.nodes.add(gain);
    src.onended = () => { src.disconnect(); gain.disconnect(); this.sources.delete(src); this.nodes.delete(gain); };
    src.start();
  }
  update(time) {
    for (const [at, key, name, vol, rate] of [
      [17, 'splash', 'metalhit', 0.23, 0.55],
      [24, 'call', 'moan2', 0.16, 0.8],
      [33, 'door', 'dooropen', 0.3, 0.85],
      [35, 'step-a', 'step0', 0.28, 1],
      [36, 'step-b', 'step1', 0.24, 1],
      [37, 'step-c', 'step2', 0.2, 1],
      [42, 'latch', 'doorclose', 0.28, 0.8],
      [48, 'blackout', 'creak2', 0.19, 0.6],
    ]) if (time >= at && !this.cues.has(key)) { this.cues.add(key); this.cue(name, vol, rate); }
    this.ambient.gain.setTargetAtTime(time < 24 ? 0.08 : time < 48 ? 0.035 : 0.008, this.audio.ctx.currentTime, 0.4);
  }
  setVisible(visible) {
    this.effects.gain.setTargetAtTime(visible ? 1 : 0, this.audio.ctx.currentTime, 0.05);
    if (!visible) this.ambient.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.05);
  }
  updateEnding(time, win) {
    this.ambient.gain.setTargetAtTime(win ? 0.045 : 0.025, this.audio.ctx.currentTime, 0.4);
    if (!win && time >= 14 && !this.cues.has('loop')) { this.cues.add('loop'); this.cue('moan2', 0.14, 0.8); }
  }
  dispose() {
    for (const s of this.sources) { s.onended = null; try { s.stop(); } catch {} s.disconnect(); }
    for (const n of this.nodes) n.disconnect();
    this.sources.clear(); this.nodes.clear();
  }
}

export class Opening {
  constructor({ bridgeModel, playerCount, audio, onComplete, onLeave, kind = 'opening' }) {
    this.kind = kind;
    this.duration = kind === 'opening' ? OPENING_DURATION : ENDING_DURATION;
    this.visual = new OpeningScene(bridgeModel, playerCount);
    this.sound = new OpeningAudio(audio);
    this.audio = audio;
    this.onComplete = onComplete;
    this.time = 0;
    this.completed = false;
    this.disposed = false;
    document.body.classList.add('opening-active');
    this.lastTick = performance.now();
    this.media = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = this.media.matches;
    this.motionChange = () => { this.reduced = this.media.matches; this.updateMotionLabel(); };
    this.media.addEventListener('change', this.motionChange);
    this.visibility = () => { this.lastTick = performance.now(); this.sound.setVisible(!document.hidden); };
    document.addEventListener('visibilitychange', this.visibility);
    this.key = (e) => {
      if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); this.complete(); }
      if (e.code === 'Tab') {
        const buttons = [...$('opening').querySelectorAll('button:not(.hidden)')];
        const first = buttons[0], last = buttons.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    addEventListener('keydown', this.key);
    $('opening-skip').onclick = () => this.complete();
    $('opening-leave').onclick = onLeave;
    $('opening-motion').onclick = () => { this.reduced = !this.reduced; this.updateMotionLabel(); };
    $('opening-sound').onclick = () => { audio.resume(); $('opening-sound').classList.add('hidden'); };
    $('opening-skip').classList.remove('hidden');
    $('opening-skip').textContent = t(kind === 'opening' ? 'opening_skip' : 'ending_continue');
    $('opening-chapter').classList.toggle('hidden', kind !== 'opening');
    $('opening-motion').classList.remove('hidden');
    $('opening-sound').classList.toggle('hidden', audio.ctx.state === 'running');
    $('opening-wait').classList.add('hidden');
    $('opening-title').textContent = t(kind === 'opening' ? 'opening_title' : kind === 'win' ? 'ending_winTitle' : 'ending_loseTitle');
    $('opening-place').textContent = t(kind === 'opening' ? 'opening_place' : kind === 'win' ? 'ending_dayPlace' : 'ending_nightPlace');
    this.updateMotionLabel();
    this.caption = '';
    this.paintText();
    $('opening-skip').focus({ preventScroll: true });
  }
  updateMotionLabel() {
    $('opening-motion').textContent = t(this.reduced ? 'opening_motionOn' : 'opening_motionOff');
    $('opening-motion').setAttribute('aria-pressed', String(this.reduced));
  }
  paintText() {
    const frame = this.kind === 'opening' ? openingFrame(this.time, this.reduced) : endingFrame(this.time, this.kind === 'win', this.reduced);
    $('opening').dataset.shot = frame.shot.id;
    if (this.caption !== frame.shot.caption) {
      this.caption = frame.shot.caption;
      $('opening-caption').textContent = t(this.caption);
      $('opening-chapter').textContent = `${String(frame.shot.start === 0 ? 1 : 1 + ['photo', 'phone', 'window', 'door', 'bag', 'blackout'].indexOf(frame.shot.id) + 1).padStart(2, '0')} / 07`;
    }
    $('opening-shade').style.opacity = String(this.completed ? 1 : frame.fade);
    $('opening-title').style.opacity = String(Math.max(0, 1 - Math.max(0, this.time - 6) / 2));
    $('opening-progress').style.transform = `scaleX(${frame.progress})`;
  }
  update(renderer, render = true) {
    if (this.disposed) return;
    const now = performance.now();
    const delta = (now - this.lastTick) / 1000;
    this.lastTick = now;
    // Hidden tabs pause the film, and therefore do not report themselves ready.
    if (!this.completed && !document.hidden) {
      this.time = Math.min(this.duration, this.time + Math.min(delta, 1));
      if (this.kind === 'opening') this.sound.update(this.time);
      else this.sound.updateEnding(this.time, this.kind === 'win');
      this.paintText();
    }
    if (render && !this.completed) {
      if (this.kind === 'opening') this.visual.render(renderer, this.time, this.reduced);
      else this.visual.renderEnding(renderer, this.time, this.kind === 'win', this.reduced);
    }
    if (this.time >= this.duration) this.complete();
  }
  complete() {
    if (this.disposed || this.completed) return;
    this.completed = true;
    this.sound.dispose();
    this.visual.dispose();
    $('opening-shade').style.opacity = '1';
    $('opening-skip').classList.add('hidden');
    $('opening-motion').classList.add('hidden');
    $('opening-sound').classList.add('hidden');
    $('opening-caption').textContent = '';
    $('opening-wait').textContent = t('opening_wait');
    $('opening-wait').classList.remove('hidden');
    $('opening-leave').focus({ preventScroll: true });
    this.onComplete();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    document.body.classList.remove('opening-active');
    this.sound.dispose(); this.visual.dispose();
    removeEventListener('keydown', this.key);
    document.removeEventListener('visibilitychange', this.visibility);
    this.media.removeEventListener('change', this.motionChange);
    for (const id of ['opening-skip', 'opening-leave', 'opening-motion', 'opening-sound']) $(id).onclick = null;
  }
}
