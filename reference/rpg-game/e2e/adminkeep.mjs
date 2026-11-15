// Quản trị: danh sách "Đang online" tự cập nhật (mỗi 5 giây) và các lần vẽ lại khác KHÔNG làm các ô đang nhập dở
// (ô chữ, ô số, ô chọn, ô tick — kể cả ô chỉ có `name`, không có `id`) về mặc định (anh báo).
// Chạy: node e2e/adminkeep.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot } from './lib.mjs';

const R = reporter('adminkeep');
const browser = await launch();
const { page, lookup } = await adminSession(browser);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const X = await newPlayer(browser, { cls: 'dk' });
await lookup(X.name);
await page.click('#tabs [data-tab="map"]').catch(() => null);
await page.click('#tabs [data-tab="menu"]');
await page.click('[data-menu="admin"]');
await page.fill('#adm-name', X.name);
await page.press('#adm-name', 'Enter');
await page.waitForSelector('#adm-maxb');
await page.waitForSelector('#adm-online .list, #adm-online p');

// chỉnh dở: ô chọn / ô số không có id trong thẻ Dựng tối đa, ô tick bất kỳ không id, ô chữ có id
const sel = '#adm-maxb select[name="ring1"]';
const opts = await page.$$eval(`${sel} option`, (os) => os.map((o) => o.value));
const pick = opts[opts.length - 1];
await page.selectOption(sel, pick);
const num = await page.$('#adm-maxb input[type="number"]');
const numName = num && (await num.getAttribute('name'));
if (num) await num.fill('7');
const box = await page.$('#view input[type="checkbox"]:not([id])');
const boxBefore = box && (await box.isChecked());
if (box) await box.click();
const boxKey = box && (await box.evaluate((el) => [el.closest('[id]').id, el.name]));
await page.fill('#adm-name', 'đang gõ dở');

// danh sách online đổi: thêm một người chơi, chờ hơn một nhịp cập nhật (5 giây)
const before = await page.textContent('#adm-online h3');
const Y = await newPlayer(browser, { cls: 'elf' });
await page.waitForFunction((b) => document.querySelector('#adm-online h3').textContent !== b, before, { timeout: 15000 }).catch(() => null);
R.check('danh sách online tự cập nhật', (await page.textContent('#adm-online h3')) !== before, await page.textContent('#adm-online h3'));
// thêm một lần vẽ lại cả trang (như khi nhân vật mình đổi trạng thái)
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForTimeout(6000);

R.check('ô chọn (không id) giữ giá trị', (await page.$eval(sel, (e) => e.value)) === pick, pick);
if (num) R.check(`ô số "${numName}" (không id) giữ giá trị`, (await page.$eval(`#adm-maxb input[name="${numName}"]`, (e) => e.value)) === '7');
if (box) R.check('ô tick (không id) giữ trạng thái', (await page.$eval(`#${boxKey[0]} input[name="${boxKey[1]}"]`, (e) => e.checked)) === !boxBefore, boxKey.join(' '));
R.check('ô chữ tra cứu giữ chữ đang gõ', (await page.inputValue('#adm-name')) === 'đang gõ dở');
await shot(page, 'adminkeep.png');
R.check('không lỗi JS', errors.length === 0, errors.join(' | '));
await X.ctx.close(); await Y.ctx.close();
await R.done(browser);
