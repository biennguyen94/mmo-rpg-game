// Xì Dách: Sảnh Tiến Lên → tab 🂡 Xì Dách, mở bàn (A làm cái), B vào, thêm máy, chia; B không thấy bài máy;
// B rút / dằn; A (cái) rút tới đủ điểm, xét B riêng rồi xét hết; ván xong thấy hết bài; đề xuất B làm cái, B đồng ý.
// Chạy: node e2e/xidach.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot } from './lib.mjs';

const R = reporter('xidach');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const B = await newPlayer(browser, { cls: 'elf' });
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' })); // sòng bài chỉ mở khi quản trị mở
await A.page.waitForFunction(() => window.TetFx.info && window.TetFx.info.casino, null, { timeout: 8000 }).catch(() => null);
adm.page.on('dialog', (d) => d.accept());
for (const P of [A, B]) P.page.on('dialog', (d) => d.accept());
const xd = (P) => P.page.evaluate(() => window.XD.state());

await A.page.click('#tabs [data-tab="menu"]');
await A.page.click('[data-menu="tienlen"]');
await A.page.waitForSelector('[data-tl="to-xd"]', { timeout: 8000 });
await A.page.click('[data-tl="to-xd"]');
await A.page.waitForSelector('[data-xd-form="create"]', { timeout: 8000 });
R.check('tab Xì Dách mở sảnh Xì Dách', !!(await A.page.$('[data-xd="to-tl"]')));
await shot(A.page, 'xd-lobby.png');
await adm.page.evaluate(() => window.Net.admin('tienlen_table', { id: 'tet' }).catch(() => null));
await A.page.evaluate(() => localStorage.setItem('hl-tl-theme', 'dark'));
await A.page.click('[data-xd-form="create"] button');
await A.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
const id = (await xd(A)).roomId;

await B.page.evaluate(() => window.XD.open());
await B.page.waitForSelector(`[data-xd="join"][data-id="${id}"]`, { timeout: 8000 });
await B.page.click(`[data-xd="join"][data-id="${id}"]`);
await B.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
await adm.page.evaluate(async (id) => { await window.XD.open(); await window.XD.join(id); }, id);
await adm.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
await A.page.waitForSelector('[data-xd="add_bot"]', { timeout: 8000 });
// như Tiến Lên: tiêu đề không có mã bàn, có nút âm thanh; biểu cảm, ném đồ (bay sang ghế người nhận), chat bàn
R.check('tiêu đề bàn chỉ "Xì Dách" (mã bàn ở dòng dưới), có nút 🔊', !(await A.page.$eval('.tl-head h2', (e) => e.textContent)).includes(id) && !!(await A.page.$('[data-xd="sound"]')) && (await A.page.$eval('.tl-info', (e) => e.textContent)).includes(id));
await A.page.click('[data-xd="chat-toggle"]');
await A.page.click('.tl-chat-pop [data-xd="react"]');
await B.page.waitForSelector('#xd-root .tl-react', { timeout: 5000 }).catch(() => null);
R.check('biểu cảm của A hiện ở ghế A trên máy B', !!(await B.page.$('#xd-root .tl-react')));
const bIdT = (await xd(B)).view.me;
await A.page.click(`[data-pod="${bIdT}"]`);
await A.page.waitForSelector('#xd-root .tl-throw [data-item="tomato"]', { timeout: 5000 }).catch(() => null);
await A.page.click('#xd-root .tl-throw [data-item="tomato"]');
await B.page.waitForSelector('.tl-throw-fly', { timeout: 4000 }).catch(() => null);
const flew = !!(await B.page.$('.tl-throw-fly'));
await B.page.waitForSelector('#xd-root .tl-mark', { timeout: 4000 }).catch(() => null);
R.check('ném cà chua: bay sang ghế B, B thấy dấu', flew && !!(await B.page.$('#xd-root .tl-mark')));
await A.page.click('[data-xd="chat-toggle"]');
await A.page.click('.tl-chat-pop [data-xd="phrase"]');
await B.page.waitForSelector('#xd-root .xd-speech', { timeout: 5000 }).catch(() => null);
R.check('chat bàn: B thấy câu A gửi thành bong bóng trên ghế A', !!(await B.page.$('#xd-root .xd-speech')));
R.check('bàn chờ Xì Dách có Máy dễ / Máy thường / Ẩn khỏi sảnh / Mời bạn / Mức cược / mã bàn',
  !!(await A.page.$('[data-xd="add_bot"][data-level="easy"]')) && !!(await A.page.$('[data-xd="add_bot"][data-level="normal"]')) && !!(await A.page.$('[data-xd="private"]')) && !!(await A.page.$('[data-xd="invite-open"]')) && !!(await A.page.$('[data-xd-form="stake"]')));
