// Võ Đường (DECISIONS "Võ Đường: phòng riêng, luật đồ sát"): Võ Sư ở Làng đưa vào phòng riêng; 4 hình nhân 4 lớp đứng
// như nhân vật mặc đồ, chạm vào để đồ sát (mốc CS, mức đầu tư); xong trận vàng / bình / chết trở lại như trước; Đấu lại;
// ⚡ Đánh nhanh: đồ sát ngay trên bản đồ, máu trên đầu hình nhân; Võ Sư trong phòng: bao cát; quản trị: mốc tối đa, vòng tròn.
// Chạy: node e2e/training.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, meetNpc, act, send, shot, walkTo } from './lib.mjs';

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

// quản trị: mốc tối đa 20
const cfg = await adm.page.evaluate(() => window.Net.admin('training_cfg', { max_k: 20 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị: đặt mốc CS tối đa 20', cfg.max_k === 20, cfg.msg);
await p.reload();
await p.waitForFunction(() => window.__hl && window.__hl.player() && window.RULES && RULES.training && RULES.training.maxK === 20, null, { timeout: 15000 }).catch(() => null);
await p.click('#tabs [data-tab="map"]').catch(() => null);

R.check('gặp Võ Sư ở Làng', await meetNpc(p, 'vo_su'));
await p.waitForSelector('[data-act="train-enter"]', { timeout: 5000 }).catch(() => null);
await act(p, 'train-enter');
await p.waitForFunction(() => window.__hl.player().pos.map === 'vo_duong', null, { timeout: 8000 }).catch(() => null);
R.check('vào phòng riêng Võ Đường', (await player(p)).pos.map === 'vo_duong');
const npcs = await p.evaluate(() => window.__hl.npcs());
R.check('4 hình nhân 4 lớp đứng trong phòng, có ngoại hình (đồ)', ['dk', 'dw', 'elf', 'mg'].every((c) => npcs.some((n) => n.role === 'training_dummy' && n.cls === c && n.look && n.look.armor)));
await p.waitForTimeout(800);
await shot(p, 'training-room.png');

const before = await player(p);
R.check('chạm hình nhân Phù Thủy', await meetNpc(p, 'hn_dw'));
await p.waitForSelector('#train-card [data-act="train-start"]', { timeout: 5000 }).catch(() => null);
R.check('bảng hình nhân: mốc tới CS 20, mức, đánh lại', !!(await p.$('#train-card [data-act="train-k"][data-v="20"]')) && !!(await p.$('#train-card [data-act="train-mode"][data-v="max"]')) && !!(await p.$('#train-card [data-act="train-back"]')));
await p.click('[data-act="train-kd"][data-v="5"]');
await p.click('[data-act="train-kd"][data-v="-1"]');
R.check('nút ±: CS 4', /CS 4/.test(await p.textContent('#train-k-now')));
await shot(p, 'training-card.png');
await act(p, 'train-start');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
const b0 = (await player(p)).battle;
R.check('đồ sát hình nhân Phù Thủy CS 4, luật đồ sát', b0 && /Hình Nhân Phù Thủy CS 4/.test(b0.monster.name) && b0.monster.arena === false, JSON.stringify(b0 && [b0.monster.name, b0.monster.arena]));
for (let i = 0; i < 80; i++) {
  const b = (await player(p)).battle;
  if (!b || b.over) break;
  await act(p, 'attack').catch(() => null);
}
await p.waitForSelector('[data-act="train-again"]', { timeout: 8000 }).catch(() => null);
const after = await player(p);
R.check('xong trận: bảng kết quả + Đấu lại', !!(await p.$('[data-act="train-again"]')) && /Sát thương gây/.test(await p.textContent('#view')));
R.check('trở lại như trước: vàng, bình, số lần chết', after.gold === before.gold && JSON.stringify(after.inv) === JSON.stringify(before.inv) && after.deaths === before.deaths, JSON.stringify([before.gold, after.gold, before.deaths, after.deaths]));
await shot(p, 'training-result.png');
await act(p, 'train-again');
await p.waitForFunction(() => { const b = window.__hl.player().battle; return b && !b.over; }, null, { timeout: 8000 }).catch(() => null);
R.check('Đấu lại: trận mới cùng đối thủ, cùng mốc', /Hình Nhân Phù Thủy CS 4/.test(((await player(p)).battle || { monster: {} }).monster.name || ''));
await act(p, 'flee').catch(() => null);
await p.waitForSelector('[data-act="train-other"]', { timeout: 8000 }).catch(() => null);
await act(p, 'train-other');
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
R.check('Đổi đối thủ: về phòng', (await player(p)).pos.map === 'vo_duong' && !(await player(p)).battle);

// ⚡ Đánh nhanh: đồ sát ngay trên bản đồ (không màn trận), máu trên đầu hình nhân, trận xong tự rời
await send(p, { act: 'quick', on: true }).catch(() => null);
R.check('chạm hình nhân Đấu Sĩ', await meetNpc(p, 'hn_mg'));
await p.waitForSelector('#train-card [data-act="train-start"]', { timeout: 5000 }).catch(() => null);
R.check('bật ⚡: nút "Đồ sát nhanh"', /Đồ sát nhanh/.test(await p.textContent('#train-card [data-act="train-start"]')));
await act(p, 'train-start');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
await p.waitForTimeout(1500);
R.check('⚡: đánh trên bản đồ (canvas còn, không màn trận)', !!(await p.$('#map-canvas')) && !(await p.$('.actions [data-act="attack"]')));
await shot(p, 'training-quick.png');
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 90000 }).catch(() => null);
const q = await player(p);
R.check('⚡: trận xong tự rời, vẫn ở phòng, vàng như cũ', !q.battle && q.pos.map === 'vo_duong' && q.gold === before.gold, JSON.stringify([!!q.battle, q.pos.map, q.gold]));
await send(p, { act: 'quick', on: false }).catch(() => null);

// Võ Sư trong phòng: bao cát không đánh lại
R.check('Võ Sư trong phòng', await meetNpc(p, 'vo_su_dg'));
await p.waitForSelector('#train-card [data-act="train-foe"][data-v="bag"]', { timeout: 5000 }).catch(() => null);
await p.click('[data-act="train-foe"][data-v="bag"]');
await act(p, '[data-act="train-start"][data-foe="bag"]');
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);
const hp0 = (await player(p)).hp;
await act(p, 'attack'); await act(p, 'attack');
R.check('bao cát không đánh lại', (await player(p)).hp === hp0);
await act(p, 'flee').catch(() => null);
await p.waitForSelector('[data-act="train-again"]', { timeout: 8000 }).catch(() => null);
await act(p, 'leave').catch(() => null);

// ra Làng bằng cổng
await walkTo(p, 7, 10).catch(() => null);
await p.waitForFunction(() => window.__hl.player().pos.map === 'village', null, { timeout: 8000 }).catch(() => null);
R.check('cổng phía nam: về Làng', (await player(p)).pos.map === 'village');

// quản trị: vòng tròn (luật đồ sát)
const rr = await adm.page.evaluate(() => window.Net.admin('training_rr', { k: 3, mode: 'typical', n: 2 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị: vòng tròn ra tỉ lệ 4 lớp', /Kiếm Sĩ \d+% · Phù Thủy \d+% · Tiên Nữ \d+% · Đấu Sĩ \d+%/.test(rr.msg || ''), rr.msg);
await adm.page.evaluate(() => window.Net.admin('training_cfg', { max_k: 10 }).catch(() => null));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
