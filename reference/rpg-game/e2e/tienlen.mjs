// Phase 17: Tiến Lên Miền Nam — sảnh, mở bàn, thêm máy, chơi hết ván bằng nút Gợi ý / Đánh / Bỏ lượt,
// chat bàn, biểu cảm, ném đồ (trừ vàng), xem lại ván; người thứ hai xem trận trên điện thoại.
// Chạy: node e2e/tienlen.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, shot, overflowX } from './lib.mjs';

const R = reporter('tienlen');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk' });
const B = await newPlayer(browser, { cls: 'elf', viewport: { width: 390, height: 844 } });
const tl = (page) => page.evaluate(() => window.TL.state());

R.check('Làng không còn NPC Bà Chủ Sòng', await A.page.evaluate(() => !window.GAME_DATA.WORLD.maps.village.npcs.some((n) => n.role === 'tienlen' || n.id === 'dealer')));

// ---------- sòng bài chỉ hiện khi quản trị mở ----------
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'off' }));
await A.page.click('#tabs [data-tab="menu"]');
await A.page.waitForFunction(() => window.TetFx.info && window.TetFx.info.casino === false, null, { timeout: 8000 }).catch(() => null);
await A.page.waitForTimeout(300);
R.check('sòng bài đóng: Menu không có nút Sòng bài; server từ chối vào sảnh', !(await A.page.$('[data-menu="tienlen"]')) && await A.page.evaluate(async () => { try { await window.Net.tl('lobby'); return false; } catch (e) { return /đóng/.test(String((e && e.msg) || e)); } }));
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' }));
await A.page.waitForSelector('[data-menu="tienlen"]', { timeout: 8000 }).catch(() => null);
R.check('quản trị mở: Menu hiện nút Sòng bài (không cần tải lại)', !!(await A.page.$('[data-menu="tienlen"]')));

// ---------- sảnh ----------
await A.page.click('[data-menu="tienlen"]');
await A.page.waitForSelector('#tl-root:not([hidden]) [data-tl-form="create"]', { timeout: 8000 });
R.check('Menu → 🃏 Tiến Lên mở sảnh', (await tl(A.page)).screen === 'lobby');
await shot(A.page, 'tienlen-lobby.png');

// ---------- mở bàn, thêm 3 máy ----------
await A.page.fill('[data-tl-form="create"] input[name="stake"]', '0');
await A.page.click('[data-tl-form="create"] button');
await A.page.waitForFunction(() => window.TL.state().screen === 'table', null, { timeout: 8000 });
for (const lv of ['easy', 'normal', 'normal']) {
  await A.page.click(`[data-tl="add-bot"][data-level="${lv}"]`);
  await A.page.waitForTimeout(250);
}
let s = await tl(A.page);
R.check('bàn có 4 người (mình + 3 máy), mình là chủ', s.view.players.length === 4 && s.view.host === s.view.me, JSON.stringify(s.view.players.map((p) => p.name)));
const gold0 = (await player(A.page)).gold;

// ---------- chia bài, chơi bằng nút ----------
await A.page.click('[data-tl="start"]');
await A.page.waitForFunction(() => { const v = window.TL.state().view; return v && (v.status === 'playing' || v.games_played === 1); }, null, { timeout: 8000 });
// tải lại trang giữa ván (như ra app khác lâu): vào lại tự mở bàn, vẫn trong ván
{
  const before = (await tl(A.page)).view;
  if (before.status === 'playing') {
    await A.page.reload();
    await A.page.waitForFunction(() => window.TL && window.TL.state().screen === 'table', null, { timeout: 20000 }).catch(() => null);
    const after = (await tl(A.page)).view;
    R.check('tải lại trang giữa ván: tự mở lại bàn, vẫn trong ván', !!after && after.status === 'playing' && after.me === before.me && after.game && after.game.seats.includes(after.me), JSON.stringify(after && after.status));
  }
}
let shotMid = false, plays = 0;
// mỗi nước của máy cách 1 giây: một ván 4 người có thể mất 1–2 phút
const until = Date.now() + 180000;
while (Date.now() < until) {
  s = await tl(A.page);
  const v = s.view;
  if (v.status === 'waiting' && v.games_played === 1) break;
  if (v.status === 'playing' && v.game.current === v.me) {
    if (!shotMid) { await shot(A.page, 'tienlen-table.png'); shotMid = true; }
    await A.page.click('[data-tl="hint"]');
    await A.page.waitForTimeout(200);
    const canPlay = await A.page.$eval('[data-tl="play"]', (b) => !b.disabled).catch(() => false);
    if (canPlay) { await A.page.click('[data-tl="play"]'); plays++; }
    else if (await A.page.$('[data-tl="pass"]')) await A.page.click('[data-tl="pass"]');
    await A.page.waitForTimeout(250);
  } else {
    await A.page.waitForTimeout(150);
  }
}
s = await tl(A.page);
R.check('hết ván: bảng kết quả, ván đã chơi = 1', s.view.status === 'waiting' && s.view.games_played === 1 && !!(await A.page.$('.tl-results')), `plays ${plays}`);
R.check('đã đánh bằng nút Gợi ý → Đánh (hoặc tới trắng)', plays > 0 || (s.view.game.instant_winners || []).length > 0, `plays ${plays}`);
await shot(A.page, 'tienlen-result.png');
const rev = s.view.game && s.view.game.revealed ? Object.keys(s.view.game.revealed).filter((k) => +k !== s.view.me).length : 0;
R.check('hết ván: bài còn lại của người chưa hết bài lật lên cho cả bàn', (rev === 0 || (await A.page.$$('.tl-revealed')).length === rev) || s.view.game.instant_winners.length > 0, 'revealed ' + rev);

