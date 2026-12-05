// Rà bản dịch + bộ tên (anh yêu cầu 2026-11-21): chơi bằng tiếng Anh, đi qua mọi tab, mọi mục Menu, mọi NPC ở Làng
// (từng thẻ), sòng bài (Tiến Lên, Xì Dách, Bầu Cua: sảnh + bàn), trang Quản trị; gom MỌI đoạn chữ còn tiếng Việt
// (cả title / placeholder / aria-label). Rồi bật bộ tên "alt": quét tên MU gốc còn lộ ra (tiếng Việt và tiếng Anh), cả mảnh tên
// bị cắt (tên ngọc thiếu chữ "Ngọc", "Bless"…) và trang Quản trị.
// Ghi danh sách vào <thư_mục_ảnh>/i18n_sweep.json để dò khóa còn thiếu.
// Chạy: node e2e/i18n_sweep.mjs [url] [thư_mục_ảnh]
import fs from 'node:fs';
import path from 'node:path';
import { launch, reporter, BASE, SHOTS, adminSession, send, meetNpc } from './lib.mjs';

const R = reporter('i18n_sweep');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => window.Net.admin('casino_mode', { mode: 'on' }));
await adm.page.evaluate(() => window.Net.admin('baucua_mode', { mode: 'on' }));
await adm.page.evaluate(() => window.Net.admin('loto_mode', { mode: 'on' }));
await adm.page.evaluate(() => window.Net.admin('name_pack', { pack: 'mu' }));

async function newEnPlayer(lang) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': `10.7.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` } });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss());
  await page.goto(`${BASE}/?test=1`);
  await page.waitForSelector('#auth');
  if (lang === 'en') { await page.click('[data-act="lang"][data-lang="en"]'); await page.waitForSelector('#auth'); }
  const user = 's_' + Math.random().toString(36).slice(2, 8);
  await page.click('[data-auth="register"]');
  await page.fill('#auth-user', user);
  await page.fill('#auth-pass', 'password123');
  await page.selectOption('#auth-q', { index: 1 });
  await page.fill('#auth-a', 'meo mun');
  await page.click('#auth button[type="submit"]');
  await page.waitForSelector('#hero-name');
  await page.fill('#hero-name', 'Sw' + Math.random().toString(36).slice(2, 7));
  await page.click('#create button[type="submit"]');
  await page.waitForFunction(() => window.__hl && window.__hl.player());
  return page;
}

// mọi đoạn chữ đang hiện còn dấu tiếng Việt (bỏ phần cố ý không dịch, chat người chơi, tên người chơi)
const collect = (page, re) => page.evaluate((src) => {
  const rx = new RegExp(src, 'u');
  const c = document.body.cloneNode(true);
  c.querySelectorAll('[data-notr], .chat-line:not(.system), script, style, input, textarea, .tl-bubble, .bc-speech').forEach((e) => e.remove());
  const out = new Set();
  const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue.trim(); if (t && rx.test(t)) out.add(t); }
  c.querySelectorAll('[title],[placeholder],[aria-label]').forEach((e) => ['title', 'placeholder', 'aria-label'].forEach((a) => { const t = (e.getAttribute(a) || '').trim(); if (t && rx.test(t)) out.add(`@${a}: ${t}`); }));
  return [...out];
}, re);

const VI = '[À-ÖØ-öø-ỹĐđ]';
const found = new Map(); // chữ → các màn
const note = (screen, list) => list.forEach((t) => { if (!found.has(t)) found.set(t, new Set()); found.get(t).add(screen); });

