import { INVENTORY_SLOTS, MIQUANG_VERSION } from '../contract.js';
import { LIMITS } from './catalog.js';
import { validId } from './inventory.js';

export const formatGameCash = amount => `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
export const PRICE_HELP = 'Giá trong trò chơi. Khách thường trả 9.000–15.000 đ/chai; có thể trả giá. Chào trên 60.000 đ sẽ mất 1 mạng CHUNG của đội.';

export function parseOfferPrice(text) {
  if (typeof text !== 'string' || text.length > 7 || !/^[1-9][0-9]*$/.test(text)) return { accepted: false, reason: 'invalid_price' };
  const price = Number(text);
  return Number.isSafeInteger(price) && price <= LIMITS.price
    ? { accepted: true, price, risky: price > LIMITS.riskyAbove }
    : { accepted: false, reason: 'invalid_price' };
}

export const REASON_TEXT = Object.freeze({
  invalid_price: 'Nhập số nguyên từ 1 đến 1.000.000 đ, không dùng dấu chấm hoặc ký hiệu.',
  insufficient_cash: 'Chưa đủ tiền. Nhặt tiền gần quầy nước hoặc bán thêm nước.',
  inventory_full: 'Túi đã đủ 6 loại đồ. Đặt đồ vào bếp/bàn thờ hoặc thả tại điểm thu hồi.',
  stack_full: 'Chồng đồ đã đủ 20 món.', missing_item: 'Bạn không còn món đồ này.',
  out_of_stock: 'Quán tạm hết hàng; hàng được bổ sung trong tối đa 45 giây.',
  not_near_shop: 'Hãy đến gần quán.', not_near_tourist: 'Hãy đến gần khách.',
  not_near_drop: 'Hãy đến gần đồ cần nhặt.', vendor_not_stopped: 'Chặn xe bánh bao và đợi xe dừng trước khi mua.',
  tourist_busy: 'Khách đang trả giá với một đồng đội.', tourist_cooldown: 'Khách đang nghỉ; hãy tìm khách khác.',
  offer_unavailable: 'Lời trả giá đã hết hạn hoặc đã được xử lý.',
  stale_revision: 'Thông tin vừa thay đổi. Thử lại sau khi cập nhật.', cooldown: 'Chờ một chút trước thao tác tiếp theo.',
  replay: 'Thao tác này đã được xử lý.', cash_unavailable: 'Tiền đã được nhặt; tối đa 45 giây sẽ xuất hiện lại.',
  drop_unavailable: 'Đồ đã được người khác nhặt.', wallet_full: 'Ví đã đạt giới hạn.',
  resource_limit: 'Đội đã có đủ số lượng tối đa. Hãy dùng hoặc thu hồi đồ đang có.',
  invalid_transfer: 'Kiểm tra đồng đội nhận tiền và số tiền nguyên dương.',
  risk_confirmation_required: 'Cần xác nhận việc mất 1 mạng chung trước khi chào giá này.',
  invalid_host_context: 'Không thể tương tác lúc này. Hãy chờ trạng thái từ chủ phòng.',
  send_failed: 'Chưa gửi được thao tác. Kiểm tra kết nối với chủ phòng rồi thử lại.',
});

export function getEconomyViewModel(snapshot, actorId) {
  if (!snapshot || !Object.hasOwn(snapshot.wallets, actorId)) return null;
  const slots = Object.entries(snapshot.inventories[actorId]).map(([itemId, qty]) => ({ itemId, qty, label: snapshot.items[itemId].label }));
  while (slots.length < INVENTORY_SLOTS) slots.push(null);
  return {
    wallet: snapshot.wallets[actorId], walletText: formatGameCash(snapshot.wallets[actorId]), slots,
    shops: Object.values(snapshot.shops).map(shop => ({ ...shop, products: Object.entries(shop.stock).map(([itemId, stock]) =>
      ({ itemId, stock, label: snapshot.items[itemId].label, price: snapshot.items[itemId].price })) })),
    offers: Object.values(snapshot.tourists).filter(tourist => tourist.offer?.actorId === actorId)
      .map(tourist => ({ touristId: tourist.id, ...tourist.offer })),
    priceHelp: PRICE_HELP,
  };
}

// S02 can use this adapter with its existing HUD, keyboard and touch layout.
// sendAction routes intentions to the host. It MUST NOT grant goods or change lives locally.
export function createEconomyUI({ actorId, sendAction, nextActionId }) {
  if (!validId(actorId) || typeof sendAction !== 'function' || typeof nextActionId !== 'function') throw new TypeError('Missing UI hooks');
  let snapshot = null;
  let risk = null;
  let disposed = false;
  const riskFingerprint = (view, touristId) => view ? JSON.stringify([
    view.roundId, view.wallets[actorId], view.inventories[actorId], view.tourists[touristId],
  ]) : null;
  const submit = (payload, expectedRevision = snapshot?.revision) => {
    if (disposed || !snapshot?.roundId) return { accepted: false, reason: 'unavailable' };
    const actionId = nextActionId();
    if (!validId(actionId)) return { accepted: false, reason: 'invalid_action_id' };
    const action = { ...payload, version: MIQUANG_VERSION, roundId: snapshot.roundId, expectedRevision, actionId };
    try { sendAction(action); } catch { return { accepted: false, reason: 'send_failed' }; }
    return { accepted: true, action };
  };
  return {
    update(next) { if (!disposed) { snapshot = next; if (risk && risk.fingerprint !== riskFingerprint(next, risk.touristId)) risk = null; } },
    model() { return snapshot && !disposed ? getEconomyViewModel(snapshot, actorId) : null; },
    buy(shopId, itemId, qty = 1) {
      return submit({ kind: snapshot?.shops[shopId]?.kind === 'vendor' ? 'vendor_buy' : 'shop_buy', shopId, itemId, qty });
    },
    offer(touristId, text) {
      const parsed = parseOfferPrice(text);
      if (!parsed.accepted) return parsed;
      if (parsed.risky) {
        risk = { touristId, price: parsed.price, revision: snapshot?.revision, roundId: snapshot?.roundId,
          fingerprint: riskFingerprint(snapshot, touristId) };
        return { accepted: false, needsConfirmation: true, reason: 'risk_confirmation_required',
          message: `Chào ${formatGameCash(parsed.price)} sẽ làm CẢ ĐỘI mất 1 mạng chung. Vẫn chào giá?` };
      }
      risk = null;
      return submit({ kind: 'offer_water', touristId, price: parsed.price });
    },
    confirmRisk() {
      if (!risk || risk.roundId !== snapshot?.roundId || risk.fingerprint !== riskFingerprint(snapshot, risk.touristId)) return { accepted: false, reason: 'stale_revision' };
      const pending = risk;
      risk = null;
      // Preserve the revision at which the player saw this quote. Never silently
      // rebase a pending confirmation to a newer host snapshot.
      return submit({ kind: 'offer_water', touristId: pending.touristId, price: pending.price, confirmRisk: true }, pending.revision);
    },
    cancelRisk() { risk = null; },
    hasRiskConfirmation() { return !!risk; },
    reply(touristId, offerId, reply) { return submit({ kind: 'trade_reply', touristId, offerId, reply }); },
    drop(itemId, qty = 1) { return submit({ kind: 'drop_item', itemId, qty }); },
    take(dropId, qty = 1) { return submit({ kind: 'take_item', dropId, qty }); },
    pickup(cashSiteId) { return submit({ kind: 'cash_pickup', cashSiteId }); },
    recoverCash(dropId) { return submit({ kind: 'cash_pickup', dropId }); },
    transfer(recipientId, amount) { return submit({ kind: 'transfer_cash', recipientId, amount }); },
    dispose() { disposed = true; snapshot = null; risk = null; },
  };
}

// Optional accessible native DOM adapter. No global CSS, scene, assets or input ownership.
export function createEconomyView({ mount, actorId, sendAction, nextActionId }) {
  const doc = mount?.ownerDocument;
  if (!doc) throw new TypeError('An owned UI mount is required');
  const ui = createEconomyUI({ actorId, sendAction, nextActionId });
  const root = doc.createElement('section');
  root.setAttribute('aria-label', 'Mua bán và túi đồ');
  const style = doc.createElement('style');
  style.textContent = '.mq-economy{font:16px/1.5 system-ui;color:#f8f4e8;background:#18201e;padding:16px;max-width:480px;box-sizing:border-box;max-height:80dvh;overflow:auto}.mq-economy button,.mq-economy input{font:inherit;min-height:44px;margin:4px;padding:8px;max-width:100%;box-sizing:border-box}.mq-economy button{cursor:pointer}.mq-economy :focus-visible{outline:3px solid #f8ca73;outline-offset:2px}.mq-economy label{display:block}.mq-economy ul{padding-left:24px}.mq-economy [role=alert]{color:#ffcc9a}.mq-economy [hidden]{display:none}';
  root.className = 'mq-economy';
  const title = doc.createElement('h2'); title.textContent = 'Ví và túi đồ';
  const wallet = doc.createElement('p');
  const inventory = doc.createElement('ul');
  const shopArea = doc.createElement('div');
  const dealArea = doc.createElement('div');
  const status = doc.createElement('p'); status.setAttribute('role', 'status');
  const error = doc.createElement('p'); error.setAttribute('role', 'alert');
  const riskArea = doc.createElement('div'); riskArea.hidden = true;
  const feedback = result => {
    if (result.needsConfirmation) {
      error.textContent = '';
      price.removeAttribute('aria-invalid');
      riskArea.hidden = false;
      riskText.textContent = result.message;
      cancel.focus();
    } else {
      error.textContent = result.accepted ? '' : (REASON_TEXT[result.reason] || 'Chưa thể thực hiện thao tác.');
      if (result.reason === 'invalid_price') price.setAttribute('aria-invalid', 'true');
      else price.removeAttribute('aria-invalid');
      if (result.accepted) status.textContent = 'Đã gửi. Đang chờ chủ phòng xác nhận.';
    }
  };
  const button = (label, callback, parent) => {
    const element = doc.createElement('button'); element.type = 'button'; element.textContent = label;
    element.addEventListener('click', () => callback()); parent.append(element); return element;
  };
  const riskText = doc.createElement('p'); riskArea.append(riskText);
  const cancel = button('Hủy chào giá', () => { ui.cancelRisk(); riskArea.hidden = true; price.focus(); }, riskArea);
  button('Chấp nhận mất 1 mạng chung và chào giá', () => { feedback(ui.confirmRisk()); riskArea.hidden = true; price.focus(); }, riskArea);
  const label = doc.createElement('label'); label.textContent = 'Giá bán một chai nước (đ)';
  const price = doc.createElement('input'); price.type = 'text'; price.inputMode = 'numeric'; price.pattern = '[0-9]*'; price.maxLength = 7;
  price.setAttribute('aria-label', 'Giá bán một chai nước, đơn vị đồng');
  label.append(price);
  const help = doc.createElement('p'); help.textContent = PRICE_HELP;
  const form = doc.createElement('form'); form.noValidate = true; form.append(label, help);
  const submit = doc.createElement('button'); submit.type = 'submit'; submit.textContent = 'Chào giá'; form.append(submit);
  let selection = {};
  form.addEventListener('submit', event => { event.preventDefault(); feedback(ui.offer(selection.touristId, price.value)); });
  dealArea.append(form);
  const counterArea = doc.createElement('div'); dealArea.append(counterArea);
  root.append(style, title, wallet, inventory, shopArea, dealArea, riskArea, status, error);
  mount.append(root);
  let lastRenderKey;
  let counterText = null;
  return {
    update(snapshot, { shopId = null, touristId = null } = {}) {
      ui.update(snapshot);
      if (selection.touristId !== touristId) { ui.cancelRisk(); riskArea.hidden = true; }
      selection = { shopId, touristId };
      if (!ui.hasRiskConfirmation()) riskArea.hidden = true;
      const model = ui.model();
      if (!model) { root.hidden = true; return; }
      root.hidden = false;
      const offer = model.offers.find(entry => entry.touristId === touristId);
      const shop = model.shops.find(entry => entry.id === shopId);
      const renderKey = JSON.stringify([snapshot.roundId, model.wallet, model.slots, shop, offer, selection]);
      const changed = renderKey !== lastRenderKey;
      lastRenderKey = renderKey;
      const counterLabel = offer ? `Khách trả ${formatGameCash(offer.counterPrice)}. Còn ${Math.max(0, Math.ceil((offer.expiresAt - snapshot.now) / 1000))} giây.` : '';
      if (!changed) { if (counterText) counterText.textContent = counterLabel; return; }
      wallet.textContent = `Ví: ${model.walletText} · Túi ${model.slots.filter(Boolean).length}/6 loại đồ`;
      inventory.replaceChildren();
      for (const slot of model.slots) {
        const row = doc.createElement('li'); row.textContent = slot ? `${slot.label} × ${slot.qty}` : 'Ô trống';
        if (slot) button('Thả 1', () => feedback(ui.drop(slot.itemId)), row);
        inventory.append(row);
      }
      shopArea.replaceChildren();
      if (shop) for (const item of shop.products) {
        const row = doc.createElement('p'); row.textContent = `${item.label} · ${formatGameCash(item.price)} · Còn ${item.stock}`;
        const buy = button('Mua 1', () => feedback(ui.buy(shopId, item.itemId)), row);
        buy.disabled = item.stock < 1 || model.wallet < item.price; shopArea.append(row);
      }
      dealArea.hidden = !touristId;
      counterArea.replaceChildren();
      form.hidden = !!offer;
      counterText = null;
      if (offer) {
        counterText = doc.createElement('p'); counterText.textContent = counterLabel;
        counterArea.append(counterText);
        button('Đồng ý bán', () => feedback(ui.reply(touristId, offer.id, 'accept')), counterArea);
        button('Từ chối', () => feedback(ui.reply(touristId, offer.id, 'reject')), counterArea);
      }
    },
    result(result) {
      feedback(result);
      if (result.accepted) status.textContent = 'Chủ phòng đã xác nhận thao tác.';
    },
    dispose() { ui.dispose(); root.remove(); },
  };
}
