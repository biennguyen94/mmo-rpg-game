// Gộp bản đồ phụ (DECISIONS "Gộp bản đồ phụ: 2 bản mỗi nhóm"): Chọn bản đồ còn 20 bản phụ (mỗi nhóm "… 1", "… 2", không còn
// "… 3/4/5"), cấp nối liền; dịch chuyển tới bản 1 rồi đi qua cổng sang bản 2.
// Chạy: node e2e/sidemaps.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, travel, shot } from './lib.mjs';

const R = reporter('sidemaps');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_level', X.name, { level: 15 });
await admin('add_gold', X.name, { amount: 10000 });
await p.waitForFunction(() => window.__hl.player().level === 15 && window.__hl.player().gold >= 10000, null, { timeout: 8000 }).catch(() => null);

const sides = await p.evaluate(() => Object.entries(window.GAME_DATA.WORLD.maps).filter(([id]) => /^side_\d\d$/.test(id)).map(([, m]) => m.name));
R.check('20 bản đồ phụ, chỉ có "… 1" và "… 2"', sides.length === 20 && sides.every((n) => / [12]$/.test(n)), JSON.stringify(sides));

await p.keyboard.press('m');
await p.waitForSelector('.travel-row', { timeout: 5000 });
const rows = await p.$$eval('.travel-row .name', (els) => els.map((e) => e.textContent));
R.check('Chọn bản đồ: không còn bản đồ phụ số 3, 4, 5', rows.length > 0 && !rows.some((n) => /(Đồng Cỏ Xanh|Rừng Thưa|Gò Kiến Đỏ|Đầm Sương|Cao Nguyên Tuyết|Thung Lũng U Linh|Mộ Cổ Hoang|Lò Nguyên Tố|Đỉnh Khổng Lồ|Vực Quỷ) [345]$/.test(n)), JSON.stringify(rows));
// chia theo dải 5 cấp: tiêu đề "Cấp 11–15" (hợp cấp 15), nhãn loại bản đồ; vùng tự do rồi Tứ Cực ở cuối
const bands = await p.$$eval('.travel-band', (els) => els.map((e) => e.textContent));
R.check('Chọn bản đồ chia dải 5 cấp, dải hợp cấp làm nổi, vùng tự do ở cuối', bands.some((b) => /Cấp 11–15/.test(b) && /hợp cấp/.test(b)) && /Vùng tự do/.test(bands[bands.length - 2] || '') && /Tứ Cực/.test(bands[bands.length - 1] || ''), JSON.stringify(bands));
// DECISIONS "Bỏ nhãn chính / phụ / tự do": chỉ còn nhãn 👑 trùm, 👑 chúa tể, Chất Việt (+ ✦ đài canh của Tứ Cực)
const kinds = await p.$$eval('.map-kind', (els) => [...new Set(els.map((e) => e.textContent))].sort());
R.check('nhãn bản đồ chỉ còn 👑 trùm / 👑 chúa tể / Chất Việt / ✦ đài canh', JSON.stringify(kinds) === JSON.stringify(['Chất Việt', '✦ đài canh', '👑 chúa tể', '👑 trùm'].sort()), JSON.stringify(kinds));
await p.evaluate(() => { const b = [...document.querySelectorAll('.travel-band')].find((e) => /hợp cấp/.test(e.textContent)); if (b) b.scrollIntoView({ block: 'start' }); });
await shot(p, 'sidemaps-travel.png');

// dịch chuyển tới Gò Kiến Đỏ 1, đi qua cổng sang Gò Kiến Đỏ 2
await p.click('[data-act="travel"][data-to="side_11"]');
await p.waitForFunction(() => window.__hl.player().pos.map === 'side_11', null, { timeout: 8000 }).catch(() => null);
R.check('dịch chuyển tới Gò Kiến Đỏ 1', (await p.evaluate(() => window.__hl.player().pos.map)) === 'side_11');
await p.click('#tabs [data-tab="map"]').catch(() => null);
const ok = await travel(p, 'side_15');
R.check('đi qua cổng sang Gò Kiến Đỏ 2', ok);
const lv = await p.evaluate(() => { const sm = Object.fromEntries((window.GAME_DATA.SIDE_MONSTERS || []).map((m) => [m.id, m.level])); return window.__hl.world().monsters.map((m) => sm[m.kind]); });
await shot(p, 'sidemaps-map2.png');
R.check('Gò Kiến Đỏ 2 có quái cấp 13–15 (gọn trong dải 11–15)', lv.length > 0 && lv.every((l) => l >= 13 && l <= 15), JSON.stringify(lv));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
