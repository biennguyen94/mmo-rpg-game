// 🗡 Đồ sát: Bật / Tắt ở dòng báo sự kiện ⏰ (HUD) (DECISIONS "Đồ sát: bấm là đánh"): Tắt (mặc định) → bấm người mở menu
// (Hồ sơ, Đấu trực tiếp, Đồ sát…); Bật → bấm người là đồ sát ngay, kể cả người đang đánh quái (trận đánh quái bị cắt
// ngang). Làng (vùng an toàn) không có nút. Chụp ảnh tmp/e2e/slay-tap-*.png.
// Chạy: node e2e/slay_tap.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, send, shot, fightMode, engage } from './lib.mjs';

const R = reporter('slay_tap');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const B = await newPlayer(browser, { cls: 'elf', viewport: { width: 390, height: 844 } });
const { admin } = await adminSession(browser);
for (const X of [A, B]) {
  await admin('set_level', X.name, { level: 20 });
  await admin('give_item', X.name, { id: 'potion_m', count: 20 });
}
await admin('add_stats', A.name, { str: 300, vit: 200 });
for (const X of [A, B]) await X.page.waitForFunction(() => window.__hl.player().level === 20, null, { timeout: 8000 }).catch(() => null);

// Làng: không có nút
await A.page.click('#tabs [data-tab="map"]');
await A.page.waitForSelector('.map-top');
R.check('Làng (vùng an toàn): không có nút 🗡 Đồ sát', !(await A.page.$('.slay-tap')));

for (const X of [A, B]) {
  await send(X.page, { act: 'travel', to: 'forest_2' }).catch(() => null);
  await X.page.waitForFunction(() => window.__hl.player().pos.map === 'forest_2', null, { timeout: 8000 }).catch(() => null);
  await X.page.click('#tabs [data-tab="map"]').catch(() => null);
}
await A.page.waitForSelector('.slay-tap', { timeout: 5000 }).catch(() => null);
const btn = () => A.page.$eval('.slay-tap', (e) => [e.textContent.trim(), e.classList.contains('on')]).catch(() => null);
let b0 = await btn();
R.check('bản đồ thường: có nút 🗡 Đồ sát: Tắt (mặc định)', b0 && /Đồ sát: Tắt/.test(b0[0]) && !b0[1], JSON.stringify(b0));
const sameLine = await A.page.evaluate(() => { const a = document.querySelector('.slay-tap'); if (!a) return 'thiếu'; const row = a.closest('.hud-ev-row'), ev = document.querySelector('#hud-ev .hud-ev'); if (!row) return 'không ở dòng báo sự kiện'; if (!ev) return ''; const r = a.getBoundingClientRect(), q = ev.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - (q.top + q.bottom) / 2) < 8 ? '' : JSON.stringify([r.top, q.top]); });
R.check('nút cùng dòng báo sự kiện ⏰ trên HUD (không ở dòng tên bản đồ)', sameLine === '' && !(await A.page.$('.map-top .slay-tap')), sameLine);

const tapB = async () => {
  const bp = await B.page.evaluate(() => window.__hl.player().pos);
  await A.page.waitForFunction((n) => window.__hl.world().players.some((o) => o.name === n), B.name, { timeout: 8000 }).catch(() => null);
  const s = await A.page.evaluate(([x, y]) => window.MapView.screenOf(x, y), [bp.x, bp.y]);
  await A.page.mouse.click(s.x, s.y);
};

// Tắt: bấm B mở menu
await tapB();
await A.page.waitForSelector('.pick-pop', { timeout: 3000 }).catch(() => null);
const row = await A.page.$(`.pick-pop [data-act="pick-sel"]:has-text("${B.name}")`);
if (row) await row.click();
const pop = await A.page.textContent('.pick-pop').catch(() => '');
R.check('Tắt: bấm người mở menu (Hồ sơ, Đấu trực tiếp, Đồ sát)', /Hồ sơ/.test(pop) && /Đấu trực tiếp/.test(pop) && /Đồ sát/.test(pop), pop.slice(0, 100));
await shot(A.page, 'slay-tap-off.png');
await A.page.click('.pick-pop [data-act="pick-close"]').catch(() => null);

// bật
await A.page.click('.slay-tap');
await A.page.waitForFunction(() => /Bật/.test((document.querySelector('.slay-tap') || {}).textContent || ''), null, { timeout: 3000 }).catch(() => null);
b0 = await btn();
R.check('bấm nút: đổi thành 🗡 Đồ sát: Bật (tô đỏ), nhớ trong cài đặt', b0 && /Bật/.test(b0[0]) && b0[1] && (await A.page.evaluate(() => localStorage.getItem('hl-slay-tap'))) === '1', JSON.stringify(b0));
await shot(A.page, 'slay-tap-on.png');

// B đánh quái (mở màn trận để trận còn đó)
await fightMode(B.page, 'panel');
const inb = await engage(B.page, null, 6, 20000);
R.check('B đang đánh quái', inb && !!(await B.page.evaluate(() => { const b = window.__hl.player().battle; return b && !b.live && b.monster && !b.over; })));

// Bật: bấm B là đồ sát ngay (A chạy lại gần nếu xa), trận quái của B bị cắt ngang
await tapB();
const ok = await A.page.waitForFunction(() => { const b = window.__hl.player().battle; return !!(b && b.encounter && b.encounter.slay); }, null, { timeout: 30000 }).then(() => true).catch(() => false);
R.check('Bật: bấm người là vào trận đồ sát ngay, không mở menu', ok && !(await A.page.$('.pick-pop')));
const bb = await B.page.evaluate(() => { const b = window.__hl.player().battle; return b && { slay: !!(b.encounter && b.encounter.slay), cut: (b.log || []).some((l) => /bị cắt ngang/.test(l.text)) }; });
R.check('B đang đánh quái bị lôi vào trận đồ sát (trận quái bị cắt ngang)', bb && bb.slay && bb.cut, JSON.stringify(bb));
await shot(A.page, 'slay-tap-fight.png');

for (const X of [A, B]) await send(X.page, { act: 'flee' }).catch(() => null);
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
