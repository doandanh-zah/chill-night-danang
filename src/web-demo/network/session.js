import { NETWORK_VERSION } from './protocol.js';

export class NetworkSession {
  constructor({ serviceUrl, gameplay, mapVersion, relayOnly = false, requireRelay = true, onStatus = () => {}, onIce = () => {},
    warmupTimeoutMs = 90000, warmupPollMs = 2000 }) {
    this.base = new URL(serviceUrl, globalThis.location?.origin || 'http://localhost').href.replace(/\/$/, '');
    const u = new URL(this.base);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error('https-network-service-required');
    this.versions = { network: NETWORK_VERSION, gameplay, mapVersion };
    this.relayOnly = relayOnly; this.requireRelay = requireRelay; this.onStatus = onStatus; this.onIce = onIce;
    this.closed = false; this.abort = new AbortController(); this.icePromise = null;
    this.warmupTimeoutMs = Math.min(120000, Math.max(1, warmupTimeoutMs));
    this.warmupPollMs = Math.min(5000, Math.max(1, warmupPollMs));
  }
  async request(path, { method = 'GET', body, keepalive = false, timeoutMs = 10000 } = {}) {
    const headers = { ...(this.member && { Authorization: `Bearer ${this.member.token}` }), ...(body && { 'Content-Type': 'application/json' }) };
    let response;
    try {
      response = await fetch(this.base + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store',
        credentials: 'omit', keepalive, signal: keepalive ? AbortSignal.timeout(5000) : AbortSignal.any([this.abort.signal, AbortSignal.timeout(Math.max(1, Math.ceil(timeoutMs)))]) });
    } catch (error) { throw Object.assign(new Error(this.closed ? 'closed' : 'network-service-unavailable'), { cause: error }); }
    const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || 'network-service-unavailable'), { status: response.status });
    return result;
  }
  async open(code) {
    // Only idempotent GETs may retry while a free host wakes up. Retrying a
    // timed-out create/join POST could allocate orphan rooms or consume seats.
    await this.warmup();
    this.member = await this.request(code ? `/api/rooms/${code}/join` : '/api/rooms', { method: 'POST', body: this.versions });
    if (this.closed) { await this.release(); throw new Error('closed'); }
    if (this.member.network !== NETWORK_VERSION || !this.member.peerId || !this.member.token) { await this.release(); throw new Error('invalid-network-service'); }
    if ((this.requireRelay || this.relayOnly) && !this.member.ice?.relayReady) { await this.release(); throw new Error('relay-not-configured'); }
    this.ice = this.member.ice;
    this.lastHeartbeat = Date.now();
    this.timer = setInterval(() => this.heartbeat(), Math.min(15000, this.member.leaseMs / 3));
    this.unload = () => { this.release(); };
    globalThis.addEventListener?.('pagehide', this.unload);
    return this.member;
  }
  async warmup() {
    const started = Date.now(), until = started + this.warmupTimeoutMs;
    let attempt = 0;
    while (!this.closed && Date.now() < until) {
      this.onStatus({ phase: 'warming-service', code: 'cold-start', attempt: ++attempt,
        elapsedMs: Date.now() - started, timeoutMs: this.warmupTimeoutMs });
      try {
        const state = await this.request('/readyz', { timeoutMs: Math.min(10000, until - Date.now()) });
        if (state.ready === true) {
          if ((this.requireRelay || this.relayOnly) && !state.relayReady) throw new Error('relay-not-configured');
          this.onStatus({ phase: 'service-ready', elapsedMs: Date.now() - started }); return;
        }
      } catch (error) {
        if (this.closed || error.message === 'relay-not-configured' || [400, 401, 403, 404, 429].includes(error.status)) throw error;
      }
      const remaining = until - Date.now();
      if (remaining > 0) await this.pause(Math.min(this.warmupPollMs, remaining));
    }
    throw new Error(this.closed ? 'closed' : 'network-service-startup-timeout');
  }
  pause(ms) {
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new Error('closed'));
      const done = () => { this.abort.signal.removeEventListener('abort', cancelled); resolve(); };
      const timer = setTimeout(done, ms);
      const cancelled = () => { clearTimeout(timer); this.abort.signal.removeEventListener('abort', cancelled); reject(new Error('closed')); };
      this.abort.signal.addEventListener('abort', cancelled, { once: true });
    });
  }
  async heartbeat() {
    if (this.closed || this.beating) return;
    this.beating = true;
    try {
      await this.request('/api/session/heartbeat', { method: 'POST' });
      this.lastHeartbeat = Date.now();
      await this.refreshIce();
    } catch (error) {
      if (!this.closed) this.onStatus({ phase: error.status === 401 ? 'expired' : 'service-interrupted', code: error.message });
    } finally { this.beating = false; }
  }
  async refreshIce(force = false) {
    if (this.closed) throw new Error('closed');
    if (!force && this.ice?.expiresAt > Date.now() + 60000) return this.rtcConfig();
    if (!this.icePromise) this.icePromise = this.request('/api/ice').then((ice) => {
      if ((this.requireRelay || this.relayOnly) && !ice.relayReady) throw new Error('relay-not-configured');
      this.ice = ice;
      const config = this.rtcConfig(); this.onIce(config); return config;
    }).finally(() => { this.icePromise = null; });
    return this.icePromise;
  }
  rtcConfig() { return { iceServers: this.ice.iceServers, iceTransportPolicy: this.relayOnly ? 'relay' : 'all' }; }
  peerOptions() {
    const url = new URL(this.base);
    return { host: url.hostname, port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)), secure: url.protocol === 'https:',
      path: this.member.signal.path, key: this.member.signal.key, token: this.member.signalToken,
      config: this.rtcConfig(), debug: 0, pingInterval: 5000 };
  }
  checkMember(peerId) { return this.request('/api/session/member-check', { method: 'POST', body: { peerId } }); }
  removeMember(peerId) { return this.request(`/api/session/member/${encodeURIComponent(peerId)}`, { method: 'DELETE' }); }
  setLocked(locked) { return this.request('/api/session/room', { method: 'PATCH', body: { locked } }); }
  async release() {
    if (!this.member) return;
    try { await this.request('/api/session', { method: 'DELETE', keepalive: true }); } catch {}
  }
  close() {
    if (this.closed) return;
    this.closed = true; clearInterval(this.timer);
    globalThis.removeEventListener?.('pagehide', this.unload);
    this.abort.abort(); this.release();
  }
}
