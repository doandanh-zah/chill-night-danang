// C4 QA: in-process stand-in for the PeerJS DataConnection boundary only. It does
// not simulate SCTP, ICE or TURN. Frames are JSON round-tripped like PeerJS 'json'
// serialization and delivered in FIFO order on separate macrotasks.
import { EventEmitter } from 'node:events';

export const fabric = {
  peers: new Map(),
  frames: [],
  latencyMs: 0,
  connectFilter: null, // (from, to, metadata) => 'drop' | undefined
  transform: null, // (wire, fromLabel) => wire; harness-only corruption for negative controls
  reset() { this.peers.clear(); this.frames.length = 0; this.latencyMs = 0; this.connectFilter = null; this.transform = null; },
  framesOfType(type) { return this.frames.filter((f) => f.type === type); },
};

let serial = 0;
class FakeDataConnection extends EventEmitter {
  constructor(peer, metadata, label) {
    super();
    this.peer = peer; this.metadata = metadata; this.label = label;
    this.open = false; this.other = null;
    this.peerConnection = { connectionState: 'connected', iceConnectionState: 'connected' };
    this.dataChannel = { bufferedAmount: 0 };
  }
  send(msg) {
    if (!this.open) throw new Error('fake-channel-closed');
    let wire = JSON.parse(JSON.stringify(msg)); const other = this.other;
    if (fabric.transform) wire = fabric.transform(wire, this.label);
    fabric.frames.push({ at: Date.now(), from: this.label, type: wire.t, reason: wire.reason ?? null, message: wire });
    setTimeout(() => { if (other.open) other.emit('data', wire); }, fabric.latencyMs);
  }
  close() {
    if (!this.open) return;
    this.open = false; this.emit('close');
    const other = this.other;
    setTimeout(() => { if (other.open) { other.open = false; other.emit('close'); } }, fabric.latencyMs);
  }
  // Harness-only: this endpoint observes a close, the far endpoint does not.
  severLocally() { if (!this.open) return; this.open = false; this.emit('close'); }
}

export default class Peer extends EventEmitter {
  constructor(id, options) {
    super();
    if (id && typeof id === 'object') { options = id; id = undefined; }
    this.id = id || `fake-peer-${++serial}`;
    this.options = options || {};
    this.destroyed = false; this.disconnected = false;
    fabric.peers.set(this.id, this);
    setTimeout(() => { if (!this.destroyed) this.emit('open', this.id); }, 0);
  }
  connect(target, { metadata } = {}) {
    const local = new FakeDataConnection(target, metadata, this.id);
    const host = fabric.peers.get(target);
    if (!host || host.destroyed || fabric.connectFilter?.(this.id, target, metadata) === 'drop') return local;
    const remote = new FakeDataConnection(this.id, metadata, target);
    local.other = remote; remote.other = local;
    setTimeout(() => {
      if (this.destroyed || host.destroyed) return;
      host.emit('connection', remote);
      setTimeout(() => { local.open = remote.open = true; remote.emit('open'); local.emit('open'); }, fabric.latencyMs);
    }, fabric.latencyMs);
    return local;
  }
  reconnect() { this.disconnected = false; }
  destroy() { this.destroyed = true; fabric.peers.delete(this.id); this.emit('close'); }
}
