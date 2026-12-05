/* Hình nhân vật LPC (DECISIONS "Hình nhân vật LPC"): ghép từng lớp từ assets/lpc (scripts/lpc/build.py).
 * `look` do server gửi (Engine.look): { cls, body: 'm' | 'f', base: [mảnh], hair, beard, helm, armor: [mảnh], pants,
 * gloves, boots, cloak, weapon, shield, attack, wing, pet, aura } — mỗi mảnh là khóa trong assets/lpc/parts.json:
 * danh sách lớp { z, f: file, a: { hoạt ảnh: [y, cỡ khung, số khung] } } (hàng: lên, trái, xuống, phải). Lớp vẽ theo z.
 *
 * Doll.draw(ctx, look, x, y, size, anim, dir, frame) vẽ một khung (ô 64 của LPC vẽ vào (x, y, size, size); khung lớn
 *   128 / 192 của vũ khí căn giữa theo nhân vật); trả false khi ảnh chưa tải xong.
 * Doll.canvas(look) / url(look) / src(look): hình tĩnh 48×48 nhìn xuống, cắt sát đầu tới chân (hồ sơ, Quanh đây,
 *   màn trận, VS…).
 * Doll.npc(tên hình NPC) → look của NPC; Doll.gearOn() / animOn(): Cài đặt (máy này) "Hình nhân vật theo đồ đang mặc"
 *   (`hl-doll-gear`, tắt: mỗi lớp mặc bộ đặc trưng) và "Nhân vật chuyển động" (`hl-doll-anim`, tắt: đứng yên nhìn xuống).
 * Tải xong ảnh / parts.json thì gọi các hàm đăng ký bằng Doll.onReady để vẽ lại. */
