// Shared transport contract. Keep independent of gameplay/map modules.
export const NETWORK_VERSION = 'cnd-internet-1';
export const ROOM_LIMIT = 8;
export const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{5}$/;
export const MAX_MESSAGE_BYTES = 64 * 1024;
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function validMessage(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string' || !/^[a-z_]{1,32}$/.test(msg.t)) return false;
  let nodes = 0;
  function walk(value, depth) {
    if (++nodes > 4096 || depth > 12) return false;
    // Optional outbound fields are omitted by PeerJS JSON serialization.
    if (value == null || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value === 'string') return value.length <= 8192;
    if (!value || typeof value !== 'object') return false;
    const entries = Object.entries(value);
    if (entries.length > 512) return false;
    return entries.every(([k, v]) => !['__proto__', 'prototype', 'constructor'].includes(k) && k.length <= 80 && walk(v, depth + 1));
  }
  try { return walk(msg, 0) && new TextEncoder().encode(JSON.stringify(msg)).length <= MAX_MESSAGE_BYTES; }
  catch { return false; }
}

export function messageBudget(now = () => performance.now()) {
  let tokens = 240, last = now();
  return () => {
    const t = now();
    tokens = Math.min(240, tokens + Math.max(0, t - last) * 0.12);
    last = t;
    if (tokens < 1) return false;
    tokens--;
    return true;
  };
}

export async function connectionStats(pc) {
  if (!pc) return { state: 'missing' };
  try {
    const stats = await pc.getStats();
    let pair;
    for (const s of stats.values()) {
      if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId);
    }
    if (!pair) pair = [...stats.values()].find((s) => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
    const local = stats.get(pair?.localCandidateId), remote = stats.get(pair?.remoteCandidateId);
    // Never expose candidate addresses, URLs, tokens or TURN usernames.
    return { state: pc.connectionState, ice: pc.iceConnectionState, localType: local?.candidateType,
      remoteType: remote?.candidateType, protocol: local?.protocol, relayProtocol: local?.relayProtocol,
      rttMs: pair?.currentRoundTripTime == null ? undefined : pair.currentRoundTripTime * 1000,
      bytesSent: pair?.bytesSent || 0, bytesReceived: pair?.bytesReceived || 0 };
  } catch { return { state: pc.connectionState, error: 'stats-unavailable' }; }
}
