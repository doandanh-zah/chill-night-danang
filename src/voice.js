import { MAX_PLAYERS, VOICE } from './config.js';
import { NETWORK_VERSION, ROOM_LIMIT, connectionStats } from './web-demo/network/protocol.js';

// Eight-person mesh: seven outgoing tracks each. Direct audio elements avoid
// the game's effects/compressor and continue to work while spectating.
export class Voice {
  constructor(audio, peer, myId) {
    this.audio = audio; this.peer = peer; this.myId = myId;
    this.stream = null; this.muted = false; this.foreground = true; this.deafened = false; this.volume = 1;
    this.remotes = new Map(); this.ids = new Set(); this.closed = false;
    this.level = 0; this.analyser = null; this.buf = null; this.source = null;
    this.silence = null; this.retryTimer = null; this.micPromise = null; this.micGeneration = 0;
    this.micState = 'idle'; this.micError = null; this.inputDeviceId = ''; this.outputDeviceId = '';
    this.onStatus = null; this.retryAt = new Map(); this.attempts = new Map();
    this.callSerial = 0; this.inboundSerial = new Map();
    this.pendingStreams = new Set();
    this.onCall = (call) => {
      if (this.closed || !this.ids.has(call.peer) || call.peer === this.myId || call.peer > this.myId ||
          (!this.remotes.has(call.peer) && this.remotes.size >= Math.min(MAX_PLAYERS, ROOM_LIMIT) - 1) || call.metadata?.network !== NETWORK_VERSION ||
          !Number.isSafeInteger(call.metadata?.serial) || call.metadata.serial <= (this.inboundSerial.get(call.peer) || 0)) return call.close();
      // PeerJS close() does not immediately notify the far side. A newer call
      // from the deterministic caller replaces a half-open old call, avoiding
      // 20-60 seconds of ICE timeout after retry/credential rotation.
      this.inboundSerial.set(call.peer, call.metadata.serial);
      this.drop(call.peer, false);
      this.attach(call);
      try { call.answer(this.stream || this.silentStream()); } catch { this.drop(call.peer, false); }
    };
    this.peer?.on('call', this.onCall);
    this.onIce = () => this.retry();
    this.peer?.on('network-ice-refreshed', this.onIce);
    this.unblock = () => { this.retryPlayback(); };
    globalThis.addEventListener?.('pointerdown', this.unblock, true);
    globalThis.addEventListener?.('keydown', this.unblock, true);
    this.deviceChange = () => this.changed();
    navigator.mediaDevices?.addEventListener?.('devicechange', this.deviceChange);
    this.monitor = setInterval(() => this.checkCalls(), 2000);
    this.monitor.unref?.(); // Node validation harnesses must not be kept alive by browser-only monitoring.
  }
  changed() { if (!this.closed) this.onStatus?.(this.status()); }
  status() {
    return { mic: this.micState, error: this.micError, muted: this.muted, foreground: this.foreground, deafened: this.deafened,
      inputDeviceId: this.inputDeviceId, outputDeviceId: this.outputDeviceId,
      outputSelectionSupported: typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
      playbackBlocked: [...this.remotes.values()].some((r) => r.blocked), peers: this.remotes.size,
      connected: [...this.remotes.values()].filter((r) => r.call.peerConnection?.connectionState === 'connected').length };
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    for (const r of this.remotes.values()) if (r.el) r.el.volume = this.volume;
  }
  setDeafened(value) {
    this.deafened = !!value;
    for (const r of this.remotes.values()) if (r.el) r.el.muted = this.deafened;
    this.changed();
  }
  async devices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => ['audioinput', 'audiooutput'].includes(d.kind)).map((d) => ({
      kind: d.kind, deviceId: d.deviceId, label: d.label || (d.kind === 'audioinput' ? 'Microphone' : 'Speaker') }));
  }
  async enableMic(options = {}) {
    if (this.closed || !this.foreground) return false;
    if (this.micPromise) return this.micPromise;
    if (this.stream && !options.force) return true;
    this.micPromise = this.acquireMic(options.deviceId ?? this.inputDeviceId).finally(() => { this.micPromise = null; });
    return this.micPromise;
  }
  async acquireMic(deviceId) {
    if (this.closed || !this.foreground) return false;
    const generation = ++this.micGeneration;
    if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.micState = 'unavailable'; this.micError = 'secure-context-required'; this.changed(); return false;
    }
    this.micState = 'requesting'; this.micError = null; this.changed();
    let stream, source, analyser;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true,
        noiseSuppression: true, autoGainControl: true, ...(deviceId && { deviceId: { exact: deviceId } }) } });
      this.pendingStreams.add(stream);
      if (this.closed || !this.foreground || generation !== this.micGeneration) {
        stream.getTracks().forEach((t) => t.stop());
        if (!this.closed) { this.micState = this.stream ? 'enabled' : 'idle'; this.changed(); }
        return false;
      }
      const track = stream.getAudioTracks()[0];
      if (!track) throw new Error('no-audio-track');
      track.enabled = !this.muted && this.foreground;
      // Prepare analysis before replacing a working input. Web Audio setup can
      // fail independently of capture (for example a closed AudioContext).
      source = this.audio.ctx.createMediaStreamSource(stream);
      analyser = this.audio.ctx.createAnalyser(); analyser.fftSize = 512;
      source.connect(analyser);
      // Keep the old input alive until all active senders accept the replacement.
      let replacementTimer;
      let results;
      try {
        results = await Promise.race([Promise.allSettled([...this.remotes.values()].flatMap((r) =>
          (r.call.peerConnection?.getSenders?.() || []).filter((s) => s.track?.kind === 'audio').map((s) => s.replaceTrack(track)))),
        new Promise((resolve) => { replacementTimer = setTimeout(() => resolve([{ status: 'rejected' }]), 3000); })]);
      } finally { clearTimeout(replacementTimer); }
      if (this.closed || !this.foreground || generation !== this.micGeneration) {
        stream.getTracks().forEach((t) => t.stop());
        if (!this.closed) { this.micState = this.stream ? 'enabled' : 'idle'; this.changed(); this.retry(); }
        return false;
      }
      track.enabled = !this.muted && this.foreground;
      this.stream?.getTracks().forEach((t) => t.stop());
      this.source?.disconnect(); this.analyser?.disconnect();
      this.stream = stream; this.inputDeviceId = deviceId;
      this.source = source; this.analyser = analyser; source = null; analyser = null;
      this.buf = new Float32Array(this.analyser.fftSize);
      this.micState = 'enabled'; this.micError = results.some((r) => r.status === 'rejected') ? 'track-replacement-retrying' : null;
      if (this.micError) this.retry();
      track.addEventListener('ended', () => {
        if (this.closed || this.stream !== stream) return;
        this.stream = null; this.source?.disconnect(); this.analyser?.disconnect();
        this.source = null; this.analyser = null; this.buf = null;
        this.micState = 'device-lost'; this.micError = 'microphone-disconnected'; this.changed();
        this.retry(); // silent receive-only calls; does not request permission again
      }, { once: true });
      this.changed(); return true;
    } catch (error) {
      stream?.getTracks().forEach((t) => t.stop());
      if (this.closed) return false;
      const errors = { NotAllowedError: 'permission-denied', NotFoundError: 'device-not-found', NotReadableError: 'device-busy',
        OverconstrainedError: 'device-not-found', SecurityError: 'permission-denied', AbortError: 'capture-aborted' };
      this.micError = errors[error.name] || 'microphone-unavailable';
      this.micState = this.stream ? 'enabled' : this.micError === 'permission-denied' ? 'denied' : 'unavailable';
      this.changed(); return false;
    } finally {
      if (stream) this.pendingStreams.delete(stream);
      source?.disconnect(); analyser?.disconnect();
    }
  }
  async setInputDevice(deviceId = '') {
    // Serialize device changes with an outstanding permission request.
    if (this.micPromise) await this.micPromise;
    if (this.closed) return false;
    return this.enableMic({ force: true, deviceId });
  }
  async setOutputDevice(deviceId = '') {
    if (this.closed) return false;
    if (!this.status().outputSelectionSupported) { this.micError = 'output-selection-unsupported'; this.changed(); return false; }
    try {
      await Promise.all([...this.remotes.values()].filter((r) => r.el).map((r) => r.el.setSinkId(deviceId)));
      this.outputDeviceId = deviceId; this.micError = null; this.changed(); return true;
    } catch { this.micError = 'output-selection-failed'; this.changed(); return false; }
  }
  connectAll(ids) {
    if (!this.peer || this.closed) return;
    this.ids = new Set(ids.filter((id) => typeof id === 'string' && id !== this.myId).slice(0, Math.min(MAX_PLAYERS, ROOM_LIMIT) - 1));
    for (const id of this.remotes.keys()) if (!this.ids.has(id)) this.drop(id);
    this.dial();
  }
  async dial() {
    if (this.closed || this.dialing || !this.peer || this.peer.destroyed || this.peer.disconnected) return;
    this.dialing = true;
    try {
      await this.peer.refreshIce?.();
      if (this.closed) return;
      for (const id of this.ids) {
        if (this.remotes.has(id) || !(this.myId < id) || Date.now() < (this.retryAt.get(id) || 0)) continue;
        try {
          const call = this.peer.call(id, this.stream || this.silentStream(), { metadata: { network: NETWORK_VERSION, serial: ++this.callSerial } });
          if (call) this.attach(call); else this.scheduleRetry(id);
        } catch { this.scheduleRetry(id); }
      }
    } catch { this.micError = 'ice-refresh-failed'; this.changed(); }
    finally { this.dialing = false; }
  }
  silentStream() {
    if (!this.silence) this.silence = this.audio.ctx.createMediaStreamDestination();
    return this.silence.stream;
  }
  scheduleRetry(id) {
    const attempts = (this.attempts.get(id) || 0) + 1;
    this.attempts.set(id, attempts);
    this.retryAt.set(id, Date.now() + Math.min(15000, (VOICE.retryMs || 1200) * 2 ** Math.min(4, attempts - 1)) + Math.random() * 400);
  }
  checkCalls() {
    if (this.closed) return;
    for (const [id, r] of this.remotes) {
      const state = r.call.peerConnection?.connectionState;
      if (state === 'connected') { this.attempts.delete(id); this.retryAt.delete(id); r.badSince = null; }
      else {
        r.badSince ||= Date.now();
        if (state === 'failed' || state === 'closed' || Date.now() - r.badSince > 20000) {
          this.drop(id, false); this.scheduleRetry(id);
        }
      }
    }
    this.dial();
  }
  retry() {
    if (this.closed) return;
    for (const id of [...this.remotes.keys()]) this.drop(id, false);
    this.retryAt.clear(); this.attempts.clear(); this.dial();
  }
  async limitBitrate(call) {
    for (const sender of call.peerConnection?.getSenders?.() || []) {
      if (sender.track?.kind !== 'audio') continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings?.length) continue;
        for (const encoding of params.encodings) encoding.maxBitrate = VOICE.bitrate;
        await sender.setParameters(params);
      } catch {} // The actual cap/RTP values remain visible in diagnostics.
    }
  }
  async play(entry) {
    if (this.closed || !entry.el) return;
    try { await entry.el.play(); entry.blocked = false; }
    catch { entry.blocked = true; }
    this.changed();
  }
  async retryPlayback() {
    if (this.closed) return false;
    try { await this.audio.ctx.resume(); } catch {}
    await Promise.all([...this.remotes.values()].filter((r) => r.el?.paused || r.blocked).map((r) => this.play(r)));
    return !this.status().playbackBlocked;
  }
  attach(call) {
    const id = call.peer, entry = { call, badSince: Date.now(), blocked: false };
    this.remotes.set(id, entry);
    call.on('stream', (stream) => {
      if (this.closed || this.remotes.get(id) !== entry || entry.el) return;
      this.limitBitrate(call);
      const el = new Audio(); el.autoplay = true; el.playsInline = true;
      el.srcObject = stream; el.volume = this.volume; el.muted = this.deafened; entry.el = el;
      if (this.outputDeviceId && el.setSinkId) el.setSinkId(this.outputDeviceId).catch(() => { this.micError = 'output-selection-failed'; this.changed(); });
      this.play(entry);
    });
    const ended = () => {
      if (this.remotes.get(id) !== entry) return;
      this.drop(id, false);
      if (!this.closed && this.ids.has(id)) this.scheduleRetry(id);
    };
    call.on('close', ended); call.on('error', ended); this.changed();
  }
  drop(id, forget = true) {
    if (forget) { this.ids.delete(id); this.retryAt.delete(id); this.attempts.delete(id); this.inboundSerial.delete(id); }
    const r = this.remotes.get(id);
    if (!r) return;
    this.remotes.delete(id);
    if (r.el) { r.el.pause(); r.el.srcObject = null; r.el.remove(); }
    try { r.call?.close(); } catch {}
    this.changed();
  }
  setMuted(value) {
    this.muted = !!value;
    this.applyCaptureState();
    this.changed();
  }
  applyCaptureState() {
    for (const stream of [this.stream, ...(this.pendingStreams || [])]) {
      for (const track of stream?.getAudioTracks() || []) track.enabled = !this.muted && this.foreground;
    }
  }
  setForeground(active) {
    if (!active && this.foreground) {
      ++this.micGeneration; // A pending request must not silently activate after app resume.
      for (const stream of this.pendingStreams) stream.getTracks().forEach((t) => t.stop());
    }
    this.foreground = !!active;
    this.applyCaptureState(); this.changed();
  }
  sample() {
    if (!this.analyser || this.muted || !this.foreground || this.micState !== 'enabled') return (this.level = 0);
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf) sum += v * v;
    return (this.level = Math.min(1, Math.sqrt(sum / this.buf.length) * 6));
  }
  async diagnostics() {
    return Promise.all([...this.remotes].map(async ([id, r]) => {
      const pc = r.call.peerConnection;
      let stats; try { stats = pc ? await pc.getStats() : new Map(); } catch { stats = new Map(); }
      const sampledAt = performance.now();
      let sent = 0, received = 0, packetsLost = 0, jitter = 0, sentAt = 0, receivedAt = 0;
      const codecs = new Set();
      for (const s of stats.values()) {
        if (s.type === 'outbound-rtp' && s.kind === 'audio') { sent += s.bytesSent || 0; sentAt = Math.max(sentAt, s.timestamp || 0); }
        if (s.type === 'inbound-rtp' && s.kind === 'audio') { received += s.bytesReceived || 0; receivedAt = Math.max(receivedAt, s.timestamp || 0); packetsLost += s.packetsLost || 0; jitter = Math.max(jitter, s.jitter || 0); }
        if (s.type === 'codec' && s.mimeType?.startsWith('audio/')) codecs.add(s.mimeType);
      }
      return { id, ...await connectionStats(pc), stream: !!r.el, playbackBlocked: !!r.blocked, sent, received, sampledAt, sentAt, receivedAt, packetsLost, jitterMs: jitter * 1000,
        codecs: [...codecs], maxBitrates: (pc?.getSenders() || []).flatMap((s) => (s.getParameters().encodings || []).map((e) => e.maxBitrate)) };
    }));
  }
  close() {
    if (this.closed) return;
    this.closed = true; ++this.micGeneration;
    clearInterval(this.monitor); clearTimeout(this.retryTimer);
    this.peer?.off('call', this.onCall);
    this.peer?.off('network-ice-refreshed', this.onIce);
    globalThis.removeEventListener?.('pointerdown', this.unblock, true); globalThis.removeEventListener?.('keydown', this.unblock, true);
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.deviceChange);
    this.ids.clear(); for (const id of [...this.remotes.keys()]) this.drop(id);
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    for (const pending of this.pendingStreams) pending.getTracks().forEach((t) => t.stop());
    this.pendingStreams.clear();
    this.silence?.stream.getTracks().forEach((t) => t.stop()); this.silence?.disconnect(); this.silence = null;
    this.source?.disconnect(); this.source = null; this.analyser?.disconnect(); this.analyser = null; this.buf = null;
    this.retryAt.clear(); this.attempts.clear(); this.inboundSerial.clear(); this.onStatus = null; this.micState = 'closed';
  }
}
