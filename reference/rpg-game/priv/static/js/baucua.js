/* Bầu Cua Tôm Cá (DECISIONS "Bầu Cua Tôm Cá"): trò Tết trong sòng bài (Menu → Sòng bài, tab 🦀 Bầu Cua), quản trị mở hoặc theo lịch Tết.
 * Chiếu đỏ 6 ô (hình vẽ SVG), đĩa sứ men lam + bát úp, 3 hột, chip theo mệnh giá. Server quyết hết: client chỉ gửi ý định
 * (đặt chip, bỏ cược, lắc) và vẽ hiệu ứng: chip bay từ ghế lên ô, bát lắc lạch cạch, mở bát hột bật ra, ô thắng sáng, tiền bay. */
(function () {
  'use strict';

  const SYMS = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'];
  const NAME = { bau: 'Bầu', cua: 'Cua', tom: 'Tôm', ca: 'Cá', ga: 'Gà', nai: 'Nai' };
  const st = { open: false, screen: 'lobby', meta: null, rooms: [], roomId: null, view: null, msg: null, chip: null, deadline: null, lastRound: 0, lastPhase: null, speech: {} };
  let root = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));
  // gọn: 9.730 → 9,7k; 1.500.000 → 1,5tr (âm giữ dấu)
  const short = (n) => window.Money.short(n);
  const signed = (n) => (n > 0 ? '+' + fmt(n) : fmt(n));
  const now = () => Date.now();
  const sound = (n) => { try { window.Sound && window.Sound.play(n); } catch (e) { /* bỏ qua */ } };
  // thanh thời gian đặt cược theo độ dài RULES (40 giây)
  const BET_MS = (window.GAME_DATA && window.GAME_DATA.RULES && window.GAME_DATA.RULES.bcBetMs) || 30000;
  // mở hé bát: mỗi hột lộ ra sau PEEK_STEP; xong cả 3 mới sáng ô, hiện ăn / thua
  const PEEK_STEP = 800, PEEK_MS = PEEK_STEP * 3 + 300;
  const peekN = () => (st.peek ? Math.min(3, Math.floor((now() - st.peek.t0) / PEEK_STEP)) : 3);
  const peeking = (v) => !!(st.peek && v && st.peek.round === v.round && v.phase === 'result' && now() - st.peek.t0 < PEEK_MS);
  const barPct = (dl) => Math.max(0, Math.min(100, ((dl - now()) / BET_MS) * 100));
  const FX = () => (window.TetFx && window.TetFx.raw) || null;

  function say(text, bad) { st.msg = { text, bad, until: now() + 3200 }; render(); }
  async function call(op, payload) {
    try { return await window.Net.bc(op, payload); } catch (e) { say((e && e.msg) || 'Có lỗi xảy ra', true); sound('error'); return null; }
  }

  // ---------- hình 6 ô (SVG tự vẽ, gradient dùng chung trong một <svg> ẩn) ----------
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <radialGradient id="bc-g-bau" cx="35%" cy="30%"><stop offset="0" stop-color="#f4f7b0"/><stop offset=".55" stop-color="#c9d65a"/><stop offset="1" stop-color="#7f9a22"/></radialGradient>
    <radialGradient id="bc-g-cua" cx="40%" cy="30%"><stop offset="0" stop-color="#ffb199"/><stop offset=".5" stop-color="#e2452b"/><stop offset="1" stop-color="#9b1c0c"/></radialGradient>
    <linearGradient id="bc-g-tom" x1="0" x2="1"><stop offset="0" stop-color="#ffcf8a"/><stop offset=".6" stop-color="#ff8a3d"/><stop offset="1" stop-color="#d4531a"/></linearGradient>
    <radialGradient id="bc-g-ca" cx="40%" cy="35%"><stop offset="0" stop-color="#bff4ff"/><stop offset=".5" stop-color="#3fb3d6"/><stop offset="1" stop-color="#176b8f"/></radialGradient>
    <radialGradient id="bc-g-ga" cx="40%" cy="35%"><stop offset="0" stop-color="#ffd08a"/><stop offset=".55" stop-color="#d9772b"/><stop offset="1" stop-color="#8a3c12"/></radialGradient>
    <radialGradient id="bc-g-nai" cx="40%" cy="35%"><stop offset="0" stop-color="#f1c48d"/><stop offset=".55" stop-color="#b9783f"/><stop offset="1" stop-color="#6e4120"/></radialGradient>
  </defs></svg>`;
  const ART = {
    bau: `<path d="M50 9q5 0 5 7v6" stroke="#5b3a1a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M56 16q16-10 24 3q-14 6-24-3z" fill="#3f9d3a" stroke="#235e1f" stroke-width="1.5"/>
      <circle cx="50" cy="37" r="15" fill="url(#bc-g-bau)" stroke="#5d6b12" stroke-width="2"/><ellipse cx="50" cy="68" rx="25" ry="24" fill="url(#bc-g-bau)" stroke="#5d6b12" stroke-width="2"/>
      <path d="M50 48q-3 2 0 4" stroke="#5d6b12" stroke-width="2" fill="none"/><path d="M34 60q5-9 13-8" stroke="#fffb" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="44" cy="31" r="3" fill="#fffa"/>`,
    cua: `<g stroke="#7a1a10" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M30 62l-16 5l-7 11"/><path d="M31 70l-13 10l-3 11"/><path d="M34 76l-8 13"/><path d="M70 62l16 5l7 11"/><path d="M69 70l13 10l3 11"/><path d="M66 76l8 13"/>
      <path d="M36 50q-13-8-15-22"/><path d="M64 50q13-8 15-22"/></g>
      <path d="M21 28q-11-4-9-14q8 2 12 9q2-9 10-10q1 12-13 15z" fill="url(#bc-g-cua)" stroke="#7a1a10" stroke-width="2"/><path d="M79 28q11-4 9-14q-8 2-12 9q-2-9-10-10q-1 12 13 15z" fill="url(#bc-g-cua)" stroke="#7a1a10" stroke-width="2"/>
      <ellipse cx="50" cy="60" rx="27" ry="19" fill="url(#bc-g-cua)" stroke="#7a1a10" stroke-width="2.5"/><path d="M36 56q14 8 28 0" stroke="#7a1a1080" stroke-width="2" fill="none"/>
      <path d="M44 44v-9M56 44v-9" stroke="#7a1a10" stroke-width="3"/><circle cx="44" cy="34" r="4" fill="#fff" stroke="#222" stroke-width="1.5"/><circle cx="56" cy="34" r="4" fill="#fff" stroke="#222" stroke-width="1.5"/><circle cx="44.8" cy="34.5" r="1.8" fill="#111"/><circle cx="56.8" cy="34.5" r="1.8" fill="#111"/>`,
    tom: `<path d="M30 30q-14-16-20-4M33 28q-6-20 4-22" stroke="#b3471a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M28 34q4-10 16-8q12 2 22 12q10 12 6 26q-4 12-16 14l4 10l-14-6l-12 6l6-12q-4-4-2-12q10 2 16-6q4-6-2-14q-8-8-18-4z" fill="url(#bc-g-tom)" stroke="#a63d12" stroke-width="2.5" stroke-linejoin="round"/>
      <g stroke="#a63d1290" stroke-width="2" fill="none"><path d="M52 32q2 8-4 12"/><path d="M62 40q0 8-8 11"/><path d="M68 52q-4 6-12 6"/></g>
      <g stroke="#a63d12" stroke-width="2" stroke-linecap="round"><path d="M40 40l-6 10M46 44l-4 10M52 48l-2 9"/></g><circle cx="33" cy="33" r="3" fill="#111"/>`,
    ca: `<path d="M74 50l18-16q-4 16 0 32z" fill="url(#bc-g-ca)" stroke="#0f4f6b" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="46" cy="50" rx="32" ry="20" fill="url(#bc-g-ca)" stroke="#0f4f6b" stroke-width="2.5"/><path d="M40 31q10-12 22-2" fill="#3fb3d6" stroke="#0f4f6b" stroke-width="2"/>
      <path d="M44 66q8 10 16 2" fill="#3fb3d6" stroke="#0f4f6b" stroke-width="2"/><g stroke="#0f4f6b80" stroke-width="1.8" fill="none"><path d="M44 42q5 8 0 16"/><path d="M52 40q5 10 0 20"/><path d="M60 42q4 8 0 16"/></g>
      <path d="M30 46q4 8 0 12" stroke="#0f4f6b" stroke-width="2" fill="none"/><circle cx="24" cy="46" r="5" fill="#fff" stroke="#0f4f6b" stroke-width="1.5"/><circle cx="23" cy="46" r="2.5" fill="#111"/><path d="M15 54q4 2 7 0" stroke="#0f4f6b" stroke-width="2" fill="none"/>`,
    ga: `<path d="M64 46q14-22 26-14q-6 4-6 10q10-4 12 6q-8 0-10 6q8 2 4 10q-12-4-24-6z" fill="#1f5e2e" stroke="#0e3018" stroke-width="2"/>
      <ellipse cx="54" cy="60" rx="24" ry="19" fill="url(#bc-g-ga)" stroke="#6b2d0d" stroke-width="2.5"/><path d="M42 58q10 10 22 4" stroke="#6b2d0d90" stroke-width="2" fill="none"/>
      <circle cx="36" cy="36" r="12" fill="url(#bc-g-ga)" stroke="#6b2d0d" stroke-width="2.5"/><path d="M28 24q2-8 6-2q2-8 6 0q4-6 6 2q-8 4-18 0z" fill="#e0241c" stroke="#8a0f0b" stroke-width="1.5"/>
      <path d="M25 36l-10 3l10 3z" fill="#f4c030" stroke="#9a6a08" stroke-width="1.5"/><path d="M28 44q-2 8 3 9q3-4 0-9z" fill="#e0241c"/><circle cx="33" cy="33" r="2.4" fill="#111"/>
      <path d="M48 78v12M60 78v12M44 90h8M56 90h8" stroke="#c78a1a" stroke-width="3" stroke-linecap="round"/>`,
    nai: `<g stroke="#5a3415" stroke-width="3.2" fill="none" stroke-linecap="round"><path d="M30 26q-6-12-2-20M30 18q-8-4-12-2M30 14q6-6 4-10"/><path d="M42 24q2-12 10-16M46 16q8 0 10 4M48 12q2-6-2-8"/></g>
      <ellipse cx="58" cy="60" rx="26" ry="15" fill="url(#bc-g-nai)" stroke="#5a3415" stroke-width="2.5"/><path d="M40 52q-6-10-4-20" stroke="url(#bc-g-nai)" stroke-width="10" fill="none" stroke-linecap="round"/>
      <ellipse cx="34" cy="32" rx="10" ry="8" fill="url(#bc-g-nai)" stroke="#5a3415" stroke-width="2"/><ellipse cx="24" cy="35" rx="5" ry="4" fill="#6e4120"/><circle cx="33" cy="30" r="2.2" fill="#111"/>
      <g fill="#fff6"><circle cx="54" cy="55" r="2.5"/><circle cx="62" cy="52" r="2"/><circle cx="70" cy="57" r="2.5"/><circle cx="60" cy="61" r="2"/></g>
      <path d="M42 72v18M50 74v16M66 74v16M74 72v18" stroke="#5a3415" stroke-width="3.5" stroke-linecap="round"/><path d="M84 56l6-4" stroke="#5a3415" stroke-width="3" stroke-linecap="round"/>`,
  };
  const art = (sym, cls) => `<svg class="bc-art ${cls || ''}" viewBox="0 0 100 100" role="img" aria-label="${NAME[sym]}">${ART[sym]}</svg>`;

  // ---------- mở / đóng (dùng chung giao diện sáng / tối của sòng) ----------
  const themeNow = () => { try { return localStorage.getItem('hl-tl-theme') || 'system'; } catch (e) { return 'system'; } };
  function applyTheme() {
    if (!root) return;
    const t = themeNow(), light = t === 'light' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    root.dataset.tlTheme = light ? 'light' : 'dark';
  }
  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'bc-root';
    root.className = 'tl-overlay';
    root.hidden = true;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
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
    const dd = document.getElementById('tet-deco'); if (dd) dd.remove();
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
    st.deadline = v && v.ms_left != null ? now() + v.ms_left : null;
    if (v && (!st.chip || !v.chips.includes(st.chip))) st.chip = v.chips[0];
    // vào vòng mới: tiếng trống nhẹ
    if (v && old && old.round !== v.round && v.phase === 'rolling') sound('dice');
    if (v && v.proposal && v.proposal.to === v.me && !(old && old.proposal && old.proposal.to === v.me)) { sound('mail'); try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) { /* không rung được */ } }
    // mở hé bát: hột lộ ra từng con (anh chọn 2026-11-21)
    if (v && old && old.phase !== 'result' && v.phase === 'result' && old.round === v.round) st.peek = { round: v.round, t0: now(), n: 0 };
  }

  // quản trị xem ẩn: hột dưới bát (chỉ người bấm 👁 thấy)
  async function refreshPeek() {
    if (!st.peek || !st.view) return;
    const r = await window.Net.bc('peek', {}).catch(() => null);
    st.peekDice = r && r.dice ? r.dice : null;
    render();
  }

  function onBc(m) {
    if (!st.open || !m) return;
    if (m.closed) { st.view = null; st.roomId = null; st.screen = 'lobby'; say('Bàn đã bị quản trị đóng.', true); loadLobby(); return; }
    if (m.id !== st.roomId) return;
    const prev = st.view;
    setView(m.view);
    if (st.peek && m.view && (!prev || prev.round !== m.view.round || prev.phase !== m.view.phase)) refreshPeek();
    render();
  }

  // hiệu ứng: chip bay từ ghế lên ô; bát lắc; mở bát → ô thắng sáng, tiền bay
  function onFx(f) {
    if (!st.open || !root || st.screen !== 'table') return;
    if (f.kind === 'bet') flyChip(f.uid, f.sym, f.amount);
    if (f.kind === 'say') { st.speech[f.uid] = { text: f.text, until: now() + 4500 }; render(); }
    if (f.kind === 'shake') { sound('dice'); setTimeout(() => sound('dice'), 700); setTimeout(() => sound('dice'), 1400); }
    if (f.kind === 'result') setTimeout(() => celebrate(f), st.peek ? PEEK_MS + 150 : 350);
  }

  function seatEl(uid) { return root.querySelector(`[data-bcseat="${CSS.escape(String(uid))}"]`); }
  function flyChip(uid, sym, amount) {
    const from = seatEl(uid), to = root.querySelector(`.bc-cell[data-sym="${sym}"]`);
    if (!from || !to) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = `bc-chip bc-chip-fly c${chipIdx(amount)}`;
    el.textContent = short(amount);
    el.style.left = (a.left + a.width / 2 - 16) + 'px'; el.style.top = (a.top + a.height / 2 - 16) + 'px';
    document.body.appendChild(el);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2) + (Math.random() - 0.5) * 30, dy = b.top + b.height / 2 - (a.top + a.height / 2) + (Math.random() - 0.5) * 20;
    el.animate([{ transform: 'translate(0,0) scale(1) rotate(0)' }, { transform: `translate(${dx}px, ${dy - 40}px) scale(1.15) rotate(180deg)`, offset: 0.6 }, { transform: `translate(${dx}px, ${dy}px) scale(0.9) rotate(360deg)` }],
      { duration: 480, easing: 'cubic-bezier(.3,.7,.4,1)' }).onfinish = () => el.remove();
    setTimeout(() => el.remove(), 800);
    sound('coin');
  }
  const chipIdx = (amount) => { const c = (st.view && st.view.chips) || []; const i = c.indexOf(amount); return i < 0 ? 0 : i; };

  function celebrate(f) {
    const fx = FX(), v = st.view;
    if (!fx || !v) return;
    sound('drum');
    // ba hột giống nhau: pháo hoa
    if (f.dice && f.dice[0] === f.dice[1] && f.dice[1] === f.dice[2]) {
      const ring = root.querySelector('.bc-plate');
      fx.fireworks(root.querySelector('.bc-board'), 3);
      if (ring) { const c = fx.centreOf(ring); fx.text(c.x, c.y - 40, `Ba con ${NAME[f.dice[0]]}!`); }
    }
    (f.nets || []).forEach(([uid, n], i) => {
      const el = seatEl(uid);
      if (!el || !n) return;
      const c = fx.centreOf(el);
      setTimeout(() => {
        if (n > 0) { fx.burst(c.x, c.y, ['🪙', '🪙', '✨', '🧧'], 10, { spread: 70, up: 70, size: 16 }); sound('coin'); }
        fx.text(c.x, c.y - 26, (n > 0 ? '+' : '') + short(n), n > 0 ? 'gold' : 'red');
      }, 200 + i * 120);
    });
    const me = (f.nets || []).find(([u]) => v && u === v.me);
    if (me && me[1] > 0 && v.host !== v.me) fx.confetti(root.querySelector('.bc-board'));
  }

  // ---------- thao tác ----------
  async function onClick(e) {
    const t = e.target.closest('[data-bc]');
    if (!t) return;
    const a = t.dataset.bc;
    if (a === 'close') { close(); return; }
    if (a === 'theme') { const T = [['system'], ['light'], ['dark']]; const i = T.findIndex((x) => x[0] === themeNow()); try { localStorage.setItem('hl-tl-theme', T[(i + 1) % 3][0]); } catch (er) { /* */ } applyTheme(); render(); return; }
    if (a === 'to-tl') { close(); if (window.TL) window.TL.open(); return; }
    if (a === 'to-xd') { close(); if (window.XD) window.XD.open(); return; }
    if (a === 'to-lt') { close(); if (window.LT) window.LT.open(); return; }
    if (a === 'shop') { close(); if (window.TL) window.TL.shop(); return; }
    if (a === 'refresh') { loadLobby(); return; }
    if (a === 'history') { const r = await call('history'); st.games = (r && r.games) || []; st.screen = 'history'; render(); return; }
    if (a === 'game') { const r = await call('game', { id: +t.dataset.id }); if (r) { st.game = r.game; st.screen = 'game'; render(); } return; }
    if (a === 'join') { join(t.dataset.id); return; }
    if (a === 'lobby') { st.screen = 'lobby'; loadLobby(); return; }
    if (a === 'back-table') { const v = await call('view'); if (v) { setView(v.view); st.screen = 'table'; render(); } return; }
    if (a === 'leave') { await call('leave'); st.roomId = null; st.view = null; st.screen = 'lobby'; loadLobby(); return; }
    if (a === 'chip') { st.chip = +t.dataset.amount; sound('notice'); render(); return; }
    if (a === 'bet') { if (st.chip) call('bet', { sym: t.dataset.sym, amount: st.chip }); return; }
    if (a === 'sound') { if (window.Sound) window.Sound.toggle(); render(); return; }
    if (a === 'petals') { if (window.TetFx) { window.TetFx.togglePetals(); window.TetFx.decorate(root); } render(); return; }
    if (a === 'remove-bot') { call('remove_bot', { id: t.dataset.id }); return; }
    if (a === 'admin-close') { if (confirm('Đóng bàn này?')) call('admin_close', { id: st.roomId }); return; }
    if (a === 'open') { const r = await call('open'); if (r) sound('drum'); return; }
    if (a === 'peek') { st.peek = !st.peek; st.peekDice = null; if (st.peek) refreshPeek(); render(); return; }
    if (a === 'dealer-mode') { call('dealer_mode', { mode: t.dataset.mode }); return; }
    if (a === 'propose') { const sel = root.querySelector('#bc-propose'); if (sel && sel.value) call('propose', { target: Number(sel.value) }); return; }
    if (a === 'yes' || a === 'no') { call('answer', { yes: a === 'yes' }); return; }
    if (a === 'ready') { const r = await call('ready'); if (r) sound('notice'); return; }
    if (['clear', 'roll', 'add_bot', 'refill'].includes(a)) { const r = await call(a); if (r && a === 'roll') sound('dice'); }
  }
  async function onSubmit(e) {
    const f = e.target.closest('[data-bc-form]');
    if (!f) return;
    e.preventDefault();
    const d = new FormData(f);
    if (f.dataset.bcForm === 'create') {
      const r = await call('create', { mode: d.get('mode') || 'fun', private: d.get('private') === 'on', dealer_mode: d.get('dealer_mode') || 'fixed' });
      if (r) { st.roomId = r.id; setView(r.view); st.screen = 'table'; render(); }
    } else if (f.dataset.bcForm === 'code') join(String(d.get('code') || '').trim());
  }
  async function join(id) {
    if (!id) return;
    const r = await call('join', { id });
    if (r) { st.roomId = r.id; setView(r.view); st.screen = 'table'; render(); }
  }

  // ---------- vẽ ----------
  const themeIcon = () => ({ system: '🖥', light: '☀️', dark: '🌙' }[themeNow()] || '🖥');
  function head(title, right) {
    return `<div class="tl-head"><div class="tl-head-top"><button class="btn" data-bc="close">‹ Bản đồ</button><h2 class="grow">${title}</h2>${window.TetFx ? window.TetFx.petalBtn('data-bc') : ''}<button class="btn tl-theme" data-bc="theme">${themeIcon()}</button></div>${right ? `<div class="tl-head-actions">${right}</div>` : ''}</div>`;
  }
  // Lô tô (DECISIONS "Lô tô"): tab khi quản trị mở / theo lịch Tết
  const ltOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.loto);
  const tabs = () => `<div class="xd-tabs ${ltOpen() ? 'five' : 'four'}"><button class="btn" data-bc="to-tl">🃏 Tiến Lên</button><button class="btn" data-bc="to-xd">🂡 Xì Dách</button><button class="btn primary" aria-pressed="true">🦀 Bầu Cua</button>${ltOpen() ? '<button class="btn" data-bc="to-lt">🎱 Lô tô</button>' : ''}<button class="btn" data-bc="shop">🛍</button></div>`;

  function viewLobby() {
    const m = st.meta || {};
    if (!m.open) {
      return `${head('🎴 Sòng bài')}${tabs()}<div class="card bc-closed"><div class="bc-closed-art">${SYMS.slice(0, 3).map((s) => art(s)).join('')}</div>
        <h3>🦀 Bầu Cua Tôm Cá đang nghỉ</h3><p class="muted">Bầu Cua chỉ mở dịp Tết hoặc khi quản trị mở. Hẹn gặp lại khi Tết về nha!</p></div>`;
    }
    const rooms = (st.rooms || []).map((r) => `<div class="item"><div class="grow"><div class="name">Bàn <span class="tl-code">${esc(r.id)}</span> ${r.mode === 'gold' ? '<span class="tag bad">Cược vàng</span>' : '<span class="tag">Chơi vui</span>'}</div>
      <div class="small muted">Cái: ${esc(r.host_name || '—')} · ${r.players}/${r.max} người</div></div>${r.players < r.max ? `<button class="btn primary" data-bc="join" data-id="${esc(r.id)}">Vào</button>` : ''}</div>`).join('');
    return `${head('🎴 Sòng bài', '<button class="btn" data-bc="history">📜 Ván đã chơi</button>')}${window.TetFx ? window.TetFx.banner() : ''}${tabs()}
      ${st.roomId ? `<div class="card"><button class="btn primary block" data-bc="back-table">Về bàn đang ngồi (${esc(st.roomId)})</button></div>` : ''}
      <div class="card bc-hero"><div class="bc-hero-art">${SYMS.map((s) => art(s)).join('')}</div>
        <form data-bc-form="create" class="tl-form">
          <label class="small">Loại bàn <select name="mode"><option value="fun">Chơi vui (xu ảo, có máy chơi)</option><option value="gold">Cược vàng (người thật, bạn làm cái)</option></select></label>
          <label class="small">Nhà cái <select name="dealer_mode"><option value="fixed">Tôi làm cái (cố định)</option><option value="rotate">Xoay vòng mỗi ván</option></select></label>
          <label class="small tl-check"><input type="checkbox" name="private"> Bàn riêng (không hiện ở sảnh)</label>
          <button class="btn primary">🥣 Mở bàn (bạn làm cái)</button></form>
        <form data-bc-form="code" class="tl-form row"><input type="text" name="code" placeholder="Mã bàn" class="grow" autocomplete="off"><button class="btn">Vào bằng mã</button></form></div>
      <div class="card"><div class="row"><h3 class="grow">Các bàn</h3><button class="btn" data-bc="refresh">↻</button></div><div class="list">${rooms || '<p class="small muted">Chưa có bàn nào. Mở một bàn chơi vui rồi thêm máy để chơi ngay.</p>'}</div></div>
      <div class="card small muted"><h3>Luật chơi</h3><p>Nhà cái lắc 3 hột. Đặt chip vào ô (bầu, cua, tôm, cá, gà, nai). Ô ra 1 / 2 / 3 hột thì ăn gấp 1 / 2 / 3 lần tiền đặt; không ra thì mất tiền đặt cho nhà cái.</p>
        <p>Mỗi ô đặt 1k–1M vàng (chơi vui 10–10.000 xu). Nhà cái cố định hoặc xoay vòng; giữa hai ván nhà cái mời người khác làm cái, người đó đồng ý mới đổi.</p><p>Nhà cái lắc trước, úp bát. Mọi người đặt rồi bấm <b>Sẵn sàng</b> (hết 30 giây thì tự sẵn sàng, kể cả chưa đặt). Cả bàn sẵn sàng thì nhà cái <b>Mở bát</b>, rồi lắc ván mới. Bàn cược vàng: nhà cái phải đủ vàng cho 3 × tổng tiền ô bị đặt nhiều nhất.</p></div>`;
  }

  function diceHtml(v) {
    const d = v.dice;
    const show = v.phase === 'result' && d;
    const pk = peeking(v), n = pk ? peekN() : 3;
    const last = !show && (v.phase === 'idle' || v.phase === 'result') && v.history && v.history[0];
    // quản trị 👁 xem ẩn: hột hiện ngay trên đĩa, bát úp mờ đi (chỉ máy quản trị thấy)
    const xray = !!(st.peek && st.peekDice && (v.phase === 'rolling' || v.phase === 'betting'));
    const faces = show ? d : xray ? st.peekDice : last || null;
    const dice = faces ? faces.map((s, i) => (show && i >= n ? '<div class="bc-die hidden"></div>'
      : `<div class="bc-die ${show ? (pk ? (i === n - 1 ? 'pop now' : '') : st.popped === v.round ? '' : 'pop') : xray ? 'xray' : 'old'}" style="--i:${i};--r:${[-12, 8, -4][i]}deg">${art(s)}</div>`)).join('') : '';
    const bowl = (v.phase === 'rolling' ? 'shaking' : v.phase === 'betting' ? 'covered' : pk ? `peek p${n}` : show ? 'lifted' : 'aside') + (xray ? ' ghost' : '');
    // hột chỉ bật lên một lần; vẽ lại sau đó (chat, lời mời…) không phát lại hiệu ứng
    if (show && !pk) setTimeout(() => { st.popped = v.round; }, 1200);
    return `<div class="bc-plate-wrap"><div class="bc-plate"><div class="bc-dice">${dice}</div></div>
      <svg class="bc-bowl ${bowl}" viewBox="0 0 120 80" aria-hidden="true"><defs><radialGradient id="bc-bowl-g" cx="40%" cy="30%"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#e9eef5"/><stop offset="1" stop-color="#b9c6d6"/></radialGradient></defs>
        <path d="M8 74Q10 8 60 6Q110 8 112 74z" fill="url(#bc-bowl-g)" stroke="#2c4f86" stroke-width="2.5"/>
        <path d="M14 58Q60 66 106 58" stroke="#2c4f86" stroke-width="3" fill="none"/><path d="M20 44Q60 50 100 44" stroke="#2c4f86" stroke-width="1.5" fill="none" stroke-dasharray="4 4"/>
        <g fill="none" stroke="#2c4f86" stroke-width="2"><path d="M40 28q6-8 12 0q6 8 12 0q6-8 12 0"/><circle cx="60" cy="18" r="4"/></g><rect x="6" y="72" width="108" height="6" rx="3" fill="#2c4f86"/></svg></div>`;
  }

  function cellHtml(v, sym) {
    const b = v.board[sym] || { total: 0, mine: 0 };
    const hits = v.phase === 'result' && v.dice && !peeking(v) ? v.dice.filter((x) => x === sym).length : 0;
    const me = v.seats.find((s) => s.id === v.me);
    const canBet = v.phase === 'betting' && !v.locked && me && !me.ready && v.me !== v.host;
    return `<button class="bc-cell s-${sym} ${hits ? 'hit' : v.phase === 'result' && !peeking(v) ? 'miss' : ''}" data-bc="bet" data-sym="${sym}" ${canBet ? '' : 'disabled'} aria-label="Đặt ${NAME[sym]}">
      <div class="bc-medal">${art(sym)}</div><div class="bc-name">${NAME[sym]}</div>
      ${b.total ? `<div class="bc-total">${short(b.total)}</div>` : ''}${b.mine ? `<div class="bc-mine"><span class="bc-chip c${chipIdx(st.chip)}">${short(b.mine)}</span></div>` : ''}
      ${hits ? `<div class="bc-hits">×${hits}</div>` : ''}</button>`;
  }

  function seatHtml(v, s) {
    const net = peeking(v) ? null : s.net;
    return `<div class="bc-seat ${s.host ? 'dealer' : ''} ${s.id === v.me ? 'me' : ''}" data-bcseat="${esc(s.id)}">
      <div class="bc-ava">${s.host ? '🎩' : s.bot ? '🤖' : esc((s.name || '?').trim().charAt(0).toUpperCase())}</div>
      <div class="bc-seat-name">${esc(s.name)}${s.id === v.me ? ' <small>(bạn)</small>' : ''}${s.connected ? '' : ' 📵'}</div>
      ${s.ready && !s.host ? '<div class="bc-ready" title="Sẵn sàng">✅</div>' : ''}
      <div class="bc-seat-bal money-line" title="${s.balance != null ? fmt(s.balance) : ''}">${v.mode === 'gold' ? '💰' : '🪙'}${s.balance != null ? short(s.balance) : '—'}</div>
      ${s.bet && !s.host ? `<div class="bc-seat-bet">đặt ${short(s.bet)}</div>` : ''}
      ${st.speech[s.id] && st.speech[s.id].until > now() ? `<div class="bc-speech">💬 ${esc(st.speech[s.id].text)}</div>` : ''}
      ${net ? `<div class="bc-seat-net ${net > 0 ? 'up' : 'down'}">${net > 0 ? '+' : ''}${short(net)}</div>` : ''}
      ${s.bot && v.host === v.me && v.phase !== 'rolling' ? `<button class="btn small-btn" data-bc="remove-bot" data-id="${esc(s.id)}">✕</button>` : ''}</div>`;
  }

  function viewTable() {
    const v = st.view;
    const me = v.seats.find((s) => s.id === v.me);
    const dealer = v.host === v.me;
    const admin = window.Net.role === 'admin';
    const right = `${admin ? `<button class="btn tl-peek-btn" data-bc="peek" aria-pressed="${!!st.peek}" title="Xem hột dưới bát" style="opacity:${st.peek ? 0.6 : 0.18}">👁</button><button class="btn danger" data-bc="admin-close">⛔</button>` : ''}<button class="btn" data-bc="sound">${window.Sound && window.Sound.on ? '🔊' : '🔇'}</button><button class="btn" data-bc="lobby">Sảnh</button><button class="btn danger" data-bc="leave">Rời bàn</button>`;
    const players = v.seats.filter((s) => !s.host);
    const nReady = players.filter((s) => s.ready).length;
    const phaseTxt = v.phase === 'idle' ? (dealer ? 'Bấm 🥣 Lắc để bắt đầu' : 'Chờ nhà cái lắc…')
      : v.phase === 'rolling' ? '🥣 Nhà cái đang lắc…'
      : peeking(v) ? `🫣 Mở hé bát… ${v.dice.slice(0, peekN()).map((d) => NAME[d]).join(' · ')}${peekN() < 3 ? ' · <b>lên lên!</b>' : ''}`
      : v.phase === 'result' ? `Mở bát: ${v.dice.map((d) => NAME[d]).join(' · ')}${dealer ? '' : `<br><small>Chờ ${v.dealer_mode === 'rotate' ? '<b>' + esc((v.seats.find((s) => s.host) || {}).name || 'nhà cái') + '</b>' : 'nhà cái'} lắc ván mới…</small>`}`
      : v.all_ready ? `${dealer ? 'Cả bàn sẵn sàng — mở bát!' : 'Chờ nhà cái mở bát…'}${v.locked && st.deadline ? `<br><small>Tự mở bát sau <b data-bcdl="${st.deadline}">${Math.max(0, Math.ceil((st.deadline - now()) / 1000))}</b>s</small>` : ''}`
      : `Đặt cược đi bà con!<br><small>Sẵn sàng ${nReady}/${players.length}</small>`;
    const left = st.deadline != null && v.phase === 'betting' && !v.locked ? Math.max(0, Math.ceil((st.deadline - now()) / 1000)) : null;
    const hist = (peeking(v) ? (v.history || []).slice(1) : v.history || []).map((h) => `<span class="bc-hist">${h.map((s) => art(s, 'mini')).join('')}</span>`).join('');
    const broke = v.mode === 'fun' && me && !dealer && me.balance < Math.min(...v.chips);
    const pr = v.proposal;
    const nameOf = (id) => esc((v.seats.find((s) => s.id === id) || {}).name || '?');
    const propHtml = pr && pr.to === v.me
      ? `<div class="xd-proposal-top" role="alertdialog"><div class="grow">🎩 <b>${nameOf(pr.from)}</b> mời bạn <b>làm nhà cái</b> (cố định). Nhận không?</div>
        <div class="row"><button class="btn primary" data-bc="yes">Đồng ý</button><button class="btn" data-bc="no">Từ chối</button></div></div>`
      : pr && pr.from === v.me ? `<div class="xd-proposal-wait small">⏳ Đang chờ <b>${nameOf(pr.to)}</b> trả lời lời mời làm cái…</div>` : '';
    const between = v.phase === 'idle' || (v.phase === 'result' && !peeking(v));
    const others = v.seats.filter((s) => !s.bot && s.id !== v.me);
    const dealerCtl = dealer && between ? `<div class="row bc-dealer">
        <button class="btn" data-bc="dealer-mode" data-mode="${v.dealer_mode === 'rotate' ? 'fixed' : 'rotate'}">${v.dealer_mode === 'rotate' ? '🎩 Cái cố định' : '🔄 Cái xoay vòng'}</button>
        ${others.length ? `<select id="bc-propose">${others.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select><button class="btn" data-bc="propose">🎩 Đề xuất làm cái</button>` : ''}</div>` : '';
    return `${head('🦀 Bầu Cua Tôm Cá', right)}${propHtml}
      <p class="small tl-info">Bàn <span class="tl-code">${esc(v.id)}</span> · ván ${v.round} · <span class="tag ${v.mode === 'gold' ? 'bad' : ''}">${v.mode === 'gold' ? 'Cược vàng' : 'Chơi vui (xu ảo)'}</span></p>
      <p class="small muted bc-info">${v.dealer_mode === 'rotate' ? '🔄 Cái xoay vòng' : '🎩 Cái cố định'} · mỗi ô ${short(v.cell_min)}–${short(v.cell_max)}${v.note ? ` · ${esc(v.note)}` : ''}${v.next_dealer != null && v.next_dealer !== v.host ? ` · Ván tới: <b>${esc((v.seats.find((s) => s.id === v.next_dealer) || {}).name || '')}</b> làm cái` : ''}</p>
      <div class="bc-seats">${v.seats.map((s) => seatHtml(v, s)).join('')}</div>
      <div class="bc-board ${v.phase}">
        <div class="bc-top">${diceHtml(v)}<div class="bc-status"><div class="bc-phase">${phaseTxt}</div>
          ${left != null ? `<div class="bc-timer ${left <= 10 ? 'urgent' : ''}"><b data-bcdl="${st.deadline}">${left}</b>s</div><div class="bc-bar ${left <= 10 ? 'urgent' : ''}"><i data-bcbar="${st.deadline}" style="width:${barPct(st.deadline)}%"></i></div>` : ''}
          ${hist ? `<div class="bc-history" title="Các lần lắc gần đây">${hist}</div>` : ''}</div></div>
        <div class="bc-grid">${SYMS.map((s) => cellHtml(v, s)).join('')}</div>
      </div>
      <div class="bc-actions">
        ${!dealer && v.me != null ? `<div class="bc-chips">${v.chips.map((c, i) => `<button class="bc-chip c${i} ${st.chip === c ? 'sel' : ''}" data-bc="chip" data-amount="${c}">${short(c)}</button>`).join('')}</div>` : ''}
        <div class="row bc-btns">
          ${dealer && between ? `<button class="btn primary bc-roll" data-bc="roll">🥣 ${v.phase === 'result' ? 'Lắc ván mới' : 'Lắc!'}</button>` : ''}
          ${dealer && (v.phase === 'betting' || v.phase === 'rolling') ? `<button class="btn primary bc-roll" data-bc="open" ${v.all_ready ? '' : 'disabled'}>🔓 Mở bát${v.all_ready ? '' : ` (${nReady}/${players.length})`}</button>` : ''}
          ${!dealer && me && v.phase === 'betting' && !me.ready ? '<button class="btn primary bc-roll" data-bc="ready">✅ Sẵn sàng</button>' : ''}
          ${!dealer && me && v.phase === 'betting' && me.ready ? '<span class="tag good">✅ Đã sẵn sàng</span>' : ''}
          ${!dealer && me && me.bet && v.phase === 'betting' && !me.ready ? '<button class="btn" data-bc="clear">↩ Bỏ cược</button>' : ''}
          ${dealer && v.mode === 'fun' && v.phase !== 'rolling' ? '<button class="btn" data-bc="add_bot">🤖 Thêm máy</button>' : ''}
          ${broke ? '<button class="btn primary" data-bc="refill">🪙 Xin thêm xu</button>' : ''}
        </div>
        ${dealerCtl}
        <p class="small muted">${dealer ? 'Bạn là nhà cái: lắc trước, chờ cả bàn sẵn sàng (hết giờ tự sẵn sàng) rồi bấm Mở bát (20 giây không bấm thì tự mở).' : 'Chạm chip chọn mệnh giá, chạm ô để đặt, xong bấm Sẵn sàng. Ô ra 1 / 2 / 3 hột ăn 1 / 2 / 3 lần.'}</p>
      </div>`;
  }

  // ---------- ván đã chơi ----------
  const when = (t) => { try { return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); } catch (e) { return ''; } };
  const unit = (g) => (g.mode === 'gold' ? 'vàng' : 'xu');
  const netTag = (n) => (n ? `<b class="${n > 0 ? 'up' : 'down'}">${signed(n)}</b>` : '<span class="muted">±0</span>');
  function viewHistory() {
    const rows = (st.games || []).map((g) => `<div class="item bc-hrow"><div class="bc-hdice">${(g.dice || []).map((s) => art(s, 'mini')).join('')}</div>
        <div class="grow"><div class="name">${g.me.host ? '🎩 Làm cái · ' : ''}${netTag(g.me.net)} <small class="muted">${unit(g)}</small></div>
        <div class="small muted">${when(g.at)} · ${g.players.length} người · cái ${esc(g.dealer || '—')} · ${g.mode === 'gold' ? 'cược vàng' : 'chơi vui'}</div></div>
        <button class="btn" data-bc="game" data-id="${g.id}">Xem</button></div>`).join('');
    return `${head('📜 Ván Bầu Cua đã chơi', '<button class="btn" data-bc="lobby">‹ Sảnh</button>')}
      <div class="card"><div class="list">${rows || '<p class="small muted">Chưa có ván nào.</p>'}</div></div>`;
  }
  function viewGame() {
    const g = st.game;
    const dice = g.dice || [];
    const ps = g.players.slice().sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0));
    const rows = ps.map((p) => {
      const bets = Object.entries(p.bets || {}).map(([s, amt]) => { const n = dice.filter((d) => d === s).length; return `<span class="bc-hbet ${n ? 'win' : 'lose'}">${art(s, 'mini')} ${fmt(amt)}${n ? ` ×${n}` : ''}</span>`; }).join('');
      return `<div class="item bc-grow ${p.id === g.me.id ? 'me' : ''}"><div class="grow"><div class="name">${p.host ? '🎩 ' : ''}${esc(p.name)}${p.id === g.me.id ? ' <small class="muted">(bạn)</small>' : ''}</div>
        <div class="bc-hbets">${p.host ? '<span class="small muted">Nhà cái</span>' : bets || '<span class="small muted">Không đặt</span>'}</div></div><div>${netTag(p.net)}</div></div>`;
    }).join('');
    return `${head(`Ván ${g.round} · ${when(g.at)}`, '<button class="btn" data-bc="history">‹ Danh sách</button>')}
      <div class="card"><div class="bc-gdice">${dice.map((s) => `<div class="bc-die">${art(s)}</div>`).join('')}</div>
        <p class="small muted" style="text-align:center">Mở bát: ${dice.map((s) => NAME[s]).join(' · ')} · ${g.mode === 'gold' ? 'Cược vàng' : 'Chơi vui (xu)'}</p>
        <div class="list">${rows}</div></div>`;
  }

  function render() {
    if (!root || !st.open) return;
    const body = st.screen === 'table' && st.view ? viewTable()
      : st.screen === 'history' ? viewHistory()
      : st.screen === 'game' && st.game ? viewGame()
      : viewLobby();
    const m = st.msg && st.msg.until > now() ? `<div class="tl-msg ${st.msg.bad ? 'bad' : ''}" role="status">${esc(st.msg.text)}</div>` : '';
    root.innerHTML = `${DEFS}<div class="tl-wrap">${body}${m}</div>`;
    if (window.TetFx) window.TetFx.decorate(root);
    // Bầu Cua luôn mang màu Tết
    root.dataset.tet = '1';
  }

  setInterval(() => {
    if (!st.open || !root) return;
    const t = now();
    root.querySelectorAll('[data-bcdl]').forEach((el) => { el.textContent = Math.max(0, Math.ceil((+el.dataset.bcdl - t) / 1000)); });
    root.querySelectorAll('[data-bcbar]').forEach((el) => { el.style.width = barPct(+el.dataset.bcbar) + '%'; const u = +el.dataset.bcbar - t <= 10000; el.parentElement.classList.toggle('urgent', u); const tm = root.querySelector('.bc-timer'); if (tm) tm.classList.toggle('urgent', u); });
    if (st.peek && st.screen === 'table' && st.view) {
      const n = peekN(), done = t - st.peek.t0 >= PEEK_MS;
      if (n !== st.peek.n || done) { st.peek.n = n; if (n > 0 && !done) sound('dice'); if (done) st.peek = null; render(); }
    }
    const old = Object.keys(st.speech).filter((k) => st.speech[k].until <= t);
    old.forEach((k) => delete st.speech[k]);
    if ((st.msg && st.msg.until <= t) || old.length) { if (st.msg && st.msg.until <= t) st.msg = null; render(); }
  }, 250);

  // vào lại game / nối lại kênh: ngồi lại bàn đang chơi
  async function resume() {
    const r = await window.Net.bc('resume', {}).catch(() => null);
    if (!r || !r.id || !r.view) return;
    ensureRoot(); applyTheme();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    await loadLobby(false);
    st.roomId = r.id; setView(r.view); st.screen = 'table'; render();
  }
  async function rejoin() {
    if (!st.roomId) return;
    const r = await window.Net.bc('join', { id: st.roomId }).catch(() => null);
    if (r && r.view) { setView(r.view); if (st.open) render(); } else { st.roomId = null; if (st.screen === 'table') { st.screen = 'lobby'; loadLobby(); } }
  }

  function init() {
    if (!window.Net || !window.Net.onBc) return;
    window.Net.onBc(onBc);
    window.Net.onBcFx(onFx);
    window.Net.onBcLobby(() => { if (st.open && st.screen === 'lobby') loadLobby(); });
  }

  window.BC = {
    open, close, init, join, resume, rejoin, art,
    isOpen: () => st.open,
    state: () => JSON.parse(JSON.stringify({ screen: st.screen, roomId: st.roomId, view: st.view, chip: st.chip })),
  };
})();
