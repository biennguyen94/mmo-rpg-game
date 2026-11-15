// Chúa tể ở trùm vùng chính (DECISIONS "Bỏ bản đồ chuyển sinh", "Bỏ phòng trùm"): người chuyển sinh 1 tới Rừng Mê 2, bước
// vào trùm (đứng cuối bản đồ) thì vào trận với Chúa Tể Xích Viêm (gặp trùm vào trận luôn, V9).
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

let q = await send(p, { act: 'travel', to: 'forest_2' });
R.check('tới Rừng Mê 2 (trùm vùng đứng cuối bản đồ, không còn phòng trùm)', q.pos.map === 'forest_2', q.pos.map);
await p.click('#tabs [data-tab="map"]').catch(() => null);
const boss = await p.waitForFunction(() => (window.__hl.world().monsters || []).find((m) => m.boss), null, { timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('Rừng Mê 2 có trùm', !!boss);
if (boss) {
  await walkTo(p, boss.x, boss.y).catch(() => null);
  await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
  const m = ((await player(p)).battle || {}).monster || {};
  R.check('vào trận với Chúa Tể Xích Viêm (cấp 60)', m.name === 'Chúa Tể Xích Viêm' && m.level === 60, JSON.stringify([m.name, m.level]));
  await shot(p, 'lordroom-battle.png');
}
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
