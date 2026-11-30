// Bảng Tin theo cấp người chơi + nút "📍 Đi tới" (DECISIONS "Bảng Tin theo cấp người chơi"): việc hằng ngày có bản đồ
// đúng tầm cấp, bấm Đi tới thì dịch chuyển tới đó; Trưởng Làng: nhiệm vụ đang làm có Đi tới; hết việc thì báo cấp mở việc
// tiếp theo; thưởng làm đủ việc ghi dưới danh sách. Chụp tmp/e2e/daily-*.png.
// Chạy: node e2e/daily_board.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot, meetNpc, leaveNpc, act } from './lib.mjs';

const R = reporter('daily_board');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 390, height: 844 } });
const p = X.page;

const tasks = await p.evaluate(() => window.__hl.player().daily.tasks);
R.check('4 việc: hạ quái, hạ quái ở bản đồ, hái / đào, câu cá; 3 việc đầu có bản đồ', tasks.length === 4 && tasks.slice(0, 3).every((t) => t.map), JSON.stringify(tasks.map((t) => [t.kind, t.map])));

await p.evaluate(() => window.__hl.menu('quests'));
await p.waitForSelector('[data-act="goto-map"]');
const txt = await p.textContent('#view');
R.check('Nhiệm vụ: việc hằng ngày ghi tên bản đồ, có nút Đi tới, thưởng làm đủ việc', /📍 Đi tới/.test(txt) && /🎁 Làm đủ việc trong ngày/.test(txt));
await shot(p, 'daily-quests.png');
const target = await p.getAttribute('[data-act="goto-map"]', 'data-map');
await p.click('[data-act="goto-map"]');
await p.waitForFunction((m) => window.__hl.player().pos.map === m, target, { timeout: 8000 }).catch(() => null);
R.check('bấm Đi tới: dịch chuyển tới bản đồ của việc', (await p.evaluate(() => window.__hl.player().pos.map)) === target, target);

// Trưởng Làng: nhận việc, việc đang làm có Đi tới
await p.evaluate(() => window.__hl.send({ act: 'travel', to: 'village' }));
await p.waitForFunction(() => window.__hl.player().pos.map === 'village');
R.check('gặp Trưởng Làng', await meetNpc(p, 'elder'));
await p.waitForSelector('[data-act="quest_accept"]');
await act(p, '[data-act="quest_accept"]');
await p.waitForSelector('.item.quest [data-act="goto-map"]', { timeout: 5000 }).catch(() => null);
R.check('Trưởng Làng: việc vừa nhận có nút Đi tới', !!(await p.$('.item.quest [data-act="goto-map"]')));
await shot(p, 'daily-elder.png');
await leaveNpc(p);

R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
