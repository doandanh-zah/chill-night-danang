// CPU-only host fixtures. No map reachability, ghosts or live network are simulated.
import assert from 'node:assert/strict';
import { createEconomy, reduceEconomy, applyInventoryTransaction, advanceEconomy, LIMITS } from '../src/miquang/economy/index.js';

export function harness(count = 1, options = {}) {
  const ids = Array.from({ length: count }, (_, n) => `p${n}`);
  let state = createEconomy({ seed: 'cpu-fixture', playerIds: ids, roundId: 'round_1', ...options });
  let now = 0;
  let sequence = 0;
  return {
    ids, get state() { return state; }, set state(next) { state = next; },
    context(extra = {}) { return { now, roundId: 'round_1', playerPos: { x: 1, z: 1 }, alivePlayers: ids,
      nearShopIds: Object.keys(state.shops), nearTouristIds: Object.keys(state.tourists),
      nearDropIds: [...Object.keys(state.cashSites), ...Object.keys(state.drops)],
      stoppedVendorIds: ['fixture_vendor'], dropSiteId: state.recoverySiteId, ...extra }; },
    envelope(payload) { return { actionId: `a${++sequence}`, roundId: 'round_1', expectedRevision: state.revision, ...payload }; },
    run(payload, actorId = ids[0], context = {}) {
      now += LIMITS.cooldownMs;
      const action = this.envelope(payload);
      const result = reduceEconomy(state, actorId, action, this.context(context));
      if (result.accepted) state = result.state;
      return { ...result, action };
    },
    must(payload, actorId = ids[0], context = {}) {
      const result = this.run(payload, actorId, context);
      assert.equal(result.accepted, true, `${payload.kind}: ${result.reason}`);
      return result;
    },
    wait(ms) { now += ms; const result = advanceEconomy(state, this.context()); assert.ok(result.accepted); state = result.state; },
    grant(items, actorId = ids[0]) {
      const result = applyInventoryTransaction(state, { give: items.map(([itemId, qty]) => ({ ownerId: actorId, itemId, qty })) });
      assert.ok(result.accepted, result.reason); state = result.state;
    },
    cash() { for (const cashSiteId of Object.keys(state.cashSites)) this.must({ kind: 'cash_pickup', cashSiteId }); },
  };
}

