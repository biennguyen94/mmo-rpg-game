// Võ Đường: vòng tròn hình nhân của quản trị (trang Quản trị → 🥋 Võ Đường: vòng tròn hình nhân) chạy nền, không bị
// "Mất kết nối" khi quá 10 giây; kết quả về thành thông báo. Chạy: node e2e/training_rr.mjs [url] [thư_mục_ảnh]
import { launch, reporter, adminSession, shot } from './lib.mjs';

const R = reporter('training_rr');
const browser = await launch();
const adm = await adminSession(browser);
await adm.page.evaluate(() => {
  window.__notices = [];
  window.Net.onNotice((m) => window.__notices.push(m));
});

// 20 trận mỗi chiều (trước đây chạy ~35 giây → quá giờ chờ 10 giây của trình duyệt)
const t0 = Date.now();
const r = await adm.page.evaluate(() => window.Net.admin('training_rr', { k: 10, mode: 'typical', n: 20 }).catch((e) => e));
R.check('trả lời ngay: đang chạy', /đang chạy/.test(r.msg || '') && Date.now() - t0 < 3000, JSON.stringify(r));

const r2 = await adm.page.evaluate(() => window.Net.admin('training_rr', { k: 10, mode: 'typical', n: 1 }).catch((e) => e));
R.check('vòng thứ hai trong lúc chạy bị từ chối', /Đang chạy một vòng tròn khác/.test(r2.msg || ''), JSON.stringify(r2));

let got = null;
for (let i = 0; i < 90 && !got; i++) {
  await adm.page.waitForTimeout(1000);
  got = await adm.page.evaluate(() => window.__notices.find((m) => /Vòng tròn CS 10/.test(m)) || null);
}
R.check('kết quả về thành thông báo (4 lớp)', !!got && (got.match(/%/g) || []).length === 4, String(got) + ` sau ${Math.round((Date.now() - t0) / 1000)} giây`);
await shot(adm.page, 'training-rr.png');
await R.done(browser);
