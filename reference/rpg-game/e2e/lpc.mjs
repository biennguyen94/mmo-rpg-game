// Hình nhân vật LPC (DECISIONS "Hình nhân vật LPC"): ghép lớp theo đồ đang mặc, vẽ 75% (48px) trên bản đồ, quay theo
// hướng đi, ra đòn đúng kiểu vũ khí; NPC người cũng là hình LPC; hai công tắc Cài đặt (mặc theo đồ, chuyển động);
// một lớp ảnh tải hỏng (mạng chập chờn) được tải lại, hỏng hẳn thì bỏ lớp đó, vẫn vẽ các lớp còn lại.
// Chạy: node e2e/lpc.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, player, travel, shot, meetNpc, leaveNpc } from './lib.mjs';

const R = reporter('lpc');
const browser = await launch();
const { admin } = await adminSession(browser);
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const p = X.page;

// mũ Kiếm Sĩ hỏng 2 lần đầu (tải lại được), cung hỏng mọi lần (bỏ lớp)
let helm = 0;
await p.route('**/assets/lpc/hat_helmet_horned.iron.0.png*', (r) => (helm++ < 2 ? r.abort() : r.continue()));
await p.route('**/assets/lpc/weapon_ranged_bow_great.gold.*.png*', (r) => r.abort());

