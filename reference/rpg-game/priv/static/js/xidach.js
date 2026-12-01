/* Xì Dách (DECISIONS "Xì Dách: luật", "Xì Dách: bàn, nhà cái, tiền"): sảnh, bàn, rút / dằn, nhà cái xét bài.
 * Đặt ngang Tiến Lên trong sòng bài (tab 🃏 Tiến Lên / 🂡 Xì Dách ở sảnh). Client không có luật: nút hiện
 * theo trạng thái server gửi; bài người khác chỉ tới khi đã lật (đã xét / ván xong). Mở bằng XD.open(). */
(function () {
  'use strict';

  const SUIT_SYM = { S: '♠', C: '♣', D: '♦', H: '♥' };
  const KIND = { xi_bang: 'Xì bàng', xi_dach: 'Xì dách', ngu_linh: 'Ngũ linh', quac: 'Quắc' };
  const st = { open: false, screen: 'lobby', meta: null, rooms: [], roomId: null, watching: null, view: null, msg: null, deadline: null, peek: false, peekHands: {}, peekDeck: [], peekVals: {}, dealing: 0, lastTurn: null, sel: new Set(), flights: [], freshRes: new Set(), myBack: null, felt: null,
    // như Tiến Lên: chat bàn, biểu cảm, ném đồ
    chat: [], chatOpen: false, reactions: {}, marks: {}, speech: {}, throwMenu: null };
  let root = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));
  const signed = (n) => (n > 0 ? '+' + fmt(n) : fmt(n));
  const now = () => Date.now();
  const cardLabel = (code) => code.slice(0, -1) + SUIT_SYM[code.slice(-1)];
  const cardImg = (code, cls) => `<img class="tl-card ${cls || ''}" src="assets/cards/${code.replace(/^10/, 'T')}.svg" alt="${cardLabel(code)}" title="${cardLabel(code)}" draggable="false">`;
  // chưa chọn (máy chơi, người cũ) = Heo đất, mặt sau mặc định
  const backHtml = (id) => { id = id || 'heo_dat'; if (id === 'classic') return cardImg('1B', 'back'); const ic = ((window.GAME_DATA && window.GAME_DATA.RULES && window.GAME_DATA.RULES.tlBackIcons) || {})[id] || ''; return `<span class="tl-card back card-back-custom back-${esc(id)}"><i>${esc(ic)}</i></span>`; };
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
    { const cl = document.getElementById('xd-chat-layer'); if (cl) cl.innerHTML = ''; }
    { const dd = document.getElementById('tet-deco'); if (dd) dd.remove(); }
    const l = document.getElementById('xd-fly-layer');
    if (l) l.innerHTML = '';
    if (root) root.hidden = true;
    document.body.classList.remove('tl-on');
  }

  async function loadLobby(resume) {
    window.Net.tl('shop', {}).then((x) => { if (x && x.shop) { st.felt = x.shop.table; const b = x.shop.equipped && x.shop.equipped.card_back; if (b && !st.myBack) st.myBack = b; } }).catch(() => null);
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

  function setView(view) {
    const old = st.view;
    if (!view || !old || view.round !== old.round) st.sel.clear();
    // lá mới chia / rút: bay từ bộ bài tới ghế; kết quả mới: tem đóng dấu
    st.freshRes = new Set();
    if (view && view.seats) {
      const newRound = !old || old.id !== view.id || old.round !== view.round;
      if (newRound && view.status === 'playing') {
        const ids = view.seats.filter((s) => s.in_game).map((s) => s.id);
        const d = ids.indexOf(view.dealer);
        const order = d < 0 ? ids : ids.slice(d + 1).concat(ids.slice(0, d + 1));
        for (let r = 0; r < 2; r++) order.forEach((id) => st.flights.push({ id, n: 1 }));
        // chờ lá cuối bay tới (runFlights: mỗi lá trễ 90 ms, bay 360 ms) mới cho rút / dằn (DECISIONS "Sòng bài: chờ chia bài xong")
        const ms = order.length * 2 * 90 + 360 + 150;
        st.dealing = now() + ms;
        setTimeout(() => { if (st.open) render(); }, ms + 20);
        sound('shuffle');
      }
      view.seats.forEach((s) => {
        const o = !newRound && old && old.seats.find((x) => x.id === s.id);
        const n = (s.count || 0) - ((o && o.count) || 0);
        if (!newRound && s.in_game && n > 0) st.flights.push({ id: s.id, n });
        if (s.result && !(o && o.result)) st.freshRes.add(String(s.id));
      });
      const me = view.seats.find((s) => s.id === view.me);
      if (me) st.myBack = me.back;
      // bài đặc biệt vừa lộ (của ai cũng được): xì bàng, xì dách, ngũ linh, quắc — mỗi lần cập nhật một tiếng, ưu tiên bài mình
      const KSND = { xi_bang: 'xi_bang', xi_dach: 'xi_dach', ngu_linh: 'ngu_linh', quac: 'quac' };
      const fresh = view.seats.filter((s) => KSND[s.kind] && !(old && old.id === view.id && old.round === view.round && (old.seats.find((x) => x.id === s.id) || {}).kind === s.kind));
      const pick = fresh.find((s) => s.id === view.me) || fresh.find((s) => s.kind !== 'quac') || fresh[0];
      if (pick) setTimeout(() => sound(KSND[pick.kind]), 450);
      // ván xong: mình ăn thì mưa xu, thua thì xìu
      const meRes = st.freshRes.has(String(view.me)) && (view.seats.find((s) => s.id === view.me) || {}).result;
      if (meRes) setTimeout(() => sound(meRes.outcome === 'win' ? 'coins' : meRes.outcome === 'lose' ? 'lose' : 'notice'), pick ? 1100 : 200);
      else if (st.freshRes.size && !pick) sound(view.status === 'playing' ? 'notice' : 'coin');
      if (window.TetFx && window.TetFx.on && st.freshRes.size) {
        const lucky = view.seats.filter((s) => st.freshRes.has(String(s.id)) && ['xi_bang', 'xi_dach', 'ngu_linh'].includes(s.kind) && s.result && s.result.outcome === 'win');
        const me = view.seats.find((s) => s.id === view.me);
        setTimeout(() => {
          lucky.forEach((s) => window.TetFx.lucky(root.querySelector(`[data-pod="${CSS.escape(String(s.id))}"]`), s.kind === 'xi_bang' ? 'Xì bàng! Phát tài!' : s.kind === 'xi_dach' ? 'Xì dách! Phát tài!' : 'Ngũ linh!'));
          if (me && me.result && me.result.outcome === 'win' && (me.result.mult > 1 || lucky.includes(me))) window.TetFx.bigWin(root.querySelector('.xd-ring'), 'Chúc mừng năm mới!');
        }, 120);
      }
    }
    const invitedNow = view && view.proposal && view.proposal.to === view.me && !(old && old.proposal && old.proposal.to === view.me);
    if (invitedNow) { sound('mail'); try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) { /* không rung được */ } }
    st.view = view;
    st.deadline = view && view.turn_ms_left != null ? now() + view.turn_ms_left : null;
    const mine = myTurn(view);
    const key = view && `${view.round}:${view.current}:${view.phase}`;
    if (mine && st.lastTurn !== key) { sound('turn'); try { navigator.vibrate && navigator.vibrate(120); } catch (e) { /* không rung được */ } }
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
    st.peekDeck = (r && r.deck) || [];
    st.peekVals = (r && r.values) || {};
    render();
  }

  const myTurn = (v) => !!(v && v.status === 'playing' && v.me != null && v.current === v.me && !st.watching);
  const seatOf = (v, id) => v && v.seats.find((s) => s.id === id);
  const secsLeft = () => (st.deadline == null ? null : Math.max(0, Math.ceil((st.deadline - now()) / 1000)));
  // thanh thời gian theo độ dài lượt server gửi (lượt cái dài hơn lượt nhà con)
  const turnPct = (d) => Math.max(0, Math.min(100, (((d != null ? d : st.deadline) - now()) / ((st.view && st.view.turn_ms_total) || TURN_MS)) * 100));

  // ---------- thao tác ----------
  async function act(op, payload) { const r = await call(op, payload); if (r && !['draw', 'start'].includes(op)) sound(op === 'stand' ? 'pass' : 'card'); return r; }

  async function onClick(e) {
    const t = e.target.closest('[data-xd]');
    if (!t) return;
    const a = t.dataset.xd;
    if (a === 'close') { close(); return; }
    if (a === 'theme') { cycleTheme(); return; }
    if (a === 'to-tl') { close(); if (window.TL) window.TL.open(); return; }
    if (a === 'shop') { close(); if (window.TL) window.TL.shop(); return; }
    if (a === 'to-bc') { close(); if (window.BC) window.BC.open(); return; }
    if (a === 'to-lt') { close(); if (window.LT) window.LT.open(); return; }
    if (a === 'refresh') { loadLobby(); return; }
    if (a === 'petals') { if (window.TetFx) { window.TetFx.togglePetals(); window.TetFx.decorate(root); } render(); return; }
    if (a === 'lixi') {
      const to = st.throwMenu, amt = +t.dataset.amount, nm = (seatOf(st.view, to) || {}).name;
      st.throwMenu = null; render();
      if (confirm(`Lì xì ${fmt(amt)} vàng cho ${nm}? Vàng trừ thật từ nhân vật của bạn.`)) { const r = await call('lixi', { to, amount: amt }); if (r) say(`Đã lì xì ${nm} ${fmt(amt)} vàng 🧧`); }
      return;
    }
    if (a === 'sound') { if (window.Sound) window.Sound.toggle(); render(); return; }
    if (a === 'react') { call('react', { emoji: t.dataset.emoji }); st.chatOpen = false; render(); return; }
    if (a === 'seat') { const id = parseTarget(t.dataset.id); st.throwMenu = st.throwMenu === id ? null : id; render(); return; }
    if (a === 'throw') { const to = st.throwMenu; st.throwMenu = null; render(); call('throw', { to, item: t.dataset.item }); return; }
    if (a === 'phrase') { call('chat', { text: t.dataset.text }); st.chatOpen = false; render(); return; }
    if (a === 'chat-toggle') { st.chatOpen = !st.chatOpen; render(); if (st.chatOpen) { const i = root.querySelector('.tl-chat-pop input'); if (i) i.focus(); } return; }
    if (a === 'history') { const r = await call('history'); st.games = (r && r.games) || []; st.screen = 'history'; render(); return; }
    if (a === 'game') { const r = await call('game', { id: +t.dataset.id }); if (r) { st.game = r.game; st.screen = 'game'; render(); } return; }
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
    if (a === 'peek') { st.peek = !st.peek; st.peekHands = {}; st.peekDeck = []; st.peekVals = {}; if (st.peek) refreshPeek(); render(); return; }
    if (a === 'admin-close') { if (confirm('Đóng bàn này? Ván đang chơi bị hủy, không trả tiền.')) { await call('admin_close', { id: st.watching || st.roomId }); } return; }
    if (a === 'propose') { const sel = root.querySelector('#xd-propose'); if (sel && sel.value) act('propose', { target: parseTarget(sel.value) }); return; }
    if (a === 'check') { act('check', { target: parseTarget(t.dataset.id) }); return; }
    if (a === 'pick') { const c = t.dataset.card; if (st.sel.has(c)) st.sel.delete(c); else st.sel.add(c); render(); return; }
    if (a === 'show') { const r = await act('show', { cards: [...st.sel] }); if (r) st.sel.clear(); render(); return; }
    if (a === 'add_bot') { act('add_bot', { level: t.dataset.level || 'normal' }); return; }
    if (a === 'private') { act('private', { private: !(st.view && st.view.private) }); return; }
    if (a === 'invite-open') { st.inviteOpen = !st.inviteOpen; if (st.inviteOpen) { const r = await call('friends'); st.friends = (r && r.friends) || []; } render(); return; }
    if (a === 'invite') { const r = await call('invite', { uid: +t.dataset.uid }); if (r) say(`Đã mời ${t.dataset.name}.`); return; }
    if (a === 'remove-bot') { act('remove_bot', { id: t.dataset.id }); return; }
    if (a === 'yes' || a === 'no') { act('answer', { yes: a === 'yes' }); return; }
    if ((a === 'draw' || a === 'stand') && dealing()) return;
    if (['start', 'draw', 'stand', 'check_all', 'rotate'].includes(a)) { act(a); }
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
    else if (f.dataset.xdForm === 'chat') { const text = String(d.get('text') || '').trim(); if (text && await call('chat', { text })) { st.chatOpen = false; render(); } }
    else if (f.dataset.xdForm === 'stake') { const r = await act('stake', { stake: Number(d.get('stake') || 0) }); if (r) say('Đã đổi mức cược.'); }
  }

  async function join(id) {
    if (!id) return;
    const r = await call('join', { id });
    if (r) { st.roomId = r.id; st.watching = null; setView(r.view); st.screen = 'table'; render(); }
  }

  // ---------- chat bàn, biểu cảm, ném đồ (như Tiến Lên) ----------
  // chat như trên bản đồ: nút tròn 💬, khung biểu cảm / câu có sẵn / ô gõ; tin hiện bong bóng trên ghế người nói
  // khung chat ở lớp riêng gắn vào body: bàn vẽ lại (có người đánh / rút bài) không đụng tới ô đang gõ
  function chatLayer() {
    let l = document.getElementById('xd-chat-layer');
    if (!l) {
      l = document.createElement('div');
      l.id = 'xd-chat-layer';
      l.className = 'tl-chat-layer';
      document.body.appendChild(l);
      l.addEventListener('click', onClick);
      l.addEventListener('submit', onSubmit);
    }
    return l;
  }
  function chatPopHtml() {
    const m = st.meta || {};
    return `<div class="tl-chat-pop" role="dialog" aria-label="Chat bàn">
        <div class="tl-reacts">${(m.reactions || []).map((e) => `<button class="btn" data-xd="react" data-emoji="${e}">${e}</button>`).join('')}</div>
        <div class="tl-phrases">${(m.phrases || []).map((p) => `<button class="btn small-btn" data-xd="phrase" data-text="${esc(p)}">${esc(p)}</button>`).join('')}</div>
        <form data-xd-form="chat" class="chat-form"><input name="text" maxlength="200" placeholder="Nhắn cả bàn…" autocomplete="off" aria-label="Tin nhắn"><button class="btn">Gửi</button></form></div>`;
  }
  function syncChatPop() {
    const l = chatLayer();
    const want = st.open && st.chatOpen && (st.screen === 'table');
    if (!want) { if (l.firstChild) l.innerHTML = ''; return; }
    if (root) { l.dataset.tlTheme = root.dataset.tlTheme || ''; l.dataset.tet = root.dataset.tet || ''; }
    if (l.firstChild) return;
    l.innerHTML = chatPopHtml();
    const inp = l.querySelector('input');
    if (inp && !matchMedia('(pointer: coarse)').matches) inp.focus();
  }

  function viewChat() {
    if (st.watching || !st.view || st.view.me == null) return '';
    const m = st.meta || {};
    return `<button class="chat-btn tl-chat-btn" data-xd="chat-toggle" aria-label="${st.chatOpen ? 'Đóng chat' : 'Mở chat'}">${st.chatOpen ? '✕' : '💬'}</button>`;
  }

  function onFx(f) {
    if (!st.open) return;
    const t = now();
    if (f.kind === 'reaction') { st.reactions[f.seat] = { emoji: f.emoji, until: t + 3000 }; render(); return; }
    if (f.kind === 'lixi' && window.TetFx) {
      const pod = (id) => root.querySelector(`[data-pod="${CSS.escape(String(id))}"]`);
      const v = st.view, nm = (id) => ((v && seatOf(v, id)) || {}).name || '';
      window.TetFx.lixi(pod(f.from), pod(f.to), f.amount, () => { if (v && f.to === v.me) say(`🧧 ${nm(f.from)} lì xì bạn ${fmt(f.amount)} vàng!`); });
      return;
    }
    if (f.kind === 'throw') {
      const item = ((st.meta && st.meta.throws) || []).find((i) => i.id === f.item) || { emoji: '❓', mark: '' };
      const land = () => { st.marks[f.to] = { text: item.emoji + (item.mark || ''), until: now() + 3700 }; sound('hit'); render(); if (window.TetFx) window.TetFx.landed(root.querySelector(`[data-pod="${CSS.escape(String(f.to))}"]`), f.item); };
      if (!flyThrow(f.from, f.to, item.emoji, land)) land();
    }
  }

  function onChat(msg) {
    st.chat = st.chat.concat([msg]).slice(-50);
    if (msg.seat != null) st.speech[msg.seat] = { text: msg.text, until: now() + 5000 };
    if (st.open && st.screen === 'table') render();
  }

  // món ném bay theo đường cong từ ghế người ném tới ghế người nhận
  function flyThrow(from, to, emoji, done) {
    if (!root) return false;
    const a = root.querySelector(`[data-pod="${CSS.escape(String(from))}"]`), b = root.querySelector(`[data-pod="${CSS.escape(String(to))}"]`);
    if (!a || !b) return false;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const x0 = ra.left + ra.width / 2, y0 = ra.top + ra.height / 2, dx = rb.left + rb.width / 2 - x0, dy = rb.top + rb.height / 2 - y0;
    const el = document.createElement('div');
    el.className = 'tl-throw-fly';
    el.textContent = emoji;
    el.style.left = x0 + 'px';
    el.style.top = y0 + 'px';
    flyLayer().appendChild(el);
    const lift = -Math.max(60, Math.hypot(dx, dy) * 0.35);
    const anim = el.animate([
      { transform: 'translate(-50%,-50%) scale(0.6) rotate(0deg)' },
      { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 + lift}px)) scale(1.5) rotate(360deg)`, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1) rotate(720deg)` },
    ], { duration: 650, easing: 'ease-in-out' });
    let fired = false;
    const fin = () => { if (fired) return; fired = true; el.remove(); done(); };
    anim.onfinish = fin;
    setTimeout(fin, 900);
    sound('deal');
    return true;
  }

  async function loadChat() { const r = await call('chat_history'); st.chat = (r && r.chat) || []; }

  // ---------- ván đã chơi ----------
  const outLabel = (p) => (p.dealer ? '🎩 Làm cái' : p.outcome === 'win' ? `Thắng${p.mult > 1 ? ' ×' + p.mult : ''}` : p.outcome === 'lose' ? `Thua${p.mult > 1 ? ' ×' + p.mult : ''}` : p.outcome === 'push' ? 'Hòa' : '—');
  const outCls = (p) => (p.dealer ? '' : p.outcome === 'win' ? 'good' : p.outcome === 'lose' ? 'bad' : '');
  const when = (t) => { try { return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); } catch (e) { return ''; } };
  function viewHistory() {
    const rows = (st.games || []).map((g) => `<div class="item"><div class="grow">
        <div class="name"><span class="tag ${outCls(g.me)}">${outLabel(g.me)}</span> ${g.me.delta ? `<b class="${g.me.delta > 0 ? 'up' : 'down'}">${signed(g.me.delta)}</b>` : ''}</div>
        <div class="small muted">${when(g.at)} · ${g.players.length} người · cái ${esc(g.dealer || '—')} · ${g.stake ? `cược ${fmt(g.stake)}` : 'chơi vui'}</div></div>
        <button class="btn" data-xd="game" data-id="${g.id}">Xem</button></div>`).join('');
    return `${head('📜 Ván Xì Dách đã chơi', '<button class="btn" data-xd="lobby">‹ Sảnh</button>')}
      <div class="card"><div class="list">${rows || '<p class="small muted">Chưa có ván nào.</p>'}</div></div>`;
  }
  function viewGame() {
    const g = st.game;
    const ps = g.players.slice().sort((a, b) => (b.dealer ? 1 : 0) - (a.dealer ? 1 : 0));
    const rows = ps.map((p) => `<div class="item xd-game-row ${p.id === g.me.id ? 'me' : ''}"><div class="grow">
        <div class="name">${p.dealer ? '🎩 ' : ''}${esc(p.name)}${p.bot ? ' 🤖' : ''}${p.id === g.me.id ? ' <small class="muted">(bạn)</small>' : ''}</div>
        <div class="xd-cards">${(p.cards || []).map((c) => cardImg(c, 'xd-mini')).join('')}</div>
        <div class="small">${p.points != null ? `${p.points} điểm${p.kind && p.kind !== 'normal' ? ' · ' + (KIND[p.kind] || p.kind) : ''}` : ''}${p.why ? ` · ${esc(p.why)}` : ''}</div></div>
        <div class="xd-game-res"><span class="tag ${outCls(p)}">${outLabel(p)}</span>${p.delta ? `<b class="${p.delta > 0 ? 'up' : 'down'}">${signed(p.delta)}</b>` : ''}</div></div>`).join('');
    return `${head(`Ván ${g.round} · ${when(g.at)}`, '<button class="btn" data-xd="history">‹ Danh sách</button>')}
      <div class="card"><p class="small muted">${g.stake ? `Cược ${fmt(g.stake)} vàng mỗi nhà con` : 'Chơi vui'} · cái ${esc(g.dealer || '—')}</p><div class="list">${rows}</div></div>`;
  }

  // ---------- vẽ ----------
  function head(title, right) {
    return `<div class="tl-head"><div class="tl-head-top"><button class="btn" data-xd="close">‹ Bản đồ</button><h2 class="grow">${title}</h2>${window.TetFx ? window.TetFx.petalBtn('data-xd') : ''}${themeBtn()}</div>${right ? `<div class="tl-head-actions">${right}</div>` : ''}</div>`;
  }
  const bcOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.baucua);
  // Lô tô (DECISIONS "Lô tô"): tab khi quản trị mở / theo lịch Tết
  const ltOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.loto);
  const tabs = () => `<div class="xd-tabs"><button class="btn" data-xd="to-tl">🃏 Tiến Lên</button><button class="btn primary" aria-pressed="true">🂡 Xì Dách</button>${bcOpen() ? '<button class="btn" data-xd="to-bc">🦀 Bầu Cua</button>' : ''}${ltOpen() ? '<button class="btn" data-xd="to-lt">🎱 Lô tô</button>' : ''}</div>`;

  function viewLobby() {
    const m = st.meta || {};
    const rooms = st.rooms.map((r) => `<div class="item tl-room"><div class="grow"><div class="name">Bàn <span class="tl-code">${esc(r.id)}</span></div>
      <div class="small muted">${esc(r.host_name || '—')} · ${r.players}/${r.max} người · ${r.playing ? 'đang chơi' : 'đang chờ'} · ${r.stake ? `cược ${fmt(r.stake)} vàng` : 'chơi vui'} · ${r.mode === 'rotate' ? 'cái xoay vòng' : 'cái cố định'}</div></div>
      ${r.players < r.max ? `<button class="btn primary" data-xd="join" data-id="${esc(r.id)}">Vào</button>` : ''}<button class="btn" data-xd="watch" data-id="${esc(r.id)}">👀 Xem</button></div>`).join('');
    return `${head('🎴 Sòng bài', '<button class="btn" data-xd="shop">🛍 Cửa hàng</button><button class="btn" data-xd="history">📜 Ván đã chơi</button>')}${window.TetFx ? window.TetFx.banner() : ''}${tabs()}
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
        <p>Nhà con dưới 16 (non) phải rút; dằn (2 lá) / dừng (từ 3 lá) khi còn non bị phạt ×2. Quắc (trên 21) thua ×1, trên 27 thua ×2; cái cũng quắc thì hòa. Ngũ linh (5 lá ≤ 21) thắng ×1, không tự lật; gặp cái ngũ linh thì ít điểm hơn thắng.</p>
        <p>Nhà cái 2 lá đủ 15, từ 3 lá đủ 16 mới được xét bài; xét ai thì tính ngay lúc đó, cái rút thêm sau không đổi. Nhà con mỗi lượt ${Math.round(TURN_MS / 1000)} giây; nhà cái 30 giây + 3 giây mỗi nhà con chưa xét (tối đa 60), tính lại sau mỗi lần rút / xét. Mất kết nối / ra app khác: vào lại trong 60 giây thì vẫn chơi tiếp, quá thì thua cược. Bấm Rời bàn giữa ván là thua.</p></div>`;
  }

  // khoe bài: chọn lá ở tay mình rồi bấm (mọi lúc trong ván, kể cả chưa tới lượt)
  function showBar(v, mine) {
    if (v.status !== 'playing' || !mine || !mine.in_game || mine.result) return '';
    const n = [...st.sel].filter((c) => (mine.cards || []).includes(c) && !(mine.shown || []).includes(c)).length;
    return `<div class="tl-actions xd-show"><button class="btn" data-xd="show" ${n ? '' : 'disabled'}>👀 Khoe ${n || ''} lá cho cả bàn</button>
      <span class="small muted">${n ? '' : 'Bấm vào lá bài của bạn để chọn lá muốn khoe.'}</span></div>`;
  }

  // mời bạn (như Tiến Lên): bạn bè, tin riêng kèm mã bàn
  function viewInvite() {
    if (!st.inviteOpen || st.watching) return '';
    const fr = st.friends || [];
    return `<div class="card tl-invite"><div class="row"><h3 class="grow">👥 Mời bạn vào bàn</h3><button class="btn" data-xd="invite-open">✕</button></div>
      <div class="list">${fr.map((f) => `<div class="item"><div class="grow"><div class="name">${f.online ? '🟢' : '⚪'} ${esc(f.name)}</div><div class="small muted">Cấp ${f.level || '?'}${f.online ? '' : ' · offline'}</div></div>
        <button class="btn ${f.online ? 'primary' : ''}" data-xd="invite" data-uid="${f.id}" data-name="${esc(f.name)}">Mời</button></div>`).join('') || '<p class="small muted">Chưa có bạn bè. Kết bạn ở hồ sơ người chơi hoặc Menu → Bạn bè.</p>'}</div>
      <p class="small muted">Lời mời gửi bằng tin riêng kèm mã bàn; bạn bấm 🂡 Vào bàn là vào.</p></div>`;
  }

  // lời mời đến (ui.js gọi khi có tin riêng): `🂡 … [mã]`
  function inviteRoom(text) {
    const m = /^🂡.*\[([A-Za-z0-9_-]{4,16})\]/.exec(String(text || ''));
    return m ? m[1] : null;
  }
  function invited(name, id) {
    let el = document.getElementById('xd-invite-pop');
    if (!el) { el = document.createElement('div'); el.id = 'xd-invite-pop'; document.body.appendChild(el); }
    el.className = 'tl-invite-pop';
    el.innerHTML = `<span>🂡 <b>${esc(name)}</b> mời bạn vào bàn Xì Dách</span><button class="btn primary" data-pop="join">Vào bàn</button><button class="btn" data-pop="close">✕</button>`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-pop]');
      if (!b) return;
      el.remove();
      if (b.dataset.pop === 'join') openJoin(id);
    };
    sound('mail');
    clearTimeout(invited.t);
    invited.t = setTimeout(() => el && el.remove(), 30000);
  }
  // mở sòng rồi ngồi vào bàn (từ lời mời)
  async function openJoin(id) {
    if (window.TL && window.TL.isOpen()) window.TL.close();
    ensureRoot(); applyTheme();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    await loadLobby(false);
    await join(id);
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
          <button class="btn primary" data-xd="draw" ${mine.count >= 5 || dealing() ? 'disabled' : ''}>🂠 Rút bài</button>
          <button class="btn ${p < 16 ? 'danger' : ''}" data-xd="stand" ${dealing() ? 'disabled' : ''}>✋ ${stopWord(mine.count)}${p < 16 ? ' (non, phạt ×2)' : ''}</button></div>`;
      }
      return `<div class="tl-myturn">🎩 Bạn là nhà cái: rút hoặc xét bài</div><div class="tl-actions">
        <button class="btn" data-xd="draw" ${mine.count >= 5 || mine.kind === 'quac' || dealing() ? 'disabled' : ''}>🂠 Rút bài</button>
        <button class="btn primary" data-xd="check_all" ${v.dealer_ready ? '' : 'disabled'}>Xét hết</button>
        ${v.dealer_ready ? '' : `<p class="small muted">Cần ${mine.count === 2 ? '15' : '16'} điểm mới được xét (2 lá cần 15, từ 3 lá cần 16).</p>`}</div>`;
    }
    const host = v.host === v.me;
    const others = v.seats.filter((s) => !s.dealer);
    const free = v.seats.length < ((st.meta && st.meta.max_seats) || 15);
    const m = st.meta || {};
    const code = `<p class="small muted">${v.stake ? `Cược ${fmt(v.stake)} vàng mỗi nhà con · nhà con cần ${fmt((m.min_balance_mult || 2) * v.stake)} vàng.` : 'Chơi vui, không mất vàng.'} Mã bàn: <span class="tl-code">${esc(v.id)}</span> (gửi cho bạn để vào cùng).</p>`;
    if (!host) return `<div class="card tl-waiting"><p class="muted">Đang chờ chủ phòng chia ván mới…</p>${free ? '<button class="btn" data-xd="invite-open">👥 Mời bạn</button>' : ''}${code}</div>${viewInvite()}`;
    return `<div class="card tl-waiting">
      <button class="btn primary block" data-xd="start" ${v.seats.length < 2 ? 'disabled' : ''}>Chia bài${v.seats.length < 2 ? ' (cần ít nhất 2 người)' : ''}</button>
      <div class="tl-host-row">
        ${v.stake === 0 && free ? '<button class="btn" data-xd="add_bot" data-level="easy">+ Máy dễ</button><button class="btn" data-xd="add_bot" data-level="normal">+ Máy thường</button>' : ''}
        <button class="btn" data-xd="private">${v.private ? '🔓 Cho hiện ở sảnh' : '🔒 Ẩn khỏi sảnh'}</button>
        ${free ? '<button class="btn" data-xd="invite-open">👥 Mời bạn</button>' : ''}</div>
      ${v.seats.some((s) => s.bot) ? '' : `<form data-xd-form="stake" class="tl-form row"><label class="small grow">Mức cược (tối đa ${fmt(m.stake_max || 10000000)})<input type="number" name="stake" min="0" max="${m.stake_max || 10000000}" step="10" value="${v.stake}"></label><button class="btn">Đổi</button></form>`}
      <div class="row xd-host">
        ${v.mode !== 'rotate' ? '<button class="btn" data-xd="rotate">🔄 Cái xoay vòng</button>' : ''}
        ${others.length ? `<select id="xd-propose">${others.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select><button class="btn" data-xd="propose">🎩 Đề xuất làm cái</button>` : ''}</div>
${code}</div>${viewInvite()}`;
  }

  // ---------- bàn: bàn bầu dục ở giữa, bộ bài úp giữa bàn, ghế quanh bàn (mình luôn ở dưới) ----------
  // 2 lá thì "Dằn", từ 3 lá thì "Dừng" (anh yêu cầu 2026-11-21)
  const stopWord = (n) => ((n || 0) <= 2 ? 'Dằn' : 'Dừng');
  const isDealerOf = (v, s) => (v.phase ? s.game_dealer : s.dealer);
  const resLabel = (r) => (r.outcome === 'win' ? 'Thắng' : r.outcome === 'lose' ? 'Thua' : 'Hòa') + (r.mult > 1 ? ' ×' + r.mult : '');
  const resCls = (r) => (r.outcome === 'win' ? 'good' : r.outcome === 'lose' ? 'bad' : 'push');

  // thứ tự ghế quanh bàn bắt đầu từ mình (dưới cùng), đi theo chiều kim đồng hồ
  function ringOrder(v) {
    const ids = v.seats.map((s) => s.id);
    const i = Math.max(0, ids.indexOf(v.me));
    return v.seats.slice(i).concat(v.seats.slice(0, i));
  }

  const dealing = () => st.dealing > now();
  function podHtml(v, s, pos, dense) {
    const cur = v.status === 'playing' && v.current === s.id;
    const me = s.id === v.me;
    const dealer = isDealerOf(v, s);
    const peek = st.peek && st.peekHands[String(s.id)];
    const peekVal = peek && st.peekVals[String(s.id)];
    const shown = s.shown || [];
    const mini = (c, cls) => cardImg(c, 'xd-mini ' + (cls || ''));
    const cards = s.cards ? s.cards.map((c) => mini(c, shown.includes(c) ? 'shown' : '')).join('')
      : peek ? peek.map((c) => mini(c, 'peek')).join('')
      : s.in_game ? shown.map((c) => mini(c, 'shown')).join('') + Array.from({ length: Math.max(0, (s.count || 0) - shown.length) }, () => `<span class="xd-mini-back">${backHtml(s.back)}</span>`).join('') : '';
    const r = s.result;
    const fresh = r && st.freshRes.has(String(s.id));
    const canCheck = v.phase === 'dealer' && v.me === v.dealer && !s.game_dealer && s.in_game && !r && !st.watching;
    const t = now();
    const target = !me && v.me != null && !st.watching;
    const tet = window.TetFx && window.TetFx.on && window.TetFx.info;
    const lixiRow = tet && !s.bot && (tet.lixi || []).length ? `<div class="tl-lixi-row"><span>🧧 Lì xì</span>${tet.lixi.map((a) => `<button class="btn" data-xd="lixi" data-amount="${a}">${fmt(a)}</button>`).join('')}</div>` : '';
    const menu = target && st.throwMenu === s.id && st.meta && st.meta.throws ? `<div class="tl-throw tl-throw-sheet" role="dialog"><div class="tl-throw-head"><b>Ném đồ / lì xì cho ${esc(s.name)}</b><button class="btn" data-xd="seat" data-id="${esc(s.id)}" aria-label="Đóng">✕</button></div><div class="tl-throw-items">${st.meta.throws.map((i) => `<button class="btn" data-xd="throw" data-item="${i.id}" title="${esc(i.name)} (${i.price} vàng)"><span>${i.emoji}</span><small>${i.price}</small></button>`).join('')}</div>${lixiRow}</div>` : '';
    if (menu) st.sheet = menu;
    return `<div class="tl-seat xd-pod ${cur ? 'current' : ''} ${dealer ? 'is-dealer' : ''} ${me ? 'is-me' : ''} ${dense ? 'dense' : ''} ${target ? 'target' : ''} ${menu ? 'menu-open' : ''}" data-pod="${esc(s.id)}" ${target ? `data-xd="seat" data-id="${esc(s.id)}" title="Bấm để ném đồ"` : ''} style="left:${pos.x}%;top:${pos.y}%">
      ${st.marks[s.id] && st.marks[s.id].until > t ? `<span class="tl-mark">${esc(st.marks[s.id].text)}</span>` : ''}
      ${st.reactions[s.id] && st.reactions[s.id].until > t ? `<span class="tl-react">${esc(st.reactions[s.id].emoji)}</span>` : ''}
      ${st.speech[s.id] && st.speech[s.id].until > t ? `<span class="tl-speech xd-speech">💬 ${esc(st.speech[s.id].text)}</span>` : ''}
      ${dealer ? '<span class="xd-dealer-chip" title="Nhà cái">🎩 CÁI</span>' : ''}
      <div class="tl-name">${cur ? '<span class="tl-turn-arrow">▶</span>' : ''}${s.host ? '👑' : ''}${esc(s.name)}${s.bot ? ' 🤖' : ''}${s.connected ? '' : ' 📵'}</div>
      <div class="xd-fan">${cards}</div>
      <div class="xd-pod-row">${s.points != null ? `<span class="xd-pts">${s.kind && s.kind !== 'normal' ? KIND[s.kind] : s.points}</span>` : peekVal ? `<span class="xd-pts peek" title="Điểm (chỉ quản trị thấy)">👁 ${peekVal.kind && peekVal.kind !== 'normal' ? KIND[peekVal.kind] : peekVal.points}</span>` : ''}
        ${s.stood && !r && !dealer && v.status === 'playing' ? `<span class="xd-pts dim">${stopWord(s.count)}</span>` : ''}
        ${v.stake > 0 && s.in_game && !dealer && !r ? `<span class="xd-chip" title="Cược">${fmt(v.stake)}</span>` : ''}
        ${cur && secsLeft() != null ? `<span class="tl-timer num" data-deadline="${st.deadline}">${secsLeft()}s</span>` : ''}</div>
      ${r ? `<div class="xd-stamp ${resCls(r)} ${fresh ? 'pop' : ''}" title="${esc(r.why)}">${resLabel(r)}</div>` : ''}
      ${s.delta ? `<div class="xd-delta ${s.delta > 0 ? 'good' : 'bad'}">${window.Money.signed(s.delta)}</div>` : ''}
      ${s.gold != null && !s.delta ? `<div class="xd-gold num money-line" title="${fmt(s.gold)} vàng">💰${window.Money.short(s.gold)}</div>` : ''}
      ${canCheck ? `<button class="btn primary xd-check" data-xd="check" data-id="${esc(s.id)}" ${v.dealer_ready ? '' : 'disabled'}>Xét</button>` : ''}
      ${s.bot && v.host === v.me && v.status !== 'playing' && !st.watching ? `<button class="btn xd-check" data-xd="remove-bot" data-id="${esc(s.id)}">Bỏ máy</button>` : ''}
      ${cur && st.deadline != null ? `<div class="tl-turnbar ${secsLeft() <= 5 ? 'urgent' : ''}" data-bar="${st.deadline}"><i style="width:${turnPct()}%"></i></div>` : ''}
    </div>`;
  }

  function centreHtml(v) {
    const left = v.status === 'playing' || v.phase ? (v.deck != null ? v.deck : 52) : 52;
    const cur = seatOf(v, v.current);
    const msg = v.status !== 'playing'
      ? (v.phase ? 'Ván xong' : 'Chờ chia bài')
      : v.phase === 'dealer' ? `Nhà cái <b>${esc(cur && cur.name)}</b> rút / xét bài` : `Lượt <b>${esc(cur && cur.name)}</b>`;
    const backs = Array.from({ length: Math.min(5, Math.ceil(left / 10)) }, (_, i) => `<span class="xd-deck-card" style="transform:translate(${-i * 1.5}px,${-i * 1.5}px)">${backHtml(st.myBack)}</span>`).join('');
    // quản trị 👁: lá sắp bốc (trái → phải là thứ tự rút), chỉ máy quản trị thấy
    const next = st.peek && v.status === 'playing' && st.peekDeck.length
      ? `<div class="xd-peek-deck" title="Lá sắp bốc (chỉ quản trị thấy)">👁 ${st.peekDeck.map((c, i) => `<span class="xd-peek-n">${i + 1}</span>${cardImg(c, 'mini peek')}`).join('')}</div>` : '';
    return `<div class="xd-centre">${next}<div class="xd-deck" title="Còn ${left} lá">${backs}</div>
      <div class="xd-deck-n">${left} lá</div><div class="xd-centre-msg">${msg}</div>
      ${v.stake ? `<div class="xd-centre-stake">Cược ${fmt(v.stake)}</div>` : '<div class="xd-centre-stake">Chơi vui</div>'}</div>`;
  }

  // bài của mình to ở dưới bàn: bấm chọn lá để khoe; tem kết quả khi bị xét
  function myHandHtml(v) {
    const s = seatOf(v, v.me);
    if (!s || !s.cards || st.watching) return '';
    const shown = s.shown || [];
    const canPick = v.status === 'playing' && !s.result;
    const card = (c) => `<span class="xd-pick ${st.sel.has(c) ? 'sel' : ''} ${shown.includes(c) ? 'shown' : ''}" ${canPick ? `data-xd="pick" data-card="${c}"` : ''}>${cardImg(c, 'xd-big')}</span>`;
    const r = s.result;
    return `<div class="xd-myhand ${myTurn(v) ? 'my-turn' : ''}">
      <div class="xd-myhand-cards">${s.cards.map(card).join('')}</div>
      <div class="xd-myhand-info"><span class="xd-pts big">${s.points} điểm${s.kind && s.kind !== 'normal' ? ' · ' + KIND[s.kind] : ''}</span>
        ${r ? `<span class="xd-stamp inline ${resCls(r)}">${resLabel(r)} · ${esc(r.why)}</span>` : ''}</div></div>`;
  }

  function viewTable() {
    const v = st.view;
    const next = v.status !== 'playing' && v.phase ? seatOf(v, v.dealer) : null;
    const admin = window.Net.role === 'admin';
    const right = `${admin && !st.watching ? `<button class="btn tl-peek-btn" data-xd="peek" aria-pressed="${st.peek}" style="opacity:${st.peek ? 0.6 : 0.18}">👁</button>` : ''}${admin ? '<button class="btn danger" data-xd="admin-close" title="Quản trị: đóng bàn">⛔</button>' : ''}<button class="btn" data-xd="sound" title="Âm thanh">${window.Sound && window.Sound.on ? '🔊' : '🔇'}</button>
      ${st.watching ? '<button class="btn" data-xd="lobby">Thôi xem</button>' : '<button class="btn" data-xd="lobby">Sảnh</button><button class="btn danger" data-xd="leave">Rời bàn</button>'}`;
    // lúc Tết, mặt bàn mặc định (nỉ xanh) tự thành Chiếu hoa ngày Tết
    const felt = (st.felt || 'felt') === 'felt' && window.TetFx && window.TetFx.on ? 'chieu_hoa' : (st.felt || 'felt');
    const order = ringOrder(v);
    const n = order.length, dense = n > 7;
    // ghế trên viền bầu dục: mình ở dưới (90°), đi theo chiều kim đồng hồ
    const pods = order.map((s, i) => {
      const a = (Math.PI / 2) + (i * 2 * Math.PI) / Math.max(n, 2);
      return podHtml(v, s, { x: 50 + 41 * Math.cos(a), y: 50 + 41 * Math.sin(a) }, dense);
    }).join('');
    const pr = v.proposal;
    const propHtml = pr && pr.to === v.me && !st.watching
      ? `<div class="xd-proposal-top" role="alertdialog"><div class="grow">🎩 <b>${esc((seatOf(v, pr.from) || {}).name || 'Chủ phòng')}</b> mời bạn <b>làm nhà cái</b> (cố định) và nhận luôn <b>chủ phòng</b>. Nhận không?</div>
        <div class="row"><button class="btn primary" data-xd="yes">Đồng ý</button><button class="btn" data-xd="no">Từ chối</button></div></div>`
      : pr && pr.from === v.me ? `<div class="xd-proposal-wait small">⏳ Đang chờ <b>${esc((seatOf(v, pr.to) || {}).name)}</b> trả lời lời mời làm cái…</div>` : '';
    return `${head('🂡 Xì Dách', right)}${propHtml}
      <div class="xd-table ${myTurn(v) ? 'my-turn' : ''}">
      <p class="small tl-info">Bàn <span class="tl-code">${esc(v.id)}</span> · ván ${v.round} · <span class="tag">${v.stake ? `Cược ${fmt(v.stake)}` : 'Chơi vui'}</span>${v.private ? ' <span class="tag">Riêng</span>' : ''}${st.watching ? ' · <b>Đang xem</b>' : ''}</p>
      <p class="small muted xd-info">${v.mode === 'rotate' ? 'Cái xoay vòng' : 'Cái cố định'}${v.note ? ` · ${esc(v.note)}` : ''}${next ? ` · Ván tới: <b>${esc(next.name)}</b> làm cái` : ''}</p>
      <div class="xd-ring ${dense ? 'dense' : ''}"><div class="tl-felt xd-oval felt-${esc(felt)} ${felt !== 'felt' ? 'felt-custom' : ''}"></div>${centreHtml(v)}${pods}</div>
      ${myHandHtml(v)}
      ${actions(v)}</div>
      ${viewChat()}${(() => { const m = st.throwMenu != null ? st.sheet || '' : ''; st.sheet = ''; return m; })()}`;
  }

  // lớp chứa lá đang bay: gắn vào body, không nằm trong nội dung bàn (vẽ lại bàn không xóa lá đang bay)
  function flyLayer() {
    let l = document.getElementById('xd-fly-layer');
    if (!l) { l = document.createElement('div'); l.id = 'xd-fly-layer'; document.body.appendChild(l); }
    return l;
  }

  // lá bay từ bộ bài giữa bàn tới ghế (chia bài, rút bài)
  function runFlights() {
    const list = st.flights;
    st.flights = [];
    if (!list.length || !root) return;
    const deck = root.querySelector('.xd-deck');
    if (!deck) return;
    const from = deck.getBoundingClientRect();
    let k = 0;
    list.forEach((f) => {
      const pod = root.querySelector(`[data-pod="${CSS.escape(String(f.id))}"] .xd-fan`);
      if (!pod) return;
      const to = pod.getBoundingClientRect();
      for (let j = 0; j < f.n; j++) {
        const el = document.createElement('div');
        el.className = 'xd-fly';
        el.innerHTML = backHtml(st.myBack);
        el.style.left = from.left + 'px';
        el.style.top = from.top + 'px';
        flyLayer().appendChild(el);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const anim = el.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${(dx > 0 ? 1 : -1) * 200}deg)`, opacity: 0.9 }],
          { duration: 360, delay: k * 90, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' });
        anim.onfinish = () => el.remove();
        setTimeout(() => el.remove(), 360 + k * 90 + 300);
        if (window.TetFx && k % 2 === 0) setTimeout(() => window.TetFx.petal(from.left + from.width / 2 + dx / 2, from.top + from.height / 2 + dy / 2), k * 90 + 180);
        // mỗi lá bay một tiếng phẩy (DECISIONS "Sòng bài: âm thanh")
        setTimeout(() => sound('deal'), k * 90 + 120);
        k++;
      }
    });
  }

  function render() {
    if (!root || !st.open) return;
    const body = (st.screen === 'table' && st.view) ? viewTable()
      : st.screen === 'history' ? viewHistory()
      : st.screen === 'game' && st.game ? viewGame()
      : viewLobby();
    const m = st.msg && st.msg.until > now() ? `<div class="tl-msg ${st.msg.bad ? 'bad' : ''}" role="status">${esc(st.msg.text)}</div>` : '';
    root.innerHTML = `<div class="tl-wrap">${body}${m}</div>`;
    if (window.TetFx) window.TetFx.decorate(root);
    syncChatPop();
    if (st.screen === 'table') requestAnimationFrame(() => { runFlights(); unveilPeek(); }); else st.flights = [];
  }

  window.addEventListener('resize', () => { if (st.open && st.screen === 'table') unveilPeek(); });
  // quản trị 👁: ô người chơi nào đè lên hàng lá sắp bốc thì làm mờ (nhìn xuyên thấy lá), không đổi bố cục
  function unveilPeek() {
    const deck = root && root.querySelector('.xd-peek-deck');
    const pods = root ? root.querySelectorAll('.xd-pod') : [];
    if (!deck) { pods.forEach((el) => el.classList.remove('peek-veil')); return; }
    const d = deck.getBoundingClientRect();
    pods.forEach((el) => {
      const r = el.getBoundingClientRect();
      el.classList.toggle('peek-veil', r.left < d.right && d.left < r.right && r.top < d.bottom && d.top < r.bottom);
    });
  }

  setInterval(() => {
    if (!st.open || !root) return;
    const t = now();
    root.querySelectorAll('[data-deadline]').forEach((el) => { el.textContent = Math.max(0, Math.ceil((+el.dataset.deadline - t) / 1000)) + 's'; });
    root.querySelectorAll('[data-bar]').forEach((el) => { const i = el.firstElementChild; if (i) i.style.width = turnPct(+el.dataset.bar) + '%'; el.classList.toggle('urgent', +el.dataset.bar - t <= 5000); });
    const exp = (o) => Object.keys(o).filter((k) => o[k].until <= t);
    const old = exp(st.reactions).concat(exp(st.marks), exp(st.speech));
    if (old.length) { [st.reactions, st.marks, st.speech].forEach((o) => exp(o).forEach((k) => delete o[k])); }
    if ((st.msg && st.msg.until <= t) || old.length) { if (st.msg && st.msg.until <= t) st.msg = null; if (!document.activeElement || document.activeElement.tagName !== 'INPUT') render(); }
  }, 500);

  function init() {
    if (!window.Net || !window.Net.onXd) return;
    window.Net.onXd(onXd);
    if (window.Net.onXdFx) { window.Net.onXdFx(onFx); window.Net.onXdChat(onChat); }
    window.Net.onXdLobby(() => { if (st.open && st.screen === 'lobby') loadLobby(); });
  }

  // kênh vừa nối lại: ngồi lại bàn / xem tiếp (vào lại trong thời gian chờ thì vẫn còn trong ván)
  async function rejoin() {
    if (st.roomId) {
      const r = await window.Net.xd('join', { id: st.roomId }).catch(() => null);
      if (r && r.view) { setView(r.view); if (st.open) render(); }
      else { st.roomId = null; if (st.screen === 'table') { st.screen = 'lobby'; say('Bạn đã bị loại khỏi bàn vì mất kết nối quá lâu.', true); loadLobby(); } }
    } else if (st.watching) {
      const r = await window.Net.xd('watch', { id: st.watching }).catch(() => null);
      if (r && r.view) { setView(r.view); if (st.open) render(); }
    }
  }

  async function resume() {
    const r = await window.Net.xd('resume', {}).catch(() => null);
    if (!r || !r.id || !r.view) return;
    ensureRoot(); applyTheme();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    await loadLobby(false);
    st.roomId = r.id; st.watching = null; st.screen = 'table';
    setView(r.view);
    render();
  }

  window.XD = {
    open, close, init, join, rejoin, inviteRoom, invited, openJoin, resume,
    isOpen: () => st.open,
    state: () => JSON.parse(JSON.stringify({ screen: st.screen, roomId: st.roomId, watching: st.watching, view: st.view })),
  };
})();
