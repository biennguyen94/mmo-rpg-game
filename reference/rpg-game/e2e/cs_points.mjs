// Công Thành Chiến tính điểm (DECISIONS "Công Thành Chiến tính điểm", "… Vương Miện hiện thì ngưng đồ sát"): thanh sự
// kiện có bảng điểm + "🛡 không đồ sát"; A đánh Vương Miện → bang A có điểm sát thương; bỏ chạy → máu Vương Miện giữ
// nguyên (không hồi); C (bang khác) vào đánh tiếp từ máu đó; Vương Miện đang hiện thì A không đồ sát được C; bang A hạ
// Vương Miện (lệnh quản trị cs_take) → "⚔ đồ sát", A hạ C → bang A +10 điểm, C về Làng phải chờ mới vào lại; thẻ Người
// Gác Tháp có bảng điểm. Chụp cs-*.png.
// Chạy: node e2e/cs_points.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, send, shot, meetNpc, leaveNpc, player, walkTo, act } from './lib.mjs';

const R = reporter('cs_points');
const browser = await launch();
const vp = { width: 390, height: 844 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const C = await newPlayer(browser, { cls: 'elf', viewport: vp });
const { admin, lookup } = await adminSession(browser);
// bot đánh Vương Miện / đồ sát làm kết quả ngẫu nhiên: tắt bot trong lúc chạy (bật lại cuối bài)
await admin('bots_on', A.name, { on: false });
await admin('bots_to_village', A.name).catch(() => null);
for (const X of [A, C]) {
  await admin('set_level', X.name, { level: 45 });
  await admin('add_gold', X.name, { amount: 3000000 });
}
await admin('set_level', A.name, { level: 100 });
await admin('give_item', A.name, { id: 'potion_m', count: 30 });
// C đủ máu để chịu vài đòn Vương Miện (A vẫn hạ được C)
await admin('set_level', C.name, { level: 100 });
await admin('add_stats', C.name, { vit: 1500 });
await admin('add_stats', A.name, { str: 4000, vit: 3000, agi: 600 });
for (const X of [A, C]) {
  await X.page.waitForFunction(() => window.__hl.player().level >= 45, null, { timeout: 8000 }).catch(() => null);
  await act(X.page, 'tutorial_skip').catch(() => null);
}
const hud = (X) => X.page.evaluate(() => window.MapView.hudLines());
const crownKind = await A.page.evaluate(() => window.GAME_DATA.RULES.castleSiege.crownKind);
const crownOf = (X) => X.page.evaluate((k) => (window.__hl.world().monsters || []).find((q) => q.kind === k), crownKind);

const sfx = Math.random().toString(36).slice(2, 5).toUpperCase(), tagA = 'A' + sfx, tagC = 'C' + sfx;
await send(A.page, { act: 'guild_create', name: 'Bang ' + tagA, tag: tagA });
await send(C.page, { act: 'guild_create', name: 'Bang ' + tagC, tag: tagC });

await admin('open_cs', A.name);
for (const X of [A, C]) {
  // đầy máu trước khi vào (nghỉ ở Làng)
  await meetNpc(X.page, 'innkeeper').catch(() => null);
  await send(X.page, { act: 'rest' }).catch(() => null);
  await leaveNpc(X.page).catch(() => null);
  await meetNpc(X.page, 'tower_guard');
  const r = await send(X.page, { act: 'cs_enter' }).catch((e) => ({ msg: e.msg }));
  await X.page.waitForFunction(() => window.__hl.player().pos.map === 'castle_siege', null, { timeout: 8000 }).catch(() => null);
  if ((await X.page.evaluate(() => window.__hl.player().pos.map)) !== 'castle_siege') console.log('cs_enter', r && r.msg);
  await X.page.click('#tabs [data-tab="map"]').catch(() => null);
}
await A.page.waitForTimeout(1200);
let h = await hud(A);
R.check('thanh sự kiện: dòng 👑 + 🛡 không đồ sát + dòng điểm', h.some((l) => /👑.*🛡 không đồ sát/.test(l)) && h.some((l) => /Mỗi 1%|🥇/.test(l)), JSON.stringify(h));
R.check('dòng tên bản đồ: Vương Miện ✦ CS', /Vương Miện ✦ CS \d+/.test(await A.page.textContent('.map-top').catch(() => '')));
await shot(A.page, 'cs-start.png');

const toasts = (X) => X.page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '));
// đứng cạnh Vương Miện rồi đánh (trùm: xác nhận)
async function hitCrown(X) {
  for (let i = 0; i < 4 && !(await player(X.page)).battle; i++) {
    const c = await crownOf(X);
    await walkTo(X.page, c.x, c.y + 1);
    await X.page.waitForFunction(([x, y]) => { const p = window.__hl.player(); return !!p.battle || (Math.abs(p.pos.x - x) <= 1 && Math.abs(p.pos.y - y) <= 1); }, [c.x, c.y], { timeout: 20000 }).catch(() => null);
    const r = await send(X.page, { act: 'engage', x: c.x, y: c.y, confirm: true }).catch((e) => ({ msg: e.msg }));
    if (!(await player(X.page)).battle) console.log('engage', JSON.stringify({ c: [c.x, c.y], me: (await player(X.page)).pos, toast: await toasts(X) }));
  }
}

// ---------- F: A đánh vài đòn rồi bỏ chạy, máu giữ nguyên ----------
await hitCrown(A);
const b0 = (await player(A.page)).battle;
R.check('A vào trận với Vương Miện (máu ≥ 100.000)', !!b0 && b0.monster.maxHp >= 100000, JSON.stringify(b0 && { n: b0.monster.name, hp: b0.monster.maxHp }));
for (let i = 0; i < 8; i++) {
  const p = await player(A.page);
  if (!p.battle || p.battle.over) break;
  // vào trận khi máu chưa đầy (lên cấp bằng lệnh quản trị): uống bình trước
  const low = p.hp < p.view.derived.maxHp * 0.6 && (await A.page.$('[data-act="potion"]:not([disabled])'));
  await act(A.page, low ? '[data-act="potion"]' : '[data-act="attack"]').catch(() => null);
}
await shot(A.page, 'cs-crown-fight.png');
for (let i = 0; i < 30; i++) {
  const p = await player(A.page);
  if (!p.battle) break;
  await send(A.page, { act: p.battle.over ? 'leave' : 'flee' }).catch(() => null);
  await A.page.waitForTimeout(200);
}
await A.page.waitForFunction((t) => ((window.__hl.player().view.cs || {}).points || []).some((g) => g.tag === t && g.pts > 0), tagA, { timeout: 8000 }).catch(() => null);
const p0 = (await A.page.evaluate(() => window.__hl.player().view.cs.points)) || [];
R.check('đánh Vương Miện: bang A có điểm sát thương', p0.some((g) => g.tag === tagA && g.pts > 0), JSON.stringify(p0));
const aRes = (await player(A.page)).pos.map;
console.log('A sau khi bỏ chạy ở', aRes);
// nhìn từ C (A có thể đã gục, về Làng)
const c1a = (await crownOf(C)) || {};
await C.page.waitForTimeout(3500);
const c1 = (await crownOf(C)) || {};
R.check('máu Vương Miện trên bản đồ không đổi sau 3,5 giây', c1.hp === c1a.hp, `${c1a.hp} → ${c1.hp}`);
R.check('bỏ dở: Vương Miện giữ máu (<100%), không hồi sau 3,5 giây', c1 && c1.hp < 100 && c1.hp >= 1, JSON.stringify(c1 && { hp: c1.hp, busy: c1.busy }));

// C (bang khác) vào đánh tiếp: máu trận = máu trên bản đồ
await hitCrown(C);
const bc = (await player(C.page)).battle;
const pct = bc ? Math.round((bc.monster.hp * 100) / bc.monster.maxHp) : -1;
R.check('C vào đánh tiếp từ máu cũ', Math.abs(pct - c1.hp) <= 1, `${pct} vs ${c1.hp}`);
for (let i = 0; i < 30; i++) {
  const p = await player(C.page);
  if (!p.battle) break;
  await send(C.page, { act: p.battle.over ? 'leave' : 'flee' }).catch(() => null);
  await C.page.waitForTimeout(200);
}

// gục thì về Làng, chờ 30 giây rồi vào lại
for (const X of [A, C]) {
  if ((await player(X.page)).pos.map === 'castle_siege') continue;
  console.log(X === A ? 'A' : 'C', 'gục, chờ vào lại');
  await meetNpc(X.page, 'innkeeper').catch(() => null);
  await send(X.page, { act: 'rest' }).catch(() => null);
  await leaveNpc(X.page).catch(() => null);
  for (let i = 0; i < 45 && (await player(X.page)).pos.map !== 'castle_siege'; i++) {
    await X.page.waitForTimeout(1000);
    await meetNpc(X.page, 'tower_guard').catch(() => null);
    await send(X.page, { act: 'cs_enter' }).catch(() => null);
  }
  await X.page.click('#tabs [data-tab="map"]').catch(() => null);
}

// ---------- G: A hạ C → +10 điểm cho bang A, C chờ mới vào lại ----------
const cpos = await C.page.evaluate(() => window.__hl.player().pos);
await A.page.evaluate(([x, y]) => window.__hl.walkTo(x, y), [cpos.x, cpos.y]);
await A.page.waitForTimeout(2500);
const cid = await lookup(C.name);
const blocked = await A.page.evaluate((id) => window.Net.slay(id).then(() => 'ok', (e) => e.msg), cid);
R.check('Vương Miện đang hiện: không đồ sát được', /Vương Miện đang hiện/.test(blocked || ''), blocked);
// bang A hạ Vương Miện ngay (quản trị): đồ sát mở tới khi nó hiện lại
const tk = await admin('cs_take', A.name);
await A.page.waitForFunction(() => { const c = window.__hl.player().view.cs || {}; return c.crown === false && !window.__hl.player().view.slayMap; }, null, { timeout: 8000 }).catch(() => null);
await A.page.waitForTimeout(600);
h = await hud(A);
R.check('Vương Miện bị hạ: thanh sự kiện "⚔ đồ sát · VM hiện sau"', h.some((l) => /⚔ đồ sát · VM hiện sau \d+s/.test(l)), JSON.stringify({ h, tk }));
await shot(A.page, 'cs-pvp.png');
const sl = await A.page.evaluate((id) => window.Net.slay(id).then(() => 'ok', (e) => e.msg), cid);
if (sl !== 'ok') console.log('slay', sl);
for (let i = 0; i < 150; i++) {
  const [pa, pc] = [await player(A.page), await player(C.page)];
  if (pa.battle?.over && pc.battle?.over) break;
  const X = pa.battle?.encounter?.mine ? A : pc.battle?.encounter?.mine ? C : null;
  if (X && !(await X.page.$eval('[data-act="attack"]', (e) => e.disabled).catch(() => true))) await act(X.page, '[data-act="attack"]');
  else await A.page.waitForTimeout(100);
}
R.check('A hạ C', (await player(C.page)).battle?.result === 'lose', JSON.stringify((await player(C.page)).battle?.result));
for (const X of [A, C]) await act(X.page, '[data-act="leave"]').catch(() => null);
await A.page.waitForFunction((t) => ((window.__hl.player().view.cs || {}).points || []).some((g) => g.tag === t && g.pts >= 40), tagA, { timeout: 12000 }).catch(() => null);
const pts = await A.page.evaluate(() => window.__hl.player().view.cs.points);
R.check('bảng điểm: bang A ≥ 40 (hạ Vương Miện +30, hạ C +10)', pts.some((g) => g.tag === tagA && g.pts >= 40), JSON.stringify(pts));
await A.page.click('#tabs [data-tab="map"]').catch(() => null);
await A.page.waitForTimeout(800);
h = await hud(A);
R.check('thanh sự kiện: dòng điểm có ★A', h.some((l) => l.includes(`★${tagA}`)), JSON.stringify(h));
await shot(A.page, 'cs-score.png');

await C.page.waitForFunction(() => window.__hl.player().pos.map === 'village', null, { timeout: 8000 }).catch(() => null);
await meetNpc(C.page, 'tower_guard');
// trả lời thô của server (thông báo lỗi hiện trong bảng hội thoại)
const again = await C.page.evaluate(() => window.Net.send({ act: 'cs_enter' }).then((r) => r.msg || '', (e) => e.msg || ''));
R.check('C gục: chưa vào lại được (chờ 30 giây)', /chờ \d+ giây/.test(again) && (await player(C.page)).pos.map === 'village', JSON.stringify({ again, pos: (await player(C.page)).pos }));
await C.page.waitForSelector('[data-panel="castle-siege"]', { timeout: 5000 }).catch(() => null);
await C.page.evaluate(() => { const e = document.querySelector('[data-panel="castle-siege"]'); if (e) e.scrollIntoView(); });
await shot(C.page, 'cs-card.png');
R.check('thẻ Người Gác Tháp: bảng điểm', (await C.page.$$('.cs-board .row')).length >= 1);

R.check('không lỗi JS', A.errors.length === 0 && C.errors.length === 0, [...A.errors, ...C.errors].join(' | '));
await admin('bots_on', A.name, { on: true });
await R.done(browser);