R.check('tiền trên ghế: 💰 và số cùng một hàng', await A.page.evaluate(() => { const ls = [...document.querySelectorAll('.money-line')]; return ls.length > 0 && ls.every((e) => e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).lineHeight || '20') * 1.6 + 2); }));
// ---------- chat, biểu cảm, ném đồ ----------
await A.page.click('[data-tl="chat-toggle"]');
await A.page.fill('[data-tl-form="chat"] input[name="text"]', 'Ván hay quá!');
await A.page.click('[data-tl-form="chat"] button');
await A.page.waitForFunction(() => [...document.querySelectorAll('.tl-speech')].some((l) => l.textContent.includes('Ván hay quá!')), null, { timeout: 5000 }).catch(() => null);
R.check('chat bàn: tin hiện bong bóng trên ghế người nói, khung chat tự đóng', await A.page.evaluate(() => [...document.querySelectorAll('.tl-speech')].some((l) => l.textContent.includes('Ván hay quá!')) && !document.querySelector('.tl-chat-pop')));
R.check('không còn mục chat dưới cùng bàn', !(await A.page.$('.tl-chat-log')));
await A.page.click('[data-tl="chat-toggle"]');
await A.page.click('.tl-chat-pop [data-tl="react"]');
await A.page.waitForSelector('.tl-react', { timeout: 4000 }).catch(() => null);
R.check('biểu cảm hiện trên ghế mình', !!(await A.page.$('.tl-react')));
const target = await A.page.$('.tl-seat.target .tl-name');
await target.click();
R.check('menu ném đồ nằm trên các ghế khác (bấm được)', await A.page.evaluate(() => { const b = document.querySelector('.tl-throw [data-item="tomato"]'); if (!b) return false; const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && b.contains(hit); }));
await A.page.setViewportSize({ width: 390, height: 844 });
await A.page.waitForTimeout(300);
await shot(A.page, 'tienlen-throw-menu.png');
await A.page.click('.tl-throw [data-item="tomato"]');
await A.page.waitForSelector('.tl-throw-fly', { timeout: 3000 }).catch(() => null);
R.check('ném đồ: món bay từ ghế mình sang ghế người nhận', !!(await A.page.$('.tl-throw-fly')));
await A.page.waitForSelector('.tl-mark', { timeout: 4000 }).catch(() => null);
const fanOver = await A.page.evaluate(() => [...document.querySelectorAll('.tl-ring .tl-seat')].filter((s) => { const f = s.querySelector('.tl-fan'); if (!f) return false; const a = s.getBoundingClientRect(), b = f.getBoundingClientRect(); return b.left < a.left - 1 || b.right > a.right + 1; }).length);
R.check('mặt sau bài xòe gọn trong khung ghế (điện thoại)', fanOver === 0, 'lố ' + fanOver);
R.check('không còn nút Thổi bài', !(await A.page.$('[data-tl="blow"]')));
await A.page.setViewportSize({ width: 1280, height: 900 });
await A.page.waitForTimeout(300);
R.check('ném cà chua: dấu hiện trên ghế, trừ 1 vàng', !!(await A.page.$('.tl-mark')) && (await player(A.page)).gold === gold0 - 1, `${gold0} → ${(await player(A.page)).gold}`);

