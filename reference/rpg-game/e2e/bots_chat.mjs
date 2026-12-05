// Quản trị: bật / tắt bot chat (DECISIONS "Quản trị: bật / tắt bot chat"). Chạy: node e2e/bots_chat.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('bots_chat');
const browser = await launch();
const { page: adm } = await adminSession(browser);
await adm.click('#tabs [data-tab="menu"]');
await adm.click('[data-menu="admin"]');
await adm.waitForSelector('[data-adm="bots_chat"]', { timeout: 15000 });
const before = await adm.textContent('[data-adm="bots_chat"]');
// công tắc (DECISIONS 2026-12-05): aria-label "Bot chat", aria-pressed = đang bật
R.check('Quản trị có nút bật / tắt bot chat', /bot chat/i.test(await adm.getAttribute('[data-adm="bots_chat"]', 'aria-label')), before);
await adm.click('[data-adm="bots_chat"]');
await adm.waitForFunction((b) => document.querySelector('[data-adm="bots_chat"]').textContent !== b, before, { timeout: 5000 }).catch(() => null);
const after = await adm.textContent('[data-adm="bots_chat"]');
R.check('bấm: đổi trạng thái', after !== before, `${before} → ${after}`);
await shot(adm, 'bots-chat.png');
const flags = await adm.evaluate(() => window.Net.admin('flags'));
R.check('server lưu đúng trạng thái', flags.bots_chat === ((await adm.getAttribute('[data-adm="bots_chat"]', 'aria-pressed')) === 'true'), JSON.stringify(flags.bots_chat));
// trả lại như cũ
await adm.click('[data-adm="bots_chat"]');
await adm.waitForFunction((b) => document.querySelector('[data-adm="bots_chat"]').textContent === b, before, { timeout: 5000 }).catch(() => null);
R.check('bấm lại: về như cũ', (await adm.textContent('[data-adm="bots_chat"]')) === before);
await R.done(browser);
