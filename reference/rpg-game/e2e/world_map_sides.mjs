// Bản đồ thế giới hai phía (DECISIONS "Bản đồ thế giới hai phía"): nhánh có cổng ở mép trái Làng (Nghĩa Địa, Núi Khổng Lồ,
// Tế Đàn, vùng tự do) nằm bên trái Làng, còn lại bên phải; vùng tự do gập hai hàng trong khung riêng; hai phía không lệch
// quá một cột. Chụp ảnh tmp/e2e/world-map-sides.png.
// Chạy: node e2e/world_map_sides.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot } from './lib.mjs';

const R = reporter('world_map_sides');
const browser = await launch();
const { page, errors } = await newPlayer(browser, { viewport: { width: 1400, height: 900 } });
await page.evaluate(() => window.__hl.tab('travel'));
await page.click('[data-act="travel-seg"][data-seg="world"]');
await page.waitForSelector('#wm-box svg');
const info = await page.evaluate(() => {
  const at = {};
  document.querySelectorAll('#wm-box .wm-node').forEach((g) => {
    const m = g.getAttribute('transform').match(/translate\(([-\d.]+),([-\d.]+)\)/);
    at[g.querySelector('.wm-name').textContent] = [+m[1], +m[2]];
  });
  const svg = document.querySelector('#wm-box svg');
  return { at, w: +svg.getAttribute('width'), frames: document.querySelectorAll('#wm-box .wm-zone').length };
});
const vx = info.at['Làng'][0];
const name = (re) => Object.keys(info.at).find((k) => re.test(k));
R.check('Làng có trên bản đồ', vx > 0);
R.check('vùng tự do bên trái Làng', info.at[name(/Hoang Mạc/)][0] < vx && info.at[name(/Thiên Giới/)][0] < vx);
R.check('Nghĩa Địa, Núi Khổng Lồ bên trái; Rừng Mê, Hang Hắc Long bên phải',
  info.at[name(/Nghĩa Địa Cổ 1/)][0] < vx && info.at[name(/Núi Khổng Lồ 1/)][0] < vx && info.at[name(/Rừng Mê 1/)][0] > vx && info.at[name(/Hang Hắc Long 1/)][0] > vx);
const xs = Object.values(info.at).map((p) => p[0]);
const left = Math.round((vx - Math.min(...xs)) / 132), right = Math.round((Math.max(...xs) - vx) / 132);
R.check('hai phía cân (lệch ≤ 1 cột)', Math.abs(left - right) <= 1, `trái ${left} cột, phải ${right} cột`);
R.check('vùng tự do gập hai hàng (chỉ 5 cột)', left <= 5, `${left}`);
R.check('khung vùng tự do', info.frames === 1);
// ảnh cả bản đồ: chép SVG (kèm CSS trang) sang trang riêng đủ rộng
const html = await page.evaluate(() => `<!doctype html><html><head>${[...document.querySelectorAll('link[rel=stylesheet],style')].map((e) => e.outerHTML).join('')}</head><body style="margin:0;background:#120d16"><div class="wm-box" style="max-height:none;overflow:visible">${document.querySelector('#wm-box').innerHTML}</div></body></html>`);
const full = await browser.newPage({ viewport: { width: info.w + 20, height: 900 } });
await full.goto(page.url());
await full.setContent(html, { waitUntil: 'load' });
await shot(full, 'world-map-sides.png');
R.check('không lỗi JS', errors.length === 0, errors.join('; '));
await R.done(browser);
