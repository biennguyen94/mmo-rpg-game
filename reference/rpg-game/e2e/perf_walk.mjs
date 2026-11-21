// Đo độ mượt khi đi trên bản đồ (không phải bài kiểm đạt / trượt): giữ phím mũi tên đi qua lại vài giây ở Làng và ở bản đồ
// có quái, CPU chậm ×CPU (mặc định 4, như điện thoại tầm trung). Ghi: khung > 50 ms, khung dài nhất, thời gian vẽ trung bình,
// tác vụ dài (longtask) theo nguồn, số ô đi được, khoảng chờ dài nhất giữa hai bước.
// Chạy: CPU=4 node e2e/perf_walk.mjs [url] [thư_mục_ảnh]
import { launch, newPlayer, adminSession, send } from './lib.mjs';

const CPU = +(process.env.CPU || 4);
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_level', X.name, { level: 50 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 50, null, { timeout: 8000 }).catch(() => null);
const cdp = await p.context().newCDPSession(p);
// RTT=ms: giả độ trễ mạng tới server (bọc Net.send: chờ nửa RTT trước, nửa RTT sau)
const RTT = +(process.env.RTT || 0);
if (RTT) await p.evaluate((rtt) => { const o = window.Net.send.bind(window.Net); const w = (ms) => new Promise((r) => setTimeout(r, ms)); window.Net.send = async (c) => { await w(rtt / 2); const r = await o(c); await w(rtt / 2); return r; }; }, RTT);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

async function measure(label, map) {
  if (map) {
    await send(p, { act: 'travel', to: map }).catch(() => null);
    await p.waitForFunction((m) => window.__hl.player().pos.map === m, map, { timeout: 8000 }).catch(() => null);
  }
  await p.click('#tabs [data-tab="map"]').catch(() => null);
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.__perf = { frames: [], long: [], steps: [], last: performance.now() };
    const loop = (t) => { const P = window.__perf; if (!P) return; P.frames.push(t - P.last); P.last = t; P.raf = requestAnimationFrame(loop); };
    window.__perf.raf = requestAnimationFrame(loop);
    try {
      window.__perf.obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push(Math.round(e.duration)); });
      window.__perf.obs.observe({ type: 'longtask', buffered: false });
    } catch (e) { /* trình duyệt không hỗ trợ */ }
    let pos = JSON.stringify(window.__hl.player().pos);
    window.__perf.poll = setInterval(() => {
      const s = JSON.stringify(window.__hl.player().pos);
      if (s !== pos) { window.__perf.steps.push(performance.now()); pos = s; }
    }, 10);
    window.__perf.draw0 = window.__hl.mapStats ? window.__hl.mapStats() : null;
    window.__perf.r0 = window.__hl.renderStats();
    window.__perf.f0 = window.__hl.refreshStats();
  });
  // chạm-để-đi qua lại 2 lượt tới ô đi được cách ~7 ô (như người chơi chạm bản đồ); vào trận thì bỏ chạy
  const targets = await p.evaluate(() => {
    const P = window.__hl.player(), m = window.GAME_DATA.WORLD.maps[P.pos.map], W = window.GAME_DATA.WORLD;
    const ok = (x, y) => !!m.tiles[y] && m.tiles[y][x] !== undefined && W.walkable.includes(m.tiles[y][x]) && !m.portals.some((q) => q.at[0] === x && q.at[1] === y);
    const pick = (dx) => { for (let d = 7; d > 1; d--) for (const dy of [0, 1, -1, 2, -2]) { const x = P.pos.x + dx * d, y = P.pos.y + dy; if (ok(x, y)) return [x, y]; } return [P.pos.x, P.pos.y]; };
    return [pick(1), [P.pos.x, P.pos.y], pick(-1), [P.pos.x, P.pos.y]];
  });
  for (const [x, y] of targets) {
    await p.evaluate(([x, y]) => window.__hl.walkTo(x, y), [x, y]).catch(() => null);
    await p.waitForFunction(([x, y]) => { const q = window.__hl.player(); return q.battle || (q.pos.x === x && q.pos.y === y); }, [x, y], { timeout: 6000 }).catch(() => null);
    const b = await p.evaluate(() => window.__hl.player().battle);
    if (b) { await send(p, { act: 'flee' }).catch(() => null); await send(p, { act: 'leave' }).catch(() => null); }
  }
  const r = await p.evaluate(() => {
    const P = window.__perf; cancelAnimationFrame(P.raf); clearInterval(P.poll); if (P.obs) P.obs.disconnect();
    const f = P.frames.slice(2); const st = P.steps; const gaps = st.slice(1).map((t, i) => t - st[i]);
    const d1 = window.__hl.mapStats ? window.__hl.mapStats() : null;
    window.__perf = null;
    return {
      frames: f.length, slow50: f.filter((x) => x > 50).length, slow100: f.filter((x) => x > 100).length, maxFrame: Math.round(Math.max(...f)),
      long: P.long.length, longMax: P.long.length ? Math.max(...P.long) : 0, steps: st.length,
      gaps: gaps.map(Math.round).filter((g) => g < 2000).sort((a, b) => b - a).slice(0, 8),
      maxGap: gaps.length ? Math.round(Math.max(...gaps)) : null, medGap: gaps.length ? Math.round(gaps.sort((a, b) => a - b)[gaps.length >> 1]) : null,
      drawAvg: d1 && P.draw0 ? +((d1.ms - P.draw0.ms) / Math.max(1, d1.draws - P.draw0.draws)).toFixed(1) : null,
      draws: d1 && P.draw0 ? d1.draws - P.draw0.draws : null,
      monsters: (window.__hl.world().monsters || []).length,
      walk: window.__hl.walkStats(),
      refresh: (() => { const r = window.__hl.refreshStats(); return { n: r.n - P.f0.n, avg: +((r.ms - P.f0.ms) / Math.max(1, r.n - P.f0.n)).toFixed(1), max: Math.round(r.max) }; })(),
      renders: (() => { const r = window.__hl.renderStats(); return { n: r.n - P.r0.n, ms: Math.round(r.ms - P.r0.ms), max: Math.round(r.max) }; })(),
    };
  });
  console.log(label.padEnd(14), JSON.stringify(r));
  return r;
}

await measure('Làng', 'village');
await measure('Rừng Mê 1', 'forest_1');
await measure('Đồng Bằng', 'vn_dong_bang');
await measure('Vùng tự do 1', 'realm_01');
if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/perf-walk.png` });
await browser.close();
