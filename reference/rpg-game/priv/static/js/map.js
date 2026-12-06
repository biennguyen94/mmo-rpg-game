/* Vẽ bản đồ ô vuông lên canvas và tìm đường khi chạm vào một ô.
 * Chỉ hiển thị: vị trí thật do server quyết định (mỗi bước gửi lên, server kiểm tra rồi trả về).
 * Dữ liệu bản đồ tĩnh ở GAME_DATA.WORLD; quái và người chơi khác đến từ sự kiện "map" của server. */
(function () {
  const { WORLD, ZONES } = window.GAME_DATA;
  const SECRET = (window.GAME_DATA.RULES || {}).secret || {};
  const CS = (window.GAME_DATA.RULES || {}).castleSiege || {};
  // Chiến trường bang: trại, trụ, Linh Thạch (RULES.bf); trận đang đánh ở P.view.bf (server đẩy mỗi giây)
  const BF = (window.GAME_DATA.RULES || {}).bf || {};
  let bfRespawnAt = 0; // ms: hết chờ hồi sinh
  const bfHere = (P) => { const b = P && P.view && P.view.bf; return b && b.side && b.map === P.pos.map ? b : null; };
  const BF_COL = (owner, me) => (owner === me ? '90, 169, 255' : owner ? '239, 74, 58' : '200, 200, 200');
  const MAX_LV = (window.GAME_DATA.RULES || {}).maxLevel || 50;
  const TILE = 32;
  const WALK = new Set(WORLD.walkable);
  const PORTAL = new Set(['D', 'A', 'O']);
  // loại ô → hình (assets/tiles/*.png); nền "." dùng hình `floor` của từng bản đồ
  const GROUND = { grass: 1, dirt: 1, flowers: 1, sand: 1 };

  // cấp của từng loại quái, để tô màu độ khó
  const LEVEL = {}, NAME = {};
  ZONES.forEach((z) => { z.monsters.concat([z.boss]).forEach((m) => { LEVEL[m.id] = m.level; NAME[m.id] = m.name; }); });
  // quái bản đồ phụ chỉ có trong LIBRARY
  (((window.GAME_DATA || {}).LIBRARY || {}).monsters || []).forEach((m) => { if (!(m.id in LEVEL)) { LEVEL[m.id] = m.level; NAME[m.id] = m.name; } });
  // nguyên tố cạnh tên bản đồ (DECISIONS "Nguyên tố cạnh tên bản đồ"): loài có nguyên tố riêng (`el_fixed`) giữ nguyên;
  // còn lại theo cấp quái (RULES.elements.by_level, như server `Elements.for_level`), vùng tự do theo cấp người xem
  const ELS = (window.GAME_DATA.RULES || {}).elements || {};
  const EL_FIX = {};
  (((window.GAME_DATA || {}).LIBRARY || {}).monsters || []).forEach((m) => { if (m.el_fixed && m.element) EL_FIX[m.id] = m.element; });
  const elForLevel = (lv) => (ELS.by_level || []).reduce((acc, [from, el]) => (lv >= from ? el : acc), null);
  function mapElements(P, m) {
    const lib = ((window.GAME_DATA.LIBRARY || {}).maps || []).find((x) => x.id === P.pos.map);
    if (!lib || !lib.monsters || !lib.monsters.length || m.event || m.tower) return [];
    const out = [];
    for (const k of lib.monsters) {
      const lv = m.free ? Math.min(Math.max(P.level + (LEVEL[k] || m.free) - m.free, 1), MAX_LV) : LEVEL[k] || 1;
      const el = EL_FIX[k] || elForLevel(lv);
      if (el && !out.includes(el)) out.push(el);
    }
    return out;
  }
  function elementTag(P, m) {
    const els = mapElements(P, m);
    if (!els.length || !ELS.icons) return '';
    const names = els.map((e) => (ELS.names || {})[e] || e).join(', ');
    return `<span class="phase map-el" title="Quái ở đây hệ ${names}" aria-label="Quái hệ ${names}">${els.map((e) => ELS.icons[e] || '').join('')}</span> `;
  }

  const images = {};
  let canvas = null, ctx = null, mounted = null, getPlayer = () => null;
  let fight = null; // ⚡ Đánh nhanh: { id, hp } con đang đánh (`setFight`)
  const seenTower = new Map(); // mã quái tầng → lần thấy cuối (vẽ con đang đánh khi nó tạm vắng khỏi danh sách)
  let world = { map: null, monsters: [], players: [] };
  let playersTimer = null;
  let userId = null;
  // quan hệ với người chơi khác (đồng đội, bang, bang địch) để tô màu tên; ui.js đặt qua setRelations
  let relations = () => ({});
  let boss = { alive: false }; // trùm thế giới (HacLong.WorldBoss)
  // hiệu ứng di chuyển (docs/FX_PLAN.md): dấu bước chân, ô đích vừa chạm, lúc sang bản đồ mới
  let steps = [], lastTile = null, mark = null, arrive = 0;
  let lake = null, school = null; // Long Vương đang nổi / Đàn Cá Vàng (HacLong.LakeEvent): { x, y, until }
  // Đồi Sáo Diều (HacLong.SkyEvent): Chim Lạc, Đàn Hạc { x, y, until }, Mảnh Sao [[x, y]]
  let skyEv = { bird: null, flock: null, stars: [] };
  // FX đợt 3 (hướng C): quái trên bản đồ bị đánh (máu tụt: tia chém) / gục (tan thành hạt); suy ra từ sự kiện "map"
  let mobFx = [];
  let levelAt = 0; // vừa lên cấp: cột sáng vàng ở chỗ nhân vật (FX_PLAN đợt 4)
  // E2 / E3 (DECISIONS "Tính năng C1–C6"): cột sáng màu theo độ hiếm khi rơi đồ hiếm, vòng sáng lan khi lên cấp / chuyển sinh
  let beams = []; // { t0, life, col, w, h, ring }
  // B4 (DECISIONS "Bản đồ đẹp hơn"): vừa vào bản đồ (`enter.at`): mở dần từ tối + xoáy sáng, tên bản đồ to giữa màn
  let enter = { map: null, at: 0 };
  // B7: dấu chân lâu trên tuyết / cát (5 giây), cỏ bắn lên khi bước qua bụi cỏ, gợn nước khi đứng ven hồ
  let prints = [], rustle = [], stillSince = 0;
  const Doll = window.Doll;
  Doll.onReady(() => draw());

  // ---------- Di chuyển mượt ----------
  // Server gửi vị trí theo ô; khi vẽ thì trượt từ ô cũ sang ô mới trong `dur` ms.
  // Nhảy xa hơn một ô (dịch chuyển, qua cổng) thì hiện ngay ở chỗ mới.
  const anim = new Map();
  let lastCam = [0, 0];
  // Cài đặt trong localStorage đọc qua bộ nhớ đệm 0,5 giây (trước đây đọc lại mỗi khung vẽ, kèm matchMedia):
  // đổi ở Cài đặt có hiệu lực trong ≤ 0,5 giây (Cài đặt vẽ lại ngay)
  const prefCache = new Map();
  function pref(key, fallback) {
    const now = performance.now(), c = prefCache.get(key);
    if (c && now - c.t < 500) return c.v;
    let v = fallback;
    try { const x = localStorage.getItem(key); if (x != null) v = x; } catch (e) { /* bị chặn: mặc định */ }
    prefCache.set(key, { v, t: now });
    return v;
  }
  let reducedMotion = null;
  const prefersReduced = () => {
    if (reducedMotion == null) {
      const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotion = !!(mq && mq.matches);
      if (mq && mq.addEventListener) mq.addEventListener('change', (e) => { reducedMotion = e.matches; });
    }
    return reducedMotion;
  };
  const DUR = { me: 140, player: 160, monster: 380 };

  // Bong bóng lời nói trên đầu nhân vật (chat), hiện vài giây.
  const bubbles = new Map();
  const BUBBLE_MS = 6000;
  let bubbleTimer = null, tutTimer = null;

  function bubble(text, cx, py) {
    ctx.font = '500 11px "Be Vietnam Pro", system-ui, sans-serif';
    let t = text;
    while (ctx.measureText(t).width > 170 && t.length > 4) t = t.slice(0, -2);
    if (t !== text) t = t.slice(0, -1) + '…';
    const w = ctx.measureText(t).width + 12, x = Math.round(cx - w / 2), y = py - 34;
    ctx.fillStyle = 'rgba(246, 240, 226, 0.95)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 18, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 4, y + 18); ctx.lineTo(cx + 4, y + 18); ctx.lineTo(cx, y + 23); ctx.fill();
    ctx.fillStyle = '#1b1422';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, cx, y + 9.5);
  }

  function bubbleOf(uid, now) {
    const b = bubbles.get(uid);
    if (!b) return null;
    if (b.until < now) { bubbles.delete(uid); return null; }
    return b.text;
  }

  function smooth(key, x, y, dur, now) {
    let a = anim.get(key);
    if (!a || Math.abs(a.tx - x) + Math.abs(a.ty - y) > 1) {
      a = { fx: x, fy: y, tx: x, ty: y, t0: now, dur };
      anim.set(key, a);
    } else if (a.tx !== x || a.ty !== y) {
      const [cx, cy] = at(a, now);
      // nhân vật mình: trượt theo nhịp bước thực tế (bước tới trễ vì máy bận / mạng giật thì trượt chậm lại, không đứng
      // rồi giật sang ô mới); dừng lâu rồi đi tiếp thì như thường
      const gap = now - a.t0;
      const d = key === 'me' && gap > dur && gap < 400 ? Math.min(260, gap) : dur;
      Object.assign(a, { fx: cx, fy: cy, tx: x, ty: y, t0: now, dur: d });
    }
    a.seen = now;
    return at(a, now);
  }

  function at(a, now) {
    const k = Math.min(1, (now - a.t0) / a.dur);
    if (k < 1) draw();
    return [a.fx + (a.tx - a.fx) * k, a.fy + (a.ty - a.fy) * k];
  }

  function image(path) {
    if (!images[path]) {
      const im = new Image();
      im.onload = () => draw();
      im.src = 'assets/' + path + '.png';
      images[path] = im;
    }
    return images[path];
  }

  const mapOf = (id) => WORLD.maps[id];
  const tileAt = (m, x, y) => (y >= 0 && y < m.tiles.length && x >= 0 && x < m.tiles[0].length ? m.tiles[y][x] : null);
  const portalAt = (m, x, y) => m.portals.find((p) => p.at[0] === x && p.at[1] === y);
  // Phòng sự kiện đánh chung (HacLong.EventRoom): nhãn phòng + số người; số quái mình hạ (`mine`, `killed` là của cả phòng)
  const roomTag = (t) => (t.room ? ` · Phòng ${t.room_label || ''} · ${t.people || 1} người` : '');
  const roomMine = (e) => (e.mine != null ? ` (bạn hạ ${e.mine})` : '');
  // Tầng Tháp Vô Tận không có trong WORLD: dựng từ trạng thái nhân vật (P.tower).
  function cur(P) {
    if (P.pos.map !== 'tower' || !P.tower) return mapOf(P.pos.map);
    const t = P.tower;
    // Quảng Trường Quỷ (Phase 18 M1) chạy trên trạng thái tháp (`t.ds`): nền vùng cuối, tên theo đợt
    // Lâu Đài Máu (Phase 18 M2): `t.bc`, tên theo bước
    const BC_STAGE = { guards: 'Hạ quân canh', gate: 'Phá Cổng Thành', boss: 'Hạ Hiệp Sĩ Máu', done: 'Hoàn thành' };
    const zi = t.ds || t.bc || t.kal ? ZONES.length - 1 : Math.floor((t.floor - 1) / 10) % ZONES.length;
    const KAL_STAGE = { guards: 'Hạ quái Kalima', boss: 'Hạ Kundun', done: 'Hoàn thành' };
    const name = t.kal ? `Kalima ${t.kal.n} · ${KAL_STAGE[t.kal.stage] || ''}` : t.bc ? `Lâu Đài Máu · ${BC_STAGE[t.bc.stage] || ''}` : t.ds ? `Quảng Trường Quỷ · Đợt ${t.floor}/${t.ds.waves}` : `Tháp Vô Tận · Tầng ${t.floor}`;
    // Phase 6: tầng 61+ dùng nền vùng đất chuyển sinh (server gửi `theme`)
    return { name, zone: null, floor: (!t.ds && !t.bc && !t.kal && t.theme) || 'floors/' + ZONES[zi].id, tiles: t.tiles, portals: [], npcs: [], tower: t };
  }

  // Quái trên bản đồ đang đứng: quái dùng chung (sự kiện "map") hoặc quái của tầng tháp (máu phần trăm ở `hp_pct`).
  function mobs(P) {
    const list = P.pos.map === 'tower' && P.tower
      ? P.tower.monsters.map((q) => Object.assign({}, q, { id: 't' + q.id, boss: q.elite, hp: q.hp_pct == null ? 100 : q.hp_pct }))
      : world.map === P.pos.map ? world.monsters : [];
    // nhớ chỗ đứng cuối của quái tầng tháp / sự kiện: con đang đánh bị bỏ khỏi danh sách tầng suốt trận
    if (P.pos.map === 'tower') for (const q of list) seenTower.set(String(q.id), q);
    // ⚡ Đánh nhanh: con đang đánh (ở lại bản đồ) hiện máu theo lượt và dấu ⚔, cả quái tầng tháp / sự kiện (máu chỉ có ở trận)
    if (!fight) return list;
    const mark = (q) => Object.assign({}, q, { hp: fight.hp, busy: true, mine: true });
    if (list.some((q) => String(q.id) === fight.id)) return list.map((q) => (String(q.id) === fight.id ? mark(q) : q));
    const last = P.pos.map === 'tower' && seenTower.get(fight.id);
    return last ? list.concat([mark(last)]) : list;
  }
  // vị trí trên màn hình (px CSS) của con đang đánh và của mình, để hiệu ứng trận (js/fx.js) bám vào bản đồ
  let spots = null;
  // vị trí con đang đánh lần gần nhất: trận xong / quái vừa bị xóa khỏi bản đồ trước khi hiệu ứng kỹ năng bay tới thì
  // vẫn bay tới đúng chỗ (giữ ~2,5 giây). Gắn theo mã con đang đánh: sang con khác thì không dùng chỗ con cũ.
  let lastFight = null;
  const HOLD_MS = 2500;
  function fightSpots() {
    const live = (() => {
      if (!canvas || !spots || !fight) return null;
      const r = canvas.getBoundingClientRect();
      if (!r.width) return null;
      const k = r.width / VW(), sz = TILE * k;
      const at = (p) => (p ? { x: r.left + p[0] * k, y: r.top + (p[1] + TILE / 2) * k, w: sz, h: sz } : null);
      return { mon: at(spots.mpos[fight.id]), me: at(spots.me) };
    })();
    if (live && live.mon) { lastFight = { ...live, id: fight.id, t: performance.now() }; return live; }
    if (lastFight && (!fight || fight.id === lastFight.id) && performance.now() - lastFight.t < HOLD_MS) return { mon: lastFight.mon, me: (live && live.me) || lastFight.me };
    return live;
  }
  // ---------- Người chơi khác trên bản đồ (DECISIONS "Người chơi trên bản đồ, Đồ sát nhanh") ----------
  // Cài đặt (máy này): 'all' tất cả, 'team' chỉ tổ đội & bang, 'others' tất cả trừ tổ đội & bang, 'off' tắt. Dù chọn gì
  // vẫn vẽ: người đang đồ sát / đấu với mình, người vừa bấm 📍 ở Quanh đây; đồng đội tổ đội (trừ khi chọn 'others'). Ưu tiên: các người trên → tổ đội / bang → tên đỏ → gần nhất;
  // tối đa theo vùng đang thấy (8–30). Cùng một ô: vẽ lệch như quạt tối đa 3 người, còn lại "+N".
  const PSTACK = 3;
  let drawnP = []; // người đang vẽ (để bấm): { o, x, y }
  let pinned = null; // 📍 { id, until }
  const playersMode = () => pref('hl-players', 'all') || 'all';
  function visiblePlayers(P) {
    const all = world.map === P.pos.map ? world.players.filter((o) => o.id !== userId) : [];
    const rel = relations() || {};
    const party = rel.party || [], foe = fight && fight.id[0] === 'p' ? +fight.id.slice(1) : null;
    const t = performance.now(), mode = playersMode();
    const team = (o) => party.includes(o.id) || (rel.tag && o.tag === rel.tag);
    const must = (o) => o.id === foe || (mode !== 'others' && party.includes(o.id)) || (pinned && pinned.id === o.id && t < pinned.until) || (o.duel && o.duel.with === userId);
    const d = (o) => Math.abs(o.x - P.pos.x) + Math.abs(o.y - P.pos.y);
    const rank = (o) => (must(o) ? 0 : team(o) ? 1 : o.red ? 2 : 3);
    const list = all.filter((o) => must(o) || mode === 'all' || (mode === 'team' && team(o)) || (mode === 'others' && !team(o)))
      .sort((a, b) => rank(a) - rank(b) || d(a) - d(b));
    const cap = Math.max(8, Math.min(30, Math.round(((VW() / TILE) * (VH() / TILE)) / 10)));
    return list.filter((o, i) => must(o) || i < cap);
  }
  // ---------- Hình nhân vật LPC (DECISIONS "Hình nhân vật LPC") ----------
  // Khung 64 của LPC vẽ ở 65% (42px, cao ~1 ô), chân ở đáy ô. Hướng quay theo hướng đi; đang đi: bước chân; vừa đánh:
  // ra đòn đúng kiểu vũ khí (look.attack: chém / đâm / bắn). Cài đặt tắt "Nhân vật chuyển động" (Doll.animOn):
  // đứng yên nhìn xuống.
  const HERO = 42;
  const DUEL_OFF = 14; // px: đối thủ đồ sát chung ô vẽ lệch phải
  const ATTACK_MS = 520;
  const NFRAME = { slash: 6, thrust: 8, shoot: 13 };
  const actors = new Map(); // khóa ('me', 'p<id>') → { dir, atk, at, until }
  function actor(k) {
    let a = actors.get(k);
    if (!a) { a = { dir: 'down' }; actors.set(k, a); }
    return a;
  }
  const dirOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : dy < 0 ? 'up' : null);
  /** Người `k` ra đòn về phía ô (tx, ty) (từ ô (x, y)). */
  function heroAttack(k, look, x, y, tx, ty) {
    if (!look || !window.Doll || !Doll.animOn()) return;
    const a = actor(k), now = performance.now();
    a.dir = dirOf(tx - x, ty - y) || a.dir;
    a.atk = NFRAME[look.attack] ? look.attack : 'slash';
    a.at = now; a.until = now + ATTACK_MS;
    draw();
  }
  /** Vẽ nhân vật `look` đứng ở ô (px, py) (pixel trên canvas), lệch dọc `dy`; trả false khi ảnh chưa tải. */
  function drawHero(k, look, px, py, now, dy) {
    if (!window.Doll || !Doll.draw) return false;
    const a = actor(k), on = Doll.animOn();
    let anim = 'walk', frame = 0, dir = on ? a.dir : 'down';
    const m = anim_(k);
    if (on && m && now - m.t0 < m.dur) {
      dir = dirOf(m.tx - m.fx, m.ty - m.fy) || dir;
      a.dir = dir;
      frame = 1 + (Math.floor(now / 95) % 8);
      draw();
    }
    if (on && a.atk && now < a.until) {
      anim = a.atk;
      frame = Math.min(NFRAME[anim] - 1, Math.floor(((now - a.at) / ATTACK_MS) * NFRAME[anim]));
      draw();
    }
    return Doll.draw(ctx, look, Math.round(px + TILE / 2 - HERO / 2), Math.round(py + TILE - HERO + 1 + (dy || 0)), HERO, anim, dir, frame);
  }
  const anim_ = (k) => anim.get(k === 'me' ? 'me' : k);
  /** ⚡ Đánh nhanh: mình ra đòn về phía con / người đang đánh (`fight`) sau `delay` ms (theo nhịp hiệu ứng trận). */
  // ô của đối phương đang đánh (`fight.id`: mã quái, 'p<uid>' người, 'boss' trùm thế giới); người thì kèm `o` (look)
  function foeOf(f) {
    if (!f) return null;
    const id = String(f.id);
    if (id[0] === 'p') {
      const o = (world.players || []).find((q) => 'p' + q.id === id);
      return o ? { x: o.x, y: o.y, o, key: id } : null;
    }
    // hình nhân Võ Đường (NPC có `look`): 'n' + mã NPC
    if (id[0] === 'n') {
      const P = getPlayer(), n = P && ((mapOf(P.pos.map) || {}).npcs || []).find((q) => 'n' + q.id === id);
      return n ? { x: n.at[0], y: n.at[1], o: { look: n.look }, key: id } : null;
    }
    const q = (world.monsters || []).find((m) => String(m.id) === id || (id === 'boss' && m.boss && m.world));
    return q ? { x: q.x, y: q.y } : null;
  }
  /** ⚡ Đánh nhanh: mình ra đòn về phía con / người đang đánh (`fight`) sau `delay` ms (theo nhịp hiệu ứng trận). */
  function heroSwing(delay) {
    // ô đối phương lúc này (con bị hạ một đòn có thể biến khỏi bản đồ trước lúc vung)
    const at = foeOf(fight);
    if (!at) return;
    setTimeout(() => {
      const P = getPlayer();
      // chung ô với đối thủ (đối thủ vẽ lệch phải): quay phải
      if (P && P.pos) heroAttack('me', P.view && P.view.look, P.pos.x, P.pos.y, at.x === P.pos.x && at.y === P.pos.y ? at.x + 1 : at.x, at.y);
    }, delay || 0);
  }
  /** Đồ sát: người đang đánh mình ra đòn về phía mình sau `delay` ms. */
  function foeSwing(delay) {
    const at = foeOf(fight);
    if (!at || !at.o) return;
    setTimeout(() => {
      const P = getPlayer();
      if (P && P.pos) heroAttack(at.key, at.o.look, at.x, at.y, at.x === P.pos.x && at.y === P.pos.y ? at.x - 1 : P.pos.x, P.pos.y);
    }, delay || 0);
  }

  function drawPlayers(P, now, cx, cy, labels, mpos, fx) {
    const list = visiblePlayers(P), rel = relations() || {}, groups = new Map(), placed = [];
    const t = performance.now();
    const cs = P.view && P.view.cs, csOn = mapOf(P.pos.map) && mapOf(P.pos.map).event === 'castle_siege' && cs && cs.phase === 'fight';
    const csHolder = csOn && cs.holder ? cs.holder.tag : null;
    if (fx && rel.enemy && list.some((o) => o.tag === rel.enemy) && !tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 120);
    drawnP = [];
    const hunted = huntedIds();
    for (const o of list) {
      const key = o.x + ',' + o.y, g = groups.get(key) || [];
      g.push(o); groups.set(key, g);
      drawnP.push({ o, x: o.x, y: o.y });
      const [sx, sy] = smooth('p' + o.id, o.x, o.y, DUR.player, now);
      const px = Math.round(sx * TILE - cx), py = Math.round(sy * TILE - cy);
      // đối thủ đang đồ sát đứng chung ô với mình: lệch sang phải để hai bên quay mặt vào nhau (`heroSwing` / `foeSwing`)
      const duelHere = fight && fight.id === 'p' + o.id && o.x === P.pos.x && o.y === P.pos.y;
      const i = g.length - 1, off = duelHere ? DUEL_OFF : i === 0 ? 0 : i === 1 ? -7 : 7;
      mpos['p' + o.id] = [px + TILE / 2 + (i < PSTACK || duelHere ? off : 0), py];
      if ((i >= PSTACK && !duelHere) || px < -TILE || py < -TILE || px > VW() || py > VH()) continue;
      const pin = pinned && pinned.id === o.id && t < pinned.until;
      const mine = fight && fight.id === 'p' + o.id;
      if (pin) {
        const k = (Math.sin(t / 160) + 1) / 2;
        ctx.strokeStyle = `rgba(240, 207, 122, ${0.5 + k * 0.5})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px + TILE / 2 + off, py + TILE / 2, TILE * (0.6 + k * 0.15), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath(); ctx.ellipse(px + TILE / 2 + off, py + TILE - 4, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (hunted.has(o.id)) huntedMark(t, px + TILE / 2 + off, py);
      // D2: Công Thành Chiến — vòng dưới chân theo màu bang; F1: người bang địch (Chiến Trường) — vòng đỏ nhấp nháy
      const enemy = rel.enemy && o.tag === rel.enemy;
      if ((csOn && o.tag) || enemy) {
        const k = 0.5 + 0.5 * Math.sin(t / 200);
        ctx.strokeStyle = enemy ? `rgba(255, 70, 50, ${0.55 + 0.45 * k})` : csHolder && o.tag === csHolder ? '#ffd24a' : guildCol(o.tag);
        ctx.lineWidth = enemy ? 2.5 : 2;
        ctx.beginPath(); ctx.ellipse(px + TILE / 2 + off, py + TILE - 4, 13 + (enemy ? k * 2 : 0), 5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // cánh (DECISIONS "Cánh: bay lơ lửng, cánh ánh sáng"): vòng chân, cánh ánh sáng vẽ mượt ở bản đồ, nhân vật nhấp nhô
      const fb = o.look && o.look.wing && window.Doll && Doll.fly ? Doll.fly(ctx, o.look, px + off, py, TILE, t, fx) : 0;
      drawHero('p' + o.id, o.look && o.look.wing ? { ...o.look, wing: null } : o.look, px + off, py, now, fb);
      // đang đồ sát: máu trên đầu (con mình đang đánh: máu theo lượt của trận; người ngoài: máu người đó gửi lên)
      const hp = mine ? fight.hp : o.duel ? o.duel.hp : null;
      if (hp != null) {
        const bw = TILE - 6, k = Math.max(0, Math.min(100, hp)) / 100;
        ctx.fillStyle = 'rgba(12,9,16,0.85)'; ctx.fillRect(px + off + 3, py + TILE + 1, bw, 5);
        ctx.fillStyle = '#d9483b'; ctx.fillRect(px + off + 4, py + TILE + 2, Math.max(0, (bw - 2) * k), 3);
        if (fx && Math.sin(t / 220) > 0) { ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#ef6a5a'; ctx.fillText('⚔', px + TILE + off - 4, py + 10); }
      }
      // tên: không đè lên tên đã vẽ (trừ người đang đồ sát với mình / vừa 📍) → chấm nhỏ
      const name = (csOn && csHolder && o.tag === csHolder ? '👑 ' : '') + (o.safe ? '🛡 ' : '') + (o.duel || mine || enemy ? '⚔ ' : '') + (o.tag ? `[${o.tag}] ` : '') + o.name;
      const col = window.HLLogic ? window.HLLogic.nameColor(o, rel) : '#f1e6cf';
      const fl = flagOf(o.name);
      const lx = px + TILE / 2 + off, ly = py - 15, w = name.length * 5.6 + 10 + (fl ? 15 : 0);
      const r = [lx - w / 2, ly - 8, w, 14];
      const hit = placed.some((q) => r[0] < q[0] + q[2] && q[0] < r[0] + r[2] && r[1] < q[1] + q[3] && q[1] < r[1] + r[3]);
      if (!hit || mine || pin) {
        placed.push(r); labels.push([name, lx, ly, col, 'p', fl]);
        // chủ cực (DECISIONS "Tứ Cực: canh cực"): danh hiệu cực trên tên, màu của cực
        const pl = o.pole && (window.GAME_DATA.POLES || {})[o.pole];
        if (pl) labels.push([`✦ ${pl.title}`, lx, ly - 12, pl.color || '#f0cf7a', 'p']);
        // vô địch Tứ Cực Tranh Bá (DECISIONS "Tứ Cực: Tranh Bá")
        if (o.champ) labels.push(['👑 Thiên Hạ Đệ Nhất', lx, ly - (pl ? 24 : 12), '#ffd24a', 'p']);
        // Bảng Truy Nã (DECISIONS "Bảng Truy Nã"): tiền treo trên đầu
        const bty = window.HLBounty ? window.HLBounty.of(o.name) : 0;
        if (bty) labels.push([`💀 Truy nã ${bountyShort(bty)}`, lx, ly - 12 * ((pl ? 1 : 0) + (o.champ ? 1 : 0) + 1), '#ff8a76', 'p']);
      }
      else { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(lx, py - 4, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    // cùng ô quá 3 người: huy hiệu "+N" ở góc ô
    for (const g of groups.values()) {
      if (g.length <= PSTACK) continue;
      const p0 = mpos['p' + g[0].id];
      if (!p0) continue;
      const x = p0[0] + TILE / 2 - 4, y = p0[1] + 4, txt = `+${g.length - PSTACK}`;
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(12,9,16,0.85)'; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f0cf7a'; ctx.fillText(txt, x, y);
    }
    if (pinned && t < pinned.until && !tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 60);
  }
  // ---------- Sự kiện trực quan (DECISIONS "Sự kiện, đấu trường, chiến bang trực quan") ----------
  // màu bang theo tên tắt (Công Thành Chiến: vòng dưới chân mỗi bang một màu; bang giữ Vương Miện màu vàng)
  function guildCol(tag) {
    let h = 0;
    for (const ch of String(tag || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h}, 75%, 60%)`;
  }
  function crownGlow(px, py, t, icon) {
    const k = t ? 0.5 + 0.5 * Math.sin(t / 260) : 0.7, x = px + TILE / 2, y = py + TILE / 2;
    const g = ctx.createRadialGradient(x, y, 2, x, y, TILE * 1.4);
    g.addColorStop(0, `rgba(255, 215, 90, ${0.35 + 0.25 * k})`); g.addColorStop(1, 'rgba(255, 215, 90, 0)');
    ctx.fillStyle = g; ctx.fillRect(x - TILE * 1.4, y - TILE * 1.4, TILE * 2.8, TILE * 2.8);
    ctx.font = '16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(icon || '👑', x, py - 18 - k * 4);
  }
  // điểm (gx, gy) (px trên khung) bị khuất: mũi tên ở mép khung chỉ về phía đó (kèm biểu tượng nhỏ)
  function edgeArrow(gx, gy, rgb, t, icon) {
    const vw = VW(), vh = VH(), pad = 18;
    if (gx >= 0 && gy >= 0 && gx <= vw && gy <= vh) return;
    const k = t ? (Math.sin(t / 250) + 1) / 2 : 1;
    const ex = Math.max(pad, Math.min(vw - pad, gx)), ey = Math.max(pad + hudH, Math.min(vh - pad, gy));
    const ang = Math.atan2(gy - vh / 2, gx - vw / 2);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.fillStyle = `rgba(${rgb}, ${0.6 + k * 0.4})`;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -9); ctx.lineTo(-8, 9); ctx.fill();
    ctx.restore();
    if (icon) {
      ctx.font = '14px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(icon, ex - Math.cos(ang) * 20, ey - Math.sin(ang) * 20);
    }
    if (t && !tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 60);
  }
  function bfDraw(b, cx, cy, t) {
    const me = b.side, rad = ((BF.radius || 2) + 0.5) * TILE;
    for (const side of ['a', 'b']) {
      const r = ((BF.camps || {})[side] || {}).rect;
      if (!r) continue;
      ctx.strokeStyle = `rgba(${side === me ? '90, 169, 255' : '239, 74, 58'}, 0.55)`; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(r[0] * TILE - cx, r[1] * TILE - cy, (r[2] - r[0] + 1) * TILE, (r[3] - r[1] + 1) * TILE);
      ctx.setLineDash([]);
    }
    for (const p of b.pillars || []) {
      const x = p.at[0] * TILE - cx + TILE / 2, y = p.at[1] * TILE - cy + TILE / 2, col = BF_COL(p.owner, me);
      const k = t ? 0.75 + 0.25 * Math.sin(t / 300) : 1;
      ctx.fillStyle = `rgba(${col}, ${0.12 * k})`; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(${col}, 0.8)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
      if (p.cap && p.pct) {
        ctx.strokeStyle = `rgba(${BF_COL(p.cap, me)}, 1)`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, y, rad - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.pct / 100); ctx.stroke();
      }
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#fff';
      ctx.fillText(`🚩 ${p.name}`, x, y - TILE * 0.7);
      edgeArrow(x, y, col, t, '🚩');
    }
  }
  const mmss = (s) => { const v = Math.max(0, Math.round(s)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
  // thanh sự kiện ở đáy bản đồ: mỗi dòng { text, k (0..1 thanh tiến độ), col, k2 / col2 (thanh chia đôi), sub }
  function hudLines(P, m) {
    const L = [], t = m.tower, now = Date.now() / 1000;
    const ppl = t && t.room ? ` · 👥 ${t.people || 1}` : '';
    const hpOf = (q) => (q ? (q.hp_pct == null ? 100 : q.hp_pct) / 100 : 0);
    if (t && t.ds) {
      const k = (t.floor - 1 + (t.monsters.length ? 0 : 1)) / Math.max(1, t.ds.waves);
      L.push({ text: `🌊 Đợt ${t.floor}/${t.ds.waves} · ${t.ds.score} điểm · ${t.monsters.length ? `còn ${t.monsters.length} quái` : 'cầu thang mở'} · ${mmss(t.ds.ends_at - now)}${ppl}`, k, col: '#ef6a5a' });
    } else if (t && t.bc && !t.bc.done) {
      const b = t.bc, gate = b.stage === 'gate', bossSt = b.stage === 'boss';
      const k = bossSt || gate ? 1 - hpOf(t.monsters[0]) : b.killed / Math.max(1, b.guards);
      L.push({ text: `${gate ? '🚪 Phá Cổng Thành' : bossSt ? '🩸 Hạ Hiệp Sĩ Máu' : `🛡 Quân canh ${b.killed}/${b.guards}`} · ${mmss(b.ends_at - now)}${ppl}`, k, col: bossSt ? '#ef6a5a' : '#f0cf7a' });
    } else if (t && t.kal && !t.kal.done) {
      const q = t.kal, bossSt = q.stage === 'boss';
      L.push({ text: `${bossSt ? '👹 Hạ Kundun' : `👹 Quái Kalima ${q.killed}/${q.guards}`} · ${mmss(q.ends_at - now)}${ppl}`, k: bossSt ? 1 - hpOf(t.monsters[0]) : q.killed / Math.max(1, q.guards), col: '#c084ff' });
    } else if (m.event === 'chaos_castle') {
      const c = P.view && P.view.cc;
      if (c && c.phase === 'entry') L.push({ text: `⏳ Hỗn chiến sau ${mmss(c.starts_at - now)} · ${c.players} người`, k: 0, col: '#f0cf7a' });
      else if (c && c.phase !== 'idle') L.push({ text: `⚔ Còn ${c.alive} người · ${c.monsters} quái · ${mmss(c.ends_at - now)}`, k: c.starts_at ? Math.min(1, (now - c.starts_at) / Math.max(1, c.ends_at - c.starts_at)) : 0, col: '#ef6a5a' });
    } else if (m.event === 'castle_siege') {
      const c = P.view && P.view.cs;
      if (c && c.phase === 'fight') {
        // Vương Miện đang hiện: không đồ sát; vừa bị hạ: đồ sát mở tới khi nó hiện lại (DECISIONS "… Vương Miện hiện thì ngưng đồ sát")
        const pvp = c.crown ? '🛡 không đồ sát' : `⚔ đồ sát · VM hiện sau ${Math.max(0, Math.ceil((c.crown_back || now) - now))}s`;
        L.push({ text: `👑 ${c.holder ? `[${c.holder.tag}] giữ` : 'chưa có chủ'} · ${pvp} · ${c.overtime ? '⏳ thêm giờ' : mmss(c.ends_at - now)}`,
          k: Math.min(1, 1 - (c.ends_at - now) / Math.max(60, (c.run_minutes || 30) * 60)), col: c.holder ? guildCol(c.holder.tag) : '#f0cf7a', sub: csScore(P, c) });
      }
    } else if (m.worldBoss) {
      if (boss.alive) {
        const left = (boss.endsAt - (boss.skew || 0) - Date.now()) / 1000;
        const k1 = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n);
        const all = boss.top || [], mine = all.findIndex((x) => x.id === userId);
        // top 3 sát thương; mình ở hạng 4–5 thì thêm hạng của mình
        const top = all.slice(0, 3).map((x, i) => `${i + 1}. ${x.id === userId ? '★' : ''}${x.name} ${k1(x.dmg)}`)
          .concat(mine >= 3 ? [`★ #${mine + 1} ${k1(all[mine].dmg)}`] : []).join('  ');
        L.push({ text: `🐉 ${boss.name} ${Math.round((boss.hp / boss.maxHp) * 100)}% · ${boss.fighters || 0} người · ${mmss(left)}`, k: boss.hp / boss.maxHp, col: '#d9483b', sub: top });
      } else if (boss.nextAt) {
        L.push({ text: `🐉 ${boss.name || 'Trùm thế giới'} xuất hiện sau ${mmss((boss.nextAt - (boss.skew || 0) - Date.now()) / 1000)}`, k: 0, col: '#d9483b' });
      }
    }
    // Đồi Sáo Diều / Tế Đàn (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long")
    const nowMs = Date.now(), SKY = (window.GAME_DATA.RULES || {}).sky || {};
    if (m.kite) {
      const b = skyEv.bird && skyEv.bird.until > nowMs, f = skyEv.flock && skyEv.flock.until > nowMs, st = skyEv.stars.length;
      // một dòng cho cả ba (đỡ che phần trời): thanh theo Chim Lạc nếu có
      const parts = [b && `🐦 Chim Lạc ${mmss((skyEv.bird.until - nowMs) / 1000)}`, f && `🕊 Đàn Hạc ${mmss((skyEv.flock.until - nowMs) / 1000)}`, st && `🌠 ${st} Mảnh Sao`].filter(Boolean);
      if (parts.length) L.push({ text: parts.join(' · '), k: b ? (skyEv.bird.until - nowMs) / 1000 / ((SKY.bird || {}).stay || 180) : f ? (skyEv.flock.until - nowMs) / 1000 / ((SKY.flock || {}).stay || 120) : 1, col: b ? '#e0a040' : f ? '#e8f2ff' : '#ffd36a' });
    }
    // Chiến trường bang đang đánh: tỉ số hai bang (mọi bản đồ, trừ trong Tháp)
    const w = !t && P.view && P.view.bf;
    if (w && w.side) {
      const me = w.side, foe = me === 'a' ? 'b' : 'a', mine = w.points[me], theirs = w.points[foe], tot = Math.max(1, mine + theirs);
      const pil = (w.pillars || []).map((x) => `${x.owner === me ? '🔵' : x.owner ? '🔴' : '⚪'}${x.name.replace(/^Trụ /, '')}`).join(' ');
      const last = (w.feed || [])[0], fresh = last && now - last.t < 8;
      L.push({ text: `⚔ [${w[me].tag}] ${mine} – ${theirs} [${w[foe].tag}] · ${w.target} điểm · ${mmss(w.ends_at - now)}`, k: mine + theirs ? mine / tot : 0.5, col: '#5aa9ff', col2: '#ef4a3a',
        sub: fresh ? last.text : `🚩 ${pil}` });
      const left = (bfRespawnAt - Date.now()) / 1000;
      if (left > 0 && w.map === P.pos.map) L.push({ text: `⏳ Hồi sinh sau ${Math.ceil(left)} giây`, k: 1 - left / (BF.respawn_s || 15), col: '#9ad07a' });
    }
    return L;
  }
  let hudTimer = null, hudPx = 0, hudH = 0;
  // ở mép trên khung bản đồ (đáy có khung chat nổi), chừa nút ⤢ bên phải; bản đồ nhỏ dời xuống dưới thanh (`miniPlace`)
  function eventHud(P, m) {
    const L = hudLines(P, m);
    const r = canvas.getBoundingClientRect(), k = r.width ? r.width / VW() : 1;
    const H = L.reduce((a, l) => a + (l.sub ? 34 : 22), 0);
    hudH = H;
    if (Math.round(H * k) !== hudPx) { hudPx = Math.round(H * k); const el = document.getElementById('mini-map'); if (el && !miniDrag) miniPlace(el); }
    // nút ⤢ / + / − / % dời xuống dưới thanh sự kiện (trước đây thanh chỉ chừa chỗ cho ⤢, các nút phóng che chữ)
    const zc = canvas.parentElement && canvas.parentElement.querySelector('.zoom-col');
    if (zc) zc.style.top = (L.length ? hudPx + 8 : 6) + 'px';
    if (!L.length) return;
    const vw = VW(), x = 6, w = vw - 2 * x;
    let y = 4;
    ctx.save();
    for (let i = 0; i < L.length; i++) {
      const l = L[i], h = l.sub ? 34 : 22;
      ctx.fillStyle = 'rgba(12, 9, 16, 0.78)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h - 2, 6) : ctx.rect(x, y, w, h - 2); ctx.fill();
      ctx.fillStyle = l.col2 || 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 4, y + 15, w - 8, 3);
      ctx.fillStyle = l.col; ctx.fillRect(x + 4, y + 15, Math.max(0, (w - 8) * Math.max(0, Math.min(1, l.k))), 3);
      ctx.font = '700 10.5px "Be Vietnam Pro", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f1e6cf';
      ctx.fillText(l.text, x + w / 2, y + 8, w - 10);
      if (l.sub) { ctx.font = '600 9.5px system-ui, sans-serif'; ctx.fillStyle = '#f0cf7a'; ctx.fillText(l.sub, x + w / 2, y + 26, w - 10); }
      y += h;
    }
    ctx.restore();
    // đồng hồ đếm ngược: vẽ lại mỗi giây
    if (!hudTimer) hudTimer = setTimeout(() => { hudTimer = null; if (canvas && document.body.contains(canvas)) draw(); }, 1000);
  }
  // người (đang vẽ) đứng ở ô (x, y), kể cả người bị gom vào "+N\"
  const playersNear = (x, y) => drawnP.filter((d) => d.x === x && d.y === y).map((d) => d.o);
  function pin(id) { pinned = { id, until: performance.now() + 4500 }; draw(); }
  // tâm ô (x, y) trên màn hình (px CSS), theo khung nhìn vẽ gần nhất; null nếu chưa vẽ
  function screenOf(x, y) {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect(), k = r.width / VW();
    return { x: r.left + (x * TILE - lastCam[0] + TILE / 2) * k, y: r.top + (y * TILE - lastCam[1] + TILE / 2) * k };
  }

  let lastFoe = null; // { id, t }: con / người vừa đánh (trận xong rồi vẫn nhận ra người bị hạ biến mất)
  function setFight(f) {
    const changed = JSON.stringify(f) !== JSON.stringify(fight);
    fight = f;
    if (f) lastFoe = { id: f.id, t: performance.now() };
    if (changed) draw();
  }

  const monsterAt = (x, y) => mobs(getPlayer()).find((q) => q.x === x && q.y === y);
  const monsterById = (id) => mobs(getPlayer()).find((q) => q.id === id);
  const nodeAt = (x, y) => (world.nodes || []).find((n) => n.x === x && n.y === y);
  const npcAt = (m, x, y) => (m.npcs || []).find((n) => n.at[0] === x && n.at[1] === y);

  // Cổng vào vùng chưa mở (P.view.unlocked do server tính).
  function locked(P, portal) {
    const target = mapOf(portal.to);
    return (target.zone != null && !P.view.unlocked[target.zone]) || (!target.realm && target.minLevel != null && P.level < target.minLevel) ||
      // bản đồ bí mật (Động Bí Ẩn): cửa chỉ mở những đêm động mở (server kiểm lại)
      (target.secret === 'night' && !secretOpen(P));
  }

  const secretOpen = (P) => !!(P && P.view && P.view.secret && P.view.secret.open);

  // Ngày và đêm (server gửi `phase` kèm trạng thái bản đồ): [nhãn, độ tối]
  const PHASES = { dawn: ['🌅', 0.25], day: ['☀️', 0], dusk: ['🌇', 0.3], night: ['🌙', 0.62] };
  const outdoors = (P) => P.pos.map !== 'tower';
  // Cài đặt hiển thị (V1): 'auto' theo giờ, 'day' luôn sáng, 'night' luôn tối; chỉ đổi độ tối, không đổi luật
  const theme = () => pref('hl-theme', 'auto') || 'auto';
  const shade = () => ({ day: 'day', night: 'night' }[theme()] || world.phase);
  // ---------- Hiệu ứng kỹ năng trên mặt đất (DECISIONS "Hiệu ứng kỹ năng trên mặt đất") ----------
  // dấu theo tọa độ thế giới (px); Pháp Trường / Hỗn Chiến Thành: dấu để lâu (`GROUND_LONG`) cho mặt đất loang lổ dấu chiến
  const groundMarks = [];
  const GROUND_LONG = 5000;
  function groundMark(who, kind, el, o = {}) {
    if (!window.GroundFx || !spots) return;
    const p = who === 'me' ? spots.me : fight && spots.mpos[fight.id];
    if (!p) return;
    const P = getPlayer(), m = P && cur(P);
    const long = kind === 'mark' && m && (m.style === 'arena' || m.event === 'chaos_castle');
    const r = TILE * (kind === 'cast' ? 0.62 : kind === 'wave' ? 0.5 : 0.72);
    groundMarks.push(window.GroundFx.make(kind, el, p[0] + lastCam[0], p[1] + lastCam[1] + TILE * 0.88, r, long ? { ...o, life: GROUND_LONG } : o));
    if (groundMarks.length > 14) groundMarks.splice(0, groundMarks.length - 14);
    draw();
  }

  // ---------- Huyết Nguyệt (Pháp Trường) ----------
  let bloodOn = false, bmSt = null;
  const huntedIds = () => new Set(((bloodOn && bmSt && bmSt.hunted) || []).map((h) => h.uid));
  // Huyết Sát: cột sáng đỏ nhấp nháy dưới chân + chữ trên đầu (ai cũng thấy để đi săn)
  function huntedMark(t, x, y) {
    const k = 0.5 + 0.5 * Math.sin(t / 160);
    const g = ctx.createRadialGradient(x, y + TILE - 6, 2, x, y + TILE - 6, TILE * 0.9);
    g.addColorStop(0, `rgba(255, 40, 30, ${0.55 + 0.25 * k})`); g.addColorStop(1, 'rgba(255, 40, 30, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y + TILE - 6, TILE * 0.9, TILE * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255, 90, 70, ${0.6 + 0.4 * k})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + TILE - 6, 15 + k * 3, 6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.font = '800 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    ctx.strokeText('🩸 HUYẾT SÁT', x, y - 16); ctx.fillStyle = '#ff6a5a'; ctx.fillText('🩸 HUYẾT SÁT', x, y - 16); ctx.restore();
  }
  // Bàn thờ Huyết Ngọc sáng: ô đỏ rực, cột sáng, vòng tiến độ của người đang giữ
  function altarFx(t, cx, cy, fx) {
    const al = bloodOn && bmSt && bmSt.altar;
    if (!al || !al.tiles) return;
    const k = fx ? 0.5 + 0.5 * Math.sin(t / 220) : 0.7;
    let sx = 0, sy = 0;
    for (const [x, y] of al.tiles) {
      const px = x * TILE - cx, py = y * TILE - cy;
      sx += px; sy += py;
      ctx.fillStyle = `rgba(255, 50, 40, ${0.22 + 0.18 * k})`; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = `rgba(255, 140, 90, ${0.5 + 0.4 * k})`; ctx.lineWidth = 1.5; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    const mx = sx / al.tiles.length + TILE / 2, my = sy / al.tiles.length + TILE / 2;
    const g = ctx.createLinearGradient(mx, my - TILE * 4, mx, my);
    g.addColorStop(0, 'rgba(255, 60, 40, 0)'); g.addColorStop(1, `rgba(255, 60, 40, ${0.35 + 0.2 * k})`);
    ctx.fillStyle = g; ctx.fillRect(mx - TILE * 0.6, my - TILE * 4, TILE * 1.2, TILE * 4);
    if (al.holder) {
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(mx, my, TILE * 1.4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * al.hold) / al.need); ctx.stroke();
    }
    ctx.save(); ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    const label = al.holder ? `💎 ${al.holder} ${al.hold}/${al.need}s` : '🔥 Bàn thờ Huyết Ngọc';
    ctx.strokeText(label, mx, my - TILE * 1.7); ctx.fillStyle = '#ffd27a'; ctx.fillText(label, mx, my - TILE * 1.7); ctx.restore();
  }
  function bloodMoonFx(now, fx, lanterns, cx, cy, m) {
    const W = VW(), H = VH(), t = fx ? now : 0;
    // màn đỏ tối dần ra mép
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(120, 0, 10, 0.10)');
    g.addColorStop(1, 'rgba(60, 0, 8, 0.48)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // trăng máu góc trên phải (đứng yên với màn hình), quầng đập nhẹ
    const mx = W - 64, my = 58, pulse = 1 + 0.06 * Math.sin(t / 700);
    const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 70 * pulse);
    halo.addColorStop(0, 'rgba(255, 60, 40, 0.55)'); halo.addColorStop(1, 'rgba(255, 30, 20, 0)');
    ctx.fillStyle = halo; ctx.fillRect(mx - 80, my - 80, 160, 160);
    const disc = ctx.createRadialGradient(mx - 6, my - 6, 2, mx, my, 26);
    disc.addColorStop(0, '#ffb39a'); disc.addColorStop(0.55, '#e0402a'); disc.addColorStop(1, '#8a1410');
    ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(90, 10, 10, 0.35)';
    for (const [dx, dy, r] of [[-8, -5, 5], [7, 6, 4], [3, -10, 3]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill(); }
    // sương đỏ trôi ngang
    if (fx) for (let i = 0; i < 6; i++) {
      const y = ((i * 137) % 100) / 100 * H, x = ((t / (40 + i * 7) + i * 211) % (W + 400)) - 200;
      const fog = ctx.createRadialGradient(x, y, 10, x, y, 160);
      fog.addColorStop(0, 'rgba(170, 20, 30, 0.13)'); fog.addColorStop(1, 'rgba(170, 20, 30, 0)');
      ctx.fillStyle = fog; ctx.fillRect(x - 160, y - 160, 320, 320);
    }
    // đèn lồng rực đỏ
    for (const [lx0, ly0] of lanterns) {
      const x = lx0 + 23, y = ly0 + 17, f = fx ? 0.8 + 0.2 * Math.sin(t / 200 + lx0) : 1;
      const lg = ctx.createRadialGradient(x, y, 1, x, y, TILE * 2);
      lg.addColorStop(0, `rgba(255, 70, 40, ${0.5 * f})`); lg.addColorStop(1, 'rgba(255, 70, 40, 0)');
      ctx.fillStyle = lg; ctx.fillRect(x - TILE * 2, y - TILE * 2, TILE * 4, TILE * 4);
    }
  }

  // B6: độ tối chuyển dần theo giờ Việt Nam (mốc như HacLong.World.Clock: bình minh 5–7, ngày 7–18, hoàng hôn 18–20, đêm
  // 20–5). Đồng hồ máy lệch (buổi tính ra khác buổi server gửi) thì dùng mức cố định của buổi server. Trả [độ tối, ánh
  // cam hồng 0..1] — ánh mạnh nhất giữa bình minh / hoàng hôn.
  function sky() {
    const ph = shade();
    const fixed = [PHASES[ph] ? PHASES[ph][1] : 0, ph === 'dawn' || ph === 'dusk' ? 0.6 : 0];
    if (theme() !== 'auto') return fixed;
    const d = new Date(), h = (d.getUTCHours() + 7 + d.getUTCMinutes() / 60) % 24;
    const calc = h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 18 ? 'day' : h >= 18 && h < 20 ? 'dusk' : 'night';
    if (calc !== ph) return fixed;
    const N = PHASES.night[1];
    if (ph === 'dawn') { const k = (h - 5) / 2; return [N * (1 - k), Math.sin(k * Math.PI)]; }
    if (ph === 'dusk') { const k = (h - 18) / 2; return [N * k, Math.sin(k * Math.PI)]; }
    return fixed;
  }

  // ---------- Bản đồ động (Phase 5, B-32) ----------
  // Chỉ là hình: nước gợn, cây lay, quái nhún nhẹ, thời tiết theo vùng, đom đóm / đèn lồng ban đêm, khói bếp ở Làng,
  // đài phun nước lấp lánh. Hạt tính thẳng từ thời gian (không giữ trạng thái) nên rất nhẹ; vẽ lại ~30 khung/giây
  // (requestAnimationFrame, bỏ bớt khung cho đều nhịp) khi đang xem bản đồ. Tắt ở Menu → Cài đặt (`hl-fx`); máy đặt
  // "giảm chuyển động" thì mặc định tắt.
  const fxOn = () => {
    const v = pref('hl-fx', '');
    return v ? v === '1' : !prefersReduced();
  };
  // tên quái trên đầu (bản đồ, tháp, sự kiện, trùm thế giới): tắt ở Menu → Cài đặt (`hl-mobname`), mặc định bật
  const mobNames = () => pref('hl-mobname', '1') !== '0';
  const FX_MS = 33;
  let fxRaf = null, fxLast = 0;
  function fxTick() {
    if (fxRaf || !fxOn() || !canvas || document.hidden) return;
    const loop = (t) => {
      fxRaf = null;
      if (!canvas || !canvas.isConnected || document.hidden || !fxOn()) return;
      // khung tới sớm (màn 60 / 120 Hz): chờ khung sau, giữ nhịp đều ~30 khung/giây
      if (t - fxLast < FX_MS - 4) { fxRaf = requestAnimationFrame(loop); return; }
      fxLast = t;
      draw();
    };
    fxRaf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  // số giả ngẫu nhiên cố định theo chỉ số (hạt thời tiết, đom đóm)
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  // hạt gắn với bản đồ (không với màn hình): trừ vị trí camera rồi quấn vòng trong khung nhìn, nên khi nhân vật đi,
  // hạt đứng yên trong thế giới (tuyết, lá, mưa không "đi theo" nhân vật)
  const wrap = (v, m) => ((v % m) + m) % m;
  // thời tiết theo nền bản đồ
  // B5: thời tiết chung cả server (server gửi `world.weather` theo giờ); bản đồ tháp / sự kiện: theo nền tầng như trước
  const WEATHER_ICON = { clear: '☀️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️', blizzard: '🌨️', leaves: '🍂', dust: '💨', embers: '🔥' };
  const WEATHER_NAME = { clear: 'Trời quang', rain: 'Mưa', storm: 'Giông bão', fog: 'Sương mù', snow: 'Tuyết rơi', blizzard: 'Bão tuyết', leaves: 'Lá bay', dust: 'Gió cát', embers: 'Tàn lửa' };
  function weatherNow(m, id) {
    if (world.map === id && world.weather && !m.tower) return world.weather === 'clear' ? null : world.weather;
    return weatherOf(m, id);
  }
  // biểu tượng thời tiết trên thanh tên bản đồ (cập nhật khi sự kiện "map" tới, `setWorld`)
  function wxIcon(P) {
    const wk = P && world.map === P.pos.map && outdoors(P) ? world.weather : null;
    return wk && WEATHER_ICON[wk] ? `<span title="${WEATHER_NAME[wk]}">${WEATHER_ICON[wk]}</span> ` : '';
  }
  function weatherOf(m, id) {
    if (id === 'village') return 'smoke';
    const f = m.floor || '';
    if (f.includes('swamp')) return 'rain';
    if (f.includes('lair')) return 'embers';
    if (f.includes('mountain')) return 'snow';
    if (f.includes('graveyard')) return 'fog';
    if (f.includes('camp')) return 'dust';
    if (f.includes('forest')) return 'leaves';
    return null;
  }
  // ống khói: góc trên phải mỗi khối nhà gạch (ô "#") ở Làng
  const chimneyCache = new Map();
  function chimneys(m, id) {
    if (!chimneyCache.has(id)) {
      const out = [];
      m.tiles.forEach((row, y) => [...row].forEach((c, x) => {
        if (c === '#' && tileAt(m, x, y - 1) !== '#' && tileAt(m, x + 1, y) !== '#') out.push([x, y]);
      }));
      chimneyCache.set(id, out);
    }
    return chimneyCache.get(id);
  }

  let thunderAt = 0;
  function weather(kind, t, cx, cy, m, id) {
    const vw = VW(), vh = VH();
    // khung bản đồ đang ẩn (trong trận): rộng / cao 0 thì wrap chia cho 0 ra NaN
    if (!(vw > 0 && vh > 0)) return;
    if (kind === 'storm') {
      // mưa to xiên + chớp: mỗi ~9 giây một lần lóe (hai nhịp), sấm theo sau
      ctx.strokeStyle = 'rgba(170, 200, 230, 0.55)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 130; i++) {
        const x = wrap(rnd(i, 1) * vw + t * 0.3 - cx, vw + 60) - 30, y = wrap(rnd(i, 2) * vh + t * 0.8 - cy, vh);
        ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 13);
      }
      ctx.stroke();
      const cyc = t % 9000;
      if (cyc < 90 || (cyc > 180 && cyc < 260)) {
        ctx.fillStyle = `rgba(230, 235, 255, ${cyc < 90 ? 0.45 : 0.25})`; ctx.fillRect(0, 0, vw, vh);
        if (t - thunderAt > 5000) { thunderAt = t; setTimeout(() => window.Sound && window.Sound.play('thunder'), 500); }
      }
      return;
    }
    if (kind === 'blizzard') {
      for (let i = 0; i < 120; i++) {
        const x = wrap(rnd(i, 1) * vw + t * (0.12 + rnd(i, 4) * 0.08) - cx, vw), y = wrap(rnd(i, 2) * vh + t * (0.05 + rnd(i, 3) * 0.05) - cy, vh);
        ctx.fillStyle = `rgba(245, 248, 255, ${0.5 + 0.4 * rnd(i, 5)})`;
        ctx.fillRect(x, y, 2 + rnd(i, 6) * 2, 2);
      }
      ctx.fillStyle = 'rgba(225, 235, 250, 0.12)'; ctx.fillRect(0, 0, vw, vh);
      return;
    }
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(170, 200, 230, 0.5)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = wrap(rnd(i, 1) * vw + t * 0.12 - cx, vw + 40) - 20, y = wrap(rnd(i, 2) * vh + t * 0.55 - cy, vh);
        ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 9);
      }
      ctx.stroke();
    } else if (kind === 'snow') {
      ctx.fillStyle = 'rgba(245, 248, 255, 0.8)';
      for (let i = 0; i < 55; i++) {
        const x = wrap(rnd(i, 1) * vw + Math.sin(t / 900 + i) * 12 - cx, vw), y = wrap(rnd(i, 2) * vh + t * (0.025 + rnd(i, 3) * 0.03) - cy, vh);
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (kind === 'embers') {
      for (let i = 0; i < 40; i++) {
        const x = wrap(rnd(i, 1) * vw + Math.sin(t / 700 + i) * 10 - cx, vw), y = wrap(rnd(i, 2) * vh - t * (0.02 + rnd(i, 3) * 0.03) - cy, vh);
        const a = 0.4 + 0.5 * Math.abs(Math.sin(t / 300 + i));
        ctx.fillStyle = `rgba(255, ${120 + Math.round(rnd(i, 4) * 80)}, 40, ${a})`;
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (kind === 'leaves') {
      for (let i = 0; i < 12; i++) {
        const x = wrap(rnd(i, 1) * vw + t * 0.03 + Math.sin(t / 800 + i) * 18 - cx, vw), y = wrap(rnd(i, 2) * vh + t * 0.022 - cy, vh);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t / 500 + i) * 0.9);
        ctx.fillStyle = rnd(i, 3) > 0.5 ? 'rgba(196, 140, 52, 0.75)' : 'rgba(120, 160, 60, 0.7)';
        ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'dust') {
      // Trại (đất khô): bụi cát bay ngang theo gió (FX_PLAN đợt 5)
      for (let i = 0; i < 26; i++) {
        const x = wrap(rnd(i, 1) * vw + t * (0.08 + rnd(i, 3) * 0.06) - cx, vw + 30) - 15, y = wrap(rnd(i, 2) * vh + Math.sin(t / 600 + i) * 6 - cy, vh);
        ctx.fillStyle = `rgba(214, 186, 132, ${0.25 + 0.3 * rnd(i, 4)})`;
        ctx.fillRect(x, y, 6 + rnd(i, 5) * 8, 1.5);
      }
    } else if (kind === 'fog') {
      for (let i = 0; i < 6; i++) {
        const x = wrap(rnd(i, 1) * (vw + 240) + t * 0.012 * (1 + rnd(i, 3)) - cx, vw + 240) - 120, y = wrap(rnd(i, 2) * vh - cy, vh);
        const g = ctx.createRadialGradient(x, y, 4, x, y, 110);
        g.addColorStop(0, 'rgba(200, 205, 220, 0.16)'); g.addColorStop(1, 'rgba(200, 205, 220, 0)');
        ctx.fillStyle = g; ctx.fillRect(x - 110, y - 110, 220, 220);
      }
    } else if (kind === 'smoke') {
      chimneys(m, id).forEach(([gx, gy], j) => {
        const bx = gx * TILE - cx + TILE - 8, by = gy * TILE - cy + 2;
        for (let i = 0; i < 6; i++) {
          const k = ((t / 2600 + i / 6 + j * 0.37) % 1);
          const r = 3 + k * 8;
          ctx.fillStyle = `rgba(210, 205, 200, ${0.4 * (1 - k)})`;
          ctx.beginPath(); ctx.arc(bx + Math.sin(t / 700 + i + j) * 4 + k * 10, by - k * 34, r, 0, Math.PI * 2); ctx.fill();
        }
      });
    }
  }

  // sau lớp bóng tối: đom đóm ngoài trời và đèn lồng quanh người dân ở Làng
  function nightGlow(t, m, cx, cy, dark) {
    const vw = VW(), vh = VH();
    if (!(vw > 0 && vh > 0)) return;
    for (const n of m.npcs || []) {
      const x = n.at[0] * TILE - cx + TILE / 2, y = n.at[1] * TILE - cy + TILE / 2;
      if (x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue;
      const f = 0.85 + 0.15 * Math.sin(t / 180 + n.at[0]);
      const g = ctx.createRadialGradient(x, y, 2, x, y, TILE * 1.6);
      g.addColorStop(0, `rgba(255, 196, 110, ${0.35 * dark * f})`); g.addColorStop(1, 'rgba(255, 196, 110, 0)');
      ctx.fillStyle = g; ctx.fillRect(x - TILE * 1.6, y - TILE * 1.6, TILE * 3.2, TILE * 3.2);
    }
    const ff = /forest|swamp/.test(m.floor || '') ? 30 : 16;
    for (let i = 0; i < ff; i++) {
      const x = wrap(rnd(i, 1) * vw + Math.sin(t / 1300 + i * 2) * 30 - cx, vw), y = wrap(rnd(i, 2) * vh + Math.cos(t / 1700 + i) * 22 - cy, vh);
      const a = Math.max(0, Math.sin(t / 420 + i * 1.7)) * dark;
      if (a < 0.05) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 6);
      g.addColorStop(0, `rgba(220, 255, 140, ${a})`); g.addColorStop(1, 'rgba(220, 255, 140, 0)');
      ctx.fillStyle = g; ctx.fillRect(x - 6, y - 6, 12, 12);
    }
  }

  // B6: đêm — cực quang trên núi, đuốc lập lòe ở hang / nghĩa địa (cột, đá cạnh lối đi), ánh trăng lấp lánh trên nước
  function nightFx(t, m, cx, cy, dark, x0, y0, x1, y1) {
    const vw = VW(), vh = VH(), f = m.floor || '';
    if (f.includes('mountain')) {
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        const base = 26 + b * 18, amp = 10 + b * 4;
        for (let x = 0; x <= vw; x += 12) {
          const y = base + Math.sin(x / 70 + t / (2600 + b * 500) + b) * amp + Math.sin(x / 23 + t / 900) * 3;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.lineTo(vw, 0); ctx.lineTo(0, 0); ctx.closePath();
        const a = (0.1 + 0.05 * Math.sin(t / 1700 + b)) * dark;
        ctx.fillStyle = b === 1 ? `rgba(170, 110, 255, ${a})` : `rgba(90, 255, 170, ${a})`;
        ctx.fill();
      }
    }
    const torches = /lair|graveyard/.test(f);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = (m.tiles[y] || '')[x];
        const px = x * TILE - cx, py = y * TILE - cy;
        if (torches && (c === 'I' || c === 'R' || c === 'S') && rnd(x * 3 + 1, y * 5 + 2) < 0.12 && WALK.has((m.tiles[y + 1] || '')[x])) {
          const fl = 0.75 + 0.25 * Math.sin(t / 90 + x * 3) * Math.sin(t / 37 + y);
          const g = ctx.createRadialGradient(px + TILE / 2, py + 8, 1, px + TILE / 2, py + 8, TILE * 2);
          g.addColorStop(0, `rgba(255, 150, 60, ${0.55 * dark * fl})`); g.addColorStop(1, 'rgba(255, 150, 60, 0)');
          ctx.fillStyle = g; ctx.fillRect(px - TILE * 1.5, py - TILE * 1.5, TILE * 4, TILE * 4);
          ctx.fillStyle = `rgba(255, ${200 + Math.round(40 * fl)}, 120, ${0.9 * fl})`;
          ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + 6 - fl * 2, 2.5, 4 + fl * 2, 0, 0, Math.PI * 2); ctx.fill();
        }
        if ((c === '~' || c === '=') && rnd(x + 11, y + 7) < 0.5) {
          const k = Math.max(0, Math.sin(t / 700 + x * 1.7 + y * 2.3));
          if (k > 0.6) {
            ctx.fillStyle = `rgba(230, 235, 255, ${(k - 0.6) * 1.6 * dark})`;
            ctx.fillRect(px + 6 + rnd(x, y) * 18, py + 6 + rnd(y, x) * 18, 3, 1.2);
          }
        }
      }
    }
  }

  // Hỗn Chiến Thành (B-19): chờ hỗn chiến / còn bao nhiêu người, quái (P.view.cc)
  function ccTop(P) {
    const c = P.view && P.view.cc;
    if (!c || c.phase === 'idle') return 'Hỗn Chiến Thành đã kết thúc';
    const at = (u) => new Date(u * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return c.phase === 'entry' ? `Chờ hỗn chiến lúc ${at(c.starts_at)} · ${c.players} người`
      : `Hỗn chiến · còn ${c.alive} người, ${c.monsters} quái · hết lúc ${at(c.ends_at)}`;
  }

  // Công Thành Chiến (B-22, DECISIONS "Công Thành Chiến tính điểm"): bang đang giữ Vương Miện, giờ hết / đánh thêm giờ,
  // bảng điểm 3 bang đầu (+ bang mình nếu ngoài top), Vương Miện mạnh theo CS cao nhất trong thành (P.view.cs)
  const escT = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  function csTop(P) {
    const c = P.view && P.view.cs;
    if (!c || c.phase !== 'fight') return 'Công Thành Chiến đã kết thúc';
    const at = new Date(c.ends_at * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return `👑 ${c.holder ? `[${escT(c.holder.tag)}] giữ Vương Miện` : 'Vương Miện chưa có chủ'} · ${c.overtime ? '<span class="cs-ot">⏳ đánh thêm giờ</span>' : `hết lúc ${at}`} · <span title="Vương Miện mạnh theo số lần chuyển sinh cao nhất của người đang ở trong thành">Vương Miện ✦ CS ${c.top_k}</span>`;
  }

  // bảng điểm Công Thành Chiến (dòng phụ thanh sự kiện): 3 bang đầu, bang mình (★) nếu ngoài top
  function csScore(P, c) {
    const mine = P.guild && P.guild.id, list = c.points || [];
    // gọn (thanh hẹp trên điện thoại): huy chương, ★ bang mình, ký hiệu bang, 👑 đang giữ, điểm
    const row = (g, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`}${g.id === mine ? '★' : ''}${g.tag}${c.holder && c.holder.id === g.id ? '👑' : ''} ${g.pts}`;
    const top = list.slice(0, 3).map(row), me = list.findIndex((g) => g.id === mine);
    if (me >= 3) top.push(row(list[me], me));
    return top.length ? top.join('  ') : `Mỗi 1% máu Vương Miện +${(c.points_rule || {}).crown_pct || 1} · kết liễu +${(c.points_rule || {}).crown_kill || 30} · hạ người +${(c.points_rule || {}).kill || 10}`;
  }

  // dòng phụ của bảng tên bản đồ (B4): cấp quái / phòng trùm / sự kiện
  function subtitle(P, m) {
    const z = m.zone != null ? ZONES[m.zone] : null;
    const side = m.side && ((window.GAME_DATA.LIBRARY || { maps: [] }).maps.find((x) => x.id === P.pos.map) || {});
    if (m.tower) return '';
    if (m.secret) return SECRET.min ? `Nơi bí ẩn · quái cấp ${SECRET.min}–${SECRET.max}` : 'Nơi bí ẩn';
    if (P.pos.map === 'village') return 'Nơi bình yên';
    if (P.pos.map.endsWith('_boss') && z) return `Phòng trùm · cấp ${z.boss.level}`;
    if (side && side.min && !(side.monsters || []).length) return `Không có quái · cần cấp ${side.min}`;
    if (side && side.min) return `Quái cấp ${side.min}–${side.max}`;
    if (z) return `Quái cấp ${z.levels}`;
    return '';
  }

  // B4: bảng tên bản đồ giữa màn (hiện 0,3 giây, giữ, mờ dần; tổng 2,6 giây) và màn mở dần từ tối khi vừa sang bản đồ
  function enterFx(t, P, m, px, py) {
    const k = t - enter.at;
    if (k < 0 || k > 2600) return;
    const vw = VW(), vh = VH();
    if (k < 520) {
      const a = 1 - k / 520;
      ctx.fillStyle = `rgba(6, 4, 10, ${0.92 * a})`;
      ctx.fillRect(0, 0, vw, vh);
      // xoáy sáng quanh nhân vật (như bước qua cổng)
      const x = px + TILE / 2, y = py + TILE / 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(k / 140);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = `rgba(190, 160, 255, ${0.7 * a})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, 10 + i * 9 + (k / 520) * 30, i * 2.1, i * 2.1 + 3.6); ctx.stroke();
      }
      ctx.restore();
    }
    const a = k < 300 ? k / 300 : k > 1900 ? Math.max(0, 1 - (k - 1900) / 700) : 1;
    const tr = (s) => (window.I18N ? window.I18N.tr(s) : s);
    const name = tr(m.name || ''), sub = tr(subtitle(P, m));
    const y = Math.round(vh * 0.26) - (1 - a) * 8;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 28px "Grenze Gotisch", "Palatino Linotype", Georgia, serif';
    const w = Math.min(vw - 24, Math.max(ctx.measureText(name).width + 70, 200));
    const g = ctx.createLinearGradient(vw / 2 - w / 2, 0, vw / 2 + w / 2, 0);
    g.addColorStop(0, 'rgba(10, 7, 14, 0)'); g.addColorStop(0.2, `rgba(10, 7, 14, ${0.72 * a})`);
    g.addColorStop(0.8, `rgba(10, 7, 14, ${0.72 * a})`); g.addColorStop(1, 'rgba(10, 7, 14, 0)');
    ctx.fillStyle = g; ctx.fillRect(vw / 2 - w / 2, y - 26, w, sub ? 62 : 48);
    ctx.fillStyle = `rgba(240, 207, 122, ${0.55 * a})`;
    ctx.fillRect(vw / 2 - w * 0.32, y - 25, w * 0.64, 1); ctx.fillRect(vw / 2 - w * 0.32, y + (sub ? 35 : 21), w * 0.64, 1);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'; ctx.shadowBlur = 6;
    ctx.fillStyle = `rgba(240, 207, 122, ${a})`;
    ctx.fillText(name, vw / 2, y);
    if (sub) {
      ctx.font = '600 12px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = `rgba(241, 230, 207, ${0.9 * a})`;
      ctx.fillText(sub, vw / 2, y + 23);
    }
    ctx.restore();
  }

  // "bấm người là đồ sát": đọc thẳng localStorage (không qua bộ đệm 0,5 giây) để bấm nút là đổi ngay
  function slayTapOn() { try { return localStorage.getItem('hl-slay-tap') === '1'; } catch (e) { return false; } }
  // bản đồ đồ sát được: không phải vùng an toàn, bản đồ riêng (tháp, phòng sự kiện, Võ Đường), Hồ Tỷ Thí, và server đang cho
  function slayTapShown(P, m) {
    const R = window.GAME_DATA.RULES || {}, sl = R.slay || {};
    if ((sl.safe || []).includes(P.pos.map) || m.tower || m.private || m.event === 'duel') return false;
    // luật theo giờ sự kiện (Biển Long Vương / Đồi Sáo Diều lúc báo, Pháp Trường, Hỗn Chiến, Công Thành) do server tính
    if (P.view && P.view.slayMap) return false;
    return (P.level || 0) >= (sl.minLevel || 0);
  }

  function top(P) {
    const m = cur(P);
    const z = m.zone != null ? ZONES[m.zone] : null;
    // bản đồ phụ (Phase 15a): cấp quái lấy từ Thư viện
    const side = m.side && ((window.GAME_DATA.LIBRARY || { maps: [] }).maps.find((x) => x.id === P.pos.map) || {});
    const ph = (PHASES[world.phase] && outdoors(P) ? `<span class="phase">${PHASES[world.phase][0]}</span> ` : '') +
      `<span class="phase" id="map-wx">${wxIcon(P)}</span>` + elementTag(P, m);
    // quái thường mạnh theo chuyển sinh của mình (DECISIONS "Quái co giãn theo chuyển sinh người đánh")
    const csTag = (P.rebirths || 0) > 0 ? ` · <b style="color:var(--gold)" title="Quái thường ở đây mạnh theo số lần chuyển sinh của bạn (thưởng, đồ rơi cũng nhiều hơn)">✦ CS ${P.rebirths}</b>` : '';
    const ladderTag = '';
    return `<div class="map-top">
        <b>${ph}${m.name}</b>${P.view && P.view.event && P.view.event.active && outdoors(P) ? ` <span class="small" style="color:var(--gold)">${P.view.event.icon} ${P.view.event.name}</span>` : ''}
        <span class="small muted">${m.event === 'chaos_castle' ? ccTop(P) : m.event === 'castle_siege' ? csTop(P) : m.tower && m.tower.kal ? (m.tower.kal.done ? 'Đi một bước để về Làng' : `Đã hạ ${m.tower.kal.killed}/${m.tower.kal.guards} quái${roomMine(m.tower.kal)} · hết lúc ${new Date(m.tower.kal.ends_at * 1000).toLocaleTimeString('vi-VN')}${roomTag(m.tower)}`) : m.tower && m.tower.bc ? (m.tower.bc.done ? 'Đi một bước để về Làng' : `Quân canh đã hạ ${m.tower.bc.killed}/${m.tower.bc.guards}${roomMine(m.tower.bc)} · hết lúc ${new Date(m.tower.bc.ends_at * 1000).toLocaleTimeString('vi-VN')}${roomTag(m.tower)}`) : m.tower && m.tower.ds ? `${m.tower.ds.score} điểm · hết lúc ${new Date(m.tower.ds.ends_at * 1000).toLocaleTimeString('vi-VN')} · ${m.tower.monsters.length ? `còn ${m.tower.monsters.length} quái` : 'cầu thang đã mở'}${roomTag(m.tower)}` : m.tower ? (m.tower.monsters.length ? `Còn ${m.tower.monsters.length} quái · kỷ lục tầng ${P.tower_best || 0}` : 'Cầu thang đã mở!') : m.secret ? `Nơi bí ẩn${SECRET.min ? ` · quái cấp ${SECRET.min}–${SECRET.max}` : ''} · cần cấp ${m.minLevel || 38}` : m.pole && m.pole !== 'center' ? '✦ Tứ Cực · bấm Đài Canh để khiêu chiến' : side ? (side.monsters && !side.monsters.length ? `Không có quái · cần cấp ${side.min}` : m.free ? `Vùng tự do · quái theo cấp bạn${csTag}` : m.realm ? `Vùng chuyển sinh ${m.realm}${ladderTag}` : `Quái cấp ${side.min}–${side.max}${csTag}`) : z ? (P.pos.map.endsWith('_boss') ? `Phòng trùm · cấp ${z.boss.level}` : `Quái cấp ${z.levels}${csTag}`) : P.pos.map === 'altar' ? 'Nơi trùm thế giới xuất hiện' : 'Bước vào người dân để nói chuyện'}</span>
      </div>`;
  }

  function html(P, overlay) {
    const m = cur(P);
    return `
      ${top(P)}
      <div class="map-wrap"><canvas id="map-canvas" aria-label="Bản đồ ${m.name}"></canvas>${miniOn() && !m.tower ? '<canvas class="mini-map" id="mini-map" role="button" tabindex="0" data-act="world-map" title="Bấm: bản đồ thế giới · giữ và kéo: dời chỗ · kéo góc dưới phải: đổi cỡ" aria-label="Bản đồ thu nhỏ, bấm để mở bản đồ thế giới, giữ và kéo để dời chỗ, kéo góc dưới phải để đổi cỡ"></canvas>' : ''}<div class="zoom-col"><button class="zoom-btn ${zoomOn() ? 'on' : ''}" data-act="map-zoom" aria-pressed="${zoomOn()}" title="Vừa màn hình" aria-label="Vừa màn hình">⤢</button><button class="zoom-btn" data-act="map-zoom-step" data-z="in" title="Phóng to (Ctrl + lăn chuột / chụm hai ngón)" aria-label="Phóng to bản đồ">+</button><button class="zoom-btn" data-act="map-zoom-step" data-z="out" title="Thu nhỏ (Ctrl + lăn chuột / chụm hai ngón)" aria-label="Thu nhỏ bản đồ">−</button><button class="zoom-btn zoom-pct" data-act="map-zoom-step" data-z="1" title="Về 100%" aria-label="Về cỡ gốc">${zoomOn() ? '⤢' : Math.round(userZ * 100) + '%'}</button></div>${overlay || ''}</div>
      <p class="small muted map-hint">Chạm vào ô để đi tới, bước vào quái để đánh.</p>`;
  }

  function mount(player) {
    getPlayer = player;
    canvas = document.getElementById('map-canvas');
    if (!canvas) { mounted = null; return; }
    ctx = canvas.getContext('2d');
    if (mounted !== getPlayer().pos.map) anim.clear();
    mounted = getPlayer().pos.map;
    resize();
  }

  // V7: "Vừa màn hình" — thu cả bản đồ cho vừa khung (không phóng to quá 1); lưu ở trình duyệt
  let zoom = 1;
  const zoomOn = () => pref('hl-zoom', '0') === '1';
  // thu / phóng tay (DECISIONS "Bản đồ thu phóng"): nút + / − / 100%, Ctrl + lăn chuột, chụm hai ngón; nhớ theo máy
  // (localStorage `hl-map-zoom`); camera vẫn theo nhân vật nên tâm phóng là nhân vật. Bật "Vừa màn hình" thì mức tay tạm bỏ qua.
  const MZ = { min: 0.5, max: 2, step: 1.25 };
  const mzClamp = (z) => Math.min(MZ.max, Math.max(MZ.min, Math.round(z * 100) / 100));
  let userZ = (() => { try { return mzClamp(parseFloat(localStorage.getItem('hl-map-zoom')) || 1); } catch (e) { return 1; } })();
  let setPrefFn = null;
  function setUserZoom(z) {
    userZ = mzClamp(z);
    try { localStorage.setItem('hl-map-zoom', String(userZ)); } catch (e) { /* chỉ lần này */ }
    if (zoomOn()) {
      // tắt "Vừa màn hình" qua setPref của ui.js (đồng bộ cài đặt tài khoản); chưa gắn thì ghi thẳng
      if (setPrefFn) setPrefFn('hl-zoom', '0'); else { try { localStorage.setItem('hl-zoom', '0'); } catch (e) { /* */ } }
      prefCache.delete('hl-zoom');
      const f = document.querySelector('.zoom-btn[data-act="map-zoom"]');
      if (f) { f.classList.remove('on'); f.setAttribute('aria-pressed', 'false'); }
    }
    const pct = document.querySelector('.zoom-pct');
    if (pct) pct.textContent = Math.round(userZ * 100) + '%';
    draw();
  }
  function zoomStep(k) { setUserZoom(k === 'in' ? userZ * MZ.step : k === 'out' ? userZ / MZ.step : 1); }
  const zoomLevel = () => userZ;
  const VW = () => canvas.clientWidth / zoom, VH = () => canvas.clientHeight / zoom;

  function resize() {
    if (!canvas) return;
    const w = canvas.parentElement.clientWidth;
    // màn bản đồ vừa khít (U5): cao theo khung còn lại giữa HUD và dock
    const fit = canvas.closest('.fit');
    const h = fit ? Math.max(160, canvas.parentElement.clientHeight) : Math.min(Math.round(window.innerHeight * 0.52), 13 * TILE);
    const dpr = DPR();
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw();
  }

  // Góc trên trái của khung nhìn (pixel), đi theo nhân vật (x, y tính theo ô, có thể lẻ),
  // không lố ra ngoài bản đồ.
  function camera(m, x, y) {
    const vw = VW(), vh = VH();
    const mw = m.tiles[0].length * TILE, mh = m.tiles.length * TILE;
    const axis = (view, size, t) => (size <= view ? (size - view) / 2 : Math.max(0, Math.min(size - view, t * TILE + TILE / 2 - view / 2)));
    return [Math.round(axis(vw, mw, x)), Math.round(axis(vh, mh, y))];
  }

  // quốc kỳ cạnh tên người chơi (DECISIONS "Quốc kỳ cạnh tên"): hình SVG nạp một lần mỗi nước
  const flagImgs = {};
  function flagImage(code) {
    if (!code) return null;
    let im = flagImgs[code];
    if (!im) { im = flagImgs[code] = new Image(); im.onload = () => draw(); im.src = `/assets/flags/${code}.svg`; }
    return im.complete && im.naturalWidth ? im : null;
  }
  const flagOf = (name) => (window.HLFlags ? window.HLFlags.of(name) : null);
  const bountyShort = (n) => (n >= 1e6 ? `${String(Math.round(n / 1e5) / 10).replace('.', ',')}tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  function label(text, cx, y, color, kind, flag) {
    if (window.I18N) text = window.I18N.tr(text);
    // 't': danh hiệu tượng Đài Vinh Danh, chữ nhỏ hơn (bệ đặt sát nhau)
    ctx.font = `600 ${kind === 't' ? 9 : 10}px "Be Vietnam Pro", system-ui, sans-serif`;
    const fi = flagImage(flag), fw = fi ? 15 : 0;
    const w = ctx.measureText(text).width + 6 + fw;
    // Tết (mục player_fx): tên người chơi nền đỏ son, viền vàng
    const tet = kind === 'p' && window.TetFx && window.TetFx.feature('player_fx');
    ctx.fillStyle = tet ? 'rgba(150, 18, 24, 0.88)' : 'rgba(12, 9, 16, 0.78)';
    ctx.fillRect(Math.round(cx - w / 2), y, w, 13);
    if (tet) { ctx.strokeStyle = '#ffd35a'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(cx - w / 2) + 0.5, y + 0.5, w - 1, 12); }
    if (fi) {
      const fx0 = Math.round(cx - w / 2) + 3;
      ctx.drawImage(fi, fx0, y + 2, 12, 9);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(fx0 + 0.5, y + 2.5, 11, 8);
    }
    ctx.fillStyle = color || '#f1e6cf';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(text, cx + fw / 2, y + 1);
  }

  function levelColor(P, lv) {
    if (lv <= P.level - 3) return '#9a93a3';
    if (lv <= P.level) return '#7fd08a';
    if (lv <= P.level + 2) return '#e8c15a';
    return '#ef6a5a';
  }

  // Độ phân giải canvas tối đa 2× (điện thoại 3×: tô gấp ~2,25 lần số điểm ảnh mà hình pixel không đẹp hơn)
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);

  // Vẽ lại (DECISIONS "Bản đồ mượt khi đông người"): mọi nơi gọi `draw()` (ảnh bản đồ từ server tới 20 lần/giây, hoạt ảnh
  // đi, vòng hiệu ứng ~30 khung/giây, ảnh tải xong…) chỉ đánh dấu cần vẽ; vẽ thật một lần ở khung kế tiếp
  // (requestAnimationFrame), tối đa ~60 lần/giây kể cả màn 90–120 Hz. Trước đây mỗi nguồn tự vẽ: ~2,2 lần vẽ / khung.
  const DRAW_MIN_MS = 15;
  let drawReq = null, lastDraw = 0;
  const stats = { draws: 0, ms: 0 };
  function draw() {
    if (drawReq) return;
    drawReq = requestAnimationFrame(drawTick);
  }
  function drawTick(t) {
    drawReq = null;
    if (t - lastDraw < DRAW_MIN_MS) { drawReq = requestAnimationFrame(drawTick); return; }
    lastDraw = t;
    const t0 = performance.now();
    drawNow();
    stats.draws++;
    stats.ms += performance.now() - t0;
  }

  function drawNow() {
    const P = getPlayer();
    if (!canvas || !ctx || !P || !P.pos || mounted !== P.pos.map) return;
    const m = cur(P);
    const now = performance.now();
    const [mx, my] = smooth('me', P.pos.x, P.pos.y, DUR.me, now);
    zoom = zoomOn() ? Math.min(1, canvas.clientWidth / (m.tiles[0].length * TILE), canvas.clientHeight / (m.tiles.length * TILE)) : userZ;
    zoom *= kiteZoom(now, my);
    const dpr = DPR();
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    const [cx, cy] = camera(m, mx, my - kiteLift(now, my));
    lastCam = [cx, cy];
    ctx.fillStyle = '#0c0910';
    ctx.fillRect(0, 0, VW(), VH());
    const x0 = Math.max(0, Math.floor(cx / TILE)), y0 = Math.max(0, Math.floor(cy / TILE));
    const x1 = Math.min(m.tiles[0].length - 1, Math.ceil((cx + VW()) / TILE));
    const y1 = Math.min(m.tiles.length - 1, Math.ceil((cy + VH()) / TILE));
    const floor = image(m.floor);
    const labels = [], talk = [];
    const fx = fxOn(), fountains = [], lanterns = [], tufts = [], incense = [];
    const grassy = /forest|swamp|grass/.test(m.floor || '') && outdoors(P) && m.style !== 'pole';
    // Tứ Cực: trời, đất, đường, bệ đài vẽ riêng (ô đất / trời không lót nền)
    if (m.style === 'pole') poleBack(m, cx, cy, fx ? now : 0);
    if (m.style === 'village') ctx.drawImage(villageLayer(m), -cx, -cy);
    // vùng tự do + các bản đồ có bảng màu trong WILD_THEME (trừ Làng / Tứ Cực / Biển Long Vương đã vẽ riêng)
    const wildOn = m.style === 'wild' || (!!WILD_THEME[P.pos.map] && !WILD_OWN[m.style]);
    if (wildOn) ctx.drawImage(wildLayer(m, P.pos.map), -cx, -cy);
    const wkeep = wildOn && WILD_THEME[P.pos.map] && WILD_THEME[P.pos.map].keep;
    const skip = m.style === 'village' ? VILLAGE_SKIP : wildOn ? WILD_SKIP : null;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = Math.round(x * TILE - cx), py = Math.round(y * TILE - cy);
        const kind = WORLD.legend[m.tiles[y][x]];
        if (m.style === 'pole' && POLE_SKIP[kind]) { if (!GROUND[kind] && kind !== 'sky' && kind !== 'floor') poleObj(kind, px, py, x, y, m.pole, fx ? now : 0); continue; }
        // ô trời (Đồi Sáo Diều): lót nền cỏ (mặt đồi cong lấn vào), trời vẽ sau ở `clouds` theo đường chân trời cong
        if (kind === 'sky') { if (floor.complete) ctx.drawImage(floor, px, py, TILE, TILE); continue; }
        // Làng / vùng tự do: nền, đường, hồ, nhà / tường đã vẽ ở `villageLayer` / `wildLayer`; ô nước vẫn gợn sóng
        if (skip && skip[kind] && !(wkeep && wkeep[kind])) {
          // thuyền thúng nhấp nhô (vẽ như Biển Long Vương)
          if (kind === 'boat') { const t = fx ? now : 0; basketBoat(px + TILE / 2, py + TILE / 2 + (t ? Math.sin(t / 700 + x) * 1.5 : 0), t ? Math.sin(t / 900 + x) * 0.08 : 0); continue; }
          if (fx && (kind === 'water' || kind === 'lotus' || kind === 'deep_water') && !(wildOn && /lava|void/.test((WILD_THEME[P.pos.map] || {}).pool))) {
            const ph = (now / 1600 + x * 0.37 + y * 0.61) % 1;
            ctx.fillStyle = `rgba(220, 240, 255, ${0.14 * Math.sin(ph * Math.PI)})`;
            ctx.fillRect(px + 4 + ph * (TILE - 14), py + 18 + ((x + y) % 3) * 2, 8, 1.5);
          }
          if (fx && grassy && (kind === 'grass' || kind === 'floor') && rnd(x * 7 + y * 13, 9) < 0.34) tufts.push([px, py, x, y]);
          continue;
        }
        if (floor.complete && !skip) ctx.drawImage(floor, px, py, TILE, TILE);
        // Biển Long Vương (DECISIONS "Biển Long Vương"): cát, dừa, nước biển vẽ bằng code; sóng dạt bờ vẽ sau (`seaShore`)
        // Biển Long Vương (DECISIONS "Biển Long Vương"): cát, nước, sóng vẽ liền một mảng theo đường cong (`seaWorld`), không
        // theo ô; cầu tàu, thuyền, dừa vẽ sau cùng đè lên
        if (m.style === 'sea' && SEA_KINDS[kind]) continue;
        if (kind !== 'floor') {
          const im = image('tiles/' + kind);
          const sway = fx && (kind === 'tree' || kind === 'tree_autumn') ? Math.sin(now / 900 + x * 0.8 + y * 0.5) * 0.045 : 0;
          if ((m.style === 'bamboo' || m.style === 'arena') && (kind === 'tree' || kind === 'tree_autumn')) {
            bamboo(px, py, x, y, fx ? now : 0);
          } else if (im.complete && sway) {
            // cây lay theo gió: nghiêng quanh gốc
            ctx.save(); ctx.translate(px + TILE / 2, py + TILE); ctx.transform(1, 0, sway, 1, 0, 0);
            ctx.drawImage(im, -TILE / 2, -TILE, TILE, TILE); ctx.restore();
          } else if (im.complete) ctx.drawImage(im, px, py, TILE, TILE);
          if (fx && kind === 'water') {
            // nước gợn: hai vệt sáng trôi ngang
            for (let k = 0; k < 2; k++) {
              const ph = (now / 1400 + x * 0.37 + y * 0.61 + k * 0.5) % 1;
              ctx.fillStyle = `rgba(220, 240, 255, ${0.16 * Math.sin(ph * Math.PI)})`;
              ctx.fillRect(px + 4 + ph * (TILE - 14), py + 8 + k * 12 + ((x + y + k) % 3) * 2, 8, 1.5);
            }
          }
          if (m.style === 'paddy' && kind === 'water') paddy(px, py, x, y, fx ? now : 0);
          if (fx && (m.style === 'temple' || m.style === 'arena') && kind === 'dragon_statue') incense.push([px, py]);
          if (fx && kind === 'fountain') fountains.push([px, py]);
          if (kind === 'lantern') lanterns.push([px, py]);
        }
        // B7: bụi cỏ lay theo gió (ô cỏ / nền cỏ, ~1/3 số ô, chọn cố định theo vị trí)
        if (fx && grassy && (kind === 'grass' || kind === 'floor') && rnd(x * 7 + y * 13, 9) < 0.34) tufts.push([px, py, x, y]);
        if (GROUND[kind]) continue;
        if (kind === 'stairs_up' && m.tower && (m.tower.bc || m.tower.kal)) { /* Lâu Đài: cầu thang lên chỉ là cảnh */ } else if (kind === 'stairs_up') labels.push([m.tower && m.tower.monsters.length ? (m.tower.ds ? '🔒 Đợt sau' : '🔒 Lên tầng') : (m.tower && m.tower.ds ? 'Đợt sau' : 'Lên tầng'), px + TILE / 2, py + TILE - 13, '#f0cf7a']);
        if (kind === 'stairs_down') labels.push(['Về Làng', px + TILE / 2, py + TILE - 13, '#b9d7ff']);
        const portal = PORTAL.has(m.tiles[y][x]) && portalAt(m, x, y);
        // Động Bí Ẩn (D8): cửa đóng thì trông như vách đá, không nhãn; mở thì khe đá phát sáng tím
        if (portal && (mapOf(portal.to) || {}).secret) {
          if (!secretOpen(P)) {
            const st = image('tiles/stone');
            if (st.complete) ctx.drawImage(st, px, py, TILE, TILE);
          } else {
            crackFx(px, py, fx ? now : 0);
            labels.push(['Khe Đá Phát Sáng', px + TILE / 2, py + TILE - 13, '#d6a8ff']);
          }
          continue;
        }
        if (portal) {
          const shut = locked(P, portal);
          if (shut) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(px, py, TILE, TILE); } else if (fx) portalSwirl(px + TILE / 2, py + TILE / 2, now);
          // nhãn nằm trong ô cổng để không đè lên người đứng cạnh
          labels.push([(shut ? '🔒 ' : '') + mapOf(portal.to).name, px + TILE / 2, py + TILE - 13, shut ? '#9a93a3' : '#f0cf7a']);
        }
      }
    }

    if (m.style !== 'pole') groundFx(m, x0, y0, x1, y1, cx, cy, now, fx);
    else poleAltar(m, cx, cy, fx ? now : 0);
    // hiệu ứng kỹ năng trên mặt đất (fx.js GroundFx): sau ô đất, trước nhân vật / quái
    if (groundMarks.length && window.GroundFx) window.GroundFx.paint(ctx, groundMarks, now, cx, cy);
    if (m.style === 'arena') altarFx(now, cx, cy, fx);
    if (m.kite) clouds(now, m, cx, cy, fx, x0, y0, x1, y1);
    if (tufts.length) grassFx(now, tufts);
    for (const [ix, iy] of incense) {
      for (let i = 0; i < 4; i++) {
        const k = ((now / 2600) + i / 4) % 1;
        ctx.fillStyle = `rgba(220, 215, 230, ${0.35 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(ix + TILE / 2 + Math.sin(now / 600 + i * 2) * 4 * k, iy + 4 - k * 26, 1.5 + k * 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (fx) printFx(now, cx, cy);

    // sự kiện "map" có thể đến trước/sau lúc đổi bản đồ một chút
    const here = world.map === P.pos.map;
    const names = mobNames();
    const csMark = (P.rebirths || 0) > 0 && !m.realm && !m.event && !m.tower && P.pos.map !== 'tower';
    const mpos = {}; // vị trí quái trên màn (số sát thương bay lên khi Đánh nhanh)
    let crownSpot = null;
    for (const q of mobs(P)) {
      const [qx, qy] = smooth('m' + q.id, q.x, q.y, DUR.monster, now);
      // quái đứng yên thì nhún nhẹ (chỉ là hình)
      const bob = fx && qx === q.x && qy === q.y ? Math.round(Math.sin(now / 380 + (parseInt(String(q.id).replace(/\D/g, ''), 10) || 0)) * 1.5) : 0;
      const px = Math.round(qx * TILE - cx), py = Math.round(qy * TILE - cy) + bob;
      mpos[q.id] = [px + TILE / 2, py];
      const crown = (m.event === 'castle_siege' && q.kind === CS.crownKind) || (m.event === 'battlefield' && q.kind === (BF.stone || {}).kind);
      if (crown) crownSpot = [px + TILE / 2, py + TILE / 2];
      if (px < -TILE || py < -TILE || px > VW() || py > VH()) continue;
      // Công Thành Chiến: Vương Miện có quầng vàng + 👑 (DECISIONS "Sự kiện trực quan")
      if (crown) crownGlow(px, py, fx ? now : 0, m.event === 'battlefield' ? '💎' : '👑');
      // quái người khác đang đánh: mờ đi; con mình đang đánh (⚡ Đánh nhanh, ở lại bản đồ) vẫn rõ
      ctx.globalAlpha = q.busy && !q.mine ? 0.45 : 1;
      if (q.boss && !q.gold) {
        ctx.strokeStyle = '#f0cf7a'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
      // quái Tinh Anh (Động Bí Ẩn): viền tím
      if (q.elite) {
        ctx.strokeStyle = '#c084ff'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
      const im = image('monsters/' + q.kind);
      if (q.rare) { ctx.shadowColor = '#b36bff'; ctx.shadowBlur = 12; }
      // quái vàng Golden Invasion: quầng vàng nhấp nháy; trùm vàng vẽ to 1,5 lần (Phase 7, M3)
      if (q.gold) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 250);
        ctx.fillStyle = `rgba(255, 210, 90, ${0.18 + 0.17 * pulse})`;
        ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, TILE * (q.boss ? 0.95 : 0.62), 0, Math.PI * 2); ctx.fill();
        ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 10 + 8 * pulse;
      }
      const sz = q.gold && q.boss ? TILE * 1.5 : TILE, off = (sz - TILE) / 2;
      if (im.complete) ctx.drawImage(im, px - off, py - off, sz, sz);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      // Phase 13: tên trên đầu, thanh máu dưới chân (máu do server giữ, ai cùng bản đồ cũng thấy như nhau)
      const nm = (crown ? (m.event === 'battlefield' ? '💎 ' : '👑 ') : '') + (q.busy ? '⚔ ' : '') + (q.gold ? (q.boss ? 'Trùm Vàng · ' : 'Vàng · ') : q.elite ? 'Tinh Anh · ' : q.rare ? 'Bóng Đêm · ' : '') + (q.name || NAME[q.kind] || '');
      if (names) labels.push([nm, px + TILE / 2, py - 13 - off, q.gold ? '#ffd24a' : q.raid ? '#ff8a5c' : q.elite ? '#c084ff' : q.rare ? '#d59cff' : q.busy ? '#ef6a5a' : q.boss ? '#f0cf7a' : '#f1e6cf']);
      const hpk = Math.max(0, Math.min(100, q.hp == null ? 100 : q.hp)) / 100, bw = sz - 6;
      ctx.fillStyle = 'rgba(12,9,16,0.85)'; ctx.fillRect(px - off + 3, py - off + sz + 1, bw, 5);
      ctx.fillStyle = q.gold ? '#e8b923' : q.boss ? '#c0392b' : '#d9483b'; ctx.fillRect(px - off + 4, py - off + sz + 2, Math.max(0, (bw - 2) * hpk), 3);
      // vùng tự do (DECISIONS "Vùng tự do: quái theo cấp người đánh"): cấp theo người xem
      const lv = m.free && !q.raid && !q.boss ? Math.min(Math.max(P.level + (LEVEL[q.kind] || m.free) - m.free, 1), MAX_LV) : q.level || LEVEL[q.kind] || 1;
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(12,9,16,0.85)';
      ctx.fillRect(px + TILE - 14, py + TILE - 10, 14, 10);
      ctx.fillStyle = levelColor(P, lv);
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(String(lv), px + TILE - 7, py + TILE - 9);
      // quái thường bản đồ thường mạnh theo chuyển sinh của mình (DECISIONS "Quái co giãn theo chuyển sinh người đánh")
      if (csMark && !q.boss && !q.raid) { ctx.fillStyle = '#ffd24a'; ctx.fillText('✦', px + TILE - 18, py + TILE - 9); }
      // đang có người đánh (⚔): thỉnh thoảng lóe tia chém (người khác không vẽ trên bản đồ, chỉ thấy quái bị đánh)
      if (fx && q.busy && q.by !== userId) {
        const ph = ((now + (parseInt(String(q.id).replace(/\D/g, ''), 10) || 0) * 137) % 1100) / 1100;
        if (ph < 0.3) slashAt(px + TILE / 2, py + TILE / 2, ph / 0.3, '#ffe9b0');
      }
    }

    if (m.style === 'sea') seaWorld(m, cx, cy, x0, y0, x1, y1, fx ? now : 0);
    if (fx) drawMobFx(now, cx, cy, mpos);

    for (const n of here ? world.nodes || [] : []) {
      const px = Math.round(n.x * TILE - cx), py = Math.round(n.y * TILE - cy);
      const im = image('nodes/' + n.item);
      if (im.complete) ctx.drawImage(im, px, py, TILE, TILE);
    }

    for (const n of m.npcs || []) {
      const px = Math.round(n.at[0] * TILE - cx), py = Math.round(n.at[1] * TILE - cy);
      // Đài Vinh Danh (DECISIONS "Đài Vinh Danh"): bệ đá, tượng là hình nhân vật thật tô màu đá đứng trên bệ
      if (n.role === 'statue') {
        const im = image('npcs/plinth');
        if (im.complete) ctx.drawImage(im, px, py, TILE, TILE);
        let tall = false;
        if (n.look && window.Doll && Doll.draw) {
          ctx.save();
          ctx.filter = 'grayscale(1) sepia(0.35) brightness(1.05) contrast(1.05)';
          tall = Doll.draw(ctx, n.look, Math.round(px + TILE / 2 - HERO / 2), Math.round(py + TILE - HERO - 7), HERO, 'walk', 'down', 0);
          ctx.restore();
        }
        const st = n.statue || {};
        // danh hiệu (tên bệ) trên đầu, dưới là tên người; bệ cách nhau 3 ô nên chữ không đè
        // cùng một hàng cho mọi bệ (không so le), danh hiệu sát trên tên: không đụng nhãn NPC hàng trên (Trưởng Làng)
        const ny = py - 22;
        labels.push([st.name ? n.name : 'Bệ trống', px + TILE / 2, ny, st.name ? '#f1e6cf' : '#a89cae', st.name ? 'p' : null, st.name && flagOf(n.name)]);
        if (st.title) labels.push([st.title, px + TILE / 2, ny - 13, st.name ? '#ffd35a' : '#b9a77a', 't']);
        continue;
      }
      // hình nhân Võ Đường (DECISIONS "Võ Đường: phòng riêng, luật đồ sát"): vẽ như nhân vật mặc đồ (cánh, ra đòn về
      // phía mình); đang đồ sát với mình thì máu trên đầu, hiệu ứng trận bám vào (`mpos`)
      if (n.look && window.Doll && Doll.draw) {
        const key = 'n' + n.id, mine = fight && fight.id === key;
        mpos[key] = [px + TILE / 2, py];
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 3, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
        const fb = n.look.wing && Doll.fly ? Doll.fly(ctx, n.look, px, py, TILE, now, fx) : 0;
        drawHero(key, n.look.wing ? { ...n.look, wing: null } : n.look, px, py, now, fb);
        if (mine) {
          const bw = TILE - 6, k = Math.max(0, Math.min(100, fight.hp)) / 100;
          ctx.fillStyle = 'rgba(12,9,16,0.85)'; ctx.fillRect(px + 3, py + TILE + 1, bw, 5);
          ctx.fillStyle = '#d9483b'; ctx.fillRect(px + 4, py + TILE + 2, Math.max(0, (bw - 2) * k), 3);
        }
        labels.push([(mine ? '⚔ ' : '') + n.name, px + TILE / 2, py - 16, mine ? '#ef6a5a' : '#f0b98a']);
        // Tứ Cực: lời thách của chủ cực luôn hiện như chat trên đầu hình nhân (DECISIONS "Tứ Cực: lời thách trên đầu")
        if (n.motto) talk.push([n.motto, px + TILE / 2, py]);
        continue;
      }
      // NPC người: hình LPC đứng nhìn xuống (Doll.npc); bảng, rương: hình riêng
      const nl = window.Doll && Doll.npc && Doll.npc(n.sprite);
      let tall = false;
      if (nl) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 3, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
        tall = Doll.draw(ctx, nl, Math.round(px + TILE / 2 - HERO / 2), Math.round(py + TILE - HERO + 1), HERO, 'walk', 'down', 0);
      }
      if (!tall) { const im = image('npcs/' + n.sprite); if (im.complete) ctx.drawImage(im, px, py, TILE, TILE); }
      // bao cát Võ Đường: hiệu ứng trận bám vào, máu trên đầu khi đang đánh
      // Tứ Cực: thần thú giữ ghế trống (Đài Canh chưa có chủ) cũng vậy (DECISIONS "Tứ Cực: đánh trên bản đồ")
      if (n.role === 'training_dummy' || n.role === 'pole_guard') {
        mpos['n' + n.id] = [px + TILE / 2, py];
        if (fight && fight.id === 'n' + n.id) {
          const bw = TILE - 6, k = Math.max(0, Math.min(100, fight.hp)) / 100;
          ctx.fillStyle = 'rgba(12,9,16,0.85)'; ctx.fillRect(px + 3, py + TILE + 1, bw, 5);
          ctx.fillStyle = '#d9483b'; ctx.fillRect(px + 4, py + TILE + 2, Math.max(0, (bw - 2) * k), 3);
        }
      }
      if (fx) npcAct(n.id, px, py, now);
      labels.push([n.name, px + TILE / 2, py - (tall ? 16 : 14), n.role === 'quests' ? '#f0cf7a' : '#c8f0b0']);
      if ((n.role === 'quests' && P.view.questReady) || (n.role === 'daily' && P.view.dailyReady)) label('!', px + TILE - 4, py - 2, '#f0cf7a');
    }

    // trùm thế giới: vẽ to gấp đôi, có thanh máu chung
    // C1 (DECISIONS "Sự kiện trực quan"): quầng đỏ nhấp nháy, thanh máu to có %, ⚔ khi mình đang đánh (⚡ ở lại bản đồ)
    if (m.worldBoss && boss.alive) {
      const [bx, by] = m.worldBoss;
      const px = Math.round(bx * TILE - cx), py = Math.round(by * TILE - cy);
      mpos.boss = [px + TILE / 2, py - TILE / 2];
      const pulse = fx ? 0.5 + 0.5 * Math.sin(now / 320) : 0.6;
      const g = ctx.createRadialGradient(px + TILE / 2, py, 4, px + TILE / 2, py, TILE * 1.9);
      g.addColorStop(0, `rgba(255, 80, 60, ${0.28 + 0.2 * pulse})`); g.addColorStop(1, 'rgba(255, 80, 60, 0)');
      ctx.fillStyle = g; ctx.fillRect(px - TILE * 1.5, py - TILE * 2, TILE * 4, TILE * 4);
      const im = image('monsters/ancient_dragon');
      if (im.complete) { ctx.shadowColor = '#ff5a3c'; ctx.shadowBlur = 10 + 10 * pulse; ctx.drawImage(im, px - TILE / 2, py - TILE, TILE * 2, TILE * 2); ctx.shadowBlur = 0; }
      const w = TILE * 3, k = Math.max(0, boss.hp / boss.maxHp), bx0 = px + TILE / 2 - w / 2, by0 = py - TILE - 12;
      ctx.fillStyle = 'rgba(12,9,16,0.88)'; ctx.fillRect(bx0, by0, w, 9);
      ctx.fillStyle = k < 0.25 ? '#ff4a2a' : '#d9483b'; ctx.fillRect(bx0 + 1, by0 + 1, Math.max(0, (w - 2) * k), 7);
      ctx.font = '800 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.fillText(`${Math.round(k * 100)}%`, px + TILE / 2, by0 + 5);
      const me = fight && fight.id === 'boss';
      if (names) labels.push([(me ? '⚔ ' : '') + boss.name, px + TILE / 2, by0 - 10, '#ef6a5a']);
      if (fx && me) { const ph = (now % 900) / 900; if (ph < 0.35) slashAt(px + TILE / 2, py, ph / 0.35, '#ffe9b0'); }
    }

    if (fx && P.pos.map === 'village') villageFx(now, m, cx, cy);
    miniMap(P, m, now, cx, cy);
    const hero = image('monsters/hero');
    // người chơi khác (DECISIONS "Người chơi trên bản đồ"): ưu tiên, giới hạn theo vùng thấy, xếp quạt khi đứng chồng
    drawPlayers(P, now, cx, cy, labels, mpos, fx);
    // không vẽ thú cưng trên bản đồ (rối bản đồ, anh yêu cầu 2026-10-23): thú chỉ hiện trong trận, hồ sơ, Nhà
    const look = P.view && P.view.look;
    const px = Math.round(mx * TILE - cx), py = Math.round(my * TILE - cy);
    if (fx) moveFx(now, m, P, cx, cy, px, py);
    if (look && (look.aura || look.wing)) heroAura(now, px, py, look, fx);
    if (bloodOn && huntedIds().has(userId)) huntedMark(now, px + TILE / 2, py);
    if (look && look.pet === 'long_vuong') dragonAura(now, px, py, fx);
    if (look && (look.pet === 'hac_long' || look.pet === 'hac_long_chan')) hacAura(now, px, py, fx, look.pet === 'hac_long_chan');
    if (look && look.pet === 'chim_lac') birdAura(now, px, py, fx);
    ctx.fillStyle = 'rgba(240, 207, 122, 0.35)';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 4, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    const flyBob = look && look.wing && Doll.fly ? Doll.fly(ctx, look, px, py, TILE, now, fx) : 0;
    // vừa sang bản đồ: hiện ra từ nhỏ tới to (FX_PLAN đợt 5); hình LPC tự bước chân khi đi (drawHero)
    const grow = fx && arrive && now - arrive < 420 ? 0.35 + 0.65 * ((now - arrive) / 420) : 1;
    const plain = look && look.wing ? { ...look, wing: null } : look;
    let drew = false;
    if (grow < 1) {
      const c = window.Doll && Doll.canvas(plain), hs = HERO * grow;
      // hình tĩnh 48 (khung cắt sát) ≈ phần người của khung vẽ HERO
      if (c) { const w = hs * 0.75; ctx.drawImage(c, px + TILE / 2 - w / 2, py + TILE - w - 1 + flyBob, w, w); drew = true; }
    } else drew = drawHero('me', plain, px, py, now, flyBob);
    if (!drew && hero.complete) ctx.drawImage(hero, px, py + flyBob, TILE, TILE);
    // tên và danh hiệu của mình (như người chơi khác: [bang] tên, ✦ chủ cực, 👑 Thiên Hạ Đệ Nhất)
    if (selfNameOn()) {
      const meO = world.map === P.pos.map ? world.players.find((o) => o.id === userId) : null;
      const tag = (meO && meO.tag) || (P.view && P.view.guild && P.view.guild.tag);
      const lx = px + TILE / 2, ly = py - 15 + flyBob;
      labels.push([(tag ? `[${tag}] ` : '') + P.name, lx, ly, '#ffe9b0', 'p', flagOf(P.name)]);
      const myBty = window.HLBounty ? window.HLBounty.of(P.name) : 0;
      if (myBty) labels.push([`💀 Truy nã ${bountyShort(myBty)}`, lx, ly - 12, '#ff8a76', 'p']);
      const pl = meO && meO.pole && (window.GAME_DATA.POLES || {})[meO.pole];
      if (pl) labels.push([`✦ ${pl.title}`, lx, ly - 12, pl.color || '#f0cf7a', 'p']);
      if (meO && meO.champ) labels.push(['👑 Thiên Hạ Đệ Nhất', lx, ly - (pl ? 24 : 12), '#ffd24a', 'p']);
    }
    if (fx && levelAt && now - levelAt < 1600) levelColumn(px, py, (now - levelAt) / 1600);
    if (fx && beams.length) { beams = beams.filter((b) => now - b.t0 < b.life); for (const b of beams) beamAt(px, py, (now - b.t0) / b.life, b); }
    const mine = bubbleOf(userId, now);
    if (mine) talk.push([mine, px + TILE / 2, py]);
    // câu cá: cần, dây, phao, cá bay lên (chỉ phía mình)
    if (fishing) fishFx(now, m, cx, cy, px, py, fx);
    if (kiting) kiteFx(now, m, cx, cy, px, py, fx);
    // hướng dẫn người mới: vòng sáng nhấp nháy và mũi tên ở ô cần tới
    const goal = P.view && P.view.tutorial && P.view.tutorial.target;
    if (goal && goal.map === P.pos.map) {
      const gx = Math.round(goal.x * TILE - cx) + TILE / 2, gy = Math.round(goal.y * TILE - cy) + TILE / 2;
      const k = (Math.sin(now / 250) + 1) / 2;
      // ô đích bị khuất: mũi tên ở mép khung nhìn chỉ về phía đó
      edgeArrow(gx, gy, '240, 207, 122', now);
      ctx.strokeStyle = `rgba(240, 207, 122, ${0.5 + k * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(gx, gy, TILE * (0.55 + k * 0.15), 0, Math.PI * 2); ctx.stroke();
      const ay = gy - TILE - 6 - k * 6;
      ctx.fillStyle = '#f0cf7a';
      ctx.beginPath(); ctx.moveTo(gx - 8, ay); ctx.lineTo(gx + 8, ay); ctx.lineTo(gx, ay + 10); ctx.fill();
      if (!tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 60);
    }
    if (fx) {
      // đài phun nước lấp lánh
      for (const [fx0, fy0] of fountains) {
        for (let i = 0; i < 5; i++) {
          const k = (now / 900 + i / 5) % 1;
          ctx.fillStyle = `rgba(230, 245, 255, ${0.8 * (1 - k)})`;
          ctx.fillRect(fx0 + TILE / 2 + Math.sin(i * 2.1) * 8 * k, fy0 + TILE / 2 - Math.sin(k * Math.PI) * 12, 2, 2);
        }
      }
      // Biển Long Vương: bóng cá, xoáy Vực Rồng, lá / hoa rơi, tia nắng sáng sớm / chiều tà
      if (m.fish === 'lake') lakeFx(now, m, cx, cy);
      // tầng Tháp / Quảng Trường / Lâu Đài / Kalima: hiệu ứng theo nền tầng (không có ngày đêm)
      const w = (outdoors(P) || m.tower) && weatherNow(m, P.pos.map);
      if (w) weather(w, now, cx, cy, m, P.pos.map);
      if (m.style === 'pole') poleOver(m, cx, cy, now);
      // Làng: khói bếp luôn có, thời tiết nào cũng vậy
      if (P.pos.map === 'village' && w !== 'smoke') weather('smoke', now, cx, cy, m, P.pos.map);
    }
    // bóng tối theo giờ: tối dần ra xa nhân vật, quanh nhân vật vẫn sáng (B6: chuyển dần, ánh cam hồng lúc bình minh / hoàng hôn)
    const [dark0, glowK] = outdoors(P) ? sky() : [0, 0];
    // Động Bí Ẩn (D7): tối hẳn, chỉ sáng một vòng quanh nhân vật như cầm đuốc
    const dark = m.secret ? 0.86 : dark0 > 0.02 ? dark0 : 0;
    if (fx && m.secret) caveFx(now, m, cx, cy, x0, y0, x1, y1);
    if (glowK > 0.02 && outdoors(P)) {
      const g = ctx.createLinearGradient(0, 0, 0, VH());
      const dusk = shade() === 'dusk';
      g.addColorStop(0, `rgba(${dusk ? '255, 110, 90' : '255, 170, 110'}, ${0.22 * glowK})`);
      g.addColorStop(1, `rgba(${dusk ? '140, 60, 120' : '255, 200, 150'}, ${0.08 * glowK})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW(), VH());
    }
    if (dark) {
      const lx = px + TILE / 2, ly = py + TILE / 2;
      const g = ctx.createRadialGradient(lx, ly, TILE * (m.secret ? 0.9 : 1.2), lx, ly, TILE * (m.secret ? 3.2 : 5));
      g.addColorStop(0, `rgba(8, 10, 32, ${dark * 0.25})`);
      g.addColorStop(1, `rgba(8, 10, 32, ${dark})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW(), VH());
      if (fx && dark >= 0.3) nightGlow(now, m, cx, cy, dark);
      if (fx && dark >= 0.3) nightFx(now, m, cx, cy, dark, x0, y0, x1, y1);
      if (window.TetMap && !m.tower && !m.secret) window.TetMap.night(ctx, { t: now, m, id: P.pos.map, cx, cy, vw: VW(), vh: VH(), tile: TILE, fx, dark });
      // đèn lồng (Biển Long Vương) tỏa sáng ban đêm
      if (dark >= 0.3) for (const [lx0, ly0] of lanterns) {
        const x = lx0 + 23, y = ly0 + 17, f = fx ? 0.85 + 0.15 * Math.sin(now / 230 + lx0) : 1;
        const g = ctx.createRadialGradient(x, y, 1, x, y, TILE * 1.8);
        g.addColorStop(0, `rgba(255, 120, 70, ${0.55 * dark * f})`); g.addColorStop(1, 'rgba(255, 120, 70, 0)');
        ctx.fillStyle = g; ctx.fillRect(x - TILE * 1.8, y - TILE * 1.8, TILE * 3.6, TILE * 3.6);
      }
    }
    // Pháp Trường lúc Huyết Nguyệt mọc (DECISIONS "Pháp Trường Huyết Nguyệt"): trăng máu, màn đỏ, sương đỏ, đèn lồng rực
    if (m.style === 'arena' && bloodOn) bloodMoonFx(now, fx, lanterns, cx, cy, m);
    if (m.fish === 'lake' && school && Date.now() < school.until) schoolSpot(now, school.x * TILE - cx, school.y * TILE - cy, fx);
    // Đồi Sáo Diều: Đàn Hạc, Chim Lạc lượn trên trời, Mảnh Sao rơi trên đồi
    if (m.kite) {
      const t = Date.now();
      if (skyEv.flock && t < skyEv.flock.until) flockSpot(now, skyEv.flock.x * TILE - cx, skyEv.flock.y * TILE - cy, fx);
      if (skyEv.bird && t < skyEv.bird.until) birdSpot(now, skyEv.bird.x * TILE - cx, skyEv.bird.y * TILE - cy, fx);
      for (const [sx, sy] of skyEv.stars) starSpot(now, sx * TILE - cx, sy * TILE - cy, fx, labels);
      // mây trôi, chim lượn: vẽ lại liên tục (~16 khung / giây) khi bật hiệu ứng
      if (fx && !tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 60);
    }
    if (m.fish === 'lake' && lake && Date.now() < lake.until) dragonSpot(now, lake.x * TILE - cx, lake.y * TILE - cy, fx);
    // Vương Miện khuất khỏi khung nhìn: mũi tên vàng ở mép chỉ về phía nó (D1)
    if (crownSpot && m.event !== 'battlefield') edgeArrow(crownSpot[0], crownSpot[1], '240, 207, 122', fx ? now : 0, '👑');
    // Chiến trường bang: viền trại (xanh: bang mình, đỏ: địch), vòng chiếm quanh trụ theo màu chủ + tiến độ, mũi tên mép khung
    const bfm = bfHere(P);
    if (bfm) bfDraw(bfm, cx, cy, fx ? now : 0);
    // Tết: trang trí Làng vẽ sau cùng (trên cỏ, hiệu ứng mặt đất), dưới tên
    if (P.pos.map === 'village' && window.TetFx && window.TetFx.feature('village')) tetVillage(now, cx, cy, fx);
    // Tết (mục map_fx, tetmap.js): câu đối, đèn lồng ở cổng, bánh chưng, múa lân; hoa đào / mai rơi, mưa xuân sáng sớm
    if (window.TetMap && !m.tower && !m.secret) {
      const to = { t: now, m, id: P.pos.map, cx, cy, vw: VW(), vh: VH(), tile: TILE, fx, dark };
      window.TetMap.ground(ctx, to);
      if (outdoors(P)) window.TetMap.sky(ctx, to);
      if (window.TetMap.lionActive() && P.pos.map === 'village' && fx && !tutTimer) tutTimer = setTimeout(() => { tutTimer = null; draw(); }, 60);
    }
    for (const l of labels) label(...l);
    for (const t of talk) bubble(...t);
    eventHud(P, m, now);
    drawFloats(mpos, [Math.round(mx * TILE - cx) + TILE / 2, Math.round(my * TILE - cy)]);
    spots = { mpos, me: [Math.round(mx * TILE - cx) + TILE / 2, Math.round(my * TILE - cy)] };
    if (enter.map !== P.pos.map) {
      // Tết: đèn lồng / lì xì lướt qua khi sang bản đồ khác (không tính lần vẽ đầu)
      if (enter.map && window.TetFx && window.TetFx.portal) window.TetFx.portal();
      enter = { map: P.pos.map, at: now };
    }
    if (fx) enterFx(now, P, m, px, py);
    // vẽ lại khi bong bóng hết hạn
    if (bubbles.size && !bubbleTimer) bubbleTimer = setTimeout(() => { bubbleTimer = null; draw(); }, 1000);
    // bỏ những con quái/người đã biến mất khỏi bản đồ
    for (const [k, a] of anim) if (a.seen !== now) anim.delete(k);
    fxTick();
  }

  // Ô dưới ngón tay/chuột.
  function tileFromEvent(e) {
    const [cx, cy] = lastCam;
    const r = canvas.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / zoom + cx) / TILE), Math.floor(((e.clientY - r.top) / zoom + cy) / TILE)];
  }

  // Hướng của bước đầu tiên trên đường ngắn nhất tới (tx, ty), hoặc null.
  // Không đi xuyên quái hay cổng; riêng ô đích thì cho phép (đánh quái, qua cổng, uống nước giếng).
  function nextStep(P, tx, ty) {
    const m = cur(P);
    return window.HLLogic.firstStep(P.pos.x, P.pos.y, tx, ty, (nx, ny, goal) => {
      const c = tileAt(m, nx, ny);
      if (c == null) return false;
      if (goal) return true;
      const bossHere = boss.alive && m.worldBoss && m.worldBoss[0] === nx && m.worldBoss[1] === ny;
      // không đi ngang qua cầu thang, cổng dịch chuyển (sang bản đồ khác ngoài ý muốn); ô đích thì được. Cổng vòm chỉ để
      // trang trí (vd cổng nội thành Công Thành Chiến, không có trong `portals`) thì đi qua được
      return !(!WALK.has(c) || (PORTAL.has(c) && (!m.portals || portalAt(m, nx, ny))) || c === '<' || c === '>' || monsterAt(nx, ny) || nodeAt(nx, ny) || npcAt(m, nx, ny) || bossHere);
    });
  }

  // ---------- Biển Long Vương: không khí (chỉ vẽ, không ảnh hưởng luật) ----------
  const lakeCache = new Map();
  function lakeInfo(m) {
    if (lakeCache.has(m)) return lakeCache.get(m);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, dx = 0, dy = 0, dn = 0;
    m.tiles.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '~' || c === '=') { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (c === '=') { dx += x; dy += y; dn++; }
    }));
    const info = { x0, y0, x1, y1, deep: dn ? [dx / dn + 0.5, dy / dn + 0.5] : null };
    lakeCache.set(m, info);
    return info;
  }
  const isWater = (m, x, y) => '~='.includes((m.tiles[Math.floor(y)] || '')[Math.floor(x)] || '#');
  function lakeFx(t, m, cx, cy) {
    const L = lakeInfo(m), vw = VW(), vh = VH(), dark = PHASES[shade()] ? PHASES[shade()][1] : 0;
    // bóng cá lượn dưới nước (chỉ để trang trí, không liên quan tỉ lệ câu)
    for (let i = 0; i < 5; i++) {
      const sp = 9000 + i * 2300, k = t / sp + i * 1.7;
      const fx0 = L.x0 + 0.5 + (L.x1 - L.x0) * (0.5 + 0.45 * Math.sin(k * 2 * Math.PI));
      const fy0 = L.y0 + 0.5 + (L.y1 - L.y0) * (0.5 + 0.42 * Math.sin(k * 2 * Math.PI * 1.7 + i));
      if (!isWater(m, fx0, fy0)) continue;
      const ang = Math.atan2(Math.cos(k * 2 * Math.PI * 1.7 + i) * 1.7 * (L.y1 - L.y0), Math.cos(k * 2 * Math.PI) * (L.x1 - L.x0));
      const x = fx0 * TILE - cx, y = fy0 * TILE - cy, big = i === 0 ? 1.6 : 1;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0, 10, 25, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 0, 9 * big, 3.5 * big, 0, 0, Math.PI * 2); ctx.fill();
      const w = Math.sin(t / 150 + i) * 2;
      ctx.beginPath(); ctx.moveTo(-8 * big, 0); ctx.lineTo(-14 * big, -4 * big + w); ctx.lineTo(-14 * big, 4 * big + w); ctx.fill();
      ctx.restore();
    }
    // Vực Rồng: xoáy nước chậm
    if (L.deep) {
      const x = L.deep[0] * TILE - cx, y = L.deep[1] * TILE - cy;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a0 = t / (2600 + i * 700) + i * 2.1, r = TILE * (0.6 + i * 0.55);
        ctx.strokeStyle = `rgba(150, 210, 255, ${0.22 - i * 0.05})`;
        ctx.beginPath(); ctx.arc(x, y, r, a0, a0 + 2.2); ctx.stroke();
      }
    }
    if (dark < 0.3) {
      // ban ngày: lá vàng, hoa hồng rơi chậm, xoay nhẹ; neo theo bản đồ (không đi theo nhân vật / camera)
      const W = m.tiles[0].length * TILE, H = m.tiles.length * TILE;
      for (let i = 0; i < 30; i++) {
        const fall = 9000 + rnd(i, 3) * 6000, k = (t / fall + rnd(i, 4)) % 1;
        const x = wrap(rnd(i, 1) * W + Math.sin(t / 1400 + i) * 26, W) - cx, y = k * H - cy;
        if (x < -10 || y < -10 || x > vw + 10 || y > vh + 10) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t / 600 + i) * 1.2);
        ctx.fillStyle = i % 3 ? 'rgba(230, 180, 60, 0.75)' : 'rgba(245, 160, 190, 0.8)';
        ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    // tia nắng chéo lúc sáng sớm / chiều tà
    if (shade() === 'dawn' || shade() === 'dusk') {
      const col = shade() === 'dawn' ? '255, 230, 170' : '255, 190, 120';
      for (let i = 0; i < 3; i++) {
        const a = 0.07 + 0.05 * Math.sin(t / 2200 + i * 2), x = (i + 0.5) * m.tiles[0].length * TILE / 3 - cx;
        ctx.fillStyle = `rgba(${col}, ${a})`;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60, 0); ctx.lineTo(x - 80, vh); ctx.lineTo(x - 170, vh); ctx.fill();
      }
    }
  }

  // Dấu bước chân (bụi trên đất, gợn nước trên bến / cầu gỗ), vòng sáng ở ô đích, cột sáng khi vừa sang bản đồ mới
  // cổng đi được: vòng xoáy sáng quay chậm
  function portalSwirl(x, y, t) {
    ctx.save();
    ctx.translate(x, y + 4); ctx.scale(1, 0.45);
    for (let i = 0; i < 3; i++) {
      const a = t / 600 + i * 2.1;
      ctx.strokeStyle = `rgba(150, 210, 255, ${0.55 - i * 0.12})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 9 + i * 4, a, a + 2.2); ctx.stroke();
    }
    ctx.restore();
  }

  // động tác người dân (chỉ là hình): Thợ Rèn gõ búa tia lửa, Bà Lang / Bác Đầu Bếp nồi bốc khói, Ông Lão giật cần,
  // Lão Hỗn Nguyên lò xoáy sáng
  function npcAct(id, px, py, t) {
    const x = px + TILE / 2, y = py + TILE / 2;
    if (id === 'blacksmith') {
      const k = (t % 1100) / 1100;
      if (k < 0.25) for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.45, r = 3 + k * 4 * 14;
        ctx.fillStyle = `rgba(255, ${190 + i * 10}, 90, ${1 - k * 4})`;
        ctx.fillRect(x + 8 + Math.cos(a) * r, y + 6 + Math.sin(a) * r, 2, 2);
      }
    } else if (id === 'herbalist' || id === 'cook') {
      for (let i = 0; i < 4; i++) {
        const k = ((t / 1800) + i / 4) % 1;
        ctx.fillStyle = id === 'herbalist' ? `rgba(160, 230, 170, ${0.45 * (1 - k)})` : `rgba(225, 220, 215, ${0.45 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(x + 10 + Math.sin(t / 500 + i) * 3, y + 4 - k * 22, 2 + k * 4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'fisher') {
      // cần câu giật nhẹ mỗi vài giây
      const tug = (t % 3200) < 260 ? Math.sin((t % 3200) / 260 * Math.PI) * 4 : 0;
      ctx.strokeStyle = 'rgba(120, 90, 50, 0.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + 6, y); ctx.lineTo(x + 20, y - 12 - tug); ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 230, 230, 0.6)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x + 20, y - 12 - tug); ctx.lineTo(x + 24, y + 10); ctx.stroke();
    } else if (id === 'pet_keeper') {
      // B10: tim bay lên
      for (let i = 0; i < 2; i++) {
        const k = ((t / 2200) + i / 2) % 1;
        ctx.fillStyle = `rgba(255, 120, 150, ${0.8 * (1 - k)})`;
        heart(x + 9 + Math.sin(t / 400 + i * 3) * 3, y - 2 - k * 20, 2.6);
      }
    } else if (id === 'merchant' || id === 'dealer') {
      // B10: xu / lá bài lấp lánh
      const k = (t % 1600) / 1600;
      if (k < 0.5) {
        ctx.fillStyle = id === 'merchant' ? `rgba(255, 215, 90, ${1 - k * 2})` : `rgba(240, 240, 255, ${1 - k * 2})`;
        ctx.fillRect(x + 8, y - 4 - k * 16, id === 'merchant' ? 4 : 3, id === 'merchant' ? 4 : 5);
      }
    } else if (id === 'board') {
      // B10: tờ giấy rung theo gió
      ctx.fillStyle = 'rgba(245, 235, 210, 0.9)';
      ctx.save(); ctx.translate(x + 7, y - 6); ctx.rotate(Math.sin(t / 300) * 0.25); ctx.fillRect(-3, 0, 6, 7); ctx.restore();
    } else if (id === 'festival' || id === 'wardrobe') {
      // B10: hoa giấy / lấp lánh
      for (let i = 0; i < 5; i++) {
        const k = ((t / 1700) + i / 5) % 1;
        ctx.fillStyle = ['#ff6a6a', '#ffd24a', '#7fd08a', '#9fd8ff', '#c49bff'][i];
        ctx.globalAlpha = 0.85 * (1 - k);
        ctx.fillRect(x - 10 + i * 5 + Math.sin(t / 300 + i) * 3, y - 18 + k * 26, 2, 3);
        ctx.globalAlpha = 1;
      }
    } else if (id === 'tower_guard') {
      // B10: mũi giáo lóe sáng
      const k = (t % 2600) / 2600;
      if (k < 0.12) { ctx.fillStyle = `rgba(255, 255, 255, ${1 - k / 0.12})`; ctx.fillRect(x + 9, y - 16, 2, 6); ctx.fillRect(x + 7, y - 14, 6, 2); }
    } else if (id === 'girl') {
      // B10: cánh hoa bay
      for (let i = 0; i < 3; i++) {
        const k = ((t / 2600) + i / 3) % 1;
        ctx.fillStyle = `rgba(255, 180, 210, ${0.85 * (1 - k)})`;
        ctx.beginPath(); ctx.ellipse(x - 6 + k * 22, y - 8 + Math.sin(k * 6 + i) * 6, 2, 1.2, k * 4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'chaos') {
      for (let i = 0; i < 3; i++) {
        const a = t / 400 + i * 2.1;
        ctx.fillStyle = ['#ff8a5a', '#c49bff', '#9fd8ff'][i];
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 13, y - 4 + Math.sin(a) * 5, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function heart(x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - r * 2, y - r * 0.4, x - r * 0.8, y - r * 1.8, x, y - r * 0.6);
    ctx.bezierCurveTo(x + r * 0.8, y - r * 1.8, x + r * 2, y - r * 0.4, x, y + r);
    ctx.fill();
  }

  // B10: Làng sống động — dân làng đi dạo theo vòng đường đất, chó chạy theo, cừu gặm cỏ, gà mổ thóc, cờ bay trên cột.
  // Chỉ là hình (không chắn đường, không bấm được); vị trí tính thẳng từ thời gian nên ai cũng thấy na ná nhau.
  const LOOP = [[6, 5], [18, 5], [18, 11], [6, 11]];
  function loopAt(k) {
    const segs = LOOP.map((a, i) => [a, LOOP[(i + 1) % LOOP.length]]);
    const lens = segs.map(([a, b]) => Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]));
    let d = (((k % 1) + 1) % 1) * lens.reduce((s, v) => s + v, 0);
    for (let i = 0; i < segs.length; i++) {
      if (d <= lens[i]) { const [a, b] = segs[i], f = d / lens[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.sign(b[0] - a[0])]; }
      d -= lens[i];
    }
    return [LOOP[0][0], LOOP[0][1], 1];
  }
  function sprite(path, x, y, s, flip) {
    const im = image(path);
    if (!im.complete) return;
    ctx.save(); ctx.translate(x + TILE / 2, y + TILE);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -TILE * s / 2, -TILE * s, TILE * s, TILE * s);
    ctx.restore();
  }
  function villageFx(t, m, cx, cy) {
    const walkers = [['carpenter', 0, 1 / 95000], ['hunter', 0.5, 1 / 110000]];
    for (const [id, off, sp] of walkers) {
      const [gx, gy, dir] = loopAt(off + t * sp);
      // người dân đi dạo: hình LPC đi đúng hướng, bước chân (DECISIONS "Hình nhân vật LPC"); chưa tải thì hình cũ
      const nl = window.Doll && Doll.npc && Doll.npc(id);
      const [ax, ay] = loopAt(off + t * sp + 0.002), face = dirOf(ax - gx, ay - gy) || 'down';
      const bob = nl ? 0 : Math.abs(Math.sin(t / 160 + off * 9)) * 1.5;
      const px = gx * TILE - cx, py = gy * TILE - cy - bob;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'; ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 3, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
      const fr = Doll.animOn && Doll.animOn() ? 1 + (Math.floor(t / 110) % 8) : 0;
      if (!(nl && Doll.draw(ctx, nl, Math.round(px + TILE / 2 - HERO / 2), Math.round(py + TILE - HERO + 1), HERO, 'walk', face, fr))) sprite('npcs/' + id, px, py, 0.9, dir < 0);
    }
    // chó chạy theo người thứ nhất, lùi 1,2 ô
    {
      const [gx, gy, dir] = loopAt(t / 95000 - 0.03);
      const px = gx * TILE - cx, py = gy * TILE - cy + 6 - Math.abs(Math.sin(t / 110)) * 3;
      sprite('monsters/jackal', px, py, 0.6, dir > 0);
    }
    // cừu gặm cỏ ở bãi cỏ góc dưới phải (đi qua lại chậm), cúi đầu nhịp nhàng
    for (let i = 0; i < 2; i++) {
      const gx = 20.5 + Math.sin(t / 9000 + i * 2) * 1.5, gy = 12 + i * 0.5;
      sprite('monsters/wild_sheep', gx * TILE - cx, gy * TILE - cy + Math.max(0, Math.sin(t / 700 + i * 3)) * 2, 0.7, Math.cos(t / 9000 + i * 2) < 0);
    }
    // gà mổ thóc cạnh Bác Đầu Bếp
    for (let i = 0; i < 3; i++) {
      const gx = 3 + i * 0.7 + Math.sin(t / 4000 + i * 2.3) * 0.4, gy = 9.6 + (i % 2) * 0.4;
      const px = gx * TILE - cx, py = gy * TILE - cy, peck = (t / 380 + i * 1.7) % 3 < 0.4 ? 3 : 0;
      ctx.fillStyle = '#f2efe6'; ctx.beginPath(); ctx.ellipse(px, py, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 4, py - 3 + peck, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9483b'; ctx.fillRect(px + 3.5, py - 6.5 + peck, 2, 2);
      ctx.fillStyle = '#e8b84a'; ctx.fillRect(px + 6.4, py - 3 + peck, 2, 1.2);
    }
    // cờ bay trên các cột đá (ô I)
    m.tiles.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== 'I') return;
      const px = x * TILE - cx + TILE / 2, py = y * TILE - cy - 6;
      ctx.fillStyle = '#5a4630'; ctx.fillRect(px - 1, py - 14, 2, 16);
      ctx.beginPath(); ctx.moveTo(px + 1, py - 14);
      for (let i = 0; i <= 6; i++) ctx.lineTo(px + 1 + i * 2.2, py - 14 + Math.sin(t / 200 + i * 0.8 + x) * 1.6 + i * 0.25);
      for (let i = 6; i >= 0; i--) ctx.lineTo(px + 1 + i * 2.2, py - 7 + Math.sin(t / 200 + i * 0.8 + x) * 1.6 - i * 0.25);
      ctx.closePath(); ctx.fillStyle = x % 2 ? '#c0392b' : '#e8b84a'; ctx.fill();
    }));
  }

  // cột sáng vàng khi lên cấp (k: 0..1)
  function levelColumn(px, py, k) {
    const x = px + TILE / 2, y = py + TILE - 4, h = 110 * Math.min(1, k * 4);
    const a = k < 0.7 ? 1 : (1 - k) / 0.3;
    const g = ctx.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, 'rgba(255, 230, 140, 0)'); g.addColorStop(0.5, `rgba(255, 215, 90, ${0.55 * a})`); g.addColorStop(1, `rgba(255, 250, 220, ${0.9 * a})`);
    ctx.fillStyle = g; ctx.fillRect(x - 13, y - h, 26, h);
    ctx.strokeStyle = `rgba(255, 215, 90, ${a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 8 + k * 26, 3 + k * 9, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const kk = (k * 2 + i / 8) % 1;
      ctx.fillStyle = `rgba(255, 240, 170, ${a * (1 - kk)})`;
      ctx.fillRect(x + Math.sin(i * 1.7) * 12, y - kk * 90, 2, 2);
    }
  }

  // cột sáng + vòng lan (k: 0..1) ở chỗ nhân vật; màu `b.col` (đồ hiếm: theo độ hiếm; chuyển sinh: tím)
  function beamAt(px, py, k, b) {
    const x = px + TILE / 2, y = py + TILE - 4, h = b.h * Math.min(1, k * 5), a = k < 0.6 ? 1 : (1 - k) / 0.4;
    ctx.save();
    if (b.h) {
      const g = ctx.createLinearGradient(0, y - h, 0, y);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, b.col); g.addColorStop(1, '#ffffff');
      ctx.globalAlpha = 0.65 * a; ctx.fillStyle = g; ctx.fillRect(x - b.w / 2, y - h, b.w, h);
      ctx.globalAlpha = 0.9 * a; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1.5, y - h, 3, h);
    }
    if (b.ring) for (let i = 0; i < b.ring; i++) {
      const kk = Math.min(1, Math.max(0, k * 1.6 - i * 0.22));
      if (kk <= 0 || kk >= 1) continue;
      ctx.globalAlpha = (1 - kk) * a; ctx.strokeStyle = b.col; ctx.lineWidth = 3 * (1 - kk) + 1;
      ctx.beginPath(); ctx.ellipse(x, y, 10 + kk * 70, 4 + kk * 24, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // vệt chém chéo (k: 0..1) ở tâm (x, y)
  function slashAt(x, y, k, col) {
    ctx.save();
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    const d = 9 + k * 6;
    ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke();
    ctx.fillStyle = col;
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * 1.3, 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function drawMobFx(t, cx, cy, mpos) {
    // gục: chưa mờ khi đòn cuối còn đang bay; kết quả đòn (BattleFx.run) có thể tới sau lúc bản đồ xóa quái / người nên
    // tính lại mỗi khung (tối đa HOLD_MS kể từ lúc biến mất)
    const hu = window.BattleFx && window.BattleFx.hitUntil ? window.BattleFx.hitUntil() + 160 : 0;
    for (const e of mobFx) if (e.k === 'die' && t < e.t0) e.t0 = Math.max(e.t0, Math.min(hu, e.c0 + HOLD_MS));
    mobFx = mobFx.filter((e) => t - e.t0 < e.life);
    for (const e of mobFx) {
      const k = Math.max(0, (t - e.t0) / e.life), x = e.x * TILE + TILE / 2 - cx, y = e.y * TILE + TILE / 2 - cy;
      // hình còn đứng / đang mờ: hiệu ứng đòn, số sát thương vẫn bám đúng chỗ
      if (e.k === 'die' && e.id && mpos && !mpos[e.id] && k < 0.6) mpos[e.id] = [x, y - TILE / 2];
      if (e.k === 'hit') {
        // con mình đang đánh: hiệu ứng đòn thật đã vẽ (kỹ năng / đòn thường), không thêm dấu X
        if (!e.mine) slashAt(x, y, k, '#ffffff');
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(`-${e.pct}%`, x, y - TILE * 0.6 - k * 14);
        ctx.fillStyle = '#ff8a6a'; ctx.fillText(`-${e.pct}%`, x, y - TILE * 0.6 - k * 14); ctx.restore();
      } else {
        // gục: hình mờ dần bay lên, hạt tỏa ra; chưa tới lúc gục (đòn còn đang bay) thì quái vẫn đứng nguyên
        const im = e.look ? (window.Doll && Doll.canvas(e.look)) : image('monsters/' + e.kind);
        const ready = im && (e.look || im.complete);
        // người (hình LPC 64): vẽ cỡ HERO, chân ở đáy ô
        const sz = e.look ? HERO * 0.75 : TILE, ox = x - sz / 2, oy = e.look ? y + TILE / 2 - sz - 1 : y - TILE / 2;
        if (t < e.t0) { if (ready) ctx.drawImage(im, ox, oy, sz, sz); continue; }
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        if (ready && k < 0.6) ctx.drawImage(im, ox, oy - k * 12, sz, sz);
        for (let i = 0; i < 14; i++) {
          const a = i * 2.39996, r = 4 + k * (14 + (i % 4) * 5);
          ctx.fillStyle = i % 3 ? '#e8dcc0' : '#ffd24a';
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r - k * 16, 2 * (1 - k) + 0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // hào quang theo đồ (look.aura 7 / 9 / 11) + hạt sáng cánh rơi phía sau; tắt hiệu ứng thì chỉ vẽ quầng tĩnh
  const AURA = { 7: [111, 180, 255], 9: [255, 210, 74], 11: [255, 106, 42] };
  function heroAura(t, px, py, look, fx) {
    const x = px + TILE / 2, y = py + TILE / 2, c = AURA[look.aura];
    ctx.save();
    if (c) {
      const pulse = fx ? 0.5 + 0.5 * Math.sin(t / 380) : 0.5;
      const g = ctx.createRadialGradient(x, y + 4, 2, x, y + 4, TILE * 0.75);
      g.addColorStop(0, `rgba(${c}, ${0.35 + 0.2 * pulse})`); g.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = g; ctx.fillRect(x - TILE, y - TILE, TILE * 2, TILE * 2);
      ctx.strokeStyle = `rgba(${c}, ${0.5 + 0.3 * pulse})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, py + TILE - 4, 13 + pulse * 2, 5 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
      // +11: hạt cam đỏ bay lên; +9: vài đốm vàng
      const n = fx ? (look.aura >= 11 ? 7 : look.aura >= 9 ? 4 : 2) : 0;
      for (let i = 0; i < n; i++) {
        const k = ((t / 1400) + i / n) % 1, xx = x + Math.sin(i * 2.1 + t / 600) * 10;
        ctx.fillStyle = `rgba(${c}, ${1 - k})`;
        ctx.beginPath(); ctx.arc(xx, py + TILE - 6 - k * 30, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Long Vương đi theo (DECISIONS "Long Vương: thần thú độc nhất"): vầng vàng quanh chân và vài vảy rồng vàng xoay quanh
  function dragonAura(t, px, py, fx) {
    const x = px + TILE / 2, y = py + TILE - 4;
    const pulse = fx ? 0.5 + 0.5 * Math.sin(t / 500) : 0.5;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 214, 90, ${0.45 + 0.3 * pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 15 + pulse * 2, 6 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
    if (fx) {
      for (let i = 0; i < 3; i++) {
        const a = t / 700 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = `rgba(255, 200, 60, ${0.6 + 0.3 * Math.sin(t / 300 + i)})`;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 15, y - 10 + Math.sin(a) * 6, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // B11: bản đồ thu nhỏ ở góc khung bản đồ (tắt ở Cài đặt, `hl-minimap`): nền ô tô màu theo loại (vẽ sẵn mỗi bản đồ một lần),
  // chấm: mình (trắng), quái (đỏ, trùm vàng), cổng (tím), NPC (xanh); khung trắng là phần đang nhìn thấy
  // ⚡ Đánh nhanh (DECISIONS "Đánh nhanh theo combo"): số sát thương / máu hồi bay lên trên đầu quái (`target` = mã quái
  // trên bản đồ) hoặc mình ('me'), mờ dần ~0,9 giây
  const floats = [];
  let floatTimer = null;
  function floatText(target, text, col) {
    floats.push({ target: String(target), text, col, t0: performance.now() });
    if (floats.length > 12) floats.shift();
    draw();
  }
  function drawFloats(mpos, me) {
    const t = performance.now();
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], k = (t - f.t0) / 900;
      if (k >= 1) { floats.splice(i, 1); continue; }
      const pos = f.target === 'me' ? me : mpos[f.target];
      if (!pos) continue;
      const y = pos[1] - 8 - k * 28;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10, 6, 12, 0.85)'; ctx.strokeText(f.text, pos[0], y);
      ctx.fillStyle = f.col; ctx.fillText(f.text, pos[0], y);
      ctx.globalAlpha = 1;
    }
    if (floats.length && !floatTimer) floatTimer = setTimeout(() => { floatTimer = null; draw(); }, 33);
  }
  const miniOn = () => pref('hl-minimap', '1') !== '0';
  // tên và danh hiệu của mình trên bản đồ (Cài đặt, mặc định bật)
  const selfNameOn = () => pref('hl-selfname', '1') !== '0';
  const MINI_COL = { floor: '#3a3328', grass: '#3f5a2a', dirt: '#6a5030', flowers: '#4a6a30', tree: '#1f3a1a', tree_autumn: '#4a3a14', tree_dead: '#3a2e22',
    rock: '#5a4a3e', water: '#1e4a7a', deep_water: '#163a66', brick: '#7a3e2a', stone: '#6a6a70', column: '#9a9aa0', fountain: '#4a8ac0',
    door: '#a07040', arch: '#a07040', portal: '#9a5aff', stairs_up: '#d0b060', stairs_down: '#80a0d0', mangrove: '#2a4a2a', lotus: '#3a6a5a', boat: '#5a3a20',
    pier_v: '#7a5a30', pier_h: '#7a5a30', dragon_statue: '#b09040', lantern: '#c05030', sand: '#c8b07a', palm: '#3a6a2a' };
  const miniCache = new Map();
  function miniBase(m, id) {
    if (miniCache.has(id)) return miniCache.get(id);
    const w = m.tiles[0].length, h = m.tiles.length, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    m.tiles.forEach((row, y) => [...row].forEach((ch, x) => { g.fillStyle = MINI_COL[WORLD.legend[ch]] || '#2a2430'; g.fillRect(x, y, 1, 1); }));
    miniCache.set(id, c);
    return c;
  }
  // giữ và kéo để dời bản đồ thu nhỏ: vị trí lưu theo tỉ lệ khoảng trống trong khung (`hl-minimap-pos`, {x, y} trong 0..1),
  // nên đổi cỡ khung / xoay máy vẫn ở đúng góc; bấm nhẹ (không kéo) vẫn mở bản đồ thế giới
  const MINI_PAD = 6;
  let miniPos = (() => { try { const v = JSON.parse(localStorage.getItem('hl-minimap-pos')); return v && v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1 ? v : { x: 0, y: 0 }; } catch (e) { return { x: 0, y: 0 }; } })();
  function miniPlace(el) {
    const wrap = el.parentElement;
    if (!wrap) return;
    // thanh sự kiện ở mép trên (`eventHud`): bản đồ nhỏ không đè lên
    const top0 = MINI_PAD + hudPx;
    const fw = Math.max(0, wrap.clientWidth - el.offsetWidth - MINI_PAD * 2), fh = Math.max(0, wrap.clientHeight - el.offsetHeight - MINI_PAD - top0);
    const l = Math.round(MINI_PAD + miniPos.x * fw) + 'px', t = Math.round(top0 + miniPos.y * fh) + 'px';
    if (el.style.left !== l) el.style.left = l;
    if (el.style.top !== t) el.style.top = t;
  }
  // giữ và kéo góc dưới phải (dấu kéo) để phóng to / thu nhỏ: tỉ lệ so với cỡ gốc lưu ở `hl-minimap-scale`
  // (0,6 lần đến vừa khung bản đồ), góc trên trái đứng yên
  const MINI_GRIP = 24, MINI_MIN = 0.6, MINI_MAX = 4;
  let miniScale = (() => { try { const v = parseFloat(localStorage.getItem('hl-minimap-scale')); return v >= MINI_MIN && v <= MINI_MAX ? v : 1; } catch (e) { return 1; } })();
  const miniOnGrip = (el, x, y) => { const r = el.getBoundingClientRect(); return r.right - x <= MINI_GRIP && r.bottom - y <= MINI_GRIP; };
  let miniDrag = null, miniNoClick = false;
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('#mini-map');
    if (!el || e.button > 0) return;
    const r = el.getBoundingClientRect();
    miniDrag = { el, id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, moved: false,
      resize: miniOnGrip(el, e.clientX, e.clientY), w0: el.offsetWidth, h0: el.offsetHeight, k0: miniScale };
    if (miniDrag.resize) e.preventDefault();
  });
  // chuột: đổi con trỏ khi ở góc kéo
  document.addEventListener('pointermove', (e) => {
    if (miniDrag || e.pointerType !== 'mouse') return;
    const el = e.target.closest && e.target.closest('#mini-map');
    if (el) el.style.cursor = miniOnGrip(el, e.clientX, e.clientY) ? 'nwse-resize' : '';
  });
  // đổi cỡ: giữ góc trên trái, tính lại vị trí tương đối theo cỡ mới
  function miniResize(d, e) {
    const wrap = d.el.parentElement;
    if (!wrap) return;
    const grow = Math.max((d.w0 + e.clientX - d.sx) / d.w0, (d.h0 + e.clientY - d.sy) / d.h0);
    const fit = Math.min((wrap.clientWidth - MINI_PAD * 2) / d.w0, (wrap.clientHeight - MINI_PAD - (MINI_PAD + hudPx)) / d.h0) * d.k0;
    const k = Math.max(MINI_MIN, Math.min(MINI_MAX, fit, d.k0 * grow));
    if (Math.abs(k - miniScale) < 0.005) return;
    const left = d.el.offsetLeft, top = d.el.offsetTop;
    miniScale = k;
    const nw = Math.round(d.w0 / d.k0 * k), nh = Math.round(d.h0 / d.k0 * k);
    d.el.style.width = nw + 'px'; d.el.style.height = nh + 'px';
    const top0 = MINI_PAD + hudPx;
    const fw = wrap.clientWidth - nw - MINI_PAD * 2, fh = wrap.clientHeight - nh - MINI_PAD - top0;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    miniPos = { x: fw > 0 ? clamp01((left - MINI_PAD) / fw) : 0, y: fh > 0 ? clamp01((top - top0) / fh) : 0 };
    miniPlace(d.el);
    draw();
  }
  document.addEventListener('pointermove', (e) => {
    const d = miniDrag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    if (!d.moved) { d.moved = true; d.el.classList.add('dragging'); try { d.el.setPointerCapture(d.id); } catch (err) { /* bỏ qua */ } }
    if (d.resize) { miniResize(d, e); e.preventDefault(); return; }
    const wrap = d.el.parentElement;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const top0 = MINI_PAD + hudPx;
    const fw = Math.max(1, wrap.clientWidth - d.el.offsetWidth - MINI_PAD * 2), fh = Math.max(1, wrap.clientHeight - d.el.offsetHeight - MINI_PAD - top0);
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    miniPos = { x: clamp01((e.clientX - d.ox - wr.left - MINI_PAD) / fw), y: clamp01((e.clientY - d.oy - wr.top - top0) / fh) };
    miniPlace(d.el);
    e.preventDefault();
  });
  const miniEnd = (e) => {
    const d = miniDrag;
    if (!d || e.pointerId !== d.id) return;
    miniDrag = null;
    if (!d.moved) return;
    d.el.classList.remove('dragging');
    miniNoClick = true;
    setTimeout(() => { miniNoClick = false; }, 300);
    try { localStorage.setItem('hl-minimap-pos', JSON.stringify({ x: +miniPos.x.toFixed(3), y: +miniPos.y.toFixed(3) })); } catch (err) { /* bỏ qua */ }
    if (d.resize) { try { localStorage.setItem('hl-minimap-scale', miniScale.toFixed(2)); } catch (err) { /* bỏ qua */ } }
  };
  document.addEventListener('pointerup', miniEnd);
  document.addEventListener('pointercancel', miniEnd);
  // vừa kéo xong thì nuốt cú click đi kèm (không mở bản đồ thế giới)
  // Ctrl / ⌘ + lăn chuột (chụm touchpad) và chụm hai ngón trên bản đồ → thu phóng tay
  document.addEventListener('wheel', (e) => {
    if ((!e.ctrlKey && !e.metaKey) || !e.target || e.target.id !== 'map-canvas') return;
    e.preventDefault();
    setUserZoom((zoomOn() ? zoom : userZ) * Math.exp(-e.deltaY * 0.0025));
  }, { passive: false });
  let mapPinch = null;
  const pinchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2 && e.target && e.target.id === 'map-canvas') mapPinch = { d: pinchDist(e.touches), z: zoomOn() ? zoom : userZ };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!mapPinch || e.touches.length !== 2) return;
    e.preventDefault();
    setUserZoom(mapPinch.z * pinchDist(e.touches) / mapPinch.d);
  }, { passive: false });
  document.addEventListener('touchend', (e) => { if (e.touches.length < 2) mapPinch = null; });

  document.addEventListener('click', (e) => {
    if (miniNoClick && e.target.closest && e.target.closest('#mini-map')) { miniNoClick = false; e.stopPropagation(); e.preventDefault(); }
  }, true);

  function miniMap(P, m, now, cx, cy) {
    const el = document.getElementById('mini-map');
    if (!el) return;
    const w = m.tiles[0].length, h = m.tiles.length, s = Math.max(2, Math.min(4, Math.floor(96 / Math.max(w, h * 1.4))));
    const dpr = DPR(), cw = Math.round(w * s * miniScale), ch = Math.round(h * s * miniScale);
    if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) { el.width = Math.round(cw * dpr); el.height = Math.round(ch * dpr); }
    if (el.style.width !== cw + 'px') { el.style.width = cw + 'px'; el.style.height = ch + 'px'; }
    if (!miniDrag) miniPlace(el);
    const g = el.getContext('2d');
    g.setTransform(dpr * cw / (w * s), 0, 0, dpr * ch / (h * s), 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(miniBase(m, P.pos.map), 0, 0, w * s, h * s);
    const dot = (x, y, col, r) => { g.fillStyle = col; g.fillRect(x * s + s / 2 - r, y * s + s / 2 - r, r * 2, r * 2); };
    for (const n of m.npcs || []) dot(n.at[0], n.at[1], '#8fe08a', Math.max(1, s / 2));
    for (const p of m.portals || []) dot(p.at[0], p.at[1], '#c49bff', Math.max(1.2, s / 2));
    if (world.map === P.pos.map) for (const q of world.monsters || []) dot(q.x, q.y, q.boss ? '#ffd24a' : q.gold ? '#ffe08a' : '#ef5a4a', Math.max(1, s / 2.4));
    const blink = 0.6 + 0.4 * Math.sin(now / 200);
    // G2: trùm thế giới, Vương Miện (to, nhấp nháy); người chơi khác: hồng (khác quái đỏ, NPC xanh lá, cổng tím),
    // đồng đội tổ đội vàng chanh, người bang mình xanh dương, người bang địch đỏ cam viền trắng
    if (m.worldBoss && boss.alive) dot(m.worldBoss[0], m.worldBoss[1], `rgba(255, 70, 50, ${blink})`, Math.max(2.5, s * 1.1));
    // Đồi Sáo Diều: Chim Lạc (đồng, to), Đàn Hạc (trắng), Mảnh Sao (vàng)
    if (m.kite) {
      if (skyEv.bird) dot(skyEv.bird.x, skyEv.bird.y, `rgba(240, 170, 70, ${blink})`, Math.max(2.5, s * 1.1));
      if (skyEv.flock) dot(skyEv.flock.x, skyEv.flock.y, 'rgba(255, 255, 255, 0.95)', Math.max(2, s * 0.9));
      for (const [sx, sy] of skyEv.stars) dot(sx, sy, `rgba(255, 230, 120, ${blink})`, Math.max(1.5, s * 0.7));
    }
    if (world.map === P.pos.map) {
      const crown = m.event === 'castle_siege' && (world.monsters || []).find((q) => q.kind === CS.crownKind);
      if (crown) dot(crown.x, crown.y, `rgba(255, 215, 90, ${blink})`, Math.max(2.5, s * 1.1));
      const bfm = bfHere(P);
      if (bfm) for (const p of bfm.pillars || []) dot(p.at[0], p.at[1], `rgba(${BF_COL(p.owner, bfm.side)}, ${blink})`, Math.max(2.5, s * 1.2));
      const rel = relations() || {}, party = rel.party || [];
      const r = Math.max(1.5, s / 1.6);
      for (const o of world.players || []) {
        if (o.id === userId) continue;
        const enemy = rel.enemy && o.tag === rel.enemy;
        const col = party.includes(o.id) ? '#d4ff3a' : enemy ? '#ff7a2a' : rel.tag && o.tag === rel.tag ? '#5aa9ff' : '#ff6ad5';
        // viền tối cho nổi trên nền
        dot(o.x, o.y, enemy ? '#ffffff' : 'rgba(10, 6, 14, 0.9)', r + 0.8);
        dot(o.x, o.y, col, r);
      }
    }
    dot(P.pos.x, P.pos.y, `rgba(255, 255, 255, ${blink})`, Math.max(1.5, s * 0.7));
    g.strokeStyle = 'rgba(255, 255, 255, 0.55)'; g.lineWidth = 1;
    g.strokeRect(cx / TILE * s + 0.5, cy / TILE * s + 0.5, VW() / TILE * s, VH() / TILE * s);
    // dấu kéo đổi cỡ ở góc dưới phải (vẽ theo px màn hình, không theo tỉ lệ)
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(12, 9, 16, 0.55)';
    g.beginPath(); g.moveTo(cw, ch - 16); g.lineTo(cw, ch); g.lineTo(cw - 16, ch); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(240, 207, 122, 0.9)'; g.lineWidth = 1.5;
    g.beginPath();
    for (const o of [4, 8, 12]) { g.moveTo(cw - o, ch - 2); g.lineTo(cw - 2, ch - o); }
    g.stroke();
  }

  // Động Bí Ẩn (D8): khe đá phát sáng tím — vết nứt sáng, hào quang nhấp nháy, hạt sáng bay ra
  function crackFx(px, py, t) {
    const st = image('tiles/stone');
    if (st.complete) ctx.drawImage(st, px, py, TILE, TILE);
    const k = t ? 0.7 + 0.3 * Math.sin(t / 300) : 1, cx0 = px + TILE / 2, cy0 = py + TILE / 2;
    const g = ctx.createRadialGradient(cx0, cy0, 1, cx0, cy0, TILE * 1.3);
    g.addColorStop(0, `rgba(190, 120, 255, ${0.55 * k})`); g.addColorStop(1, 'rgba(190, 120, 255, 0)');
    ctx.fillStyle = g; ctx.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);
    ctx.strokeStyle = `rgba(235, 210, 255, ${0.95 * k})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx0 - 2, py + 3); ctx.lineTo(cx0 + 3, py + 11); ctx.lineTo(cx0 - 3, py + 18); ctx.lineTo(cx0 + 2, py + 29); ctx.stroke();
    if (t) for (let i = 0; i < 4; i++) {
      const q = ((t / 1400) + i / 4) % 1;
      ctx.fillStyle = `rgba(220, 180, 255, ${0.9 * (1 - q)})`;
      ctx.fillRect(cx0 + Math.sin(i * 2.3 + t / 500) * 8 * q, cy0 - q * 22, 2, 2);
    }
  }
  // Động Bí Ẩn (D7): pha lê lấp lánh trên vách / cột, sương tím trôi sát đất, nước nhỏ giọt (âm thanh thưa)
  let dripAt = 0;
  function caveFx(t, m, cx, cy, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = (m.tiles[y] || '')[x];
        if ((c === 'R' || c === 'I') && rnd(x * 5 + 7, y * 3 + 1) < 0.35) {
          const px = x * TILE - cx, py = y * TILE - cy, k = Math.max(0, Math.sin(t / 600 + x * 1.9 + y * 2.7));
          const col = rnd(x, y) > 0.5 ? '180, 140, 255' : '120, 220, 255';
          ctx.fillStyle = `rgba(${col}, ${0.35 + 0.5 * k})`;
          const bx = px + 8 + rnd(x + 1, y) * 14, by = py + 6 + rnd(x, y + 1) * 14;
          ctx.beginPath(); ctx.moveTo(bx, by - 6); ctx.lineTo(bx + 3, by); ctx.lineTo(bx, by + 3); ctx.lineTo(bx - 3, by); ctx.closePath(); ctx.fill();
          if (k > 0.92) { ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; ctx.fillRect(bx - 0.5, by - 8, 1, 4); ctx.fillRect(bx - 2, by - 6.5, 4, 1); }
        }
      }
    }
    const vw = VW(), vh = VH();
    for (let i = 0; i < 7; i++) {
      const x = wrap(rnd(i, 1) * (vw + 200) + t * 0.01 * (1 + rnd(i, 2)) - cx, vw + 200) - 100, y = wrap(rnd(i, 3) * vh - cy, vh);
      const g = ctx.createRadialGradient(x, y, 4, x, y, 90);
      g.addColorStop(0, 'rgba(150, 90, 220, 0.14)'); g.addColorStop(1, 'rgba(150, 90, 220, 0)');
      ctx.fillStyle = g; ctx.fillRect(x - 90, y - 90, 180, 180);
    }
    if (t - dripAt > 5200 + rnd(Math.floor(t / 5000), 3) * 4000) { dripAt = t; if (window.Sound) window.Sound.play('drip'); }
  }

  // B1: Rừng Tre — ô cây vẽ thành bụi tre (3–4 thân có đốt, lá nhọn, lay theo gió)
  function bamboo(px, py, gx, gy, t) {
    const n = 3 + Math.floor(rnd(gx, gy) * 2);
    for (let i = 0; i < n; i++) {
      const bx = px + 5 + (i / n) * (TILE - 8) + rnd(gx + i, gy) * 4, h = TILE + 6 + rnd(gx, gy + i) * 10;
      const sw = t ? Math.sin(t / 800 + gx * 0.7 + i) * 2.5 : 0;
      const tx = bx + sw, ty = py + TILE - h;
      ctx.strokeStyle = i % 2 ? '#7aa83e' : '#8cbc48'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(bx, py + TILE); ctx.quadraticCurveTo(bx + sw * 0.3, py + TILE - h / 2, tx, ty); ctx.stroke();
      ctx.fillStyle = '#4f7428';
      for (let k = 0.25; k < 1; k += 0.25) ctx.fillRect(bx + sw * k * k - 1.6, py + TILE - h * k, 3.2, 1.2);
      ctx.fillStyle = 'rgba(120, 175, 60, 0.9)';
      for (let l = 0; l < 3; l++) {
        const a = -0.6 + l * 0.6 + (t ? Math.sin(t / 600 + l + i) * 0.15 : 0);
        ctx.save(); ctx.translate(tx, ty + l * 3); ctx.rotate(a + (l === 1 ? Math.PI : 0) * 0.15);
        ctx.beginPath(); ctx.ellipse(l === 1 ? -5 : 5, 0, 6, 1.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }
  }
  // ---------- Tứ Cực: cảnh riêng 4 cực, vẽ bằng code (DECISIONS "Tứ Cực: bản đồ đẹp") ----------
  // Lớp tĩnh (trời xa, đất, đường đá, bệ đài) dựng một lần vào canvas riêng; mỗi khung vẽ thêm phần động: cực quang / tia
  // chớp / dung nham / nắng, vòng phù văn quay quanh đài canh, cột sáng, vật cảnh theo cực.
  const POLE_SKY = 6;
  const POLE_ALTAR = [17, 13];
  const POLE_THEME = {
    bac: { sky: ['#030a1c', '#0b2a4a', '#2c6a86'], ground: ['#e8f3fb', '#bcd5e8'], spot: 'rgba(120, 160, 200, 0.18)', path: ['#a9c2d6', '#7f9bb2'], rune: '#9fd8ff', glow: '130, 205, 255', far: ['#7fa6c4', '#dbeefc'] },
    nam: { sky: ['#140303', '#4a0f07', '#b23a0e'], ground: ['#3a2723', '#221513'], spot: 'rgba(0, 0, 0, 0.22)', path: ['#2a2024', '#120c0e'], rune: '#ff9a4a', glow: '255, 120, 40', far: ['#1c0c0a', '#3a1610'] },
    tay: { sky: ['#2b1240', '#b35a3c', '#f6c06a'], ground: ['#e6c47e', '#c99d55'], spot: 'rgba(160, 110, 50, 0.16)', path: ['#c9aa7a', '#8f6f45'], rune: '#ffe28a', glow: '255, 215, 120', far: ['#c98a4e', '#e8b46c'] },
    dong: { sky: ['#0b1719', '#22403f', '#5f8273'], ground: ['#4a8a52', '#2d6239'], spot: 'rgba(20, 60, 30, 0.22)', path: ['#8aa592', '#556f5d'], rune: '#7dffc4', glow: '110, 255, 180', far: ['#2a4a45', '#4f7466'] },
  };
  const POLE_SKIP = { sky: 1, floor: 1, dirt: 1, grass: 1, flowers: 1, rock: 1, tree: 1, tree_autumn: 1, tree_dead: 1, stone: 1, dragon_statue: 1, lantern: 1 };
  // ---------- Làng vẽ bằng code (style "village", DECISIONS "Làng vẽ lại bằng code") ----------
  // Nền tĩnh (cỏ, đường đất liền mạch, quảng trường lát đá, hồ sen có bờ, nhà mái ngói / mái rạ, bóng cây) vẽ một lần vào
  // canvas đệm rồi dán mỗi khung; các ô cảnh khác (cây, cổng, đèn lồng, giếng, cột cờ…) vẫn vẽ bằng hình ô như cũ.
  const VILLAGE_SKIP = { floor: 1, grass: 1, dirt: 1, flowers: 1, brick: 1, door: 1, water: 1, lotus: 1, pier_h: 1, pier_v: 1, rock: 1 };
  const villageCache = new Map();
  function villageLayer(m) {
    let c = villageCache.get(m.id || m.name);
    if (c) return c;
    const T = TILE, Wt = m.tiles[0].length, Ht = m.tiles.length, W = Wt * T, H = Ht * T;
    c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), r = (i, k) => rnd(i, k + 400);
    const at = (x, y) => (x < 0 || y < 0 || x >= Wt || y >= Ht ? 'T' : m.tiles[y][x]);
    const kindAt = (x, y) => WORLD.legend[at(x, y)];
    const isDirt = (x, y) => { const k = kindAt(x, y); return k === 'dirt' || k === 'arch' || k === 'portal' || k === 'fountain' || k === 'pier_h' || k === 'pier_v'; };
    const isWater = (x, y) => { const k = kindAt(x, y); return k === 'water' || k === 'lotus' || k === 'pier_h' || k === 'pier_v'; };
    // quảng trường: vùng đường đất quanh giếng (ô F) lát đá
    let fx0 = -1, fy0 = -1;
    m.tiles.forEach((row, y) => { const i = row.indexOf('F'); if (i >= 0) { fx0 = i; fy0 = y; } });
    const plaza = (x, y) => fx0 >= 0 && Math.abs(x - fx0) <= 3 && Math.abs(y - fy0) <= 2 && isDirt(x, y);

    // 1. cỏ: nền xanh + mảng loang sáng / tối + nét cỏ
    g.fillStyle = '#4f8a3a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < Wt * Ht * 3; i++) {
      const x = r(i, 1) * W, y = r(i, 2) * H, rr = 10 + r(i, 3) * 26, k = r(i, 4);
      g.fillStyle = k < 0.5 ? `rgba(110, 160, 70, ${0.10 + k * 0.12})` : `rgba(40, 80, 35, ${0.06 + (k - 0.5) * 0.14})`;
      g.beginPath(); g.ellipse(x, y, rr, rr * 0.7, r(i, 5) * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < Wt * Ht * 14; i++) {
      const x = r(i, 6) * W, y = r(i, 7) * H, k = r(i, 8);
      g.strokeStyle = k < 0.5 ? 'rgba(140, 190, 90, 0.55)' : 'rgba(35, 70, 30, 0.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (k - 0.5) * 3, y - 3 - k * 3); g.stroke();
    }

    // 2. hồ sen: bờ đá + nước, các ô nước nối liền bằng hình tròn chồng nhau
    const blob = (rad, col) => {
      g.fillStyle = col;
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isWater(x, y)) {
        g.beginPath(); g.arc(x * T + T / 2, y * T + T / 2, rad, 0, Math.PI * 2); g.fill();
        if (isWater(x + 1, y)) g.fillRect(x * T + T / 2, y * T + T / 2 - rad, T, rad * 2);
        if (isWater(x, y + 1)) g.fillRect(x * T + T / 2 - rad, y * T + T / 2, rad * 2, T);
        if (isWater(x + 1, y) && isWater(x, y + 1) && isWater(x + 1, y + 1)) g.fillRect(x * T + T / 2, y * T + T / 2, T, T);
      }
    };
    blob(T * 0.72, '#8a7a62'); blob(T * 0.64, '#b7a789'); blob(T * 0.56, '#2f6f7a');
    // nước: sâu ở giữa, vệt sáng
    g.save(); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 40; i++) { const x = r(i, 21) * W, y = r(i, 22) * H; g.fillStyle = `rgba(20, 60, 75, ${0.25 + r(i, 23) * 0.2})`; g.beginPath(); g.ellipse(x, y, 20, 10, 0, 0, Math.PI * 2); g.fill(); }
    g.restore();
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y), px = x * T, py = y * T;
      if (k === 'water' || k === 'lotus') {
        g.strokeStyle = 'rgba(200, 235, 240, 0.35)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(px + 6 + r(x, y) * 8, py + 10); g.lineTo(px + 16 + r(x, y) * 8, py + 10); g.stroke();
      }
      if (k === 'lotus') {
        // lá sen + hoa hồng
        for (let j = 0; j < 3; j++) {
          const lx = px + 8 + r(x * 5 + j, y) * 16, ly = py + 8 + r(x + j, y * 3) * 16, lr = 5 + r(j, x + y) * 3;
          g.fillStyle = '#3e8c4a'; g.beginPath(); g.arc(lx, ly, lr, 0.3, Math.PI * 2); g.lineTo(lx, ly); g.fill();
          g.strokeStyle = '#2c6b37'; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + lr * 0.8, ly); g.stroke();
        }
        const hx = px + 16, hy = py + 14;
        for (let j = 0; j < 6; j++) { const a = j / 6 * Math.PI * 2; g.fillStyle = j % 2 ? '#f3a6c3' : '#e7739e'; g.beginPath(); g.ellipse(hx + Math.cos(a) * 3, hy + Math.sin(a) * 3, 3.2, 1.8, a, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#f7d65a'; g.beginPath(); g.arc(hx, hy, 1.6, 0, Math.PI * 2); g.fill();
      }
    }

    // 3. đường đất liền mạch, bo góc, viền tối mép; quảng trường lát đá
    const dirtCol = '#a98455', dirtEdge = '#7d5f3a';
    const road = (pad, col) => {
      g.fillStyle = col;
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isDirt(x, y) && !isWater(x, y)) {
        const px = x * T, py = y * T, rr = 9;
        const L = isDirt(x - 1, y), R = isDirt(x + 1, y), U = isDirt(x, y - 1), D = isDirt(x, y + 1);
        g.beginPath();
        g.roundRect(px - (L ? 1 : pad), py - (U ? 1 : pad), T + (L ? 1 : pad) + (R ? 1 : pad), T + (U ? 1 : pad) + (D ? 1 : pad),
          [!L && !U ? rr : 0, !R && !U ? rr : 0, !R && !D ? rr : 0, !L && !D ? rr : 0]);
        g.fill();
      }
    };
    road(-1, dirtEdge); road(-3, dirtCol);
    // đất: lốm đốm, sỏi, vệt bánh xe
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isDirt(x, y) && !isWater(x, y) && !plaza(x, y)) {
      const px = x * T, py = y * T;
      for (let j = 0; j < 7; j++) { const k = r(x * 31 + j, y * 17); g.fillStyle = k < 0.5 ? 'rgba(200, 165, 110, 0.5)' : 'rgba(110, 80, 45, 0.45)'; g.beginPath(); g.ellipse(px + 4 + r(x + j, y * 7) * 24, py + 4 + r(x * 3, y + j) * 24, 1.2 + k * 2, 1 + k * 1.2, 0, 0, Math.PI * 2); g.fill(); }
      if (r(x, y * 5) < 0.4) { g.fillStyle = '#c9b69a'; g.beginPath(); g.ellipse(px + 6 + r(x, y) * 20, py + 8 + r(y, x) * 18, 2.2, 1.6, 0, 0, Math.PI * 2); g.fill(); }
    }
    // quảng trường: đá xám xếp hàng lệch nhau, mạch tối
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (plaza(x, y)) {
      const px = x * T, py = y * T;
      g.fillStyle = '#9b958a'; g.fillRect(px - 1, py - 1, T + 2, T + 2);
      for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
        const sx = px + col * 14 + (row % 2) * 7 + 1, sy = py + row * 8 + 1, k = r(x * 9 + col + row * 3, y * 11 + row);
        g.fillStyle = `rgb(${150 + k * 40}, ${144 + k * 38}, ${132 + k * 34})`;
        g.beginPath(); g.roundRect(Math.max(px, sx), sy, Math.min(px + T, sx + 13) - Math.max(px, sx), 7, 1.5); g.fill();
      }
    }
    if (fx0 >= 0) {
      // vòng đá tròn quanh giếng
      const ox = fx0 * T + T / 2, oy = fy0 * T + T / 2;
      g.strokeStyle = 'rgba(80, 74, 66, 0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(ox, oy, T * 1.35, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(200, 192, 176, 0.5)'; g.lineWidth = 1; g.beginPath(); g.arc(ox, oy, T * 1.35 + 2, 0, Math.PI * 2); g.stroke();
    }
    // cỏ lấn mép đường
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isDirt(x, y) && !plaza(x, y) && !isWater(x, y)) {
      const px = x * T, py = y * T;
      [[0, -1, px, py, T, 0], [0, 1, px, py + T, T, 0], [-1, 0, px, py, 0, T], [1, 0, px + T, py, 0, T]].forEach(([dx, dy, sx, sy, lw, lh], s) => {
        if (isDirt(x + dx, y + dy)) return;
        for (let j = 0; j < 5; j++) {
          const f = r(x * 13 + j + s * 7, y * 5 + s), bx = sx + lw * f, by = sy + lh * f;
          g.strokeStyle = 'rgba(70, 120, 45, 0.9)'; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - dx * 4 + (f - 0.5) * 2, by - dy * 4 - (dy ? 0 : 2)); g.stroke();
        }
      });
    }

    // 4. cầu gỗ qua hồ (ô E / B)
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y); if (k !== 'pier_h' && k !== 'pier_v') continue;
      const px = x * T, py = y * T, h = k === 'pier_h';
      g.fillStyle = 'rgba(0, 0, 0, 0.25)'; g.fillRect(px + (h ? 0 : 7), py + (h ? 9 : 2), h ? T : 20, h ? 18 : T);
      for (let j = 0; j < 6; j++) {
        g.fillStyle = j % 2 ? '#8b5e34' : '#9d6b3d';
        if (h) g.fillRect(px + j * 5.4, py + 6, 5, 20); else g.fillRect(px + 5, py + j * 5.4, 22, 5);
      }
      g.fillStyle = '#5e3c1e';
      if (h) { g.fillRect(px, py + 4, T, 2.5); g.fillRect(px, py + 25, T, 2.5); } else { g.fillRect(px + 3, py, 2.5, T); g.fillRect(px + 26, py, 2.5, T); }
    }

    // 5. hoa: khóm hoa nhiều màu trên ô hoa
    const petals = ['#f4d35e', '#f28fb0', '#ffffff', '#e86a5a', '#b48ef0'];
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (kindAt(x, y) === 'flowers') {
      for (let j = 0; j < 7; j++) {
        const fx = x * T + 4 + r(x * 7 + j, y) * 24, fy = y * T + 4 + r(x, y * 7 + j) * 24;
        g.strokeStyle = '#2f6b2c'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, fy + 4); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = petals[Math.floor(r(j, x + y * 3) * petals.length)];
        g.beginPath(); g.arc(fx, fy, 2.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#f9e9a8'; g.fillRect(fx - 0.5, fy - 0.5, 1, 1);
      }
    }

    // 6. bóng đổ dưới cây, đá, cột
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y);
      if (k === 'tree' || k === 'tree_autumn' || k === 'tree_dead' || k === 'rock' || k === 'column' || k === 'dragon_statue') {
        g.fillStyle = 'rgba(15, 30, 10, 0.32)'; g.beginPath(); g.ellipse(x * T + T / 2 + 3, y * T + T - 4, T * 0.42, T * 0.17, 0, 0, Math.PI * 2); g.fill();
      }
    }

    // tảng đá phủ rêu (ô R)
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (kindAt(x, y) === 'rock') {
      const px = x * T, py = y * T;
      [[16, 20, 12, 9], [8, 22, 7, 5], [25, 23, 6, 4.5]].forEach(([ox, oy, rx, ry], j) => {
        const sg = g.createRadialGradient(px + ox - rx * 0.4, py + oy - ry * 0.6, 1, px + ox, py + oy, rx * 1.2);
        sg.addColorStop(0, '#b9b4a8'); sg.addColorStop(0.6, '#8a857a'); sg.addColorStop(1, '#5e5a52');
        g.fillStyle = sg; g.beginPath(); g.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(90, 140, 60, 0.75)'; g.beginPath(); g.ellipse(px + ox - rx * 0.2, py + oy - ry * 0.55, rx * 0.55, ry * 0.35, -0.2, 0, Math.PI * 2); g.fill();
        if (!j) { g.strokeStyle = 'rgba(50, 46, 40, 0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + ox - 2, py + oy - 4); g.lineTo(px + ox + 2, py + oy + 2); g.lineTo(px + ox + 1, py + oy + 6); g.stroke(); }
      });
    }

    // 7. nhà: mỗi khối ô gạch (#) + cửa (D) là một căn nhà kiểu Việt (tường vôi vàng, cột gỗ, mái ngói / mái rạ, đầu đao)
    const seen = new Set();
    let hi = 0;
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y);
      if ((k !== 'brick' && k !== 'door') || seen.has(x + ',' + y)) continue;
      let x1 = x; while (['brick', 'door'].includes(kindAt(x1 + 1, y))) x1++;
      let y1 = y; while (['brick', 'door'].includes(kindAt(x, y1 + 1))) y1++;
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) seen.add(xx + ',' + yy);
      let door = null;
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) if (kindAt(xx, yy) === 'door') door = [xx, yy];
      const thatch = hi % 3 === 2;
      villageHouse(g, x * T, y * T, (x1 - x + 1) * T, (y1 - y + 1) * T, door && [door[0] * T, door[1] * T], hi++, r);
      // chum nước cạnh nhà (ô cỏ bên phải hàng dưới), nhà mái rạ thêm đống rơm bên trái
      const side = [[x1 + 1, y1, 'jar'], [x - 1, y1, thatch ? 'hay' : null]];
      for (const [sx, sy, what] of side) {
        if (!what || !['grass', 'floor'].includes(kindAt(sx, sy))) continue;
        const px = sx * T, py = sy * T;
        if (what === 'jar') {
          [[10, 22, 7], [21, 25, 5]].forEach(([ox, oy, rr]) => {
            g.fillStyle = 'rgba(10, 25, 8, 0.3)'; g.beginPath(); g.ellipse(px + ox + 2, py + oy + rr - 1, rr, rr * 0.35, 0, 0, Math.PI * 2); g.fill();
            const jg = g.createRadialGradient(px + ox - rr * 0.4, py + oy - rr * 0.3, 1, px + ox, py + oy, rr * 1.1);
            jg.addColorStop(0, '#b0704a'); jg.addColorStop(1, '#5d3220');
            g.fillStyle = jg; g.beginPath(); g.ellipse(px + ox, py + oy, rr, rr * 0.95, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#3b2012'; g.beginPath(); g.ellipse(px + ox, py + oy - rr * 0.8, rr * 0.55, rr * 0.22, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(80, 140, 160, 0.8)'; g.beginPath(); g.ellipse(px + ox, py + oy - rr * 0.78, rr * 0.4, rr * 0.14, 0, 0, Math.PI * 2); g.fill();
          });
        } else {
          g.fillStyle = 'rgba(10, 25, 8, 0.3)'; g.beginPath(); g.ellipse(px + 18, py + 28, 13, 4, 0, 0, Math.PI * 2); g.fill();
          const hg = g.createLinearGradient(0, py + 6, 0, py + 28); hg.addColorStop(0, '#f0d27a'); hg.addColorStop(1, '#b8892f');
          g.fillStyle = hg; g.beginPath(); g.moveTo(px + 4, py + 28); g.quadraticCurveTo(px + 6, py + 6, px + 16, py + 5); g.quadraticCurveTo(px + 28, py + 6, px + 29, py + 28); g.closePath(); g.fill();
          g.fillStyle = '#6b4424'; g.fillRect(px + 15.5, py + 1, 1.5, 6);
          for (let j = 0; j < 30; j++) { const hx = px + 7 + r(j + sx, sy) * 20, hy = py + 9 + r(sy + j, sx) * 17; g.strokeStyle = r(j, 9) < 0.5 ? 'rgba(255, 240, 180, 0.6)' : 'rgba(130, 90, 30, 0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 1.5, hy + 4); g.stroke(); }
        }
      }
    }
    villageCache.set(m.id || m.name, c);
    return c;
  }
  // một căn nhà: ô (bx, by) rộng w cao h px; cửa ở ô door; kiểu mái theo thứ tự (ngói đỏ / ngói nâu / rạ)
  function villageHouse(g, bx, by, w, h, door, i, r) {
    const thatch = i % 3 === 2;
    const roofCol = thatch ? ['#d9b45a', '#b88d3a', '#8a6526'] : i % 3 === 0 ? ['#c4573a', '#9e3f27', '#6e2a1a'] : ['#a8563c', '#7f3d29', '#55281a'];
    const wallTop = by + h * 0.42, eave = 6;
    // bóng nhà
    g.fillStyle = 'rgba(10, 25, 8, 0.35)'; g.beginPath(); g.roundRect(bx + 4, by + h - 6, w + 4, 10, 5); g.fill();
    // tường vôi vàng + chân tường đá
    const wg = g.createLinearGradient(0, wallTop, 0, by + h);
    wg.addColorStop(0, '#efdcae'); wg.addColorStop(1, '#d9c08a');
    g.fillStyle = wg; g.fillRect(bx + 4, wallTop, w - 8, by + h - wallTop - 2);
    g.fillStyle = '#8f8576'; g.fillRect(bx + 3, by + h - 6, w - 6, 5);
    g.fillStyle = 'rgba(255,255,255,0.15)'; for (let j = 0; j < 4; j++) g.fillRect(bx + 4, by + h - 6 + j, w - 8, 0.5);
    // cột gỗ hai bên + giữa
    g.fillStyle = '#6b4424';
    [bx + 4, bx + w - 9].forEach((cx) => g.fillRect(cx, wallTop, 5, by + h - wallTop - 4));
    // cửa gỗ hai cánh
    if (door) {
      const dx = door[0] + 6, dy = Math.max(wallTop + 4, door[1] + 4), dw = 20, dh = by + h - 6 - dy;
      g.fillStyle = '#4a2c14'; g.fillRect(dx - 2, dy - 2, dw + 4, dh + 2);
      const dg = g.createLinearGradient(dx, 0, dx + dw, 0); dg.addColorStop(0, '#8a5a2e'); dg.addColorStop(1, '#6d4321');
      g.fillStyle = dg; g.fillRect(dx, dy, dw, dh);
      g.strokeStyle = '#3d2410'; g.lineWidth = 1; g.beginPath(); g.moveTo(dx + dw / 2, dy); g.lineTo(dx + dw / 2, dy + dh); g.stroke();
      for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(dx, dy + dh * j / 4); g.lineTo(dx + dw, dy + dh * j / 4); g.stroke(); }
      g.fillStyle = '#e2b955'; g.fillRect(dx + dw / 2 - 3, dy + dh / 2, 1.5, 2); g.fillRect(dx + dw / 2 + 1.5, dy + dh / 2, 1.5, 2);
      // cửa sổ chấn song hai bên cửa
      [[bx + 11, door[0] - 2], [door[0] + TILE + 2, bx + w - 11]].forEach(([a, b]) => {
        if (b - a < 12) return;
        const ww = Math.min(16, b - a), wx = a + (b - a - ww) / 2, wy = wallTop + 7;
        g.fillStyle = '#4a2c14'; g.fillRect(wx - 1.5, wy - 1.5, ww + 3, 13);
        g.fillStyle = '#2a1d14'; g.fillRect(wx, wy, ww, 10);
        g.fillStyle = '#b07a42'; for (let s = 2; s < ww; s += 3.5) g.fillRect(wx + s, wy, 1.4, 10);
      });
    }
    // mái: hình thang, hai đầu đao cong vút, hàng ngói
    const top = by - 10, base = wallTop + 4, L = bx - eave, R = bx + w + eave;
    const rg = g.createLinearGradient(0, top, 0, base);
    rg.addColorStop(0, roofCol[0]); rg.addColorStop(1, roofCol[1]);
    g.fillStyle = rg;
    g.beginPath();
    g.moveTo(L - 4, base - 8);
    g.quadraticCurveTo(L + 4, base + 2, L + 14, base);
    g.lineTo(R - 14, base);
    g.quadraticCurveTo(R - 4, base + 2, R + 4, base - 8);
    g.lineTo(R - 16, top + 4);
    g.lineTo(L + 16, top + 4);
    g.closePath(); g.fill();
    // hàng ngói / sợi rạ
    g.save(); g.clip();
    if (thatch) {
      for (let j = 0; j < 140; j++) { const x = L + r(j + i * 50, 1) * (R - L), y = top + r(j + i * 50, 2) * (base - top); g.strokeStyle = r(j, 3) < 0.5 ? 'rgba(255, 230, 150, 0.45)' : 'rgba(110, 80, 30, 0.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 7); g.stroke(); }
    } else {
      for (let y = top + 8; y < base; y += 5) {
        g.fillStyle = 'rgba(0, 0, 0, 0.22)'; g.fillRect(L - 8, y, R - L + 16, 1.2);
        g.fillStyle = 'rgba(255, 210, 170, 0.18)'; g.fillRect(L - 8, y + 1.2, R - L + 16, 0.8);
        for (let x = L - 8 + ((y / 5) % 2) * 3; x < R + 8; x += 6) { g.fillStyle = 'rgba(0, 0, 0, 0.14)'; g.fillRect(x, y - 4, 0.9, 4); }
      }
    }
    g.restore();
    // bờ nóc + hai đầu đao
    g.fillStyle = roofCol[2]; g.fillRect(L + 14, top + 1, R - L - 28, 4);
    g.strokeStyle = roofCol[2]; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(L + 16, top + 3); g.quadraticCurveTo(L + 8, top + 2, L + 6, top - 5); g.stroke();
    g.beginPath(); g.moveTo(R - 16, top + 3); g.quadraticCurveTo(R - 8, top + 2, R - 6, top - 5); g.stroke();
    if (!thatch) { g.fillStyle = '#e8c35a'; g.beginPath(); g.arc((L + R) / 2, top + 3, 2.6, 0, Math.PI * 2); g.fill(); }
    // viền mép mái
    g.strokeStyle = 'rgba(0, 0, 0, 0.35)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(L - 4, base - 8); g.quadraticCurveTo(L + 4, base + 2, L + 14, base); g.lineTo(R - 14, base); g.quadraticCurveTo(R - 4, base + 2, R + 4, base - 8); g.stroke();
    g.lineCap = 'butt';
  }

  // ---------- Vùng tự do vẽ bằng code (style "wild", DECISIONS "Vùng tự do vẽ lại bằng code") ----------
  // Giống Làng: nền, đường, hồ (nước / dung nham / băng / bùn / hư không), đá, tường vẽ một lần vào canvas đệm theo bảng màu
  // từng bản đồ; cây, cột, bia đá, cổng vẫn vẽ bằng hình ô.
  const WILD_SKIP = { floor: 1, grass: 1, dirt: 1, flowers: 1, water: 1, rock: 1, brick: 1, stone: 1, deep_water: 1, lotus: 1, pier_h: 1, pier_v: 1, boat: 1, mangrove: 1 };
  const WILD_OWN = { village: 1, pole: 1, sea: 1 };
  // ground: nền [chính, sáng, tối]; tex: hoa văn nền; path: đường [viền, nền, đốm]; pool: hồ; rock: đá [sáng, giữa, tối, phủ];
  // wall: tường [sáng, giữa, tối]
  const WILD_THEME = {
    realm_01: { ground: ['#b8693e', '#d38a55', '#8c4a2a'], tex: 'sand', path: ['#8a4a2a', '#d99a68', '#a86a40'], pool: 'lava', rock: ['#d98a5c', '#a5532f', '#5f2a16', null], wall: ['#b06a42', '#7d4428', '#4a2414'] },
    realm_02: { ground: ['#d9e6f0', '#f4f9fd', '#a9bfd2'], tex: 'snow', path: ['#8fa6bb', '#b8cad9', '#7f95aa'], pool: 'ice', rock: ['#e9f6ff', '#9fcbe8', '#4f7fa6', 'crystal'], wall: ['#c9dbe8', '#8ea9bf', '#58728a'] },
    realm_03: { ground: ['#3f7d44', '#5a9a55', '#2b5c33'], tex: 'grass', path: ['#5e4730', '#8a6a45', '#4a3622'], pool: 'water', rock: ['#a8aaa0', '#7b7e74', '#4f524a', 'moss'], wall: ['#8c8c80', '#66665c', '#3f3f38'] },
    realm_04: { ground: ['#3b5233', '#506b40', '#263a24'], tex: 'bog', path: ['#3a3020', '#5a4a30', '#2a2216'], pool: 'bog', rock: ['#7f8a6a', '#5a634a', '#363d2c', 'moss'], wall: ['#6a705a', '#4c5240', '#2e3226'] },
    realm_05: { ground: ['#8b9455', '#a8ae6a', '#646c3a'], tex: 'steppe', path: ['#6e6a5c', '#948e7a', '#57534a'], pool: 'water', rock: ['#b7b2a6', '#858075', '#55514a', null], wall: ['#9a958a', '#716c62', '#46423c'] },
    realm_06: { ground: ['#cfa85e', '#e6c47e', '#a07c3a'], tex: 'sand', path: ['#8a6a30', '#e0c88a', '#b89a58'], pool: 'water', paved: true, rock: ['#f0d58e', '#c79b48', '#7a5a22', null], wall: ['#e8c47a', '#b08638', '#6e4c18'] },
    realm_07: { ground: ['#241c33', '#33284a', '#140f1f'], tex: 'void', path: ['#3a2f55', '#4d4170', '#2a2140'], pool: 'void', rock: ['#9b86c9', '#5f4c8a', '#2e2448', 'crystal'], wall: ['#4d4466', '#352e4a', '#1e1a2c'] },
    realm_08: { ground: ['#3a2b27', '#4c3a33', '#221816'], tex: 'ash', path: ['#1c1412', '#2e2220', '#140e0c'], pool: 'lava', rock: ['#5a4a46', '#3a2e2b', '#1c1513', 'ember'], wall: ['#3d3236', '#272024', '#141014'] },
    realm_09: { ground: ['#4a4f45', '#5c6255', '#33372f'], tex: 'grave', path: ['#4f4b45', '#6b665d', '#3c3934'], pool: 'bog', paved: true, rock: ['#8a8a84', '#63635d', '#3c3c38', 'moss'], wall: ['#76786e', '#55574f', '#33352f'] },
    realm_10: { ground: ['#4a3d6b', '#62558a', '#302650'], tex: 'void', path: ['#8a7bb8', '#b2a6dd', '#6f61a0'], pool: 'void', rock: ['#f0c8ff', '#b07ae0', '#5a3290', 'crystal'], wall: ['#7a6aa8', '#564880', '#332a55'] },
  };
  // các bản đồ còn lại (DECISIONS "Mọi bản đồ vẽ lại bằng code"): mỗi nhóm một bảng màu; keep: loại ô vẫn vẽ bằng hình ô
  const WILD_FAM = {
    green: { ground: ['#4f8a3a', '#6ea24f', '#35662c'], tex: 'grass', path: ['#7d5f3a', '#a98455', '#6e5232'], pool: 'water', rock: ['#b9b4a8', '#8a857a', '#5e5a52', 'moss'], wall: ['#a09a8a', '#7a7466', '#4e4a40'] },
    meadow: { ground: ['#5d9a40', '#80b95a', '#3f7430'], tex: 'grass', path: ['#86663e', '#b38e5c', '#76583a'], pool: 'water', rock: ['#bdb8ac', '#8e897e', '#625e56', 'moss'], wall: ['#a09a8a', '#7a7466', '#4e4a40'] },
    deep: WILD_THEME.realm_03,
    camp: { ground: ['#8a6a45', '#a3835a', '#6a4e30'], tex: 'dirt', path: ['#5e4630', '#bfa070', '#8a6a45'], pool: 'water', rock: ['#c9a77a', '#9a7a52', '#5e4630', null], wall: ['#a0703e', '#7a5028', '#4a2e14'] },
    ant: { ground: ['#9a5a3a', '#b8754e', '#6e3a22'], tex: 'dirt', path: ['#6a3820', '#c98a5e', '#9a5a3a'], pool: 'water', rock: ['#c9805a', '#9a5434', '#5e2c18', null], wall: ['#a0603e', '#7a4028', '#4a2414'] },
    swamp: WILD_THEME.realm_04,
    mist: { ground: ['#3e5a48', '#557a60', '#28402f'], tex: 'bog', path: ['#3a3424', '#5e5238', '#2c2618'], pool: 'bog', rock: ['#8a9480', '#646c5a', '#3c4236', 'moss'], wall: ['#6a705a', '#4c5240', '#2e3226'] },
    rocky: { ground: ['#7d7a70', '#99958a', '#5a574f'], tex: 'rocky', path: ['#5a5650', '#a8a294', '#7a766c'], pool: 'water', rock: ['#c2bdb1', '#8f8a80', '#55514a', null], wall: ['#9a958a', '#716c62', '#46423c'] },
    snow: WILD_THEME.realm_02,
    temple: { ground: ['#6f7d5e', '#8a9874', '#505c42'], tex: 'grass', path: ['#6a6458', '#b0a896', '#8a8474'], pool: 'water', paved: true, rock: ['#b7b2a6', '#858075', '#55514a', 'moss'], wall: ['#a89a80', '#7e705a', '#4e4434'] },
    grave: WILD_THEME.realm_09,
    ghost: { ground: ['#4a4658', '#5e5a70', '#302d3c'], tex: 'grave', path: ['#3c3848', '#6a6480', '#4e4a60'], pool: 'void', rock: ['#a49cc0', '#756e90', '#46405a', null], wall: ['#6e6880', '#4e4a60', '#2e2c3a'] },
    cave: { ground: ['#3e3a3a', '#524c4a', '#262222'], tex: 'cave', path: ['#2a2624', '#5a524c', '#3e3834'], pool: 'water', rock: ['#8a807a', '#5e5652', '#322c2a', null], wall: ['#5e5652', '#443e3a', '#26221f'] },
    furnace: WILD_THEME.realm_08,
    abyss: { ground: ['#3a1e22', '#4e2a2e', '#220f12'], tex: 'ash', path: ['#1c0e10', '#3a2226', '#140a0c'], pool: 'lava', rock: ['#6a4a4e', '#46282c', '#1e1012', 'ember'], wall: ['#5a3a3e', '#3e2428', '#1e1012'] },
    castle: { ground: ['#5a5450', '#6e6862', '#3e3a36'], tex: 'flag', path: ['#4a4440', '#7a746c', '#5a544e'], pool: 'water', rock: ['#a09a90', '#76706a', '#46423e', null], wall: ['#8a847a', '#625c54', '#3a3632'] },
    dojo: { ground: ['#a8774a', '#c08c5a', '#7e5632'], tex: 'wood', path: ['#7e5632', '#c08c5a', '#a8774a'], pool: 'water', rock: ['#b9b4a8', '#8a857a', '#5e5a52', null], wall: ['#8a5a32', '#6a4224', '#3e2614'] },
  };
  const famOf = (f, ids, extra) => ids.split(' ').forEach((id) => { WILD_THEME[id] = extra ? { ...WILD_FAM[f], ...extra } : WILD_FAM[f]; });
  famOf('green', 'ho_ty_thi doi_sao_dieu chien_truong chien_truong_1 chien_truong_2 chien_truong_3 phap_truong vn_cho_noi vn_dong_bang');
  famOf('green', 'vn_lang_chai', { houses: true });
  famOf('green', 'vn_ruong_bac_thang', { keep: { water: 1 } });
  famOf('meadow', 'side_01 side_05');
  famOf('deep', 'forest_1 forest_2 side_06 side_10 vn_rung_tre');
  famOf('camp', 'camp_1 camp_2');
  famOf('ant', 'side_11 side_15');
  famOf('swamp', 'swamp_1 swamp_2');
  famOf('mist', 'side_16 side_20');
  famOf('rocky', 'mountain_1 mountain_2 side_41 side_45');
  famOf('snow', 'side_21 side_25');
  famOf('temple', 'vn_den_co');
  famOf('grave', 'graveyard_1 graveyard_2 side_31 side_35');
  famOf('ghost', 'side_26 side_30');
  famOf('cave', 'lair_1 lair_2 vn_dong_bi_an');
  famOf('furnace', 'side_36 side_40');
  famOf('abyss', 'side_46 side_50');
  famOf('castle', 'castle_siege chaos_castle chaos_castle_1 chaos_castle_2 chaos_castle_3 chaos_castle_4 chaos_castle_5 altar');
  famOf('dojo', 'vo_duong');
  const wildCache = new Map();
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
  function wildLayer(m, id) {
    let c = wildCache.get(id);
    if (c) return c;
    const th = WILD_THEME[id] || WILD_THEME.realm_03;
    const T = TILE, Wt = m.tiles[0].length, Ht = m.tiles.length, W = Wt * T, H = Ht * T;
    c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), r = (i, k) => rnd(i, k + 700);
    const at = (x, y) => (x < 0 || y < 0 || x >= Wt || y >= Ht ? '#' : m.tiles[y][x]);
    const kindAt = (x, y) => WORLD.legend[at(x, y)];
    const isPath = (x, y) => { const k = kindAt(x, y); return k === 'dirt' || k === 'portal'; };
    const POOLK = { water: 1, deep_water: 1, lotus: 1, boat: 1, mangrove: 1, pier_h: 1, pier_v: 1 };
    const isPool = (x, y) => { const k = kindAt(x, y); return !!POOLK[k] && !(th.keep && th.keep[k]); };
    const isPoolK = isPool;
    const isDeep = (x, y) => { const k = kindAt(x, y); return k === 'deep_water' || k === 'boat'; };
    const isRock = (x, y) => kindAt(x, y) === 'rock';
    // ô đá S: ở mép bản đồ hoặc liền ô S khác là tường; đứng lẻ là bia / cột đá
    const isStone = (x, y) => x >= 0 && y >= 0 && x < Wt && y < Ht && kindAt(x, y) === 'stone';
    const stoneWall = (x, y) => isStone(x, y) && (x === 0 || y === 0 || x === Wt - 1 || y === Ht - 1 || isStone(x - 1, y) || isStone(x + 1, y) || isStone(x, y - 1) || isStone(x, y + 1));
    const isWall = (x, y) => kindAt(x, y) === 'brick' || stoneWall(x, y);
    const [g0, g1, g2] = th.ground;

    // 1. nền: màu chính + mảng loang + hoa văn theo loại đất
    g.fillStyle = g0; g.fillRect(0, 0, W, H);
    for (let i = 0; i < Wt * Ht * 3; i++) {
      const x = r(i, 1) * W, y = r(i, 2) * H, rr = 10 + r(i, 3) * 28, k = r(i, 4);
      g.fillStyle = k < 0.5 ? rgba(g1, 0.12 + k * 0.2) : rgba(g2, 0.08 + (k - 0.5) * 0.24);
      g.beginPath(); g.ellipse(x, y, rr, rr * 0.65, r(i, 5) * 3, 0, Math.PI * 2); g.fill();
    }
    const n = Wt * Ht;
    if (th.tex === 'sand' || th.tex === 'steppe') {
      // gợn cát / cỏ khô theo gió
      for (let i = 0; i < n * 2; i++) {
        const x = r(i, 6) * W, y = r(i, 7) * H, w = 8 + r(i, 8) * 16;
        g.strokeStyle = r(i, 9) < 0.5 ? rgba(g1, 0.55) : rgba(g2, 0.45); g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2.5, x + w, y); g.stroke();
      }
      if (th.tex === 'steppe') for (let i = 0; i < n * 8; i++) {
        const x = r(i, 10) * W, y = r(i, 11) * H, k = r(i, 12);
        g.strokeStyle = k < 0.5 ? 'rgba(200, 200, 120, 0.55)' : 'rgba(80, 90, 40, 0.5)';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (k - 0.5) * 4, y - 3 - k * 3); g.stroke();
      }
    } else if (th.tex === 'snow') {
      // tuyết: gò trắng, lấp lánh
      for (let i = 0; i < n; i++) { const x = r(i, 6) * W, y = r(i, 7) * H; g.fillStyle = 'rgba(255, 255, 255, 0.5)'; g.beginPath(); g.ellipse(x, y, 6 + r(i, 8) * 10, 3 + r(i, 9) * 4, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(140, 170, 200, 0.35)'; g.beginPath(); g.ellipse(x + 2, y + 3, 6 + r(i, 8) * 8, 1.6, 0, 0, Math.PI); g.fill(); }
      for (let i = 0; i < n * 4; i++) { g.fillStyle = 'rgba(255, 255, 255, 0.9)'; g.fillRect(r(i, 10) * W, r(i, 11) * H, 1, 1); }
    } else if (th.tex === 'grass' || th.tex === 'bog' || th.tex === 'grave') {
      const lt = th.tex === 'grass' ? 'rgba(130, 185, 100, 0.55)' : th.tex === 'bog' ? 'rgba(110, 140, 80, 0.5)' : 'rgba(120, 130, 105, 0.5)';
      for (let i = 0; i < n * 12; i++) {
        const x = r(i, 6) * W, y = r(i, 7) * H, k = r(i, 8);
        g.strokeStyle = k < 0.5 ? lt : 'rgba(20, 35, 20, 0.45)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (k - 0.5) * 3, y - 3 - k * 3); g.stroke();
      }
      if (th.tex === 'bog') for (let i = 0; i < n / 2; i++) { const x = r(i, 13) * W, y = r(i, 14) * H; g.fillStyle = 'rgba(30, 45, 25, 0.45)'; g.beginPath(); g.ellipse(x, y, 8 + r(i, 15) * 10, 4 + r(i, 16) * 4, 0, 0, Math.PI * 2); g.fill(); }
      if (th.tex === 'grave') for (let i = 0; i < n / 3; i++) { const x = r(i, 13) * W, y = r(i, 14) * H; g.fillStyle = 'rgba(200, 200, 190, 0.35)'; g.fillRect(x, y, 3, 1.2); g.fillRect(x + 1, y - 1, 1, 3); }
    } else if (th.tex === 'ash') {
      // tro bụi + khe nứt phát sáng
      for (let i = 0; i < n * 3; i++) { g.fillStyle = r(i, 6) < 0.5 ? 'rgba(90, 80, 75, 0.5)' : 'rgba(10, 6, 5, 0.5)'; g.fillRect(r(i, 7) * W, r(i, 8) * H, 1.5, 1.5); }
      for (let i = 0; i < n / 4; i++) {
        let x = r(i, 9) * W, y = r(i, 10) * H;
        g.strokeStyle = 'rgba(255, 110, 30, 0.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y);
        for (let j = 0; j < 4; j++) { x += (r(i + j, 11) - 0.5) * 16; y += 3 + r(i, 12 + j) * 6; g.lineTo(x, y); }
        g.stroke();
      }
    } else if (th.tex === 'dirt' || th.tex === 'rocky' || th.tex === 'cave') {
      // đất / sỏi / đá hang: đốm, sỏi nhỏ, vết nứt
      for (let i = 0; i < n * 4; i++) { const k = r(i, 6); g.fillStyle = k < 0.5 ? rgba(g1, 0.6) : rgba(g2, 0.6); g.beginPath(); g.ellipse(r(i, 7) * W, r(i, 8) * H, 1 + k * 1.8, 0.8 + k, 0, 0, Math.PI * 2); g.fill(); }
      for (let i = 0; i < n * (th.tex === 'dirt' ? 0.4 : 1); i++) {
        const x = r(i, 9) * W, y = r(i, 10) * H, rr = 2 + r(i, 11) * 3;
        g.fillStyle = rgba(th.rock[1], 0.9); g.beginPath(); g.ellipse(x, y, rr, rr * 0.7, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = rgba(th.rock[0], 0.8); g.beginPath(); g.ellipse(x - rr * 0.3, y - rr * 0.3, rr * 0.45, rr * 0.3, 0, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < n / (th.tex === 'dirt' ? 6 : 3); i++) {
        let x = r(i, 12) * W, y = r(i, 13) * H;
        g.strokeStyle = rgba(g2, 0.8); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y);
        for (let j = 0; j < 3; j++) { x += (r(i + j, 14) - 0.5) * 14; y += 2 + r(i, 15 + j) * 6; g.lineTo(x, y); }
        g.stroke();
      }
      if (th.tex === 'cave') for (let i = 0; i < n / 10; i++) {
        // nấm phát sáng lác đác trong hang
        const x = r(i, 16) * W, y = r(i, 17) * H, gg = g.createRadialGradient(x, y, 0.5, x, y, 7);
        gg.addColorStop(0, 'rgba(140, 230, 255, 0.55)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg; g.fillRect(x - 7, y - 7, 14, 14);
        g.fillStyle = '#9fe6ff'; g.beginPath(); g.arc(x, y, 1.6, Math.PI, 0); g.fill(); g.fillStyle = '#d8d0c0'; g.fillRect(x - 0.5, y, 1, 2);
      }
    } else if (th.tex === 'flag') {
      // sàn lát đá tảng: mỗi ô 2×2 phiến đá lệch màu, mạch tối, vết nứt / rêu lác đác
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
        const px = x * T, py = y * T;
        for (let j = 0; j < 4; j++) {
          const sx = px + (j % 2) * 16 + 0.5, sy = py + Math.floor(j / 2) * 16 + 0.5, k = r(x * 5 + j, y * 7 + j);
          g.fillStyle = g0; g.fillRect(sx, sy, 15, 15);
          g.fillStyle = k < 0.5 ? rgba(g1, 0.15 + k * 0.4) : rgba(g2, (k - 0.5) * 0.5); g.fillRect(sx, sy, 15, 15);
          g.fillStyle = 'rgba(255, 255, 255, 0.08)'; g.fillRect(sx, sy, 15, 1);
          g.fillStyle = 'rgba(0, 0, 0, 0.18)'; g.fillRect(sx, sy + 14, 15, 1);
          if (k > 0.93) { g.strokeStyle = 'rgba(0, 0, 0, 0.35)'; g.beginPath(); g.moveTo(sx + 3, sy + 3); g.lineTo(sx + 8, sy + 8); g.lineTo(sx + 7, sy + 13); g.stroke(); }
          if (k < 0.05) { g.fillStyle = 'rgba(80, 120, 60, 0.45)'; g.beginPath(); g.ellipse(sx + 8, sy + 12, 5, 2, 0, 0, Math.PI * 2); g.fill(); }
        }
      }
    } else if (th.tex === 'wood') {
      // sàn gỗ: ván ngang dài, mạch nối so le, vân gỗ
      for (let yy = 0; yy < H; yy += 8) {
        const row = yy / 8;
        for (let xx = -((row * 37) % 96); xx < W; xx += 96) {
          const k = r(row, Math.floor(xx / 96) + 50);
          g.fillStyle = k < 0.33 ? g1 : k < 0.8 ? g0 : g2; g.fillRect(xx, yy, 95, 7.5);
          g.fillStyle = 'rgba(0, 0, 0, 0.35)'; g.fillRect(xx + 95, yy, 1, 8);
          g.strokeStyle = 'rgba(90, 55, 25, 0.35)'; g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(xx + 4, yy + 2 + k * 3); g.quadraticCurveTo(xx + 40, yy + 1 + k * 4, xx + 90, yy + 3 + k * 2); g.stroke();
        }
        g.fillStyle = 'rgba(0, 0, 0, 0.3)'; g.fillRect(0, yy + 7.5, W, 0.8);
      }
    } else if (th.tex === 'void') {
      // sao li ti + mây tinh vân
      for (let i = 0; i < n / 2; i++) { const x = r(i, 6) * W, y = r(i, 7) * H, rr = 14 + r(i, 8) * 30; const ng = g.createRadialGradient(x, y, 1, x, y, rr); ng.addColorStop(0, r(i, 9) < 0.5 ? 'rgba(160, 110, 230, 0.22)' : 'rgba(90, 170, 230, 0.18)'); ng.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ng; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < n * 3; i++) { g.fillStyle = `rgba(255, 255, 255, ${0.3 + r(i, 10) * 0.6})`; const s = r(i, 11) < 0.1 ? 2 : 1; g.fillRect(r(i, 12) * W, r(i, 13) * H, s, s); }
    }

    // 2. đường liền mạch (bo góc, viền), lát đá ở thánh địa / mộ địa
    const [pe, pf, ps] = th.path;
    const road = (pad, col) => {
      g.fillStyle = col;
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isPath(x, y)) {
        const px = x * T, py = y * T, rr = 9;
        const L = isPath(x - 1, y), R = isPath(x + 1, y), U = isPath(x, y - 1), D = isPath(x, y + 1);
        g.beginPath();
        g.roundRect(px - (L ? 1 : pad), py - (U ? 1 : pad), T + (L ? 1 : pad) + (R ? 1 : pad), T + (U ? 1 : pad) + (D ? 1 : pad),
          [!L && !U ? rr : 0, !R && !U ? rr : 0, !R && !D ? rr : 0, !L && !D ? rr : 0]);
        g.fill();
      }
    };
    road(-1, pe); road(-3, pf);
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isPath(x, y)) {
      const px = x * T, py = y * T;
      if (th.paved) {
        for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
          const sx = px + col * 14 + (row % 2) * 7 + 1, sy = py + row * 8 + 1, k = r(x * 9 + col + row * 3, y * 11 + row);
          g.fillStyle = k < 0.5 ? rgba(pf, 1) : rgba(ps, 0.9);
          g.beginPath(); g.roundRect(Math.max(px + 1, sx), sy, Math.min(px + T - 1, sx + 13) - Math.max(px + 1, sx), 7, 1.5); g.fill();
          g.fillStyle = 'rgba(255, 255, 255, 0.12)'; g.fillRect(Math.max(px + 1, sx), sy, Math.min(px + T - 1, sx + 13) - Math.max(px + 1, sx), 1);
        }
      } else {
        for (let j = 0; j < 7; j++) { const k = r(x * 31 + j, y * 17); g.fillStyle = k < 0.5 ? 'rgba(255, 240, 210, 0.18)' : rgba(ps, 0.6); g.beginPath(); g.ellipse(px + 4 + r(x + j, y * 7) * 24, py + 4 + r(x * 3, y + j) * 24, 1.2 + k * 2, 1 + k * 1.2, 0, 0, Math.PI * 2); g.fill(); }
        if (r(x, y * 5) < 0.4) { g.fillStyle = rgba(th.rock[1], 0.9); g.beginPath(); g.ellipse(px + 6 + r(x, y) * 20, py + 8 + r(y, x) * 18, 2.2, 1.6, 0, 0, Math.PI * 2); g.fill(); }
      }
    }

    // 3. hồ: bờ + lòng hồ theo loại, các ô liền nhau nối bằng hình tròn
    const blob = (rad, col, isPool = isPoolK) => {
      g.fillStyle = col;
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isPool(x, y)) {
        g.beginPath(); g.arc(x * T + T / 2, y * T + T / 2, rad, 0, Math.PI * 2); g.fill();
        // thêm hai vòng lệch để bờ hồ méo tự nhiên (cùng độ lệch cho mọi lớp nên bờ đều)
        for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(x * T + T / 2 + (r(x * 3 + j, y) - 0.5) * T * 0.5, y * T + T / 2 + (r(x, y * 3 + j) - 0.5) * T * 0.4, rad * 0.82, 0, Math.PI * 2); g.fill(); }
        if (isPool(x + 1, y)) g.fillRect(x * T + T / 2, y * T + T / 2 - rad, T, rad * 2);
        if (isPool(x, y + 1)) g.fillRect(x * T + T / 2 - rad, y * T + T / 2, rad * 2, T);
        if (isPool(x + 1, y) && isPool(x, y + 1) && isPool(x + 1, y + 1)) g.fillRect(x * T + T / 2, y * T + T / 2, T, T);
      }
    };
    const POOL = {
      lava: ['#2a1410', '#7a2a10', '#e2541a', '#ffb347'],
      ice: ['#8aa6bf', '#cfe6f5', '#9ed0ee', '#ffffff'],
      water: ['#5e5040', '#8a7a62', '#2f6f7a', '#c8ecf0'],
      bog: ['#2b2416', '#5b4a2a', '#22382a', '#7aa060'],
      void: ['#8a6ad0', '#c9b2f5', '#4a2a88', '#f4d8ff'],
    }[th.pool];
    blob(T * 0.7, POOL[0]); blob(T * 0.64, POOL[1]); blob(T * 0.57, POOL[2]);
    if (th.pool === 'water') blob(T * 0.5, '#245a68', isDeep);
    g.save(); g.globalCompositeOperation = 'source-atop';
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isPool(x, y)) {
      const px = x * T + T / 2, py = y * T + T / 2;
      if (th.pool === 'lava' || th.pool === 'void') {
        const lg = g.createRadialGradient(px, py, 1, px, py, T * 0.7);
        lg.addColorStop(0, rgba(POOL[3], 0.75)); lg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = lg; g.fillRect(px - T, py - T, T * 2, T * 2);
      }
    }
    g.restore();
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isPool(x, y)) {
      const px = x * T, py = y * T;
      if (th.pool === 'lava') {
        // vỏ nham nguội + bong bóng
        for (let j = 0; j < 3; j++) { g.fillStyle = 'rgba(40, 14, 8, 0.7)'; g.beginPath(); g.ellipse(px + 6 + r(x * 3 + j, y) * 20, py + 6 + r(x, y * 3 + j) * 20, 3 + r(j, x) * 3, 2, r(x, j) * 3, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = 'rgba(255, 220, 120, 0.8)'; g.lineWidth = 1; g.beginPath(); g.arc(px + 10 + r(x, y) * 12, py + 12 + r(y, x) * 10, 2, 0, Math.PI * 2); g.stroke();
      } else if (th.pool === 'ice') {
        g.strokeStyle = 'rgba(255, 255, 255, 0.85)'; g.lineWidth = 1;
        g.beginPath(); let cx2 = px + 4 + r(x, y) * 10, cy2 = py + 6 + r(y, x) * 8; g.moveTo(cx2, cy2);
        for (let j = 0; j < 3; j++) { cx2 += 5 + r(x + j, y) * 6; cy2 += (r(x, y + j) - 0.5) * 10; g.lineTo(cx2, cy2); }
        g.stroke();
        g.fillStyle = 'rgba(255, 255, 255, 0.45)'; g.fillRect(px + 6, py + 8, 10, 1.5);
      } else if (th.pool === 'bog') {
        for (let j = 0; j < 2; j++) { g.fillStyle = 'rgba(120, 150, 70, 0.7)'; g.beginPath(); g.ellipse(px + 6 + r(x * 5 + j, y) * 20, py + 8 + r(x + j, y * 5) * 16, 4, 2.5, 0, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = 'rgba(190, 210, 140, 0.5)'; g.beginPath(); g.arc(px + 16, py + 16, 2.2, 0, Math.PI * 2); g.stroke();
        // cỏ nến mọc ở mép đầm
        if (r(x * 5, y * 7) < 0.6) for (let j = 0; j < 3; j++) {
          const cx2 = px + 4 + r(x * 9 + j, y) * 24, cy2 = py + 26 + r(x, y * 9 + j) * 4;
          g.strokeStyle = '#5f7a3a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx2, cy2); g.lineTo(cx2 + (j - 1) * 1.5, cy2 - 12); g.stroke();
          g.fillStyle = '#6b4424'; g.beginPath(); g.ellipse(cx2 + (j - 1) * 1.4, cy2 - 12, 1.6, 3.5, 0, 0, Math.PI * 2); g.fill();
        }
      } else if (th.pool === 'void') {
        for (let j = 0; j < 4; j++) { g.fillStyle = 'rgba(255, 255, 255, 0.85)'; g.fillRect(px + 4 + r(x * 7 + j, y) * 24, py + 4 + r(x, y * 7 + j) * 24, 1, 1); }
      } else {
        g.strokeStyle = 'rgba(200, 235, 240, 0.35)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(px + 6 + r(x, y) * 8, py + 10); g.lineTo(px + 16 + r(x, y) * 8, py + 10); g.stroke();
      }
    }

    // sen (ô Q), cầu ván gỗ (ô E / B), khóm hoa (ô *)
    const petals = ['#f4d35e', '#f28fb0', '#ffffff', '#e86a5a', '#b48ef0'];
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y), px = x * T, py = y * T;
      if (k === 'lotus') {
        for (let j = 0; j < 3; j++) {
          const lx = px + 8 + r(x * 5 + j, y) * 16, ly = py + 8 + r(x + j, y * 3) * 16, lr = 5 + r(j, x + y) * 3;
          g.fillStyle = '#3e8c4a'; g.beginPath(); g.arc(lx, ly, lr, 0.3, Math.PI * 2); g.lineTo(lx, ly); g.fill();
        }
        for (let j = 0; j < 6; j++) { const a = j / 6 * Math.PI * 2; g.fillStyle = j % 2 ? '#f3a6c3' : '#e7739e'; g.beginPath(); g.ellipse(px + 16 + Math.cos(a) * 3, py + 14 + Math.sin(a) * 3, 3.2, 1.8, a, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#f7d65a'; g.beginPath(); g.arc(px + 16, py + 14, 1.6, 0, Math.PI * 2); g.fill();
      } else if (k === 'pier_h' || k === 'pier_v') {
        const h = k === 'pier_h';
        g.fillStyle = 'rgba(0, 0, 0, 0.25)'; g.fillRect(px + (h ? 0 : 7), py + (h ? 9 : 2), h ? T : 20, h ? 18 : T);
        for (let j = 0; j < 6; j++) { g.fillStyle = j % 2 ? '#8b5e34' : '#9d6b3d'; if (h) g.fillRect(px + j * 5.4, py + 6, 5, 20); else g.fillRect(px + 5, py + j * 5.4, 22, 5); }
        g.fillStyle = '#5e3c1e';
        if (h) { g.fillRect(px, py + 4, T, 2.5); g.fillRect(px, py + 25, T, 2.5); } else { g.fillRect(px + 3, py, 2.5, T); g.fillRect(px + 26, py, 2.5, T); }
      } else if (k === 'flowers') {
        for (let j = 0; j < 7; j++) {
          const fx2 = px + 4 + r(x * 7 + j, y) * 24, fy2 = py + 4 + r(x, y * 7 + j) * 24;
          g.strokeStyle = '#2f6b2c'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx2, fy2 + 4); g.lineTo(fx2, fy2); g.stroke();
          g.fillStyle = petals[Math.floor(r(j, x + y * 3) * petals.length)]; g.beginPath(); g.arc(fx2, fy2, 2.2, 0, Math.PI * 2); g.fill();
        }
      }
    }

    // cây đước (ô M): rễ chống cong trên nước + tán lá xanh thẫm
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (kindAt(x, y) === 'mangrove') {
      const px = x * T, py = y * T;
      g.fillStyle = 'rgba(10, 30, 30, 0.35)'; g.beginPath(); g.ellipse(px + 17, py + 27, 13, 4, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5a4026'; g.lineWidth = 1.6;
      for (let j = -2; j <= 2; j++) { g.beginPath(); g.moveTo(px + 16, py + 16); g.quadraticCurveTo(px + 16 + j * 5, py + 18, px + 16 + j * 6, py + 27); g.stroke(); }
      g.fillStyle = '#6b4a2c'; g.fillRect(px + 15, py + 10, 2.5, 8);
      [[16, 9, 10, '#2f5a32'], [10, 12, 7, '#3a6e3c'], [22, 12, 7, '#335f35'], [16, 6, 7, '#4a8248']].forEach(([ox, oy, rr, col]) => { g.fillStyle = col; g.beginPath(); g.arc(px + ox, py + oy, rr, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = 'rgba(160, 210, 120, 0.35)'; g.beginPath(); g.arc(px + 13, py + 5, 3, 0, Math.PI * 2); g.fill();
    }
    // nhà dân (theme houses: mỗi khối ô # là một căn nhà kiểu Làng, cửa ở giữa hàng dưới)
    if (th.houses) {
      const seen = new Set();
      let hi = 0;
      for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
        if (!isWall(x, y) || seen.has(x + ',' + y)) continue;
        let x1 = x; while (isWall(x1 + 1, y)) x1++;
        let y1 = y; while (isWall(x, y1 + 1)) y1++;
        for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) seen.add(xx + ',' + yy);
        villageHouse(g, x * T, y * T, (x1 - x + 1) * T, (y1 - y + 1) * T, [Math.floor((x + x1) / 2) * T, y1 * T], hi++, r);
      }
    }

    // 4. bụi cỏ (ô ,) + bóng đổ dưới cây / cột / bia
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
      const k = kindAt(x, y), px = x * T, py = y * T;
      if (k === 'grass') {
        const col = th.tex === 'snow' ? ['rgba(170, 190, 150, 0.9)', 'rgba(110, 130, 100, 0.9)'] : th.tex === 'void' ? ['rgba(190, 150, 255, 0.8)', 'rgba(110, 80, 180, 0.8)'] : th.tex === 'sand' ? ['rgba(150, 120, 50, 0.9)', 'rgba(110, 80, 30, 0.9)'] : ['rgba(130, 190, 90, 0.95)', 'rgba(45, 90, 40, 0.95)'];
        for (let j = 0; j < 3; j++) {
          const bx = px + 6 + r(x * 3 + j, y) * 20, by = py + 12 + r(x, y * 3 + j) * 16;
          for (let s = -2; s <= 2; s++) { g.strokeStyle = col[(s + 2) % 2]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + s * 2, by - 5 - (2 - Math.abs(s)) * 2); g.stroke(); }
        }
      }
      if (k === 'tree' || k === 'tree_autumn' || k === 'tree_dead' || k === 'column' || k === 'stone') {
        g.fillStyle = 'rgba(0, 0, 0, 0.3)'; g.beginPath(); g.ellipse(px + T / 2 + 3, py + T - 4, T * 0.42, T * 0.17, 0, 0, Math.PI * 2); g.fill();
      }
    }

    // 5. đá: tảng tròn có bóng (pha lê ở băng nguyên / hư không / thiên giới, rêu ở rừng / đầm / mộ, than hồng ở núi lửa)
    const [rh, rm, rl, cap] = th.rock;
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isRock(x, y)) {
      const px = x * T, py = y * T;
      g.fillStyle = 'rgba(0, 0, 0, 0.3)'; g.beginPath(); g.ellipse(px + 18, py + 28, 14, 4.5, 0, 0, Math.PI * 2); g.fill();
      if (cap === 'crystal') {
        [[16, 28, 6, 22, 0], [9, 28, 4, 14, -0.35], [23, 28, 4, 16, 0.3]].forEach(([ox, oy, w, h, a]) => {
          g.save(); g.translate(px + ox, py + oy); g.rotate(a + (r(x, y) - 0.5) * 0.2);
          const cg = g.createLinearGradient(-w, 0, w, 0); cg.addColorStop(0, rh); cg.addColorStop(0.5, rm); cg.addColorStop(1, rl);
          g.fillStyle = cg; g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h * 0.75); g.lineTo(0, -h); g.lineTo(w, -h * 0.75); g.lineTo(w, 0); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255, 255, 255, 0.55)'; g.beginPath(); g.moveTo(-w * 0.6, -2); g.lineTo(-w * 0.6, -h * 0.72); g.lineTo(-w * 0.1, -h * 0.9); g.lineTo(-w * 0.1, -2); g.fill();
          g.restore();
        });
      } else {
        [[16, 20, 12, 9], [8, 23, 7, 5], [25, 24, 6, 4.5]].forEach(([ox, oy, rx, ry], j) => {
          const sg = g.createRadialGradient(px + ox - rx * 0.4, py + oy - ry * 0.6, 1, px + ox, py + oy, rx * 1.2);
          sg.addColorStop(0, rh); sg.addColorStop(0.6, rm); sg.addColorStop(1, rl);
          g.fillStyle = sg; g.beginPath(); g.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2); g.fill();
          if (cap === 'moss') { g.fillStyle = 'rgba(90, 140, 60, 0.75)'; g.beginPath(); g.ellipse(px + ox - rx * 0.2, py + oy - ry * 0.55, rx * 0.55, ry * 0.35, -0.2, 0, Math.PI * 2); g.fill(); }
          if (cap === 'ember' && !j) { g.strokeStyle = 'rgba(255, 120, 40, 0.85)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px + ox - 5, py + oy - 3); g.lineTo(px + ox, py + oy + 1); g.lineTo(px + ox + 4, py + oy - 2); g.stroke(); }
          if (!j && cap !== 'ember') { g.strokeStyle = rgba(rl, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(px + ox - 2, py + oy - 4); g.lineTo(px + ox + 2, py + oy + 2); g.lineTo(px + ox + 1, py + oy + 6); g.stroke(); }
        });
      }
    }

    // 6. tường (ô #): mặt trên sáng (khi ô trên không phải tường), mặt trước gạch đá có mạch vữa tối, bóng đổ dưới chân
    const [wh, wm, wl] = th.wall;
    if (!th.houses) for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (isWall(x, y)) {
      const px = x * T, py = y * T, open = !isWall(x, y + 1), capTop = !isWall(x, y - 1);
      g.fillStyle = wl; g.fillRect(px, py, T, T);
      const y0 = capTop ? 9 : 0;
      for (let row = 0; row * 8 + y0 < T; row++) for (let col = -1; col < 3; col++) {
        const sx = px + col * 14 + (row % 2) * 7 + 0.5, sy = py + y0 + row * 8 + 0.5, k = r(x * 7 + col + row, y * 13 + row);
        const x0 = Math.max(px + 0.5, sx), x1 = Math.min(px + T - 0.5, sx + 13), hh = Math.min(7, py + T - sy - 0.5);
        if (x1 <= x0 || hh <= 0) continue;
        g.fillStyle = k < 0.3 ? wh : k < 0.85 ? wm : wl; g.fillRect(x0, sy, x1 - x0, hh);
        g.fillStyle = 'rgba(255, 255, 255, 0.16)'; g.fillRect(x0, sy, x1 - x0, 1);
      }
      if (capTop) {
        const tg = g.createLinearGradient(0, py, 0, py + 9); tg.addColorStop(0, wh); tg.addColorStop(1, wm);
        g.fillStyle = tg; g.fillRect(px, py, T, 8);
        g.fillStyle = 'rgba(0, 0, 0, 0.35)'; g.fillRect(px, py + 8, T, 1);
      }
      if (!isWall(x - 1, y)) { g.fillStyle = 'rgba(255, 255, 255, 0.12)'; g.fillRect(px, py, 1.5, T); }
      if (!isWall(x + 1, y)) { g.fillStyle = 'rgba(0, 0, 0, 0.25)'; g.fillRect(px + T - 2, py, 2, T); }
      if (open) { g.fillStyle = 'rgba(0, 0, 0, 0.35)'; g.fillRect(px + 2, py + T, T, 5); }
      if (cap === 'moss' && r(x, y * 3) < 0.4) { g.fillStyle = 'rgba(80, 130, 55, 0.7)'; g.beginPath(); g.ellipse(px + 6 + r(x, y) * 20, py + 2, 6, 2.5, 0, 0, Math.PI * 2); g.fill(); }
    }
    // 7. bia đá (ô S): mộ bia ở mộ địa, cột đá cổ khắc phù văn phát sáng ở nơi khác
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) if (kindAt(x, y) === 'stone' && !stoneWall(x, y)) {
      const px = x * T, py = y * T;
      g.fillStyle = 'rgba(0, 0, 0, 0.32)'; g.beginPath(); g.ellipse(px + 18, py + 29, 12, 3.5, 0, 0, Math.PI * 2); g.fill();
      const sg = g.createLinearGradient(px + 8, 0, px + 24, 0); sg.addColorStop(0, rh); sg.addColorStop(0.5, rm); sg.addColorStop(1, rl);
      g.fillStyle = sg;
      if (th.tex === 'grave') {
        g.beginPath(); g.moveTo(px + 9, py + 29); g.lineTo(px + 9, py + 12); g.arc(px + 16, py + 12, 7, Math.PI, 0); g.lineTo(px + 23, py + 29); g.closePath(); g.fill();
        g.fillStyle = rgba(rl, 0.9); g.fillRect(px + 15, py + 10, 2, 11); g.fillRect(px + 12, py + 13, 8, 2);
        g.fillStyle = 'rgba(80, 130, 55, 0.7)'; g.beginPath(); g.ellipse(px + 16, py + 29, 9, 2.5, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5c5a54'; g.fillRect(px + 7, py + 27, 18, 3);
      } else {
        g.beginPath(); g.moveTo(px + 10, py + 30); g.lineTo(px + 11, py + 6); g.lineTo(px + 16, py + 1); g.lineTo(px + 21, py + 6); g.lineTo(px + 22, py + 30); g.closePath(); g.fill();
        g.fillStyle = rgba(th.pool === 'void' ? '#d8b4ff' : '#ffd27a', 0.9);
        [[15, 10], [16, 16], [15, 22]].forEach(([ox, oy]) => { g.fillRect(px + ox, py + oy, 2, 3); g.fillRect(px + ox - 1, py + oy + 1, 4, 1); });
        const og = g.createRadialGradient(px + 16, py + 16, 1, px + 16, py + 16, 16); og.addColorStop(0, rgba(th.pool === 'void' ? '#b48aff' : '#ffb84a', 0.25)); og.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = og; g.fillRect(px, py, T, T);
      }
    }
    wildCache.set(id, c);
    return c;
  }

  const poleCache = new Map();
  function poleLayer(m) {
    const key = m.name + ':' + m.pole;
    let c = poleCache.get(key);
    if (c) return c;
    const th = POLE_THEME[m.pole], W = m.tiles[0].length * TILE, H = m.tiles.length * TILE, HZ = POLE_SKY * TILE;
    c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), r = (i, k) => rnd(i + m.name.length * 31, k);
    // trời: chuyển màu từ đỉnh xuống chân trời
    let gr = g.createLinearGradient(0, 0, 0, HZ + TILE);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.6, th.sky[1]); gr.addColorStop(1, th.sky[2]);
    g.fillStyle = gr; g.fillRect(0, 0, W, HZ + TILE);
    if (m.pole === 'bac' || m.pole === 'dong') for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + r(i, 3) * 0.6})`; g.fillRect(r(i, 1) * W, r(i, 2) * HZ * 0.7, 1.4, 1.4); }
    // dãy núi / đồi xa (hai lớp)
    const ridge = (base, amp, step, col, seed, shape) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, HZ + TILE);
      for (let x = 0; x <= W + step; x += step) {
        const k = r(x + seed, 5);
        let y = base - amp * (shape === 'peak' ? Math.abs(Math.sin(x / (step * 2.3) + seed)) * (0.5 + k) : shape === 'pillar' ? (k > 0.55 ? 1 : 0.25) * (0.7 + k * 0.5) : (0.5 + 0.5 * Math.sin(x / (step * 3) + seed)) * (0.6 + k * 0.4));
        g.lineTo(x, y);
        if (shape === 'pillar') g.lineTo(x + step * 0.8, y);
      }
      g.lineTo(W, HZ + TILE); g.closePath(); g.fill();
    };
    if (m.pole === 'bac') {
      ridge(HZ - 8, 120, 46, th.far[0], 1, 'peak');
      ridge(HZ + 6, 70, 34, '#a9c7de', 4, 'peak');
      // tuyết phủ đỉnh: vệt sáng lên sườn
      g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 30; i++) g.fillRect(r(i, 7) * W, HZ - 40 - r(i, 8) * 60, 10 + r(i, 9) * 18, 3);
    } else if (m.pole === 'nam') {
      // núi lửa: khối nón lớn, miệng đỏ (rực lên ở lớp động)
      g.fillStyle = th.far[1]; g.beginPath(); g.moveTo(W * 0.48, HZ + TILE); g.lineTo(W * 0.62, HZ - 140); g.lineTo(W * 0.7, HZ - 140); g.lineTo(W * 0.86, HZ + TILE); g.fill();
      ridge(HZ + 4, 60, 40, th.far[0], 2, 'hill');
    } else if (m.pole === 'tay') {
      // mặt trời lặn sau đồi cát
      const sx = W * 0.3, sy = HZ - 40, sg = g.createRadialGradient(sx, sy, 6, sx, sy, 110);
      sg.addColorStop(0, 'rgba(255, 240, 190, 1)'); sg.addColorStop(0.25, 'rgba(255, 200, 110, 0.85)'); sg.addColorStop(1, 'rgba(255, 160, 80, 0)');
      g.fillStyle = sg; g.fillRect(sx - 120, sy - 120, 240, 240);
      ridge(HZ - 6, 70, 60, th.far[0], 3, 'hill');
      ridge(HZ + 8, 40, 44, th.far[1], 6, 'hill');
    } else {
      // núi đá vôi dựng đứng (kiểu Hạ Long) mờ trong sương
      ridge(HZ - 4, 130, 30, th.far[0], 2, 'pillar');
      g.fillStyle = 'rgba(200, 230, 215, 0.18)'; g.fillRect(0, HZ - 50, W, 30);
      ridge(HZ + 8, 70, 26, th.far[1], 7, 'pillar');
    }
    // đất: nền chuyển màu + loang + đốm
    gr = g.createLinearGradient(0, HZ, 0, H);
    gr.addColorStop(0, th.ground[1]); gr.addColorStop(0.25, th.ground[0]); gr.addColorStop(1, th.ground[1]);
    g.fillStyle = gr; g.fillRect(0, HZ, W, H - HZ);
    for (let i = 0; i < 90; i++) { const x = r(i, 11) * W, y = HZ + r(i, 12) * (H - HZ), rr = 20 + r(i, 13) * 50; const sg2 = g.createRadialGradient(x, y, 1, x, y, rr); sg2.addColorStop(0, th.spot); sg2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg2; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    // mép trời / đất: viền mềm
    gr = g.createLinearGradient(0, HZ - 6, 0, HZ + 18); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0, HZ - 6, W, 24);
    if (m.pole === 'tay') { g.strokeStyle = 'rgba(150, 100, 50, 0.25)'; g.lineWidth = 1.5; for (let i = 0; i < 60; i++) { const x = r(i, 21) * W, y = HZ + 20 + r(i, 22) * (H - HZ - 30); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 22, y - 5, x + 44, y); g.stroke(); } }
    if (m.pole === 'dong') for (let i = 0; i < 160; i++) { g.fillStyle = r(i, 31) < 0.3 ? 'rgba(255, 240, 160, 0.8)' : 'rgba(30, 80, 40, 0.5)'; g.fillRect(r(i, 32) * W, HZ + r(i, 33) * (H - HZ), 2, 2); }
    if (m.pole === 'bac') for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(r(i, 41) * W, HZ + r(i, 42) * (H - HZ), 1.5, 1.5); }
    // vết nứt dung nham (Nam): vẽ nền tối, lớp động phủ ánh đỏ
    // đường đá lát
    const at = (x, y) => (m.tiles[y] || '')[x];
    for (let y = POLE_SKY; y < m.tiles.length; y++) for (let x = 0; x < m.tiles[0].length; x++) {
      if (!':OW'.includes(at(x, y))) continue;
      for (let k = 0; k < 4; k++) {
        const sx = x * TILE + (k % 2) * 16 + 1 + r(x * 9 + y + k, 1) * 2, sy = y * TILE + Math.floor(k / 2) * 16 + 1 + r(x + y * 7 + k, 2) * 2;
        g.fillStyle = th.path[1]; g.beginPath(); g.roundRect ? g.roundRect(sx, sy + 1, 14, 14, 4) : g.rect(sx, sy + 1, 14, 14); g.fill();
        g.fillStyle = th.path[0]; g.beginPath(); g.roundRect ? g.roundRect(sx, sy, 14, 13, 4) : g.rect(sx, sy, 14, 13); g.fill();
      }
    }
    // bệ đài canh: đĩa đá, vòng khắc, bát quái
    const ax = POLE_ALTAR[0] * TILE + TILE / 2, ay = POLE_ALTAR[1] * TILE + TILE / 2, R = TILE * 3.4;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(ax, ay + 8, R + 6, R * 0.8 + 6, 0, 0, Math.PI * 2); g.fill();
    gr = g.createRadialGradient(ax, ay - 10, 10, ax, ay, R);
    gr.addColorStop(0, '#9a948a'); gr.addColorStop(0.7, '#6d675f'); gr.addColorStop(1, '#45403b');
    g.fillStyle = gr; g.beginPath(); g.ellipse(ax, ay, R, R * 0.8, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2; g.beginPath(); g.ellipse(ax, ay, R - 6, R * 0.8 - 5, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5;
    for (const k of [0.45, 0.72]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; g.lineTo(ax + Math.cos(a) * R * k, ay + Math.sin(a) * R * k * 0.8); } g.stroke(); }
    poleCache.set(key, c);
    return c;
  }
  // nền (lớp tĩnh) + phần động của trời và đất, vẽ trước các ô
  function poleBack(m, cx, cy, t) {
    const th = POLE_THEME[m.pole];
    if (!th) return;
    ctx.drawImage(poleLayer(m), -cx, -cy);
    const W = m.tiles[0].length * TILE, HZ = POLE_SKY * TILE - cy;
    if (!t || HZ <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW(), HZ); ctx.clip();
    if (m.pole === 'bac') {
      // cực quang: ba dải lượn sóng xanh lục / tím
      for (let b = 0; b < 3; b++) {
        const col = b === 1 ? '180, 120, 255' : '90, 255, 170';
        for (let x = -cx % 6 - 6; x < VW() + 6; x += 6) {
          const wx = x + cx, y = 30 + b * 34 + Math.sin(wx / 140 + t / 2600 + b) * 22 + Math.sin(wx / 53 + t / 1700) * 6 - cy;
          const a = 0.1 + 0.08 * Math.sin(wx / 90 + t / 900 + b * 2);
          const gg = ctx.createLinearGradient(0, y, 0, y + 70);
          gg.addColorStop(0, `rgba(${col}, 0)`); gg.addColorStop(0.3, `rgba(${col}, ${a})`); gg.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = gg; ctx.fillRect(x, y, 6, 70);
        }
      }
    } else if (m.pole === 'nam') {
      // miệng núi lửa rực, khói, tro bay
      const vx = W * 0.66 - cx, vy = POLE_SKY * TILE - 140 - cy, k = 0.6 + 0.4 * Math.sin(t / 500);
      const gg = ctx.createRadialGradient(vx, vy, 4, vx, vy, 90);
      gg.addColorStop(0, `rgba(255, 170, 60, ${0.9 * k})`); gg.addColorStop(0.4, `rgba(255, 80, 20, ${0.45 * k})`); gg.addColorStop(1, 'rgba(255, 60, 20, 0)');
      ctx.fillStyle = gg; ctx.fillRect(vx - 100, vy - 100, 200, 200);
      for (let i = 0; i < 7; i++) { const ph = (t / 5200 + i / 7) % 1, sx = vx + Math.sin(i * 2 + t / 1800) * 20 * ph + ph * 60, sy = vy - ph * 150, rr = 18 + ph * 40; const sm = ctx.createRadialGradient(sx, sy, 2, sx, sy, rr); sm.addColorStop(0, `rgba(60, 40, 40, ${0.45 * (1 - ph)})`); sm.addColorStop(1, 'rgba(60,40,40,0)'); ctx.fillStyle = sm; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2); }
    } else if (m.pole === 'tay') {
      const sx = W * 0.3 - cx, sy = POLE_SKY * TILE - 40 - cy, k = 0.85 + 0.15 * Math.sin(t / 1400);
      const gg = ctx.createRadialGradient(sx, sy, 20, sx, sy, 180 * k);
      gg.addColorStop(0, 'rgba(255, 230, 160, 0.35)'); gg.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = gg; ctx.fillRect(sx - 200, sy - 200, 400, 400);
      // chim bay xa
      for (let i = 0; i < 4; i++) { const bx = ((t / (60 + i * 9) + i * 210) % (W + 200)) - 100 - cx, by = 50 + i * 18 + Math.sin(t / 700 + i) * 6 - cy, w = Math.sin(t / 160 + i) * 3; ctx.strokeStyle = 'rgba(60, 30, 40, 0.6)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx - 6, by - w); ctx.quadraticCurveTo(bx - 3, by - 3, bx, by); ctx.quadraticCurveTo(bx + 3, by - 3, bx + 6, by - w); ctx.stroke(); }
    } else {
      // mây giông trôi
      for (let i = 0; i < 8; i++) { const x = ((t / (90 + i * 13) + i * 170) % (W + 300)) - 150 - cx, y = 20 + (i % 4) * 30 - cy, rr = 60 + (i % 3) * 20; const cl = ctx.createRadialGradient(x, y, 5, x, y, rr); cl.addColorStop(0, 'rgba(30, 45, 50, 0.55)'); cl.addColorStop(1, 'rgba(30, 45, 50, 0)'); ctx.fillStyle = cl; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    }
    ctx.restore();
    // đất động: vết nứt dung nham (Nam), lấp lánh băng (Bắc), sương ngọc (Đông), gió cát (Tây)
    if (m.pole === 'nam') {
      for (let i = 0; i < 26; i++) {
        const x = rnd(i, 51) * W - cx, y = POLE_SKY * TILE + 20 + rnd(i, 52) * (m.tiles.length - POLE_SKY - 1) * TILE - cy, k = 0.45 + 0.55 * Math.max(0, Math.sin(t / 700 + i));
        ctx.strokeStyle = `rgba(255, ${110 + 60 * k}, 40, ${0.35 + 0.45 * k})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); for (let s = 1; s < 5; s++) ctx.lineTo(x + s * 9 + rnd(i + s, 53) * 6, y + (rnd(i * 3 + s, 54) - 0.5) * 14); ctx.stroke();
      }
    } else if (m.pole === 'bac') {
      for (let i = 0; i < 30; i++) { const a = Math.max(0, Math.sin(t / 400 + i * 1.9)); if (a < 0.6) continue; const x = rnd(i, 61) * W - cx, y = POLE_SKY * TILE + rnd(i, 62) * (m.tiles.length - POLE_SKY) * TILE - cy; ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x, y - 3, 1, 7); }
    } else if (m.pole === 'tay') {
      for (let i = 0; i < 14; i++) { const ph = (t / 3000 + i / 14) % 1, x = ph * (W + 200) - 100 - cx, y = POLE_SKY * TILE + 30 + rnd(i, 71) * (m.tiles.length - POLE_SKY - 2) * TILE - cy; ctx.strokeStyle = `rgba(255, 235, 190, ${0.25 * Math.sin(ph * Math.PI)})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 20, y - 4, x + 50, y + 2); ctx.stroke(); }
    }
  }
  // vật cảnh từng ô theo cực (thay hình ô thường)
  function poleObj(kind, px, py, gx, gy, pole, t) {
    const th = POLE_THEME[pole] || POLE_THEME.dong;
    if (kind === 'rock') {
      if (pole === 'nam') {
        // vũng dung nham sủi bọt
        const x = px + TILE / 2, y = py + TILE / 2 + 4, k = t ? 0.7 + 0.3 * Math.sin(t / 380 + gx) : 0.8;
        const gg = ctx.createRadialGradient(x, y, 2, x, y, TILE * 0.9); gg.addColorStop(0, `rgba(255, 140, 40, ${0.5 * k})`); gg.addColorStop(1, 'rgba(255, 80, 20, 0)');
        ctx.fillStyle = gg; ctx.fillRect(x - TILE, y - TILE, TILE * 2, TILE * 2);
        ctx.fillStyle = '#2a1410'; ctx.beginPath(); ctx.ellipse(x, y, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
        const lg = ctx.createRadialGradient(x - 3, y - 2, 1, x, y, 12); lg.addColorStop(0, '#fff2a0'); lg.addColorStop(0.4, '#ffa02a'); lg.addColorStop(1, '#c2300c');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(x, y, 12, 7.5, 0, 0, Math.PI * 2); ctx.fill();
        if (t) for (let i = 0; i < 2; i++) { const ph = (t / 900 + i * 0.5 + gx * 0.3) % 1; ctx.strokeStyle = `rgba(255, 230, 150, ${1 - ph})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x - 4 + i * 8, y - 1, 1 + ph * 3, 0, Math.PI * 2); ctx.stroke(); }
      } else if (pole === 'bac') {
        // cụm tinh thể băng
        ctx.fillStyle = 'rgba(20, 40, 70, 0.2)'; ctx.beginPath(); ctx.ellipse(px + 17, py + 28, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) {
          const bx = px + 6 + i * 6 + rnd(gx + i, gy) * 3, h = 12 + rnd(gx * 3 + i, gy) * 16, w = 4 + rnd(i, gx) * 2;
          const cg = ctx.createLinearGradient(bx - w, 0, bx + w, 0); cg.addColorStop(0, '#d8f3ff'); cg.addColorStop(0.5, '#8fd0f0'); cg.addColorStop(1, '#4f9cc8');
          ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(bx - w, py + 28); ctx.lineTo(bx - w * 0.6, py + 28 - h); ctx.lineTo(bx, py + 24 - h - 6); ctx.lineTo(bx + w * 0.6, py + 28 - h); ctx.lineTo(bx + w, py + 28); ctx.fill();
          if (t && Math.sin(t / 500 + gx + i) > 0.92) { ctx.fillStyle = '#fff'; ctx.fillRect(bx - 1, py + 20 - h, 2, 2); }
        }
      } else {
        // đá cát (Tây) / đá ngọc (Đông)
        const x = px + TILE / 2, y = py + TILE / 2 + 2, rr = 13 + rnd(gx * 3 + gy, 5) * 3;
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 2, y + rr * 0.5, rr, rr * 0.35, 0, 0, Math.PI * 2); ctx.fill();
        const cg = ctx.createRadialGradient(x - rr * 0.35, y - rr * 0.4, 2, x, y, rr);
        if (pole === 'tay') { cg.addColorStop(0, '#f0c98a'); cg.addColorStop(0.6, '#c08648'); cg.addColorStop(1, '#7a4f28'); } else { cg.addColorStop(0, '#9ff2c4'); cg.addColorStop(0.6, '#3fa673'); cg.addColorStop(1, '#1e5a3c'); }
        ctx.fillStyle = cg; ctx.beginPath();
        for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2, r2 = rr * (0.8 + rnd(gx * 7 + gy * 5 + i, 3) * 0.24); ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2 * 0.8); }
        ctx.closePath(); ctx.fill();
        if (pole === 'tay') { ctx.strokeStyle = 'rgba(120, 70, 30, 0.5)'; ctx.lineWidth = 1; for (const k of [-0.2, 0.15]) { ctx.beginPath(); ctx.moveTo(x - rr * 0.8, y + rr * k); ctx.lineTo(x + rr * 0.8, y + rr * k + 1); ctx.stroke(); } }
        else if (t) { ctx.fillStyle = `rgba(200, 255, 220, ${0.4 + 0.4 * Math.sin(t / 600 + gx)})`; ctx.fillRect(x - 4, y - rr * 0.5, 3, 3); }
      }
      return;
    }
    if (kind === 'tree' || kind === 'tree_autumn' || kind === 'tree_dead') {
      if (pole === 'dong') return bamboo(px, py, gx, gy, t);
      if (pole === 'tay') return palmTile(px, py, gx, gy, t, null);
      const x = px + TILE / 2, base = py + TILE - 2;
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 3, base, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      if (pole === 'bac') {
        // thông phủ tuyết
        ctx.fillStyle = '#4a3324'; ctx.fillRect(x - 2, base - 7, 4, 7);
        for (let i = 0; i < 3; i++) {
          const w = 15 - i * 4, top = base - 10 - i * 8 - 8;
          ctx.fillStyle = '#1f4a3a'; ctx.beginPath(); ctx.moveTo(x - w, base - 6 - i * 8); ctx.lineTo(x, top); ctx.lineTo(x + w, base - 6 - i * 8); ctx.fill();
          ctx.fillStyle = '#f2f8ff'; ctx.beginPath(); ctx.moveTo(x - w * 0.7, base - 9 - i * 8); ctx.lineTo(x, top); ctx.lineTo(x + w * 0.6, base - 10 - i * 8); ctx.quadraticCurveTo(x, base - 13 - i * 8, x - w * 0.7, base - 9 - i * 8); ctx.fill();
        }
      } else {
        // cây cháy đen, đầu cành còn than đỏ
        ctx.strokeStyle = '#140c0c'; ctx.lineCap = 'round';
        const br = (x0, y0, a, len, w, d) => { const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); if (d > 0) { br(x1, y1, a - 0.5, len * 0.7, w * 0.65, d - 1); br(x1, y1, a + 0.45, len * 0.65, w * 0.65, d - 1); } else if (t) { ctx.fillStyle = `rgba(255, ${120 + 80 * Math.sin(t / 300 + x1)}, 40, 0.9)`; ctx.fillRect(x1 - 1, y1 - 1, 2, 2); } };
        br(x, base, -Math.PI / 2 + (rnd(gx, gy) - 0.5) * 0.3, 11, 3.2, 2);
      }
      return;
    }
    if (kind === 'stone') {
      // cột đá khắc, đỉnh có phù văn sáng
      const x = px + TILE / 2, base = py + TILE - 2, k = t ? 0.6 + 0.4 * Math.sin(t / 700 + gx) : 0.8;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 2, base, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
      const cg = ctx.createLinearGradient(x - 7, 0, x + 7, 0); cg.addColorStop(0, '#8e877d'); cg.addColorStop(0.5, '#b8b0a4'); cg.addColorStop(1, '#5d574f');
      ctx.fillStyle = cg; ctx.fillRect(x - 7, base - 30, 14, 30);
      ctx.fillStyle = '#4b463f'; ctx.fillRect(x - 9, base - 33, 18, 4); ctx.fillRect(x - 9, base - 3, 18, 3);
      ctx.save(); ctx.shadowColor = th.rune; ctx.shadowBlur = 8 * k; ctx.fillStyle = th.rune; ctx.globalAlpha = 0.5 + 0.5 * k;
      ctx.font = '700 11px serif'; ctx.textAlign = 'center'; ctx.fillText('☯', x, base - 14); ctx.restore();
      return;
    }
    if (kind === 'lantern') {
      // đèn đá: đế, thân, hộp đèn sáng (lửa ấm, quầng màu cực), mái cong
      const x = px + TILE / 2, base = py + TILE - 2, k = t ? 0.75 + 0.25 * Math.sin(t / 260 + gx * 1.7) : 0.85;
      const gg = ctx.createRadialGradient(x, base - 19, 2, x, base - 19, TILE * 1.3);
      gg.addColorStop(0, `rgba(255, 210, 130, ${0.45 * k})`); gg.addColorStop(0.5, `rgba(${th.glow}, ${0.12 * k})`); gg.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = gg; ctx.fillRect(x - TILE * 1.3, base - 19 - TILE * 1.3, TILE * 2.6, TILE * 2.6);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 2, base, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d675e'; ctx.fillRect(x - 8, base - 4, 16, 4); ctx.fillRect(x - 3, base - 12, 6, 8);
      ctx.fillStyle = '#857e73'; ctx.fillRect(x - 7, base - 14, 14, 3);
      ctx.fillStyle = '#5a544c'; ctx.fillRect(x - 6, base - 24, 12, 10);
      ctx.fillStyle = `rgba(255, ${200 + 40 * k}, 120, ${0.85 * k + 0.15})`; ctx.fillRect(x - 4, base - 22, 8, 6);
      ctx.fillStyle = '#4a453f'; ctx.beginPath(); ctx.moveTo(x - 10, base - 24); ctx.quadraticCurveTo(x, base - 33, x + 10, base - 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#857e73'; ctx.fillRect(x - 1.5, base - 33, 3, 3);
      return;
    }
    if (kind === 'dragon_statue') {
      // tượng thần thú trên bệ đá, quầng sáng màu cực
      const x = px + TILE / 2, base = py + TILE, k = t ? 0.6 + 0.4 * Math.sin(t / 900 + gx) : 0.8;
      const gg = ctx.createRadialGradient(x, base - 22, 4, x, base - 22, TILE * 1.1); gg.addColorStop(0, `rgba(${th.glow}, ${0.35 * k})`); gg.addColorStop(1, `rgba(${th.glow}, 0)`);
      ctx.fillStyle = gg; ctx.fillRect(x - TILE * 1.2, base - TILE * 1.8, TILE * 2.4, TILE * 2.4);
      ctx.fillStyle = '#5a554e'; ctx.fillRect(x - 14, base - 9, 28, 9); ctx.fillStyle = '#7d776e'; ctx.fillRect(x - 12, base - 12, 24, 4);
      const im = image('npcs/pole_' + pole);
      if (im.complete) { ctx.save(); ctx.globalAlpha = 0.95; ctx.drawImage(im, x - 22, base - 52, 44, 44); ctx.restore(); }
    }
  }
  // vòng phù văn quay quanh đài canh, cột sáng (sau các ô, trước người / NPC)
  function poleAltar(m, cx, cy, t) {
    const th = POLE_THEME[m.pole];
    if (!th) return;
    const ax = POLE_ALTAR[0] * TILE + TILE / 2 - cx, ay = POLE_ALTAR[1] * TILE + TILE / 2 - cy, R = TILE * 2.6, k = t ? 0.6 + 0.4 * Math.sin(t / 800) : 0.8;
    ctx.save();
    ctx.strokeStyle = `rgba(${th.glow}, ${0.35 + 0.3 * k})`; ctx.lineWidth = 2; ctx.shadowColor = th.rune; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.ellipse(ax, ay, R, R * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ax, ay, R * 0.55, R * 0.44, 0, 0, Math.PI * 2); ctx.stroke();
    const glyphs = '☰☱☲☳☴☵☶☷';
    ctx.fillStyle = th.rune; ctx.font = '700 14px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + (t ? t / 9000 : 0); ctx.globalAlpha = 0.55 + 0.45 * Math.sin((t || 0) / 500 + i); ctx.fillText(glyphs[i], ax + Math.cos(a) * R * 0.78, ay + Math.sin(a) * R * 0.62); }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    // cột sáng từ tâm đài
    const gg = ctx.createLinearGradient(ax, ay - TILE * 5, ax, ay);
    gg.addColorStop(0, `rgba(${th.glow}, 0)`); gg.addColorStop(1, `rgba(${th.glow}, ${0.18 + 0.12 * k})`);
    ctx.fillStyle = gg; ctx.fillRect(ax - TILE * 0.7, ay - TILE * 5, TILE * 1.4, TILE * 5);
    // hạt sáng bay lên
    if (t) for (let i = 0; i < 10; i++) { const ph = (t / 2600 + i / 10) % 1, x = ax + Math.sin(i * 2.3 + t / 1200) * R * 0.5, y = ay - ph * TILE * 4; ctx.fillStyle = `rgba(${th.glow}, ${0.8 * (1 - ph)})`; ctx.fillRect(x, y, 2, 2); }
    ctx.restore();
  }
  // lớp trên cùng: chớp giông (Đông), ánh lửa (Nam), sương lạnh (Bắc), nắng chiều (Tây)
  let poleBolt = null;
  function poleOver(m, cx, cy, t) {
    const W = VW(), H = VH();
    if (m.pole === 'dong') {
      if (!poleBolt && rnd(Math.floor(t / 1000), 3) < 0.07 && Math.floor(t / 1000) !== (poleOver.last || 0)) {
        poleOver.last = Math.floor(t / 1000);
        const x0 = 60 + rnd(t, 1) * (W - 120), pts = [[x0, 0]];
        for (let y = 0; y < POLE_SKY * TILE - cy; y += 18) pts.push([pts[pts.length - 1][0] + (rnd(y + t, 2) - 0.5) * 30, y + 18]);
        poleBolt = { pts, at: t };
        if (window.Sound && Math.random() < 0.5) setTimeout(() => window.Sound.play('thunder'), 400);
      }
      if (poleBolt) {
        const age = t - poleBolt.at;
        if (age > 450) poleBolt = null;
        else {
          ctx.fillStyle = `rgba(220, 240, 255, ${0.22 * (1 - age / 450)})`; ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = `rgba(235, 250, 255, ${1 - age / 450})`; ctx.lineWidth = 2.4; ctx.shadowColor = '#bfe8ff'; ctx.shadowBlur = 12;
          ctx.beginPath(); poleBolt.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.shadowBlur = 0;
        }
      }
    } else if (m.pole === 'nam') {
      const g = ctx.createLinearGradient(0, H, 0, H * 0.5); g.addColorStop(0, `rgba(255, 90, 30, ${0.12 + 0.05 * Math.sin(t / 600)})`); g.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (m.pole === 'bac') {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(200, 230, 255, 0)'); g.addColorStop(1, 'rgba(200, 230, 255, 0.22)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (m.pole === 'tay') {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255, 190, 110, 0.12)'); g.addColorStop(1, 'rgba(255, 150, 80, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
  // B3: Ruộng Bậc Thang — mạ lúa mọc thành hàng trên ô nước
  // ---------- Biển Long Vương: cát, dừa, nước theo độ sâu, sóng dạt bờ, hải âu (vẽ bằng code, không cần hình) ----------
  const SEA_KINDS = { sand: 1, palm: 1, water: 1, deep_water: 1, boat: 1, pier_v: 1, pier_h: 1, dirt: 1, rock: 1 };
  const WET = { water: 1, deep_water: 1, boat: 1, pier_v: 1, pier_h: 1 };
  // mép trên của cát / của biển theo cột (ô), ranh nối mềm giữa các cột (như chân trời Đồi Sáo Diều)
  const seaCols = new Map();
  function seaEdges(m) {
    let e = seaCols.get(m.id);
    if (e) return e;
    const W = m.tiles[0].length, H = m.tiles.length, sand = [], shore = [];
    for (let x = 0; x < W; x++) {
      let a = H, b = H;
      for (let y = 4; y < H; y++) { const k = kindAt(m, x, y); if (a === H && (k === 'sand' || WET[k] || k === 'palm')) a = y; if (WET[k]) { b = y; break; } }
      sand.push(a); shore.push(b);
    }
    e = { sand, shore };
    seaCols.set(m.id, e);
    return e;
  }
  function edgeY(arr, wx, seed) {
    const w = arr.length, a = wx / TILE - 0.5, c0 = Math.floor(a), t = a - c0;
    const v = (c) => arr[Math.max(0, Math.min(w - 1, c))];
    const k = Math.max(0, Math.min(1, (t - 0.15) / 0.7)), s = k * k * (3 - 2 * k);
    return (v(c0) + (v(c0 + 1) - v(c0)) * s) * TILE + 2.4 * Math.sin(wx * 0.07 + seed) + 1.3 * Math.sin(wx * 0.19 + seed * 2) + 0.6 * Math.sin(wx * 0.41);
  }
  // tấm vân cát lặp liền mạch (128 px, chu kỳ khớp mép nên không lộ chỗ nối)
  let sandPat = null;
  function sandPattern() {
    if (sandPat) return sandPat;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, P = (2 * Math.PI) / N;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const n = (Math.sin(x * P * 2 + Math.sin(y * P * 3) * 1.5) + Math.sin(y * P * 4 + x * P) * 0.6 + Math.sin((x + y) * P * 6) * 0.25) / 1.85;
        const ripple = Math.sin(y * P * 11 + Math.sin(x * P * 2) * 2.2) * 0.5 + 0.5;
        const grain = rnd(x * 131 + y * 17, 7) - 0.5;
        const l = 1 + n * 0.045 - ripple * 0.03 + grain * 0.07;
        const i = (y * N + x) * 4;
        d[i] = Math.min(255, 221 * l); d[i + 1] = Math.min(255, 197 * l); d[i + 2] = Math.min(255, 148 * l); d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    sandPat = ctx.createPattern(c, 'repeat');
    return sandPat;
  }
  // tấm vân đất đường làng (lặp liền mạch)
  let dirtPat = null;
  function dirtPattern() {
    if (dirtPat) return dirtPat;
    const N = 96, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, P = (2 * Math.PI) / N;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const n = (Math.sin(x * P * 3 + Math.sin(y * P * 2) * 2) + Math.sin(y * P * 5 - x * P * 2) * 0.7) / 1.7;
        const grain = rnd(x * 37 + y * 101, 13) - 0.5;
        const l = 1 + n * 0.07 + grain * 0.16;
        const i = (y * N + x) * 4;
        d[i] = Math.min(255, 132 * l); d[i + 1] = Math.min(255, 98 * l); d[i + 2] = Math.min(255, 58 * l); d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    dirtPat = ctx.createPattern(c, 'repeat');
    return dirtPat;
  }
  // đường đất liền mạch: mỗi ô đất là một đốm tròn, nối sang ô đất / cổng bên cạnh, mép mềm (bóng tối nhẹ ngoài rìa)
  function roadWorld(m, x0, y0, x1, y1) {
    const isRoad = (x, y) => { const k = kindAt(m, x, y); return k === 'dirt' || k === 'portal'; };
    const shape = (grow) => {
      ctx.beginPath();
      for (let y = y0 - 1; y <= y1 + 1; y++) {
        for (let x = x0 - 1; x <= x1 + 1; x++) {
          if (kindAt(m, x, y) !== 'dirt') continue;
          const cx0 = x * TILE + TILE / 2, cy0 = y * TILE + TILE / 2, r = TILE * 0.5 + grow;
          ctx.moveTo(cx0 + r, cy0); ctx.arc(cx0, cy0, r, 0, Math.PI * 2);
          if (isRoad(x + 1, y)) ctx.rect(cx0, cy0 - r * 0.86, TILE, r * 1.72);
          if (isRoad(x, y + 1)) ctx.rect(cx0 - r * 0.86, cy0, r * 1.72, TILE);
        }
      }
    };
    shape(4); ctx.fillStyle = 'rgba(60, 45, 25, 0.28)'; ctx.fill();
    shape(0); ctx.fillStyle = dirtPattern(); ctx.fill();
  }
  // đá ghềnh tròn (thay hình đá vuông): khối đá bóng bẩy, rêu, bọt nước quanh chân nếu đứng trong nước
  function boulder(x, y, gx, gy, wet, t) {
    const r = 12 + rnd(gx * 3 + gy, 5) * 3;
    ctx.save();
    if (wet && t) { ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(t / 500 + gx)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + r * 0.45, r * 1.1, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 2, y + r * 0.5, r, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 2, x, y, r);
    gr.addColorStop(0, '#a49a8c'); gr.addColorStop(0.6, '#6f665c'); gr.addColorStop(1, '#3e3832');
    ctx.fillStyle = gr; ctx.beginPath();
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2, rr = r * (0.82 + rnd(gx * 7 + gy * 5 + i, 3) * 0.22); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.78); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90, 130, 70, 0.45)'; ctx.beginPath(); ctx.ellipse(x - r * 0.2, y - r * 0.45, r * 0.45, r * 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // vẽ cả vùng biển: cát → biển (màu theo khoảng cách tới bờ) → gợn / nắng → sóng dạt bờ → cầu tàu, thuyền, dừa → hải âu
  // thuyền thúng (đan tre tròn) nổi trên nước, nghiêng nhẹ theo sóng
  function basketBoat(x, y, tilt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(10, 40, 70, 0.35)'; ctx.beginPath(); ctx.ellipse(1, 4, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5428'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3014'; ctx.beginPath(); ctx.ellipse(0, -1, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200, 160, 90, 0.55)'; ctx.lineWidth = 0.8;
    for (let i = -9; i <= 9; i += 3) { ctx.beginPath(); ctx.moveTo(i, -6); ctx.lineTo(i * 0.9, 5); ctx.stroke(); }
    ctx.strokeStyle = '#a07438'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.stroke();
    // mái chèo gác ngang
    ctx.strokeStyle = '#c09050'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-15, 4); ctx.lineTo(12, -6); ctx.stroke();
    ctx.restore();
  }
  function seaWorld(m, cx, cy, x0, y0, x1, y1, t) {
    const e = seaEdges(m), L = x0 * TILE - TILE, R = (x1 + 2) * TILE, B = (m.tiles.length + 1) * TILE;
    const sandTop = (wx) => edgeY(e.sand, wx, 1.1), shoreY = (wx) => edgeY(e.shore, wx, 2.7);
    ctx.save();
    ctx.translate(-cx, -cy);
    roadWorld(m, x0, y0, x1, y1);
    // cát: một mảng liền, mép trên cong mềm giáp cỏ
    ctx.beginPath(); ctx.moveTo(L, B);
    for (let wx = L; wx <= R; wx += 4) ctx.lineTo(wx, sandTop(wx));
    ctx.lineTo(R, B); ctx.closePath();
    ctx.fillStyle = sandPattern(); ctx.fill();
    // mép cỏ → cát: viền tối mềm và vài chùm cỏ lấn ra cát
    ctx.strokeStyle = 'rgba(70, 90, 40, 0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); for (let wx = L; wx <= R; wx += 4) { const y = sandTop(wx) + 1; if (wx === L) ctx.moveTo(wx, y); else ctx.lineTo(wx, y); } ctx.stroke();
    for (let wx = Math.ceil(L / 9) * 9; wx <= R; wx += 9) {
      if (rnd(wx, 3) < 0.55) continue;
      const y = sandTop(wx) + 2, sw = t ? Math.sin(t / 900 + wx) * 1.2 : 0;
      ctx.strokeStyle = 'rgba(74, 120, 50, 0.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(wx, y); ctx.lineTo(wx - 2 + sw, y + 5); ctx.moveTo(wx, y); ctx.lineTo(wx + 2 + sw, y + 6); ctx.stroke();
    }
    // biển: mép trên là đường bờ cong; màu theo độ sâu (gradient từ bờ ra khơi)
    const top = Math.min(...e.shore) * TILE;
    const g = ctx.createLinearGradient(0, top, 0, top + 7 * TILE);
    g.addColorStop(0, '#46c6cc'); g.addColorStop(0.35, '#2a8fb0'); g.addColorStop(1, '#123a70');
    ctx.beginPath(); ctx.moveTo(L, B);
    for (let wx = L; wx <= R; wx += 4) ctx.lineTo(wx, shoreY(wx));
    ctx.lineTo(R, B); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    // dải nước nông xanh ngọc ôm theo bờ
    ctx.strokeStyle = 'rgba(120, 230, 225, 0.32)'; ctx.lineWidth = 26;
    ctx.beginPath(); for (let wx = L; wx <= R; wx += 6) { const y = shoreY(wx) + 6; if (wx === L) ctx.moveTo(wx, y); else ctx.lineTo(wx, y); } ctx.stroke();
    if (t) {
      // gợn sóng dài trôi ngang + đốm nắng lấp lánh, rải liên tục theo tọa độ thế giới
      const ys = Math.floor((cy) / 14) * 14, ye = cy + VH() + 14;
      for (let wy = Math.max(ys, top); wy <= ye; wy += 14) {
        const deep = Math.min(1, (wy - top) / (7 * TILE));
        for (let k = 0; k < 3; k++) {
          const span = 160, ph = ((t / (2600 + k * 700)) * span + rnd(wy, k) * span) % span;
          const wx = Math.floor(L / span) * span + ph + k * 53;
          for (let x = wx; x < R; x += span) {
            ctx.fillStyle = `rgba(230, 250, 255, ${0.13 - deep * 0.06})`;
            ctx.fillRect(x, wy + Math.sin(x * 0.05 + t / 900) * 2, 18 + k * 6, 1.4);
          }
        }
      }
      for (let i = 0; i < 40; i++) {
        const wx = L + rnd(i, 11) * (R - L), wy = top + rnd(i, 23) * (B - top), a = Math.max(0, Math.sin(t / 320 + i * 1.7));
        ctx.fillStyle = `rgba(255, 255, 240, ${a * 0.5})`; ctx.fillRect(wx, wy, 2, 2);
      }
    }
    ctx.restore();
    // sóng dạt bờ: lưỡi nước + bọt trắng dâng lên cát rồi rút, lệch nhịp mềm dọc bờ, để lại vệt cát ướt
    if (t) {
      const reach = (wx) => {
        const ph = (t / 4400 + Math.sin(wx * 0.006) * 0.35 + wx * 0.0011) % 1;
        const up = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI / 2) : Math.cos(((ph - 0.35) / 0.65) * Math.PI / 2);
        return up * TILE * 0.6;
      };
      const pts = [];
      for (let wx = L; wx <= R; wx += 4) pts.push([wx, shoreY(wx), reach(wx)]);
      ctx.fillStyle = 'rgba(150, 118, 70, 0.22)';
      ctx.beginPath(); pts.forEach(([x, y, r], i) => (i ? ctx.lineTo(x, y - r - 5) : ctx.moveTo(x, y - r - 5))); for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(125, 220, 222, 0.55)';
      ctx.beginPath(); pts.forEach(([x, y, r], i) => (i ? ctx.lineTo(x, y - r) : ctx.moveTo(x, y - r))); for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); pts.forEach(([x, y, r], i) => { const yy = y - r - 1 - Math.sin(x * 0.2 + t / 450) * 1.2; if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); }); ctx.stroke();
      for (const [x, y, r] of pts) if (rnd(x, 5) < 0.3) { ctx.fillStyle = `rgba(255,255,255,${0.6 * r / (TILE * 0.6)})`; ctx.fillRect(x, y - r + 3 + rnd(x, 9) * 4, 1.6, 1.6); }
    }
    ctx.restore();
    // cầu tàu, thuyền, dừa: vẽ đè lên mặt nước / cát
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = kindAt(m, x, y), px = Math.round(x * TILE - cx), py = Math.round(y * TILE - cy);
        if (k === 'pier_v' || k === 'pier_h') { const im = image('tiles/' + k); if (im.complete) ctx.drawImage(im, px, py, TILE, TILE); }
        else if (k === 'boat') basketBoat(px + TILE / 2, py + TILE / 2 + (t ? Math.sin(t / 700 + x) * 1.5 : 0), t ? Math.sin(t / 900 + x) * 0.08 : 0);
        else if (k === 'palm') palmTile(px, py, x, y, t, null);
        else if (k === 'rock') boulder(px + TILE / 2, py + TILE / 2, x, y, !!WET[kindAt(m, x, y + 1)] || !!WET[kindAt(m, x + 1, y)], t);
      }
    }
    seaShore(m, cx, cy, x0, y0, x1, y1, t, true);
  }
  const isSea = (k) => k === 'water' || k === 'deep_water' || k === 'boat';
  const kindAt = (m, x, y) => WORLD.legend[(m.tiles[y] || '')[x]];
  // khoảng cách (ô) tới bờ gần nhất phía trên, để tô nước nông → sâu
  function seaDepth(m, x, y) {
    let d = 0;
    // cầu tàu đứng trên nước: tính như nước (không làm cột dưới cầu nông lại)
    const wet = (k) => isSea(k) || k === 'pier_v' || k === 'pier_h';
    while (d < 8 && wet(kindAt(m, x, y - d - 1))) d++;
    return d;
  }
  // cát mịn: vân sáng / tối liền mạch qua các ô (nhiễu theo tọa độ thế giới), gợn cát cong nối tiếp, hạt nhỏ dày và mờ;
  // vẽ sẵn mỗi ô một lần (cache) cho nhẹ
  const sandCache = new Map();
  const sandNoise = (x, y) => (Math.sin(x * 0.11 + y * 0.07) + Math.sin(x * 0.05 - y * 0.13 + 1.7) + Math.sin((x + y) * 0.031 + 4.1)) / 3;
  function sandTile(px, py, gx, gy) {
    const key = gx + ',' + gy;
    let c = sandCache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = TILE;
      const g = c.getContext('2d');
      g.fillStyle = '#dcc493'; g.fillRect(0, 0, TILE, TILE);
      // vân lớn: ô 4×4 px, sáng / tối rất nhẹ theo nhiễu liền mạch
      for (let y = 0; y < TILE; y += 4) {
        for (let x = 0; x < TILE; x += 4) {
          const n = sandNoise(gx * TILE + x, gy * TILE + y);
          g.fillStyle = n > 0 ? `rgba(255, 246, 215, ${n * 0.22})` : `rgba(150, 112, 60, ${-n * 0.16})`;
          g.fillRect(x, y, 4, 4);
        }
      }
      // gợn cát do gió: đường cong mảnh theo tọa độ thế giới (nối liền giữa các ô)
      g.strokeStyle = 'rgba(160, 125, 70, 0.10)'; g.lineWidth = 1;
      for (let k = -1; k < 4; k++) {
        const base = k * 11 - ((gy * TILE) % 11);
        g.beginPath();
        for (let x = 0; x <= TILE; x += 2) { const wx = gx * TILE + x; const y = base + Math.sin(wx * 0.09 + k) * 2.5; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
      }
      // hạt cát li ti
      for (let i = 0; i < 70; i++) {
        const r1 = rnd(gx * 31 + gy * 17 + i * 7, 97), r2 = rnd(gx * 13 + gy * 29 + i * 11, 89), r3 = rnd(gx * 7 + gy * 3 + i, 41);
        g.fillStyle = r3 < 0.5 ? 'rgba(120, 90, 50, 0.16)' : r3 < 0.85 ? 'rgba(255, 250, 230, 0.35)' : 'rgba(190, 150, 95, 0.3)';
        g.fillRect(Math.floor(r1 * TILE), Math.floor(r2 * TILE), 1, 1);
      }
      sandCache.set(key, c);
    }
    ctx.drawImage(c, px, py, TILE, TILE);
  }
  // ô có cát bên cạnh (dừa / đá trên bãi cát thì lót cát; trên cỏ thì giữ nền cỏ)
  const nearSand = (m, x, y) => [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dy]) => kindAt(m, x + dx, y + dy) === 'sand').length >= 2;
  function palmTile(px, py, gx, gy, t, m) {
    if (m && nearSand(m, gx, gy)) sandTile(px, py, gx, gy);
    const sway = t ? Math.sin(t / 1100 + gx * 0.9) * 2.5 : 0;
    const bx = px + TILE / 2, by = py + TILE - 2, tx = bx + 5 + sway, ty = py + 4;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(bx + 6, by, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
    // thân cong có đốt
    ctx.strokeStyle = '#7a5530'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx - 2, py + TILE * 0.45, tx, ty); ctx.stroke();
    ctx.strokeStyle = '#5a3c20'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) { const k = i / 6, x = bx + (tx - bx) * k - 1.5, y = by + (ty - by) * k; ctx.beginPath(); ctx.moveTo(x - 1.5, y); ctx.lineTo(x + 1.5, y); ctx.stroke(); }
    // tàu lá xòe, lay theo gió
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.62 + sway * 0.03, len = 13 + (i % 2) * 3;
      const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.6 + 6;
      ctx.strokeStyle = i % 2 ? '#2f7a34' : '#3c9440'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + ex) / 2, Math.min(ty, ey) - 5, ex, ey); ctx.stroke();
    }
    ctx.fillStyle = '#6a4a22'; ctx.beginPath(); ctx.arc(tx - 1, ty + 2, 1.8, 0, Math.PI * 2); ctx.arc(tx + 2, ty + 3, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // sóng dạt vào bờ: dải bọt trắng ở mép nước giáp cát, dâng lên cát rồi rút (để lại vệt cát ướt), lệch nhịp theo cột
  function seaShore(m, cx, cy, x0, y0, x1, y1, t, gullsOnly) {
    if (!t) return;
    ctx.save();
    if (!gullsOnly) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = kindAt(m, x, y);
        if (!isSea(k) || !GROUND[kindAt(m, x, y - 1)] && kindAt(m, x, y - 1) !== 'palm') continue;
        const px = x * TILE - cx, py = y * TILE - cy;
        const ph = ((t / 4200) + x * 0.045) % 1;
        // dâng nhanh, rút chậm
        const up = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI / 2) : Math.cos(((ph - 0.35) / 0.65) * Math.PI / 2);
        const reach = up * TILE * 0.55;
        // vệt cát ướt
        ctx.fillStyle = `rgba(150, 120, 70, ${0.28 * up})`;
        ctx.fillRect(px, py - reach - 3, TILE, reach + 3);
        // lưỡi sóng nước trong
        ctx.fillStyle = 'rgba(120, 215, 220, 0.55)';
        ctx.fillRect(px, py - reach, TILE, reach);
        // mép bọt gợn
        ctx.fillStyle = `rgba(255, 255, 255, ${0.5 + 0.4 * up})`;
        ctx.beginPath();
        ctx.moveTo(px, py - reach);
        for (let i = 0; i <= 4; i++) ctx.lineTo(px + (i * TILE) / 4, py - reach - 1.5 - Math.sin(i * 1.7 + x + t / 500) * 1.5);
        ctx.lineTo(px + TILE, py - reach + 2.5); ctx.lineTo(px, py - reach + 2.5); ctx.closePath(); ctx.fill();
        // bọt li ti
        for (let i = 0; i < 4; i++) {
          const r = rnd(x * 19 + i * 5, 61);
          ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * up})`;
          ctx.fillRect(px + r * TILE, py - reach + 3 + (i % 2) * 3, 1.6, 1.6);
        }
      }
    }
    }
    // hải âu bay ngang trên biển (3 con, vòng lặp chậm)
    ctx.strokeStyle = 'rgba(250, 250, 250, 0.9)'; ctx.lineWidth = 1.4;
    const W = m.tiles[0].length * TILE;
    for (let i = 0; i < 3; i++) {
      const gx = ((t / (90 + i * 25) + i * 300) % (W + 200)) - 100 - cx;
      const gy = (m.tiles.length - 7 + i * 1.6) * TILE - cy + Math.sin(t / 700 + i) * 8;
      const flap = Math.sin(t / 140 + i * 2) * 3;
      ctx.beginPath(); ctx.moveTo(gx - 6, gy - flap); ctx.quadraticCurveTo(gx - 3, gy - 3, gx, gy); ctx.quadraticCurveTo(gx + 3, gy - 3, gx + 6, gy - flap); ctx.stroke();
    }
    ctx.restore();
  }

  function paddy(px, py, gx, gy, t) {
    ctx.strokeStyle = 'rgba(150, 200, 70, 0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const bx = px + 4 + c * 8 + (r % 2) * 3, by = py + 9 + r * 9, sw = t ? Math.sin(t / 700 + gx * 0.5 + c) * 1.4 : 0;
        ctx.moveTo(bx, by); ctx.lineTo(bx - 2 + sw, by - 6);
        ctx.moveTo(bx, by); ctx.lineTo(bx + 2 + sw, by - 6);
        ctx.moveTo(bx, by); ctx.lineTo(bx + sw, by - 7);
      }
    }
    ctx.stroke();
  }

  // B9: mép ô mềm + bóng đổ + trang trí rải theo ô (chỉ vẽ, vị trí cố định theo ô, không chắn đường)
  const WALLS = new Set(['#', 'R', 'S', 'I', 'K', 'T', 'Y']);
  const WATERS = new Set(['~', '=']);
  const DECOR = {
    forest: ['pebble', 'flower', 'mushroom', 'flower'], swamp: ['mushroom', 'reed', 'pebble'], camp: ['pebble', 'bone', 'pebble'],
    graveyard: ['bone', 'pebble', 'crack'], mountain: ['pebble', 'crack', 'pebble'], lair: ['crack', 'pebble', 'bone'], grass: ['flower', 'pebble', 'flower'],
  };
  function groundFx(m, x0, y0, x1, y1, cx, cy, t, fx) {
    const at = (x, y) => (m.tiles[y] || '')[x];
    const theme = ((m.floor || '').split('/')[1] || 'grass');
    const decor = DECOR[theme] || DECOR.grass;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = at(x, y), px = Math.round(x * TILE - cx), py = Math.round(y * TILE - cy);
        // bóng đổ của tường / đá / cây xuống ô đi được ngay dưới
        if (WALK.has(c) && WALLS.has(at(x, y - 1))) {
          const g = ctx.createLinearGradient(0, py, 0, py + 11);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.32)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g; ctx.fillRect(px, py, TILE, 11);
        }
        if (WALK.has(c) && WALLS.has(at(x - 1, y))) {
          const g = ctx.createLinearGradient(px, 0, px + 6, 0);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.18)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g; ctx.fillRect(px, py, 6, TILE);
        }
        // bờ nước: nước sát bờ tối hơn, viền bọt sáng lăn tăn
        if (WATERS.has(c)) {
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const n = at(x + dx, y + dy);
            if (n == null || WATERS.has(n) || !WALK.has(n)) continue;
            const vert = dy !== 0;
            // dải sáng mềm sát bờ (bọt), nhấp nhô nhẹ theo thời gian
            const pulse = fx ? 0.22 + 0.06 * Math.sin(t / 900 + x * 1.3 + y) : 0.24;
            const g = vert
              ? ctx.createLinearGradient(0, dy > 0 ? py + TILE : py, 0, dy > 0 ? py + TILE - 7 : py + 7)
              : ctx.createLinearGradient(dx > 0 ? px + TILE : px, 0, dx > 0 ? px + TILE - 7 : px + 7, 0);
            g.addColorStop(0, `rgba(225, 240, 255, ${pulse})`); g.addColorStop(1, 'rgba(225, 240, 255, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(vert ? px : (dx > 0 ? px + TILE - 7 : px), vert ? (dy > 0 ? py + TILE - 7 : py) : py, vert ? TILE : 7, vert ? 7 : TILE);
          }
        }
        // đường đất lấn mép mềm vào cỏ / nền
        if (c === ':') {
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const n = at(x + dx, y + dy);
            if (n !== ',' && n !== '.' && n !== '*') continue;
            ctx.fillStyle = 'rgba(150, 112, 62, 0.55)';
            for (let i = 0; i < 5; i++) {
              const k = (i + rnd(x * 5 + i, y * 3 + dx + dy * 2)) / 5, r = 1.6 + rnd(x + i, y - i) * 2.4;
              const bx = dx ? (dx > 0 ? px + TILE + r * 0.6 : px - r * 0.6) : px + k * TILE;
              const by = dy ? (dy > 0 ? py + TILE + r * 0.6 : py - r * 0.6) : py + k * TILE;
              ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
            }
          }
        }
        // trang trí rải: ~12 % ô nền / cỏ, không ở ô cổng, cạnh tường
        if ((c === '.' || c === ',') && rnd(x * 11 + 3, y * 17 + 5) < 0.12) {
          const kind = decor[Math.floor(rnd(x + 31, y + 7) * decor.length)];
          const dx = px + 6 + rnd(x, y * 2) * (TILE - 12), dy = py + 8 + rnd(x * 2, y) * (TILE - 14);
          decorAt(kind, dx, dy, x, y);
        }
      }
    }
  }
  // Tết (TetFx mục "village"): cây nêu, đèn lồng lắc lư, chậu mai / đào, câu đối, mâm ngũ quả ở các ô trong RULES.tet.village_decor
  function tetVillage(now, cx, cy, fx) {
    const list = (window.TetFx.info && window.TetFx.info.village_decor) || [];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const [x, y, emo] of list) {
      const px = x * TILE - cx + TILE / 2, py = y * TILE - cy + TILE;
      const tall = emo === '🎋', lamp = emo === '🏮', small = emo === '🧧';
      const size = tall ? 58 : small ? 20 : lamp ? 30 : 32;
      ctx.font = `${size}px serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(px, py - 3, size * 0.35, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; // biểu tượng màu: vẽ đậm, không mang độ trong của bóng
      ctx.save();
      if (lamp) {
        // đèn lồng treo trên cột, lắc lư
        ctx.translate(px, py - 34);
        if (fx) ctx.rotate(Math.sin(now / 700 + x) * 0.18);
        ctx.fillText(emo, 0, size);
      } else if (small) {
        ctx.fillText(emo, px, py - 8);
      } else {
        if (tall && fx) { ctx.translate(px, py); ctx.rotate(Math.sin(now / 1500) * 0.03); ctx.fillText(emo, 0, -2); } else ctx.fillText(emo, px, py - 2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function decorAt(kind, x, y, gx, gy) {
    if (kind === 'pebble') {
      ctx.fillStyle = 'rgba(160, 155, 150, 0.75)'; ctx.beginPath(); ctx.ellipse(x, y, 2.4, 1.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(120, 115, 110, 0.7)'; ctx.beginPath(); ctx.ellipse(x + 3.5, y + 1.5, 1.6, 1.1, 0, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'flower') {
      const col = ['#f2d24a', '#f08aa8', '#ffffff', '#b38cff'][Math.floor(rnd(gx + 3, gy + 9) * 4)];
      for (const [ox, oy] of [[0, 0], [4, 2], [-3, 3]]) {
        ctx.fillStyle = '#4f8a3a'; ctx.fillRect(x + ox, y + oy, 1, 3);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + ox + 0.5, y + oy, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (kind === 'mushroom') {
      ctx.fillStyle = '#e8dcc2'; ctx.fillRect(x - 0.8, y - 1, 1.8, 3.5);
      ctx.fillStyle = rnd(gx, gy) > 0.5 ? '#c0392b' : '#b08050';
      ctx.beginPath(); ctx.ellipse(x, y - 1.2, 3, 2, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 1.5, y - 2.4, 1, 1);
    } else if (kind === 'reed') {
      ctx.strokeStyle = 'rgba(140, 160, 80, 0.9)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(x + i * 2, y + 3); ctx.lineTo(x + i * 3, y - 6); } ctx.stroke();
      ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x - 0.6, y - 7, 1.6, 3);
    } else if (kind === 'bone') {
      ctx.strokeStyle = 'rgba(230, 225, 210, 0.8)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 4, y + 1); ctx.lineTo(x + 4, y - 1); ctx.stroke();
      ctx.fillStyle = 'rgba(230, 225, 210, 0.8)';
      for (const [ox, oy] of [[-4, 1], [4, -1]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, 1.5, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'crack') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 5, y - 2); ctx.lineTo(x - 1, y); ctx.lineTo(x + 1, y - 3); ctx.lineTo(x + 5, y + 1); ctx.moveTo(x - 1, y); ctx.lineTo(x, y + 4); ctx.stroke();
    }
  }

  // B7: bụi cỏ — 3 lá cỏ mảnh lay theo gió (lệch pha theo vị trí, gió thổi từng đợt)
  function grassFx(t, tufts) {
    ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    const gust = 0.6 + 0.4 * Math.sin(t / 2300);
    for (const [px, py, x, y] of tufts) {
      const bx = px + 6 + rnd(x, y + 3) * (TILE - 14), by = py + 12 + rnd(x + 5, y) * (TILE - 14);
      const sw = Math.sin(t / 650 + x * 0.9 + y * 0.4) * 2.6 * gust;
      ctx.strokeStyle = rnd(x, y) > 0.5 ? 'rgba(150, 200, 90, 0.85)' : 'rgba(110, 170, 70, 0.85)';
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) { ctx.moveTo(bx + i * 2.5, by); ctx.quadraticCurveTo(bx + i * 3 + sw * 0.5, by - 4, bx + i * 3.5 + sw, by - 7 - Math.abs(i) * -1); }
      ctx.stroke();
    }
  }
  // B7: dấu chân mờ dần 5 giây (tuyết: lõm xanh xám; cát: nâu), cỏ bắn lên khi vừa bước vào bụi cỏ
  function printFx(t, cx, cy) {
    prints = prints.filter((s) => t - s.t0 < 5000);
    for (const s of prints) {
      const a = 0.5 * (1 - (t - s.t0) / 5000), x = s.x * TILE + TILE / 2 - cx, y = s.y * TILE + TILE / 2 + 6 - cy;
      const ang = Math.atan2(s.dy, s.dx) + Math.PI / 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = s.snow ? `rgba(120, 140, 170, ${a})` : `rgba(120, 90, 50, ${a})`;
      ctx.beginPath(); ctx.ellipse(-3.5, -2, 2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(3.5, 3, 2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    rustle = rustle.filter((s) => t - s.t0 < 600);
    for (const s of rustle) {
      const k = (t - s.t0) / 600, x = s.x * TILE + TILE / 2 - cx, y = s.y * TILE + TILE - 6 - cy;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI - Math.PI, r = 4 + k * 12;
        ctx.fillStyle = `rgba(${130 + i * 10}, ${190 - i * 5}, 80, ${0.8 * (1 - k)})`;
        ctx.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8 + k * k * 8, 2, 3);
      }
    }
  }

  function moveFx(t, m, P, cx, cy, px, py) {
    const key = `${P.pos.map}:${P.pos.x},${P.pos.y}`;
    if (lastTile && lastTile.key !== key) {
      if (lastTile.map === P.pos.map) {
        steps.push({ x: lastTile.x, y: lastTile.y, t0: t, wet: '=~'.includes((m.tiles[lastTile.y] || '')[lastTile.x]) });
        const f = m.floor || '';
        if (/mountain|camp/.test(f)) prints.push({ x: lastTile.x, y: lastTile.y, t0: t, dx: P.pos.x - lastTile.x, dy: P.pos.y - lastTile.y, snow: f.includes('mountain') });
        if ((m.tiles[P.pos.y] || '')[P.pos.x] === ',' || ((m.tiles[P.pos.y] || '')[P.pos.x] === '.' && /forest|swamp/.test(f))) rustle.push({ x: P.pos.x, y: P.pos.y, t0: t });
        if (prints.length > 40) prints.shift();
      } else { arrive = t; prints = []; rustle = []; }
      stillSince = t;
    }
    lastTile = { key, map: P.pos.map, x: P.pos.x, y: P.pos.y };
    if (!stillSince) stillSince = t;
    // đứng yên ven hồ: gợn nước lan ra ở ô nước kề bên, mỗi ~1,8 giây
    if (t - stillSince > 600) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isWater(m, P.pos.x + dx, P.pos.y + dy)) continue;
        const k = ((t - stillSince) % 1800) / 1800, x = (P.pos.x + dx) * TILE + TILE / 2 - cx, y = (P.pos.y + dy) * TILE + TILE / 2 - cy;
        ctx.strokeStyle = `rgba(210, 235, 255, ${0.5 * (1 - k)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(x - dx * 8, y - dy * 6, 3 + k * 12, 1.5 + k * 5, 0, 0, Math.PI * 2); ctx.stroke();
        break;
      }
    }
    steps = steps.filter((s) => t - s.t0 < 520);
    for (const s of steps) {
      const k = (t - s.t0) / 520, x = s.x * TILE + TILE / 2 - cx, y = s.y * TILE + TILE - 5 - cy;
      if (s.wet) {
        ctx.strokeStyle = `rgba(200, 235, 255, ${0.6 * (1 - k)})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, 5 + k * 10, 2 + k * 4, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(205, 185, 150, ${0.45 * (1 - k)})`;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + i * (4 + k * 6), y - k * 4 - Math.abs(i) * 1, 2 + k * 2.5, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    if (mark && t - mark.t0 < 900 && mark.map === P.pos.map) {
      const k = (t - mark.t0) / 900, x = mark.x * TILE + TILE / 2 - cx, y = mark.y * TILE + TILE / 2 - cy;
      ctx.strokeStyle = `rgba(240, 207, 122, ${0.9 * (1 - k)})`; ctx.lineWidth = 2;
      for (const d of [0, 0.35]) { const kk = Math.max(0, k - d); ctx.beginPath(); ctx.ellipse(x, y + 8, 4 + kk * 14, 2 + kk * 6, 0, 0, Math.PI * 2); ctx.stroke(); }
    } else if (mark && t - mark.t0 >= 900) mark = null;
    if (arrive && t - arrive < 800) {
      const k = (t - arrive) / 800, x = px + TILE / 2, y = py + TILE - 4;
      const g = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
      g.addColorStop(0, 'rgba(180, 220, 255, 0)'); g.addColorStop(0.5, `rgba(220, 240, 255, ${0.7 * (1 - k)})`); g.addColorStop(1, 'rgba(180, 220, 255, 0)');
      ctx.fillStyle = g; ctx.fillRect(x - 14, y - 70 * (1 - k * 0.3), 28, 70 * (1 - k * 0.3));
      ctx.strokeStyle = `rgba(200, 230, 255, ${0.8 * (1 - k)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 6 + k * 22, 3 + k * 9, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Long Vương nổi: bóng rồng vàng lượn dưới ô nước, bọt vàng sủi lên (vẽ cả khi tắt hiệu ứng, chỉ không động)
  function dragonSpot(t, x, y, fx) {
    const c = x + TILE / 2, d = y + TILE / 2, k = fx ? t : 0;
    const g = ctx.createRadialGradient(c, d, 2, c, d, TILE * 0.9);
    g.addColorStop(0, `rgba(255, 215, 90, ${0.55 + 0.2 * Math.sin(k / 300)})`); g.addColorStop(1, 'rgba(255, 215, 90, 0)');
    ctx.fillStyle = g; ctx.fillRect(c - TILE, d - TILE, TILE * 2, TILE * 2);
    // thân rồng: chuỗi vảy uốn lượn quanh ô
    ctx.fillStyle = 'rgba(120, 80, 0, 0.45)';
    for (let i = 0; i < 9; i++) {
      const a = k / 900 + i * 0.45, r = TILE * 0.32;
      ctx.beginPath(); ctx.arc(c + Math.cos(a) * r, d + Math.sin(a * 1.3) * r * 0.6, 4.5 - i * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    // bọt vàng
    for (let i = 0; i < 6; i++) {
      const p = fx ? (t / 1100 + i / 6) % 1 : i / 6;
      ctx.fillStyle = `rgba(255, 236, 150, ${0.9 * (1 - p)})`;
      ctx.beginPath(); ctx.arc(c + Math.sin(i * 2.4) * TILE * 0.3, d - p * TILE * 0.45, 1.5 + p * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 220, 110, 0.8)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  }

  // Đàn Cá Vàng: vài con cá vàng lượn vòng, lấp lánh (vẽ cả khi tắt hiệu ứng, chỉ không động)
  function schoolSpot(t, x, y, fx) {
    const c = x + TILE / 2, d = y + TILE / 2, k = fx ? t : 0;
    for (let i = 0; i < 5; i++) {
      const a = k / 700 + i * 1.26, r = TILE * (0.18 + 0.06 * (i % 2));
      ctx.save(); ctx.translate(c + Math.cos(a) * r, d + Math.sin(a) * r * 0.7); ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = 'rgba(255, 190, 40, 0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-6, -2); ctx.lineTo(-6, 2); ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) {
      const p = fx ? (t / 500 + i / 4) % 1 : i / 4;
      ctx.fillStyle = `rgba(255, 250, 200, ${0.9 * Math.sin(p * Math.PI)})`;
      ctx.fillRect(x + 4 + ((i * 11) % (TILE - 8)), y + 4 + ((i * 7 + 5) % (TILE - 8)), 2, 2);
    }
    ctx.strokeStyle = 'rgba(255, 200, 80, 0.5)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2); ctx.setLineDash([]);
  }

  // ---------- Đồi Sáo Diều (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long") ----------
  // trời Đồi Sáo Diều: một dải chuyển màu liền (xanh đậm trên cao → xanh nhạt chân trời), ánh nắng, 3 lớp mây mềm trôi
  // (hình mây CC0 `sky/cloud1..5`: xa nhỏ chậm mờ, gần to nhanh rõ; lớp xa ít trôi theo camera hơn → có chiều sâu), sương
  // mỏng ở chân trời, đồi xa mờ dần. Trời cắt theo đường chân trời cong (`horizon`), không theo cạnh ô.
  // Đường chân trời: mặt đồi là một đường cong liền (không theo cạnh ô): mỗi cột lấy mặt đất ngay dưới mép trời, giữa các
  // cột dốc mềm (smoothstep), cộng gợn nhỏ như mô đất. Tọa độ thế giới (pixel), dùng chung cho trời, đồi xa, viền cỏ.
  const groundTop = (m, c) => { let y = 0; while (y < m.tiles.length && (m.tiles[y] || '')[c] === '^') y++; return y * TILE; };
  function horizon(m, wx) {
    const w = m.tiles[0].length, a = wx / TILE - 0.5, c0 = Math.floor(a), t = a - c0;
    const v = (c) => groundTop(m, Math.max(0, Math.min(w - 1, c)));
    const k = Math.max(0, Math.min(1, (t - 0.2) / 0.6)), s = k * k * (3 - 2 * k);
    return v(c0) + (v(c0 + 1) - v(c0)) * s + 2.2 * Math.sin(wx * 0.11 + 1.3) + 1.6 * Math.sin(wx * 0.043) + 0.8 * Math.sin(wx * 0.29);
  }
  // đường cong trên màn hình (bước 3px), dùng cho cắt trời và vẽ viền
  function horizonPts(m, cx, cy) {
    const pts = [];
    for (let sx = -3; sx <= VW() + 3; sx += 3) pts.push([sx, horizon(m, sx + cx) - cy]);
    return pts;
  }
  function skyClip(m, cx, cy) {
    const pts = horizonPts(m, cx, cy);
    ctx.beginPath(); ctx.moveTo(pts[0][0], -4);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(pts[pts.length - 1][0], -4); ctx.closePath(); ctx.clip();
  }
  // đồi xa nhiều lớp: càng xa càng nhạt, ngả xanh lam (phối cảnh không khí), trôi theo camera ít hơn (thị sai)
  const FAR_HILLS = [
    { col: [150, 185, 214], a: 0.55, par: 0.25, h: 30, f: [0.009, 0.023], ph: 0.7 },
    { col: [118, 165, 160], a: 0.65, par: 0.45, h: 20, f: [0.014, 0.037], ph: 2.1 },
    { col: [92, 148, 104], a: 0.75, par: 0.7, h: 12, f: [0.021, 0.055], ph: 4.2 },
  ];
  function farHills(m, cx, cy) {
    const w = m.tiles[0].length;
    let base = Infinity;
    for (let c = 0; c < w; c++) base = Math.min(base, groundTop(m, c));
    FAR_HILLS.forEach((L) => {
      ctx.fillStyle = `rgba(${L.col.join(',')}, ${L.a})`;
      ctx.beginPath(); ctx.moveTo(-3, VH() + 4);
      for (let sx = -3; sx <= VW() + 3; sx += 4) {
        const wx = sx + cx * L.par;
        const top = base + 6 - L.h * (0.55 + 0.3 * Math.sin(wx * L.f[0] + L.ph) + 0.15 * Math.sin(wx * L.f[1] + L.ph * 2));
        ctx.lineTo(sx, top - cy);
      }
      ctx.lineTo(VW() + 3, VH() + 4); ctx.closePath(); ctx.fill();
    });
  }
  // mép đồi giáp trời theo đường cong: bóng mềm phía đất, viền nắng, cỏ lún phún lay theo gió
  function skyEdge(t, m, cx, cy, fx) {
    const pts = horizonPts(m, cx, cy);
    const line = (dy) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + dy) : ctx.moveTo(x, y + dy))); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line(5); ctx.strokeStyle = 'rgba(18, 48, 18, 0.22)'; ctx.lineWidth = 10; ctx.stroke();
    line(2); ctx.strokeStyle = 'rgba(30, 70, 25, 0.35)'; ctx.lineWidth = 4; ctx.stroke();
    line(0); ctx.strokeStyle = 'rgba(160, 215, 110, 0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i], wx = x + cx;
      for (let j = 0; j < 2; j++) {
        const r1 = rnd(Math.round(wx) * 3 + j, 7), r2 = rnd(Math.round(wx) + j * 13, 3);
        const bx = x + j * 1.5, h = 3 + r1 * 7 + (r2 > 0.92 ? 4 : 0);
        const sway = fx ? Math.sin(t / 650 + wx * 0.07 + j) * (1 + h * 0.15) : 0;
        ctx.strokeStyle = r2 < 0.33 ? '#4f9a35' : r2 < 0.66 ? '#3d8429' : '#68b045'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(bx, y + 2); ctx.quadraticCurveTo(bx + sway * 0.4, y - h * 0.5, bx + sway, y - h); ctx.stroke();
      }
    }
  }
  function skyRows(m) { let r = 0; while (r < m.tiles.length && m.tiles[r].includes('^')) r++; return r; }
  function skyBack(t, m, cx, cy) {
    const rows = skyRows(m), top = -cy, bot = rows * TILE - cy;
    if (bot <= 0) return;
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, '#3f7fcf'); g.addColorStop(0.55, '#7cb6ec'); g.addColorStop(0.9, '#c4e2fb'); g.addColorStop(1, '#e6f3fd');
    ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, top), VW(), bot + TILE - Math.max(0, top));
    // ánh nắng góc trên phải
    const sx = VW() * 0.82, sy = top + TILE * 1.2, sun = ctx.createRadialGradient(sx, sy, 4, sx, sy, TILE * 6);
    sun.addColorStop(0, 'rgba(255, 250, 225, 0.55)'); sun.addColorStop(1, 'rgba(255, 250, 225, 0)');
    ctx.fillStyle = sun; ctx.fillRect(0, Math.max(0, top), VW(), bot);
  }
  const CLOUD_LAYERS = [
    { n: 6, scale: 0.28, alpha: 0.55, speed: 0.0035, par: 0.35, band: [0.05, 0.55] },
    { n: 5, scale: 0.45, alpha: 0.8, speed: 0.007, par: 0.6, band: [0.15, 0.8] },
    { n: 3, scale: 0.7, alpha: 0.95, speed: 0.012, par: 1, band: [0.35, 0.95] },
  ];
  function clouds(t, m, cx, cy, fx, x0, y0, x1, y1) {
    const rows = skyRows(m);
    if (rows * TILE - cy <= 0) return;
    const w = m.tiles[0].length * TILE, H = rows * TILE, k = fx ? t : 0;
    ctx.save(); skyClip(m, cx, cy);
    skyBack(t, m, cx, cy);
    // đồi xa sau lớp mây xa (mây xa nằm sau đồi gần, mây gần bay trước)
    CLOUD_LAYERS.forEach((L, li) => {
      if (li === 1) { ctx.globalAlpha = 1; farHills(m, cx, cy); hazeBand(); }
      for (let i = 0; i < L.n; i++) {
        const im = image('sky/cloud' + (1 + ((i + li * 2) % 5)));
        if (!im.complete || !im.naturalWidth) continue;
        const cw = im.naturalWidth * L.scale, ch = im.naturalHeight * L.scale, span = w + cw * 2;
        const x = ((rnd(i + 11 * li, 5) * span + k * L.speed * (0.8 + 0.4 * rnd(i, 9))) % span) - cw;
        const y = (L.band[0] + (L.band[1] - L.band[0]) * rnd(i + 7 * li, 4)) * H - ch / 2;
        // lớp xa trôi theo camera ít hơn (thị sai)
        const sx = x - cx * L.par, sy = y - cy * (0.6 + 0.4 * L.par);
        ctx.globalAlpha = L.alpha * (0.85 + 0.15 * Math.sin(k / 4000 + i));
        ctx.drawImage(im, Math.round(sx), Math.round(sy), cw, ch);
      }
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    skyEdge(t, m, cx, cy, fx);
    // sương mỏng ở chân trời: dải sáng ngay trên đồi xa, nhòe ranh giới trời / đất
    function hazeBand() {
      const hb = H - cy, haze = ctx.createLinearGradient(0, hb - TILE * 2.2, 0, hb + TILE);
      haze.addColorStop(0, 'rgba(240, 248, 255, 0)'); haze.addColorStop(0.6, 'rgba(240, 248, 255, 0.4)'); haze.addColorStop(1, 'rgba(240, 248, 255, 0.15)');
      ctx.fillStyle = haze; ctx.fillRect(0, hb - TILE * 2.2, VW(), TILE * 3.2);
    }
  }
  // Chim Lạc lượn vòng quanh ô (6 khung bay `sky/chim_lac.png`, mỗi khung 64×64), ánh đồng lấp lánh
  function birdSpot(t, x, y, fx) {
    const c = x + TILE / 2, d = y + TILE / 2, k = fx ? t : 0;
    const g = ctx.createRadialGradient(c, d, 2, c, d, TILE * 1.1);
    g.addColorStop(0, `rgba(255, 205, 110, ${0.45 + 0.2 * Math.sin(k / 300)})`); g.addColorStop(1, 'rgba(255, 205, 110, 0)');
    ctx.fillStyle = g; ctx.fillRect(c - TILE * 1.2, d - TILE * 1.2, TILE * 2.4, TILE * 2.4);
    const im = image('sky/chim_lac');
    if (im.complete) {
      const a = k / 1300, bx = c + Math.cos(a) * TILE * 0.55, by = d + Math.sin(a) * TILE * 0.3 - 4;
      const fr = Math.floor(k / 110) % 4 + 1, flip = Math.sin(a) < 0;
      ctx.save(); ctx.translate(bx, by); if (!flip) ctx.scale(-1, 1);
      ctx.drawImage(im, fr * 64, 0, 64, 64, -26, -26, 52, 52); ctx.restore();
    }
    if (fx) sparkle(c, d, t, 6, TILE * 0.9, 'rgba(255, 236, 170, 0.9)');
    ctx.strokeStyle = 'rgba(255, 210, 120, 0.85)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  }
  // Đàn Hạc: năm con hạc trắng (`sky/hac.png`, 6 khung 32×32) bay vòng
  function flockSpot(t, x, y, fx) {
    const c = x + TILE / 2, d = y + TILE / 2, k = fx ? t : 0, im = image('sky/hac');
    for (let i = 0; i < 5; i++) {
      const a = k / 900 + i * 1.26, r = TILE * (0.35 + 0.12 * (i % 2));
      const bx = c + Math.cos(a) * r, by = d + Math.sin(a) * r * 0.5;
      if (im.complete) {
        const fr = (Math.floor(k / 130) + i) % 5;
        ctx.save(); ctx.translate(bx, by); if (Math.sin(a) > 0) ctx.scale(-1, 1);
        ctx.drawImage(im, fr * 32, 0, 32, 32, -11, -11, 22, 22); ctx.restore();
      }
    }
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.6)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2); ctx.setLineDash([]);
  }
  // Mảnh Sao vừa rơi trên đồi: hòn sáng vàng, quầng, tia lấp lánh
  function starSpot(t, x, y, fx, labels) {
    const c = x + TILE / 2, d = y + TILE / 2 + 4, k = fx ? t : 0, p = 0.6 + 0.4 * Math.sin(k / 220 + x);
    const g = ctx.createRadialGradient(c, d, 1, c, d, TILE * 0.8);
    g.addColorStop(0, `rgba(255, 230, 140, ${0.75 * p})`); g.addColorStop(1, 'rgba(255, 230, 140, 0)');
    ctx.fillStyle = g; ctx.fillRect(c - TILE, d - TILE, TILE * 2, TILE * 2);
    const im = image('items/manh_sao');
    if (im.complete) ctx.drawImage(im, c - 11, d - 11, 22, 22);
    if (fx) sparkle(c, d, t, 4, 10, 'rgba(255, 255, 220, 0.95)');
    labels.push(['🌠 Mảnh Sao', c, y - 4, '#ffe08a']);
  }
  // thú Hắc Long dắt theo: quầng tím đen dưới chân, rồng nhỏ bay lượn bên cạnh
  function hacAura(t, px, py, fx, chan) {
    const x = px + TILE / 2, y = py + TILE - 4, pulse = fx ? 0.5 + 0.5 * Math.sin(t / 450) : 0.5;
    ctx.save();
    ctx.strokeStyle = chan ? `rgba(220, 150, 255, ${0.55 + 0.3 * pulse})` : `rgba(150, 90, 220, ${0.45 + 0.3 * pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 16 + pulse * 2, 6 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
    const im = image(chan ? 'sky/hac_long_chan' : 'sky/hac_long');
    if (im.complete) {
      const a = (fx ? t : 0) / 900, dx = Math.cos(a) * 18, dy = Math.sin(a * 2) * 4;
      ctx.globalAlpha = 0.95;
      ctx.save(); ctx.translate(x + dx + 12, py - 2 + dy); if (Math.cos(a) < 0) ctx.scale(-1, 1);
      ctx.drawImage(im, -15, -10, 30, 19); ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // thú Chim Lạc dắt theo: chim đồng nhỏ bay vòng trên đầu
  function birdAura(t, px, py, fx) {
    const im = image('sky/chim_lac');
    if (!im.complete) return;
    const a = (fx ? t : 0) / 800, fr = Math.floor((fx ? t : 0) / 110) % 4 + 1;
    ctx.save(); ctx.translate(px + TILE / 2 + Math.cos(a) * 14, py - 6 + Math.sin(a) * 4); if (Math.sin(a) > 0) ctx.scale(-1, 1);
    ctx.drawImage(im, fr * 64, 0, 64, 64, -11, -11, 22, 22); ctx.restore();
  }

  // ---------- Thả diều: dây, diều, gió giật, quà gió bay về (ui.js gọi MapView.kite) ----------
  // kiting: { phase: fly | wait | gust | catch | miss, t0, tx, ty (ô trời diều bay tới), big, item }
  let kiting = null;
  // diều bay cao: camera nâng dần lên cho thấy cả diều (trên) lẫn người (dưới), diều xong thì hạ về
  // diều quá xa (không vừa khung) thì thu nhỏ khung một chút (tối đa còn 0,7) cho thấy cả hai
  let lift = 0, liftAt = 0, kz = 1, kzAt = 0;
  const KITE_PANEL = 64; // khung 🪁 Giữ dây nổi ở đáy bản đồ: người không bị che
  const ease = (v, want, dt, ms) => (Math.abs(want - v) < 0.002 ? want : v + (want - v) * Math.min(1, dt / ms));
  const again = () => draw();
  function kiteZoom(now, my) {
    let want = 1;
    if (kiting) want = Math.max(0.7, Math.min(1, (canvas.clientHeight - hudPx - KITE_PANEL) / zoom / TILE / (my - kiting.ty + 3)));
    const dt = Math.min(100, now - (kzAt || now)); kzAt = now;
    kz = ease(kz, want, dt, 400);
    if (kz !== want) again();
    return kz;
  }
  function kiteLift(now, my) {
    let want = 0;
    if (kiting) {
      // chừa trên đầu: thanh sự kiện (hudPx) + chỗ cho dấu "!" khi gió giật
      const vt = VH() / TILE, top = 1.5 + hudPx / zoom / TILE, c = Math.max(my + 1 + KITE_PANEL / zoom / TILE - vt / 2, Math.min(my, kiting.ty - top + vt / 2));
      want = Math.max(0, my - c);
    }
    const dt = Math.min(100, now - (liftAt || now)); liftAt = now;
    lift = ease(lift, want, dt, 260);
    if (lift !== want) again();
    return lift;
  }
  const KITE_MS = { fly: 700, catch: 1800, miss: 700 };
  // giống server (`Kite.check_spot/1`): null nếu thả được (chỗ thoáng, không sát cây; dây không giới hạn), không thì lời nhắc
  function kiteCheck(m, x, y) {
    if (!m || !m.kite) return 'Thả diều ở Đồi Sáo Diều (cổng mép phải Biển Long Vương).';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ('TYK'.includes((m.tiles[y + dy] || '')[x + dx] || '_')) return 'Vướng cây rồi, ra chỗ thoáng để thả diều.';
    return null;
  }
  function drawKite(x, y, ang, big, sc = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    ctx.fillStyle = big ? '#ffd34d' : '#e8352a';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 13); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = big ? '#fff3b0' : '#ffd34d';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(-8, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 13); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
    // đuôi diều: dải lụa uốn
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 13);
    for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(i % 2 ? 5 : -5, 13 + i * 5 - 2, 0, 13 + i * 5);
    ctx.stroke();
    ctx.restore();
  }
  function kiteFx(now, m, cx, cy, px, py, anim) {
    const f = kiting, el = now - f.t0;
    const hx = px + TILE - 8, hy = py + 14; // tay cầm dây
    const kx0 = f.tx * TILE - cx + TILE / 2, ky0 = f.ty * TILE - cy + TILE / 2;
    if (f.phase === 'fly' && el > KITE_MS.fly) { f.phase = 'wait'; f.t0 = now - (el - KITE_MS.fly); }
    if (['catch', 'miss'].includes(f.phase) && el > KITE_MS[f.phase]) { kiting = null; return; }
    const e = now - f.t0;
    let kx = kx0, ky = ky0, ang = 0, show = true;
    if (f.phase === 'fly') {
      const k = Math.min(1, e / KITE_MS.fly);
      kx = hx + (kx0 - hx) * k; ky = hy + (ky0 - hy) * k - Math.sin(k * Math.PI) * 20; ang = (1 - k) * 0.8;
    } else if (f.phase === 'wait') {
      kx = kx0 + (anim ? Math.sin(e / 700) * 6 : 0); ky = ky0 + (anim ? Math.sin(e / 500) * 4 : 0); ang = anim ? Math.sin(e / 600) * 0.25 : 0;
    } else if (f.phase === 'gust') {
      kx = kx0 + (anim ? Math.sin(e / 45) * 7 : 0); ky = ky0 - Math.min(10, e / 40); ang = anim ? Math.sin(e / 60) * 0.7 : 0;
      if (f.big) {
        const g = ctx.createRadialGradient(kx, ky, 2, kx, ky, TILE * 1.4);
        g.addColorStop(0, 'rgba(255, 210, 110, 0.55)'); g.addColorStop(1, 'rgba(255, 210, 110, 0)');
        ctx.fillStyle = g; ctx.fillRect(kx - TILE * 1.4, ky - TILE * 1.4, TILE * 2.8, TILE * 2.8);
      }
      const j = anim ? Math.abs(Math.sin(e / 110)) * 6 : 0;
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      ctx.strokeText('!', kx, ky - 18 - j); ctx.fillStyle = f.big ? '#ffd34d' : '#ffe14d'; ctx.fillText('!', kx, ky - 18 - j);
      if (anim) for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(255,255,255,${0.5 - i * 0.12})`; ctx.lineWidth = 1; ctx.beginPath(); const yy = ky - 6 + i * 6, ph = (e / 180 + i * 0.3) % 1; ctx.moveTo(kx - 30 + ph * 20, yy); ctx.lineTo(kx - 14 + ph * 20, yy); ctx.stroke(); }
    } else if (f.phase === 'miss') {
      kx = kx0 + e / 6; ky = ky0 - e / 10; ang = e / 120; show = e < 600;
    } else if (f.phase === 'catch') {
      const k = Math.min(1, e / 500); kx = kx0 + (hx - kx0) * k; ky = ky0 + (hy - 20 - ky0) * k; show = e < 500;
    }
    // diều càng xa càng nhỏ; dây càng dài càng võng (gió thổi lệch sang một bên)
    const dist = Math.hypot(kx - hx, ky - hy) / TILE, sc = Math.max(0.55, Math.min(1, 1.12 - dist * 0.08));
    if (show && f.phase !== 'miss') {
      const sag = 10 + dist * 6, sway = anim ? Math.sin(now / 900) * dist * 1.5 : 0;
      ctx.strokeStyle = 'rgba(245, 240, 230, 0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.bezierCurveTo(hx + (kx - hx) * 0.3 + sway, hy + (ky - hy) * 0.15 + sag * 0.6, hx + (kx - hx) * 0.7 + sway, ky + sag, kx, ky + 12 * sc);
      ctx.stroke();
    }
    if (show) drawKite(kx, ky, ang, f.big, sc);
    if (f.phase === 'catch') {
      const bird = f.item === 'chim_lac';
      if (anim && (bird || f.item === 'manh_sao' || /^jewel_/.test(f.item || ''))) {
        const a = Math.max(0, 1 - e / KITE_MS.catch) * (bird ? 0.6 : 0.45), w = TILE * (bird ? 1.3 : 0.8);
        const g = ctx.createLinearGradient(0, ky0 - VH(), 0, ky0);
        g.addColorStop(0, 'rgba(255, 225, 120, 0)'); g.addColorStop(1, `rgba(255, 225, 120, ${a})`);
        ctx.fillStyle = g; ctx.fillRect(kx0 - w / 2, 0, w, ky0 + 4);
        sparkle(kx0, ky0, e, bird ? 18 : 10, TILE * (bird ? 2.4 : 1.4), '#fff2a8');
      }
      const k = Math.min(1, e / 900), tx = px + TILE / 2, ty = py;
      const x = kx0 + (tx - kx0) * k, y = ky0 + (ty - ky0) * k - Math.sin(k * Math.PI) * (bird ? 50 : 30);
      if (bird) {
        const im = image('sky/chim_lac'), fr = Math.floor(e / 110) % 4 + 1;
        if (im.complete && k < 1) ctx.drawImage(im, fr * 64, 0, 64, 64, x - 30, y - 30, 60, 60);
      } else {
        // ngọc không có hình `items/` (dùng bộ icon riêng): hiện 💎; ảnh chưa tải / hỏng thì bỏ qua (không vẽ ảnh hỏng)
        const jewel = /^jewel_/.test(f.item || ''), im = !jewel && image('items/' + f.item), sz = TILE * 0.8;
        if (k < 1 && (jewel || (im.complete && im.naturalWidth))) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(anim ? k * Math.PI * 3 : 0);
          if (jewel) { ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💎', 0, 0); } else ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }
      }
    }
    if (!anim) draw();
  }

  // ---------- Câu cá: cần, dây, phao, cá bay (ui.js gọi MapView.fish) ----------
  // fishing: { phase: cast | wait | bite | catch | boot | miss, t0, tx, ty (ô phao), big, item }
  let fishing = null;
  const FISH_MS = { cast: 450, catch: 1800, boot: 2600, miss: 600 };
  function bobberTile(P, m) {
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const w = (k) => '~=MQU'.includes((m.tiles[P.pos.y + dy * k] || '')[P.pos.x + dx * k] || '#');
      if (w(1)) return w(2) && !'MU'.includes(m.tiles[P.pos.y + dy * 2][P.pos.x + dx * 2]) ? [P.pos.x + dx * 2, P.pos.y + dy * 2] : [P.pos.x + dx, P.pos.y + dy];
    }
    return null;
  }
  function shakeMap(strong) {
    const el = canvas && canvas.parentElement;
    if (!el || !fxOn()) return;
    el.classList.remove('map-shake', 'map-shake-big'); void el.offsetWidth;
    el.classList.add(strong ? 'map-shake-big' : 'map-shake');
  }
  // giọt nước bắn (hạt tính theo thời gian)
  function splash(x, y, k, n, col) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.15 + 0.7 * rnd(i, 7)), v = 22 + 20 * rnd(i, 8);
      const dx = Math.cos(a) * v * k * (i % 2 ? 1 : -1), dy = -Math.sin(a) * v * k + 60 * k * k;
      ctx.fillStyle = `rgba(${col}, ${1 - k})`;
      ctx.fillRect(x + dx, y + dy, 2, 2);
    }
  }
  function ripple(x, y, k, col = '210, 235, 255') {
    ctx.strokeStyle = `rgba(${col}, ${0.7 * (1 - k)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, 4 + 14 * k, 2 + 6 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
  function sparkle(x, y, t, n, r, col) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + t / 500, rr = r * (0.4 + 0.6 * ((t / 700 + rnd(i, 5)) % 1));
      const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr, s = 1 + 2 * Math.abs(Math.sin(t / 120 + i));
      ctx.fillStyle = col; ctx.fillRect(sx - s / 2, sy - 0.5, s, 1); ctx.fillRect(sx - 0.5, sy - s / 2, 1, s);
    }
  }
  function fishFx(now, m, cx, cy, px, py, anim) {
    const f = fishing, el = now - f.t0;
    const hx = px + TILE - 6, hy = py + 8; // đầu cần (tay phải nhân vật)
    const bx = f.tx * TILE - cx + TILE / 2, by = f.ty * TILE - cy + TILE / 2;
    const auto = (ph) => FISH_MS[ph] && el > FISH_MS[ph];
    if (f.phase === 'cast' && auto('cast')) { f.phase = 'wait'; f.t0 = now - (el - FISH_MS.cast); }
    if (['catch', 'boot', 'miss'].includes(f.phase) && auto(f.phase)) { fishing = null; return; }
    const e = now - f.t0;
    // cần câu
    ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + TILE - 12, py + 20); ctx.lineTo(hx, hy); ctx.stroke();
    let ox = bx, oy = by, show = true;
    if (f.phase === 'cast') {
      // quỹ đạo ném: đường cong, phao rơi xuống
      const k = Math.min(1, e / FISH_MS.cast), cxp = (hx + bx) / 2, cyp = Math.min(hy, by) - 40;
      ox = (1 - k) * (1 - k) * hx + 2 * (1 - k) * k * cxp + k * k * bx;
      oy = (1 - k) * (1 - k) * hy + 2 * (1 - k) * k * cyp + k * k * by;
    } else if (f.phase === 'wait') {
      oy = by + (anim ? Math.sin(e / 420) * 1.5 : 0);
      if (anim) { ripple(bx, by + 3, (e % 1700) / 1700); if (e < 800) { ripple(bx, by + 3, e / 800); splash(bx, by, e / 800, 6, '220, 240, 255'); } }
    } else if (f.phase === 'bite') {
      oy = by + Math.min(5, e / 30); // phao chìm nhanh
      if (anim) {
        splash(bx, by, Math.min(1, e / 600), 12, f.big ? '255, 220, 120' : '220, 240, 255');
        ripple(bx, by + 3, (e % 500) / 500, f.big ? '255, 210, 90' : '210, 235, 255');
      }
      if (f.big) {
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, TILE * 1.4);
        g.addColorStop(0, 'rgba(255, 210, 80, 0.55)'); g.addColorStop(1, 'rgba(255, 210, 80, 0)');
        ctx.fillStyle = g; ctx.fillRect(bx - TILE * 1.4, by - TILE * 1.4, TILE * 2.8, TILE * 2.8);
      }
      // dấu ! nảy lên trên phao
      const j = anim ? Math.abs(Math.sin(e / 110)) * 6 : 0;
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      ctx.strokeText('!', bx, by - 12 - j); ctx.fillStyle = f.big ? '#ffd34d' : '#ffe14d'; ctx.fillText('!', bx, by - 12 - j);
    } else {
      show = f.phase === 'miss' && e < 300;
      if (show) oy = by - e / 30;
    }
    // dây câu (căng và rung khi kéo)
    if (show || (f.phase !== 'miss' && e < 400)) {
      const tug = f.phase === 'catch' && e < 400 && anim ? Math.sin(e / 18) * 3 : 0;
      ctx.strokeStyle = 'rgba(235, 235, 235, 0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo((hx + ox) / 2 + tug, Math.max(hy, oy) + (f.phase === 'wait' ? 10 : tug), ox, oy); ctx.stroke();
      if (tug) splash(ox, oy, (e % 400) / 400, 8, '220, 240, 255');
    }
    if (show) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ox, oy - 2, 3.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e8352a'; ctx.beginPath(); ctx.arc(ox, oy - 2, 3.2, 0, Math.PI); ctx.fill();
    }
    if (f.phase === 'catch') {
      // cột sáng cho đồ hiếm
      const rare = f.item === 'fish_gold' || f.item === 'long_vuong', dragon = f.item === 'long_vuong';
      if (rare && anim) {
        const a = Math.max(0, 1 - e / FISH_MS.catch) * (dragon ? 0.6 : 0.45), w = TILE * (dragon ? 1.3 : 0.8);
        const g = ctx.createLinearGradient(0, by - VH(), 0, by);
        g.addColorStop(0, 'rgba(255, 225, 120, 0)'); g.addColorStop(1, `rgba(255, 225, 120, ${a})`);
        ctx.fillStyle = g; ctx.fillRect(bx - w / 2, 0, w, by + 4);
        sparkle(bx, by - TILE, e, dragon ? 18 : 10, TILE * (dragon ? 2.4 : 1.4), '#fff2a8');
      }
      // cá bay vòng cung về phía nhân vật, xoay tròn
      const k = Math.min(1, e / 700), tx = px + TILE / 2, ty = py;
      const x = bx + (tx - bx) * k, y = by + (ty - by) * k - Math.sin(k * Math.PI) * (dragon ? 70 : 40);
      const im = image(dragon ? 'pets/long_vuong' : 'items/' + f.item), sz = TILE * (dragon ? 1.8 : 0.8);
      if (im.complete && k < 1) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(anim && !dragon ? k * Math.PI * 4 : 0);
        ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz); ctx.restore();
        if (anim) sparkle(x, y, e, 5, 12, 'rgba(255, 255, 255, 0.9)');
      }
    }
    if (f.phase === 'boot') {
      // ủng cũ bay thẳng vào màn hình, nhân vật choáng, quạ bay ngang
      const vw = VW(), vh = VH(), k = Math.min(1, e / 650);
      const im = image('items/old_boot'), sz = TILE * (0.8 + 5 * k * k);
      if (im.complete && e < 900) {
        ctx.globalAlpha = e < 650 ? 1 : Math.max(0, 1 - (e - 650) / 250);
        const x = bx + (vw / 2 - bx) * k, y = by + (vh / 2 - by) * k;
        ctx.save(); ctx.translate(x, y); ctx.rotate(k * 5); ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz); ctx.restore();
        ctx.globalAlpha = 1;
      }
      if (e > 650) {
        ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
        for (let i = 0; i < 3; i++) {
          const a = e / 260 + i * 2.1;
          ctx.fillText('💫', px + TILE / 2 + Math.cos(a) * 10, py - 4 + Math.sin(a) * 3);
        }
        const q = (e - 650) / (FISH_MS.boot - 650);
        ctx.font = '16px sans-serif';
        for (let i = 0; i < 3; i++) ctx.fillText('🐦‍⬛', -30 + q * (vw + 60) - i * 26, 30 + i * 12 + Math.sin(e / 120 + i) * 4);
      }
    }
    if (!anim) draw();
  }

  window.MapView = {
    setRelations(f) { relations = f; },
    html, top, mount, resize, draw, tileFromEvent, nextStep, monsterAt, monsterById, zoomStep, setUserZoom, zoomLevel, useSetPref: (f) => { setPrefFn = f; }, slayTapOn, slayTapShown: (P) => slayTapShown(P, cur(P)),
    // người chơi khác (đang vẽ) đứng ở ô (x, y): bảng chọn khi bấm
    playersNear,
    // hướng / đòn đang vẽ của người `k` ('me', 'p<id>'): cho e2e
    heroState: (k) => ({ ...(actors.get(k) || { dir: 'down' }) }),
    heroSwing,
    foeSwing,
    playerAt: (x, y) => playersNear(x, y)[0] || null,
    pin,
    playersMode,
    screenOf,
    // người chơi khác đang ở cùng bản đồ (Phase 13)
    players: () => (world.map === (getPlayer() || {}).pos?.map ? world.players.filter((o) => o.id !== userId) : []),
    mountedMap: () => mounted,
    fxOn,
    mobNames,
    setUser(id) { userId = id; },
    setBoss(st) { boss = st; draw(); },
    groundMark,
    // e2e: số dấu mặt đất đang có
    groundCount: () => groundMarks.length,
    // Huyết Nguyệt (ui.js onBloodMoon): đang mọc thì Pháp Trường phủ trăng máu
    // st: trạng thái Huyết Nguyệt (ui.js onBloodMoon): mở, Huyết Sát (`hunted`), Bàn thờ (`altar`)
    setBfRespawn(sec) { bfRespawnAt = sec > 0 ? Date.now() + sec * 1000 : 0; },
    setBloodMoon(st) { bloodOn = !!(st && st.open); bmSt = st || null; draw(); },
    // l, s: { tile: [x, y], until } (ui.js onLake) hoặc null
    setLake(l, s) {
      const at = (v) => v && { x: v.tile[0], y: v.tile[1], until: v.until };
      lake = at(l); school = at(s); draw();
    },
    // Đồi Sáo Diều (ui.js onSky): { bird, birdLeft, flock, flockLeft, stars }
    setSky(st) {
      const t = Date.now(), at = (v, left) => v && { x: v[0], y: v[1], until: t + left };
      skyEv = { bird: at(st.bird, st.birdLeft), flock: at(st.flock, st.flockLeft), stars: st.stars || [] };
      draw();
    },
    sky: () => skyEv,
    // thả diều (ui.js): fly | gust | catch | miss | null; data: { big, item, tx, ty }
    kite(ev, data = {}) {
      const P = getPlayer(), m = P && cur(P);
      if (!ev || !m) { kiting = null; draw(); return; }
      if (ev === 'fly') {
        const t = data.tx != null ? [data.tx, data.ty] : null;
        kiting = t && { phase: 'fly', t0: performance.now(), tx: t[0], ty: t[1], big: false };
      } else if (kiting) {
        Object.assign(kiting, data, { phase: ev, t0: performance.now() });
        if (ev === 'gust') shakeMap(kiting.big);
      }
      draw();
    },
    kiteAt: () => kiting && [kiting.tx, kiting.ty],
    kiteCheck() { const P = getPlayer(), m = P && cur(P); return kiteCheck(m, P ? P.pos.x : 0, P ? P.pos.y : 0); },
    // vừa lên cấp (ui.js celebrate): cột sáng vàng ở chỗ nhân vật
    levelUp(kind) {
      levelAt = performance.now();
      beams.push(kind === 'rebirth' ? { t0: levelAt, life: 2400, col: '#c49bff', w: 34, h: 180, ring: 3 } : { t0: levelAt, life: 1600, col: '#ffd75a', w: 0, h: 0, ring: 2 });
      draw();
    },
    // E2: đồ hiếm rơi — `tier` 'anc' (Thần, vàng cam) / 'exc' (hoàn hảo, xanh lá); màu theo `col` nếu có
    dropBeam(tier, col) {
      const t0 = performance.now();
      beams.push({ t0, life: tier === 'anc' ? 2200 : 1600, col: col || (tier === 'anc' ? '#ffb347' : '#7fe08a'), w: tier === 'anc' ? 26 : 16, h: tier === 'anc' ? 200 : 130, ring: tier === 'anc' ? 2 : 1 });
      draw();
    },
    // vòng sáng ở ô vừa chạm để đi tới (ui.js walkTo)
    mark(x, y) { const P = getPlayer(); if (P && P.pos) { mark = { x, y, map: P.pos.map, t0: performance.now() }; draw(); } },
    // ô phao rơi khi bấm nút Câu cá (ô nước cạnh / cách một ô)
    bobberTile() { const P = getPlayer(), m = P && cur(P); return m ? bobberTile(P, m) : null; },
    say(uid, text) { bubbles.set(uid, { text, until: performance.now() + BUBBLE_MS }); draw(); },
    setWorld(snap) {
      const wxOld = world.weather;
      // FX đợt 3: so với lần trước (cùng bản đồ): máu quái tụt → tia chém; quái biến mất khi đã bị đánh → tan thành hạt
      if (fxOn() && world.map && snap && snap.map === world.map) {
        const t = performance.now(), next = new Map((snap.monsters || []).map((q) => [q.id, q]));
        for (const q of world.monsters || []) {
          const n = next.get(q.id), hp = q.hp == null ? 100 : q.hp;
          if (n && n.hp != null && n.hp < hp) {
            mobFx.push({ k: 'hit', x: n.x, y: n.y, pct: Math.max(1, Math.round(hp - n.hp)), t0: t, life: 600, mine: n.by === userId });
            // người đánh ra đòn về phía con quái (hình LPC)
            const me = getPlayer();
            if (n.by === userId && me) { if (!fight || String(fight.id) !== String(n.id)) heroAttack('me', me.view && me.view.look, me.pos.x, me.pos.y, n.x, n.y); }
            else if (n.by) { const o = (snap.players || []).find((pl) => pl.id === n.by); if (o) heroAttack('p' + o.id, o.look, o.x, o.y, n.x, n.y); }
          }
          // gục: chờ đòn kỹ năng bay tới (ít nhất ~0,35 giây; đòn đã xếp lịch trúng muộn hơn thì chờ tới đó, hình quái vẫn
          // đứng) rồi mới mờ dần
          else if (!n && (hp < 100 || q.busy || (lastFoe && lastFoe.id === String(q.id) && t - lastFoe.t < HOLD_MS))) {
            mobFx.push({ k: 'die', id: String(q.id), x: q.x, y: q.y, kind: q.kind, c0: t, t0: t + 350, life: 1250 });
          }
        }
        // đồ sát giữa người khác (mình đứng xem): máu một người tụt → đối thủ ra đòn về phía người đó
        const before = new Map((world.players || []).map((o) => [o.id, o]));
        for (const o of snap.players || []) {
          const b = before.get(o.id), w = o.duel && o.duel.with;
          if (!b || !b.duel || w == null || w === userId || o.duel.hp == null || !(o.duel.hp < b.duel.hp)) continue;
          const a = (snap.players || []).find((q) => q.id === w);
          if (a) heroAttack('p' + a.id, a.look, a.x, a.y, o.x, o.y);
        }
        // người mình vừa hạ: server đưa về Làng ngay nên biến khỏi bản đồ trước khi đòn cuối bay tới → giữ hình đứng tới
        // lúc trúng rồi mới mờ dần như quái
        const still = new Set((snap.players || []).map((o) => o.id));
        for (const o of world.players || []) {
          const id = 'p' + o.id;
          if (!still.has(o.id) && lastFoe && lastFoe.id === id && t - lastFoe.t < HOLD_MS) mobFx.push({ k: 'die', id, x: o.x, y: o.y, look: o.look, c0: t, t0: t + 350, life: 1250 });
        }
        if (mobFx.length > 40) mobFx = mobFx.slice(-40);
      }
      // 🛡 bảo vệ / tên đỏ hết giờ phía client: server chỉ gửi lại bản đồ khi có thay đổi, nên đếm ngược ở đây rồi tự bỏ
      // (nút Đồ sát ở bản đồ / Quanh đây sáng lại đúng lúc)
      const at = Date.now();
      let nextEnd = 0;
      for (const o of snap.players || []) {
        const su = at + (o.safe_s || 0) * 1000, ru = at + (o.red_s || 0) * 1000;
        Object.defineProperty(o, 'safe', { get: () => Date.now() < su, enumerable: true, configurable: true });
        Object.defineProperty(o, 'red', { get: () => Date.now() < ru, enumerable: true, configurable: true });
        for (const u of [su, ru]) if (u > at && (!nextEnd || u < nextEnd)) nextEnd = u;
      }
      clearTimeout(playersTimer);
      if (nextEnd) playersTimer = setTimeout(() => { draw(); window.dispatchEvent(new Event('hl-players-changed')); }, nextEnd - at + 80);
      world = snap;
      const wx = document.getElementById('map-wx');
      if (wx && (snap.weather !== wxOld || !wx.innerHTML)) wx.innerHTML = wxIcon(getPlayer());
      draw();
    },
    world: () => world,
    // số lần vẽ và tổng thời gian vẽ (ms) từ lúc tải trang (đo độ mượt, e2e `mapperf`)
    stats: () => ({ ...stats }),
    // Cài đặt vừa đổi (ui.js `setPref`): đọc lại ngay, không đợi bộ nhớ đệm 0,5 giây
    prefsChanged() { prefCache.clear(); draw(); },
    // vẽ ngay (đồng bộ), đọc lại cài đặt: cho e2e kiểm kết quả vẽ liền sau khi đổi cài đặt / trạng thái
    redrawNow() { prefCache.clear(); drawNow(); },
    miniOn,
    selfNameOn,
    floatText,
    setFight,
    fightSpots,
    // dòng thanh sự kiện ở đáy bản đồ (e2e đọc chữ, canvas không đọc được)
    // chiều cao thanh sự kiện (px CSS) đang chiếm mép trên
    hudPx: () => hudPx,
    hudLines() { const P = getPlayer(); return P ? hudLines(P, cur(P)).map((l) => l.text + (l.sub ? ' | ' + l.sub : '')) : []; },
    // ⚡ con đang đánh trên bản đồ { id, hp } (e2e)
    fightTarget() { return fight; },
    // quái / người vừa gục đang giữ hình chờ đòn cuối trúng rồi mờ: [{ id, t0 }] (t0: lúc bắt đầu mờ; e2e)
    dying: () => mobFx.filter((e) => e.k === 'die').map((e) => ({ id: e.id, t0: e.t0 })),
    // câu cá (ui.js): cast | bite | catch | miss | null; data: { big, item }
    fish(ev, data = {}) {
      const P = getPlayer(), m = P && cur(P);
      if (!ev || !m) { fishing = null; draw(); return; }
      if (ev === 'cast') {
        const t = data.tx != null ? [data.tx, data.ty] : bobberTile(P, m);
        fishing = t && { phase: 'cast', t0: performance.now(), tx: t[0], ty: t[1], big: false };
      } else if (fishing) {
        const ph = ev === 'catch' && data.item === 'old_boot' ? 'boot' : ev;
        Object.assign(fishing, data, { phase: ph, t0: performance.now() });
        if (ev === 'bite') shakeMap(fishing.big);
        if (ph === 'catch' && (data.item === 'fish_gold' || data.item === 'long_vuong')) shakeMap(data.item === 'long_vuong');
      }
      draw();
    },
  };
})();
