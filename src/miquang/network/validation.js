import { MIQUANG_VERSION, ACTION_KINDS, ITEM_IDS, RUN_PHASES, TEAM_LIVES, LIFE_EVENT_LIMIT, LIFE_EVENT_REASONS } from '../contract.js';
import { MAX_MESSAGE_BYTES, ROOM_LIMIT } from '../../web-demo/network/protocol.js';

export const ACTION_TYPE = 'mq_action';
export const SNAPSHOT_TYPE = 'mq_snapshot';
export const RESULT_TYPE = 'mq_result';
// Wire safety ceilings, not shop prices, stock, recipe quantities or balance rules.
export const WIRE_LIMITS = Object.freeze({ price: 1_000_000_000, qty: 99, actionsPerActor: 2048, eventsPerRound: 4096 });
export const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,95}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
export const validEventId = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
export const validRoundId = (v) => validId(v) && v.length >= 8;
export const positiveInt = (v, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v > 0 && v <= max;
export const nonnegativeInt = (v) => Number.isSafeInteger(v) && v >= 0;
export const isItemId = (v) => ITEM_IDS.includes(v);
export const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
export const fail = (reason) => ({ accepted: false, reason });
export function freezeData(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freezeData(child); Object.freeze(value); }
  return value;
}

// Inspect descriptors before reading values: reject accessors, prototypes, cycles,
// non-JSON values and oversized trees rather than executing user objects/toJSON.
export function cloneWire(value) {
  let nodes = 0; const seen = new Set();
  function copy(v, depth) {
    if (++nodes > 4096 || depth > 12) throw Error('packet-limit');
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER) return v;
    if (typeof v === 'string' && v.length <= 4096) return v;
    if (typeof v !== 'object' || seen.has(v) || (!Array.isArray(v) && !isRecord(v))) throw Error('invalid-data');
    seen.add(v);
    const descriptors = Object.getOwnPropertyDescriptors(v), keys = Object.keys(descriptors);
    if (keys.length > 513 || Object.getOwnPropertySymbols(v).length) throw Error('packet-limit');
    const out = Array.isArray(v) ? [] : {};
    for (const key of keys) {
      if (Array.isArray(v) && key === 'length') continue;
      const d = descriptors[key];
      if (!d.enumerable || !('value' in d) || key.length > 96 || ['__proto__', 'prototype', 'constructor', 'sdp', 'iceservers', 'credential', 'credentials', 'token', 'signaltoken', 'authorization'].includes(key.toLowerCase())) throw Error('invalid-data');
      if (Array.isArray(v) && !/^(0|[1-9][0-9]*)$/.test(key)) throw Error('invalid-data');
      out[key] = copy(d.value, depth + 1);
    }
    if (Array.isArray(v) && (out.length !== keys.length - 1 || out.length !== descriptors.length.value || out.length > 512)) throw Error('invalid-data');
    seen.delete(v); return out;
  }
  const out = copy(value, 0);
  if (new TextEncoder().encode(JSON.stringify(out)).length > MAX_MESSAGE_BYTES) throw Error('packet-limit');
  return out;
}

export function validateRunHeader(run, roundId) {
  if (!isRecord(run) || run.version !== MIQUANG_VERSION) return fail('gameplay-version-mismatch');
  if (!validRoundId(run.roundId) || (roundId != null && run.roundId !== roundId)) return fail('round-mismatch');
  if (!nonnegativeInt(run.revision) || !RUN_PHASES.includes(run.phase)) return fail('invalid-run-header');
  if (!Number.isInteger(run.teamLives) || run.teamLives < 0 || run.teamLives > TEAM_LIVES || (run.teamLives === 0) !== (run.phase === 'lost')) return fail('invalid-team-lives');
  return { accepted: true };
}

const ACTION_HEADER = ['t', 'version', 'roundId', 'actionId', 'kind'];
const AUTHORITY_FIELDS = new Set(['actorId', 'playerId', 'ownerId', 'by', 'peerId', 'authenticated', 'context', 'position', 'playerPos',
  'x', 'y', 'z', 'now', 'time', 'at', 'revision', 'teamLives', 'lives', 'lifeEvents', 'balance', 'wallet', 'stock', 'priceCeiling', 'completed']);
