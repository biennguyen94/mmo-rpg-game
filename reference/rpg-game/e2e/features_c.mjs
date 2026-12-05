// Tính năng C1–C6, E1 (DECISIONS "Tính năng C1–C6"): Menu → Sự kiện có nút 📍 Đi tới (dịch chuyển + đi tới NPC), dải báo
// sự kiện có nút Đi ngay, đếm ngược trên HUD, công tắc Báo trước sự kiện trong Cài đặt, cài đặt lưu theo tài khoản (xóa ở
// máy rồi tải lại vẫn còn), hồ sơ có thẻ Nổi bật, Thưởng của tôi. Chụp tmp/e2e/featc-*.png.
// Chạy: node e2e/features_c.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot, reloadGame } from './lib.mjs';

const R = reporter('features_c');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const p = X.page;

// C2: Menu → Sự kiện → 📍 Đi tới (Quảng Trường Quỷ: Người Gác Tháp ở Làng)
await p.evaluate(() => window.__hl.menu('events'));
await p.waitForSelector('.ev-table [data-act="ev-go"]', { timeout: 10000 }).catch(() => null);
R.check('Sự kiện: có nút 📍 Đi tới', !!(await p.$('.ev-table [data-act="ev-go"][data-id="ds"]')));
await shot(p, 'featc-events.png');
await p.click('.ev-table [data-act="ev-go"][data-id="ds"]');
await p.waitForFunction(() => window.__hl.ui().npc === 'tower_guard', null, { timeout: 15000 }).catch(() => null);
R.check('bấm Đi tới: tới Người Gác Tháp, mở thẻ sự kiện', (await p.evaluate(() => window.__hl.ui().npc)) === 'tower_guard');
await p.evaluate(() => window.__hl.closeNpc());

// C6: Thưởng của tôi (nhân vật mới: chưa có)
await p.evaluate(() => window.__hl.menu('events'));
await p.waitForSelector('[data-act="ev-hist"]');
await p.click('[data-act="ev-hist"]');
await p.waitForFunction(() => /Chưa nhận thưởng sự kiện nào/.test(document.querySelector('#view').textContent), null, { timeout: 8000 }).catch(() => null);
R.check('Thưởng của tôi: nhân vật mới chưa có', /Chưa nhận thưởng sự kiện nào/.test(await p.textContent('#view')));

// C1: dải báo sự kiện có Đi ngay
await p.evaluate(() => window.__hl.tab('map'));
await p.evaluate(() => window.__hl.evAlert('bc', 5));
R.check('dải báo: tên, số phút, nút Đi ngay', /mở sau 5 phút/.test(await p.textContent('#ev-alert')) && !!(await p.$('#ev-alert [data-act="ev-go"]')));
await shot(p, 'featc-alert.png');
await p.click('#ev-alert [data-act="ev-alert-x"]');
R.check('✕ đóng dải báo', !(await p.$('#ev-alert')));
R.check('HUD có chỗ đếm ngược sự kiện', !!(await p.$('#hud-ev')));

// Cài đặt: công tắc Báo trước sự kiện
await p.evaluate(() => window.__hl.menu('settings'));
await p.waitForSelector('[data-act="ev-alert"]');
R.check('Cài đặt: có công tắc Báo trước sự kiện (mặc định bật)', (await p.getAttribute('[data-act="ev-alert"]', 'aria-pressed')) === 'true');

// C3: đổi giao diện Tối → lưu lên server → xóa ở máy, tải lại: vẫn Tối
await p.click('[data-act="theme"][data-theme="night"]');
await p.waitForTimeout(4000);
await p.evaluate(() => localStorage.removeItem('hl-theme'));
await reloadGame(p);
await p.waitForTimeout(500);
R.check('cài đặt theo tài khoản: tải lại vẫn giữ giao diện Tối', (await p.evaluate(() => localStorage.getItem('hl-theme'))) === 'night');

// C5: hồ sơ có thẻ Nổi bật
await p.click('.hud-ava');
await p.waitForSelector('.prof-hl', { timeout: 8000 }).catch(() => null);
R.check('hồ sơ: thẻ Nổi bật (số thành tựu)', /Nổi bật/.test((await p.textContent('.prof-hl').catch(() => '')) || ''));
await shot(p, 'featc-profile.png');

R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
