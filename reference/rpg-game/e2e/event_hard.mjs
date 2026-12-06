// Sự kiện khó theo CS thật (DECISIONS "Sự kiện khó theo CS thật"): thẻ 🧪 Chạy mô phỏng có mục "Trùm sự kiện (độ khó)",
// chạy ra thông báo kết quả; thẻ Kiểu đánh chung có hàng "🌐 Mọi sự kiện"; Menu → Sự kiện: luật Cổ Long ghi giáp / bot.
// Chụp ev-sim.png, ev-all.png, ev-wb-rules.png.
// Chạy: node e2e/event_hard.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('event_hard');
const browser = await launch();
const adm = await adminSession(browser);
const page = adm.page;
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('#adm-t-sim', { timeout: 10000 }).catch(() => null);
await page.evaluate(() => { const b = document.querySelector('#adm-t-sim [data-adm="t-load"]'); if (b) b.click(); });
await page.waitForSelector('#adm-se-ev', { timeout: 10000 }).catch(() => null);
R.check('thẻ mô phỏng có mục Trùm sự kiện', !!(await page.$('#adm-se-ev')));
await page.fill('#adm-se-k', '45');
await page.click('[data-adm="t-sim-event"]');
const txt = await page.waitForFunction(() => (document.body.textContent.match(/🧪[\s\S]*?máu trùm \d+\./u) || [])[0], null, { timeout: 60000 }).then((h) => h.jsonValue()).catch(() => '');
R.check('ra kết quả mô phỏng trùm sự kiện', /thắng \d\/4/.test(txt), txt);
await page.evaluate(() => document.querySelector('#adm-se-ev').closest('.adm-tool, section, div').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(300);
await shot(page, 'ev-sim.png');

const all = await page.evaluate(() => { const i = document.querySelector('[data-fight-param="ev.all.hp"]'); if (i) i.scrollIntoView({ block: 'center' }); return !!i; });
R.check('Kiểu đánh chung có hàng 🌐 Mọi sự kiện', all);
await page.waitForTimeout(300);
await shot(page, 'ev-all.png');

await page.evaluate(() => window.__hl.menu('events'));
await page.waitForSelector('.ev-rules', { timeout: 10000 }).catch(() => null);
const wb = await page.evaluate(() => { const tr = [...document.querySelectorAll('.ev-table tr[data-has-rules]')].find((t) => /Cổ Long|Trùm thế giới/.test(t.textContent)); if (!tr) return ''; tr.scrollIntoView({ block: 'start' }); return tr.nextElementSibling.textContent; });
R.check('luật Cổ Long ghi giáp + giới hạn bot', /ít nhất/.test(wb) && /Bot/.test(wb), wb);
await page.waitForTimeout(300);
await shot(page, 'ev-wb-rules.png');

R.check('không lỗi JS', errors.length === 0, errors.join(' | '));
await R.done(browser);
