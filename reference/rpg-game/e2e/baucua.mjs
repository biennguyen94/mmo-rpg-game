// Bầu Cua Tôm Cá: quản trị mở → tab 🦀 Bầu Cua ở sảnh; bàn chơi vui có máy: chọn chip, đặt ô (chip bay), nhà cái lắc
// (bát lắc), mở bát (hột bật ra, ô thắng sáng), xu cộng / trừ đúng; bàn cược vàng 2 người thật trả vàng đúng; đóng thì ẩn tab.
// Ô quản trị Tết không tràn trên điện thoại, chọn được từ ngày / tới ngày.
// Chạy: node e2e/baucua.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, shot } from './lib.mjs';

const R = reporter('baucua');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' })); // sòng bài chỉ mở khi quản trị mở
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const B = await newPlayer(browser, { cls: 'elf', viewport: { width: 390, height: 844 } });
await adm.admin('add_gold', A.name, { amount: 2000000 });
await adm.admin('add_gold', B.name, { amount: 500000 });
const bc = (P) => P.page.evaluate(() => window.BC.state());

// đóng → không có tab; mở → có tab
await adm.page.evaluate(() => window.Net.admin('baucua_mode', { mode: 'off' }));
await A.page.click('#tabs [data-tab="menu"]');
await A.page.click('[data-menu="tienlen"]');
await A.page.waitForSelector('[data-tl="to-xd"]', { timeout: 8000 });
R.check('Bầu Cua đóng: sảnh không có tab Bầu Cua', !(await A.page.$('[data-tl="to-bc"]')));
await adm.page.evaluate(() => window.Net.admin('baucua_mode', { mode: 'on' }));
await A.page.waitForFunction(() => window.TetFx.info && window.TetFx.info.baucua, null, { timeout: 8000 }).catch(() => null);
await A.page.click('[data-tl="refresh"]');
await A.page.waitForSelector('[data-tl="to-bc"]', { timeout: 8000 }).catch(() => null);
R.check('quản trị mở: có tab 🦀 Bầu Cua, không tràn ngang', !!(await A.page.$('[data-tl="to-bc"]')) && await A.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
await A.page.click('[data-tl="to-bc"]');
await A.page.waitForSelector('[data-bc-form="create"]', { timeout: 8000 });
R.check('sảnh Bầu Cua có 6 hình bầu cua tôm cá gà nai', (await A.page.$$('.bc-hero-art .bc-art')).length === 6);
await shot(A.page, 'bc-lobby.png');

// bàn chơi vui: A làm cái + 2 máy; B vào đặt
await A.page.click('[data-bc-form="create"] button');
await A.page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 });
const id = (await bc(A)).roomId;
await A.page.click('[data-bc="add_bot"]'); await A.page.waitForTimeout(200); await A.page.click('[data-bc="add_bot"]');
await B.page.evaluate(async (id) => { await window.BC.open(); await window.BC.join(id); }, id);
await B.page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 });
R.check('chưa lắc: B chưa đặt được, thấy "chờ nhà cái lắc"', (await B.page.$$('.bc-cell[disabled]')).length === 6 && (await B.page.textContent('.bc-phase')).includes('Chờ nhà cái lắc'));
R.check('ghế của mình dọc như ghế khác; tiền trên ghế hiện đủ, không bị cắt', await B.page.evaluate(() => getComputedStyle(document.querySelector('.bc-seat.me')).display === 'block' && [...document.querySelectorAll('.bc-seat-bal')].every((e) => e.scrollWidth <= e.clientWidth + 1 && /\d/.test(e.textContent))));
await A.page.click('[data-bc="roll"]');
await A.page.waitForSelector('.bc-bowl.shaking', { timeout: 3000 }).catch(() => null);
R.check('nhà cái lắc trước: bát úp lắc', !!(await A.page.$('.bc-bowl.shaking')));
await shot(A.page, 'bc-shake.png');
await B.page.waitForFunction(() => window.BC.state().view.phase === 'betting', null, { timeout: 8000 });
R.check('lắc xong: bát úp trên đĩa, đồng hồ đặt cược chạy', !!(await B.page.$('.bc-bowl.covered')) && !!(await B.page.$('.bc-bar i')));
await B.page.click('.bc-chip.c2');
await B.page.click('.bc-cell[data-sym="cua"]');
await B.page.click('.bc-cell[data-sym="ga"]');
await B.page.waitForTimeout(400);
let v = (await bc(B)).view;
R.check('B đặt 100 xu vào Cua và Gà (chip mệnh giá 100)', v.board.cua.mine === 100 && v.board.ga.mine === 100, JSON.stringify(v.board));
R.check('nhà cái: nút Mở bát còn khóa khi chưa ai sẵn sàng', await A.page.$eval('[data-bc="open"]', (b) => b.disabled));
await shot(B.page, 'bc-bet.png');
await B.page.click('[data-bc="ready"]');
await B.page.waitForTimeout(300);
R.check('B bấm Sẵn sàng: ô khóa, có dấu ✅ trên ghế', (await B.page.$$('.bc-cell[disabled]')).length === 6 && !!(await B.page.$('.bc-seat.me .bc-ready')));
await A.page.waitForFunction(() => window.BC.state().view.all_ready, null, { timeout: 15000 }).catch(() => null); // máy đặt rồi tự sẵn sàng
R.check('cả bàn (kể cả máy) sẵn sàng: nhà cái bấm được Mở bát', await A.page.$eval('[data-bc="open"]', (b) => !b.disabled));
await shot(A.page, 'bc-ready.png');
R.check('cả bàn sẵn sàng: hiện đếm ngược tự mở bát 20 giây', /Tự mở bát sau \d+s/.test(await A.page.textContent('.bc-phase')) && +(await A.page.textContent('.bc-phase [data-bcdl]')) <= 20);
await A.page.click('[data-bc="open"]');
await B.page.waitForFunction(() => window.BC.state().view.phase === 'result', null, { timeout: 8000 });
await B.page.waitForTimeout(200);
R.check('mở hé bát: bát hé dần, hột chưa lộ hết, chưa sáng ô', !!(await B.page.$('.bc-bowl.peek')) && (await B.page.$$('.bc-die.hidden')).length > 0 && (await B.page.$$('.bc-cell.hit')).length === 0);
await shot(B.page, 'bc-peek.png');
await B.page.waitForTimeout(3000);
v = (await bc(B)).view;
const dice = v.dice, me = v.seats.find((s) => s.id === v.me);
const want = ['cua', 'ga'].reduce((a, s) => { const n = dice.filter((d) => d === s).length; return a + (n ? 100 * n : -100); }, 0);
R.check('mở bát: 3 hột, ô thắng sáng, xu của B đúng luật', dice.length === 3 && me.balance === 10000 + want && (await B.page.$$('.bc-die.pop')).length === 3, JSON.stringify([dice, me.balance, want]));
R.check('ô ra hột sáng, có ×N', (await B.page.$$('.bc-cell.hit')).length === new Set(dice).size);
await shot(B.page, 'bc-result.png');

