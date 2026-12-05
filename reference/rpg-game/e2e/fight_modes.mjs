// Ba chế độ đánh (DECISIONS "Ba chế độ đánh"): nút ⚡ ở thanh dưới bản đồ mở menu chọn ⚡ Đánh nhanh / 🎮 Đánh tay trên bản đồ /
// 📋 Mở bảng kỹ năng. 🎮: bấm quái → vào trận ngay ở bản đồ (không màn trận), tự dùng kỹ năng 1, cột nút tròn sát mép phải
// (đòn thường, kỹ năng, máu, mana, chạy); bấm nút là đánh, hiệu ứng vẽ trên bản đồ; xong trận tự rời, có thông báo.
// 📋: bấm quái mở màn trận như cũ. Chụp ảnh tmp/e2e/fight-mode-*.png.
// Chạy: node e2e/fight_modes.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, send, shot, fightMode, engage } from './lib.mjs';

const R = reporter('fight_modes');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const { admin } = await adminSession(browser);
const p = X.page;
await admin('set_level', X.name, { level: 30 });
await admin('add_stats', X.name, { str: 120, vit: 80, agi: 30, ene: 60 });
await admin('give_item', X.name, { id: 'potion_l', count: 10 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 30, null, { timeout: 10000 });
await send(p, { act: 'travel', to: 'graveyard_1' }).catch(() => null);
await p.click('#tabs [data-tab="map"]');

// nguyên tố cạnh tên bản đồ (DECISIONS "Nguyên tố cạnh tên bản đồ"): Nghĩa Địa Cổ 1 (quái cấp 12–17) hệ Bóng Tối
await p.waitForSelector('.map-top');
const elTag = await p.$eval('.map-el', (e) => [e.textContent.trim(), e.title]).catch(() => null);
R.check('cạnh tên bản đồ có biểu tượng nguyên tố quái (🌑 Bóng Tối)', elTag && elTag[0] === '🌑' && /Bóng Tối/.test(elTag[1]), JSON.stringify(elTag));
// menu chọn chế độ
await p.waitForSelector('[data-act="quick-toggle"]');
await p.click('[data-act="quick-toggle"]');
const opts = await p.$$eval('[data-act="fight-mode"]', (bs) => bs.map((b) => b.dataset.mode));
R.check('nút ⚡ mở menu 3 chế độ (⚡ / 🎮 / 📋)', opts.join(',') === 'quick,hand,panel', opts.join(','));
await shot(p, 'fight-mode-menu.png');
await p.click('[data-act="fight-mode"][data-mode="hand"]');
await p.waitForFunction(() => (window.__hl.player().view.autoCfg || {}).hand === true, null, { timeout: 5000 }).catch(() => null);
R.check('chọn 🎮 Đánh tay trên bản đồ: nút đổi thành 🎮', /🎮/.test(await p.textContent('[data-act="quick-toggle"]')));

// 🎮: bấm quái → trận ở bản đồ, tự dùng kỹ năng 1
const sk1 = await p.evaluate(() => (window.__hl.player().view.skillSet || [])[0]);
await p.evaluate(() => { window.__sent = []; const s = window.Net.send; window.Net.send = (c) => { window.__sent.push(c); return s.call(window.Net, c); }; });
const inb = await engage(p, null, 6, 20000);
R.check('vào trận', inb);
await p.waitForTimeout(400);
const st = await p.evaluate(() => ({ canvas: !!document.querySelector('#map-canvas'), stage: !!document.querySelector('.stage'), bar: [...document.querySelectorAll('#hand-bar [data-act]')].map((b) => b.dataset.act + (b.dataset.skill ? ':' + b.dataset.skill : '')) }));
R.check('trận ở bản đồ (không mở màn trận)', st.canvas && !st.stage);
R.check('cột nút: tấn công, kỹ năng, máu, mana, chạy', st.bar[0] === 'attack' && st.bar.some((x) => x.startsWith('skill:')) && ['potion', 'mana', 'flee'].every((k) => st.bar.includes(k)), st.bar.join(' '));
// nút thu phóng (hàng ngang mép trên) không chồng cột nút đánh tay (DECISIONS "Bản đồ thu phóng")
const lap = await p.evaluate(() => {
  const a = document.querySelector('.zoom-col'), b = document.querySelector('#hand-bar');
  if (!a || !b) return 'thiếu';
  const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
  return r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom ? `chồng ${JSON.stringify([r.bottom, q.top])}` : '';
});
R.check('nút thu phóng không chồng cột nút đánh tay', lap === '', lap);
await p.waitForFunction(() => window.__sent.some((c) => c.act === 'skill' || c.act === 'attack'), null, { timeout: 5000 }).catch(() => null);
const first = await p.evaluate(() => window.__sent.find((c) => c.act === 'skill' || c.act === 'attack'));
R.check('vào trận tự dùng kỹ năng 1 (hoặc đòn thường nếu thiếu MP)', first && ((first.act === 'skill' && first.skill === sk1) || first.act === 'attack'), JSON.stringify(first));
await shot(p, 'fight-mode-hand.png');
// bấm nút trên cột tới khi xong trận
for (let i = 0; i < 60; i++) {
  const b = await p.evaluate(() => window.__hl.player().battle);
  if (!b || b.over) break;
  await p.click('#hand-bar [data-act="attack"]:not([disabled])').catch(() => null);
  await p.waitForTimeout(250);
}
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
R.check('xong trận: tự rời, ở lại bản đồ', !(await p.evaluate(() => window.__hl.player().battle)) && !!(await p.$('#map-canvas')));
R.check('server không tự đánh (mọi đòn do client gửi)', await p.evaluate(() => window.__sent.filter((c) => c.act === 'attack' || c.act === 'skill').length >= 1));

// 📋: bấm quái mở màn trận
await fightMode(p, 'panel');
const inb2 = await engage(p, null, 6, 20000);
await p.waitForTimeout(400);
R.check('📋 Mở bảng kỹ năng: vào trận mở màn trận', inb2 && !!(await p.$('.stage')) && !!(await p.$('.actions [data-act="skill"]')));
await shot(p, 'fight-mode-panel.png');
// đang ở màn trận 📋 vẫn đổi được chế độ (DECISIONS "Ba chế độ đánh: đổi ở màn trận"): 🎮 → trận chuyển ra bản đồ
R.check('màn trận 📋 có nút Kiểu đánh', !!(await p.$('.stage ~ * [data-act="quick-toggle"], .actions.util [data-act="quick-toggle"]')));
await p.click('.actions.util [data-act="quick-toggle"]');
await p.click('.actions.util [data-act="fight-mode"][data-mode="hand"]');
await p.waitForSelector('#hand-bar', { timeout: 5000 }).catch(() => null);
R.check('đổi 🎮 giữa trận: trận chuyển ra bản đồ, có cột nút', !(await p.$('.stage')) && !!(await p.$('#hand-bar')) && !!(await p.evaluate(() => window.__hl.player().battle)));
// 🎮 → 📋 lại bằng nút ở thanh dưới bản đồ: trận về màn trận
await p.click('[data-act="quick-toggle"]');
await p.click('[data-act="fight-mode"][data-mode="panel"]');
await p.waitForSelector('.stage', { timeout: 5000 }).catch(() => null);
R.check('đổi lại 📋: trận về màn trận', !!(await p.$('.stage')));
// 📋 → ⚡ giữa trận: ra bản đồ, đánh nhanh tự đánh xong trận
await p.click('.actions.util [data-act="quick-toggle"]');
await p.click('.actions.util [data-act="fight-mode"][data-mode="quick"]');
await p.waitForFunction(() => { const b = window.__hl.player().battle; return !b || b.over; }, null, { timeout: 30000 }).catch(() => null);
R.check('đổi ⚡ giữa trận: ra bản đồ, tự đánh xong trận', !(await p.$('.stage')) && !!(await p.$('#map-canvas')), JSON.stringify(await p.evaluate(() => { const b = window.__hl.player().battle; return b && { over: b.over, manual: b.manual }; })));
await send(p, { act: 'flee' }).catch(() => null);
await send(p, { act: 'leave' }).catch(() => null);
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
