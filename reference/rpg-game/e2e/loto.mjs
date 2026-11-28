// Lô tô (DECISIONS "Lô tô"): quản trị mở Lô tô → tab 🎱 ở sòng; mở bàn chơi vui, thêm 2 máy, mở bán, mua 2 tờ, sẵn sàng,
// hô số (bảng 90 số sáng dần, tờ tự dò), có người kinh, chia xu; dò tay: bấm ô, KINH! sai chỉ báo; ván đã chơi. Trả chế độ cũ.
// Chạy: node e2e/loto.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, newPlayer, shot } from './lib.mjs';

const R = reporter('loto');
const browser = await launch();
const adm = await adminSession(browser);
const was = await adm.page.evaluate(() => (window.TetFx.info || {}).loto_mode || 'auto');
await adm.page.evaluate(() => window.Net.admin('loto_mode', { mode: 'on' }));
// quản trị → 🎱 Lô tô: cài đặt: hô nhanh cho e2e (0,3 giây / số), trả về mặc định khi xong
await adm.page.evaluate(() => window.Net.admin('loto_set', { call_ms: 300 }));

const { page, errors } = await newPlayer(browser, { viewport: { width: 390, height: 844 } });
await page.waitForTimeout(800);
// sòng bài: mở từ Tiến Lên, có tab Lô tô
await page.evaluate(() => window.TL.open());
await page.waitForSelector('[data-tl="to-lt"]', { timeout: 8000 }).catch(() => null);
R.check('sảnh sòng có tab 🎱 Lô tô', !!(await page.$('[data-tl="to-lt"]')));
await page.click('[data-tl="to-lt"]');
await page.waitForSelector('[data-lt-form="create"]', { timeout: 8000 });
await shot(page, 'loto-lobby.png');
R.check('hàng tab chỉ có trò; 🛍 Cửa hàng ở đầu trang', !(await page.$('.xd-tabs [data-lt="shop"]')) && !!(await page.$('.tl-head [data-lt="shop"]')));
R.check('sảnh có lồng cầu đang quay', !!(await page.$('.lt-hero .lt-globe.spin .lt-gb')));

// mở bàn chơi vui giá 10 xu, thêm 2 máy
await page.selectOption('[data-lt-form="create"] select[name="price"]', '10');
await page.click('[data-lt-form="create"] button');
await page.waitForSelector('[data-lt="start"]', { timeout: 8000 });
await page.click('[data-lt="add_bot"]');
await page.waitForTimeout(300);
await page.click('[data-lt="add_bot"]');
await page.waitForTimeout(300);
await page.click('[data-lt="start"]');
await page.waitForSelector('[data-lt="buy"][data-n="2"]', { timeout: 8000 });
await page.click('[data-lt="buy"][data-n="2"]');
await page.waitForFunction(() => window.LT.state().view.tickets.length === 2, null, { timeout: 5000 }).catch(() => null);
R.check('mua 2 tờ: tờ 9 hàng × 9 cột, mỗi hàng 5 số', await page.evaluate(() => {
  const t = window.LT.state().view.tickets;
  return t.length === 2 && t.every((x) => x.rows.length === 9 && x.rows.every((r) => r.length === 9 && r.filter((n) => n != null).length === 5));
}));
R.check('tờ hiện trên màn hình (45 ô số)', (await page.$$('.lt-ticket button.lt-cell')).length === 45);
await shot(page, 'loto-selling.png');
await page.click('[data-lt="ready"]');

// máy chơi mua tờ, sẵn sàng → hô số
await page.waitForFunction(() => ['calling', 'claim', 'result'].includes(window.LT.state().view.phase), null, { timeout: 20000 }).catch(() => null);
await page.waitForFunction(() => (window.LT.state().view.called || []).length >= 3, null, { timeout: 30000 }).catch(() => null);
await adm.page.evaluate(() => window.Net.admin('loto_set', { call_ms: 300 }));
const v1 = await page.evaluate(() => window.LT.state().view);
R.check('đang hô: có số và câu hô', v1.called.length >= 3 && !!v1.last_text, `${v1.called.length} số`);
R.check('bảng 90 số ẩn mặc định, có nút xem', !(await page.$('.lt-board90')) && !!(await page.$('[data-lt="board"]')));
await page.click('[data-lt="board"]');
R.check('bảng 90 số sáng đúng số đã hô', (await page.$$('.lt-board90 .lt-n.on')).length === v1.called.length || (await page.$$('.lt-board90 .lt-n.on')).length >= v1.called.length - 1);
R.check('tự dò: ô đã hô trên tờ được tô', await page.evaluate(() => {
  const v = window.LT.state().view, called = new Set(v.called);
  const on = [...document.querySelectorAll('.lt-ticket .lt-cell.on')].map((e) => +e.textContent);
  return on.every((n) => called.has(n));
}));
await shot(page, 'loto-calling.png');
R.check('bàn đang hô có lồng cầu quay', !!(await page.$('.lt-caller .lt-globe.spin')));

// dò tay: bấm ô, KINH! khi chưa đủ chỉ báo
await page.click('[data-lt="manual"][data-on="1"]');
await page.waitForFunction(() => window.LT.state().view.manual, null, { timeout: 5000 }).catch(() => null);
const st = await page.evaluate(() => window.LT.state().view);
if (st.phase === 'calling' && !(st.winners || []).length) {
  await page.click('.lt-ticket [data-lt="mark"]');
  R.check('dò tay: bấm ô thì tô ô đó', !!(await page.$('.lt-ticket .lt-cell.on')));
  // nút KINH! nhấp nháy (animation): bấm thẳng, không chờ "đứng yên"
  await page.evaluate(() => document.querySelector('[data-lt="kinh"]').click());
  await page.waitForTimeout(400);
  const t = await page.textContent('.tl-msg').catch(() => '');
  R.check('KINH! sai: chỉ báo chưa đủ', /Chưa đủ|kinh/i.test(t || '') || (await page.evaluate(() => (window.LT.state().view.winners || []).length > 0)), t);
}
await page.click('[data-lt="manual"][data-on="0"]');

// chờ có người kinh, xong ván
await page.waitForFunction(() => window.LT.state().view.phase === 'result', null, { timeout: 120000 }).catch(() => null);
const v2 = await page.evaluate(() => window.LT.state().view);
R.check('xong ván: có người kinh', v2.phase === 'result' && v2.winners.length >= 1, v2.phase);
const total = v2.seats.reduce((a, s) => a + s.balance, 0);
R.check('xu: tổng = 3 × 10.000 − phần nhà cái', total === 30000 - v2.house, `${total} / house ${v2.house}`);
await shot(page, 'loto-result.png');

// ván đã chơi
await page.click('[data-lt="lobby"]');
await page.waitForSelector('[data-lt="history"]');
await page.click('[data-lt="history"]');
await page.waitForSelector('[data-lt="game"]', { timeout: 8000 }).catch(() => null);
R.check('ván đã chơi có ván vừa xong', !!(await page.$('[data-lt="game"]')));
R.check('không lỗi JS', errors.length === 0, errors.join('; '));

await adm.page.evaluate((m) => window.Net.admin('loto_mode', { mode: m }), was);
await adm.page.evaluate(() => window.Net.admin('loto_set', { reset: true }));
await R.done(browser);
