// Bật / tắt bot (DECISIONS "Bật / tắt bot"): quản trị tắt → mọi bot thoát game (không còn trong danh sách online), bấm
// lại bật → bot vào lại. Cần server chạy với HL_BOTS > 0. Chạy: node e2e/bots_toggle.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('bots_toggle');
const browser = await launch();
const adm = await adminSession(browser);
const flags = () => adm.page.evaluate(() => window.Net.admin('flags', {}));
const onlineBots = () => adm.page.evaluate(async () => {
  const r = await window.Net.admin('online', {}).catch(() => null);
  return r && r.online && r.online.players ? r.online.players.filter((p) => /^bot_/.test(p.account || '')).length : null;
});

let f = await flags();
const ob0 = await onlineBots();
R.check('ban đầu: có bot trong danh sách online', ob0 > 0, String(ob0));
R.check('ban đầu: bot đang bật và có bot chạy', f.bots_on === true && f.bots_running > 0, JSON.stringify(f));

let r = await adm.page.evaluate(() => window.Net.admin('bots_on', { on: false }));
await adm.page.waitForTimeout(1500);
f = await flags();
R.check('tắt bot: không bot nào chạy', r.bots_on === false && f.bots_on === false && f.bots_running === 0, JSON.stringify([r, f]));
// phiên của bot thoát như người đóng trình duyệt (chờ tối đa 20 giây)
let ob = await onlineBots();
for (let i = 0; i < 20 && ob !== 0; i++) { await adm.page.waitForTimeout(1000); ob = await onlineBots(); }
R.check('tắt bot: không còn bot trong danh sách online', ob === 0, String(ob));

// giao diện quản trị: dòng trạng thái + nút
await adm.page.evaluate(() => window.__hl.menu('admin'));
await adm.page.waitForSelector('[data-adm="bots_on"]', { timeout: 8000 }).catch(() => null);
R.check('trang Quản trị: công tắc Bot đang tắt', (await adm.page.getAttribute('[data-adm="bots_on"]', 'aria-pressed').catch(() => '')) === 'false');
await shot(adm.page, 'admin-bots-off.png');

await adm.page.click('[data-adm="bots_on"]');
await adm.page.waitForTimeout(2500);
f = await flags();
R.check('bật lại: bot chạy lại', f.bots_on === true && f.bots_running > 0, JSON.stringify(f));
await R.done(browser);