await A.page.click('[data-xd="invite-open"]');
await A.page.waitForSelector('#xd-root .tl-invite', { timeout: 8000 }).catch(() => null);
R.check('Mời bạn mở danh sách bạn bè', !!(await A.page.$('#xd-root .tl-invite')));
await A.page.click('[data-xd="invite-open"]');
await A.page.click('[data-xd="add_bot"]');
await A.page.waitForTimeout(300);
await A.page.click('[data-xd="start"]');
await B.page.waitForFunction(() => { const v = window.XD.state().view; return v && v.round === 1; }, null, { timeout: 8000 });
let v = (await xd(B)).view;
R.check('A làm cái (người mở bàn chọn)', v.dealer === v.host, JSON.stringify([v.dealer, v.host]));
const bot = v.seats.find((s) => s.bot);
R.check('B không thấy bài máy chưa lật', !bot.cards || !!bot.result, JSON.stringify(bot));
R.check('B thấy bài mình', Array.isArray(v.seats.find((s) => s.id === v.me).cards));

// đang gõ chat thì bàn vẽ lại (máy đánh, rút bài) không làm mất chữ / ô gõ
await A.page.click('[data-xd="chat-toggle"]');
await A.page.fill('.tl-chat-pop input', 'đang gõ dở');
await A.page.evaluate(() => { window.__chatInput = document.querySelector('.tl-chat-pop input'); window.__wrap = document.querySelector('#xd-root .tl-wrap'); });
await B.page.evaluate(() => window.Net.xd('react', { emoji: '😂' }).catch(() => null));
await B.page.evaluate(() => window.Net.xd('draw', {}).catch(() => null));
await A.page.waitForTimeout(1500);
const keep = await A.page.evaluate(() => { const i = document.querySelector('.tl-chat-pop input'); return !!i && i === window.__chatInput && i.value === 'đang gõ dở' && document.querySelector('#xd-root .tl-wrap') !== window.__wrap; });
R.check('đang gõ chat, bàn vẽ lại (có người rút / đánh) không mất chữ, không đổi ô gõ', keep);
await A.page.click('[data-xd="chat-toggle"]');

// mất kết nối giữa ván (tải lại trang, như ra app khác lâu): vào lại tự mở bàn, vẫn trong ván
const bId0 = (await xd(B)).view.me;
await B.page.reload();
await B.page.waitForFunction(() => window.XD && window.XD.state().screen === 'table', null, { timeout: 20000 }).catch(() => null);
const bv = (await xd(B)).view;
const bSeat = bv && bv.seats.find((s) => s.id === bId0);
R.check('B tải lại trang giữa ván: tự mở lại bàn, vẫn trong ván, không cần bấm', !!bSeat && bSeat.connected && bSeat.in_game && bv.me === bId0, JSON.stringify(bSeat && [bSeat.connected, bSeat.in_game]));

// quản trị ngồi bàn: 👁 thấy bài cả bàn (chỉ mình), rồi rời bàn
await adm.page.waitForFunction(() => { const v = window.XD.state().view; return v && v.round === 1; }, null, { timeout: 8000 });
await adm.page.click('[data-xd="peek"]');
await adm.page.waitForSelector('#xd-root .tl-card.peek', { timeout: 8000 }).catch(() => null);
R.check('quản trị 👁 xem bài cả bàn', (await adm.page.$$('#xd-root .tl-card.peek')).length >= 2);
R.check('quản trị 👁 thấy lá sắp bốc trên bộ bài (5 lá, đúng thứ tự)', (await adm.page.$$('#xd-root .xd-peek-deck .tl-card')).length === 5);
R.check('quản trị 👁 thấy điểm từng tay (như lúc lật bài)', (await adm.page.$$('#xd-root .xd-pts.peek')).length >= 1);
await shot(adm.page, 'xd-admin-peek.png');
// điện thoại: ô người chơi đè lên hàng lá sắp bốc thì mờ đi (thấy lá bên dưới), ô không đè giữ nguyên
const vp0 = adm.page.viewportSize();
await adm.page.setViewportSize({ width: 390, height: 844 });
await adm.page.evaluate(() => window.XD.render && window.XD.render());
await adm.page.waitForTimeout(400);
const veil = await adm.page.evaluate(() => {
  const d = document.querySelector('#xd-root .xd-peek-deck').getBoundingClientRect();
  return [...document.querySelectorAll('#xd-root .xd-pod')].map((el) => {
    const r = el.getBoundingClientRect();
    return [r.left < d.right && d.left < r.right && r.top < d.bottom && d.top < r.bottom, el.classList.contains('peek-veil')];
  });
});
R.check('quản trị 👁 (điện thoại): ô đè lên hàng lá sắp bốc mờ đi, ô khác giữ nguyên', veil.every(([o, v]) => o === v), JSON.stringify(veil));
await shot(adm.page, 'xd-admin-peek-phone.png');
await adm.page.setViewportSize(vp0);
await adm.page.click('[data-xd="leave"]');

