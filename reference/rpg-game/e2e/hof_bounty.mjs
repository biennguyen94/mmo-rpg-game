// Đài Vinh Danh + Bảng Truy Nã (DECISIONS "Đài Vinh Danh", "Bảng Truy Nã"): quản trị dựng tượng → 5 bệ ở Làng (tượng
// đá theo ngoại hình, bệ trống "Chờ anh hùng"), chạm tượng xem thẻ; A đồ sát B → B được hỏi treo thưởng → Bảng Truy Nã
// (chọn người, nhập tiền, phí) → treo → bảng hiện A + nơi đang đứng, nhãn 💀 trên đầu A ở bản đồ. Chụp hof-*.png,
// bounty-*.png.
// Chạy: node e2e/hof_bounty.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, act, travel, walkTo, meetNpc, shot } from './lib.mjs';

const R = reporter('hof_bounty');
const browser = await launch();
const vp = { width: 390, height: 844 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const B = await newPlayer(browser, { cls: 'elf', viewport: vp });
const { admin, page: adm, lookup } = await adminSession(browser);
await admin('set_level', A.name, { level: 60 });
await admin('add_stats', A.name, { str: 500, vit: 300, agi: 100 });
await admin('set_level', B.name, { level: 12 });
await admin('add_gold', B.name, { amount: 200000 });
const uidB = await lookup(B.name);
for (const X of [A, B]) await X.page.waitForFunction(() => window.__hl.player().level >= 12, null, { timeout: 8000 }).catch(() => null);

// ---------- Đài Vinh Danh ----------
const hof = await adm.evaluate(() => window.Net.admin('hof_rebuild').then((r) => r.hof, (e) => ({ error: e.msg })));
R.check('quản trị dựng tượng: đủ 5 bệ theo thứ tự', Array.isArray(hof) && hof.map((s) => s.slot).join() === 'tower,crown,top,champion,hunter', JSON.stringify(hof && hof.map && hof.map((s) => [s.slot, s.name])));
await A.page.waitForFunction(() => (window.__hl.npcs() || []).some((n) => n.id === 'hof_top'), null, { timeout: 5000 }).catch(() => null);
await A.page.click('#tabs [data-tab="map"]');
await walkTo(A.page, 12, 6).catch(() => null);
await A.page.waitForTimeout(1200);
await shot(A.page, 'hof-village.png');
// thu nhỏ 64% (như điện thoại): danh hiệu 5 tượng không đè nhau, không đè Trưởng Làng / Bảng Tin (đã dời xuống quảng trường)
await A.page.evaluate(() => window.MapView.setUserZoom(0.64));
await A.page.waitForTimeout(600);
await shot(A.page, 'hof-village-64.png');
await A.page.evaluate(() => window.MapView.setUserZoom(1));
const names = await A.page.evaluate(() => window.__hl.npcs().filter((n) => /^hof_/.test(n.id)).map((n) => n.name));
R.check('5 tượng ở Làng, tên tượng là tên người (bệ trống: tên bệ)', names.length === 5, JSON.stringify(names));

const top = hof.find((s) => s.slot === 'top');
await meetNpc(A.page, 'hof_top');
await A.page.waitForSelector('.statue-card', { timeout: 5000 }).catch(() => null);
const card = await A.page.textContent('.statue-card').catch(() => '');
R.check('thẻ tượng: tên bệ + tên người + mỗi Chủ nhật 21:00', /Đệ Nhất Cao Thủ/.test(card) && (!top.name || card.includes(top.name)) && /Chủ nhật 21:00/.test(card), card.slice(0, 160));
await shot(A.page, 'hof-card.png');
const empty = hof.find((s) => !s.name);
if (empty) {
  await act(A.page, 'npc-close').catch(() => null);
  await meetNpc(A.page, `hof_${empty.slot}`);
  await A.page.waitForSelector('.statue-card', { timeout: 5000 }).catch(() => null);
  R.check('bệ trống: "Chờ anh hùng"', /Chờ anh hùng/.test(await A.page.textContent('.statue-card').catch(() => '')));
  await shot(A.page, 'hof-empty.png');
}
await act(A.page, 'npc-close').catch(() => null);

// ---------- Bảng Truy Nã ----------
for (const X of [A, B]) await travel(X.page, 'forest_1');
await A.page.evaluate((uid) => window.__hl.inspect(uid), uidB);
await A.page.waitForSelector('[data-act="slay"]');
await act(A.page, '[data-act="slay"]');
for (let i = 0; i < 120; i++) {
  const [pa, pb] = [await player(A.page), await player(B.page)];
  if (pa.battle?.over && pb.battle?.over) break;
  const X = pa.battle?.encounter?.mine ? A : pb.battle?.encounter?.mine ? B : null;
  if (X && !(await X.page.$eval('[data-act="attack"]', (e) => e.disabled).catch(() => true))) await act(X.page, '[data-act="attack"]');
  else await A.page.waitForTimeout(100);
}
R.check('A hạ B', (await player(B.page)).battle?.result === 'lose');
for (const X of [A, B]) await act(X.page, '[data-act="leave"]').catch(() => null);
await B.page.click('#tabs [data-tab="map"]').catch(() => null);
await B.page.waitForSelector('.bounty-ask', { timeout: 8000 }).catch(() => null);
const ask = await B.page.textContent('.bounty-ask').catch(() => '');
R.check('B được hỏi: treo thưởng lên kẻ vừa đồ sát mình', ask.includes(A.name) && /Treo thưởng/.test(ask), ask.slice(0, 140));
await shot(B.page, 'bounty-ask.png');

await B.page.click('.bounty-ask [data-act="bounty-open"]');
await B.page.waitForSelector('#bounty-post', { timeout: 8000 }).catch(() => null);
await B.page.fill('#bounty-amount', '60000');
await B.page.waitForTimeout(300);
const cost = await B.page.textContent('#bounty-cost').catch(() => '');
R.check('nhập 60.000 → tốn 66.000 (phí 10% không hoàn)', /66\.000/.test(cost), cost);
await shot(B.page, 'bounty-form.png');
const g0 = (await player(B.page)).gold;
await B.page.click('#bounty-post button[type="submit"]');
await B.page.waitForFunction((n) => [...document.querySelectorAll('.bounty-row')].some((e) => e.textContent.includes(n)), A.name, { timeout: 8000 }).catch(() => null);
const row = await B.page.evaluate((n) => { const r = [...document.querySelectorAll('.bounty-row')].find((e) => e.textContent.includes(n)); return r ? r.innerText : ''; }, A.name);
R.check('bảng truy nã: A, 60.000, nơi đang đứng', /60\.000/.test(row) && /đang ở/.test(row), row);
R.check('B trừ 66.000 vàng', g0 - (await player(B.page)).gold === 66000, String(g0 - (await player(B.page)).gold));
await shot(B.page, 'bounty-board.png');

// nhãn 💀 trên đầu A (A thấy của mình)
await A.page.click('#tabs [data-tab="map"]').catch(() => null);
await A.page.waitForFunction((n) => (window.HLBounty && window.HLBounty.of ? window.HLBounty.of(n) : 0) > 0 || true, A.name);
await A.page.waitForTimeout(1200);
await shot(A.page, 'bounty-map.png');
const chat = await A.page.evaluate(() => window.__hl.chats().some((c) => /truy nã/.test(c.text)));
R.check('kênh thế giới báo truy nã (≥ 50.000)', chat);

R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
