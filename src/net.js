import Peer from 'peerjs';
import { MAX_PLAYERS, GAMEPLAY_VERSION } from './config.js';
import { MAP_VERSION } from './geography.js';
import { NetworkSession } from './web-demo/network/session.js';
import { NETWORK_VERSION, ROOM_LIMIT, CODE_PATTERN, ALPHABET, validMessage, messageBudget, connectionStats } from './web-demo/network/protocol.js';

const STAMPED = new Set(['lobby', 'start']);
const PREFIX = 'noclip-lvl0-';
const env = import.meta.env || {};
const TRACE_CODES = new Set(['closed','admission-timeout','host-disconnected','version-mismatch','resume-expired','started','full','unauthorized','signaling-timeout','network-service-unavailable','session-expired','relay-not-configured','peer-unavailable','network','socket-error','webrtc','server-error']);
const TRACE_TYPES = new Set(['hello','lobby','start','ready','go','reject','lobbyback','mq_action','mq_snapshot','mq_result','mq_pose','mq_motion','_ping','_pong','_bye','_ice','st','snap','req','ev','fixture','echo']);
const traceError = e => TRACE_CODES.has(e?.message) ? e.message : TRACE_CODES.has(e?.type) ? e.type : 'transport-error';
export function makeCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => ALPHABET[x % ALPHABET.length]).join('');
}
export function openPeer(id, options, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('closed'));
    const peer = id ? new Peer(id, options) : new Peer(options);
    const cleanup = () => { clearTimeout(timer); peer.off('error', failed); signal?.removeEventListener('abort', aborted); };
    const failed = (error) => { cleanup(); peer.destroy(); reject(error); };
    const aborted = () => failed(new Error('closed'));
    const timer = setTimeout(() => failed(new Error('signaling-timeout')), 15000);
    signal?.addEventListener('abort', aborted, { once: true });
    peer.once('error', failed);
    peer.once('open', () => { cleanup(); resolve(peer); });
  });
}

