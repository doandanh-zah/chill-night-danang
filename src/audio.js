// Web Audio engine: positional one-shots, synthesized ambience (fluorescent hum,
// drone, heartbeat, chase pulse) and a shared reverb send for the empty-office echo.

const SFX = [
  'step0', 'step1', 'step2', 'step3', 'step4',
  'mstep0', 'mstep1', 'mstep2', 'mstep3', 'mstep4',
  'growl1', 'growl2', 'growl3', 'growl4', 'growl5', 'growl6', 'growl7',
  'roar1', 'roar2', 'roar3', 'scream1', 'scream2', 'mbreath', 'howl',
  'weird1', 'weird2', 'weird3', 'weird4', 'weird5',
  'latch', 'click', 'creak1', 'creak2', 'dooropen', 'doorclose',
  'metalhit', 'metallight', 'bell', 'glitch1', 'glitch2', 'glitch3', 'glitch4',
  'uiclick', 'uiselect', 'pickup', 'uierror',
];

export class AudioEngine {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.buffers = {};
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.amb = this.ctx.createGain();
    this.amb.gain.value = 0;
    this.amb.connect(this.master);
    this.voice = this.ctx.createGain();
    this.voice.connect(this.master);
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.8);
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.55;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.sfx);
    this.occluded = new WeakMap();
    this.heartTimer = 0;
    this.started = false;
  }

  setVolume(v) {
    this.master.gain.value = v;
  }

  resume() {
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  async load(onProgress) {
    let done = 0;
    await Promise.all(
      SFX.map(async (n) => {
        try {
          const res = await fetch(`assets/sfx/${n}.mp3`);
          const arr = await res.arrayBuffer();
          this.buffers[n] = await this.ctx.decodeAudioData(arr);
        } catch (e) {
          console.warn('sfx failed', n, e);
        }
        onProgress?.(++done / SFX.length);
      })
    );
  }

  updateListener(cam) {
    const l = this.ctx.listener;
    const p = cam.position;
    const f = cam.getWorldDirection(this._f || (this._f = cam.position.clone()));
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(p.x, t, 0.02);
      l.positionY.setTargetAtTime(p.y, t, 0.02);
      l.positionZ.setTargetAtTime(p.z, t, 0.02);
      l.forwardX.setTargetAtTime(f.x, t, 0.02);
      l.forwardY.setTargetAtTime(f.y, t, 0.02);
      l.forwardZ.setTargetAtTime(f.z, t, 0.02);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  panner(x, y, z, refDistance = 2, maxDistance = 40) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.maxDistance = maxDistance;
    p.rolloffFactor = 1.3;
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else p.setPosition(x, y, z);
    return p;
  }

  // opts: { pos:[x,y,z], vol, rate, reverb, muffled, ref }
  play(name, opts = {}) {
    const buf = this.buffers[name];
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.value = opts.vol ?? 1;
    let node = src;
    if (opts.muffled) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      node.connect(lp);
      node = lp;
    }
    node.connect(g);
    let out = g;
    if (opts.pos) {
      const p = this.panner(opts.pos[0], opts.pos[1], opts.pos[2], opts.ref ?? 2);
      g.connect(p);
      out = p;
    }
    out.connect(this.sfx);
    if (opts.reverb) {
      const s = this.ctx.createGain();
      s.gain.value = opts.reverb;
      out.connect(s);
      s.connect(this.reverbSend);
    }
    src.start();
    return src;
  }

  noiseBuffer(seconds, brown = false) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  // Continuous synthesized ambience, started once per round.
  startAmbience() {
    if (this.started) return;
    this.started = true;
    const c = this.ctx;
    // Fluorescent hum: mains buzz with harmonics through a resonant band.
    this.hum = c.createGain();
    this.hum.gain.value = 0.05;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 240;
    bp.Q.value = 1.4;
    for (const [f, type, gain] of [
      [60, 'sawtooth', 0.6],
      [120, 'square', 0.25],
      [180, 'sawtooth', 0.2],
    ]) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = c.createGain();
      og.gain.value = gain;
      o.connect(og);
      og.connect(bp);
      o.start();
    }
    const hiss = c.createBufferSource();
    hiss.buffer = this.noiseBuffer(2);
    hiss.loop = true;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5000;
    const hg = c.createGain();
    hg.gain.value = 0.012;
    hiss.connect(hp);
    hp.connect(hg);
    hg.connect(this.hum);
    hiss.start();
    bp.connect(this.hum);
    this.hum.connect(this.amb);

    // Low room drone.
    const drone = c.createBufferSource();
    drone.buffer = this.noiseBuffer(4, true);
    drone.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    this.droneGain = c.createGain();
    this.droneGain.gain.value = 0.35;
    drone.connect(lp);
    lp.connect(this.droneGain);
    this.droneGain.connect(this.amb);
    drone.start();

    // Chase layer: detuned low pulse + screeching high band, faded by tension.
    this.chase = c.createGain();
    this.chase.gain.value = 0;
    this.chase.connect(this.amb);
    const pulse = c.createGain();
    pulse.gain.value = 0;
    for (const f of [55, 55.7, 82.4]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(pulse);
      o.start();
    }
    const lfo = c.createOscillator();
    lfo.frequency.value = 2.2;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.25;
    lfo.connect(lfoG);
    lfoG.connect(pulse.gain);
    lfo.start();
    const plp = c.createBiquadFilter();
    plp.type = 'lowpass';
    plp.frequency.value = 400;
    pulse.connect(plp);
    plp.connect(this.chase);
    const scr = c.createBufferSource();
    scr.buffer = this.noiseBuffer(3);
    scr.loop = true;
    const sbp = c.createBiquadFilter();
    sbp.type = 'bandpass';
    sbp.frequency.value = 3200;
    sbp.Q.value = 18;
    const sg = c.createGain();
    sg.gain.value = 0.35;
    scr.connect(sbp);
    sbp.connect(sg);
    sg.connect(this.chase);
    scr.start();

    this.amb.gain.setTargetAtTime(1, c.currentTime, 1.5);
  }

  stopAmbience() {
    this.amb.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  setHumLevel(v) {
    if (this.hum) this.hum.gain.setTargetAtTime(0.05 * v, this.ctx.currentTime, 0.03);
  }

  setTension(fear, chasing) {
    if (!this.chase) return;
    const t = this.ctx.currentTime;
    this.chase.gain.setTargetAtTime(chasing ? 0.22 : fear * 0.06, t, chasing ? 0.25 : 1.2);
    this.droneGain.gain.setTargetAtTime(0.35 + fear * 0.4, t, 0.8);
  }

  // Synthesized heartbeat; rate rises with fear. Call every frame.
  heartbeat(dt, fear) {
    if (fear < 0.15) return;
    this.heartTimer -= dt;
    if (this.heartTimer > 0) return;
    const bpm = 70 + fear * 90;
    this.heartTimer = 60 / bpm;
    const c = this.ctx;
    const vol = 0.15 + fear * 0.55;
    for (const [delay, f] of [
      [0, 58],
      [0.17, 48],
    ]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, c.currentTime + delay);
      o.frequency.exponentialRampToValueAtTime(30, c.currentTime + delay + 0.15);
      const g = c.createGain();
      g.gain.setValueAtTime(0, c.currentTime + delay);
      g.gain.linearRampToValueAtTime(vol, c.currentTime + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + 0.2);
      o.connect(g);
      g.connect(this.sfx);
      o.start(c.currentTime + delay);
      o.stop(c.currentTime + delay + 0.25);
    }
  }

  // A soft electric buzz loop at a position (used by uncollected fuses).
  buzzer(x, y, z) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = 98;
    const o2 = c.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.value = 196.7;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 3;
    const g = c.createGain();
    g.gain.value = 0;
    const p = this.panner(x, y, z, 0.8, 14);
    p.rolloffFactor = 2.2;
    o.connect(bp);
    o2.connect(bp);
    bp.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    o.start();
    o2.start();
    return {
      set: (v) => g.gain.setTargetAtTime(v, c.currentTime, 0.1),
      stop: () => {
        g.gain.setTargetAtTime(0, c.currentTime, 0.05);
        setTimeout(() => {
          o.stop();
          o2.stop();
        }, 300);
      },
    };
  }

  // Looping positional source whose position/volume is driven per frame (monster breath).
  loop(name, refDistance = 2) {
    const buf = this.buffers[name];
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 20000;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const p = this.panner(0, 0, 0, refDistance);
    src.connect(lp);
    lp.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    src.start();
    const t = () => this.ctx.currentTime;
    return {
      src,
      setPos: (x, y, z) => {
        if (p.positionX) {
          p.positionX.setTargetAtTime(x, t(), 0.05);
          p.positionY.setTargetAtTime(y, t(), 0.05);
          p.positionZ.setTargetAtTime(z, t(), 0.05);
        } else p.setPosition(x, y, z);
      },
      setVol: (v) => g.gain.setTargetAtTime(v, t(), 0.15),
      setMuffled: (m) => lp.frequency.setTargetAtTime(m ? 600 : 20000, t(), 0.1),
      setRate: (r) => (src.playbackRate.value = r),
      stop: () => {
        try {
          src.stop();
        } catch {}
      },
    };
  }
}
