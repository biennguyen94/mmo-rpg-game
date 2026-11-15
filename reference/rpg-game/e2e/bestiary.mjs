// Sổ tay quái vật chia theo dải 5 cấp, 👑 Trùm vùng, 👑 Chúa tể (DECISIONS "Bỏ nhãn chính / phụ / tự do"); không còn nhóm
// "Vùng chính" / "Bản đồ phụ", không còn loài bản đồ sâu vùng chuyển sinh cũ.
// Chạy: node e2e/bestiary.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot } from './lib.mjs';

const R = reporter('bestiary');
const browser = await launch();
const X = await newPlayer(browser, { cls: 'dk', viewport: { width: 412, height: 915 } });
const p = X.page;
await p.click('#tabs [data-tab="menu"]');
await p.click('[data-menu="bestiary"]');
await p.click('[data-act="bestiary-toggle"]');
const heads = await p.$$eval('h4', (els) => els.map((e) => e.textContent));
R.check('nhóm theo dải cấp, trùm vùng, chúa tể', heads.some((h) => /^Cấp 1–5/.test(h)) && heads.some((h) => /Trùm vùng/.test(h)) && heads.some((h) => /Chúa tể · 0\/10/.test(h)), JSON.stringify(heads));
R.check('không còn "Vùng chính" / "Bản đồ phụ"', !heads.some((h) => /Vùng chính|Bản đồ phụ/.test(h)));
await shot(p, 'bestiary.png');
R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