await p.waitForFunction(() => window.Doll.loaded(), null, { timeout: 10000 });
const look = (await player(p)).view.look;
R.check('look từ server là mảnh LPC (thân, đầu, giáp, vũ khí, kiểu đòn)', look.body === 'm' && look.base.length >= 2 && look.armor.length >= 1 && /^(weapon|tool)_/.test(look.weapon) && look.attack === 'slash', JSON.stringify(look));
const still = await p.waitForFunction((l) => { const c = window.Doll.canvas(l); return c && [c.width, c.height].join('x'); }, look, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('hình tĩnh ghép xong, cỡ 48×48', still === '48x48', String(still));

// lớp hỏng được tải lại; lớp hỏng hẳn bị bỏ (hình giống hệt hình không cầm vũ khí đó)
const hl = { ...look, helm: 'hat_helmet_horned.iron', hair: null };
const ok = await p.waitForFunction((l) => window.Doll.url(l).startsWith('data:'), hl, { timeout: 20000 }).then(() => true).catch(() => false);
R.check('lớp hỏng được tải lại, hình ghép đủ (không kẹt hình mặc định)', ok && helm >= 3, `helm requests ${helm}`);
const bow = { ...look, weapon: 'weapon_ranged_bow_great.gold' }, bare = { ...look, weapon: null };
const same = await p.waitForFunction(([a, b]) => window.Doll.url(a).startsWith('data:') && window.Doll.url(a) === window.Doll.url(b), [bow, bare], { timeout: 30000 }).then(() => true).catch(() => false);
R.check('lớp hỏng hẳn bị bỏ, các lớp còn lại vẫn vẽ', same, await p.evaluate(([a, b]) => [window.Doll.url(a).slice(0, 40), window.Doll.url(a) === window.Doll.url(b)].join(' '), [bow, bare]));

// NPC người ở Làng: hình LPC
const npcs = await p.evaluate(() => {
  const m = window.GAME_DATA.WORLD.maps.village;
  return (m.npcs || []).map((n) => [n.sprite, !!window.Doll.npc(n.sprite)]);
});
const people = npcs.filter(([s]) => !['board', 'home_chest'].includes(s));
R.check('mọi NPC người ở Làng có hình LPC', people.length >= 5 && people.every(([, y]) => y), JSON.stringify(npcs));
await p.click('#tabs [data-tab="map"]');
await p.waitForTimeout(1500);
await shot(p, 'lpc-village.png');
// bấm vào NPC: bảng NPC cũng là hình LPC (trước đây còn hình cũ npcs/*.png)
const elder = (await p.evaluate(() => window.__hl.npcs())).find((n) => n.sprite === 'chaos' || n.sprite === 'elder');
const met = elder && (await meetNpc(p, elder.id));
const src = met ? await p.waitForFunction(() => { const im = document.querySelector('.npc-head img.sprite'); return im && im.src.startsWith('data:image/png') && im.src; }, null, { timeout: 8000 }).then(() => true).catch(() => false) : false;
if (met) await shot(p, 'lpc-npc-panel.png');
R.check('bảng NPC: hình LPC (không phải hình cũ)', src, JSON.stringify({ met, src: met && (await p.evaluate(() => (document.querySelector('.npc-head img.sprite') || {}).src || '').catch(() => '')).slice(0, 60) }));
if (met) await leaveNpc(p);
await p.click('#tabs [data-tab="map"]').catch(() => null);

// đi: quay theo hướng đi
const me = (await player(p)).pos;
const tryWalk = async (dx, dy) => {
  await p.evaluate(([x, y]) => window.__hl.walkTo(x, y), [me.x + dx, me.y + dy]).catch(() => null);
  return p.waitForFunction((d) => window.MapView.heroState('me').dir === d, dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', { timeout: 5000 }).then(() => true).catch(() => false);
};
const turned = (await tryWalk(3, 0)) || (await tryWalk(-3, 0));
R.check('đi ngang: nhân vật quay theo hướng đi', turned, JSON.stringify(await p.evaluate(() => window.MapView.heroState('me'))));

// Cài đặt: tắt "Hình nhân vật theo đồ" → bộ đặc trưng của lớp; tắt "chuyển động" → đứng yên nhìn xuống
const before = await p.evaluate((l) => window.Doll.url(l), look);
const settings = async () => { await p.click('#tabs [data-tab="menu"]'); await p.click('[data-menu="settings"]'); };
await settings();
await p.click('[data-act="doll-gear"]');
const gearOff = await p.evaluate(() => window.Doll.gearOn() === false && document.querySelector('[data-act="doll-gear"]').getAttribute('aria-pressed') === 'false');
const sig = await p.waitForFunction((l) => { const u = window.Doll.url(l); return u.startsWith('data:') && u; }, look, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
R.check('tắt "mặc theo đồ": hình đổi sang bộ đặc trưng của lớp', gearOff && sig && sig !== before);
await p.click('[data-act="doll-anim"]');
R.check('tắt "chuyển động": công tắc lưu ở máy', await p.evaluate(() => window.Doll.animOn() === false && localStorage.getItem('hl-doll-anim') === '0'));
await p.click('#tabs [data-tab="map"]');
await p.waitForTimeout(800);
await shot(p, 'lpc-signature.png');
// bật lại cả hai
await settings();
await p.click('[data-act="doll-gear"]');
await p.click('[data-act="doll-anim"]');
R.check('bật lại: hình theo đồ như cũ', await p.waitForFunction(([l, b]) => window.Doll.url(l) === b, [look, before], { timeout: 10000 }).then(() => true).catch(() => false));

// ra đòn trên bản đồ (⚡ Đánh nhanh): đòn theo vũ khí (kiếm: chém)
await admin('set_level', X.name, { level: 40 });
await admin('add_stats', X.name, { str: 400, agi: 200, vit: 300 });
await admin('give_item', X.name, { id: 'potion_m', count: 20 });
await p.waitForFunction(() => window.__hl.player().level === 40, null, { timeout: 8000 }).catch(() => null);
await travel(p, 'forest_1');
await p.click('#tabs [data-tab="map"]');
await p.click('[data-act="quick-toggle"]');
await p.waitForFunction(() => (window.__hl.player().view.autoCfg || {}).quick === true, null, { timeout: 5000 }).catch(() => null);
await p.evaluate(() => {
  window.__atk = [];
  setInterval(() => { const s = window.MapView.heroState('me'); if (s.atk && s.until > performance.now()) window.__atk.push(s.atk + ':' + s.dir); }, 30);
});
let attacked = false;
for (let i = 0; i < 6 && !attacked; i++) {
  const w = await p.evaluate(() => window.__hl.world());
  const pos = (await player(p)).pos;
  const mons = (w.monsters || []).filter((m) => !m.busy && !m.boss);
  if (!mons.length) { await p.waitForTimeout(800); continue; }
  mons.sort((a, b) => Math.abs(a.x - pos.x) + Math.abs(a.y - pos.y) - (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)));
  await p.evaluate(([x, y]) => window.__hl.walkTo(x, y), [mons[0].x, mons[0].y]).catch(() => null);
  attacked = await p.waitForFunction(() => window.__atk.length > 0, null, { timeout: 10000 }).then(() => true).catch(() => false);
}
if (attacked) await shot(p, 'lpc-attack.png');
R.check('đánh quái trên bản đồ: nhân vật ra đòn chém (rìu khởi đầu)', attacked && (await p.evaluate(() => window.__atk.every((a) => a.startsWith('slash')))), JSON.stringify(await p.evaluate(() => window.__atk.slice(0, 5))));
await p.click('[data-act="quick-toggle"]').catch(() => null);

R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
