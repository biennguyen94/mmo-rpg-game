// Quốc kỳ cạnh tên (DECISIONS "Quốc kỳ cạnh tên"): hộp hỏi lần đầu (gợi ý theo ngôn ngữ trình duyệt), chọn ở Hồ sơ (tìm
// tên nước không dấu), cờ hiện ở hồ sơ / chat / Quanh đây / trên bản đồ, đổi lần 2 phải chờ 7 ngày, Cài đặt tắt cờ trên
// bản đồ, quản trị đặt cờ + lọc. Chụp ảnh flags-*.png.
// Chạy: node e2e/flags.mjs [url] [thư_mục_ảnh]
import { BASE, launch, reporter, newPlayer, adminSession, enterFirst, walkTo, shot } from './lib.mjs';

const R = reporter('flags');
const browser = await launch();
const vp = { width: 390, height: 844 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const B = await newPlayer(browser, { cls: 'elf', viewport: vp });
const { admin, page: adm } = await adminSession(browser);
const C = async (X) => X.page.click('#tabs [data-tab="map"]').catch(() => null);

// mở lại game với hộp hỏi cờ (kịch bản khác không hỏi)
for (const X of [A, B]) {
  await X.page.goto(`${BASE}/?test=1&flagask=1`);
  await X.page.waitForSelector('.char-row, #tabs:not([hidden])', { timeout: 15000 });
  if (await X.page.$('.char-row')) await enterFirst(X.page);
  await X.page.waitForFunction(() => window.__hl && window.__hl.player());
  await C(X);
}
for (const X of [A, B]) await X.page.waitForSelector('.flag-ask', { timeout: 8000 }).catch(() => null);
const ask = await A.page.textContent('.flag-ask').catch(() => '');
R.check('lần đầu: hộp nhỏ hỏi cờ, có gợi ý + Chọn nước khác + Để sau', /Quốc kỳ/.test(ask) && /Chọn nước khác/.test(ask) && /Để sau/.test(ask) && !!(await A.page.$('.flag-ask img.flag')), ask.slice(0, 120));
await shot(A.page, 'flags-ask.png');

// A: dùng cờ gợi ý (trình duyệt en-US → us)
const guess = await A.page.$eval('.flag-ask [data-act="flag-set"]', (e) => e.dataset.code).catch(() => '');
await A.page.click('.flag-ask [data-act="flag-set"]');
await A.page.waitForFunction((n) => window.HLFlags.of(n), A.name, { timeout: 5000 }).catch(() => null);
R.check('Dùng cờ này: cờ gợi ý theo ngôn ngữ trình duyệt', (await A.page.evaluate((n) => window.HLFlags.of(n), A.name)) === guess && guess === 'us', guess);
R.check('hộp hỏi đóng, không hỏi lại', !(await A.page.$('.flag-ask')));

// B: Chọn nước khác → hồ sơ, tìm không dấu
await B.page.click('.flag-ask [data-act="flag-pick"]');
await B.page.waitForSelector('#flag-q', { timeout: 8000 });
const n0 = await B.page.$$eval('.flag-opt', (l) => l.slice(0, 2).map((e) => e.textContent.trim()));
R.check('danh sách: Không hiện cờ, rồi Việt Nam ghim đầu', /Không hiện cờ$/.test(n0[0] || '') && /Việt Nam/.test(n0[1] || ''), JSON.stringify(n0));
await shot(B.page, 'flags-pick.png');
await B.page.fill('#flag-q', 'nhat ban');
const n1 = await B.page.$$eval('.flag-opt', (l) => l.map((e) => e.textContent.trim()));
R.check('tìm "nhat ban" (không dấu) ra Nhật Bản', n1.length === 1 && /Nhật Bản/.test(n1[0]), JSON.stringify(n1));
await shot(B.page, 'flags-search.png');
await B.page.click('.flag-opt[data-code="jp"]');
await B.page.waitForFunction(() => document.querySelector('.flag-btn img.flag[src$="/jp.svg"]'), null, { timeout: 5000 }).catch(() => null);
R.check('hồ sơ của mình: cờ Nhật cạnh tên (chạm để đổi)', !!(await B.page.$('.flag-btn img.flag[src$="/jp.svg"]')));
await shot(B.page, 'flags-profile.png');

// đổi lần 2 ngay: được (lần chọn đầu không tính); lần 3: phải chờ
const r2 = await B.page.evaluate(() => window.Net.flagSet('kr').then((r) => r.my_flag, (e) => ({ error: e.msg })));
R.check('lần đổi thứ 2 được, rồi phải chờ 7 ngày', r2.code === 'kr' && !!r2.next_at, JSON.stringify(r2));
const r3 = await B.page.evaluate(() => window.Net.flagSet('jp').then((r) => r.my_flag, (e) => ({ error: e.msg })));
R.check('lần 3 bị chặn: "Mỗi 7 ngày chỉ đổi cờ được 1 lần"', /Mỗi 7 ngày/.test(r3.error || ''), JSON.stringify(r3));

// A thấy cờ B (đổi lúc A đang chơi: nhận qua sự kiện "flags")
await A.page.waitForFunction((n) => window.HLFlags.of(n) === 'kr', B.name, { timeout: 5000 }).catch(() => null);
R.check('người khác nhận cờ mới ngay (sự kiện flags)', (await A.page.evaluate((n) => window.HLFlags.of(n), B.name)) === 'kr');

// cùng bản đồ (Làng): A đứng cạnh B → cờ trên tên ở bản đồ + Quanh đây
await C(B);
const b0 = await B.page.evaluate(() => window.__hl.player().pos);
await walkTo(B.page, b0.x + 3, b0.y + 1).catch(() => null);
const bp = await B.page.evaluate(() => window.__hl.player().pos);
await C(A);
await walkTo(A.page, bp.x, bp.y + 2).catch(() => null);
await A.page.waitForFunction((n) => window.__hl.world().players.some((o) => o.name === n), B.name, { timeout: 8000 }).catch(() => null);
await A.page.waitForTimeout(1500);
await shot(A.page, 'flags-map.png');

// chat
const said = `Xin chào từ xứ kim chi ${Date.now() % 100000}`;
await B.page.evaluate((t) => window.Net.chat(t), said);
await A.page.waitForFunction((t) => [...document.querySelectorAll('.chat-line')].some((e) => e.textContent.includes(t)), said, { timeout: 5000 }).catch(() => null);
const chatFlag = await A.page.evaluate((t) => { const l = [...document.querySelectorAll('.chat-line')].find((e) => e.textContent.includes(t)); return l && l.querySelector('img.flag') ? l.querySelector('img.flag').getAttribute('src') : null; }, said);
R.check('chat: cờ cạnh tên người nói', /\/kr\.svg$/.test(chatFlag || ''), chatFlag);
await shot(A.page, 'flags-chat.png');

await A.page.click('#tabs [data-tab="people"]');
await A.page.waitForSelector('.people-row', { timeout: 5000 }).catch(() => null);
const pf = await A.page.evaluate((n) => { const r = [...document.querySelectorAll('.people-row')].find((e) => e.textContent.includes(n)); return r && r.querySelector('img.flag') ? r.querySelector('img.flag').getAttribute('src') : null; }, B.name);
R.check('Quanh đây: cờ cạnh tên', /\/kr\.svg$/.test(pf || ''), pf);
await shot(A.page, 'flags-people.png');

// Cài đặt: tắt cờ trên bản đồ
await A.page.evaluate(() => { localStorage.setItem('hl-flags', '0'); });
R.check('Cài đặt "Hiện cờ trên bản đồ" Tắt: bản đồ không vẽ cờ', (await A.page.evaluate((n) => window.HLFlags.of(n), B.name)) === null);
await A.page.evaluate(() => { localStorage.setItem('hl-flags', '1'); });

// quản trị: đặt cờ cho B, lọc theo cờ
const ra = await admin('set_flag', B.name, { code: 'br' });
R.check('quản trị đặt cờ cho người chơi (không giới hạn)', !ra.error && /br/i.test(JSON.stringify(ra)), JSON.stringify(ra));
const list = await adm.evaluate((u) => window.Net.admin('accounts', { q: u, page: 1, country: 'br' }).then((r) => r.accounts.rows.map((x) => x.country)), B.user);
R.check('quản trị lọc tài khoản theo cờ', JSON.stringify(list) === '["br"]', JSON.stringify(list));
await A.page.waitForFunction((n) => window.HLFlags.of(n) === 'br', B.name, { timeout: 5000 }).catch(() => null);
R.check('cờ quản trị đặt hiện ngay cho người khác', (await A.page.evaluate((n) => window.HLFlags.of(n), B.name)) === 'br');

R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
