// Quản trị D1–D4 (DECISIONS "Quản trị D1–D4"): tab (Người chơi / Server / Sự kiện / Kinh tế / Nội dung / Nhật ký / Tất cả),
// ô Tìm nhanh tìm qua mọi tab, ⏸ Tắt / ▶ Bật sự kiện ngay trong 📅 Lịch sự kiện, lọc nhật ký quản trị + xuất CSV, lệnh cảnh báo.
// Chụp tmp/e2e/admd-*.png. Chạy: node e2e/admin_d.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('admin_d');
const browser = await launch();
const A = await adminSession(browser);
const p = A.page;
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));

const tab = async (k) => { await p.click(`[data-adm="t-tab"][data-k="${k}"]`); await p.waitForTimeout(150); };
// thẻ nằm trong khung .adm-root (không phải con trực tiếp của #view): lấy tiêu đề thẻ đang hiện
const titles = () => p.$$eval('.adm-root > .card > h3, .adm-root > .card > .row > h3', (l) => l.filter((h) => h.offsetParent).map((h) => h.textContent.trim()));

await p.evaluate(() => window.__hl.menu('admin'));
await p.waitForSelector('.adm-tabs');
await tab('players');
let t = await titles();
R.check('tab Người chơi: có Báo cáo, Tra cứu; không có Bảo trì', t.some((x) => /Báo cáo chưa xử lý/.test(x)) && t.some((x) => /Tra cứu người chơi/.test(x)) && !t.some((x) => /Bảo trì/.test(x)), t.join(' | '));
await shot(p, 'admd-players.png');
await tab('server');
t = await titles();
R.check('tab Server: có Bảo trì, Sức khỏe; không có Báo cáo', t.some((x) => /Bảo trì/.test(x)) && t.some((x) => /Sức khỏe/.test(x)) && !t.some((x) => /Báo cáo chưa xử lý/.test(x)));
await tab('log');
t = await titles();
R.check('tab Nhật ký: chỉ thẻ nhật ký', t.length >= 1 && t.every((x) => /Nhật ký quản trị|Tìm/.test(x) || x === ''), t.join(' | '));

// Tìm nhanh: tìm qua mọi tab
await p.fill('#adm-search', 'sức khỏe');
await p.dispatchEvent('#adm-search', 'input');
await p.waitForTimeout(200);
await p.evaluate(() => window.__hl.menu('admin'));
await p.waitForTimeout(200);
const vis = await p.$$eval('.adm-root > .card:not([hidden]) h3', (l) => l.map((h) => h.textContent.trim()));
R.check('Tìm nhanh ở tab Nhật ký vẫn thấy 🩺 Sức khỏe (tab Server)', vis.some((x) => /Sức khỏe/.test(x)), vis.join(' | '));
await p.fill('#adm-search', '');
await p.dispatchEvent('#adm-search', 'input');
await p.evaluate(() => window.__hl.menu('admin'));

// D3: tắt / bật Quảng Trường Quỷ trong lịch
await tab('events');
await p.click('[data-adm="t-load"][data-k="events"]');
await p.waitForSelector('[data-adm="t-ev-switch"][data-id="ds"]', { timeout: 10000 }).catch(() => null);
R.check('Lịch sự kiện: có nút ⏸ Tắt cho Quảng Trường Quỷ', !!(await p.$('[data-adm="t-ev-switch"][data-id="ds"][data-on="0"]')));
await p.click('[data-adm="t-ev-switch"][data-id="ds"]');
await p.waitForSelector('[data-adm="t-ev-switch"][data-id="ds"][data-on="1"]', { timeout: 8000 }).catch(() => null);
R.check('bấm Tắt: dòng thành ▶ Bật', !!(await p.$('[data-adm="t-ev-switch"][data-id="ds"][data-on="1"]')));
const sched = await p.evaluate(() => window.Net.eventsSchedule());
const ds = sched.events.find((x) => x.id === 'ds');
R.check('lịch người chơi: Quảng Trường Quỷ tắt (off)', ds && ds.off === true, JSON.stringify(ds));
await shot(p, 'admd-events.png');
await p.click('[data-adm="t-ev-switch"][data-id="ds"]');
await p.waitForSelector('[data-adm="t-ev-switch"][data-id="ds"][data-on="0"]', { timeout: 8000 }).catch(() => null);
R.check('bấm Bật: về như cũ', !!(await p.$('[data-adm="t-ev-switch"][data-id="ds"][data-on="0"]')));

// D2: lọc nhật ký theo lệnh + CSV
await tab('log');
await p.fill('#adm-alog-op', 'event_switch');
await p.click('[data-adm="t-alog"]');
await p.waitForFunction(() => document.querySelectorAll('#adm-alog .adm-table tr').length > 1, null, { timeout: 8000 }).catch(() => null);
const ops = await p.$$eval('#adm-alog .adm-table tr td:nth-child(3)', (l) => l.map((x) => x.textContent));
R.check('lọc lệnh event_switch: mọi dòng đúng lệnh', ops.length >= 2 && ops.every((x) => /event_switch/.test(x)), ops.length + '');
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click('[data-adm="t-alog-csv"]')]);
R.check('Xuất CSV: tải file .csv', !!dl && /\.csv$/.test(dl.suggestedFilename()), dl && dl.suggestedFilename());
await shot(p, 'admd-log.png');

// D4: lệnh cảnh báo trả số + danh sách
const al = await p.evaluate(() => window.Net.admin('admin_alerts').catch((e) => ({ error: e.msg })));
R.check('lệnh admin_alerts trả {n, items}', al.alerts && typeof al.alerts.n === 'number' && Array.isArray(al.alerts.items), JSON.stringify(al));

await tab('all');
R.check('không lỗi JS', errors.length === 0, errors.join(' | '));
await R.done(browser);
