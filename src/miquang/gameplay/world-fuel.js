import { Group } from 'three';
import { validateWorldFuelSites, validateEconomyDrop } from '../network/fuel.js';
import { isRecord, validId } from '../network/validation.js';

const point = p => isRecord(p) && [p.x, p.z].every(n => Number.isFinite(n) && Math.abs(n) <= 1_000_000);
const project = site => ({ id: site.id, itemId: site.itemId, x: site.x, z: site.z,
  approach: { x: (site.approach ?? site).x, z: (site.approach ?? site).z } });
const sameSite = (a, b) => a?.id === b?.id && a.itemId === b.itemId && a.x === b.x && a.z === b.z &&
  (a.approach ?? a).x === (b.approach ?? b).x && (a.approach ?? a).z === (b.approach ?? b).z;
function approvedMap(sites, cashSites = {}, requireQuantity = false) {
  if (!Array.isArray(sites) || !sites.length || sites.length > 16 || sites.some(s => !point(s) || !point(s.approach ?? s) ||
      (requireQuantity && (!Number.isSafeInteger(s.qty) || s.qty < 1 || s.qty > 20)))) return null;
  const map = Object.fromEntries(sites.map(s => [s.id, project(s)]));
  return Object.keys(map).length === sites.length && validateWorldFuelSites(map, cashSites) ? map : null;
}
const rejected = (state, reason) => ({ accepted: false, state, events: [], seeded: false, reason });

/** HOST INTERNAL ONLY. `sites` must come from S01 buildMiquangFuelAnchors.
 * Inject S07's seedWorldFuelDrops; context includes its current roundId/now and
 * host approvedFuelSiteIds. Commit result.state only when accepted. An existing
 * manifest is an immutable one-time marker even after every pile is consumed.
 * This function does not add a client action, refill, or grant inventory itself.
 */
export function seedWorldFuelOnce(state, { sites, context, seedWorldFuelDrops } = {}) {
  if (!isRecord(state) || !isRecord(state.cashSites) || !Number.isFinite(state.now)) return rejected(state, 'invalid_economy_state');
  const approved = approvedMap(sites, state?.cashSites, true);
  if (!approved || !isRecord(context) || !validId(context.roundId) || !Number.isFinite(context.now) || context.now < 0 ||
      context.now < state.now || (state.roundId !== null && state.roundId !== context.roundId) ||
      !Array.isArray(context.approvedFuelSiteIds) || sites.some(s => !context.approvedFuelSiteIds.includes(s.id))) return rejected(state, 'invalid_host_fuel_setup');
  const existing = state.fuelSites ?? {};
  if (Object.keys(existing).length) {
    if (!validateWorldFuelSites(existing, state.cashSites) || Object.keys(existing).length !== sites.length || sites.some(s => !sameSite(existing[s.id], s))) return rejected(state, 'fuel_manifest_conflict');
    return { accepted: true, state, events: [], seeded: false };
  }
  if (typeof seedWorldFuelDrops !== 'function') return rejected(state, 'fuel_seed_adapter_required');
  const result = seedWorldFuelDrops(state, sites, context);
  return { ...result, seeded: result.accepted === true };
}

/** Host/read-only lookup. Recoveries retain cash site placement; fuel metadata
 * never relocates a recovered item back to a depleted world pile. `cashSites`
 * is the actual S01 anchor array, not S07's coordinate-free cash availability.
 */
export function getWorldDropPosition(drop, economy, cashSites = []) {
  if (!economy || !validateWorldFuelSites(economy.fuelSites, economy.cashSites) ||
      !validateEconomyDrop(drop, { cashSites: economy.cashSites, fuelSites: economy.fuelSites ?? {} })) return null;
  const cash = Object.hasOwn(economy.cashSites, drop.siteId);
  const site = cash ? (Array.isArray(cashSites) ? cashSites.find(s => s.id === drop.siteId) : null) : economy.fuelSites?.[drop.siteId];
  if (!point(site) || !point(site.approach ?? site)) return null;
  return { siteId: drop.siteId, x: site.x, z: site.z,
    approach: { x: (site.approach ?? site).x, z: (site.approach ?? site).z } };
}

/** Use only host-observed playerPos/LOS. Returned targets are suggestions;
 * existing take_item remains the only action and S07 performs the transaction.
 * No action-supplied x/z/nearDropIds are read here. Radius measures actual pile,
 * not a potentially remote approach marker. Unknown/invalid drops fail closed.
 */
export function getNearbyWorldFuelTargets(economy, playerPos, { radius = 2.5, canReach } = {}) {
  if (!point(playerPos) || !Number.isFinite(radius) || radius <= 0 || radius > 3 || typeof canReach !== 'function' ||
      !isRecord(economy?.drops) || !validateWorldFuelSites(economy.fuelSites, economy.cashSites)) return [];
  const targets = [];
  for (const drop of Object.values(economy.drops)) {
    if (!Object.hasOwn(economy.fuelSites ?? {}, drop?.siteId)) continue;
    const location = getWorldDropPosition(drop, economy);
    if (!location) continue;
    const distance = Math.hypot(playerPos.x - location.x, playerPos.z - location.z);
    if (distance > radius || canReach(playerPos, location) !== true) continue;
    targets.push({ ...location, dropId: drop.id, itemId: drop.itemId, qty: drop.qty, distance,
      label: drop.itemId === 'firewood' ? 'Nhặt củi' : 'Nhặt than', action: { kind: 'take_item', dropId: drop.id, qty: 1 } });
  }
  return targets.sort((a, b) => a.distance - b.distance || a.dropId.localeCompare(b.dropId));
}

