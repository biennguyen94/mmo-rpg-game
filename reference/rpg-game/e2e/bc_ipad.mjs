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
// quản trị xem ẩn (👁): thấy 3 hột dưới bát trước khi mở, đúng với lúc mở
await adm.page.evaluate(async () => { await window.BC.open(); });
await adm.page.waitForTimeout(800);
if (await adm.page.$('[data-bc="leave"]')) await adm.page.click('[data-bc="leave"]'); // bàn cũ của lần chạy trước
await adm.page.waitForSelector('[data-bc-form="create"]', { timeout: 8000 });
await adm.page.click('[data-bc-form="create"] button');
await adm.page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 });
R.check('quản trị có nút 👁 mờ (xem ẩn) như Tiến Lên / Xì Dách', !!(await adm.page.$('[data-bc="peek"]')));
await adm.page.click('[data-bc="roll"]');
await adm.page.waitForFunction(() => window.BC.state().view.phase === 'betting', null, { timeout: 8000 });
await adm.page.click('[data-bc="peek"]');
await adm.page.waitForSelector('.bc-die.xray', { timeout: 5000 }).catch(() => null);
const seen = await adm.page.evaluate(() => [...document.querySelectorAll('.bc-die.xray .bc-art')].map((e) => e.getAttribute('aria-label')));
R.check('bấm 👁: bát úp mờ đi, hột hiện trên đĩa', !!(await adm.page.$('.bc-bowl.covered.ghost')));
await shot(adm.page, 'bc-xray.png');
R.check('bấm 👁: thấy 3 hột dưới bát lúc còn úp', seen.length === 3, JSON.stringify(seen));
await adm.page.click('[data-bc="open"]');
await adm.page.waitForFunction(() => window.BC.state().view.phase === 'result', null, { timeout: 8000 });
const real = await adm.page.evaluate(() => window.BC.state().view.dice);
const NAME = { bau: 'Bầu', cua: 'Cua', tom: 'Tôm', ca: 'Cá', ga: 'Gà', nai: 'Nai' };
R.check('hột xem ẩn đúng với hột lúc mở bát', JSON.stringify(seen) === JSON.stringify(real.map((d) => NAME[d])), JSON.stringify([seen, real]));

// câu đối Tết trên laptop màn thấp: chữ không rớt sang cột thứ hai, không ra ngoài màn
await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'on' }));
const L = await newPlayer(browser, { cls: 'dk', viewport: { width: 1366, height: 650 } });
await L.page.evaluate(async () => { await window.BC.open(); });
await L.page.waitForSelector('.tet-couplet', { timeout: 8000 }).catch(() => null);
await L.page.waitForTimeout(300);
const cp = await L.page.evaluate(() => [...document.querySelectorAll('.tet-couplet')].map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), sw: e.scrollWidth, cw: e.clientWidth, bottom: Math.round(r.bottom), ih: innerHeight, vis: getComputedStyle(e).display !== 'none' }; }));
R.check('laptop 1366×650: câu đối một cột, không tràn khung, nằm trong màn', cp.length === 2 && cp.every((c) => !c.vis || (c.w < 70 && c.sw <= c.cw + 1 && c.bottom <= c.ih)), JSON.stringify(cp));
await shot(L.page, 'bc-laptop-couplet.png');
await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'auto' }));

await R.done(browser);
