// Bản đồ mượt (DECISIONS "Bản đồ mượt khi đông người"): khi đi lại (ảnh bản đồ từ server, hoạt ảnh đi, hiệu ứng động
// cùng lúc) bản đồ vẽ tối đa một lần mỗi khung hình (trước đây ~2,2 lần / khung) và vẫn vẽ đều; ở cả chế độ hiện / tắt
// người khác. In fps, p95 khung hình, ms mỗi lần vẽ. CPU=4: giả lập máy chậm (chỉ in số, không đặt ngưỡng fps).
// Chạy: node e2e/mapperf.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer } from './lib.mjs';

const R = reporter('mapperf');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const page = X.page;
if (process.env.CPU) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU });
await page.evaluate(() => window.__hl.tab('map'));
await page.waitForTimeout(1000);
const pos = await page.evaluate(() => window.__hl.player().pos);

for (const mode of ['off', 'all']) {
  await page.evaluate((m) => { localStorage.setItem('hl-players', m); window.MapView.prefsChanged(); }, mode);
  await page.waitForTimeout(500);
  const s = await page.evaluate(async ({ x, y }) => {
    const d = [];
    let last = performance.now(), run = true;
    const tick = (t) => { d.push(t - last); last = t; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const st0 = window.MapView.stats(), t0 = performance.now();
    let i = 0;
    while (performance.now() - t0 < 5000) {
      const p = await window.__hl.walkTo(i++ % 2 ? x : x + 5, y);
      if (!p) await new Promise((r) => setTimeout(r, 100));
    }
    run = false;
    const st1 = window.MapView.stats(), dur = performance.now() - t0;
    d.sort((a, b) => a - b);
    return { frames: d.length, draws: st1.draws - st0.draws, fps: +(d.length / dur * 1000).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), msPerDraw: +((st1.ms - st0.ms) / Math.max(st1.draws - st0.draws, 1)).toFixed(2) };
  }, pos);
  console.log(`${mode}: ${JSON.stringify(s)}`);
  R.check(`${mode}: tối đa một lần vẽ mỗi khung (${s.draws} lần vẽ / ${s.frames} khung)`, s.draws <= s.frames * 1.05 + 2);
  R.check(`${mode}: bản đồ vẫn vẽ đều khi đi (≥ 1/2 số khung)`, s.draws >= s.frames * 0.5);
}
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
