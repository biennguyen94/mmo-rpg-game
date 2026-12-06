// Cẩm nang người chơi (DECISIONS "Cẩm nang người chơi"): Menu → Cẩm nang mở tab mới /camnang/index.html.
// Chạy: node e2e/guide.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot } from './lib.mjs';

const R = reporter('guide');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await A.page.click('#tabs [data-tab="menu"]');
await A.page.waitForSelector('.menu-item[data-menu="guide"]', { timeout: 8000 }).catch(() => null);
R.check('Menu → Hệ thống có Cẩm nang', /Cẩm nang/.test(await A.page.textContent('.menu-item[data-menu="guide"]').catch(() => '')));
await shot(A.page, 'guide-menu.png');
const [tab] = await Promise.all([
  A.page.context().waitForEvent('page', { timeout: 8000 }).catch(() => null),
  A.page.click('.menu-item[data-menu="guide"]'),
]);
if (tab) await tab.waitForLoadState('load').catch(() => null);
R.check('bấm: mở tab mới /camnang/index.html', !!tab && /\/camnang\/index\.html$/.test(tab.url()), tab && tab.url());
const imgsOk = tab ? await tab.$$eval('img', (l) => Promise.all(l.map((i) => (i.loading = 'eager', i.decode().then(() => i.naturalWidth > 0, () => false)))).then((r) => r.every(Boolean))).catch(() => false) : false;
R.check('trang cẩm nang đủ 16 mục, ảnh tải được', !!tab && (await tab.$$('section.ch')).length === 16 && imgsOk);
if (tab) { await tab.setViewportSize({ width: 390, height: 844 }); await shot(tab, 'guide-page.png'); }
R.check('game vẫn ở tab cũ', await A.page.evaluate(() => !!(window.__hl && window.__hl.player())));
R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
