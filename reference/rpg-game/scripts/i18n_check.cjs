#!/usr/bin/env node
// Dịch thử các chuỗi tiếng Việt (gom từ màn hình bằng e2e/i18n_sweep.mjs) bằng chính priv/static/js/i18n.js với en.json,
// in chuỗi còn sót chữ tiếng Việt (trừ tên riêng giữ nguyên: Tết, Tiến Lên, Xì Dách, Bầu Cua…).
//   node scripts/i18n_check.cjs tmp/e2e/i18n_vi_strings.json
// Ra mỗi dòng: <chuỗi gốc>  ⇒  <bản dịch hiện tại>
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const I = require(path.join(root, 'priv/static/js/i18n.js'));
I.load(JSON.parse(fs.readFileSync(path.join(root, 'priv/static/i18n/en.json'), 'utf8')));
const list = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, 'tmp/e2e/i18n_vi_strings.json'), 'utf8'));
// tên riêng cố ý giữ tiếng Việt trong bản tiếng Anh (tên trò chơi, dịp Tết, địa danh)
const KEEP = /Bầu Cua Tôm Cá|Bầu Cua|Tiến Lên|Xì Dách|Tết|Đinh Mùi|Vũng Tàu|Sài Gòn|bánh mì|Chưng|Tư/g;
const VI = /[À-ÖØ-öø-ỹĐđ]/;
let left = 0;
for (const raw of list) {
  const attr = raw.match(/^@([\w-]+): ([\s\S]*)$/);
  const s = attr ? attr[2] : raw;
  const out = I.tr(s);
  if (VI.test(out.replace(KEEP, ''))) { left++; console.log(`${raw}  ⇒  ${out}`); }
}
console.error(`${list.length} chuỗi, còn sót ${left}`);
