// 🎮 Đánh tay trên bản đồ + mất mạng (anh báo "treo khi mất kết nối rồi vào lại"). Hai kiểu:
// 1. "kết nối ma" (điện thoại tắt wifi / tạm dừng trang: WebSocket không bị đóng mà im lặng): chặn mọi tin hai chiều 45 giây
//    nhưng giữ socket mở, rồi "quay lại app" → client thấy lâu không nghe server, tự nối lại ngay; bấm kỹ năng chạy được trong vài
//    giây, không báo "Mất kết nối, thử lại." (trước: chờ 10 + 10 giây hết giờ mới báo, rồi mới nối lại).
// Trang bị đóng băng như điện thoại để app ở nền (`Page.setWebLifecycleState`). Đánh tiếp tới hết trận, tự rời.
// Chạy: node e2e/hand_offline.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, adminSession, send, shot, fightMode, engage, reloadGame } from './lib.mjs';

const R = reporter('hand_offline');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const { admin } = await adminSession(browser);
const p = X.page;
await admin('set_level', X.name, { level: 12 });
await admin('add_stats', X.name, { vit: 200 });
await admin('add_gold', X.name, { amount: 100000 });
await p.waitForFunction(() => window.__hl.player().level === 12, null, { timeout: 10000 });
await send(p, { act: 'travel', to: 'graveyard_1' }).catch(() => null);
// quái cấp cao hơn mình nhiều: trận kéo dài qua lúc mất mạng
await p.click('#tabs [data-tab="map"]');
await fightMode(p, 'hand');

// ---- 1. kết nối ma ----
// mỗi kết nối: `kill()` đóng phía server (server đã đóng sau thời gian dài mất mạng) nhưng giữ phía trình duyệt "mở" và câm
// (wifi tắt nên trình duyệt không nhận được tín hiệu đóng): kết nối ma. Kết nối mở sau đó chạy bình thường.
const conns = [];
await p.routeWebSocket(/\/socket\//, (ws) => {
  const server = ws.connectToServer();
  const c = { dead: false, kill() { this.dead = true; server.close(); } };
  conns.push(c);
  ws.onMessage((m) => { if (!c.dead) server.send(m); });
  server.onMessage((m) => { if (!c.dead) ws.send(m); });
});
await reloadGame(p);
await p.click('#tabs [data-tab="map"]').catch(() => null);
R.check('vào trận 🎮 (1)', await engage(p, null, 6, 20000));
await p.waitForTimeout(600);
// điện thoại ra app khác / tắt wifi: trang bị đóng băng (hẹn giờ, nhịp tim Phoenix không chạy), socket im lặng nhưng không đóng
const cdp = await p.context().newCDPSession(p);
await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
for (const c of conns) c.kill();
await new Promise((ok) => setTimeout(ok, 45000));
await cdp.send('Page.setWebLifecycleState', { state: 'active' });
// quay lại app
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await p.evaluate(() => { window.__toasts = []; new MutationObserver(() => window.__toasts.push(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'), { childList: true, characterData: true, subtree: true }); });
await p.waitForTimeout(2000);
const t0 = Date.now();
const r1 = await p.evaluate(() => window.Net.send({ act: 'attack' }).then((r) => ({ ok: r.ok })).catch((e) => ({ err: e.msg })));
const ms = Date.now() - t0;
R.check('kết nối ma: quay lại app vài giây là bấm đánh được ngay', !r1.err && ms < 5000, `${JSON.stringify(r1)} ${ms} ms`);
R.check('kết nối ma: không báo "Mất kết nối, thử lại."', !(await p.evaluate(() => window.__toasts.some((t) => /thử lại/.test(t)))));
for (let i = 0; i < 80 && (await p.evaluate(() => !!window.__hl.player().battle)); i++) { await p.click('#hand-bar [data-act="attack"]:not([disabled]), #hand-bar [data-act="leave"]').catch(() => null); await p.waitForTimeout(300); }
await p.waitForFunction(() => !window.__hl.player().battle, null, { timeout: 10000 }).catch(() => null);
await p.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => null);

R.check('đánh tiếp tới hết trận, tự rời (không treo)', !(await p.evaluate(() => window.__hl.player().battle)));
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
