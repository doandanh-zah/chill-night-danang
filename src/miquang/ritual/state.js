import { MIQUANG_VERSION } from '../contract.js';

// Game balance, not food-safety guidance or an authentic ritual prescription.
export const DEFAULT_RECIPE = Object.freeze({
  stockMs: 45000, assemblyMs: 8000, ritualMs: 6000,
  stock: Object.freeze(['bottled_water', 'pork', 'shrimp', 'seasoning']),
  garnish: Object.freeze(['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']),
});
export const ALTAR_ITEMS = Object.freeze(['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']);
const MAX_HOLD_GAP = 500;
const RANGE = 2.8;
const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.z);
const near = (p, anchor) => point(p) && Math.hypot(p.x - (anchor.approach ?? anchor).x, p.z - (anchor.approach ?? anchor).z) <= RANGE;
const copy = value => JSON.parse(JSON.stringify(value));
const fail = (state, reason) => ({ accepted: false, state, events: [], consume: [], grant: [], reason });
const inventoryCount = (context, actorId, itemId) => context.getItemCount?.(actorId, itemId);
const finiteDuration = n => Number.isSafeInteger(n) && n >= 1000 && n <= 600000;

export function createRitual({ seed = 0, anchors, recipe = DEFAULT_RECIPE } = {}) {
  if (!anchors?.kitchenSites?.length || !point(anchors.altar) || !point(anchors.altar.approach ?? anchors.altar)) throw new Error('S08 requires S01 approved kitchen and altar anchors');
  const sites = anchors.kitchenSites;
  if (sites.some(s => typeof s.id !== 'string' || !s.id || !point(s) || !point(s.approach ?? s)) || new Set(sites.map(s => s.id)).size !== sites.length) throw new Error('Invalid kitchen anchors');
  const r = { ...DEFAULT_RECIPE, ...recipe };
  // Frozen canonical ingredients: injected recipes may tune durations, never introduce unknown IDs.
  if (!['stockMs', 'assemblyMs', 'ritualMs'].every(key => finiteDuration(r[key])) || JSON.stringify(r.stock) !== JSON.stringify(DEFAULT_RECIPE.stock) || JSON.stringify(r.garnish) !== JSON.stringify(DEFAULT_RECIPE.garnish)) throw new Error('Invalid recipe');
  return { version: MIQUANG_VERSION, seed: String(seed), roundId: null, revision: 0, lastNow: null, recentActions: [],
    anchors: copy({ kitchenSites: sites, altar: anchors.altar }), recipe: copy(r),
    kitchen: { siteId: null, stove: false, pot: false, fuel: null, lit: false, ingredients: [], stage: 'setup', readyAt: null, served: false },
    altar: { items: [], offerings: [] }, final: { actorId: null, elapsed: 0, lastPulse: null, requested: false } };
}

/** Host-only context. Commit this next state ONLY with a successful S07 transaction.
 * context: now/roundId/phase/alivePlayers/playerPos/getItemCount; tick additionally
 * hostTick/playerPositions/interactingActorIds. Never populate these from action payloads.
 */
