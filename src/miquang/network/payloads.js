import { payloadSchema, positiveInt, nonnegativeInt, validId, isItemId, WIRE_LIMITS } from './validation.js';

// Wire fields aligned with the published owner adapters. Override caps only to
// agree with an approved catalog; prices/availability/proximity remain reducers'.
export function createPayloadValidators({ maxPrice = 1_000_000, maxQuantity = 20, maxTransfer = 10_000_000 } = {}) {
  if (!positiveInt(maxPrice, WIRE_LIMITS.price) || !positiveInt(maxQuantity, WIRE_LIMITS.qty) || !positiveInt(maxTransfer, WIRE_LIMITS.price)) throw Error('invalid-payload-limits');
  const qty = (v) => positiveInt(v, maxQuantity), price = (v) => positiveInt(v, maxPrice);
  const economic = (fields, optional = {}) => payloadSchema({ expectedRevision: nonnegativeInt, ...fields }, optional);
  const cash = economic({}, { cashSiteId: validId, dropId: validId });
  return Object.freeze({
    cash_pickup: (a) => cash(a) && Object.hasOwn(a, 'cashSiteId') !== Object.hasOwn(a, 'dropId'),
    shop_buy: economic({ shopId: validId, itemId: isItemId, qty }),
    vendor_buy: economic({ shopId: validId, itemId: (v) => v === 'banh_bao', qty }),
    offer_water: economic({ touristId: validId, price }, { confirmRisk: (v) => typeof v === 'boolean' }),
    trade_reply: economic({ touristId: validId, offerId: validId, reply: (v) => ['accept', 'reject'].includes(v) }),
    drop_item: economic({ itemId: isItemId, qty }),
    take_item: economic({ dropId: validId, qty }),
    transfer_cash: economic({ recipientId: validId, amount: (v) => positiveInt(v, maxTransfer) }),
    place_stove: payloadSchema({ siteId: validId }),
    place_pot: payloadSchema({}),
    add_fuel: payloadSchema({ itemId: (v) => ['firewood', 'charcoal'].includes(v) }),
    light_stove: payloadSchema({}),
    add_ingredient: payloadSchema({ itemId: (v) => ['bottled_water','rice_noodles','pork','shrimp','seasoning','herbs','peanuts','sesame_cracker'].includes(v) }),
    cook_start: payloadSchema({}),
    serve: payloadSchema({}),
    place_altar: payloadSchema({ itemId: (v) => ['altar_table','incense','candles','flowers','offering_plate'].includes(v) }),
    place_offering: payloadSchema({ itemId: (v) => ['mi_quang','banh_bao'].includes(v) }),
    ritual_start: payloadSchema({}),
    vendor_stop: payloadSchema({}),
  });
}
