// Quái thích ứng (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"): thẻ ⚡ Quái thích ứng ở tab Quản trị (3 ô, bảng xem
// trước, Lưu / Về mặc định / Tắt). Nhân vật cấp 50 rất mạnh đánh quái thường bản đồ cấp thấp → quái ⚡ ×2 (trần máu), nhật
// ký ghi "thích ứng sức bạn"; quản trị tắt → quái gốc. Không còn dấu "≈ CS" (thang vùng đã bỏ).
// Chạy: node e2e/adaptive.mjs [url] [thư_mục_ảnh]. Cần scripts/e2e_seed.exs (tài khoản quản trị).
import { launch, reporter, newPlayer, adminSession, player, send, engage, act, shot } from './lib.mjs';

const R = reporter('adaptive');
const browser = await launch();
const adm = await adminSession(browser);
const ap = adm.page;
ap.on('dialog', (d) => d.accept());
const A = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
await adm.admin('set_level', A.name, { level: 50 });
await adm.admin('set_rebirths', A.name, { n: 1 });
await adm.admin('add_stats', A.name, { str: 1500, vit: 400, agi: 100 });
await adm.admin('add_gold', A.name, { amount: 100000 });
await A.page.waitForFunction(() => window.__hl.player().level === 50 && window.__hl.player().gold >= 100000, null, { timeout: 10000 }).catch(() => null);

await ap.evaluate(() => window.Net.admin('adaptive_set', { reset: true }).catch(() => null));
await ap.evaluate(() => window.__hl.menu('admin'));
await ap.waitForSelector('#adm-adapt table', { timeout: 10000 });
// thẻ chia 3 nhóm (DECISIONS "Độ mạnh của quái"): 7 ô gồm độ dốc điểm tự do, hệ số chúa tể hạ lại
R.check('thẻ ⚡ Độ mạnh của quái: 7 ô (gồm trùm vùng, chúa tể), bảng xem trước 5 dòng', (await ap.$$('#adm-adapt input')).length === 7 && (await ap.$$('#adm-adapt tr')).length === 6);
R.check('không còn thẻ Thang vùng', !(await ap.$('#adm-ladder')));
const prev1 = await ap.evaluate(() => [...document.querySelectorAll('#adm-adapt tr')[1].querySelectorAll('td')].map((c) => c.textContent.trim()));
R.check('xem trước: cần 1 lượt → máu ×2,00, công ×1,30', prev1[1] === '×2,00' && prev1[2] === '×1,30', JSON.stringify(prev1));
await ap.$eval('#adm-adapt', (e) => e.scrollIntoView({ block: 'center' }));
await shot(ap, 'adaptive-admin.png');

async function fight() {
  if ((await player(A.page)).pos.map !== 'side_21') await send(A.page, { act: 'travel', to: 'side_21' }).catch(() => null);
  await A.page.waitForFunction(() => window.__hl.player().pos.map === 'side_21', null, { timeout: 8000 }).catch(() => null);
  await A.page.click('#tabs [data-tab="map"]').catch(() => null);
  if (!(await engage(A.page))) return null;
  return (await player(A.page)).battle;
}
async function leave() {
  for (let i = 0; i < 6; i++) { const b = (await player(A.page)).battle; if (!b || b.over) break; await act(A.page, 'flee').catch(() => null); }
  await act(A.page, 'leave').catch(() => null);
}

const b1 = await fight();
const m1 = b1 && b1.monster;
R.check('người rất mạnh: quái thích ứng ×2 (trần máu)', m1 && m1.adapt === 2, JSON.stringify(m1 && [m1.adapt, m1.adapt_atk, m1.maxHp]));
R.check('nhật ký: "thích ứng sức bạn"', !!b1 && b1.log.some((l) => /thích ứng sức bạn/.test(l.text)));
R.check('thẻ quái ghi ⚡ ×2', /⚡ ×2/.test(await A.page.textContent('body')));
await shot(A.page, 'adaptive-battle.png');
await leave();

// tắt
await ap.click('[data-adm="adaptive_set"][data-off="1"]');
await ap.waitForFunction(() => /Đang tắt/.test((document.querySelector('#adm-adapt') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('quản trị tắt: thẻ ghi Đang tắt', /Đang tắt/.test(await ap.textContent('#adm-adapt')));
const b2 = await fight();
const m2 = b2 && b2.monster;
R.check('tắt: quái gốc (không thích ứng)', !!m2 && !m2.adapt, JSON.stringify(m2 && [m2.adapt, m2.maxHp]));
await leave();

// lưu số tay, về mặc định
await ap.fill('#adm-ad-target', '6');
await ap.click('[data-adm="adaptive_set"]:not([data-reset]):not([data-off])');
await ap.waitForFunction(() => /mục tiêu\s*6/.test((document.querySelector('#adm-adapt') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('lưu mục tiêu 6 lượt', /mục tiêu\s*6/.test(await ap.textContent('#adm-adapt')));
await ap.click('[data-adm="adaptive_set"][data-reset="1"]');
await ap.waitForFunction(() => /mục tiêu\s*5/.test((document.querySelector('#adm-adapt') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
R.check('về mặc định (5 lượt)', /mục tiêu\s*5/.test(await ap.textContent('#adm-adapt')));

await A.page.click('#tabs [data-tab="map"]').catch(() => null);
R.check('đầu bản đồ không còn "≈ CS"', !/≈ CS/.test(await A.page.textContent('.map-top').catch(() => '')));
R.check('không lỗi JS', A.errors.length === 0, A.errors.join(' | '));
await R.done(browser);
