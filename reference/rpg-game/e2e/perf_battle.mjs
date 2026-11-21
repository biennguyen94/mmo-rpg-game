// Đo độ nhạy nút trong trận khi KHÔNG bật ⚡ (không phải bài kiểm đạt / trượt): CPU chậm ×CPU, độ trễ mạng giả RTT ms.
// 1) bấm Tấn công, chờ màn đổi, lặp: thời gian bấm → màn đổi (trung vị, lớn nhất), thời gian vẽ lại màn trận.
// 2) bấm nhanh 2 lần cách TAP ms: lần bấm thứ hai có được tính không.
// Chạy: CPU=4 RTT=100 node e2e/perf_battle.mjs [url]
import { launch, newPlayer, adminSession, send, engage } from './lib.mjs';

const CPU = +(process.env.CPU || 4), RTT = +(process.env.RTT || 0), TAP = +(process.env.TAP || 120);
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_level', X.name, { level: 50 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 50, null, { timeout: 8000 }).catch(() => null);
if (RTT) await p.evaluate((rtt) => { const o = window.Net.send.bind(window.Net); const w = (ms) => new Promise((r) => setTimeout(r, ms)); window.Net.send = async (c) => { await w(rtt / 2); const r = await o(c); await w(rtt / 2); return r; }; }, RTT);
const cdp = await p.context().newCDPSession(p);

async function fightStart() {
  await send(p, { act: 'travel', to: 'side_46' }).catch(() => null);
  await p.waitForFunction(() => window.__hl.player().pos.map === 'side_46', null, { timeout: 8000 }).catch(() => null);
  await p.click('#tabs [data-tab="map"]').catch(() => null);
  await engage(p);
  await p.waitForSelector('[data-act="attack"]', { timeout: 8000 });
}
await fightStart();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

// bấm nhanh 2 lần
let counted = 0, tries = 0;
for (let i = 0; i < 5; i++) {
  const b = await p.evaluate(() => window.__hl.player().battle);
  if (!b || b.over) break;
  tries++;
  const turns = await p.evaluate(async (tap) => {
    const t0 = window.__hl.player().battle.turn || 0;
    document.querySelector('[data-act="attack"]').click();
    await new Promise((r) => setTimeout(r, tap));
    const btn = document.querySelector('[data-act="attack"]');
    if (btn) btn.click();
    await new Promise((r) => setTimeout(r, 1500));
    return (window.__hl.player().battle.turn || 0) - t0;
  }, TAP);
  if (turns >= 2) counted++;
}
console.log(`bấm 2 lần cách ${TAP} ms: lần 2 được tính ${counted}/${tries}`);
const lat = [];
for (let i = 0; i < 10; i++) {
  const b = await p.evaluate(() => window.__hl.player().battle);
  if (!b || b.over) break;
  const t = await p.evaluate(() => new Promise((res) => {
    const n0 = document.querySelectorAll('.log > *').length, t0 = performance.now();
    const mo = new MutationObserver(() => { if (document.querySelectorAll('.log > *').length !== n0) { mo.disconnect(); res(performance.now() - t0); } });
    mo.observe(document.getElementById('view'), { childList: true, subtree: true });
    document.querySelector('[data-act="attack"]').click();
    setTimeout(() => { mo.disconnect(); res(-1); }, 5000);
  }));
  lat.push(Math.round(t));
  await p.waitForTimeout(250);
}
const s = [...lat].filter((x) => x >= 0).sort((a, b) => a - b);
console.log(`bấm → màn đổi (ms): ${JSON.stringify(lat)} · trung vị ${s[s.length >> 1]} · lớn nhất ${s[s.length - 1]}`);

const st = await p.evaluate(() => window.__hl.mapStats && window.__hl.mapStats());
console.log('render stats', JSON.stringify(await p.evaluate(() => window.__hl.renderStats ? window.__hl.renderStats() : null)), JSON.stringify(st));
await browser.close();
