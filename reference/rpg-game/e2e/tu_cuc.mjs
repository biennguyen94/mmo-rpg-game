// Tứ Cực (DECISIONS "Tứ Cực: canh cực"): nhân vật dựng tối đa (CS 10) dịch chuyển tới Đông Cực, gặp Đài Canh (thần thú
// giữ ghế trống), mua Phân Thân Phù, khiêu chiến (trận luật đồ sát, hình thần thú), xong trận ra bảng kết quả; Bia Ghi
// Danh mở được. Chụp ảnh tmp/e2e/tu-cuc-*.png. Quản trị đưa ghế về thần thú trước và sau.
// Chạy: node e2e/tu_cuc.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot, send, meetNpc, leaveNpc, idle, act, engage } from './lib.mjs';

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

// hình nhân đài canh: chạm là khiêu chiến; chưa có Phân Thân Phù thì báo đi gặp Sứ Giả (không mở bảng)
await meetNpc(p, 'dong_cuc_guard');
await p.waitForTimeout(600);
R.check('chạm đài canh khi chưa có bùa: chỉ đường tới Sứ Giả, không vào trận', !(await p.evaluate(() => window.__hl.player().battle)) && /Sứ Giả Đông Cực/.test(await p.textContent('body')) && !(await p.evaluate(() => window.__hl.ui().npc)));
R.check('gặp Sứ Giả', await meetNpc(p, 'dong_cuc_keeper'));
await p.waitForSelector('.pole-card', { timeout: 8000 }).catch(() => null);
const txt = await p.textContent('#view');
R.check('Sứ Giả: thần thú giữ ghế trống, luật khiêu chiến', /Thanh Long Hộ Cực/.test(txt) && /trận liên tiếp/.test(txt));
await shot(p, 'tu-cuc-guard.png');