async function sweep(page, label, re = VI) {
  const screens = [];
  const add = async (name) => { console.log('…', label, name); await page.waitForTimeout(250); screens.push(name); note(`${label} ${name}`, await collect(page, re)); };
  for (const t of ['map', 'hero', 'bag', 'travel', 'people']) { await page.evaluate((t) => window.__hl.tab(t), t); await add(`tab:${t}`); }
  for (const m of ['quests', 'board', 'guild', 'stats', 'pets', 'skills', 'bestiary', 'library', 'settings', 'admin']) {
    await page.evaluate((m) => window.__hl.menu(m), m);
    await add(`menu:${m}`);
  }
  // NPC ở Làng: từng NPC, từng thẻ
  await page.evaluate(() => window.__hl.tab('map'));
  const npcs = await page.evaluate(() => window.__hl.npcs('village').map((n) => n.id));
  for (const id of npcs) {
    const ok = await meetNpc(page, id).catch(() => false);
    if (!ok) continue;
    await add(`npc:${id}`);
    const tabs = await page.$$eval('[data-act="npc-tab"]', (b) => b.map((x) => x.dataset.t));
    for (const t of tabs) { await page.click(`[data-act="npc-tab"][data-t="${t}"]`).catch(() => null); await add(`npc:${id}:${t}`); }
    await page.evaluate(() => window.__hl.closeNpc());
  }
  // sòng bài
  await page.evaluate(async () => { await window.TL.open(); });
  await add('tl:lobby');
  await page.evaluate(async () => { await window.XD.open(); }).catch(() => null);
  await add('xd:lobby');
  await page.evaluate(async () => { await window.BC.open(); });
  await page.waitForTimeout(500);
  await add('bc:lobby');
  if (await page.$('[data-bc-form="create"]')) {
    await page.click('[data-bc-form="create"] button');
    await page.waitForFunction(() => window.BC.state().screen === 'table', null, { timeout: 8000 }).catch(() => null);
    await add('bc:table');
    await page.click('[data-bc="add_bot"]').catch(() => null);
    await page.click('[data-bc="roll"]').catch(() => null);
    await page.waitForFunction(() => window.BC.state().view.phase === 'betting', null, { timeout: 8000 }).catch(() => null);
    await add('bc:betting');
    await page.click('[data-bc="leave"]').catch(() => null);
  }
  // Lô tô: sảnh, bàn, đang bán tờ (có tờ dò)
  await page.evaluate(async () => { await window.LT.open(); });
  await page.waitForTimeout(500);
  await add('lt:lobby');
  if (await page.$('[data-lt-form="create"]')) {
    await page.click('[data-lt-form="create"] button');
    await page.waitForFunction(() => window.LT.state().screen === 'table', null, { timeout: 8000 }).catch(() => null);
    await add('lt:table');
    await page.click('[data-lt="add_bot"]').catch(() => null);
    await page.click('[data-lt="start"]').catch(() => null);
    await page.waitForSelector('[data-lt="buy"][data-n="1"]', { timeout: 8000 }).catch(() => null);
    await page.click('[data-lt="buy"][data-n="1"]').catch(() => null);
    await page.waitForTimeout(500);
    await add('lt:selling');
    await page.click('[data-lt="leave"]').catch(() => null);
  }
  await page.keyboard.press('Escape').catch(() => null);
  await page.evaluate(() => { for (const g of ['TL', 'XD', 'BC', 'LT']) try { window[g].close && window[g].close(); } catch (e) { /* */ } });
  // Tứ Cực (DECISIONS "Tứ Cực"): bản đồ thế giới la bàn, Menu Sự kiện (mở ⓘ Tiên nhân, Tranh Bá), Đài Canh và Bia ở Đông Cực
  await page.evaluate(() => window.__hl.tab('travel'));
  await page.click('[data-act="travel-seg"][data-seg="world"]').catch(() => null);
  await add('travel:world');
  await page.evaluate(() => window.__hl.menu('events'));
  await page.waitForTimeout(800);
  for (const id of ['tien_nhan', 'tranh_ba']) { await page.click(`[data-act="ev-help"][data-id="${id}"]`).catch(() => null); await page.waitForTimeout(200); }
  await add('menu:events');
  await page.evaluate(() => window.__hl.tab('map'));
  await send(page, { act: 'travel', to: 'dong_cuc' }).catch(() => null);
  await page.waitForTimeout(600);
  if ((await page.evaluate(() => window.__hl.player().pos.map)) === 'dong_cuc') {
    await add('map:dong_cuc');
    for (const id of ['dong_cuc_guard', 'dong_cuc_stele']) {
      const ok = await meetNpc(page, id).catch(() => false);
      if (ok) { await page.waitForTimeout(900); await add(`npc:${id}`); await page.evaluate(() => window.__hl.closeNpc()); }
    }
    await send(page, { act: 'travel', to: 'village' }).catch(() => null);
  }
  return screens.length;
}

