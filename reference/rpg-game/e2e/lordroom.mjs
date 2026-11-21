// Chúa tể ở vùng tự do (DECISIONS "Chúa tể ở vùng tự do"): người chuyển sinh 1 tới Hoang Mạc Xích Viêm, bước vào chúa tể
// thì vào trận với Chúa Tể Xích Viêm; người chưa chuyển sinh bị từ chối; Rừng Mê 2 chỉ còn trùm vùng.
// Chạy: node e2e/lordroom.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, send, act, shot, walkTo } from './lib.mjs';

const R = reporter('lordroom');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_rebirths', X.name, { n: 1 });
await admin('set_level', X.name, { level: 50 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 50 && (window.__hl.player().rebirths || 0) === 1, null, { timeout: 8000 }).catch(() => null);

let q = await send(p, { act: 'travel', to: 'realm_01' });
R.check('tới Hoang Mạc Xích Viêm (vùng tự do 1)', q.pos.map === 'realm_01', q.pos.map);
await p.click('#tabs [data-tab="map"]').catch(() => null);
const boss = await p.waitForFunction(() => (window.__hl.world().monsters || []).find((m) => m.boss), null, { timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('Hoang Mạc Xích Viêm có chúa tể', !!boss, JSON.stringify(boss));
await shot(p, 'lordroom-map.png');
if (boss) {
  await walkTo(p, boss.x, boss.y).catch(() => null);
  await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
  const m = ((await player(p)).battle || {}).monster || {};
  R.check('vào trận với Chúa Tể Xích Viêm (cấp 60)', m.name === 'Chúa Tể Xích Viêm' && m.level === 60, JSON.stringify([m.name, m.level]));
  await shot(p, 'lordroom-battle.png');
}
// Rừng Mê 2: người chuyển sinh gặp trùm vùng
for (let k = 0; k < 10; k++) { const b = (await player(p)).battle; if (!b || b.over) break; await act(p, 'flee').catch(() => null); }
if ((await player(p)).battle) await act(p, 'leave').catch(() => null);
q = await send(p, { act: 'travel', to: 'forest_2' });
const zb = await p.waitForFunction(() => window.__hl.player().pos.map === 'forest_2' && (window.__hl.world().monsters || []).find((m) => m.boss), null, { timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('Rừng Mê 2 chỉ có trùm vùng', !!zb && !/Chúa Tể/.test(zb.name || ''), JSON.stringify(zb && zb.name));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