/** C2 finished instance factory only: no placeholder or procedural fallback.
 * Visual budget: at most one pile per approved site (at most 16), even when a
 * snapshot contains multiple valid drop IDs at that site. Gameplay IDs/qty stay
 * untouched; extras produce an onDiagnostic warning, never another visual.
 * Assets/library are caller-owned. prepareNewRoots(prepare) calls S04 once per
 * new instance; prepare may optionally return a function or {restore()} lease.
 * The callback never disposes library materials/textures. No lights/listeners.
 */
export function createWorldFuelView({ scene, sites, createItemVisual, assets, quality = 'medium', heightAt = () => 0,
  prepareRoot, onAssetGap = () => {}, onDiagnostic = () => {} } = {}) {
  const approved = approvedMap(sites);
  const factory = createItemVisual ?? assets?.createItemVisual;
  if (!scene?.add || !approved || typeof factory !== 'function' || typeof heightAt !== 'function') throw Error('Invalid finished world-fuel view setup');
  const root = new Group(); root.name = 'miquang-world-fuel'; scene.add(root);
  const instances = new Map(), gaps = new Set(), diagnostics = new Map(); let disposed = false;
  const remove = (id, entry) => {
    entry.root.removeFromParent();
    if (typeof entry.lease === 'function') entry.lease();
    else entry.lease?.restore?.();
    entry.visual.dispose(); instances.delete(id);
  };
  const prepareNewRoots = prepare => {
    if (disposed || typeof prepare !== 'function') return;
    for (const entry of instances.values()) if (!entry.prepared) { entry.lease = prepare(entry.root); entry.prepared = true; }
  };
  const gap = (itemId, reason) => { const key = `${itemId}:${reason}`; if (!gaps.has(key)) { gaps.add(key); onAssetGap({ itemId, reason }); } };
  return { root, prepareNewRoots, get assetGaps() { return [...gaps]; }, get diagnostics() { return [...diagnostics.values()].map(d => ({ ...d })); },
    update(economy) {
      if (disposed) return;
      const active = new Set(), claimedSites = new Set();
      if (isRecord(economy?.drops) && validateWorldFuelSites(economy.fuelSites, economy.cashSites)) for (const drop of Object.values(economy.drops)) {
        const approvedSite = approved[drop?.siteId];
        if (!approvedSite || !sameSite(approvedSite, economy.fuelSites?.[drop.siteId])) continue;
        const position = getWorldDropPosition(drop, economy);
        if (!position) continue;
        const y = heightAt(position.x, position.z);
        if (!Number.isFinite(y)) { gap(drop.itemId, 'invalid_terrain_height'); continue; }
        if (claimedSites.has(drop.siteId)) {
          if (!diagnostics.has(drop.siteId)) {
            const diagnostic = { reason: 'duplicate_fuel_site_drops', siteId: drop.siteId };
            diagnostics.set(drop.siteId, diagnostic); onDiagnostic({ ...diagnostic });
          }
          continue;
        }
        claimedSites.add(drop.siteId);
        active.add(drop.id);
        // A replacement ID removes its old site instance before creation, so
        // even transient scene membership stays within the per-site budget.
        for (const [id, previous] of instances) if (previous.siteId === drop.siteId && id !== drop.id) remove(id, previous);
        let entry = instances.get(drop.id);
        if (entry && (entry.itemId !== drop.itemId || entry.siteId !== drop.siteId)) { remove(drop.id, entry); entry = null; }
        if (!entry) {
          let visual;
          try { visual = factory({ itemId: drop.itemId, assets, quality }); }
          catch { gap(drop.itemId, 'finished_fuel_asset_unavailable'); continue; }
          if (!visual?.root?.isObject3D || typeof visual.dispose !== 'function') {
            visual?.root?.removeFromParent?.();
            if (typeof visual?.dispose === 'function') visual.dispose();
            gap(drop.itemId, 'invalid_fuel_instance'); continue;
          }
          entry = { root: visual.root, visual, itemId: drop.itemId, siteId: drop.siteId, prepared: false };
          instances.set(drop.id, entry); root.add(entry.root);
        }
        entry.root.position.set(position.x, y, position.z);
        entry.root.userData.worldFuel = { dropId: drop.id, siteId: drop.siteId, itemId: drop.itemId, qty: drop.qty };
      }
      for (const [id, entry] of instances) if (!active.has(id)) remove(id, entry);
      prepareNewRoots(prepareRoot);
    },
    dispose() { if (disposed) return; disposed = true; for (const [id, entry] of instances) remove(id, entry); root.removeFromParent(); }
  };
}