// 0) tiếng Việt, bộ tên MU: gom mọi chuỗi gốc đang hiện → dịch thử bằng chính i18n.js (scripts/i18n_check.cjs)
const ONLY = process.env.SWEEP || 'all';
const vi0 = await newEnPlayer('vi');
await adm.admin('set_level', await vi0.evaluate(() => window.__hl.player().name), { level: 60 });
await sweep(vi0, 'VI');
// trang Quản trị bằng tiếng Việt
for (const m of ['admin', 'settings']) { await adm.page.evaluate((m) => window.__hl.menu(m), m); await adm.page.waitForTimeout(600); note(`VI-admin menu:${m}`, await collect(adm.page, VI)); }
const viStrings = [...found.keys()];
found.clear();
fs.mkdirSync(SHOTS, { recursive: true });
fs.writeFileSync(path.join(SHOTS, 'i18n_vi_strings.json'), JSON.stringify(viStrings, null, 0));
console.log('VI strings', viStrings.length);
if (ONLY === 'vi') { await R.done(browser); process.exit(0); }

// 1) tiếng Anh, bộ tên MU
const en = await newEnPlayer('en');
const meName = await en.evaluate(() => window.__hl.player().name);
await adm.admin('set_level', meName, { level: 60 });
await adm.admin('add_gold', meName, { amount: 2000000 });
let n = await sweep(en, 'EN');
// trang Quản trị bằng tiếng Anh
await adm.page.evaluate(() => { try { localStorage.setItem('hl-lang', 'en'); } catch (e) { /* */ } });
await adm.page.reload();
await adm.page.waitForFunction(() => window.__hl && window.__hl.player(), null, { timeout: 15000 }).catch(() => null);
for (const m of ['admin', 'settings']) {
  await adm.page.evaluate((m) => window.__hl.menu(m), m);
  await adm.page.waitForTimeout(600);
  // Quản trị: 13 tính năng — tải mọi thẻ công cụ (bảng bot, kinh tế, lịch, thống kê…) rồi mới quét
  if (m === 'admin') for (const b of await adm.page.$$('[data-adm="t-load"]')) { await b.click().catch(() => null); await adm.page.waitForTimeout(500); }
  note(`EN-admin menu:${m}`, await collect(adm.page, VI));
}
// tên riêng cố ý giữ tiếng Việt trong bản tiếng Anh (tên trò chơi, dịp Tết, địa danh, tên người) — như scripts/i18n_check.cjs
const KEEP = /Bầu Cua Tôm Cá|Bầu Cua|Tiến Lên|Xì Dách|Tết|Đinh Mùi|Vũng Tàu|Sài Gòn|Tư/g;
const leftEn = [...found.entries()].filter(([t]) => new RegExp(VI, 'u').test(t.replace(KEEP, ''))).map(([t, s]) => ({ text: t, screens: [...s].slice(0, 4) }));
for (const x of leftEn) console.log(`… LEFT-EN ${x.text}`);
R.check(`tiếng Anh: quét ${n} màn + Quản trị, không còn chữ tiếng Việt`, leftEn.length === 0, `${leftEn.length} đoạn, vd: ${leftEn.slice(0, 15).map((x) => x.text).join(' | ')}`);

