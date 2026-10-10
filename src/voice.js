import { MAX_PLAYERS, VOICE } from './config.js';

// Party voice chat over PeerJS media calls (full mesh). Everyone hears everyone
// at a normal, constant level, alive or dead. Remote streams play straight from
// an <audio> element: no distance attenuation, HRTF panning, occlusion filter or
// the game's master compressor, which made voices crackle and pump in playtests.
export class Voice {
  constructor(audio, peer, myId) {
    this.audio = audio;
    this.peer = peer;
    this.myId = myId;
    this.stream = null;
    this.muted = false;
    this.foreground = true;
    this.volume = 1;
    this.remotes = new Map(); // id -> {call, el}
    this.level = 0;
    this.analyser = null;
    this.buf = null;
    this.ids = new Set();
    this.closed = false;
    this.silence = null;
    this.retryTimer = null;
    this.onCall = (call) => {
      if (this.closed || call.peer === this.myId || this.remotes.has(call.peer) || this.remotes.size >= MAX_PLAYERS - 1) {
        call.close();
        return;
      }
      // Register before answering: a fast stream event must not be missed.
      this.attach(call);
      call.answer(this.stream || this.silentStream());
    };
    this.peer?.on('call', this.onCall);
    // Autoplay can refuse an element created outside a gesture; retry on the next one.
    this.unblock = () => {
      for (const r of this.remotes.values()) if (r.el?.paused) r.el.play().catch(() => {});
    };
    addEventListener('pointerdown', this.unblock, true);
    addEventListener('keydown', this.unblock, true);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    for (const r of this.remotes.values()) if (r.el) r.el.volume = this.volume;
  }

  async enableMic() {
    if (this.closed) return false;
    if (this.stream) return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (this.closed) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
        return false;
      }
      this.setMuted(this.muted);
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
    if (!this.peer || this.closed) return;
    this.ids = new Set(ids.filter((id) => id !== this.myId).slice(0, MAX_PLAYERS - 1));
    for (const id of this.remotes.keys()) if (!this.ids.has(id)) this.drop(id);
    this.dial();
  }

  dial() {
    if (this.closed) return;
    for (const id of this.ids) {
      if (this.remotes.has(id) || !(this.myId < id)) continue;
      const call = this.peer.call(id, this.stream || this.silentStream());
      if (call) this.attach(call);
    }
  }

  silentStream() {
    // Reuse one silent track for all seven calls; release it on leaving the room.
    if (!this.silence) this.silence = this.audio.ctx.createMediaStreamDestination();
    return this.silence.stream;
  }

  async limitBitrate(call) {
    for (const sender of call.peerConnection?.getSenders?.() || []) {
      if (sender.track?.kind !== 'audio') continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings?.length) continue;
        for (const encoding of params.encodings) encoding.maxBitrate = VOICE.bitrate;
        await sender.setParameters(params);
      } catch {
        // Some browsers ignore/reject audio caps; diagnostics measures actual RTP.
      }
    }
  }

  // On-demand diagnostics, never polled by the render loop. Bytes are RTP
  // payload counters, excluding ICE/DTLS/SRTP/UDP overhead and game data.
  async diagnostics() {
    return Promise.all([...this.remotes].map(async ([id, r]) => {
      const pc = r.call.peerConnection;
      const stats = pc ? await pc.getStats() : new Map();
      let sent = 0, received = 0, packetsLost = 0, sentAt = 0, receivedAt = 0;
      const codecs = new Set();
      for (const stat of stats.values()) {
        if (stat.type === 'outbound-rtp' && stat.kind === 'audio') {
          sent += stat.bytesSent || 0;
          sentAt = stat.timestamp;
        }
        if (stat.type === 'inbound-rtp' && stat.kind === 'audio') {
          received += stat.bytesReceived || 0;
          receivedAt = stat.timestamp;
          packetsLost += stat.packetsLost || 0;
        }
        if (stat.type === 'codec' && stat.mimeType?.startsWith('audio/')) codecs.add(stat.mimeType);
      }
      return { id, state: pc?.connectionState, stream: !!r.el, sent, received, sentAt, receivedAt, packetsLost, codecs: [...codecs],
        maxBitrates: (pc?.getSenders() || []).flatMap((s) => (s.getParameters().encodings || []).map((e) => e.maxBitrate)) };
    }));
  }

  attach(call) {
    const id = call.peer;
    const entry = { call };
    this.remotes.set(id, entry);
    // Peer-unavailable can be emitted on Peer rather than MediaConnection.
    // Bound pending calls too, so a vanished ID cannot occupy a slot forever.
    entry.pending = setTimeout(() => ended(), 15000);
    call.on('stream', (stream) => {
      const prev = this.remotes.get(id);
      if (this.closed || prev !== entry || prev.el) return;
      clearTimeout(entry.pending);
      this.limitBitrate(call);
      const el = new Audio();
      el.autoplay = true;
      el.playsInline = true;
      el.srcObject = stream;
      el.volume = this.volume;
      el.play().catch(() => {});
      entry.el = el;
    });
    const ended = () => {
      if (this.remotes.get(id) !== entry) return;
      clearTimeout(entry.pending);
      this.drop(id, false);
      if (!this.closed && this.ids.has(id) && !this.retryTimer) {
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.dial();
        }, VOICE.retryMs);
      }
    };
    call.on('close', ended);
    call.on('error', ended);
  }

  drop(id, forget = true) {
    if (forget) this.ids.delete(id);
    const r = this.remotes.get(id);
    if (!r) return;
    clearTimeout(r.pending);
    this.remotes.delete(id); // before close(), which can synchronously emit close
    try {
      if (r.el) {
        r.el.pause();
        r.el.srcObject = null;
      }
      r.call?.close();
    } catch {}
  }

  setMuted(m) {
    this.muted = m;
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = !m && this.foreground;
  }

  setForeground(active) {
    this.foreground = active;
    this.setMuted(this.muted);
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
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.peer?.off('call', this.onCall);
    removeEventListener('pointerdown', this.unblock, true);
    removeEventListener('keydown', this.unblock, true);
    this.ids.clear();
    for (const id of [...this.remotes.keys()]) this.drop(id);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.silence?.stream.getTracks().forEach((t) => t.stop());
    this.silence?.disconnect();
    this.silence = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.buf = null;
  }
}
