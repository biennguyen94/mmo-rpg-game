// Võ Đường (DECISIONS "Võ Đường: sân tập đánh thử"): gặp Võ Sư ở Làng, chọn hình nhân (lớp, mốc CS, mức), đấu tới hết;
// bảng kết quả, vàng / bình / máu trở lại như trước; Đấu lại; bao cát không đánh lại; quản trị chạy vòng tròn.
// Chạy: node e2e/training.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, meetNpc, act, shot } from './lib.mjs';

const R = reporter('training');
const browser = await launch();
const adm = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'elf', viewport: { width: 412, height: 915 } });
const p = X.page;
await adm.admin('set_level', X.name, { level: 50 });
await adm.admin('add_stats', X.name, { agi: 300, vit: 200 });
await adm.admin('add_gold', X.name, { amount: 777 });
await p.waitForFunction(() => window.__hl.player().level === 50, null, { timeout: 8000 }).catch(() => null);
await p.click('#tabs [data-tab="map"]').catch(() => null);

const before = await player(p);
R.check('gặp Võ Sư ở Làng', await meetNpc(p, 'vo_su'));
await p.waitForSelector('#train-card', { timeout: 5000 }).catch(() => null);
R.check('bảng Võ Đường: đối thủ, mốc, mức', !!(await p.$('#train-card [data-act="train-foe"][data-v="dw"]')) && !!(await p.$('#train-card [data-act="train-k"][data-v="10"]')) && !!(await p.$('#train-card [data-act="train-mode"][data-v="max"]')));
await p.click('[data-act="train-foe"][data-v="dw"]');
await p.click('[data-act="train-k"][data-v="2"]');
await shot(p, 'training-card.png');
await act(p, 'train-start');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
const b0 = (await player(p)).battle;
R.check('vào trận với hình nhân Phù Thủy CS 2, đầy máu', b0 && /Hình Nhân Phù Thủy CS 2/.test(b0.monster.name) && (await player(p)).hp > before.hp - 1, JSON.stringify(b0 && b0.monster.name));
for (let i = 0; i < 80; i++) {
  const b = (await player(p)).battle;
  if (!b || b.over) break;
  await act(p, 'attack').catch(() => null);
}
await p.waitForSelector('[data-act="train-again"]', { timeout: 8000 }).catch(() => null);
const after = await player(p);
R.check('xong trận: bảng kết quả + Đấu lại', !!(await p.$('[data-act="train-again"]')) && /Sát thương gây/.test(await p.textContent('#view')));
R.check('trở lại như trước: vàng, bình, số lần chết', after.gold === before.gold, JSON.stringify([before.gold, after.gold]));
R.check('không mất bình, không chết', JSON.stringify(after.inv) === JSON.stringify(before.inv) && after.deaths === before.deaths, JSON.stringify([before.inv, after.inv, before.deaths, after.deaths]));
await shot(p, 'training-result.png');
await act(p, 'train-again');
await p.waitForFunction(() => { const b = window.__hl.player().battle; return b && !b.over; }, null, { timeout: 8000 }).catch(() => null);
R.check('Đấu lại: trận mới cùng đối thủ', /Hình Nhân Phù Thủy CS 2/.test(((await player(p)).battle || { monster: {} }).monster.name || ''));
await act(p, 'flee').catch(() => null);
await p.waitForSelector('[data-act="train-other"]', { timeout: 8000 }).catch(() => null);
await act(p, 'train-other');
await p.waitForSelector('#train-card', { timeout: 5000 }).catch(() => null);
R.check('Đổi đối thủ: về bảng Võ Sư', !!(await p.$('#train-card')));

// bao cát: không đánh lại
await p.click('[data-act="train-foe"][data-v="bag"]');
await act(p, 'train-start');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
const hp0 = (await player(p)).hp;
await act(p, 'attack'); await act(p, 'attack');
R.check('bao cát không đánh lại', (await player(p)).hp === hp0);
await act(p, 'flee').catch(() => null);
await p.waitForSelector('[data-act="train-again"]', { timeout: 8000 }).catch(() => null);
R.check('bao cát: kết quả có sát thương', /Sát thương gây/.test(await p.textContent('#view')));
await act(p, 'leave').catch(() => null);

// quản trị: vòng tròn
const rr = await adm.page.evaluate(() => window.Net.admin('training_rr', { k: 3, mode: 'typical', n: 2 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị: vòng tròn ra tỉ lệ 4 lớp', /Kiếm Sĩ \d+% · Phù Thủy \d+% · Tiên Nữ \d+% · Đấu Sĩ \d+%/.test(rr.msg || ''), rr.msg);
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