// 2) bộ tên alt: tên MU gốc không còn lộ (tiếng Anh + tiếng Việt)
const alt = JSON.parse(fs.readFileSync(new URL('../priv/static/i18n/names_alt.json', import.meta.url)));
const enDict = JSON.parse(fs.readFileSync(new URL('../priv/static/i18n/en.json', import.meta.url)));
const keysVi = Object.values(alt.groups).flatMap((g) => Object.keys(g));
const keysEn = [...new Set(keysVi.map((k) => enDict.names[k]).filter(Boolean).concat(Object.keys(alt.en_terms)))];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (ks) => `(?<![\\p{L}\\p{N}])(?:${ks.sort((a, b) => b.length - a.length).map(esc).join('|')})(?![\\p{L}\\p{N}])`;
// tên bị cắt (vd bảng quà Huyết Nguyệt bỏ chữ "Ngọc "): bộ tên mới chỉ đổi nguyên tên nên mảnh tên MU lọt ra
const FRAG_VI = '(?<![\\p{L}])(?<!Ngọc )(?<!Máy )(?<!Lão )(?:Ước Nguyện|Tâm Linh|Sinh Mệnh|Hỗn Nguyên)(?![\\p{L}])';
const FRAG_EN = '\\b(?:Jewels? of (?:Bless|Soul|Life|Chaos)|Bless|Blessing(?! Altar)|(?<!Celestial )Chaos(?! (?:Castle|Machine|Elder))|Soul)\\b';
// trang Quản trị (chỉ quản trị thấy) cũng phải rà với bộ tên mới
const sweepAdmin = async (label, lang, re) => {
  await adm.page.evaluate((l) => { try { localStorage.setItem('hl-lang', l); } catch (e) { /* */ } }, lang);
  await adm.page.reload();
  await adm.page.waitForFunction(() => window.__hl && window.__hl.player(), null, { timeout: 15000 }).catch(() => null);
  for (const m of ['admin', 'settings']) { await adm.page.evaluate((m) => window.__hl.menu(m), m); await adm.page.waitForTimeout(1200); note(`${label}-admin menu:${m}`, await collect(adm.page, re)); }
};
await adm.page.evaluate(() => window.Net.admin('name_pack', { pack: 'alt' }));
found.clear();
const en2 = await newEnPlayer('en');
await adm.admin('set_level', await en2.evaluate(() => window.__hl.player().name), { level: 60 });
n = await sweep(en2, 'ALT-EN', `${wordRe(keysEn)}|${FRAG_EN}`);
await sweepAdmin('ALT-EN', 'en', `${wordRe(keysEn)}|${FRAG_EN}`);
const muEn = [...found.keys()];
R.check(`bộ tên mới (tiếng Anh): không còn tên MU gốc (${n} màn)`, muEn.length === 0, muEn.slice(0, 20).join(' | '));
found.clear();
const vi = await newEnPlayer('vi');
n = await sweep(vi, 'ALT-VI', `${wordRe(keysVi)}|${FRAG_VI}`);
await sweepAdmin('ALT-VI', 'vi', `${wordRe(keysVi)}|${FRAG_VI}`);
const muVi = [...found.keys()];
R.check(`bộ tên mới (tiếng Việt): không còn tên MU gốc (${n} màn)`, muVi.length === 0, muVi.slice(0, 20).join(' | '));
await adm.page.evaluate(() => window.Net.admin('name_pack', { pack: 'mu' }));
await adm.page.evaluate(() => { try { localStorage.setItem('hl-lang', 'vi'); } catch (e) { /* */ } });

fs.mkdirSync(SHOTS, { recursive: true });
fs.writeFileSync(path.join(SHOTS, 'i18n_sweep.json'), JSON.stringify({ en_left: leftEn, mu_left_en: muEn, mu_left_vi: muVi }, null, 1));
await R.done(browser);
