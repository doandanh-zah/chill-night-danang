// Local diagnostics only. Keep finite counters and protocol enums; never retain
// payloads, peer IDs, room codes, credentials, SDP, candidates or raw errors.
const reasons=new Set(['admission-rejected','data-admitted','data-backpressure','data-channel-closed','data-channel-error','data-recovery-started','host-recovery-exhausted','host-state-burst-throttled','local-close','packet-rate-limit','peer-error','remote-bye','resume-attempt-failed','session-expired','signaling-disconnected','stale-link-timeout','structural-packet-rejected','host-disconnected']);
const connections=new Set(['new','connecting','connected','disconnected','failed','closed','unknown']);
const iceStates=new Set(['new','checking','connected','completed','disconnected','failed','closed','unknown']);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const reason=value=>reasons.has(value)?value:'transport-error';
export function sanitizeFailureSummary(summary,capturedAt=Date.now()){
 const trace=Array.isArray(summary?.trace)?summary.trace.slice(-16):[];
 return Object.freeze({capturedAt:count(capturedAt),reason:reason(summary?.reason),priorFailure:reasons.has(summary?.priorFailure)?summary.priorFailure:null,
  counters:Object.freeze(Object.fromEntries(['received','sent','rejected','backpressure','stateThrottled'].map(key=>[key,count(summary?.counters?.[key])]))),
  trace:Object.freeze(trace.map(event=>Object.freeze({at:count(event?.at),reason:reason(event?.reason),role:event?.role==='host'?'host':'guest',admitted:event?.admitted===true,failure:event?.failure===true,connection:connections.has(event?.connection)?event.connection:'unknown',ice:iceStates.has(event?.ice)?event.ice:'unknown'}))),
 });
}