function syncValid(validate, ...args) {
  if (typeof validate !== 'function' || validate.constructor?.name === 'AsyncFunction') return false;
  try {
    const result = validate(...args);
    if (result && typeof result.then === 'function') { Promise.resolve(result).catch(() => {}); return false; }
    return result === true;
  } catch { return false; }
}
export function validateActionEnvelope(input, { roundId, payloadValidators = {} } = {}) {
  let msg; try { msg = cloneWire(input); } catch { return fail('invalid-action-data'); }
  if (!isRecord(msg) || msg.t !== ACTION_TYPE) return fail('invalid-action-envelope');
  if (msg.version !== MIQUANG_VERSION) return fail('gameplay-version-mismatch');
  if (!validRoundId(msg.roundId) || (roundId != null && msg.roundId !== roundId)) return fail('round-mismatch');
  if (!validId(msg.actionId) || !ACTION_KINDS.includes(msg.kind)) return fail('invalid-action-header');
  const action = { roundId: msg.roundId, actionId: msg.actionId, kind: msg.kind };
  for (const [key, value] of Object.entries(msg)) {
    if (ACTION_HEADER.includes(key)) continue;
    if (AUTHORITY_FIELDS.has(key)) return fail('client-authority-field');
    // V1 action payloads are flat JSON scalars; transactions/context never cross this boundary.
    if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) return fail('invalid-action-payload');
    if (['qty', 'quantity'].includes(key) && !positiveInt(value, WIRE_LIMITS.qty)) return fail('invalid-quantity');
    if (['price', 'offerPrice', 'amount'].includes(key) && !positiveInt(value, WIRE_LIMITS.price)) return fail('invalid-price');
    if (key === 'itemId' && !isItemId(value)) return fail('invalid-item');
    action[key] = value;
  }
  const validate = Object.hasOwn(payloadValidators, msg.kind) && payloadValidators[msg.kind];
  if (typeof validate !== 'function') return fail('payload-validator-missing');
  freezeData(action);
  if (!syncValid(validate, action)) return fail('invalid-action-payload');
  return { accepted: true, action };
}

// Helpers for owner-provided payload schemas. They enforce required/unknown keys
// without prescribing economic rules or guessing another module's target IDs.
export function payloadSchema(required, optional = {}) {
  return (action) => Object.keys(required).every((k) => Object.hasOwn(action, k) && required[k](action[k]) === true) &&
    Object.entries(action).every(([k, v]) => ['roundId', 'actionId', 'kind'].includes(k) ||
      (Object.hasOwn(required, k) ? required[k](v) === true : Object.hasOwn(optional, k) && optional[k](v) === true));
}

const SNAPSHOT_KEYS = ['t', 'version', 'roundId', 'revision', 'phase', 'teamLives', 'economy', 'ritual', 'street', 'players', 'elapsed', 'lifeEvents'];
const LIFE_EVENT_KEYS = ['eventId', 'actorId', 'reason', 'remaining', 'at'];
const snapshotTime = elapsed => typeof elapsed === 'number' && Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 604800;
function snapshotMembers(run) {
  const players = Array.isArray(run.players) ? run.players : isRecord(run.players) ? Object.values(run.players) : [];
  if (players.length < 1 || players.length > ROOM_LIMIT ||
    players.some(p => !isRecord(p) || !validId(p.id) || Object.hasOwn(p, 'lives') || Object.hasOwn(p, 'teamLives')) ||
    new Set(players.map(p => p.id)).size !== players.length ||
    (!Array.isArray(run.players) && Object.entries(run.players).some(([id, p]) => id !== p.id))) return null;
  return players.map(p => p.id);
}
function lifeLedgerValid(run, members) {
  const events = run.lifeEvents;
  if (!Array.isArray(events) || events.length > LIFE_EVENT_LIMIT || events.length !== TEAM_LIVES - run.teamLives) return false;
  // Authority stores milliseconds while snapshot elapsed is seconds. The
  // divide/multiply roundtrip may round a same-tick boundary down by an ULP.
  // Scale only to the bounded snapshot clock, never attacker-supplied event.at.
  const elapsedMs = run.elapsed * 1000;
  const roundoffMs = 2 * Number.EPSILON * Math.max(1, elapsedMs);
  const seen = new Set(); let previousAt = 0;
  for (const [i, event] of events.entries()) {
    if (!isRecord(event) || Object.keys(event).length !== LIFE_EVENT_KEYS.length || LIFE_EVENT_KEYS.some(key => !Object.hasOwn(event, key)) ||
      !validEventId(event.eventId) || seen.has(event.eventId) || !validId(event.actorId) || !members.includes(event.actorId) ||
      !LIFE_EVENT_REASONS.includes(event.reason) || event.remaining !== TEAM_LIVES - i - 1 ||
      typeof event.at !== 'number' || !Number.isFinite(event.at) || event.at < previousAt || event.at - elapsedMs > roundoffMs) return false;
    seen.add(event.eventId); previousAt = event.at;
  }
  return true;
}

