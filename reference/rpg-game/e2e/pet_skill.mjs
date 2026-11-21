// Kỹ năng thú (DECISIONS "Kỹ năng thú: Hắc Long Hỏa Chưởng"): dắt Hắc Long Chân Thân thì có kỹ năng (nút trong trận, bộ kỹ
// năng), dùng mọi lượt, hiệu ứng 3 rồng lửa; bỏ dắt thì mất; quản trị chỉnh hệ số.
// Chạy: node e2e/pet_skill.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, meetNpc, act, send, shot } from './lib.mjs';

const R = reporter('pet_skill');
const browser = await launch();
const adm = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dw', viewport: { width: 412, height: 915 } });
const p = X.page;
const ID = 'p_hac_long_hoa_chuong';
await adm.admin('set_level', X.name, { level: 50 });
await adm.admin('give_pet', X.name, { id: 'hac_long_chan', level: 'max' });
await p.waitForFunction(() => (window.__hl.player().view.skillSet || []).includes('p_hac_long_hoa_chuong'), null, { timeout: 10000 }).catch(() => null);
R.check('dắt Hắc Long Chân Thân: kỹ năng vào bộ kỹ năng', (await player(p)).view.skillSet.includes(ID));

await p.evaluate(() => window.__hl.menu('skills'));
await p.waitForTimeout(400);
R.check('tab Kỹ năng: có mục Kỹ năng thú, đang dùng được', /Kỹ năng thú[\s\S]*Hắc Long Hỏa Chưởng/.test(await p.textContent('#view')) && /không hồi chiêu/.test(await p.textContent('#view')));
await p.click('#tabs [data-tab="map"]').catch(() => null);
const set = await adm.page.evaluate(() => window.Net.admin('pet_skill_set', { mult: 2.5 }).catch((e) => ({ msg: 'ERR ' + e.msg })));
R.check('quản trị: đặt hệ số ×2.5', set.mult === 2.5, set.msg);

// đánh bao cát ở Võ Đường (không đánh lại) để xem rồng
await p.click('#tabs [data-tab="map"]').catch(() => null);
await meetNpc(p, 'vo_su');
await act(p, 'train-enter');
await p.waitForFunction(() => window.__hl.player().pos.map === 'vo_duong', null, { timeout: 8000 }).catch(() => null);
await send(p, { act: 'move', dir: 'up' }).catch(() => null);
await p.evaluate(() => window.__hl.walkTo(11, 3));
await send(p, { act: 'train_start', foe: 'bag', k: 0 });
await p.waitForSelector(`[data-act="skill"][data-skill="${ID}"]`, { timeout: 8000 }).catch(() => null);
R.check('trong trận: có nút kỹ năng', !!(await p.$(`[data-act="skill"][data-skill="${ID}"]`)));
let hits = 0;
for (let i = 0; i < 3; i++) {
  await p.click(`[data-act="skill"][data-skill="${ID}"]`);
  if (i === 1) { await p.waitForTimeout(330); await shot(p, 'pet-skill-dragons.png'); }
  await p.waitForTimeout(1200);
}
const log = (await player(p)).battle.log.filter((l) => l.act === 'Hắc Long Hỏa Chưởng');
hits = log.filter((l) => l.hits === 3).length;
R.check('dùng 3 lượt liền (không hồi chiêu), mỗi lần 3 đòn', hits === 3, JSON.stringify(log.map((l) => l.hits)));
// ảnh hiệu ứng: 3 khung (rồng đang bay, sắp trúng, nổ)
await p.waitForTimeout(1500);
await p.evaluate(() => window.BattleFx.run([{ type: 'skill', element: 'fire', dragon: true }]));
for (const [ms, f] of [[260, 'pet-skill-1.png'], [200, 'pet-skill-2.png'], [420, 'pet-skill-3.png']]) { await p.waitForTimeout(ms); await shot(p, f); }
await act(p, 'flee').catch(() => null);
await act(p, 'leave').catch(() => null);

// bỏ dắt: mất khỏi bộ kỹ năng
await send(p, { act: 'pet_choose', id: null });
await p.waitForFunction(() => !(window.__hl.player().view.skillSet || []).includes('p_hac_long_hoa_chuong'), null, { timeout: 8000 }).catch(() => null);
const v = (await player(p)).view;
R.check('bỏ dắt: mất khỏi bộ kỹ năng và danh sách', !v.skillSet.includes(ID) && !v.skillsOpen.includes(ID));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