// khoe bài: B chọn 1 lá rồi khoe, A thấy đúng lá đó, lá kia vẫn úp
v = (await xd(B)).view;
if (v.status === 'playing' && !v.seats.find((s) => s.id === v.me).result) {
  const c = v.seats.find((s) => s.id === v.me).cards[0];
  await B.page.click(`[data-xd="pick"][data-card="${c}"]`);
  await B.page.click('[data-xd="show"]');
  await A.page.waitForFunction((c) => window.XD.state().view.seats.some((s) => (s.shown || []).includes(c)), c, { timeout: 8000 }).catch(() => null);
  const bs = (await xd(A)).view.seats.find((s) => (s.shown || []).includes(c));
  R.check('khoe bài: A thấy lá B khoe, lá kia vẫn úp', !!bs && !bs.cards && bs.shown.length === 1, JSON.stringify(bs));
  await shot(A.page, 'xd-show.png');
}

// lượt nhà con: B (nếu không bị xử lúc chia) rút tới ≥ 16 rồi dằn
for (let i = 0; i < 8; i++) {
  v = (await xd(B)).view;
  if (v.status !== 'playing' || v.phase !== 'players') break;
  if (v.current === v.me) {
    const me = v.seats.find((s) => s.id === v.me);
    await B.page.click(me.points < 16 ? '[data-xd="draw"]' : '[data-xd="stand"]');
  }
  await B.page.waitForTimeout(700);
}
await shot(B.page, 'xd-player.png');

// lượt cái: A rút tới đủ điểm, xét B riêng, rồi xét hết
await A.page.waitForFunction(() => { const v = window.XD.state().view; return v && (v.phase === 'dealer' || v.status !== 'playing'); }, null, { timeout: 15000 }).catch(() => null);
v = (await xd(A)).view;
if (v.status === 'playing') {
  for (let i = 0; i < 4 && !(await xd(A)).view.dealer_ready; i++) { await A.page.click('[data-xd="draw"]'); await A.page.waitForTimeout(400); }
  await shot(A.page, 'xd-dealer.png');
  const bId = (await xd(B)).view.me;
  const btn = await A.page.$(`[data-xd="check"][data-id="${bId}"]`);
  if (btn) {
    await btn.click();
    await B.page.waitForFunction(() => { const v = window.XD.state().view; return !!v.seats.find((s) => s.id === v.me).result; }, null, { timeout: 8000 }).catch(() => null);
    const bv = (await xd(B)).view;
    R.check('xét riêng B: B có kết quả, thấy bài cái', !!bv.seats.find((s) => s.id === bv.me).result && Array.isArray(bv.seats.find((s) => s.game_dealer).cards));
  }
  if ((await xd(A)).view.status === 'playing') await A.page.click('[data-xd="check_all"]');
}
await A.page.waitForFunction(() => window.XD.state().view.status === 'waiting', null, { timeout: 8000 }).catch(() => null);
v = (await xd(B)).view;
R.check('ván xong: mọi nhà con có kết quả, thấy hết bài', v.status === 'waiting' && v.seats.every((s) => s.game_dealer || s.result) && v.seats.every((s) => Array.isArray(s.cards)), JSON.stringify(v.seats.map((s) => [s.name, s.result && s.result.outcome])));
await shot(A.page, 'xd-done.png');