export function reduceRitual(state, actorId, action, context = {}) {
  if (state?.version !== MIQUANG_VERSION || !action || typeof action !== 'object') return fail(state, 'invalid_action');
  if (typeof context.roundId !== 'string' || !context.roundId || action.roundId !== context.roundId || (state.roundId && state.roundId !== context.roundId)) return fail(state, 'stale_round');
  if (!Number.isFinite(context.now) || context.now < 0 || (state.lastNow !== null && context.now < state.lastNow)) return fail(state, 'invalid_time');
  if (!['explore', 'offering'].includes(context.phase)) return fail(state, 'round_inactive');
  if (typeof action.actionId !== 'string' || !action.actionId || action.actionId.length > 128) return fail(state, 'invalid_action_id');
  const receiptId = `${actorId ?? 'host'}:${action.actionId}`;
  if (state.recentActions.includes(receiptId)) return fail(state, 'duplicate_action');
  if (state.final.requested) return fail(state, 'already_complete');
  const internal = action.kind === 'tick' || action.kind === 'abort';
  if (internal ? context.hostTick !== true : (typeof actorId !== 'string' || !context.alivePlayers?.includes(actorId) || !point(context.playerPos))) return fail(state, 'missing_authority');
  const next = copy(state), events = [], consume = [], grant = [];
  const k = next.kitchen, a = next.altar;
  const take = itemId => {
    const qty = inventoryCount(context, actorId, itemId);
    if (!Number.isSafeInteger(qty) || qty < 1) return false;
    consume.push({ ownerId: actorId, itemId, qty: 1 }); return true;
  };
  const kitchenAnchor = state.anchors.kitchenSites.find(s => s.id === k.siteId);
  const atKitchen = () => kitchenAnchor && near(context.playerPos, kitchenAnchor);
  const atAltar = () => near(context.playerPos, state.anchors.altar);
  let reason;
  switch (action.kind) {
    case 'place_stove': {
      const site = state.anchors.kitchenSites.find(s => s.id === action.siteId);
      if (k.stove) reason = 'already_placed';
      else if (!site || !near(context.playerPos, site)) reason = 'out_of_range';
      else if (!take('stove_frame')) reason = 'missing_item';
      else { k.siteId = site.id; k.stove = true; }
      break;
    }
    case 'place_pot':
      if (!atKitchen()) reason = 'out_of_range';
      else if (k.pot) reason = 'already_placed';
      else if (!take('pot')) reason = 'missing_item';
      else k.pot = true;
      break;
    case 'add_fuel':
      if (!atKitchen()) reason = 'out_of_range';
      else if (k.fuel) reason = 'already_fueled';
      else if (!['firewood', 'charcoal'].includes(action.itemId)) reason = 'invalid_fuel';
      else if (!take(action.itemId)) reason = 'missing_item';
      else k.fuel = action.itemId;
      break;
    case 'light_stove':
      if (!atKitchen()) reason = 'out_of_range';
      else if (!k.pot || !k.fuel || k.lit) reason = 'not_ready';
      else if (!Number.isSafeInteger(inventoryCount(context, actorId, 'lighter')) || inventoryCount(context, actorId, 'lighter') < 1) reason = 'missing_item';
      else k.lit = true; // Lighter is reusable; fuel is already committed exactly once.
      break;
    case 'add_ingredient': {
      if (!atKitchen()) { reason = 'out_of_range'; break; }
      const allowed = k.stage === 'setup' ? next.recipe.stock : k.stage === 'assembly' ? next.recipe.garnish : [];
      if (!k.pot || !allowed.includes(action.itemId)) reason = 'wrong_stage';
      else if (k.ingredients.includes(action.itemId)) reason = 'already_added';
      else if (!take(action.itemId)) reason = 'missing_item';
      else k.ingredients.push(action.itemId);
      break;
    }
    case 'cook_start':
      if (!atKitchen()) reason = 'out_of_range';
      else if (!k.lit || !['setup', 'assembly'].includes(k.stage)) reason = 'not_ready';
      else if (!(k.stage === 'setup' ? next.recipe.stock : next.recipe.garnish).every(i => k.ingredients.includes(i))) reason = 'missing_ingredients';
      else { const stock = k.stage === 'setup'; k.stage = stock ? 'cooking' : 'finishing'; k.readyAt = context.now + (stock ? next.recipe.stockMs : next.recipe.assemblyMs); }
      break;
    case 'serve':
      if (!atKitchen()) reason = 'out_of_range';
      else if (k.stage !== 'ready' || k.served) reason = 'not_ready';
      else if (!take('bowl_set')) reason = 'missing_item';
      else { k.served = true; k.stage = 'served'; grant.push({ ownerId: actorId, itemId: 'mi_quang', qty: 1 }); }
      break;
    case 'place_altar':
      if (!atAltar()) reason = 'out_of_range';
      else if (!ALTAR_ITEMS.includes(action.itemId)) reason = 'invalid_item';
      else if (a.items.includes(action.itemId)) reason = 'already_placed';
      else if (action.itemId !== 'altar_table' && !a.items.includes('altar_table')) reason = 'table_required';
      else if (!take(action.itemId)) reason = 'missing_item';
      else a.items.push(action.itemId);
      break;
    case 'place_offering':
      if (!atAltar()) reason = 'out_of_range';
      else if (!['mi_quang', 'banh_bao'].includes(action.itemId)) reason = 'invalid_item';
      else if (!a.items.includes('offering_plate')) reason = 'plate_required';
      else if (action.itemId === 'mi_quang' && !k.served) reason = 'meal_not_cooked';
      else if (a.offerings.includes(action.itemId)) reason = 'already_placed';
      else if (!take(action.itemId)) reason = 'missing_item';
      else a.offerings.push(action.itemId);
      break;
    case 'ritual_start':
      if (!atAltar()) reason = 'out_of_range';
      else if (!isRitualReady(next)) reason = 'not_ready';
      else if (next.final.actorId) reason = 'already_holding';
      else next.final = { actorId, elapsed: 0, lastPulse: context.now, requested: false };
      break;
    case 'abort':
      next.final = { actorId: null, elapsed: 0, lastPulse: null, requested: false };
      break;
    case 'tick': {
      if ((k.stage === 'cooking' || k.stage === 'finishing') && context.now >= k.readyAt) {
        k.stage = k.stage === 'cooking' ? 'assembly' : 'ready'; k.readyAt = null;
        events.push({ kind: 'ritual_stage_ready', stage: k.stage });
      }
      const f = next.final;
      if (f.actorId) {
        // A host tick must observe continued input, presence, and health. Missing
        // observations or a stalled tick cancel the hold instead of awarding time.
        const gap = context.now - f.lastPulse;
        if (gap > MAX_HOLD_GAP || !context.alivePlayers?.includes(f.actorId) || !context.interactingActorIds?.includes(f.actorId) || !near(context.playerPositions?.[f.actorId], state.anchors.altar)) {
          next.final = { actorId: null, elapsed: 0, lastPulse: null, requested: false };
          events.push({ kind: 'ritual_interrupted' });
        } else {
          f.elapsed += gap; f.lastPulse = context.now;
          if (f.elapsed >= next.recipe.ritualMs) {
            f.requested = true;
            events.push({ kind: 'won_requested', eventId: `ritual:${context.roundId}`, actorId: f.actorId });
          }
        }
      }
      break;
    }
    default: reason = 'unsupported_action';
  }
  if (reason) return fail(state, reason);
  next.roundId = context.roundId; next.lastNow = context.now; next.revision++;
  next.recentActions = [...state.recentActions.slice(-255), receiptId];
  return { accepted: true, state: next, events, consume, grant };
}
export function isRitualReady(state) {
  return ALTAR_ITEMS.every(i => state.altar.items.includes(i)) && ['mi_quang', 'banh_bao'].every(i => state.altar.offerings.includes(i));
}
export function ritualSnapshot(state) {
  const { recentActions, seed, ...visible } = state;
  return copy(visible); // Host receipt cache/seed never need broadcasting to renderers.
}

