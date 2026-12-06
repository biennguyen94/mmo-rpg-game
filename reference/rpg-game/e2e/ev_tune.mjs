// 💪 Sức quái sự kiện (DECISIONS "Quản trị chỉnh sức quái sự kiện"): Quản trị → thẻ ⚔ Kiểu đánh chung có bảng máu / công / thủ
// từng sự kiện; đổi Lâu Đài Máu, lưu, đọc lại; về mặc định. Chụp ảnh tmp/e2e/ev-tune-admin.png.
// Chạy: node e2e/ev_tune.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('ev_tune');
const browser = await launch();
const { page: adm } = await adminSession(browser);
await adm.evaluate(() => window.__hl.tab('menu')).catch(() => null);
await adm.click('[data-menu="admin"]').catch(() => null);
await adm.waitForSelector('#adm-fight .adm-ev-tune', { timeout: 20000 }).catch(() => null);
const rows = await adm.evaluate(() => [...document.querySelectorAll('#adm-fight .adm-ev-tune tbody tr')].map((r) => [r.cells[0].innerText, r.querySelectorAll('input[data-fight-param]').length]));
R.check('bảng 💪 Sức quái sự kiện: 9 sự kiện, mỗi hàng 3 ô máu / công / thủ', rows.length === 9 && rows.every((r) => r[1] === 3) && rows.some((r) => /Lâu Đài Máu/.test(r[0])), JSON.stringify(rows));
const generic = await adm.$$eval('#adm-fight .fight-params [data-fight-param^="ev."]', (a) => a.length);
R.check('ô ev.* không lặp ở mục Thông số từng kiểu', generic === 0, String(generic));

await adm.fill('#adm-fight [data-fight-param="ev.bc.hp"]', '2');
await adm.fill('#adm-fight [data-fight-param="ev.bc.atk"]', '1.5');
await adm.click('#adm-fight [data-adm="fight_styles_set"]:not([data-reset])');
await adm.waitForTimeout(800);
const v1 = await adm.evaluate(async () => { const p = (await window.Net.admin('fight_styles', {})).fight_styles.params; const g = (k) => p.find((x) => x.key === k).value; return [g('ev.bc.hp'), g('ev.bc.atk'), g('ev.bc.def')]; });
R.check('lưu: Lâu Đài Máu máu × 2, công × 1,5, thủ giữ 1', JSON.stringify(v1) === '[2,1.5,1]', JSON.stringify(v1));
await adm.waitForSelector('#adm-fight [data-fight-param="ev.bc.hp"].changed', { timeout: 5000 }).catch(() => null);
await adm.evaluate(() => document.querySelector('#adm-fight .adm-ev-tune').scrollIntoView({ block: 'center' }));
await shot(adm, 'ev-tune-admin.png');

adm.once('dialog', (d) => d.accept());
await adm.click('#adm-fight [data-adm="fight_styles_set"][data-reset]').catch(() => null);
await adm.waitForTimeout(800);
const v2 = await adm.evaluate(async () => (await window.Net.admin('fight_styles', {})).fight_styles.params.find((x) => x.key === 'ev.bc.hp').value);
R.check('↺ Về mặc định: máu Lâu Đài Máu về 1', v2 === 1, String(v2));
await R.done(browser);
