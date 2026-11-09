import { MIQUANG_VERSION } from '../contract.js';
import { ACTION_TYPE, SNAPSHOT_TYPE, RESULT_TYPE, cloneWire, validId, validateActionEnvelope, validateSnapshotEnvelope, validateResultEnvelope } from './validation.js';
export * from './validation.js';
export * from './authority.js';
export * from './snapshots.js';
export * from './payloads.js';
export * from './sections.js';
export * from './cues.js';
export * from './fuel.js';
export { createLifeEventReader } from './life-events.js';

export function makeActionEnvelope(action) {
  const data = cloneWire(action);
  if (Object.hasOwn(data, 't') || Object.hasOwn(data, 'version')) throw Error('reserved-action-header');
  return { t: ACTION_TYPE, version: MIQUANG_VERSION, ...data };
}
export function makeSnapshotEnvelope(run) { return { t: SNAPSHOT_TYPE, ...cloneWire(run) }; }

// Explicit opt-in: the legacy Game is untouched. S02 must route active V2
// gameplay through this adapter and remove/disable its legacy request handlers.
export function attachMiquangNetwork(net, { hostGate, snapshotReceiver, payloadValidators, sectionValidators,
  onSnapshot = () => {}, onResult = () => {}, onRejected = () => {} } = {}) {
  if (!net || typeof net.on !== 'function' || (net.isHost ? !hostGate : !snapshotReceiver)) throw Error('invalid-network-adapter');
  let closed = false;
  const hostPeer = () => net.hostConn?.peer || net.session?.member.hostId;
  const reject = (reason, peerId) => { if (!closed) onRejected({ reason, peerId }); };
  const receive = async (msg, peerId) => {
    if (closed || ![ACTION_TYPE, SNAPSHOT_TYPE, RESULT_TYPE].includes(msg?.t)) return;
    if (net.isHost) {
      if (msg.t !== ACTION_TYPE) return reject('wrong-message-direction', peerId);
      const result = await hostGate.dispatch(peerId, msg);
      if (closed) return;
      if (result.t === RESULT_TYPE && validId(result.actionId)) net.sendTo(peerId, result);
      if (!result.accepted) reject(result.reason, peerId);
    } else {
      if (peerId !== hostPeer()) return reject('unauthorized-host', peerId);
      if (msg.t === SNAPSHOT_TYPE) {
        const result = snapshotReceiver.receive(peerId, msg);
        if (result.accepted) onSnapshot(result.snapshot); else reject(result.reason, peerId);
      } else if (msg.t === RESULT_TYPE) {
        const result = validateResultEnvelope(msg, { roundId: snapshotReceiver.current().roundId });
        if (result.accepted) onResult(result.result); else reject(result.reason, peerId);
      } else reject('wrong-message-direction', peerId);
    }
  };
  const off = net.on('message', (msg, peer) => { receive(msg, peer).catch(() => reject('network-handler-failed', peer)); });
  return {
    async sendAction(action) {
      if (closed) return { accepted: false, reason: 'closed' };
      let msg; try { msg = makeActionEnvelope(action); } catch { return { accepted: false, reason: 'invalid-action-data' }; }
      const checked = validateActionEnvelope(msg, { payloadValidators }); if (!checked.accepted) return checked;
      if (net.isHost) { const result = await hostGate.dispatch(net.id, msg); if (!closed) onResult(result); return result; }
      return { accepted: net.send(msg) === true };
    },
    publishSnapshot(run, peerId) {
      if (closed || !net.isHost) return { accepted: false, reason: 'host-required' };
      let msg; try { msg = makeSnapshotEnvelope(run); } catch { return { accepted: false, reason: 'invalid-snapshot-data' }; }
      const checked = validateSnapshotEnvelope(msg, { sectionValidators }); if (!checked.accepted) return checked;
      if (peerId != null) { if (!net.admissions?.has(peerId)) return { accepted: false, reason: 'unauthorized-peer' }; net.sendTo(peerId, msg); }
      else net.broadcast(msg);
      return { accepted: true };
    },
    close() { if (closed) return; closed = true; off(); hostGate?.close(); snapshotReceiver?.close(); },
  };
}
