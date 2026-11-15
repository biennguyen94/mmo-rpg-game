// Chúa tể ở phòng trùm vùng chính (DECISIONS "Bỏ bản đồ chuyển sinh"): người chuyển sinh 1 vào phòng trùm Rừng Mê, bước vào
// trùm thì vào trận với Chúa Tể Xích Viêm (gặp trùm vào trận luôn, V9).
// Chạy: node e2e/lordroom.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, send, shot, walkTo } from './lib.mjs';

const R = reporter('lordroom');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_rebirths', X.name, { n: 1 });
await admin('set_level', X.name, { level: 50 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 50 && (window.__hl.player().rebirths || 0) === 1, null, { timeout: 8000 }).catch(() => null);

let q = await send(p, { act: 'travel', to: 'forest_boss' });
if (q.pos.map !== 'forest_boss') { await send(p, { act: 'travel', to: 'forest_2' }); q = await player(p); }
R.check('tới phòng trùm Rừng Mê (hoặc bản đồ trước nó)', ['forest_boss', 'forest_2'].includes(q.pos.map), q.pos.map);
if (q.pos.map !== 'forest_boss') {
  const portal = await p.evaluate(() => window.GAME_DATA.WORLD.maps.forest_2.portals.find((x) => x.to === 'forest_boss'));
  await walkTo(p, portal.at[0], portal.at[1]);
  await p.waitForFunction(() => window.__hl.player().pos.map === 'forest_boss', null, { timeout: 10000 }).catch(() => null);
}
await p.click('#tabs [data-tab="map"]').catch(() => null);
const boss = await p.waitForFunction(() => (window.__hl.world().monsters || []).find((m) => m.boss), null, { timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('phòng trùm có trùm', !!boss);
if (boss) {
  await walkTo(p, boss.x, boss.y).catch(() => null);
  await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
  const m = ((await player(p)).battle || {}).monster || {};
  R.check('vào trận với Chúa Tể Xích Viêm (cấp 60)', m.name === 'Chúa Tể Xích Viêm' && m.level === 60, JSON.stringify([m.name, m.level]));
  await shot(p, 'lordroom-battle.png');
}
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