// xong ván: chờ nhà cái lắc ván mới (không tự sang ván)
await A.page.waitForTimeout(3000);
R.check('xong ván không tự sang ván mới; nhà cái có nút Lắc ván mới, người chơi thấy "chờ nhà cái"', (await bc(A)).view.phase === 'result' && !!(await A.page.$('[data-bc="roll"]')) && (await B.page.textContent('.bc-phase')).includes('Chờ nhà cái'));
// bán cái: A mời B làm cái, B đồng ý; rồi B mời lại A
R.check('giữa hai ván: nhà cái có nút đổi xoay vòng + đề xuất làm cái; thông tin bàn có giới hạn ô', !!(await A.page.$('[data-bc="dealer-mode"]')) && !!(await A.page.$('[data-bc="propose"]')) && (await A.page.textContent('.bc-info')).includes('mỗi ô 10–10k'));
await A.page.click('[data-bc="propose"]');
await B.page.waitForSelector('.xd-proposal-top [data-bc="yes"]', { timeout: 5000 }).catch(() => null);
R.check('B thấy lời mời làm cái (dải trên cùng), A thấy "đang chờ"', !!(await B.page.$('.xd-proposal-top')) && !!(await A.page.$('.xd-proposal-wait')));
await shot(B.page, 'bc-propose.png');
await B.page.click('[data-bc="yes"]');
await B.page.waitForSelector('[data-bc="roll"]', { timeout: 5000 }).catch(() => null);
R.check('B đồng ý: B làm cái, có nút Lắc; A thành nhà con', (await bc(B)).view.host === (await bc(B)).view.me && !(await A.page.$('[data-bc="roll"]')));
await B.page.click('[data-bc="propose"]');
await A.page.waitForSelector('[data-bc="yes"]', { timeout: 5000 });
await A.page.click('[data-bc="yes"]');
await A.page.waitForSelector('[data-bc="roll"]', { timeout: 5000 });
await A.page.click('[data-bc="roll"]');
await B.page.waitForFunction(() => window.BC.state().view.phase === 'betting', null, { timeout: 8000 }).catch(() => null);
R.check('nhà cái lắc ván mới: sang lượt đặt cược', (await bc(B)).view.phase === 'betting');
await B.page.waitForSelector('.bc-bar i', { timeout: 3000 }).catch(() => null);
const bar = await B.page.evaluate(() => { const i = document.querySelector('.bc-bar i'); const left = +document.querySelector('[data-bcdl]').textContent; return { w: parseFloat(i.style.width), left }; });
R.check('đồng hồ sẵn sàng 30 giây, thanh thời gian gần đầy', bar.left >= 27 && bar.left <= 30 && bar.w > 85, JSON.stringify(bar));
await shot(B.page, 'bc-timer.png');