// Data remains host-authoritative star; voice reuses this Peer and its ICE config.
export class Net {
  constructor(options = {}) {
    this.options = options;
    this.mapVersion = options.mapVersion || MAP_VERSION;
    this.gameplayVersion = options.gameplayVersion || GAMEPLAY_VERSION;
    this.peer = null; this.isHost = false; this.conns = new Map(); this.hostConn = null;
    this.handlers = {}; this.id = null; this.code = null; this.solo = false; this.closed = false;
    this.transportTrace = []; this.traceAt = new Map(); this.linkSerial = 0; this.lastTransportFailure = null;
    this._locked = false; this.phase = 'idle'; this.abort = new AbortController();
    this.links = new Map(); this.admissions = new Map(); this.timers = new Set(); this.counters = { received: 0, sent: 0, rejected: 0, backpressure: 0, stateThrottled: 0 };
  }
  // Local, bounded, sanitized diagnostics only. Never send trace packets or
  // retain SDP, candidates, credentials, room codes, peer IDs or raw errors.
  traceTransport(reason, link, extra = {}, failure = false) {
    const now = Date.now(), key = reason + ':' + (link?.serial || 0);
    if (now - (this.traceAt.get(key) || 0) < 1000) return;
    this.traceAt.set(key, now); if (this.traceAt.size > 128) this.traceAt.delete(this.traceAt.keys().next().value);
    const pc = link?.conn?.peerConnection;
    const event = Object.freeze({ at: now, reason, role: this.isHost ? 'host' : 'guest', link: link?.serial ?? null,
      admitted: link?.admitted === true, failure, connection: pc?.connectionState || 'unknown', ice: pc?.iceConnectionState || 'unknown', ...extra });
    this.transportTrace.push(event); if (this.transportTrace.length > 64) this.transportTrace.shift();
    if (failure) this.lastTransportFailure = event;
    this.emit('transport', event);
  }
  failureSummary(fallback) {
    return { reason: this.lastTransportFailure?.reason || fallback, priorFailure: this.transportTrace.slice().reverse().find(e => ['structural-packet-rejected','packet-rate-limit','stale-link-timeout','session-expired','data-channel-error','data-backpressure'].includes(e.reason))?.reason || null, counters: { ...this.counters }, trace: this.transportTrace.slice(-16) };
  }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return () => { this.handlers[type] = (this.handlers[type] || []).filter((f) => f !== fn); }; }
  emit(type, ...args) { if (!this.closed) for (const fn of this.handlers[type] || []) fn(...args); }
  status(state) { if (this.closed) return; this.phase = state.phase; this.emit('status', state); }
  later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) fn(); }, ms); this.timers.add(t); return t; }
  static solo(options = {}) { const n = new Net(options); n.solo = true; n.isHost = true; n.id = 'solo'; return n; }
  get locked() { return this._locked; }
  set locked(value) {
    this._locked = !!value;
    // Serialize lock/unlock writes so replay cannot finish with a stale server lock.
    if (this.session && this.isHost) this.lockWrite = (this.lockWrite || Promise.resolve()).catch(() => {}).then(() => this.session.setLocked(!!value))
      .catch((error) => this.status({ phase: 'service-interrupted', code: error.message }));
  }
  async setup(code) {
    this.status({ phase: 'connecting-service' });
    const direct = this.options.mode === 'direct' || env.VITE_NETWORK_MODE === 'direct';
    if (direct) {
      this.status({ phase: 'development-direct', code: 'no-relay-guarantee' });
      return { peerId: code ? null : PREFIX + makeCode(), options: { debug: 0,
        config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }], iceTransportPolicy: 'all' } } };
    }
    this.session = new NetworkSession({ serviceUrl: this.options.serviceUrl || env.VITE_NETWORK_URL || location.origin,
      gameplay: this.gameplayVersion, mapVersion: this.mapVersion, relayOnly: this.options.relayOnly ?? env.VITE_FORCE_RELAY === 'true',
      requireRelay: this.options.requireRelay !== false, onIce: (config) => this.rotateIce(config), onStatus: (state) => {
        this.status(state);
        if (state.phase === 'expired') { this.traceTransport('session-expired', null, {}, true); this.emit('hostlost', this.failureSummary('session-expired')); this.close(); }
      } });
    const member = await this.session.open(code);
    this.code = member.code;
    return { peerId: member.peerId, options: this.session.peerOptions() };
  }
  async initialize(code) {
    try {
      const setup = await this.setup(code);
      this.status({ phase: 'connecting-signaling' });
      this.peer = await openPeer(setup.peerId, setup.options, this.abort.signal);
      if (this.closed) { this.peer.destroy(); throw new Error('closed'); }
      this.id = this.peer.id;
      this.peer.refreshIce = () => this.refreshIce();
      this.watchPeer();
    } catch (error) { this.session?.close(); throw error; }
  }
  async host() {
    this.isHost = true;
    await this.initialize();
    this.code ||= this.id.slice(PREFIX.length);
    this.peer.on('connection', (conn) => this.accept(conn));
    this.status({ phase: 'hosting', code: this.code });
    return this.code;
  }
  reject(conn, reason) {
    this.traceTransport('admission-rejected', this.links.get(conn), { code: TRACE_CODES.has(reason) ? reason : 'admission-refused' }, true);
    this.counters.rejected++;
    const send = () => { this.rawSend(conn, { t: 'reject', reason }); this.later(() => conn.close(), 200); };
    if (conn.open) send(); else conn.once('open', send);
    // Also close rejected handshakes which never open.
    this.later(() => conn.close(), 15000);
  }
  accept(conn) {
    if (this.closed) return conn.close();
    const resumed = conn.metadata?.resume === true && this.admissions.has(conn.peer);
    if (conn.metadata?.resume && !resumed) return this.reject(conn, 'resume-expired');
    if (!resumed && this.conns.has(conn.peer)) return this.reject(conn, 'duplicate');
    const occupied = new Set([...this.conns.keys(), ...this.admissions.keys()]).size;
    if (!resumed && (this.locked || occupied >= Math.min(MAX_PLAYERS, ROOM_LIMIT) - 1)) return this.reject(conn, this.locked ? 'started' : 'full');
    if (!resumed) this.conns.set(conn.peer, conn); // Reserve before async membership/hello checks.
    const link = this.link(conn, true);
    const helloTimeout = this.later(() => conn.close(), 15000);
    let pending = false;
    conn.on('data', async (msg) => {
      if (!this.incoming(link, msg)) return;
      if (this.control(link, msg)) return;
      if (!link.admitted) {
        if (pending || msg.t !== 'hello') return;
        pending = true;
        if (!resumed && this.locked) return this.reject(conn, 'started');
        if (msg.network !== NETWORK_VERSION || msg.gameplay !== this.gameplayVersion || msg.mapVersion !== this.mapVersion) return this.reject(conn, 'version-mismatch');
        try { if (this.session && (await this.session.checkMember(conn.peer))?.allowed !== true) return this.reject(conn, 'unauthorized'); }
        catch (error) {
          // Unverified membership always denies this link. Distinguish transport/
          // transient service failures from a definitive authorization refusal;
          // the guest's existing bounded recovery may then try a fresh check.
          const transient = error?.status == null || [408, 429].includes(error.status) || error.status >= 500;
          return this.reject(conn, transient ? 'network-service-unavailable' : 'unauthorized');
        }
        if (this.closed || (!resumed && this.conns.get(conn.peer) !== conn) || !conn.open) return;
        if (!resumed && this.locked) return this.reject(conn, 'started');
        const previous = this.conns.get(conn.peer);
        this.conns.set(conn.peer, conn);
        this.admissions.set(conn.peer, true);
        clearTimeout(helloTimeout); this.timers.delete(helloTimeout);
        link.admitted = true;
        this.traceTransport('data-admitted', link, { resumed });
        this.rawSend(conn, { t: '_admit', network: NETWORK_VERSION, gameplay: this.gameplayVersion, mapVersion: this.mapVersion, resumed });
        if (resumed) { if (previous !== conn) previous?.close(); this.emit('reconnected', conn.peer); }
        else this.emit('message', msg, conn.peer);
        return;
      }
      if (msg.t !== 'hello' && !msg.t.startsWith('_')) this.emit('message', msg, conn.peer);
    });
  }
  async join(code, hello = {}) {
    code = String(code).trim().toUpperCase();
    if (!CODE_PATTERN.test(code)) throw new Error('invalid-code');
    this.isHost = false; this.code = code; this.hello = hello;
    try { await this.initialize(code); await this.connectHost(); }
    catch (error) { this.close(); throw error; }
  }
  connectHost(resume = false, timeoutMs = 18000) {
    return new Promise((resolve, reject) => {
      if (this.closed || !this.peer || this.peer.destroyed) return reject(new Error('closed'));
      const conn = this.peer.connect(this.session?.member.hostId || PREFIX + this.code, {
        reliable: true, serialization: 'json', metadata: { network: NETWORK_VERSION, resume } });
      if (!resume) this.hostConn = conn;
      const link = this.link(conn, false), queued = [];
      let settled = false, delivering = false;
      const finish = (error) => {
        if (settled) return;
        settled = true; clearTimeout(timeout); this.timers.delete(timeout);
        this.abort.signal.removeEventListener('abort', cancelled); this.peer.off('error', failed);
        if (error) { conn.close(); reject(error); return; }
        resolve();
        // Existing main resets roster just after await join; defer first lobby.
        this.later(() => { delivering = true; for (const msg of queued) this.emit('message', msg, conn.peer); }, 0);
      };
      const cancelled = () => finish(new Error('closed'));
      // Unrelated media peer errors must not abort an otherwise healthy data join.
      const failed = (error) => { if (error.type !== 'peer-unavailable' || !error.message || error.message.includes(this.session?.member.hostId || PREFIX + this.code)) finish(error); };
      const timeout = this.later(() => finish(new Error('admission-timeout')), timeoutMs);
      this.abort.signal.addEventListener('abort', cancelled, { once: true }); this.peer.on('error', failed);
      conn.on('open', () => this.rawSend(conn, { ...this.hello, t: 'hello', network: NETWORK_VERSION, gameplay: this.gameplayVersion, mapVersion: this.mapVersion }));
      conn.on('data', (msg) => {
        if (!this.incoming(link, msg)) return;
        if (msg.t === 'reject' && !link.admitted) return finish(Object.assign(new Error(msg.reason), { reason: msg.reason }));
        if (msg.t === '_admit' && !link.admitted) {
          if (msg.network !== NETWORK_VERSION || msg.gameplay !== this.gameplayVersion || msg.mapVersion !== this.mapVersion) return finish(new Error('version-mismatch'));
          const previous = this.hostConn; this.hostConn = conn; link.admitted = true; this.traceTransport('data-admitted', link, { resumed: resume });
          if (previous !== conn) previous?.close();
          this.status({ phase: 'joined', code: this.code, resumed: resume }); finish(); return;
        }
        if (!link.admitted || this.control(link, msg)) return;
        if (STAMPED.has(msg.t) && (msg.gameplay !== this.gameplayVersion || msg.network !== NETWORK_VERSION || msg.mapVersion !== this.mapVersion)) msg = { t: 'reject', reason: 'version-mismatch' };
        if (!msg.t.startsWith('_')) { if (delivering) this.emit('message', msg, conn.peer); else queued.push(msg); }
      });
      conn.on('close', () => finish(new Error('host-disconnected'))); conn.on('error', failed);
    });
  }
  async recoverHost() {
    if (this.closed || this.recovering || this.isHost) return;
    this.recovering = true; const until = Date.now() + 10000;
    this.traceTransport('data-recovery-started', this.links.get(this.hostConn));
    this.status({ phase: 'reconnecting-data' });
    try {
      for (let attempt = 0; attempt < 3 && Date.now() < until && !this.closed; attempt++) {
        try {
          await this.refreshIce();
          await this.connectHost(true, Math.min(4000, Math.max(250, until - Date.now())));
          return;
        } catch (error) { this.traceTransport('resume-attempt-failed', null, { code: traceError(error), attempt: attempt + 1 }, true); if (!this.closed) await new Promise((r) => setTimeout(r, 300)); }
      }
      if (!this.closed && !this.hostConn?.open) { this.traceTransport('host-recovery-exhausted', null, {}, true); this.emit('hostlost', this.failureSummary('host-recovery-exhausted')); this.close(); }
    } finally { this.recovering = false; }
  }
  rotateIce(config) {
    if (this.closed || !this.peer) return;
    this.peer.options.config = config;
    this.peer.emit('network-ice-refreshed');
    if (this.isHost) for (const link of this.links.values()) if (link.admitted) this.rawSend(link.conn, { t: '_ice' });
    // PeerJS has no public SDP renegotiation API. Rebuild data make-before-break
    // while the old TURN lease still works; preserve peer/player identity.
    if (!this.isHost && this.hostConn?.open) this.recoverHost();
  }
  link(conn, hostSide) {
    const link = { conn, serial: ++this.linkSerial, admitted: false, seen: Date.now(), budget: messageBudget(), stateBudget: messageBudget() };
    this.links.set(conn, link);
    conn.on('close', () => {
      if (!this.closed) this.traceTransport('data-channel-closed', link, { remoteBye: link.left === true, kicked: link.kicked === true });
      this.links.delete(conn);
      if (this.closed) return;
      if (hostSide && this.conns.get(conn.peer) === conn) {
        this.conns.delete(conn.peer);
        if (link.admitted) {
          if (link.kicked || link.left) { this.admissions.delete(conn.peer); this.session?.removeMember(conn.peer).catch(() => {}); this.emit('leave', conn.peer); }
          else this.later(() => {
            if (!this.conns.has(conn.peer) && this.admissions.delete(conn.peer)) {
              this.session?.removeMember(conn.peer).catch(() => {}); this.emit('leave', conn.peer);
            }
          }, 12000);
        }
      }
      if (!hostSide && link.admitted && this.hostConn === conn) this.recoverHost();
    });
    conn.on('error', error => { this.traceTransport('data-channel-error', link, { code: traceError(error) }, true); conn.close(); });
    return link;
  }
  incoming(link, msg) {
    if (this.closed) return false;
    if (!validMessage(msg)) { this.traceTransport('structural-packet-rejected', link, { messageType: TRACE_TYPES.has(msg?.t) ? msg.t : 'invalid' }, true); this.counters.rejected++; link.conn.close(); return false; }
    // Reliable host state can arrive in a burst after a renderer stall. Keep
    // control/ACK/final-state capacity separate, and skip excess replaceable
    // state instead of tearing down an otherwise healthy admitted connection.
    // Guest ingress and all malformed packets retain the strict close policy.
    const hostState = !this.isHost && link.admitted &&
      (msg.t === 'mq_motion' || (msg.t === 'mq_snapshot' && !['won','lost'].includes(msg.phase)));
    if (hostState ? !link.stateBudget() : !link.budget()) {
      if (hostState) { this.counters.stateThrottled++; this.traceTransport('host-state-burst-throttled', link, { messageType: msg.t }); return false; }
      this.traceTransport('packet-rate-limit', link, {}, true); this.counters.rejected++; link.conn.close(); return false;
    }
    link.seen = Date.now(); this.counters.received++;
    return true;
  }
  control(link, msg) {
    if (msg.t === '_ping') { if (link.admitted) this.rawSend(link.conn, { t: '_pong' }); return true; }
    if (msg.t === '_bye') { this.traceTransport('remote-bye', link); link.left = true; link.conn.close(); return true; }
    if (msg.t === '_ice') {
      if (link.admitted && !this.isHost) this.refreshIce(true).then(() => this.recoverHost()).catch(() => this.status({ phase: 'service-interrupted', code: 'ice-refresh-failed' }));
      return true;
    }
    return msg.t === '_pong';
  }
  watchPeer() {
    let attempts = 0;
    const reconnect = () => {
      if (this.closed || this.peer.destroyed || !this.peer.disconnected) return;
      if (++attempts > 6) return this.status({ phase: 'signaling-unavailable', code: 'retry-room' });
      this.status({ phase: 'reconnecting-signaling', attempt: attempts });
      this.later(() => {
        if (this.closed || !this.peer.disconnected) return;
        try { this.peer.reconnect(); } catch {}
        this.later(reconnect, 5000);
      }, Math.min(8000, 500 * 2 ** (attempts - 1)));
    };
    this.peer.on('disconnected', () => { this.traceTransport('signaling-disconnected'); reconnect(); });
    this.peer.on('open', () => { attempts = 0; this.status({ phase: this.isHost ? 'hosting' : 'joined', code: this.code }); });
    this.peer.on('error', (error) => { this.traceTransport('peer-error', null, { code: traceError(error) }, true); this.status({ phase: 'peer-error', code: error.type || 'peer-error' }); });
    this.pulse = setInterval(() => {
      for (const link of this.links.values()) {
        if (!link.admitted) continue;
        if (Date.now() - link.seen > (this.options.staleMs || 90000)) { this.traceTransport('stale-link-timeout', link, { unseenMs: Date.now() - link.seen }, true); link.conn.close(); }
        else this.rawSend(link.conn, { t: '_ping' });
      }
    }, 5000);
  }
  async refreshIce(force = false) {
    if (!this.session) return this.peer?.options.config;
    const config = await this.session.refreshIce(force);
    if (this.peer && !this.closed) this.peer.options.config = config;
    return config;
  }
  rawSend(conn, msg) {
    if (this.closed || !conn?.open) return false;
    if ((conn.dataChannel?.bufferedAmount || 0) > 256 * 1024) { this.counters.backpressure++; this.traceTransport('data-backpressure', this.links.get(conn), { bufferedBytes: conn.dataChannel.bufferedAmount }, true); return false; }
    try { conn.send(msg); this.counters.sent++; return true; } catch { return false; }
  }
  send(msg) { if (validMessage(msg)) return this.rawSend(this.hostConn, msg); return false; }
  broadcast(msg) {
    if (STAMPED.has(msg.t)) msg = { ...msg, network: NETWORK_VERSION, gameplay: this.gameplayVersion, mapVersion: this.mapVersion };
    if (!validMessage(msg)) return;
    for (const c of this.conns.values()) if (this.links.get(c)?.admitted) this.rawSend(c, msg);
  }
  sendTo(id, msg) {
    // Reconnect replays start to one admitted peer. Match broadcast's canonical
    // envelope so the receiver does not turn a valid resume into version-mismatch.
    if (STAMPED.has(msg?.t)) msg = { ...msg, network: NETWORK_VERSION, gameplay: this.gameplayVersion, mapVersion: this.mapVersion };
    if (validMessage(msg)) return this.rawSend(this.conns.get(id), msg); return false;
  }
  kick(id) { const conn = this.conns.get(id); if (conn) { this.links.get(conn).kicked = true; conn.close(); } this.admissions.delete(id); }
  async diagnostics() {
    return { phase: this.phase, host: this.isHost, mode: this.session ? 'managed' : this.solo ? 'solo' : 'development-direct',
      relayReady: !!this.session?.ice?.relayReady, relayOnly: !!this.session?.relayOnly, peers: this.conns.size,
      counters: { ...this.counters }, transportTrace: this.transportTrace.slice(), lastTransportFailure: this.lastTransportFailure, links: await Promise.all([...this.links.values()].map(async (l) => ({
        id: l.conn.peer, admitted: l.admitted, ageMs: Date.now() - l.seen, ...await connectionStats(l.conn.peerConnection) }))) };
  }
  close() {
    if (this.closed) return;
    this.traceTransport('local-close');
    if (this.hostConn?.open) this.rawSend(this.hostConn, { t: '_bye' });
    this.closed = true; this.abort.abort(); clearInterval(this.pulse);
    for (const t of this.timers) clearTimeout(t); this.timers.clear();
    this.session?.close();
    for (const c of this.conns.values()) try { c.close(); } catch {}
    try { this.hostConn?.close(); this.peer?.destroy(); } catch {}
    this.conns.clear(); this.links.clear(); this.admissions.clear(); this.handlers = {}; this.phase = 'closed';
  }
}
