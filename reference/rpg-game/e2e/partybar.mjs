// Tổ đội trên bản đồ gọn một hàng (anh yêu cầu): 👥 n/max + mỗi thành viên một ô (tên + vạch máu), 👁 xem thành viên
// (bảng nổi đè lên bản đồ, không đẩy bố cục), 🚪 rời; bản đồ cao như lúc không có tổ đội. Điện thoại 412×915.
// Chạy: node e2e/partybar.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, ui, act, travel, shot } from './lib.mjs';

const R = reporter('partybar');
const browser = await launch();
const vp = { width: 412, height: 915 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const B = await newPlayer(browser, { cls: 'elf', viewport: vp });
const adm = await adminSession(browser);
const uidB = await adm.lookup(B.name);
for (const X of [A, B]) await travel(X.page, 'village');
await A.page.evaluate(() => window.__hl.tab('map'));
await A.page.waitForSelector('#map-canvas');
const mapH = () => A.page.$eval('#map-canvas', (c) => c.getBoundingClientRect().height);
const h0 = await mapH();

await A.page.evaluate((uid) => window.Net.party('invite', { uid }), uidB);
await B.page.waitForFunction(() => window.__hl.ui().dialog === 'invite', null, { timeout: 5000 }).catch(() => null);
await act(B.page, 'party-accept');
await A.page.waitForFunction(() => (window.__hl.ui().party || { members: [] }).members.length === 2, null, { timeout: 5000 }).catch(() => null);
await A.page.waitForSelector('#party-card.party-bar');
await A.page.waitForTimeout(400);

const bar = await A.page.$eval('#party-card', (e) => ({ h: e.getBoundingClientRect().height, text: e.textContent, pills: e.querySelectorAll('.pt-pill').length }));
R.check('thanh tổ đội một hàng (≤ 48px)', bar.h <= 48, `${bar.h}px`);
R.check('hiện 👥 2/3 và 2 ô thành viên', /2\/3/.test(bar.text) && bar.pills === 2, bar.text);
const h1 = await mapH();
R.check('bản đồ không nhỏ đi đáng kể (≤ 48px)', h0 - h1 <= 48, `${h0} → ${h1}`);
await shot(A.page, 'partybar.png');

await act(A.page, 'party-view');
await A.page.waitForSelector('.pt-pop');
const pop = await A.page.$eval('.pt-pop', (e) => e.textContent);
R.check('👁 mở bảng thành viên (tên, hướng dẫn)', pop.includes(B.name) && /đánh cùng/.test(pop));
R.check('bảng nổi không đẩy bản đồ', Math.abs((await mapH()) - h1) < 1);
await shot(A.page, 'partybar-open.png');
await act(A.page, 'party-view');
R.check('bấm lại 👁 thì đóng', !(await A.page.$('.pt-pop')));

await act(B.page, 'party-leave');
await A.page.waitForFunction(() => !window.__hl.ui().party, null, { timeout: 5000 }).catch(() => null);
R.check('🚪 rời tổ đội', !(await ui(A.page)).party);
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
