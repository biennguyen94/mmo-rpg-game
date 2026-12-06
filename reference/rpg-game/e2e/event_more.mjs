// Menu Sự kiện có Long Vương, Chim Lạc, Chiến trường bang (DECISIONS "Menu Sự kiện: Long Vương, Chim Lạc, Chiến trường"):
// 3 dòng, ⓘ có luật nhanh + hướng dẫn; Long Vương / Chim Lạc có nút 📍 Đi tới. Chụp ev-more.png, ev-more-guide.png.
// Chạy: node e2e/event_more.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot, evGuide } from './lib.mjs';

const R = reporter('event_more');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await A.page.evaluate(() => window.__hl.menu('events'));
await A.page.waitForSelector('.ev-help', { timeout: 10000 }).catch(() => null);
for (const [re, go] of [[/Long Vương/, true], [/Chim Lạc/, true], [/Chiến trường bang/, false]]) {
  const r = await evGuide(A.page, re);
  R.check(`${re.source}: có dòng, ⓘ có 3 luật, ${go ? 'có' : 'không'} nút Đi tới`, r && r.rules.length === 3 && r.go === go, JSON.stringify(r && { rules: r.rules, go: r.go }));
}
await A.page.evaluate(() => { const tr = [...document.querySelectorAll('.ev-table tr')].find((t) => /Long Vương/.test(t.textContent)); if (tr) tr.scrollIntoView({ block: 'start' }); });
await A.page.waitForTimeout(300);
await shot(A.page, 'ev-more.png');
// ⓘ Chiến trường bang (đang mở từ vòng trên)
const g = await A.page.evaluate(() => { const e = document.querySelector('.ev-guide'); if (e) e.scrollIntoView({ block: 'center' }); return e ? e.textContent : ''; });
R.check('ⓘ Chiến trường bang: hướng dẫn có điểm, thưởng', /điểm/.test(g) && /Thưởng/.test(g), g.slice(0, 80));
await A.page.waitForTimeout(300);
await shot(A.page, 'ev-more-guide.png');
R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