// ---------- người thứ hai xem trận trên điện thoại ----------
await B.page.evaluate(() => window.TL.open());
await B.page.waitForSelector(`[data-tl="watch"][data-id="${s.roomId}"]`, { timeout: 8000 }).catch(() => null);
await B.page.click(`[data-tl="watch"][data-id="${s.roomId}"]`);
await B.page.waitForFunction(() => window.TL.state().screen === 'watch', null, { timeout: 5000 }).catch(() => null);
const sb = await tl(B.page);
R.check('xem trận: thấy bàn, không có bài trên tay', sb.screen === 'watch' && sb.view.me == null && !(await B.page.$('#tl-hand')));
R.check('bàn trên điện thoại không tràn ngang', !(await overflowX(B.page)));
await shot(B.page, 'tienlen-watch-mobile.png');
await A.page.waitForFunction(() => (window.TL.state().view.spectators || 0) >= 1, null, { timeout: 4000 }).catch(() => null);
R.check('chủ bàn thấy 👀 1 người xem', ((await tl(A.page)).view.spectators || 0) >= 1);

// ---------- mời bạn vào bàn (tin riêng có mã phòng, bấm Vào bàn) ----------
const uidA = await A.page.evaluate(() => window.Net.userId);
const uidB = await B.page.evaluate(() => window.Net.userId);
await A.page.evaluate((name) => window.Net.friends('request', { name }), B.name);
await B.page.evaluate((uid) => window.Net.friends('accept', { uid }), uidA);
await A.page.click('[data-tl="remove-bot"]');
await A.page.waitForTimeout(400);
await A.page.click('[data-tl="invite-open"]');
await A.page.waitForSelector(`[data-tl="invite"][data-uid="${uidB}"]`, { timeout: 5000 });
await shot(A.page, 'tienlen-invite.png');
await A.page.click(`[data-tl="invite"][data-uid="${uidB}"]`);
await B.page.waitForSelector('#tl-invite-pop [data-pop="join"]', { timeout: 8000 }).catch(() => null);
R.check('bạn nhận thông báo mời có nút Vào bàn', !!(await B.page.$('#tl-invite-pop [data-pop="join"]')));
await B.page.click('#tl-invite-pop [data-pop="join"]');
await B.page.waitForFunction(() => { const s = window.TL.state(); return s.screen === 'table' && s.view && s.view.me != null; }, null, { timeout: 8000 }).catch(() => null);
await A.page.waitForFunction((n) => window.TL.state().view.players.some((p) => p.name === n), B.name, { timeout: 5000 }).catch(() => null);
R.check('bấm Vào bàn là ngồi vào bàn của chủ', (await tl(A.page)).view.players.some((p) => p.name === B.name));

// ---------- xem lại ván ----------
await A.page.click('[data-tl="lobby"]');
await A.page.click('[data-tl="history"]');
await A.page.waitForSelector('[data-tl="replay"]', { timeout: 8000 }).catch(() => null);
R.check('Ván đã chơi: có 1 ván', (await A.page.$$('[data-tl="replay"]')).length === 1);
R.check('Ván đã chơi: ngày giờ đọc được (không Invalid Date)', await A.page.evaluate(() => { const t = document.getElementById('tl-root').textContent; return !/Invalid Date/.test(t) && /\d{1,2}:\d{2}/.test(t); }));
await A.page.click('[data-tl="replay"]');
await A.page.waitForSelector('.tl-rp-controls', { timeout: 5000 }).catch(() => null);
await A.page.click('[data-tl="frame"][data-to="last"]');
const ev = await A.page.textContent('.tl-ev');
R.check('xem lại ván: tới bước cuối là "Hết ván"', ev.includes('Hết ván'), ev);
await shot(A.page, 'tienlen-replay.png');

// ---------- đóng sảnh, về bản đồ ----------
await A.page.click('[data-tl="close"]');
R.check('‹ Bản đồ đóng lớp phủ', await A.page.evaluate(() => !window.TL.isOpen() && document.getElementById('tl-root').hidden));

R.check('tiền viết tắt: 125.09M, 100.38k, 950, 1.15M', await A.page.evaluate(() => [window.Money.short(125091106), window.Money.short(100380), window.Money.short(950), window.Money.short(1150000)].join(',') === '125.09M,100.38k,950,1.15M'));
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
