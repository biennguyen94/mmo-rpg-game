/* Xì Dách (DECISIONS "Xì Dách: luật", "Xì Dách: bàn, nhà cái, tiền"): sảnh, bàn, rút / dằn, nhà cái xét bài.
 * Đặt ngang Tiến Lên trong sòng Bà Chủ Sòng (tab 🃏 Tiến Lên / 🂡 Xì Dách ở sảnh). Client không có luật: nút hiện
 * theo trạng thái server gửi; bài người khác chỉ tới khi đã lật (đã xét / ván xong). Mở bằng XD.open(). */
(function () {
  'use strict';

  const SUIT_SYM = { S: '♠', C: '♣', D: '♦', H: '♥' };
  const KIND = { xi_bang: 'Xì bàng', xi_dach: 'Xì dách', ngu_linh: 'Ngũ linh', quac: 'Quắc' };
  const st = { open: false, screen: 'lobby', meta: null, rooms: [], roomId: null, watching: null, view: null, msg: null, deadline: null, peek: false, peekHands: {}, lastTurn: null, sel: new Set() };
  let root = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));
  const signed = (n) => (n > 0 ? '+' + fmt(n) : fmt(n));
  const now = () => Date.now();
  const cardLabel = (code) => code.slice(0, -1) + SUIT_SYM[code.slice(-1)];
  const cardImg = (code, cls) => `<img class="tl-card ${cls || ''}" src="assets/cards/${code.replace(/^10/, 'T')}.svg" alt="${cardLabel(code)}" title="${cardLabel(code)}" draggable="false">`;
  // chưa chọn (máy chơi, người cũ) = Heo đất, mặt sau mặc định
  const backHtml = (id) => { id = id || 'heo_dat'; return id === 'classic' ? cardImg('1B', 'back') : `<span class="tl-card back card-back-custom back-${esc(id)}"></span>`; };
  const sound = (n) => { try { window.Sound && window.Sound.play(n); } catch (e) { /* bỏ qua */ } };
  const TURN_MS = (window.RULES && window.RULES.xdTurnMs) || 20000;

  function say(text, bad) { st.msg = { text, bad, until: now() + 3500 }; render(); }
  async function call(op, payload) {
    try { return await window.Net.xd(op, payload); } catch (e) { say((e && e.msg) || 'Có lỗi xảy ra', true); sound('error'); return null; }
  }

  // giao diện sáng / tối dùng chung với Tiến Lên (localStorage hl-tl-theme)
  const THEMES = [['system', '🖥', 'Theo máy'], ['light', '☀️', 'Sáng'], ['dark', '🌙', 'Tối']];
  const themeNow = () => { try { return localStorage.getItem('hl-tl-theme') || 'system'; } catch (e) { return 'system'; } };
  function applyTheme() {
    if (!root) return;
    const t = themeNow(), light = t === 'light' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    root.dataset.tlTheme = light ? 'light' : 'dark';
  }
  function cycleTheme() {
    const i = THEMES.findIndex((x) => x[0] === themeNow());
    try { localStorage.setItem('hl-tl-theme', THEMES[(i + 1) % THEMES.length][0]); } catch (e) { /* không lưu được */ }
    applyTheme(); render();
  }
  const themeBtn = () => { const t = THEMES.find((x) => x[0] === themeNow()) || THEMES[0]; return `<button class="btn tl-theme" data-xd="theme" title="Giao diện: ${t[2]} (bấm để đổi)">${t[1]}</button>`; };

  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'xd-root';
    root.className = 'tl-overlay';
    root.hidden = true;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
  }

  async function open() {
    ensureRoot();
    applyTheme();
    st.open = true;
    root.hidden = false;
    document.body.classList.add('tl-on');
    await loadLobby(true);
  }

  function close() {
    st.open = false;
    if (root) root.hidden = true;
    document.body.classList.remove('tl-on');
  }

  async function loadLobby(resume) {
    const r = await call('lobby');
    if (!r) { render(); return; }
    st.meta = r;
    st.rooms = r.rooms || [];
    st.roomId = r.room || null;
    if (r.room && resume) {
      const v = await call('view');
      if (v) { setView(v.view); st.screen = 'table'; } else { st.roomId = null; st.screen = 'lobby'; }
    } else if (st.screen === 'table' && !r.room) st.screen = 'lobby';
    render();
  }

  function setView(view) {
    if (!view || !st.view || view.round !== st.view.round) st.sel.clear();
    st.view = view;
    st.deadline = view && view.turn_ms_left != null ? now() + view.turn_ms_left : null;
    const mine = myTurn(view);
    const key = view && `${view.round}:${view.current}:${view.phase}`;
    if (mine && st.lastTurn !== key) { sound('notice'); try { navigator.vibrate && navigator.vibrate(120); } catch (e) { /* không rung được */ } }
    st.lastTurn = mine ? key : null;
    if (st.peek) refreshPeek();
  }

  function onXd(m) {
    if (!st.open || !m) return;
    if (m.closed) { st.view = null; st.roomId = null; st.watching = null; st.screen = 'lobby'; say('Bàn đã bị quản trị đóng.', true); loadLobby(); return; }
    if (m.id !== st.roomId && m.id !== st.watching) return;
    setView(m.view);
    render();
  }

  async function refreshPeek() {
    const r = await window.Net.xd('peek', {}).catch(() => null);
    if (!st.peek) return;
    st.peekHands = (r && r.hands) || {};
    render();
  }

  const myTurn = (v) => !!(v && v.status === 'playing' && v.me != null && v.current === v.me && !st.watching);
  const seatOf = (v, id) => v && v.seats.find((s) => s.id === id);
  const secsLeft = () => (st.deadline == null ? null : Math.max(0, Math.ceil((st.deadline - now()) / 1000)));
  const turnPct = (d) => Math.max(0, Math.min(100, (((d != null ? d : st.deadline) - now()) / TURN_MS) * 100));

  // ---------- thao tác ----------
  async function act(op, payload) { const r = await call(op, payload); if (r) sound('card'); return r; }

  async function onClick(e) {
    const t = e.target.closest('[data-xd]');
    if (!t) return;
    const a = t.dataset.xd;
    if (a === 'close') { close(); return; }
    if (a === 'theme') { cycleTheme(); return; }
    if (a === 'to-tl') { close(); if (window.TL) window.TL.open(); return; }
    if (a === 'refresh') { loadLobby(); return; }
    if (a === 'lobby') { if (st.watching) await call('unwatch'); st.watching = null; st.screen = 'lobby'; loadLobby(); return; }
    if (a === 'back-table') { const v = await call('view'); if (v) { setView(v.view); st.screen = 'table'; render(); } return; }
    if (a === 'join') { join(t.dataset.id); return; }
    if (a === 'watch') {
      const r = await call('watch', { id: t.dataset.id });
      if (r) { st.watching = r.id; setView(r.view); st.screen = 'table'; render(); }
      return;
    }
    if (a === 'leave') {
      const v = st.view;
      if (v && v.status === 'playing' && seatOf(v, v.me) && seatOf(v, v.me).in_game && !seatOf(v, v.me).result && !confirm('Đang có ván: rời bàn là thua cược. Rời?')) return;
      await call('leave'); st.roomId = null; st.view = null; st.screen = 'lobby'; loadLobby(); return;
    }
    if (a === 'peek') { st.peek = !st.peek; st.peekHands = {}; if (st.peek) refreshPeek(); render(); return; }
    if (a === 'admin-close') { if (confirm('Đóng bàn này? Ván đang chơi bị hủy, không trả tiền.')) { await call('admin_close', { id: st.watching || st.roomId }); } return; }
    if (a === 'propose') { const sel = root.querySelector('#xd-propose'); if (sel && sel.value) act('propose', { target: parseTarget(sel.value) }); return; }
    if (a === 'check') { act('check', { target: parseTarget(t.dataset.id) }); return; }
    if (a === 'pick') { const c = t.dataset.card; if (st.sel.has(c)) st.sel.delete(c); else st.sel.add(c); render(); return; }
    if (a === 'show') { const r = await act('show', { cards: [...st.sel] }); if (r) st.sel.clear(); render(); return; }
    if (a === 'remove-bot') { act('remove_bot', { id: t.dataset.id }); return; }
    if (a === 'yes' || a === 'no') { act('answer', { yes: a === 'yes' }); return; }
    if (['start', 'draw', 'stand', 'check_all', 'add_bot', 'rotate'].includes(a)) { act(a); }
  }
  const parseTarget = (s) => (/^\d+$/.test(String(s)) ? Number(s) : s);

  async function onSubmit(e) {
    const f = e.target.closest('[data-xd-form]');
    if (!f) return;
    e.preventDefault();
    const d = new FormData(f);
    if (f.dataset.xdForm === 'create') {
      const r = await call('create', { stake: Number(d.get('stake') || 0), private: d.get('private') === 'on', dealer_mode: d.get('dealer_mode') || 'host' });
      if (r) { st.roomId = r.id; setView(r.view); st.screen = 'table'; render(); }
    } else if (f.dataset.xdForm === 'code') join(String(d.get('code') || '').trim());
  }

  async function join(id) {
    if (!id) return;
    const r = await call('join', { id });
    if (r) { st.roomId = r.id; st.watching = null; setView(r.view); st.screen = 'table'; render(); }
  }

  // ---------- vẽ ----------
  function head(title, right) {
    return `<div class="tl-head"><button class="btn" data-xd="close">‹ Bản đồ</button><h2 class="grow">${title}</h2>${themeBtn()}${right || ''}</div>`;
  }
  const tabs = () => '<div class="xd-tabs"><button class="btn" data-xd="to-tl">🃏 Tiến Lên</button><button class="btn primary" aria-pressed="true">🂡 Xì Dách</button></div>';

  function viewLobby() {
    const m = st.meta || {};
    const rooms = st.rooms.map((r) => `<div class="item tl-room"><div class="grow"><div class="name">Bàn <span class="tl-code">${esc(r.id)}</span></div>
      <div class="small muted">${esc(r.host_name || '—')} · ${r.players}/${r.max} người · ${r.playing ? 'đang chơi' : 'đang chờ'} · ${r.stake ? `cược ${fmt(r.stake)} vàng` : 'chơi vui'} · ${r.mode === 'rotate' ? 'cái xoay vòng' : 'cái cố định'}</div></div>
      ${r.players < r.max ? `<button class="btn primary" data-xd="join" data-id="${esc(r.id)}">Vào</button>` : ''}<button class="btn" data-xd="watch" data-id="${esc(r.id)}">👀 Xem</button></div>`).join('');
    return `${head('🂡 Xì Dách')}${tabs()}
      ${st.roomId ? `<div class="card"><button class="btn primary block" data-xd="back-table">Về bàn đang ngồi (${esc(st.roomId)})</button></div>` : ''}
      <div class="card"><h3>Mở bàn mới</h3>
        <form data-xd-form="create" class="tl-form">
          <label class="small">Mức cược mỗi nhà con (vàng, 0 = chơi vui, tối đa ${fmt(m.stake_max)})<input type="number" name="stake" min="0" max="${m.stake_max || 10000000}" step="10" value="0" inputmode="numeric"></label>
          <label class="small">Nhà cái <select name="dealer_mode"><option value="host">Tôi làm cái (cố định)</option><option value="rotate">Xoay vòng mỗi ván</option></select></label>
          <label class="small tl-check"><input type="checkbox" name="private"> Bàn riêng (không hiện ở sảnh)</label>
          <button class="btn primary">Mở bàn</button>
        </form>
        <p class="small muted">Cược S: nhà con cần ${m.min_balance_mult || 2}×S vàng; nhà cái cần ${m.min_balance_mult || 2}×S × số nhà con. Bàn có máy chơi chỉ chơi vui. Tối đa ${m.max_seats || 15} người.</p>
        <form data-xd-form="code" class="tl-form row"><input type="text" name="code" placeholder="Mã bàn" class="grow" autocomplete="off"><button class="btn">Vào bằng mã</button></form>
      </div>
      <div class="card"><div class="row"><h3 class="grow">Các bàn</h3><button class="btn" data-xd="refresh">↻</button></div>
        <div class="list">${rooms || '<p class="small muted">Chưa có bàn nào. Mở một bàn rồi thêm máy chơi để chơi ngay.</p>'}</div></div>
      <div class="card small muted"><h3>Luật chính</h3>
        <p>Mỗi người 2 lá. J/Q/K = 10; Át = 1, 10 hoặc 11 (từ 4 lá Át chỉ tính 1). Xì bàng (2 Át) ăn ×2, Xì dách (Át + 10/J/Q/K) ăn ×1, lật ngay lúc chia.</p>
        <p>Nhà con dưới 16 (non) phải rút; dằn non bị phạt ×2. Quắc (trên 21) thua ×1, trên 27 thua ×2; cái cũng quắc thì hòa. Ngũ linh (5 lá ≤ 21) thắng ×1, không tự lật; gặp cái ngũ linh thì ít điểm hơn thắng.</p>
        <p>Nhà cái 2 lá đủ 15, từ 3 lá đủ 16 mới được xét bài; xét ai thì tính ngay lúc đó, cái rút thêm sau không đổi. Mỗi lượt ${Math.round(TURN_MS / 1000)} giây; rời bàn giữa ván là thua.</p></div>`;
  }

  function seatHtml(v, s) {
    const cur = v.status === 'playing' && v.current === s.id;
    const me = s.id === v.me;
    const peek = st.peek && st.peekHands[String(s.id)];
    const shown = s.shown || [];
    // bài mình: bấm chọn lá để khoe (đang chơi); lá đã khoe có viền vàng
    const mineCard = (c) => `<span class="xd-pick ${st.sel.has(c) ? 'sel' : ''} ${shown.includes(c) ? 'shown' : ''}" ${v.status === 'playing' && !st.watching ? `data-xd="pick" data-card="${c}"` : ''}>${cardImg(c, 'mid')}</span>`;
    const cards = me && s.cards ? s.cards.map(mineCard).join('')
      : s.cards ? s.cards.map((c) => cardImg(c, 'mid')).join('')
      : peek ? peek.map((c) => cardImg(c, 'mid peek')).join('')
      : s.in_game ? `${shown.map((c) => `<span class="xd-pick shown">${cardImg(c, 'mid')}</span>`).join('')}<span class="tl-backs">${Array.from({ length: Math.max(0, (s.count || 0) - shown.length) }, () => backHtml(s.back)).join('')}</span>` : '';
    const pts = s.points != null ? `<span class="tag">${s.kind && s.kind !== 'normal' ? KIND[s.kind] + ' · ' : ''}${s.points} điểm</span>` : '';
    const r = s.result;
    const res = r ? `<span class="tag ${r.outcome === 'win' ? 'good' : r.outcome === 'lose' ? 'bad' : ''}">${r.outcome === 'win' ? 'Thắng' : r.outcome === 'lose' ? 'Thua' : 'Hòa'}${r.mult > 1 ? ' ×' + r.mult : ''} · ${esc(r.why)}</span>` : '';
    const canCheck = v.phase === 'dealer' && v.me === v.dealer && !s.game_dealer && s.in_game && !r && !st.watching;
    return `<div class="tl-seat xd-seat ${cur ? 'current' : ''}" data-seat="${esc(s.id)}">
      <div class="tl-name">${cur ? '<span class="tl-turn-arrow">▶</span> ' : ''}${s.host ? '👑 ' : ''}${(v.phase ? s.game_dealer : s.dealer) ? '🎩 ' : ''}${esc(s.name)}${me ? ' <small class="muted">(bạn)</small>' : ''}${s.bot ? ' <span class="tag">🤖</span>' : ''}${s.connected ? '' : ' <span class="tag">mất kết nối</span>'}</div>
      ${s.gold != null ? `<div class="small num">💰 ${fmt(s.gold)}${s.delta ? ` <span class="tag ${s.delta > 0 ? 'good' : 'bad'}">${signed(s.delta)}</span>` : ''}</div>` : s.delta ? `<div class="small"><span class="tag ${s.delta > 0 ? 'good' : 'bad'}">${signed(s.delta)}</span></div>` : ''}
      <div class="xd-cards">${cards}</div>
      <div class="tl-seat-row">${pts}${s.stood && !r && !s.dealer ? '<span class="tag">Đã dằn</span>' : ''}${res}
        ${cur && secsLeft() != null ? `<span class="tag tl-timer num" data-deadline="${st.deadline}">${secsLeft()}s</span>` : ''}
        ${canCheck ? `<button class="btn primary small-btn" data-xd="check" data-id="${esc(s.id)}" ${v.dealer_ready ? '' : 'disabled'}>Xét</button>` : ''}
        ${s.bot && v.host === v.me && v.status !== 'playing' && !st.watching ? `<button class="btn small-btn" data-xd="remove-bot" data-id="${esc(s.id)}">Bỏ máy</button>` : ''}</div>
      ${cur && st.deadline != null ? `<div class="tl-turnbar ${secsLeft() <= 5 ? 'urgent' : ''}" data-bar="${st.deadline}"><i style="width:${turnPct()}%"></i></div>` : ''}
    </div>`;
  }

  // khoe bài: chọn lá ở tay mình rồi bấm (mọi lúc trong ván, kể cả chưa tới lượt)
  function showBar(v, mine) {
    if (v.status !== 'playing' || !mine || !mine.in_game || mine.result) return '';
    const n = [...st.sel].filter((c) => (mine.cards || []).includes(c) && !(mine.shown || []).includes(c)).length;
    return `<div class="tl-actions xd-show"><button class="btn" data-xd="show" ${n ? '' : 'disabled'}>👀 Khoe ${n || ''} lá cho cả bàn</button>
      <span class="small muted">${n ? '' : 'Bấm vào lá bài của bạn để chọn lá muốn khoe.'}</span></div>`;
  }

  function actions(v) {
    if (st.watching || v.me == null) return '';
    const mine = seatOf(v, v.me);
    return turnActions(v, mine) + showBar(v, mine);
  }

  function turnActions(v, mine) {
    if (v.status === 'playing') {
      if (!myTurn(v)) {
        const c = seatOf(v, v.current);
        return `<p class="tl-whose small">${v.phase === 'dealer' ? `Nhà cái <b>${esc(c && c.name)}</b> đang rút / xét bài…` : `Lượt của <b>${esc(c && c.name)}</b>`}</p>`;
      }
      if (v.phase === 'players') {
        const p = mine.points;
        return `<div class="tl-myturn">🎯 Tới lượt bạn!</div><div class="tl-actions">
          <button class="btn primary" data-xd="draw" ${mine.count >= 5 ? 'disabled' : ''}>🂠 Rút bài</button>
          <button class="btn ${p < 16 ? 'danger' : ''}" data-xd="stand">✋ Dằn${p < 16 ? ' (non, phạt ×2)' : ''}</button></div>`;
      }
      return `<div class="tl-myturn">🎩 Bạn là nhà cái: rút hoặc xét bài</div><div class="tl-actions">
        <button class="btn" data-xd="draw" ${mine.count >= 5 || mine.kind === 'quac' ? 'disabled' : ''}>🂠 Rút bài</button>
        <button class="btn primary" data-xd="check_all" ${v.dealer_ready ? '' : 'disabled'}>Xét hết</button>
        ${v.dealer_ready ? '' : `<p class="small muted">Cần ${mine.count === 2 ? '15' : '16'} điểm mới được xét (2 lá cần 15, từ 3 lá cần 16).</p>`}</div>`;
    }
    const host = v.host === v.me;
    const others = v.seats.filter((s) => !s.dealer);
    const prop = v.proposal && v.proposal.to === v.me ? `<div class="card xd-proposal"><p>Chủ phòng mời bạn <b>làm nhà cái</b> (cố định). Nhận không?</p>
      <div class="row"><button class="btn primary" data-xd="yes">Đồng ý</button><button class="btn" data-xd="no">Từ chối</button></div></div>` : '';
    if (!host) return `${prop}<p class="tl-whose small">Đang chờ chủ phòng chia ván mới…</p>`;
    return `${prop}<div class="card tl-waiting">
      <button class="btn primary block" data-xd="start" ${v.seats.length < 2 ? 'disabled' : ''}>Chia bài${v.seats.length < 2 ? ' (cần ít nhất 2 người)' : ''}</button>
      <div class="row xd-host">${v.stake === 0 ? '<button class="btn" data-xd="add_bot">🤖 Thêm máy</button>' : ''}
        ${v.mode !== 'rotate' ? '<button class="btn" data-xd="rotate">🔄 Cái xoay vòng</button>' : ''}
        ${others.length ? `<select id="xd-propose">${others.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select><button class="btn" data-xd="propose">🎩 Đề xuất làm cái</button>` : ''}</div>
      ${v.proposal ? `<p class="small muted">Đang chờ ${esc((seatOf(v, v.proposal.to) || {}).name)} trả lời đề xuất làm cái.</p>` : ''}</div>`;
  }

  function viewTable() {
    const v = st.view;
    // có ván (đang chơi / vừa xong): cái của ván đó ở trên; chưa có ván: người sẽ làm cái
    const isDealer = (s) => (v.phase ? s.game_dealer : s.dealer);
    const dealer = v.seats.filter(isDealer);
    const next = v.status !== 'playing' && v.phase ? seatOf(v, v.dealer) : null;
    const rest = v.seats.filter((s) => !dealer.includes(s));
    const admin = window.Net.role === 'admin';
    const right = `${admin && !st.watching ? `<button class="btn tl-peek-btn" data-xd="peek" aria-pressed="${st.peek}" style="opacity:${st.peek ? 0.6 : 0.18}">👁</button>` : ''}${admin ? '<button class="btn danger" data-xd="admin-close" title="Quản trị: đóng bàn">⛔</button>' : ''}
      ${st.watching ? '<button class="btn" data-xd="lobby">‹ Sảnh</button>' : '<button class="btn" data-xd="lobby">Sảnh</button><button class="btn danger" data-xd="leave">Rời bàn</button>'}`;
    return `${head(`🂡 Xì Dách <span class="tl-code">${esc(v.id)}</span>${st.watching ? ' <span class="tag">đang xem</span>' : ''}`, right)}
      <div class="xd-table ${myTurn(v) ? 'my-turn' : ''}">
      <p class="small muted xd-info">${v.stake ? `Cược ${fmt(v.stake)} vàng / nhà con` : 'Chơi vui'} · ${v.mode === 'rotate' ? 'Cái xoay vòng' : 'Cái cố định'} · Ván ${v.round}${v.deck != null && v.status === 'playing' ? ` · Còn ${v.deck} lá` : ''}${v.note ? ` · ${esc(v.note)}` : ''}${next ? ` · Ván tới: <b>${esc(next.name)}</b> làm cái` : ''}</p>
      <div class="tl-felt xd-felt">
        <div class="xd-dealer-row">${dealer.map((s) => seatHtml(v, s)).join('') || '<p class="muted">Chưa có nhà cái</p>'}</div>
        <div class="xd-grid">${rest.map((s) => seatHtml(v, s)).join('')}</div>
      </div>
      ${actions(v)}</div>`;
  }

  function render() {
    if (!root || !st.open) return;
    const body = (st.screen === 'table' && st.view) ? viewTable() : viewLobby();
    const m = st.msg && st.msg.until > now() ? `<div class="tl-msg ${st.msg.bad ? 'bad' : ''}" role="status">${esc(st.msg.text)}</div>` : '';
    root.innerHTML = `<div class="tl-wrap">${body}${m}</div>`;
  }

  setInterval(() => {
    if (!st.open || !root) return;
    const t = now();
    root.querySelectorAll('[data-deadline]').forEach((el) => { el.textContent = Math.max(0, Math.ceil((+el.dataset.deadline - t) / 1000)) + 's'; });
    root.querySelectorAll('[data-bar]').forEach((el) => { const i = el.firstElementChild; if (i) i.style.width = turnPct(+el.dataset.bar) + '%'; el.classList.toggle('urgent', +el.dataset.bar - t <= 5000); });
    if (st.msg && st.msg.until <= t) { st.msg = null; if (!document.activeElement || document.activeElement.tagName !== 'INPUT') render(); }
  }, 500);

  function init() {
    if (!window.Net || !window.Net.onXd) return;
    window.Net.onXd(onXd);
    window.Net.onXdLobby(() => { if (st.open && st.screen === 'lobby') loadLobby(); });
  }

  window.XD = {
    open, close, init, join,
    isOpen: () => st.open,
    state: () => JSON.parse(JSON.stringify({ screen: st.screen, roomId: st.roomId, watching: st.watching, view: st.view })),
  };
})();
