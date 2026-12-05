// Hai ngôn ngữ (Phase 10, U1): Tiếng Việt (gốc) / English.
//
// Không sửa từng câu trong code: mọi chữ hiện ra (giao diện, tên đồ / quái / NPC, tin từ server, nhật ký trận, chữ
// vẽ trên bản đồ) đi qua `tr()`. Câu được chuẩn hóa thành mẫu: TÊN (từ `names`) và SỐ thay bằng {0}, {1}… theo thứ tự,
// tra trong `t`, rồi điền lại (tên dịch theo `names`). Từ điển ở `/i18n/en.json`, sinh khóa bằng
// `scripts/i18n_extract.py`. Câu chưa có bản dịch thì giữ tiếng Việt (chỉ đổi những tên đã biết).
//
// Một MutationObserver dịch chữ mới chèn vào trang; tin chat của người chơi không dịch (`.chat-line` không phải tin
// hệ thống), ô nhập không dịch. Chọn ngôn ngữ trong Cài đặt (lưu ở trình duyệt), đổi thì tải lại trang.
//
// Bộ tên (DECISIONS "Bộ tên thay cho tên MU"): quản trị chọn cho cả server (`/api/names` → `pack`). Bộ "alt" đổi mọi tên
// gốc trong `/i18n/names_alt.json` thành tên mới, sau bước dịch (tiếng Việt: đổi thẳng; tiếng Anh: đổi tên tiếng Anh gốc
// lấy từ `en.json` và `en_terms`). Dữ liệu, server vẫn dùng tên gốc.
(function (root) {
  const KEY = 'hl-lang';
  let lang = 'vi';
  try { lang = localStorage.getItem(KEY) || 'vi'; } catch (e) { /* bộ nhớ trình duyệt bị chặn: tiếng Việt */ }
  const VI = /[À-ÖØ-öø-ỹĐđ]/;
  let dict = { names: {}, t: {} }, tokRe = null, tokRe2 = null, nameOnly = null, loose = {};
  const cache = new Map();
  // bộ tên: null = tên gốc; không thì {re, map} cho mỗi ngôn ngữ
  let alt = null;
  const altCache = new Map();
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function load(d) {
    dict = { names: d.names || {}, t: d.t || {} };
    const names = Object.keys(dict.names).sort((a, b) => b.length - a.length).map(reEsc);
    // tên chỉ khớp khi đứng riêng (không khớp giữa chữ, vd "Da" trong "Danh"); scripts/i18n_extract.py làm y như vậy
    const nm = names.length ? '(?<!\\p{L})(?:' + names.join('|') + ')(?!\\p{L})' : null;
    tokRe = new RegExp('(' + (nm ? nm + '|' : '') + '\\d+(?:[.,]\\d+)*)', 'gu');
    tokRe2 = new RegExp('(' + (nm ? nm + '|' : '') + '\\d+(?:[.,:/]\\d+)*)', 'gu');
    nameOnly = nm ? new RegExp(nm, 'gu') : null;
    // mẫu dự phòng: {n} nhận chữ bất kỳ (tên người chơi, bang…), xếp theo từ đầu tiên để tra nhanh
    loose = {};
    for (const [k, v] of Object.entries(dict.t)) {
      // chỉ mẫu có đủ chữ cố định (tránh mẫu ngắn như "{0} ở {1}" nuốt cả câu)
      // (mẫu chỉ một chỗ trống, vd "Bạn hạ {0}.", thì 4 chữ cái là đủ)
      const fixed = k.replace(/\{\d+\}|[^\p{L}]/gu, '').length;
      if (!/\{\d+\}/.test(k) || fixed < ((k.match(/\{\d+\}/g) || []).length === 1 ? 4 : 6)) continue;
      const first = k.split(/[\s{]/)[0] || '';
      const re = new RegExp('^' + k.split(/\{(\d+)\}/).map((p, i) => (i % 2 ? '(?<p' + p + '>.+?)' : reEsc(p))).join('') + '$');
      (loose[first] = loose[first] || []).push([re, v]);
    }
  }

  // dịch phần lõi (đã bỏ khoảng trắng / dấu ngăn ở hai đầu)
  function core(s) {
    const norm = s.replace(/\s+/g, ' ');
    let r = hit(norm, true);
    if (r != null) return r;
    // chú thích ngoặc nối thêm ở cuối ("… mỗi cấp thú (cấp 1).") : dịch câu chính và phần trong ngoặc riêng
    // (trước mẫu lỏng, để mẫu ngắn kiểu "Tấn công +{0}" không nuốt cả câu)
    const pa = norm.match(/^([\s\S]+?)\s\(([^()]{1,40})\)(\.?)$/);
    if (pa) {
      const b = hit(pa[2]);
      const a = b != null ? core(pa[1] + pa[3]) : null;
      // câu chính phải dịch trọn (còn chữ Việt thì để mẫu lỏng bên dưới thử cả câu)
      if (b != null && a !== pa[1] + pa[3] && !VI.test(a)) return (pa[3] ? a.replace(/\.$/, '') : a) + ' (' + (b != null ? b : core(pa[2])) + ')' + pa[3];
    }
    if ((r = hit(norm)) != null) return r;
    // cả câu trong ngoặc kép (lời NPC “…”): dịch phần trong
    const q = norm.match(/^([“"])([\s\S]+)([”"])$/);
    if (q) return q[1] + core(q[2]) + q[3];
    // mẫu không có dấu chấm cuối mà chữ hiện ra có (hoặc ngược lại)
    if (/[^.]\.$/.test(norm) && (r = hit(norm.slice(0, -1))) != null) return r.replace(/\.?$/, '.');
    if (/[^.!?…]$/.test(norm) && (r = hit(norm + '.')) != null) return r.replace(/\.$/, '');
    // nhiều câu ghép trong một khối chữ: dịch từng câu
    const parts = norm.split(/(?<=[.!?…])\s+(?=\S)/);
    if (parts.length > 1) return parts.map((p) => core(p)).join(' ');
    const bits = norm.split(/\s+·\s+/);
    if (bits.length > 1) return bits.map((p) => core(p)).join(' · ');
    // danh sách "A, B, C." mà mỗi mục đều có khóa (vd tên thành tựu mới)
    const cs = norm.replace(/\.$/, '').split(/,\s+/);
    if (cs.length > 1 && cs.every((x) => hit(x) != null)) return cs.map(hit).join(', ') + (/\.$/.test(norm) ? '.' : '');
    // "Tên: giá trị" — dịch hai vế riêng
    const kv = norm.match(/^([^:]{1,40}):\s(.+)$/);
    if (kv) return core(kv[1]) + ': ' + core(kv[2]);
    // biểu tượng / emoji đứng đầu hoặc cuối ("🥣 Lắc!", "Bà Tư 🤖"): dịch phần chữ, giữ biểu tượng
    const pre = norm.match(/^([^\p{L}\p{N}({[“"]+\s)([\s\S]+)$/u);
    if (pre) return pre[1] + core(pre[2]);
    const suf = norm.match(/^([\s\S]+?)(\s[^\p{L}\p{N})\]}”".!?…]+)$/u);
    if (suf) return core(suf[1]) + suf[2];
    // chưa có mẫu: ít nhất đổi các tên đã biết
    return nameOnly ? norm.replace(nameOnly, (x) => dict.names[x] || x) : norm;
  }

  // khớp đúng khóa / mẫu tên-số / mẫu dự phòng; không có thì null
  function hit(norm, exact) {
    if (dict.t[norm]) return dict.t[norm];
    if (dict.names[norm]) return dict.names[norm];
    const vals = [];
    const key = norm.replace(tokRe, (x) => { vals.push(x); return '{' + (vals.length - 1) + '}'; });
    const tpl = dict.t[key];
    if (tpl) return tpl.replace(/\{(\d+)\}/g, (m, i) => (vals[i] == null ? m : dict.names[vals[i]] || vals[i]));
    // giờ / phân số ("16:00", "0/1") là MỘT chỗ trống trong khóa trích từ code (`${…}`): thử gộp số liền nhau
    if (/\d[:/]\d/.test(norm)) {
      const v2 = [];
      const k2 = norm.replace(tokRe2, (x) => { v2.push(x); return '{' + (v2.length - 1) + '}'; });
      const t2 = dict.t[k2];
      if (t2) return t2.replace(/\{(\d+)\}/g, (m, i) => (v2[i] == null ? m : dict.names[v2[i]] || v2[i]));
    }
    if (exact) return null;
    // mẫu dự phòng khớp cả khối trước (câu mẫu có thể gồm nhiều câu, vd "Ối dồi ôi! {0} vừa chặt…"),
    // miễn chỗ trống không nuốt qua ranh giới câu
    const first = norm.split(/[\s{]/)[0] || '';
    for (const [re, v] of (loose[first] || []).concat(first ? loose[''] || [] : [])) {
      const m = norm.match(re);
      if (m && !Object.values(m.groups).some((g) => /[.!?…]\s/.test(g))) {
        return v.replace(/\{(\d+)\}/g, (x, i) => { const g = m.groups['p' + i]; return g == null ? x : tr(g); });
      }
    }
    return null;
  }

  // đổi tên theo bộ tên (một lượt, khóa dài trước, không khớp giữa chữ)
  function rename(s) {
    if (!alt || !s) return s;
    return s.replace(alt.re, (x) => alt.map[x] || x);
  }

  function tr(s) {
    if (!s) return s;
    if (alt) {
      if (altCache.has(s)) return altCache.get(s);
      const out = rename(lang === 'vi' || !tokRe ? s : tr0(s));
      if (altCache.size > 5000) altCache.clear();
      altCache.set(s, out);
      return out;
    }
    return tr0(s);
  }

  function tr0(s) {
    if (lang === 'vi' || !s || !tokRe) return s;
    // chữ không dấu (vd "Bang") chỉ dịch khi có đúng khóa
    if (!VI.test(s)) { const k = s.trim(); return dict.t[k] ? s.replace(k, dict.t[k]) : s; }
    if (cache.has(s)) return cache.get(s);
    const m = s.match(/^([\s·,:;]*)([\s\S]*?)([\s·,:;]*)$/);
    const out = m[1] + core(m[2]) + m[3];
    if (cache.size > 5000) cache.clear();
    cache.set(s, out);
    return out;
  }

  // ---------- Dịch trang ----------
  // ô chọn (select) vẫn dịch / đổi tên chữ của lựa chọn; chỉ chừa chữ người gõ
  const SKIP = 'script,style,textarea,input,.chat-line:not(.system),[data-notr]';
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const skip = (el) => !el || (el.closest && el.closest(SKIP));
  // chữ gợi ý / chú thích của ô nhập vẫn dịch (SKIP chặn `input` chỉ để không đụng giá trị người gõ)
  const SKIP_ATTR = 'script,style,.chat-line:not(.system),[data-notr]';
  const skipAttr = (el) => !el || (el.closest && el.closest(SKIP_ATTR));
  function text(n) {
    const v = n.nodeValue;
    if (!v || n.__hl === v || skip(n.parentElement)) return;
    const o = tr(v);
    n.__hl = o;
    if (o !== v) n.nodeValue = o;
  }
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && (alt || VI.test(v))) { const o = tr(v); if (o !== v) el.setAttribute(a, o); }
    }
  }
  function walk(node) {
    if (node.nodeType === 3) return text(node);
    if (node.nodeType !== 1) return;
    if (skip(node)) { if (!skipAttr(node)) attrs(node); return; }
    attrs(node);
    node.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => { if (!skipAttr(el)) attrs(el); });
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) text(t);
  }
  function start() {
    if (lang === 'vi' && !alt) return;
    if (lang !== 'vi') document.documentElement.lang = 'en';
    walk(document.body);
    // chữ vẽ trên bản đồ (canvas: tên bản đồ, NPC, quái, chợ…) cũng qua lớp dịch / bộ tên
    if (typeof CanvasRenderingContext2D !== 'undefined') {
      const C = CanvasRenderingContext2D.prototype;
      for (const f of ['fillText', 'strokeText', 'measureText']) {
        const o = C[f];
        C[f] = function (s, ...a) { return o.call(this, typeof s === 'string' && s ? tr(s) : s, ...a); };
      }
    }
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') attrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // hộp hỏi lại của trình duyệt
    const c = root.confirm, p = root.prompt;
    root.confirm = (msg) => c.call(root, tr(msg));
    root.prompt = (msg, d) => p.call(root, tr(msg), d);
  }

  // `?v=phiên_bản` (DECISIONS "Kỹ thuật F1–F3"): đổi từ điển thì trình duyệt tải bản mới, không dùng bản cũ trong cache
  const vq = typeof window !== 'undefined' && window.CLIENT_VERSION ? '?v=' + window.CLIENT_VERSION : '';
  // Tiếng Anh: nạp từ điển đồng bộ trước khi giao diện vẽ (một lần, ~100 KB, được trình duyệt lưu đệm).
  if (lang === 'en' && typeof XMLHttpRequest !== 'undefined') {
    try {
      const x = new XMLHttpRequest();
      x.open('GET', 'i18n/en.json' + vq, false);
      x.send();
      if (x.status === 200) load(JSON.parse(x.responseText));
    } catch (e) { lang = 'vi'; }
  }

  // Bộ tên của server: hỏi đồng bộ trước khi giao diện vẽ (như từ điển tiếng Anh)
  function loadAlt(d) {
    const map = {};
    const groups = Object.values(d.groups || {});
    for (const g of groups) {
      for (const [k, v] of Object.entries(g)) {
        if (lang === 'vi') map[k] = v[0];
        else {
          const en = dict.names[k] || dict.t[k];
          if (en) map[en] = v[1];
          map[k] = v[1];
        }
      }
    }
    if (lang !== 'vi') Object.assign(map, d.en_terms || {});
    const keys = Object.keys(map).filter((k) => k && map[k] !== k).sort((a, b) => b.length - a.length).map(reEsc);
    alt = keys.length ? { re: new RegExp('(?<![\\p{L}\\p{N}])(' + keys.join('|') + ')(?![\\p{L}\\p{N}])', 'gu'), map } : null;
  }
  if (typeof XMLHttpRequest !== 'undefined' && typeof location !== 'undefined') {
    try {
      const x = new XMLHttpRequest();
      x.open('GET', '/api/names', false);
      x.send();
      if (x.status === 200 && JSON.parse(x.responseText).pack === 'alt') {
        const y = new XMLHttpRequest();
        y.open('GET', 'i18n/names_alt.json' + vq, false);
        y.send();
        if (y.status === 200) loadAlt(JSON.parse(y.responseText));
      }
    } catch (e) { alt = null; }
  }

  const I18N = {
    get lang() { return lang; },
    get pack() { return alt ? 'alt' : 'mu'; },
    loadAlt,
    tr,
    load,
    set(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* không lưu được: chỉ đổi lần này */ } location.reload(); },
  };
  root.I18N = I18N;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { tr: (s) => { lang = 'en'; return tr(s); }, load };
})(typeof window !== 'undefined' ? window : globalThis);
