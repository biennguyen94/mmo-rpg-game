// Quản trị mở múa lân ngay (DECISIONS "Tết: quản trị mở múa lân ngay"): nút 🦁 trong thẻ Tết, người chơi ở Làng thấy
// đoàn lân ngay (không chờ lịch mỗi 2 giờ), người vào game giữa buổi cũng thấy.
// Chạy: node e2e/tet_lion.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, shot, reloadGame } from './lib.mjs';

const R = reporter('tet_lion');
const browser = await launch();
const adm = await adminSession(browser);
const mode = (await adm.page.evaluate(() => window.GAME_DATA.RULES.tet && window.GAME_DATA.RULES.tet.mode)) || 'auto';
await adm.page.evaluate(() => window.Net.admin('tet_mode', { mode: 'on' }).catch(() => null));
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 1280, height: 900 } });
await A.page.waitForFunction(() => window.TetFx && window.TetFx.feature('map_fx'), null, { timeout: 8000 }).catch(() => null);
const sched = await A.page.evaluate(() => window.TetMap._lionPhase() != null);

// nút trong thẻ Tết
await adm.page.click('#tabs [data-tab="menu"]').catch(() => null);
const r = await adm.page.evaluate(() => window.Net.admin('tet_lion', {}).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị mở múa lân: báo đã mở 4 phút', /múa lân/.test(r.msg || '') && r.ms === 240000, r.msg);
await A.page.waitForFunction(() => window.TetMap.lionActive(), null, { timeout: 6000 }).catch(() => null);
const k1 = await A.page.evaluate(() => window.TetMap._lionPhase());
R.check('người chơi ở Làng thấy múa lân ngay', k1 != null && (sched || k1 < 0.05), `phase ${k1}`);
await A.page.waitForTimeout(1500);
await shot(A.page, 'tet-lion-now.png');

// vào lại game giữa buổi: vẫn thấy (lion_left trong cài đặt Tết)
await reloadGame(A.page);
await A.page.waitForFunction(() => window.TetMap && window.TetMap.lionActive(), null, { timeout: 8000 }).catch(() => null);
R.check('tải lại trang giữa buổi: vẫn đang múa lân', await A.page.evaluate(() => window.TetMap.lionActive()));

await adm.page.evaluate((m) => window.Net.admin('tet_mode', { mode: m }).catch(() => null), mode);
R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