// Standalone reader guard. Call after full snapshot acceptance; domain sections
// are deliberately not authenticated/validated by this presentation-only helper.
export function validateLifeEventLedger(input, { roundId } = {}) {
  let run; try { run = cloneWire(input); } catch { return fail('invalid-life-event-data'); }
  const header = validateRunHeader(run, roundId); if (!header.accepted) return header;
  if (!snapshotTime(run.elapsed)) return fail('invalid-snapshot-time');
  const members = snapshotMembers(run); if (!members) return fail('invalid-snapshot-players');
  if (!lifeLedgerValid(run, members)) return fail('invalid-snapshot-life-events');
  return { accepted: true, roundId: run.roundId, revision: run.revision, elapsed: run.elapsed,
    members: freezeData(members), lifeEvents: freezeData(run.lifeEvents) };
}
export function validateSnapshotEnvelope(input, { roundId, sectionValidators = {} } = {}) {
  let msg; try { msg = cloneWire(input); } catch { return fail('invalid-snapshot-data'); }
  if (!isRecord(msg) || msg.t !== SNAPSHOT_TYPE || Object.keys(msg).some(k => !SNAPSHOT_KEYS.includes(k)) || SNAPSHOT_KEYS.some(k => !Object.hasOwn(msg, k))) return fail('invalid-snapshot-envelope');
  const header = validateRunHeader(msg, roundId); if (!header.accepted) return header;
  if (!snapshotTime(msg.elapsed)) return fail('invalid-snapshot-time');
  const members = snapshotMembers(msg); if (!members) return fail('invalid-snapshot-players');
  if (!lifeLedgerValid(msg, members)) return fail('invalid-snapshot-life-events');
  freezeData(msg);
  for (const key of ['players', 'economy', 'ritual', 'street']) {
    if (typeof sectionValidators[key] !== 'function') return fail('snapshot-validator-missing');
    if (!syncValid(sectionValidators[key], msg[key], msg)) return fail('invalid-snapshot-' + key);
  }
  const { t, ...snapshot } = msg;
  return { accepted: true, snapshot: freezeData(snapshot) };
}

export function validateResultEnvelope(input, { roundId } = {}) {
  let msg; try { msg = cloneWire(input); } catch { return fail('invalid-result'); }
  if (!isRecord(msg) || msg.t !== RESULT_TYPE || msg.version !== MIQUANG_VERSION || !validRoundId(msg.roundId) ||
    (roundId != null && msg.roundId !== roundId) || !validId(msg.actionId) || typeof msg.accepted !== 'boolean' || !nonnegativeInt(msg.revision) ||
    (msg.reason != null && (typeof msg.reason !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(msg.reason))) || (!msg.accepted && !msg.reason) ||
    Object.keys(msg).some((k) => !['t','version','roundId','actionId','accepted','reason','revision'].includes(k))) return fail('invalid-result');
  return { accepted: true, result: freezeData(msg) };
}
