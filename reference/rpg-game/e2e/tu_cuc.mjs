// Tứ Cực (DECISIONS "Tứ Cực: canh cực"): nhân vật dựng tối đa (CS 10) dịch chuyển tới Đông Cực, gặp Đài Canh (thần thú
// giữ ghế trống), mua Phân Thân Phù, khiêu chiến (trận luật đồ sát, hình thần thú), xong trận ra bảng kết quả; Bia Ghi
// Danh mở được. Chụp ảnh tmp/e2e/tu-cuc-*.png. Quản trị đưa ghế về thần thú trước và sau.
// Chạy: node e2e/tu_cuc.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot, send, meetNpc, leaveNpc, idle, act } from './lib.mjs';

const R = reporter('tu_cuc');
const browser = await launch();
const { page: adm, lookup } = await adminSession(browser);
adm.on('dialog', (d) => d.accept());
const reset = () => adm.evaluate(() => Promise.all(['dong', 'nam', 'tay', 'bac'].map((dir) => window.Net.admin('pole_reset', { dir }).catch(() => null))));
await reset();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await lookup(X.name);
await adm.click('#tabs [data-tab="map"]').catch(() => null);
await adm.click('#tabs [data-tab="menu"]');
await adm.click('[data-menu="admin"]');
await adm.fill('#adm-name', X.name);
await adm.press('#adm-name', 'Enter');
await adm.waitForSelector('#adm-maxb');
await adm.click('#adm-maxb button[type="submit"]');
await adm.waitForFunction(() => /Xong/.test((document.querySelector('.adm-maxb-log') || {}).innerText || ''), null, { timeout: 60000 }).catch(() => null);
await X.page.waitForFunction(() => window.__hl.player().rebirths >= 1, null, { timeout: 15000 }).catch(() => null);
R.check('nhân vật đã chuyển sinh (dựng tối đa)', (await X.page.evaluate(() => window.__hl.player().rebirths)) >= 1);

const p = X.page;
await send(p, { act: 'travel', to: 'dong_cuc' });
await p.waitForFunction(() => window.__hl.player().pos.map === 'dong_cuc', null, { timeout: 8000 }).catch(() => null);
R.check('dịch chuyển tới Đông Cực', (await p.evaluate(() => window.__hl.player().pos.map)) === 'dong_cuc');
await p.waitForTimeout(800);
await shot(p, 'tu-cuc-map.png');

R.check('gặp Đài Canh', await meetNpc(p, 'dong_cuc_guard'));
await p.waitForSelector('.pole-card', { timeout: 8000 }).catch(() => null);
const txt = await p.textContent('#view');
R.check('Đài Canh: thần thú giữ ghế trống, luật khiêu chiến', /Thanh Long Hộ Cực/.test(txt) && /trận liên tiếp/.test(txt));
await shot(p, 'tu-cuc-guard.png');

await act(p, 'pole-charm');
R.check('mua Phân Thân Phù', (await p.evaluate(() => window.__hl.player().inv.phan_than_phu || 0)) === 1);
await act(p, 'pole-challenge');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
const b = await p.evaluate(() => window.__hl.player().battle);
R.check('vào trận với thần thú (hình quái, luật đồ sát)', b && b.monster.beast === 'pole_dong' && b.encounter.pole.dir === 'dong');
await shot(p, 'tu-cuc-battle.png');
for (let i = 0; i < 150; i++) {
  const bb = await p.evaluate(() => window.__hl.player().battle);
  if (!bb || bb.over) break;
  await send(p, { act: 'attack' });
}
await idle(p);
const end = await p.evaluate(() => window.__hl.player().battle);
R.check('xong trận: bảng kết quả Tứ Cực', end && end.over && !!(await p.$('.result')) && /✦/.test(await p.textContent('.result')));
await shot(p, 'tu-cuc-result.png');
await act(p, 'leave');
await p.evaluate(() => window.__hl.tab('map'));
if ((await p.evaluate(() => window.__hl.ui().npc))) await leaveNpc(p);
await p.waitForTimeout(300);
const met = await meetNpc(p, 'dong_cuc_stele');
if (!met) console.log('debug', JSON.stringify(await p.evaluate(() => ({ pos: window.__hl.player().pos, ui: window.__hl.ui(), npcs: window.__hl.npcs().map((n) => [n.id, n.at]) }))));
R.check('gặp Bia Ghi Danh', met);
await p.waitForTimeout(600);
R.check('Bia Ghi Danh hiện', /Bia Ghi Danh/.test(await p.textContent('#view')));
await shot(p, 'tu-cuc-stele.png');
R.check('không lỗi JS', X.errors.length === 0, X.errors.join('; '));
await reset();
await R.done(browser);
