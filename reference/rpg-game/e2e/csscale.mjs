// Quái co giãn theo chuyển sinh người đánh (DECISIONS "Quái co giãn theo chuyển sinh người đánh"): người thường (A) và
// người chuyển sinh 5 (B) cùng cấp, cùng bản đồ: B thấy "✦ CS 5" ở đầu bản đồ, đánh cùng loài quái thì quái của B nhiều
// máu hơn, màn trận ghi ✦ CS; A không thấy ✦.
// Chạy: node e2e/csscale.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, travel, player, shot } from './lib.mjs';

const R = reporter('csscale');
const browser = await launch();
const { admin } = await adminSession(browser);
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const B = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
for (const X of [A, B]) {
  await admin('set_level', X.name, { level: 20 });
  await admin('give_item', X.name, { id: 'potion_m', count: 20 });
}
await admin('set_rebirths', B.name, { n: 5 });
await admin('set_level', B.name, { level: 20 });
for (const X of [A, B]) await X.page.waitForFunction(() => window.__hl.player().level === 20, null, { timeout: 8000 }).catch(() => null);
await B.page.waitForFunction(() => (window.__hl.player().rebirths || 0) === 5, null, { timeout: 8000 }).catch(() => null);

const fightOne = async (X) => {
  await travel(X.page, 'forest_1');
  await X.page.click('#tabs [data-tab="map"]').catch(() => null);
  for (let i = 0; i < 6; i++) {
    const w = await X.page.evaluate(() => window.__hl.world());
    const me = (await player(X.page)).pos;
    const mons = (w.monsters || []).filter((m) => !m.busy && !m.boss).sort((a, b) => Math.abs(a.x - me.x) + Math.abs(a.y - me.y) - (Math.abs(b.x - me.x) + Math.abs(b.y - me.y)));
    if (!mons.length) { await X.page.waitForTimeout(800); continue; }
    await X.page.evaluate(([x, y]) => window.__hl.walkTo(x, y), [mons[0].x, mons[0].y]).catch(() => null);
    const ok = await X.page.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 6000 }).then(() => true).catch(() => false);
    if (ok) return (await player(X.page)).battle.monster;
  }
  return null;
};

const top = async (X) => X.page.evaluate(() => (document.querySelector('.map-top') || {}).textContent || '');
await travel(A.page, 'forest_1');
await travel(B.page, 'forest_1');
await A.page.click('#tabs [data-tab="map"]').catch(() => null);
await B.page.click('#tabs [data-tab="map"]').catch(() => null);
await B.page.waitForTimeout(600);
R.check('B (CS 5) thấy "✦ CS 5" ở đầu bản đồ', /✦ CS 5/.test(await top(B)), await top(B));
R.check('A (chưa chuyển sinh) không thấy ✦', !/✦/.test(await top(A)), await top(A));
await shot(B.page, 'csscale-map.png');

const ma = await fightOne(A), mb = await fightOne(B);
R.check('A, B đều vào trận', !!ma && !!mb);
if (ma && mb) {
  // cùng cấp hiện; quái của B máu / công cao hơn (tính theo cấp quái để so được hai loài khác nhau)
  const per = (m) => m.maxHp / (170 + 26 * m.level + 0.6 * m.level * m.level);
  R.check('quái của B (CS 5) mạnh hơn rõ rệt so với cùng cấp của A (máu theo cấp ≥ 1,5 lần; loài như dơi có máu gốc ×0,8)', per(mb) > per(ma) * 1.5, JSON.stringify({ a: [ma.level, ma.maxHp], b: [mb.level, mb.maxHp] }));
  R.check('quái của B ghi mức chuyển sinh, của A không', mb.cs_level === 5 && !ma.cs_level, JSON.stringify({ a: ma.cs_level, b: mb.cs_level }));
  await B.page.waitForTimeout(400);
  await shot(B.page, 'csscale-battle.png');
}
R.check('không lỗi JS', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
await R.done(browser);
