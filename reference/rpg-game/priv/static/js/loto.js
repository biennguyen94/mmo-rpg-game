/* Lô tô kiểu Việt Nam (DECISIONS "Lô tô"): trò Tết trong sòng bài (Menu → Sòng bài, tab 🎱 Lô tô), quản trị mở hoặc theo lịch Tết.
 * Tờ dò 9 hàng × 9 cột, người hô rút số 1–90 kèm câu hô; đủ 5 số một hàng là kinh. Server quyết hết: client chỉ gửi ý định
 * (mở bán, mua tờ, sẵn sàng, KINH!, tự dò / dò tay) và vẽ: quả số lăn ra, bảng 90 số sáng dần, tờ của mình, nhãn Chờ, pháo hoa.
 * Dò tay: ô mình bấm chỉ lưu trên máy (server vẫn kiểm kinh theo số đã hô). Đọc to bằng giọng của trình duyệt (tùy chọn). */
(function () {
  'use strict';

  const st = { open: false, screen: 'lobby', meta: null, rooms: [], roomId: null, view: null, msg: null, deadline: null, tk: 0, marks: {}, speech: {}, rollAt: 0 };
  let root = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));
  const short = (n) => window.Money.short(n);
  const signed = (n) => (n > 0 ? '+' + fmt(n) : fmt(n));
  const now = () => Date.now();
  const sound = (n) => { try { window.Sound && window.Sound.play(n); } catch (e) { /* bỏ qua */ } };
  const SELL_MS = (window.GAME_DATA && window.GAME_DATA.RULES && window.GAME_DATA.RULES.ltSellMs) || 30000;
  const barPct = (dl) => Math.max(0, Math.min(100, ((dl - now()) / SELL_MS) * 100));
  const FX = () => (window.TetFx && window.TetFx.raw) || null;
  const pref = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } };
  const voiceOn = () => pref('hl-lt-voice', '0') === '1';

  function say(text, bad) { st.msg = { text, bad, until: now() + 3200 }; render(); }
  async function call(op, payload) {
    try { return await window.Net.lt(op, payload); } catch (e) { say((e && e.msg) || 'Có lỗi xảy ra', true); sound('error'); return null; }
  }

  // đọc to số vừa hô — CHỈ dùng giọng tiếng Việt của máy; không có thì im (giọng
  // tiếng Anh đọc chữ Việt nghe sai hết). Danh sách giọng nạp bất đồng bộ.
  let viVoice = null;
  function findVi() {
    try {
      const vs = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
      viVoice = vs.find((x) => /^vi([-_]|$)/i.test(x.lang || '')) ||
        vs.find((x) => /vietnam|việt|viet/i.test(x.name || '')) || null;
    } catch (e) { viVoice = null; }
    return viVoice;
  }
  if (window.speechSynthesis) {
    findVi();
    try { window.speechSynthesis.addEventListener('voiceschanged', findVi); } catch (e) { /* bỏ qua */ }
  }
  const NO_VI = 'Máy chưa có giọng đọc tiếng Việt nên chưa đọc được. Cài thêm giọng Tiếng Việt trong cài đặt máy rồi mở lại trang';
  function speak(n, text) {
    if (!voiceOn() || !window.speechSynthesis) return;
    const v = viVoice || findVi();
    if (!v) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text || `Số ${n}`);
      u.voice = v; u.lang = v.lang || 'vi-VN'; u.rate = 1.0;
      window.speechSynthesis.speak(u);
    } catch (e) { /* trình duyệt không đọc được */ }
  }

  // ---------- mở / đóng (dùng chung giao diện sáng / tối của sòng) ----------
  const themeNow = () => pref('hl-tl-theme', 'system');
  function applyTheme() {
    if (!root) return;
    const t = themeNow(), light = t === 'light' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    root.dataset.tlTheme = light ? 'light' : 'dark';
  }
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'lt-root';
    root.className = 'tl-overlay';
    root.hidden = true;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('change', onChange);
  }
  async function open() {
    ensureRoot(); applyTheme();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    await loadLobby(true);
  }
  function close() {
    st.open = false;
    if (root) root.hidden = true;
    document.body.classList.remove('tl-on');
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* bỏ qua */ }
  }

  async function loadLobby(resume) {
    const r = await call('lobby');
    if (!r) { render(); return; }
    st.meta = r;
    if (r.tet && window.TetFx) window.TetFx.set(r.tet);
    st.rooms = r.rooms || [];
    st.roomId = r.room || null;
    if (r.room && resume) {
      const v = await call('view');
      if (v) { setView(v.view); st.screen = 'table'; } else { st.roomId = null; st.screen = 'lobby'; }
    } else if (st.screen === 'table' && !r.room) st.screen = 'lobby';
    render();
  }

  function setView(v) {
    const old = st.view;
    st.view = v;
    st.deadline = v && v.ms_left != null && v.phase === 'selling' ? now() + v.ms_left : null;
    // ván mới: bỏ dấu dò tay cũ
    if (v && (!old || old.round !== v.round)) { st.marks = {}; st.tk = 0; }
    if (v && st.tk >= (v.tickets || []).length) st.tk = 0;
  }

  function onLt(m) {
    if (!st.open || !m) return;
    if (m.closed) { st.view = null; st.roomId = null; st.screen = 'lobby'; say('Bàn đã bị quản trị đóng.', true); loadLobby(); return; }
    if (m.id !== st.roomId) return;
    setView(m.view);
    render();
  }

  // hiệu ứng: hô số (quả lăn, đọc), kinh (pháo hoa), kết quả (tiền bay), máy nói
  function onFx(f) {
    if (!st.open || !root || st.screen !== 'table') return;
    // quả số chỉ lăn một lần (vẽ lại sau đó không lăn lại)
    if (f.kind === 'call') { st.rollAt = now(); sound('dice'); speak(f.n, f.text); }
    if (f.kind === 'say') { st.speech[f.uid] = { text: f.text, until: now() + 4500 }; render(); }
    if (f.kind === 'sell') sound('notice');
    if (f.kind === 'kinh') kinhFx(f);
    if (f.kind === 'result') setTimeout(() => resultFx(f), 400);
  }

  function seatEl(uid) { return root.querySelector(`[data-ltseat="${CSS.escape(String(uid))}"]`); }
  function kinhFx(f) {
    const fx = FX(), v = st.view;
    sound('drum');
    if (!fx) return;
    const el = seatEl(f.uid) || root.querySelector('.lt-caller');
    if (el) { const c = fx.centreOf(el); fx.text(c.x, c.y - 30, `🎉 ${f.name}: KINH!`, 'gold'); }
    fx.fireworks(root.querySelector('.lt-board') || root, 3);
    if (v && f.uid === v.me) fx.confetti(root.querySelector('.lt-board') || root);
  }
  function resultFx(f) {
    const fx = FX();
    if (!fx) return;
    (f.nets || []).forEach(([uid, n], i) => {
      const el = seatEl(uid);
      if (!el || !n) return;
      const c = fx.centreOf(el);
      setTimeout(() => {
        if (n > 0) { fx.burst(c.x, c.y, ['🪙', '🪙', '✨', '🧧'], 10, { spread: 70, up: 70, size: 16 }); sound('coin'); }
        fx.text(c.x, c.y - 26, (n > 0 ? '+' : '') + short(n), n > 0 ? 'gold' : 'red');
      }, 200 + i * 120);
    });
  }

  // ---------- thao tác ----------
  async function onClick(e) {
    const t = e.target.closest('[data-lt]');
    if (!t) return;
    const a = t.dataset.lt;
    if (a === 'close') { close(); return; }
    if (a === 'theme') { const T = ['system', 'light', 'dark']; setPref('hl-tl-theme', T[(T.indexOf(themeNow()) + 1) % 3]); applyTheme(); render(); return; }
    if (a === 'to-tl') { close(); if (window.TL) window.TL.open(); return; }
    if (a === 'to-xd') { close(); if (window.XD) window.XD.open(); return; }
    if (a === 'to-bc') { close(); if (window.BC) window.BC.open(); return; }
    if (a === 'shop') { close(); if (window.TL) window.TL.shop(); return; }
    if (a === 'refresh') { loadLobby(); return; }
    if (a === 'history') { const r = await call('history'); st.games = (r && r.games) || []; st.screen = 'history'; render(); return; }
    if (a === 'game') { const r = await call('game', { id: +t.dataset.id }); if (r) { st.game = r.game; st.screen = 'game'; render(); } return; }
    if (a === 'join') { join(t.dataset.id); return; }
    if (a === 'lobby') { st.screen = 'lobby'; loadLobby(); return; }
    if (a === 'back-table') { const v = await call('view'); if (v) { setView(v.view); st.screen = 'table'; render(); } return; }
    if (a === 'leave') { await call('leave'); st.roomId = null; st.view = null; st.screen = 'lobby'; loadLobby(); return; }
    if (a === 'board') { setPref('hl-lt-board', pref('hl-lt-board', '0') === '1' ? '0' : '1'); render(); return; }
    if (a === 'sound') { if (window.Sound) window.Sound.toggle(); render(); return; }
    if (a === 'voice') { setPref('hl-lt-voice', voiceOn() ? '0' : '1'); if (voiceOn() && !window.speechSynthesis) { say('Trình duyệt này không hỗ trợ đọc to', true); return; } if (voiceOn() && !findVi()) { say(NO_VI, true); return; } if (voiceOn() && st.view && st.view.last) speak(st.view.last, st.view.last_text); render(); return; }
    if (a === 'petals') { if (window.TetFx) { window.TetFx.togglePetals(); window.TetFx.decorate(root); } render(); return; }
    if (a === 'buy') { const r = await call('tickets', { n: +t.dataset.n }); if (r) sound('coin'); return; }
    if (a === 'tk') { st.tk = +t.dataset.i; render(); return; }
    if (a === 'mark') {
      // dò tay: đánh dấu / bỏ dấu ô (chỉ trên máy mình)
      const k = st.tk, n = +t.dataset.n, s = st.marks[k] || (st.marks[k] = new Set());
      if (s.has(n)) s.delete(n); else s.add(n);
      sound('notice'); render(); return;
    }
    if (a === 'kinh') { const r = await call('kinh'); if (r) sound('drum'); return; }
    if (a === 'manual') { call('manual', { on: t.dataset.on === '1' }); return; }
    if (a === 'remove-bot') { call('remove_bot', { id: t.dataset.id }); return; }
    if (a === 'admin-close') { if (confirm('Đóng bàn này?')) call('admin_close', { id: st.roomId }); return; }
    if (['start', 'ready', 'add_bot', 'refill'].includes(a)) { const r = await call(a); if (r && a === 'ready') sound('notice'); }
  }
  function onChange(e) {
    // đổi loại bàn: đổi danh sách giá tờ
    if (e.target.name === 'mode' && e.target.closest('[data-lt-form="create"]')) {
      const sel = root.querySelector('select[name="price"]');
      if (sel) sel.innerHTML = priceOpts(e.target.value);
    }
  }
  async function onSubmit(e) {
    const f = e.target.closest('[data-lt-form]');
    if (!f) return;
    e.preventDefault();
    const d = new FormData(f);
    if (f.dataset.ltForm === 'create') {
      const r = await call('create', { mode: d.get('mode') || 'fun', price: +d.get('price'), private: d.get('private') === 'on' });
      if (r) { st.roomId = r.id; setView(r.view); st.screen = 'table'; render(); }
    } else if (f.dataset.ltForm === 'code') join(String(d.get('code') || '').trim());
  }
  async function join(id) {
    if (!id) return;
    const r = await call('join', { id });
    if (r) { st.roomId = r.id; setView(r.view); st.screen = 'table'; render(); }
  }

  // ---------- vẽ ----------
  const themeIcon = () => ({ system: '🖥', light: '☀️', dark: '🌙' }[themeNow()] || '🖥');
  function head(title, right) {
    return `<div class="tl-head"><div class="tl-head-top"><button class="btn" data-lt="close">‹ Bản đồ</button><h2 class="grow">${title}</h2>${window.TetFx ? window.TetFx.petalBtn('data-lt') : ''}<button class="btn tl-theme" data-lt="theme">${themeIcon()}</button></div>${right ? `<div class="tl-head-actions">${right}</div>` : ''}</div>`;
  }
  const bcOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.baucua);
  const tabs = () => `<div class="xd-tabs"><button class="btn" data-lt="to-tl">🃏 Tiến Lên</button><button class="btn" data-lt="to-xd">🂡 Xì Dách</button>${bcOpen() ? '<button class="btn" data-lt="to-bc">🦀 Bầu Cua</button>' : ''}<button class="btn primary" aria-pressed="true">🎱 Lô tô</button></div>`;
  function priceOpts(mode) {
    const m = st.meta || {}, list = (mode === 'gold' ? m.prices : m.fun_prices) || [];
    return list.map((p) => `<option value="${p}">${fmt(p)} ${mode === 'gold' ? 'vàng' : 'xu'} / tờ</option>`).join('');
  }

  function viewLobby() {
    const m = st.meta || {};
    if (!m.open) {
      return `${head('🎴 Sòng bài')}${tabs()}<div class="card bc-closed"><div class="lt-hero">${globeHtml(110, false, false)}</div>
        <h3>🎱 Lô tô đang nghỉ</h3><p class="muted">Lô tô chỉ mở dịp Tết hoặc khi quản trị mở. Hẹn gặp lại khi Tết về nha!</p></div>`;
    }
    const rooms = (st.rooms || []).map((r) => `<div class="item"><div class="grow"><div class="name">Bàn <span class="tl-code">${esc(r.id)}</span> ${r.mode === 'gold' ? '<span class="tag bad">Cược vàng</span>' : '<span class="tag">Chơi vui</span>'}</div>
      <div class="small muted">Chủ bàn: ${esc(r.host_name || '—')} · ${fmt(r.price)} ${r.mode === 'gold' ? 'vàng' : 'xu'} / tờ · ${r.players}/${r.max} người${r.phase === 'calling' || r.phase === 'claim' ? ' · đang hô' : ''}</div></div>${r.players < r.max ? `<button class="btn primary" data-lt="join" data-id="${esc(r.id)}">Vào</button>` : ''}</div>`).join('');
    const cut = Math.round((m.house_cut || 0) * 100);
    return `${head('🎴 Sòng bài', '<button class="btn" data-lt="shop">🛍 Cửa hàng</button><button class="btn" data-lt="history">📜 Ván đã chơi</button>')}${window.TetFx ? window.TetFx.banner() : ''}${tabs()}
      ${st.roomId ? `<div class="card"><button class="btn primary block" data-lt="back-table">Về bàn đang ngồi (${esc(st.roomId)})</button></div>` : ''}
      <div class="card"><div class="lt-hero">${globeHtml(130, true, false)}<div class="lt-tray">${[9, 27, 45, 63, 81].map((n, i) => `<span class="lt-ball big" style="animation-delay:${i * 0.12}s">${n}</span>`).join('')}<span class="lt-ball big lt-drop">?</span></div></div>
        <form data-lt-form="create" class="tl-form">
          <label class="small">Loại bàn <select name="mode"><option value="fun">Chơi vui (xu ảo, có máy chơi)</option><option value="gold">Cược vàng (người thật)</option></select></label>
          <label class="small">Giá một tờ <select name="price">${priceOpts('fun')}</select></label>
          <label class="small tl-check"><input type="checkbox" name="private"> Bàn riêng (không hiện ở sảnh)</label>
          <button class="btn primary">🎱 Mở bàn (bạn làm chủ bàn)</button></form>
        <form data-lt-form="code" class="tl-form row"><input type="text" name="code" placeholder="Mã bàn" class="grow" autocomplete="off"><button class="btn">Vào bằng mã</button></form></div>
      <div class="card"><div class="row"><h3 class="grow">Các bàn</h3><button class="btn" data-lt="refresh">↻</button></div><div class="list">${rooms || '<p class="small muted">Chưa có bàn nào. Mở một bàn chơi vui rồi thêm máy để chơi ngay.</p>'}</div></div>
      <div class="card small muted"><h3>Luật chơi</h3><p>Mỗi tờ dò có 9 hàng, mỗi hàng 5 số (từ 1 tới 90). Chủ bàn mở bán, mỗi người mua 1–${m.max_tickets || 3} tờ rồi bấm Sẵn sàng. Người hô rút từng số kèm câu hô; số nào có trên tờ thì được đánh dấu.</p>
        <p>Kinh là đủ 5 số của một hàng ngang. Tự dò (mặc định) thì máy dò và kinh hộ; bật Dò tay thì tự bấm ô và bấm KINH! (kinh sai chỉ báo "chưa đủ", không phạt). Hàng còn thiếu 1 số là Chờ.</p>
        <p>Người kinh ăn tiền tờ của những người khác (trừ ${cut}% phần nhà cái); nhiều người kinh cùng một số thì chia đều. Tiền tờ của người kinh giữ nguyên.</p></div>`;
  }

  // bảng 90 số: cột theo chục như tờ dò
  function boardHtml(v) {
    const called = new Set(v.called || []);
    const cells = [];
    for (let n = 1; n <= 90; n++) cells.push(`<span class="lt-n ${called.has(n) ? 'on' : ''} ${n === v.last ? 'last' : ''}">${n}</span>`);
    const show = pref('hl-lt-board', '0') === '1';
    const btn = `<button class="btn lt-board-tg" data-lt="board" aria-expanded="${show}">🔢 ${show ? 'Ẩn bảng 90 số' : 'Xem bảng 90 số'} · đã hô ${called.size}/90</button>`;
    return show ? `${btn}<div class="lt-board90" aria-label="Các số đã hô">${cells.join('')}</div>` : btn;
  }

  // ---------- lồng cầu quay (chỉ HTML/CSS; lệch pha theo đồng hồ để vẽ lại không giật) ----------
  const GLOBE_BALLS = [
    ['#ffd25a', 30, 1.1, 95], ['#e74c3c', 22, 1.6, 70], ['#3d8bfd', 34, 1.3, 115], ['#2ecc71', 16, 2.1, 85],
    ['#fff3d6', 27, 1.8, 60], ['#e67e22', 12, 2.6, 105], ['#9b59b6', 32, 1.45, 125], ['#ffd25a', 20, 2.3, 50],
    ['#e74c3c', 8, 3.1, 90], ['#3d8bfd', 25, 1.95, 135], ['#2ecc71', 31, 1.25, 75],
  ];
  function globeHtml(size, spin, pop) {
    const t = now();
    const ph = (sec) => `animation-delay:-${((t % (sec * 1000)) / 1000).toFixed(2)}s`;
    const k = size / 100;
    const balls = GLOBE_BALLS.map(([c, r, sp, rest], i) => {
      const dir = i % 2 ? 'reverse' : 'normal';
      const st2 = spin ? `animation-duration:${sp}s;animation-direction:${dir};${ph(sp)}` : `transform:rotate(${rest}deg)`;
      return `<b class="lt-gb" style="${st2}"><i style="--c:${c};transform:translateX(${Math.round(r * k)}px)"></i></b>`;
    }).join('');
    const wires = [0, 1, 2].map((i) => `<s class="lt-wire" style="${spin ? `animation-delay:-${(((t % 1800) / 1000) + i * 0.6).toFixed(2)}s` : `transform:scaleX(${[1, 0.55, 0.15][i]})`}"></s>`).join('');
    return `<div class="lt-globe ${spin ? 'spin' : ''} ${pop ? 'pop' : ''}" style="--gs:${size}px" aria-hidden="true">
      <div class="lt-sphere">${balls}${wires}<s class="lt-equator"></s><span class="lt-glass"></span></div>
      <div class="lt-crank" style="${spin ? ph(1.2) : ''}"><i></i></div><div class="lt-chute"></div><div class="lt-stand"></div></div>`;
  }

  function callerHtml(v) {
    const recent = (v.called || []).slice(-6, -1).reverse();
    const status = v.phase === 'idle' ? (v.host === v.me ? 'Bấm 🎱 Mở bán để bắt đầu' : 'Chờ chủ bàn mở bán…')
      : v.phase === 'selling' ? 'Đang bán tờ — mua tờ rồi bấm Sẵn sàng'
      : v.phase === 'calling' ? `Đang hô… (${(v.called || []).length}/90)`
      : v.phase === 'claim' ? '🎉 Có người kinh! Ai cũng kinh thì bấm KINH! liền…'
      : `Xong ván · ${(v.winners || []).map((w) => esc(w.name)).join(', ') || 'không ai kinh'}`;
    const left = st.deadline != null ? Math.max(0, Math.ceil((st.deadline - now()) / 1000)) : null;
    return `<div class="lt-caller">
      <div class="lt-cagebox">${globeHtml(76, v.phase === 'calling' || v.phase === 'selling', now() - (st.rollAt || 0) < 900)}
      ${v.last ? `<span class="lt-ball now ${now() - (st.rollAt || 0) < 900 ? 'roll' : ''}" aria-label="Số vừa hô">${v.last}</span>` : '<span class="lt-ball now empty">?</span>'}</div>
      <div class="grow lt-call-text"><div class="lt-phase">${status}</div>${v.last_text ? `<div class="lt-verse" data-notr lang="vi">“${esc(v.last_text)}”</div>` : ''}
        ${recent.length ? `<div class="lt-recent">${recent.map((n) => `<span class="lt-ball mini">${n}</span>`).join('')}</div>` : ''}
        ${left != null ? `<div class="bc-bar ${left <= 10 ? 'urgent' : ''}"><i data-ltbar="${st.deadline}" style="width:${barPct(st.deadline)}%"></i></div><div class="small">Còn <b data-ltdl="${st.deadline}">${left}</b>s</div>` : ''}</div></div>`;
  }

  function seatHtml(v, s) {
    return `<div class="bc-seat lt-seat ${s.host ? 'dealer' : ''} ${s.id === v.me ? 'me' : ''} ${s.winner ? 'winner' : ''}" data-ltseat="${esc(s.id)}">
      <div class="bc-ava">${s.winner ? '🎉' : s.host ? '👑' : s.bot ? '🤖' : esc((s.name || '?').trim().charAt(0).toUpperCase())}</div>
      <div class="bc-seat-name">${esc(s.name)}${s.id === v.me ? ' <small>(bạn)</small>' : ''}${s.connected ? '' : ' 📵'}</div>
      ${s.ready ? '<div class="bc-ready" title="Sẵn sàng">✅</div>' : ''}
      <div class="bc-seat-bal money-line">${v.mode === 'gold' ? '💰' : '🪙'}${s.balance != null ? short(s.balance) : '—'}</div>
      ${s.tickets ? `<div class="bc-seat-bet">🎫 ${s.tickets} tờ</div>` : ''}
      ${s.waiting && !s.winner ? '<div class="lt-wait">⏳ Chờ</div>' : ''}
      ${st.speech[s.id] && st.speech[s.id].until > now() ? `<div class="bc-speech">💬 ${esc(st.speech[s.id].text)}</div>` : ''}
      ${s.net ? `<div class="bc-seat-net ${s.net > 0 ? 'up' : 'down'}">${s.net > 0 ? '+' : ''}${short(s.net)}</div>` : ''}
      ${s.bot && v.host === v.me && (v.phase === 'idle' || v.phase === 'selling' || v.phase === 'result') ? `<button class="btn small-btn" data-lt="remove-bot" data-id="${esc(s.id)}">✕</button>` : ''}</div>`;
  }

  // một tờ dò: tự dò thì ô đã hô được tô; dò tay thì ô mình bấm được tô; hàng kinh sáng vàng
  function ticketHtml(v, t, i) {
    const called = new Set(v.called || []), mine = st.marks[i] || new Set();
    const marked = (n) => (v.manual ? mine.has(n) : called.has(n));
    const rows = t.rows.map((row, r) => `<div class="lt-row ${t.kinh.includes(r) && !v.manual ? 'kinh' : ''}">${row.map((n) => n == null ? '<span class="lt-cell blank"></span>'
      : `<button class="lt-cell ${marked(n) ? 'on' : ''} ${n === v.last ? 'last' : ''}" ${v.manual ? `data-lt="mark" data-n="${n}"` : 'tabindex="-1"'}>${n}</button>`).join('')}</div>`).join('');
    return `<div class="lt-ticket">${rows}</div>`;
  }

  function myArea(v) {
    const me = v.seats.find((s) => s.id === v.me);
    if (!me) return '';
    const tks = v.tickets || [];
    const selling = v.phase === 'selling';
    const playing = v.phase === 'calling' || v.phase === 'claim';
    const buy = selling && !me.ready ? `<div class="row lt-buy"><span class="small">Mua tờ (${fmt(v.price)} ${v.mode === 'gold' ? 'vàng' : 'xu'} / tờ):</span>${Array.from({ length: v.max_tickets + 1 }, (_, n) => `<button class="btn ${tks.length === n ? 'primary' : ''}" data-lt="buy" data-n="${n}">${n} tờ</button>`).join('')}</div>` : '';
    const waits = [...new Set(tks.flatMap((t) => t.waiting))].sort((a, b) => a - b);
    const tkTabs = tks.length > 1 ? `<div class="row lt-tktabs">${tks.map((t, i) => `<button class="btn ${st.tk === i ? 'primary' : ''}" data-lt="tk" data-i="${i}">Tờ ${i + 1}${t.kinh.length ? ' 🎉' : t.waiting.length ? ' ⏳' : ''}</button>`).join('')}</div>` : '';
    const cur = tks[st.tk];
    const won = (v.winners || []).some((w) => w.id === v.me);
    return `<div class="card lt-mine">
      ${buy}
      <div class="row lt-mode"><span class="small grow">${v.manual ? '✋ Dò tay: bấm ô có số vừa hô, đủ hàng thì bấm KINH!' : '🤖 Tự dò: máy đánh dấu và kinh hộ.'}</span><button class="btn small-btn" data-lt="manual" data-on="${v.manual ? '0' : '1'}">${v.manual ? 'Tự dò' : 'Dò tay'}</button></div>
      ${waits.length && playing && !won ? `<div class="lt-waitbar">⏳ Chờ: ${waits.map((n) => `<b>${n}</b>`).join(', ')}</div>` : ''}
      ${tkTabs}${cur ? ticketHtml(v, cur, st.tk) : `<p class="small muted">${selling ? 'Chưa mua tờ nào.' : 'Ván này bạn không mua tờ.'}</p>`}
      <div class="row bc-btns">
        ${selling && !me.ready ? '<button class="btn primary bc-roll" data-lt="ready">✅ Sẵn sàng</button>' : ''}
        ${selling && me.ready ? '<span class="tag good">✅ Đã sẵn sàng</span>' : ''}
        ${playing && tks.length && !won ? '<button class="btn primary lt-kinh" data-lt="kinh">🎉 KINH!</button>' : ''}
        ${won ? '<span class="tag good">🎉 Bạn đã kinh!</span>' : ''}
      </div></div>`;
  }

  function viewTable() {
    const v = st.view;
    const host = v.host === v.me;
    const admin = window.Net.role === 'admin';
    const right = `${admin ? '<button class="btn danger" data-lt="admin-close">⛔</button>' : ''}<button class="btn" data-lt="voice" title="Đọc to số vừa hô">${voiceOn() ? '🗣' : '🤐'}</button><button class="btn" data-lt="sound">${window.Sound && window.Sound.on ? '🔊' : '🔇'}</button><button class="btn" data-lt="lobby">Sảnh</button><button class="btn danger" data-lt="leave">Rời bàn</button>`;
    const between = v.phase === 'idle' || v.phase === 'result';
    const me = v.seats.find((s) => s.id === v.me);
    const broke = v.mode === 'fun' && me && me.balance < v.price && between;
    const hist = (v.history || []).map((h) => `<span class="tag">${esc((h.winners || []).join(', ') || '—')} · ${h.count} số</span>`).join(' ');
    return `${head('🎱 Lô tô', right)}
      <p class="small tl-info">Bàn <span class="tl-code">${esc(v.id)}</span> · ván ${v.round} · <span class="tag ${v.mode === 'gold' ? 'bad' : ''}">${v.mode === 'gold' ? 'Cược vàng' : 'Chơi vui (xu ảo)'}</span> · ${fmt(v.price)} / tờ · quỹ <b>${short(v.pot)}</b> · nhà cái ${Math.round(v.house_cut * 100)}%</p>
      ${v.note ? `<p class="small muted">${esc(v.note)}</p>` : ''}
      <div class="bc-seats">${v.seats.map((s) => seatHtml(v, s)).join('')}</div>
      <div class="lt-board">${callerHtml(v)}${boardHtml(v)}</div>
      ${myArea(v)}
      <div class="row bc-btns">
        ${host && between ? `<button class="btn primary bc-roll" data-lt="start">🎱 ${v.phase === 'result' ? 'Mở bán ván mới' : 'Mở bán'}</button>` : ''}
        ${host && v.mode === 'fun' && between ? '<button class="btn" data-lt="add_bot">🤖 Thêm máy</button>' : ''}
        ${broke ? '<button class="btn primary" data-lt="refill">🪙 Xin thêm xu</button>' : ''}
      </div>
      ${hist ? `<p class="small muted lt-hist">Ván trước: ${hist}</p>` : ''}`;
  }

  // ---------- ván đã chơi ----------
  const when = (t) => { try { return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); } catch (e) { return ''; } };
  const unit = (g) => (g.mode === 'gold' ? 'vàng' : 'xu');
  const netTag = (n) => (n ? `<b class="${n > 0 ? 'up' : 'down'}">${signed(n)}</b>` : '<span class="muted">±0</span>');
  function viewHistory() {
    const rows = (st.games || []).map((g) => `<div class="item"><div class="grow"><div class="name">${g.me.win ? '🎉 Kinh · ' : ''}${netTag(g.me.net)} <small class="muted">${unit(g)}</small></div>
        <div class="small muted">${when(g.at)} · ${g.players.length} người · ${g.called.length} số · kinh: ${esc(g.winners.join(', ') || '—')}</div></div>
        <button class="btn" data-lt="game" data-id="${g.id}">Xem</button></div>`).join('');
    return `${head('📜 Ván Lô tô đã chơi', '<button class="btn" data-lt="lobby">‹ Sảnh</button>')}
      <div class="card"><div class="list">${rows || '<p class="small muted">Chưa có ván nào.</p>'}</div></div>`;
  }
  function viewGame() {
    const g = st.game;
    const rows = g.players.map((p) => `<div class="item ${p.id === g.me.id ? 'me' : ''}"><div class="grow"><div class="name">${p.win ? '🎉 ' : ''}${esc(p.name)}${p.id === g.me.id ? ' <small class="muted">(bạn)</small>' : ''}</div>
        <div class="small muted">${p.tickets} tờ · ${fmt(p.cost)} ${unit(g)}</div></div><div>${netTag(p.net)}</div></div>`).join('');
    return `${head(`Ván ${g.round} · ${when(g.at)}`, '<button class="btn" data-lt="history">‹ Danh sách</button>')}
      <div class="card"><p class="small muted">${fmt(g.price)} ${unit(g)} / tờ · nhà cái ${fmt(g.house)} ${unit(g)} · hô ${g.called.length} số</p>
        <div class="lt-recent wrap">${g.called.map((n) => `<span class="lt-ball mini">${n}</span>`).join('')}</div>
        <div class="list">${rows}</div></div>`;
  }

  function render() {
    if (!root || !st.open) return;
    const body = st.screen === 'table' && st.view ? viewTable()
      : st.screen === 'history' ? viewHistory()
      : st.screen === 'game' && st.game ? viewGame()
      : viewLobby();
    const m = st.msg && st.msg.until > now() ? `<div class="tl-msg ${st.msg.bad ? 'bad' : ''}" role="status">${esc(st.msg.text)}</div>` : '';
    root.innerHTML = `<div class="tl-wrap lt-wrap">${body}${m}</div>`;
    if (window.TetFx) window.TetFx.decorate(root);
    root.dataset.tet = '1';
  }

  setInterval(() => {
    if (!st.open || !root) return;
    const t = now();
    root.querySelectorAll('[data-ltdl]').forEach((el) => { el.textContent = Math.max(0, Math.ceil((+el.dataset.ltdl - t) / 1000)); });
    root.querySelectorAll('[data-ltbar]').forEach((el) => { el.style.width = barPct(+el.dataset.ltbar) + '%'; el.parentElement.classList.toggle('urgent', +el.dataset.ltbar - t <= 10000); });
    const old = Object.keys(st.speech).filter((k) => st.speech[k].until <= t);
    old.forEach((k) => delete st.speech[k]);
    if ((st.msg && st.msg.until <= t) || old.length) { if (st.msg && st.msg.until <= t) st.msg = null; render(); }
  }, 250);

  async function resume() {
    const r = await window.Net.lt('resume', {}).catch(() => null);
    if (!r || !r.id || !r.view) return;
    ensureRoot(); applyTheme();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    await loadLobby(false);
    st.roomId = r.id; setView(r.view); st.screen = 'table'; render();
  }
  async function rejoin() {
    if (!st.roomId) return;
    const r = await window.Net.lt('join', { id: st.roomId }).catch(() => null);
    if (r && r.view) { setView(r.view); if (st.open) render(); } else { st.roomId = null; if (st.screen === 'table') { st.screen = 'lobby'; loadLobby(); } }
  }

  function init() {
    if (!window.Net || !window.Net.onLt) return;
    window.Net.onLt(onLt);
    window.Net.onLtFx(onFx);
    window.Net.onLtLobby(() => { if (st.open && st.screen === 'lobby') loadLobby(); });
  }

  window.LT = {
    open, close, init, join, resume, rejoin,
    isOpen: () => st.open,
    state: () => JSON.parse(JSON.stringify({ screen: st.screen, roomId: st.roomId, view: st.view })),
  };
})();
