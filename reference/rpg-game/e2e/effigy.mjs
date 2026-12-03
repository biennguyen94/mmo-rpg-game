// Tứ Cực: chủ cực mượn sức hình nhân lúc Tiên nhân (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): ở cực khác (Tây Cực)
// gặp Sứ Giả thấy lựa chọn dùng sức hình nhân / giữ sức hiện tại; bấm dùng thì cấp / CS theo hình nhân; trả sức về như cũ.
// Chủ cực + Tiên nhân đặt qua rpc (script elixir, server chạy --sname hl --cookie hl). Chụp tmp/e2e/effigy-*.png.
// Chạy: node e2e/effigy.mjs [url] [thư_mục_ảnh] [đường_dẫn_holder.exs]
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

execFileSync('elixir', ['--sname', 'e2e' + Date.now() % 100000, '--cookie', 'hl', process.argv[4], String(uid)], { stdio: 'pipe', env: { ...process.env, ELIXIR_ERL_OPTIONS: '+fnu' } });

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

await act(p, 'pole-unborrow');
await p.waitForFunction(() => !window.__hl.player().effigy_swap, null, { timeout: 5000 }).catch(() => null);
const off = await p.evaluate(() => { const q = window.__hl.player(); return { level: q.level, rebirths: q.rebirths }; });
R.check('trả sức: về như cũ', off.level === before.level && off.rebirths === before.rebirths, JSON.stringify([before, off]));

await adm.evaluate(() => window.Net.admin('tien_end').catch(() => null));
await adm.evaluate(() => window.Net.admin('pole_reset', { dir: 'dong' }).catch(() => null));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
