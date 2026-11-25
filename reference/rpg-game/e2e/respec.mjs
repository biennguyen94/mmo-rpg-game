// Đặt lại điểm miễn phí một lần (DECISIONS "Chí mạng chủ yếu từ đồ"): nhân vật mới không có nút; quản trị cho lượt
// (grant_respec, như nhân vật có trước khi đổi luật) thì thấy nút ở tab Nhân vật, bấm thì chỉ số về gốc, điểm trả lại, nút biến mất.
// Chạy: node e2e/respec.mjs [url] [thư_mục_ảnh]   (cần psql tới hac_long_dev để kiểm đã lưu)
import { execFileSync } from 'node:child_process';
import { launch, reporter, newPlayer, adminSession, player, act, send, shot } from './lib.mjs';

const R = reporter('respec');
const browser = await launch();
const { page, name, errors } = await newPlayer(browser);
const psql = (sql) => execFileSync('psql', ['-h', 'localhost', '-U', 'postgres', '-d', 'hac_long_dev', '-tAc', sql], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();

await page.click('[data-tab="hero"]');
R.check('nhân vật mới: không có nút đặt lại', !(await page.$('[data-act="respec"]')));

// nhân vật "cũ": quản trị cho lượt (như nhân vật trước khi đổi luật), cộng 30 Nhanh nhẹn
const esc = name.replace(/'/g, "''");
const adm = await adminSession(browser);
await adm.admin('add_points', name, { n: 30 });
await send(page, { act: 'alloc', stat: 'agi', n: 30 });
const r = await adm.admin('grant_respec', name, {});
R.check('quản trị: cho lượt đặt lại điểm', !r.error, JSON.stringify(r));
await page.waitForTimeout(800);
const before = await player(page);
await page.waitForSelector('[data-act="respec"]', { timeout: 5000 }).catch(() => null);
R.check('nhân vật cũ: có nút đặt lại điểm', !!(await page.$('[data-act="respec"]')));
await shot(page, 'respec-button.png');

await act(page, 'respec');
const after = await player(page);
R.check('trả lại 30 điểm, Nhanh về gốc', after.points === before.points + 30 && after.stats.agi === before.stats.agi - 30, `${before.points}→${after.points}, agi ${before.stats.agi}→${after.stats.agi}`);
R.check('nút biến mất sau khi dùng', !(await page.$('[data-act="respec"]')));
R.check('đã lưu: respec_v = phiên bản hiện tại', psql(`SELECT respec_v FROM characters WHERE name = '${esc}'`) === '1');
R.check('không lỗi JS', errors.length === 0, errors.join('; '));
await R.done(browser);
