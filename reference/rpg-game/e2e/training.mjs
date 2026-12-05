// Võ Đường (DECISIONS "Võ Đường: phòng riêng, luật đồ sát"): Võ Sư ở Làng đưa vào phòng riêng; Võ Sư trong phòng cài từng
// hình nhân (mốc CS, mức, đánh lại) và bao cát; chạm hình nhân là đánh luôn: tắt ⚡ thì lại sát bên rồi vào màn trận (hình
// nhân vẽ như nhân vật, không phải hình quái), bật ⚡ thì đánh từ tầm cánh ngay trên bản đồ; xong trận mọi thứ trở lại như
// trước; bao cát có hình, không đánh lại; quản trị: mốc tối đa, vòng tròn.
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

// quản trị: mốc tối đa 20
const cfg = await adm.page.evaluate(() => window.Net.admin('training_cfg', { max_k: 20 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị: đặt mốc CS tối đa 20', cfg.max_k === 20, cfg.msg);
await p.reload();
await p.waitForFunction(() => window.__hl && window.__hl.player() && window.RULES && RULES.training && RULES.training.maxK === 20, null, { timeout: 15000 }).catch(() => null);
await p.click('#tabs [data-tab="map"]').catch(() => null);

const npcAt = async (id) => (await p.evaluate(() => window.__hl.npcs())).find((n) => n.id === id);
// chạm vào ô (x, y) trên bản đồ như người chơi
async function tap(x, y) {
  await p.waitForFunction(() => !window.__hl.ui().busy, null, { timeout: 5000 }).catch(() => null);
  const s = await p.evaluate(([x, y]) => window.MapView.screenOf(x, y), [x, y]);
  const box = await (await p.$('#map-canvas')).boundingBox();
  if (!(s.x > box.x && s.x < box.x + box.width && s.y > box.y && s.y < box.y + box.height)) throw new Error(`ô ${x},${y} ngoài màn hình`);
  await p.mouse.click(s.x, s.y);
}

R.check('gặp Võ Sư ở Làng', await meetNpc(p, 'vo_su'));
await p.waitForSelector('[data-act="train-enter"]', { timeout: 5000 }).catch(() => null);
await act(p, 'train-enter');
await p.waitForFunction(() => window.__hl.player().pos.map === 'vo_duong', null, { timeout: 8000 }).catch(() => null);
R.check('vào phòng riêng Võ Đường', (await player(p)).pos.map === 'vo_duong');
const npcs = await p.evaluate(() => window.__hl.npcs());
R.check('4 hình nhân có ngoại hình (đồ) + bao cát', ['dk', 'dw', 'elf', 'mg'].every((c) => npcs.some((n) => n.role === 'training_dummy' && n.cls === c && n.look && n.look.armor)) && npcs.some((n) => n.cls === 'bag' && n.sprite === 'bao_cat'));
const bagImg = await p.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.width); i.onerror = () => ok(0); i.src = '/assets/npcs/bao_cat.png'; }));
R.check('bao cát có hình', bagImg > 0);

// cài ở Võ Sư trong phòng: Phù Thủy CS 4 Chăm
R.check('Võ Sư trong phòng', await meetNpc(p, 'vo_su_dg'));
await p.waitForSelector('#train-card [data-train-row="dw"]', { timeout: 5000 }).catch(() => null);
R.check('bảng cài 4 hình nhân + bao cát, mốc tới CS 20', (await p.$$('#train-card .train-row')).length === 5 && !!(await p.$('[data-train-cls="dk"][data-train-key="k"] option[value="20"]')));
await p.selectOption('[data-train-cls="dw"][data-train-key="k"]', '4');
await p.selectOption('[data-train-cls="dw"][data-train-key="mode"]', 'strong');
await p.waitForTimeout(4000);
await shot(p, 'training-card.png');
await p.evaluate(() => window.__hl.closeNpc());

