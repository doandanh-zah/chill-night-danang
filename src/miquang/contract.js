// Cross-session contract, revision 2. Coordinator owns this file.
export const MIQUANG_VERSION = 'cnd-mi-quang-2';
export const CONTRACT_REVISION = 2;
export const TEAM_LIVES = 3;
export const LIFE_EVENT_LIMIT = TEAM_LIVES;
export const LIFE_EVENT_REASONS = Object.freeze(['ghost_capture','tourist_overprice','convoy_hit']);
export const INVENTORY_SLOTS = 6;
export const ITEM_IDS = Object.freeze([
  'bottled_water','rice_noodles','pork','shrimp','seasoning','herbs','peanuts','sesame_cracker',
  'pot','bowl_set','firewood','charcoal','stove_frame','lighter',
  'altar_table','incense','candles','flowers','offering_plate','banh_bao','mi_quang'
]);
export const ACTION_KINDS = Object.freeze([
  'cash_pickup','shop_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash',
  'place_stove','add_fuel','place_pot','add_ingredient','light_stove','cook_start','serve',
  'place_altar','place_offering','ritual_start','vendor_stop','vendor_buy'
]);
export const RUN_PHASES = Object.freeze(['explore','offering','won','lost']);
