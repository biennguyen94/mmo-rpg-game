// Sòng bài: âm thanh (DECISIONS "Sòng bài: âm thanh"): mọi tiếng mới tổng hợp chạy được (không lỗi Web Audio); mỗi trò gọi
// đúng tên tiếng có trong bộ âm (không gọi tên không có, như 'card' trước đây im lặng).
// Chạy: node e2e/casino_sounds.mjs [url] [thư_mục_ảnh]
import fs from 'node:fs';
import { launch, reporter, newPlayer } from './lib.mjs';

const R = reporter('casino_sounds');
const browser = await launch();
const { page, errors } = await newPlayer(browser);
await page.mouse.click(5, 5);
const NEW = ['shuffle', 'deal', 'card', 'card_big', 'pass', 'sweep', 'chop', 'pig', 'instant', 'xi_bang', 'xi_dach', 'ngu_linh', 'quac', 'chips', 'turn', 'coins', 'roll', 'gong', 'lid'];
const res = await page.evaluate((list) => list.map((n) => { try { return [n, window.Sound.test(n)]; } catch (e) { return [n, String(e)]; } }), NEW);
const bad = res.filter(([, ok]) => ok !== true);
R.check(`${NEW.length} tiếng sòng bài mới phát được`, bad.length === 0, JSON.stringify(bad));
const have = new Set(await page.evaluate(() => window.Sound.names()));
const used = new Set();
for (const f of ['tienlen', 'xidach', 'baucua', 'loto']) {
  const src = fs.readFileSync(new URL(`../priv/static/js/${f}.js`, import.meta.url), 'utf8');
  for (const m of src.matchAll(/sound\('([a-z_]+)'\)/g)) used.add(m[1]);
  for (const m of src.matchAll(/\{ ?chop: '([a-z_]+)', pig: '([a-z_]+)', confetti: '([a-z_]+)'/g)) m.slice(1).forEach((x) => used.add(x));
  for (const m of src.matchAll(/(xi_bang|xi_dach|ngu_linh|quac): '([a-z_]+)'/g)) used.add(m[2]);
}
const missing = [...used].filter((n) => !have.has(n));
R.check('các trò chỉ gọi tiếng có trong bộ âm', missing.length === 0, missing.join(', '));
R.check('không lỗi JS', errors.length === 0, errors.join('; '));
await R.done(browser);
