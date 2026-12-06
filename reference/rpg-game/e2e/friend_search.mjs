// Bạn bè: tìm theo vài ký tự (DECISIONS "Tìm bạn theo vài ký tự"): gõ một đoạn tên → Tìm → danh sách khớp, nút Kết bạn
// ngay cạnh, chạm tên mở hồ sơ. Chụp ảnh friend-search*.png.
// Chạy: node e2e/friend_search.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot } from './lib.mjs';

const R = reporter('friend_search');
const browser = await launch();
const vp = { width: 390, height: 844 };
const A = await newPlayer(browser, { cls: 'dk', viewport: vp });
const B = await newPlayer(browser, { cls: 'elf', viewport: vp });
const part = B.name.slice(2, 5).toLowerCase();

await A.page.click('[data-act="friends-open"]');
await A.page.waitForSelector('#friend-name', { timeout: 8000 });
R.check('ô tìm + nút Tìm', /Tìm/.test(await A.page.textContent('#friend-add')));
await A.page.fill('#friend-name', 'x');
await A.page.click('#friend-add button[type="submit"]');
R.check('1 ký tự: nhắc nhập ít nhất 2', !(await A.page.$('.friend-found')));

await A.page.fill('#friend-name', part);
await A.page.click('#friend-add button[type="submit"]');
await A.page.waitForSelector('.friend-found', { timeout: 8000 }).catch(() => null);
const rowSel = `.friend-found .item:has-text("${B.name}")`;
R.check(`gõ "${part}" (đoạn giữa tên, chữ thường) ra ${B.name}`, !!(await A.page.$(rowSel)));
R.check('không hiện chính mình', !(await A.page.$(`.friend-found .item:has-text("${A.name}")`)));
await shot(A.page, 'friend-search.png');

await A.page.click(`${rowSel} [data-op="request"]`);
await A.page.waitForFunction((n) => { const r = [...document.querySelectorAll('.friend-found .item')].find((e) => e.textContent.includes(n)); return r && /Đã mời/.test(r.textContent); }, B.name, { timeout: 5000 }).catch(() => null);
R.check('bấm Kết bạn → dòng đổi thành "Đã mời"', /Đã mời/.test(await A.page.textContent(rowSel).catch(() => '')));
await shot(A.page, 'friend-search-sent.png');

await A.page.click(`${rowSel} [data-act="profile"]`);
await A.page.waitForSelector('.prof-head', { timeout: 8000 }).catch(() => null);
R.check('chạm tên mở hồ sơ', (await A.page.textContent('.prof-head').catch(() => '')).includes(B.name));
await A.page.click('[data-act="profile-close"]');
await A.page.waitForSelector('.friend-found', { timeout: 5000 }).catch(() => null);
R.check('Quay lại: về danh sách tìm', !!(await A.page.$(rowSel)));

R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
