// Standalone DOM fixture, headless Chromium with GPU disabled. No whole-game render.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
const { chromium } = await import(process.env.MIQUANG_PLAYWRIGHT_MODULE || 'playwright');
const repo = resolve(import.meta.dirname, '..');
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Economy DOM CPU fixture</title><body style="margin:0"><main></main><script type="module">
import { createEconomy, reduceEconomy, applyInventoryTransaction, economySnapshot } from '/src/miquang/economy/index.js';
import { createEconomyView } from '/src/miquang/economy/ui.js';
let state = createEconomy({seed:'ui-fixture',playerIds:['p0'],roundId:'ui_round'}), now=0,seq=0,touristId='fixture_tourist_1';
state=applyInventoryTransaction(state,{give:[{ownerId:'p0',itemId:'bottled_water',qty:3}]}).state;
function context(){return {now:now+=250,roundId:'ui_round',playerPos:{x:0,z:0},alivePlayers:['p0'],nearShopIds:['fixture_drinks'],nearTouristIds:Object.keys(state.tourists),nearDropIds:Object.keys(state.cashSites),dropSiteId:state.recoverySiteId}}
for(const cashSiteId of Object.keys(state.cashSites))state=reduceEconomy(state,'p0',{kind:'cash_pickup',cashSiteId,roundId:'ui_round',expectedRevision:state.revision,actionId:'init_'+ ++seq},context()).state;
window.lifeRequests=[];
const view=createEconomyView({mount:document.querySelector('main'),actorId:'p0',nextActionId:()=> 'ui_'+ ++seq,sendAction(action){
const result=reduceEconomy(state,'p0',action,context());if(result.accepted)state=result.state;window.lifeRequests.push(...result.events.filter(e=>e.type==='life_loss_requested'));render();view.result(result);}});
function render(){view.update(economySnapshot(state),{shopId:'fixture_drinks',touristId});}
window.pickTourist=id=>{touristId=id;render()};window.getState=()=>economySnapshot(state);window.refresh=render;window.teardown=()=>view.dispose();render();
</script></body></html>`;
const server = createServer(async (req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html); return; }
  const target = resolve(repo, `.${new URL(req.url, 'http://localhost').pathname}`);
  if (!target.startsWith(repo + sep) || !target.endsWith('.js')) { res.writeHead(404).end(); return; }
  try { res.setHeader('content-type', 'text/javascript'); res.end(await readFile(target)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
    const page = await browser.newPage({ viewport });
    const errors = []; page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const price = page.getByRole('textbox', { name: 'Giá bán một chai nước, đơn vị đồng' });
    await price.fill('1e4'); await price.press('Enter');
    assert.match(await page.getByRole('alert').innerText(), /Nhập số nguyên/);
    await price.fill('50000'); await price.press('Enter');
    await page.getByRole('button', { name: 'Từ chối', exact: true }).focus();
    await page.evaluate(() => refresh());
    assert.equal(await page.getByRole('button', { name: 'Từ chối', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.getByRole('button', { name: 'Từ chối', exact: true }).click();
    assert.equal(await page.evaluate(() => getState().wallets.p0), 15000);
    await page.evaluate(() => pickTourist('fixture_tourist_2'));
    await price.fill('50000'); await price.press('Enter');
    await page.getByRole('button', { name: 'Đồng ý bán', exact: true }).click();
    assert.ok(await page.evaluate(() => getState().wallets.p0 > 15000));
    await page.evaluate(() => pickTourist('fixture_tourist_3'));
    await price.fill('60001'); await price.press('Enter');
    assert.equal(await page.evaluate(() => lifeRequests.length), 0);
    assert.equal(await page.getByRole('button', { name: 'Hủy chào giá', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.getByRole('button', { name: 'Hủy chào giá', exact: true }).click();
    assert.equal(await page.evaluate(() => lifeRequests.length), 0);
    await price.press('Enter');
    await page.getByRole('button', { name: 'Chấp nhận mất 1 mạng chung và chào giá', exact: true }).click();
    assert.equal(await page.evaluate(() => lifeRequests.length), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.ok(await page.getByRole('button', { name: 'Mua 1', exact: true }).evaluate(el => el.getBoundingClientRect().height >= 44));
    await page.getByRole('button', { name: 'Mua 1', exact: true }).click();
    assert.equal(await page.evaluate(() => getState().inventories.p0.bottled_water), 3);
    await page.evaluate(() => teardown());
    assert.equal(await page.locator('.mq-economy').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS standalone DOM: 1280px + 360px; keyboard input, counter accept/reject, risk confirm/cancel, shared-life request, buy, touch targets, no horizontal overflow, teardown. GPU disabled; no game/network/chase claim.');
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
