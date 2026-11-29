/* Tiến Lên Miền Nam (Phase 17): sảnh, bàn bài, xem trận, xem lại ván.
 * Viết lại bằng JS thuần từ các LiveView của repo Tien-Len-Mien-Nam (table_live, lobby_live,
 * spectate_live, replay_live). Client không có luật: nút Đánh / Bỏ lượt / Chặt hiện theo
 * kết quả thử của server (lệnh "check"); bài người khác không bao giờ tới đây.
 * Mở bằng TL.open() (Menu → Sòng bài, chỉ hiện khi quản trị mở). */
(function () {
  'use strict';

  const RANKS = { 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14, 2: 15 };
  const SUITS = { S: 0, C: 1, D: 2, H: 3 };
  const SUIT_SYM = { S: '♠', C: '♣', D: '♦', H: '♥' };
  const PLACES = ['', 'Nhất', 'Nhì', 'Ba', 'Bét'];
  const MEDALS = ['', '🥇', '🥈', '🥉', ''];

  const st = {
    open: false, screen: 'lobby', meta: null, rooms: [], roomId: null, watching: null,
    view: null, sel: new Set(), checks: null, hintI: 0, deadline: null,
    chat: [], chatOpen: false, ticker: null, reactions: {}, marks: {}, speech: {}, puffs: {}, runaways: {},
    throwMenu: null, msg: null, games: [], replay: null, frame: 0, playing: null, busy: false,
    inviteOpen: false, friends: null,
    // quản trị xem bài đối thủ (DECISIONS "Tiến Lên: quản trị xem bài"): chỉ mình thấy
    peek: false, peekHands: {},
    // cửa hàng (mặt sau lá bài, bàn chơi; HacLong.TienLen.Shop)
    shop: null,
    // bàn như thật (anh yêu cầu 2026-11-21): bộ đã đánh trong vòng xếp chồng lệch dưới bộ mới; lá bay (chia, đánh)
    pile: [], flights: [], dealing: 0,
  };
  let root = null, checkTimer = null;

  // ---------- tiện ích ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('vi-VN'));
  const signed = (n) => (n > 0 ? '+' + fmt(n) : fmt(n));
  const now = () => Date.now();
  const parts = (code) => ({ rank: RANKS[code.slice(0, -1)], suit: SUITS[code.slice(-1)] });
  const cardKey = (code) => { const p = parts(code); return (p.rank - 3) * 4 + p.suit; };
  const cardLabel = (code) => code.slice(0, -1) + SUIT_SYM[code.slice(-1)];
  const cardSrc = (code) => `assets/cards/${code.replace(/^10/, 'T')}.svg`;
  const cardImg = (code, cls) => `<img class="tl-card ${cls || ''}" src="${cardSrc(code)}" alt="${cardLabel(code)}" title="${cardLabel(code)}" draggable="false">`;
  const typeName = (t) => (st.meta && st.meta.types[t]) || t;
  const instName = (t) => (st.meta && st.meta.instants[t]) || t;
  const player = (v, seat) => v && v.players.find((p) => p.seat === seat);
  const nameOf = (seat) => { const p = player(st.view, seat); return p ? p.name : `Ghế ${seat + 1} (đã rời)`; };
  const sound = (n) => { try { window.Sound && window.Sound.play(n); } catch (e) { /* bỏ qua */ } };

  function say(text, bad) { st.msg = { text, bad, until: now() + 3500 }; render(); }
  async function call(op, payload) {
    try { return await window.Net.tl(op, payload); } catch (e) { say((e && e.msg) || 'Có lỗi xảy ra', true); sound('error'); return null; }
  }

  // ---------- mở / đóng ----------
  // giao diện sáng / tối của sòng bài (như repo Tiến Lên: Theo máy → Sáng → Tối), lưu ở máy này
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
  const themeBtn = () => { const t = THEMES.find((x) => x[0] === themeNow()) || THEMES[0]; return `<button class="btn tl-theme" data-tl="theme" title="Giao diện: ${t[2]} (bấm để đổi)" aria-label="Giao diện: ${t[2]}">${t[1]}</button>`; };
  if (window.matchMedia) try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme); } catch (e) { /* trình duyệt cũ */ }

  function ensureRoot() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'tl-root';
    root.className = 'tl-overlay';
    root.hidden = true;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    applyTheme();
  }

  async function open() {
    ensureRoot();
    st.open = true;
    root.hidden = false;
    document.body.classList.add('tl-on');
    await loadLobby(true);
  }

  function close() {
    st.open = false;
    { const cl = document.getElementById('tl-chat-layer'); if (cl) cl.innerHTML = ''; }
    if (window.TetFx) { const dd = document.getElementById('tet-deco'); if (dd) dd.remove(); }
    if (root) root.hidden = true;
    document.body.classList.remove('tl-on');
  }

  // `resume`: đang ngồi bàn thì vào thẳng bàn (lúc mở); bấm "Sảnh" thì ở lại sảnh
  // ---------- cửa hàng ----------
  async function loadShop() { const r = await call('shop'); if (r) st.shop = r.shop; }
  async function openShop() { await loadShop(); if (st.shop) { st.screen = 'shop'; render(); } }
  async function shopAct(op, id) {
    const r = await call(op, { id });
    if (r) { st.shop = r.shop; say(op === 'shop_buy' ? 'Đã mua. Bấm Dùng để dùng.' : 'Đã dùng.'); sound('coin'); }
    render();
  }
  // chưa chọn (máy chơi, người cũ) = Heo đất, mặt sau mặc định
  const backHtml = (id) => { id = id || 'heo_dat'; if (id === 'classic') return cardImg('1B', 'back'); const ic = ((window.GAME_DATA && window.GAME_DATA.RULES && window.GAME_DATA.RULES.tlBackIcons) || {})[id] || ''; return `<span class="tl-card back card-back-custom back-${esc(id)}"><i>${esc(ic)}</i></span>`; };
  // mặt bàn chung do quản trị đặt (không bán)
  // lúc Tết, mặt bàn mặc định (nỉ xanh) tự thành Chiếu hoa ngày Tết; quản trị đã chọn mặt bàn khác thì giữ
  // Bầu Cua đang mở (quản trị mở / theo lịch Tết): thêm tab
  const bcOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.baucua);
  // Lô tô (DECISIONS "Lô tô"): tab khi quản trị mở / theo lịch Tết
  const ltOpen = () => !!(window.TetFx && window.TetFx.info && window.TetFx.info.loto);
  const ltTab = (attr) => (ltOpen() ? `<button class="btn" ${attr}="to-lt">🎱 Lô tô</button>` : '');
  const myFelt = () => { const f = (st.shop && st.shop.table) || 'felt'; return f === 'felt' && window.TetFx && window.TetFx.on ? 'chieu_hoa' : f; };
  function viewShop() {
    const s = st.shop, own = new Set(s.owned), eq = s.equipped || {};
    const row = (it) => {
      const on = eq[it.kind] === it.id, has = own.has(it.id);
      const prev = it.kind === 'card_back' ? backHtml(it.id) : `<span class="tl-shop-felt felt-${esc(it.id)} ${it.id !== 'felt' ? 'felt-custom' : ''}"></span>`;
      return `<div class="item tl-shop-item">${prev}<div class="grow"><div class="name">${it.icon} ${esc(it.name)}</div><div class="small muted">${it.price ? `${fmt(it.price)} vàng` : it.default ? 'Có sẵn, mặc định' : 'Có sẵn'}</div></div>
        ${on ? '<span class="tag good">Đang dùng</span>' : has ? `<button class="btn" data-tl="shop-equip" data-id="${esc(it.id)}">Dùng</button>` : `<button class="btn primary" data-tl="shop-buy" data-id="${esc(it.id)}">Mua</button>`}</div>`;
    };
    const sec = (kind, title, note) => `<div class="card"><h3>${title}</h3><p class="small muted">${note}</p><div class="list">${s.items.filter((i) => i.kind === kind).map(row).join('')}</div></div>`;
    return `${head('🛍 Cửa hàng sòng bài')}
      <div class="xd-tabs"><button class="btn" data-tl="lobby">🃏 Tiến Lên</button><button class="btn" data-tl="to-xd">🂡 Xì Dách</button>${bcOpen() ? '<button class="btn" data-tl="to-bc">🦀 Bầu Cua</button>' : ''}${ltTab('data-tl')}</div>
      ${sec('card_back', '🂠 Mặt sau lá bài', 'Dùng chung cho Tiến Lên và Xì Dách; người cùng bàn đều thấy mặt sau bài của bạn. Ai cũng có sẵn Heo đất (mặc định) và Cổ điển; mua thêm rồi bấm Dùng để đổi. Chỉ là hình, không ảnh hưởng gì tới ván.')}`;
  }

  async function loadLobby(resume) {
    loadShop(); // mặt bàn chung quản trị có thể vừa đổi
    const r = await call('lobby');
    if (!r) { render(); return; }
    st.meta = r;
    if (r.tet && window.TetFx) window.TetFx.set(r.tet);
    st.rooms = r.rooms || [];
    st.roomId = r.room || null;
    if (r.room && resume) {
      const v = await call('view');
      if (v) { setView(v.view, []); st.screen = 'table'; await loadChat(); } else { st.roomId = null; st.screen = 'lobby'; }
    } else if (st.screen === 'table' && !r.room) st.screen = 'lobby';
    render();
  }

  async function loadChat() {
    const r = await call('chat_history');
    st.chat = (r && r.chat) || [];
  }

  // ---------- trạng thái bàn ----------
  function setView(view, events) {
    const was = st.view;
    st.view = view;
    if (st.peek) refreshPeek();
    if (!view) return;
    const g = view.game;
    const hand = (g && g.hand) || [];
    st.sel = new Set([...st.sel].filter((c) => hand.includes(c)));
    st.deadline = view.turn_ms_left != null ? now() + view.turn_ms_left : null;
    st.hintI = 0;
    // RC1: người rời bàn giữa ván để lại chiếc dép
    const ev = events || [];
    ev.filter((e) => e[0] === 'removed').forEach((e) => {
      if (ev.some((x) => x[0] === 'left' && x[1] === e[1])) st.runaways[e[1]] = now() + 4000;
    });
    // âm thanh theo sự kiện (DECISIONS "Sòng bài: âm thanh"): xào bài khi chia, bỏ lượt gõ bàn, hết vòng gạt bài, tới trắng
    if (ev.some((e) => e[0] === 'game_started')) sound('shuffle');
    if (ev.some((e) => e[0] === 'passed' || e[0] === 'timed_out')) sound('pass');
    if (ev.some((e) => e[0] === 'round_ended')) setTimeout(() => sound('sweep'), 250);
    if (ev.some((e) => e[0] === 'instant_win')) sound('instant');
    trackTable(was, view, ev);
    if (ev.some((e) => e[0] === 'game_over') && g && window.TetFx && window.TetFx.on) {
      const inst = (g.instant_winners || []).length;
      setTimeout(() => window.TetFx.bigWin(root && root.querySelector('.tl-ring'), inst ? 'Tới trắng! 🧧' : 'Chúc mừng năm mới!'), 300);
    }
    if (ev.some((e) => e[0] === 'game_over') && view.me != null && g) {
      const first = (g.ranking[0] || []).includes(view.me);
      sound(first ? 'win' : 'lose');
    }
    if (was && g && g.current === view.me && was.game && was.game.current !== view.me && view.status === 'playing') { sound('turn'); try { navigator.vibrate && navigator.vibrate(120); } catch (e) { /* máy không rung được */ } }
    scheduleCheck();
  }

  // đống bài giữa bàn + lá bay: bộ mới đánh bay từ ghế vào giữa; bộ cũ trong vòng nằm chồng lệch bên dưới; hết vòng dọn bàn.
  // Ván mới: chia theo vòng từng lá tới mọi ghế (52 lá ≈ 2 giây), bài mình lật ngửa dần.
  const comboKey = (c) => (c ? c.owner + ':' + c.cards.join(',') : '');
  function trackTable(was, view, ev) {
    const g = view.game, og = was && was.game;
    if (ev.some((e) => e[0] === 'game_started') || (g && !og)) {
      st.pile = [];
      if (ev.some((e) => e[0] === 'game_started') && g) {
        const seats = g.seats.slice();
        const per = Math.round(52 / Math.max(seats.length, 1));
        for (let r = 0; r < Math.min(per, 13); r++) seats.forEach((s) => st.flights.push({ kind: 'deal', seat: s }));
        st.dealing = now() + st.flights.length * 38 + 400;
      }
      return;
    }
    if (!g) { st.pile = []; return; }
    const c = g.centre, oc = og && og.centre;
    if (comboKey(c) === comboKey(oc)) return;
    if (oc && c) st.pile = st.pile.concat([{ cards: oc.cards, rot: (Math.random() * 16 - 8).toFixed(1), dx: Math.round(Math.random() * 16 - 8) }]).slice(-4);
    if (!c) st.pile = [];
    if (c) st.flights.push({ kind: 'play', seat: c.owner, cards: c.cards, chop: !!c.chop_context });
  }

  function flyLayer() {
    let l = document.getElementById('tl-fly-layer');
    if (!l) { l = document.createElement('div'); l.id = 'tl-fly-layer'; document.body.appendChild(l); }
    return l;
  }

  function runFlights() {
    const list = st.flights;
    st.flights = [];
    if (!list.length || !root || !st.open) return;
    const rect = (el) => el && el.getBoundingClientRect();
    const centre = rect(root.querySelector('.tl-oval-centre'));
    if (!centre) return;
    let k = 0;
    list.forEach((f) => {
      const seatEl = f.kind === 'play' && f.seat === (st.view && st.view.me) ? root.querySelector('#tl-hand') || root.querySelector(`#tl-seat-${f.seat}`) : root.querySelector(`#tl-seat-${f.seat}`);
      const s = rect(seatEl);
      if (!s) return;
      const cx = centre.left + centre.width / 2, cy = centre.top + centre.height / 2;
      const sx = s.left + s.width / 2, sy = s.top + s.height / 2;
      const make = (html, x, y) => { const el = document.createElement('div'); el.className = 'tl-fly'; el.innerHTML = html; el.style.left = x + 'px'; el.style.top = y + 'px'; flyLayer().appendChild(el); return el; };
      if (f.kind === 'deal') {
        const el = make(backHtml(null), cx - 14, cy - 20);
        const a = el.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: `translate(${sx - cx}px,${sy - cy}px) rotate(180deg)`, opacity: 0.85 }],
          { duration: 300, delay: k * 38, easing: 'ease-out', fill: 'backwards' });
        a.onfinish = () => el.remove();
        setTimeout(() => el.remove(), 300 + k * 38 + 300);
        if (window.TetFx && k % 3 === 0) setTimeout(() => window.TetFx.petal((cx + sx) / 2, (cy + sy) / 2), k * 38 + 150);
        if (k % 2 === 0) setTimeout(() => sound('deal'), 650 + k * 38);
        k++;
      } else {
        // đánh: các lá ngửa bay từ ghế (hoặc tay mình) vào giữa; chặt thì xoay mạnh hơn
        f.cards.forEach((code, i) => {
          const off = (i - (f.cards.length - 1) / 2) * 22;
          const el = make(cardImg(code, 'mid'), sx - 22, sy - 30);
          const a = el.animate([{ transform: 'translate(0,0) scale(0.8) rotate(0deg)' }, { transform: `translate(${cx - sx + off}px,${cy - sy}px) scale(${f.chop ? 1.25 : 1}) rotate(${f.chop ? 360 : 0}deg)` }],
            { duration: f.chop ? 420 : 300, delay: i * 25, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' });
          a.onfinish = () => el.remove();
          setTimeout(() => el.remove(), 900);
        });
      }
    });
    // đánh: bộ 3 lá trở lên đập mạnh hơn; chặt có tiếng riêng (hiệu ứng "chop")
    const plays = list.filter((f) => f.kind === 'play');
    if (plays.length && !plays.some((f) => f.chop)) sound(plays.some((f) => f.cards.length >= 3) ? 'card_big' : 'card');
  }

  function scheduleCheck() {
    clearTimeout(checkTimer);
    const v = st.view;
    if (!v || v.status !== 'playing' || v.me == null || st.watching) { st.checks = null; return; }
    checkTimer = setTimeout(async () => {
      const r = await window.Net.tl('check', { cards: [...st.sel] }).catch(() => null);
      st.checks = r;
      renderActions();
    }, 60);
  }

  // ---------- sự kiện từ server ----------
  function onTl(m) {
    if (!st.open && !st.roomId) return;
    if (m.id !== st.roomId && m.id !== st.watching) return;
    if (!m.view) {
      if ((m.events || []).some((e) => e[0] === 'closed')) say('Phòng đã đóng.', true);
      st.roomId = null; st.view = null; st.screen = 'lobby'; loadLobby(); return;
    }
    setView(m.view, m.events);
    if (st.open) render();
  }

  function onChat(msg) {
    if (msg.deleted) { st.chat = st.chat.filter((c) => c.id !== msg.deleted); render(); return; }
    st.chat = st.chat.concat([msg]).slice(-50);
    if (msg.system) st.ticker = { text: msg.text, until: now() + 5000 };
    // tin của người hay máy đều hiện thành bong bóng trên ghế người nói
    if (msg.seat != null && !msg.system) st.speech[msg.seat] = { text: msg.text, until: now() + (msg.bot ? 3500 : 5000) };
    if (st.open) render();
  }

  function onFx(f) {
    const t = now();
    if (f.kind === 'reaction') st.reactions[f.seat] = { emoji: f.emoji, until: t + 3000 };
    if (f.kind === 'throw') {
      const item = (st.meta && st.meta.throws.find((i) => i.id === f.item)) || { emoji: '❓', mark: '' };
      const land = () => { st.marks[f.to] = { text: item.emoji + item.mark, until: now() + 3700 }; sound('hit'); if (st.open) render(); if (window.TetFx) window.TetFx.landed(root && root.querySelector(`#tl-seat-${f.to}`), f.item); };
      if (!flyThrow(f.from, f.to, item.emoji, land)) land();
      return;
    }
    if (f.kind === 'blow') st.puffs[f.seat] = t + 2000;
    if (f.kind === 'lixi' && window.TetFx && root) {
      const me = st.view && st.view.me;
      window.TetFx.lixi(root.querySelector(`#tl-seat-${f.from}`), root.querySelector(`#tl-seat-${f.to}`), f.amount, () => {
        if (f.to === me) say(`🧧 ${nameOf(f.from)} lì xì bạn ${fmt(f.amount)} vàng!`);
      });
      return;
    }
    if (f.kind === 'effects') {
      (f.effects || []).forEach((k, i) => setTimeout(() => sound({ chop: 'chop', pig: 'pig', confetti: 'achieve' }[k] || 'notice'), i * 350));
      if ((f.effects || []).includes('chop')) { shake(); if (window.TetFx) setTimeout(() => window.TetFx.piggy(root && root.querySelector('.tl-oval-centre')), 60); }
    }
    if (st.open) render();
  }

  // món ném bay theo đường cong từ ghế người ném tới ghế người nhận (xoay vòng), tới nơi thì `done`
  function flyThrow(from, to, emoji, done) {
    if (!root || !st.open) return false;
    const a = root.querySelector(`#tl-seat-${from}`), b = root.querySelector(`#tl-seat-${to}`);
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
    sound('card');
    return true;
  }

  function shake() {
    const t = root && root.querySelector('.tl-table');
    if (t) { t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); }
  }

  // ---------- thao tác ----------
  async function act(op, payload) {
    if (st.busy) return;
    st.busy = true;
    const r = await call(op, payload);
    st.busy = false;
    if (r && ['play', 'chop', 'pass'].includes(op)) { st.sel.clear(); }
    if (r) { const v = await call('view'); if (v) setView(v.view, []); }
    render();
    return r;
  }

  async function sit(id) {
    const r = await call('join', { id });
    if (!r) return;
    st.roomId = r.id; st.watching = null; st.screen = 'table'; st.chat = [];
    setView(r.view, []);
    await loadChat();
    render();
  }

  async function create(stake, priv) {
    const r = await call('create', { stake, private: priv });
    if (!r) return;
    st.roomId = r.id; st.watching = null; st.screen = 'table'; st.chat = [];
    setView(r.view, []);
    render();
  }

  async function watch(id) {
    const r = await call('watch', { id });
    if (!r) return;
    st.watching = id; st.screen = 'watch';
    setView(r.view, []);
    render();
  }

  async function leave() {
    if (st.view && st.view.status === 'playing' && !confirm('Đang trong ván: rời bàn sẽ bị loại khỏi ván này (bị tính Bét). Vẫn rời?')) return;
    await call('leave');
    st.roomId = null; st.view = null; st.chat = []; st.screen = 'lobby';
    await loadLobby();
  }

  async function hint() {
    const r = await call('hints');
    if (!r) return;
    if (!r.hints.length) { say('Không có bài nào đánh được, hãy bỏ lượt', true); return; }
    const i = st.hintI % r.hints.length;
    st.sel = new Set(r.hints[i]);
    st.hintI = i + 1;
    scheduleCheck();
    render();
  }

  async function history() {
    const r = await call('history');
    st.games = (r && r.games) || [];
    st.screen = 'history';
    render();
  }

  async function replay(id) {
    const r = await call('replay', { id });
    if (!r) return;
    st.replay = r; st.frame = 0; st.screen = 'replay';
    render();
  }

  // ---------- chuột / bàn phím ----------
  function onClick(e) {
    const t = e.target.closest('[data-tl]');
    if (!t) return;
    const a = t.dataset.tl, d = t.dataset;
    e.preventDefault();
    switch (a) {
      case 'close': close(); window.dispatchEvent(new Event('tl-closed')); break;
      case 'lobby': st.screen = 'lobby'; if (st.watching) { call('unwatch'); st.watching = null; st.view = null; } loadLobby(); break;
      case 'refresh': loadLobby(); break;
      case 'join': sit(d.id); break;
      case 'watch': watch(d.id); break;
      case 'back-table': loadLobby(true); break;
      case 'shop': openShop(); break;
      case 'theme': cycleTheme(); break;
      case 'petals': if (window.TetFx) { window.TetFx.togglePetals(); window.TetFx.decorate(root); } render(); break;
      case 'lixi': {
        const to = st.throwMenu, amt = +d.amount, nm = nameOf(to);
        st.throwMenu = null; render();
        if (confirm(`Lì xì ${fmt(amt)} vàng cho ${nm}? Vàng trừ thật từ nhân vật của bạn.`)) call('lixi', { to, amount: amt }).then((r) => { if (r) say(`Đã lì xì ${nm} ${fmt(amt)} vàng 🧧`); });
        break;
      }
      case 'to-xd': close(); if (window.XD) window.XD.open(); break;
      case 'to-bc': close(); if (window.BC) window.BC.open(); break;
      case 'to-lt': close(); if (window.LT) window.LT.open(); break;
      case 'shop-buy': case 'shop-equip': shopAct(a === 'shop-buy' ? 'shop_buy' : 'shop_equip', d.id); break;
      case 'leave': st.peek = false; st.peekHands = {}; leave(); break;
      case 'peek': st.peek = !st.peek; st.peekHands = {}; if (st.peek) refreshPeek(); else render(); break;
      case 'start': act('start'); break;
      case 'card': {
        const c = d.card;
        if (st.sel.has(c)) st.sel.delete(c); else st.sel.add(c);
        scheduleCheck(); render(); break;
      }
      case 'clear': st.sel.clear(); scheduleCheck(); render(); break;
      case 'play': act('play', { cards: [...st.sel] }); break;
      case 'chop': act('chop', { cards: [...st.sel] }); break;
      case 'pass': act('pass'); break;
      case 'hint': hint(); break;
      case 'add-bot': act('add_bot', { level: d.level }); break;
      case 'remove-bot': act('remove_bot', { seat: +d.seat }); break;
      case 'private': act('private', { private: !(st.view && st.view.private) }); break;
      case 'react': call('react', { emoji: d.emoji }); st.chatOpen = false; render(); break;
      case 'seat': if (d.target) { st.throwMenu = st.throwMenu === +d.seat ? null : +d.seat; render(); } break;
      case 'throw': { const to = st.throwMenu; st.throwMenu = null; call('throw', { to, item: d.item }); render(); break; }
      case 'phrase': call('chat', { text: d.text }); st.chatOpen = false; render(); break;
      case 'chat-toggle': st.chatOpen = !st.chatOpen; render(); break;
      case 'history': history(); break;
      case 'replay': replay(+d.id); break;
      case 'frame': {
        const n = st.replay ? st.replay.frames.length - 1 : 0;
        const to = { first: 0, prev: st.frame - 1, next: st.frame + 1, last: n }[d.to];
        st.frame = Math.max(0, Math.min(n, to));
        render(); break;
      }
      case 'autoplay': toggleAutoplay(); break;
      case 'invite-open': toggleInvite(); break;
      case 'invite': call('invite', { uid: +d.uid }).then((r) => { if (r) say(`Đã mời ${d.name}.`); }); break;
      case 'sound': if (window.Sound) window.Sound.toggle(); render(); break;
      default: break;
    }
  }

  function onSubmit(e) {
    const f = e.target;
    if (!f.dataset || !f.dataset.tlForm) return;
    e.preventDefault();
    const v = (name) => (f.elements[name] ? f.elements[name].value : '');
    if (f.dataset.tlForm === 'create') create(Math.floor(+v('stake') || 0), f.elements.private && f.elements.private.checked);
    if (f.dataset.tlForm === 'code') { const id = v('code').trim(); if (id) sit(id); }
    if (f.dataset.tlForm === 'stake') act('stake', { stake: Math.floor(+v('stake') || 0) });
    if (f.dataset.tlForm === 'chat') {
      const text = v('text').trim();
      if (text) call('chat', { text }).then((r) => { if (r) { st.chatOpen = false; render(); } });
    }
  }

  async function toggleInvite() {
    st.inviteOpen = !st.inviteOpen;
    if (st.inviteOpen) { const r = await call('friends'); st.friends = (r && r.friends) || []; }
    render();
  }

  // Mời bạn: chỉ bạn bè (tin riêng); bạn offline vẫn nhận được, lúc vào game bấm Vào bàn trong tin riêng
  function viewInvite() {
    if (!st.inviteOpen || st.watching) return '';
    const fr = st.friends || [];
    return `<div class="card tl-invite"><div class="row"><h3 class="grow">👥 Mời bạn vào bàn</h3><button class="btn" data-tl="invite-open">✕</button></div>
      <div class="list">${fr.map((f) => `<div class="item"><div class="grow"><div class="name">${f.online ? '🟢' : '⚪'} ${esc(f.name)}</div><div class="small muted">Cấp ${f.level || '?'}${f.online ? '' : ' · offline'}</div></div>
        <button class="btn ${f.online ? 'primary' : ''}" data-tl="invite" data-uid="${f.id}" data-name="${esc(f.name)}">Mời</button></div>`).join('') || '<p class="small muted">Chưa có bạn bè. Kết bạn ở hồ sơ người chơi hoặc Menu → Bạn bè.</p>'}</div>
      <p class="small muted">Lời mời gửi bằng tin riêng kèm mã phòng; bạn bấm 🃏 Vào bàn là vào.</p></div>`;
  }

  // Lời mời đến (từ ui.js khi có tin riêng chứa mã phòng): thông báo nổi trên mọi màn hình
  function inviteRoom(text) {
    const m = /^🃏.*\[([A-Za-z0-9_-]{4,16})\]/.exec(String(text || ''));
    return m ? m[1] : null;
  }
  function invited(name, id) {
    let el = document.getElementById('tl-invite-pop');
    if (!el) { el = document.createElement('div'); el.id = 'tl-invite-pop'; document.body.appendChild(el); }
    el.className = 'tl-invite-pop';
    el.innerHTML = `<span>🃏 <b>${esc(name)}</b> mời bạn vào bàn Tiến Lên</span>
      <button class="btn primary" data-pop="join">Vào bàn</button><button class="btn" data-pop="close">✕</button>`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-pop]');
      if (!b) return;
      el.remove();
      if (b.dataset.pop === 'join') join(id);
    };
    sound('mail');
    clearTimeout(invited.t);
    invited.t = setTimeout(() => el && el.remove(), 30000);
  }
  async function join(id) {
    ensureRoot();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    const r0 = await call('lobby');
    if (r0) st.meta = r0;
    await sit(id);
  }

  function toggleAutoplay() {
    if (st.playing) { clearInterval(st.playing); st.playing = null; render(); return; }
    st.playing = setInterval(() => {
      if (!st.replay || st.screen !== 'replay' || st.frame >= st.replay.frames.length - 1) { clearInterval(st.playing); st.playing = null; render(); return; }
      st.frame += 1; render();
    }, 900);
    render();
  }

  // ---------- vẽ ----------
  // bài đối thủ (chỉ quản trị; server kiểm vai trò)
  async function refreshPeek() {
    const r = await window.Net.tl('peek', {}).catch(() => null);
    if (!st.peek) return;
    st.peekHands = (r && r.hands) || {};
    render();
  }

  function render() {
    if (!root || !st.open) return;
    const scr = st.screen;
    const body = scr === 'table' && st.view ? viewTable(false)
      : scr === 'watch' && st.view ? viewTable(true)
      : scr === 'history' ? viewHistory()
      : scr === 'shop' && st.shop ? viewShop()
      : scr === 'replay' && st.replay ? viewReplay()
      : viewLobby();
    const m = st.msg && st.msg.until > now() ? `<div class="tl-msg ${st.msg.bad ? 'bad' : ''}" role="status">${esc(st.msg.text)}</div>` : '';
    root.innerHTML = `<div class="tl-wrap">${body}${m}</div>`;
    if (window.TetFx) window.TetFx.decorate(root);
    syncChatPop();
    if (scr === 'table' || scr === 'watch') requestAnimationFrame(runFlights); else st.flights = [];
    const log = root.querySelector('.tl-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  // chỉ vẽ lại hàng nút (sau khi server trả kết quả thử) để không giật cả bàn
  function renderActions() {
    const el = root && root.querySelector('#tl-actions');
    if (el) el.outerHTML = viewActions();
  }

  function head(title, right) {
    return `<div class="tl-head"><div class="tl-head-top"><button class="btn" data-tl="close">‹ Bản đồ</button><h2 class="grow">${title}</h2>${window.TetFx ? window.TetFx.petalBtn('data-tl') : ''}${themeBtn()}</div>${right ? `<div class="tl-head-actions">${right}</div>` : ''}</div>`;
  }

  function viewLobby() {
    const meta = st.meta || {};
    const rooms = st.rooms.map((r) => `<div class="item tl-room">
        <div class="grow"><div class="name">Phòng <span class="tl-code">${esc(r.id)}</span>${r.private ? ' 🔒' : ''}</div>
        <div class="small muted">${esc(r.host_name || '—')} · ${r.players}/${r.max_players} người · ${r.status === 'playing' ? 'đang chơi' : 'đang chờ'} · ${r.stake ? `cược ${fmt(r.stake)} vàng` : 'chơi vui'}</div></div>
        ${r.joinable ? `<button class="btn primary" data-tl="join" data-id="${esc(r.id)}">Vào</button>` : ''}
        <button class="btn" data-tl="watch" data-id="${esc(r.id)}">👀 Xem</button></div>`).join('');
    return `${head('🎴 Sòng bài', `<button class="btn" data-tl="shop">🛍 Cửa hàng</button><button class="btn" data-tl="history">📜 Ván đã chơi</button>`)}
      ${window.TetFx ? window.TetFx.banner() : ''}
      <div class="xd-tabs"><button class="btn primary" aria-pressed="true">🃏 Tiến Lên</button><button class="btn" data-tl="to-xd">🂡 Xì Dách</button>${bcOpen() ? '<button class="btn" data-tl="to-bc">🦀 Bầu Cua</button>' : ''}${ltTab('data-tl')}</div>
      ${st.roomId ? `<div class="card"><button class="btn primary block" data-tl="back-table">Về bàn đang ngồi (${esc(st.roomId)})</button></div>` : ''}
      <div class="card"><h3>Mở bàn mới</h3>
        <form data-tl-form="create" class="tl-form">
          <label class="small">Mức cược (vàng, 0 = chơi vui, tối đa ${fmt(meta.stake_max || 1000000000)})<input type="number" name="stake" min="0" max="${meta.stake_max || 10000000}" step="10" value="0" inputmode="numeric"></label>
          <label class="small tl-check"><input type="checkbox" name="private"> Bàn riêng (không hiện ở sảnh)</label>
          <button class="btn primary">Mở bàn</button>
        </form>
        <p class="small muted">Cược S: cần ít nhất ${meta.min_balance_mult || 2}×S vàng mới được chia bài. Bàn có máy chơi chỉ chơi vui (cược 0).</p>
        <form data-tl-form="code" class="tl-form row"><input type="text" name="code" placeholder="Mã phòng" class="grow" autocomplete="off"><button class="btn">Vào bằng mã</button></form>
      </div>
      <div class="card"><div class="row"><h3 class="grow">Các bàn</h3><button class="btn" data-tl="refresh">↻</button></div>
        <div class="list">${rooms || '<p class="small muted">Chưa có bàn nào. Mở một bàn rồi thêm máy chơi để chơi ngay.</p>'}</div></div>
      <div class="card small muted"><h3>Luật chính</h3>
        <p>3 → 2, ♠ &lt; ♣ &lt; ♦ &lt; ♥. Bộ: lẻ, đôi, sám, sảnh (không có 2), tứ quý, ba đôi thông, bốn đôi thông.</p>
        <p>Chặt heo: ba đôi thông chặt một heo; tứ quý chặt heo hoặc đôi heo; bốn đôi thông chặt cả ngoài lượt. Tới trắng: tứ quý heo, sáu đôi, sảnh rồng, tứ quý 3 (ván đầu).</p>
        <p>Mỗi lượt 20 giây, hết giờ server đánh thay. Mất kết nối / ra app khác giữa ván: vào lại trong 60 giây thì vẫn chơi tiếp (tự ngồi lại), quá 60 giây là bị loại. Bấm Rời bàn giữa ván là bị loại ngay.</p></div>`;
  }

  function seatAt(v, pos) { const me = v.me == null ? 0 : v.me; return (me + pos) % 4; }
  function secsLeft() { return st.deadline == null ? null : Math.max(0, Math.ceil((st.deadline - now()) / 1000)); }
  // làm nổi lượt (anh duyệt 2026-11-20): ghế đang tới lượt có vòng sáng, ▶, thanh thời gian (≤ 5 giây đỏ); tới lượt mình:
  // dải "Tới lượt bạn!", viền bàn sáng, kêu, rung; lượt người khác: "Lượt của X" trên tay bài
  const TURN_MS = 20000;
  const turnPct = (d) => Math.max(0, Math.min(100, (((d != null ? d : st.deadline) - now()) / TURN_MS) * 100));
  const myTurn = (v) => !!(v && v.status === 'playing' && v.game && v.me != null && v.game.current === v.me && !st.watching);

  function viewSeat(v, seat, align) {
    const p = player(v, seat), g = v.game, t = now();
    const target = !!p && seat !== v.me && v.me != null && !st.watching;
    const current = g && g.current === seat && v.status === 'playing';
    if (!p) {
      return `<div class="tl-seat empty" id="tl-seat-${seat}"><span class="muted">Trống</span>${st.runaways[seat] > t ? '<span class="tl-slipper">🩴</span>' : ''}</div>`;
    }
    const delta = v.coin_deltas && v.coin_deltas[seat];
    const bal = v.balances && v.balances[seat];
    const placeOf = g && g.ranking && g.ranking.length ? (() => {
      const n = g.ranking.length;
      const i = g.ranking.findIndex((grp) => grp.includes(seat));
      return i < 0 ? null : { i: i + 1, n };
    })() : null;
    const placeLbl = placeOf ? (placeOf.i === placeOf.n && placeOf.n > 1 ? 'Bét' : PLACES[placeOf.i]) : '';
    const tet = window.TetFx && window.TetFx.on && window.TetFx.info;
    const lixiRow = tet && !p.bot && (tet.lixi || []).length ? `<div class="tl-lixi-row"><span>🧧 Lì xì</span>${tet.lixi.map((a) => `<button class="btn" data-tl="lixi" data-amount="${a}">${fmt(a)}</button>`).join('')}</div>` : '';
    if (target && st.throwMenu === seat) st.sheetSeat = seat;
    const menu = target && st.throwMenu === seat && st.meta ? `<div class="tl-throw tl-throw-sheet" role="dialog"><div class="tl-throw-head"><b>Ném đồ / lì xì cho ${esc(nameOf(seat))}</b><button class="btn" data-tl="seat" data-seat="${seat}" data-target="1" aria-label="Đóng">✕</button></div><div class="tl-throw-items">${st.meta.throws.map((i) => `<button class="btn" data-tl="throw" data-item="${i.id}" title="${esc(i.name)} (${i.price} vàng)"><span>${i.emoji}</span><small>${i.price}</small></button>`).join('')}</div>${lixiRow}</div>` : '';
    if (menu) st.sheet = menu;
    return `<div class="tl-seat ${current ? 'current' : ''} ${target ? 'target' : ''}" id="tl-seat-${seat}" data-tl="seat" data-seat="${seat}" ${target ? 'data-target="1" title="Bấm để ném đồ"' : ''}>
      ${st.marks[seat] && st.marks[seat].until > t ? `<span class="tl-mark">${esc(st.marks[seat].text)}</span>` : ''}
      ${st.reactions[seat] && st.reactions[seat].until > t ? `<span class="tl-react">${esc(st.reactions[seat].emoji)}</span>` : ''}
      ${st.puffs[seat] > t ? '<span class="tl-puff">😮‍💨💨</span>' : ''}
      ${st.speech[seat] && st.speech[seat].until > t ? `<span class="tl-speech">💬 ${esc(st.speech[seat].text)}</span>` : ''}
      <div class="tl-name">${current ? '<span class="tl-turn-arrow">▶</span> ' : ''}${p.host ? '👑 ' : ''}${esc(p.name)}${seat === v.me ? ' <small class="muted">(bạn)</small>' : ''}${p.bot ? ' <span class="tag">🤖</span>' : ''}${p.connected ? '' : ' <span class="tag">mất kết nối</span>'}</div>
      ${bal != null ? `<div class="small num money-line" title="${fmt(bal)} vàng">💰${window.Money.short(bal)}${delta ? ` <span class="tag ${delta > 0 ? 'good' : 'bad'}">${window.Money.signed(delta)}</span>` : ''}</div>` : ''}
      ${p.bot && v.host === v.me && v.status === 'waiting' && !st.watching ? `<button class="btn small-btn" data-tl="remove-bot" data-seat="${seat}">Bỏ máy</button>` : ''}
      ${g && g.seats.includes(seat) ? `<div class="tl-seat-row">
        ${g.revealed && g.revealed[seat] && seat !== v.me ? `<span class="tl-peek-hand tl-revealed">${g.revealed[seat].map((c) => cardImg(c, 'peek')).join('')}</span>`
          : st.peek && st.peekHands[seat] && seat !== v.me ? `<span class="tl-peek-hand">${st.peekHands[seat].map((c) => cardImg(c, 'peek')).join('')}</span>` : `<span class="tl-backs tl-fan">${Array.from({ length: Math.min(g.card_counts[seat], 7) }, () => backHtml(p.card_back)).join('')}<b class="num">${g.card_counts[seat]}</b></span>`}
        ${g.passed.includes(seat) ? '<span class="tag">Bỏ lượt</span>' : ''}
        ${g.removed.includes(seat) ? '<span class="tag">Bị loại</span>' : ''}
        ${placeOf ? `<span>${MEDALS[placeOf.i] || ''} ${placeLbl}</span>` : ''}
        ${current && secsLeft() != null ? `<span class="tag tl-timer num" data-deadline="${st.deadline}">${secsLeft()}s</span>` : ''}
      </div>` : ''}
      ${current && st.deadline != null ? `<div class="tl-turnbar ${secsLeft() <= 5 ? 'urgent' : ''}" data-bar="${st.deadline}"><i style="width:${turnPct()}%"></i></div>` : ''}
    </div>`;
  }

  function viewCentre(v) {
    const g = v.game;
    const inst = g && v.status !== 'playing' && (g.instant_winners || []).length ? g.instant_winners[0] : null;
    if (inst) {
      return `<p class="small"><b>${esc(nameOf(inst.seat))}</b> tới trắng: ${esc(instName(inst.type))}</p>
        <div class="tl-centre-cards tl-instant-hand">${(inst.hand || []).map((c) => cardImg(c, 'mini')).join('')}</div>`;
    }
    if (g && g.centre) {
      const pile = st.pile.map((p, i) => `<div class="tl-pile-combo" style="transform:translate(calc(-50% + ${p.dx}px), calc(-50% - ${(st.pile.length - i) * 3}px)) rotate(${p.rot}deg);opacity:${0.35 + i * 0.12}">${p.cards.map((c) => cardImg(c, 'mid')).join('')}</div>`).join('');
      return `<div class="tl-pile">${pile}<div class="tl-centre-cards tl-pile-top ${g.centre.chop_context ? 'chop' : ''}">${g.centre.cards.map((c) => cardImg(c, 'mid')).join('')}</div></div>
        <p class="small">${esc(typeName(g.centre.type))} · ${esc(nameOf(g.centre.owner))}${g.centre.chop_context ? ' <span class="tag bad">chặt</span>' : ''}</p>`;
    }
    if (v.status === 'playing' && g) return `<p class="muted">Bàn trống — ${esc(nameOf(g.current))} đi trước</p>`;
    return '<p class="muted">Chưa bắt đầu</p>';
  }

  // bài luôn xếp theo số (anh bỏ nút "Xếp theo chất" 2026-11-21)
  const sortedHand = (hand) => hand.slice().sort((a, b) => cardKey(a) - cardKey(b));

  function viewActions() {
    const v = st.view, g = v && v.game, c = st.checks || {};
    if (!v || v.status !== 'playing' || v.me == null || st.watching) return '<div id="tl-actions"></div>';
    // nút Đánh luôn ghi "Đánh" (mờ khi chưa đánh được); lý do chỉ hiện khi đã chọn bài mà bộ đó không đánh được
    const okPlay = c.play === 'ok', okPass = c.pass === 'ok', okChop = c.chop === 'ok' && g.current !== v.me;
    return `<div id="tl-actions" class="tl-actions">
      <button class="btn" data-tl="hint">Gợi ý</button>
      <button class="btn primary" data-tl="play" ${okPlay ? '' : 'disabled'}>Đánh</button>
      ${okPass ? '<button class="btn" data-tl="pass">Bỏ lượt</button>' : ''}
      ${okChop ? '<button class="btn danger" data-tl="chop">Chặt ngoài lượt!</button>' : ''}
      ${st.sel.size ? '<button class="btn" data-tl="clear">Bỏ chọn</button>' : ''}
      ${st.sel.size && !okPlay && c.play ? `<p class="small muted tl-reason" role="status">${esc(c.play)}</p>` : ''}
    </div>`;
  }

  function viewResults(v) {
    const g = v.game;
    if (!g || !g.ranking || !g.ranking.length) return '';
    const n = g.ranking.length;
    const rows = g.ranking.map((grp, i) => grp.map((seat) => {
      const lbl = i + 1 === n && n > 1 ? 'Bét' : PLACES[i + 1];
      const d = v.coin_deltas && v.coin_deltas[seat];
      return `<div class="item"><span>${MEDALS[i + 1] || ''}</span><div class="grow">${esc(nameOf(seat))}</div><span class="small">${lbl}</span>${d ? `<span class="tag ${d > 0 ? 'good' : 'bad'} num">${signed(d)}</span>` : ''}</div>`;
    }).join('')).join('');
    const inst = (g.instant_winners || []).map((w) => `<div class="tl-instant"><b>${esc(nameOf(w.seat))}</b> tới trắng: ${esc(instName(w.type))}<div class="tl-centre-cards">${(w.hand || []).map((c) => cardImg(c, 'mini')).join('')}</div></div>`).join('');
    return `<div class="card tl-results"><h3>Kết quả ván ${v.games_played}</h3>${inst}<div class="list">${rows}</div></div>`;
  }

  function viewWaiting(v) {
    if (st.watching) return '<div class="card"><p class="muted">Đang chờ chủ phòng chia ván mới…</p></div>';
    const host = v.host === v.me;
    const free = v.players.length < 4;
    return `<div class="card tl-waiting">
      ${host ? `<button class="btn primary block" data-tl="start" ${v.players.length < 2 ? 'disabled' : ''}>Chia bài${v.players.length < 2 ? ' (cần ít nhất 2 người)' : ''}</button>
        <div class="tl-host-row">
          ${v.stake === 0 && free ? '<button class="btn" data-tl="add-bot" data-level="easy">+ Máy dễ</button><button class="btn" data-tl="add-bot" data-level="normal">+ Máy thường</button>' : ''}
          <button class="btn" data-tl="private">${v.private ? '🔓 Cho hiện ở sảnh' : '🔒 Ẩn khỏi sảnh'}</button>
          ${free ? '<button class="btn" data-tl="invite-open">👥 Mời bạn</button>' : ''}
        </div>
        ${v.players.some((p) => p.bot) ? '' : `<form data-tl-form="stake" class="tl-form row"><label class="small grow">Mức cược (tối đa ${fmt((st.meta && st.meta.stake_max) || 10000000)})<input type="number" name="stake" min="0" max="${(st.meta && st.meta.stake_max) || 100000}" step="10" value="${v.stake}"></label><button class="btn">Đổi</button></form>`}`
        : `<p class="muted">Chờ chủ phòng chia bài…</p>${free ? '<button class="btn" data-tl="invite-open">👥 Mời bạn</button>' : ''}`}
      <p class="small muted">${v.stake ? `Cược ${fmt(v.stake)} vàng · cần ít nhất ${fmt(v.min_balance)} vàng để được chia bài.` : 'Chơi vui, không mất vàng.'} Mã phòng: <span class="tl-code">${esc(v.id)}</span> (gửi cho bạn để vào cùng).</p>
    </div>`;
  }

  // chat như trên bản đồ: nút tròn 💬 ở góc, bấm mở khung (biểu cảm, câu có sẵn, ô gõ); tin hiện bong bóng trên ghế người nói
  // khung chat ở lớp riêng gắn vào body: bàn vẽ lại (có người đánh / rút bài) không đụng tới ô đang gõ
  function chatLayer() {
    let l = document.getElementById('tl-chat-layer');
    if (!l) {
      l = document.createElement('div');
      l.id = 'tl-chat-layer';
      l.className = 'tl-chat-layer';
      document.body.appendChild(l);
      l.addEventListener('click', onClick);
      l.addEventListener('submit', onSubmit);
    }
    return l;
  }
  function chatPopHtml() {
    const meta = st.meta || { phrases: [], reactions: [] };
    return `<div class="tl-chat-pop" role="dialog" aria-label="Chat bàn">
        <div class="tl-reacts">${meta.reactions.map((e) => `<button class="btn" data-tl="react" data-emoji="${e}">${e}</button>`).join('')}</div>
        <div class="tl-phrases">${meta.phrases.map((p) => `<button class="btn small-btn" data-tl="phrase" data-text="${esc(p)}">${esc(p)}</button>`).join('')}</div>
        <form data-tl-form="chat" class="chat-form"><input name="text" maxlength="200" placeholder="Nhắn cả bàn…" autocomplete="off" aria-label="Tin nhắn"><button class="btn">Gửi</button></form></div>`;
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
    if (st.watching) return '';
    const meta = st.meta || { phrases: [], reactions: [] };
    return `<button class="chat-btn tl-chat-btn" data-tl="chat-toggle" aria-label="${st.chatOpen ? 'Đóng chat' : 'Mở chat'}">${st.chatOpen ? '✕' : '💬'}</button>`;
  }

  // khung ném đồ / lì xì (sinh trong ghế đang mở, vẽ ngoài bàn)
  function takeSheet() { const m = st.throwMenu != null ? st.sheet || '' : ''; st.sheet = ''; return m; }

  function viewTable(watching) {
    const v = st.view, g = v.game, t = now();
    const right = `${!watching && window.Net.role === 'admin' ? `<button class="btn tl-peek-btn" data-tl="peek" aria-pressed="${st.peek}" style="opacity:${st.peek ? 0.6 : 0.18}">👁</button>` : ''}<button class="btn" data-tl="sound" title="Âm thanh">${window.Sound && window.Sound.on ? '🔊' : '🔇'}</button>
      ${watching ? '<button class="btn" data-tl="lobby">Thôi xem</button>' : '<button class="btn" data-tl="lobby">Sảnh</button><button class="btn danger" data-tl="leave">Rời bàn</button>'}`;
    const info = `<p class="small tl-info">Phòng <span class="tl-code">${esc(v.id)}</span> · ván đã chơi: ${v.games_played} · <span class="tag">${v.stake ? `Cược ${fmt(v.stake)} (cần ${fmt(v.min_balance)})` : 'Chơi vui'}</span>${v.private ? ' <span class="tag">Riêng</span>' : ''}${v.spectators ? ` · 👀 ${v.spectators}` : ''}${watching ? ' · <b>Đang xem</b>' : ''}</p>`;
    const hand = g && v.me != null ? sortedHand(g.hand || []) : [];
    const handHtml = v.status === 'playing' && v.me != null && !watching ? `
      ${g.must_include ? `<p class="tl-must">Nước đầu phải có ${cardLabel(g.must_include)}</p>` : ''}
      ${v.status === 'playing' && v.game ? (myTurn(v) ? '<div class="tl-myturn" role="status">🎯 Tới lượt bạn!</div>' : `<p class="tl-whose small" role="status">⏳ Lượt của <b>${esc(nameOf(v.game.current))}</b></p>`) : ''}
      <div class="tl-hand ${st.dealing > t ? 'dealing' : ''}" id="tl-hand">${hand.map((c, i) => `<button class="tl-slot ${st.sel.has(c) ? 'sel' : ''}" data-tl="card" data-card="${c}" aria-pressed="${st.sel.has(c)}" ${st.dealing > t ? `style="animation-delay:${Math.round(i * (st.dealing - t - 400) / 13)}ms"` : ''}>${cardImg(c)}</button>`).join('')}</div>
      ${viewActions()}` : '';
    return `${head('🃏 Tiến Lên', right)}${info}
      <div class="tl-table tl-ring ${myTurn(v) ? 'my-turn' : ''}">
        <div class="tl-felt tl-oval felt-${esc(myFelt())} ${myFelt() !== 'felt' ? 'felt-custom' : ''}"></div>
        <div class="tl-oval-centre">${viewCentre(v)}</div>
        <div class="tl-pos top ${st.throwMenu === seatAt(v, 2) ? 'menu-open' : ''}">${viewSeat(v, seatAt(v, 2), 'center')}</div>
        <div class="tl-pos left ${st.throwMenu === seatAt(v, 3) ? 'menu-open' : ''}">${viewSeat(v, seatAt(v, 3), 'left')}</div>
        <div class="tl-pos right ${st.throwMenu === seatAt(v, 1) ? 'menu-open' : ''}">${viewSeat(v, seatAt(v, 1), 'right')}</div>
        <div class="tl-pos me ${st.throwMenu === seatAt(v, 0) ? 'menu-open' : ''}">${viewSeat(v, seatAt(v, 0), 'center')}</div>
      </div>
      ${st.ticker && st.ticker.until > t ? `<p class="tl-ticker" aria-live="polite">${esc(st.ticker.text)}</p>` : ''}
      ${v.status === 'waiting' && g ? viewResults(v) : ''}
      ${v.status === 'waiting' ? viewWaiting(v) : ''}
      ${v.status === 'waiting' ? viewInvite() : ''}
      ${handHtml}
      ${viewChat()}${takeSheet()}`;
  }

  function viewHistory() {
    const rows = st.games.map((g) => {
      const names = g.players.map((p) => esc(p.name || (p.bot ? 'Máy' : '?'))).join(', ');
      return `<div class="item"><div class="grow"><div class="name">${g.place ? (MEDALS[g.place] || '') + ' ' + (g.place === g.players.length && g.place > 1 ? 'Bét' : PLACES[g.place]) : '—'} · ${names}</div>
        <div class="small muted">${new Date(g.at).toLocaleString('vi-VN')}${g.coins ? ` · <span class="${g.coins > 0 ? 'up' : 'down'}">${signed(g.coins)} vàng</span>` : ''}</div></div>
        <button class="btn" data-tl="replay" data-id="${g.id}">▶ Xem lại</button></div>`;
    }).join('');
    return `${head('📜 Ván đã chơi', '<button class="btn" data-tl="lobby">Sảnh</button>')}
      <div class="card"><div class="list">${rows || '<p class="small muted">Chưa có ván nào.</p>'}</div></div>`;
  }

  function describe(e, names) {
    const n = (s) => esc(names[s] || `Ghế ${s + 1}`);
    switch (e.type) {
      case 'deal': return 'Chia bài';
      case 'played': return `${n(e.seat)} đánh ${esc(typeName(e.combo))} ${e.cards.map(cardLabel).join(' ')}`;
      case 'chopped': return `${n(e.seat)} chặt ngoài lượt bằng ${esc(typeName(e.combo))}!`;
      case 'passed': return `${n(e.seat)} bỏ lượt`;
      case 'timed_out': return `${n(e.seat)} hết giờ`;
      case 'round_ended': return 'Hết vòng, dọn bàn';
      case 'lead_moved': return `${n(e.seat)} đi tiếp`;
      case 'finished': return `${n(e.seat)} về ${PLACES[e.place] || e.place}`;
      case 'removed': return `${n(e.seat)} bị loại`;
      case 'instant_win': return `Tới trắng: ${e.winners.map((w) => `${n(w[0])} (${esc(instName(w[1]))})`).join(', ')}`;
      case 'coins': return `Trả vàng: ${e.transfers.map((x) => `${n(x.from)} → ${n(x.to)} ${fmt(x.amount)}`).join('; ')}`;
      case 'game_over': return 'Hết ván';
      default: return esc(e.type);
    }
  }

  function viewReplay() {
    const r = st.replay, f = r.frames[st.frame], names = r.names || {};
    const seats = Object.keys(f.hands).map(Number).sort((a, b) => a - b);
    const hands = seats.map((s) => `<div class="tl-rp-hand ${f.centre && f.centre.seat === s ? 'owner' : ''}">
        <div class="small"><b>${esc(names[s] || `Ghế ${s + 1}`)}</b>${f.passed.includes(s) ? ' <span class="tag">bỏ lượt</span>' : ''}${f.finished.includes(s) ? ` <span class="tag good">về ${PLACES[f.finished.indexOf(s) + 1]}</span>` : ''}${f.removed.includes(s) ? ' <span class="tag">bị loại</span>' : ''}</div>
        <div class="tl-centre-cards">${f.hands[s].slice().sort((a, b) => cardKey(a) - cardKey(b)).map((c) => cardImg(c, 'mini')).join('') || '<span class="muted small">hết bài</span>'}</div></div>`).join('');
    const n = r.frames.length - 1;
    return `${head(`▶ Xem lại ván #${r.id}`, '<button class="btn" data-tl="history">‹ Danh sách</button>')}
      <div class="card"><p class="tl-ev"><b>${st.frame}/${n}</b> · ${describe(f.event, names)}</p>
        <div class="tl-felt tl-rp-centre">${f.centre ? `<div class="tl-centre-cards">${f.centre.cards.map((c) => cardImg(c, 'mid')).join('')}</div><p class="small">${esc(typeName(f.centre.type))} · ${esc(names[f.centre.seat] || '')}${f.centre.chop ? ' <span class="tag bad">chặt</span>' : ''}</p>` : '<p class="muted">Bàn trống</p>'}</div>
        <div class="tl-rp-controls"><button class="btn" data-tl="frame" data-to="first">⏮</button><button class="btn" data-tl="frame" data-to="prev">◀</button>
          <button class="btn primary" data-tl="autoplay">${st.playing ? '⏸' : '▶'}</button><button class="btn" data-tl="frame" data-to="next">▶</button><button class="btn" data-tl="frame" data-to="last">⏭</button></div></div>
      <div class="card">${hands}</div>`;
  }

  // đồng hồ lượt, biểu cảm / dấu ném hết hạn
  setInterval(() => {
    if (!st.open || !root) return;
    const t = now();
    root.querySelectorAll('[data-deadline]').forEach((el) => { el.textContent = Math.max(0, Math.ceil((+el.dataset.deadline - t) / 1000)) + 's'; });
    root.querySelectorAll('[data-bar]').forEach((el) => {
      const d = +el.dataset.bar, i = el.firstElementChild;
      if (i) i.style.width = turnPct(d) + '%';
      el.classList.toggle('urgent', d - t <= 5000);
    });
    const v = st.view;
    if (v && v.status === 'playing' && v.me != null && v.game && v.game.current === v.me && !st.watching) {
      const s = secsLeft();
      if (s != null && s > 0 && s <= 5 && s !== st.lastTick) { st.lastTick = s; sound('notice'); }
    }
    const expired = (o) => Object.keys(o).some((k) => (typeof o[k] === 'number' ? o[k] : o[k].until) <= t);
    const clean = (o) => { Object.keys(o).forEach((k) => { if ((typeof o[k] === 'number' ? o[k] : o[k].until) <= t) delete o[k]; }); };
    const dirty = expired(st.reactions) || expired(st.marks) || expired(st.speech) || expired(st.puffs) || expired(st.runaways)
      || (st.ticker && st.ticker.until <= t) || (st.msg && st.msg.until <= t);
    if (dirty) {
      [st.reactions, st.marks, st.speech, st.puffs, st.runaways].forEach(clean);
      if (st.ticker && st.ticker.until <= t) st.ticker = null;
      if (st.msg && st.msg.until <= t) st.msg = null;
      if (!document.activeElement || !root.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') render();
    }
  }, 500);

  function init() {
    if (!window.Net) return;
    window.Net.onTl(onTl);
    window.Net.onTlChat(onChat);
    window.Net.onTlFx(onFx);
    window.Net.onTlLobby(() => { if (st.open && st.screen === 'lobby') loadLobby(); });
  }

  // mở thẳng cửa hàng (tab 🛍 Cửa hàng ở sảnh)
  async function shop() {
    ensureRoot();
    st.open = true;
    root.hidden = false;
    document.body.classList.add('tl-on');
    await openShop();
  }

  // kênh vừa nối lại: ngồi lại bàn (server coi là vào lại, không bị loại nếu còn trong thời gian chờ) hoặc xem tiếp
  async function rejoin() {
    if (st.roomId) {
      const r = await window.Net.tl('join', { id: st.roomId }).catch(() => null);
      if (r && r.view) { setView(r.view, []); if (st.open) render(); }
      else { st.roomId = null; if (st.screen === 'table') { st.screen = 'lobby'; say('Bạn đã bị loại khỏi bàn vì mất kết nối quá lâu.', true); loadLobby(); } }
    } else if (st.watching) {
      const r = await window.Net.tl('watch', { id: st.watching }).catch(() => null);
      if (r && r.view) { setView(r.view, []); if (st.open) render(); }
    }
  }

  async function resume() {
    const r = await window.Net.tl('resume', {}).catch(() => null);
    if (!r || !r.id || !r.view) return;
    ensureRoot();
    st.open = true; root.hidden = false; document.body.classList.add('tl-on');
    st.roomId = r.id; st.watching = null; st.screen = 'table';
    setView(r.view, []);
    await loadChat();
    loadShop();
    const l = await call('lobby');
    if (l) { st.meta = l; if (l.tet && window.TetFx) window.TetFx.set(l.tet); }
    render();
  }

  window.TL = {
    open, close, init, join, invited, inviteRoom, shop, rejoin, resume,
    isOpen: () => st.open,
    // cho e2e: trạng thái hiện tại (không có bài người khác vì server không gửi)
    state: () => JSON.parse(JSON.stringify({ screen: st.screen, roomId: st.roomId, watching: st.watching, view: st.view, sel: [...st.sel], checks: st.checks })),
  };
})();
