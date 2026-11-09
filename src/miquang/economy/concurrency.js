// Internal optimistic concurrency metadata. Existing expectedRevision remains the
// client's observed economy revision; it is never replaced with the host's head.
export const resourceKey = (...parts) => JSON.stringify(parts);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function actionResources(actorId, action) {
  const keys = [resourceKey('player', actorId)];
  const add = (kind, id, extra) => {
    if (typeof id === 'string') keys.push(extra === undefined ? resourceKey(kind, id) : resourceKey(kind, id, extra));
  };
  switch (action.kind) {
    case 'shop_buy': case 'vendor_buy':
      if (typeof action.itemId === 'string') add('stock', action.shopId, action.itemId);
      break;
    case 'cash_pickup':
      if (action.cashSiteId) add('cash', action.cashSiteId);
      else add('drop', action.dropId);
      break;
    case 'offer_water': case 'trade_reply': add('tourist', action.touristId); break;
    case 'take_item': add('drop', action.dropId); break;
    case 'transfer_cash': add('player', action.recipientId); break;
    // A drop adds to a shared pool commutatively; only the owner's holdings are
    // read. Any existing drop quantity changed by that addition is still stamped.
  }
  return keys;
}

export function revisionMatches(state, actorId, action) {
  const revision = action.expectedRevision;
  const floor = state.replayFloor ?? 0;
  if (!Number.isSafeInteger(revision) || revision < floor || revision < 0 || revision > state.revision) return false;
  // Old in-memory states without metadata must restart or retain strict behavior.
  if (!state.resourceRevisions) return revision === state.revision;
  return actionResources(actorId, action).every(key => (state.resourceRevisions[key] ?? floor) <= revision);
}

// Called by EVERY owned mutation path, including ritual inventory transactions,
// resource timers, capture/disconnect/rejoin and host fuel seeding.
export function stampEconomyChange(before, next, { actors = [] } = {}) {
  // A hot upgrade cannot reconstruct old resource history. Fence every revision
  // older than the observed legacy head before enabling scoped acceptance.
  if (!before.resourceRevisions) next.replayFloor = Math.max(next.replayFloor ?? 0, before.revision);
  const stamps = { ...(before.resourceRevisions || {}) };
  const mark = (...parts) => { stamps[resourceKey(...parts)] = next.revision; };
  const actorIds = new Set([...Object.keys(before.wallets), ...Object.keys(next.wallets), ...actors]);
  for (const id of actorIds) {
    if (actors.includes(id) || before.wallets[id] !== next.wallets[id] ||
        !same(before.inventories[id], next.inventories[id])) mark('player', id);
  }
  for (const [id, shop] of Object.entries(next.shops)) {
    const prior = before.shops[id];
    for (const itemId of Object.keys(shop.stock)) {
      if (!prior || prior.nextRestockAt !== shop.nextRestockAt || prior.stock[itemId] !== shop.stock[itemId]) mark('stock', id, itemId);
    }
  }
  for (const [field, kind] of [['cashSites', 'cash'], ['tourists', 'tourist'], ['drops', 'drop']]) {
    const ids = new Set([...Object.keys(before[field]), ...Object.keys(next[field])]);
    for (const id of ids) if (!same(before[field][id], next[field][id])) mark(kind, id);
  }
  const floor = next.replayFloor ?? 0;
  for (const key of Object.keys(stamps)) if (stamps[key] <= floor) delete stamps[key];
  next.resourceRevisions = stamps;
  return next;
}

export function rememberAction(next, actorId, actionId, limit) {
  const entries = [...next.processed, { actorId, actionId, revision: next.revision }];
  const evicted = entries.slice(0, Math.max(0, entries.length - limit));
  next.replayFloor = Math.max(next.replayFloor ?? 0, ...evicted.map(entry => entry.revision ?? next.revision));
  next.processed = entries.slice(-limit);
}
