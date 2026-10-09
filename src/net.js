import Peer from 'peerjs';
import { MAX_PLAYERS, GAMEPLAY_VERSION } from './config.js';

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

function openPeer(id) {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, { debug: 1 }) : new Peer({ debug: 1 });
    const failed = (e) => {
      clearTimeout(t);
      peer.destroy();
      reject(e);
    };
    const t = setTimeout(() => {
      peer.destroy();
      reject(new Error('timeout'));
    }, 15000);
    peer.once('open', () => {
      clearTimeout(t);
      // Setup errors are fatal only BEFORE open. A later peer-unavailable
      // (e.g. voice retry racing a departure) must not destroy the whole room.
      peer.off('error', failed);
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
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = makeCode();
      try {
        this.peer = await openPeer(PREFIX + code);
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
    this.peer = await openPeer(null);
    this.id = this.peer.id;
    this.code = code;
    await new Promise((resolve, reject) => {
      const conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      const t = setTimeout(() => {
        conn.close();
        reject(new Error('timeout'));
      }, 12000);
      const failed = (e) => {
        clearTimeout(t);
        reject(e);
      };
      this.peer.once('error', failed);
      conn.on('open', () => {
        clearTimeout(t);
        this.peer.off('error', failed);
        this.hostConn = conn;
        conn.send({ ...hello, gameplay: GAMEPLAY_VERSION });
        resolve();
      });
      conn.on('data', (msg) => {
        if (msg?.t === 'net-ping') {
          if (conn.open) conn.send({ t: 'net-pong' });
          return;
        }
        if (STAMPED.has(msg?.t) && msg.gameplay !== GAMEPLAY_VERSION) msg = { t: 'reject', reason: 'map' };
        this.emit('message', msg, conn.peer);
      });
      conn.on('close', () => this.emit('hostlost'));
      conn.on('error', () => {});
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