// bàn cược vàng: A làm cái, B đặt 10.000 vào Nai
await A.page.click('[data-bc="leave"]');
await B.page.click('[data-bc="leave"]');
await A.page.waitForSelector('[data-bc-form="create"]', { timeout: 8000 });
await A.page.selectOption('[data-bc-form="create"] select[name="mode"]', 'gold');
await A.page.click('[data-bc-form="create"] button');
await A.page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 });
const gid = (await bc(A)).roomId;
await B.page.evaluate((id) => window.BC.join(id), gid);
await B.page.waitForFunction(() => window.BC.state().view && window.BC.state().view.mode === 'gold', null, { timeout: 8000 });
const ga0 = (await player(A.page)).gold, gb0 = (await player(B.page)).gold;
await A.page.click('[data-bc="roll"]');
await B.page.waitForFunction(() => window.BC.state().view.phase === 'betting', null, { timeout: 8000 });
await B.page.click('.bc-chip.c2');
await B.page.click('.bc-cell[data-sym="nai"]');
await B.page.waitForTimeout(300);
await B.page.click('[data-bc="ready"]');
await A.page.waitForFunction(() => window.BC.state().view.all_ready, null, { timeout: 5000 }).catch(() => null);
await A.page.click('[data-bc="open"]');
await B.page.waitForFunction(() => window.BC.state().view.phase === 'result', null, { timeout: 8000 });
const gd = (await bc(B)).view.dice;
const gn = gd.filter((d) => d === 'nai').length;
const gwant = gn ? 10000 * gn : -10000;
await B.page.waitForFunction((g) => window.__hl.player().gold === g, gb0 + gwant, { timeout: 8000 }).catch(() => null);
const ga1 = (await player(A.page)).gold, gb1 = (await player(B.page)).gold;
R.check('tiền trên ghế: 💰 và số cùng một hàng', await A.page.evaluate(() => { const ls = [...document.querySelectorAll('.money-line')]; return ls.length > 0 && ls.every((e) => e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).lineHeight || '20') * 1.6 + 2); }));
R.check('cược vàng: B ' + (gwant > 0 ? 'ăn' : 'mất') + ' đúng, nhà cái A ngược lại', gb1 - gb0 === gwant && ga0 - ga1 === gwant, JSON.stringify([ga0, ga1, gb0, gb1, gd]));

