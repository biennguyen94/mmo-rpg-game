// Cửa hàng Tiến Lên (port TienLen.Shop): Sảnh → 🛍 Cửa hàng, mua mặt sau lá bài + bàn chơi bằng vàng, Dùng;
// bàn chơi đổi hình; mặt sau bài của mình hiện ở ghế khi người khác ngồi cùng bàn.
// Chạy: node e2e/tl_shop.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, shot } from './lib.mjs';

const R = reporter('tl_shop');
const browser = await launch();
const adm = await adminSession(browser);
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const B = await newPlayer(browser, { cls: 'elf' });
await adm.admin('add_gold', A.name, { amount: 5000000 });
await A.page.waitForFunction(() => window.__hl.player().gold >= 5000000, null, { timeout: 8000 }).catch(() => null);
const gold0 = (await player(A.page)).gold;

await A.page.click('#tabs [data-tab="menu"]');
await A.page.click('[data-menu="tienlen"]');
await A.page.waitForSelector('[data-tl="shop"]', { timeout: 8000 });
await A.page.click('[data-tl="shop"]');
await A.page.waitForSelector('[data-tl="shop-buy"][data-id="rong_vang"]', { timeout: 8000 }).catch(() => null);
R.check('cửa hàng: mặt sau lá bài + bàn chơi', (await A.page.$$('.tl-shop-item')).length >= 18);
await A.page.click('[data-tl="shop-buy"][data-id="rong_vang"]');
await A.page.waitForSelector('[data-tl="shop-equip"][data-id="rong_vang"]', { timeout: 8000 }).catch(() => null);
await A.page.click('[data-tl="shop-equip"][data-id="rong_vang"]');
await A.page.click('[data-tl="shop-buy"][data-id="tet"]');
await A.page.waitForSelector('[data-tl="shop-equip"][data-id="tet"]', { timeout: 8000 }).catch(() => null);
await A.page.click('[data-tl="shop-equip"][data-id="tet"]');
await A.page.waitForTimeout(600);
const gold1 = (await player(A.page)).gold;
R.check('mua trừ vàng (1.500.000 + 800.000)', gold0 - gold1 === 2300000, JSON.stringify([gold0, gold1]));
await shot(A.page, 'tl-shop.png');

// mở bàn, B ngồi cùng: B thấy mặt sau Rồng vàng ở ghế A; A thấy bàn Tết
await A.page.click('[data-tl="lobby"]');
await A.page.waitForSelector('[data-tl-form="create"]', { timeout: 8000 });
await A.page.fill('[data-tl-form="create"] input[name="stake"]', '0');
await A.page.click('[data-tl-form="create"] button');
await A.page.waitForFunction(() => window.TL.state().screen === 'table', null, { timeout: 8000 });
const id = (await A.page.evaluate(() => window.TL.state())).roomId;
await B.page.click('#tabs [data-tab="menu"]');
await B.page.click('[data-menu="tienlen"]');
await B.page.waitForSelector(`[data-tl="join"][data-id="${id}"]`, { timeout: 8000 });
await B.page.click(`[data-tl="join"][data-id="${id}"]`);
await B.page.waitForFunction(() => window.TL.state().screen === 'table', null, { timeout: 8000 });
await A.page.waitForTimeout(800);
await A.page.click('[data-tl="start"]');
await B.page.waitForFunction(() => { const v = window.TL.state().view; return v && v.status === 'playing'; }, null, { timeout: 8000 });
await B.page.waitForTimeout(600);
R.check('B thấy mặt sau Rồng vàng ở ghế A', !!(await B.page.$('.tl-backs .back-rong_vang')));
R.check('A thấy bàn Tết', !!(await A.page.$('.tl-felt.felt-tet')));
await shot(A.page, 'tl-shop-table.png');
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
