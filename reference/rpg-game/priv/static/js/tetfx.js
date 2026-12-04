/* Sòng bài chế độ Tết (DECISIONS "Sòng bài: chế độ Tết"): hiệu ứng dùng chung cho Tiến Lên và Xì Dách.
 * Chỉ là hình / tiếng: pháo hoa, pháo giấy, bao lì xì bung, heo đất vỡ, vệt hoa mai, chữ Phát tài, hoa rơi, câu đối.
 * Bật khi sảnh / bàn báo `tet.on` (server quyết, quản trị bật / tắt / tự động theo ngày). Mọi hiệu ứng nằm trong một lớp
 * riêng trên body (vẽ lại bàn không xóa). Máy chọn "giảm chuyển động" thì bỏ hoa rơi và rút gọn hạt. */
(function () {
  'use strict';
  // Tiền viết tắt dùng chung cho sòng (anh yêu cầu 2026-11-21): 950 · 100.38k · 1.15M · 2.5B (làm tròn 2 số lẻ, bỏ số 0 thừa)
  window.Money = {
    short(n) {
      if (n == null || isNaN(n)) return '—';
      const a = Math.abs(n), sg = n < 0 ? '-' : '';
      const f = (x) => String(Math.round(x * 100) / 100);
      return sg + (a >= 1e9 ? f(a / 1e9) + 'B' : a >= 1e6 ? f(a / 1e6) + 'M' : a >= 1e3 ? f(a / 1e3) + 'k' : String(Math.round(a)));
    },
    signed(n) { return (n > 0 ? '+' : '') + window.Money.short(n); },
  };
  const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const sound = (n) => { try { window.Sound && window.Sound.play(n); } catch (e) { /* bỏ qua */ } };
  const T = { on: false, info: null };

  function layer() {
    let l = document.getElementById('tet-fx-layer');
    if (!l) { l = document.createElement('div'); l.id = 'tet-fx-layer'; document.body.appendChild(l); }
    return l;
  }
  const centreOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; };

  // hạt bay tỏa ra rồi rơi theo trọng lực, mờ dần
  function burst(x, y, items, n, opt) {
    const o = Object.assign({ spread: 140, up: 120, dur: 1100, size: 22 }, opt || {});
    const k = reduce() ? Math.min(n, 6) : n;
    for (let i = 0; i < k; i++) {
      const el = document.createElement('span');
      el.className = 'tet-p';
      const it = items[i % items.length];
      if (it.startsWith('#')) { el.style.background = it; el.classList.add('dot'); } else el.textContent = it;
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.fontSize = o.size + 'px';
      layer().appendChild(el);
      const a = Math.random() * Math.PI * 2, d = o.spread * (0.4 + Math.random() * 0.6);
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d - o.up * Math.random();
      el.animate([
        { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.2}px), calc(-50% + ${dy + 120}px)) scale(0.8) rotate(${Math.random() * 720}deg)`, opacity: 0 },
      ], { duration: o.dur * (0.8 + Math.random() * 0.4), easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => el.remove();
      setTimeout(() => el.remove(), o.dur * 1.4);
    }
  }

  // chữ lớn nhảy lên rồi tan
  function text(x, y, str, cls) {
    const el = document.createElement('div');
    el.className = 'tet-text ' + (cls || '');
    el.textContent = str;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    layer().appendChild(el);
    el.animate([
      { transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0 },
      { transform: 'translate(-50%,-80%) scale(1.25)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-140%) scale(0.9)', opacity: 0 },
    ], { duration: 1800, easing: 'ease-out' }).onfinish = () => el.remove();
    setTimeout(() => el.remove(), 2200);
  }

  const COLORS = ['#ffd35a', '#ff4d4d', '#ff9f1c', '#ffe8a3', '#ff6fb5', '#7cf0ff'];
  // pháo hoa: vài chùm nổ ở nửa trên của vùng
  function fireworks(el, n) {
    if (!el) return;
    const { r } = centreOf(el);
    const shots = reduce() ? 1 : (n || 4);
    for (let i = 0; i < shots; i++) {
      setTimeout(() => {
        const x = r.left + r.width * (0.2 + Math.random() * 0.6), y = r.top + r.height * (0.15 + Math.random() * 0.35);
        const c = COLORS[Math.floor(Math.random() * COLORS.length)];
        burst(x, y, [c, c, '#fff', COLORS[(i + 2) % COLORS.length]], 22, { spread: 110, up: 20, dur: 1300, size: 6 });
        sound('firework');
      }, i * 420);
    }
  }

  // pháo giấy đỏ vàng rơi từ trên xuống
  function confetti(el) {
    const r = el ? el.getBoundingClientRect() : { left: 0, width: innerWidth, top: 0 };
    const k = reduce() ? 8 : 40;
    for (let i = 0; i < k; i++) {
      const p = document.createElement('span');
      p.className = 'tet-confetti';
      p.style.left = (r.left + Math.random() * r.width) + 'px';
      p.style.top = (r.top - 10) + 'px';
      p.style.background = ['#d62828', '#ffd35a', '#ff9f1c', '#ffe8a3'][i % 4];
      layer().appendChild(p);
      const dx = (Math.random() - 0.5) * 120, dy = 260 + Math.random() * 260;
      p.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }],
        { duration: 1600 + Math.random() * 1200, delay: Math.random() * 400, easing: 'ease-in' }).onfinish = () => p.remove();
      setTimeout(() => p.remove(), 3400);
    }
  }

  const fx = {
    // Tới trắng / ăn lớn: pháo hoa + pháo giấy + trống
    bigWin(el, label) {
      if (!T.on || !el) return;
      fireworks(el, 4); confetti(el); sound('drum');
      if (label) { const c = centreOf(el); text(c.x, c.y, label); }
    },
    // Chặt heo: heo đất vỡ, đồng xu văng
    piggy(el) {
      if (!T.on || !el) return;
      const c = centreOf(el);
      burst(c.x, c.y, ['🐷', '🪙', '🪙', '💰', '🪙', '✨'], 14, { spread: 120, up: 90, size: 22 });
      text(c.x, c.y - 30, 'Chặt heo!', 'red');
      sound('coin');
    },
    // Xì bàng / xì dách: bao lì xì bung ra từ ghế, "Phát tài!"
    lucky(el, label) {
      if (!T.on || !el) return;
      const c = centreOf(el);
      burst(c.x, c.y, ['🧧', '🪙', '🧧', '✨', '🌸'], 12, { spread: 110, up: 110, size: 22 });
      text(c.x, c.y - 30, label || 'Phát tài!');
      sound('drum');
    },
    // vệt hoa mai theo lá bài đang bay
    petal(x, y) {
      if (!T.on || reduce()) return;
      burst(x, y, ['🌼', '🌸'], 1, { spread: 30, up: 0, dur: 900, size: 12 });
    },
    // ném đồ Tết tới nơi: pháo tép nổ lép bép
    landed(el, itemId) {
      if (!T.on || !el) return;
      const c = centreOf(el);
      if (itemId === 'phao_tep') { burst(c.x, c.y, ['💥', '✨', '#ffd35a', '#ff4d4d'], 16, { spread: 70, up: 40, size: 16 }); sound('firecracker'); }
      if (itemId === 'quyt') burst(c.x, c.y, ['🍊', '✨'], 6, { spread: 60, up: 60, size: 16 });
    },
    // lì xì thật: bao đỏ bay từ ghế gửi tới ghế nhận, tới nơi bung xu + số vàng
    lixi(fromEl, toEl, amount, done) {
      if (!fromEl || !toEl) { if (done) done(); return; }
      const a = centreOf(fromEl), b = centreOf(toEl);
      const el = document.createElement('div');
      el.className = 'tet-lixi'; el.textContent = '🧧';
      el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
      layer().appendChild(el);
      const dx = b.x - a.x, dy = b.y - a.y, lift = -Math.max(70, Math.hypot(dx, dy) * 0.4);
      const fin = () => {
        if (!el.isConnected) return;
        el.remove();
        burst(b.x, b.y, ['🪙', '🪙', '✨', '🧧'], 12, { spread: 90, up: 80, size: 18 });
        text(b.x, b.y - 24, '+' + Number(amount).toLocaleString('vi-VN'), 'gold');
        sound('coin');
        if (done) done();
      };
      el.animate([
        { transform: 'translate(-50%,-50%) scale(0.6)' },
        { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 + lift}px)) scale(1.6) rotate(-12deg)`, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1)` },
      ], { duration: 900, easing: 'ease-in-out' }).onfinish = fin;
      setTimeout(fin, 1200);
      sound('drum');
    },
  };

  // Lớp Tết cho một khung sòng (root): dataset, hoa rơi, câu đối, dải chúc
  const PETAL_KEY = 'hl-tet-petals';
  const petalsOn = () => { try { return localStorage.getItem(PETAL_KEY) !== 'off'; } catch (e) { return true; } };
  function decorate(root) {
    if (root) root.dataset.tet = T.on ? '1' : '';
    let deco = document.getElementById('tet-deco');
    if (!T.on) { if (deco) deco.remove(); return; }
    if (!deco) {
      deco = document.createElement('div');
      deco.id = 'tet-deco';
      deco.className = 'tet-deco';
      deco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(deco);
    }
    const i = T.info || {};
    const c = i.couplet || ['', ''];
    const petals = petalsOn() && !reduce() ? Array.from({ length: 14 }, (_, k) => `<span class="tet-petal" style="left:${(k * 37) % 100}%;animation-delay:${(k * 0.9) % 9}s;animation-duration:${9 + (k % 5)}s">${k % 3 ? '🌸' : '🌼'}</span>`).join('') : '';
    const html = `<div class="tet-couplet left">${c[0]}</div><div class="tet-couplet right">${c[1]}</div><div class="tet-lantern l">🏮</div><div class="tet-lantern r">🏮</div><div class="tet-petals">${petals}</div>`;
    if (deco.dataset.k !== html) { deco.innerHTML = html; deco.dataset.k = html; }
  }
  // dải chúc Tết chạy chữ (đặt ở sảnh)
  function banner() {
    if (!T.on) return '';
    const i = T.info || {};
    const g = (i.greetings || []).join(' · ');
    return `<div class="tet-banner"><span class="tet-banner-run">🏮 ${i.year || 'Chúc mừng năm mới'} · ${g} 🏮</span></div>`;
  }
  // nút bật / tắt hoa rơi (lưu ở máy)
  const petalBtn = (attr) => (T.on ? `<button class="btn" ${attr}="petals" title="Hoa rơi: ${petalsOn() ? 'bật' : 'tắt'}">${petalsOn() ? '🌸' : '🚫'}</button>` : '');
  function togglePetals() { try { localStorage.setItem(PETAL_KEY, petalsOn() ? 'off' : 'on'); } catch (e) { /* không lưu được */ } }

  // mục Tết (quản trị bật / tắt từng mục; chỉ chạy khi đang Tết): village, countdown, bots, map_fx, player_fx, screens,
  // cards, music
  // Quản trị → 🧧 Xem trước Tết: chỉ máy này bật mọi hiệu ứng (localStorage, không đổi gì trên server)
  const preview = () => { try { return localStorage.getItem('hl_tet_preview') === '1'; } catch (e) { return false; } };
  const feature = (name) => !!(T.info && (preview() || (T.on && (!T.info.features || T.info.features[name] !== false))));
  // giờ server (đồng hồ máy người chơi có thể sai): lệch = giờ server lúc gửi − giờ máy lúc nhận
  let skew = 0;
  const serverNow = () => Date.now() + skew;

  // Giao thừa: đồng hồ đếm ngược trên đầu màn hình (trước giao thừa `countdown_hours` giờ), 0h thì pháo hoa khắp màn hình
  let fwUntil = 0, fwTimer = null;
  function giaoThua(seconds) {
    fwUntil = Date.now() + seconds * 1000;
    const i = T.info || {};
    const body = { getBoundingClientRect: () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }) };
    text(innerWidth / 2, innerHeight * 0.3, `🎆 Chúc mừng năm mới ${(i.year || '').replace(/^Xuân\s*/, '')}! 🎆`);
    confetti(null);
    sound('drum');
    // mục music: nhạc Tết + tràng pháo tép lúc giao thừa
    if (feature('music')) { sound('tet_jingle'); for (let k = 1; k <= 6; k++) setTimeout(() => sound('firecracker'), 800 + k * 700); }
    clearInterval(fwTimer);
    fwTimer = setInterval(() => {
      if (Date.now() > fwUntil) { clearInterval(fwTimer); fwTimer = null; return; }
      fireworks(body, 2);
    }, 1300);
    fireworks(body, 3);
  }
  function tickCountdown() {
    let el = document.getElementById('tet-countdown');
    const i = T.info;
    const gt = i && i.giao_thua ? Date.parse(i.giao_thua) : NaN;
    if (!feature('countdown') || !isFinite(gt)) { if (el) el.remove(); return; }
    const now = serverNow(), left = gt - now, fwMs = (i.fireworks_seconds || 60) * 1000;
    // vào game lúc pháo hoa đang bắn thì vẫn được xem phần còn lại
    if (left <= 0 && left > -fwMs) {
      if (el) el.remove();
      if (!fwTimer && Date.now() > fwUntil) giaoThua(Math.ceil((fwMs + left) / 1000));
      return;
    }
    if (left <= 0 || left > (i.countdown_hours || 24) * 3600 * 1000) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'tet-countdown'; el.setAttribute('role', 'timer'); document.body.appendChild(el); }
    const s = Math.floor(left / 1000), hh = String(Math.floor(s / 3600)).padStart(2, '0'), mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
    el.textContent = `🧨 Giao thừa còn ${hh}:${mm}:${ss}`;
    el.classList.toggle('soon', left < 60000);
  }
  setInterval(tickCountdown, 1000);

  // Tết, mục player_fx (DECISIONS "Tết: không khí, hiệu ứng, giao diện"): lên cấp / chuyển sinh / hạ trùm → pháo giấy, chữ
  // Phúc / Lộc / Xuân bay lên, bao lì xì bung, tiếng pháo tép
  const WORDS = { level: ['Lộc', 'Phúc', 'An Khang'], rebirth: ['Xuân', 'Vạn Sự Như Ý'], boss: ['Phúc', 'Đại Cát', 'Phát Tài'] };
  function playerFx(kind) {
    if (!feature('player_fx')) return;
    const w = WORDS[kind] || WORDS.level, word = w[Math.floor(Math.random() * w.length)];
    const x = innerWidth / 2, y = innerHeight * 0.42;
    confetti(null);
    burst(x, y, ['🧧', '🌸', '🌼', '✨', '#ffd35a', '#d62828'], kind === 'level' ? 14 : 24, { spread: 160, up: 140, size: 20 });
    setTimeout(() => text(x, y - 40, `🌸 ${word} 🌸`, 'gold'), 250);
    sound('firecracker');
  }
  // màn chuyển cảnh qua cổng: đèn lồng / bao lì xì lướt ngang màn hình
  function portal() {
    if (!feature('player_fx') || reduce()) return;
    const k = 7;
    for (let i = 0; i < k; i++) {
      const el = document.createElement('span');
      el.className = 'tet-p';
      el.textContent = i % 2 ? '🧧' : '🏮';
      el.style.left = '-40px'; el.style.top = (innerHeight * (0.15 + 0.7 * (i / k))) + 'px'; el.style.fontSize = '26px';
      layer().appendChild(el);
      el.animate([{ transform: 'translate(0, 0) rotate(-10deg)', opacity: 0 }, { opacity: 1, offset: 0.15 },
        { transform: `translate(${innerWidth + 80}px, ${(Math.random() - 0.5) * 60}px) rotate(10deg)`, opacity: 0 }],
        { duration: 900, delay: i * 60, easing: 'ease-in-out' }).onfinish = () => el.remove();
      setTimeout(() => el.remove(), 1400);
    }
  }

  Object.assign(fx, {
    playerFx, portal,
    set(info) {
      T.info = info || null; T.on = !!(info && (info.on || preview()));
      if (info && info.server_now) skew = info.server_now - Date.now();
      if (info && info.lion_left > 0) T.lionUntil = Date.now() + info.lion_left;
      tickCountdown();
    },
    feature, giaoThua, decorate, banner, petalBtn, togglePetals,
    // quản trị mở múa lân ngay (`tet_lion`): buổi múa ms mili giây tính từ bây giờ
    lion(ms) { T.lionUntil = Date.now() + (ms || 0); },
  });
  // on / info đọc trực tiếp trạng thái (Object.assign chỉ chép giá trị lúc gán, nên dùng defineProperty)
  // hiệu ứng thô, không phụ thuộc chế độ Tết (Bầu Cua dùng quanh năm khi mở)
  fx.raw = { burst, text, confetti, fireworks, centreOf };
  Object.defineProperty(fx, 'on', { get: () => T.on });
  Object.defineProperty(fx, 'info', { get: () => T.info });
  Object.defineProperty(fx, 'lionUntil', { get: () => T.lionUntil || 0 });
  window.TetFx = fx;
  // trang tải sẵn chế độ Tết (NPC chào Tết)
  try { const t = window.GAME_DATA && window.GAME_DATA.RULES && window.GAME_DATA.RULES.tet; if (t) window.TetFx.set(t); } catch (e) { /* bỏ qua */ }
})();
