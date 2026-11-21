// Sòng bài chế độ Tết: quản trị bật Tết → sảnh / bàn màu Tết, dải chúc, đèn lồng, hoa rơi; biểu cảm, đồ ném Tết;
// lì xì thật trong ván (A lì xì B 10.000: A trừ, B cộng, bao lì xì bay); Bà Chủ Sòng chào Tết; tắt Tết thì hết.
// Chạy: node e2e/tet.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, shot } from './lib.mjs';

const R = reporter('tet');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' })); // sòng bài chỉ mở khi quản trị mở
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const B = await newPlayer(browser, { cls: 'elf', viewport: { width: 390, height: 844 } });
await adm.admin('add_gold', A.name, { amount: 1000000 });
const t = await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'on' }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị bật chế độ Tết', t.tet && t.tet.on === true, t.msg);
const xd = (P) => P.page.evaluate(() => window.XD.state());

// Làng trang trí Tết, NPC chào Tết; quản trị tắt / bật từng mục thì người chơi đổi ngay (không tải lại)
await A.page.waitForFunction(() => window.TetFx && window.TetFx.feature('village'), null, { timeout: 8000 }).catch(() => null);
R.check('Làng trang trí Tết bật (mục village) ngay sau khi quản trị bật Tết', await A.page.evaluate(() => window.TetFx.feature('village') && (window.TetFx.info.village_decor || []).length > 5));
await A.page.waitForTimeout(800);
await shot(A.page, 'tet-village.png');
await adm.page.evaluate(() => window.Net.admin('tet_features', { village: false, countdown: true, bots: true }).catch(() => null));
await A.page.waitForFunction(() => !window.TetFx.feature('village'), null, { timeout: 8000 }).catch(() => null);
R.check('quản trị tắt mục Làng: người chơi hết trang trí ngay', await A.page.evaluate(() => !window.TetFx.feature('village') && window.TetFx.on));
await adm.page.evaluate(() => window.Net.admin('tet_features', { village: true, countdown: true, bots: true }).catch(() => null));
// pháo hoa thử: mọi người đang online thấy
await adm.page.evaluate(() => window.Net.admin('tet_fireworks', {}).catch(() => null));
await A.page.waitForSelector('#tet-fx-layer .tet-p, #tet-fx-layer .tet-text', { timeout: 6000 }).catch(() => null);
R.check('quản trị bắn pháo hoa thử: người chơi thấy pháo hoa + chúc mừng năm mới', !!(await A.page.$('#tet-fx-layer .tet-text')) || !!(await A.page.$('#tet-fx-layer .tet-p')));
await A.page.waitForTimeout(700);
await shot(A.page, 'tet-fireworks.png');
// đếm ngược giao thừa (giả lập còn 3 giờ, chỉ ở máy này)
await A.page.evaluate(() => window.TetFx.set(Object.assign({}, window.TetFx.info, { giao_thua: new Date(Date.now() + 3 * 3600e3).toISOString(), server_now: Date.now() })));
await A.page.waitForSelector('#tet-countdown', { timeout: 3000 }).catch(() => null);
R.check('đồng hồ đếm ngược giao thừa hiện trên đầu màn hình', /Giao thừa còn (02:5\d|03:00)/.test(await A.page.evaluate(() => (document.getElementById('tet-countdown') || {}).textContent || '')));
await shot(A.page, 'tet-countdown.png');

// sảnh Tết
await A.page.click('#tabs [data-tab="menu"]');
await A.page.click('[data-menu="tienlen"]');
await A.page.waitForSelector('#tl-root[data-tet="1"]', { timeout: 8000 }).catch(() => null);
R.check('sảnh Tiến Lên màu Tết, dải chúc chạy chữ, đèn lồng', !!(await A.page.$('#tl-root[data-tet="1"]')) && !!(await A.page.$('.tet-banner')) && !!(await A.page.$('#tet-deco .tet-lantern')));
await shot(A.page, 'tet-lobby.png');
await A.page.click('[data-tl="to-xd"]');
await A.page.waitForSelector('#xd-root[data-tet="1"]', { timeout: 8000 }).catch(() => null);
R.check('sảnh Xì Dách cũng màu Tết', !!(await A.page.$('#xd-root[data-tet="1"] .tet-banner')));
await A.page.click('[data-xd-form="create"] button');
await A.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
const id = (await xd(A)).roomId;
await B.page.evaluate(async (id) => { await window.XD.open(); await window.XD.join(id); }, id);
await B.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
await A.page.waitForTimeout(500);

// biểu cảm + đồ ném Tết
await A.page.click('[data-xd="chat-toggle"]');
R.check('biểu cảm Tết 🧧 có trong khung chat', !!(await A.page.$('.tl-chat-pop [data-emoji="🧧"]')));
await A.page.click('[data-xd="chat-toggle"]');
const bId = (await xd(B)).view.me;
await A.page.click(`[data-pod="${bId}"]`);
await A.page.waitForSelector('#xd-root .tl-throw', { timeout: 5000 }).catch(() => null);
R.check('menu ném đồ có pháo tép 🧨 và hàng 🧧 Lì xì', !!(await A.page.$('#xd-root .tl-throw [data-item="phao_tep"]')) && !!(await A.page.$('#xd-root .tl-lixi-row [data-xd="lixi"]')));
await shot(A.page, 'tet-throw-menu.png');
const sheetIn = await A.page.evaluate(() => { const m = document.querySelector('#xd-root .tl-throw-sheet'); if (!m) return false; const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
R.check('khung ném đồ / lì xì nằm gọn trong màn hình (không phải kéo ngang)', sheetIn);

// lì xì 10.000 thật
const ga0 = (await player(A.page)).gold, gb0 = (await player(B.page)).gold;
await A.page.click('#xd-root .tl-lixi-row [data-amount="10000"]');
await B.page.waitForSelector('.tet-lixi', { timeout: 5000 }).catch(() => null);
const flew = !!(await B.page.$('.tet-lixi'));
await A.page.waitForTimeout(1500);
await B.page.waitForFunction((g) => window.__hl.player().gold >= g + 10000, gb0, { timeout: 8000 }).catch(() => null);
const ga1 = (await player(A.page)).gold, gb1 = (await player(B.page)).gold;
R.check('lì xì 10.000: bao lì xì bay sang B, A trừ 10.000, B cộng 10.000', flew && ga0 - ga1 === 10000 && gb1 - gb0 === 10000, JSON.stringify([ga0, ga1, gb0, gb1]));
await shot(B.page, 'tet-lixi.png');

// chia bài: pháo hoa / hoa mai không lỗi; Bà Chủ Sòng chào Tết
await A.page.click('[data-xd="add_bot"]').catch(() => null);
await A.page.click('[data-xd="start"]');
await A.page.waitForTimeout(2500);
await shot(A.page, 'tet-table.png');

// tắt Tết → hết màu Tết
await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'auto' }).catch(() => null));
await A.page.click('[data-xd="lobby"]');
await A.page.waitForSelector('[data-xd-form="create"], [data-xd="back-table"]', { timeout: 8000 });
await A.page.waitForTimeout(500);
R.check('trả về Tự động (chưa tới Tết): sảnh hết màu Tết', !(await A.page.$('#xd-root[data-tet="1"]')) && !(await A.page.$('#xd-root .tet-banner')) && !(await A.page.$('#tet-deco')));
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
