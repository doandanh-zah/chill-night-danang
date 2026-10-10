import Peer from 'peerjs';
import { MAX_PLAYERS, GAMEPLAY_VERSION } from './config.js';
import { rtcConfig } from './rtc-config.js';

// Lobby/start messages carry the gameplay schema; a peer with another quest or
// vehicle protocol is refused like a map mismatch (main.js shows errMap).
const STAMPED = new Set(['lobby', 'start']);

const PREFIX = 'noclip-lvl0-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

const netError = (type, reason) => Object.assign(new Error(type), { type, reason });

function openPeer(id, config, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(netError('cancelled'));
    const options = { debug: 1, config };
    const peer = id ? new Peer(id, options) : new Peer(options);
    const abort = () => failed(netError('cancelled'));
    const cleanup = () => { clearTimeout(t); signal.removeEventListener('abort', abort); peer.off('error', failed); };
    const failed = (e) => {
      cleanup();
      peer.destroy();
      reject(e);
    };
    const t = setTimeout(() => failed(netError('signalling-timeout')), 15000);
    signal.addEventListener('abort', abort, { once: true });
    peer.once('open', () => {
      cleanup();
      // Setup errors are fatal only BEFORE open. A later peer-unavailable
      // (e.g. voice retry racing a departure) must not destroy the whole room.
      resolve(peer);
    });
    peer.once('error', failed);
  });
}

