// Bản đồ thế giới la bàn (DECISIONS "Tứ Cực: bản đồ 4 hướng"): Làng ở giữa; Đông (Rừng Mê, Trại Goblin) bên phải, Tây
// (Núi Khổng Lồ, Đầm Lầy Rồng) bên trái, Bắc (Hang Hắc Long) phía trên, Nam (Nghĩa Địa Cổ) phía dưới; mỗi hướng kết thúc
// ở bản đồ cực; Thiên Giới Hỗn Mang (cõi 10) nằm ở nhánh Bắc, trước Bắc Cực; các ô không chồng nhau; dây bẻ vuông không
// đi xuyên ô. Chụp ảnh tmp/e2e/world-map-sides.png.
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
  return { at, w: +svg.getAttribute('width'), dash: document.querySelectorAll('#wm-box .wm-dash path').length, poles: document.querySelectorAll('#wm-box .wm-pole').length };
});
const name = (re) => Object.keys(info.at).find((k) => re.test(k));
const P = (re) => info.at[name(re)] || [NaN, NaN];
const [vx, vy] = P(/^Làng$/);
R.check('Làng có trên bản đồ', vx > 0);
R.check('Đông bên phải: Rừng Mê 1, Trại Goblin 1, Đông Cực', P(/Rừng Mê 1/)[0] > vx && P(/Trại Goblin 1/)[0] > vx && P(/Đông Cực/)[0] > vx);
R.check('Tây bên trái: Núi Khổng Lồ 1, Đầm Lầy Rồng 1, Tây Cực', P(/Núi Khổng Lồ 1/)[0] < vx && P(/Đầm Lầy Rồng 1/)[0] < vx && P(/Tây Cực/)[0] < vx);
R.check('Bắc phía trên: Hang Hắc Long 1, Bắc Cực', P(/Hang Hắc Long 1/)[1] < vy && P(/Bắc Cực/)[1] < P(/Hang Hắc Long 1/)[1]);
R.check('Nam phía dưới: Nghĩa Địa Cổ 1, Nam Cực', P(/Nghĩa Địa Cổ 1/)[1] > vy && P(/Nam Cực/)[1] > P(/Nghĩa Địa Cổ 1/)[1]);
R.check('vùng tự do mỗi hướng: Rừng Lôi Phong (Đông), Hoang Mạc Xích Viêm (Nam), Đầm Lầy Thực Thi (Tây), Băng Nguyên (Bắc)',
  P(/Rừng Lôi Phong/)[0] > vx && P(/Hoang Mạc/)[1] > vy && P(/Đầm Lầy Thực Thi/)[0] < vx && P(/Băng Nguyên/)[1] < vy);
R.check('4 cực tô vàng (không còn Trung Cực)', info.poles === 4, `${info.poles}`);
R.check('Thiên Giới Hỗn Mang ở nhánh Bắc, giữa Vực Hư Không và Bắc Cực', P(/Thiên Giới Hỗn/)[1] < P(/Vực Hư Không/)[1] && P(/Bắc Cực/)[1] < P(/Thiên Giới Hỗn/)[1]);
const boxes = Object.entries(info.at);
let overlap = [];
for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
  const [a, [x1, y1]] = boxes[i], [b, [x2, y2]] = boxes[j];
  if (Math.abs(x1 - x2) < 118 && Math.abs(y1 - y2) < 30) overlap.push(`${a} / ${b}`);
}
R.check('không ô nào chồng nhau', overlap.length === 0, overlap.slice(0, 4).join('; '));
// dây bẻ vuông (DECISIONS "Chọn map: dây bẻ vuông"): mọi đoạn dây ngang / dọc, không đoạn nào đi xuyên qua ô tên
const segs = await page.evaluate(() => [...document.querySelectorAll('#wm-box .wm-edges path.ln')].map((e) => e.getAttribute('d')));
const curved = segs.filter((d) => /C/.test(d)).length;
const cut = [];
for (const d of segs) {
  const pts = [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  for (let i = 1; i < pts.length; i++) {
    const [[x1, y1], [x2, y2]] = [pts[i - 1], pts[i]];
    const [lx, hx, ly, hy] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
    for (const [n, [bx, by]] of boxes) if (hx > bx + 1 && lx < bx + 117 && hy > by + 1 && ly < by + 29) cut.push(n);
  }
}
R.check('dây bẻ vuông: không dây cong', curved === 0, `${curved}/${segs.length}`);
R.check('không dây nào đi xuyên ô tên bản đồ', cut.length === 0, [...new Set(cut)].slice(0, 6).join('; '));
// ảnh cả bản đồ: chép SVG (kèm CSS trang) sang trang riêng đủ rộng
const html = await page.evaluate(() => `<!doctype html><html><head>${[...document.querySelectorAll('link[rel=stylesheet],style')].map((e) => e.outerHTML).join('')}</head><body style="margin:0;background:#120d16"><div class="wm-box" style="max-height:none;overflow:visible">${document.querySelector('#wm-box').innerHTML}</div></body></html>`);
const full = await browser.newPage({ viewport: { width: info.w + 20, height: 1200 } });
await full.goto(page.url());
await full.setContent(html, { waitUntil: 'load' });
await shot(full, 'world-map-sides.png');
// thu / phóng (DECISIONS "Bản đồ thế giới thu phóng"): nút + / − / vừa khung, Ctrl + lăn chuột, nhớ mức sau khi tải lại
const sw = () => page.evaluate(() => +document.querySelector('#wm-box svg').getAttribute('width'));
await page.click('[data-act="wm-zoom"][data-z="in"]');
R.check('nút + phóng to 125%', Math.abs((await sw()) / info.w - 1.25) < 0.01, `${await sw()} / ${info.w}`);
await page.click('[data-act="wm-zoom"][data-z="fit"]');
const fit = await page.evaluate(() => { const b = document.getElementById('wm-box'), s = b.querySelector('svg'); return [+s.getAttribute('width') <= b.clientWidth + 1, +s.getAttribute('height') <= b.clientHeight + 1]; });
R.check('vừa khung: cả bản đồ nằm gọn trong khung', fit[0] && fit[1], JSON.stringify(fit));
const z0 = await sw();
await page.hover('#wm-box');
await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control');
await page.waitForTimeout(150);
R.check('Ctrl + lăn chuột phóng to', (await sw()) > z0, `${z0} → ${await sw()}`);
const zKeep = await sw();
await page.evaluate(() => window.__hl.tab('char'));
await page.evaluate(() => window.__hl.tab('travel'));
await page.click('[data-act="travel-seg"][data-seg="world"]');
await page.waitForSelector('#wm-box svg');
const saved = await page.evaluate(() => +localStorage.getItem('hl-wm-zoom'));
R.check('vẽ lại vẫn giữ mức, lưu vào máy (hl-wm-zoom)', Math.abs((await sw()) - zKeep) < 2 && Math.abs(saved * info.w - zKeep) < info.w * 0.01, `${zKeep} / ${await sw()} / ${saved}`);
await page.click('[data-act="wm-zoom"][data-z="1"]');
R.check('nút 100% về cỡ gốc', (await sw()) === info.w);
R.check('không lỗi JS', errors.length === 0, errors.join('; '));
await R.done(browser);
