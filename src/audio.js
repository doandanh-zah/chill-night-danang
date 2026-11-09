// Web Audio engine: positional one-shots, synthesized night ambience (river,
// wind, distant motorbikes, drone, heartbeat, recorded chase/breath),
// and a shared reverb send for the echo between the buildings.

const SFX = [
  'step0', 'step1', 'step2', 'step3', 'step4',
  'moan1', 'moan2', 'moan3', 'moan4', 'moan5', 'squeal', 'fscream1', 'fscream2', 'fscream3',
  'howl', 'weird1', 'weird2', 'weird3', 'weird4', 'weird5', 'bark1', 'bark2',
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
    // Leave output headroom for simultaneous co-op events; compression is a
    // safety net, not a loudness boost. Voice and every old/new SFX obey master.
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 3;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.2;
    this.master.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = 0.65;
    this.sfx.connect(this.master);
    this.amb = this.ctx.createGain();
    this.amb.gain.value = 0;
    this.ambLevel = this.ctx.createGain();
    this.ambLevel.gain.value = 0.6;
    this.amb.connect(this.ambLevel);
    this.ambLevel.connect(this.master);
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
    this.oneShots = new Set();
    this.eventIds = new Set();
    this.eventTimes = new Map();
  }

  // Install before the first legacy ambience start. S02 owns round lifecycle.
  installAtmosphere(adapter) {
    if (adapter && this.atmosphere === adapter) return adapter;
    if (this.started) throw new Error('Install V2 atmosphere before legacy ambience starts');
    if (!adapter || typeof adapter.start !== 'function' || typeof adapter.playLegacy !== 'function') throw new TypeError('atmosphere-adapter');
    this.atmosphere?.dispose();
    this.atmosphere = adapter;
    return adapter;
  }

  setVolume(v) {
    this.master.gain.value = Math.max(0, Math.min(1, Number(v) || 0));
  }

  setAmbientVolume(v) {
    this.ambLevel.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), this.ctx.currentTime, 0.1);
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
    // HRTF convolves every footstep and moan; on low quality (phones) the cheap
    // equal-power pan keeps direction without the CPU (and heat) cost.
    p.panningModel = this.panModel || 'HRTF';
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

  trackSource(src, nodes) {
    this.oneShots.add(src);
    src.onended = () => {
      this.oneShots.delete(src);
      nodes.forEach(n => n.disconnect());
    };
  }

  // Existing API preserved. New optional delay/duration/attack/release provide
  // performance timing without wall-clock timers surviving round teardown.
  play(name, opts = {}) {
    if (this.atmosphere) return this.atmosphere.playLegacy(name, opts);
    const buf = this.buffers[name];
    if (!buf) return null;
    const c = this.ctx, src = c.createBufferSource(), nodes = [src];
    src.buffer = buf;
    const rate = Math.max(0.35, Math.min(2, opts.rate ?? 1));
    src.playbackRate.value = rate;
    const g = c.createGain();
    nodes.push(g);
    const t = c.currentTime + Math.max(0, opts.delay || 0);
    const dur = Math.min(buf.duration / rate, opts.duration ?? buf.duration / rate);
    const vol = Math.max(0, Math.min(1, opts.vol ?? 1));
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(dur * 0.2, opts.attack ?? 0.012));
    g.gain.setValueAtTime(vol, t + Math.max(dur * 0.2, dur - (opts.release ?? 0.08)));
    g.gain.linearRampToValueAtTime(0, t + dur);
    let node = src;
    if (opts.muffled || opts.lowpass) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass || 700;
      nodes.push(lp);
      node.connect(lp);
      node = lp;
    }
    node.connect(g);
    let out = g;
    if (opts.pos) {
      const p = this.panner(...opts.pos, opts.ref ?? 2, opts.maxDistance ?? 40);
      nodes.push(p);
      g.connect(p);
      out = p;
    }
    out.connect(this.sfx);
    if (opts.reverb) {
      const send = c.createGain();
      send.gain.value = Math.min(0.65, opts.reverb);
      nodes.push(send);
      out.connect(send);
      send.connect(this.reverbSend);
    }
    this.trackSource(src, nodes);
    src.start(t);
    src.stop(t + dur + 0.01);
    return src;
  }

  // No quest state here. B emits these only after its authoritative event.
  // Stable event ids deduplicate snapshot/event re-delivery within one round.
  event(kind, opts = {}) {
    if (this.atmosphere) return this.atmosphere.event(kind, opts);
    const cooldown = { ritual: 6, apparition: 18, clue: 2, jumpscare: 4, escape: 4, failure: 4 }[kind];
    if (cooldown === undefined) return false;
    const t = this.ctx.currentTime;
    if (opts.id != null && this.eventIds.has(String(opts.id))) return false;
    if (t - (this.eventTimes.get(kind) ?? -Infinity) < cooldown) return false;
    if (opts.id != null) this.eventIds.add(String(opts.id));
    this.eventTimes.set(kind, t);
    if (kind === 'ritual') this.ritual(opts);
    else if (kind === 'jumpscare') this.jumpscare(opts);
    else if (kind === 'apparition') this.apparition(opts);
    else if (kind === 'escape') this.play('latch', { ...opts, vol: 0.25, rate: 0.8, lowpass: 2400, duration: 1.1, reverb: 0.18 });
    else if (kind === 'failure') this.play('moan2', { ...opts, vol: 0.24, rate: 0.75, lowpass: 1200, duration: 2.4, attack: 0.25, reverb: 0.3 });
    else this.play('creak2', { ...opts, vol: 0.15, rate: 0.82, lowpass: 1400, duration: 1.3 });
    return true;
  }

  ritual(opts = {}) {
    if (this.atmosphere) return this.atmosphere.event('ritual', opts);
    // Ceramic/wood contact then a distant exhalation. No completion bell or
    // synth tone; the silence between layers is part of the event.
    this.play('click', { ...opts, vol: 0.17, rate: 0.7, lowpass: 2200, duration: 0.6 });
    this.play('creak2', { ...opts, vol: 0.19, rate: 0.62, lowpass: 1500, delay: 0.16, duration: 1.6, attack: 0.1, reverb: 0.2 });
    this.play('moan3', { ...opts, vol: 0.22, rate: 0.72, lowpass: 1700, delay: 0.85, duration: 3.1, attack: 0.5, release: 1, reverb: 0.45 });
  }

  // The white figure at the edge of vision: a close breath right at your ear,
  // a slowed wail and a scraping screech from where she stands, under a low
  // body thump. Existing recordings only; quieter than the jumpscare.
  apparition(opts = {}) {
    if (this.atmosphere) return this.atmosphere.event('apparition', opts);
    const at = { pos: opts.pos, ref: opts.ref ?? 10, maxDistance: opts.maxDistance ?? 90 };
    this.play('moan1', { vol: 0.42, rate: 1.55, lowpass: 3200, duration: 0.42, attack: 0.03, release: 0.2 });
    this.play('metalhit', { vol: 0.5, rate: 0.38, lowpass: 320, delay: 0.04, duration: 1.1, release: 0.6 });
    this.play('squeal', { ...at, vol: 0.34, rate: 0.46, lowpass: 2600, delay: 0.06, duration: 1.5, attack: 0.08, release: 0.7, reverb: 0.45 });
    this.play('fscream3', { ...at, vol: 0.38, rate: 0.52, lowpass: 2000, delay: 0.22, duration: 2.2, attack: 0.25, release: 1.1, reverb: 0.6 });
    this.play('creak1', { ...at, vol: 0.22, rate: 0.5, lowpass: 1500, delay: 1.0, duration: 1.4, attack: 0.2, reverb: 0.4 });
  }

  jumpscare(opts = {}) {
    if (this.atmosphere) return this.atmosphere.event('jumpscare', opts);
    // Breath intake, throat onset, then a lower strained tail aligned to reveal.
    // Existing recordings only; no glitch layer and no louder master setting.
    this.play('moan1', { ...opts, vol: 0.28, rate: 1.14, lowpass: 1900, duration: 0.28 });
    this.play('fscream2', { ...opts, vol: 0.68, rate: 0.91, delay: 0.08, duration: 1.45, reverb: 0.22, lowpass: 6500 });
    this.play('fscream3', { ...opts, vol: 0.22, rate: 0.64, delay: 0.34, duration: 1.3, attack: 0.15, reverb: 0.3, lowpass: 3200 });
  }

  // Bake a sparse non-musical breath montage from shipped vocal/wood recordings.
  // Gaps and unequal attacks avoid a metronomic loop; grain edges fade to zero.
  organicBuffer(seconds, chase = false) {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(seconds * rate), rate);
    const out = buf.getChannelData(0);
    const grains = chase
      ? [['moan1', 0.2, 1.4, 0.83, 0.42], ['creak1', 1.8, 0.8, 0.73, 0.18], ['moan3', 3.1, 2.1, 0.74, 0.52], ['howl', 6.2, 1.7, 0.64, 0.23], ['moan2', 9.1, 2.2, 0.89, 0.47]]
      : [['moan3', 0.8, 2.8, 0.65, 0.4], ['moan1', 5.9, 2.4, 0.75, 0.32], ['moan4', 11, 3, 0.68, 0.3]];
    for (const [name, at, dur, pitch, gain] of grains) {
      const source = this.buffers[name];
      if (!source) continue;
      const data = source.getChannelData(0);
      for (let i = 0; i < dur * rate; i++) {
        const dst = Math.floor(at * rate) + i;
        const read = i * pitch * source.sampleRate / rate;
        const k = Math.floor(read);
        if (dst >= out.length || k + 1 >= data.length) break;
        const phase = i / (dur * rate);
        const fade = Math.min(1, phase * 8, (1 - phase) * 5);
        out[dst] += (data[k] + (data[k + 1] - data[k]) * (read - k)) * fade * gain;
      }
    }
    // The fallback preserves an audible warning if an asset failed to decode.
    if (!grains.some(([name]) => this.buffers[name])) return this.noiseBuffer(seconds, true);
    return buf;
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
    if (this.atmosphere) return this.atmosphere.start();
    this.eventIds.clear();
    this.eventTimes.clear();
    this.heartTimer = 0;
    if (this.started) {
      this.amb.gain.setTargetAtTime(1, this.ctx.currentTime, 1.5);
      return;
    }
    this.started = true;
    const c = this.ctx;
    // River and wind only. The old high-frequency square-gated oscillators
    // sounded like an electronic ringtone throughout the round.
    this.night = c.createGain();
    this.night.gain.value = 1;
    this.night.connect(this.amb);
    const river = c.createBufferSource();
    river.buffer = this.noiseBuffer(4);
    river.loop = true;
    const rbp = c.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = 520;
    rbp.Q.value = 0.7;
    this.riverGain = c.createGain();
    this.riverGain.gain.value = 0.02;
    const rlfo = c.createOscillator();
    rlfo.frequency.value = 0.23;
    const rlg = c.createGain();
    rlg.gain.value = 0.012;
    rlfo.connect(rlg);
    rlg.connect(this.riverGain.gain);
    rlfo.start();
    river.connect(rbp);
    rbp.connect(this.riverGain);
    this.riverGain.connect(this.night);
    river.start();
    const wind = c.createBufferSource();
    wind.buffer = this.noiseBuffer(5, true);
    wind.loop = true;
    const wlp = c.createBiquadFilter();
    wlp.type = 'lowpass';
    wlp.frequency.value = 600;
    const wg = c.createGain();
    wg.gain.value = 0.08;
    wind.connect(wlp);
    wlp.connect(wg);
    wg.connect(this.night);
    wind.start();

    // Low room drone.
    const drone = c.createBufferSource();
    drone.buffer = this.noiseBuffer(4, true);
    drone.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    this.droneGain = c.createGain();
    this.droneGain.gain.value = 0.22;
    drone.connect(lp);
    lp.connect(this.droneGain);
    this.droneGain.connect(this.amb);
    drone.start();

    // Recorded breath/throat/wood with uneven phrasing replaces the detuned
    // sawtooth pulse and narrow electronic screech. Quiet when not pursuing.
    this.chase = c.createGain();
    this.chase.gain.value = 0;
    this.chase.connect(this.sfx);
    const breath = c.createBufferSource();
    breath.buffer = this.organicBuffer(13, true);
    breath.loop = true;
    const throat = c.createBiquadFilter();
    throat.type = 'lowpass';
    throat.frequency.value = 2300;
    breath.connect(throat);
    throat.connect(this.chase);
    breath.start();

    this.amb.gain.setTargetAtTime(1, c.currentTime, 1.5);
  }

  stopAmbience() {
    if (this.atmosphere) return this.atmosphere.stop();
    for (const src of this.oneShots) {
      try { src.stop(); } catch {}
    }
    this.oneShots.clear();
    this.amb.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    this.chase?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  // Louder river near the water.
  setRiver(v) {
    if (this.atmosphere) return this.atmosphere.update({riverProximity:v});
    if (this.riverGain) this.riverGain.gain.setTargetAtTime(0.015 + v * 0.06, this.ctx.currentTime, 0.3);
  }

  // S05 procedural placeholders: a cadenced vendor vowel call and small foley.
  // No speech synthesis service, recordings, autoplay or extra ambience loop.
  // Returned handles follow a moving cart and are stopped by street-life dispose.
  streetCue(kind, { pos = [0, 1.3, 0], id } = {}) {
    if (this.atmosphere) return this.atmosphere.playStreetCue(kind === 'scooter' ? 'motorbike' : kind === 'cart' ? 'pot' : kind, {eventId:id,position:{x:pos[0],y:pos[1],z:pos[2]}});
    if (!['bao', 'cart', 'bonk', 'stool', 'scooter'].includes(kind)) return null;
    const c = this.ctx, t = c.currentTime, call = kind === 'bao';
    const duration = call ? 2.8 : kind === 'scooter' ? 1.8 : .42;
    const src = c.createOscillator(), filter = c.createBiquadFilter(), gain = c.createGain();
    const p = this.panner(...pos, 3, 22);
    src.type = call ? 'sawtooth' : kind === 'scooter' ? 'triangle' : 'sine';
    filter.type = call ? 'bandpass' : 'lowpass'; filter.frequency.value = call ? 780 : 650; filter.Q.value = call ? 2.3 : .7;
    gain.gain.setValueAtTime(0, t);
    if (call) {
      [142, 166, 158, 134, 148].forEach((hz, i) => {
        const at = t + i * .52;
        src.frequency.setValueAtTime(hz, at); src.frequency.linearRampToValueAtTime(hz * .87, at + .4);
        gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.13, at + .06); gain.gain.linearRampToValueAtTime(0, at + .43);
        filter.frequency.setValueAtTime(i % 2 ? 1050 : 680, at);
      });
    } else {
      src.frequency.setValueAtTime(kind === 'bonk' ? 170 : kind === 'scooter' ? 75 : 320, t);
      src.frequency.exponentialRampToValueAtTime(kind === 'scooter' ? 48 : 85, t + duration);
      gain.gain.linearRampToValueAtTime(kind === 'scooter' ? .055 : .09, t + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    }
    src.connect(filter); filter.connect(gain); gain.connect(p); p.connect(this.ambLevel);
    let ended = false;
    const nodes = [src, filter, gain, p]; this.oneShots.add(src);
    src.onended = () => { ended = true; this.oneShots.delete(src); nodes.forEach(n => n.disconnect()); };
    src.start(t); src.stop(t + duration + .02);
    return {
      get ended() { return ended; },
      setPosition(x, y, z) {
        if (ended) return;
        if (p.positionX) { p.positionX.setTargetAtTime(x, c.currentTime, .05); p.positionY.setTargetAtTime(y, c.currentTime, .05); p.positionZ.setTargetAtTime(z, c.currentTime, .05); }
        else p.setPosition(x, y, z);
      },
      stop() { if (!ended) { try { src.stop(); } catch {} } },
    };
  }

  // A motorbike passing somewhere far off: a buzzing two-stroke whine with a Doppler sweep.
  motorbike(x, z, dx, dz) {
    if (this.atmosphere) return null; // V2 uses authoritative street events with stable IDs.
    const c = this.ctx;
    const t = c.currentTime;
    const dur = 5 + Math.random() * 3;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const base = 70 + Math.random() * 30;
    o.frequency.setValueAtTime(base * 1.15, t);
    o.frequency.linearRampToValueAtTime(base * 0.85, t + dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + dur * 0.45);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const p = this.panner(x, 1, z, 6, 120);
    if (p.positionX) {
      p.positionX.linearRampToValueAtTime(x + dx * dur, t + dur);
      p.positionZ.linearRampToValueAtTime(z + dz * dur, t + dur);
    }
    o.connect(lp);
    lp.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    this.trackSource(o, [o, lp, g, p]);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  // Compatibility name for the old Game hook. A sparse recorded exhalation
  // replaces the synthetic pentatonic vowel; it is not a documented folk chant.
  lullaby() {
    if (this.atmosphere) return null;
    this.buffers._ghostBreath = this.organicBuffer(17);
    const handle = this.loop('_ghostBreath', 1.5);
    if (!handle) return null;
    const setVol = handle.setVol;
    handle.setVol = (v) => setVol(Math.max(0, Math.min(1, v)) * 0.23);
    return handle;
  }

  // Pressurised spray: softer and higher than the fire roar, spatial at nozzle.
  waterWhoosh(x,y,z) {
    if (this.atmosphere) return null;
    const c=this.ctx,t=c.currentTime,src=c.createBufferSource();
    src.buffer=this.noiseBuffer(5.4,true);
    const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=700;
    const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=4800;
    const gain=c.createGain();gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.65,t+.35);gain.gain.setValueAtTime(.55,t+4.5);gain.gain.linearRampToValueAtTime(0,t+5.4);
    const p=this.panner(x,y,z,8,200);src.connect(hp);hp.connect(lp);lp.connect(gain);gain.connect(p);p.connect(this.sfx);
    this.trackSource(src,[src,hp,lp,gain,p]);src.start(t);src.stop(t+5.5);
  }

  // Short roaring whoosh for the dragon's fire bursts.
  fireWhoosh(x, y, z) {
    if (this.atmosphere) return null;
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer(2.5, true);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(1400, t + 0.3);
    lp.frequency.linearRampToValueAtTime(500, t + 2.4);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.5, t + 0.15);
    g.gain.linearRampToValueAtTime(0, t + 2.5);
    const p = this.panner(x, y, z, 8, 200);
    src.connect(lp);
    lp.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    this.trackSource(src, [src, lp, g, p]);
    src.start(t);
  }

  setTension(fear, chasing) {
    if (this.atmosphere) return this.atmosphere.update({pursuit:chasing});
    if (!this.chase) return;
    const t = this.ctx.currentTime;
    this.chase.gain.setTargetAtTime(chasing ? 0.48 : 0, t, chasing ? 0.18 : 0.7);
    this.droneGain.gain.setTargetAtTime(0.22 + fear * 0.32, t, 0.8);
  }

  // Synthesized heartbeat; rate rises with fear. Call every frame.
  heartbeat(dt, fear) {
    if (this.atmosphere) return;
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
      this.trackSource(o, [o, g]);
      o.start(c.currentTime + delay);
      o.stop(c.currentTime + delay + 0.25);
    }
  }

  // A soft electric buzz loop at a position (used by uncollected fuses).
  buzzer(x, y, z) {
    if (this.atmosphere) return {set(){},stop(){}};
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
    if (this.atmosphere) return null;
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
    src.onended = () => [src, lp, g, p].forEach(n => n.disconnect());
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
