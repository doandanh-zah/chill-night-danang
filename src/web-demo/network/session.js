import { NETWORK_VERSION } from './protocol.js';

export class NetworkSession {
  constructor({ serviceUrl, gameplay, mapVersion, relayOnly = false, requireRelay = true, onStatus = () => {}, onIce = () => {} }) {
    this.base = new URL(serviceUrl, globalThis.location?.origin || 'http://localhost').href.replace(/\/$/, '');
    const u = new URL(this.base);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error('https-network-service-required');
    this.versions = { network: NETWORK_VERSION, gameplay, mapVersion };
    this.relayOnly = relayOnly; this.requireRelay = requireRelay; this.onStatus = onStatus; this.onIce = onIce;
    this.closed = false; this.abort = new AbortController(); this.icePromise = null;
  }
  async request(path, { method = 'GET', body, keepalive = false } = {}) {
    const headers = { ...(this.member && { Authorization: `Bearer ${this.member.token}` }), ...(body && { 'Content-Type': 'application/json' }) };
    let response;
    try {
      response = await fetch(this.base + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store',
        credentials: 'omit', keepalive, signal: keepalive ? AbortSignal.timeout(5000) : AbortSignal.any([this.abort.signal, AbortSignal.timeout(10000)]) });
    } catch (error) { throw Object.assign(new Error(this.closed ? 'closed' : 'network-service-unavailable'), { cause: error }); }
    const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || 'network-service-unavailable'), { status: response.status });
    return result;
  }
  async open(code) {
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
