// Cửa hàng Tiến Lên (port TienLen.Shop): Sảnh → 🛍 Cửa hàng, mua mặt sau lá bài bằng vàng, Dùng (Cổ điển có sẵn);
// mặt bàn do quản trị đặt (không bán); mặt sau bài của mình hiện ở ghế khi người khác ngồi cùng bàn; nút sáng / tối.
// Chạy: node e2e/tl_shop.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, shot } from './lib.mjs';

const R = reporter('tl_shop');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' })); // sòng bài chỉ mở khi quản trị mở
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
R.check('cửa hàng: chỉ mặt sau lá bài (13, có 4 mặt sau Tết), Heo đất có sẵn đang dùng, Cổ điển có sẵn', (await A.page.$$('.tl-shop-item')).length === 13 && !(await A.page.$('[data-tl="shop-buy"][data-id="classic"]')) && !(await A.page.$('[data-tl="shop-buy"][data-id="heo_dat"]')) && !(await A.page.$('[data-tl="shop-equip"][data-id="heo_dat"]')) && !(await A.page.$('[data-id="tet"]')));
await A.page.click('[data-tl="shop-buy"][data-id="rong_vang"]');
await A.page.waitForSelector('[data-tl="shop-equip"][data-id="rong_vang"]', { timeout: 8000 }).catch(() => null);
await A.page.click('[data-tl="shop-equip"][data-id="rong_vang"]');
await A.page.waitForTimeout(600);
const gold1 = (await player(A.page)).gold;
R.check('mua trừ vàng (1.500.000)', gold0 - gold1 === 1500000, JSON.stringify([gold0, gold1]));
const t = await adm.page.evaluate(() => window.Net.admin('tienlen_table', { id: 'tet' }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị đặt mặt bàn Tết', t.tienlen_table === 'tet', t.msg);
// nút sáng / tối: Theo máy → Sáng → Tối
await A.page.click('[data-tl="theme"]');
const th = await A.page.evaluate(() => document.getElementById('tl-root').dataset.tlTheme);
R.check('nút sáng / tối: bấm sang Sáng', th === 'light', th);
await shot(A.page, 'tl-shop-light.png');
await A.page.click('[data-tl="theme"]');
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
R.check('mặt sau có biểu tượng giữa lá (như repo): 🐉 Rồng vàng', (await B.page.$eval('.tl-backs .back-rong_vang', (e) => e.textContent)).includes('🐉'));
const deco = await A.page.evaluate(() => { const o = document.querySelector('.tl-oval.felt-tet'); if (!o) return null; const a = getComputedStyle(o, '::after'); const r = o.getBoundingClientRect(); return { c: a.content, pos: a.position, left: a.left, bottom: a.bottom, w: r.width }; });
R.check('mặt bàn Tết có hình trang trí bên trong bàn (🧧 🌸)', !!deco && deco.c.includes('🧧') && deco.left !== 'auto', JSON.stringify(deco));
R.check('A, B đều thấy bàn Tết (quản trị đặt)', !!(await A.page.$('.tl-felt.felt-tet')) && !!(await B.page.$('.tl-felt.felt-tet')));
await adm.page.evaluate(() => window.Net.admin('tienlen_table', { id: 'felt' }).catch(() => null));
await shot(A.page, 'tl-shop-table.png');
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
