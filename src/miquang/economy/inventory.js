import { INVENTORY_SLOTS, ITEM_IDS } from '../contract.js';
import { LIMITS } from './catalog.js';
import { stampEconomyChange } from './concurrency.js';

export const validId = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,96}$/.test(value) &&
  !['__proto__', 'constructor', 'prototype'].includes(value);
export const validQty = value => Number.isSafeInteger(value) && value > 0 && value <= LIMITS.stack;
export const owns = (object, key) => Object.hasOwn(object, key);

export function planInventory(state, transaction = {}) {
  if (!transaction || typeof transaction !== 'object' || Array.isArray(transaction)) return { accepted: false, reason: 'invalid_transaction' };
  const { take = [], give = [] } = transaction;
  if (!Array.isArray(take) || !Array.isArray(give) || take.length + give.length > LIMITS.batch) {
    return { accepted: false, reason: 'invalid_transaction' };
  }
  const delta = new Map();
  const taken = new Map();
  const adds = (entries, sign) => {
    for (const entry of entries) {
      if (!entry || !validId(entry.ownerId) || !owns(state.inventories, entry.ownerId) ||
          !ITEM_IDS.includes(entry.itemId) || !validQty(entry.qty)) return false;
      const key = `${entry.ownerId}/${entry.itemId}`;
      delta.set(key, (delta.get(key) || 0) + sign * entry.qty);
      if (sign < 0) taken.set(key, (taken.get(key) || 0) + entry.qty);
    }
    return true;
  };
  if (!adds(take, -1) || !adds(give, 1)) return { accepted: false, reason: 'invalid_transaction' };
  const inventories = structuredClone(state.inventories);
  for (const [key, qty] of taken) {
    const [ownerId, itemId] = key.split('/');
    if ((inventories[ownerId][itemId] || 0) < qty) return { accepted: false, reason: 'missing_item' };
  }
  for (const [key, amount] of delta) {
    const [ownerId, itemId] = key.split('/');
    const count = (inventories[ownerId][itemId] || 0) + amount;
    if (count < 0) return { accepted: false, reason: 'missing_item' };
    if (count > LIMITS.stack) return { accepted: false, reason: 'stack_full' };
    if (count === 0) delete inventories[ownerId][itemId];
    else inventories[ownerId][itemId] = count;
  }
  if (Object.values(inventories).some(items => Object.keys(items).length > INVENTORY_SLOTS)) {
    return { accepted: false, reason: 'inventory_full' };
  }
  for (const itemId of ITEM_IDS) {
    const held = Object.values(inventories).reduce((sum, items) => sum + (items[itemId] || 0), 0);
    const dropped = Object.values(state.drops).reduce((sum, drop) => sum + (drop.itemId === itemId ? drop.qty : 0), 0);
    if (held + dropped > LIMITS.dropQuantity) return { accepted: false, reason: 'resource_limit' };
  }
  return { accepted: true, inventories };
}

// HOST INTERNAL ONLY. Game must commit this result and ritual's next state together.
// This primitive deliberately has no client action ID; Game owns cross-module deduplication.
export function applyInventoryTransaction(state, transaction) {
  const result = planInventory(state, transaction);
  if (!result.accepted) return { accepted: false, state, events: [], reason: result.reason };
  return { accepted: true, state: stampEconomyChange(state, { ...state, inventories: result.inventories, revision: state.revision + 1 }), events: [] };
}