// ván đã chơi: A (đang ở bàn) về sảnh mở 📜 rồi quay lại bàn
await A.page.click('[data-xd="lobby"]');
await A.page.waitForSelector('[data-xd="history"]', { timeout: 8000 });
await A.page.click('[data-xd="history"]');
await A.page.waitForSelector('[data-xd="game"]', { timeout: 8000 }).catch(() => null);
await A.page.click('[data-xd="game"]');
await A.page.waitForSelector('.xd-game-row', { timeout: 8000 }).catch(() => null);
R.check('📜 Ván đã chơi: thấy ván vừa xong, đủ bài cả bàn', (await A.page.$$('.xd-game-row')).length >= 3 && (await A.page.$$('.xd-game-row .tl-card')).length >= 6);
await shot(A.page, 'xd-history.png');
await A.page.click('[data-xd="history"]');
await A.page.click('[data-xd="lobby"]');
await A.page.waitForSelector('[data-xd="back-table"]', { timeout: 8000 });
await shot(A.page, 'xd-lobby-head.png');
await A.page.click('[data-xd="back-table"]');
await A.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });

// đề xuất B làm cái: B đồng ý
await A.page.selectOption('#xd-propose', String((await xd(B)).view.me));
await A.page.click('[data-xd="propose"]');
await B.page.waitForSelector('[data-xd="yes"]', { timeout: 8000 });
const propTop = await B.page.evaluate(() => document.querySelector('.xd-proposal-top').getBoundingClientRect().top);
R.check('lời mời làm cái hiện ngay dưới thanh tiêu đề (dễ thấy)', propTop < 200, 'top ' + Math.round(propTop));
await shot(B.page, 'xd-proposal.png');
await B.page.click('[data-xd="yes"]');
await A.page.waitForFunction(() => { const v = window.XD.state().view; return v.mode === 'fixed' && /nhận/.test(v.note || ''); }, null, { timeout: 8000 }).catch(() => null);
v = (await xd(A)).view;
R.check('đề xuất B làm cái, B đồng ý: B làm cái và thành chủ phòng', v.dealer === (await xd(B)).view.me && v.host === v.dealer, JSON.stringify([v.dealer, v.note]));
await A.page.click('[data-xd="theme"]');
await shot(A.page, 'xd-light.png');
// bàn đông: 1 người + 9 máy, ghế quanh bàn không tràn ngang màn hình điện thoại
await A.page.click('[data-xd="leave"]');
await A.page.waitForSelector('[data-xd-form="create"]', { timeout: 8000 });
await A.page.click('[data-xd-form="create"] button');
await A.page.waitForFunction(() => window.XD.state().screen === 'table', null, { timeout: 8000 });
for (let i = 0; i < 9; i++) { await A.page.click('[data-xd="add_bot"]'); await A.page.waitForTimeout(150); }
await A.page.click('[data-xd="start"]');
await A.page.waitForTimeout(1000);
const flying = await A.page.evaluate(() => document.querySelectorAll('#xd-fly-layer .xd-fly').length);
await A.page.waitForTimeout(3000);
const left = await A.page.evaluate(() => document.querySelectorAll('#xd-fly-layer .xd-fly').length);
R.check('chia bài bàn 10 người: lá vẫn bay sau 1 giây (không bị cắt), bay hết sau đó', flying >= 5 && left === 0, JSON.stringify([flying, left]));
const notAbs = await A.page.evaluate(() => [...document.querySelectorAll('.xd-pod')].filter((e) => getComputedStyle(e).position !== 'absolute').length);
R.check('ghế đang tới lượt vẫn nằm đúng chỗ quanh bàn (không bị đẩy lên)', notAbs === 0, 'lệch ' + notAbs);
const over = await A.page.evaluate(() => [...document.querySelectorAll('.xd-pod')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -2 || r.right > innerWidth + 2; }).length);
R.check('bàn 10 người: 10 ghế quanh bàn, không tràn ngang', (await A.page.$$('.xd-pod')).length === 10 && over === 0, 'tràn ' + over);
await shot(A.page, 'xd-crowd.png');
// mặt bàn Tết + giao diện tối: bàn bầu dục vẫn đủ cao, ghế mình không đè khung bài to
const geo = await A.page.evaluate(() => { const o = document.querySelector('.xd-oval').getBoundingClientRect(); const me = document.querySelector('.xd-pod.is-me'); const h = document.querySelector('.xd-myhand'); return { oh: o.height, ow: o.width, gap: me && h ? h.getBoundingClientRect().top - me.getBoundingClientRect().bottom : 99 }; });
R.check('mặt bàn Tết: bàn bầu dục đủ cao, ghế mình không đè bài to', geo.oh > 150 && geo.gap >= 0, JSON.stringify(geo));
await adm.page.evaluate(() => window.Net.admin('tienlen_table', { id: 'felt' }).catch(() => null));
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, A.errors.concat(B.errors).join(' | '));
await R.done(browser);