(function () {
  const FALLBACK = 'assets/monsters/hero.png';
  const DIRS = { up: 0, left: 1, down: 2, right: 3 };
  const images = {}, done = {}, urls = {};
  const listeners = [];
  let notifyTimer = null, data = null;
  const notify = () => { if (!notifyTimer) notifyTimer = setTimeout(() => { notifyTimer = null; listeners.forEach((f) => f()); }, 30); };
  fetch('assets/lpc/parts.json' + (window.CLIENT_VERSION ? '?v=' + window.CLIENT_VERSION : '')).then((r) => r.json()).then((d) => { data = d; notify(); }).catch(() => {});

  const pref = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : v; } catch (e) { return def; } };
  const gearOn = () => pref('hl-doll-gear', '1') !== '0';
  const animOn = () => pref('hl-doll-anim', '1') !== '0';

  // tắt "mặc theo đồ": bộ đặc trưng của lớp (giữ cánh, thú, hào quang)
  function eff(look) {
    if (!look || gearOn() || !data || !data.signature[look.cls]) return look;
    return { ...data.signature[look.cls], wing: look.wing, pet: look.pet, aura: look.aura };
  }
  const partsOf = (l) => (l ? [...(l.base || []), l.cloak, l.boots, l.pants, ...(l.armor || []), l.gloves, l.hair, l.beard, l.helm, l.weapon, l.shield] : []).filter(Boolean);
  // các lớp của look, theo z
  const layerCache = {};
  let byLook = new WeakMap(); // look (cùng đối tượng giữa các khung) → lớp: khỏi ghép khóa mỗi khung
  function layers(look) {
    if (look && typeof look === 'object') { const c = byLook.get(look); if (c) return c; }
    const l = eff(look);
    const ps = partsOf(l), k = ps.join('|');
    if (layerCache[k]) return layerCache[k];
    if (!data) return null;
    const out = [];
    for (const p of ps) for (const lay of data.parts[p] || []) out.push({ ...lay, p });
    out.sort((a, b) => a.z - b.z);
    out.key = k;
    layerCache[k] = out;
    if (look && typeof look === 'object') byLook.set(look, out);
    return out;
  }
  // Cánh (DECISIONS "Cánh: bay lơ lửng, cánh ánh sáng"): không còn hình cánh ghép vào nhân vật. Cấp 1: bay lơ lửng + vòng
  // sáng dưới chân; cấp 2: thêm đôi cánh ánh sáng trong suốt màu lớp; cấp 3: cánh to, sáng hơn + hạt sáng bay quanh.
  // Trên bản đồ `fly()` vẽ mượt ở độ phân giải màn hình (nhấp nhô, cánh vỗ); hình tĩnh 32px (hồ sơ, chọn nhân vật, màn trận)
  // vẽ một khung cố định trong `canvas()`.
  const LIGHT = { dk: [255, 110, 80], dw: [120, 160, 255], elf: [255, 215, 90], mg: [190, 130, 255] };
  // nhân vật nam (Kiếm Sĩ, Phù Thủy, Đấu Sĩ): cánh sẫm màu (thân cánh tối, viền sáng màu lớp, gân tối); Tiên Nữ cánh ánh sáng
  const DARK = { dk: [70, 8, 10], dw: [12, 18, 58], mg: [38, 8, 58] };
  // nửa cánh (đơn vị: 1 = 1/32 hình nhân vật), gốc ở lưng
  const WING_PTS = [[1, 0.5], [6.5, -5.5], [11.5, -7.5], [14.5, -4.5], [12.5, 0], [10, 3], [6.5, 5], [2, 3.5]];
  function lightWings(g, x, y, s, flap, rgb, alpha, dark) {
    const [r, gg, b] = rgb;
    g.save();
    g.shadowColor = `rgba(${r}, ${gg}, ${b}, 0.9)`;
    g.shadowBlur = 6 * s;
    for (const side of [-1, 1]) {
      g.beginPath();
      WING_PTS.forEach(([ax, ay], i) => {
        const px = x + side * ax * s, py = y + (ay - flap * (ax / 14.5) * 7) * s;
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      });
      g.closePath();
      const grd = g.createLinearGradient(x, y, x + side * 14 * s, y - 6 * s);
      if (dark) {
        // thân cánh sẫm gần như đặc, đầu cánh ngả màu lớp; viền sáng màu lớp
        const [dr, dg, db] = dark, a = Math.min(1, alpha + 0.3);
        grd.addColorStop(0, `rgba(${dr >> 1}, ${dg >> 1}, ${db >> 1}, ${a})`);
        grd.addColorStop(0.6, `rgba(${dr}, ${dg}, ${db}, ${a})`);
        grd.addColorStop(1, `rgba(${(dr + r) >> 1}, ${(dg + gg) >> 1}, ${(db + b) >> 1}, ${a * 0.85})`);
      } else {
        grd.addColorStop(0, `rgba(${r}, ${gg}, ${b}, ${alpha})`);
        grd.addColorStop(1, `rgba(${Math.min(255, r + 80)}, ${Math.min(255, gg + 80)}, ${Math.min(255, b + 80)}, ${alpha * 0.55})`);
      }
      g.fillStyle = grd;
      g.fill();
      if (dark) {
        g.shadowBlur = 3 * s;
        g.strokeStyle = `rgba(${r}, ${gg}, ${b}, ${Math.min(1, alpha + 0.2)})`;
        g.lineWidth = Math.max(0.6, 0.6 * s);
        g.stroke();
      }
      // gân cánh
      g.shadowBlur = 0;
      g.strokeStyle = dark ? `rgba(0, 0, 0, ${alpha})` : `rgba(255, 255, 255, ${alpha * 0.6})`;
      g.lineWidth = Math.max(0.5, 0.5 * s);
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(x + side * s, y + s);
        g.lineTo(x + side * (7.5 + k * 2.5) * s, y + (-5 + k * 3 - flap * 4) * s);
        g.stroke();
      }
      g.shadowBlur = 6 * s;
    }
    g.restore();
  }
  function footRing(g, x, y, s, rgb, a) {
    const [r, gg, b] = rgb;
    g.save();
    g.shadowColor = `rgba(${r}, ${gg}, ${b}, 1)`;
    g.shadowBlur = 5 * s;
    g.strokeStyle = `rgba(${r}, ${gg}, ${b}, ${a})`;
    g.lineWidth = 1.2 * s;
    g.beginPath(); g.ellipse(x, y, 9 * s, 3 * s, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = `rgba(${r}, ${gg}, ${b}, ${a * 0.25})`;
    g.fill();
    g.restore();
  }
  // hình tĩnh 48×48 (khung LPC cắt từ (8, 12): chân ở y≈50, lưng ở y≈22): vòng sáng dưới chân, cấp 2+ cánh sau lưng
  function drawWing(g, wing) {
    const rgb = LIGHT[wing.cls] || LIGHT.dk;
    footRing(g, 24, 46, 1.2, rgb, 0.8);
    if (wing.tier >= 2) lightWings(g, 24, 24, wing.tier >= 3 ? 1.35 : 1.15, 0.3, rgb, wing.tier >= 3 ? 0.7 : 0.55, DARK[wing.cls]);
  }

  /** Bản đồ: vẽ cánh / vòng chân / hạt sáng quanh nhân vật đứng ở ô (px, py) cỡ ô `size` (= TILE), trả độ nhấp nhô (âm:
   * lên trên) để vẽ nhân vật lệch theo. Gọi trước khi vẽ hình nhân vật (cánh nằm sau); `fx` tắt thì đứng yên, không hạt.
   * Hình LPC cao ~1 ô (khung 64 vẽ 42px): lưng cách chân ~19px (ô 32). */
  function fly(g, look, px, py, size, t, fx) {
    const w = look && look.wing;
    if (!w) return 0;
    const s = size / 32, rgb = LIGHT[w.cls] || LIGHT.dk;
    const bob = fx ? -(0.5 + 0.5 * Math.sin(t / 520)) * 3 * s : -1.5 * s;
    const cx = px + size / 2;
    footRing(g, cx, py + size - 2 * s, s * (1.1 + (w.tier >= 3 ? 0.15 : 0)), rgb, fx ? 0.65 + 0.25 * Math.sin(t / 400) : 0.8);
    if (w.tier >= 2) {
      const flap = fx ? Math.sin(t / 330) * 0.35 : 0.2;
      lightWings(g, cx, py + size - 20 * s + bob, s * (w.tier >= 3 ? 1.45 : 1.15), flap, rgb, w.tier >= 3 ? 0.7 : 0.55, DARK[w.cls]);
    }
    const n = fx ? (w.tier >= 3 ? 8 : w.tier >= 2 ? 4 : 3) : 0;
    const [r, gg, b] = rgb;
    for (let i = 0; i < n; i++) {
      const k = ((t / 1500) + i / n) % 1, xx = cx + Math.sin(i * 2.3 + t / 700) * 11 * s;
      g.fillStyle = `rgba(${r}, ${gg}, ${b}, ${0.9 * (1 - k)})`;
      g.beginPath(); g.arc(xx, py + size - 4 * s - k * 30 * s, 1.4 * s, 0, Math.PI * 2); g.fill();
    }
    return bob;
  }

  // Ảnh lớp tải hỏng (mạng chập chờn, điện thoại vừa mở lại app): thử lại sau RETRY ms; hết lượt thì
  // bỏ lớp đó (vẫn thấy các lớp còn lại).
  const RETRY = [1000, 3000, 8000];
  const failed = {};
  const tries = {};
  function image(file) {
    if (!images[file]) {
      const im = new Image();
      im.onload = notify;
      im.onerror = () => {
        const n = tries[file] || 0;
        tries[file] = n + 1;
        if (n < RETRY.length) setTimeout(() => { delete images[file]; image(file); }, RETRY[n]);
        else { failed[file] = true; frames.clear(); notify(); }
      };
      im.src = 'assets/lpc/' + file + (tries[file] ? '?r=' + tries[file] : '');
      images[file] = im;
    }
    return images[file];
  }
  // đủ ảnh các lớp chưa (gọi tải mọi lớp cùng lúc, không dừng ở lớp chưa xong đầu tiên)
  function ready(ls) {
    if (!ls) return false;
    let ok = true;
    for (const lay of ls) {
      if (failed[lay.f]) continue;
      const im = image(lay.f);
      if (!(im.complete && im.naturalWidth)) ok = false;
    }
    return ok;
  }

  // Khung đã ghép (mọi lớp → một tấm, theo độ nét của canvas đích): mỗi nhân vật / NPC một lần drawImage mỗi khung hình
  // thay vì 8–12 lớp (Làng đông NPC: vẽ lớp chiếm ~3/4 thời gian vẽ bản đồ). Giữ tối đa FRAMES_MAX tấm, bỏ tấm cũ nhất.
  const frames = new Map();
  const FRAMES_MAX = 400;
  function paint(g, ls, x, y, size, anim, row, frame) {
    const k = size / 64;
    // mảnh có hoạt ảnh này (vd vũ khí khi chém): bỏ các lớp khác của mảnh đó (lớp đi), không vẽ hai thanh kiếm
    const has = ls.has || (ls.has = {});
    const own = has[anim] || (has[anim] = new Set(ls.filter((l) => l.a[anim]).map((l) => l.p)));
    for (const lay of ls) {
      if (failed[lay.f]) continue;
      let a = lay.a[anim], fr = frame;
      if (!a) {
        if (own.has(lay.p)) continue;
        a = lay.a.walk; fr = 0;
      }
      if (!a) continue;
      const [y0, fs, n] = a, col = Math.min(fr, n - 1), off = (64 - fs) / 2 * k;
      g.drawImage(image(lay.f), col * fs, y0 + row * fs, fs, fs, x + off, y + off, fs * k, fs * k);
    }
  }
  // khung lớn nhất của các lớp vẽ ở hoạt ảnh này (vũ khí 128 / 192 tràn ra ngoài ô 64)
  function reach(ls, anim) {
    const r = ls.reach || (ls.reach = {});
    if (r[anim] == null) r[anim] = Math.max(64, ...ls.map((l) => (l.a[anim] || l.a.walk || [0, 64])[1]));
    return r[anim];
  }

  /** Vẽ một khung: ô 64 của LPC vào (x, y, size, size). Lớp không có hoạt ảnh đó (vd khiên khi bắn) thì dùng khung đi. */
  function draw(g, look, x, y, size, anim, dir, frame) {
    const ls = layers(look);
    if (!ready(ls)) return false;
    const row = DIRS[dir] != null ? DIRS[dir] : 2;
    const t = g.getTransform ? g.getTransform() : null, sc = t ? Math.hypot(t.a, t.b) || 1 : 1;
    const pad = ((reach(ls, anim) - 64) / 2) * (size / 64), W = size + 2 * pad;
    const ck = `${ls.key}#${anim}#${row}#${frame}#${size}#${sc}`;
    let c = frames.get(ck);
    if (c) { frames.delete(ck); frames.set(ck, c); } else {
      c = document.createElement('canvas');
      c.width = c.height = Math.ceil(W * sc);
      const cg = c.getContext('2d');
      cg.imageSmoothingEnabled = false;
      cg.setTransform(sc, 0, 0, sc, 0, 0);
      paint(cg, ls, pad, pad, size, anim, row, frame);
      frames.set(ck, c);
      if (frames.size > FRAMES_MAX) frames.delete(frames.keys().next().value);
    }
    g.drawImage(c, 0, 0, c.width, c.height, x - pad, y - pad, c.width / sc, c.height / sc);
    return true;
  }

  const wingKey = (look) => (look && look.wing ? `wing:${look.wing.cls}:${look.wing.tier}` : '');
  const key = (look) => partsOf(eff(look)).join('|') + wingKey(look);

  // hình tĩnh: khung 64 nhìn xuống cắt sát 48×48 (đầu tới chân, `CROP`) cho hồ sơ, Quanh đây, chọn nhân vật, màn trận
  const CROP = [8, 12];
  function canvas(look) {
    const k = key(look);
    if (done[k]) return done[k];
    const c = document.createElement('canvas');
    c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    if (look && look.wing) drawWing(g, look.wing);
    if (!draw(g, look, -CROP[0], -CROP[1], 64, 'walk', 'down', 0)) return null;
    done[k] = c;
    return c;
  }

  function url(look) {
    const k = key(look);
    if (urls[k]) return urls[k];
    const c = canvas(look);
    if (!c) return FALLBACK;
    urls[k] = c.toDataURL();
    return urls[k];
  }

  // Thuộc tính `src` cho <img> hình nhân vật: ảnh lớp chưa tải xong thì tạm hình mặc định và đánh dấu `data-doll`,
  // tải xong thì `fix()` tự thay đúng hình (danh sách Quanh đây, hồ sơ… không vẽ lại cả trang).
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  function src(look) {
    const u = url(look);
    return u === FALLBACK ? `src="${u}" data-doll="${esc(JSON.stringify(look || {}))}"` : `src="${u}"`;
  }
  function fix() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('img[data-doll]').forEach((im) => {
      let look;
      try { look = JSON.parse(im.dataset.doll); } catch (e) { return; }
      const u = url(look);
      if (u !== FALLBACK) { im.src = u; im.removeAttribute('data-doll'); }
    });
  }
  listeners.push(fix);

  // Cài đặt vừa đổi: bỏ ảnh đã ghép (hình tĩnh, lớp) để vẽ lại theo cài đặt mới
  function prefsChanged() {
    for (const o of [done, urls, layerCache]) for (const k of Object.keys(o)) delete o[k];
    frames.clear();
    byLook = new WeakMap();
    notify();
  }
  const npcs = {};
  const npc = (id) => (data && data.npcs[id] ? npcs[id] || (npcs[id] = { ...data.npcs[id], base: data.npcs[id].parts }) : null);

  window.Doll = { canvas, url, src, fix, fly, draw, npc, gearOn, animOn, prefsChanged, loaded: () => !!data, onReady: (f) => listeners.push(f) };
})();
