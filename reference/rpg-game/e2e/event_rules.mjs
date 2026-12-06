// Luật nhanh từng sự kiện + nút đồ sát theo giờ sự kiện (DECISIONS "Sự kiện: luật đồ sát / gục / quái"): Menu → Sự kiện
// có dòng 🗡/🛡 đồ sát, 💀/↻ gục, 📈 quái dưới tên mỗi sự kiện; Pháp Trường ngoài giờ Huyết Nguyệt không hiện nút 🗡 trên
// bản đồ (server gửi `slayMap`), bản đồ thường thì có. Chụp ev-rules.png.
// Chạy: node e2e/event_rules.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot, travel, player } from './lib.mjs';

const R = reporter('event_rules');
const browser = await launch();
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const { admin } = await adminSession(browser);
await admin('set_level', A.name, { level: 20 });
await A.page.waitForFunction(() => window.__hl.player().level >= 20, null, { timeout: 8000 }).catch(() => null);

const tapShown = () => A.page.evaluate(() => !!document.querySelector('.slay-tap'));
const slayMap = () => A.page.evaluate(() => window.__hl.player().view.slayMap);

// Làng: vùng an toàn
R.check('Làng: không có nút 🗡, slayMap báo vùng an toàn', !(await tapShown()) && /an toàn/.test((await slayMap()) || ''), String(await slayMap()));

// Pháp Trường (cổng phía nam Làng) ngoài giờ Huyết Nguyệt: không đồ sát
const bmMap = await A.page.evaluate(() => window.GAME_DATA.RULES.eventNav.go.blood_moon.map);
const bmOpen = await A.page.evaluate(() => !!(window.HLUI && window.HLUI.bm && window.HLUI.bm.open));
if (await travel(A.page, bmMap).catch(() => false)) {
  await A.page.waitForTimeout(600);
  if (!bmOpen) {
    R.check('Pháp Trường ngoài giờ: slayMap có lý do, không có nút 🗡', /Huyết Nguyệt/.test((await slayMap()) || '') && !(await tapShown()), String(await slayMap()));
  }
  await travel(A.page, 'village').catch(() => null);
} else console.log('không tới được', bmMap);

// bản đồ thường (cổng đầu tiên từ Làng không phải sự kiện / riêng): có nút 🗡
const field = await A.page.evaluate(() => {
  const W = window.GAME_DATA.WORLD.maps;
  const q = W.village.portals.find((x) => W[x.to] && !W[x.to].event && !W[x.to].private && !W[x.to].tower && (W[x.to].minLevel || 0) <= 20);
  return q && q.to;
});
if (field && (await travel(A.page, field).catch(() => false))) {
  await A.page.waitForTimeout(600);
  R.check(`bản đồ thường (${field}): slayMap rỗng, có nút 🗡`, (await slayMap()) == null && (await tapShown()), String(await slayMap()));
} else console.log('không tới được bản đồ thường', field);

// Menu → Sự kiện: dòng luật dưới tên
await A.page.evaluate(() => window.__hl.menu('events'));
await A.page.waitForSelector('.ev-rules', { timeout: 10000 }).catch(() => null);
// luật nằm ở hàng ngay dưới hàng tên
const rows = await A.page.evaluate(() => [...document.querySelectorAll('.ev-table tr[data-has-rules]')].map((tr) => ({
  name: (tr.querySelector('td') || {}).textContent || '',
  rules: [...tr.nextElementSibling.querySelectorAll('.ev-rules li')].map((li) => li.className)
})));
R.check('mỗi sự kiện có luật (≥ 6 dòng sự kiện)', rows.length >= 6, JSON.stringify(rows.map((r) => r.name.slice(0, 20))));
const cs = rows.find((r) => /Công Thành/.test(r.name));
R.check('Công Thành Chiến: 🗡 đồ sát, ↻ vào lại, 📈 quái', cs && cs.rules.join() === 'ev-r-on,ev-r-back,ev-r-mob', JSON.stringify(cs));
const ds = rows.find((r) => /Quảng Trường/.test(r.name));
R.check('Quảng Trường Quỷ: 🛡 không đồ sát, 💀 gục là xong', ds && ds.rules[0] === 'ev-r-off' && ds.rules[1] === 'ev-r-out', JSON.stringify(ds));
await A.page.evaluate(() => { const e = [...document.querySelectorAll('.ev-table tr')].find((tr) => /Công Thành/.test(tr.textContent)); if (e) e.scrollIntoView({ block: 'start' }); });
await A.page.waitForTimeout(300);
await shot(A.page, 'ev-rules.png');
await A.page.evaluate(() => document.querySelector('.ev-table').scrollIntoView({ block: 'start' }));
await A.page.waitForTimeout(200);
await shot(A.page, 'ev-rules-top.png');

R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