// ⚡ tắt: chạm Phù Thủy → lại sát bên, vào màn trận
const before = await player(p);
const dw = await npcAt('hn_dw');
await tap(dw.at[0], dw.at[1]);
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 15000 }).catch(() => null);
const b0 = (await player(p)).battle;
R.check('chạm Phù Thủy: đánh ngay, theo cài đặt (CS 4, chăm), luật đồ sát', b0 && /Hình Nhân Phù Thủy CS 4 \(chăm\)/.test(b0.monster.name) && b0.monster.training === true, JSON.stringify(b0 && [b0.monster.name, b0.monster.training]));
await p.waitForSelector('.stage img.sprite:not([data-doll])', { timeout: 8000 }).catch(() => null);
const stage = await p.evaluate(() => ({ eyebrow: (document.querySelector('.stage .eyebrow') || {}).textContent || '', src: (document.querySelector('.stage img.sprite') || {}).src || '' }));
R.check('màn trận: hình nhân vật (không phải hình quái), tiêu đề Võ Đường', /Võ Đường/.test(stage.eyebrow) && !/monsters\//.test(stage.src), JSON.stringify(stage).slice(0, 160));
await shot(p, 'training-battle.png');
for (let i = 0; i < 80; i++) {
  const b = (await player(p)).battle;
  if (!b || b.over) break;
  await act(p, 'attack').catch(() => null);
}
await p.waitForSelector('[data-act="train-again"]', { timeout: 8000 }).catch(() => null);
const after = await player(p);
R.check('xong trận: bảng kết quả + Đấu lại', !!(await p.$('[data-act="train-again"]')) && /Sát thương gây/.test(await p.textContent('#view')));
R.check('trở lại như trước: vàng, bình, số lần chết', after.gold === before.gold && JSON.stringify(after.inv) === JSON.stringify(before.inv) && after.deaths === before.deaths, JSON.stringify([before.gold, after.gold, before.deaths, after.deaths]));
await act(p, 'train-other');
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);

// bao cát: chạm là đánh, có hình ở màn trận, không đánh lại
const bag = await npcAt('bao_cat');
await tap(bag.at[0], bag.at[1]);
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 15000 }).catch(() => null);
const hp0 = (await player(p)).hp;
const bagSrc = await p.evaluate(() => (document.querySelector('.stage img.sprite') || {}).src || '');
R.check('bao cát: vào trận, hình bao cát', /training_bag/.test(bagSrc), bagSrc);
await act(p, 'attack'); await act(p, 'attack');
R.check('bao cát không đánh lại', (await player(p)).hp === hp0);
await act(p, 'flee').catch(() => null);
await p.waitForSelector('[data-act="train-other"]', { timeout: 8000 }).catch(() => null);
await act(p, 'train-other');
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 8000 }).catch(() => null);

// ⚡ bật + cánh (tầm 3): chạm Đấu Sĩ từ xa → đi vào tầm cánh rồi đánh ngay trên bản đồ
await adm.admin('give_gear', X.name, { base: 'wing_elf_1', equip: true });
await p.waitForFunction(() => (window.__hl.player().view || {}).reach >= 3, null, { timeout: 8000 }).catch(() => null);
await send(p, { act: 'quick', on: true }).catch(() => null);
await walkTo(p, 8, 8);
const mg = await npcAt('hn_mg');
await tap(mg.at[0], mg.at[1]);
await p.waitForFunction(() => !!window.__hl.player().battle, null, { timeout: 15000 }).catch(() => null);
const me = await player(p), reach = (me.view || {}).reach || 1;
const dist = Math.max(Math.abs(mg.at[0] - me.pos.x), Math.abs(mg.at[1] - me.pos.y));
R.check('⚡: đánh từ tầm cánh (không cần sát bên)', !!me.battle && dist <= reach && dist > 1, JSON.stringify({ dist, reach, battle: !!me.battle }));
await p.waitForTimeout(1500);
R.check('⚡: đánh trên bản đồ (canvas còn, không màn trận)', !!(await p.$('#map-canvas')) && !(await p.$('.actions [data-act="attack"]')));
await shot(p, 'training-quick.png');
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 90000 }).catch(() => null);
const q = await player(p);
R.check('⚡: trận xong tự rời, vẫn ở phòng, vàng như cũ', !q.battle && q.pos.map === 'vo_duong' && q.gold === before.gold, JSON.stringify([!!q.battle, q.pos.map, q.gold]));
await send(p, { act: 'quick', on: false }).catch(() => null);

// ra Làng bằng cổng
await walkTo(p, 7, 10).catch(() => null);
await p.waitForFunction(() => window.__hl.player().pos.map === 'village', null, { timeout: 8000 }).catch(() => null);
R.check('cổng phía nam: về Làng', (await player(p)).pos.map === 'village');

// quản trị: vòng tròn (luật đồ sát)
const rr = await adm.page.evaluate(() => window.Net.admin('training_rr', { k: 3, mode: 'typical', n: 2 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
// vòng tròn nay chạy nền rồi báo kết quả (kết quả 4 lớp kiểm ở e2e/training_rr.mjs)
R.check('quản trị: vòng tròn nhận lệnh (chạy nền)', /đang chạy|Kiếm Sĩ \d+% · Phù Thủy \d+% · Tiên Nữ \d+% · Đấu Sĩ \d+%/.test(rr.msg || ''), rr.msg);
await adm.page.evaluate(() => window.Net.admin('training_cfg', { max_k: 10 }).catch(() => null));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
