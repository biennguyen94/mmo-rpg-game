// Khung game rộng + tên / danh hiệu của mình trên bản đồ (DECISIONS "Khung game rộng, tên mình trên bản đồ"):
// máy tính / iPad mặc định khung rộng, Cài đặt tắt được (về khung hẹp 520px); điện thoại không đổi; công tắc tên mình;
// hồ sơ có ô danh hiệu Tứ Cực. Chụp tmp/e2e/ui-wide-*.png.
// Chạy: node e2e/ui_wide.mjs [url] [thư_mục_ảnh]
import { launch, reporter, newPlayer, shot, act } from './lib.mjs';

const R = reporter('ui_wide');
const browser = await launch();
const appW = (p) => p.evaluate(() => document.querySelector('#app').getBoundingClientRect().width);
const openSettings = async (p) => {
  await p.click('#tabs [data-tab="menu"]');
  await p.click('[data-menu="settings"]');
  await p.waitForSelector('[data-act="wide-ui"]');
};

const D = await newPlayer(browser, { cls: 'dk', viewport: { width: 1280, height: 800 } });
await D.page.waitForTimeout(800);
R.check('máy tính: khung game rộng mặc định (> 1000px)', (await appW(D.page)) > 1000, String(await appW(D.page)));
await shot(D.page, 'ui-wide-desktop.png');
await openSettings(D.page);
R.check('Cài đặt: 2 công tắc mới, mặc định bật', (await D.page.getAttribute('[data-act="wide-ui"]', 'aria-pressed')) === 'true' && (await D.page.getAttribute('[data-act="self-name"]', 'aria-pressed')) === 'true');
await act(D.page, 'wide-ui');
R.check('tắt khung rộng: về khung hẹp 520px', (await appW(D.page)) <= 520);
await D.page.reload();
await D.page.waitForSelector('#tabs');
R.check('tắt khung rộng: giữ sau khi tải lại', (await appW(D.page)) <= 520);
await openSettings(D.page);
await act(D.page, 'wide-ui');
R.check('bật lại khung rộng', (await appW(D.page)) > 1000);

// hồ sơ: server gửi ô danh hiệu Tứ Cực (chủ cực, Thiên Hạ Đệ Nhất)
const info = await D.page.evaluate(() => new Promise((ok) => window.Net.inspect(window.Net.userId).then(ok, ok)));
R.check('hồ sơ có ô pole / champ', info && 'pole' in info && 'champ' in info, JSON.stringify(info && { pole: info.pole, champ: info.champ }));

const I = await newPlayer(browser, { cls: 'elf', viewport: { width: 820, height: 1180 } });
await I.page.waitForTimeout(800);
R.check('iPad: khung rộng hết màn hình', (await appW(I.page)) >= 800, String(await appW(I.page)));
await shot(I.page, 'ui-wide-ipad.png');

const M = await newPlayer(browser, { cls: 'dw', viewport: { width: 390, height: 844 } });
await M.page.waitForTimeout(800);
R.check('điện thoại: không đổi (vừa màn hình)', Math.abs((await appW(M.page)) - 390) < 2);
await shot(M.page, 'ui-wide-phone.png');

for (const X of [D, I, M]) R.check('không lỗi JS', X.errors.length === 0, X.errors.join(' | '));
await R.done(browser);