await act(p, 'pole-charm');
R.check('mua Phân Thân Phù', (await p.evaluate(() => window.__hl.player().inv.phan_than_phu || 0)) === 1);
R.check('bảng Sứ Giả không còn nút khiêu chiến', !(await p.$('[data-act="pole-challenge"]')));
// khiêu chiến: rời bảng, chạm hình nhân trên đài (ghi lại mọi thông báo để kiểm kết quả)
await leaveNpc(p);
await p.evaluate(() => { window.__toasts = []; new MutationObserver(() => window.__toasts.push(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'), { childList: true, characterData: true, subtree: true }); });
const seenB = p.waitForFunction(() => { const b = window.__hl.player().battle; return b && { monster: { beast: b.monster.beast }, encounter: { pole: { dir: (b.encounter.pole || {}).dir } }, map: !!document.querySelector('#map-canvas') && !document.querySelector('.stage') }; }, null, { timeout: 15000, polling: 50 }).then((h) => h.jsonValue()).catch(() => null);
await meetNpc(p, 'dong_cuc_guard');
const b = await seenB;
R.check('vào trận với thần thú (hình quái, luật đồ sát)', b && b.monster.beast === 'pole_dong' && b.encounter.pole.dir === 'dong');
R.check('đánh ngay trên bản đồ (không mở màn trận, không bảng kỹ năng)', b && b.map);
await p.waitForTimeout(1500);
await shot(p, 'tu-cuc-battle.png');
// server tự đánh theo combo và tự rời khi xong; kết quả hiện ở thông báo
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 120000 }).catch(() => null);
await p.waitForTimeout(400);
const toastTxt = await p.evaluate(() => window.__toasts.filter((t) => /✦/.test(t)).join(' | '));
R.check('xong trận: tự rời, thông báo kết quả Tứ Cực', !(await p.evaluate(() => window.__hl.player().battle)) && /✦/.test(toastTxt), toastTxt.slice(0, 120));
await shot(p, 'tu-cuc-result.png');
await p.evaluate(() => window.__hl.tab('map'));
if ((await p.evaluate(() => window.__hl.ui().npc))) await leaveNpc(p);
await p.waitForTimeout(300);
const met = await meetNpc(p, 'dong_cuc_stele');
if (!met) console.log('debug', JSON.stringify(await p.evaluate(() => ({ pos: window.__hl.player().pos, ui: window.__hl.ui(), npcs: window.__hl.npcs().map((n) => [n.id, n.at]) }))));
R.check('gặp Bia Ghi Danh', met);
await p.waitForTimeout(600);
R.check('Bia Ghi Danh hiện', /Bia Ghi Danh/.test(await p.textContent('#view')));
await shot(p, 'tu-cuc-stele.png');
// đảm bảo đang giữ Đông Cực (trận đầu có thể thua): khiêu chiến lại tối đa 3 lần
for (let i = 0; i < 3 && !(await p.evaluate(async () => (await window.Net.send({ act: 'pole_view' })).poles.held === 'dong')); i++) {
  if (await p.evaluate(() => window.__hl.ui().npc)) await leaveNpc(p);
  await send(p, { act: 'pole_charm' });
  await meetNpc(p, 'dong_cuc_guard');
  await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
  if (!(await p.evaluate(() => window.__hl.player().battle))) await send(p, { act: 'pole_challenge' });
  await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 120000 }).catch(() => null);
}
const held = await p.evaluate(async () => (await window.Net.send({ act: 'pole_view' })).poles.held);
R.check('đang giữ Đông Cực (danh hiệu chủ cực)', held === 'dong');
// tải lại trang: Đài Canh hiện ngay hình nhân chủ cực (không phải hình thần thú)
await p.reload();
await p.waitForFunction(() => window.__hl && window.__hl.player() && window.__hl.player().pos.map === 'dong_cuc', null, { timeout: 20000 }).catch(() => null);
const t0 = Date.now();
const lookOk = await p.waitForFunction(() => { const g = window.__hl.npcs().find((n) => n.role === 'pole_guard'); return g && g.look && /✦/.test(g.name); }, null, { timeout: 3000, polling: 100 }).then(() => true).catch(() => false);
R.check('tải lại trang: Đài Canh hiện hình nhân chủ cực ngay', lookOk, `${Date.now() - t0} ms`);
await p.waitForTimeout(500);
await shot(p, 'tu-cuc-reload.png');
if (await p.evaluate(() => window.__hl.ui().npc)) await leaveNpc(p);
await meetNpc(p, 'dong_cuc_keeper');
await p.waitForTimeout(800);
R.check('Sứ Giả của chủ cực: gia cố, cập nhật hình nhân, lời thách, phó tướng', !!(await p.$('[data-act="pole-reinforce"]')) && !!(await p.$('#pole-motto')) && !!(await p.$('#pole-deputy')));
await shot(p, 'tu-cuc-holder.png');
await leaveNpc(p);
// lời thách hiện như chat trên đầu hình nhân (luôn hiện)
await p.fill('#pole-motto input', 'Ai dám lên đài?').catch(() => null);
await meetNpc(p, 'dong_cuc_keeper');
await p.fill('#pole-motto input', 'Ai dám lên đài?');
await p.click('#pole-motto button[type="submit"]');
await p.waitForTimeout(800);
await leaveNpc(p);
const motto = await p.waitForFunction(() => { const g = window.__hl.npcs().find((n) => n.role === 'pole_guard'); return g && g.motto; }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('lời thách gắn lên hình nhân (bong bóng chat trên đầu)', motto === 'Ai dám lên đài?', String(motto));
await p.waitForTimeout(400);
await shot(p, 'tu-cuc-motto.png');

// Tiên nhân xâm chiếm (quản trị mở ngay): quân hiện trên bản đồ cực, chạm vào là đánh
// Chọn bản đồ: nút "Bản đồ", nhóm "✦ Tứ Cực" cuối danh sách đủ 4 cực
await p.evaluate(() => window.__hl.tab('travel'));
await p.click('[data-act="travel-seg"][data-seg="normal"]').catch(() => null);
await p.waitForSelector('#travel-list', { timeout: 5000 }).catch(() => null);
const tv = await p.evaluate(() => ({ seg: document.querySelector('[data-act="travel-seg"][data-seg="normal"]').innerText, bands: [...document.querySelectorAll('.travel-band')].map((b) => b.innerText), names: [...document.querySelectorAll('#travel-list .travel-row .name')].map((n) => n.innerText) }));
R.check('Chọn bản đồ: nút "Bản đồ" (không còn "thường")', tv.seg.startsWith('Bản đồ') && !/thường/.test(tv.seg), tv.seg);
R.check('Chọn bản đồ: nhóm cuối "✦ Tứ Cực" với Đông, Nam, Tây, Bắc Cực', /Tứ Cực/.test(tv.bands[tv.bands.length - 1] || '') && tv.names.slice(-4).join('|').replace(/ ✦ đài canh/g, '') === 'Đông Cực|Nam Cực|Tây Cực|Bắc Cực', `${tv.bands.slice(-1)} · ${tv.names.slice(-4).join(', ')}`);
await shot(p, 'tu-cuc-travel.png');
await p.evaluate(() => window.__hl.tab('map'));
// Quản trị: thẻ ✦ Tứ Cực, bấm nút mở Tiên nhân
await adm.evaluate(() => window.__hl.tab('menu')).catch(() => null);
await adm.click('[data-menu="admin"]').catch(() => null);
await adm.waitForSelector('#adm-poles [data-adm="tien_start"]:not([disabled])', { timeout: 20000 }).catch(() => null);
const ap = await adm.evaluate(() => { const c = document.querySelector('#adm-poles'); return c && { btn: [...c.querySelectorAll('[data-adm]')].map((b) => b.dataset.adm), txt: c.innerText }; });
R.check('Quản trị: thẻ Tứ Cực (Tiên nhân, kết thúc, Tranh Bá, 4 nút về thần thú; Đông Cực có chủ)', ap && ['tien_start', 'tien_end', 'tranh_ba_run'].every((k) => ap.btn.includes(k)) && ap.btn.filter((k) => k === 'pole_reset').length === 4 && /Chủ cực/.test(ap.txt), ap && ap.btn.join(','));
// bỏ miễn khiêu chiến của chủ Đông Cực vừa đoạt (nếu còn miễn)
const shield0 = await p.evaluate(async () => ((await window.Net.send({ act: 'pole_view' })).poles.seats.find((x) => x.dir === 'dong').holder || {}).shield_s || 0);
if (shield0 > 0) {
  await adm.click('#adm-poles [data-adm="pole_unshield"][data-dir="dong"]');
  await adm.waitForTimeout(600);
}
const shield1 = await p.evaluate(async () => ((await window.Net.send({ act: 'pole_view' })).poles.seats.find((x) => x.dir === 'dong').holder || {}).shield_s || 0);
R.check('Quản trị: 🛡 Bỏ miễn → chủ cực hết miễn khiêu chiến', shield1 === 0, `${shield0}s → ${shield1}s`);
// thẻ Kiểu đánh chung: đổi Tiên Tôn sang tổ đội, lưu, xem lại; rồi về mặc định
await adm.waitForSelector('#adm-fight [data-fight-ev="tien_ton"]', { timeout: 10000 }).catch(() => null);
await adm.selectOption('#adm-fight [data-fight-ev="tien_ton"]', 'party').catch(() => null);
await adm.click('#adm-fight [data-adm="fight_styles_set"]:not([data-reset])').catch(() => null);
await adm.waitForTimeout(600);
const fs1 = await adm.evaluate(async () => (await window.Net.admin('fight_styles', {})).fight_styles.events.find((e) => e.id === 'tien_ton').style);
await adm.evaluate(() => document.querySelector('#adm-fight').scrollIntoView({ block: 'start' }));
await shot(adm, 'fight-styles-admin.png');
await adm.click('#adm-fight [data-adm="fight_styles_set"][data-reset]').catch(() => null);
await adm.waitForTimeout(600);
const fs2 = await adm.evaluate(async () => (await window.Net.admin('fight_styles', {})).fight_styles.events.find((e) => e.id === 'tien_ton').style);
R.check('Quản trị: thẻ Kiểu đánh chung đổi được kiểu Tiên Tôn, về mặc định', fs1 === 'party' && fs2 === 'room', `${fs1} → ${fs2}`);
await adm.evaluate(() => document.querySelector('#adm-poles').scrollIntoView({ block: 'center' }));
await shot(adm, 'tu-cuc-admin.png');
await adm.click('#adm-poles [data-adm="tien_start"]');
await p.waitForFunction(() => (window.__hl.world().monsters || []).some((m) => m.tien === 'dong'), null, { timeout: 8000 }).catch(() => null);
const tien = await p.evaluate(() => (window.__hl.world().monsters || []).filter((m) => m.tien === 'dong'));
R.check('Tiên nhân xuất hiện ở Đông Cực (đợt 1)', tien.length > 0 && tien.every((m) => m.kind === 'tien_earth'), `${tien.length}`);
await p.waitForTimeout(400);
await shot(p, 'tu-cuc-tien.png');
const inb = await engage(p, 'tien_earth', 4, 8000);
const tb = await p.evaluate(() => window.__hl.player().battle);
R.check('đánh Tiên nhân: trận quái (mạnh theo chuyển sinh)', inb && tb && /Tiên Nhân/.test(tb.monster.name), tb && tb.monster.name);
for (let k = 0; k < 120; k++) { const bb = await p.evaluate(() => window.__hl.player().battle); if (!bb || bb.over) break; await send(p, { act: 'attack' }); }
await send(p, { act: 'leave' }).catch(() => null);
await adm.evaluate(() => window.Net.admin('tien_end', {}));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join('; '));
await reset();
await R.done(browser);
