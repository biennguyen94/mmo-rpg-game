// Ô Mũ của Đấu Sĩ (ngôi sao lấp lánh, bấm ra giải thích), Menu → Sự kiện (lịch như quản trị), Quản trị → 💎 Tỉ lệ rơi
// (đổi, lưu, đọc lại, về mặc định). DECISIONS "Ô Mũ của Đấu Sĩ", "Menu Sự kiện", "Quản trị: tỉ lệ rơi".
// Chạy: node e2e/mg_helm_events_drops.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, newPlayer, shot } from './lib.mjs';

const R = reporter('mg_helm_events_drops');
const browser = await launch();

// Đấu Sĩ: ô Mũ là ngôi sao; Kiếm Sĩ: ô Mũ thường
const mg = await newPlayer(browser, { cls: 'mg', viewport: { width: 390, height: 800 } });
await mg.page.evaluate(() => window.__hl.tab('bag'));
await mg.page.waitForSelector('.slot.mg-helm', { timeout: 8000 }).catch(() => null);
R.check('Đấu Sĩ: ô Mũ có ngôi sao', !!(await mg.page.$('.slot.mg-helm .mg-star')));
await mg.page.click('.slot.mg-helm');
await mg.page.waitForTimeout(300);
R.check('bấm ô: giải thích Đấu Sĩ không đội mũ', /không đội mũ/.test(await mg.page.textContent('body')));
await shot(mg.page, 'mg-helm.png');
const dk = await newPlayer(browser, { cls: 'dk' });
await dk.page.evaluate(() => window.__hl.tab('bag'));
await dk.page.waitForTimeout(500);
R.check('Kiếm Sĩ: ô Mũ không có ngôi sao', !(await dk.page.$('.slot.mg-helm')));

// Menu → Sự kiện
await mg.page.evaluate(() => window.__hl.menu('events'));
await mg.page.waitForFunction(() => /Quảng Trường Quỷ/.test(document.body.textContent), null, { timeout: 10000 }).catch(() => null);
R.check('Menu Sự kiện: có lịch (Quảng Trường Quỷ, Lâu Đài Máu)', await mg.page.evaluate(() => /Quảng Trường Quỷ/.test(document.body.textContent) && /Lâu Đài Máu/.test(document.body.textContent)));
// nút ⓘ: mở hướng dẫn chi tiết, bấm lại thì đóng
await mg.page.click('[data-act="ev-help"][data-id="ds"]');
await mg.page.waitForSelector('.ev-guide', { timeout: 5000 }).catch(() => null);
R.check('ⓘ Quảng Trường Quỷ: hướng dẫn (điều kiện, cách chơi, thưởng)', /Điều kiện/.test(await mg.page.textContent('.ev-guide')) && /Cách chơi/.test(await mg.page.textContent('.ev-guide')));
R.check('lịch có Rồng Đỏ / Phù Thủy Trắng xâm lăng', /Rồng Đỏ xâm lăng/.test(await mg.page.textContent('body')));
await shot(mg.page, 'menu-events.png');
await mg.page.click('[data-act="ev-help"][data-id="ds"]');
await mg.page.waitForTimeout(300);
R.check('bấm lại ⓘ: đóng hướng dẫn', !(await mg.page.$('.ev-guide')));

// Quản trị → 💎 Tỉ lệ rơi
const adm = await adminSession(browser);
const p = adm.page;
p.on('dialog', (d) => d.accept());
await p.evaluate(() => window.__hl.menu('admin'));
await p.waitForSelector('#adm-t-drops [data-adm="t-load"]');
await p.click('#adm-t-drops [data-adm="t-load"]');
await p.waitForSelector('#adm-t-drops [data-drop-id="jewel_monster"]', { timeout: 8000 });
R.check('thẻ tỉ lệ rơi ghi tên ngọc, món', /Ngọc Ước Nguyện/.test(await p.textContent('#adm-t-drops')) && /Dấu Ấn Kundun/.test(await p.textContent('#adm-t-drops')));
await p.fill('#adm-t-drops [data-drop-id="jewel_monster"]', '3');
await p.click('[data-adm="t-drops-save"]');
await p.waitForTimeout(800);
const saved = await p.evaluate(() => window.Net.admin('drop_rates').then((r) => r.rates.find((x) => x.id === 'jewel_monster')));
R.check('lưu: ngọc quái thường 3%', Math.abs(saved.value - 0.03) < 1e-9 && saved.changed);
R.check('ô đã đổi có dấu ●', /●/.test(await p.textContent('#adm-t-drops')));
await shot(p, 'admin-drops.png');
await p.click('[data-adm="t-drops-reset"]');
await p.waitForTimeout(800);
const back = await p.evaluate(() => window.Net.admin('drop_rates').then((r) => r.rates.filter((x) => x.changed).length));
R.check('về mặc định', back === 0);

R.check('không lỗi JS', mg.errors.length === 0 && dk.errors.length === 0, [...mg.errors, ...dk.errors].join('; '));
await R.done(browser);
