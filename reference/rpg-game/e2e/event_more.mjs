// Menu Sự kiện có Long Vương, Chim Lạc, Chiến trường bang (DECISIONS "Menu Sự kiện: Long Vương, Chim Lạc, Chiến trường"):
// 3 dòng có luật nhanh + ⓘ hướng dẫn; Long Vương / Chim Lạc có nút 📍 Đi tới. Chụp ev-more.png, ev-more-guide.png.
// Chạy: node e2e/event_more.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot } from './lib.mjs';

const R = reporter('event_more');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await A.page.evaluate(() => window.__hl.menu('events'));
await A.page.waitForSelector('.ev-rules', { timeout: 10000 }).catch(() => null);
const rows = await A.page.evaluate(() => [...document.querySelectorAll('.ev-table tr[data-has-rules]')].map((tr) => ({
  name: (tr.querySelector('td') || {}).textContent || '',
  go: !!tr.querySelector('.ev-go'),
  rules: tr.nextElementSibling.querySelectorAll('.ev-rules li').length
})));
for (const [re, go] of [[/Long Vương/, true], [/Chim Lạc/, true], [/Chiến trường bang/, false]]) {
  const r = rows.find((x) => re.test(x.name));
  R.check(`${re.source}: có dòng, 3 luật, ${go ? 'có' : 'không'} nút Đi tới`, r && r.rules === 3 && r.go === go, JSON.stringify(r));
}
await A.page.evaluate(() => { const tr = [...document.querySelectorAll('.ev-table tr[data-has-rules]')].find((t) => /Long Vương/.test(t.textContent)); if (tr) tr.scrollIntoView({ block: 'start' }); });
await A.page.waitForTimeout(300);
await shot(A.page, 'ev-more.png');
// mở ⓘ Chiến trường bang
await A.page.evaluate(() => { const b = [...document.querySelectorAll('.ev-help')].find((x) => /Chiến trường bang/.test(x.textContent)); if (b) b.click(); });
await A.page.waitForSelector('.ev-guide', { timeout: 5000 }).catch(() => null);
const g = await A.page.evaluate(() => { const e = document.querySelector('.ev-guide'); if (e) e.scrollIntoView({ block: 'center' }); return e ? e.textContent : ''; });
R.check('ⓘ Chiến trường bang: hướng dẫn có điểm, thưởng', /điểm/.test(g) && /Thưởng/.test(g), g.slice(0, 80));
await A.page.waitForTimeout(300);
await shot(A.page, 'ev-more-guide.png');
R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
