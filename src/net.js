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
    const t = setTimeout(() => {
      peer.destroy();
      reject(new Error('timeout'));
    }, 15000);
    peer.once('open', () => {
      clearTimeout(t);
      resolve(peer);
    });
    peer.once('error', (e) => {
      clearTimeout(t);
      peer.destroy();
      reject(e);
    });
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
      const helloTimer = setTimeout(() => conn.close(), 15000);
      conn.on('open', () => {
        if (this.locked) {
          rejected = true;
          conn.send({ t: 'reject', reason: 'started' });
          setTimeout(() => conn.close(), 300);
        }
      });
      conn.on('data', (msg) => {
        if (rejected || !msg || typeof msg !== 'object') return;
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
          this.emit('leave', conn.peer);
        }
      });
      conn.on('error', () => conn.close());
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
      this.peer.once('error', (e) => {
        clearTimeout(t);
        reject(e);
      });
      conn.on('open', () => {
        clearTimeout(t);
        this.hostConn = conn;
        conn.send({ ...hello, gameplay: GAMEPLAY_VERSION });
        resolve();
      });
      conn.on('data', (msg) => {
        if (STAMPED.has(msg?.t) && msg.gameplay !== GAMEPLAY_VERSION) msg = { t: 'reject', reason: 'map' };
        this.emit('message', msg, conn.peer);
      });
      conn.on('close', () => this.emit('hostlost'));
      conn.on('error', () => {});
    });
    this.watchPeer();
  }

  watchPeer() {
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
    this.conns.get(id)?.close();
  }

  close() {
    this.handlers = {};
    try {
      for (const c of this.conns.values()) c.close();
      this.hostConn?.close();
      this.peer?.destroy();
    } catch {}
    this.conns.clear();
  }
}
