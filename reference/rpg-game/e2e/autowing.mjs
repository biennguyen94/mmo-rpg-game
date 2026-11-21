// Tự đánh mang cánh (DECISIONS "Tầm đánh theo cánh"): quái trong tầm cánh thì đánh từ xa, không chạy tới sát quái.
// Nhân vật cấp 50, mặc cánh cấp 1 (tầm 3 ô), bật 🤖 Tự đánh ở Đồng Cỏ Xanh 1: trận đầu tiên mở khi quái còn cách > 1 ô.
// Chạy: node e2e/autowing.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, send, shot } from './lib.mjs';

const R = reporter('autowing');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await admin('set_level', X.name, { level: 50 });
await admin('add_stats', X.name, { str: 600, vit: 300 });
await admin('give_gear', X.name, { base: 'wing_dk_1' });
await admin('add_gold', X.name, { amount: 200000 });
await p.waitForFunction(() => window.__hl.player().level === 50 && (window.__hl.player().gear || []).some((g) => g.base === 'wing_dk_1'), null, { timeout: 8000 }).catch(() => null);
const wing = await p.evaluate(() => window.__hl.player().gear.find((g) => g.base === 'wing_dk_1'));
if (wing) await send(p, { act: 'equip', id: wing.uid });
for (let i = 0; i < 10; i++) await send(p, { act: 'buy', id: 'potion_m' }).catch(() => null);
const reach = await p.evaluate(() => window.__hl.player().view.reach);
R.check('mặc cánh cấp 1: tầm 3 ô', reach === 3, String(reach));

await send(p, { act: 'travel', to: 'side_01' }).catch(() => null);
await p.waitForFunction(() => window.__hl.player().pos.map === 'side_01', null, { timeout: 8000 }).catch(() => null);
await p.click('#tabs [data-tab="map"]').catch(() => null);
// ghi khoảng cách tới quái lúc mỗi trận mở (server tự đánh)
await p.evaluate(() => {
  window.__fights = [];
  let was = false;
  setInterval(() => {
    const P = window.__hl.player(), b = P.battle;
    if (b && !was && b.encounter) {
      const m = (window.__hl.world().monsters || []).find((q) => q.id === b.encounter.mid);
      if (m) window.__fights.push(Math.max(Math.abs(m.x - P.pos.x), Math.abs(m.y - P.pos.y)));
    }
    was = !!b;
  }, 30);
});
await admin('heal', X.name);
await p.waitForTimeout(500);
await send(p, { act: 'auto', on: true, target: 'all' });
await p.waitForFunction(() => (window.__fights || []).length >= 3, null, { timeout: 30000 }).catch(() => null);
await send(p, { act: 'auto', on: false }).catch(() => null);
const d = await p.evaluate(() => window.__fights);
await shot(p, 'autowing.png');
R.check('Tự đánh mở trận từ xa (có trận cách > 1 ô)', d.length > 0 && d.some((x) => x > 1), JSON.stringify(d));
R.check('không trận nào ngoài tầm cánh', d.every((x) => x <= reach), JSON.stringify(d));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