// ván đã chơi: B về sảnh, mở 📜, xem ván cược vàng vừa xong
await B.page.click('[data-bc="lobby"]');
await B.page.waitForSelector('[data-bc="history"]', { timeout: 8000 });
await B.page.click('[data-bc="history"]');
await B.page.waitForSelector('[data-bc="game"]', { timeout: 8000 }).catch(() => null);
R.check('📜 Ván đã chơi: thấy các ván (có 3 hột)', (await B.page.$$('.bc-hrow')).length >= 2 && (await B.page.$$('.bc-hrow .bc-hdice .bc-art')).length >= 6);
await B.page.click('[data-bc="game"]');
await B.page.waitForSelector('.bc-gdice', { timeout: 8000 }).catch(() => null);
R.check('xem một ván: 3 hột, tiền đặt từng ô, ăn / thua của cả bàn', (await B.page.$$('.bc-gdice .bc-die')).length === 3 && (await B.page.$$('.bc-grow')).length >= 2 && !!(await B.page.$('.bc-hbet')));
await shot(B.page, 'bc-history.png');
// cửa hàng có nút về Bầu Cua
await B.page.click('[data-bc="history"]');
await B.page.click('[data-bc="lobby"]');
await B.page.waitForSelector('[data-bc="shop"]', { timeout: 8000 });
await B.page.click('[data-bc="shop"]');
await B.page.waitForSelector('[data-tl="to-bc"]', { timeout: 8000 }).catch(() => null);
R.check('cửa hàng có tab 🦀 Bầu Cua', !!(await B.page.$('[data-tl="to-bc"]')));
await B.page.click('[data-tl="to-bc"]');
await B.page.waitForFunction(() => window.BC.isOpen(), null, { timeout: 8000 }).catch(() => null);
R.check('bấm tab Bầu Cua ở cửa hàng: về sảnh Bầu Cua', await B.page.evaluate(() => window.BC.isOpen()));

// ô quản trị Tết trên điện thoại: không tràn, có chọn ngày
await adm.page.setViewportSize({ width: 390, height: 844 });
await adm.page.click('#tabs [data-tab="menu"]');
await adm.page.click('[data-menu="admin"]');
await adm.page.waitForSelector('#adm-tet', { timeout: 8000 }).catch(() => null);
if (await adm.page.$('#adm-tet')) await (await adm.page.$('#adm-tet')).scrollIntoViewIfNeeded();
const ov = await adm.page.evaluate(() => { const e = document.getElementById('adm-tet'); return !!e && e.getBoundingClientRect().right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
R.check('ô quản trị Tết không tràn trên điện thoại, có Từ ngày / Tới ngày / Mùng 1', ov && !!(await adm.page.$('#adm-tet-from')) && !!(await adm.page.$('#adm-tet-to')) && !!(await adm.page.$('#adm-tet-newyear')));
await shot(adm.page, 'bc-admin-tet.png');
const rr = await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'auto', from: '2026-11-01', to: '2026-12-31', new_year: '2027-02-06' }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị đặt từ ngày / tới ngày: hôm nay nằm trong khoảng → Tết bật', rr.tet && rr.tet.on === true && rr.tet.from === '2026-11-01', JSON.stringify(rr.tet && [rr.tet.on, rr.tet.from, rr.tet.to]));
await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'auto', from: '2027-01-30', to: '2027-02-15', new_year: '2027-02-06' }).catch(() => null));
await adm.page.evaluate(() => window.Net.admin('baucua_mode', { mode: 'auto' }).catch(() => null));
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
