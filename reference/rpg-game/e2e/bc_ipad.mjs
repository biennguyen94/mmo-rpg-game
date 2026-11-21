// Bầu Cua trên iPad (dọc + ngang) và điện thoại: bàn, ô, ghế không tràn ngang.
// Chạy: node e2e/bc_ipad.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot } from './lib.mjs';

const R = reporter('bc_ipad');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' }));
await adm.page.evaluate(() => window.Net.admin('baucua_mode', { mode: 'on' }));
for (const [label, vp] of [['ipad-doc', { width: 820, height: 1180 }], ['ipad-ngang', { width: 1180, height: 820 }], ['ipad-mini', { width: 744, height: 1133 }], ['dien-thoai', { width: 390, height: 844 }]]) {
  const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
  await A.page.evaluate(async () => { await window.BC.open(); });
  await A.page.waitForSelector('[data-bc-form="create"]', { timeout: 8000 });
  await A.page.click('[data-bc-form="create"] button');
  await A.page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 }).catch(async () => { console.log('LỖI', await A.page.evaluate(() => JSON.stringify(window.BC.state().msg))); await shot(A.page, 'bc-ipad-err.png'); });
  await A.page.waitForTimeout(400);
  const m = await A.page.evaluate(() => {
    const root = document.getElementById('bc-root');
    const out = [];
    for (const sel of ['.bc-board', '.bc-grid', '.bc-seats', '.bc-actions', '.bc-cell']) {
      const e = root.querySelector(sel);
      if (e) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) out.push(`${sel} ${Math.round(r.left)}..${Math.round(r.right)} / ${innerWidth}`); }
    }
    return { out, sw: document.documentElement.scrollWidth, rsw: root.scrollWidth, rcw: root.clientWidth, iw: innerWidth };
  });
  R.check(`${label}: Bầu Cua không tràn ngang`, m.out.length === 0 && m.sw <= m.iw + 1 && m.rsw <= m.rcw + 1, JSON.stringify(m));
  await shot(A.page, `bc-${label}.png`);
  await A.page.close();
}
await R.done(browser);
