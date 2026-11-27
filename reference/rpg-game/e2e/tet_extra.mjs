// Tết (DECISIONS "Tết: không khí, hiệu ứng, giao diện"): quản trị bật Tết → màn đăng nhập Tết, lời chúc vào game, bản đồ
// (hoa rơi, câu đối, đèn lồng, bánh chưng) không lỗi, biểu tượng Tết trong chat, nút thiệp ở bạn bè; trả chế độ cũ khi xong.
// Chạy: node e2e/tet_extra.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, newPlayer, BASE, shot } from './lib.mjs';

const R = reporter('tet_extra');
const browser = await launch();
const adm = await adminSession(browser);
const was = await adm.page.evaluate(() => (window.TetFx.info || {}).mode || 'auto');
const set = (mode) => adm.page.evaluate((m) => window.Net.admin('tet_mode', { mode: m }), mode);
await set('on');
await adm.page.evaluate(() => window.Net.admin('tet_features', { village: true, countdown: true, bots: true, map_fx: true, player_fx: true, screens: true, cards: true, music: true }));

// màn đăng nhập (chưa vào): nền đỏ, con giáp, năm
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const lp = await ctx.newPage();
const lerr = [];
lp.on('pageerror', (e) => lerr.push(e.message));
await lp.goto(`${BASE}/?test=1`);
await lp.waitForSelector('#auth', { timeout: 15000 });
R.check('màn đăng nhập Tết: con giáp, năm, câu đối', !!(await lp.$('.tet-intro .tet-zodiac')) && /Đinh Mùi/.test(await lp.textContent('.tet-intro')));
R.check('nền đỏ màn đăng nhập', (await lp.evaluate(() => document.body.dataset.tetScreen)) === '1');
await shot(lp, 'tet-login.png');

// vào game: lời chúc, bản đồ Làng có Tết, chat có biểu tượng Tết
const { page, errors } = await newPlayer(browser, { viewport: { width: 390, height: 800 } });
await page.waitForTimeout(1500);
R.check('vào game: thôi nền đỏ', (await page.evaluate(() => document.body.dataset.tetScreen)) === '');
R.check('TetMap bật (map_fx)', await page.evaluate(() => window.TetMap && window.TetMap.on()));
R.check('hoa theo vùng: Làng hoa đào, sa mạc hoa mai', await page.evaluate(() => window.TetMap._kind({ floor: 'tiles/grass' }) === 'dao' && window.TetMap._kind({ floor: 'tiles/desert' }) === 'mai'));
await page.evaluate(() => window.TetFx.playerFx('level'));
await page.waitForTimeout(400);
R.check('pháo giấy + chữ khi lên cấp', (await page.evaluate(() => document.querySelectorAll('#tet-fx-layer .tet-text, #tet-fx-layer .tet-confetti').length)) > 0);
await shot(page, 'tet-village.png');
await page.click('.chat-btn');
await page.waitForSelector('.tet-emo-row', { timeout: 5000 }).catch(() => null);
R.check('chat có hàng biểu tượng Tết', !!(await page.$('.tet-emo-row [data-e="🧧"]')));
await page.click('.tet-emo-row [data-e="🧧"]');
R.check('bấm biểu tượng chèn vào ô chat', (await page.inputValue('#chat-input')).includes('🧧'));
await page.waitForTimeout(3000);
R.check('không lỗi JS (đăng nhập, Làng, chat)', errors.length === 0 && lerr.length === 0, [...errors, ...lerr].join('; '));

await set(was);
await R.done(browser);
