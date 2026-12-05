// Túi mở rộng (DECISIONS "Túi mở rộng"): Túi đồ có nút 🎒 Mở túi mở rộng (giá theo RULES.loot.bag_expand), bấm (xác nhận)
// thì trừ vàng, "Trang bị x/40" thành "x/60" và dòng "Túi chính 40 + 🎒 Túi mở rộng 20"; nút bậc kế tiếp hiện ra.
// Kèm: Xếp hạng → danh hiệu dài không đè lên cột "CS · Cấp" (anh báo 2026-12-05).
// Chạy: node e2e/bagexpand.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot, overflowX } from './lib.mjs';

const R = reporter('bagexpand');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'elf', viewport: { width: 390, height: 844 } });
const p = X.page;
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().gold >= 100000, null, { timeout: 8000 }).catch(() => null);
await p.click('#tabs [data-tab="bag"]');
const btn = await p.waitForSelector('[data-act="bag_expand"]', { timeout: 5000 }).catch(() => null);
const txt0 = await p.textContent('.bag-bottom').catch(() => '');
R.check('Túi đồ: "Trang bị x/40" + nút 🎒 Mở túi mở rộng', !!btn && /Trang bị \d+\/40/.test(txt0) && /Mở túi mở rộng/.test(txt0), txt0.slice(0, 160));
const gold0 = await p.evaluate(() => window.__hl.player().gold);
if (btn) await btn.click();
await p.waitForFunction(() => (window.__hl.player().view.bag || {}).max === 60, null, { timeout: 8000 }).catch(() => null);
const st = await p.evaluate(() => ({ gold: window.__hl.player().gold, bag: window.__hl.player().view.bag }));
const txt1 = await p.textContent('.bag-bottom').catch(() => '');
R.check('mở xong: 60 chỗ, trừ đúng giá, dòng "Túi chính 40 + 🎒 Túi mở rộng 20", nút bậc kế tiếp',
  st.bag && st.bag.max === 60 && gold0 - st.gold === 20000 && /Trang bị \d+\/60/.test(txt1) && /Túi chính 40 \+ 🎒 Túi mở rộng 20/.test(txt1) && /Nới thêm \+20/.test(txt1), JSON.stringify(st) + ' ' + txt1.slice(0, 200));
R.check('không tràn ngang (điện thoại)', !(await overflowX(p)));
await p.evaluate(() => document.querySelector('.bag-bottom').scrollIntoView({ block: 'center' }));
await shot(p, 'bag-expand.png');

// Xếp hạng: gắn danh hiệu dài vào dòng đầu, kiểm không đè cột giá trị
await p.evaluate(() => window.__hl.menu('board'));
await p.waitForSelector('ol.board li', { timeout: 8000 }).catch(() => null);
const ov = await p.evaluate(() => {
  const li = document.querySelector('ol.board li'), g = li && li.querySelector('.grow');
  if (!g) return null;
  g.insertAdjacentHTML('afterbegin', '<span class="title-tag">Đón Xuân Đinh Mùi 2027 Đại Cát Đại Lợi</span> ');
  const a = g.querySelector('.title-tag').getBoundingClientRect(), nums = [...li.querySelectorAll('.num')].filter((e) => !e.classList.contains('rank'));
  const b = nums[nums.length - 1].getBoundingClientRect();
  const box = li.getBoundingClientRect();
  return { overlap: (a.right > b.left + 0.5 && a.bottom > b.top && a.top < b.bottom) || b.right > box.right + 0.5, a: Math.round(a.right), b: Math.round(b.left), br: Math.round(b.right), box: Math.round(box.right) };
});
R.check('Xếp hạng: danh hiệu dài không đè cột "CS · Cấp", cột không tràn khỏi dòng', ov && !ov.overlap, JSON.stringify(ov));
await shot(p, 'board-title.png');
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
