// Quản trị → Đang online: nút ↻ tải lại ngay (không chờ lượt tự cập nhật 5 giây); người mới vào hiện ngay sau khi bấm.
// Chạy: node e2e/adm_online_reload.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, newPlayer, shot } from './lib.mjs';

const R = reporter('adm_online_reload');
const browser = await launch();
const adm = await adminSession(browser);
const page = adm.page;
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('[data-adm="online-reload"]', { timeout: 10000 }).catch(() => null);
R.check('thẻ Đang online có nút ↻', !!(await page.$('[data-adm="online-reload"]')));

const { name } = await newPlayer(browser);
// bấm ngay (trước lượt tự cập nhật kế): người mới hiện trong thẻ
await page.click('[data-adm="online-reload"]');
await page.waitForTimeout(700);
R.check('bấm ↻: người vừa vào hiện ngay', (await page.textContent('#adm-online')).includes(name), name);
await shot(page, 'admin-online-reload.png');
await R.done(browser);
