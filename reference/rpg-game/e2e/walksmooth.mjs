// Đi bộ mượt (DECISIONS "Đi bộ đi trước ở máy"): nhân vật đi đều nhịp ở máy, không chờ server trả lời từng bước. Giả lập
// mạng trễ (mỗi lệnh chờ thêm 75–225 ms trước khi gửi): khoảng cách giữa hai bước vẫn đều (~140 ms); đi tới đích đúng
// chỗ server; bấm vào NPC vẫn mở hội thoại; đi vào quái vẫn vào trận.
// Chạy: node e2e/walksmooth.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, player, meetNpc, travel, reloadGame } from './lib.mjs';

const R = reporter('walksmooth');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const page = X.page;
await page.evaluate(() => window.__hl.tab('map'));
await page.waitForTimeout(1000);
const LAT = 150;
const r = await page.evaluate(async (LAT) => {
  const orig = window.Net.send;
  window.Net.send = async (c) => { await new Promise((res) => setTimeout(res, LAT / 2 + Math.random() * LAT)); return orig(c); };
  const pos = window.__hl.player().pos, times = [];
  let last = { ...pos }, lt = performance.now();
  const iv = setInterval(() => { const p = window.__hl.player().pos; if (p.x !== last.x || p.y !== last.y) { const t = performance.now(); times.push(t - lt); lt = t; last = { ...p }; } }, 5);
  for (let i = 0; i < 2; i++) { await window.__hl.walkTo(pos.x + 6, pos.y); await window.__hl.walkTo(pos.x, pos.y); }
  clearInterval(iv);
  window.Net.send = orig;
  // bỏ khoảng đầu mỗi lượt (đứng chờ lượt đi kế)
  const steps = times.filter((t) => t < 400).sort((a, b) => a - b);
  return { n: steps.length, med: Math.round(steps[steps.length >> 1]), p90: Math.round(steps[Math.floor(steps.length * 0.9)]), end: window.__hl.player().pos, start: pos };
}, LAT);
console.log(JSON.stringify(r));
R.check(`mạng trễ ${LAT} ms: bước đi đều (giữa ${r.med} ms, p90 ${r.p90} ms ≤ 180)`, r.n >= 20 && r.p90 <= 180);
// server đúng chỗ máy: tải lại trang lấy trạng thái server
await page.waitForTimeout(1500);
await reloadGame(page);
const srv = (await player(page)).pos;
R.check('đi xong: chỗ trên máy = chỗ server', srv.x === r.end.x && srv.y === r.end.y, JSON.stringify({ srv, end: r.end }));
await page.evaluate(() => window.__hl.tab('map'));
R.check('về đúng ô xuất phát', r.end.x === r.start.x && r.end.y === r.start.y, JSON.stringify(r));
const elder = (await page.evaluate(() => window.__hl.npcs()))[0];
R.check('đi tới NPC: mở hội thoại', await meetNpc(page, elder.id));
await page.click('[data-act="npc-close"]').catch(() => null);
await travel(page, 'forest_1');
await page.evaluate(() => window.__hl.tab('map'));
let fought = false;
for (let i = 0; i < 5 && !fought; i++) {
  const w = await page.evaluate(() => window.__hl.world());
  const me = (await player(page)).pos;
  const mons = (w.monsters || []).filter((m) => !m.busy && !m.boss).sort((a, b) => Math.abs(a.x - me.x) + Math.abs(a.y - me.y) - (Math.abs(b.x - me.x) + Math.abs(b.y - me.y)));
  if (!mons.length) { await page.waitForTimeout(800); continue; }
  await page.evaluate(([x, y]) => window.__hl.walkTo(x, y), [mons[0].x, mons[0].y]).catch(() => null);
  fought = await page.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 6000 }).then(() => true).catch(() => false);
}
R.check('đi vào quái: vào trận', fought);
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
