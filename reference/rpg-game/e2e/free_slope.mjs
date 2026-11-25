// Quản trị → Quái thích ứng → "Quái vùng tự do quá cấp 50" (DECISIONS "Cấp tối đa 100: quái vùng tự do"): ô hệ số không
// giới hạn, lưu được (kể cả âm / lớn hơn 1, dấu phẩy), chữ không phải số bị từ chối; trả về giá trị cũ sau khi chạy.
// Chạy: node e2e/free_slope.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('free_slope');
const browser = await launch();
const adm = await adminSession(browser);
const page = adm.page;
const st = () => page.evaluate(() => window.Net.admin('adaptive', {}).then((r) => r.adaptive));
const was = (await st()).free_slope;
R.check('mặc định đọc được hệ số', typeof was === 'number', String(was));

await page.evaluate(() => window.__hl.menu('admin'));
await page.waitForSelector('#adm-free-slope', { timeout: 10000 }).catch(() => null);
R.check('ô hệ số không có min / max', await page.evaluate(() => {
  const i = document.getElementById('adm-free-slope');
  return !!i && i.getAttribute('min') === null && i.getAttribute('max') === null;
}));

await page.fill('#adm-free-slope', '0.3');
await page.click('[data-adm="free_stat_slope"]');
await page.waitForTimeout(1000);
R.check('lưu ×0,3 từ giao diện', (await st()).free_slope === 0.3);
R.check('dòng "Đang dùng" cập nhật (quái cấp 100 như cấp 65)', /quái cấp 100 như cấp 65/.test(await page.textContent('#adm-adapt')));
await page.evaluate(() => document.getElementById('adm-free-slope').scrollIntoView());
await shot(page, 'admin-free-slope.png');

for (const [v, want] of [['-2', -2], ['5', 5], ['0,75', 0.75]]) {
  const r = await page.evaluate((v) => window.Net.admin('free_stat_slope', { slope: v }).catch((e) => e), v);
  R.check(`nhận hệ số ${v}`, r.adaptive && r.adaptive.free_slope === want, JSON.stringify(r.adaptive && r.adaptive.free_slope));
}
const bad = await page.evaluate(() => window.Net.admin('free_stat_slope', { slope: 'abc' }).catch((e) => e));
R.check('chữ không phải số bị từ chối', /phải là một số/.test(bad.msg || ''), JSON.stringify(bad));

// trả lại như trước khi chạy
await page.evaluate((v) => window.Net.admin('free_stat_slope', { slope: v }), was);
R.check('trả lại hệ số cũ', (await st()).free_slope === was);
await R.done(browser);
