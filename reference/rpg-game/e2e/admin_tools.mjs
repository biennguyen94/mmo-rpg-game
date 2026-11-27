// Quản trị: 13 tính năng (DECISIONS "Quản trị: 13 tính năng"): tìm nhanh lọc thẻ, mục lục; các thẻ Xem tải được (bảo
// trì, sức khỏe, bảng bot, kinh tế, lịch sự kiện, thống kê, nhiều nick, thông báo hẹn giờ); thêm / lưu / xóa thông báo
// hẹn giờ; ghi chú và lịch sử ở thẻ tra cứu; xem trước Tết chỉ máy này. Không bật bảo trì (dev server dùng chung).
// Chạy: node e2e/admin_tools.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, newPlayer, shot } from './lib.mjs';

const R = reporter('admin_tools');
const browser = await launch();
const adm = await adminSession(browser);
const page = adm.page;
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('#adm-t-maint', { timeout: 10000 }).catch(() => null);
R.check('có đủ thẻ công cụ', (await page.$$('.adm-tool')).length >= 9);
await page.waitForFunction(() => /Không bảo trì|Đã hẹn|Đang bảo trì/.test((document.querySelector('#adm-t-maint') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('🛠 Bảo trì tự tải trạng thái', /Không bảo trì|Đã hẹn|Đang bảo trì/.test(await page.textContent('#adm-t-maint')));

for (const [k, re] of [['health', /Cơ sở dữ liệu/], ['bots', /Bot|Không có bot/], ['econ', /Vàng trong túi/], ['events', /Quảng Trường Quỷ/], ['stats', /Theo lớp/], ['ipg', /IP/]]) {
  await page.click(`#adm-t-${k} [data-adm="t-load"]`);
  await page.waitForFunction(([k, s]) => new RegExp(s).test(document.querySelector(`#adm-t-${k}`).textContent), [k, re.source], { timeout: 15000 }).catch(() => null);
  R.check(`thẻ ${k} tải được`, re.test(await page.textContent(`#adm-t-${k}`)));
}

// 📢 thêm một thông báo, lưu, đọc lại; rồi xóa hết (trả như cũ)
await page.waitForSelector('#adm-t-ann [data-adm="t-ann-add"]');
const before = await page.evaluate(() => window.Net.admin('announce_list').then((r) => r.announcements));
await page.click('[data-adm="t-ann-add"]');
const rows = await page.$$('#adm-ann-list .adm-ann-row');
const last = rows[rows.length - 1];
await (await last.$('[name="text"]')).fill('E2E thông báo thử');
await (await last.$('[name="every_min"]')).fill('600');
await page.click('[data-adm="t-ann-save"]');
await page.waitForTimeout(800);
const saved = await page.evaluate(() => window.Net.admin('announce_list').then((r) => r.announcements));
R.check('📢 lưu thông báo hẹn giờ', saved.some((a) => a.text === 'E2E thông báo thử' && a.every_min === 600));
await page.evaluate((l) => window.Net.admin('announce_schedule', { list: l }), before);

// 🔍 tìm nhanh: gõ "bảo trì" (cả không dấu) chỉ còn thẻ Bảo trì
await page.fill('#adm-search', 'bao tri');
await page.waitForTimeout(200);
const vis = await page.evaluate(() => [...document.querySelectorAll('#adm-find ~ .card')].filter((c) => !c.hidden).map((c) => c.id));
R.check('🔍 lọc không dấu: còn thẻ Bảo trì', vis.includes('adm-t-maint') && !vis.includes('adm-t-bots'), vis.join(','));
R.check('mục lục có nút tới thẻ', (await page.$$('#adm-toc [data-adm="t-goto"]')).length >= 1);
await page.fill('#adm-search', '');
await page.waitForTimeout(200);

// 📝 / 🔁 ở thẻ tra cứu
const { name } = await newPlayer(browser);
await adm.lookup(name);
await page.evaluate((n) => window.Net.admin('lookup', { name: n }), name);
await page.fill('#adm-name', name);
await page.click('#adm-lookup button[type="submit"]');
await page.waitForSelector('#adm-note', { timeout: 8000 }).catch(() => null);
await page.fill('#adm-note-text', 'E2E ghi chú');
await page.click('#adm-note button[type="submit"]');
await page.waitForFunction(() => /E2E ghi chú/.test((document.querySelector('#adm-notes') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('📝 ghi chú hiện ngay', /E2E ghi chú/.test(await page.textContent('#adm-notes')));
await page.click('[data-adm="t-hist"]');
await page.waitForFunction(() => /Đồ hiếm/.test((document.querySelector('#adm-hist') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('🔁 lịch sử đồ, vàng tải được', /Đồ hiếm/.test(await page.textContent('#adm-hist')));

// 🧧 xem trước Tết: chỉ máy này (localStorage)
if (await page.$('#adm-t-tetpv')) {
  await page.click('[data-adm="t-tetpv"]');
  R.check('🧧 bật xem trước: TetFx bật trên máy này', await page.evaluate(() => localStorage.getItem('hl_tet_preview') === '1' && window.TetFx.feature('map_fx')));
  await page.click('[data-adm="t-tetpv"]');
  R.check('🧧 tắt xem trước', await page.evaluate(() => localStorage.getItem('hl_tet_preview') !== '1'));
}
await page.evaluate(() => document.querySelector('#adm-t-maint').scrollIntoView());
await shot(page, 'admin-tools.png');
R.check('không lỗi JS', errors.length === 0, errors.join('; '));
await R.done(browser);