// Star topology for game data: clients talk only to the host. Voice uses a full
// mesh of media calls (see voice.js), which only needs everyone's peer ID.
export class Net {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.conns = new Map(); // host: peerId -> DataConnection
    this.hostConn = null; // client
    this.handlers = {};
    this.id = null;
    this.code = null;
    this.solo = false;
    this.lastHeard = new Map();
    this.heartbeat = null;
    this.abort = new AbortController();
    this.relay = false;
    this.relayIssue = null;
  }

  on(type, fn) {
    (this.handlers[type] ||= []).push(fn);
  }

  emit(type, ...args) {
    for (const fn of this.handlers[type] || []) fn(...args);
  }

  static solo() {
    const n = new Net();
    n.solo = true;
    n.isHost = true;
    n.id = 'solo';
    return n;
  }

  async host() {
    this.isHost = true;
    const rtc = await rtcConfig(this.abort.signal);
    this.relay = rtc.relay;
    this.relayIssue = rtc.issue;
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = makeCode();
      try {
        this.peer = await openPeer(PREFIX + code, rtc.config, this.abort.signal);
        this.code = code;
        break;
      } catch (e) {
        if (e?.type !== 'unavailable-id' || attempt === 3) throw e;
      }
    }
    this.id = this.peer.id;
    this.peer.on('connection', (conn) => {
      if (this.conns.size >= MAX_PLAYERS - 1 || this.locked) {
        conn.on('open', () => {
          conn.send({ t: 'reject', reason: this.locked ? 'started' : 'full' });
          setTimeout(() => conn.close(), 500);
        });
        return;
      }
      // Reserve immediately, including handshakes: simultaneous joins must not
      // all see the same vacant eighth slot while waiting for WebRTC to open.
      this.conns.set(conn.peer, conn);
      let rejected = false;
      const helloTimer = setTimeout(() => this.kick(conn.peer), 15000);
      conn.on('open', () => {
        this.lastHeard.set(conn.peer, performance.now());
        if (this.locked) {
          rejected = true;
          conn.send({ t: 'reject', reason: 'started' });
          setTimeout(() => conn.close(), 300);
        }
      });
      conn.on('data', (msg) => {
        if (rejected || !msg || typeof msg !== 'object') return;
        this.lastHeard.set(conn.peer, performance.now());
        if (msg.t === 'net-pong') return;
        if (msg?.t === 'hello' && msg.gameplay !== GAMEPLAY_VERSION) {
          rejected = true;
          conn.send({ t: 'reject', reason: 'map' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        if (msg.t === 'hello') clearTimeout(helloTimer);
        this.emit('message', msg, conn.peer);
      });
      conn.on('close', () => {
        clearTimeout(helloTimer);
        if (this.conns.get(conn.peer) === conn) {
          this.conns.delete(conn.peer);
          this.lastHeard.delete(conn.peer);
          this.emit('leave', conn.peer);
        }
      });
      conn.on('error', () => this.kick(conn.peer));
    });
    this.watchPeer();
    return this.code;
  }

  async join(code, hello) {
    this.isHost = false;
    this.emit('progress', 'findingRoom');
    const rtc = await rtcConfig(this.abort.signal);
    this.relay = rtc.relay;
    this.relayIssue = rtc.issue;
    this.peer = await openPeer(null, rtc.config, this.abort.signal);
    this.id = this.peer.id;
    this.code = code;
    await new Promise((resolve, reject) => {
      const conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      this.hostConn = conn;
      this.emit('progress', 'connectingRoom');
      let settled = false, accepted = false;
      const abort = () => finish(netError('cancelled'));
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        this.abort.signal.removeEventListener('abort', abort);
        this.peer.off('error', failed);
        if (error) { conn.close(); reject(error); }
        else { accepted = true; resolve(); }
      };
      const failed = (e) => finish(e);
      const t = setTimeout(() => finish(netError('connection-timeout')), 30000);
      this.abort.signal.addEventListener('abort', abort, { once: true });
      this.peer.once('error', failed);
      conn.on('open', () => {
        this.emit('progress', 'waitingRoom');
        conn.send({ ...hello, gameplay: GAMEPLAY_VERSION });
      });
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object' || (settled && !accepted)) return;
        if (msg?.t === 'net-ping') {
          if (conn.open) conn.send({ t: 'net-pong' });
          return;
        }
        if (STAMPED.has(msg?.t) && msg.gameplay !== GAMEPLAY_VERSION) msg = { t: 'reject', reason: 'map' };
        if (!accepted) {
          if (msg.t === 'reject') return finish(netError('room-rejected', msg.reason));
          if (msg.t !== 'lobby') return;
          if (msg.mapVersion !== hello.mapVersion) return finish(netError('room-rejected', 'map'));
          finish();
        }
        this.emit('message', msg, conn.peer);
      });
      conn.on('close', () => accepted ? this.emit('hostlost') : finish(netError('connection-closed')));
      conn.on('error', (e) => accepted ? this.emit('error', e) : finish(netError('connection-failed')));
    });
    this.watchPeer();
  }

  watchPeer() {
    this.peer.on('error', (e) => this.emit('error', e));
    if (this.isHost) this.heartbeat = setInterval(() => {
      const now = performance.now();
      for (const [id, conn] of this.conns) {
        if (!conn.open) continue;
        // PeerJS close is not guaranteed after a tab/network disappears. Keep
        // lobby slots fresh; loading/round silence remains Game's authority.
        if (!this.locked && now - (this.lastHeard.get(id) ?? now) > 12000) this.kick(id);
        else conn.send({ t: 'net-ping' });
      }
    }, 2000);
    this.peer.on('disconnected', () => {
      // Lost the signalling server only; existing P2P links keep working.
      try {
        this.peer.reconnect();
      } catch {}
    });
  }

  // client -> host
  send(msg) {
    if (this.hostConn?.open) this.hostConn.send(msg);
  }

  // host -> everyone
  broadcast(msg) {
    if (STAMPED.has(msg.t)) msg = { ...msg, gameplay: GAMEPLAY_VERSION };
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }

  sendTo(id, msg) {
    const c = this.conns.get(id);
    if (c?.open) c.send(msg);
  }

  kick(id) {
    const conn = this.conns.get(id);
    if (!conn) return;
    this.conns.delete(id);
    this.lastHeard.delete(id);
    this.emit('leave', id);
    conn.close();
  }

  close() {
    this.handlers = {};
    this.abort.abort();
    clearInterval(this.heartbeat);
    try {
      for (const c of this.conns.values()) c.close();
      this.hostConn?.close();
      this.peer?.destroy();
    } catch {}
    this.conns.clear();
    this.lastHeard.clear();
  }
}
