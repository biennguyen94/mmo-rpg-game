// Quản trị: (1) Quái thích ứng không có mức trần ở các ô (chỉ mức sàn); (2) thẻ "🎴 Sòng bài" riêng (nút trong Menu +
// mặt bàn, chế độ Tết của sòng bài, Bầu Cua), tách khỏi thẻ 🧧 Tết (lịch, Làng trang trí, giao thừa). Chạy: node e2e/admin_casino_adapt.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('admin_casino_adapt');
const browser = await launch();
const adm = await adminSession(browser);
const page = adm.page;
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('#adm-adapt input', { timeout: 10000 }).catch(() => null);

// (1) ô quái thích ứng: không có thuộc tính max
const maxes = await page.evaluate(() => [...document.querySelectorAll('#adm-adapt input[type=number]')].map((i) => i.getAttribute('max')));
R.check('ô quái thích ứng không đặt mức trần', maxes.length >= 5 && maxes.every((m) => m === null), JSON.stringify(maxes));
await page.fill('#adm-ad-atk', '9');
await page.fill('#adm-ad-target', '50');
await page.click('[data-adm="adaptive_set"]:not([data-reset]):not([data-off])');
await page.waitForTimeout(1200);
const st = await page.evaluate(() => window.Net.admin('adaptive', {}).then((r) => r.adaptive));
R.check('lưu được trần công 9, mục tiêu 50', st.atk_cap === 9 && st.target === 50, JSON.stringify(st));
const bad = await page.evaluate(() => window.Net.admin('adaptive_set', { atk_cap: '0.5' }).catch((e) => e));
R.check('trần công dưới 1 bị từ chối', /không được nhỏ hơn 1/.test(bad.msg || ''), JSON.stringify(bad));
await page.evaluate(() => window.Net.admin('adaptive_set', { reset: true }));

// (2) thẻ Sòng bài riêng
await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('#adm-casino', { timeout: 8000 }).catch(() => null);
const c = await page.evaluate(() => {
  const card = document.getElementById('adm-casino'), tet = document.getElementById('adm-tet');
  return {
    card: !!card,
    casinoIn: !!(card && card.querySelector('#adm-casino-mode')),
    tableIn: !!(card && card.querySelector('#adm-tl-table-id')),
    tetHasCasino: !!(tet && (tet.querySelector('#adm-casino-mode') || tet.querySelector('#adm-bc-mode') || tet.querySelector('input[value="bots"]'))),
    tetHasVillage: !!(tet && tet.querySelector('input[value="village"]') && tet.querySelector('input[value="countdown"]') && tet.querySelector('[data-adm="tet_fireworks"]')),
    casinoTet: !!(card && card.querySelector('#adm-bc-mode') && card.querySelector('input[value="bots"]')),
    oldTableCard: !!document.getElementById('adm-tl-table'),
  };
});
R.check('thẻ Sòng bài có nút trong Menu và mặt bàn', c.card && c.casinoIn && c.tableIn, JSON.stringify(c));
R.check('thẻ Tết không còn mục Sòng bài; không còn thẻ mặt bàn riêng', !c.tetHasCasino && !c.oldTableCard, JSON.stringify(c));
R.check('thẻ 🧧 Tết: Làng trang trí, đếm ngược, bắn pháo hoa thử; thẻ Sòng bài: Bầu Cua, máy chơi nói câu Tết', c.tetHasVillage && c.casinoTet, JSON.stringify(c));
const was = await page.evaluate(() => !!(window.GAME_DATA.RULES.tet && window.GAME_DATA.RULES.tet.casino));
const r = await page.evaluate(() => { document.getElementById('adm-casino-mode').value = 'on'; return true; });
await page.click('[data-adm="casino_mode"]');
await page.waitForTimeout(800);
R.check('lưu sòng bài từ thẻ mới', r && (await page.evaluate(() => !!(window.GAME_DATA.RULES.tet && window.GAME_DATA.RULES.tet.casino))));
await page.evaluate(() => document.getElementById('adm-casino').scrollIntoView());
await shot(page, 'admin-casino.png');
await page.evaluate(() => document.getElementById('adm-adapt').scrollIntoView());
await shot(page, 'admin-adapt.png');
// trả lại trạng thái sòng bài như trước khi chạy
if (!was) await page.evaluate(() => window.Net.admin('casino_mode', { mode: 'off' }));
await R.done(browser);
