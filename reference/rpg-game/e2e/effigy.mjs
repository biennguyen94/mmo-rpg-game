// Tứ Cực: chủ cực mượn sức hình nhân lúc Tiên nhân (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): ở cực khác (Tây Cực)
// gặp Sứ Giả thấy lựa chọn dùng sức hình nhân / giữ sức hiện tại; bấm dùng thì cấp / CS theo hình nhân; trả sức về như cũ.
// Chủ cực + Tiên nhân đặt qua rpc (scripts/effigy_holder.exs; server chạy `elixir --sname mu --cookie hl -S mix phx.server`,
// tên node khác thì đặt HL_NODE). Chụp tmp/e2e/effigy-*.png.
// Chạy: node e2e/effigy.mjs [url] [thư_mục_ảnh] [đường_dẫn_holder.exs, mặc định scripts/effigy_holder.exs]
import { execFileSync } from 'node:child_process';
import { launch, reporter, newPlayer, adminSession, shot, send, meetNpc, act } from './lib.mjs';

const R = reporter('effigy');
const browser = await launch();
const { page: adm, lookup } = await adminSession(browser);
adm.on('dialog', (d) => d.accept());
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await lookup(X.name);
await adm.click('#tabs [data-tab="menu"]');
await adm.click('[data-menu="admin"]');
await adm.fill('#adm-name', X.name);
await adm.press('#adm-name', 'Enter');
await adm.waitForSelector('#adm-maxb');
await adm.click('#adm-maxb button[type="submit"]');
await adm.waitForFunction(() => /Xong/.test((document.querySelector('.adm-maxb-log') || {}).innerText || ''), null, { timeout: 60000 }).catch(() => null);
const p = X.page;
await p.waitForFunction(() => window.__hl.player().rebirths >= 1, null, { timeout: 15000 }).catch(() => null);
const uid = await p.evaluate(() => window.Net.userId);
const before = await p.evaluate(() => { const q = window.__hl.player(); return { level: q.level, rebirths: q.rebirths }; });

execFileSync('elixir', ['--sname', 'e2e' + Date.now() % 100000, '--cookie', 'hl', process.argv[4] || new URL('../scripts/effigy_holder.exs', import.meta.url).pathname, String(uid)], { stdio: 'pipe', env: { ...process.env, ELIXIR_ERL_OPTIONS: '+fnu' } });

await send(p, { act: 'travel', to: 'tay_cuc' });
await p.waitForFunction(() => window.__hl.player().pos.map === 'tay_cuc', null, { timeout: 8000 }).catch(() => null);
R.check('chủ Đông Cực đứng ở Tây Cực', (await p.evaluate(() => window.__hl.player().pos.map)) === 'tay_cuc');
R.check('gặp Sứ Giả Tây Cực', await meetNpc(p, 'tay_cuc_keeper'));
await p.waitForSelector('.pole-borrow', { timeout: 8000 }).catch(() => null);
R.check('Sứ Giả: lựa chọn dùng sức hình nhân / giữ sức hiện tại', !!(await p.$('[data-act="pole-borrow"]')) && /Giữ sức hiện tại/.test(await p.textContent('.pole-borrow')));
await shot(p, 'effigy-offer.png');

await act(p, 'pole-borrow');
await p.waitForFunction(() => !!window.__hl.player().effigy_swap, null, { timeout: 5000 }).catch(() => null);
const on = await p.evaluate(() => { const q = window.__hl.player(); return { level: q.level, rebirths: q.rebirths, dir: q.effigy_swap && q.effigy_swap.dir }; });
R.check('dùng sức hình nhân: cấp 100, CS theo hình nhân Đông Cực', on.level === 100 && on.rebirths === before.rebirths + 2 && on.dir === 'dong', JSON.stringify(on));
await p.waitForSelector('[data-act="pole-unborrow"]', { timeout: 5000 }).catch(() => null);
await shot(p, 'effigy-on.png');

// quản trị: thẻ Tứ Cực thấy người đang mượn (sức đang dùng / thật), bấm trả sức thay
await adm.waitForSelector('#adm-poles [data-adm="effigy_list"]', { timeout: 10000 });
await adm.click('#adm-poles [data-adm="effigy_list"]');
await adm.waitForFunction((n) => (document.querySelector('#adm-poles') || {}).innerText.includes(n), X.name, { timeout: 8000 }).catch(() => null);
const card = await adm.textContent('#adm-poles');
R.check('quản trị: danh sách mượn sức có người chơi, sức đang dùng và sức thật', card.includes(X.name) && /Cấp 100 · CS/.test(card) && /thật: Cấp/.test(card));
await adm.click('#adm-poles [data-adm="effigy_list"]');
await adm.waitForFunction(() => /Đã kiểm tra/.test((document.querySelector('#toast') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => null);
R.check('quản trị: bấm Kiểm tra lại có thông báo kết quả', /Đã kiểm tra: \d+ người đang mượn/.test(await adm.textContent('#toast')), await adm.textContent('#toast'));
const row = adm.locator('#adm-poles .item', { hasText: X.name }).locator('[data-adm="effigy_fix"]');
await row.click();
await p.waitForFunction(() => !window.__hl.player().effigy_swap, null, { timeout: 8000 }).catch(() => null);
const off = await p.evaluate(() => { const q = window.__hl.player(); return { level: q.level, rebirths: q.rebirths }; });
R.check('quản trị trả sức: người chơi về như cũ', off.level === before.level && off.rebirths === before.rebirths, JSON.stringify([before, off]));
await adm.waitForFunction((n) => !(document.querySelector('#adm-poles') || {}).innerText.includes(n + ' ·'), X.name, { timeout: 5000 }).catch(() => null);
await shot(adm, 'effigy-admin.png');

// tự trả ở Sứ Giả (mượn lại rồi bấm trả)
await act(p, 'pole-borrow');
await p.waitForFunction(() => !!window.__hl.player().effigy_swap, null, { timeout: 5000 }).catch(() => null);
await p.waitForSelector('[data-act="pole-unborrow"]', { timeout: 5000 }).catch(() => null);
await act(p, 'pole-unborrow');
await p.waitForFunction(() => !window.__hl.player().effigy_swap, null, { timeout: 5000 }).catch(() => null);
const off2 = await p.evaluate(() => { const q = window.__hl.player(); return { level: q.level, rebirths: q.rebirths }; });
R.check('trả sức ở Sứ Giả: về như cũ', off2.level === before.level && off2.rebirths === before.rebirths, JSON.stringify([before, off2]));

await adm.evaluate(() => window.Net.admin('tien_end').catch(() => null));
await adm.evaluate(() => window.Net.admin('pole_reset', { dir: 'dong' }).catch(() => null));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