export function getObjectives(state, economy) {
  const k = state.kitchen, a = state.altar;
  const kitchen = [];
  if (!k.stove) kitchen.push({ kind: 'place_stove', itemId: 'stove_frame', label: 'Dựng bếp tại điểm nấu' });
  else {
    if (!k.pot) kitchen.push({ kind: 'place_pot', itemId: 'pot', label: 'Đặt nồi lên bếp' });
    if (!k.fuel) kitchen.push({ kind: 'add_fuel', alternatives: ['firewood', 'charcoal'], label: 'Thêm củi hoặc than' });
    if (k.pot && k.fuel && !k.lit) kitchen.push({ kind: 'light_stove', itemId: 'lighter', label: 'Châm bếp bằng bật lửa' });
    const required = k.stage === 'setup' ? state.recipe.stock : k.stage === 'assembly' ? state.recipe.garnish : [];
    for (const itemId of required.filter(i => !k.ingredients.includes(i))) kitchen.push({ kind: 'add_ingredient', itemId, label: INGREDIENT_LABELS[itemId] });
    if (k.lit && ['setup', 'assembly'].includes(k.stage) && required.every(i => k.ingredients.includes(i))) kitchen.push({ kind: 'cook_start', label: k.stage === 'setup' ? 'Nấu tôm thịt và nước dùng' : 'Hoàn thiện tô mì' });
    if (['cooking', 'finishing'].includes(k.stage)) kitchen.push({ kind: 'wait', readyAt: k.readyAt, label: 'Đang nấu — có thể tiếp tục dựng bàn thờ' });
    if (k.stage === 'ready') kitchen.push({ kind: 'serve', itemId: 'bowl_set', label: 'Múc mì vào tô để mang dâng' });
  }
  const altar = [];
  for (const itemId of (a.items.includes('altar_table') ? ALTAR_ITEMS : ['altar_table']).filter(i => !a.items.includes(i))) altar.push({ kind: 'place_altar', itemId, label: ALTAR_LABELS[itemId] });
  if (a.items.includes('offering_plate')) for (const itemId of ['mi_quang', 'banh_bao'].filter(i => !a.offerings.includes(i))) altar.push({ kind: 'place_offering', itemId, label: itemId === 'mi_quang' ? 'Dâng mì Quảng tôm thịt' : 'Dâng bánh bao đã mua' });
  return { kitchen: { stage: k.stage, complete: k.served, steps: kitchen }, altar: { complete: ALTAR_ITEMS.every(i => a.items.includes(i)), steps: altar }, final: { ready: isRitualReady(state), holdingActorId: state.final.actorId, progress: Math.min(1, state.final.elapsed / state.recipe.ritualMs), requested: state.final.requested, label: 'Giữ tương tác tại bàn thờ; cảnh giác ma đang đuổi' } };
}
const INGREDIENT_LABELS = { bottled_water: 'Thêm nước uống', pork: 'Thêm thịt heo', shrimp: 'Thêm tôm', seasoning: 'Nêm nước dùng', rice_noodles: 'Thêm sợi mì Quảng', herbs: 'Thêm rau sống', peanuts: 'Rắc đậu phộng', sesame_cracker: 'Thêm bánh tráng mè' };
const ALTAR_LABELS = { altar_table: 'Dựng bàn thờ trước Cầu Rồng', incense: 'Đặt hương', candles: 'Đặt nến', flowers: 'Đặt hoa', offering_plate: 'Đặt đĩa lễ' };
