// Proximity voice chat over PeerJS media calls (full mesh). Each remote stream is
// routed through a HRTF panner placed at that player's head, plus an occlusion
// low-pass when a wall is in the way.
export class Voice {
  constructor(audio, peer, myId) {
    this.audio = audio;
    this.peer = peer;
    this.myId = myId;
    this.stream = null;
    this.muted = false;
    this.remotes = new Map(); // id -> {call, el, src, panner, lp, gain}
    this.level = 0;
    this.analyser = null;
    this.buf = null;
    this.peer?.on('call', (call) => {
      call.answer(this.stream || this.silentStream());
      this.attach(call);
    });
  }

  async enableMic() {
    if (this.stream) return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const ctx = this.audio.ctx;
      const src = ctx.createMediaStreamSource(this.stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.buf = new Float32Array(this.analyser.fftSize);
      src.connect(this.analyser);
      // Calls placed before the mic was enabled carry a silent track: swap in the real one.
      const track = this.stream.getAudioTracks()[0];
      for (const r of this.remotes.values()) {
        for (const sender of r.call?.peerConnection?.getSenders?.() || []) if (sender.track?.kind === 'audio' || !sender.track) sender.replaceTrack(track).catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('mic unavailable', e);
      return false;
    }
  }

  // Calls every peer with a larger ID than ours, so each pair connects exactly once.
  connectAll(ids) {
    if (!this.peer) return;
    for (const id of ids) {
      if (id === this.myId || this.remotes.has(id) || !(this.myId < id)) continue;
      const call = this.peer.call(id, this.stream || this.silentStream());
      if (call) this.attach(call);
    }
  }

  silentStream() {
    // PeerJS needs a stream to place a call; a silent track keeps listen-only peers in the mesh.
    const ctx = this.audio.ctx;
    const dst = ctx.createMediaStreamDestination();
    return dst.stream;
  }

  attach(call) {
    const id = call.peer;
    call.on('stream', (stream) => {
      const prev = this.remotes.get(id);
      if (prev?.src) return;
      const ctx = this.audio.ctx;
      // Chrome only feeds WebRTC audio into Web Audio when an element is also playing it.
      const el = new Audio();
      el.srcObject = stream;
      el.muted = true;
      el.play().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 20000;
      const gain = ctx.createGain();
      const panner = this.audio.panner(0, 0, 0, 1.5, 30);
      panner.distanceModel = 'linear';
      panner.rolloffFactor = 1;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      panner.connect(this.audio.voice);
      this.remotes.set(id, { call, el, src, panner, lp, gain, flat: true });
      this.setFlat(id, true);
    });
    call.on('close', () => this.drop(id));
    call.on('error', () => this.drop(id));
    this.remotes.set(id, { call });
  }

  drop(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    try {
      r.src?.disconnect();
      r.panner?.disconnect();
      r.el && (r.el.srcObject = null);
      r.call?.close();
    } catch {}
    this.remotes.delete(id);
  }

  setMuted(m) {
    this.muted = m;
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = !m;
  }

  // Lobby / end screens: everyone at full volume, not spatialized.
  setFlat(id, flat) {
    const r = this.remotes.get(id);
    if (!r?.panner) return;
    r.flat = flat;
    r.panner.maxDistance = flat ? 10000 : 30;
    if (flat) this.position(id, null);
  }

  position(id, pos, listener, gainValue = 1, occluded = false) {
    const r = this.remotes.get(id);
    if (!r?.panner) return;
    const p = r.panner;
    const at = pos || listener || { x: 0, y: 0, z: 0 };
    const t = this.audio.ctx.currentTime;
    if (p.positionX) {
      p.positionX.setTargetAtTime(at.x, t, 0.05);
      p.positionY.setTargetAtTime(at.y, t, 0.05);
      p.positionZ.setTargetAtTime(at.z, t, 0.05);
    } else p.setPosition(at.x, at.y, at.z);
    r.gain.gain.setTargetAtTime(gainValue, t, 0.1);
    r.lp.frequency.setTargetAtTime(occluded ? 900 : 20000, t, 0.1);
  }

  // RMS mic level 0..1 (0 while muted).
  sample() {
    if (!this.analyser || this.muted) return (this.level = 0);
    this.analyser.getFloatTimeDomainData(this.buf);
    let s = 0;
    for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    this.level = Math.min(1, rms * 6);
    return this.level;
  }

  close() {
    for (const id of [...this.remotes.keys()]) this.drop(id);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}
