// Chiến Trường + mùa đấu trường (DECISIONS "Chiến trường bang", "Chiến trường: hiển thị", "Bot vào Chiến Trường, xem
// trận", "Đấu trường: mùa, xếp hạng theo CS, Phục thù"): hai bang tuyên chiến / nhận, quản trị bắt đầu ngay; thẻ Chiến
// Trường trong Bang hội có tỉ số + trụ; người chưa vào bang thấy thẻ 👁 Xem trận; trên bản đồ trận có thanh tỉ số;
// Đấu trường có thẻ Mùa với nút chọn dải CS.
// Chạy: node e2e/battlefield.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, send, shot, overflowX } from './lib.mjs';

const R = reporter('battlefield');
const browser = await launch();
const vp = { width: 390, height: 844 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const B = await newPlayer(browser, { cls: 'elf', viewport: vp });
const W = await newPlayer(browser, { cls: 'dw', viewport: vp });
const { admin, page: adm } = await adminSession(browser);
for (const X of [A, B, W]) {
  await admin('set_level', X.name, { level: 30 });
  await admin('add_gold', X.name, { amount: 200000 });
}
for (const X of [A, B, W]) await X.page.waitForFunction(() => window.__hl.player().level >= 30 && window.__hl.player().gold >= 200000, null, { timeout: 8000 }).catch(() => null);

const sfx = Math.random().toString(36).slice(2, 5).toUpperCase(), tagA = 'A' + sfx, tagB = 'B' + sfx;
await send(A.page, { act: 'guild_create', name: 'Bang ' + tagA, tag: tagA });
await send(B.page, { act: 'guild_create', name: 'Bang ' + tagB, tag: tagB });
// Menu → Bang hội → Xem bang (mục Menu nhớ nhóm đang mở: thử lại vài lần cho tới khi thấy nút)
const openGuild = async (X) => {
  for (let i = 0; i < 4 && !(await X.page.$('[data-act="guild-open"]')); i++) {
    if (!(await X.page.$('[data-menu="guild"]'))) await X.page.click('#tabs [data-tab="menu"]');
    if (await X.page.$('[data-act="menu-back"]') && !(await X.page.$('[data-menu="guild"]'))) await X.page.click('[data-act="menu-back"]');
    await X.page.click('[data-menu="guild"]', { timeout: 3000 }).catch(() => null);
  }
  await X.page.click('[data-act="guild-open"]');
};
// gợi ý bang để tuyên chiến: bấm [B] điền ký hiệu
await openGuild(A);
const chip = await A.page.waitForSelector(`[data-act="bf-pick"][data-tag="${tagB}"]`, { timeout: 8000 }).catch(() => null);
if (chip) await chip.click();
R.check('form tuyên chiến: gợi ý bang, bấm thì điền ký hiệu', !!chip && (await A.page.inputValue('#war-tag')) === tagB, String(!!chip));
await A.page.click('[data-act="guild-close"]').catch(() => null);
const at = Math.floor(Date.now() / 1000) + 7200;
const war = await A.page.evaluate(([t, at]) => window.Net.guild('bf_declare', { tag: t, mode: 'at', at, size: 5 }).then(() => 'ok', (e) => e.msg), [tagB, at]);
const bfId = await B.page.evaluate(() => window.Net.guild('info').then((r) => (((r.guild.bf || {}).list || [])[0] || {}).id));
const acc = await B.page.evaluate((id) => window.Net.guild('bf_accept', { bf: id }).then(() => 'ok', (e) => e.msg), bfId);
R.check('tuyên chiến (hẹn giờ) + nhận', war === 'ok' && acc === 'ok', `${war} / ${acc}`);
// thẻ quản trị ⚔ Chiến Trường: tải danh sách, ▶ Bắt đầu ngay
await admin('lookup', A.name).catch(() => null);
await adm.click('#tabs [data-tab="menu"]');
await adm.click('[data-menu="admin"]');
await adm.click('[data-adm="bf_list"]');
const startBtn = await adm.waitForSelector(`[data-adm="bf_start"][data-id="${bfId}"]`, { timeout: 8000 }).catch(() => null);
if (startBtn) await startBtn.click();
await adm.waitForSelector(`[data-adm="bf_finish"][data-id="${bfId}"]`, { timeout: 8000 }).catch(() => null);
const admTxt = await adm.evaluate(() => (document.querySelector('#adm-bf') || {}).textContent || '');
R.check('quản trị: thẻ Chiến Trường, ▶ Bắt đầu ngay → "Đang đánh" + nút Kết thúc', !!startBtn && /Đang đánh/.test(admTxt), admTxt.slice(0, 160));
await adm.evaluate(() => document.querySelector('#adm-bf') && document.querySelector('#adm-bf').scrollIntoView());
await shot(adm, 'battlefield-admin.png');


// bang A: thẻ Chiến Trường có tỉ số + 3 trụ + nút Vào
await A.page.waitForFunction(() => !!(window.__hl.player().view || {}).bf, null, { timeout: 8000 }).catch(() => null);
await openGuild(A);
await A.page.waitForFunction(() => /Đang đánh với/.test((document.querySelector('#guild-war') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
const card = await A.page.evaluate(() => { const c = document.querySelector('#guild-war'); return c ? { t: c.textContent, pillars: c.querySelectorAll('.tag').length, enter: !!c.querySelector('[data-act="bf_enter"]') } : null; });
R.check('Bang hội → Chiến Trường: "Đang đánh với", 3 trụ, nút Vào', card && /Đang đánh với/.test(card.t) && card.pillars >= 3 && card.enter, JSON.stringify(card && { ...card, t: card.t.slice(0, 120) }));
R.check('không tràn ngang (điện thoại)', !(await overflowX(A.page)));
await shot(A.page, 'battlefield-guild.png');

// người chưa vào bang: 👁 Xem trận
await openGuild(W);
await W.page.waitForFunction((t) => ((document.querySelector('#bf-watch') || {}).textContent || '').includes(t), tagA, { timeout: 10000 }).catch(() => null);
const watch = await W.page.evaluate(() => (document.querySelector('#bf-watch') || {}).textContent || '');
R.check('👁 Xem trận: người ngoài thấy trận [A] 0 – 0 [B]', watch.includes(`[${tagA}]`) && watch.includes(`[${tagB}]`) && /0 – 0/.test(watch), watch.slice(0, 160));
await W.page.evaluate(() => document.querySelector('#bf-watch').scrollIntoView());
await shot(W.page, 'battlefield-watch.png');

// vào chiến trường: thanh tỉ số trên bản đồ
await A.page.click('[data-act="bf_enter"]');
await A.page.waitForFunction(() => /^chien_truong/.test(window.__hl.player().pos.map), null, { timeout: 8000 }).catch(() => null);
await A.page.click('[data-act="guild-close"]').catch(() => null);
await A.page.click('#tabs [data-tab="map"]');
await A.page.waitForTimeout(1500);
const h = await A.page.evaluate(() => window.MapView.hudLines());
R.check('trên bản đồ trận: thanh "⚔ [A] 0 – 0 [B]" + trụ', h.some((l) => l.includes(`[${tagA}] 0 – 0 [${tagB}]`) && l.includes('🚩')), JSON.stringify(h));
await shot(A.page, 'battlefield-map.png');
await send(A.page, { act: 'bf_leave' }).catch(() => null);

// Đấu trường: thẻ Mùa, nút dải CS
await A.page.click('#tabs [data-tab="menu"]');
await A.page.click('[data-menu="arena"]');
await A.page.waitForFunction(() => /Mùa \d+/.test((document.querySelector('#arena') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
const bands = await A.page.$$eval('[data-act="arena-band"]', (l) => l.length);
R.check('Đấu trường: thẻ 🏆 Mùa + nút các dải CS', bands >= 2, `bands=${bands}`);
if (bands >= 2) {
  await A.page.click('[data-act="arena-band"]:not(.primary)');
  await A.page.waitForTimeout(500);
}
await A.page.evaluate(() => { const s = [...document.querySelectorAll('#arena h3')].find((x) => /Mùa/.test(x.textContent)); if (s) s.scrollIntoView(); });
await shot(A.page, 'battlefield-arena-season.png');

for (const X of [A, B, W]) R.check(`không lỗi JS (${X.name})`, X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
