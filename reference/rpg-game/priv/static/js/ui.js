/* Giao diện: vẽ lại từng màn hình từ trạng thái người chơi (P) do server gửi về.
 * Mọi thao tác gửi lên server qua Net (net.js); server tính toán rồi trả trạng thái mới.
 * P.view chứa các chỉ số server tính sẵn (máu tối đa, tấn công, giá nghỉ trọ...). */
(function () {
  const { CLASSES, ZONES, ITEMS, RULES, RECIPES, QUESTS, WORLD, ACHIEVEMENTS, PETS, UPGRADE, CHAOS } = window.GAME_DATA;
  const Net = window.Net;
  const L = window.HLLogic; // hàm thuần (logic.js), có test node --test

  let P = null;          // trạng thái người chơi
  let tab = 'map';       // tab đang mở
  let pickCls = 'dk';
  let confirmRebirth = false;
  let fx = null;         // hiệu ứng trận đấu của lượt vừa rồi
  let authMode = 'login'; // 'login' | 'register' | 'forgot'
  let loading = true;    // đang kết nối server
  let charSel = null;    // màn chọn nhân vật (DECISIONS "Nhiều nhân vật"): { del: mã nhân vật đang hỏi xóa | null }
  let busy = false;      // đang chờ server trả lời
  // quên mật khẩu bằng câu hỏi bảo mật (DECISIONS "Câu hỏi bảo mật"): { user, q } sau bước 1; `admin`: gửi yêu cầu cho quản trị
  let fg = { user: '', q: null, admin: false };
  // cài đặt: form câu hỏi bảo mật đang mở; `secQ`: câu hỏi đang đặt (undefined: chưa tải, null: chưa đặt)
  let secForm = false, secQ;
  let walk = null;       // đích đang đi tới trên bản đồ: { x, y, monster, id }
  let friendsUi = { open: false, data: null, chat: null, dm: 0 }; // bạn bè; chat: { uid, data }
  let trade = null;      // giao dịch trực tiếp (HacLong.Trade.view): { partner_name, status, incoming, mine, theirs, my_ready, their_ready }
  let profileUi = { open: false, info: null }; // Phase 13: hồ sơ người chơi (mình hoặc người khác)
  let dialog = null;    // bảng trên bản đồ: { type: 'boss', dir, boss }
  let npc = null;        // NPC đang nói chuyện: { map, id, line }
  let pwForm = false;    // đang mở form đổi mật khẩu
  let chats = [];        // tin chat gần nhất
  let chatDraft = '';    // chữ đang gõ dở (giữ lại khi vẽ lại trang)
  let board = { kind: 'level', cls: null, data: null, at: 0 }; // bảng xếp hạng (cls: lọc theo lớp ở bảng Cấp cao)
  let chatMenu = null;   // id tin nhắn đang mở menu Báo cáo/Chặn
  let blocked = [];      // người mình đã chặn: [{ id, name }]
  let adm = { reports: null, user: null, loading: false, audit: null, alog: null, glog: null, online: null }; // tab Quản trị
  let mail = { unread: 0, list: null, open: false, filter: 'all' }; // hộp thư (filter: all | unread | gift)
  let guildUi = { open: false, list: null, requested: [], info: null, q: '', confirm: null }; // bang hội
  let chatTo = 'world';  // 'world' | 'guild' | 'party'
  let party = null;      // tổ đội: { id, leader, members: [{ id, name, level, hp, maxHp, map }], max }
  let arena = null;
  let arenaFind = { q: '', found: null }; // ô tìm đối thủ theo tên ở Đấu trường
  let slayHist = null; // lịch sử đồ sát (tab Khác → Đấu trường)
  let market = { tab: 'buy', data: null, q: '', loading: false, kind: 'all', sort: 'new' }; // chợ ở Chủ Chợ      // đấu trường: { me, suggestions, top }
  let fishing = null;
  let sharedN = 1;       // số người trong trận đánh chung đang đánh
  let sharedKey = null;  // trận đánh chung của `sharedN`
    // lượt câu: { phase: 'wait' | 'bite', timers: [] }
  let wb = { alive: false }; // trùm thế giới; `skew`: lệch đồng hồ máy chủ - máy này
  const Map_ = window.MapView;
  const Sound = window.Sound;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('vi-VN');

  const asset = (path) => 'assets/' + path;

  // Ô tìm cho danh sách chọn dài (tặng đồ ở Quản trị, rao chợ, giao dịch…): `selSearch(key)` đặt ngay trước
  // `<select data-sel="key">`; gõ tới đâu lọc tới đó, không cần dấu (L.fold). Chữ đang gõ giữ lại khi vẽ lại trang.
  const selQ = {}; // key → chữ tìm
  let selFocus = null; // key của ô tìm đang gõ (vẽ lại trang thì trả con trỏ về)
  const selSearch = (key) => `<input type="search" class="sel-q" data-sel-q="${key}" placeholder="Tìm…" value="${esc(selQ[key] || '')}" autocomplete="off" aria-label="Tìm trong danh sách">`;
  const selAll = new WeakMap(); // select → mọi option ban đầu
  // Dòng phụ cánh (tab Quản trị → Trang bị): chỉ hiện khi món chọn là cánh có dòng phụ (bậc trong
  // `RULES.wingOptions`), ghi luôn số của bậc đó
  function woptSelect(base) {
    const it = ITEMS[base], t = it && it.slot === 'wing' && (RULES.wingOptions || []).find((o) => o.tier === it.tier);
    if (!t) return '<select name="wopt" aria-label="Dòng phụ cánh" hidden><option value=""></option></select>';
    const opts = [['', 'Cánh: không dòng phụ'], ['hp', `Cánh: máu tối đa +${t.hp}`], ['mp', `Cánh: MP tối đa +${t.mp}`], ['ignore_def', `Cánh: bỏ qua ${Math.round(t.ignore_def * 100)}% phòng thủ đối thủ`]];
    return `<select name="wopt" aria-label="Dòng phụ cánh">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
  }
  // ô tick dòng của món (May mắn, Kỹ năng, Đồ Thần, Excellent, dòng phụ cánh): dùng cho "Chỉnh nhân vật → Trang bị"
  // lẫn quà qua hộp thư (DECISIONS "Quà mọi người: tick dòng như tặng người cụ thể")
  function gearExtras(base) {
    const show0 = gearShow(base);
    return `<div class="adm-lines small">${[['luck', 'May mắn'], ['skill', 'Kỹ năng (vũ khí)'], ['anc', 'Đồ Thần (bộ giáp)']].map(([k, l]) => `<label${k === 'luck' ? '' : ` data-gear-show="${k}"${show0[k] ? '' : ' hidden'}`}><input type="checkbox" name="${k}"> ${l}</label>`).join(' ')}
        ${woptSelect(base)}</div>
      ${[['weapon', 'Excellent vũ khí / dây chuyền'], ['armor', 'Excellent giáp / khiên / nhẫn']].map(([t, l]) => `<div class="adm-lines small" data-gear-show="${t}"${show0[t] ? '' : ' hidden'}><span class="muted">${l}:</span> ${Object.entries((RULES.excOptions || {})[t] || {}).map(([id, v]) => `<label><input type="checkbox" name="exc" value="${id}"> ${(EXC_TEXT[id] || (() => id))(v)}</label>`).join(' ')}</div>`).join('')}`;
  }
  // form tặng trang bị: chỉ hiện dòng hợp với món đang chọn (như `Admin` kiểm tra) — Excellent vũ khí cho
  // vũ khí / dây chuyền, Excellent giáp cho đồ còn lại, cánh không có Excellent; Kỹ năng chỉ vũ khí; Đồ Thần chỉ món thuộc bộ
  function gearShow(base) {
    const it = ITEMS[base] || {}, exc = it.slot === 'wing' || !it.slot ? '' : atkSlot(it) ? 'weapon' : 'armor';
    return { weapon: exc === 'weapon', armor: exc === 'armor', skill: it.slot === 'weapon', anc: !!it.set };
  }
  function syncGearForm(form) {
    form = form || document.querySelector('form.adm-char[data-op="give_gear"]');
    if (!form) return;
    const base = (form.querySelector('select[name="base"]') || form.querySelector('select[name="gbase"]')).value;
    const old = form.querySelector('select[name="wopt"]');
    if (old) old.outerHTML = woptSelect(base);
    const show = gearShow(base);
    form.querySelectorAll('[data-gear-show]').forEach((el) => {
      el.hidden = !show[el.dataset.gearShow];
      if (el.hidden) el.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = false; });
    });
  }

  function filterSel(key) {
    const sel = document.querySelector(`select[data-sel="${key}"]`);
    if (!sel) return;
    if (!selAll.has(sel)) selAll.set(sel, [...sel.options].map((o) => o.cloneNode(true)));
    const q = selQ[key] || '', cur = sel.value;
    // xóa rồi thêm lại option (ẩn option không chạy trên Safari điện thoại); option rỗng ("không kèm đồ") luôn giữ
    const keep = selAll.get(sel).filter((o) => o.value === '' || L.nameMatch([o.textContent], q));
    sel.replaceChildren(...keep.map((o) => o.cloneNode(true)));
    if (keep.some((o) => o.value === cur)) sel.value = cur;
    const box = document.querySelector(`[data-sel-q="${key}"]`);
    if (box) box.title = q ? `${keep.filter((o) => o.value !== '').length} kết quả` : '';
  }
  function applySel() {
    Object.keys(selQ).forEach(filterSel);
    const box = selFocus && document.querySelector(`[data-sel-q="${selFocus}"]`);
    if (box && document.activeElement !== box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
  }
  const icon = (name, cls) => `<img class="ic ${cls || ''}" src="${asset('icons/' + name + '.svg')}" alt="">`;
  // Hình vật phẩm: nguyên liệu dùng ảnh PNG (`sprite`), còn lại dùng icon SVG.
  // Hình riêng của đồ theo cấp nâng (bộ hình của anh, `mix hac_long.icons`): khóa `ref` ("nhóm/số"
  // trong Item.txt) hoặc "custom/{id}"; lấy mức lớn nhất ≤ cấp. Không có thì dùng icon / sprite cũ.
  const ITEM_ICONS = window.GAME_DATA.ITEM_ICONS || {};
  // Phase 7 (B-33): bộ hình đồ chọn ở Menu → Cài đặt (`hl-icons`): 'mu' hình MU (chỉ khi máy chủ có),
  // 'pixel' hình pixel CC0 (Dungeon Crawl), 'svg' biểu tượng. Mặc định: MU nếu có, không thì Pixel.
  const PIXEL_ICONS = window.GAME_DATA.PIXEL_ICONS || {};
  const HAS_MU = Object.keys(ITEM_ICONS).length > 0;
  const iconSet = () => { const v = pref('hl-icons', HAS_MU ? 'mu' : 'pixel'); return v === 'mu' && !HAS_MU ? 'pixel' : v; };
  function ownIcon(it, level) {
    const set = iconSet();
    if (set === 'pixel') { const p = PIXEL_ICONS[it.base || it.id]; return p ? asset(p) : null; }
    if (set !== 'mu') return null;
    // `icon_variant: "e"`: món luôn dùng bản phát sáng (Thánh Kiếm Diệt Long, chung hình với Kiếm Tổng Lãnh Thiên Thần)
    const variant = it.excellent || (ITEMS[it.base || it.id] || {}).icon_variant === 'e' ? 'e' : '';
    const path = L.iconForLevel(ITEM_ICONS[it.ref] || ITEM_ICONS['custom/' + (it.base || it.id)], level, variant);
    return path ? asset(path) : null;
  }
  // nhẫn, dây chuyền: hình gốc MU rất nhỏ (~15–21 px): giữ kích thước gốc, không phóng to (CSS `img.own.nat`)
  const NAT_SLOTS = ['ring', 'pendant'];
  const ownCls = (it) => (iconSet() === 'pixel' ? ' pix' : NAT_SLOTS.includes(it.slot) ? ' nat' : '');
  const itemIcon = (it, kind, level) => { const own = ownIcon(it, level); return own ? `<img class="ic lg own${ownCls(it)}" src="${own}" alt="">` : it.sprite ? `<img class="ic lg px" src="${asset(it.sprite + '.png')}" alt="">` : icon(it.icon, 'lg' + (kind ? ` k-ic-${kind}` : '')); };
  // hình nhỏ cạnh tên ngọc / nguyên liệu (hình gốc MU nếu có); không có hình thì `fallback`
  // hình vé (nút Mua vé ở Người Gác Tháp): hình gốc MU nếu có, không thì biểu tượng của món
  const ticketIc = (id) => smallIc(id, ITEMS[id] ? icon(ITEMS[id].icon) : '');
  // nguyên liệu cần (Thợ Rèn, Máy Hỗn Nguyên): mỗi loại một dòng, đủ thì sáng (xanh), thiếu thì đỏ
  const needList = (need) => `<div class="needs">${need.map(([id, n]) => { const have = P.inv[id] || 0; return `<span class="${have >= n ? 'ok' : 'lack'}">${smallIc(id)}${ITEMS[id].name} ${Math.min(have, n)}/${n}</span>`; }).join('')}</div>`;
  const smallIc = (id, fallback = '') => { const it = ITEMS[id], own = it && ownIcon(it, 0); return own ? `<img class="ic jw own${it && ownCls(it)}" src="${own}" alt="">` : fallback; };
  // hình nhân vật mặc đúng đồ đang trang bị (doll.js)
  // FX đợt 3: hào quang theo đồ (look.aura: 7 / 9 / 11, server tính) — viền sáng quanh hình nhân vật
  const auraCls = (look) => (look && look.aura ? ` aura-${look.aura}` : '');
  const heroSprite = (cls) => `<img class="sprite ${cls || ''}${auraCls(P && P.view.look)}" ${window.Doll.src(P && P.view.look)} alt="${esc(P ? P.name : '')}">`;
  const sprite = (id, cls, alt) => `<img class="sprite ${cls || ''}" src="${asset('monsters/' + id + '.png')}" alt="${esc(alt || '')}">`;

  // ---------- Thông báo (Phase 8, L2) ----------
  // Tin đáng nhớ (ép +N, ghép, thư, lời mời, kết quả cược, tin hệ thống…) giữ lại để xem sau. Chỉ ở trình duyệt
  // này (localStorage theo tài khoản, tối đa 50 tin); mất thì thôi, server không cần biết.
  let notes = { list: [], open: false };
  const notesKey = () => `hl-notes-${Net.userId}`;
  function loadNotes() {
    try { notes.list = JSON.parse(localStorage.getItem(notesKey()) || '[]'); } catch (e) { notes.list = []; }
  }
  function saveNotes() {
    try { localStorage.setItem(notesKey(), JSON.stringify(notes.list)); } catch (e) { /* bộ nhớ trình duyệt bị chặn: chỉ giữ trong phiên */ }
  }
  function note(text, kind) {
    if (!text) return;
    notes.list = [{ text, kind: kind || 'info', at: Date.now(), read: notes.open }].concat(notes.list).slice(0, 50);
    saveNotes();
    refreshHud();
  }
  const notesUnread = () => notes.list.filter((n) => !n.read).length;
  function viewNotes() {
    const icons = { good: '✨', bad: '💥', mail: '✉', invite: '🤝', info: '🔔' };
    return `<div class="row"><h2 class="display grow">Thông báo</h2>${notes.list.length ? '<button class="btn" data-act="notes-clear">Xóa hết</button>' : ''}<button class="btn" data-act="notes-close">Đóng</button></div>
      ${notes.list.length ? `<div class="list" id="notes-list">${notes.list.map((n) => `<div class="item note ${n.read ? 'read' : ''}"><span>${icons[n.kind] || '🔔'}</span><div class="grow"><div>${esc(n.text)}</div><div class="small muted">${new Date(n.at).toLocaleString('vi-VN')}</div></div></div>`).join('')}</div>`
        : '<div class="card"><p class="small muted">Chưa có thông báo nào. Ép đồ thành công, thư mới, lời mời, kết quả cược… sẽ hiện ở đây.</p></div>'}`;
  }

  // ---------- Hiệu ứng lớn giữa màn hình (Phase 8, M11) ----------
  // "LÊN CẤP", ép thành công / vỡ đồ, ghép cánh, hồi máu: chữ to bay lên rồi tắt; tôn trọng "giảm chuyển động".
  function bigFx(text, kind) {
    if (!text) return;
    const el = document.createElement('div');
    el.className = `bigfx ${kind || ''}`;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }
  // hiệu ứng theo kết quả một lệnh
  // `played`: hoạt cảnh ép đồ (js/fx.js) đã hiện chữ lớn
  function resultFx(cmd, r, old, played) {
    if (!r || !r.ok || !P) return;
    const up = r.upgrade, ch = r.chaos, life = r.life;
    const big = played ? () => {} : bigFx;
    if (up) {
      if (up.result === 'success') big(`✨ +${up.level || ''}`.trim(), 'good');
      else if (up.result === 'destroyed' || up.result === 'destroy') big('💥 VỠ ĐỒ', 'bad');
      else if (up.result === 'reset') big('💥 VỀ +0', 'bad');
      else big('THẤT BẠI', 'bad');
      if (up.result !== 'success' || (up.level || 0) >= 7) note(r.msg, up.result === 'success' ? 'good' : 'bad');
    }
    if (ch) { big(ch.result === 'fail' ? '💥 THẤT BẠI' : '✨ THÀNH CÔNG', ch.result === 'fail' ? 'bad' : 'good'); note(r.msg, ch.result === 'fail' ? 'bad' : 'good'); }
    if (life) big(life.result === 'success' ? '💚 +1 dòng' : '💔 THẤT BẠI', life.result === 'success' ? 'good' : 'bad');
    if (old && ['use', 'rest', 'potion'].includes(cmd.act)) {
      const hp = P.hp - old.hp, mp = (P.mp || 0) - (old.mp || 0);
      if (hp > 0 || mp > 0) bigFx([hp > 0 ? `+${fmt(hp)} máu` : '', mp > 0 ? `+${fmt(mp)} MP` : ''].filter(Boolean).join('  '), 'heal');
    }
  }

  // FX đợt 5: số vàng trên đầu trang chạy dần tới số mới (vẽ lại trang thì tiếp tục từ số đang hiện)
  let goldShown = null, goldAnim = null;
  function tweenGold() {
    const el = document.querySelector('.hud-who .gold');
    if (!el || !P) return;
    if (goldShown == null || !Map_.fxOn() || Math.abs(P.gold - goldShown) < 1) { goldShown = P.gold; goldAnim = null; return; }
    if (!goldAnim || goldAnim.to !== P.gold) goldAnim = { from: goldShown, to: P.gold, t0: performance.now() };
    const step = () => {
      const g = goldAnim, cur = document.querySelector('.hud-who .gold');
      if (!g || !cur) return;
      const k = Math.min(1, (performance.now() - g.t0) / 700), e = 1 - (1 - k) * (1 - k);
      goldShown = Math.round(g.from + (g.to - g.from) * e);
      cur.innerHTML = `${icon('two-coins')}${fmt(goldShown)}`;
      cur.classList.toggle('gold-up', g.to > g.from && k < 1);
      if (k < 1) requestAnimationFrame(step); else goldAnim = null;
    };
    step();
  }

  // FX đợt 5: món mới vào túi (đồ thường, đồ hiếm): ô nảy + sáng lần đầu thấy trong Túi đồ
  let bagSeen = null;
  const bagFresh = new Set();
  function trackBag() {
    if (!P || !P.inv) return;
    const ids = Object.keys(P.inv).filter((k) => P.inv[k] > 0).concat(Object.keys((P.view && P.view.gear) || {}));
    if (bagSeen) for (const id of ids) if (!bagSeen.has(id)) bagFresh.add(id);
    bagSeen = new Set(ids);
  }
  // gọi khi vẽ ô túi: trả ' fresh-item' rồi bỏ khỏi danh sách sau khi đã hiện một lúc
  function freshCls(id) {
    if (!bagFresh.has(id)) return '';
    setTimeout(() => bagFresh.delete(id), 2500);
    return ' fresh-item';
  }

  // A2 (DECISIONS "Sự kiện, đấu trường, chiến bang trực quan"): sự kiện phòng (Quảng Trường Quỷ, Lâu Đài Máu, Kalima)
  // sang đợt / bước mới, Hỗn Chiến Thành bắt đầu → băng rôn to giữa màn (Công Thành, trùm thế giới đã báo qua kênh hệ thống)
  function eventBanner(old, p) {
    const a = old.tower, b = p.tower;
    if (a && b) {
      if (a.ds && b.ds && b.floor > a.floor) Celebrate.banner(`🌊 Đợt ${b.floor}/${b.ds.waves}!`);
      if (a.bc && b.bc && a.bc.stage !== b.bc.stage) Celebrate.banner({ gate: '🚪 Quân canh đã hạ: phá Cổng Thành!', boss: '🩸 Cổng vỡ! Hiệp Sĩ Máu xuất hiện!', done: '🏆 Lâu Đài Máu: hoàn thành!' }[b.bc.stage]);
      if (a.kal && b.kal && a.kal.stage !== b.kal.stage) Celebrate.banner({ boss: '👹 Kundun xuất hiện!', done: '🏆 Kalima: hoàn thành!' }[b.kal.stage]);
    }
    const ca = old.view && old.view.cc, cb = p.view && p.view.cc;
    if (ca && cb && ca.phase === 'entry' && cb.phase === 'fight' && cb.inside !== false && p.pos.map === old.pos.map && (WORLD.maps[p.pos.map] || {}).event === 'chaos_castle') Celebrate.banner('⚔ Hỗn chiến bắt đầu!');
  }

  // đấu trường: màn VS dài VS_MS (fx.js), K.O. hiện sau đòn cuối KO_DELAY_MS
  const VS_MS = 2000, KO_DELAY_MS = 1300;
  let vsHold = 0;
  // FX đợt 4: khoảnh khắc thành tích khi trạng thái nhân vật đổi (lệnh của mình hoặc server đẩy: tự đánh, đánh chung)
  function celebrate(old, p) {
    if (!old || !p || old.name !== p.name) return;
    // B8: vừa vào trận với trùm (trùm vùng, trùm thế giới, chúa tể, trùm sự kiện; không tính trùm tầng tháp, đánh người)
    const bm = p.battle && !old.battle && p.battle.monster;
    if (bm && !bm.pvp && (bm.boss || bm.world || (bm.elite && (!bm.tower || bm.ds || bm.bc || bm.kal)))) {
      Celebrate.bossIn(bm.name, bm.level ? `Cấp ${bm.level}` : '');
    }
    eventBanner(old, p);
    // E1: vào trận đấu trường (đánh đối thủ máy) → màn VS; xong trận thắng / thua → K.O. Đồ sát và đấu trực tiếp không có
    // (anh yêu cầu: đánh ngay trên bản đồ, không màn chen ngang)
    // Võ Đường (luật đồ sát) cũng không có màn VS / K.O.
    const pk = (b) => b && b.encounter && (b.encounter.slay != null || b.encounter.duel || b.encounter.training || b.encounter.pole);
    if (bm && bm.pvp && !pk(p.battle)) {
      const enc = p.battle.encounter || {};
      // màn VS chiếu xong (2 giây) trận mới bắt đầu: lệnh đánh trong lúc đó chờ tới hết màn (sendCommand)
      vsHold = Date.now() + VS_MS;
      // Tứ Cực: thần thú hiện hình quái (không phải người)
      const foe = bm.beast ? { name: bm.name, doll: asset('monsters/' + bm.beast + '.png'), sub: 'Thần thú giữ cực' } : { name: bm.name, look: bm.look, sub: `Cấp ${bm.level}` };
      Celebrate.vs({ name: p.name, look: p.view.look, sub: `Cấp ${p.level}` }, foe,
        enc.duel ? '⚔ Đấu trường trực tiếp' : enc.slay != null ? '🗡 Đồ sát' : enc.pole ? '✦ Tứ Cực' : '🏟 Đấu trường');
    }
    const ob = old.battle, nb = p.battle;
    if (ob && nb && !ob.over && nb.over && nb.monster && nb.monster.pvp && !pk(nb) && (nb.result === 'win' || nb.result === 'lose')) {
      // K.O. sau khi trận kết thúc hẳn (đòn cuối, máu tụt xong), không đè lên màn VS
      const win = nb.result === 'win', sub = win ? `Hạ ${nb.monster.name}!` : `Gục trước ${nb.monster.name}`;
      setTimeout(() => Celebrate.ko(win, sub), Math.max(KO_DELAY_MS, vsHold - Date.now() + 300));
    }
    // Tết: hạ trùm (trùm vùng / thế giới / chúa tể / trùm sự kiện) → pháo giấy, chữ Phúc
    if (ob && nb && !ob.over && nb.over && nb.result === 'win' && nb.monster && !nb.monster.pvp && (nb.monster.boss || nb.monster.world || nb.monster.lord) && window.TetFx) window.TetFx.playerFx('boss');
    if ((p.rebirths || 0) > (old.rebirths || 0)) {
      if (window.TetFx) setTimeout(() => window.TetFx.playerFx('rebirth'), 600);
      Celebrate.rebirth(p.rebirths, window.Doll.url(p.view.look), p.name);
      Map_.levelUp('rebirth');
      return;
    }
    if (p.level > old.level) {
      const a = old.view.derived, b = p.view.derived, d = (k) => (b[k] || 0) - (a[k] || 0);
      const lines = [d('maxHp') > 0 && `+${fmt(d('maxHp'))} máu`, d('maxMp') > 0 && `+${fmt(d('maxMp'))} MP`, d('atk') > 0 && `+${fmt(d('atk'))} tấn công`,
        d('def') > 0 && `+${fmt(d('def'))} phòng thủ`, p.points > old.points && `+${p.points - old.points} điểm cộng`].filter(Boolean);
      Celebrate.levelUp(p.level, lines);
      if (window.TetFx) window.TetFx.playerFx('level');
      Map_.levelUp();
      note(`Lên cấp ${p.level}.`, 'good');
    }
  }

  let toastTimer;
  function toast(msg, err) {
    if (!msg) return;
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (err ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = err ? 'err' : ''; }, 1800);
  }

  function result(r) {
    if (!r) return;
    // ép / ghép thất bại vẫn là lệnh hợp lệ (ok) nhưng hiện như tin xấu
    const failed = (r.upgrade && r.upgrade.result !== 'success') || (r.chaos && r.chaos.result === 'fail') || (r.life && r.life.result === 'fail');
    if (!r.ok) toast(r.msg, true); else if (r.msg) toast(r.msg, failed);
  }

  // ---------- Khung ----------
  // Không khí nhạc nền theo nơi đang đứng, giờ trong ngày và trận đánh.
  function musicMood() {
    if (!P || loading || !Net.username) return null;
    const b = P.battle;
    if (b && !b.over) return b.monster.boss || b.monster.world ? 'boss' : 'battle';
    const map = P.pos.map, phase = Map_.world().phase;
    if (map === 'tower') return 'tower';
    // Tết (mục music): nhạc Tết ở Làng
    if (map === 'village' && window.TetFx && window.TetFx.feature('music')) return 'tet';
    if (phase === 'night') return 'night';
    return map === 'village' ? 'village' : 'wild';
  }

  // Trang vẽ lại định kỳ (Quản trị: danh sách online mỗi 5 giây, trạng thái sự kiện…) không được xóa chữ / số người dùng
  // đang nhập: giữ ô có id đã sửa (khác giá trị gốc) hoặc đang gõ, trả lại sau khi vẽ (cả con trỏ, ô đang chọn).
  // lệnh vừa đặt lại giá trị (vd quà top về mặc định, tắt lịch): lần vẽ kế tiếp lấy giá trị mới, không giữ số cũ
  let freshInputs = false;
  // Khóa của một ô nhập để giữ giá trị khi vẽ lại: `id`; ở trang Quản trị (`byName`) thêm cả ô chỉ có `name` / không tên
  // (khóa = phần tử cha gần nhất có id + name + thứ tự) — anh báo: danh sách online tự cập nhật làm ô chọn, ô tick, ô số
  // trong các form quản trị về mặc định
  function inputKey(el, root, byName) {
    if (el.id) return '#' + el.id;
    if (!byName) return null;
    const anc = el.parentElement && el.parentElement.closest('[id]');
    const scope = anc && root.contains(anc) ? anc : root;
    const nm = el.name || el.tagName;
    const same = [...scope.querySelectorAll('input, textarea, select')].filter((x) => (x.name || x.tagName) === nm && !x.id);
    return `${scope.id || '_'}|${nm}|${same.indexOf(el)}`;
  }
  function keepInputs(root, byName) {
    const out = [], active = document.activeElement;
    if (freshInputs) { freshInputs = false; return out; }
    for (const el of root.querySelectorAll(byName ? 'input, textarea, select' : 'input[id], textarea[id], select[id]')) {
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button') continue;
      const key = inputKey(el, root, byName);
      if (!key) continue;
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== el.defaultChecked) out.push({ key, checked: el.checked }); continue; }
      const dirty = el.tagName === 'SELECT' ? [...el.options].some((o) => o.selected !== o.defaultSelected) : el.value !== el.defaultValue;
      if (dirty || el === active) {
        let sel = null;
        try { sel = el === active && el.selectionStart != null ? [el.selectionStart, el.selectionEnd] : null; } catch (e) { /* type=number không có con trỏ */ }
        out.push({ key, value: el.value, focus: el === active, sel });
      }
    }
    return out;
  }
  function restoreInputs(root, kept, byName) {
    if (!kept.length) return;
    const map = new Map();
    for (const el of root.querySelectorAll(byName ? 'input, textarea, select' : 'input[id], textarea[id], select[id]')) {
      const key = inputKey(el, root, byName);
      if (key) map.set(key, el);
    }
    for (const k of kept) {
      const el = map.get(k.key);
      if (!el) continue;
      if ('checked' in k && k.value === undefined) { el.checked = k.checked; continue; }
      el.value = k.value;
      if (k.focus) { el.focus({ preventScroll: true }); try { if (k.sel) el.setSelectionRange(k.sel[0], k.sel[1]); } catch (e) { /* bỏ qua */ } }
    }
  }

  // đo (e2e/perf_*.mjs): số lần vẽ lại giao diện, tổng / lớn nhất ms
  const renderStats = { n: 0, ms: 0, max: 0 };
  function render() {
    const t0 = performance.now();
    try { return render0(); } finally {
      syncTabsH();
      const d = performance.now() - t0;
      renderStats.n++; renderStats.ms += d; if (d > renderStats.max) renderStats.max = d;
    }
  }
  function render0() {
    const keepArena = arenaTyping();
    hideTip();
    Sound.music(musicMood());
    const hud = $('#hud'), tabs = $('#tabs'), view = $('#view');
    // Tết (mục screens): nền đỏ ở màn đăng nhập / chọn / tạo nhân vật
    document.body.dataset.tetScreen = (loading || !Net.username || charSel || !P) && window.TetFx && window.TetFx.feature('screens') ? '1' : '';
    if (P) tetGreet();
    if (loading || !Net.username) {
      hud.hidden = true; tabs.hidden = true;
      view.innerHTML = loading ? viewLoading() : viewLogin();
      return;
    }
    if (charSel) {
      hud.hidden = true; tabs.hidden = true;
      // chỉ vẽ lại khi nội dung đổi: giữ chữ đang gõ trong ô xóa nhân vật (trang vẽ lại định kỳ)
      const html = viewSelect();
      if (view.__sel !== html || !view.querySelector('.char-row')) { view.innerHTML = html; view.__sel = html; }
      return;
    }
    if (!P) {
      hud.hidden = true; tabs.hidden = true;
      view.innerHTML = viewCreate();
      return;
    }
    // đã sang bản đồ khác (chọn map, cổng, sự kiện…): đóng hội thoại với NPC của bản đồ cũ
    if (npc && npc.map !== P.pos.map) { npc = null; market.data = null; }
    hud.hidden = false;
    hud.innerHTML = viewHud();
    hud.__h = null; // render dựng lại: lần refresh sau luôn gán lại (setHtml so với nội dung lần trước)
    tweenGold();
    trackBag();
    quickTrack();
    // ⚡ Đánh nhanh: trận với quái mình chọn do server đánh theo combo, ở lại bản đồ (không mở màn trận)
    if (P.battle && !mapFight()) {
      tabs.hidden = true;
      view.classList.add('fit');
      view.innerHTML = viewBattle();
      const log = view.querySelector('.log');
      if (log) log.scrollTop = log.scrollHeight;
      fx = null;
      // FX đợt 3: trạng thái hai bên, hào quang đồ, hạt cánh (js/fx.js)
      const ef = (!P.battle.over && P.battle.effects) || {}, lk = P.view.look || {};
      BattleFx.ambient({ mon: (ef.monster || []).map((e) => e.id), me: (ef.player || []).map((e) => e.id), aura: lk.aura || 0, wing: !!lk.wing });
      return;
    }
    BattleFx.ambient(null);
    tabs.hidden = false;
    // dock (Phase 9, U3): Bản đồ, Nhân vật, Túi đồ, Chọn bản đồ, Menu
    tabs.innerHTML = [
      ['map', 'walk', 'Bản đồ'],
      ['hero', 'person', 'Nhân vật'],
      ['bag', 'backpack', 'Túi đồ'],
      ['travel', 'dungeon-gate', 'Chọn map'],
      ['people', '<span class="ic dock-emoji" aria-hidden="true">👫</span>', 'Quanh đây'],
      ['menu', 'open-book', 'Menu'],
    ].map(([id, ic, label]) => `<button data-tab="${id}" ${TAB_KEY[id] ? `title="${label} (phím ${TAB_KEY[id]})" aria-keyshortcuts="${TAB_KEY[id]}"` : ''} ${tab === id ? 'aria-current="page"' : ''}>${ic.startsWith('<') ? ic : icon(ic)}<span>${label}${id === 'people' ? peopleDot() : ''}${id === 'hero' && P.points ? `<span class="points-dot">${P.points}</span>` : ''}${id === 'menu' && questReady() ? `<span class="points-dot" title="Có việc xong chờ nhận thưởng">${questReady()}</span>` : ''}</span></button>`).join('');
    const trading = trade && trade.status !== 'pending';
    // U5: bản đồ vừa khít giữa HUD và dock, không cuộn trang
    view.classList.toggle('fit', tab === 'map' && !npc && !trading && !profileUi.open && !friendsUi.open && !notes.open && !mail.open && !guildUi.open);
    // vẽ lại (server đẩy trạng thái mỗi lượt / mỗi giây) thì giữ chỗ cuộn của các bảng nổi tự cuộn bên trong
    // (anh báo: chọn bộ kỹ năng cuộn xuống thì ~1 giây sau bị đưa về đầu)
    const keepScroll = ['.skill-dialog', '.quick-log .log', '.pick-pop', '.map-dialog', '.combo-edit'].map((sel) => [sel, (view.querySelector(sel) || {}).scrollTop || 0]);
    const byName = onMenu('admin');
    const kept = keepInputs(view, byName);
    view.innerHTML = trading ? viewTrade() : profileUi.open ? viewProfile() : friendsUi.open ? viewFriends() : notes.open ? viewNotes() : mail.open ? viewMail() : guildUi.open ? viewGuild() : ({ map: () => (npc ? viewNpc() : viewTutorial() + Map_.html(P, viewDialog() + viewFishing() + viewKite() + viewChat() + viewHandBar()) + viewAuto() + (quickLogOpen && quickLast ? viewQuickLog() : '') + viewPick() + viewParty()), hero: viewHero, bag: viewBag, travel: viewTravel, people: viewPeople, menu: viewMenu }[tab] || viewMenu)();
    if (tab === 'map') setTimeout(handTick, 0);
    for (const [sel, top] of keepScroll) { const el = top && view.querySelector(sel); if (el) el.scrollTop = top; }
    restoreInputs(view, kept, byName);
    if (trading) {
      // bảng giao dịch che bản đồ
    } else if (friendsUi.open) {
      const log = $('#dm-log');
      if (log) log.scrollTop = log.scrollHeight;
    } else if (tab === 'map' && !npc && !mail.open && !guildUi.open) {
      Map_.mount(() => P);
      Map_.setRelations(() => ({
        party: party ? party.members.map((m) => m.id) : [],
        tag: P && P.guild && P.guild.tag,
        enemy: P && P.guild && P.guild.war && P.guild.war.enemy && P.guild.war.enemy.tag,
      }));
      const log = $('#chat-log');
      if (log) log.scrollTop = log.scrollHeight;
    }
    if (onMenu('arena')) loadArena();
    if (onMenu('board')) loadBoard();
    if (onMenu('events')) loadEventsMenu();
    if (onMenu('admin') && adm.reports == null && !adm.loading) loadReports();
    if (onMenu('admin') && adm.online == null) admOnline();
    applySel();
    keepArena();
    if (bm) drawBloodChip();
  }

  // ---------- Quản trị ----------
  const vnTime = (t) => (!t ? '' : new Date(t).getFullYear() >= 9999 ? 'vĩnh viễn' : 'đến ' + new Date(t).toLocaleString('vi-VN'));

  async function loadReports() {
    adm.loading = true;
    try { adm.reports = (await Net.admin('reports')).reports; } catch (e) { toast(e.msg, true); }
    if (isAdminRole()) { try { adm.flags = await Net.admin('flags'); } catch (e) { /* không tải được: ẩn nút */ } }
    adm.loading = false;
    if (onMenu('admin')) render();
  }

  function viewAdmin() {
    const reports = adm.reports == null ? '<p class="small muted">Đang tải…</p>'
      : adm.reports.length === 0 ? '<p class="small muted">Không có báo cáo nào chưa xử lý.</p>'
      : `<div class="list">${adm.reports.map((r) => `<div class="item quest"><div class="grow">
          <div class="name">${esc(r.target)}</div>
          <div>“${esc(r.text)}”</div>
          <div class="small muted">Báo cáo bởi ${esc(r.reporter)} · ${new Date(r.at).toLocaleString('vi-VN')}</div>
          <div class="btn-row"><button class="btn small-btn" data-adm="resolve" data-id="${r.id}" data-action="dismiss">Bỏ qua</button>
            <button class="btn small-btn" data-adm="resolve" data-id="${r.id}" data-action="mute" data-minutes="60">Cấm chat 1 giờ</button>
            <button class="btn small-btn danger" data-adm="resolve" data-id="${r.id}" data-action="ban" data-minutes="1440">Khóa 1 ngày</button></div>
        </div></div>`).join('')}</div>`;
    const u = adm.user;
    const user = !u ? '' : `<div class="card">
        <div class="row"><h3 class="grow">${esc(u.character ? u.character.name : u.username)}</h3><span class="small muted">@${esc(u.username)}</span></div>
        <p class="small">${u.character ? `Cấp ${u.character.level} · ${fmt(u.character.gold)} vàng · ${fmt(u.character.kills)} quái` : 'Chưa có nhân vật'} · bị báo cáo ${u.reports} lần</p>
        ${(u.characters || []).length > 1 ? `<p class="small">Nhân vật của tài khoản: ${u.characters.map((c) => c.id === u.id ? `<b>${esc(c.name)}</b>` : `<button class="btn small-btn" data-adm="online-lookup" data-name="${esc(c.name)}">${esc(c.name)} · cấp ${c.level}</button>`).join(' ')}</p><p class="small muted">Cấm chat / khóa áp dụng cả tài khoản; chỉnh nhân vật chỉ nhân vật đang xem.</p>` : ''}
        <p class="small">${u.banned_until ? `<span style="color:var(--bad)">Bị khóa ${vnTime(u.banned_until)}${u.ban_reason ? ': ' + esc(u.ban_reason) : ''}</span>` : 'Không bị khóa'} · ${u.muted_until ? `<span style="color:var(--bad)">Bị cấm chat ${vnTime(u.muted_until)}</span>` : 'Được chat'}</p>
        <div class="btn-row">
          <button class="btn small-btn" data-adm="mute" data-uid="${u.id}" data-minutes="60">Cấm chat 1 giờ</button>
          <button class="btn small-btn" data-adm="mute" data-uid="${u.id}" data-minutes="1440">Cấm chat 1 ngày</button>
          <button class="btn small-btn" data-adm="unmute" data-uid="${u.id}">Bỏ cấm chat</button>
        </div>
        ${isAdminRole() ? `<div class="btn-row">
          <button class="btn small-btn danger" data-adm="ban" data-uid="${u.id}" data-minutes="1440">Khóa 1 ngày</button>
          <button class="btn small-btn danger" data-adm="ban" data-uid="${u.id}">Khóa vĩnh viễn</button>
          <button class="btn small-btn" data-adm="unban" data-uid="${u.id}">Mở khóa</button>
          <button class="btn small-btn" data-adm="reset_password" data-uid="${u.id}">🔑 Đặt lại mật khẩu</button>
        </div>
` : ''}
      </div>
      ${isAdminRole() && u.character ? viewCharEdit(u) + viewMaxBuild(u) : ''}${viewAdmUserTools(u)}`;
    return `<h2 class="display">Quản trị</h2>
      ${viewAdmFind()}
      <div class="card"><div class="row"><h3 class="grow">Báo cáo chưa xử lý</h3><button class="btn small-btn" data-adm="reload">Tải lại</button></div>${reports}</div>
      ${viewAdmOnline()}
      <div class="card"><h3>Tra cứu người chơi</h3>
        <form id="adm-lookup" class="chat-form"><input type="text" id="adm-name" placeholder="Tên nhân vật hoặc tên đăng nhập" autocomplete="off"><button class="btn" type="submit">Tìm</button></form>
      </div>
      ${user}
      ${viewAdmAccounts()}
      ${viewAdmTools()}
      <div class="card"><h3>Thông báo cho cả server</h3>
        <form id="adm-announce" class="chat-form"><input type="text" id="adm-text" maxlength="200" placeholder="Nội dung thông báo" autocomplete="off"><button class="btn" type="submit">Gửi</button></form>
      </div>
      ${isAdminRole() ? `<div class="card"><h3>Quà cho mọi người</h3><p class="small muted">Gửi vào hộp thư của mọi nhân vật (vd. đền bù bảo trì).</p>${giftForm('adm-gift-all')}</div>
      ${adm.flags ? `<div class="card"><h3>Bản đồ</h3><p class="small muted">Quái đi lang thang trên mọi bản đồ, cho cả server. Tắt thì quái đứng yên tại chỗ (vẫn đánh, vẫn hồi sinh như thường).</p>
        <div class="btn-row"><span class="grow">Quái di chuyển: <b>${adm.flags.mob_move ? 'Đang bật' : 'Đang tắt'}</b></span><button class="btn" data-adm="mob_move" data-on="${adm.flags.mob_move ? 0 : 1}">${adm.flags.mob_move ? 'Tắt' : 'Bật'}</button></div>
        <p class="small muted">Gỡ kẹt: đưa người chơi về Làng bằng nút 🏠 ở danh sách online / tra cứu. Bot tự về Làng khi đứng yên quá ${RULES.botStuckMin || 10} phút.</p>
        <div class="btn-row"><button class="btn" data-adm="bots_to_village">🏠 Đưa mọi bot về Làng</button></div>
        <h4>🤖 Bot</h4><p class="small muted">Tắt: mọi bot thoát game, không chạy nữa cho tới khi bật lại (tài khoản, nhân vật, đồ của bot vẫn giữ). Giữ nguyên sau khi khởi động lại server.</p>
        <div class="btn-row"><span class="grow">Bot: <b>${adm.flags.bots_on ? `Đang bật (${adm.flags.bots_running || 0} bot chạy)` : 'Đang tắt'}</b></span><button class="btn" data-adm="bots_on" data-on="${adm.flags.bots_on ? 0 : 1}">${adm.flags.bots_on ? 'Tắt bot' : 'Bật bot'}</button></div>
        <div class="btn-row"><span class="grow">Bot chat: <b>${adm.flags.bots_chat === false ? 'Đang tắt' : 'Đang bật'}</b><br><span class="small muted">Câu bot nói trên kênh chat và câu máy chơi nói trong sòng bài.</span></span><button class="btn" data-adm="bots_chat" data-on="${adm.flags.bots_chat === false ? 1 : 0}">${adm.flags.bots_chat === false ? 'Bật bot chat' : 'Tắt bot chat'}</button></div></div>
      <div class="card" data-notr><h3>Bộ tên</h3><p class="small muted">Tên đồ, ngọc, sự kiện, quái, thú… cho cả server: tên MU (Quảng Trường Quỷ, Ngọc Ước Nguyện, Kalima…) hoặc tên mới (Quỷ Môn Trận, Ngọc Lam Tinh, Vực U Minh…). Chỉ đổi chữ hiện ra, đồ và dữ liệu giữ nguyên; người đang chơi tự tải lại trang. Danh sách tên mới: <code>priv/static/i18n/names_alt.json</code>.</p>
        <div class="btn-row"><span class="grow">Đang dùng: <b>${adm.flags.name_pack === 'alt' ? 'Tên mới' : 'Tên MU'}</b></span><button class="btn${adm.flags.name_pack === 'alt' ? '' : ' primary'}" data-adm="name_pack" data-pack="mu"${adm.flags.name_pack === 'alt' ? '' : ' disabled'}>Tên MU</button><button class="btn${adm.flags.name_pack === 'alt' ? ' primary' : ''}" data-adm="name_pack" data-pack="alt"${adm.flags.name_pack === 'alt' ? ' disabled' : ''}>Tên mới</button></div></div>` : ''}
      ${adm.flags && adm.flags.secret ? (() => {
        const sc = adm.flags.secret, ov = sc.override;
        const state = ov === 'open' ? 'Quản trị đang mở (tới 5 giờ sáng)' : ov === 'close' ? 'Quản trị đang đóng (tới 5 giờ sáng)' : `Theo lịch · đêm nay ${sc.tonight ? 'là đêm mở' : 'không mở'}`;
        return `<div class="card"><h3>Động Bí Ẩn</h3><p class="small muted">Cửa động sau Đền Cổ. Theo lịch: chỉ ban đêm (20–5 giờ), khoảng ${Math.round(((RULES.secret || {}).open_chance || 0.6) * 100)}% số đêm. Quản trị mở / đóng có hiệu lực tới 5 giờ sáng kế tiếp (đóng thì người trong động bị đưa ra Đền Cổ).</p>
          <div class="btn-row"><span class="grow">Cửa động: <b>${sc.open ? 'Đang mở' : 'Đang đóng'}</b><br><span class="small muted">${state}</span></span></div>
          <div class="btn-row"><button class="btn${ov === 'open' ? ' primary' : ''}" data-adm="secret" data-mode="open">🌙 Mở ngay</button><button class="btn${ov === 'close' ? ' primary' : ''}" data-adm="secret" data-mode="close">🪨 Đóng</button><button class="btn${!ov ? ' primary' : ''}" data-adm="secret" data-mode="auto">🕒 Theo lịch</button><button class="btn" data-adm="secret_boss" ${sc.open ? '' : 'disabled'}>🐉 Gọi Thạch Long Ẩn</button></div></div>`;
      })() : ''}
      <div class="card"><h3>Sự kiện</h3><p class="small muted">Mở ngay ngoài lịch, báo cả server. Quảng Trường Quỷ / Lâu Đài Máu cho vào trong 10 phút (người chơi vẫn cần vé và đủ cấp).</p>
        <div class="btn-row"><button class="btn" data-adm="world_boss">🐉 Gọi Cổ Long</button><button class="btn" data-adm="world_boss_off">🕊 Cổ Long bay đi</button><button class="btn" data-adm="invasion">✨ Golden Invasion</button><button class="btn" data-adm="lake_summon">🐉 Gọi Long Vương nổi</button><button class="btn" data-adm="lake_school">✨ Gọi Đàn Cá Vàng</button><button class="btn" data-adm="sky_bird">🐦 Gọi Chim Lạc</button><button class="btn" data-adm="sky_flock">🕊 Gọi Đàn Hạc</button><button class="btn" data-adm="sky_meteor">🌠 Mưa sao băng</button>
          <button class="btn" data-adm="open_ds">😈 Mở Quảng Trường Quỷ</button><button class="btn" data-adm="open_bc">🏰 Mở Lâu Đài Máu</button><button class="btn" data-adm="open_cc">⚔ Mở Hỗn Chiến Thành</button><button class="btn" data-adm="raid_red_dragon">🐲 Rồng Đỏ xâm lăng</button><button class="btn" data-adm="raid_white_wizard">🧙 Phù Thủy Trắng xâm lăng</button><button class="btn" data-adm="open_cs">🏰 Mở Công Thành Chiến</button></div></div>
      ${viewAdmPoles()}
      ${viewAdmFight()}
      ${viewAdmBloodMoon()}
      ${viewAdmAdapt()}
      ${isAdminRole() && RULES.tet ? (() => { const T = RULES.tet, gtDay = T.giao_thua ? new Date(Date.parse(T.giao_thua) + 7 * 3600e3).toISOString().slice(0, 10) : ''; return `<div class="card adm-tet" id="adm-tet"><h3>🧧 Tết</h3>
        <p class="small muted">Lịch Tết dùng chung: Làng trang trí, đếm ngược giao thừa và chế độ Tết của Sòng bài (thẻ 🎴 Sòng bài).</p><p class="small muted">Hiện: <b>${T.on ? 'đang Tết' : 'không phải Tết'}</b>.</p>
        <div class="kv"><span>Chế độ</span><span><select id="adm-tet-mode">${[['auto', 'Tự động theo ngày'], ['on', 'Bật ngay'], ['off', 'Tắt']].map(([k, l]) => `<option value="${k}" ${k === T.mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <div class="kv"><span>Từ ngày</span><span><input type="date" id="adm-tet-from" value="${esc(T.from || '')}"></span></div>
        <div class="kv"><span>Tới ngày</span><span><input type="date" id="adm-tet-to" value="${esc(T.to || '')}"></span></div>
        <div class="kv"><span>Mùng 1 Tết (giao thừa 0h)</span><span><input type="date" id="adm-tet-newyear" value="${esc(gtDay)}"></span></div>
        <button class="btn primary block" data-adm="tet_mode">💾 Lưu chế độ, ngày</button>
        <h4>Các mục (chạy khi đang Tết)</h4>
        <div class="adm-checks small">${[['village', '🎋 Làng trang trí Tết, NPC chào Tết'], ['countdown', '🧨 Đếm ngược + pháo hoa giao thừa'],
          ['map_fx', '🌸 Bản đồ: hoa đào / mai rơi, đèn lồng ở cổng, mưa xuân sáng sớm, câu đối, bánh chưng, múa lân ở Làng'],
          ['player_fx', '🎉 Nhân vật: pháo giấy + chữ Phúc / Lộc khi lên cấp, chuyển sinh, hạ trùm; tên viền đỏ vàng; lì xì lướt qua khi qua cổng; danh hiệu Đón Xuân'],
          ['screens', '🐐 Màn đăng nhập Tết, lời chúc khi vào game, biểu tượng Tết trong chat'], ['cards', '💌 Thiệp chúc Tết gửi bạn bè qua Hộp thư'],
          ['music', '🎵 Nhạc Tết ở Làng, nhạc + pháo tép lúc giao thừa']].map(([k, l]) => `<label><input type="checkbox" name="tetf" value="${k}" ${(T.features || {})[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div>
        <div class="adm-btns"><button class="btn" data-adm="tet_features">💾 Lưu các mục</button><button class="btn" data-adm="tet_fireworks">🎆 Bắn pháo hoa thử</button><button class="btn" data-adm="tet_lion">🦁 Múa lân ngay</button></div>
        <p class="small muted">Múa lân: thường mỗi 2 giờ (8h → 22h) một buổi 4 phút ở Làng. Bấm 🦁 để mở ngay một buổi cho mọi người đang ở Làng (cần đang Tết và bật mục bản đồ, hoặc máy đang xem trước Tết).</p></div>`; })() : ''}
      ${isAdminRole() && (RULES.tet || RULES.tlTables) ? `<div class="card" id="adm-casino"><h3>🎴 Sòng bài</h3>
        ${RULES.tet ? `<h4>Nút Sòng bài trong Menu</h4>
        <p class="small muted">Hiện: <b>${RULES.tet.casino ? 'đang mở' : 'đang đóng'}</b>. Đóng thì người chơi không thấy nút Sòng bài, không vào sảnh / mở bàn mới; bàn đang chơi vẫn chơi tiếp.</p>
        <div class="kv"><span>Sòng bài</span><span><select id="adm-casino-mode">${[['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${(RULES.tet.casino ? 'on' : 'off') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="casino_mode">💾 Lưu sòng bài</button>
        <h4>🧧 Chế độ Tết của sòng bài</h4>
        <p class="small muted">Theo lịch Tết ở thẻ 🧧 Tết (hiện <b>${RULES.tet.on ? 'đang Tết' : 'không phải Tết'}</b>): giao diện + hiệu ứng Tết, câu chúc / biểu cảm / đồ ném Tết, lì xì thật trong ván (${(RULES.tet.lixi || []).map((a) => fmt(a)).join(' / ')}).</p>
        <div class="adm-checks small">${[['bots', '🤖 Máy chơi nói câu Tết (Tiến Lên, Xì Dách, Bầu Cua)']].map(([k, l]) => `<label><input type="checkbox" name="tetf" value="${k}" ${(RULES.tet.features || {})[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div>
        <button class="btn block" data-adm="tet_features">💾 Lưu</button>
        <h4>🦀 Bầu Cua Tôm Cá</h4>
        <p class="small muted">Hiện: <b>${RULES.tet.baucua ? 'đang mở' : 'đang đóng'}</b>. Tự động: mở theo lịch Tết.</p>
        <div class="kv"><span>Bầu Cua</span><span><select id="adm-bc-mode">${[['auto', 'Tự động theo lịch Tết'], ['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${k === RULES.tet.baucua_mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="baucua_mode">💾 Lưu Bầu Cua</button>
        <h4>🎱 Lô tô</h4>
        <p class="small muted">Hiện: <b>${RULES.tet.loto ? 'đang mở' : 'đang đóng'}</b>. Tự động: mở theo lịch Tết.</p>
        <div class="kv"><span>Lô tô</span><span><select id="adm-lt-mode">${[['auto', 'Tự động theo lịch Tết'], ['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${k === RULES.tet.loto_mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="loto_mode">💾 Lưu Lô tô</button>` : ''}
        ${RULES.tlTables ? `<h4>🃏 Mặt bàn (Tiến Lên, Xì Dách)</h4>
        <p class="small muted">Mặt bàn chung cho mọi bàn Tiến Lên và Xì Dách (người chơi không mua được; Bầu Cua có chiếu riêng). Chỉ là hình.</p>
        <div class="kv"><span>Mặt bàn</span><span><select id="adm-tl-table-id">${RULES.tlTables.map((t) => `<option value="${t.id}" ${t.id === RULES.tlTable ? 'selected' : ''}>${t.icon} ${esc(t.name)}</option>`).join('')}</select></span></div>
        <button class="btn primary block" data-adm="tienlen_table">💾 Lưu mặt bàn</button>` : ''}</div>` : ''}
      ${isAdminRole() && RULES.petSkill ? `<div class="card" id="adm-pet-skill"><h3>🐉 Kỹ năng thú: ${esc(RULES.petSkill.name)}</h3>
        <p class="small muted">Người đang dắt Hắc Long Chân Thân có thêm kỹ năng này (mọi lớp, ${RULES.petSkill.hits} con rồng, ${RULES.petSkill.mp} MP, không hồi chiêu). Hệ số sát thương tổng (chia đều cho các con rồng), ${RULES.petSkillMin}–${RULES.petSkillMax}.</p>
        <div class="kv"><span>Hệ số sát thương</span><span><input type="number" id="adm-ps-mult" step="0.1" min="${RULES.petSkillMin}" max="${RULES.petSkillMax}" value="${RULES.petSkill.mult}" style="width:5em"></span></div>
        <button class="btn primary" data-adm="pet_skill_set">💾 Lưu</button></div>` : ''}
      ${isAdminRole() ? `<div class="card" id="adm-train-cfg"><h3>🥋 Võ Đường: mốc chuyển sinh hình nhân</h3>
        <p class="small muted">Hình nhân ở Võ Đường chọn được mốc CS 0 tới mốc này (tối đa ${TR().maxKLimit || 100}). Quá CS 10 thì đồ theo hồ sơ mốc 10, điểm cộng theo số lần chuyển sinh; mức Tối đa luôn +11 đủ dòng.</p>
        <div class="kv"><span>Mốc CS tối đa</span><span><input type="number" id="adm-tr-maxk" min="0" max="${TR().maxKLimit || 100}" value="${trainMaxK()}" style="width:5em"></span></div>
        <button class="btn primary" data-adm="training_cfg">💾 Lưu</button></div>` : ''}
      ${isAdminRole() ? `<div class="card" id="adm-train"><h3>🥋 Võ Đường: vòng tròn hình nhân</h3>
        <p class="small muted">4 hình nhân cùng mốc, cùng mức đầu tư đánh vòng tròn theo luật đồ sát thật (hai bên đều đánh như người, luân phiên lượt, như công cụ chỉnh bảng hệ số lớp), in tỉ lệ thắng mỗi lớp. Chạy nền trên server (vài giây tới vài chục giây), xong thì kết quả hiện thành thông báo.</p>
        <div class="kv"><span>Mốc CS</span><span><select id="adm-tr-kp"><option value="">Gõ số →</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 100].filter((x) => x <= (TR().maxKLimit || 100)).map((x) => `<option value="${x}"${x === 10 ? ' selected' : ''}>CS ${x}</option>`).join('')}</select> <input type="number" id="adm-tr-k" min="0" max="${TR().maxKLimit || 100}" value="10" style="width:4.5em"></span></div>
        <p class="small muted">Chọn mốc có trong bảng hệ số lớp, hoặc chọn "Gõ số" rồi nhập mốc bất kỳ (0 tới ${TR().maxKLimit || 100}).</p>
        <div class="kv"><span>Mức</span><span><select id="adm-tr-mode"><option value="typical">Điển hình</option><option value="strong">Chăm</option><option value="max">Tối đa</option></select></span></div>
        <div class="kv"><span>Số trận mỗi chiều</span><span><input type="number" id="adm-tr-n" min="1" max="50" value="20" style="width:4.5em"> <span class="small muted">(20+ cho số ổn định)</span></span></div>
        <button class="btn primary" data-adm="training_rr">▶ Chạy</button></div>` : ''}
      ${viewPwRequests()}
      ${viewAudit()}
      <div class="card"><div class="row"><h3 class="grow">Nhật ký quản trị</h3><button class="btn small-btn" data-adm="admin_log">Xem 50 dòng mới nhất</button></div>${adm.alog && !adm.alog.uid ? viewAdminLog(adm.alog.log) : ''}</div>` : ''}`;
  }

  const isAdminRole = () => Net.role === 'admin';
  // tên bản đồ trên bản đồ thế giới: dịch / đổi bộ tên TRƯỚC rồi mới cắt cho vừa ô (cắt trước thì tên bị cắt không còn khớp
  // bản dịch / bộ tên mới), phần tử đánh dấu data-notr để không dịch lần nữa
  const wmName = (n) => { const t = window.I18N ? window.I18N.tr(n) : n; return t.length > 17 ? t.slice(0, 16) + '…' : t; };

  // Tài khoản đã đăng ký: tìm theo tên đăng nhập / tên nhân vật, có trang; Tra cứu, Xóa hẳn (gõ tên đăng nhập để xác nhận)
  let admAcc = { q: '', page: 1, bots: false, data: null, del: null };
  function viewAdmAccounts() {
    const a = admAcc, d = a.data;
    const day = (t) => { try { return new Date(t).toLocaleDateString('vi-VN'); } catch (e) { return ''; } };
    const when = (t) => { try { return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } };
    const rows = d ? d.rows.map((u) => `<div class="item"><div class="grow">
        <div class="name">@${esc(u.username)}${u.role !== 'player' ? ` <span class="tag">${esc(u.role)}</span>` : ''}${u.banned ? ' <span class="tag" style="color:var(--bad)">đang khóa</span>' : ''}</div>
        <div class="small muted">Đăng ký ${day(u.at)} · Đăng nhập gần nhất ${u.last_login ? when(u.last_login) : 'chưa ghi nhận'} · ${u.chars.length ? u.chars.map((c) => `${esc(c.name)} (${c.rebirths ? `CS ${c.rebirths} · ` : ''}cấp ${c.level})`).join(', ') : 'chưa có nhân vật'}</div>
        ${a.del === u.id ? `<form class="chat-form adm-del-acc" data-uid="${u.id}"><input type="text" id="adm-del-confirm" placeholder="Gõ ${esc(u.username)} để xác nhận" autocomplete="off"><button class="btn danger" type="submit">Xóa hẳn</button></form>
          <p class="small" style="color:var(--bad)">Xóa tài khoản và mọi nhân vật (đồ, vàng, bạn bè, thư, hàng trên chợ). Không hoàn tác được.</p>` : ''}</div>
        <div class="btn-row"><button class="btn small-btn" data-adm="online-lookup" data-name="${esc(u.username)}">Tra cứu</button>${u.role === 'admin' ? '' : `<button class="btn small-btn danger" data-adm="acc-del" data-uid="${u.id}">🗑</button>`}</div></div>`).join('') : '';
    return `<div class="card" id="adm-accounts"><div class="row"><h3 class="grow">Tài khoản đã đăng ký${d ? ` (${fmt(d.total)})` : ''}</h3></div>
      <form id="adm-acc-search" class="chat-form"><input type="text" id="adm-acc-q" value="${esc(a.q)}" placeholder="Tên đăng nhập hoặc tên nhân vật (để trống: tất cả)" autocomplete="off"><button class="btn" type="submit">Xem</button></form>
      <label class="row small"><input type="checkbox" id="adm-acc-bots" ${a.bots ? 'checked' : ''}> Hiện cả bot</label>
      ${d ? `<div class="list">${rows || '<p class="small muted">Không có tài khoản nào.</p>'}</div>
        ${d.pages > 1 ? `<div class="btn-row"><button class="btn small-btn" data-adm="acc-page" data-v="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>‹ Trước</button><span class="small">Trang ${d.page}/${d.pages}</span><button class="btn small-btn" data-adm="acc-page" data-v="${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Sau ›</button></div>` : ''}` : ''}
    </div>`;
  }
  async function admAccLoad() {
    try { admAcc.data = (await Net.admin('accounts', { q: admAcc.q, page: admAcc.page, bots: admAcc.bots })).accounts; } catch (e) { toast(e.msg, true); }
    render();
  }

  // Quái thích ứng (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"): mục tiêu số lượt, trần máu, trần công
  let adaptSt = null;
  async function admAdapt() {
    try { adaptSt = (await Net.admin('adaptive')).adaptive; } catch (e) { return; }
    const el = $('#adm-adapt');
    if (el) { const kept = keepInputs(el), box = el.parentElement; el.outerHTML = viewAdmAdapt(); restoreInputs(box, kept); }
  }
  // ---------- Công cụ quản trị (DECISIONS "Quản trị: 13 tính năng") ----------
  // Mỗi thẻ tải dữ liệu riêng (nút Xem / ↻), chỉ vẽ lại thẻ đó (giữ chữ đang gõ ở thẻ khác).
  const admT = { tried: {} };
  const T_OPS = { maint: ['maintenance_get', 'maintenance'], health: ['health', 'health'], bots: ['bots_status', 'bots'], econ: ['economy', 'economy'], events: ['events_today', 'events'], stats: ['stats', 'stats'], ipg: ['ip_groups', 'groups'], ann: ['announce_list', 'announcements'], drops: ['drop_rates', 'rates'], loto: ['loto_settings', 'settings'] };
  const T_TITLE = { maint: '🛠 Bảo trì', health: '🩺 Sức khỏe server', bots: '🤖 Bảng bot', econ: '📊 Kinh tế toàn server', events: '📅 Lịch sự kiện', stats: '📈 Thống kê người chơi', ipg: '👥 Nghi nhiều nick (cùng IP)', ann: '📢 Thông báo hẹn giờ', drops: '💎 Tỉ lệ rơi ngọc, đồ quý', loto: '🎱 Lô tô: cài đặt', sim: '🧪 Chạy mô phỏng', tetpv: '🧧 Xem trước Tết' };
  const T_AUTO = ['maint', 'ann'];
  const clsName = (c) => (CLASSES[c] || {}).name || c || '—';
  const itName = (k) => (ITEMS[k] || {}).name || k;
  const tetPreview = () => { try { return localStorage.getItem('hl_tet_preview') === '1'; } catch (e) { return false; } };
  async function admTLoad(k) {
    const [op, key] = T_OPS[k];
    const payload = k === 'econ' ? { days: +(($('#adm-ec-days') || {}).value || 1) } : {};
    admT.tried[k] = true;
    try { admT[k] = (await Net.admin(op, payload))[key]; } catch (e) { toast(e.msg, true); return; }
    admTPaint(k);
  }
  function admTPaint(k) {
    const el = $(`#adm-t-${k}`);
    if (el) { const kept = keepInputs(el), box = el.parentElement; el.outerHTML = admTCard(k); restoreInputs(box, kept); }
  }
  const tLoading = (k) => { if (T_AUTO.includes(k) && !admT.tried[k]) setTimeout(() => admTLoad(k), 0); return `<p class="small muted">${T_AUTO.includes(k) ? 'Đang tải…' : 'Bấm Xem để tải.'}</p>`; };
  const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)} giờ ${min % 60} phút` : `${min} phút`);
  // ô "Lúc" / "Trạng thái" của một dòng lịch sự kiện (Menu → Sự kiện, Quản trị 📅): đang mở thì ghi giờ đóng và còn bao lâu
  // (`until`), không thì giờ mở lần sau (DECISIONS "Lịch sự kiện: giờ đóng")
  const evTime = (t) => new Date(t * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  // B5: lịch chỉ ghi ngày ở dòng đầu mỗi ngày (dòng tiêu đề ngày), các dòng chỉ ghi giờ (DECISIONS "Giao diện B1–B8")
  const evDayKey = (t) => { const d = new Date(t * 1000); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  function evDayLabel(t) {
    const d = new Date(t * 1000), today = new Date();
    const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    const dm = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    const w = diff === 0 ? 'Hôm nay' : diff === 1 ? 'Ngày mai' : ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][d.getDay()];
    return `<span>${w}</span> <span class="num">${dm}</span>`;
  }
  // các dòng lịch kèm dòng tiêu đề ngày khi sang ngày khác; `rowFn(x)` trả HTML các dòng của sự kiện
  function evRows(l, rowFn, cols) {
    let day = null;
    return l.map((x) => {
      const t = x.until ? Date.now() / 1000 : x.at, k = t ? evDayKey(t) : day; // đang diễn ra: nhóm vào hôm nay
      const head = t && k !== day ? `<tr class="ev-day"><td colspan="${cols}">${evDayLabel(t)}</td></tr>` : '';
      day = k;
      return head + rowFn(x);
    }).join('');
  }
  function evCells(x) {
    const mins = (t) => Math.max(0, Math.round((t * 1000 - Date.now()) / 60000));
    if (x.until) return `<td>tới ${evTime(x.until)}</td><td class="small"><b>${esc(x.state)}</b><br>còn ${hm(mins(x.until))}</td>`;
    const left = x.at ? mins(x.at) : null;
    return `<td>${x.at ? evTime(x.at) : '—'}</td><td class="small">${x.state ? `<b>${esc(x.state)}</b>` : left != null && left > 0 ? `còn ${hm(left)}` : ''}</td>`;
  }
  const T_BODY = {
    maint: (m) => !m ? tLoading('maint') : `<p class="small muted">Hẹn giờ thì cả server được báo trước 10, 5, 3, 1 phút. Tới giờ: người không phải quản trị bị ngắt kết nối và không vào lại được (màn đăng nhập hiện lời nhắn). Mở lại: có thể gửi vàng đền bù vào hộp thư mọi người.</p>
      <p class="small">Hiện: <b>${m.on ? 'Đang bảo trì' : m.at ? 'Đã hẹn' : 'Không bảo trì'}</b>${!m.on && m.at ? ` lúc ${new Date(m.at).toLocaleString('vi-VN')}` : ''}${m.msg ? ` · ${esc(m.msg)}` : ''}</p>
      <div class="kv"><span>Bắt đầu sau (phút, 0 = ngay)</span><span><input type="number" id="adm-mt-min" min="0" max="240" value="10" style="width:5em"></span></div>
      <div class="kv"><span>Lời nhắn</span><span><input type="text" id="adm-mt-msg" maxlength="200" placeholder="vd. cập nhật bản mới" autocomplete="off"></span></div>
      <div class="btn-row"><button class="btn danger" data-adm="t-maint" data-action="schedule">🛠 Hẹn bảo trì</button></div>
      <div class="kv"><span>Vàng đền bù mỗi nhân vật</span><span><input type="number" id="adm-mt-gift" min="0" value="0" style="width:8em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-maint" data-action="end"${m.on || m.at ? '' : ' disabled'}>${m.on ? '✅ Mở lại server' : '✖ Hủy hẹn bảo trì'}</button></div>`,
    health: (h) => !h ? tLoading('health') : `<div class="kv"><span>Đang online</span><span>${fmt(h.online)} (bot ${fmt(h.bots)})</span></div>
      <div class="kv"><span>Bộ nhớ</span><span>${fmt(h.memory_mb)} MB</span></div>
      <div class="kv"><span>Tiến trình</span><span>${fmt(h.processes)}</span></div>
      <div class="kv"><span>Hàng đợi CPU</span><span>${fmt(h.run_queue)}</span></div>
      <div class="kv"><span>Đã chạy</span><span>${hm(h.uptime_min)}</span></div>
      <div class="kv"><span>Cơ sở dữ liệu</span><span>${h.db.ok ? `<span style="color:var(--good)">ổn</span> · ${h.db.ms} ms` : `<span style="color:var(--bad)">lỗi</span>: ${esc(h.db.error || '')}`}</span></div>
      <h4>Lỗi gần đây (${h.errors.length})</h4>${h.errors.length ? `<div class="adm-errs">${h.errors.map((e) => `<div class="small"><span class="muted">${new Date(e.at).toLocaleString('vi-VN')}</span> <code>${esc(e.text)}</code></div>`).join('')}</div>` : '<p class="small muted">Không có lỗi từ lúc khởi động.</p>'}`,
    bots: (l) => !l ? tLoading('bots') : !l.length ? '<p class="small muted">Không có bot.</p>' : `<div class="adm-scroll"><table class="adm-table"><tr><th>Bot</th><th>CS · cấp</th><th>Ở đâu</th><th>Vàng (túi / tủ)</th><th>Ngọc</th><th>Gục</th><th>Đang làm</th><th></th></tr>${l.map((b) => `<tr><td><b data-notr>${esc(b.name || '#' + b.id)}</b><br><span class="small muted">${esc(clsName(b.cls))}</span></td><td class="n">${b.rebirths} · ${b.level || '—'}</td><td>${esc(b.map ? mapName(b.map) : '—')}</td><td class="n">${fmt(b.gold)} / ${fmt(b.bank)}</td><td class="small">${Object.entries(b.jewels || {}).filter(([, n]) => n > 0).map(([k, n]) => `${esc(itName(k))} ${fmt(n)}`).join('<br>') || '—'}</td><td class="n">${fmt(b.deaths)}</td><td class="small">${esc(b.doing)}</td><td><button class="btn small-btn" data-adm="to_village" data-uid="${b.id}" title="Đưa về Làng">🏠</button>${b.name ? `<button class="btn small-btn" data-adm="online-lookup" data-name="${esc(b.name)}">Tra</button>` : ''}</td></tr>`).join('')}</table></div>`,
    econ: (e) => `<div class="kv"><span>Dòng vàng trong</span><span><select id="adm-ec-days">${[1, 7, 30].map((d) => `<option value="${d}"${e && e.flow.days === d ? ' selected' : ''}>${d} ngày</option>`).join('')}</select></span></div>` + (!e ? tLoading('econ') : `<p class="small muted">Không tính bot.</p>
      <div class="kv"><span>Vàng trong túi nhân vật</span><span>${fmt(e.carried)}</span></div>
      <div class="kv"><span>Vàng gửi Thủ Kho</span><span>${fmt(e.banked)}</span></div>
      <div class="kv"><span>Tổng</span><span><b>${fmt(e.carried + e.banked)}</b></span></div>
      <h4>Ngọc đang có</h4>${Object.entries(e.jewels).map(([k, n]) => `<div class="kv"><span>${esc(itName(k))}</span><span>${fmt(n)}</span></div>`).join('')}
      <h4>Vàng vào / ra theo nguồn</h4>${e.flow.by_reason.length ? `<table class="adm-table"><tr><th>Nguồn</th><th>Thu</th><th>Chi</th><th>Số lần</th></tr>${e.flow.by_reason.map((r) => `<tr><td>${esc(r.reason)}</td><td class="n" style="color:var(--good)">+${fmt(r.in || 0)}</td><td class="n" style="color:var(--bad)">${fmt(r.out || 0)}</td><td class="n">${fmt(r.n)}</td></tr>`).join('')}</table>` : '<p class="small muted">Chưa có.</p>'}
      <h4>⚠ Tăng vàng bất thường (24 giờ)</h4><p class="small muted">Nhân vật tăng ròng hơn ${fmt(e.anomaly_limit)} vàng trong 24 giờ (đổi ở rules.json <code>admin_tools.anomaly_gold_day</code>).</p>
      ${e.anomalies.length ? e.anomalies.map((a) => `<div class="btn-row"><span class="grow">${esc(a.name || '#' + a.user_id)}: <b style="color:var(--bad)">+${fmt(a.net)}</b></span>${a.name ? `<button class="btn small-btn" data-adm="online-lookup" data-name="${esc(a.name)}">Tra</button>` : ''}</div>`).join('') : '<p class="small" style="color:var(--good)">Không có ai.</p>'}`),
    events: (l) => !l ? tLoading('events') : !l.length ? '<p class="small muted">Không có sự kiện nào.</p>' : `<table class="adm-table"><tr><th>Sự kiện</th><th>Lúc</th><th>Trạng thái</th></tr>${evRows(l, (x) => `<tr><td>${esc(x.name)}</td>${evCells(x)}</tr>`, 3)}</table>`,
    stats: (s) => !s ? tLoading('stats') : `<p class="small muted">${fmt(s.players)} nhân vật người chơi (không tính bot).</p>
      <h4>Theo lớp</h4><table class="adm-table"><tr><th>Lớp</th><th>Số nhân vật</th><th>Gục TB</th><th>Đồ sát</th><th>Tỉ lệ thắng</th></tr>${Object.keys(CLASSES).map((c) => { const a = s.by_cls[c] || { n: 0, deaths: 0 }, p = s.pvp[c]; return `<tr><td>${esc(clsName(c))}</td><td class="n">${fmt(a.n)}</td><td class="n">${fmt(a.deaths)}</td><td class="n">${p ? fmt(p.n) : 0}</td><td class="n">${p ? Math.round(p.win * 100) + '%' : '—'}</td></tr>`; }).join('')}</table>
      <p class="small muted">Đồ sát thật: ${fmt(s.pk_total)} trận có thắng thua.</p>
      <h4>Theo chuyển sinh</h4>${['0', '1–5', '6–10', '11–30', '31–50', '51+'].map((b) => `<div class="kv"><span>CS ${b}</span><span>${fmt(s.by_cs[b] || 0)}</span></div>`).join('')}
      <h4>Theo cấp</h4>${Object.keys(s.by_lv).map(Number).sort((a, b) => a - b).map((lv) => `<div class="kv"><span>Cấp ${lv}–${lv + 19}</span><span>${fmt(s.by_lv[lv])}</span></div>`).join('')}`,
    ipg: (g) => !g ? tLoading('ipg') : `<p class="small muted">Tài khoản đăng nhập gần nhất cùng một địa chỉ IP (IP được che bớt). Cùng IP chưa chắc là một người (quán net, nhà có nhiều người chơi); lì xì qua lại nhiều trong nhóm là dấu hiệu đáng xem.</p>
      ${g.length ? g.map((x) => `<div class="item"><div class="grow"><div class="name"><code>${esc(x.ip)}</code> · ${x.accounts.length} tài khoản</div>
        <div class="btn-row">${x.accounts.map((a) => `<button class="btn small-btn" data-adm="online-lookup" data-name="${esc(a.username)}">@${esc(a.username)}</button>`).join('')}</div>
        <div class="small ${x.lixi.n ? '' : 'muted'}">Lì xì trong nhóm (30 ngày): ${fmt(x.lixi.n)} lần, ${fmt(x.lixi.gold)} vàng</div></div></div>`).join('') : '<p class="small" style="color:var(--good)">Không có nhóm nào.</p>'}`,
    ann: (l) => !l ? tLoading('ann') : `<p class="small muted">Gửi vào kênh hệ thống: lặp lại mỗi N phút (tối thiểu 10) hoặc mỗi ngày lúc HH:MM (giờ Việt Nam). Điền một trong hai. Bấm 💾 Lưu để áp dụng.</p>
      <div id="adm-ann-list">${l.map((a, i) => `<div class="adm-ann-row" data-i="${i}" data-id="${esc(a.id || '')}"><input type="text" name="text" maxlength="200" value="${esc(a.text || '')}" placeholder="Nội dung"><div class="btn-row"><label class="small">Mỗi <input type="number" name="every_min" min="10" value="${a.every_min || ''}" style="width:4.5em"> phút</label><label class="small">hoặc lúc <input type="time" name="at" value="${esc(a.at || '')}"></label><button class="btn small-btn danger" data-adm="t-ann-del" data-i="${i}" aria-label="Xóa thông báo">✖</button></div></div>`).join('') || '<p class="small muted">Chưa có thông báo hẹn giờ.</p>'}</div>
      <div class="btn-row"><button class="btn" data-adm="t-ann-add">＋ Thêm</button><button class="btn primary" data-adm="t-ann-save">💾 Lưu</button></div>`,
    // 💎 Tỉ lệ rơi (DECISIONS "Quản trị: tỉ lệ rơi"): tỉ lệ ghi %, trọng số loại ngọc là số tương đối (kèm % mỗi loại)
    drops: (l) => {
      if (!l) return tLoading('drops');
      const pc = (x) => (Math.round(x * 10000) / 100).toString().replace('.', ',');
      const jw = l.filter((x) => x.kind === 'weight'), jsum = jw.reduce((a, x) => a + x.value, 0) || 1;
      const groups = [...new Set(l.map((x) => x.group))];
      const inp = (x) => x.kind === 'chance'
        ? `<input type="number" data-drop-id="${x.id}" data-kind="chance" min="0" max="100" step="0.01" value="${pc(x.value).replace(',', '.')}" style="width:5.5em"> %`
        : `<input type="number" data-drop-id="${x.id}" data-kind="weight" min="0" step="1" value="${x.value}" style="width:5.5em">`;
      return `<p class="small muted">Áp dụng ngay cho cả server, lưu qua khởi động lại. Số gốc lấy từ dữ liệu game (rules.json, upgrade.json); ô đã đổi có dấu ●. Tỉ lệ ghi theo %, trọng số loại ngọc là số tương đối (loại nào rơi theo tỉ lệ trọng số, % mỗi loại ghi bên cạnh).</p>
        ${groups.map((g) => `<h4>${esc(g)}</h4>${l.filter((x) => x.group === g).map((x) => `<div class="kv drop-row"><span>${x.changed ? '<b class="up">●</b> ' : ''}${esc(x.label)}<br><span class="small muted">mặc định ${x.kind === 'chance' ? pc(x.default) + '%' : fmt(x.default)}${x.kind === 'weight' ? ` · đang ≈ ${pc(x.value / jsum)}% mỗi lần rơi ngọc` : ''}</span></span><span>${inp(x)}</span></div>`).join('')}`).join('')}
        <div class="btn-row"><button class="btn primary" data-adm="t-drops-save">💾 Lưu</button><button class="btn" data-adm="t-drops-reset">↺ Về mặc định</button></div>`;
    },
    // 🎱 Lô tô (DECISIONS "Lô tô"): tốc độ hô, thời gian bán, số tờ, phần nhà cái, giá tờ; áp cho mọi bàn (bàn đang mở theo luôn)
    loto: (s) => {
      if (!s) return tLoading('loto');
      const row = (k, label, val, def, inp) => `<div class="kv"><span>${s[k].changed ? '<b class="up">●</b> ' : ''}${label}<br><span class="small muted">mặc định ${def}</span></span><span>${inp}</span></div>`;
      const num = (id, v, step, min, max) => `<input type="number" id="adm-lt-${id}" value="${v}" step="${step}" min="${min}" max="${max}" style="width:6em">`;
      const list = (a) => (a || []).join(', ');
      return `<p class="small muted">Áp dụng ngay cho mọi bàn Lô tô (bàn đang mở hô theo tốc độ mới từ số kế tiếp; giá tờ áp cho bàn mở sau). Mở / đóng Lô tô ở thẻ 🎴 Sòng bài.</p>
        ${row('call_ms', 'Giây mỗi số hô', '', s.call_ms.default / 1000 + ' giây', num('call', s.call_ms.value / 1000, 0.1, 0.3, 20) + ' giây')}
        ${row('sell_ms', 'Thời gian bán tờ', '', s.sell_ms.default / 1000 + ' giây', num('sell', s.sell_ms.value / 1000, 1, 5, 120) + ' giây')}
        ${row('max_tickets', 'Số tờ tối đa mỗi người', '', s.max_tickets.default, num('max', s.max_tickets.value, 1, 1, 6))}
        ${row('house_cut', 'Phần nhà cái (vào hệ thống)', '', Math.round(s.house_cut.default * 100) + '%', num('cut', Math.round(s.house_cut.value * 1000) / 10, 0.5, 0, 50) + ' %')}
        ${row('prices', 'Giá tờ bàn cược vàng', '', list(s.prices.default), `<input type="text" id="adm-lt-prices" value="${esc(list(s.prices.value))}" style="width:12em">`)}
        ${row('fun_prices', 'Giá tờ bàn chơi vui (xu)', '', list(s.fun_prices.default), `<input type="text" id="adm-lt-fun" value="${esc(list(s.fun_prices.value))}" style="width:12em">`)}
        <div class="btn-row"><button class="btn primary" data-adm="t-loto-save">💾 Lưu</button><button class="btn" data-adm="t-loto-reset">↺ Về mặc định</button></div>`;
    },
    sim: () => {
      const mode = (id) => `<select id="${id}"><option value="typical">Điển hình</option><option value="strong">Chăm</option><option value="max">Tối đa</option></select>`;
      const kmax = TR().maxKLimit || 100;
      return `<p class="small muted">Chạy nền trên server, xong thì kết quả hiện thành thông báo (vài giây tới vài phút). Mỗi lần chỉ một mô phỏng.</p>
      <h4>Ma trận đồ sát (16 cặp lớp)</h4>
      <div class="kv"><span>Bên A</span><span>CS <input type="number" id="adm-sm-ka" min="0" max="${kmax}" value="10" style="width:4.5em"> ${mode('adm-sm-ma')}</span></div>
      <div class="kv"><span>Bên B</span><span>CS <input type="number" id="adm-sm-kb" min="0" max="${kmax}" value="10" style="width:4.5em"> ${mode('adm-sm-mb')}</span></div>
      <div class="kv"><span>Số trận mỗi chiều</span><span><input type="number" id="adm-sm-n" min="1" max="30" value="8" style="width:4.5em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-sim-matrix">▶ Chạy ma trận</button></div>
      <h4>Hành trình (một lớp từ cấp 1)</h4>
      <div class="kv"><span>Lớp</span><span><select id="adm-sj-cls">${Object.keys(CLASSES).map((c) => `<option value="${c}">${esc(clsName(c))}</option>`).join('')}</select></span></div>
      <div class="kv"><span>Tới CS</span><span><input type="number" id="adm-sj-rb" min="0" max="10" value="2" style="width:4.5em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-sim-journey">▶ Chạy hành trình</button></div>`;
    },
    tetpv: () => `<p class="small muted">Chỉ máy này của anh thấy: bật mọi hiệu ứng Tết (bản đồ, lên cấp, màn hình, nhạc) để xem trước, không đổi gì cho người khác và không bật chế độ Tết của server. Tải lại trang để thấy đủ.</p>
      <div class="btn-row"><span class="grow">Xem trước: <b>${tetPreview() ? 'Đang bật' : 'Đang tắt'}</b></span><button class="btn" data-adm="t-tetpv">${tetPreview() ? 'Tắt' : 'Bật'}</button></div>`,
  };
  function admTCard(k) {
    const d = admT[k];
    const btn = T_OPS[k] ? `<button class="btn small-btn" data-adm="t-load" data-k="${k}">${d == null ? 'Xem' : '↻'}</button>` : '';
    return `<div class="card adm-tool" id="adm-t-${k}"><div class="row"><h3 class="grow">${T_TITLE[k]}</h3>${btn}</div>${T_BODY[k](d)}</div>`;
  }
  function viewAdmTools() {
    if (!isAdminRole()) return '';
    return ['maint', 'health', 'bots', 'econ', 'events', 'stats', 'ipg', 'ann', 'drops', 'loto', 'sim', ...(RULES.tet ? ['tetpv'] : [])].map(admTCard).join('');
  }
  // 🔍 Tìm nhanh: lọc thẻ theo tiêu đề (bỏ dấu), mục lục bấm để cuộn tới
  let admQ = '';
  const admFold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  function admCards() { const v = $('#adm-search'); return v ? [...v.parentElement.parentElement.querySelectorAll(':scope > .card')].filter((c) => c.id !== 'adm-find') : []; }
  function admFilter() {
    const q = admFold(admQ.trim()), cards = admCards();
    cards.forEach((c) => { const h = c.querySelector('h3'); c.hidden = !!q && !(h && admFold(h.textContent).includes(q)); });
    const toc = $('#adm-toc');
    if (toc) toc.innerHTML = cards.filter((c) => !c.hidden).map((c, i) => { const h = c.querySelector('h3'); return h ? `<button class="btn small-btn" data-adm="t-goto" data-i="${cards.indexOf(c)}">${esc(h.textContent.trim())}</button>` : ''; }).join('');
  }
  function viewAdmFind() {
    setTimeout(admFilter, 0);
    return `<div class="card" id="adm-find"><input type="search" id="adm-search" value="${esc(admQ)}" placeholder="Tìm mục quản trị (vd. bảo trì, bot, Tết)" autocomplete="off" aria-label="Tìm mục quản trị">
      <details class="adm-toc-box"><summary class="small">Mục lục</summary><div class="btn-row" id="adm-toc"></div></details></div>`;
  }
  // 🔁 / 📝 ở thẻ tra cứu: ghi chú quản trị, lịch sử đồ và vàng (trả lại)
  function viewAdmUserTools(u) {
    if (!isAdminRole()) return '';
    if (!admT.notes || admT.notes.uid !== u.id) { if (admT.notesFor !== u.id) { admT.notesFor = u.id; setTimeout(() => admNotes(u.id), 0); } }
    const n = admT.notes && admT.notes.uid === u.id ? admT.notes.list : null;
    const h = admT.hist && admT.hist.uid === u.id ? admT.hist : null;
    const gearRows = h ? h.gear.map((g) => `<tr><td>${vnDate(g.at)}</td><td>${esc(g.name || g.base)}${g.rarity && g.rarity !== 'normal' ? ` <span class="muted">${esc(g.rarity)}</span>` : ''}</td><td>${g.action === 'in' ? '<span style="color:var(--good)">vào</span>' : '<span style="color:var(--bad)">ra</span>'}</td><td class="small">${esc(g.reason || '')}${g.ref ? ` <span class="muted">${esc(g.ref)}</span>` : ''}</td><td>${g.action === 'out' ? `<button class="btn small-btn" data-adm="t-restore-gear" data-uid="${u.id}" data-base="${esc(g.base)}" data-name="${esc(g.name || g.base)}">↩ Trả lại</button>` : ''}</td></tr>`).join('') : '';
    const goldRows = h ? h.gold.map((l) => `<tr><td>${vnDate(l.at)}</td><td class="small">${esc(l.reason)}${l.ref ? ` <span class="muted">${esc(l.ref)}</span>` : ''}</td><td class="n" style="color:var(${l.delta < 0 ? '--bad' : '--good'})">${l.delta > 0 ? '+' : ''}${fmt(l.delta)}</td><td class="n">${fmt(l.balance)}</td><td>${l.delta < 0 ? `<button class="btn small-btn" data-adm="t-restore-gold" data-uid="${u.id}" data-amount="${-l.delta}">↩ Trả lại</button>` : ''}</td></tr>`).join('') : '';
    return `<div class="card" id="adm-notes"><h3>📝 Ghi chú quản trị</h3><p class="small muted">Chỉ quản trị thấy. Mỗi ghi chú lưu kèm người viết, giờ viết.</p>
        ${n == null ? '<p class="small muted">Đang tải…</p>' : n.length ? n.map((x) => `<div class="small"><span class="muted">${vnDate(x.at)} · ${esc(x.by || '')}:</span> ${esc(x.text || '')}</div>`).join('') : '<p class="small muted">Chưa có ghi chú.</p>'}
        <form id="adm-note" class="chat-form" data-uid="${u.id}"><input type="text" id="adm-note-text" maxlength="300" placeholder="vd. đã cảnh cáo vì chửi bậy" autocomplete="off"><button class="btn" type="submit">Ghi</button></form></div>
      <div class="card" id="adm-hist"><div class="row"><h3 class="grow">🔁 Lịch sử đồ, vàng (khôi phục)</h3><button class="btn small-btn" data-adm="t-hist" data-uid="${u.id}">${h ? '↻' : 'Xem'}</button></div>
        <p class="small muted">60 dòng mới nhất. Lịch sử đồ chỉ lưu loại đồ và độ hiếm, không lưu cấp ép, dòng cộng thêm, Excellent: khi trả lại anh nhập cấp ép; cần đủ dòng thì dùng "Tặng trang bị" ở Chỉnh nhân vật.</p>
        ${h ? `<h4>Đồ hiếm</h4>${gearRows ? `<div class="adm-scroll"><table class="adm-table"><tr><th>Lúc</th><th>Món</th><th>Vào / ra</th><th>Lý do</th><th></th></tr>${gearRows}</table></div>` : '<p class="small muted">Chưa có.</p>'}
        <h4>Vàng</h4>${goldRows ? `<div class="adm-scroll"><table class="adm-table"><tr><th>Lúc</th><th>Lý do</th><th>Thay đổi</th><th>Số dư</th><th></th></tr>${goldRows}</table></div>` : '<p class="small muted">Chưa có.</p>'}` : ''}</div>`;
  }
  async function admNotes(uid) {
    try { admT.notes = { uid, list: (await Net.admin('notes', { uid })).notes }; } catch (e) { return; }
    const el = $('#adm-notes');
    if (el && adm.user && adm.user.id === uid) { const kept = keepInputs(el), box = el.parentElement; el.outerHTML = viewAdmUserTools(adm.user); restoreInputs(box, kept); }
  }
  async function onAdmTool(t) {
    const d = t.dataset, op = d.adm;
    if (op === 't-load') return admTLoad(d.k);
    if (op === 't-goto') { const c = admCards()[+d.i]; if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (op === 't-tetpv') {
      try { if (tetPreview()) localStorage.removeItem('hl_tet_preview'); else localStorage.setItem('hl_tet_preview', '1'); } catch (e) { toast('Trình duyệt không cho lưu.', true); return; }
      if (window.TetFx) window.TetFx.set(window.TetFx.info);
      toast(tetPreview() ? 'Đã bật xem trước Tết trên máy này. Tải lại trang để thấy đủ.' : 'Đã tắt xem trước Tết.');
      return admTPaint('tetpv');
    }
    const annRead = () => [...document.querySelectorAll('#adm-ann-list .adm-ann-row')].map((r) => {
      const v = (n) => (r.querySelector(`[name="${n}"]`) || {}).value || '';
      const a = { text: v('text').trim(), every_min: +v('every_min') || null, at: v('at') || null };
      if (r.dataset.id) a.id = r.dataset.id;
      return a;
    });
    if (op === 't-ann-add') { admT.ann = [...annRead(), { text: '', every_min: 60, at: null }]; return admTPaint('ann'); }
    if (op === 't-ann-del') { const l = annRead(); l.splice(+d.i, 1); admT.ann = l; return admTPaint('ann'); }
    try {
      if (op === 't-loto-save' || op === 't-loto-reset') {
        let payload;
        if (op === 't-loto-reset') { if (!confirm('Đưa cài đặt Lô tô về mặc định?')) return; payload = { reset: true }; }
        else {
          const v = (id) => Number(String(($(`#adm-lt-${id}`) || {}).value || '').replace(',', '.'));
          const list = (id) => String(($(`#adm-lt-${id}`) || {}).value || '').split(/[^0-9]+/).filter(Boolean).map(Number);
          payload = { call_ms: Math.round(v('call') * 1000), sell_ms: Math.round(v('sell') * 1000), max_tickets: Math.round(v('max')), house_cut: Math.round(v('cut') * 10) / 1000, prices: list('prices'), fun_prices: list('fun') };
        }
        const r = await Net.admin('loto_set', payload);
        admT.loto = r.settings; toast(r.msg); return admTPaint('loto');
      }
      if (op === 't-drops-save' || op === 't-drops-reset') {
        let payload;
        if (op === 't-drops-reset') { if (!confirm('Đưa mọi tỉ lệ rơi về mặc định?')) return; payload = { reset: true }; }
        else {
          const rates = {};
          for (const el of document.querySelectorAll('#adm-t-drops [data-drop-id]')) {
            const v = Number(String(el.value).replace(',', '.'));
            if (!Number.isFinite(v) || v < 0 || (el.dataset.kind === 'chance' && v > 100)) { toast('Số không hợp lệ: tỉ lệ 0–100%, trọng số ≥ 0.', true); el.focus(); return; }
            rates[el.dataset.dropId] = el.dataset.kind === 'chance' ? Math.round(v * 100) / 10000 : v;
          }
          payload = { rates };
        }
        const r = await Net.admin('drop_rates_set', payload);
        admT.drops = r.rates; toast(r.msg); return admTPaint('drops');
      }
      if (op === 't-ann-save') { const r = await Net.admin('announce_schedule', { list: annRead() }); admT.ann = r.announcements; toast(r.msg); return admTPaint('ann'); }
      if (op === 't-maint') {
        const p = { action: d.action };
        if (d.action === 'schedule') {
          p.minutes = Math.max(0, Math.trunc(+(($('#adm-mt-min') || {}).value || 0)));
          p.msg = ($('#adm-mt-msg') || {}).value || '';
          if (!confirm(p.minutes === 0 ? 'Bật bảo trì NGAY? Người không phải quản trị bị ngắt kết nối.' : `Hẹn bảo trì sau ${p.minutes} phút? Cả server được báo.`)) return;
        } else p.gift = Math.max(0, Math.trunc(+(($('#adm-mt-gift') || {}).value || 0)));
        const r = await Net.admin('maintenance', p);
        admT.maint = r.maintenance; toast(r.msg); return admTPaint('maint');
      }
      if (op === 't-sim-matrix') {
        const v = (id) => ($(`#${id}`) || {}).value;
        const r = await Net.admin('sim_matrix', { ka: +v('adm-sm-ka') || 0, ma: v('adm-sm-ma'), kb: +v('adm-sm-kb') || 0, mb: v('adm-sm-mb'), n: +v('adm-sm-n') || 8 });
        return toast(r.msg);
      }
      if (op === 't-sim-journey') {
        const r = await Net.admin('sim_journey', { cls: ($('#adm-sj-cls') || {}).value, rebirths: +(($('#adm-sj-rb') || {}).value || 0) });
        return toast(r.msg);
      }
      if (op === 't-hist') { admT.hist = { uid: +d.uid, ...(await Net.admin('history', { uid: +d.uid })).history }; return render(); }
      if (op === 't-restore-gear') {
        const s = prompt(`Trả lại ${d.name}. Cấp ép (+0 tới +15):`, '0');
        if (s == null) return;
        const up = Math.min(15, Math.max(0, Math.trunc(+s || 0)));
        const r = await Net.admin('give_gear', { uid: +d.uid, base: d.base, up, opt: 0, exc: [] });
        return toast(r.msg || 'Đã trả lại.');
      }
      if (op === 't-restore-gold') {
        if (!confirm(`Trả lại ${fmt(+d.amount)} vàng cho nhân vật này?`)) return;
        const r = await Net.admin('add_gold', { uid: +d.uid, amount: +d.amount });
        toast(r.msg || 'Đã trả lại.');
        if (adm.user) adm.user = (await Net.admin('lookup', { name: adm.user.username })).user;
        return render();
      }
    } catch (e) { toast(e.msg, true); }
  }
  // thẻ "Đang online" (tự cập nhật: `admOnline` chỉ thay thẻ này, không vẽ lại cả trang)
  function viewAdmOnline() {
    return `<div class="card" id="adm-online"><div class="row"><h3 class="grow">Đang online${adm.online ? `: ${adm.online.count}` : ''}</h3><span class="small muted" title="Tự cập nhật mỗi ${ADM_ONLINE_MS / 1000} giây khi đang mở tab Quản trị">● trực tiếp</span><button class="btn small-btn" data-adm="online-reload" title="Tải lại ngay" aria-label="Tải lại danh sách đang online">↻</button></div>
        ${adm.online ? (adm.online.players.length ? `<div class="list">${adm.online.players.map((o) => `<div class="item"><button class="grow adm-who" data-act="profile" data-uid="${o.id}" aria-label="Xem hồ sơ ${esc(o.name)}"><div class="name">${esc(o.name)} <span class="small muted">›</span></div><div class="small muted">${CLASSES[o.cls] ? CLASSES[o.cls].name : ''} · CS ${o.rebirths || 0} · cấp ${o.level} · ${esc((WORLD.maps[o.map] || {}).name || o.map)}${o.account ? ` · @${esc(o.account)}` : ''}</div></button>${isAdminRole() ? `<button class="btn small-btn" data-adm="goto_player" data-uid="${o.id}" title="Tới chỗ người này" aria-label="Tới chỗ ${esc(o.name)}">📍</button>` : ''}${isAdminRole() ? `<button class="btn small-btn" data-adm="to_village" data-uid="${o.id}" title="Đưa về Làng (gỡ kẹt)" aria-label="Đưa về Làng: ${esc(o.name)}">🏠</button>` : ''}<button class="btn small-btn" data-adm="online-lookup" data-name="${esc(o.name)}">Tra</button></div>`).join('')}</div>` : '<p class="small muted">Không có ai.</p>') : ''}
      </div>`;
  }

  // hệ số như server (HacLong.Adaptive.factors): người cần t lượt → máu × min(T / t, trần máu), công × min(√máu, trần công)
  const adaptK = (t, st) => {
    if (!(st.target > 0) || t >= st.target) return [1, 1];
    const f = Math.min(st.target / t, st.hp_cap);
    return [f, Math.min(Math.sqrt(f), st.atk_cap)];
  };
  // Thẻ "⚡ Quái thích ứng" (anh yêu cầu 2026-11-27: chia nhóm, ghi rõ ô nào làm quái yếu đi / mạnh lên, áp theo thứ tự nào).
  // Không đổi luật: cùng ô nhập (id), cùng lệnh lưu (adaptive_set, free_stat_slope, lord_rematch_mult).
  function viewAdmAdapt() {
    if (!isAdminRole()) return '';
    const st = adaptSt;
    if (!st) { setTimeout(admAdapt, 0); return '<div class="card" id="adm-adapt"><h3>⚡ Độ mạnh của quái</h3><p class="small muted">Đang tải…</p></div>'; }
    const k2 = (x) => x.toFixed(2).replace('.', ',');
    const prev = [1, 2, 3, 4, 6].map((t) => { const [f, a] = adaptK(t, st); return `<tr><td class=n>${t}</td><td class=n>×${k2(f)}</td><td class=n>×${k2(a)}</td><td class=n>×${k2(f)}</td></tr>`; }).join('');
    const inp = (id, key, step) => `<input type="number" id="adm-ad-${id}" min="${st.limits[key]}" step="${step}" value="${st[key]}" style="width:5.5em">`;
    const save = `<div class="btn-row"><button class="btn primary" data-adm="adaptive_set">💾 Lưu</button></div>`;
    const lv100 = st.free_slope != null ? Math.max(1, Math.round(st.free_from + st.free_slope * (100 - st.free_from))) : null;
    return `<div class="card adm-adapt" id="adm-adapt"><h3>⚡ Độ mạnh của quái</h3>
      <p class="small muted">Độ mạnh của quái do nhiều lớp chồng lên nhau, áp theo thứ tự từng bước dưới đây. Mỗi ô ghi rõ: 🔽 làm quái yếu đi hay 🔼 làm quái mạnh lên. Đổi xong áp ngay cho trận mới.</p>

      <h4>🐺 1. Quái thường (đánh quái luyện cấp)</h4>
      ${st.free_slope != null ? `<div class="adm-step"><div class="adm-step-h">Bước 1 · 🔽🔼 Quái vùng tự do (cấp ${st.free_from + 1}–100)</div>
        <p class="small muted">Ở vùng tự do, quái luôn ngang cấp người đánh. Hệ số này quyết định quái cấp cao mạnh lên nhanh hay chậm: máu / công / thủ của quái cấp L tính như quái cấp ${st.free_from} + hệ số × (L − ${st.free_from}); kinh nghiệm, vàng vẫn theo cấp L. 1 = mạnh đúng theo cấp · nhỏ hơn 1 = dễ hơn (0 = dừng ở mức cấp ${st.free_from}) · lớn hơn 1 = khó hơn. Áp cho mọi người chơi.</p>
        <div class="kv"><span>Hệ số</span><span><input type="number" id="adm-free-slope" step="0.05" value="${st.free_slope}" style="width:5.5em"></span></div>
        <p class="small">Đang dùng ×${k2(st.free_slope)} · quái cấp 100 như cấp ${lv100} <span class="muted">(mặc định ×${k2(st.free_slope_default)})</span></p>
        <div class="btn-row"><button class="btn primary" data-adm="free_stat_slope">💾 Lưu hệ số</button></div></div>` : ''}
      <div class="adm-step"><div class="adm-step-h">Bước 2 · 🔼 Quái theo số lần chuyển sinh (chỉ xem)</div>
        <p class="small muted">Người đã chuyển sinh k lần gặp "bản CS k" của quái: máu, công, thủ, kinh nghiệm, rơi đồ tăng theo k (bảng thang vùng, rules.json cs_scale). Không chỉnh ở đây.</p></div>
      <div class="adm-step"><div class="adm-step-h">Bước 3 · 🔼 Quái thích ứng: chống "quá dễ"</div>
        <p class="small muted">Chỉ làm quái mạnh lên, không bao giờ làm yếu đi. Lúc vào trận, server ước tính người đánh cần t lượt để hạ quái (công, đồ, cánh, kỹ năng mạnh nhất, thông thạo, chí mạng). t ≥ mục tiêu: quái giữ nguyên. t nhỏ hơn: máu × mục tiêu / t (tối đa trần máu), công × √(hệ số máu) (tối đa trần công), kinh nghiệm và vàng tăng cùng máu. Chỉ người đã chuyển sinh; không áp cho trùm, chúa tể, quái vàng, đột kích, trùm đêm, tháp, sự kiện, Động Bí Ẩn. Mục tiêu 0 = tắt.</p>
        <div class="kv"><span>Mục tiêu số lượt</span><span>${inp('target', 'target', 0.5)}</span></div>
        <div class="kv"><span>Trần máu (×)</span><span>${inp('hp', 'hp_cap', 0.1)}</span></div>
        <div class="kv"><span>Trần công (×)</span><span>${inp('atk', 'atk_cap', 0.05)}</span></div>
        <p class="small">${st.target > 0 ? `Đang bật: mục tiêu <b>${st.target}</b> lượt · trần máu ×${k2(st.hp_cap)} · trần công ×${k2(st.atk_cap)}` : '<b style="color:var(--bad)">Đang tắt</b>'} <span class="muted">(mặc định ${st.defaults.target} / ×${k2(st.defaults.hp_cap)} / ×${k2(st.defaults.atk_cap)})</span></p>
        <div class="bm-rw-wrap"><table class="bm-rw"><tr><th>Lượt cần</th><th>Máu quái</th><th>Công quái</th><th>EXP, vàng</th></tr>${prev}</table></div>
        <div class="btn-row"><button class="btn primary" data-adm="adaptive_set">💾 Lưu</button><button class="btn" data-adm="adaptive_set" data-off="1" title="Tắt bước 3 (trùm vùng, chúa tể giữ nguyên)">⏻ Tắt bước 3</button></div></div>
      <p class="small adm-note">💡 Bước 1 và bước 3 bổ sung cho nhau: bước 1 làm quái bớt khó, bước 3 làm quái bớt dễ. Với người mạnh, hạ hệ số bước 1 gần như không làm họ dễ hơn vì bước 3 kéo quái mạnh lại; bước 1 tác động chủ yếu lên người yếu hoặc chưa chuyển sinh.</p>

      <h4>👹 2. Trùm 6 vùng chính</h4>
      <div class="adm-step"><div class="adm-step-h">🔼 Trùm Thức Tỉnh</div>
        <p class="small muted">Khi người đánh đã chuyển sinh hoặc cao hơn trùm từ ${RULES.awakenZone ? RULES.awakenZone.level_gap : 10} cấp, trùm "thức tỉnh": máu tăng để trận kéo dài ít nhất mục tiêu lượt, công, thủ, phần thưởng tăng theo. Số lớn hơn = trùm trâu hơn. 0 = tắt.</p>
        <div class="kv"><span>Mục tiêu lượt trùm vùng</span><span>${inp('boss', 'boss_target', 1)}</span></div>
        <p class="small">Đang dùng: ${st.boss_target > 0 ? `<b>${st.boss_target}</b> lượt` : 'tắt'} <span class="muted">(mặc định ${st.defaults.boss_target})</span></p>
        ${save}</div>

      <h4>👑 3. Chúa tể (để chuyển sinh)</h4>
      <div class="adm-step"><div class="adm-step-h">Bước 1 · 🔼 Chúa tể Thức Tỉnh — áp mọi lần đánh</div>
        <p class="small muted">Như trùm vùng: chúa tể mạnh lên theo sức người đánh để trận kéo dài ít nhất mục tiêu lượt. Đổi số này làm cả lần hạ đầu lẫn các lần sau khó / dễ hơn. 0 = tắt.</p>
        <div class="kv"><span>Mục tiêu lượt chúa tể</span><span>${inp('lord', 'lord_target', 1)}</span></div>
        <p class="small">Đang dùng: ${st.lord_target > 0 ? `<b>${st.lord_target}</b> lượt` : 'tắt'} <span class="muted">(mặc định ${st.defaults.lord_target})</span></p>
        ${save}</div>
      ${st.lord_rematch != null ? `<div class="adm-step"><div class="adm-step-h">Bước 2 · 🔽 Chúa tể đánh lại — chỉ các lần sau</div>
        <p class="small muted">Từ chuyển sinh ${st.max_rebirths}, mỗi lần chuyển sinh phải hạ lại chúa tể vùng cuối. Chúa tể đã từng hạ thì máu, công (sau bước 1) × hệ số; lần hạ đầu giữ nguyên. 1 = như lần đầu, nhỏ hơn 1 = dễ hơn.</p>
        <div class="kv"><span>Hệ số</span><span><input type="number" id="adm-lord-rematch" step="0.05" min="0.05" value="${st.lord_rematch}" style="width:5.5em"></span></div>
        <p class="small">Đang dùng ×${k2(st.lord_rematch)} <span class="muted">(mặc định ×${k2(st.lord_rematch_default)})</span></p>
        <div class="btn-row"><button class="btn primary" data-adm="lord_rematch_mult">💾 Lưu hệ số</button></div></div>` : ''}
      <p class="small adm-note">💡 Muốn chúa tể dễ hơn chỉ cho người đánh lại (lần đầu vẫn khó) thì hạ hệ số bước 2; muốn dễ hơn mọi lần thì hạ mục tiêu lượt bước 1.</p>

      <div class="btn-row"><button class="btn" data-adm="adaptive_set" data-reset="1" title="Bước 3 quái thường, trùm vùng, chúa tể bước 1 về số mặc định (hệ số vùng tự do, chúa tể đánh lại giữ nguyên)">↺ Mục tiêu lượt, trần về mặc định</button></div>
    </div>`;
  }

  // quà top 1, 2, 3: mỗi hạng một dòng, mỗi loại ngọc một ô số (0..rewardMax); toàn 0 là hạng đó không có quà
  function admBmRewards(st) {
    const R = RULES.bloodMoon, rw = st.rewards || R.topRewards, medal = ['🥇', '🥈', '🥉'];
    // tên ngọc đầy đủ (không cắt "Ngọc "): bộ tên mới / bản tiếng Anh đổi theo nguyên tên
    const head = R.jewels.map((id) => `<th>${esc((ITEMS[id] || {}).name || id)}</th>`).join('');
    const rows = rw.map((m, i) => `<tr><th>${medal[i] || ''} Hạng ${i + 1}</th>${R.jewels.map((id) => `<td><input type="number" min="0" max="${R.rewardMax}" step="1" id="adm-bm-rw-${i}-${id}" value="${(m || {})[id] || 0}" aria-label="Hạng ${i + 1}: ${esc((ITEMS[id] || {}).name || id)}"></td>`).join('')}</tr>`).join('');
    return `<h4 class="bm-rw-h">Quà top (ngọc gửi qua thư khi trăng lặn)</h4>
      <div class="bm-rw-wrap"><table class="bm-rw"><tr><th></th>${head}</tr>${rows}</table></div>
      <div class="btn-row"><button class="btn" data-adm="blood_moon_rewards">💾 Lưu quà top</button><button class="btn" data-adm="blood_moon_rewards" data-reset="1">↺ Về mặc định</button></div>`;
  }

  // Huyết Nguyệt (DECISIONS "Pháp Trường Huyết Nguyệt"): mở / đóng, lịch hằng ngày, gọi / rút bot, theo dõi trực tiếp
  // Tứ Cực (DECISIONS "Tứ Cực: quản trị"): mở / kết thúc Tiên nhân, chạy Tranh Bá ngay, đưa từng cực về thần thú
  // Kiểu đánh chung (DECISIONS "Kiểu đánh chung"): mỗi sự kiện chọn kiểu (Cổ Long / phòng sự kiện / tổ đội / một mình), chỉnh
  // thông số từng kiểu; tải một lần khi mở Quản trị
  let fightSt = null, fightLoading = false;
  const FIGHT_HELP = {
    world: 'chung máu cả server; mỗi người mới vào (trong số phút đầu) cộng máu, có trần; thưởng theo phần sát thương',
    room: 'ai cũng vào cùng đánh, chung máu; người vào sau cộng × máu gốc (trong số giây đầu, có trần); công / thủ quái theo mốc chuyển sinh cao nhất của người đã vào',
    party: 'chỉ người cùng tổ đội vào chung, chung máu; công / thủ theo chuyển sinh từng người; thưởng mỗi người × hệ số / số người',
    solo: 'con quái khóa cho người chạm trước, không ai vào chung',
  };
  function viewAdmFight() {
    if (!isAdminRole()) return '';
    if (!fightSt) {
      if (!fightLoading) { fightLoading = true; Net.admin('fight_styles').then((r) => { fightSt = r.fight_styles; render(); }, (e) => toast(e.msg, true)).finally(() => { fightLoading = false; }); }
      return '<div class="card" id="adm-fight"><h3>⚔ Kiểu đánh chung</h3><p class="small muted">Đang tải…</p></div>';
    }
    const F = fightSt;
    const evRows = F.events.map((e) => `<div class="kv"><span>${esc(e.name)}</span><span>${e.allowed.length > 1 ? `<select data-fight-ev="${e.id}" aria-label="${esc(e.name)}">${e.allowed.map((a) => `<option value="${a.id}" ${a.id === e.style ? 'selected' : ''}>${esc(a.name)}${a.id === e.default ? ' (mặc định)' : ''}</option>`).join('')}</select>` : `<b>${esc(e.allowed[0] ? e.allowed[0].name : e.style)}</b> <span class="small muted">(cố định)</span>`}</span></div>`).join('');
    const pRow = (x) => `<label class="small">${esc(x.label)} <input type="number" step="any" min="${x.min}" max="${x.max}" data-fight-param="${x.key}" value="${x.value}" style="width:7em"> <span class="muted">${x.value !== x.default ? `● mặc định ${x.default}` : 'mặc định'}</span></label>`;
    const pRows = F.params.filter((x) => !x.key.startsWith('tien.')).map(pRow).join('');
    const tRows = F.params.filter((x) => x.key.startsWith('tien.')).map(pRow).join('');
    return `<div class="card" id="adm-fight"><h3>⚔ Kiểu đánh chung</h3>
      <p class="small muted">Cách nhiều người đánh chung một con quái. ${Object.entries(FIGHT_HELP).map(([k, v]) => `<span><b>${esc(F.styles[k])}</b>: <span>${v}</span>.</span>`).join(' ')}</p>
      <h4 class="set-sec">Kiểu theo sự kiện</h4>${evRows}
      <h4 class="set-sec">Thông số từng kiểu</h4><div class="fight-params">${pRows}</div>
      <h4 class="set-sec">👑 Sức Tiên nhân (Tứ Cực)</h4><p class="small muted">Nhân thêm máu / công / thủ của lính Tiên nhân và Tiên Tôn sau khi đã mạnh theo chuyển sinh người đánh (1 = như công thức; 0,1–20).</p><div class="fight-params">${tRows}</div>
      <div class="btn-row"><button class="btn primary" data-adm="fight_styles_set">💾 Lưu</button><button class="btn" data-adm="fight_styles_set" data-reset="1">↺ Về mặc định</button></div>
      <p class="small muted">Có hiệu lực ngay với trận mở sau khi lưu; giữ qua khởi động lại (nhật ký quản trị).</p></div>`;
  }
  // Tứ Cực: kiểm tra / sửa mượn sức hình nhân (DECISIONS "Tứ Cực: quản trị kiểm tra mượn sức hình nhân")
  let effigySt = null, effigyLoading = false;
  function admEffigyHtml() {
    if (!effigySt && !effigyLoading) { effigyLoading = true; Net.admin('effigy_list').then((r) => { effigySt = r.effigy || []; render(); }, () => {}).finally(() => { effigyLoading = false; }); }
    const list = effigySt || [], stale = list.filter((x) => x.stale).length;
    const rows = list.map((x) => `<div class="item"><div class="grow"><div class="name">${esc(x.name)}${x.bot ? ' 🤖' : ''} <span class="small muted">· hình nhân ${esc(((poleState && poleState.seats.find((st) => st.dir === x.dir)) || {}).name || x.dir)}</span></div>
        <div class="small muted">Đang dùng: Cấp ${x.level} · CS ${x.rebirths} · thật: Cấp ${x.real_level} · CS ${x.real_rebirths} · ở ${esc((WORLD.maps[x.map] || {}).name || x.map)}${x.battle ? ' · ⚔ đang trận' : ''}${x.xp ? ` · kinh nghiệm chờ cộng ${fmt(x.xp)}` : ''}</div>
        ${x.stale ? `<div class="small" style="color:var(--bad)">⚠ ${esc(x.stale)}</div>` : ''}</div>
        <button class="btn small-btn ${x.stale ? 'primary' : ''}" data-adm="effigy_fix" data-uid="${x.uid}">↩ Trả sức</button></div>`).join('');
    return `<h4 class="set-sec">💪 Mượn sức hình nhân</h4>
      <p class="small muted">Người (cả bot) đang dùng chỉ số hình nhân lúc Tiên nhân. Bình thường tự trả khi hết Tiên nhân / rời bản đồ cực; ⚠ là ca còn giữ sức mượn bất thường. Trả sức: về nhân vật thật ngay (kể cả đang trận), kinh nghiệm chờ cộng vào nhân vật thật; database luôn là nhân vật thật.</p>
      ${effigySt == null ? '<p class="small muted">Đang tải…</p>' : list.length ? `<div class="list">${rows}</div>` : '<p class="small muted">Không ai đang mượn sức hình nhân.</p>'}
      <div class="btn-row"><button class="btn" data-adm="effigy_list">🔄 Kiểm tra lại</button><button class="btn" data-adm="effigy_fix" data-stale="1" ${stale ? '' : 'disabled'}>🩹 Sửa ca bất thường (${stale})</button><button class="btn danger" data-adm="effigy_fix" data-all="1" ${list.length ? '' : 'disabled'}>↩ Trả sức tất cả</button></div>`;
  }
  function viewAdmPoles() {
    if (!isAdminRole()) return '';
    loadPoles();
    const seats = (poleState && poleState.seats) || [];
    const iv = poleState && poleState.inv;
    const held = seats.filter((st) => st.holder).length;
    return `<div class="card" id="adm-poles"><h3>✦ Tứ Cực</h3>
      <p class="small muted">Tiên nhân chỉ đánh các cực đang có chủ (hiện ${held}/4). Tranh Bá cần ít nhất 2 cực có chủ. Đưa về thần thú: chủ cực mất ghế, vẫn nhận lộc truyền thừa như khi rời cực. Bỏ miễn: người vừa đoạt cực hết thời gian miễn khiêu chiến, ai cũng đánh được ngay.</p>
      <div class="btn-row"><button class="btn" data-adm="tien_start" ${iv && iv.active ? 'disabled' : ''}>🌫 Tiên nhân xâm chiếm</button><button class="btn" data-adm="tien_end" ${iv && iv.active ? '' : 'disabled'}>🛑 Kết thúc Tiên nhân</button><button class="btn" data-adm="tranh_ba_run" ${held >= 2 ? '' : 'disabled'}>🏆 Chạy Tranh Bá</button><button class="btn" data-adm="pole_bot_wave" title="Bot có cánh cấp 3, đã chuyển sinh lên đài khiêu chiến liền một chuỗi (như giờ tranh cực ${esc((((RULES.poles || {}).bot_waves || {}).times || []).join(', '))})">⚔ Giờ tranh cực (bot)</button></div>
      <div class="list">${seats.map((st) => `<div class="item"><div class="grow"><div class="name">${esc(st.name)}</div><div class="small muted">${st.holder ? `Chủ cực: ${esc(st.holder.name)}` : `Thần thú giữ: ${esc(st.beast.name)}`}</div></div><button class="btn small-btn" data-adm="pole_unshield" data-dir="${st.dir}" ${st.holder && st.holder.shield_s > 0 ? '' : 'disabled'} title="Bỏ thời gian miễn khiêu chiến sau khi đoạt cực: khiêu chiến được ngay">🛡 Bỏ miễn${st.holder && st.holder.shield_s > 0 ? ` (${Math.ceil(st.holder.shield_s / 60)} phút)` : ''}</button><button class="btn small-btn" data-adm="pole_reset" data-dir="${st.dir}" data-name="${esc(st.name)}" ${st.holder ? '' : 'disabled'}>Về thần thú</button></div>`).join('')}</div>
      ${admEffigyHtml()}</div>`;
  }
  function viewAdmBloodMoon() {
    const R = RULES.bloodMoon, st = bm || { open: false, top: [], players: 0, bots: 0, drops: 0 };
    const state = st.open ? `<b style="color:var(--bad)">Đang mở</b> · còn ${clock(st.until - Date.now())}` : st.warn > 0 ? `Sắp mọc (còn ${clock(st.warnUntil - Date.now())})` : 'Đang đóng';
    return `<div class="card" id="adm-bm"><h3>🩸 Huyết Nguyệt (Pháp Trường)</h3>
      <p class="small muted">Bản đồ Pháp Trường (cổng phía nam Làng) không có quái, ngày thường an toàn. Mở thì đồ sát tự do; gục không mất vàng, không tên đỏ; hạ người ${Math.round(R.dropPct * 100)}% cơ hội rơi ngọc; hết giờ top 3 nhận ngọc qua thư.</p>
      <div class="btn-row"><span class="grow">${state}<br><span class="small muted">Trên bản đồ: ${st.players} người (bot được gọi: ${st.bots}) · ngọc đã rơi: ${st.drops} · lịch: ${st.daily ? `${esc(st.daily)} mỗi ngày` : 'tắt'}</span></span></div>
      <div class="btn-row"><label class="small">Số phút <input type="number" id="adm-bm-min" min="1" max="${R.minutesMax}" value="${R.minutes}" style="width:4.5em"></label>
        <button class="btn danger" data-adm="blood_moon_open" ${st.open ? 'disabled' : ''}>🩸 Mở ngay</button><button class="btn" data-adm="blood_moon_close" ${st.open ? '' : 'disabled'}>🌕 Đóng sớm</button></div>
      <div class="btn-row"><button class="btn" data-adm="blood_moon_bots" ${st.open ? '' : 'disabled'} title="Mọi bot đang chạy vào Pháp Trường, tìm người gần nhất đồ sát">🤖 Gọi tất cả bot vào</button><button class="btn" data-adm="blood_moon_recall" ${st.bots ? '' : 'disabled'}>🏠 Rút bot về</button><button class="btn" data-adm="blood_moon_altar" ${st.open && !st.altar ? '' : 'disabled'} title="Bàn thờ Huyết Ngọc sáng ngay (ngoài lịch ${Math.round(RULES.bloodMoon.altar.every_s / 60)} phút)">🔥 Thắp Bàn thờ</button></div>
      <div class="btn-row"><label class="small">Tự mở hằng ngày lúc <input type="time" id="adm-bm-at" value="${esc(st.daily || '20:00')}"></label><button class="btn" data-adm="blood_moon_daily">💾 Lưu lịch</button><button class="btn" data-adm="blood_moon_daily" data-off="1" ${st.daily ? '' : 'disabled'}>Tắt lịch</button></div>
      ${admBmRewards(st)}
      ${st.top.length ? `<ol class="board">${st.top.map((t, i) => `<li><span class="num rank">${i + 1}</span><span class="grow">${esc(t.name)}${t.bot ? ' 🤖' : ''}</span><span class="num">${bmPt(t.points)} điểm · ${t.kills} mạng</span></li>`).join('')}</ol>` : ''}
    </div>`;
  }

  // Quên mật khẩu (DECISIONS "Quên mật khẩu"): yêu cầu người chơi gửi từ màn đăng nhập; mật khẩu tạm vừa đặt
  function viewPwRequests() {
    const temp = adm.temp ? `<div class="item" style="border-color:var(--gold)"><div class="grow"><div class="name">Mật khẩu mới của @${esc(adm.temp.username)}</div>
        <div class="num" style="font-size:1.3rem;color:var(--gold);user-select:all">${esc(adm.temp.temp)}</div>
        <div class="small muted">Báo cho người chơi qua kênh liên lạc của họ; đăng nhập xong nhắc họ đổi mật khẩu. Mọi thiết bị của họ đã bị đăng xuất.</div></div></div>` : '';
    const list = !adm.pw ? '' : adm.pw.length ? `<div class="list">${adm.pw.map((r) => `<div class="item"><div class="grow">
        <div class="name">@${esc(r.username)}</div><div class="small">Liên lạc: ${esc(r.contact)}</div><div class="small muted">${new Date(r.at).toLocaleString('vi-VN')}</div>
        <div class="btn-row"><button class="btn small-btn primary" data-adm="reset_password" data-uid="${r.uid}">Đặt lại mật khẩu</button><button class="btn small-btn" data-adm="pw_dismiss" data-id="${r.id}">Bỏ qua</button></div></div></div>`).join('')}</div>`
      : '<p class="small muted">Không có yêu cầu nào.</p>';
    return `<div class="card"><div class="row"><h3 class="grow">🔑 Quên mật khẩu</h3><button class="btn small-btn" data-adm="pw_requests">${adm.pw ? 'Tải lại' : 'Xem'}</button></div>
      <p class="small muted">Người chơi gửi yêu cầu ở màn đăng nhập. Kiểm tra đúng chủ tài khoản (qua liên lạc họ để lại) rồi mới đặt lại.</p>${temp}${list}</div>`;
  }
  // loại đồ tặng được bằng "Đồ riêng" (như `Engine.gear_slots/0`: mọi trang bị trừ cánh, có nhẫn / dây chuyền)
  const GEAR_KINDS = ['weapon', 'armor', 'shield', 'helm', 'pants', 'gloves', 'boots', 'ring', 'pendant'];
  // vũ khí và dây chuyền cộng tấn công (ép, dòng cộng thêm), đồ khác cộng phòng thủ — như `Engine.derived/1`
  const atkSlot = (it) => it.slot === 'weapon' || it.slot === 'pendant';
  const STAT_KEYS = [['str', 'Sức mạnh'], ['agi', 'Nhanh nhẹn'], ['vit', 'Thể lực'], ['ene', 'Năng lượng']];
  const vnDate = (t) => new Date(t).toLocaleString('vi-VN');

  // Chỉnh nhân vật (chỉ admin): mỗi dòng là một form `adm-char` với `data-op` (HacLong.Admin).
  // Dựng nhân vật tối đa (docs/ADMIN_GUIDE.md §6) cho người vừa tra cứu: chạy lần lượt các lệnh quản trị
  // (mỗi lệnh ghi Nhật ký quản trị như bấm tay), bộ đồ lấy ở RULES.adminMaxBuild; tiến trình hiện ngay trong thẻ
  function viewMaxBuild(u) {
    const M = RULES.adminMaxBuild, c = u.character;
    if (!M || !c) return '';
    const set = M.sets[c.cls] || {}, st = adm.maxb && adm.maxb.uid === u.id ? adm.maxb : null;
    const busy = st && st.running;
    const chk = (k, label, on = true) => `<label class="small"><input type="checkbox" name="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
    return `<div class="card"><h3>⚡ Dựng nhân vật tối đa</h3>
      <p class="small muted">Cho <b>${esc(c.name)}</b> (${esc((CLASSES[c.cls] || {}).name || c.cls)}): đặt cấp và số lần chuyển sinh, điểm tiềm năng tự tính đúng như người chơi thật ở cấp / chuyển sinh đó ((cấp − 1) × điểm mỗi cấp + điểm chuyển sinh) rồi tự cộng hết (đủ chỉ số yêu cầu của đồ trước, còn lại theo tỉ lệ của lớp); kỷ lục tháp ${M.tower_floor}, thông thạo kỹ năng ${M.mastery}, đồ tốt nhất của lớp +${M.up} ${M.opt} dòng May mắn, 2 nhẫn, dây chuyền (chọn được nhẫn / dây chuyền kháng hệ), cánh cấp 3, thần thú, đầy Long Khí / Phong Khí (đồ cần cấp 45–48: chọn cấp thấp hơn thì đồ vào túi, chưa mặc). Mặc luôn thì đồ cũ về túi, túi đầy thì gửi Hộp thư (giữ +N, dòng). Mỗi bước ghi Nhật ký quản trị; người đó online hay không đều được.</p>
      <form id="adm-maxb" class="stack">
        <div class="btn-row"><label class="small">Cấp <select name="level">${Array.from({ length: RULES.maxLevel || M.level }, (_, i) => i + 1).reverse().map((l) => `<option value="${l}" ${l === M.level ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="small">Chuyển sinh <input type="number" name="rebirths" min="0" max="999" step="1" value="${M.rebirths}" style="width:5.5em" title="0–999; quá ${RULES.maxRebirths || 10} lần mỗi lần +${RULES.endlessPoints || 10} điểm"></label>
          <label class="small">Bộ giáp <select name="armor"><option value="exc">Excellent</option><option value="anc">Đồ Thần</option></select></label>
          ${set.left ? `<label class="small">Tay trái <select name="left"><option value="weapon">Vũ khí thứ hai</option><option value="shield">Khiên</option></select></label>` : ''}</div>
        <div class="btn-row">${jewelSel('ring1', 'Nhẫn 1', 'ring', M.ring)}${jewelSel('ring2', 'Nhẫn 2', 'ring', M.ring)}${jewelSel('pendant', 'Dây chuyền', 'pendant', M.pendant)}</div>
        <div class="btn-row">${chk('equip', 'Mặc luôn đồ')}${chk('gold', `Vàng ${fmt(M.gold)}`)}${chk('items', 'Ngọc, bình, vé, nguyên liệu, đồ thả diều')}${(M.pets || []).length ? chk('pet', `Thần thú cấp tối đa (${(M.pets || []).map((id) => esc((PETS.find((x) => x.id === id) || {}).name || id)).join(', ')}; dắt con cuối)`) : ''}${M.qi ? chk('qi', `Đầy Long Khí ${RULES.dragon.long_khi_max}, Phong Khí ${((RULES.sky || {}).bird || {}).phong_khi_max}`) : ''}</div>
        <div class="btn-row"><button class="btn primary" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Đang dựng…' : '⚡ Dựng tối đa'}</button></div>
      </form>
      ${st ? `<div class="small adm-maxb-log">${st.lines.map((l) => `<div style="color:var(${l.warn ? '--gold' : l.ok ? '--good' : '--bad'})">${l.warn ? '⚠' : l.ok ? '✓' : '✗'} ${esc(l.text)}</div>`).join('')}${st.done ? `<div><b>${st.fail ? `Xong, ${st.fail} bước lỗi (xem dòng ✗).` : st.warn ? `Xong, ${st.warn} món chưa mặc được (xem dòng ⚠).` : 'Xong, không có lỗi.'}</b></div>` : ''}</div>` : ''}
    </div>`;
  }

  // chọn nhẫn / dây chuyền cho Dựng tối đa: mọi món cùng loại, ghi hệ kháng (RULES.monsterSkills.resist) nếu có
  function jewelSel(name, label, slot, def) {
    const rs = (RULES.monsterSkills || {}).resist || { items: {} }, E = RULES.elements || { names: {}, icons: {} };
    const opts = Object.entries(ITEMS).filter(([, it]) => it.slot === slot && !it.legacy).sort((a, b) => (b[1].level || 0) - (a[1].level || 0));
    return `<label class="small">${label} <select name="${name}">${opts.map(([k, it]) => { const el = rs.items[k]; return `<option value="${k}" ${k === def ? 'selected' : ''}>${esc(it.name)}${el ? ` · kháng ${(E.icons || {})[el] || ''}${esc((E.names || {})[el] || el)}` : ''}</option>`; }).join('')}</select></label>`;
  }

  async function maxBuild(u, f) {
    const M = RULES.adminMaxBuild, c = u.character, cls = c.cls, set = M.sets[cls] || {};
    // vũ khí 2 tay (cung Tiên Nữ…) không cầm khiên / tay trái: bỏ qua ô đó
    const twoHand = (ITEMS[set.weapon] || {}).hands === 2;
    const rb = Math.floor(Number(f.get('rebirths')));
    if (!(rb >= 0 && rb <= 999)) { toast('Số lần chuyển sinh phải từ 0 tới 999.', true); return; }
    const opt = { level: +f.get('level') || M.level, rebirths: rb, anc: f.get('armor') === 'anc', shield: !twoHand && (!set.left || f.get('left') === 'shield'), left: !twoHand && !!set.left && f.get('left') !== 'shield', equip: !!f.get('equip'), gold: !!f.get('gold'), items: !!f.get('items'), pet: !!f.get('pet'), qi: !!f.get('qi'), rings: [f.get('ring1') || M.ring, f.get('ring2') || M.ring], pendant: f.get('pendant') || M.pendant };
    if (!confirm(`Dựng tối đa cho ${c.name} (${(CLASSES[cls] || {}).name || cls})? Chỉ số và điểm tiềm năng đặt lại rồi chia lại; đồ mới ${opt.equip ? 'mặc luôn (đồ cũ về túi)' : 'vào túi'}.`)) return;
    const st = adm.maxb = { uid: u.id, running: true, lines: [], fail: 0, warn: 0 };
    const paint = () => { const el = document.getElementById('adm-maxb'); if (el) render(); };
    const A = async (op, p = {}, label) => {
      try {
        const r = await Net.admin(op, { uid: u.id, ...p }), warn = /chưa mặc/.test(r.msg || '');
        if (warn) st.warn++;
        st.lines.push({ ok: true, warn, text: `${label || op}: ${r.msg || 'xong'}` }); paint(); return r;
      }
      catch (e) { st.fail++; st.lines.push({ ok: false, text: `${label || op}: ${e.msg}` }); paint(); return null; }
    };
    paint();
    await A('set_rebirths', { n: opt.rebirths }, 'Chuyển sinh');
    await A('set_level', { level: opt.level }, 'Cấp');
    await A('set_tower', { floor: M.tower_floor }, 'Kỷ lục tháp');
    await A('set_mastery', { lv: M.mastery }, 'Thông thạo kỹ năng');
    const rs = await A('reset_stats', {}, 'Đặt lại chỉ số');
    const pts = rs ? Number((rs.msg.match(/(\d+) điểm/) || [])[1] || 0) : 0;
    // đồ sẽ tặng: chỉ số yêu cầu cao nhất, chia đủ phần đó trước rồi mới chia theo tỉ lệ của lớp
    const gear = [set.weapon, opt.shield && M.shield, opt.left && set.left, ...(set.armor || []), ...opt.rings, opt.pendant].filter(Boolean);
    const base = (CLASSES[cls] || {}).base || {}, need = {};
    for (const id of gear) for (const [k, v] of Object.entries((ITEMS[id] || {}).req || {})) need[k] = Math.max(need[k] || 0, v - (base[k] || 0));
    if (pts > 0) {
      const add = {};
      let left = pts;
      for (const [k, v] of Object.entries(need)) { const n = Math.min(Math.max(0, v), left); if (n) { add[k] = n; left -= n; } }
      const share = M.share[cls], rest = left;
      for (const [k, r] of share) { const n = Math.floor(rest * r); add[k] = (add[k] || 0) + n; left -= n; }
      add[share[0][0]] += left;
      await A('add_stats', add, 'Cộng chỉ số');
      await A('add_points', { n: -pts }, 'Trừ điểm đã chia');
    }
    if (opt.gold) await A('add_gold', { amount: M.gold }, 'Vàng');
    const g = (base, extra, label) => A('give_gear', { base, opt: M.opt, luck: true, up: M.up, equip: opt.equip, ...extra }, label);
    await g(set.weapon, { skill: true, exc: M.exc_weapon }, 'Vũ khí');
    if (opt.shield) await g(M.shield, { exc: M.exc_armor }, 'Khiên');
    if (opt.left) await g(set.left, { skill: true, exc: M.exc_weapon, hand: 'left' }, 'Vũ khí tay trái');
    for (const id of set.armor || []) await g(id, opt.anc ? { anc: true } : { exc: M.exc_armor }, 'Giáp');
    for (const r of opt.rings) await g(r, { exc: M.exc_armor }, 'Nhẫn');
    await g(opt.pendant, { exc: M.exc_weapon }, 'Dây chuyền');
    await g(`wing_${cls}_3`, { wopt: M.wing_opt }, 'Cánh');
    if (opt.items) for (const [id, count] of M.items) await A('give_item', { id, count }, 'Vật phẩm');
    // thần thú: tặng hết ở cấp tối đa, dắt con cuối (mạnh nhất)
    const pets = M.pets || [];
    if (opt.pet) for (const [i, id] of pets.entries()) await A('give_pet', { id, level: 'max', lead: i === pets.length - 1 }, 'Thần thú');
    if (opt.qi) await A('set_qi', { long: 'max', phong: 'max' }, 'Long Khí, Phong Khí');
    await A('heal', {}, 'Hồi đầy');
    st.running = false; st.done = true;
    try { adm.user = (await Net.admin('lookup', { name: u.username })).user; } catch (e) { /* giữ thông tin cũ */ }
    render();
    toast(st.fail ? `Dựng xong ${c.name}, ${st.fail} bước lỗi.` : `Đã dựng tối đa ${c.name}.`, !!st.fail);
  }

  function viewCharEdit(u) {
    const all = Object.entries(ITEMS);
    const gearBases = all.filter(([, it]) => (GEAR_KINDS.includes(it.slot) || it.slot === 'wing') && !it.legacy);
    // trang bị luôn là món riêng (tặng ở mục Trang bị); mục Đồ thường chỉ còn đồ xếp chồng
    const stackItems = all.filter(([, it]) => !GEAR_KINDS.includes(it.slot) && it.slot !== 'wing');
    const up = `<label class="small">+ <input type="number" name="up" min="0" max="${UPGRADE.max}" value="0"></label>`;
    const line = (op, label, inner, btn = 'Làm') => `<form class="adm-char gift-form" data-op="${op}" data-uid="${u.id}"><div class="btn-row"><span class="small grow">${label}</span>${inner}<button class="btn small-btn" type="submit">${btn}</button></div></form>`;
    const num = (name, value, attrs = '') => `<input type="number" name="${name}" value="${value}" ${attrs}>`;
    const show0 = gearShow(gearBases[0] && gearBases[0][0]);
    return `<div class="card"><h3>Chỉnh nhân vật</h3>
      <p class="small muted">Sửa ngay (người chơi đang online thấy liền), ghi vào nhật ký quản trị và nhật ký vàng/đồ với lý do ADMIN.</p>
      ${line('give_xp', 'Kinh nghiệm', num('xp', 1000, 'min="1"'), 'Cộng')}
      ${line('set_level', 'Đặt cấp', num('level', u.character.level, `min="1" max="${RULES.maxLevel || 100}"`), 'Đặt')}
      ${line('add_gold', 'Vàng (âm để trừ)', num('amount', 1000), 'Cộng')}
      ${line('set_tower', 'Kỷ lục tháp (mở kỹ năng tháp)', num('floor', 100, 'min="0" max="1000"'), 'Đặt')}
      ${line('set_rebirths', 'Số lần chuyển sinh (mở vùng đất chuyển sinh; quá 10 là chuyển sinh vô hạn)', num('n', 0, 'min="0" max="999"'), 'Đặt')}
      ${line('set_mastery', 'Cấp thông thạo mọi kỹ năng đang có', num('lv', 10, `min="1" max="${(RULES.skillMastery || {}).max || 10}"`), 'Đặt')}
      ${line('set_qi', 'Long Khí (Biển Long Vương) / Phong Khí (Đồi Sáo Diều)', `<label class="small">🐉 ${num('long', RULES.dragon.long_khi_max, `min="0" max="${RULES.dragon.long_khi_max}"`)}</label><label class="small">🐦 ${num('phong', ((RULES.sky || {}).bird || {}).phong_khi_max, `min="0" max="${((RULES.sky || {}).bird || {}).phong_khi_max}"`)}</label>`, 'Đặt')}
      ${line('add_points', 'Điểm tiềm năng (âm để trừ)', num('n', 10), 'Cộng')}
      ${line('add_stats', 'Chỉ số (âm để trừ)', STAT_KEYS.map(([k, l]) => `<label class="small" title="${l}">${k} ${num(k, 0)}</label>`).join(''), 'Cộng')}
      ${line('give_item', 'Đồ thường (bình, ngọc, nguyên liệu, vé…)', `${selSearch('adm-item')}<select name="id" data-sel="adm-item">${stackItems.map(([k, it]) => `<option value="${k}">${esc(it.name)}${it.drop ? ' (rơi trùm)' : it.price ? '' : ' (không bán)'}</option>`).join('')}</select>${num('count', 1, 'min="1" max="9999" aria-label="Số lượng"')}`, 'Tặng')}
      ${line('give_gear', 'Trang bị (vũ khí, giáp, khiên, trang sức, cánh)', `${selSearch('adm-gear')}<select name="base" data-sel="adm-gear">${gearBases.map(([k, it]) => `<option value="${k}">${esc(it.name)}</option>`).join('')}</select><select name="opt" aria-label="Dòng cộng thêm">${[0, 1, 2, 3, 4].map((o) => `<option value="${o}">${o} dòng</option>`).join('')}</select>${up}
        <div class="adm-lines small">${[['luck', 'May mắn'], ['skill', 'Kỹ năng (vũ khí)'], ['anc', 'Đồ Thần (bộ giáp)']].map(([k, l]) => `<label${k === 'luck' ? '' : ` data-gear-show="${k}"${show0[k] ? '' : ' hidden'}`}><input type="checkbox" name="${k}"> ${l}</label>`).join(' ')}
          ${woptSelect(gearBases[0] && gearBases[0][0])}</div>
        ${[['weapon', 'Excellent vũ khí / dây chuyền'], ['armor', 'Excellent giáp / khiên / nhẫn']].map(([t, l]) => `<div class="adm-lines small" data-gear-show="${t}"${show0[t] ? '' : ' hidden'}><span class="muted">${l}:</span> ${Object.entries((RULES.excOptions || {})[t] || {}).map(([id, v]) => `<label><input type="checkbox" name="exc" value="${id}"> ${(EXC_TEXT[id] || (() => id))(v)}</label>`).join(' ')}</div>`).join('')}`, 'Tặng')}
      ${line('give_pet', 'Thú cưng (cả Long Vương), đặt cấp thú, dắt theo luôn', `<select name="id">${[...PETS].sort((a, b) => (b.rare ? 1 : 0) - (a.rare ? 1 : 0) || a.price - b.price).map((pt) => `<option value="${pt.id}">${pt.rare ? '🐉 ' : ''}${esc(pt.name)}</option>`).join('')}</select><label class="small">Cấp ${num('level', RULES.petMaxLevel, `min="1" max="${Math.max(RULES.petMaxLevel, ...PETS.map((x) => x.max_level || 0))}"`)}</label>`, 'Tặng')}
      <div class="btn-row"><button class="btn small-btn" data-adm="heal" data-uid="${u.id}">Hồi đầy máu</button><button class="btn small-btn" data-adm="goto_player" data-uid="${u.id}" title="Nhân vật của mình dịch chuyển tới bản đồ và ô của người này">📍 Đến chỗ</button><button class="btn small-btn" data-adm="training_vs" data-uid="${u.id}" title="Võ Đường: đánh thử với bản sao nhân vật này (vào Võ Sư ở Làng, chọn &quot;Nhân vật đã chọn&quot;)">🥋 Làm đối thủ Võ Đường</button><button class="btn small-btn" data-adm="to_village" data-uid="${u.id}" title="Gỡ kẹt: kết thúc trận như bỏ chạy (không mất gì), rời tháp / sự kiện, về Đá Dịch Chuyển ở Làng">🏠 Về Làng</button><button class="btn small-btn" data-adm="reset_stats" data-uid="${u.id}" title="Chỉ số về gốc của lớp; điểm tiềm năng = (cấp − 1) × điểm mỗi cấp + chuyển sinh × 25, chưa cộng">Đặt lại chỉ số</button><button class="btn small-btn" data-adm="grant_respec" data-uid="${u.id}" title="Cho một lượt đặt lại điểm miễn phí: người chơi tự bấm ở tab Nhân vật, chỉ số về gốc, giữ nguyên tổng điểm">↺ Cho lượt đặt lại điểm</button><button class="btn small-btn danger" data-adm="clear_bag" data-uid="${u.id}" title="Hủy mọi trang bị trong túi (cả món khóa); đồ đang mặc và đồ cất Tủ Đồ giữ nguyên">Hủy trang bị trong túi</button>
        <button class="btn small-btn" data-adm="gold_log" data-uid="${u.id}">Nhật ký vàng</button>
        <button class="btn small-btn" data-adm="admin_log" data-uid="${u.id}">Nhật ký quản trị</button></div>
      ${adm.glog && adm.glog.uid === u.id ? viewGoldLog(adm.glog.log) : ''}
      ${adm.alog && adm.alog.uid === u.id ? viewAdminLog(adm.alog.log) : ''}
    </div>`;
  }

  function viewGoldLog(log) {
    if (!log.length) return '<p class="small muted">Chưa có nhật ký vàng.</p>';
    return `<table class="adm-table"><tr><th>Lúc</th><th>Lý do</th><th>Đổi</th><th>Còn</th></tr>${log.map((l) => `<tr><td>${vnDate(l.at)}</td><td>${esc(l.reason)}${l.ref ? ` <span class="muted">${esc(l.ref)}</span>` : ''}</td><td style="color:var(${l.delta < 0 ? '--bad' : '--good'})">${l.delta > 0 ? '+' : ''}${fmt(l.delta)}</td><td>${fmt(l.balance)}</td></tr>`).join('')}</table>`;
  }

  function viewAdminLog(log) {
    if (!log.length) return '<p class="small muted">Chưa có thao tác nào.</p>';
    return `<table class="adm-table"><tr><th>Lúc</th><th>Ai</th><th>Lệnh</th><th>Kết quả</th></tr>${log.map((l) => `<tr><td>${vnDate(l.at)}</td><td>${esc(l.admin)}</td><td>${esc(l.op)}${l.target_id ? ` <span class="muted">#${l.target_id}</span>` : ''}<div class="small muted">${esc(JSON.stringify(l.params))}</div></td><td>${esc(l.result || '')}</td></tr>`).join('')}</table>`;
  }

  function viewAudit() {
    const a = adm.audit;
    const body = !a ? '' : `${a.problems.length === 0 ? '<p class="small" style="color:var(--good)">Không có lỗi: vàng khớp nhật ký, không có đồ hiếm trùng.</p>'
      : `<p class="small" style="color:var(--bad)">${a.problems.length} lỗi:</p><ul class="small">${a.problems.map((p) => `<li>[${esc(p.kind)}] ${esc(p.text)}</li>`).join('')}</ul>`}
      <h4>Vàng ${a.stats.days} ngày qua theo lý do</h4>
      ${a.stats.by_reason.length ? `<table class="adm-table"><tr><th>Lý do</th><th>Vào</th><th>Ra</th><th>Lần</th></tr>${a.stats.by_reason.map((r) => `<tr><td>${esc(r.reason)}</td><td>+${fmt(r.in)}</td><td>${fmt(r.out)}</td><td>${r.n}</td></tr>`).join('')}</table>` : '<p class="small muted">Không có.</p>'}
      <h4>Nhận nhiều vàng nhất</h4>
      ${a.stats.top.length ? `<ol class="small">${a.stats.top.map((t) => `<li>${esc(t.name || '(đã xóa) #' + t.user_id)}: +${fmt(t.gold)}</li>`).join('')}</ol>` : '<p class="small muted">Không có.</p>'}`;
    return `<div class="card"><div class="row"><h3 class="grow">Kiểm tra vàng</h3>
      <button class="btn small-btn" data-adm="audit" data-days="1">1 ngày</button><button class="btn small-btn" data-adm="audit" data-days="7">7 ngày</button></div>
      <p class="small muted">Đối soát vàng của mọi nhân vật với nhật ký, tìm đồ hiếm trùng mã (dấu hiệu nhân đồ). Như lệnh <code>mix hac_long.audit</code>.</p>${body}</div>`;
  }

  function onCharOp(form) {
    const f = new FormData(form), op = form.dataset.op, payload = { uid: +form.dataset.uid };
    const n = (k) => Math.trunc(+f.get(k) || 0);
    if (op === 'give_xp') payload.xp = n('xp');
    if (op === 'set_level') payload.level = n('level');
    if (op === 'add_gold') payload.amount = n('amount');
    if (op === 'set_tower') payload.floor = n('floor');
    if (op === 'set_rebirths') payload.n = n('n');
    if (op === 'set_mastery') payload.lv = n('lv');
    if (op === 'set_qi') Object.assign(payload, { long: n('long'), phong: n('phong') });
    if (op === 'add_points') payload.n = n('n');
    if (op === 'add_stats') STAT_KEYS.forEach(([k]) => { if (n(k)) payload[k] = n(k); });
    if (op === 'give_item') Object.assign(payload, { id: f.get('id'), count: n('count') || 1, up: n('up') });
    if (op === 'give_pet') Object.assign(payload, { id: f.get('id'), level: n('level') || 1 });
    if (op === 'give_gear') {
      Object.assign(payload, { base: f.get('base'), opt: n('opt'), up: n('up'), exc: f.getAll('exc') });
      if (f.get('wopt')) payload.wopt = f.get('wopt');
      for (const k of ['luck', 'skill', 'anc']) if (f.get(k)) payload[k] = true;
    }
    Net.admin(op, payload).then((r) => { toast(r.msg || 'Đã xong.'); if (r.user) adm.user = r.user; adm.glog = null; render(); }).catch((err) => toast(err.msg, true));
  }

  // Quà qua hộp thư (Phase 2): giỏ nhiều món (đồ thường + trang bị riêng), lọc người nhận khi gửi mọi người,
  // xem trước số người nhận rồi mới gửi, lịch sử các đợt gửi. Giỏ chỉ vẽ lại phần giỏ để ô nhập không mất chữ.
  const giftBasket = {}; // id form → { khóa món: số }
  function giftForm(id, uid) {
    // trang bị luôn là món riêng: chỉ gửi ở mục Trang bị (chọn dòng, +N); mục Đồ thường chỉ còn đồ xếp chồng
    const items = Object.entries(ITEMS).filter(([, it]) => (it.slot !== 'material' || it.price) && !GEAR_KINDS.includes(it.slot) && it.slot !== 'wing');
    const all = !uid;
    giftBasket[id] = giftBasket[id] || {};
    return `<form id="${id}" class="gift-form" ${uid ? `data-uid="${uid}"` : ''}>
      <input type="text" name="subject" maxlength="80" placeholder="Tiêu đề thư" required>
      <input type="text" name="body" maxlength="300" placeholder="Lời nhắn (không bắt buộc)">
      <div class="btn-row"><label class="small">Vàng <input type="number" name="gold" min="0" value="0"></label>
        <label class="small">EXP <input type="number" name="xp" min="0" value="0"></label></div>
      <div class="gift-add"><span class="small muted">Đồ thường (bình, ngọc, nguyên liệu, vé…)</span>
        <div class="btn-row">${selSearch(id + '-item')}<select name="item" data-sel="${id}-item">${items.map(([k, it]) => `<option value="${k}">${esc(it.name)}</option>`).join('')}</select>
          <label class="small">× <input type="number" name="n" min="1" max="100" value="1"></label>
          <button class="btn small-btn" type="button" data-act="gift-add" data-form="${id}" data-kind="item">+ Thêm</button></div></div>
      <div class="gift-add"><span class="small muted">Trang bị (vũ khí, giáp, khiên, trang sức, cánh)</span>
        ${selSearch(id + '-gear')}<select name="gbase" data-sel="${id}-gear">${Object.entries(ITEMS).filter(([, it]) => (GEAR_KINDS.includes(it.slot) || it.slot === 'wing') && !it.legacy).map(([k, it]) => `<option value="${k}">${esc(it.name)}</option>`).join('')}</select>
        <div class="btn-row"><select name="grar" aria-label="Dòng cộng thêm">${[0, 1, 2, 3, 4].map((o) => `<option value="${o}">${o} dòng</option>`).join('')}</select>
          <label class="small">+ <input type="number" name="gup" min="0" max="${UPGRADE.max}" value="0"></label>
          <label class="small">× <input type="number" name="gn" min="1" max="10" value="1"></label>
          <button class="btn small-btn" type="button" data-act="gift-add" data-form="${id}" data-kind="gear">+ Thêm</button></div>
        ${gearExtras(Object.keys(ITEMS).find((k) => (GEAR_KINDS.includes(ITEMS[k].slot) || ITEMS[k].slot === 'wing') && !ITEMS[k].legacy))}</div>
      <div id="${id}-basket" class="gift-basket">${giftBasketHtml(id)}</div>
      ${all ? `<fieldset class="gift-filter"><legend class="small">Người nhận (bỏ trống = mọi người, không tính bot)</legend>
        <div class="btn-row"><label class="small">Cấp từ <input type="number" name="min_level" min="1" max="${RULES.maxLevel}"></label>
          <label class="small">đến <input type="number" name="max_level" min="1" max="${RULES.maxLevel}"></label>
          <label class="small">Chuyển sinh ≥ <input type="number" name="min_rebirths" min="0"></label>
          <label class="small"><input type="checkbox" name="online"> Chỉ người đang online</label></div></fieldset>` : ''}
      <div class="btn-row"><button class="btn primary" type="submit">${icon('envelope')} ${all ? 'Xem trước và gửi' : 'Gửi quà'}</button>
        ${all ? `<button class="btn" type="button" data-act="gift-log">Lịch sử gửi</button>` : ''}</div>
      ${all ? `<div id="${id}-log">${adm.giftLog ? giftLogHtml(adm.giftLog) : ''}</div>` : ''}
    </form>`;
  }
  // tên món trong giỏ / thư: đồ thường, hoặc "gear:<mẫu>:<dòng>:<+N>"
  function giftKeyHtml(k, n) {
    let g = k.startsWith('gear:') && k.split(':');
    if (k.startsWith('gearx:')) { try { const x = JSON.parse(atob(k.slice(6).replace(/-/g, '+').replace(/_/g, '/'))); g = ['gear', x.base, x.opt || 0, x.up || 0]; } catch (e) { g = null; } }
    const it = g ? ITEMS[g[1]] : ITEMS[k];
    return `${it ? itemIcon(it, '', g ? +g[3] : 0) : ''}<span class="grow">${esc(mailItemName(k))}${n > 1 ? ` <span class="muted num">×${n}</span>` : ''}</span>`;
  }
  function giftBasketHtml(id) {
    const e = Object.entries(giftBasket[id] || {});
    if (!e.length) return '<p class="small muted">Chưa kèm món nào.</p>';
    return e.map(([k, n]) => `<div class="gift-row">${giftKeyHtml(k, n)}<button class="btn small-btn" type="button" data-act="gift-rm" data-form="${id}" data-key="${esc(k)}" aria-label="Bỏ món">✕</button></div>`).join('');
  }
  function giftLogHtml(log) {
    if (!log.length) return '<p class="small muted">Chưa gửi đợt nào.</p>';
    return `<table class="adm-table gift-log"><tr><th>Lúc</th><th>Người gửi</th><th>Thư</th><th>Kết quả</th></tr>${log.map((l) => {
      const p = l.params || {}, f = p.filter || {};
      const what = [p.gold ? `${fmt(p.gold)} vàng` : '', p.xp ? `${fmt(p.xp)} EXP` : ''].concat(Object.entries(p.items || {}).map(([k, n]) => `${mailItemName(k)}${n > 1 ? ` ×${n}` : ''}`)).filter(Boolean).join(', ');
      const who = p.all ? ['mọi người', f.min_level ? `cấp ≥ ${f.min_level}` : '', f.max_level ? `cấp ≤ ${f.max_level}` : '', f.min_rebirths ? `CS ≥ ${f.min_rebirths}` : '', f.online ? 'đang online' : ''].filter(Boolean).join(', ') : `#${l.target_id}`;
      return `<tr><td>${vnDate(l.at)}</td><td>${esc(l.admin)}</td><td><b>${esc(p.subject || '')}</b><br><span class="small">${esc(what || '—')}</span><br><span class="small muted">${esc(who)}</span></td><td class="small">${esc(/sent: (\d+)/.test(l.result || '') ? `Đã gửi ${l.result.match(/sent: (\d+)/)[1]} thư` : l.result || '')}</td></tr>`;
    }).join('')}</table>`;
  }
  function giftAdd(t) {
    const form = document.getElementById(t.dataset.form);
    if (!form) return;
    const f = new FormData(form), b = giftBasket[form.id] = giftBasket[form.id] || {};
    let key = t.dataset.kind === 'item' ? f.get('item') : `gear:${f.get('gbase')}:${+f.get('grar') || 0}:${Math.min(UPGRADE.max, +f.get('gup') || 0)}`;
    // có tick dòng (May mắn, Excellent…): khóa "gearx:<base64 JSON>" như server (Mailbox), kèm cả +N
    if (t.dataset.kind === 'gear') {
      const x = { base: f.get('gbase') };
      if (+f.get('grar')) x.opt = +f.get('grar');
      if (+f.get('gup')) x.up = Math.min(UPGRADE.max, +f.get('gup'));
      for (const k of ['luck', 'skill', 'anc']) if (f.get(k)) x[k] = true;
      const exc = f.getAll('exc');
      if (exc.length) x.exc = exc;
      if (f.get('wopt')) x.wopt = f.get('wopt');
      if (x.luck || x.skill || x.anc || x.exc || x.wopt) key = 'gearx:' + btoa(unescape(encodeURIComponent(JSON.stringify(x)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    const n = Math.max(1, Math.floor(+(t.dataset.kind === 'item' ? f.get('n') : f.get('gn')) || 1));
    if (!key || key === 'null') return;
    b[key] = Math.min(100, (b[key] || 0) + n);
    const el = document.getElementById(form.id + '-basket');
    if (el) el.innerHTML = giftBasketHtml(form.id);
  }
  function giftRm(t) {
    const b = giftBasket[t.dataset.form] || {};
    delete b[t.dataset.key];
    const el = document.getElementById(t.dataset.form + '-basket');
    if (el) el.innerHTML = giftBasketHtml(t.dataset.form);
  }
  async function onGift(form) {
    const f = new FormData(form);
    const payload = { subject: f.get('subject'), body: f.get('body'), gold: +f.get('gold') || 0, xp: +f.get('xp') || 0, items: Object.assign({}, giftBasket[form.id] || {}) };
    if (form.id === 'adm-gift') payload.uid = +form.dataset.uid;
    else {
      payload.all = true;
      const filter = {};
      for (const k of ['min_level', 'max_level', 'min_rebirths']) if (f.get(k) !== '' && f.get(k) != null) filter[k] = Math.floor(+f.get(k));
      if (f.get('online')) filter.online = true;
      payload.filter = filter;
      // xem trước: số người nhận và nội dung thư, xác nhận rồi mới gửi
      let count;
      try { count = (await Net.admin('gift_count', { filter })).count; } catch (e) { toast(e.msg, true); return; }
      const what = [payload.gold ? `${fmt(payload.gold)} vàng` : '', payload.xp ? `${fmt(payload.xp)} EXP` : ''].concat(Object.entries(payload.items).map(([k, n]) => `${mailItemName(k)}${n > 1 ? ` ×${n}` : ''}`)).filter(Boolean).join(', ') || '(không kèm quà)';
      if (!count) { toast('Không có ai khớp bộ lọc.', true); return; }
      if (!confirm(`Gửi thư "${payload.subject}" cho ${count} người?\n\nKèm: ${what}${payload.body ? `\nLời nhắn: ${payload.body}` : ''}`)) return;
    }
    try {
      const r = await Net.admin('gift', payload);
      toast(`Đã gửi ${r.sent} thư.`);
      form.reset();
      giftBasket[form.id] = {};
      const el = document.getElementById(form.id + '-basket');
      if (el) el.innerHTML = giftBasketHtml(form.id);
      if (payload.all && adm.giftLog) loadGiftLog();
    } catch (err) { toast(err.msg, true); }
  }
  async function loadGiftLog() {
    try {
      adm.giftLog = (await Net.admin('gift_log', {})).log;
      const el = document.getElementById('adm-gift-all-log');
      if (el) el.innerHTML = giftLogHtml(adm.giftLog);
    } catch (e) { toast(e.msg, true); }
  }

  async function onAdmin(t) {
    const d = t.dataset, op = d.adm;
    if (op.startsWith('t-')) return onAdmTool(t);
    if (op === 'reload') { adm.reports = null; render(); return loadReports(); }
    if (op === 'acc-page') { admAcc.page = +d.v; return admAccLoad(); }
    if (op === 'acc-del') { admAcc.del = admAcc.del === +d.uid ? null : +d.uid; render(); return; }
    // Đang online: tải lại ngay, không chờ lượt tự cập nhật
    if (op === 'online-reload') { await admOnline(true); toast('Đã tải lại.'); return; }
    if (op === 'online-lookup') {
      try { adm.user = (await Net.admin('lookup', { name: d.name })).user; render(); } catch (e) { toast(e.msg, true); }
      return;
    }
    if (op === 'reset_stats' && !confirm('Đặt lại chỉ số về gốc của lớp và trả điểm tiềm năng theo cấp / chuyển sinh?')) return;
    if (op === 'reset_password' && !confirm('Đặt lại mật khẩu tài khoản này? Mật khẩu cũ hết dùng được, mọi thiết bị của họ bị đăng xuất.')) return;
    if (op === 'to_village' && !confirm('Đưa nhân vật này về Làng? Đang đánh thì trận kết thúc như bỏ chạy (không mất gì).')) return;
    if (op === 'bots_to_village' && !confirm('Đưa mọi bot về Làng?')) return;
    if (op === 'tien_end' && !confirm('Kết thúc Tiên nhân xâm chiếm ngay? Cực nào chưa đẩy lùi bị chiếm đóng 24 giờ.')) return;
    if (op === 'pole_reset' && !confirm(`Đưa ${d.name || 'cực này'} về thần thú? Chủ cực hiện tại mất ghế.`)) return;
    if (op === 'blood_moon_close' && !confirm('Đóng Huyết Nguyệt ngay? Bảng xếp hạng chốt luôn, top 3 nhận quà.')) return;
    if (op === 'clear_bag' && !confirm('Hủy MỌI trang bị trong túi của nhân vật này (cả món đang khóa)? Đồ đang mặc và đồ trong Tủ Đồ giữ nguyên. Không hoàn tác được.')) return;
    if (op === 'effigy_fix' && d.all && !confirm('Trả sức hình nhân cho mọi người đang mượn (kể cả đang trận)?')) return;
    const payload = {};
    if (op === 'effigy_fix' && d.all) payload.all = true;
    if (op === 'effigy_fix' && d.stale) payload.stale = true;
    if (d.id) payload.id = +d.id;
    if (d.uid) payload.uid = +d.uid;
    if (d.action) payload.action = d.action;
    if (d.minutes) payload.minutes = +d.minutes;
    if (d.days) payload.days = +d.days;
    if (d.on) payload.on = d.on === '1';
    if (d.pack) payload.pack = d.pack;
    if (d.dir) payload.dir = d.dir;
    if (op === 'fight_styles_set') {
      if (d.reset) { if (!confirm('Đưa mọi kiểu đánh chung và thông số về mặc định?')) return; payload.reset = true; }
      else {
        payload.events = Object.fromEntries([...document.querySelectorAll('[data-fight-ev]')].map((s) => [s.dataset.fightEv, s.value]));
        payload.params = Object.fromEntries([...document.querySelectorAll('[data-fight-param]')].map((i) => [i.dataset.fightParam, i.value]));
      }
    }
    if (d.mode) payload.mode = d.mode;
    // Huyết Nguyệt: số phút / giờ hằng ngày lấy từ ô nhập của thẻ
    if (op === 'blood_moon_open') payload.minutes = +(($('#adm-bm-min') || {}).value || RULES.bloodMoon.minutes);
    if (op === 'blood_moon_rewards' && d.reset && !confirm('Đưa quà top 1, 2, 3 về mức mặc định?')) return;
    if (op === 'blood_moon_rewards' && d.reset) payload.reset = true;
    if (op === 'blood_moon_rewards' && !d.reset) {
      const R = RULES.bloodMoon;
      payload.rewards = (R.topRewards || []).map((_, i) => Object.fromEntries(R.jewels.map((id) => [id, Math.max(0, Math.floor(+(($(`#adm-bm-rw-${i}-${id}`) || {}).value || 0)))])));
    }
    if (op === 'tienlen_table') payload.id = ($('#adm-tl-table-id') || {}).value;
    if (op === 'tet_mode') { payload.mode = ($('#adm-tet-mode') || {}).value; payload.from = ($('#adm-tet-from') || {}).value; payload.to = ($('#adm-tet-to') || {}).value; payload.new_year = ($('#adm-tet-newyear') || {}).value; }
    if (op === 'baucua_mode') payload.mode = ($('#adm-bc-mode') || {}).value;
    if (op === 'loto_mode') payload.mode = ($('#adm-lt-mode') || {}).value;
    if (op === 'casino_mode') payload.mode = ($('#adm-casino-mode') || {}).value;
    // các mục Tết nằm ở hai thẻ (🧧 Tết: Làng, giao thừa; 🎴 Sòng bài: máy chơi nói câu Tết): gửi đủ cả hai
    if (op === 'tet_features') document.querySelectorAll('input[name="tetf"]').forEach((c) => { payload[c.value] = c.checked; });
    if (op === 'pet_skill_set') payload.mult = +(($('#adm-ps-mult') || {}).value || 0);
    if (op === 'training_cfg') payload.max_k = +(($('#adm-tr-maxk') || {}).value || 0);
    if (op === 'training_rr') Object.assign(payload, { k: +((($('#adm-tr-kp') || {}).value) || (($('#adm-tr-k') || {}).value) || 10), mode: ($('#adm-tr-mode') || {}).value || 'typical', n: +(($('#adm-tr-n') || {}).value || 6) });
    if (op === 'adaptive_set') {
      if (d.reset) { if (!confirm('Đưa quái thích ứng về mặc định?')) return; payload.reset = true; }
      else if (d.off) payload.target = 0;
      else Object.assign(payload, { target: ($('#adm-ad-target') || {}).value, hp_cap: ($('#adm-ad-hp') || {}).value, atk_cap: ($('#adm-ad-atk') || {}).value, boss_target: ($('#adm-ad-boss') || {}).value, lord_target: ($('#adm-ad-lord') || {}).value });
    }
    if (op === 'free_stat_slope') payload.slope = ($('#adm-free-slope') || {}).value;
    if (op === 'lord_rematch_mult') payload.mult = ($('#adm-lord-rematch') || {}).value;
    if (op === 'blood_moon_daily') payload.at = d.off ? '' : (($('#adm-bm-at') || {}).value || '');
    try {
      const r = await Net.admin(op, payload);
      if (op === 'audit') { adm.audit = r.audit; return render(); }
      if (op === 'online') { adm.online = r.online; return render(); }
      if (op === 'mob_move') { adm.flags = { ...adm.flags, mob_move: r.mob_move }; toast(r.msg); return render(); }
      if (op === 'bots_chat') { adm.flags = { ...adm.flags, bots_chat: r.bots_chat }; toast(r.msg); return render(); }
      if (op === 'bots_on') { adm.flags = { ...adm.flags, bots_on: r.bots_on, bots_running: r.bots_running }; toast(r.msg); return render(); }
      if (op === 'name_pack') { adm.flags = { ...adm.flags, name_pack: r.name_pack }; toast(r.msg); return render(); }
      if (op === 'secret' || op === 'secret_boss') { adm.flags = { ...adm.flags, secret: r.secret }; toast(r.msg); return render(); }
      if (op === 'gold_log') { adm.glog = { uid: payload.uid, log: r.log }; return render(); }
      if (op === 'admin_log') { adm.alog = { uid: payload.uid, log: r.log }; return render(); }
      if (op === 'pw_requests') { adm.pw = r.requests; return render(); }
      if (op === 'reset_password') { adm.temp = { username: r.username, temp: r.temp }; if (adm.pw) adm.pw = adm.pw.filter((x) => x.uid !== payload.uid); toast(`Đã đặt lại mật khẩu @${r.username}.`); return render(); }
      if (op === 'tienlen_table') { RULES.tlTable = r.tienlen_table; freshInputs = true; toast(r.msg); return render(); }
      if (op === 'tet_mode' || op === 'tet_features' || op === 'baucua_mode' || op === 'loto_mode' || op === 'casino_mode') { RULES.tet = r.tet; if (window.TetFx) window.TetFx.set(r.tet); freshInputs = true; toast(r.msg); return render(); }
      if (op === 'tet_fireworks' || op === 'tet_lion') { toast(r.msg); return; }
      if (op === 'pet_skill_set') { RULES.petSkill = { ...RULES.petSkill, mult: r.mult }; freshInputs = true; toast(r.msg); return render(); }
      if (op === 'training_cfg') { RULES.training = { ...TR(), maxK: r.max_k }; freshInputs = true; toast(r.msg); return render(); }
      if (r.adaptive) { adaptSt = r.adaptive; freshInputs = true; toast(r.msg || 'Đã xong.'); return render(); }
      if (r.blood_moon) { if (op === 'blood_moon_rewards' || op === 'blood_moon_daily') freshInputs = true; onBloodMoon(r.blood_moon); toast(r.msg || 'Đã xong.'); return render(); }
      if (r.effigy) {
        effigySt = r.effigy;
        const bad = r.effigy.filter((x) => x.stale).length;
        // Kiểm tra lại: luôn báo kết quả (danh sách không đổi thì trước đây trông như bấm không ăn)
        if (op === 'effigy_list') toast(r.effigy.length ? `Đã kiểm tra: ${r.effigy.length} người đang mượn sức hình nhân, ${bad} ca bất thường.` : 'Đã kiểm tra: không ai đang mượn sức hình nhân.');
        else toast(r.msg || 'Đã xong.');
        return render();
      }
      if (r.fight_styles) { fightSt = r.fight_styles; freshInputs = true; toast(r.msg || 'Đã lưu.'); return render(); }
      if (op === 'pw_dismiss') { adm.pw = (adm.pw || []).filter((x) => x.id !== payload.id); return render(); }
      if (op === 'tien_start' || op === 'tien_end' || op === 'tranh_ba_run' || op === 'pole_reset' || op === 'pole_unshield' || op === 'pole_bot_wave') loadPoles(true);
      toast(r.msg || 'Đã xong.');
      if (r.user) adm.user = r.user;
      if (op === 'resolve') adm.reports = adm.reports.filter((r) => r.id !== payload.id);
      if (adm.user && payload.uid === adm.user.id) adm.user = (await Net.admin('lookup', { name: adm.user.username })).user;
      render();
    } catch (e) { toast(e.msg, true); }
  }

  // Đồ sát: không cần đồng ý; server mở trận cho cả hai, client nhận nhân vật mới qua sự kiện "player".
  function slayRow(o) {
    const safe = RULES.slay.safe.includes(P.pos.map) || (onArena() && !(bm && bm.open));
    const why = safe ? (onArena() ? 'Chỉ khi Huyết Nguyệt mọc' : 'Vùng an toàn') : P.level < RULES.slay.minLevel ? `Cần cấp ${RULES.slay.minLevel}` : o.level < RULES.slay.minLevel ? `Dưới cấp ${RULES.slay.minLevel}` : '';
    return `<div class="btn-row"><button class="btn danger" data-act="slay" data-uid="${o.id}" ${why ? 'disabled' : ''}>🗡 Đồ sát</button>${why ? `<span class="small muted">${why}</span>` : ''}</div>`;
  }

  async function slay(uid) {
    try {
      await Net.slay(uid);
      profileUi = { open: false, info: null };
      dialog = null; npc = null; tab = 'map';
    } catch (e) { toast(e.msg, true); }
    render();
  }

  async function tradeOp(op, payload) {
    try {
      const r = await Net.trade(op, payload);
      trade = r.trade;
      if (op === 'request') toast('Đã gửi lời mời giao dịch.');
    } catch (e) { toast(e.msg, true); }
    if (dialog && dialog.type === 'trade') dialog = null;
    render();
  }
  // gửi lại toàn bộ món mình đưa ra sau khi sửa
  function tradeOffer(change) {
    const m = trade.mine;
    const offer = { items: Object.assign({}, m.items), gear: m.gear.map((g) => g.uid), gold: m.gold };
    change(offer);
    tradeOp('offer', { offer });
  }
  function tradeLines(o, mine) {
    const rm = (kind, id) => (mine && trade.status === 'open' ? `<button class="btn small-btn" data-act="trade-rm" data-kind="${kind}" data-id="${id}" aria-label="Bỏ ra">✕</button>` : '');
    const rows = Object.entries(o.items).map(([id, n]) => { const it = ITEMS[id]; return `<div class="item">${itemIcon(it)}<div class="grow"><div class="name">${esc(it.name)} <span class="muted num">×${n}</span></div></div>${rm('item', id)}</div>`; })
      .concat(o.gear.map((g) => `<div class="item">${itemIcon(ITEMS[g.base] || { icon: 'sword' }, g.kind, g.up)}<div class="grow"><div class="name"><span class="${KIND_CLS[g.kind] || ''}">${esc(g.name)}</span>${g.up ? ` <span class="up-lv">+${g.up}</span>` : ''}</div><div class="small muted">${KIND_NAME[g.kind] || ''}</div></div>${rm('gear', g.uid)}</div>`));
    if (o.gold) rows.push(`<div class="item">${icon('two-coins', 'lg')}<div class="grow"><div class="name num" style="color:var(--gold)">${fmt(o.gold)} vàng</div></div>${rm('gold', '')}</div>`);
    return rows.length ? `<div class="list">${rows.join('')}</div>` : '<p class="small muted">Chưa bỏ gì vào.</p>';
  }
  function viewTrade() {
    const t = trade, busy = t.status === 'executing';
    const ready = (on) => (on ? '<span class="tag good">✔ Đã xác nhận</span>' : '<span class="tag">Chưa xác nhận</span>');
    const used = new Set(t.mine.gear.map((g) => g.uid));
    const items = Object.keys(P.inv).filter((id) => P.inv[id] - (t.mine.items[id] || 0) > 0).concat(bagGear().filter((id) => !used.has(id) && !itemOf(id).locked));
    const add = t.status === 'open' ? `<form id="trade-add" class="gift-form">
        ${items.length ? `${selSearch('trade-item')}<select name="item" data-sel="trade-item">${items.map((id) => { const it = itemOf(id); return `<option value="${id}">${esc(it.name)}${isGear(id) ? gearTag(id) : ` · còn ${P.inv[id] - (t.mine.items[id] || 0)}`}</option>`; }).join('')}</select>
        <div class="btn-row"><label class="small">Số lượng <input type="number" name="count" min="1" value="1"></label><button class="btn" type="submit">Bỏ vào</button></div>` : ''}
        <div class="btn-row"><label class="small">Vàng <input type="number" name="gold" min="0" max="${P.gold}" value="${t.mine.gold || ''}" placeholder="0"></label><button class="btn" type="submit" name="set" value="gold">Đặt vàng</button></div>
      </form>` : '';
    return `<div class="row"><h2 class="display grow">🤝 Giao dịch với ${esc(t.partner_name)}</h2><button class="btn" data-act="trade-op" data-op="cancel" ${busy ? 'disabled' : ''}>Hủy</button></div>
      <div class="card"><div class="row"><h3 class="grow">Bạn đưa</h3>${ready(t.my_ready)}</div>${tradeLines(t.mine, true)}${add}</div>
      <div class="card"><div class="row"><h3 class="grow">${esc(t.partner_name)} đưa</h3>${ready(t.their_ready)}</div>${tradeLines(t.theirs, false)}</div>
      <p class="small muted">Đổi món của bên nào thì cả hai phải xác nhận lại. Cả hai cùng xác nhận thì đổi ngay.</p>
      <button class="btn primary block" data-act="trade-op" data-op="ready" ${t.my_ready || busy ? 'disabled' : ''}>${busy ? 'Đang đổi…' : t.my_ready ? `Đợi ${esc(t.partner_name)} xác nhận…` : '✔ Xác nhận đổi'}</button>`;
  }

  // Bảng nổi trên bản đồ: hỏi đấu trùm, chọn nơi dịch chuyển.
  function viewDialog() {
    if (!dialog) return '';
    if (dialog.type === 'invite') {
      return `<div class="map-dialog card">
        <h3>Mời vào tổ đội</h3><p class="small">${esc(dialog.name || 'Một người chơi')} mời bạn vào tổ đội. Đánh chung một con quái thì cùng thắng, chia thưởng.</p>
        <div class="btn-row"><button class="btn" data-act="party-decline">Từ chối</button><button class="btn primary" data-act="party-accept">Vào tổ đội</button></div>
      </div>`;
    }
    if (dialog.type === 'duel') {
      return `<div class="map-dialog card">
        <h3>⚔ Đấu trường trực tiếp</h3><p class="small">${esc(dialog.name || 'Một người chơi')} (cấp ${dialog.level || '?'}) mời bạn đấu: luân phiên lượt như đồ sát, vào trận đầy máu, xong trận trả lại máu cũ, không mất vàng, không tên đỏ, đổi điểm đấu trường.</p>
        <div class="btn-row"><button class="btn" data-act="duel-op" data-op="decline">Từ chối</button><button class="btn primary" data-act="duel-op" data-op="accept">⚔ Nhận đấu</button></div>
      </div>`;
    }
    if (dialog.type === 'trade') {
      return `<div class="map-dialog card">
        <h3>Lời mời giao dịch</h3><p class="small">${esc(dialog.name || 'Một người chơi')} muốn đổi đồ với bạn.</p>
        <div class="btn-row"><button class="btn" data-act="trade-op" data-op="decline">Từ chối</button><button class="btn primary" data-act="trade-op" data-op="accept">🤝 Xem</button></div>
      </div>`;
    }
    if (dialog.type === 'player') {
      const o = dialog.info;
      if (!o) return `<div class="map-dialog card"><p class="small muted">Đang xem…</p></div>`;
      const inParty = party && party.members.some((m) => m.id === o.id);
      const canInvite = !inParty && (!party || party.leader === Net.userId) && (!party || party.members.length < party.max);
      return `<div class="map-dialog card">
        <div class="row"><img class="sprite" ${window.Doll.src(o.look)} alt=""><div class="grow">
          ${honorTags(o)}<h3>${o.guild ? `<span class="guild-tag">[${esc(o.guild.tag)}]</span> ` : ''}${esc(o.name)}</h3>
          <p class="small muted">${CLASSES[o.cls] ? CLASSES[o.cls].name : ''} · ${o.rebirths ? `CS${o.rebirths} · ` : ''}Cấp ${o.level} · Đấu trường ${o.arena.rating} (${o.arena.wins}T/${o.arena.losses}B)</p></div></div>
        <p class="small">${[o.gear.weapon, o.gear.armor, o.gear.shield, o.gear.wing].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="btn-row">
          ${canInvite ? `<button class="btn" data-act="party-invite" data-uid="${o.id}">Mời tổ đội</button>` : ''}
          <button class="btn" data-act="trade-op" data-op="request" data-uid="${o.id}">🤝 Giao dịch</button>
          <button class="btn" data-act="friend-op" data-op="request" data-uid="${o.id}">👥 Kết bạn</button>
          <button class="btn primary" data-act="pvp_challenge" data-uid="${o.id}">${icon('crossed-swords')} Thách đấu</button>
          ${o.online !== false ? `<button class="btn" data-act="duel-op" data-op="invite" data-uid="${o.id}" title="Người kia nhận thì đấu trực tiếp, luân phiên lượt">⚔ Đấu trực tiếp</button>` : ''}
        </div>
        ${slayRow(o)}
        <div class="btn-row"><button class="btn small-btn" data-act="${o.blocked ? 'unblock' : 'chat-block'}" data-uid="${o.id}">${o.blocked ? 'Bỏ chặn chat' : 'Chặn chat'}</button><button class="btn small-btn" data-act="dialog-close">Đóng</button></div>
      </div>`;
    }
    if (dialog.type === 'boss') {
      const b = dialog.boss, weak = P.level < b.level - 1;
      return `<div class="map-dialog card">
        <div class="row">${sprite(b.id, '', b.name)}<div class="grow"><h3>Đấu ${esc(b.name)}?</h3><p class="small muted">Trùm cấp ${b.level}.${weak ? ` <span style="color:var(--bad)">Bạn mới cấp ${P.level}, nên luyện thêm.</span>` : ''}</p></div></div>
        <div class="btn-row"><button class="btn" data-act="dialog-close">Thôi</button><button class="btn primary" data-act="boss-yes">${icon('crowned-skull')} Đấu</button></div>
      </div>`;
    }
    return '';
  }

  // ---------- Câu cá ----------
  function nearWater() {
    const m = WORLD.maps[P.pos.map];
    if (!m) return false;
    const water = WORLD.water || ['~'];
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => water.includes((m.tiles[P.pos.y + dy] || '')[P.pos.x + dx]));
  }

  function viewFishing() {
    if (fishing) {
      const bite = fishing.phase === 'bite', big = bite && fishing.big;
      return `<div id="fish-ui" class="fish-ui ${bite ? 'bite' : ''} ${big ? 'big' : ''}">
        <span class="bobber ${bite ? 'sink' : ''}" aria-hidden="true"></span>
        <b>${big ? '🐉 Có gì đó rất lớn cắn câu! Giật ngay!' : bite ? 'Cá cắn câu! Giật ngay!' : 'Đang chờ cá cắn câu…'}</b>
        <button class="btn ${bite ? 'primary' : ''}" data-act="fish-reel">${icon('fishing-pole')} Giật cần</button>
      </div>`;
    }
    if (dialog || P.pos.map === 'tower' || !nearWater()) return '<div id="fish-ui" hidden></div>';
    const lk = WORLD.maps[P.pos.map].fish === 'lake' ? `<span class="small" title="Long Khí: mỗi con cá câu ở hồ +1, càng đầy càng dễ câu Long Vương">🐉 Long Khí <b class="num">${P.long_khi || 0}/${RULES.dragon.long_khi_max}</b>${lake ? ' · <b style="color:var(--gold)">Ngài đang nổi!</b>' : ''}${school ? ' · <b style="color:var(--gold)">✨ Đàn Cá Vàng</b>' : ''}</span>` : '';
    return `<div id="fish-ui" class="fish-ui idle"><button class="btn" data-act="fish-cast">${icon('fishing-pole')} Câu cá</button><span class="small muted">hoặc chạm vào mặt nước</span>${lk}</div>`;
  }

  // `fx`: hiệu ứng trên bản đồ (MapView.fish) khi dừng: 'miss', hoặc null để xóa ngay (thu cần, đi chỗ khác)
  function stopFishing(fx = null) {
    if (!fishing) return;
    fishing.timers.forEach(clearTimeout);
    fishing = null;
    if (fx !== false) Map_.fish(fx);
  }

  function redrawFishing() {
    const el = $('#fish-ui');
    if (el) el.outerHTML = viewFishing();
  }

  async function castLine(at) {
    if (busy || fishing) return;
    busy = true;
    const t0 = performance.now();
    try {
      at = at || Map_.bobberTile();
      const r = await Net.send(at ? { act: 'fish_cast', x: at[0], y: at[1] } : { act: 'fish_cast' });
      P = r.player;
      if (!r.ok) { toast(r.msg, true); busy = false; return; }
      const rtt = performance.now() - t0;
      // server tính giờ cá cắn từ lúc nhận lệnh; lệnh giật cũng mất nửa vòng mạng mới tới,
      // nên hiện "cá cắn" sớm hơn một vòng mạng để bấm kịp
      const biteIn = Math.max(0, r.wait - rtt);
      const f = { phase: 'wait', timers: [], big: !!r.big };
      fishing = f;
      f.timers.push(setTimeout(() => {
        if (fishing !== f) return;
        f.phase = 'bite'; Sound.play(f.big ? 'rare' : 'bite');
        if (navigator.vibrate) navigator.vibrate(f.big ? [200, 80, 200, 80, 300] : 120);
        if (f.big) bigFx('🐉 Có gì đó rất lớn…', 'level');
        Map_.fish('bite', { big: f.big });
        redrawFishing();
      }, biteIn));
      f.timers.push(setTimeout(() => { if (fishing !== f) return; stopFishing('miss'); toast(f.big ? 'Dây câu đứt phựt! Bóng vàng khổng lồ lặn mất xuống Vực Rồng...' : 'Chậm tay rồi, cá ăn mất mồi.', true); redrawFishing(); }, biteIn + r.window + 400));
      Sound.play('cast');
      Map_.fish('cast', at ? { tx: at[0], ty: at[1] } : {});
    } catch (e) { toast(e.msg, true); }
    busy = false;
    redrawFishing();
  }

  async function reelIn() {
    if (!fishing || busy) return;
    stopFishing(false);
    busy = true;
    try {
      const r = await Net.send({ act: 'fish_reel' });
      P = r.player;
      result(r);
      if (r.dragon) { bigFx('🐉 LONG VƯƠNG!', 'level'); dragonAt = 0; }
      Map_.fish(r.ok ? 'catch' : 'miss', { item: r.dragon ? 'long_vuong' : r.fish });
      Sound.play(!r.ok ? 'error' : r.fish === 'fish_gold' || r.dragon ? 'rare' : 'catch');
    } catch (e) { toast(e.msg, true); }
    busy = false;
    refresh();
  }

  // ---------- Đồi Sáo Diều: thả diều, Chim Lạc, Đàn Hạc, sao băng (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long") ----------
  const SKY = RULES.sky || {};
  let skySt = { stars: [] }, skyTimers = [], kite = null;
  function onSky(st) {
    skySt = st;
    Map_.setSky(st);
    skyTimers.splice(0).forEach(clearTimeout);
    // hết giờ thì tự xóa (server cũng báo, nhưng có thể chậm)
    [['bird', 'birdLeft'], ['flock', 'flockLeft']].forEach(([k, l]) => { if (st[k]) skyTimers.push(setTimeout(() => onSky({ ...skySt, [k]: null, [l]: 0 }), st[l])); });
    if (P && !P.battle && tab === 'map' && !npc && P.pos.map === SKY.map) redrawKite();
  }
  const onHill = () => !!(P && WORLD.maps[P.pos.map] && WORLD.maps[P.pos.map].kite);
  function viewKite() {
    if (kite) {
      const gust = kite.phase === 'gust', big = gust && kite.big;
      return `<div id="kite-ui" class="fish-ui ${gust ? 'bite' : ''} ${big ? 'big' : ''}">
        <span aria-hidden="true">🪁</span>
        <b>${big ? '🐦 Bóng chim đồng sà xuống diều! Giữ dây ngay!' : gust ? 'Gió giật! Giữ dây ngay!' : 'Diều đang bay, chờ gió…'}</b>
        <button class="btn ${gust ? 'primary' : ''}" data-act="kite-hold">🪁 Giữ dây</button>
      </div>`;
    }
    if (dialog || !onHill()) return '<div id="kite-ui" hidden></div>';
    const why = Map_.kiteCheck();
    if (why) return `<div id="kite-ui" class="fish-ui idle"><span aria-hidden="true">🪁</span><span class="small muted">${esc(why)}</span></div>`;
    const v = P.view.kite || {};
    const pk = `<span class="small" title="Phong Khí: mỗi lần thả diều thành công ở đồi +1, càng đầy càng dễ cảm hóa Chim Lạc">🐦 Phong Khí <b class="num">${v.phong_khi || 0}/${(SKY.bird || {}).phong_khi_max}</b>${skySt.bird ? ' · <b style="color:var(--gold)">Chim Lạc đang lượn!</b>' : ''}${skySt.flock ? ' · <b>🕊 Đàn Hạc</b>' : ''}</span>`;
    return `<div id="kite-ui" class="fish-ui idle"><button class="btn" data-act="kite-fly">🪁 Thả diều</button><span class="small muted">hoặc chạm vào khoảng trời</span>${pk}</div>`;
  }
  function redrawKite() { const el = $('#kite-ui'); if (el) el.outerHTML = viewKite(); }
  function stopKite(fx = null) { if (!kite) return; kite.timers.forEach(clearTimeout); kite = null; if (fx !== false) Map_.kite(fx); }
  async function flyKite(at) {
    if (busy || kite) return;
    busy = true;
    const t0 = performance.now();
    try {
      const r = await Net.send(at ? { act: 'kite_fly', x: at[0], y: at[1] } : { act: 'kite_fly' });
      P = r.player;
      if (!r.ok) { toast(r.msg, true); busy = false; return; }
      const gustIn = Math.max(0, r.wait - (performance.now() - t0));
      const k = { phase: 'wait', timers: [], big: !!r.big };
      kite = k;
      k.timers.push(setTimeout(() => {
        if (kite !== k) return;
        k.phase = 'gust'; Sound.play(k.big ? 'rare' : 'bite');
        if (navigator.vibrate) navigator.vibrate(k.big ? [200, 80, 200, 80, 300] : 120);
        if (k.big) bigFx('🐦 Có gì đó lấp lánh…', 'level');
        Map_.kite('gust', { big: k.big });
        redrawKite();
      }, gustIn));
      k.timers.push(setTimeout(() => { if (kite !== k) return; stopKite('miss'); toast(k.big ? 'Dây diều đứt phựt! Bóng chim đồng lấp lánh vút lên mây...' : 'Chậm tay rồi, gió cuốn diều đi mất.', true); redrawKite(); }, gustIn + r.window + 400));
      Sound.play('cast');
      at = r.at || at;
      Map_.kite('fly', at ? { tx: at[0], ty: at[1] } : {});
    } catch (e) { toast(e.msg, true); }
    busy = false;
    redrawKite();
  }
  async function holdKite() {
    if (!kite || busy) return;
    stopKite(false);
    busy = true;
    try {
      const r = await Net.send({ act: 'kite_hold' });
      P = r.player;
      result(r);
      skyResultFx(r);
      Map_.kite(r.ok ? 'catch' : 'miss', { item: r.bird ? 'chim_lac' : r.gift });
      Sound.play(!r.ok ? 'error' : r.bird || r.gift === 'manh_sao' || /^jewel_/.test(r.gift || '') ? 'rare' : 'catch');
    } catch (e) { toast(e.msg, true); }
    busy = false;
    refresh();
  }
  // kết quả đặc biệt: cảm hóa Chim Lạc, nhận Bọc Trăm Trứng, trứng nở Hắc Long
  function skyResultFx(r) {
    if (!r || !r.ok) return;
    if (r.bird) { bigFx('🐦 CHIM LẠC!', 'level'); birdAt = 0; }
    if (r.egg) bigFx('🥚 BỌC TRĂM TRỨNG', 'level');
    if (r.hac && window.Celebrate && Celebrate.hatch) { const pet = PETS.find((x) => x.id === (P.pets || [])[P.pets.length - 1]); Celebrate.hatch(pet ? pet.name : 'Hắc Long', asset(`sky/${pet && pet.id === 'hac_long_chan' ? 'hac_long_chan' : 'hac_long'}.png`)); }
  }
  // chạm trên Đồi Sáo Diều: khoảng trời → thả diều / giữ dây; Mảnh Sao → đi tới nhặt. Trả true nếu đã xử lý.
  function kiteTap(x, y) {
    if (!onHill()) return false;
    const m = WORLD.maps[P.pos.map];
    if ((m.tiles[y] || '')[x] === '^') {
      if (kite) { holdKite(); return true; }
      const why = Map_.kiteCheck();
      if (why) { toast(why); return true; }
      flyKite([x, y]);
      return true;
    }
    if ((skySt.stars || []).some(([sx, sy]) => sx === x && sy === y)) { pickStar(x, y); return true; }
    return false;
  }
  async function pickStar(x, y) {
    if (Math.max(Math.abs(x - P.pos.x), Math.abs(y - P.pos.y)) > 1) await walkTo(x, y);
    if (P && Math.max(Math.abs(x - P.pos.x), Math.abs(y - P.pos.y)) <= 1) sendCommand({ act: 'star_pick', x, y });
  }
  // Ông Lão Làm Diều: việc mỗi ngày, ghép Sáo Đồng, cách thả diều
  function kiteElderCard() {
    const e = P.view.kite || { n: 0, count: 0, reward: {} }, F = SKY.flock || {}, need = (SKY.craft || {}).sao_dong || {};
    const have = Object.entries(need).every(([id, n]) => (P.inv[id] || 0) >= n);
    return `<div class="card"><h3>🪁 Ông Lão Làm Diều</h3>
      <p class="small">Đứng chỗ thoáng trên đồi (không sát cây), chạm vào khoảng trời chỗ nào cũng được (dây diều không giới hạn), hoặc bấm 🪁 Thả diều: diều lên giữa trời phía trên mình. Gió giật thì <b>giữ dây</b> ngay (trong ${(SKY.window_ms / 1000).toFixed(1)} giây): diều mang về Lông Hạc, Mảnh Mây, đôi khi ngọc; mỗi lần +1 Phong Khí.</p>
      <p class="small"><b>Việc hôm nay:</b> thả thành công <b>${e.count}</b> lần ở đồi rồi quay lại: <b>${fmt(e.reward.gold || 0)}</b> vàng, <b>${fmt(e.reward.xp || 0)}</b> kinh nghiệm, <b>+${e.reward.phong_khi || 0}</b> Phong Khí. Đã thả: <b class="num">${e.n}/${e.count}</b></p>
      <button class="btn ${e.n >= e.count && !e.done ? 'primary' : ''} block" data-act="kite_elder" ${e.n >= e.count && !e.done ? '' : 'disabled'}>${e.done ? 'Hôm nay đã nhận, mai quay lại' : 'Nhận công'}</button>
      <p class="small" style="margin-top:8px"><b>Ghép ${esc((ITEMS[(SKY.bird || {}).bait] || {}).name || 'Sáo Đồng')}:</b> ${Object.entries(need).map(([id, n]) => `${esc((ITEMS[id] || {}).name || id)} <span class="num">${P.inv[id] || 0}/${n}</span>`).join(', ')}. <span>Gắn vào diều thì thả trúng ô Chim Lạc cơ hội ×${(SKY.bird || {}).bait_mult}.</span></p>
      <button class="btn block" data-act="kite_craft" ${have ? '' : 'disabled'}>🎶 Ghép ${esc((ITEMS[(SKY.bird || {}).bait] || {}).name || 'Sáo Đồng')}</button>
      <p class="small muted">🕊 Đàn Hạc: khoảng ${Math.round(F.every / 60)} phút một lần, bay vòng ở một ô trời trong ${Math.round(F.stay / 60)} phút; thả trúng thì quà tốt hơn, +${F.phong_khi} Phong Khí.<span>${skySt.flock ? ' <b>Đàn đang bay!</b>' : ''}</span> <span>🌠 Ban đêm có mưa sao băng: Mảnh Sao rơi trên đồi, chạm để nhặt.</span></p></div>`;
  }
  let birdBoard = null, birdAt = 0, hacBoard = null, hacAt = 0;
  async function loadBoard(act) {
    try { const r = await Net.send({ act }); if (r.ok) { if (act === 'bird_board') birdBoard = r.board; else hacBoard = r.board; refresh(); } } catch (e) { /* thử lại lần mở sau */ }
  }
  const boardList = (b, empty) => (b === null ? '<p class="small muted">Đang đọc bia…</p>' : b.length
    ? `<div class="list">${b.map((x) => `<div class="item"><b class="num" style="color:var(--gold)">#${x.n}</b><div class="grow">${esc(x.name)}</div><span class="small muted">${esc(x.at)}</span></div>`).join('')}</div>`
    : `<p class="small muted">${empty}</p>`);
  function birdCard() {
    const B = SKY.bird || {}, pet = PETS.find((x) => x.id === B.pet), bait = P.inv[B.bait] || 0, pk = (P.view.kite || {}).phong_khi || 0;
    if (!pet) return '';
    if (Date.now() - birdAt > 60000) { birdAt = Date.now(); loadBoard('bird_board'); }
    const odds = (k) => `1/${fmt(Math.round(1 / (B.chance * k)))}`;
    return `<div class="card"><div class="row">${petPic(pet)}<div class="grow"><h3>🐦 ${esc(pet.name)}</h3><div class="small muted">${esc(pet.desc)}</div></div></div>
      <p class="small">Mỗi giờ Chim Lạc lượn một lần, lúc ngẫu nhiên, ở một ô trời (ánh đồng lấp lánh), ở lại ${Math.round(B.stay / 60)} phút. Thả diều trúng đúng ô đó mới có cơ hội: <b>${odds(1)}</b> mỗi lần, nhân thêm theo Phong Khí, có ${esc((ITEMS[B.bait] || {}).name || '')} thì gấp ${B.bait_mult}.</p>
      <p class="small">Phong Khí: tối đa ${B.phong_khi_max} (cơ hội ×${1 + B.phong_khi_max / B.phong_khi_div}); cảm hóa được thì về 0. Bạn có <b>${pk}</b>, cơ hội hiện tại <b>${odds((1 + pk / B.phong_khi_div) * (bait ? B.bait_mult : 1))}</b>. ${esc((ITEMS[B.bait] || {}).name || '')}: <b>${fmt(bait)}</b>.${(P.pets || []).includes(B.pet) ? ' Bạn đã là chủ của Chim Lạc.' : ''}${skySt.bird ? ' <b style="color:var(--gold)">Chim Lạc đang lượn!</b>' : ''}</p></div>
      <div class="card"><h3>Bia Chim Lạc</h3>${boardList(birdBoard, 'Bia còn trống. Chưa ai cảm hóa được Chim Lạc.')}</div>`;
  }
  // Hắc Long: truyền thuyết, điều kiện làm lễ, Bia Hắc Long
  function hacCard() {
    const E = SKY.egg || {}, pet = PETS.find((x) => x.id === E.pet);
    if (!pet) return '';
    if (Date.now() - hacAt > 60000) { hacAt = Date.now(); loadBoard('hac_board'); }
    return `<div class="card"><div class="row"><img class="sprite" src="${asset('sky/hac_long.png')}" alt=""><div class="grow"><h3>🐉 ${esc(pet.name)} — Con Rồng Cháu Tiên</h3><div class="small muted">${esc(pet.desc)}</div></div></div>
      <p class="small">Long Vương (Lạc Long Quân, dưới nước) và Chim Lạc (Âu Cơ, trên trời) kết duyên sinh ra Hắc Long. Có cả hai con <b>cấp tối đa</b> thì tới <b>Lão Hỗn Nguyên</b> ở Làng ghép: tỉ lệ 100%, mất cả hai thú, nhận <b>Hắc Long</b> (${Math.round((E.rare_chance || 0) * 100)}% ra <b>Hắc Long Chân Thân</b>). Thú câu / thả diều được thêm, thú đóng ấn đều bán được ở chợ.</p></div>
      <div class="card"><h3>Bia Hắc Long</h3>${boardList(hacBoard, 'Chưa ai thuần phục được Hắc Long. Người đầu tiên sẽ được cả server nhớ tên.')}</div>`;
  }
  // Bọc Trăm Trứng đang ấp (tab Thú cưng)
  function eggCard() {
    const e = P.view.egg;
    if (!e) return '';
    return `<div class="card egg-card"><div class="row"><img class="sprite lg" src="${asset('sky/egg.png')}" alt=""><div class="grow"><h3>🥚 Bọc Trăm Trứng</h3>
      <p class="small">Nở khi đủ một trong: hạ quái <b class="num">${fmt(e.kills)}/${fmt(e.need_kills)}</b> · ấp <b class="num">${e.days}/${e.need_days}</b> ngày · hạ Hắc Long thêm một lần ${e.boss ? '✔' : '✘'}.</p>
      ${bar('xp', Math.max(e.kills / e.need_kills, e.days / e.need_days, e.boss ? 1 : 0) * 100, 100, e.ready ? 'Trứng đang rung lên!' : 'Đang ấp…')}</div></div>
      <button class="btn ${e.ready ? 'primary' : ''} block" data-act="egg_hatch" ${e.ready ? '' : 'disabled'}>${e.ready ? '🥚💥 Cho trứng nở' : 'Chưa nở được'}</button></div>`;
  }

  // ---------- Hướng dẫn người mới ----------
  function viewTutorial() {
    const t = P.view.tutorial;
    if (!t) return '<div id="tut" hidden></div>';
    return `<div class="card tut" id="tut">
      <div class="row"><span class="tag gold num">Hướng dẫn ${t.step}/${t.total}</span><b class="grow">${esc(t.text)}</b>
        <button class="btn small-btn" data-act="tutorial_skip" aria-label="Tắt hướng dẫn">Bỏ qua</button></div>
      <p class="small muted">${esc(t.hint)}${t.target ? ' Làm theo vòng sáng trên bản đồ.' : ''}</p>
    </div>`;
  }

  // thẻ hướng dẫn đang (hoặc sắp, khi state mới tới) hiện ở tab Bản đồ
  const tutCardShown = () => !!(P && P.view && P.view.tutorial && tab === 'map' && !npc && !(P.battle && !P.battle.over) && !(trade && trade.status !== 'pending'));
  function flashTut() {
    // thẻ được vẽ lại sau lượt render tới (state mới): đợi một nhịp rồi mới thêm lớp nháy
    setTimeout(() => { const el = $('#tut'); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }, 60);
  }

  // ---------- Trùm thế giới ----------
  const clock = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

  // ---------- Long Vương nổi, Đàn Cá Vàng (HacLong.LakeEvent) ----------
  let lake = null, school = null; // Long Vương đang nổi / Đàn Cá Vàng đang hiện: { tile: [x, y], until }
  const lakeTimers = [];
  function onLake(st) {
    const was = lake, wasSchool = school, now = Date.now(), atLake = P && WORLD.maps[P.pos.map]?.fish === 'lake';
    lake = st && st.tile ? { tile: st.tile, until: now + st.left } : null;
    school = st && st.school ? { tile: st.school, until: now + st.schoolLeft } : null;
    lakeTimers.splice(0).forEach(clearTimeout);
    if (lake) lakeTimers.push(setTimeout(() => onLake({ ...st, tile: null, school: school && school.tile, schoolLeft: school ? school.until - Date.now() : 0 }), st.left));
    if (school) lakeTimers.push(setTimeout(() => onLake({ ...st, school: null, tile: lake && lake.tile, left: lake ? lake.until - Date.now() : 0 }), st.schoolLeft));
    Map_.setLake(lake, school);
    if (lake && !was && atLake) { bigFx('🐉 Long Vương nổi lên!', 'level'); toast('Bọt vàng sủi lên ở một ô nước. Thả câu đúng ô đó!'); Sound.play('rare'); }
    if (school && !wasSchool && atLake) { toast('✨ Đàn Cá Vàng lấp lánh ở một ô nước! Thả câu đúng ô đó để dễ ra Cá Chép Vàng.'); Sound.play('bite'); }
    if (P) redrawFishing();
  }

  // ---------- Huyết Nguyệt ở Pháp Trường (HacLong.BloodMoon, DECISIONS "Pháp Trường Huyết Nguyệt") ----------
  // bm: trạng thái server + mốc hết giờ / mốc mọc theo đồng hồ máy mình; dải nổi #bm-chip ở mọi tab khi sắp mọc / đang mở
  let bm = null, bmTick = null;
  // điểm Huyết Nguyệt: bỏ ".0"
  const bmPt = (x) => (x == null ? 0 : Math.round(x * 10) / 10);
  const BM_MAP = () => RULES.bloodMoon.map;
  const onArena = () => !!(P && P.pos.map === BM_MAP());
  function onBloodMoon(st) {
    const was = bm && bm.open, known = bm != null, now = Date.now();
    bm = Object.assign(st, { until: now + (st.left || 0), warnUntil: now + (st.warn || 0), at: now });
    if (known && st.open && !was && P) {
      Celebrate.banner('🩸 Huyết Nguyệt đã mọc! Pháp Trường đồ sát tự do.');
      Sound.play('rare');
    }
    Map_.setBloodMoon(st);
    drawBloodChip();
    if (P && npc && (npcData() || {}).role === 'blood_moon') render();
    const ad = $('#adm-bm');
    if (ad) { const kept = keepInputs(ad), box = ad.parentElement; ad.outerHTML = viewAdmBloodMoon(); restoreInputs(box, kept); }
  }
  // dải hai hàng: giờ còn lại / số mạng / hạng của mình; top 3 mỗi người một ô (điểm luôn hiện đủ, tên dài thì cắt tên);
  // 🏆 mở bảng top 10 ngay trên bản đồ. Ở bản đồ khác: hàng 2 là nút ⚔ Đến Pháp Trường.
  let bmOpen = false;
  function bmChipHtml() {
    if (!bm || !P) return '';
    const left = bm.open ? bm.until - Date.now() : bm.warnUntil - Date.now();
    if (!bm.open && left <= 0) return '';
    if (!bm.open) return `<div class="bm-chip" role="status"><div class="bm-line">🌘 Huyết Nguyệt mọc sau <b class="num">${clock(left)}</b></div></div>`;
    const idx = bm.top.findIndex((t) => t.uid === Net.userId), mine = idx >= 0 ? bmPt(bm.top[idx].points) : 0;
    const rank = idx >= 0 ? idx + 1 : null, here = onArena();
    const medal = ['🥇', '🥈', '🥉'];
    const cells = bm.top.slice(0, 3).map((t, i) => `<div class="bm-cell${t.uid === Net.userId ? ' me' : ''}"><span class="md">${medal[i]}</span><span class="nm" title="${esc(t.name)} · ${t.kills} mạng">${esc(t.name)}</span><b class="num">${bmPt(t.points)}</b></div>`).join('');
    const row2 = !here ? (P.battle && !P.battle.over ? '' : `<button class="btn small-btn danger bm-go" data-act="bm-go">⚔ Đến Pháp Trường</button>`)
      : cells ? `<div class="bm-cells">${cells}</div>` : '<div class="small muted">Chưa ai hạ được ai.</div>';
    const list = bmOpen && bm.top.length ? `<ol class="board bm-list">${bm.top.map((t, i) => `<li class="${t.uid === Net.userId ? 'me' : ''}"><span class="num rank">${i + 1}</span><span class="grow">${esc(t.name)}${t.bot ? ' 🤖' : ''}${(bm.hunted || []).some((h) => h.uid === t.uid) ? ' 🩸' : ''}</span><span class="num">${bmPt(t.points)} điểm · ${t.kills} mạng</span></li>`).join('')}</ol>` : '';
    // Bàn thờ sáng / Huyết Sát đang có: một dòng nhắc
    const al = bm.altar, al_left = al ? Math.max(0, al.left - (Date.now() - bm.at)) : 0;
    const extra = [al ? `🔥 Bàn thờ sáng <b class="num">${clock(al_left)}</b>${al.holder ? ` · ${esc(al.holder)} <b class="num">${al.hold}/${al.need}s</b>` : ''}` : '',
      (bm.hunted || []).length ? `🩸 Huyết Sát: ${bm.hunted.map((h) => `${esc(h.name || '?')} (${h.streak})`).join(', ')}` : ''].filter(Boolean).join(' · ');
    const row3 = here && extra ? `<div class="small bm-extra">${extra}</div>` : '';
    return `<div class="bm-chip on" role="status">
      <div class="bm-head"><span class="bm-line grow">${here ? `🩸 còn <b class="num">${clock(left)}</b> · bạn <b class="num">${mine}</b> điểm${rank && rank > 3 ? ` · hạng <b class="num">${rank}</b>` : ''}` : `🩸 <b>Huyết Nguyệt</b> còn <b class="num">${clock(left)}</b>`}</span>
        <button class="btn small-btn bm-trophy${bmOpen ? ' primary' : ''}" data-act="bm-top" aria-label="Bảng xếp hạng" aria-pressed="${bmOpen}">🏆</button></div>
      ${row2}${row3}${list}</div>`;
  }
  function drawBloodChip() {
    let el = document.getElementById('bm-chip');
    const html = bmChipHtml();
    if (!html) { if (el) el.remove(); clearInterval(bmTick); bmTick = null; return; }
    if (!el) { el = document.createElement('div'); el.id = 'bm-chip'; document.body.appendChild(el); }
    // màn trận (cả lúc đã xong, còn bảng kết quả) / NPC / Menu: ẩn dải để không đè nút (vẫn đếm giờ)
    el.hidden = !!(P.battle && !mapFight()) || tab !== 'map' || !!npc;
    el.innerHTML = html;
    if (!bmTick) bmTick = setInterval(drawBloodChip, 1000);
  }
  // Quan Giám Trảm / Bảng Huyết Nguyệt: luật, bảng xếp hạng đang diễn ra hoặc lần trước
  function bloodMoonCard() {
    const R = RULES.bloodMoon, st = bm || { open: false, top: [], last: [] };
    const rows = st.open ? st.top : st.last || [];
    const jew = R.jewels.map((id) => esc((ITEMS[id] || {}).name || id)).join(', ');
    const rewards = (st.rewards || R.topRewards);
    const prize = (i) => Object.entries(rewards[i] || {}).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${esc((ITEMS[id] || {}).name || id)}`).join(', ');
    return `<div class="card"><h3>🩸 Huyết Nguyệt</h3>
      <p class="small">${st.open ? `<b style="color:var(--bad)">Đang mọc, còn ${clock(st.until - Date.now())}.</b>` : st.daily ? `Trăng máu mọc lúc <b>${esc(st.daily)}</b> mỗi ngày (${R.minutes} phút).` : 'Trăng máu mọc khi Quản trị mở.'} Lúc trăng mọc, Pháp Trường được đồ sát tự do (cả người cùng tổ đội). Gục ở đây <b>không mất vàng, không tên đỏ</b>, về Làng và nghỉ ${R.relockS} giây mới vào lại được.</p>
      <p class="small">Mỗi lần hạ người: ${Math.round(R.dropPct * 100)}% cơ hội rơi một viên ngọc (${jew}). Hạ người nhiều lần chuyển sinh hơn mình thì dễ rơi hơn, yếu hơn thì khó rơi; hạ đi hạ lại cùng một người thì cơ hội giảm dần. Hạ bot chỉ tính điểm.</p>
      <p class="small"><b>Điểm:</b> mỗi mạng ${R.points.base} điểm, cộng ${R.points.step} cho mỗi lần chuyển sinh người gục hơn mình (trừ nếu kém hơn), từ ${R.points.min} tới ${R.points.max} điểm. <b>🩸 Huyết Sát:</b> hạ ${R.streak.min} người liên tiếp không gục thì thành Huyết Sát, cả bản đồ thấy cột sáng đỏ; ai hạ được Huyết Sát thì +${R.streak.bounty_points} điểm và cơ hội ngọc ×${R.streak.bounty_drop_mult}. <b>🔥 Bàn thờ Huyết Ngọc</b> giữa sân: mỗi ${Math.round(R.altar.every_s / 60)} phút sáng lên ${R.altar.window_s} giây; đứng trên đó một mình đủ ${R.altar.hold_s} giây (không đang đánh) thì nhận 1 ngọc.</p>
      <p class="small">Trăng lặn: top 3 người nhiều điểm nhất (ít nhất ${R.minKills}) nhận ngọc qua thư: ${rewards.map((_, i) => `hạng ${i + 1}: ${prize(i) || 'không có'}`).join('; ')}.</p></div>
      <div class="card"><h3>${st.open ? 'Bảng xếp hạng' : 'Lần trước'}</h3>${rows.length ? `<ol class="board">${rows.map((t, i) => `<li class="${t.uid === Net.userId ? 'me' : ''}"><span class="num rank">${i + 1}</span><span class="grow">${esc(t.name)}${t.bot ? ' 🤖' : ''}</span><span class="num">${bmPt(t.points != null ? t.points : t.kills)} điểm · ${t.kills} mạng</span></li>`).join('')}</ol>` : '<p class="small muted">Chưa có ai.</p>'}${st.open ? `<p class="small muted">Ngọc đã rơi: ${st.drops}.</p>` : ''}</div>`;
  }

  // ---------- Golden Invasion (Phase 7) ----------
  let invasion = null; // { active, ends_at, maps: { id: 'run' | 'boss' | 'done' } }
  function onInvasion(st) {
    const was = invasion && invasion.active;
    invasion = st;
    if (st.active && !was) { toast('✨ Golden Invasion! Quái vàng xuất hiện.'); note('Golden Invasion bắt đầu: quái vàng thưởng ×5.', 'good'); Sound.play('rare'); }
  }

  function viewBossBanner() {
    if (!wb.alive) return '';
    const pct = Math.max(0, Math.round((wb.hp / wb.maxHp) * 100));
    const here = P.pos.map === 'altar';
    return `<div class="card wb" id="wb">
      <div class="row">${sprite('ancient_dragon', '', wb.name)}<div class="grow">
        <b>${esc(wb.name)}</b> <span class="small muted">${here ? 'ngay trước mặt' : 'ở Tế Đàn (cổng dưới bên trái Làng)'}</span>
        ${bar('boss', wb.hp, wb.maxHp, `${pct}% · còn <span id="wb-left">${clock(wb.endsAt - wb.skew - Date.now())}</span> · ${wb.fighters} người đánh`)}
      </div></div>
      ${here && wb.top.length ? `<ol class="board">${wb.top.map((t, i) => `<li class="${t.id === Net.userId ? 'me' : ''}"><span class="num rank">${i + 1}</span><span class="grow">${esc(t.name)}</span><span class="num">${fmt(t.dmg)}</span></li>`).join('')}</ol>` : ''}
    </div>`;
  }

  function onWorldBoss(st) {
    const wasAlive = wb.alive, known = wb.now != null;
    wb = Object.assign(st, { skew: st.now - Date.now() });
    // trùm vừa xuất hiện (không tính lần nhận trạng thái đầu khi mới vào): báo ở mọi màn hình, không chỉ tab Bản đồ
    if (known && !wasAlive && wb.alive && P) {
      const msg = `⚔️ ${wb.name} đã xuất hiện ở Tế Đàn! Cả server cùng đánh.`;
      Celebrate.banner(msg); note(msg, 'good'); Sound.play('rare');
    }
    Map_.setBoss(wb);
    // đang đánh trùm: thanh máu theo máu chung
    if (P && P.battle && P.battle.monster.world && !P.battle.over && wb.alive) {
      P.battle.monster.hp = wb.hp;
      render();
      return;
    }
    if (!P || P.battle) return;
    if (tab === 'map' && !npc) {
      const el = $('#wb');
      if (el && wb.alive) el.outerHTML = viewBossBanner();
      else if (el || wb.alive !== wasAlive) render();
    }
  }

  // ---------- Chat ----------
  const mapName = (id) => (WORLD.maps[id] ? WORLD.maps[id].name : id);

  // V2: khi khung chat đóng, mỗi tin hiện 5 giây kể từ lúc tới rồi mờ đi (tin cũ / lịch sử không hiện)
  const CHAT_SHOW_MS = 5000;
  function ovLine(m) {
    const d = (m._t || 0) + CHAT_SHOW_MS - Date.now();
    return chatLine(m).replace('<div class="chat-line', `<div style="--d:${Math.max(0, d)}ms" class="chat-line${d <= 0 ? ' gone' : ''}`);
  }
  function chatLine(m) {
    if (!m.uid) return `<div class="chat-line system ${m.guild ? 'guild' : ''}">${m.guild ? '[Bang] ' : ''}${esc(m.text)}</div>`;
    const mine = m.uid === Net.userId;
    const title = (m.guild ? '<span class="guild-mark">[Bang]</span> ' : '') + (m.party ? '<span class="party-mark">[Đội]</span> ' : '') + (m.tag ? `<span class="guild-tag">[${esc(m.tag)}]</span> ` : '') + (m.title ? `<span class="title-tag">${esc(m.title)}</span> ` : '');
    const name = title + (mine || m.id == null ? `<b>${esc(m.name)}</b>` : `<button class="chat-name" data-chat="${m.id}">${esc(m.name)}</button>`);
    const menu = m.id != null && chatMenu === m.id
      ? `<div class="chat-menu"><button class="btn small-btn" data-act="chat-report" data-id="${m.id}">Báo cáo tin này</button><button class="btn small-btn" data-act="chat-block" data-uid="${m.uid}">Chặn ${esc(m.name)}</button></div>` : '';
    return `<div class="chat-line ${mine ? 'mine' : ''} ${m.guild ? 'guild' : ''} ${m.party ? 'party' : ''}">${name} ${m.guild || m.party ? '' : `<span class="muted small">${esc(mapName(m.map))}</span> `}${esc(m.text)}${menu}</div>`;
  }

  // kênh chat đang có: thế giới, bang (nếu có bang), tổ đội (nếu có tổ đội)
  const chatChannels = () => ['world'].concat(P && P.guild ? ['guild'] : [], party ? ['party'] : []);

  // ---------- Tự đánh (Phase 4, B-31) ----------
  // Server tự đi tới quái, đánh (bộ kỹ năng đang mang), uống bình, rời trận khi còn tab mở; client chỉ gửi bật / tắt và cài đặt.
  // Cài đặt lần trước: server lưu theo nhân vật (`P.view.autoCfg`, đổi máy vẫn giữ); chưa có thì nhớ ở trình duyệt (`hl-auto`).
  // Kiểu MU Helper: phạm vi săn, cách dùng kỹ năng, giữ loại đồ nào (`RULES.auto`).
  const AUTO = RULES.auto || {};
  const autoDefaults = () => ({ target: 'all', hp: (AUTO.hp_pct || {}).default || 40, mp: (AUTO.mp_pct || {}).default != null ? AUTO.mp_pct.default : 30, loot: 'all', keep: (AUTO.keep_default || []).slice(), range: AUTO.range_default || 0, skills: 'all' });
  const autoFrom = (a) => {
    const d = autoDefaults();
    const loot = a.loot === 'good' ? 'pick' : a.loot === 'pick' ? 'pick' : 'all';
    return { target: a.target || d.target, hp: a.hp || d.hp, mp: a.mp != null ? a.mp : d.mp, loot, keep: Array.isArray(a.keep) ? a.keep : d.keep, range: (AUTO.range_options || []).includes(a.range) ? a.range : d.range, skills: (AUTO.skills || []).includes(a.skills) ? a.skills : d.skills };
  };
  const autoUi = (() => { let a = {}; try { a = JSON.parse(localStorage.getItem('hl-auto') || '{}') || {}; } catch (e) { a = {}; } return Object.assign(autoFrom(a), { open: false, synced: false }); })();
  const saveAutoUi = () => setPref('hl-auto', JSON.stringify({ target: autoUi.target, hp: autoUi.hp, mp: autoUi.mp, loot: autoUi.loot, keep: autoUi.keep, range: autoUi.range, skills: autoUi.skills }));
  // lần đầu có dữ liệu nhân vật: lấy cài đặt server đã lưu
  const syncAutoUi = () => { if (autoUi.synced || !P || !P.view) return; autoUi.synced = true; if (P.view.autoCfg) { Object.assign(autoUi, autoFrom(P.view.autoCfg)); saveAutoUi(); } };
  const AUTO_SKILLS = { all: 'Dùng bộ kỹ năng (buff trước)', basic: 'Chỉ đòn thường (đỡ tốn mana)', boss: 'Kỹ năng chỉ với trùm, tinh anh' };
  const AUTO_KEEP = { exc: 'Excellent', anc: 'Đồ Thần', luck: 'May mắn / Kỹ năng', opt: 'Có dòng cộng thêm', better: 'Tốt hơn đồ đang mặc', cls: 'Mặc được (đúng lớp)', ring: 'Nhẫn', pendant: 'Dây chuyền', mat: 'Nguyên liệu (vé, mảnh vé, Dấu Ấn, Bí Kíp, đồ lễ hội)' };
  const autoRangeLabel = (r) => (r ? `Quanh chỗ đứng ${r} ô` : 'Cả bản đồ');
  const autoKills = () => (P.auto ? Math.max(0, P.kills - P.auto.kills) : 0);
  const autoTargetName = (a) => a.target === 'all' ? 'tất cả quái' : a.target === 'level' ? 'quái không cao hơn mình' : ((P.view.autoMap.kinds.find((k) => k.id === a.target) || {}).name || a.target);

  // ---------- ⚡ Đánh nhanh theo combo (DECISIONS "Đánh nhanh theo combo") ----------
  const QUICK = RULES.quick || { max_steps: 6 };
  const quickOn = () => !!(P && P.view && P.view.autoCfg && P.view.autoCfg.quick);
  // Ba chế độ đánh (DECISIONS "Ba chế độ đánh"): ⚡ quick (tự đánh theo combo, ở bản đồ) · 🎮 hand (ở bản đồ, tự bấm cột nút
  // cạnh bản đồ) · 📋 panel (mở màn trận, bấm kỹ năng ở bảng)
  const handOn = () => !!(P && P.view && P.view.autoCfg && P.view.autoCfg.hand && !quickOn());
  const fightMode = () => (quickOn() ? 'quick' : handOn() ? 'hand' : 'panel');
  const FIGHT_MODES = { quick: ['⚡', 'Đánh nhanh', 'Bấm quái là tự đánh hết trận theo combo, ở lại bản đồ.'], hand: ['🎮', 'Đánh tay trên bản đồ', 'Vào trận ngay ở bản đồ (tự dùng kỹ năng 1), tự bấm kỹ năng ở cột nút bên phải; hiệu ứng như Đánh nhanh.'], panel: ['📋', 'Mở bảng kỹ năng', 'Bấm quái là mở màn trận, bấm kỹ năng ở bảng như cũ.'] };
  let modeMenu = false;
  // như server `QuickFight.active?/1`: đang trận với quái, không Tự đánh, chưa bấm ✋ Đánh tay, không đánh người
  // E1: đấu trường (bản sao, `monster.arena`) cũng tự đánh lượt theo combo (ở màn trận)
  const quickFight = () => !!(P && P.battle && quickOn() && !P.auto && !P.battle.manual && (!(P.battle.monster || {}).pvp || (P.battle.monster || {}).arena || (P.battle.monster || {}).training) &&
    !P.battle.live && !((P.battle.encounter || {}).slay));
  // trận với quái (không đánh người), đang bật ⚡, chưa bấm ✋: ở lại bản đồ (cả khi 🤖 Tự đánh cũng bật: tự đánh theo combo)
  const monsterBattle = () => !!(P && P.battle && !(P.battle.monster || {}).pvp && !P.battle.live && !((P.battle.encounter || {}).slay));
  // ⚡ Đồ sát nhanh: trận đồ sát cũng ở lại bản đồ (server đánh lượt của mình theo combo)
  // đấu trường trực tiếp (E2, `encounter.duel`) ở màn trận (đối thủ có thể ở bản đồ khác), server vẫn đánh theo ⚡
  // đồ sát và đấu trực tiếp (bật ⚡): đánh ngay trên bản đồ, hiệu ứng như nhau
  const slayFight = () => !!(P && P.battle && P.battle.live && ((P.battle.encounter || {}).slay != null) && (quickOn() || handOn()) && !P.battle.manual);
  // kiểu hiệu ứng của kỹ năng (DECISIONS "Hiệu ứng kỹ năng đa dạng"): trong lớp có kỹ năng này, các kỹ năng cùng hệ xếp
  // theo cấp mở (kỹ năng lớp trước, kỹ năng tháp theo tầng) lần lượt nhận kiểu 0, 1, 2 (fx.js VARIANTS), lệch theo lớp + hệ
  const fxVariantCache = new Map();
  function fxVariant(k) {
    if (!k || !k.id || !k.element) return 0;
    if (fxVariantCache.has(k.id)) return fxVariantCache.get(k.id);
    let v = 0;
    for (const [cid, c] of Object.entries(CLASSES)) {
      const all = (c.skills || []).concat(c.tower_skills || []);
      if (!all.some((x) => x.id === k.id)) continue;
      const same = all.filter((x) => x.element === k.element);
      // lệch theo lớp + hệ: lớp khác nhau cùng hệ không cùng thứ tự kiểu, kỹ năng mạnh cũng có kiểu mới
      const off = [...(cid + k.element)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      v = (Math.max(0, same.findIndex((x) => x.id === k.id)) + off) % 3;
      break;
    }
    fxVariantCache.set(k.id, v);
    return v;
  }
  // đối thủ là người (đồ sát / đấu trực tiếp) dùng kỹ năng: hiệu ứng theo hệ bay từ đối thủ về phía mình (`rev`)
  const foeSkillFx = (l, delay) => {
    const k = l.act && Object.values(CLASSES).flatMap((c) => (c.skills || []).concat(c.tower_skills || [])).concat(RULES.petSkill ? [RULES.petSkill] : []).find((x) => x.name === l.act);
    return k && k.element ? { type: 'skill', element: k.element, variant: fxVariant(k), crit: !!l.crit, rev: true, dragon: k.fx === 'dragons', delay } : null;
  };
  // Võ Đường (bật ⚡): đồ sát hình nhân ngay trên bản đồ, hiệu ứng bám vào hình nhân (`encounter.training.npc`)
  // Tứ Cực: chạm hình nhân Đài Canh cũng đánh ngay trên bản đồ, kể cả chưa bật ⚡ (server đánh theo combo, `QuickFight`)
  const trainFight = () => !!(P && P.battle && !P.battle.manual && ((((P.battle.encounter || {}).training || {}).npc && (quickOn() || handOn())) || ((P.battle.encounter || {}).pole || {}).npc));
  const mapFight = () => !!((monsterBattle() && !P.battle.manual && ((quickOn() && (quickFight() || P.auto)) || handOn())) || slayFight() || trainFight());
  // 🎮 đang tự bấm trận ở bản đồ (server không đánh hộ): Tứ Cực ở chế độ khác thì server đánh theo combo
  const handFight = () => !!(handOn() && mapFight() && !P.auto);
  // quái đang đánh trên bản đồ: quái chung (`mid`) hoặc quái tầng tháp / sự kiện (`t` + mã, như `MapView` vẽ)
  // trùm thế giới (Tế Đàn): 'boss' (C2: ⚡ đánh ngay trên bản đồ, như quái thường)
  // hình NPC ở bảng NPC: hình LPC như trên bản đồ (DECISIONS "Hình nhân vật LPC"); NPC không có hình LPC (bảng tin, rương)
  // hoặc chưa tải bảng hình: hình cũ
  const npcSrc = (sprite) => { const nl = window.Doll && Doll.npc && Doll.npc(sprite); return nl ? Doll.src(nl) : `src="${asset('npcs/' + sprite + '.png')}"`; };
  const fightTarget = () => { const e = (P && P.battle && P.battle.encounter) || {}; return e.world_boss || (P && P.battle && P.battle.monster && P.battle.monster.world) ? 'boss' : e.slay != null && e.foe != null ? 'p' + e.foe : e.training && e.training.npc ? 'n' + e.training.npc : e.pole && e.pole.npc ? 'n' + e.pole.npc : e.mid != null ? String(e.mid) : e.tower != null ? 't' + e.tower : null; };
  const BUFF_EFFECTS = ['war_cry', 'guard', 'shadow_step'];
  const isBuffSkill = (id) => { const k = skillById(id); return !!(k && (k.buff || BUFF_EFFECTS.includes(k.effect))); };
  // combo đã lưu, bỏ bước không còn dùng được (đổi bộ kỹ năng)
  const comboSteps = () => {
    const ok = ['attack', ...(P.view.skillSet || [])];
    const saved = (((P.view.autoCfg || {}).combo) || []).filter((s) => ok.includes(s.id));
    // chưa lưu combo: điền sẵn theo bộ kỹ năng (ô 1 → ô 5), người chơi tự sửa rồi lưu
    return saved.length ? saved : setSteps();
  };
  const setSteps = () => (P.view.skillSet || []).slice(0, QUICK.max_steps).map((id) => ({ id, once: isBuffSkill(id) }));
  const lootFilterOn = () => (((P.view.autoCfg || {}).filter) || {}).on === true;
  const stepName = (s) => (s.id === 'attack' ? 'Đòn thường' : ((skillById(s.id) || {}).name || s.id));
  let quickPrev = null, quickLast = null, quickLogOpen = false, comboEdit = null;
  const FRESH_MAX = 6; // số dòng nhật ký cuối dựng hiệu ứng khi mới thấy trận
  // Dòng nhật ký mới so với lần trước. Nhật ký server chỉ giữ 60 dòng cuối: đầy rồi thì số dòng đứng yên, nên không so
  // theo số dòng (trước đây trận dài, vd đồ sát hai người ngang nhau, mất hết hiệu ứng) mà tìm vị trí mấy dòng cuối của
  // lần trước trong nhật ký mới. Lần trước rỗng: tối đa FRESH_MAX dòng cuối; không tìm thấy: 4 dòng cuối.
  const sameLine = (a, b) => !!a && !!b && a.text === b.text && a.turn === b.turn && a.kind === b.kind;
  function freshLines(prevLog, log) {
    log = log || [];
    if (!prevLog || !prevLog.length) return log.slice(-FRESH_MAX);
    const k = Math.min(3, prevLog.length), tail = prevLog.slice(-k);
    for (let i = log.length - 1; i >= k - 1; i--) {
      if (tail.every((l, j) => sameLine(log[i - (k - 1) + j], l))) return log.slice(i + 1);
    }
    return log.slice(-4);
  }
  let quickSeen = null; // { mid, tail, over, t }: trận ⚡ vừa dựng hiệu ứng (mấy dòng nhật ký cuối đã dùng)
  // mỗi lần vẽ: số sát thương / máu hồi bay lên trên bản đồ; trận vừa xong thì báo kết quả, giữ nhật ký để xem lại
  function quickTrack() {
    const b = P && P.battle;
    const mf = b && mapFight();
    Map_.setFight(mf && fightTarget() ? { id: fightTarget(), hp: Math.max(0, Math.round((b.monster.hp * 100) / Math.max(1, b.monster.maxHp))) } : null);
    if (mf) {
      const mid = fightTarget();
      if (quickPrev && quickPrev.mid === mid && mid != null) {
        // trùm thế giới: máu chung cả server tụt cả khi người khác đánh → chỉ hiện sát thương của mình (theo nhật ký)
        const own = mid === 'boss' ? freshLines(quickPrev.log, b.log).filter((l) => l.who === 'me' && l.dmg > 0).reduce((a, l) => a + l.dmg, 0) : null;
        const md = own != null ? own : quickPrev.mHp - b.monster.hp, pd = quickPrev.pHp - P.hp;
        if (md > 0) Map_.floatText(mid, `-${fmt(md)}`, '#ffe08a');
        else if (md < 0) Map_.floatText(mid, `+${fmt(-md)}`, '#8fe08a');
        if (pd > 0) Map_.floatText('me', `-${fmt(pd)}`, '#ff6b5a');
        else if (pd < 0) Map_.floatText('me', `+${fmt(-pd)}`, '#8fe08a');
      }
      if (quickPrev && quickPrev.mid === mid && mid != null) quickFx(b, quickPrev);
      // lần đầu thấy trận này: đối phương yếu bị hạ ngay đòn đầu (server đánh cả lượt trong một lần trả) thì trước đây
      // không có hiệu ứng, số sát thương nào; dựng từ các dòng cuối của nhật ký (tải lại trang giữa trận: không phát lại
      // cả trận)
      // Trận vừa xử lý (`quickSeen`, vd rời trận rồi server gửi lại trận đã xong) thì nối tiếp từ đó, không phát lại.
      else if (mid != null) {
        const log = b.log || [], seen = quickSeen && quickSeen.mid === mid && performance.now() - quickSeen.t < 5000 ? quickSeen : null;
        const prevLog = seen ? seen.tail : log.slice(0, Math.max(0, log.length - FRESH_MAX));
        const md = freshLines(prevLog, log).filter((l) => l.who === 'me' && l.dmg > 0 && !l.dot).reduce((a, l) => a + l.dmg, 0);
        if (md > 0) Map_.floatText(mid, `-${fmt(md)}`, '#ffe08a');
        quickFx(b, { log: prevLog, over: seen ? seen.over : false, slay: pvpFx(b) });
      }
      quickSeen = { mid, tail: (b.log || []).slice(-3), over: b.over, t: performance.now() };
      quickPrev = { mid, mHp: b.monster.hp, pHp: P.hp, over: b.over, result: b.result, reward: b.reward, name: b.monster.name, log: (b.log || []).slice(), slay: pvpFx(b), train: (b.encounter || {}).training ? (b.encounter.report || {}) : null, pole: (b.encounter || {}).pole || null };
      return;
    }
    if (!quickPrev) return;
    const q = quickPrev;
    quickPrev = null;
    if (b) return; // ✋ Đánh tay: trận tiếp tục ở màn trận như thường
    quickLast = q;
    const rw = q.reward;
    // Tứ Cực: kết quả khiêu chiến (thắng / thua / đoạt cực, thưởng), tải lại ghế
    if (q.pole) {
      const pc = q.pole;
      toast(`✦ ${pc.seized ? 'Đoạt cực!' : q.result === 'win' ? 'Thắng' : q.result === 'lose' ? 'Thua' : 'Dừng'} ${q.name}${pc.msg ? ` · ${pc.msg}` : ''}${pc.got ? ` (${pc.got})` : ''}`, q.result === 'lose');
      loadPoles(true);
      return;
    }
    if (q.train) {
      const r = q.train;
      toast(`🥋 ${q.result === 'win' ? 'Thắng' : q.result === 'lose' ? 'Thua' : 'Dừng'} ${q.name} sau ${r.turns || 0} lượt · ${fmt(r.per_turn || 0)} sát thương / lượt · nhận ${fmt(r.taken || 0)}. Bấm 📜 xem lại trận.`, q.result === 'lose');
      return;
    }
    if (q.slay) {
      if (q.result === 'win') toast(`🗡 Hạ ${q.name}${rw && rw.gold ? `: +${fmt(rw.gold)} vàng` : ''}. Bấm 📜 xem lại trận.`);
      else if (q.result === 'lose') toast(`🗡 Gục ngã trước ${q.name}. Bấm 📜 xem lại trận.`, true);
      else toast(`🗡 Trận đồ sát với ${q.name} kết thúc.`);
      return;
    }
    if (q.result === 'win' && rw) {
      const loot = (rw.gear || []).length + Object.keys(rw.items || {}).length;
      toast(`⚡ Hạ ${q.name}: +${fmt(rw.xp)} EXP, +${fmt(rw.gold)} vàng${loot ? `, ${loot} món rơi` : ''}${rw.trashed ? `, 🗑 hủy ${rw.trashed} món` : ''}`);
    } else if (q.result === 'lose') toast(`⚡ Gục ngã trước ${q.name}. Bấm 📜 xem lại trận.`, true);
    else toast(`⚡ Trận với ${q.name} kết thúc.`);
  }
  // đánh người (đồ sát, Võ Đường): nhịp hiệu ứng chậm, đối thủ vung đòn / dùng kỹ năng về phía mình
  const pvpFx = (b) => { const e = b.encounter || {}; return e.slay != null || !!e.training || !!e.pole; };
  // hiệu ứng trận (js/fx.js) như màn trận, bám vào quái / mình trên bản đồ: dựng từ các dòng nhật ký mới của lượt
  function quickFx(b, prev) {
    const log = b.log || [];
    const fresh = freshLines(prev.log, log);
    const ev = [];
    // đánh người: đòn của mình trúng hẳn rồi đối thủ mới vung chiêu đánh trả (không dồn sát nhau)
    const pvp = !!prev.slay, GAP = pvp ? 650 : 380, WIND = pvp ? 480 : 300;
    let delay = 0, lag = 0;
    const swings = []; // hình LPC ra đòn (mình / đối thủ người) theo nhịp hiệu ứng
    for (const l of fresh) {
      if (l.who === 'me') {
        const k = l.act && mySkills().find((x) => x.name === l.act);
        // hình LPC ra đòn đúng kiểu vũ khí (DECISIONS "Hình nhân vật LPC")
        if (l.miss || l.dmg != null) swings.push([Map_.heroSwing, delay]);
        if (l.miss) ev.push({ type: 'miss', delay });
        else if (l.heal != null && !l.potion && k) ev.push({ type: 'buff', element: k.element, heal: true, delay });
        else if (l.dmg != null && !l.dot) ev.push(k ? { type: 'skill', element: k.element, variant: fxVariant(k), crit: !!l.crit, dragon: k.fx === 'dragons', delay } : { type: 'attack', cls: P.cls, crit: !!l.crit, delay });
        else if (k && l.dmg == null && l.heal == null) ev.push({ type: 'buff', element: k.element, heal: false, delay });
        delay += GAP;
      } else if (l.who === 'foe' && pvp && (l.miss || l.dmg != null) && !l.dot) swings.push([Map_.foeSwing, delay]);
      if (l.who === 'foe' && l.dmg > 0 && !l.dot) {
        const fs = pvp && foeSkillFx(l, delay);
        if (fs) { ev.push(fs); delay += WIND; }
        ev.push({ type: 'hurt', crit: l.dmg > (P.view.derived.maxHp || 1) * 0.25, element: l.el, delay });
        delay += GAP;
      }
    }
    if (b.over && !prev.over && b.result === 'win') {
      ev.push({ type: 'kill', delay: delay + 120 });
      const items = lootFx(b.reward);
      if (items.length) ev.push({ type: 'loot', delay: delay + 650, items });
      dropBeams(items);
    }
    if (!ev.length) { swings.forEach(([f, d]) => f(d)); return; }
    // đánh người: lượt mới tới khi hiệu ứng lượt trước chưa xong thì xếp hàng phía sau (tối đa trễ ~1,5 giây, quá thì
    // bỏ phần trễ để hình không tụt quá xa so với máu thật)
    if (pvp) {
      const now = performance.now(), wait = Math.max(0, fxBusyUntil - now);
      lag = wait > 1500 ? 0 : wait;
      ev.forEach((e) => { e.delay = (e.delay || 0) + lag; });
      fxBusyUntil = now + lag + delay;
    }
    swings.forEach(([f, d]) => f(d + lag));
    BattleFx.run(ev, () => Map_.fightSpots());
  }
  let fxBusyUntil = 0;
  let trainBump = false; // vừa đi đụng hình nhân Võ Đường (dừng đường đi, đánh luôn)
  // Người chơi trên bản đồ: bảng chọn (nhiều người / có quái cùng ô) và menu một người (Hồ sơ, Giao dịch, Tổ đội, Đồ sát)
  let pickUi = null;
  const pickPerson = (id) => Map_.players().find((o) => o.id === id);
  // người `o` là đối thủ trong sự kiện đang đánh: Hỗn Chiến Thành (ai cũng là đối thủ), Công Thành Chiến (bang khác)
  function warFoe(o) {
    const ev = (WORLD.maps[P.pos.map] || {}).event;
    if (ev === 'chaos_castle') return !!(P.view.cc && P.view.cc.phase === 'fight');
    if (ev === 'castle_siege') return !!(P.view.cs && P.view.cs.phase === 'fight' && P.guild && o.tag && o.tag !== P.guild.tag);
    return false;
  }
  function slayWhy(o) {
    if (RULES.slay.safe.includes(P.pos.map)) return 'Vùng an toàn';
    if (onArena() && !(bm && bm.open)) return 'Chỉ khi Huyết Nguyệt mọc';
    if (P.level < RULES.slay.minLevel) return `Cần cấp ${RULES.slay.minLevel}`;
    if (o.level < RULES.slay.minLevel) return `Dưới cấp ${RULES.slay.minLevel}`;
    if (o.safe) return 'Đang được bảo vệ';
    if (o.duel) return 'Đang đồ sát người khác';
    return '';
  }
  function viewPick() {
    if (!pickUi || !P || P.pos.map === undefined) return '';
    const rel = { party: party ? party.members.map((x) => x.id) : [], tag: P.guild && P.guild.tag, enemy: P.guild && P.guild.war && P.guild.war.enemy && P.guild.war.enemy.tag };
    const who = (o) => `<img class="sprite sm" ${window.Doll.src(o.look)} alt=""><div class="grow"><div class="name" style="color:${window.HLLogic.nameColor(o, rel)}">${o.tag ? `[${esc(o.tag)}] ` : ''}${esc(o.name)}${o.red ? ' 🔴' : ''}${o.safe ? ' 🛡' : ''}${o.duel ? ' ⚔' : ''}</div>
      <div class="small muted">${CLASSES[o.cls] ? CLASSES[o.cls].name : ''} · ${o.rebirths ? `CS ${o.rebirths} · ` : ''}Cấp ${o.level}</div></div>`;
    const o = pickUi.sel != null ? pickPerson(pickUi.sel) : null;
    if (o) {
      const inParty = party && party.members.some((x) => x.id === o.id);
      const canInvite = !inParty && (!party || party.leader === Net.userId) && (!party || party.members.length < party.max);
      const why = slayWhy(o), q = quickOn();
      return `<div class="card pick-pop" role="dialog" aria-label="${esc(o.name)}"><div class="row people-row">${who(o)}<button class="btn small-btn" data-act="pick-close" aria-label="Đóng">✕</button></div>
        <div class="btn-row"><button class="btn small-btn" data-act="profile" data-uid="${o.id}">Hồ sơ</button>
          <button class="btn small-btn" data-act="trade-op" data-op="request" data-uid="${o.id}">🤝 Giao dịch</button>
          ${canInvite ? `<button class="btn small-btn" data-act="party-invite" data-uid="${o.id}">Mời tổ đội</button>` : ''}
          <button class="btn small-btn" data-act="duel-op" data-op="invite" data-uid="${o.id}" title="Người kia nhận thì đấu trực tiếp (không mất vàng, đổi điểm đấu trường)">⚔ Đấu trực tiếp</button>
          <button class="btn small-btn danger" data-act="pick-slay" data-uid="${o.id}" ${why ? 'disabled' : ''} title="${q ? 'Trong tầm thì đánh ngay, server đánh theo combo ⚡ (ở lại bản đồ)' : 'Trong tầm thì mở trận ngay, xa thì chạy lại gần'}">${q ? '🗡⚡ Đồ sát nhanh' : '🗡 Đồ sát'}</button></div>
        ${why ? `<p class="small muted">${why}</p>` : ''}</div>`;
    }
    const list = pickUi.people.map(pickPerson).filter(Boolean);
    return `<div class="card pick-pop" role="dialog" aria-label="Chọn"><div class="row"><b class="grow">Chọn ở ô này</b><button class="btn small-btn" data-act="pick-close" aria-label="Đóng">✕</button></div>
      <div class="list">${pickUi.mob ? `<button class="item" data-act="pick-mob">⚔ <span class="grow">Đánh ${esc(pickUi.mob.name)}</span><span class="small muted">›</span></button>` : ''}
      ${list.map((x) => `<button class="item people-row" data-act="pick-sel" data-uid="${x.id}">${who(x)}<span class="small muted">›</span></button>`).join('')}</div></div>`;
  }
  // 🗡 Đồ sát từ bản đồ / tab Quanh đây: trong tầm cánh (P.view.reach) ô thì đánh ngay (không cần chạy sát bên); xa hơn thì chạy
  // lại gần cho vào tầm rồi mở trận; đang bật ⚡ thì server đánh theo combo
  async function pickSlay(uid) {
    const o = pickPerson(uid);
    pickUi = null;
    if (!o) { toast('Người này không còn ở bản đồ này.', true); render(); return; }
    const reach = myReach(), far = (t) => Math.max(Math.abs(t.x - P.pos.x), Math.abs(t.y - P.pos.y)) > reach;
    if (far(o)) {
      // ở xa: sang bản đồ, báo đang chạy tới, bám theo người kia (họ di chuyển thì đổi đích), vào tầm thì đánh
      if (tab !== 'map') goTab('map');
      toast(`🏃 Đang chạy tới ${o.name}… (vào trong ${reach} ô thì đánh)`);
      let dest = null, stuck = 0;
      for (let i = 0; i < 200; i++) {
        const t = pickPerson(uid);
        if (!P || P.battle) break;
        if (!t) { toast(`${o.name} đã rời bản đồ.`, true); return; }
        if (!far(t)) break;
        if (!walk || !dest || dest.x !== t.x || dest.y !== t.y) {
          if (!Map_.nextStep(P, t.x, t.y)) { if (++stuck > 3) { toast(`Không tìm được đường tới ${o.name}.`, true); return; } }
          else { stuck = 0; dest = { x: t.x, y: t.y }; walkTo(t.x, t.y); }
        }
        await new Promise((ok) => setTimeout(ok, 200));
      }
      walk = null;
      const t = pickPerson(uid);
      if (!t || far(t)) { if (P && !P.battle) toast(`Chưa tới được gần ${o.name}.`, true); return; }
    }
    if (P && !P.battle) slay(uid);
  }
  function viewQuickLog() {
    const l = quickLast.log || [];
    return `<div class="card quick-log" role="dialog" aria-label="Nhật ký trận vừa xong"><div class="row"><h3 class="grow">📜 ${esc(quickLast.name)}</h3><button class="btn small-btn" data-act="quick-log">Đóng</button></div>
      <div class="log">${l.map((x, i) => logLine(x, l[i - 1])).join('')}</div></div>`;
  }
  // 🎮 Đánh tay trên bản đồ (DECISIONS "Ba chế độ đánh"): cột nút tròn sát mép phải bản đồ (cỡ như nút chat / ⤢): đòn thường,
  // bộ kỹ năng (tối đa 5), máu, mana, chạy; bấm như ở màn trận (cùng lệnh), hiệu ứng vẽ trên bản đồ như ⚡
  function viewHandBar() {
    const b = P && P.battle;
    if (!b || !handFight()) return '<div id="hand-bar" hidden></div>';
    // trận đã xong (thường tự rời sau chưa tới 1 giây): nút Rời dự phòng, vd lệnh rời gửi lúc mất mạng bị lạc
    if (b.over) return `<div id="hand-bar" class="hand-bar" role="toolbar" aria-label="Đánh tay"><button class="hand-btn main" data-act="leave" title="Rời trận" aria-label="Rời trận">${icon('walk')}</button></div>`;
    const d = P.view.derived, m = b.monster || {};
    const slay = b.live && b.encounter ? b.encounter : null;
    const wait = slay && !slay.mine;
    const cd = (id) => { const c = (b.cds || []).find((x) => x.id === id); return c ? c.turns : 0; };
    const fxs = b.effects || { player: [] };
    const dotted = (fxs.player || []).some((e) => ['poison', 'burn', 'bleed'].includes(e.id));
    const pots = ['potion_s', 'potion_m', 'potion_l'].reduce((s, id) => s + (P.inv[id] || 0), 0);
    const manas = ['mana_s', 'mana_m', 'mana_l'].reduce((s, id) => s + (P.inv[id] || 0), 0);
    const btn = (act, inner, title, off, extra = '') => `<button class="hand-btn${extra}" data-act="${act}" ${off ? 'disabled' : ''} title="${esc(title)}" aria-label="${esc(title)}">${inner}</button>`;
    const sk = mySkills().slice(0, 5).map((k) => {
      const kmp = skillMp(k), c = cd(k.id), vs = elVs(k.element, m.element);
      return `<button class="hand-btn${vs > 0 ? ' el-strong' : vs < 0 ? ' el-weak' : ''}" data-act="skill" data-skill="${k.id}" ${c || (P.mp || 0) < kmp || wait ? 'disabled' : ''} title="${esc(k.name)} · ${kmp} MP${c ? ` · chờ ${c} lượt` : ''}" aria-label="${esc(k.name)}">${icon(k.icon)}${c ? `<span class="hand-cd">${c}</span>` : ''}</button>`;
    }).join('');
    return `<div id="hand-bar" class="hand-bar" role="toolbar" aria-label="Đánh tay">${slay ? `<span class="hand-turn ${slay.mine ? 'mine' : ''}">${slay.mine ? 'Lượt bạn' : 'Lượt họ'}</span>` : ''}
      ${btn('attack', icon('broadsword'), 'Tấn công', wait, ' main')}${sk}
      ${btn('potion', `${icon('health-potion')}<span class="hand-n">${pots}</span>`, 'Uống máu', !pots || wait || (P.hp >= d.maxHp && !dotted))}
      ${btn('mana', `${icon('magic-potion')}<span class="hand-n">${manas}</span>`, 'Uống mana', !manas || wait || (P.mp || 0) >= d.maxMp)}
      ${btn('flee', icon('walk'), slay ? (slay.duel ? 'Bỏ chạy: tính thua' : 'Bỏ chạy: tính như gục ngã') : 'Bỏ chạy', wait)}</div>`;
  }
  // 🎮: vào trận là tự dùng kỹ năng số 1 (đủ MP, hết hồi chiêu; không thì đòn thường), đồ sát thì chờ tới lượt mình; trận xong
  // thì tự rời (kết quả hiện ở thông báo như ⚡)
  // `handLeaving`: lúc đã gửi rời (0 = chưa); trận vẫn còn sau 5 giây (lệnh lạc khi mất mạng, kết nối lại) thì gửi lại
  let handFired = false, handLeaving = 0;
  function handTick() {
    const b = P && P.battle;
    if (!b) { handFired = false; handLeaving = 0; return; }
    if (!handFight()) return;
    if (b.over) {
      if (!handLeaving || Date.now() - handLeaving > 5000) {
        handLeaving = Date.now();
        setTimeout(() => { if (P && P.battle && P.battle.over && handFight() && !busy) sendCommand({ act: 'leave' }); }, 900);
        setTimeout(handTick, 5200);
      }
      return;
    }
    if (busy) { setTimeout(handTick, 150); return; }
    if (handFired) return;
    const slay = b.live && b.encounter ? b.encounter : null;
    if (slay && !slay.mine) return;
    handFired = true;
    const k = mySkills()[0];
    const ok = k && !((b.cds || []).find((x) => x.id === k.id)) && (P.mp || 0) >= skillMp(k);
    sendCommand(ok ? { act: 'skill', skill: k.id } : { act: 'attack' });
  }
  // nút ⚡ / 🗑 / 📜 nằm chung hàng với 🤖 Tự đánh (không thêm hàng, bản đồ không bị thấp đi)
  function quickBtns() {
    const on = quickOn(), steps = comboSteps();
    const combo = steps.length ? steps.map((x) => stepName(x)).join(' → ') : 'theo bộ kỹ năng';
    const md = fightMode(), [ic, nm] = FIGHT_MODES[md];
    const menu = modeMenu ? `<div class="mode-menu" role="menu" aria-label="Chế độ đánh">${Object.entries(FIGHT_MODES).map(([k, [i, n, d]]) => `<button class="mode-opt ${k === md ? 'on' : ''}" role="menuitemradio" aria-checked="${k === md}" data-act="fight-mode" data-mode="${k}"><b>${i} ${n}</b><span class="small muted">${d}${k === 'quick' ? ` Combo: ${esc(combo)}.` : ''}</span></button>`).join('')}</div>` : '';
    return `<span class="mode-wrap"><button class="btn small-btn ${on || md === 'hand' ? 'primary' : ''}" data-act="quick-toggle" aria-expanded="${modeMenu}" aria-label="Chế độ đánh: ${nm}" title="Chế độ đánh: ${ic} ${nm} (bấm để chọn ⚡ Đánh nhanh / 🎮 Đánh tay trên bản đồ / 📋 Mở bảng kỹ năng)">${ic}</button>${menu}</span>`;
  }
  function quickTail() {
    const f = lootFilterOn();
    return `<button class="btn small-btn ${f ? 'primary' : ''}" data-act="quick-filter" aria-pressed="${f}" title="Tự hủy đồ rơi: ${f ? 'đang bật' : 'đang tắt'} (bấm để chỉnh)">🗑</button>${quickLast ? `<button class="btn small-btn" data-act="quick-log" aria-expanded="${quickLogOpen}" title="Xem nhật ký trận đánh nhanh vừa xong">📜</button>` : ''}`;
  }
  // khóa trạng thái thanh: đổi thì vẽ lại cả thanh (đang rảnh mà không đổi thì giữ nguyên, không đóng ô đang chọn)
  const autoBarKey = () => JSON.stringify([!!P.auto, mapFight(), quickOn(), handOn(), modeMenu, lootFilterOn(), !!quickLast, quickLogOpen, comboSteps().map((x) => x.id), autoUi.open, !!comboEdit]);
  // Menu → Kỹ năng: sắp combo (danh sách ưu tiên, tối đa QUICK.max_steps bước)
  function comboRows() {
    const set = mySkills(), steps = comboEdit || comboSteps();
    // chỉ chọn được kỹ năng đang mang (server chỉ đánh được bộ kỹ năng); kỹ năng đã mở mà chưa mang hiện mờ để biết đổi ở đâu
    const ids = set.map((k) => k.id), open = P.view.skillsOpen || [];
    const rest = allSkills().filter((k) => open.includes(k.id) && !ids.includes(k.id));
    const opts = (cur) => [['attack', 'Đòn thường'], ...set.map((k) => [k.id, k.name])].map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('') +
      (rest.length ? `<optgroup label="Chưa mang (đổi ở ⚙ Bộ kỹ năng)">${rest.map((k) => `<option disabled>${esc(k.name)}</option>`).join('')}</optgroup>` : '');
    const hint = `<p class="small muted">Chọn được đòn thường + ${set.length} kỹ năng đang mang (bộ kỹ năng tối đa ${(RULES.towerSkills || {}).loadout || 4}). Kỹ năng khác: đổi ở Menu → Kỹ năng → ⚙ Bộ kỹ năng.</p>`;
    if (!steps.length) return '';
    return hint + steps.map((x, i) => `<div class="btn-row combo-step"><span class="tag">${i + 1}</span>
        <select data-combo-id="${i}" aria-label="Bước ${i + 1}">${opts(x.id)}</select>
        ${isBuffSkill(x.id) ? `<label class="small"><input type="checkbox" data-combo-once="${i}" ${x.once ? 'checked' : ''}> chỉ khi chưa có hiệu ứng</label>` : ''}
        <button class="btn small-btn" data-act="combo-up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Lên">↑</button>
        <button class="btn small-btn" data-act="combo-rm" data-i="${i}" aria-label="Bỏ bước ${i + 1}">✕</button></div>`).join('');
  }
  function viewCombo() {
    const steps = comboEdit || comboSteps(), rows = comboRows();
    return `<div class="card" id="combo-card"><h3>⚡ Combo đánh nhanh</h3>
      <p class="small muted">Bật ⚡ Đánh nhanh ở bản đồ rồi bấm quái: nhân vật tự đánh hết trận theo combo. Mỗi lượt dùng <b>bước đầu tiên dùng được</b> (bước còn hồi chiêu / thiếu MP thì bỏ qua), không bước nào dùng được thì đánh thường. Hết vòng thì quay lại bước 1 (kỹ năng hồi chiêu xong là dùng lại). Tự uống bình theo ngưỡng % của Tự đánh; kỹ năng sẵn sàng mà chỉ thiếu MP thì uống mana. <b>Đòn thường nên để cuối</b>: đặt trên kỹ năng thì các bước bên dưới không bao giờ tới lượt.</p>
      ${rows}
      <div class="btn-row"><button class="btn small-btn" data-act="combo-add" ${steps.length >= QUICK.max_steps ? 'disabled' : ''}>+ Thêm bước</button>
        <button class="btn small-btn" data-act="combo-reset">Theo bộ kỹ năng</button>
        <button class="btn small-btn primary" data-act="combo-save" ${comboEdit ? '' : 'disabled'}>Lưu combo</button></div></div>`;
  }

  // Thanh dưới bản đồ (một hàng): 🤖 Tự đánh và ⚡ Đánh nhanh là hai nút bật / tắt (sáng khi bật), dòng trạng thái, 🗑 📜 ⚙.
  // ⚙: cài đặt của cả hai, mỗi tính năng một nút 💾 Lưu (bật / tắt bằng nút trên thanh, dùng cài đặt đã lưu).
  function viewAuto() {
    syncAutoUi();
    const am = P.view.autoMap || { ok: false, kinds: [] };
    const a = P.auto, fight = mapFight(), on = !!a || fight;
    let text;
    if (fight && slayFight()) {
      const m = P.battle.monster, e = P.battle.encounter;
      text = `🗡 Đồ sát <b>${esc(m.name)}</b> · ❤ ${Math.max(0, Math.round((m.hp * 100) / Math.max(1, m.maxHp)))}% · ${P.battle.over ? 'xong' : e.mine ? 'lượt bạn' : 'lượt họ'}`;
    } else if (fight) {
      const m = P.battle.monster;
      text = `${a ? `🤖 đã hạ <b class="num">${fmt(autoKills())}</b> · ` : ''}${handFight() ? '🎮' : '⚡'} Đang đánh <b>${esc(m.name)}</b> · ❤ ${Math.max(0, Math.round((m.hp * 100) / Math.max(1, m.maxHp)))}%`;
    } else if (a) text = `🤖 ${esc(autoTargetName(a))} · đã hạ <b class="num">${fmt(autoKills())}</b> · ${esc(autoRangeLabel(a.range))}`;
    // B6: bản đồ an toàn không có quái (Làng…): ẩn cả thanh; bản đồ đồ sát được vẫn giữ thanh (chọn kiểu đánh) (DECISIONS "Giao diện B1–B8")
    else if (!am.ok && RULES.slay.safe.includes(P.pos.map)) return `<div class="auto-bar" id="auto-bar" data-key="${esc(autoBarKey())}" hidden></div>`;
    else if (!am.ok) text = '🤖 Bản đồ này không có quái để tự đánh.';
    else text = `${esc(autoTargetName(autoUi).replace(/^./, (c) => c.toUpperCase()))} · ${esc(autoRangeLabel(autoUi.range))} · máu dưới ${autoUi.hp}%`;
    return `<div class="auto-bar ${on ? 'on' : ''}" id="auto-bar" data-key="${esc(autoBarKey())}">
        <button class="btn small-btn ${a ? 'primary' : ''}" data-act="auto-toggle" aria-pressed="${!!a}" aria-label="Tự đánh" title="🤖 Tự đánh ${a ? 'đang bật (bấm để tắt)' : 'đang tắt (bấm để bật theo cài đặt đã lưu)'}" ${!a && !am.ok ? 'disabled' : ''}>🤖</button>${quickBtns()}
        ${on ? '<span class="auto-dot" aria-hidden="true"></span>' : ''}<span class="grow small ${on ? '' : 'muted'}" id="auto-stat">${text}</span>
        ${fight && !a ? '<button class="btn small-btn" data-act="quick-manual" aria-label="Đánh tay" title="✋ Đánh tay: cầm lại trận này">✋</button>' : ''}
        ${fight ? '' : quickTail()}<button class="btn small-btn" data-act="auto-set" aria-expanded="${autoUi.open}" title="Cài đặt tự đánh / đánh nhanh">⚙</button>
        ${autoUi.open ? viewAutoSettings(am) : ''}</div>`;
  }

  function viewAutoSettings(am) {
    if (!['all', 'level'].includes(autoUi.target) && !am.kinds.some((k) => k.id === autoUi.target)) autoUi.target = 'all';
    const opt = (v, cur, label) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
    const pcts = (lo, hi, cur) => { const o = []; for (let v = lo; v <= hi; v += 10) o.push(opt(v, cur, `${v}%`)); return o.join(''); };
    const keepLabel = (k) => (k === 'opt' ? `Từ ${AUTO.keep_opt_min || 2} dòng cộng thêm` : AUTO_KEEP[k] || k);
    const keeps = autoUi.loot === 'pick' ? `<fieldset class="auto-keep"><legend class="small">Giữ lại</legend>${(AUTO.keep || []).map((k) => `<label class="small"><input type="checkbox" data-auto-keep="${k}" ${autoUi.keep.includes(k) ? 'checked' : ''}> ${esc(keepLabel(k))}</label>`).join('')}
        <p class="small muted">Ngọc luôn giữ. Trang bị không thuộc loại nào được chọn bị hủy ngay sau trận; bỏ chọn Nguyên liệu thì nguyên liệu bị hủy ngay lúc rơi.</p></fieldset>` : '';
    const steps = comboEdit || comboSteps();
    return `<div class="auto-set" role="dialog" aria-label="Cài đặt tự đánh và đánh nhanh">
        <div class="auto-set-head"><b>⚙ Tự đánh &amp; Đánh nhanh</b><button class="btn small-btn" data-act="auto-set">Đóng</button></div>
        <h4 class="set-sec">🤖 Tự đánh <span class="small muted">(${P.auto ? 'đang bật' : 'đang tắt'}; bật / tắt bằng nút 🤖)</span></h4>
        <label class="small wide">Đánh <select data-auto="target">${opt('all', autoUi.target, 'Tất cả quái')}${opt('level', autoUi.target, 'Quái không cao hơn mình (≤ cấp + 1)')}${am.kinds.map((k) => opt(k.id, autoUi.target, `${k.name} (cấp ${k.level})`)).join('')}</select></label>
        <label class="small wide">Phạm vi săn <select data-auto="range">${(AUTO.range_options || [0]).map((r) => opt(r, autoUi.range, autoRangeLabel(r))).join('')}</select></label>
        <label class="small wide">Kỹ năng <select data-auto="skills">${(AUTO.skills || ['all']).map((k) => opt(k, autoUi.skills, AUTO_SKILLS[k] || k)).join('')}</select></label>
        <label class="small wide">Đồ rơi <select data-auto="loot">${opt('all', autoUi.loot, 'Giữ hết')}${opt('pick', autoUi.loot, 'Chỉ giữ loại đã chọn')}</select></label>
        ${keeps}
        <p class="small muted">${autoUi.range ? `Chỉ đánh quái trong ${autoUi.range} ô quanh chỗ bật; hết quái thì quay về chỗ đó đứng chờ. ` : ''}Bật cả ⚡ thì tự đánh theo combo và ở lại bản đồ (không mở bảng đánh quái). Tự tắt khi hết bình máu, có người tên đỏ, bị đồ sát, gục ngã, rời bản đồ.</p>
        <h4 class="set-sec">Chung cho cả hai</h4>
        <label class="small">Uống máu khi dưới <select data-auto="hp">${pcts(10, 90, autoUi.hp)}</select></label>
        <label class="small">Uống mana khi dưới <select data-auto="mp">${pcts(0, 90, autoUi.mp)}</select></label>
        <div class="btn-row wide"><button class="btn small-btn" data-act="auto-reset">Về mặc định</button><button class="btn small-btn primary" data-act="auto-save">💾 Lưu tự đánh</button></div>
        <h4 class="set-sec">⚡ Đánh nhanh <span class="small muted">(${quickOn() ? 'đang bật' : 'đang tắt'}; bật / tắt bằng nút ⚡)</span></h4>
        <p class="small muted">Bấm quái là tự đánh hết trận theo combo, ở lại bản đồ. Mỗi lượt dùng bước đầu tiên dùng được; không có bước nào thì dùng bộ kỹ năng.</p>
        <div class="wide combo-in-set">${comboRows()}</div>
        <div class="btn-row wide"><button class="btn small-btn" data-act="combo-add" ${steps.length >= QUICK.max_steps ? 'disabled' : ''}>+ Thêm bước</button><button class="btn small-btn" data-act="combo-reset">Theo bộ kỹ năng</button>
          <button class="btn small-btn primary" data-act="quick-save">💾 Lưu đánh nhanh</button></div>
      </div>`;
  }

  // ---------- Tổ đội ----------
  // Tổ đội trên bản đồ (anh yêu cầu: gọn một hàng như dải Pháp Trường, không làm bản đồ nhỏ đi): 👥 n/max, mỗi thành
  // viên một ô (tên + vạch máu mảnh, ★ đội trưởng), 👁 xem thành viên (bảng nổi đè lên bản đồ, không đẩy bố cục), 🚪 rời
  let partyOpen = false;
  function viewParty() {
    if (!party) { partyOpen = false; return '<div id="party-card" hidden></div>'; }
    const lead = party.leader === Net.userId;
    const pct = (m) => Math.max(0, Math.min(100, Math.round((m.hp / Math.max(m.maxHp, 1)) * 100)));
    const pills = party.members.map((m) => `<span class="pt-pill${m.id === Net.userId ? ' me' : ''}" title="${esc(m.name)} · Cấp ${m.level} · ${fmt(m.hp)} / ${fmt(m.maxHp)}"><span class="pt-nm">${m.id === party.leader ? '★' : ''}${esc(m.name)}</span><span class="pt-hp"><i style="width:${pct(m)}%"></i></span></span>`).join('');
    const list = !partyOpen ? '' : `<div class="pt-pop" role="dialog" aria-label="Thành viên tổ đội">
      ${party.members.map((m) => `<div class="party-member"><span class="grow">${m.id === party.leader ? '★ ' : ''}${esc(m.name)} <span class="small muted">Cấp ${m.level} · ${esc(mapName(m.map))}</span></span>
        ${lead && m.id !== Net.userId ? `<button class="btn small-btn" data-act="party-kick" data-uid="${m.id}">Mời ra</button>` : ''}
        ${bar('hp', m.hp, m.maxHp, `${fmt(m.hp)} / ${fmt(m.maxHp)}`)}</div>`).join('')}
      <p class="small muted">Chạm vào con quái đồng đội đang đánh để vào đánh cùng.</p></div>`;
    return `<div class="party-bar" id="party-card">
      <span class="pt-n" aria-label="Tổ đội ${party.members.length} trên ${party.max}">👥 <b class="num">${party.members.length}/${party.max}</b></span>
      <span class="pt-pills">${pills}</span>
      <button class="btn small-btn${partyOpen ? ' primary' : ''}" data-act="party-view" aria-pressed="${partyOpen}" title="Xem thành viên" aria-label="Xem thành viên tổ đội">👁</button>
      <button class="btn small-btn" data-act="party-leave" title="Rời tổ đội" aria-label="Rời tổ đội">🚪</button>
      ${list}</div>`;
  }

  async function partyOp(op, payload) {
    try {
      const r = await Net.party(op, payload);
      party = r.party;
      if (op === 'invite') toast('Đã gửi lời mời.');
      if (op === 'accept') toast('Đã vào tổ đội.');
      if (op === 'leave') { toast('Đã rời tổ đội.'); if (chatTo === 'party') chatTo = 'world'; }
    } catch (e) { toast(e.msg, true); }
    dialog = null;
    render();
  }

  // Phase 13: chạm tên trong danh sách 👫 (hoặc "Hồ sơ" ở tab Nhân vật) mở hồ sơ đầy đủ
  async function openPlayer(o) {
    profileUi = { open: true, info: null };
    walk = null;
    render();
    try { profileUi = { open: true, info: await Net.inspect(o.id) }; } catch (e) { toast(e.msg, true); profileUi = { open: false, info: null }; }
    render(); const v = $('#view'); if (v) v.scrollTop = 0;
  }

  // ---------- Người trong bản đồ (Phase 13) ----------
  const others = () => (P && !P.battle ? Map_.players() : []);
  function peopleDot() { const n = others().length; return n ? `<span class="points-dot">${n}</span>` : ''; }
  let peopleCount = -1;
  function refreshPeopleDot() {
    const n = others().length;
    if (n === peopleCount) return;
    peopleCount = n;
    const b = $('#tabs [data-tab="people"] span:last-child');
    if (b) { const d = b.querySelector('.points-dot'); if (d) d.remove(); if (n) b.insertAdjacentHTML('beforeend', `<span class="points-dot">${n}</span>`); }
    if (tab === 'people' && !profileUi.open && !trade) render();
  }
  // Quanh đây có 2 tab: người cùng bản đồ / mọi người đang online (tải từ server khi mở, nút ↻ tải lại)
  let peopleTab = 'here', onlineList = null, onlineAt = 0;
  function loadOnline(force) {
    if (!force && onlineList && Date.now() - onlineAt < 15000) return;
    onlineAt = Date.now();
    Net.online().then((r) => { onlineList = r; if (tab === 'people' && peopleTab === 'online' && !profileUi.open) render(); }, (e) => toast(e.msg, true));
  }
  function peopleRow(o, here) {
    const rel = { party: party ? party.members.map((x) => x.id) : [], tag: P.guild && P.guild.tag, enemy: P.guild && P.guild.war && P.guild.war.enemy && P.guild.war.enemy.tag };
    const inParty = party && party.members.some((x) => x.id === o.id);
    const where = here ? `ô (${o.x}, ${o.y})` : esc(o.map_name || '');
    return `<div class="item people-row"><button class="grow people-main" data-act="profile" data-uid="${o.id}">
        <img class="sprite sm" ${window.Doll.src(o.look)} alt="">
        <div class="grow"><div class="name" style="color:${window.HLLogic.nameColor(o, rel)}">${o.tag ? `[${esc(o.tag)}] ` : ''}${esc(o.name)}${inParty ? ' <span class="small">· Đội</span>' : ''}</div>
          <div class="small muted">${CLASSES[o.cls] ? CLASSES[o.cls].name : ''} · ${o.rebirths ? `Chuyển sinh ${o.rebirths} · ` : ''}Cấp ${o.level} · ${where}${o.red ? ' · 🔴 tên đỏ' : ''}${o.duel ? ' · ⚔ đang đồ sát' : ''}</div></div></button>
        ${here || o.map === P.pos.map ? `<button class="btn small-btn" data-act="people-pin" data-uid="${o.id}" title="Chỉ trên bản đồ" aria-label="Chỉ ${esc(o.name)} trên bản đồ">📍</button>${slayBtn(o)}` : ''}</div>`;
  }
  // nút 🗡 cạnh 📍 ở tab Quanh đây: như Đồ sát trên bản đồ (trong tầm thì đánh ngay, xa thì chạy lại gần)
  function slayBtn(o) {
    const w = pickPerson(o.id) || o, why = slayWhy(w), q = quickOn();
    return `<button class="btn small-btn danger" data-act="pick-slay" data-uid="${o.id}" ${why ? 'disabled' : ''} title="${why || (q ? '🗡⚡ Đồ sát nhanh' : '🗡 Đồ sát')}" aria-label="Đồ sát ${esc(o.name)}">${q ? '🗡⚡' : '🗡'}</button>`;
  }
  function viewPeople() {
    const m = WORLD.maps[P.pos.map] || {};
    const sort = (a, b) => (b.rebirths || 0) - (a.rebirths || 0) || b.level - a.level || a.name.localeCompare(b.name);
    const list = others().slice().sort(sort);
    const on = onlineList ? onlineList.players.filter((o) => o.id !== Net.userId).sort(sort) : null;
    const seg = `<div class="seg" role="tablist"><button class="btn ${peopleTab === 'here' ? 'primary' : ''}" role="tab" aria-selected="${peopleTab === 'here'}" data-act="people-tab" data-t="here">Quanh đây (${list.length})</button><button class="btn ${peopleTab === 'online' ? 'primary' : ''}" role="tab" aria-selected="${peopleTab === 'online'}" data-act="people-tab" data-t="online">🟢 Đang online${on ? ` (${on.length})` : ''}</button></div>`;
    if (peopleTab === 'online') {
      loadOnline(false);
      return `<div class="card">${seg}<div class="row"><h3 class="grow">Đang online</h3><button class="btn small-btn" data-act="people-reload" aria-label="Tải lại">↻</button></div>
        ${!on ? '<p class="small muted">Đang tải…</p>' : on.length ? `<div class="list">${on.map((o) => peopleRow(o, false)).join('')}</div>` : '<p class="small muted">Chỉ có bạn đang online.</p>'}
        <p class="small muted">Chạm tên để xem hồ sơ, giao dịch, kết bạn, thách đấu, ⚔ đấu trực tiếp…; 📍 hiện khi người đó cùng bản đồ với bạn.</p></div>`;
    }
    return `<div class="card">${seg}<div class="row"><h3 class="grow">Quanh đây · ${esc(m.name || '')}</h3><span class="tag">${list.length} người</span></div>
      ${list.length ? `<div class="list">${list.map((o) => peopleRow(o, true)).join('')}</div>` : '<p class="small muted">Chỉ có bạn ở bản đồ này.</p>'}
      <p class="small muted">Chạm tên để xem hồ sơ, giao dịch, kết bạn, thách đấu…; 📍 chỉ người đó trên bản đồ. Bấm vào người trên bản đồ cũng mở được menu.</p></div>`;
  }

  // ---------- Hồ sơ (Phase 13, theo mẫu anh gửi) ----------
  // danh hiệu cạnh tên: 👑 Thiên Hạ Đệ Nhất, ✦ chủ cực (Tứ Cực), danh hiệu thành tựu (bảng người chơi trên bản đồ, hồ sơ)
  function honorTags(o) {
    const pole = o.pole && (window.GAME_DATA.POLES || {})[o.pole];
    return `${o.champ ? '<span class="title-tag champ-tag">👑 Thiên Hạ Đệ Nhất</span> ' : ''}${pole ? `<span class="title-tag" style="color:${esc(pole.color || '#f0cf7a')}">✦ ${esc(pole.title)}</span> ` : ''}${o.title ? `<span class="title-tag">${esc(o.title)}</span>` : ''}`;
  }
  // C5 (DECISIONS "Tính năng C1–C6"): thẻ Nổi bật: thành tựu khó nhất đã đạt, số thành tựu, hạng đấu trường, bang
  function profHighlights(o) {
    const h = o.highlights;
    if (!h) return '';
    const ar = o.arena || {};
    const chips = h.top.map((a) => `<span class="hl-chip" title="${esc(a.name)}">🏅 ${esc(a.title || a.name)}</span>`).join('');
    return `<div class="card prof-hl"><div class="row"><h3 class="grow">Nổi bật</h3><span class="tag gold num">🏅 ${h.done}/${h.total}</span></div>
      ${chips ? `<div class="hl-chips">${chips}</div>` : '<p class="small muted">Chưa đạt thành tựu nào.</p>'}
      ${o.guild ? `<div class="small">🏯 Bang <b>${esc(o.guild.name)}</b> [${esc(o.guild.tag)}]</div>` : ''}
      ${ar.rating != null ? `<div class="small">⚔ Đấu trường: <b class="num">${fmt(ar.rating)}</b> điểm</div>` : ''}</div>`;
  }
  function viewProfile() {
    const o = profileUi.info;
    const head = `<div class="row menu-head"><button class="btn" data-act="profile-close">‹ Quay lại</button><span class="grow"></span></div>`;
    if (!o) return head + '<div class="card"><p class="small muted">Đang tải hồ sơ…</p></div>';
    const pr = o.profile, c = CLASSES[o.cls] || {};
    const kv = (k, v) => `<div class="kv"><span>${k}</span><span class="num">${v}</span></div>`;
    // % cộng thêm từ thú cưng (đã nhân theo cấp thú) và món ăn / đồ uống / ban phước
    const plus = (v) => (v ? ` <span class="up" title="Từ thú cưng${pr.pet ? ` (${esc(pr.pet)} cấp ${pr.pet_lv}: chỉ số cấp 1 × ${(pr.pet_mult || 1).toFixed(2)})` : ''}, món ăn, đồ uống">+${Math.round(v * 100)}%</span>` : '');
    // cùng cách ghi với tab Nhân vật: điểm gốc, phần đồ cộng thêm màu xanh
    const stat = (k, n) => { const s = pr.stats[k]; return kv(n, `<b>${fmt(s.base)}</b>${s.gear ? ` <span class="up">+${fmt(s.gear)}</span>` : ''}`); };
    const day = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '—');
    const xpPct = pr.xp_need ? Math.floor((pr.xp / pr.xp_need) * 1000) / 10 : 100;
    const inParty = party && party.members.some((m) => m.id === o.id);
    const canInvite = !inParty && (!party || party.leader === Net.userId) && (!party || party.members.length < party.max);
    const actions = o.me ? '' : `<div class="card"><h3>Hành động</h3><div class="btn-row">
        ${canInvite ? `<button class="btn" data-act="party-invite" data-uid="${o.id}">Mời tổ đội</button>` : ''}
        <button class="btn" data-act="trade-op" data-op="request" data-uid="${o.id}">🤝 Giao dịch</button>
        <button class="btn" data-act="friend-op" data-op="request" data-uid="${o.id}">👥 Kết bạn</button>
        <button class="btn primary" data-act="pvp_challenge" data-uid="${o.id}">${icon('crossed-swords')} Thách đấu</button>
        ${o.online !== false ? `<button class="btn" data-act="duel-op" data-op="invite" data-uid="${o.id}" title="Người kia nhận thì đấu trực tiếp, luân phiên lượt">⚔ Đấu trực tiếp</button>` : ''}</div>
      ${slayRow(o)}
      <div class="btn-row"><button class="btn small-btn" data-act="${o.blocked ? 'unblock' : 'chat-block'}" data-uid="${o.id}">${o.blocked ? 'Bỏ chặn chat' : 'Chặn chat'}</button></div></div>`;
    // hành động (tổ đội, giao dịch, thách đấu, đồ sát…) lên đầu hồ sơ cho dễ bấm
    return `${head}
      ${actions}
      <div class="card prof-head">
        <div class="prof-tags">${honorTags(o)}</div>
        <h2 class="display" ${pr.red_s ? 'style="color:#ff3b3b"' : ''}>${o.guild ? `<span class="guild-tag">[${esc(o.guild.tag)}]</span> ` : ''}${esc(o.name)}</h2>
        ${pr.red_s ? `<div class="small" style="color:#ff3b3b">🔴 Tên đỏ (đồ sát) · còn ${Math.ceil(pr.red_s / 60)} phút · gục mất vàng gấp ${RULES.slay.redMult} lần</div>` : ''}
        ${pr.protect_s ? `<div class="small" style="color:var(--good)">🛡 Được bảo vệ sau khi gục · còn ${pr.protect_s} giây</div>` : ''}
        ${o.guild ? `<div class="small muted">Bang ${esc(o.guild.name)}</div>` : ''}
        <div class="prof-lv">${o.rebirths ? `CS${o.rebirths} · ` : ''}Cấp ${o.level} ${esc(c.name || '')}</div>
        <img class="sprite prof-doll${auraCls(o.look)}" ${window.Doll.src(o.look)} alt="">
        <div class="small muted">${pr.online ? `🟢 Đang online${pr.where ? ` @ ${esc(pr.where)}` : ''}` : `Lần cuối: ${day(pr.last_seen)}`}</div>
      </div>
      ${profHighlights(o)}
      <div class="prof-boxes">
        <div class="prof-box">Hạng: <b>#${pr.rank || '—'}</b></div>
        <div class="prof-box">${esc(c.name || '')}: <b>#${pr.class_rank || '—'}</b></div>
      </div>
      <div class="card">${bar('hp', pr.hp, pr.max_hp, `❤ ${fmt(pr.hp)} / ${fmt(pr.max_hp)}`)}${bar('mp', pr.mp, pr.max_mp, `💧 ${fmt(pr.mp)} / ${fmt(pr.max_mp)}`)}</div>
      <div class="card">
        ${stat('str', 'Sức mạnh')}${stat('agi', 'Nhanh nhẹn')}${stat('vit', 'Thể lực')}${stat('ene', 'Năng lượng')}
        <hr class="sep">
        ${kv('Tấn công', `<b>${fmt(pr.atk_min)} ~ ${fmt(pr.atk_max)}</b>${plus(pr.pct.atk)}`)}
        ${pr.hit_rate != null ? kv('Trúng quái cùng cấp', `${Math.round(pr.hit_rate * 100)}%`) : ''}
        ${kv('Phòng thủ', `<b>${fmt(pr.def)}</b>${plus(pr.pct.def)}`)}
        ${kv('Chí mạng', `${Math.round(pr.crit * 100)}%${pr.crit_mult ? ` ×${pr.crit_mult.toFixed(2)}` : ''}`)}
        ${kv('Né đòn', `${Math.round(pr.dodge * 100)}%`)}
        ${pr.pct.wing_dmg ? kv('Cánh', `+${Math.round(pr.pct.wing_dmg * 100)}% sát thương<br>−${Math.round(pr.pct.wing_absorb * 100)}% nhận`) : ''}
        ${pr.ignore_def ? kv('Bỏ qua phòng thủ', `${Math.round(pr.ignore_def * 100)}%`) : ''}
        ${kv('Máu tối đa', `<b>${fmt(pr.max_hp)}</b>${plus(pr.pct.hp)}${pr.pct.hp_flat ? ` <span class="up" title="Thú cưng">+${fmt(pr.pct.hp_flat)}</span>` : ''}`)}
      </div>
      <div class="card">
        ${kv(`${icon('two-coins')} Vàng`, fmt(pr.gold))}
        ${kv('⭐ Kinh nghiệm', `${fmt(pr.xp)} / ${fmt(pr.xp_need)} (${xpPct}%)`)}
        ${bar('xp', pr.xp, pr.xp_need, '')}
      </div>
      <div class="card"><h3>Trang bị</h3>
        <div class="grid3 prof-equip">${profEquip(pr, o.cls)}</div>
        ${pr.equip.length ? '' : '<p class="small muted" style="text-align:center">Chưa mặc gì.</p>'}
      </div>
      <div class="card">
        ${kv('🐾 Thú cưng', pr.pet ? `${esc(pr.pet)} cấp ${pr.pet_lv} <span class="muted">(${pr.pets} con)</span>` : pr.pets ? `${pr.pets} con` : '—')}
        ${kv('🏪 Đang bán ở chợ', `${pr.market} món`)}
      </div>
      <div class="card">
        ${kv('Nhiệm vụ đã xong', fmt(pr.counts.quests))}
        ${kv('Quái đã hạ', fmt(pr.counts.kills))}
        ${kv('Tháp cao nhất', `Tầng ${pr.counts.tower}`)}
        ${kv('Đồ sát thắng / thua', `${pr.counts.pk_wins} / ${pr.counts.pk_losses}`)}
        ${kv('Gục ngã', fmt(pr.counts.deaths))}
      </div>
      <div class="card small muted">
        ${kv('Lần cuối online', pr.online ? 'Đang online' : day(pr.last_seen))}
        ${kv('Đăng ký', day(pr.registered))}
      </div>`;
  }

  // ---------- Chợ ----------
  async function loadMarket() {
    if (market.loading) return;
    market.loading = true;
    try { market.data = await Net.market(market.q); } catch (e) { toast(e.msg, true); }
    market.loading = false;
    if (npc) render();
  }

  // món hàng: đồ thường (item, count) hoặc đồ riêng từng món (gear)
  function listingRow(l, right, showSeller) {
    const it = l.gear || ITEMS[l.item];
    const g = l.gear;
    const cls = g ? KIND_CLS[g.kind] || '' : '';
    const name = g ? `<span class="${cls}">${esc(l.name)}</span>${g.up ? ` <span class="up-lv">+${g.up}</span>` : ''}` : esc(l.name);
    const detail = g ? itemStat(g) : it.slot === 'material' ? it.desc : itemStat(it);
    // Phase 15h: hiện đủ dòng của món (Excellent, Thần, May mắn / Kỹ năng, dòng cánh) để người mua thấy
    const lines = g ? `${ancLine(g)}${excLines(g)}${luckSkillLines(g)}${woptLine(g)}` : '';
    return `<div class="item">${itemIcon(it, g && g.kind, g && g.up)}<div class="grow">
      <div class="name">${name}${l.count > 1 ? ` <span class="muted num">×${l.count}</span>` : ''}</div>
      <div class="small muted">${detail}${showSeller ? ` · người bán ${esc(l.seller)}` : ''}</div>${lines}</div>${right}</div>`;
  }

  function viewMarket() {
    if (!market.data) { loadMarket(); return '<div class="card"><p class="small muted">Đang tải chợ…</p></div>'; }
    const d = market.data, mine = d.listings.filter((l) => l.mine);
    const others = L.marketFilter(d.listings.filter((l) => !l.mine), market.kind, market.sort);
    const tabs = `<div class="seg">${[['buy', 'Mua'], ['sell', 'Bán'], ['mine', `Hàng của tôi (${mine.length})`]].map(([k, l]) => `<button class="btn ${market.tab === k ? 'primary' : ''}" data-act="market-tab" data-tab2="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (market.tab === 'buy') {
      const opt = (v, t, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
      body = `<form id="market-search" class="chat-form"><input type="text" id="market-q" placeholder="Tìm theo tên" value="${esc(market.q)}"><button class="btn" type="submit">Tìm</button></form>
        <div class="row market-filter">
          <select data-market-kind aria-label="Lọc loại hàng">${[['all', 'Tất cả'], ['gear', 'Trang bị'], ['exc', 'Excellent'], ['anc', 'Đồ Thần'], ['luck', 'May mắn / Kỹ năng'], ['wing', 'Cánh'], ['item', 'Đồ thường, ngọc']].map(([v, t]) => opt(v, t, market.kind)).join('')}</select>
          <select data-market-sort aria-label="Sắp xếp">${[['new', 'Mới nhất'], ['cheap', 'Rẻ nhất'], ['dear', 'Đắt nhất']].map(([v, t]) => opt(v, t, market.sort)).join('')}</select>
        </div>
        ${others.length ? `<div class="list">${others.map((l) => listingRow(l, `<button class="btn ${P.gold >= l.price ? 'primary' : ''}" data-act="market_buy" data-listing="${l.id}" ${P.gold >= l.price ? '' : 'disabled'}>${icon('two-coins')}${fmt(l.price)}</button>`, true)).join('')}</div>` : '<p class="small muted">Chợ chưa có hàng nào.</p>'}`;
    } else if (market.tab === 'mine') {
      body = mine.length ? `<div class="list">${mine.map((l) => listingRow(l, `<div class="market-mine"><span class="num" style="color:var(--gold)">${fmt(l.price)} vàng</span><button class="btn small-btn" data-act="market_cancel" data-listing="${l.id}">Rút về</button></div>`)).join('')}</div>`
        : '<p class="small muted">Bạn chưa rao bán gì.</p>';
    } else {
      const items = Object.keys(P.inv).filter((id) => P.inv[id] > 0).concat(bagGear().filter((id) => !itemOf(id).locked));
      body = items.length ? `<form id="market-sell" class="gift-form">
          ${selSearch('market-sell')}<select name="item" data-sel="market-sell">${items.map((id) => { const it = itemOf(id); return `<option value="${id}">${esc(it.name)}${isGear(id) ? gearTag(id) : ` · có ${P.inv[id]}`}</option>`; }).join('')}</select>
          <div class="btn-row"><label class="small">Số lượng <input type="number" name="count" min="1" value="1"></label>
            <label class="small">Giá <input type="number" name="price" min="1" placeholder="vàng" required></label></div>
          <button class="btn primary" type="submit">Rao bán</button>
          <p class="small muted">Bán được thì tiền gửi vào hộp thư, trừ ${d.fee}% phí chợ. Tối đa ${d.max} món cùng lúc. Đồ đang mặc thì tháo ra trước.</p>
        </form>` : '<p class="small muted">Túi trống.</p>';
    }
    return `<div class="card"><div class="row"><h3 class="grow">Chợ</h3><button class="btn small-btn" data-act="market-reload">Tải lại</button></div>${tabs}${body}</div>`;
  }

  // ---------- Đấu trường ----------
  async function loadArena() {
    try { arena = await Net.arena(); slayHist = (await Net.slayHistory()).history; } catch (e) { /* thử lại lần sau */ }
    if (onMenu('arena')) { const el = $('#arena'), keep = arenaTyping(); if (el) el.outerHTML = viewArena(); keep(); }
  }
  // Ô tìm đối thủ: vẽ lại bảng (trạng thái đổi, tải lại đấu trường) không mất chữ đang gõ, không mất con trỏ
  function arenaTyping() {
    const box = $('#arena-q');
    if (!box || document.activeElement !== box) return () => {};
    const v = box.value, at = box.selectionStart;
    return () => { const b = $('#arena-q'); if (b) { b.value = v; b.focus(); b.setSelectionRange(at, at); } };
  }

  // một dòng đối thủ (gợi ý hoặc kết quả tìm theo tên)
  // bang địch đang chiến tô đỏ như trên bản đồ (chỉ thắng người bang địch ở đây mới ghi điểm chiến bang)
  const arenaRow = (o, left) => {
    const war = P && P.guild && P.guild.war && P.guild.war.enemy, enemy = war && o.tag && o.tag === war.tag;
    const color = window.HLLogic.nameColor(o, { tag: P && P.guild && P.guild.tag, enemy: war && war.tag });
    return `<div class="item"><div class="grow"><div class="name" style="color:${color}">${o.tag ? `[${esc(o.tag)}] ` : ''}${esc(o.name)}${enemy ? ' <span class="small">· ⚔ Bang địch</span>' : ''}</div>
        <div class="small muted">${CLASSES[o.cls] ? CLASSES[o.cls].name : ''} · Cấp ${o.level} · điểm ${o.rating}</div></div>
        <button class="btn" data-act="pvp_challenge" data-uid="${o.user_id}" ${left > 0 ? '' : 'disabled'}>Thách đấu</button></div>`;
  };
  function viewArena() {
    if (!arena) return '<div class="card" id="arena"><h3>Đấu trường</h3><p class="small muted">Đang tải…</p></div>';
    const me = arena.me, left = me.per_day - me.today;
    return `<div class="card" id="arena">
      <div class="row">${icon('crossed-swords', 'lg')}<div class="grow"><h3>Đấu trường</h3>
        <p class="small muted">Đánh với bản sao chỉ số của người chơi khác (họ không cần online). Gục ngã tính như chết (mất vàng, về Làng). Chạm vào người khác trên bản đồ để thách đấu.</p></div>
        <span class="tag gold num">${me.rating}</span></div>
      <p class="small">${me.wins} thắng · ${me.losses} thua · còn ${left} trận hôm nay</p>
      ${me.tier ? `<p class="small muted">Hạng của bạn: <b>${esc(me.tier)}</b>. Chỉ thách đấu người cùng hạng hoặc hạng trên (từ chuyển sinh ${me.min_rebirths} trở lên), không thách nhân vật cùng tài khoản.</p>` : ''}
      <form id="arena-find" class="row" autocomplete="off"><input type="text" id="arena-q" class="grow" maxlength="24" placeholder="Tìm người chơi theo tên…" value="${esc(arenaFind.q)}" aria-label="Tìm người chơi theo tên"><button class="btn" type="submit">Tìm</button></form>
      ${arenaFind.found ? `<div class="list" id="arena-found">${arenaFind.found.map((o) => arenaRow(o, left)).join('') || `<p class="small muted">Không thấy ai tên có "${esc(arenaFind.q)}".</p>`}</div>
        <p class="small muted">Gợi ý theo điểm gần mình:</p>` : ''}
      <div class="list">${arena.suggestions.map((o) => arenaRow(o, left)).join('') || '<p class="small muted">Chưa có đối thủ nào.</p>'}</div>
      ${slayHist ? `<h3>🗡 Đồ sát</h3><p class="small muted">Chạm tên người chơi cùng bản đồ (từ cấp ${RULES.slay.minLevel}, ngoài Làng) rồi bấm Đồ sát: hai bên vào trận ngay, luân phiên lượt ${RULES.slay.turnS} giây. Thua hoặc bỏ chạy là gục ngã; vàng mất chuyển cho người thắng.</p>
        <div class="list" id="pk-history">${slayHist.map((h) => {
          const mine = h.a_id === Net.userId, foe = mine ? h.b_name : h.a_name;
          const res = h.winner_id == null ? '<span class="tag num">Hòa</span>' : h.winner_id === Net.userId ? `<span class="tag good num">+${fmt(h.wager)}</span>` : `<span class="tag bad num">−${fmt(h.wager)}</span>`;
          return `<div class="item"><div class="grow"><div class="name">${esc(foe)}</div><div class="small muted">${h.rounds} lượt · ${new Date(h.at).toLocaleString('vi-VN')}</div></div>${res}</div>`;
        }).join('') || '<p class="small muted">Chưa có trận nào.</p>'}</div>` : ''}
    </div>`;
  }

  // Chat kiểu MU Web (Phase 9, U4): đè lên góc dưới trái bản đồ, tin cũ mờ dần; ô nhập ẩn tới khi bấm Enter / 💬
  // (nút 💬 ở góc dưới phải, chấm đỏ khi có tin mới lúc ô nhập đang đóng).
  let chatOpen = false, chatUnread = false, chatWide = false;
  const chatBtn = () => `<button class="chat-btn" data-act="chat-open" aria-label="${chatOpen ? 'Đóng chat' : 'Mở chat'}">💬${chatUnread && !chatOpen ? '<span class="chat-dot"></span>' : ''}</button>`;
  // Tết: thiệp chúc Tết cho bạn bè (mục cards): chọn mẫu thiệp + câu chúc chọn sẵn, gửi qua Hộp thư
  let tetCardFor = null, tetCardSel = { card: null, wish: 0 };
  function tetCardPicker(f) {
    const T = window.TetFx.info || {}, cards = T.cards || [], wishes = T.greetings || [];
    const card = tetCardSel.card || (cards[0] && cards[0].id);
    return `<div class="card tet-card-pick"><div class="small muted">Gửi thiệp chúc Tết cho <b>${esc(f.name)}</b> (qua Hộp thư, tối đa ${T.cards_daily_max || 10} thiệp mỗi ngày)</div>
      <div class="btn-row">${cards.map((c) => `<button class="btn ${c.id === card ? 'primary' : ''}" data-act="tet-card-pick" data-card="${c.id}" title="${esc(c.name)}">${c.emoji} ${esc(c.name)}</button>`).join('')}</div>
      <label class="field">Lời chúc<select id="tet-card-wish">${wishes.map((w, i) => `<option value="${i}" ${i === tetCardSel.wish ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
      <div class="btn-row"><button class="btn primary" data-act="tet-card-send" data-uid="${f.id}">🧧 Gửi thiệp</button><button class="btn" data-act="tet-card" data-uid="${f.id}">Thôi</button></div></div>`;
  }
  // Tết: biểu tượng Tết chèn nhanh vào ô chat (mục screens)
  const TET_EMO = ['🧧', '🌸', '🌼', '🏮', '🧨', '🎆', '🐐', '🍊', '🎋', '🎇'];
  const tetChatRow = () => (window.TetFx && window.TetFx.feature('screens') ? `<div class="tet-emo-row">${TET_EMO.map((e) => `<button type="button" class="btn small-btn" data-act="chat-emo" data-e="${e}" aria-label="Chèn ${e}">${e}</button>`).join('')}</div>` : '');
  function viewChat() {
    return `<div class="chat-ov ${chatOpen || chatWide ? 'open' : ''}" id="chat-ov">
      ${chatOpen ? `<button class="chat-wide" data-act="chat-wide" aria-label="Xem lịch sử chat">${chatWide ? '▾' : '▴'}</button>` : ''}
      <div class="chat-log" id="chat-log" aria-live="polite">${chats.map(ovLine).join('')}</div>
      ${chatOpen ? `${tetChatRow()}<form id="chat-form" class="chat-form" autocomplete="off">
        ${chatChannels().length > 1 ? `<button type="button" class="btn chat-to ${chatTo !== 'world' ? 'on' : ''}" data-act="chat-to" aria-label="Đổi kênh chat">${{ world: 'Tất cả', guild: 'Bang', party: 'Đội' }[chatTo]}</button>` : ''}
        <input type="text" id="chat-input" maxlength="120" placeholder="${{ world: 'Nói với mọi người…', guild: 'Nói trong bang…', party: 'Nói trong tổ đội…' }[chatTo]}" value="${esc(chatDraft)}" aria-label="Tin nhắn">
        <button class="btn" type="submit">Gửi</button>
      </form>` : ''}
    </div>${chatBtn()}`;
  }
  function toggleChat(on) {
    chatOpen = on; if (on) chatUnread = false; else chatWide = false;
    const ov = $('#chat-ov');
    if (ov) { const b = $('.chat-btn'); if (b) b.remove(); ov.outerHTML = viewChat(); const log = $('#chat-log'); if (log) log.scrollTop = log.scrollHeight; }
    if (on) { const ci = $('#chat-input'); if (ci) ci.focus(); }
  }

  function onChatMessage(m) {
    m._t = Date.now();
    // FX đợt 4: thông báo cả server (ép +11, đồ Thần, Long Vương, trùm, sự kiện): dải chạy ngang đầu màn hình
    if (m.uid === 0) Celebrate.banner(m.text);
    chats.push(m);
    if (chats.length > 50) chats.shift();
    // người nói đang ở cùng bản đồ thì hiện bong bóng trên đầu
    if (P && m.map === P.pos.map) Map_.say(m.uid, m.text);
    if (!chatOpen && m.uid !== Net.userId && !chatUnread) { chatUnread = true; const b = $('.chat-btn'); if (b) b.outerHTML = chatBtn(); }
    const log = $('#chat-log');
    if (log) {
      const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
      log.innerHTML = chats.map(ovLine).join('');
      if (atBottom || m.uid === Net.userId) log.scrollTop = log.scrollHeight;
    }
  }

  async function onChatSubmit() {
    const input = $('#chat-input');
    const text = input.value.trim();
    if (!text) return;
    // V3: /d xóa chat trên máy mình
    if (text === '/d') { chats = []; const log = $('#chat-log'); if (log) log.innerHTML = ''; input.value = ''; chatDraft = ''; toast('Đã xóa chat.'); return; }
    const c = L.parseChat(text, chatTo, friendsUi.data && friendsUi.data.friends);
    if (c.error) { toast(c.error, true); return; }
    try {
      if (c.to === 'whisper') {
        await Net.dm('send', { uid: c.uid, text: c.text });
        toast(`Đã gửi tin riêng cho ${c.name}.`);
      } else await Net.chat(c.text, c.to === 'world' ? null : c.to);
      input.value = ''; chatDraft = '';
    } catch (err) {
      toast(err.msg, true);
    }
  }

  // ---------- Bảng xếp hạng ----------
  async function loadBoard(force) {
    if (!force && board.data && Date.now() - board.at < 30000) return;
    board.at = Date.now();
    try {
      board.data = await Net.leaderboard();
      if (onMenu('board')) {
        const el = $('#board');
        if (el) el.outerHTML = viewBoard();
      }
    } catch (err) { /* thử lại lần sau */ }
  }

  // một dòng người chơi: chạm để xem hồ sơ (như danh sách 👫)
  const prow = (r, inner) => `<li class="${r.user_id === Net.userId ? 'me' : ''}"><button class="board-row" data-act="profile" data-uid="${r.user_id}">${inner}</button></li>`;
  function viewBoard() {
    // đã bỏ Săn nhiều, Diệt rồng, Bang diệt Cổ Long, Đấu trường (DECISIONS "Bảng xếp hạng gọn lại")
    const kinds = [['level', 'Cấp cao'], ['tower', 'Tháp'], ['guild', 'Bang']];
    const byClass = board.kind === 'level' && board.cls;
    const rows = board.data ? (byClass ? (board.data.class || {})[board.cls] || [] : board.data[board.kind]) : null;
    const mr = board.data && board.data.me_rank;
    const meTag = mr ? (byClass ? (mr.cls === board.cls ? `Bạn hạng ${mr.class} trong lớp` : '') : `Bạn hạng ${mr.level}`) : board.data && board.data.me ? `Bạn hạng ${board.data.me}` : '';
    const value = (r) => (board.kind === 'level' ? `${r.rebirths ? `CS${r.rebirths} · ` : ''}Cấp ${r.level}` : `Tầng ${r.tower_best}`);
    return `<div class="card" id="board">
      <div class="row"><h3 class="grow">Bảng xếp hạng</h3>${meTag ? `<span class="tag gold num">${meTag}</span>` : ''}</div>
      <div class="seg">${kinds.map(([k, label]) => `<button class="btn ${board.kind === k ? 'primary' : ''}" data-board="${k}">${label}</button>`).join('')}</div>
      ${board.kind === 'level' ? `<div class="seg" id="board-cls"><button class="btn small-btn ${board.cls ? '' : 'primary'}" data-board-cls="">Tất cả</button>${Object.keys(CLASSES).map((c) => `<button class="btn small-btn ${board.cls === c ? 'primary' : ''}" data-board-cls="${c}">${CLASSES[c].name}</button>`).join('')}</div>` : ''}
      ${rows == null ? '<p class="small muted">Đang tải…</p>'
        : rows.length === 0 ? `<p class="small muted">${board.kind === 'guild' ? 'Chưa có bang nào. Lập bang ở thẻ Bang hội.' : board.kind === 'tower' ? 'Chưa ai leo Tháp Vô Tận. Gặp Người Gác Tháp ở Làng.' : 'Chưa có ai.'}</p>`
        : board.kind === 'guild' ? `<ol class="board">${rows.map((g) => `<li class="${P.guild && P.guild.id === g.id ? 'me' : ''}"><span class="num rank">${g.rank}</span><span class="grow"><span class="guild-tag">[${esc(g.tag)}]</span> ${esc(g.name)} <span class="small muted">${g.members} người</span></span><span class="num">Cấp ${g.level}</span></li>`).join('')}</ol>`
        : `<ol class="board">${rows.map((r) => prow(r, `<span class="num rank">${r.rank}</span><span class="grow">${r.title ? `<span class="title-tag">${esc(r.title)}</span> ` : ''}${esc(r.name)} <span class="small muted">${CLASSES[r.cls] ? CLASSES[r.cls].name : ''}</span></span><span class="num">${value(r)}</span>`)).join('')}</ol>`}
    </div>`;
  }

  // gán HTML chỉ khi khác lần trước (DECISIONS "Bản đồ mượt khi đông người")
  function setHtml(el, html) {
    if (!el || el.__h === html) return;
    el.innerHTML = html;
    el.__h = html;
  }

  // Cập nhật nhẹ khi đang xem bản đồ (không dựng lại cả trang, tránh nháy).
  function refresh() {
    const t0 = performance.now();
    try { refresh0(); } finally {
      const d = performance.now() - t0;
      refreshStats.n++; refreshStats.ms += d; if (d > refreshStats.max) refreshStats.max = d;
    }
  }
  const refreshStats = { n: 0, ms: 0, max: 0 };
  function refresh0() {
    Sound.music(musicMood());
    if (P && (!P.battle || mapFight()) && tab === 'map' && !npc && Map_.mountedMap() === P.pos.map && $('#map-canvas')) {
      setHtml($('#hud'), viewHud());
      tweenGold(); trackBag();
      quickTrack();
      const hb = $('#hand-bar');
      if (hb) { const h = viewHandBar(); if (hb.__h !== h) { hb.outerHTML = h; const h2 = $('#hand-bar'); if (h2) h2.__h = h; } }
      setTimeout(handTick, 0);
      // chỉ thay khi đổi (mỗi bước đi đều tới đây; dựng lại DOM giống hệt làm khung hình bản đồ bị trễ)
      const head = $('.map-top'), top = Map_.top(P);
      if (head && head.__h !== top) { head.outerHTML = top; const h2 = $('.map-top'); if (h2) h2.__h = top; }
      const tut = $('#tut');
      if (tut) tut.outerHTML = viewTutorial();
      const fish = $('#fish-ui');
      if (fish) fish.outerHTML = viewFishing();
      redrawKite();
      // tự đánh: bật / tắt thì vẽ lại cả thanh; đang bật chỉ đổi dòng trạng thái (không đóng ô cài đặt đang chọn)
      // tự đánh / đánh nhanh: trạng thái đổi thì vẽ lại cả thanh; đang chạy thì cập nhật số (hạ được, máu quái)
      const ab = $('#auto-bar');
      if (ab && (ab.dataset.key !== autoBarKey() || P.auto || mapFight())) { const tpl = document.createElement('template'); tpl.innerHTML = viewAuto(); ab.replaceWith(tpl.content.firstElementChild); }
      const ql = $('.quick-log');
      if (!!ql !== !!(quickLogOpen && quickLast)) return render();
      Map_.draw();
    } else {
      render();
    }
  }

  // giá trị một dòng cộng thêm của món (như `Engine.line_value/1`): % công / thủ gốc, ít nhất `per_line`
  const lineVal = (it) => Math.max(RULES.life.per_line, Math.round(((it && (it.atk || it.def)) || 0) * (RULES.life.per_line_pct || 0)));
  function bar(kind, cur, max, label) {
    const w = max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
    return `<div class="bar ${kind}"><i style="width:${w}%"></i><span>${label || `${fmt(cur)} / ${fmt(max)}`}</span></div>`;
  }

  function viewHud() {
    const d = P.view.derived, need = P.view.xpToNext;
    return `
      <div class="hud-top">
        <button class="hud-ava" data-act="profile" data-uid="${Net.userId}" aria-label="Hồ sơ của bạn">${heroSprite()}</button>
        <div class="hud-who">
          <div class="hud-name"><span class="nm">${esc(P.name)}</span> <span class="small muted num lv">${P.rebirths ? `CS ${P.rebirths} · ` : ''}Cấp ${P.level}</span></div>
          <div class="gold">${icon('two-coins')}${fmt(P.gold)}</div>
        </div>
        <button class="hud-btn" data-act="friends-open" aria-label="Bạn bè${friendsBadge() ? `, ${friendsBadge()} tin mới` : ''}">👥${friendsBadge() ? `<span class="points-dot">${friendsBadge()}</span>` : ''}</button>
        <button class="hud-btn" data-act="notes-open" aria-label="Thông báo${notesUnread() ? `, ${notesUnread()} tin mới` : ''}">🔔${notesUnread() ? `<span class="points-dot">${notesUnread()}</span>` : ''}</button>
        <button class="hud-btn" data-act="mail-open" aria-label="Hộp thư${mail.unread ? `, ${mail.unread} thư mới` : ''}">${icon('envelope')}${mail.unread ? `<span class="points-dot">${mail.unread}</span>` : ''}</button>
      </div>
      <div class="bars">
        ${bar('hp', P.hp, d.maxHp, `❤ ${fmt(P.hp)} / ${fmt(d.maxHp)}`)}
        ${bar('mp', P.mp || 0, d.maxMp, `💧 ${fmt(P.mp || 0)} / ${fmt(d.maxMp)}`)}
        ${P.level >= RULES.maxLevel ? bar('xp', 1, 1, 'Cấp tối đa') : bar('xp', P.xp, need, `⭐ ${Math.floor((P.xp / need) * 100)}%`)}
      </div>
      <div id="hud-ev">${evHudHtml()}</div>`;
  }

  // ---------- Hộp thư ----------
  async function loadMail(op) {
    try {
      const r = await Net.mail(op);
      if (op === 'delete_read') toast('Đã xóa thư đã đọc.');
      mail.list = r.mails; mail.unread = r.unread;
    } catch (e) { toast(e.msg, true); mail.list = mail.list || []; }
    if (mail.open) render();
  }

  // đồ riêng từng món trong thư: "gear:<mẫu>:<số dòng cộng thêm>:<+N>" (B-15)
  function mailItemName(id) {
    // "gearx:<base64 JSON>": đồ đủ dòng gửi khi túi đồ hiếm đầy
    if (id.startsWith('gearx:')) {
      try {
        const x = JSON.parse(atob(id.slice(6).replace(/-/g, '+').replace(/_/g, '/')));
        const tags = [x.anc ? 'Đồ Thần' : '', x.exc && x.exc.length ? `Hoàn hảo ${x.exc.length} dòng` : '', x.opt ? `cộng thêm ${x.opt * lineVal(ITEMS[x.base])}` : '', x.luck ? 'May mắn' : '', x.skill ? 'Kỹ năng' : '', x.wopt ? 'dòng cánh' : ''].filter(Boolean);
        if (ITEMS[x.base]) return `${ITEMS[x.base].name}${x.up ? ` +${x.up}` : ''}${tags.length ? ` (${tags.join(', ')})` : ''}`;
      } catch (e) { /* khóa hỏng: hiện nguyên */ }
      return id;
    }
    const g = id.startsWith('gear:') && id.split(':');
    if (g && ITEMS[g[1]]) return `${ITEMS[g[1]].name}${+g[2] ? ` (cộng thêm ${g[2] * lineVal(ITEMS[g[1]])})` : ''}${+g[3] ? ` +${g[3]}` : ''}`;
    return ITEMS[id] ? ITEMS[id].name : id;
  }
  function mailGifts(m) {
    return [m.gold ? `${fmt(m.gold)} vàng` : '', m.xp ? `${fmt(m.xp)} kinh nghiệm` : '']
      .concat(Object.entries(m.items).map(([id, n]) => `${mailItemName(id)}${n > 1 ? ` ×${n}` : ''}`))
      .filter(Boolean).join(' · ');
  }

  // ---------- Bạn bè, tin riêng ----------
  const friendsBadge = () => friendsUi.dm + ((friendsUi.data && friendsUi.data.incoming.length) || 0);
  async function loadFriends() {
    try { friendsUi.data = await Net.friends('list'); friendsUi.dm = friendsUi.data.unread; } catch (e) { /* thử lại sau */ }
    render();
  }
  async function friendOp(op, payload) {
    try {
      const r = await Net.friends(op, payload);
      friendsUi.data = r; friendsUi.dm = r.unread;
      if (r.msg) toast(r.msg);
    } catch (e) { toast(e.msg, true); }
    if (dialog && dialog.type === 'player') dialog = null;
    render();
  }
  async function openChat(uid) {
    friendsUi.open = true;
    friendsUi.chat = { uid, data: null };
    render();
    try {
      const r = await Net.dm('history', { uid });
      if (friendsUi.chat && friendsUi.chat.uid === uid) friendsUi.chat.data = r;
      friendsUi.dm = r.unread;
      if (friendsUi.data) { const f = friendsUi.data.friends.find((x) => x.id === uid); if (f) f.unread = 0; }
    } catch (e) { toast(e.msg, true); friendsUi.chat = null; }
    render();
  }
  function onDm(m) {
    const me = Net.userId, other = m.from === me ? m.to : m.from;
    const c = friendsUi.chat;
    if (friendsUi.open && c && c.uid === other && c.data) {
      c.data.messages.push(m);
      // đang mở cuộc trò chuyện: đánh dấu đã đọc
      if (m.from !== me) Net.dm('history', { uid: other }).then((r) => { friendsUi.dm = r.unread; }).catch(() => {});
      render();
      return;
    }
    if (m.from === me) return;
    // lời mời vào bàn Tiến Lên: thông báo nổi có nút "Vào bàn" (tienlen.js)
    if (window.TL && TL.inviteRoom(m.text)) TL.invited(m.name, TL.inviteRoom(m.text));
    if (window.XD && XD.inviteRoom(m.text)) XD.invited(m.name, XD.inviteRoom(m.text));
    friendsUi.dm += 1;
    if (friendsUi.data) { const f = friendsUi.data.friends.find((x) => x.id === other); if (f) f.unread += 1; }
    toast(`💬 ${m.name}: ${m.text}`);
    Sound.play('mail');
    if (P && !P.battle) refreshHud();
  }
  function refreshHud() { const h = $('#hud'); if (h && P && !P.battle) { h.innerHTML = viewHud(); tweenGold(); } }
  const hhmm = (t) => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

  // Quản trị: tab riêng người chơi đã nhắn (không phải bạn thật), cuộn được khi nhiều người
  function othersCard(d) {
    return `<div class="card"><h3>Người chơi nhắn tin</h3>${d.others.length ? `<div class="list" style="max-height:60vh;overflow-y:auto">${d.others.map((f) => `<div class="item"><div class="grow">
        <div class="name">${f.online ? '<span style="color:var(--good)">●</span>' : '<span class="muted">○</span>'} ${esc(f.name)}${f.unread ? ` <span class="tag gold num">${f.unread} tin mới</span>` : ''}</div>
        <div class="small muted">${f.level ? `Cấp ${f.level}` : ''}${f.cls && CLASSES[f.cls] ? ` ${CLASSES[f.cls].name}` : ''}</div></div>
        <button class="btn small-btn" data-act="dm-clear" data-uid="${f.id}" title="Xóa cả cuộc trò chuyện">🗑</button>
        <button class="btn ${f.unread ? 'primary' : ''}" data-act="dm-open" data-uid="${f.id}">💬 Nhắn</button></div>`).join('')}</div>` : '<p class="small muted">Chưa có ai nhắn.</p>'}</div>`;
  }
  function viewFriends() {
    const c = friendsUi.chat;
    if (c) {
      const d = c.data;
      const head = `<div class="row"><h2 class="display grow">💬 ${d ? esc(d.with.name) : 'Đang mở…'}</h2>${d && d.messages.length ? `<button class="btn small-btn" data-act="dm-clear" data-uid="${c.uid}" title="Xóa cả cuộc trò chuyện">🗑</button>` : ''}<button class="btn" data-act="dm-back">Về</button></div>`;
      if (!d) return head;
      return `${head}<div class="card">
        <p class="small muted">${d.with.online ? '<span style="color:var(--good)">● Đang online</span>' : '○ Không online, sẽ thấy tin khi vào game'}</p>
        <div class="dm-log" id="dm-log">${d.messages.length ? d.messages.map((m) => `<div class="dm ${m.from === Net.userId ? 'me' : ''}"><span>${esc(m.text)}</span><button class="dm-del" data-act="dm-del" data-id="${m.id}" title="Xóa tin" aria-label="Xóa tin">✕</button>${window.TL && TL.inviteRoom(m.text) && m.from !== Net.userId ? `<button class="btn small-btn primary" data-act="tl-join" data-id="${esc(TL.inviteRoom(m.text))}">🃏 Vào bàn</button>` : ''}${window.XD && XD.inviteRoom(m.text) && m.from !== Net.userId ? `<button class="btn small-btn primary" data-act="xd-join" data-id="${esc(XD.inviteRoom(m.text))}">🂡 Vào bàn</button>` : ''}<small>${hhmm(m.at)}</small></div>`).join('') : '<p class="small muted">Chưa có tin nào. Chào một câu đi!</p>'}</div>
        <form id="dm-form" class="chat-form" autocomplete="off"><input type="text" id="dm-input" maxlength="200" placeholder="Nhắn cho ${esc(d.with.name)}…" aria-label="Tin nhắn"><button class="btn primary" type="submit">Gửi</button></form>
      </div>`;
    }
    const d = friendsUi.data;
    const head = `<div class="row"><h2 class="display grow">👥 Bạn bè</h2><button class="btn" data-act="friends-close">Đóng</button></div>`;
    if (!d) return head + '<p class="small muted">Đang tải…</p>';
    const person = (f) => `<div class="name">${esc(f.name)}</div><div class="small muted">${f.level ? `Cấp ${f.level}` : ''}${f.cls && CLASSES[f.cls] ? ` ${CLASSES[f.cls].name}` : ''}</div>`;
    return `${head}
      <div class="card"><form id="friend-add" class="chat-form" autocomplete="off"><input type="text" id="friend-name" maxlength="20" placeholder="Tên nhân vật muốn kết bạn"><button class="btn primary" type="submit">Kết bạn</button></form>
        <p class="small muted">Hoặc chạm vào người chơi trên bản đồ → Kết bạn. Tối đa ${d.max} bạn. Chỉ nhắn riêng được cho bạn bè.</p></div>
      ${d.incoming.length ? `<div class="card"><h3>Lời mời kết bạn</h3><div class="list">${d.incoming.map((f) => `<div class="item"><div class="grow">${person(f)}</div>
        <button class="btn small-btn" data-act="friend-op" data-op="decline" data-uid="${f.id}">Từ chối</button><button class="btn small-btn primary" data-act="friend-op" data-op="accept" data-uid="${f.id}">Nhận</button></div>`).join('')}</div></div>` : ''}
      ${d.admin ? `<div class="seg"><button class="btn small-btn ${friendsUi.tab !== 'others' ? 'primary' : ''}" data-act="friends-tab" data-ftab="friends">Bạn bè (${d.friends.length})</button><button class="btn small-btn ${friendsUi.tab === 'others' ? 'primary' : ''}" data-act="friends-tab" data-ftab="others">Người chơi nhắn (${d.others.length})${d.others.some((x) => x.unread) ? ` · ${d.others.reduce((n, x) => n + x.unread, 0)} mới` : ''}</button></div>` : ''}
      ${d.admin && friendsUi.tab === 'others' ? othersCard(d) : ''}
      <div class="card" ${d.admin && friendsUi.tab === 'others' ? 'hidden' : ''}><h3>Bạn bè (${d.friends.length})</h3>${d.friends.length ? `<div class="list">${d.friends.map((f) => `<div class="item"><div class="grow">
          <div class="name">${f.online ? '<span style="color:var(--good)" title="Đang online">●</span>' : '<span class="muted" title="Không online">○</span>'} ${esc(f.name)}${f.admin ? ' <span class="tag gold">👑 Quản trị</span>' : ''}${f.unread ? ` <span class="tag gold num">${f.unread} tin mới</span>` : ''}</div>
          <div class="small muted">${f.level ? `Cấp ${f.level}` : ''}${f.cls && CLASSES[f.cls] ? ` ${CLASSES[f.cls].name}` : ''}</div>
          <div class="btn-row">${f.admin && !d.admin ? '<span class="small muted">Luôn là bạn</span>' : friendsUi.confirm === f.id
            ? `<button class="btn small-btn danger" data-act="friend-op" data-op="remove" data-uid="${f.id}">Xóa thật?</button>`
            : `<button class="btn small-btn" data-act="friend-ask" data-uid="${f.id}">Xóa bạn</button>`}</div></div>
          ${window.TetFx && window.TetFx.feature('cards') ? `<button class="btn" data-act="tet-card" data-uid="${f.id}" title="Gửi thiệp chúc Tết">🧧</button>` : ''}
          <button class="btn ${f.unread ? 'primary' : ''}" data-act="dm-open" data-uid="${f.id}">💬 Nhắn</button></div>${tetCardFor === f.id ? tetCardPicker(f) : ''}`).join('')}</div>` : '<p class="small muted">Chưa có bạn nào.</p>'}</div>
      ${d.outgoing.length ? `<div class="card"><h3>Đã mời, đang chờ</h3><div class="list">${d.outgoing.map((f) => `<div class="item"><div class="grow">${person(f)}</div><button class="btn small-btn" data-act="friend-op" data-op="decline" data-uid="${f.id}">Rút lời mời</button></div>`).join('')}</div></div>` : ''}`;
  }

  function viewMail() {
    const all = mail.list;
    const hasGift = (m) => !m.claimed && !!mailGifts(m);
    const list = all && all.filter((m) => mail.filter === 'unread' ? !m.claimed : mail.filter === 'gift' ? hasGift(m) : true);
    const filters = [['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['gift', 'Có quà']];
    return `<div class="row"><h2 class="display grow">Hộp thư</h2><button class="btn" data-act="mail-close">Đóng</button></div>
      ${all ? `<div class="row" id="mail-tools"><div class="seg grow">${filters.map(([k, label]) => `<button class="btn small-btn ${mail.filter === k ? 'primary' : ''}" data-act="mail-filter" data-f="${k}">${label}</button>`).join('')}</div>
        ${all.some((m) => !m.claimed) ? '<button class="btn small-btn primary" data-act="mail_claim_all">Nhận tất cả</button>' : ''}
        ${all.some((m) => m.claimed) ? '<button class="btn small-btn" data-act="mail-delete-read">Xóa thư đã đọc</button>' : ''}</div>
        <p class="small muted">Thư quá 30 ngày tự xóa, trừ thư còn quà chưa nhận.</p>` : ''}
      ${list == null ? '<p class="small muted">Đang tải…</p>'
        : list.length === 0 && all.length ? '<div class="card"><p class="small muted">Không có thư nào ở mục này.</p></div>'
        : list.length === 0 ? '<div class="card"><p class="small muted">Chưa có thư nào. Quà nhận lúc vắng mặt (trùm thế giới) và quà của Ban Quản Trị sẽ gửi vào đây.</p></div>'
        : `<div class="list">${list.map((m) => {
          const gifts = mailGifts(m);
          return `<div class="card mail ${m.claimed ? 'read' : ''}">
            <div class="row"><b class="grow">${esc(m.subject)}</b><span class="small muted">${new Date(m.at).toLocaleString('vi-VN')}</span></div>
            ${m.body ? `<p class="small">${esc(m.body)}</p>` : ''}
            ${gifts ? `<p class="small" style="color:var(--gold)">Quà: ${gifts}</p>` : ''}
            ${m.claimed ? `<span class="tag good">${gifts ? 'Đã nhận' : 'Đã đọc'}</span>`
              : `<button class="btn ${gifts ? 'primary' : ''}" data-act="mail_claim" data-id="${m.id}">${gifts ? 'Nhận quà' : 'Đánh dấu đã đọc'}</button>`}
          </div>`;
        }).join('')}</div>`}`;
  }

  // ---------- Tạo nhân vật ----------
  function viewCreate() {
    return `
      <div class="intro">
        ${heroArt()}
        <h1>Hắc Long</h1>${tetIntro()}
        <p>Hắc Long đã khủng bố vùng đất này nhiều năm. Rèn luyện qua sáu vùng đất, hạ các trùm canh giữ và tiêu diệt nó.</p>
      </div>
      <form id="create" class="card" autocomplete="off">
        <label class="field" for="hero-name">Tên nhân vật
          <input type="text" id="hero-name" maxlength="16" placeholder="Ví dụ: Lãng Khách" required>
        </label>
        <div class="field" style="display:grid;gap:6px"><span style="font-weight:600">Chọn lớp</span>
          <div class="classes">
            ${Object.entries(CLASSES).map(([id, c]) => `
              <button type="button" class="class-opt" data-cls="${id}" aria-pressed="${pickCls === id}">
                ${icon(c.icon, 'lg')}
                <span class="grow" style="display:grid;gap:2px;min-width:0">
                  <b>${c.name}</b>
                  <span class="small muted">${c.desc}</span>
                  <span class="stats">STR ${c.base.str} · AGI ${c.base.agi} · VIT ${c.base.vit} · ENE ${c.base.ene} · ${c.points} điểm / cấp</span>
                  <span class="small" style="color:var(--gold)">Kỹ năng: ${c.skills[0].name}. ${c.skills[0].desc}</span>
                </span>
              </button>`).join('')}
          </div>
        </div>
        <button class="btn primary block" type="submit">Bắt đầu hành trình</button>
      </form>
      <p class="small muted" style="text-align:center">Tài khoản <b>${esc(Net.username)}</b> · ${Net.chars.length ? '<button class="btn" data-act="char-switch">‹ Chọn nhân vật khác</button> · ' : ''}<button class="btn" data-act="logout">Đăng xuất</button></p>`;
  }

  // ---------- Chọn nhân vật (DECISIONS "Nhiều nhân vật") ----------
  // hình Hắc Long ở màn đăng nhập / tạo / chọn nhân vật: rồng vẽ tay (CC0, Cethiel, tô đen; CREDITS.md), nét ở mọi cỡ màn hình
  // (bỏ dòng "Người đầu tiên thuần phục Hắc Long" dưới hình, anh yêu cầu 2026-11-24)
  function heroArt() {
    return '<img class="hero-art" src="assets/art/hac_long.webp" width="458" height="291" alt="Hắc Long" decoding="async">';
  }
  // Tết (mục screens): màn đăng nhập / chọn nhân vật nền đỏ, con giáp của năm, câu đối, lời chúc
  function tetIntro() {
    if (!(window.TetFx && window.TetFx.feature('screens'))) return '';
    const T = window.TetFx.info || {}, c = T.couplet || ['', ''], g = (T.greetings || [])[new Date().getDate() % Math.max(1, (T.greetings || []).length)] || '';
    return `<div class="tet-intro" aria-label="${esc(T.year || 'Chúc mừng năm mới')}"><span class="tet-zodiac" aria-hidden="true">🐐</span>
      <div class="tet-year">🏮 ${esc(T.year || 'Chúc mừng năm mới')} 🏮</div><div class="tet-wish">${esc(g)}</div>
      <div class="tet-intro-couplet small"><span>${esc(c[0])}</span><span>${esc(c[1])}</span></div></div>`;
  }
  // Tết (mục screens): lời chúc có tên người chơi khi vào game, mỗi ngày một lần (lưu ở máy)
  let tetGreeted = false;
  function tetGreet() {
    if (tetGreeted || !P || !(window.TetFx && window.TetFx.feature('screens'))) return;
    tetGreeted = true;
    const day = new Date().toISOString().slice(0, 10), key = 'hl-tet-greet';
    try { if (localStorage.getItem(key) === day) return; localStorage.setItem(key, day); } catch (e) { /* không lưu được: vẫn chúc */ }
    const g = (window.TetFx.info.greetings || ['Chúc mừng năm mới!']);
    toast(`🧧 ${P.name} ơi, ${g[Math.floor(Math.random() * g.length)]}`);
    if (window.TetFx.raw) window.TetFx.raw.confetti(null);
    if (window.TetFx.feature('music')) Sound.play('tet_jingle');
  }
  function viewSelect() {
    // theo thứ tự tạo (server sắp sẵn)
    const list = Net.chars;
    const row = (c) => {
      const cls = CLASSES[c.cls] || {};
      const where = (WORLD.maps[c.map] || {}).name || c.map || '';
      const del = charSel.del === c.id;
      // hình nhân vật mặc đồ (như hồ sơ), không có thì icon lớp
      const pic = c.look ? `<img class="sprite${auraCls(c.look)}" ${window.Doll.src(c.look)} alt="">` : icon(cls.icon || 'person', 'lg');
      return `<div class="item char-row">${pic}<div class="grow"><div class="name">${esc(c.name)}</div>
          <div class="small muted">${esc(cls.name || c.cls)} · cấp ${c.level}${c.rebirths ? ` · CS ${c.rebirths}` : ''}${where ? ` · ${esc(where)}` : ''}</div></div>
          <button class="btn" data-act="char-del" data-cid="${c.id}" aria-label="Xóa ${esc(c.name)}">Xóa</button>
          <button class="btn primary" data-act="char-enter" data-cid="${c.id}" ${busy ? 'disabled' : ''}>Vào game</button></div>
        ${del ? `<form id="char-del-form" class="card" data-cid="${c.id}" autocomplete="off">
          <p class="small" style="color:var(--bad)">Xóa <b>${esc(c.name)}</b>? Đồ, vàng, bạn bè, bang, thư của nhân vật này mất hẳn, không lấy lại được. Thùng đồ chung ở Thủ Kho giữ nguyên.</p>
          <label class="field">Gõ lại tên nhân vật<input type="text" id="cd-name" maxlength="16" required></label>
          <label class="field">Mật khẩu tài khoản<input type="password" id="cd-pass" maxlength="72" autocomplete="current-password" required></label>
          <div class="btn-row"><button class="btn" type="button" data-act="char-del-cancel">Thôi</button><button class="btn danger" type="submit" ${busy ? 'disabled' : ''}>Xóa vĩnh viễn</button></div>
        </form>` : ''}`;
    };
    return `
      <div class="intro">${heroArt()}<h1>Chọn nhân vật</h1>${tetIntro()}
        <p>Mỗi tài khoản tối đa ${Net.maxChars} nhân vật, chơi một nhân vật một lúc. Thùng đồ ở Thủ Kho dùng chung.</p></div>
      <div class="card"><div class="list">${list.map(row).join('')}</div>
        ${list.length < Net.maxChars ? `<button class="btn block" data-act="char-new" ${busy ? 'disabled' : ''}>＋ Tạo nhân vật mới (${list.length}/${Net.maxChars})</button>` : `<p class="small muted">Đã đủ ${Net.maxChars} nhân vật.</p>`}</div>
      <p class="small muted" style="text-align:center">Tài khoản <b>${esc(Net.username)}</b> · <button class="btn" data-act="logout">Đăng xuất</button></p>`;
  }

  // vào / tạo / rời nhân vật: chờ server rồi vẽ lại
  function charGo(promise) {
    busy = true; render();
    promise.then((r) => { busy = false; enter(r); }).catch((e) => { busy = false; toast(e.msg, true); render(); });
  }

  // ---------- Đăng nhập ----------
  function viewLoading() {
    return `<div class="intro">${heroArt()}<h1>Hắc Long</h1><p>Đang kết nối máy chủ...</p></div>`;
  }

  // Câu hỏi bảo mật (RULES.account)
  const ACC = RULES.account || { security_questions: [], answer_max: 60 };
  const secText = (id) => ((ACC.security_questions.find((q) => q.id === id) || {}).text || '');
  const secOptions = (cur) => `<option value="">Chọn câu hỏi…</option>${ACC.security_questions.map((q) => `<option value="${q.id}" ${q.id === cur ? 'selected' : ''}>${esc(q.text)}</option>`).join('')}`;

  // Quên mật khẩu: bước 1 tên đăng nhập → có câu hỏi bảo mật thì trả lời + mật khẩu mới; chưa đặt câu hỏi (tài khoản cũ)
  // hoặc không nhớ câu trả lời thì gửi yêu cầu cho quản trị như trước
  function viewForgot() {
    const back = '<button class="btn block" type="button" data-auth="login">‹ Quay lại đăng nhập</button>';
    if (fg.admin) {
      return `<form id="forgot" class="card">
        <h3>Nhờ quản trị lấy lại mật khẩu</h3>
        <p class="small muted">${fg.q === null && fg.user ? 'Tài khoản này chưa đặt câu hỏi bảo mật. ' : ''}Để lại tên đăng nhập và cách liên lạc (Zalo, Facebook, số điện thoại…). Quản trị viên sẽ kiểm tra rồi gửi mật khẩu mới cho bạn; đăng nhập xong nhớ đổi lại mật khẩu.</p>
        <label class="field" for="fg-user">Tên đăng nhập
          <input type="text" id="fg-user" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(fg.user)}" required>
        </label>
        <label class="field" for="fg-contact">Cách liên lạc
          <input type="text" id="fg-contact" maxlength="120" autocomplete="off" required>
        </label>
        <button class="btn primary block" type="submit">Gửi yêu cầu</button>
        ${back}
      </form>`;
    }
    if (fg.q) {
      return `<form id="recover" class="card">
        <h3>Quên mật khẩu</h3>
        <p class="small muted">Tài khoản <b>${esc(fg.user)}</b></p>
        <p><b>${esc(secText(fg.q))}</b></p>
        <label class="field" for="rc-a">Câu trả lời
          <input type="text" id="rc-a" maxlength="${ACC.answer_max}" autocomplete="off" required>
        </label>
        <label class="field" for="rc-pass">Mật khẩu mới
          <input type="password" id="rc-pass" minlength="6" maxlength="72" autocomplete="new-password" required>
        </label>
        <p class="small muted">Đổi xong bạn được đăng nhập luôn; các thiết bị khác bị đăng xuất.</p>
        <button class="btn primary block" type="submit" ${busy ? 'disabled' : ''}>Đặt mật khẩu mới</button>
        <button class="btn block" type="button" data-act="fg-admin">Không nhớ câu trả lời? Nhờ quản trị</button>
        ${back}
      </form>`;
    }
    return `<form id="fg-find" class="card">
      <h3>Quên mật khẩu</h3>
      <p class="small muted">Nhập tên đăng nhập để trả lời câu hỏi bảo mật đã đặt lúc đăng ký.</p>
      <label class="field" for="fg-user">Tên đăng nhập
        <input type="text" id="fg-user" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(fg.user)}" required>
      </label>
      <button class="btn primary block" type="submit" ${busy ? 'disabled' : ''}>Tiếp tục</button>
      ${back}
    </form>`;
  }

  function viewLogin() {
    const reg = authMode === 'register';
    const lg = window.I18N ? window.I18N.lang : 'vi';
    return `
      <p class="small" style="text-align:right;margin:0" data-notr><button class="btn small-btn" data-act="lang" data-lang="${lg === 'vi' ? 'en' : 'vi'}">${lg === 'vi' ? 'English' : 'Tiếng Việt'}</button></p>
      <div class="intro">
        ${heroArt()}
        <h1>Hắc Long</h1>${tetIntro()}
        <p>${reg ? 'Tạo tài khoản để lưu nhân vật trên máy chủ và chơi trên mọi thiết bị.' : 'Đăng nhập để tiếp tục hành trình.'}</p>
      </div>
      ${authMode === 'forgot' ? viewForgot() : `<form id="auth" class="card">
        <label class="field" for="auth-user">Tên đăng nhập
          <input type="text" id="auth-user" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        </label>
        <label class="field" for="auth-pass">Mật khẩu
          <input type="password" id="auth-pass" maxlength="72" autocomplete="${reg ? 'new-password' : 'current-password'}" required>
        </label>
        ${reg ? `<label class="field" for="auth-q">Câu hỏi bảo mật
          <select id="auth-q" required>${secOptions()}</select>
        </label>
        <label class="field" for="auth-a">Câu trả lời
          <input type="text" id="auth-a" maxlength="${ACC.answer_max}" autocomplete="off" required>
        </label>
        <p class="small muted">Tên đăng nhập 3–20 ký tự: chữ không dấu, số, dấu gạch dưới. Mật khẩu từ 6 ký tự. Câu hỏi bảo mật dùng để tự lấy lại mật khẩu khi quên (không phân biệt chữ hoa, chữ thường); hãy nhớ câu trả lời.</p>` : ''}
        <button class="btn primary block" type="submit" ${busy ? 'disabled' : ''}>${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
        <button class="btn block" type="button" data-auth="${reg ? 'login' : 'register'}">${reg ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}</button>
        ${reg ? '' : '<p class="small" style="text-align:center;margin:4px 0 0"><button class="btn small-btn" type="button" data-auth="forgot">Quên mật khẩu?</button></p>'}
      </form>`}`;
  }

  // ---------- Làng ----------
  function nextBossIndex() {
    return ZONES.findIndex((z) => !P.bosses.includes(z.boss.id));
  }

  // Mục tiêu kế tiếp (thay mục Menu → Hành trình cũ): trùm vùng chưa hạ (lần đầu, trước cấp tối đa) → cấp tối đa →
  // chúa tể cần hạ để chuyển sinh → chuyển sinh; đã chuyển sinh tối đa thì không hiện. Ở Menu → Nhiệm vụ và Trưởng Làng.
  function goalCard() {
    const ni = nextBossIndex(), rb = P.rebirths || 0, need = P.view.rebirthNeed;
    let body;
    // chưa chuyển sinh và chưa cấp tối đa: trùm vùng; từ đó trở đi: điều kiện chuyển sinh
    if (ni >= 0 && !rb && P.level < RULES.maxLevel) {
      const z = ZONES[ni];
      body = `<div class="row">${sprite(z.boss.id, '', z.boss.name)}<div class="grow"><b>Hạ ${esc(z.boss.name)}</b> (cấp ${z.boss.level}) ở ${esc(z.name)}.
        <div class="small muted">Trùm vùng đã hạ: ${P.bosses.filter((id) => ZONES.some((zz) => zz.boss.id === id)).length}/${ZONES.length}.</div></div></div>`;
    } else if (P.level < RULES.maxLevel) {
      body = `<p>Lên cấp <b>${RULES.maxLevel}</b> để chuyển sinh lần ${rb + 1} (đang cấp ${P.level}).</p>`;
    } else if (need) {
      body = `<div class="row">${sprite(need.id, '', need.name)}<div class="grow"><b>Hạ ${esc(need.name)}</b> ở ${esc(need.map || `vùng chuyển sinh ${need.realm}`)}${need.times > 1 ? ` (đã hạ ${need.have}/${need.times} lần)` : ''} để chuyển sinh lần ${rb + 1}.</div></div>`;
    } else {
      body = `<p>Đủ điều kiện <b>chuyển sinh lần ${rb + 1}</b>: gặp Trưởng Làng (ông già giữa Làng).</p>`;
    }
    return `<div class="card"><h3>${icon('campfire')} Mục tiêu kế tiếp</h3>${body}</div>`;
  }

  // giờ trùm thế giới xuất hiện tới (khi đang sống đã có thanh báo trên bản đồ); ở Bảng Tin và Menu → Nhiệm vụ
  function wbNextCard() {
    if (wb.alive || !wb.nextAt) return '';
    return `<div class="card"><div class="row">${sprite('ancient_dragon', '', '')}<div class="grow"><h3>Trùm thế giới</h3><p class="small muted">${esc(wb.name)} sẽ xuất hiện ở Tế Đàn sau khoảng ${Math.max(1, Math.round((wb.nextAt - wb.skew - Date.now()) / 60000))} phút. Cả server cùng đánh, chia thưởng theo sát thương.</p></div></div></div>`;
  }

  function viewStats() {
    return `
      <div class="card">
        <h3>Thành tích</h3>
        <div class="stat-grid">
          <div class="stat"><span class="small muted">Quái đã hạ</span><b>${fmt(P.kills)}</b></div>
          <div class="stat"><span class="small muted">Số lần gục ngã</span><b>${fmt(P.deaths)}</b></div>
        </div>
      </div>

      ${viewAchievements()}`;
  }

  // lựa chọn hiển thị lưu ở trình duyệt (chỉ giao diện)
  function pref(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  // khung rộng trên màn hình lớn (DECISIONS "Khung game rộng"): mặc định bật; điện thoại không đổi (CSS theo bề rộng)
  const wideOn = () => pref('hl-wide', '1') !== '0';
  function applyWide() { document.documentElement.classList.toggle('wide-ui', wideOn()); }
  applyWide();
  function setPref(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* bị chặn: chỉ đổi lần này */ }
    if (window.MapView && window.MapView.prefsChanged) window.MapView.prefsChanged();
    prefsDirty();
  }

  // C3 (DECISIONS "Tính năng C1–C6"): cài đặt giao diện theo tài khoản. Server giữ bản theo danh sách khóa
  // `prefs_keys` (RULES.ui_prefs); vào game: server có thì chép về máy này (đổi ngôn ngữ / âm thanh thì tải lại
  // trang một lần), chưa có thì gửi bản của máy lên. Đổi gì thì gửi lại sau ít giây (và mỗi 30 giây, khi rời tab).
  let prefsLast = null, prefsTimer = null;
  function prefsSnap() {
    const o = {};
    for (const k of Net.prefsKeys || []) { try { const v = localStorage.getItem(k); if (v != null) o[k] = v; } catch (e) { /* bị chặn */ } }
    return o;
  }
  function prefsPush() {
    if (!Net.prefsKeys || prefsLast == null) return;
    const s = prefsSnap(), j = JSON.stringify(s);
    if (j === prefsLast) return;
    prefsLast = j;
    Net.savePrefs(s).catch(() => { prefsLast = ''; });
  }
  function prefsDirty() { clearTimeout(prefsTimer); prefsTimer = setTimeout(prefsPush, 3000); }
  function prefsIn(r) {
    if (!r || !r.prefs_keys) return false;
    Net.prefsKeys = r.prefs_keys;
    const sp = r.prefs || {};
    if (!Object.keys(sp).length) { prefsLast = ''; prefsPush(); return false; }
    let reload = false;
    for (const k of Net.prefsKeys) {
      if (!(k in sp)) continue;
      let cur = null; try { cur = localStorage.getItem(k); } catch (e) { /* bị chặn */ }
      if (cur === sp[k]) continue;
      try { localStorage.setItem(k, sp[k]); } catch (e) { continue; }
      if (k === 'hl-lang' || k === 'hac-long-sound') reload = true;
    }
    prefsLast = JSON.stringify(prefsSnap());
    let again = false; try { again = sessionStorage.getItem('hl-prefs-reload') === '1'; } catch (e) { again = true; }
    if (reload && !again) { try { sessionStorage.setItem('hl-prefs-reload', '1'); } catch (e) { /* */ } location.reload(); return true; }
    try { sessionStorage.removeItem('hl-prefs-reload'); } catch (e) { /* */ }
    applyWide();
    if (window.MapView && window.MapView.prefsChanged) window.MapView.prefsChanged();
    return false;
  }
  setInterval(prefsPush, 30000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) prefsPush(); });

  // MP ở cấp thông thạo hiện tại do server tính (`view.mastery`); kỹ năng chưa mở thì theo công thức (cấp thông thạo 1)
  const mastery = (id) => (P.view.mastery || {})[id];
  const skillMp = (k) => { const m = mastery(k.id); return m ? m.mp : Math.round(L.skillMp(k, P.level, RULES.skillMpPerLevel, ((RULES.towerSkills || {}).mp_mult || {})[P.cls] || 1) * ((RULES.skillMastery || {}).mp_low || 1)); };

  // Tự hủy đồ rơi (đánh tay lẫn tự đánh): server lưu theo nhân vật `view.autoCfg.filter` = {on, keep}
  function lootFilterCard() {
    const f = (P.view.autoCfg || {}).filter || {}, on = f.on === true, keep = Array.isArray(f.keep) ? f.keep : (AUTO.keep_default || []);
    const keepLabel = (k) => (k === 'opt' ? `Từ ${AUTO.keep_opt_min || 2} dòng cộng thêm` : AUTO_KEEP[k] || k);
    return `<div class="card set" id="loot-filter-card"><div class="row"><h3 class="grow">Tự hủy đồ rơi</h3>
        ${toggle('loot-filter', on)}</div>
      <p class="small muted">Bật thì món rơi ra không thuộc loại nào được chọn dưới đây sẽ bị hủy ngay, không vào túi (cả khi đánh tay lẫn tự đánh). Ngọc và đồ trùm rơi lần đầu luôn giữ.</p>
      <fieldset class="auto-keep"><legend class="small">Giữ lại</legend>${(AUTO.keep || []).map((k) => `<label class="small"><input type="checkbox" data-loot-keep="${k}" ${keep.includes(k) ? 'checked' : ''}> ${esc(keepLabel(k))}</label>`).join('')}</fieldset></div>`;
  }

  // B3: công tắc gạt cho Cài đặt (DECISIONS "Giao diện B1–B8"); vẫn là nút `aria-pressed`, chữ Bật / Tắt bên cạnh
  const toggle = (act, on) => `<button class="switch" data-act="${act}" aria-pressed="${!!on}"><span class="sw-track" aria-hidden="true"><span class="sw-knob"></span></span><span class="sw-text">${on ? 'Bật' : 'Tắt'}</span></button>`;
  const SET_GROUPS = [['display', '🖥 Hiển thị'], ['sound', '🔊 Âm thanh'], ['fight', '⚔ Đánh quái'], ['account', '👤 Tài khoản']];
  const setGrp = () => pref('hl-setgrp', 'display');
  function viewSettings() {
    const lg = window.I18N ? window.I18N.lang : 'vi';
    // câu hỏi bảo mật đang đặt: tải một lần (nhắc đặt nếu chưa có)
    if (secQ === undefined) { secQ = false; Net.me().then((r) => { secQ = r.question || null; render(); }).catch(() => { secQ = undefined; }); }
    // B4: 4 nhóm, mỗi lần hiện một nhóm (nhớ nhóm đang chọn ở trình duyệt; DECISIONS "Giao diện B1–B8")
    const g = SET_GROUPS.some((x) => x[0] === setGrp()) ? setGrp() : 'display';
    const sec = (id, html) => `<div class="set-pane" data-g="${id}" ${g === id ? '' : 'hidden'}>${html}</div>`;
    const display = `
      <div class="card set" data-notr><div class="row"><h3 class="grow">Ngôn ngữ / Language</h3>
        <div class="btn-row"><button class="btn ${lg === 'vi' ? 'primary' : ''}" data-act="lang" data-lang="vi" aria-pressed="${lg === 'vi'}">Tiếng Việt</button>
        <button class="btn ${lg === 'en' ? 'primary' : ''}" data-act="lang" data-lang="en" aria-pressed="${lg === 'en'}">English</button></div></div></div>
      <div class="card set"><div class="row"><h3 class="grow">Bản đồ</h3>
        <div class="btn-row">${[['day', '☀️ Sáng'], ['night', '🌙 Tối'], ['auto', '🕒 Tự động']].map(([k, l]) => `<button class="btn ${pref('hl-theme', 'auto') === k ? 'primary' : ''}" data-act="theme" data-theme="${k}" aria-pressed="${pref('hl-theme', 'auto') === k}">${l}</button>`).join('')}</div></div>
        <p class="small muted">Tự động: sáng tối theo giờ trong game.</p>
        <div class="row"><span class="grow small">Hiệu ứng động (nước, cây, thời tiết, đom đóm, Làng, màn gặp trùm, pháo sáng)</span>
          ${toggle('map-fx', Map_.fxOn())}</div>
        <p class="small muted">Máy yếu hoặc muốn tiết kiệm pin thì tắt.</p>
        <div class="row"><span class="grow small">Tên quái trên đầu (bản đồ, tháp, sự kiện)</span>
          ${toggle('mob-names', Map_.mobNames())}</div>
        <p class="small muted">Tắt cho bản đồ gọn hơn; vẫn thấy cấp và thanh máu của quái.</p>
        <div class="row"><span class="grow small">Báo trước sự kiện (sắp mở, lúc mở) và đếm ngược trên đầu màn hình</span>
          ${toggle('ev-alert', evAlertOn())}</div>
        <p class="small muted">Hiện ${(RULES.eventNav.alert_min || []).join(', ')} phút trước khi mở, kèm nút Đi ngay.</p>
        <div class="row"><span class="grow small">Hình nhân vật theo đồ đang mặc</span>
          ${toggle('doll-gear', window.Doll.gearOn())}</div>
        <p class="small muted">Tắt: mọi người hiện bộ đồ đặc trưng của lớp (Kiếm Sĩ, Phù Thủy, Tiên Nữ, Đấu Sĩ). Chỉ đổi màn hình của bạn.</p>
        <div class="row"><span class="grow small">Nhân vật chuyển động (quay theo hướng đi, bước chân, ra đòn đúng lớp)</span>
          ${toggle('doll-anim', window.Doll.animOn())}</div>
        <p class="small muted">Tắt: nhân vật đứng yên nhìn xuống (nhẹ máy hơn).</p>
        <div class="row"><span class="grow small">Người chơi khác trên bản đồ</span>
          <div class="btn-row">${[['all', 'Tất cả'], ['team', 'Tổ đội & bang'], ['off', 'Tắt']].map(([k, l]) => `<button class="btn small-btn ${Map_.playersMode() === k ? 'primary' : ''}" data-act="players-mode" data-mode="${k}" aria-pressed="${Map_.playersMode() === k}">${l}</button>`).join('')}</div></div>
        <p class="small muted">Chỉ đổi màn hình của bạn (người khác vẫn thấy bạn, vẫn bị đồ sát theo luật). Người đang đồ sát với bạn và đồng đội luôn hiện. Xem đủ danh sách ở tab Quanh đây.</p>
        <div class="row"><span class="grow small">Tên và danh hiệu của mình trên bản đồ</span>
          ${toggle('self-name', Map_.selfNameOn())}</div>
        <div class="row"><span class="grow small">Khung game rộng trên màn hình lớn (máy tính bảng, máy tính)</span>
          ${toggle('wide-ui', wideOn())}</div>
        <p class="small muted">Tắt: khung hẹp như trên điện thoại, hai bên để trống. Điện thoại không đổi.</p>
        <div class="row"><span class="grow small">Bản đồ thu nhỏ ở góc (bấm vào mở bản đồ thế giới)</span>
          ${toggle('mini-map', Map_.miniOn())}</div></div>
      <div class="card set"><div class="row"><h3 class="grow">Hình đồ</h3>
        <div class="btn-row">${(HAS_MU ? [['mu', 'MU']] : []).concat([['pixel', '🗡 Pixel'], ['svg', '◆ Biểu tượng']]).map(([k, l]) => `<button class="btn ${iconSet() === k ? 'primary' : ''}" data-act="icon-set" data-set="${k}" aria-pressed="${iconSet() === k}">${l}</button>`).join('')}</div></div>
        <p class="small muted">Pixel: hình vẽ điểm ảnh từ Dungeon Crawl Stone Soup (CC0). Biểu tượng: hình nét đơn giản.${HAS_MU ? ' MU: hình gốc máy chủ đặt riêng.' : ''}</p></div>`;
    const fight = `
      ${lootFilterCard()}`;
    const sound = `
      <div class="card set">
        <div class="row">${icon(Sound.on ? 'speaker' : 'speaker-off', 'lg')}<h3 class="grow">Âm thanh</h3>
          ${toggle('sound-toggle', Sound.on)}</div>
        <label class="small volume">Âm lượng <input type="range" id="volume" min="0" max="100" value="${Math.round(Sound.volume * 100)}" ${Sound.on ? '' : 'disabled'}></label>
        <div class="row" style="margin-top:10px"><span class="grow">🎵 Nhạc nền <span class="small muted">(đổi theo nơi đang đứng, ngày đêm, trận đánh)</span></span>
          ${toggle('music-toggle', Sound.musicOn)}</div>
        <label class="small volume">Âm lượng nhạc <input type="range" id="music-volume" min="0" max="100" value="${Math.round(Sound.musicVolume * 100)}" ${Sound.musicOn ? '' : 'disabled'}></label>
      </div>`;
    const account = `
      <div class="card set">
        <h3>Dữ liệu</h3>
        <p class="small muted">Nhân vật lưu trên máy chủ, tài khoản <b>${esc(Net.username)}</b>.</p>
        <div class="btn-row" style="margin-bottom:8px">
          <button class="btn" data-act="char-switch">Đổi nhân vật</button>
          <button class="btn" data-act="logout">Đăng xuất</button>
          <button class="btn" data-act="pw-toggle">Đổi mật khẩu</button>
          <button class="btn" data-act="sq-toggle">Câu hỏi bảo mật</button>
        </div>
        ${secQ === null ? '<p class="small" style="color:var(--bad)">Bạn chưa đặt câu hỏi bảo mật: quên mật khẩu sẽ phải nhờ quản trị. Bấm "Câu hỏi bảo mật" để đặt.</p>' : ''}
        ${secForm ? `<form id="sq-form" class="pw-form">
          ${secQ ? `<p class="small muted">Đang đặt: ${esc(secText(secQ))}</p>` : ''}
          <label class="field" for="sq-q">Câu hỏi bảo mật<select id="sq-q" required>${secOptions(secQ)}</select></label>
          <label class="field" for="sq-a">Câu trả lời<input type="text" id="sq-a" maxlength="${ACC.answer_max}" autocomplete="off" required></label>
          <label class="field" for="sq-cur">Mật khẩu hiện tại<input type="password" id="sq-cur" autocomplete="current-password" required></label>
          <button class="btn primary" type="submit">Lưu câu hỏi bảo mật</button>
        </form>` : ''}
        ${pwForm ? `<form id="pw-form" class="pw-form">
          <label class="field" for="pw-cur">Mật khẩu hiện tại<input type="password" id="pw-cur" autocomplete="current-password" required></label>
          <label class="field" for="pw-new">Mật khẩu mới<input type="password" id="pw-new" autocomplete="new-password" minlength="6" maxlength="72" required></label>
          <p class="small muted">Đổi xong, các thiết bị khác sẽ bị đăng xuất.</p>
          <button class="btn primary" type="submit">Lưu mật khẩu mới</button>
        </form>` : ''}
        <button class="btn" data-act="logout-all" style="margin-bottom:8px">Đăng xuất mọi thiết bị</button>
        ${blocked.length ? `<p class="small muted">Đã chặn chat:</p><div class="list">${blocked.map((b) => `<div class="item"><span class="grow">${esc(b.name)}</span><button class="btn small-btn" data-act="unblock" data-uid="${b.id}">Bỏ chặn</button></div>`).join('')}</div>` : ''}
      </div>`;
    return `<div class="seg set-tabs" role="tablist" aria-label="Nhóm cài đặt">${SET_GROUPS.map(([id, l]) => `<button class="btn ${g === id ? 'primary' : ''}" role="tab" aria-selected="${g === id}" data-act="set-grp" data-g="${id}">${l}</button>`).join('')}</div>
      ${sec('display', display)}${sec('sound', sound)}${sec('fight', fight)}${sec('account', account)}`;
  }

  // ---------- Bang hội ----------
  const ROLES = { leader: 'Bang chủ', officer: 'Phó bang', member: 'Thành viên' };

  function viewGuildCard() {
    const g = P.guild;
    return `<div class="card"><div class="row">${icon('crossed-swords', 'lg')}<div class="grow"><h3>Bang hội</h3>
      <p class="small muted">${g ? `<span class="guild-tag">[${esc(g.tag)}]</span> ${esc(g.name)} · cấp ${g.level} · ${ROLES[g.role]}` : 'Chưa vào bang nào. Vào bang để có kênh chat riêng và thêm kinh nghiệm mỗi trận.'}</p></div></div>
      <button class="btn block" data-act="guild-open">${g ? 'Xem bang' : 'Tìm hoặc lập bang'}</button></div>`;
  }

  async function loadGuild() {
    try {
      if (P.guild) { guildUi.info = (await Net.guild('info')).guild; }
      else { const r = await Net.guild('list', { q: guildUi.q }); guildUi.list = r.guilds; guildUi.requested = r.requested; guildUi.info = null; }
    } catch (e) { toast(e.msg, true); }
    if (guildUi.open) render();
  }

  // thao tác bang qua kênh "guild"; server trả lại thông tin bang mới
  async function guildOp(op, payload) {
    try {
      const r = await Net.guild(op, payload);
      if (r.msg) toast(r.msg);
      guildUi.confirm = null;
      if (r.guild !== undefined) guildUi.info = r.guild;
      if (op === 'join' || op === 'cancel' || !r.guild) await loadGuild(); else render();
    } catch (e) { toast(e.msg, true); }
  }

  function viewGuild() {
    const head = `<div class="row"><h2 class="display grow">Bang hội</h2><button class="btn" data-act="guild-close">Đóng</button></div>`;
    if (!P.guild) {
      const list = guildUi.list;
      return `${head}
        <div class="card"><h3>Lập bang mới</h3>
          <form id="guild-create" class="gift-form">
            <input type="text" name="name" maxlength="20" placeholder="Tên bang (3–20 ký tự)" required>
            <input type="text" name="tag" maxlength="4" placeholder="Ký hiệu 2–4 chữ, vd. RONG" required autocapitalize="characters">
            <button class="btn primary" type="submit" ${P.gold < RULES.guildCost ? 'disabled' : ''}>${icon('two-coins')} Lập bang · ${fmt(RULES.guildCost)} vàng</button>
          </form></div>
        <div class="card"><h3>Tìm bang</h3>
          <form id="guild-search" class="chat-form"><input type="text" id="guild-q" placeholder="Tên hoặc ký hiệu" value="${esc(guildUi.q)}"><button class="btn" type="submit">Tìm</button></form>
          ${list == null ? '<p class="small muted">Đang tải…</p>' : list.length === 0 ? '<p class="small muted">Chưa có bang nào.</p>'
            : `<div class="list">${list.map((g) => {
              const asked = guildUi.requested.includes(g.id), full = g.members >= g.capacity;
              return `<div class="item"><div class="grow"><div class="name"><span class="guild-tag">[${esc(g.tag)}]</span> ${esc(g.name)}</div>
                <div class="small muted">Cấp ${g.level} · ${g.members}/${g.capacity} người · ${g.open ? 'vào tự do' : 'phải xin vào'}</div></div>
                ${asked ? `<button class="btn" data-act="guild-op" data-op="cancel" data-id="${g.id}">Rút đơn</button>`
                  : `<button class="btn primary" data-act="guild-op" data-op="join" data-id="${g.id}" ${full ? 'disabled' : ''}>${full ? 'Đủ người' : g.open ? 'Vào' : 'Xin vào'}</button>`}</div>`;
            }).join('')}</div>`}
        </div>`;
    }
    const g = guildUi.info;
    if (!g) return head + '<p class="small muted">Đang tải…</p>';
    const staff = g.role === 'leader' || g.role === 'officer', leader = g.role === 'leader';
    const pct = g.next_fund ? Math.round((g.fund / g.next_fund) * 100) : 100;
    const memberRow = (m) => {
      const me = m.id === Net.userId;
      const acts = [];
      if (leader && !me && m.role === 'member') acts.push(['promote', 'Phong phó bang']);
      if (leader && !me && m.role === 'officer') acts.push(['demote', 'Bỏ chức']);
      if (leader && !me) acts.push(['transfer', 'Nhường bang chủ']);
      if (!me && m.role !== 'leader' && (leader || (g.role === 'officer' && m.role === 'member'))) acts.push(['kick', 'Mời ra']);
      const ask = guildUi.confirm && guildUi.confirm.uid === m.id ? guildUi.confirm : null;
      return `<div class="item member"><div class="grow">
        <div class="name">${esc(m.name)}${me ? ' <span class="small muted">(mình)</span>' : ''}</div>
        <div class="small muted">${ROLES[m.role]} · ${m.level ? `Cấp ${m.level}` : ''}${m.cls && CLASSES[m.cls] ? ` ${CLASSES[m.cls].name}` : ''} · góp ${fmt(m.contributed)} vàng</div>
        ${ask ? `<div class="btn-row"><span class="small" style="color:var(--bad)">${ask.label} ${esc(m.name)}?</span><button class="btn small-btn" data-act="guild-confirm-no">Thôi</button><button class="btn small-btn danger" data-act="guild-op" data-op="${ask.op}" data-uid="${m.id}">Đồng ý</button></div>`
          : acts.length ? `<div class="btn-row">${acts.map(([op, label]) => `<button class="btn small-btn" data-act="guild-ask" data-op="${op}" data-uid="${m.id}" data-label="${label}">${label}</button>`).join('')}</div>` : ''}
      </div></div>`;
    };
    return `${head}
      <div class="card">
        <div class="row"><h3 class="grow"><span class="guild-tag">[${esc(g.tag)}]</span> ${esc(g.name)}</h3><span class="tag gold num">Cấp ${g.level}</span></div>
        ${g.notice ? `<p>“${esc(g.notice)}”</p>` : ''}
        ${bar('xp', g.fund, g.next_fund || g.fund, g.next_fund ? `Quỹ ${fmt(g.fund)} / ${fmt(g.next_fund)}` : `Quỹ ${fmt(g.fund)} · cấp tối đa`)}
        <p class="small muted">${g.members.length}/${g.capacity} thành viên · +${Math.round(g.xp_bonus * 100)}% kinh nghiệm mỗi trận · ${g.open ? 'ai cũng vào được' : 'phải xin vào'}</p>
        <form id="guild-donate" class="chat-form"><input type="number" id="donate-amount" min="${RULES.guildMinDonate}" step="100" placeholder="Số vàng góp quỹ"><button class="btn primary" type="submit">Góp</button></form>
        ${g.boss_damage ? `<p class="small muted">🐉 Cả bang đã gây ${fmt(g.boss_damage)} sát thương lên trùm thế giới.</p>` : ''}
      </div>
      ${viewGuildQuest(g.quest)}
      ${viewGuildWar(g, staff)}
      ${staff ? `<div class="card"><h3>Quản lý</h3>
        <form id="guild-settings" class="gift-form">
          <input type="text" name="notice" maxlength="120" placeholder="Thông báo cho cả bang" value="${esc(g.notice || '')}">
          <label class="small"><input type="checkbox" name="open" ${g.open ? 'checked' : ''}> Ai cũng vào được (bỏ chọn: phải xin, bang chủ/phó bang duyệt)</label>
          <button class="btn" type="submit">Lưu</button>
        </form>
        ${g.requests.length ? `<h3>Đơn xin vào</h3><div class="list">${g.requests.map((r) => `<div class="item"><div class="grow"><div class="name">${esc(r.name)}</div><div class="small muted">${r.level ? `Cấp ${r.level}` : ''}</div></div>
          <button class="btn small-btn" data-act="guild-op" data-op="reject" data-uid="${r.id}">Từ chối</button><button class="btn small-btn primary" data-act="guild-op" data-op="accept" data-uid="${r.id}">Nhận</button></div>`).join('')}</div>` : '<p class="small muted">Không có đơn xin vào nào.</p>'}
      </div>` : ''}
      <div class="card"><h3>Thành viên</h3><div class="list">${g.members.map(memberRow).join('')}</div></div>
      <div class="card">
        ${guildUi.confirm && guildUi.confirm.op === (leader && g.members.length === 1 ? 'disband' : 'leave') && !guildUi.confirm.uid
          ? `<p class="small" style="color:var(--bad)">${leader && g.members.length === 1 ? 'Giải tán bang? Quỹ bang sẽ mất.' : 'Rời bang?'}</p>
             <div class="btn-row"><button class="btn" data-act="guild-confirm-no">Thôi</button><button class="btn danger" data-act="guild-op" data-op="${leader && g.members.length === 1 ? 'disband' : 'leave'}">Đồng ý</button></div>`
          : `<button class="btn block" data-act="guild-ask" data-op="${leader && g.members.length === 1 ? 'disband' : 'leave'}">${leader && g.members.length === 1 ? 'Giải tán bang' : 'Rời bang'}</button>`}
        ${leader && g.members.length > 1 ? '<p class="small muted">Bang chủ muốn rời thì nhường bang chủ cho người khác trước.</p>' : ''}
      </div>`;
  }

  // Chiến bang (H5): trận đang chiến, lời tuyên chiến đang chờ, tuyên chiến theo ký hiệu bang, lịch sử.
  function viewGuildWar(g, staff) {
    const w = g.war, pend = g.war_pending, hist = g.war_history || [];
    const left = w ? Math.max(0, Math.ceil((w.ends_at * 1000 - Date.now()) / 60000)) : 0;
    const out = { win: ['Thắng', 'good'], lose: ['Thua', 'bad'], draw: ['Hòa', ''] };
    return `<div class="card" id="guild-war"><h3>⚔ Chiến bang</h3>
      ${w ? `<p>Đang chiến với <span class="guild-tag">[${esc(w.enemy.tag)}]</span> ${esc(w.enemy.name)}: <b class="num">${w.mine} – ${w.theirs}</b> <span class="small muted">· còn ${left} phút</span></p>
          <p class="small muted">Thắng thành viên bang địch ở đấu trường để ghi điểm (mỗi đối thủ tối đa vài lần). Tên người bang địch trên bản đồ màu đỏ.</p>
          ${staff ? '<button class="btn danger" data-act="guild-war-surrender">Đầu hàng</button>' : ''}`
        : pend && staff ? `<p>Bang <span class="guild-tag">[${esc(pend.tag)}]</span> ${esc(pend.name)} tuyên chiến bang bạn!</p>
          <div class="btn-row"><button class="btn" data-act="guild-op" data-op="war_decline">Từ chối</button><button class="btn primary" data-act="guild-op" data-op="war_accept">Nhận chiến</button></div>`
        : staff ? `<form id="guild-war-form" class="chat-form"><input type="text" id="war-tag" maxlength="4" placeholder="Ký hiệu bang địch" autocapitalize="characters"><button class="btn primary" type="submit">Tuyên chiến</button></form>
          <p class="small muted">Bang kia cần có bang chủ / phó bang online để nhận. Trận kéo dài ${RULES.warMinutes} phút; bang thắng được quỹ +${fmt(RULES.warFund)}, ai ghi điểm nhận ${fmt(RULES.warGold)} vàng.</p>`
        : '<p class="small muted">Bang chưa chiến với ai. Bang chủ / phó bang tuyên chiến.</p>'}
      ${hist.length ? `<div class="list">${hist.map((h) => `<div class="item"><div class="grow"><span class="guild-tag">[${esc(h.enemy ? h.enemy.tag : '?')}]</span> ${esc(h.enemy ? h.enemy.name : 'Bang đã giải tán')}</div><span class="num">${h.mine} – ${h.theirs}</span> <span class="tag ${out[h.result][1]}">${out[h.result][0]}</span></div>`).join('')}</div>` : ''}
    </div>`;
  }

  // Sổ tay: dải 5 cấp theo cấp loài, rồi 👑 trùm vùng, 👑 chúa tể
  function beastGroups(all, bosses) {
    const lords = all.filter((m) => m.lord), plain = all.filter((m) => !m.lord && !bosses.includes(m));
    const bands = new Map();
    for (const m of plain.slice().sort((a, b) => a.level - b.level)) {
      const b = Math.floor((Math.max(m.level, 1) - 1) / 5);
      if (!bands.has(b)) bands.set(b, []);
      bands.get(b).push(m);
    }
    return [...bands].map(([b, l]) => [`Cấp ${b * 5 + 1}–${b * 5 + 5}`, l])
      .concat([['👑 Trùm vùng', bosses], ['👑 Chúa tể', lords.sort((a, b) => a.level - b.level)]].filter(([, l]) => l.length));
  }

  // ---------- Sổ tay quái vật ----------
  let bestiaryOpen = false;
  function viewBestiary() {
    // mọi loài như HacLong.Game.Bestiary.species (bỏ quái bản đồ sâu vùng chuyển sinh cũ, không còn xuất hiện); chia
    // nhóm theo dải 5 cấp, trùm vùng và chúa tể riêng (DECISIONS "Bỏ nhãn chính / phụ / tự do")
    const bosses = ZONES.map((z) => z.boss);
    const main = ZONES.flatMap((z) => z.monsters);
    const side = (window.GAME_DATA.SIDE_MONSTERS || []).filter((m) => !m.depth && !main.some((x) => x.id === m.id) && !bosses.some((x) => x.id === m.id));
    const all = main.concat(bosses, side);
    const count = (id) => (P.bestiary && P.bestiary[id]) || 0;
    const seen = all.filter((m) => count(m.id) > 0).length;
    const cell = (m) => {
      const n = count(m.id), stars = n >= 100 ? '★★' : n >= 25 ? '★' : '';
      return `<div class="beast ${n ? '' : 'unseen'}" title="${n ? esc(m.name) : '???'}">
        ${sprite(m.id, '', n ? m.name : '')}
        <span class="small">${n ? esc(m.name) : '???'}</span>
        <span class="small num">${n ? `${fmt(n)} con` : ''}${stars ? ` <b class="stars">${stars}</b>` : ''}</span>
      </div>`;
    };
    const group = (title, list) => `<h4 class="small muted">${title} · ${list.filter((m) => count(m.id) > 0).length}/${list.length}</h4><div class="bestiary">${list.map(cell).join('')}</div>`;
    return `<div class="card">
      <div class="row">${icon('open-book', 'lg')}<div class="grow"><h3>Sổ tay quái vật</h3>
        <p class="small muted">Hạ 25 con một loài: +5% sát thương lên loài đó (★), 100 con: +10% (★★), mỗi mốc kèm thưởng vàng.</p></div>
        <span class="tag gold num">${seen}/${all.length}</span></div>
      ${bestiaryOpen ? beastGroups(all, bosses).map(([t, l]) => group(t, l)).join('') : ''}
      <button class="btn block" data-act="bestiary-toggle">${bestiaryOpen ? 'Thu gọn' : 'Xem sổ tay'}</button>
    </div>`;
  }

  // ---------- Nhân vật ----------
  // 4 chỉ số như MU; chỉ số nào tăng tấn công / phòng thủ tùy lớp (CLASSES[lớp].derived)
  const STAT_INFO = {
    str: ['Sức mạnh', 'Tấn công (Kiếm Sĩ, Đấu Sĩ, một phần Tiên Nữ)'],
    agi: ['Nhanh nhẹn', 'Chí mạng, né, phòng thủ; tấn công của Tiên Nữ'],
    vit: ['Thể lực', 'Máu tối đa'],
    ene: ['Năng lượng', 'MP tối đa; tấn công của Phù Thủy, Đấu Sĩ'],
  };

  // Tên món đồ kèm cấp nâng cấp (+1…+11) nếu có.
  // cấp ép: món trên người, hoặc món trong thùng đồ chung (`view.storage.ups`, DECISIONS "Nhiều nhân vật")
  const upLevel = (id) => (P.upgrades && P.upgrades[id]) || (P.view && P.view.storage && P.view.storage.ups && P.view.storage.ups[id]) || 0;
  // cấp tính chỉ số: từ +10 mỗi cấp gấp đôi (như Engine.effective_level)
  const effLevel = (l) => L.effLevel(l, UPGRADE.double_from);
  // % sát thương / hấp thụ cánh bậc `tier` cộng thêm ở +`lv` (server tính sẵn: Engine.wing_up/3)
  const wingUp = (key, tier, lv) => ((RULES.wingUp[key] || [])[Math.min(Math.max(tier || 1, 1), 3) - 1] || [])[lv || 0] || 0;
  // cấp tính chỉ số đồ (như Engine.upgrade_eff): `eff` của bước ép
  const upEff = (l) => (l > 0 ? ((UPGRADE.steps.find((s) => s.level === l) || {}).eff ?? effLevel(l)) : 0);
  // màu viền theo cấp nâng (+7, +9, +11)
  const upClass = L.upClass;
  // Món đồ theo id: đồ thường trong ITEMS, đồ riêng từng món (id bắt đầu bằng #) do server gửi.
  const isGear = (id) => typeof id === 'string' && id[0] === '#';
  // món trong thùng đồ chung (Thủ Kho) nằm ở `view.storage.items`, không thuộc túi / đang mặc
  const itemOf = (id) => (isGear(id) ? P.view.gear[id] || ((P.view.storage || {}).items || {})[id] : ITEMS[id]);
  // Loại món kiểu MU (DECISIONS B-15, `Gear.kind/1`): đồ thường có May mắn / Kỹ năng / dòng cộng thêm (xanh),
  // đồ hoàn hảo (lục), đồ Thần
  const KIND_CLS = { opt: 'k-opt', exc: 'exc', anc: 'anc' };
  const KIND_NAME = { exc: 'Hoàn hảo', anc: 'Đồ Thần' };
  // nhãn ngắn như `Gear.label/1`: Đồ Thần / Hoàn hảo / cộng thêm N ("+N" chỉ dành cho cấp ép)
  const kindTag = (it) => KIND_NAME[it.kind] || (it.opt ? `cộng thêm ${it.opt * lineVal(it)}` : '');
  // nhãn ngắn cho đồ bản riêng trong danh sách chọn: loại và / hoặc cấp nâng
  const gearTag = (id) => { const it = itemOf(id), up = upLevel(id); return [kindTag(it), up ? `+${up}` : ''].filter(Boolean).map((x) => ` (${x})`).join(''); };
  const itemName = (id) => {
    const it = itemOf(id);
    const name = KIND_CLS[it.kind] ? `<span class="${KIND_CLS[it.kind]}">${esc(it.name)}</span>` : it.name;
    return name + (upLevel(id) ? ` <span class="up-lv">+${upLevel(id)}</span>` : '') + (it.locked ? ' <span class="lock-ic" title="Đã khóa">🔒</span>' : '');
  };

  // Phase 15b: đồ theo lớp (`classes`, cánh dùng `cls`) và yêu cầu chỉ số (`req`, so với chỉ số gốc)
  const STAT_VI = { str: 'Sức mạnh', agi: 'Nhanh nhẹn', vit: 'Thể lực', ene: 'Năng lượng' };
  const classOk = (it) => (!it.cls || it.cls === P.cls) && (!it.classes || !it.classes.length || it.classes.includes(P.cls));
  const reqShort = (it) => Object.entries(it.req || {}).some(([k, v]) => (P.stats[k] || 0) < v);
  const cantWear = (it) => (it.level && P.level < it.level) || !classOk(it) || reqShort(it);

  // `sep`: ngăn cách các chỉ số (" · " trên một dòng ở danh sách; "<br>" mỗi chỉ số một dòng ở bảng chi tiết)
  function itemStat(it, id, up = upLevel(id), sep = ' · ') {
    const b = id ? P.view.bonus[id] || 0 : 0;
    if (it.slot === 'wing') {
      const dmg = Math.round((it.dmg + wingUp('dmg', it.tier, up)) * 100);
      const abs = Math.round(Math.min(RULES.wingAbsorbMax, it.absorb + wingUp('absorb', it.tier, up)) * 100);
      return [`Phòng thủ +${it.def}${b ? ` <span class="up">+${b}</span>` : ''}`, `Sát thương +${dmg}%`, `Nhận sát thương −${abs}%`, CLASSES[it.cls].name].join(sep);
    }
    // kháng hệ kiểu MU (nhẫn / dây chuyền theo hệ): base + per_up × cấp ép, giảm sát thương kỹ năng quái cùng hệ
    const rs = (RULES.monsterSkills || {}).resist, rel = rs && rs.items[it.base || it.id];
    const res = rel ? `${sep}Kháng ${(RULES.elements || {}).icons ? RULES.elements.icons[rel] + ' ' : ''}${(RULES.elements || {}).names ? RULES.elements.names[rel] : rel} ${Math.round((rs.base + rs.per_up * (up || 0)) * 100)}%` : '';
    if (it.atk) return `Tấn công +${it.atk}${b ? ` <span class="up">+${b}</span>` : ''}${res}`;
    if (it.hp) { const bh = id ? (P.view.bonusHp || {})[id] || 0 : 0; return `Máu tối đa +${it.hp}${bh ? ` <span class="up">+${bh}</span>` : ''}${b ? `${sep}Phòng thủ <span class="up">+${b}</span>` : ''}${res}`; }
    if (it.def) return `Phòng thủ +${it.def}${b ? ` <span class="up">+${b}</span>` : ''}${res}`;
    // Bình Máu Lớn (DECISIONS "Bình Máu Lớn theo % máu khi đánh quái"): đánh quái hồi theo % máu tối đa nếu nhiều hơn
    if (it.heal && it.heal_pct) return `Hồi ${fmt(it.heal)} máu (đánh quái: ${Math.round(it.heal_pct * 100)}% máu tối đa nếu nhiều hơn)`;
    if (it.heal) return `Hồi ${fmt(it.heal)} máu`;
    if (it.mana) return `Hồi ${fmt(it.mana)} MP`;
    return '';
  }

  // Bảng nhân vật theo bố cục MU Web (charsheet): tên, lớp · cấp, EXP, 4 chỉ số với nút [+]
  // (bấm nhiều lần gom thành một lệnh `alloc`), điểm còn, rồi chỉ số chiến đấu do server tính.
  function viewHero() {
    const d = P.view.derived, c = CLASSES[P.cls];
    const free = P.points - allocPendingTotal();
    const need = P.view.xpToNext;
    // Phase 13: phần cộng thêm (thú cưng + món ăn cộng %; đồ không cộng chỉ số, B-15)
    const ex = P.view.extra || {};
    const pc = (v) => (v ? ` <span class="up" title="Thú cưng + món ăn">+${Math.round(v * 100)}%</span>` : '');
    const fl = (v) => (v ? ` <span class="up" title="Thú cưng">+${fmt(v)}</span>` : '');
    const kv = (k, v, cls) => `<div class="kv"><span>${k}</span><span class="num ${cls || ''}">${v}</span></div>`;
    const kvh = (key, k, v) => `<button class="kv kv-help" data-act="stat-help" data-k="${key}" aria-expanded="${statHelp === key}"><span>${k} <span class="help-i" aria-hidden="true">ⓘ</span></span><span class="num">${v}</span></button>${statHelp === key ? `<p class="small stat-help">${esc(statHelpText(key, d))}</p>` : ''}`;
    const stat = (k) => {
      const [n, hint] = STAT_INFO[k], pend = allocPending[k] || 0;
      return `<div class="statrow" title="${esc(hint)}">
        <span>${n}</span>
        <span class="num">${P.stats[k]}${pend ? `<span class="pending">+${pend}</span>` : ''}</span>
        <button class="btn" data-act="alloc-add" data-stat="${k}" ${free > 0 ? '' : 'disabled'} aria-label="Cộng 1 điểm ${n}">+</button>
      </div>`;
    };
    return `
      <div class="card charsheet" data-panel="character">
        <h3 class="panel-title">Nhân vật</h3>
        <div>${P.title ? `<span class="title-tag">${esc(achTitle(P.title))}</span>` : ''}<h2 class="display">${esc(P.name)}</h2>
          <div class="small muted">${c.name} · ${P.rebirths ? `Chuyển sinh ${P.rebirths} · ` : ''}Cấp ${P.level}</div>
          <button class="btn small-btn" data-act="profile" data-uid="${Net.userId}">📜 Hồ sơ</button></div>
        <hr class="sep">
        ${kv('EXP', P.level >= RULES.maxLevel ? 'Cấp tối đa' : `${fmt(P.xp)} / ${fmt(need)}`)}
        <hr class="sep">
        ${Object.keys(STAT_INFO).map(stat).join('')}
        ${kv('Điểm còn', free, free > 0 ? 'free' : '')}
        ${P.view.respecFree ? `<p class="small muted">Chí mạng nay chủ yếu đến từ đồ (Excellent, May mắn, thú cưng); Nhanh nhẹn chỉ cộng tối đa ${Math.round(((RULES.combatHelp || {}).crit || {}).max * 100)}% chí mạng. Bạn được đặt lại điểm miễn phí một lần.</p>
        <button class="btn small-btn" data-act="respec">↺ Đặt lại điểm (miễn phí, 1 lần)</button>` : ''}
        <p class="small muted">Mỗi lần lên cấp nhận ${c.points} điểm. Điểm đã cộng không gỡ được.</p>
        <hr class="sep">
        <p class="small muted">Bấm vào từng chỉ số để xem cách tính và dùng ở đâu.</p>
        ${kvh('atk', 'Tấn công', `${fmt(d.atkMin)} ~ ${fmt(d.atkMax)}${pc(ex.atk)}`)}
        ${kvh('hit', 'Trúng quái cùng cấp', `${Math.round(d.hitRate * 100)}%`)}
        ${kvh('def', 'Phòng thủ', `${fmt(d.def)}${pc(ex.def)}`)}
        ${kvh('crit', 'Chí mạng', `${Math.round(d.crit * 100)}% ×${d.critMult.toFixed(2)}`)}
        ${kvh('dodge', 'Né đòn', `${Math.round(d.dodge * 100)}%`)}
        ${d.wingDmg ? kvh('wing', 'Cánh', `+${Math.round(d.wingDmg * 100)}% sát thương<br>−${Math.round(d.wingAbsorb * 100)}% nhận`) : ''}
        ${d.ignoreDef ? kvh('ign', 'Bỏ qua phòng thủ', `${Math.round(d.ignoreDef * 100)}%`) : ''}
        ${kvh('hp', 'Máu', `${fmt(P.hp)} / ${fmt(d.maxHp)}${pc(ex.hp)}${fl(ex.hpFlat)}`)}
        ${kvh('mp', 'MP', `${fmt(P.mp || 0)} / ${fmt(d.maxMp)}${fl(ex.mpFlat)}`)}
        ${kvh('pvp', 'Đánh quái và đánh người khác nhau thế nào?', '')}
        ${P.food ? kv('Món ăn', `${esc(ITEMS[P.food.id].name)} · còn ${P.food.left} trận`) : ''}
        ${P.drink ? kv('Đồ uống', `${esc(ITEMS[P.drink.id].name)} · còn ${P.drink.left} trận`) : ''}
      </div>`;
  }

  // Bấm vào từng dòng chỉ số ở tab Nhân vật: giải thích cách tính và dùng ở đâu (số từ `RULES.combatHelp`)
  let statHelp = null;
  function statHelpText(key, d) {
    const H = RULES.combatHelp || {}, pc = (x) => `${Math.round(x * 10000) / 100}%`;
    const sp = H.spread || [1, 1], hit = H.hit || {}, cr = H.crit || {}, cm = H.critMult || {}, dg = H.dodge || {}, pv = H.pvp || {};
    switch (key) {
      case 'atk': return `Mỗi đòn lấy ngẫu nhiên ${pc(sp[0])}–${pc(sp[1])} tấn công (${fmt(d.atkMin)} ~ ${fmt(d.atkMax)}). Gồm hệ số lớp theo Sức mạnh / Nhanh nhẹn / Năng lượng, công vũ khí và dây chuyền, ép +N, dòng cộng thêm; nhân thú cưng, món ăn (phần % xanh), rồi Excellent, đủ bộ, đồ Thần. Kỹ năng nhân thêm hệ số của kỹ năng (vd. 140%).`;
      case 'hit': return `Chỉ dùng khi đánh quái: tỉ lệ trúng = AR / (AR + cấp quái × ${hit.monster_dr}), trong khoảng ${pc(hit.min)}–${pc(hit.max)}. AR = cấp × ${hit.level} + Nhanh nhẹn × ${hit.agi} (cộng Excellent). Quái cấp cao hơn thì khó trúng hơn. Kỹ năng luôn trúng. Đánh người thì không dùng số này mà tùy né của đối thủ.`;
      case 'def': return `Sát thương nhận = đòn² / (đòn + phòng thủ), không dưới ${pc(H.softFloor)} đòn; đòn bằng đúng phòng thủ của bạn (${fmt(d.def)}) chỉ còn một nửa. Gồm thủ mọi món giáp, khiên, cánh, mũ, quần, găng, giày, nhẫn, cộng ép và dòng cộng thêm; nhân thú / món ăn / Đài, đủ bộ, đồ Thần. Dùng như nhau khi bị quái hay người đánh.`;
      case 'crit': return `Tỉ lệ = ${pc(cr.base)} + Nhanh nhẹn × ${pc(cr.per_agi)} (tối đa ${pc(cr.max)}), cộng Excellent và May mắn vũ khí. Đòn chí mạng nhân ×${d.critMult.toFixed(2)} (= ${cm.base} + Nhanh nhẹn × ${cm.per_agi}, tối đa ×${cm.max}). Có ở đòn thường và kỹ năng khi đánh quái, Đồ sát, Đấu trường. Quái chí mạng ${pc(H.monsterCrit)} ×${H.monsterCritMult}.`;
      case 'dodge': return `Tỉ lệ = ${pc(dg.base)} + Nhanh nhẹn × ${pc(dg.per_agi)} (tối đa ${pc(dg.max)}), nhân Excellent "tỉ lệ phòng thủ", trần cuối ${pc(dg.max_total)}; cộng thêm buff né (Ảnh Bộ…), tổng tối đa ${pc(dg.max_with_buff)}. Né được đòn thường của quái và của người (Đồ sát, Đấu trường). Không né được đòn đặc biệt của quái và kỹ năng của người.`;
      case 'wing': return `Mọi đòn của bạn +${pc(d.wingDmg)} sát thương; đòn nhận vào chỉ còn ${pc(1 - d.wingAbsorb)}. Ép cánh: +1 → +9 tăng ít, +10 và +11 tăng mạnh; cánh bậc cao tăng hấp thụ nhiều hơn; hấp thụ tối đa ${pc(RULES.wingAbsorbMax)}. Có tác dụng cả khi đánh quái lẫn đánh người.`;
      case 'ign': return `Đòn của bạn bỏ qua ${pc(d.ignoreDef)} phòng thủ mục tiêu (dòng phụ của cánh), cả quái lẫn người.`;
      case 'hp': return 'Theo hệ số lớp, Thể lực và cấp; cộng nhẫn máu, đủ bộ giáp, đồ Thần, dòng cánh; nhân thú cưng / món ăn và Excellent "máu tối đa". Hết máu là gục.';
      case 'mp': return 'Theo hệ số lớp và Năng lượng, cộng dòng cánh, nhân Excellent "MP tối đa". Kỹ năng tốn MP (tốn thêm theo cấp kỹ năng); MP hồi dần mỗi lượt và theo Năng lượng.';
      case 'pvp': return `Đánh quái: bạn trúng theo "Trúng quái cùng cấp", quái không né. Đánh người (Đồ sát, Đấu trường): đòn thường trúng hay không tùy né của đối thủ (né ×${pv.dodge_mult}), kỹ năng luôn trúng; mọi sát thương lên người ×${pv.dmg_mult} rồi nhân theo lớp và số lần chuyển sinh của người bị đánh (bảng ở Kho Đồ); tỉ lệ chí mạng ×${pv.crit_rate_mult}. Cánh, Excellent giảm sát thương và bỏ qua phòng thủ của cả hai bên đều tính. Hiệu ứng có tác dụng lên nhau: choáng (tỉ lệ ×${pv.stun_mult}, mất một lượt, vừa thoát choáng thì kháng ${pv.stun_immune} lượt), suy yếu, độc; thủ thế, khiên, Bất Tử, Ảnh Bộ, thú cưng và Long Vương Hồi Sinh của người bị đánh vẫn đỡ đòn; mỗi trận chỉ được cứu một lần (Bất Tử hoặc Long Vương Hồi Sinh). Bình máu hồi ×${pv.potion_mult} nhưng mỗi bình tối đa ${Math.round(pv.potion_cap_pct * 100)}% máu tối đa, mỗi ${pv.potion_cd} lượt uống được một lần, tối đa ${pv.potion_max} bình mỗi trận; bình mana tương tự (mỗi bình tối đa ${Math.round(pv.mana_cap_pct * 100)}% MP tối đa, ${pv.mana_cd} lượt một lần, tối đa ${pv.mana_max} bình). Hồi máu bằng kỹ năng và thú cưng ×${pv.heal_mult}. Đồ sát: hai bên luân phiên ra đòn, người tấn công đi trước nhưng đòn mở màn chỉ gây ×${H.slayFirst} sát thương. Đấu trường: đối thủ máy chơi như người thật (uống bình máu, khiên đỡ đòn, chịu độc và suy yếu), đòn mở màn của người thách đấu chỉ gây ×${H.arenaFirst} sát thương.`;
      default: return '';
    }
  }

  // Cộng điểm gom lệnh (như MU Web `alloc.ts`): mỗi lần bấm [+] cộng 1 điểm chờ, 200 ms sau lần bấm
  // cuối mới gửi một lệnh `alloc {stat, n}` cho mỗi chỉ số. Không vượt số điểm còn.
  let allocPending = {};
  let allocTimer = null;
  const allocPendingTotal = () => Object.values(allocPending).reduce((a, b) => a + b, 0);
  function allocAdd(stat) {
    const next = P && L.allocAdd(allocPending, stat, P.points);
    if (!next) return;
    allocPending = next;
    clearTimeout(allocTimer);
    allocTimer = setTimeout(allocFlush, 200);
    render();
  }
  async function allocFlush() {
    const pend = allocPending;
    allocPending = {};
    for (const cmd of L.allocBatches(pend)) {
      while (busy) await new Promise((r) => setTimeout(r, 50)); // đợi lệnh khác xong, không làm mất điểm
      await sendCommand(cmd);
    }
  }

  // ---------- Khác ----------
  // Các phần không thuộc Nhân vật / Túi đồ gom về đây: tab Hành trình cũ (nay bỏ: mục tiêu kế tiếp ở Nhiệm vụ, giờ trùm thế giới ở Bảng Tin; hồi máu, hành trình
  // diệt rồng, bang, đấu trường, sổ tay quái, trùm thế giới, xếp hạng, thành tích, âm thanh, dữ liệu),
  // rồi thú cưng, kỹ năng, danh hiệu, thành tựu;
  // anh quyết sau giữ hay bỏ từng phần.
  // Phase 3: kỹ năng lớp (mở theo cấp) + kỹ năng tháp (mở theo kỷ lục tháp), bộ kỹ năng mang vào trận (RULES.tower_skills.loadout)
  // thông thạo kỹ năng: cấp, sức so với cấp tối đa, thanh điểm, nút đột phá (Bí Kíp / Ngọc Tâm Linh)
  function masteryRow(k) {
    const m = mastery(k.id), SM = RULES.skillMastery || {};
    if (!m) return '';
    const max = SM.max || 10, full = m.lv >= max;
    const brk = m.brk ? `<div class="btn-row">
        <button class="btn small-btn primary" data-act="skill_break" data-skill="${k.id}" data-pay="item" ${(P.inv[SM.item] || 0) >= m.brk.cost ? '' : 'disabled'}>📕 Đột phá (${m.brk.cost} Bí Kíp, có ${P.inv[SM.item] || 0})</button>
        <button class="btn small-btn" data-act="skill_break" data-skill="${k.id}" data-pay="alt" ${(P.inv[SM.alt_item] || 0) >= m.brk.alt ? '' : 'disabled'}>💎 ${m.brk.alt} Ngọc Tâm Linh (có ${P.inv[SM.alt_item] || 0})</button></div>` : '';
    return `<div class="mastery"><span class="tag ${full ? 'gold' : ''}">Cấp ${m.lv}/${max}</span> <span class="small">sức ${m.pct}%</span>
      ${bar('mp', full ? 1 : m.xp - m.prev, full ? 1 : Math.max(1, m.next - m.prev), full ? 'Tối đa' : `${fmt(m.xp)} / ${fmt(m.next)} điểm${m.brk ? ' · cần đột phá' : ''}`)}${brk}</div>`;
  }

  function viewSkills() {
    const open = P.view.skillsOpen || [], set = P.view.skillSet || [];
    const row = (k) => {
      const locked = !open.includes(k.id), slot = set.indexOf(k.id);
      const why = k.fx === 'dragons' ? 'dắt Hắc Long Chân Thân để dùng' : k.floor ? `mở khi kỷ lục tháp đạt tầng ${k.floor} (đang ${P.tower_best || 0})` : `mở ở cấp ${k.level}`;
      return `<div class="item ${locked ? 'locked' : ''}">${icon(k.icon, 'lg')}<div class="grow">
          <div class="name">${elTag(k.element)} ${esc(k.name)}${k.floor ? ` <span class="tag">Tầng ${k.floor}</span>` : ''}${slot >= 0 ? ` <span class="tag gold">Ô ${slot + 1}</span>` : ''}${locked ? ` <span class="small" style="color:var(--bad)">· ${why}</span>` : ''}</div>
          ${locked ? '' : `<div class="small muted">${esc(skillDesc(k))} Tốn ${skillMp(k)} MP, ${k.cooldown ? `hồi chiêu ${mastery(k.id) ? mastery(k.id).cd : k.cooldown} lượt` : 'không hồi chiêu'}.</div>`}
          ${locked ? '' : masteryRow(k)}</div></div>`;
    };
    const c = CLASSES[P.cls];
    // B4: kỹ năng chưa mở chỉ ghi tên + điều kiện; Tháp Vô Tận thu gọn khi chưa mở cái nào (DECISIONS "Giao diện B1–B8")
    const towerOpen = (c.tower_skills || []).some((k) => open.includes(k.id));
    return `
      <div class="card"><div class="row"><h3 class="grow">Kỹ năng</h3><button class="btn small-btn primary" data-act="skill-pick-open">⚙ Chọn bộ kỹ năng</button></div>
        <details class="skill-help"><summary class="small">Cách luyện kỹ năng, nguyên tố</summary><p class="small muted">Dùng kỹ năng khi đánh quái để luyện lên cấp (tối đa ${(RULES.skillMastery || {}).max || 10}, cấp càng cao càng mạnh, ít MP, hồi chiêu nhanh hơn); quái thấp hơn mình quá ${(RULES.skillMastery || {}).level_gap || 10} cấp không cho điểm, trùm cho nhiều hơn, tự đánh được một nửa. Cấp 5 và 10 cần đột phá bằng Bí Kíp (rơi từ trùm) hoặc Ngọc Tâm Linh.<br>
        Mang tối đa ${(RULES.towerSkills || {}).loadout || 4} kỹ năng vào trận. Nguyên tố (kỹ năng khắc quái +${Math.round((EL.strong || 0) * 100)}% sát thương, bị quái khắc −${Math.round((EL.weak || 0) * 100)}%):<br>${elOrder().map((e) => `${elTag(e)} khắc ${(EL.beats[e] || []).map(elTag).join('')}`).join('<br>')}</p></details>
        <h4>Kỹ năng lớp</h4><div class="list">${c.skills.map(row).join('')}</div>
        <details class="skill-tower" ${towerOpen ? 'open' : ''}><summary><h4>Kỹ năng Tháp Vô Tận</h4></summary><div class="list">${(c.tower_skills || []).map(row).join('')}</div></details>
        ${RULES.petSkill ? `<h4>Kỹ năng thú</h4><div class="list">${row(((P.view.petSkills || [])[0]) || RULES.petSkill)}</div>` : ''}
      </div>${viewCombo()}${viewSkillPick()}`;
  }

  // ---------- Menu → Sự kiện (DECISIONS "Menu Sự kiện") ----------
  // cùng dữ liệu, cùng cách ghi với thẻ quản trị 📅 Lịch sự kiện (`events` trong T_BODY); tải lại mỗi 60 giây khi đang mở
  // nút ⓘ mỗi sự kiện (DECISIONS "Menu Sự kiện: hướng dẫn"): mở / đóng hướng dẫn chi tiết (server gửi `guides`, số từ dữ liệu game)
  const evMenu = { list: null, guides: {}, open: null, at: 0, busy: false };
  async function loadEventsMenu(force) {
    if (evMenu.busy || (!force && evMenu.list && Date.now() - evMenu.at < 60000)) return;
    evMenu.busy = true;
    try { const r = await Net.eventsSchedule(); evMenu.list = r.events; evMenu.guides = r.guides || {}; evMenu.at = Date.now(); if (r.now) evMenu.skew = r.now * 1000 - Date.now(); evCheck(); } catch (e) { if (force) toast(e.msg || 'Không tải được.', true); }
    evMenu.busy = false;
    if (onMenu('events')) refresh();
  }

  // ---------- C1 báo trước sự kiện, C2 nút Đi tới, E1 đếm ngược trên HUD (DECISIONS "Tính năng C1–C6") ----------
  // Lịch tải ngầm mỗi 60 giây (cùng lệnh Menu → Sự kiện). Báo một lần ở mỗi mốc `RULES.eventNav.alert_min` phút trước khi mở
  // và một lần lúc mở (chỉ khi lần tải trước còn chưa mở, khỏi báo dồn lúc mới vào game). Tắt trong Cài đặt → Hiển thị.
  const evAlertOn = () => pref('hl-ev-alert', '1') !== '0';
  const evNav = (id) => ((RULES.eventNav || {}).go || {})[id] || null;
  const evNow = () => Date.now() + (evMenu.skew || 0);
  const evSeen = { said: new Set(), open: null };
  function evCheck() {
    const l = evMenu.list || [], now = evNow() / 1000, mins = (RULES.eventNav || {}).alert_min || [];
    const openNow = new Set(l.filter((x) => x.until && x.state).map((x) => x.id));
    if (evAlertOn() && P && !P.battle) {
      for (const x of l) {
        if (x.until && x.state) {
          if (evSeen.open && !evSeen.open.has(x.id)) { evSeen.open.add(x.id); evBanner(x, null); return evDone(openNow); }
          continue;
        }
        if (!x.at || x.at <= now) continue;
        const left = (x.at - now) / 60;
        const m = mins.filter((k) => left <= k).sort((a, b) => a - b)[0];
        const key = `${x.id}:${x.at}:${m}`;
        if (m != null && !evSeen.said.has(key)) { evSeen.said.add(key); evBanner(x, Math.max(1, Math.ceil(left))); return evDone(openNow); }
      }
    }
    evDone(openNow);
  }
  function evDone(openNow) { evSeen.open = openNow; evHudTick(); }
  let evBannerT = null;
  function evBanner(x, left) {
    clearTimeout(evBannerT);
    let b = $('#ev-alert');
    if (!x) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'ev-alert'; b.className = 'ev-alert'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
    const msg = left == null ? `${esc(x.name)} đang mở!` : `${esc(x.name)} mở sau ${left} phút`;
    b.innerHTML = `<span class="grow">⏰ ${msg}</span>${evNav(x.id) ? `<button class="btn primary small-btn" data-act="ev-go" data-id="${esc(x.id)}">Đi ngay</button>` : `<button class="btn small-btn" data-act="ev-open">Xem</button>`}<button class="btn small-btn" data-act="ev-alert-x" aria-label="Đóng">✕</button>`;
    Sound.play('ev_bell');
    evBannerT = setTimeout(() => evBanner(null), 25000);
  }
  // dịch chuyển tới bản đồ của sự kiện rồi đi tới NPC (bước vào NPC là mở thẻ của sự kiện)
  async function goEvent(id) {
    const g = evNav(id);
    if (!g || !P) return;
    if (P.battle) { toast('Đang trong trận.', true); return; }
    if (P.pos.map !== g.map) { await travelTo(g.map); if (!P || P.pos.map !== g.map) return; }
    goTab('map');
    const n = g.npc && ((WORLD.maps[g.map] || {}).npcs || []).find((q) => q.id === g.npc);
    if (n) walkTo(n.at[0], n.at[1]);
  }
  // E1: sự kiện gần nhất (đang cho vào thì giờ đóng, không thì giờ mở trong 60 phút tới) — chữ đếm ngược trên HUD
  function evNext() {
    if (!evAlertOn()) return null;
    const now = evNow() / 1000;
    let best = null;
    for (const x of evMenu.list || []) {
      const open = x.until && x.state, t = open ? x.until : x.at;
      if (!t || t <= now || (!open && t - now > 3600)) continue;
      if (!best || (open && !best.open) || (open === best.open && t < best.t)) best = { x, t, open };
    }
    return best;
  }
  function evHudHtml() {
    const b = evNext();
    if (!b) return '';
    const s = Math.max(0, Math.round(b.t - evNow() / 1000)), mm = Math.floor(s / 60), ss = String(s % 60).padStart(2, '0');
    return `<button class="hud-ev${b.open ? ' open' : ''}" data-act="ev-open" aria-label="Lịch sự kiện">⏰ <span class="nm">${esc(b.x.name.replace(/^\S+\s/, ''))}</span> <span class="num">${b.open ? 'đóng sau ' : ''}${mm}:${ss}</span></button>`;
  }
  function evHudTick() { const h = $('#hud-ev'); if (h) { const v = evHudHtml(); if (h.innerHTML !== v) h.innerHTML = v; } }
  setInterval(evHudTick, 1000);
  setInterval(() => { if (P && document.visibilityState === 'visible') loadEventsMenu(); }, 60000);
  function viewEventsMenu() {
    const l = evMenu.list;
    return `<div class="card"><div class="row"><h3 class="grow">Lịch sự kiện</h3><button class="btn small-btn" data-act="events-reload" aria-label="Tải lại lịch sự kiện">↻</button></div>
      <p class="small muted">Sự kiện đang mở trước, rồi sắp mở theo giờ (giờ máy bạn). Bấm ⓘ để xem cách tham gia, cách chơi, thưởng.</p>
      ${l == null ? '<p class="small muted">Đang tải…</p>' : !l.length ? '<p class="small muted">Không có sự kiện nào.</p>' : `<table class="adm-table ev-table"><tr><th>Sự kiện</th><th>Lúc</th><th>Trạng thái</th></tr>${evRows(l, (x) => {
        const g = evMenu.guides[x.id], open = g && evMenu.open === x.id;
        const nm = g ? `<button class="ev-help" data-act="ev-help" data-id="${esc(x.id)}" aria-expanded="${open}" aria-label="Hướng dẫn ${esc(x.name)}">${esc(x.name)} <span class="help-i" aria-hidden="true">ⓘ</span></button>` : esc(x.name);
        const go = evNav(x.id) ? ` <button class="btn small-btn ev-go" data-act="ev-go" data-id="${esc(x.id)}" aria-label="Đi tới ${esc(x.name)}">📍 Đi tới</button>` : '';
        const row = `<tr${open ? ' class="open"' : ''}><td>${nm}${go}</td>${evCells(x)}</tr>`;
        return row + (open ? `<tr class="ev-guide-row"><td colspan="3"><div class="stat-help ev-guide"><b>${esc(g.title)}</b><ul>${g.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></td></tr>` : '');
      }, 3)}</table>`}</div>${viewEvHistory()}`;
  }
  // C6 (DECISIONS "Tính năng C1–C6"): các lần nhận thưởng sự kiện gần nhất (hạng, vàng, đồ) — mở thì mới tải
  const evHist = { open: false, list: null };
  async function loadEvHistory() {
    try { evHist.list = (await Net.eventHistory()).list; } catch (e) { toast(e.msg || 'Không tải được.', true); evHist.list = evHist.list || []; }
    if (onMenu('events')) refresh();
  }
  function viewEvHistory() {
    const names = Object.fromEntries((evMenu.list || []).map((x) => [x.id, x.name]));
    const l = evHist.list;
    const body = !evHist.open ? '' : l == null ? '<p class="small muted">Đang tải…</p>' : !l.length ? '<p class="small muted">Chưa nhận thưởng sự kiện nào.</p>'
      : `<div class="list">${l.map((r) => {
        const got = [r.gold ? `${icon('two-coins')}${fmt(r.gold)}` : '', ...Object.entries(r.items || {}).map(([k, n]) => `${esc(itName(k))} ×${fmt(n)}`)].filter(Boolean).join(' · ');
        return `<div class="item ev-hist"><div class="grow"><div class="name">${esc(names[r.event] || r.note || r.event)}${r.rank ? ` <span class="tag gold">Hạng ${r.rank}</span>` : ''}</div>
          <div class="small">${got || '<span class="muted">—</span>'}</div><div class="small muted">${new Date(r.at).toLocaleString('vi-VN')}</div></div></div>`;
      }).join('')}</div>`;
    return `<div class="card"><div class="row"><h3 class="grow">🎁 Thưởng của tôi</h3><button class="btn small-btn" data-act="ev-hist" aria-expanded="${evHist.open}">${evHist.open ? 'Ẩn' : 'Xem'}</button></div>${body}</div>`;
  }

  // ---------- Menu ----------
  const MENU = [
    ['quests', 'scroll-unfurled', 'Nhiệm vụ'],
    ['arena', 'crossed-swords', 'Đấu trường'],
    ['board', 'laurels', 'Xếp hạng'],
    ['events', 'campfire', 'Sự kiện'],
    ['guild', 'hill-fort', 'Bang hội'],
    ['stats', 'trophy', 'Thành tựu'],
    ['pets', 'forest', 'Thú cưng'],
    ['skills', 'sword-spin', 'Kỹ năng'],
    ['bestiary', 'skull-crossed-bones', 'Sổ quái'],
    ['library', 'open-book', 'Thư viện'],
    ['tienlen', 'card-fan', 'Sòng bài'],
    ['settings', 'gear', 'Cài đặt'],
  ];
  const MENU_GROUPS = [
    ['Chiến đấu', ['quests', 'arena', 'events', 'skills']],
    ['Xã hội', ['guild', 'board', 'tienlen']],
    ['Sưu tầm', ['stats', 'pets', 'bestiary', 'library']],
    ['Hệ thống', ['settings', 'admin']],
  ];
  const MENU_DESC = {
    quests: 'Việc làng, nhận thưởng', arena: 'Thách đấu người chơi', events: 'Lịch, giờ vào, phần thưởng', skills: 'Học, nâng, bộ kỹ năng',
    guild: 'Bang, chiến bang', board: 'Bảng xếp hạng', tienlen: 'Bài, Bầu Cua, Lô tô', stats: 'Thành tựu, danh hiệu',
    pets: 'Thú cưng, dắt theo', bestiary: 'Quái đã gặp', library: 'Đồ, quái, bản đồ', settings: 'Hiển thị, âm thanh, tài khoản', admin: 'Công cụ quản trị',
  };
  // chấm đỏ cảnh báo quản trị (D4); rỗng khi không có
  const adminDot = () => '';
  let menuSec = null; // mục Menu đang mở (null: lưới biểu tượng)
  const onMenu = (sec) => tab === 'menu' && menuSec === sec;
  const MENU_VIEW = { quests: () => viewQuests(), arena: () => viewArena(), board: () => viewBoard(), events: () => viewEventsMenu(), guild: () => viewGuildCard(), stats: () => viewStats(), pets: () => viewPets(), skills: () => viewSkills(), bestiary: () => viewBestiary(), library: () => viewLibrary(), settings: () => viewSettings(), admin: () => viewAdmin() };
  function viewMenu() {
    // Sòng bài chỉ hiện khi quản trị mở (anh yêu cầu 2026-11-21)
    const casino = !!(window.TetFx && window.TetFx.info && window.TetFx.info.casino);
    const items = MENU.filter((m) => m[0] !== 'tienlen' || casino).concat(Net.isAdmin ? [['admin', 'crowned-skull', 'Quản trị']] : []);
    if (menuSec && MENU_VIEW[menuSec]) {
      const it = items.find((x) => x[0] === menuSec);
      return `<div class="row menu-head"><button class="btn" data-act="menu-back">‹ Menu</button><h2 class="display grow">${it ? it[2] : ''}</h2></div>${MENU_VIEW[menuSec]()}`;
    }
    const by = Object.fromEntries(items.map((x) => [x[0], x]));
    const cell = ([id, ic, label]) => `<button class="menu-item" data-menu="${id}">${icon(ic, 'lg')}<span class="mi-label">${label}${id === 'quests' && questReady() ? `<span class="points-dot">${questReady()}</span>` : ''}${id === 'admin' ? adminDot() : ''}</span><span class="mi-desc">${MENU_DESC[id] || ''}</span></button>`;
    // B8: chia nhóm (DECISIONS "Giao diện B1–B8"); mục không thuộc nhóm nào (vd mục mới) vào Hệ thống
    const grouped = new Set(MENU_GROUPS.flatMap((g) => g[1]));
    const groups = MENU_GROUPS.map(([name, ids]) => [name, ids.concat(name === 'Hệ thống' ? items.map((x) => x[0]).filter((id) => !grouped.has(id)) : [])]);
    return `<h2 class="display">Menu</h2>${groups.map(([name, ids]) => {
      const row = ids.map((id) => by[id]).filter(Boolean);
      return row.length ? `<section class="menu-group"><h3 class="menu-group-h">${name}</h3><div class="menu-grid">${row.map(cell).join('')}</div></section>` : '';
    }).join('')}`;
  }

  // ---------- Chọn bản đồ (Phase 15a, U2) ----------
  // Mọi bản đồ xếp yếu → mạnh (cấp quái thấp nhất). Tới được: Làng, vùng đã mở, bản đồ phụ đã đi qua cổng.
  let travelQ = '';
  // như Thợ Rèn: hai thẻ bản đồ thường / vùng đất chuyển sinh (`m.cs`), danh sách đỡ dài
  let travelSeg = 'normal';
  const TRAVEL = RULES.travel || { base: 20, perLevel: 4, free: ['village'] };
  const travelCost = (m) => (TRAVEL.free.includes(m.id) ? 0 : TRAVEL.base + TRAVEL.perLevel * (m.min || 0));
  // đủ cấp (≥ cấp quái thấp nhất của bản đồ) là tới được; vàng kiểm riêng (như server: World.can_travel?/2)
  const POLE_WING = ((RULES.poles || {}).min_wing_tier) || 3;
  const poleLocked = (id) => { const w = WORLD.maps[id]; return !!(w && w.pole && ((P.view || {}).wingTier || 0) < POLE_WING); };
  function travelOpen(m) {
    if (!WORLD.maps[m.id] || m.id === 'tower') return false;
    if (TRAVEL.free.includes(m.id)) return true;
    // Tứ Cực: bản đồ cực cần đang mặc cánh cấp 3 (DECISIONS "Tứ Cực: điều kiện cánh cấp 3")
    if (poleLocked(m.id)) return false;
    if (m.cs) return (P.rebirths || 0) >= m.cs && P.level >= m.need;
    return P.level >= (m.min || 0);
  }
  async function travelTo(id) {
    await sendCommand({ act: 'travel', to: id });
    if (P && P.pos.map === id) { Sound.play('portal'); goTab('map'); }
  }
  function viewTravel() {
    const all = LIB.maps.filter((m) => m.id !== 'tower');
    return `<div class="card"><div class="row"><h3 class="grow">🗺 Chọn bản đồ</h3><span class="small muted">phím M</span></div>
      <p class="small muted">Đủ cấp (≥ cấp quái thấp nhất) và đủ vàng là đi được: ${TRAVEL.base} + ${TRAVEL.perLevel} × cấp quái thấp nhất (Làng miễn phí). Vùng đất chuyển sinh (cấp quái 52–150): cần chuyển sinh đủ số lần ghi bên cạnh và cấp ${(LIB.maps.find((m) => m.cs) || {}).need || 40}+.</p>
      <div class="seg"><button class="btn ${travelSeg === 'world' ? 'primary' : ''}" data-act="travel-seg" data-seg="world">🌐 Thế giới</button><button class="btn ${travelSeg === 'normal' ? 'primary' : ''}" data-act="travel-seg" data-seg="normal">Bản đồ <span class="small">${all.filter((m) => !m.cs).length}</span></button>${all.some((m) => m.cs) ? `<button class="btn ${travelSeg === 'cs' ? 'primary' : ''}" data-act="travel-seg" data-seg="cs">Cần chuyển sinh <span class="small">${all.filter((m) => m.cs).length}</span></button>` : ''}</div>
      ${travelSeg === 'world' ? worldMap() : `<input type="search" id="travel-q" class="lib-q" placeholder="Tìm bản đồ…" value="${esc(travelQ)}" autocomplete="off" aria-label="Tìm bản đồ">
      <div id="travel-list">${travelList(all)}</div>`}</div>`;
  }
  // B11: bản đồ thế giới — các bản đồ nối nhau qua cổng, xếp cột theo số bước từ Làng (BFS), hàng giữ nhánh gần nhau.
  // Màu theo độ khó so với cấp mình; ô đang đứng viền vàng; bấm ô mở được là dịch chuyển (như danh sách).
  let worldLayout = null;
  // Bản đồ thế giới la bàn (DECISIONS "Tứ Cực: bản đồ 4 hướng"): Làng ở giữa, mỗi nhánh vẽ về hướng cổng của nó ở Làng
  // (mép phải → Đông, mép dưới → Nam, mép trái → Tây, mép trên → Bắc). Đông / Tây: cột là số bước đi từ Làng, nhánh xếp
  // chồng theo hàng; Bắc / Nam: hàng là số bước, nhánh xếp ngang. Con nối thẳng hàng với cha khi còn chỗ.
  const WM = { w: 118, h: 30, dx: 132, dy: 40, dyv: 46, pad: 16, gap: 0.35 };
  function worldGraph() {
    if (worldLayout) return worldLayout;
    const pub = (id) => WORLD.maps[id] && !WORLD.maps[id].private && !WORLD.maps[id].event && !WORLD.maps[id].secret && id !== 'tower';
    const V = WORLD.maps.village, vw = (V.tiles[0] || '').length, vh = V.tiles.length;
    const depth = { village: 0 }, order = ['village'], parent = {}, root = {};
    for (let i = 0; i < order.length; i++) {
      for (const p of WORLD.maps[order[i]].portals || []) {
        if (pub(p.to) && !(p.to in depth)) {
          depth[p.to] = depth[order[i]] + 1; parent[p.to] = order[i]; order.push(p.to);
          root[p.to] = order[i] === 'village' ? p.to : root[order[i]];
        }
      }
    }
    const gate = {};
    for (const p of V.portals || []) if (pub(p.to) && root[p.to] === p.to) gate[p.to] = p.at;
    const sideOf = (r) => { const [x, y] = gate[r]; return x === 0 ? 'W' : x === vw - 1 ? 'E' : y === 0 ? 'N' : 'S'; };
    // thứ tự nhánh mỗi phía: Đông / Tây từ trên xuống, Bắc / Nam từ trái sang
    const key = (r) => { const [x, y] = gate[r]; const s = sideOf(r); return s === 'E' || s === 'W' ? y : x; };
    const branches = Object.keys(gate).sort((a, b) => key(a) - key(b));
    const grid = {}; // id → [bước từ Làng, làn trong phía]
    const used = { E: 0, W: 0, N: 0, S: 0 };
    for (const r of branches) {
      const side = sideOf(r), ids = order.filter((id) => root[id] === r);
      const top = used[side] + (used[side] > 0 ? WM.gap : 0);
      const lane = {}, byD = {};
      for (const id of ids) (byD[depth[id]] = byD[depth[id]] || []).push(id);
      let maxLane = 0;
      Object.keys(byD).map(Number).sort((a, b) => a - b).forEach((d) => {
        byD[d].sort((a, b) => (lane[parent[a]] || 0) - (lane[parent[b]] || 0));
        let next = 0;
        for (const id of byD[d]) {
          const l = Math.max(next, lane[parent[id]] || 0);
          lane[id] = l; next = l + 1; maxLane = Math.max(maxLane, l);
          grid[id] = [d, top + l];
        }
      });
      used[side] = top + maxLane + 1;
    }
    const sideIds = (side) => Object.keys(grid).filter((id) => sideOf(root[id]) === side);
    const maxD = (side) => Math.max(0, ...sideIds(side).map((id) => grid[id][0]));
    const nW = maxD('W'), nE = maxD('E'), nN = maxD('N'), nS = maxD('S');
    const rowsMid = Math.max(used.W, used.E, 1);
    const halfV = (Math.max(used.N, used.S, 1) - 1) / 2;
    const vx = WM.pad + Math.max(nW * WM.dx, halfV * WM.dx);
    const midTop = WM.pad + (nN ? nN * WM.dyv + 10 : 0);
    const pos = { village: [vx, midTop + ((rowsMid - 1) / 2) * WM.dy] };
    for (const [id, [d, l]] of Object.entries(grid)) {
      const side = sideOf(root[id]);
      if (side === 'E' || side === 'W') {
        const y = midTop + (l + (rowsMid - used[side]) / 2) * WM.dy;
        pos[id] = [side === 'W' ? vx - d * WM.dx : vx + d * WM.dx, y];
      } else {
        const x = vx + (l - (used[side] - 1) / 2) * WM.dx;
        pos[id] = [x, side === 'N' ? midTop - 10 - d * WM.dyv + (WM.dyv - WM.h) : midTop + rowsMid * WM.dy + 10 + (d - 1) * WM.dyv];
      }
    }
    const edges = [], dashed = [];
    for (const id of order) for (const p of WORLD.maps[id].portals || []) if (pos[p.to] && id < p.to) edges.push([id, p.to]);
    const xs = Object.values(pos).map((q) => q[0]), ys = Object.values(pos).map((q) => q[1]);
    worldLayout = { pos, edges, dashed, frames: [], w: Math.max(...xs) + WM.w + WM.pad, h: Math.max(...ys) + WM.h + WM.pad };
    return worldLayout;
  }
  function worldMap() {
    const { pos, edges, w, h } = worldGraph();
    const lib = (id) => LIB.maps.find((m) => m.id === id) || { id, name: (WORLD.maps[id] || {}).name || id };
    const nodes = Object.entries(pos).map(([id, [x, y]]) => {
      const m = lib(id), here = P.pos.map === id, open = travelOpen(m), cost = travelCost(m);
      const diff = m.free ? 'fit' : !m.min ? 'free' : m.min > P.level + 2 ? 'hard' : m.max < P.level - 4 ? 'easy' : 'fit';
      const wmap = WORLD.maps[id] || {};
      const cls = `wm-node ${here ? 'here' : ''} ${open ? diff : 'locked'}${m.free ? ' wm-free' : ''}${wmap.pole ? ' wm-pole' : ''}`;
      const lv = wmap.pole ? '✦ Tứ Cực' : m.free ? 'Quái theo cấp bạn' : m.min ? (m.min === m.max ? `Cấp ${m.min}` : `Cấp ${m.min}–${m.max}`) : '';
      const act = open && !here && P.gold >= cost ? ` role="button" tabindex="0" data-act="travel" data-to="${id}"` : '';
      const tip = `${m.name}${lv ? ' · ' + lv : ''}${m.cs ? ` · cần chuyển sinh ${m.cs}` : ''}${!here && open ? ` · ${cost ? fmt(cost) + ' vàng' : 'miễn phí'}` : ''}`;
      return `<g class="${cls}"${act} transform="translate(${x},${y})"><title>${esc(tip)}</title><rect width="118" height="30" rx="7"/>
        <text x="59" y="13" text-anchor="middle" class="wm-name" data-notr>${esc(wmName(m.name))}</text><text x="59" y="25" text-anchor="middle" class="wm-lv">${here ? '📍 Đang ở' : !open ? (poleLocked(id) ? `🔒 Cánh cấp ${POLE_WING}` : m.cs ? `🔒 CS ${m.cs}` : `🔒 Cấp ${m.min}`) : lv || 'An toàn'}</text></g>`;
    }).join('');
    // nối hai ô: cùng cột thì đường dọc, khác cột thì đường cong từ cạnh gần nhau (nhánh bên trái đi ngược)
    const link = ([a, b]) => {
      let [x1, y1] = pos[a], [x2, y2] = pos[b];
      if (Math.abs(x2 - x1) < 2) { if (y2 < y1) [y1, y2] = [y2, y1]; return `<path d="M${x1 + WM.w / 2} ${y1 + WM.h} L${x2 + WM.w / 2} ${y2}"/>`; }
      // Bắc / Nam: nối từ cạnh dưới ô trên xuống cạnh trên ô dưới
      if (Math.abs(y2 - y1) > Math.abs(x2 - x1) * 0.6) {
        if (y2 < y1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
        const sx = x1 + WM.w / 2, sy = y1 + WM.h, ex = x2 + WM.w / 2, ey = y2, my = (sy + ey) / 2;
        return `<path d="M${sx} ${sy} C${sx} ${my} ${ex} ${my} ${ex} ${ey}"/>`;
      }
      if (x2 < x1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
      const sx = x1 + WM.w, sy = y1 + WM.h / 2, ex = x2, ey = y2 + WM.h / 2, mx = (sx + ex) / 2;
      return `<path d="M${sx} ${sy} C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}"/>`;
    };
    const lines = edges.map(link).join('');
    const dash = (worldGraph().dashed || []).map(link).join('');
    const boxes = '';
    setTimeout(() => {
      const box = document.getElementById('wm-box'), me = pos[P.pos.map];
      if (box && me) { box.scrollLeft = me[0] - box.clientWidth / 2 + 59; box.scrollTop = me[1] - box.clientHeight / 2 + 15; }
    }, 0);
    return `<p class="small muted">Làng ở giữa, bốn hướng tỏa ra: bản đồ thường → vùng tự do → cực ở cuối mỗi hướng (Đông, Nam, Tây, Bắc). Bấm bản đồ mở được để dịch chuyển. <span class="wm-key fit">vừa sức</span> <span class="wm-key easy">dễ</span> <span class="wm-key hard">khó</span> <span class="wm-key locked">chưa mở</span> <span class="wm-key wm-free">vùng tự do</span> <span class="wm-key wm-pole">cực</span></p>
      <div class="wm-box" id="wm-box"><svg class="wm" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${boxes}<g class="wm-edges">${lines}</g><g class="wm-edges wm-dash">${dash}</g>${nodes}</svg></div>`;
  }
  // Chọn bản đồ chia theo dải 5 cấp (DECISIONS "Bản đồ thường theo dải 5 cấp"): tiêu đề dải, nhãn loại bản đồ, dải hợp cấp
  // mình được làm nổi; bản đồ không có quái ở đầu, vùng tự do ở cuối.
  const BAND = 5;
  const bandOf = (m) => (m.pole ? 'pole' : m.free ? 'free' : m.min ? Math.floor((m.min - 1) / BAND) : 'none');
  // chỉ ghi điều người chơi cần (DECISIONS "Bỏ nhãn chính / phụ / tự do"): có trùm / chúa tể, bản đồ chất Việt
  const mapKind = (m) => (m.pole ? '✦ đài canh' : m.boss ? (m.free ? '👑 chúa tể' : '👑 trùm') : m.id.startsWith('vn_') ? 'Chất Việt' : '');
  function travelList(all) {
    all = all || LIB.maps.filter((m) => m.id !== 'tower');
    // vùng tự do rồi tới 4 cực ở cuối (DECISIONS "Tứ Cực: Chọn bản đồ")
    const POLE_ORDER = ['dong', 'nam', 'tay', 'bac'];
    const rank = (m) => (m.pole ? 10000 + POLE_ORDER.indexOf(m.pole) : m.free ? 9999 : m.min || 0);
    const rows = all.filter((m) => !!m.cs === (travelSeg === 'cs') && L.nameMatch([m.name, trn(m.name)], travelQ)).sort((a, b) => rank(a) - rank(b) || (a.max || 0) - (b.max || 0));
    const mine = Math.floor((P.level - 1) / BAND);
    let last = null;
    return `<div class="list">${rows.map((m) => {
      const band = bandOf(m);
      let head = '';
      if (band !== last && travelSeg !== 'cs') {
        last = band;
        const title = band === 'pole' ? `✦ Tứ Cực · cần đang mặc cánh cấp ${POLE_WING}` : band === 'free' ? '🌀 Vùng tự do · quái theo cấp bạn' : band === 'none' ? 'Không có quái' : `Cấp ${band * BAND + 1}–${band * BAND + BAND}`;
        head = `<div class="travel-band${band === mine ? ' mine' : ''}">${title}${band === mine ? ' <span class="tag">hợp cấp bạn</span>' : ''}</div>`;
      }
      const here = P.pos.map === m.id, open = travelOpen(m), cost = travelCost(m);
      const lv = m.pole ? 'Khiêu chiến đài canh, giữ cực' : m.free ? 'Quái theo cấp bạn' : m.min ? (m.min === m.max ? `Cấp ${m.min}` : `Cấp ${m.min}–${m.max}`) : 'Không có quái';
      const btn = here ? '<span class="tag">Đang ở</span>'
        : !open && poleLocked(m.id) ? `<span class="tag" title="Cần đang mặc cánh cấp ${POLE_WING} trở lên">🔒 Cánh cấp ${POLE_WING}</span>`
        : !open && m.cs ? `<span class="tag" title="Cần chuyển sinh ${m.cs} lần, cấp ${m.need}">🔒 CS ${m.cs}</span>`
        : !open ? `<span class="tag" title="Cần đạt cấp ${m.min}">🔒 Cấp ${m.min}</span>`
        : `<button class="btn small-btn ${P.gold >= cost ? 'primary' : ''}" data-act="travel" data-to="${m.id}" ${P.gold >= cost ? '' : 'disabled'}>${cost ? `${icon('two-coins')}${fmt(cost)}` : 'Miễn phí'}</button>`;
      // thang vùng co giãn: vùng đang mạnh như mức khác thì ghi ≈ CS
      const lt = '';
      const kind = mapKind(m);
      return `${head}<div class="item travel-row ${open ? '' : 'locked'}"><div class="grow"><div class="name">${esc(m.name)}${kind ? ` <span class="map-kind">${kind}</span>` : ''}</div><div class="small muted">${lv}${m.zone && m.zone !== 'Vùng tự do' ? ` · ${esc(m.zone)}` : ''}${lt}</div></div>${btn}</div>`;
    }).join('')}</div>`;
  }

  // ---------- Thư viện (Phase 14) ----------
  // Dữ liệu `GAME_DATA.LIBRARY` (server sinh từ dữ liệu game). Gõ tìm chỉ vẽ lại phần kết quả để ô nhập không mất chữ.
  const LIB = window.GAME_DATA.LIBRARY || { maps: [], monsters: [], items: [] };
  let libUi = { tab: 'maps', q: '', open: null };
  const SLOT_NAME = { weapon: 'Vũ khí', armor: 'Giáp', shield: 'Khiên', wing: 'Cánh', helm: 'Mũ', pants: 'Quần', gloves: 'Găng', boots: 'Giày', ring: 'Nhẫn', pendant: 'Dây chuyền', potion: 'Bình', material: 'Nguyên liệu', food: 'Món ăn', fish: 'Cá', relic: 'Bảo vật' };
  const trn = (t) => (window.I18N ? window.I18N.tr(t) : t);
  const libMap = (id) => LIB.maps.find((m) => m.id === id);
  const libMon = (id) => LIB.monsters.find((m) => m.id === id);
  const go = (tab, name) => `<button class="lib-link" data-act="lib-go" data-tab2="${tab}" data-q="${esc(name)}">${esc(name)}</button>`;
  function viewLibrary() {
    const tabs = [['maps', 'Bản đồ', LIB.maps.length], ['monsters', 'Quái', LIB.monsters.length], ['items', 'Vật phẩm', LIB.items.length]];
    return `<div class="card">
      <div class="seg" id="lib-tabs">${tabs.map(([k, l, n]) => `<button class="btn ${libUi.tab === k ? 'primary' : ''}" data-act="lib-tab" data-tab2="${k}">${l} <span class="small">${n}</span></button>`).join('')}</div>
      <input type="search" id="lib-q" class="lib-q" placeholder="Tìm theo tên (không cần dấu)…" value="${esc(libUi.q)}" autocomplete="off" aria-label="Tìm trong thư viện">
      <div id="lib-results">${libResults()}</div></div>`;
  }
  function libResults() {
    const list = LIB[libUi.tab].filter((x) => L.nameMatch([x.name, trn(x.name)], libUi.q));
    if (!list.length) return '<p class="small muted">Không tìm thấy.</p>';
    const row = libUi.tab === 'maps' ? libMapRow : libUi.tab === 'monsters' ? libMonRow : libItemRow;
    return `<div class="list">${list.map(row).join('')}</div>`;
  }
  const libHead = (key, left, title, sub) => `<button class="item lib-row" data-act="lib-open" data-key="${esc(key)}" aria-expanded="${libUi.open === key}">${left}<div class="grow"><div class="name">${title}</div><div class="small muted">${sub}</div></div><span class="small muted">${libUi.open === key ? '▾' : '▸'}</span></button>`;
  const libLine = (k, v) => (v ? `<div class="kv"><span>${k}</span><span>${v}</span></div>` : '');
  function libMapRow(m) {
    const key = 'map:' + m.id;
    const lv = m.free ? 'Vùng tự do · quái theo cấp bạn' : m.min ? (m.min === m.max ? `Cấp ${m.min}` : `Cấp ${m.min}–${m.max}`) : 'Không có quái';
    const zn = m.zone && m.zone !== 'Vùng tự do' ? m.zone : null;
    const head = libHead(key, icon(m.min || m.free ? 'forest' : 'village', 'lg'), esc(m.name), `${zn ? esc(zn) + ' · ' : ''}${lv}`);
    if (libUi.open !== key) return head;
    const mons = m.monsters.map((id) => libMon(id)).filter(Boolean);
    const boss = m.boss && libMon(m.boss);
    return head + `<div class="lib-detail">
      ${libLine('Quái', mons.map((x) => `${go('monsters', x.name)} <span class="muted">(${x.level})</span>`).join(', '))}
      ${libLine('Trùm', boss ? `${go('monsters', boss.name)} <span class="muted">(${boss.level})</span>` : '')}
      ${libLine('Trùm thế giới', m.world_boss ? 'Cổ Long xuất hiện ở đây' : '')}
      ${libLine('Cổng tới', m.to.map((id) => libMap(id)).filter(Boolean).map((x) => go('maps', x.name)).join(', '))}
      ${libLine('NPC', m.npcs.map(esc).join(', '))}
      ${libLine('Thu thập', m.gather.map((id) => ITEMS[id] ? go('items', ITEMS[id].name) : esc(id)).join(', '))}
    </div>`;
  }
  function libMonRow(m) {
    const key = 'mon:' + m.id;
    const head = libHead(key, sprite(m.id, 'sm', m.name), `${m.boss ? '👑 ' : ''}${esc(m.name)}`, `Cấp ${m.level}${m.zone ? ` · ${esc(m.zone)}` : ''}`);
    if (libUi.open !== key) return head;
    return head + `<div class="lib-detail">
      <div class="lib-stats"><span>❤ ${fmt(m.hp)}</span><span>⚔ ${fmt(m.atk)}</span><span>🛡 ${fmt(m.def)}</span><span>⭐ ${fmt(m.xp)}</span><span>${icon('two-coins')} ~${fmt(m.gold)}</span></div>
      ${libLine('Đòn đặc biệt', m.special ? `${esc(m.special.name)} mỗi ${m.special.every} lượt` : '')}
      ${libLine('Kỹ năng', (m.skills || []).length ? m.skills.map(esc).join(', ') : '')}
      ${libLine('Khi đánh trúng', m.on_hit ? `${Math.round(m.on_hit.chance * 100)}% gây ${esc((EFFECTS[m.on_hit.id] || [0, m.on_hit.id])[1])}` : '')}
      ${libLine('Xuất hiện ở', m.where.map((n) => go('maps', n)).join(', '))}
      ${libLine('Có thể rơi', m.drops.map((id) => ITEMS[id] ? go('items', ITEMS[id].name) : esc(id)).join(', '))}
    </div>`;
  }
  function libItemRow(x) {
    const key = 'item:' + x.id, it = ITEMS[x.id] || x;
    const head = libHead(key, itemIcon(it), esc(x.name), `${SLOT_NAME[x.slot] || esc(x.slot)}${x.level ? ` · cần cấp ${x.level}` : ''}${x.cls && CLASSES[x.cls] ? ` · ${CLASSES[x.cls].name}` : ''}`);
    if (libUi.open !== key) return head;
    return head + `<div class="lib-detail">
      ${libLine('Chỉ số', itemStat(it, undefined, 0, '<br>'))}
      ${libLine('Giá', x.price ? `${fmt(x.price)} vàng` : '')}
      ${libLine('Có được từ', x.sources.length ? x.sources.map(esc).join('<br>') : 'Chưa có nguồn (đồ đặc biệt)')}
    </div>`;
  }
  function libRefresh() { const r = $('#lib-results'); if (r) r.innerHTML = libResults(); }

  // ---------- Thú cưng ----------
  // Thú bán ở cửa hàng hoặc quái đã thuần phục ("tame:<id quái>")
  const MONSTER_BY_ID = {};
  ZONES.forEach((z) => z.monsters.forEach((m) => { MONSTER_BY_ID[m.id] = m; }));
  (window.GAME_DATA.SIDE_MONSTERS || []).forEach((m) => { MONSTER_BY_ID[m.id] = MONSTER_BY_ID[m.id] || m; });
  function petInfo(id) {
    if (id && id.startsWith('tame:')) {
      const m = MONSTER_BY_ID[id.slice(5)], v = ((P && P.view.pets) || []).find((x) => x.id === id);
      return m && { id, name: m.name + ' (thuần)', desc: v ? v.desc : '', sprite: 'monsters/' + m.id };
    }
    const pt = PETS.find((x) => x.id === id);
    return pt && { ...pt, sprite: 'pets/' + pt.id };
  }
  // Hình thú: hình MU riêng của anh (thú có `ref`, `mix hac_long.icons`) nếu có, không thì hình thú CC0
  const petPic = (pt, cls = 'sprite') => { const own = pt.ref && ownIcon(pt, 0); return own ? `<img class="${cls} own" src="${own}" alt="">` : `<img class="${cls}" src="${asset((pt.sprite || 'pets/' + pt.id) + '.png')}" alt="">`; };
  // Cấp thú: lên cấp theo số trận thắng khi được dắt (HacLong.Game.Pets)
  // cấp tối đa riêng từng thú (Long Vương 30, DECISIONS "Long Vương: thần thú độc nhất")
  const petMax = (id) => ((PETS.find((x) => x.id === id) || {}).max_level) || RULES.petMaxLevel;
  const petLevel = (id) => L.petLevel((P.pet_xp && P.pet_xp[id]) || 0, RULES.petXpCoef, petMax(id));
  // nhóm, chỉ số cộng thêm theo cấp của thú: server tính sẵn ở P.view.pets (HacLong.Game.Pets.view/1)
  const petView = (id) => ((P.view && P.view.pets) || []).find((x) => x.id === id);
  // Thú chỉ cộng chỉ số, chia nhóm (DECISIONS "Thú cưng 3 nhóm, chỉ cộng chỉ số")
  const PET_STAT = { atk: 'Tấn công', crit: 'Chí mạng', def: 'Phòng thủ', hp: 'Máu tối đa', mp: 'MP tối đa', reduce: 'Giảm sát thương nhận', xp: 'Kinh nghiệm', gold: 'Vàng rơi', dodge: 'Né' };
  const PET_GROUP_ICON = { war: '⚔️', guard: '🛡️', luck: '🍀', all: '🐉' };
  const petGroup = (g) => (g ? `<span class="tag pet-${g}">${PET_GROUP_ICON[g] || ''} ${esc((RULES.petGroups || {})[g] || g)}</span>` : '');
  const pctTxt = (x) => `${Math.round(x * 1000) / 10}%`;
  const petBonusText = (b, mult = 1) => Object.entries(b || {}).map(([k, v]) => `${PET_STAT[k] || k} +${pctTxt(v * mult)}`).join(', ');
  // máu / MP cộng số: mỗi cấp thú (DECISIONS "Thú cưng: máu / MP cộng số")
  const petFlatText = (f, lv) => Object.entries(f || {}).map(([k, v]) => `${PET_STAT[k] || k} +${fmt(v * lv)}`).join(', ');
  function petStats(v) {
    if (!v) return '';
    const txt = [petBonusText(v.bonus, v.mult), petFlatText(v.flat, v.level)].filter(Boolean).join(', ');
    const per = Object.entries(v.flat || {}).map(([k, n]) => `${PET_STAT[k] || k} +${n}`).join(', ');
    return `<div class="small" style="color:var(--good)">${txt}${v.level > 1 ? ` <span class="muted">(cấp ${v.level}: % ×${v.mult.toFixed(2)}${per ? `; ${per} mỗi cấp` : ''})</span>` : ''}</div>`;
  }
  function viewPets() {
    return eggCard() + viewPetList();
  }
  function viewPetList() {
    const owned = (P.pets || []).map(petInfo).filter(Boolean);
    if (!owned.length) return `<div class="card"><h3>Thú cưng</h3><p class="small muted">Chưa có thú cưng. Gặp Người Nuôi Thú ở góc dưới bên phải Làng.</p></div>`;
    return `<div class="card"><h3>Thú cưng</h3><p class="small muted">Thú dắt theo cộng chỉ số cho bạn (không đánh trong trận), theo nhóm: ⚔️ Chiến (tấn công, chí mạng), 🛡️ Hộ vệ (máu, phòng thủ, giảm sát thương nhận), 🍀 Tài lộc (kinh nghiệm, vàng). Thắng trận khi dắt theo (hoặc cho ăn ở Người Nuôi Thú) thì thú lên cấp, tối đa ${RULES.petMaxLevel}: chỉ số cộng tăng theo cấp.</p><div class="list">${owned.map((pt) => {
      const L = petLevel(pt.id);
      const pct = L.next ? Math.round(((L.xp - L.from) / (L.next - L.from)) * 100) : 100;
      return `<div class="item">${petPic(pt)}<div class="grow">
        <div class="name"${pt.rare ? ' style="color:var(--gold)"' : ''}>${esc(pt.name)} <span class="small num" style="color:var(--gold)">· Cấp ${L.lv}/${petMax(pt.id)}</span> ${petGroup(pt.group)}${pt.rare ? ' <span class="tag pet-unique">✨ Thần thú – Độc nhất</span>' : ''}</div>
        <div class="bar xp" style="height:6px;margin:4px 0" title="${L.next ? `${L.xp}/${L.next} trận` : 'Cấp tối đa'}"><i style="width:${pct}%"></i></div>
        <div class="small muted">${L.next ? `${fmt(L.xp)}/${fmt(L.next)} trận thắng` : 'Cấp tối đa'}</div>
        ${petStats(petView(pt.id))}</div>
      <div class="pet-btns">${P.pet === pt.id ? '<button class="btn" data-act="pet_choose" data-id="">Để ở nhà</button>' : `<button class="btn primary" data-act="pet_choose" data-id="${pt.id}">Dắt theo</button>`}${ITEMS['seal_' + pt.id] ? `<button class="btn" data-act="pet_seal" data-id="${pt.id}" title="Đóng ấn thành món trong túi (giữ cấp) để bán chợ / giao dịch">📦 Đóng ấn</button>` : ''}</div></div>`;
    }).join('')}</div></div>`;
  }



  // ---------- Thành tựu, danh hiệu ----------
  const achTitle = (id) => { const a = ACHIEVEMENTS.find((x) => x.id === id); return a ? a.title : ''; };

  function viewAchievements() {
    const prog = Object.fromEntries((P.view.achievements || []).map((a) => [a.id, a]));
    const done = ACHIEVEMENTS.filter((a) => prog[a.id] && prog[a.id].done);
    const titles = done.filter((a) => a.title);
    const titleCard = `<div class="card">
      <div class="row">${icon('laurels', 'lg')}<div class="grow"><h3>Danh hiệu</h3>
        <p class="small muted">Hiện cạnh tên bạn trong chat và bảng xếp hạng.</p></div></div>
      ${titles.length ? `<div class="chips">${titles.map((a) => `<button class="chip ${P.title === a.id ? 'on' : ''}" data-act="title_set" data-id="${P.title === a.id ? '' : a.id}" aria-pressed="${P.title === a.id}">${esc(a.title)}</button>`).join('')}</div>`
        : '<p class="small muted">Chưa có danh hiệu nào. Đạt thành tựu để nhận.</p>'}
    </div>`;
    const row = (a) => {
      const pr = prog[a.id] || { done: false, have: 0 };
      const pct = Math.min(100, Math.round((pr.have / a.goal) * 100));
      return `<div class="item ach ${pr.done ? 'done' : ''}">${icon('medal', 'lg')}
        <div class="grow"><div class="name">${esc(a.name)}${a.title ? ` <span class="small" style="color:var(--gold)">· danh hiệu “${esc(a.title)}”</span>` : ''}</div>
          <div class="small muted">${esc(a.desc)}</div>
          ${pr.done ? '' : a.goal > 1 ? `<div class="mini-bar"><i style="width:${pct}%"></i></div><div class="small muted num">${fmt(pr.have)} / ${fmt(a.goal)}</div>` : ''}
        </div>${pr.done ? '<span class="tag good">Đã đạt</span>' : ''}</div>`;
    };
    // B4: chưa đạt hiện trước (gần xong lên đầu), đã đạt gom vào một mục thu gọn (DECISIONS "Giao diện B1–B8")
    const ratio = (a) => { const pr = prog[a.id] || { have: 0 }; return pr.have / (a.goal || 1); };
    const open = ACHIEVEMENTS.filter((a) => !(prog[a.id] && prog[a.id].done)).sort((a, b) => ratio(b) - ratio(a));
    return `${titleCard}
      <div class="card"><div class="row"><h3 class="grow">Thành tựu</h3><span class="tag gold num">${done.length}/${ACHIEVEMENTS.length}</span></div>
        ${open.length ? `<div class="list">${open.slice(0, 8).map(row).join('')}</div>` : '<p class="small muted">Đã đạt mọi thành tựu!</p>'}
        ${open.length > 8 ? `<details class="ach-done"><summary>Chưa đạt khác (${open.length - 8})</summary><div class="list">${open.slice(8).map(row).join('')}</div></details>` : ''}
        ${done.length ? `<details class="ach-done"><summary>Đã đạt (${done.length})</summary><div class="list">${done.map(row).join('')}</div></details>` : ''}</div>`;
  }

  // ---------- Túi đồ ----------
  // C4 (DECISIONS "Tính năng C1–C6"): so với món đang mặc cùng ô, tách tấn công ⚔ / phòng thủ 🛡 (↑ hơn, ↓ kém);
  // nhẫn so với nhẫn yếu hơn trong 2 ô. Phần cộng thêm (`P.view.bonus`) tính vào tấn công nếu món có tấn công, không thì phòng thủ.
  function cmpVals(x) {
    const t = x && itemOf(x);
    if (!t) return { atk: 0, def: 0 };
    const b = P.view.bonus[x] || 0;
    return { atk: (t.atk || 0) + (t.atk ? b : 0), def: (t.def || 0) + (t.atk ? 0 : b) };
  }
  function cmpDiff(it, id) {
    if (!WEAR_KINDS.includes(it.slot)) return null;
    let curId = P.equip[it.slot];
    if (it.slot === 'ring') {
      const [a, b] = [P.equip.ring1, P.equip.ring2];
      const sum = (x) => { const v = cmpVals(x); return v.atk + v.def; };
      curId = !a || !b ? null : sum(a) <= sum(b) ? a : b;
    }
    if (curId === id) return null;
    const n = cmpVals(id), c = cmpVals(curId);
    return { atk: n.atk - c.atk, def: n.def - c.def };
  }
  function compare(it, id) {
    const d = cmpDiff(it, id);
    if (!d) return '';
    const part = (v, ic, nm) => (v > 0 ? `<span class="up" title="${nm} hơn">${ic}↑${fmt(v)}</span>` : v < 0 ? `<span class="down" title="${nm} kém">${ic}↓${fmt(-v)}</span>` : '');
    return [part(d.atk, '⚔', 'Tấn công'), part(d.def, '🛡', 'Phòng thủ')].filter(Boolean).join(' ');
  }
  // ô túi: dấu ▲ xanh khi món mặc được mạnh hơn đồ đang mặc (tổng ⚔ + 🛡)
  const betterMark = (it, id) => { if (cantWear(it)) return ''; const d = cmpDiff(it, id); return d && d.atk + d.def > 0 ? '<span class="better" aria-hidden="true">▲</span>' : ''; };

  // Túi đồ theo bố cục MU Web: lưới trang bị 3×4 (10 ô, ô chưa có trong Hắc Long hiện 🔒),
  // lưới túi 8 cột tự xếp (Hắc Long không lưu vị trí ô), bấm ô xem chi tiết + nút, kéo thả để
  // mặc / tháo (chuột), thanh tóm tắt dưới cùng.
  const EQUIP_GRID = [
    ['pendant', 'helm', 'pet'],
    ['weapon', 'armor', 'shield'],
    ['gloves', 'pants', 'boots'],
    ['ring1', 'wing', 'ring2'],
  ];
  const SLOT_LABEL = { helm: 'Mũ', weapon: 'Vũ khí', armor: 'Giáp', shield: 'Khiên', gloves: 'Găng', pants: 'Quần', boots: 'Giày', ring1: 'Nhẫn', wing: 'Cánh', ring2: 'Nhẫn', pendant: 'Dây chuyền', pet: 'Thú nuôi' };
  // Phase 15b: mở mũ / quần / găng / giày (đồ Item.txt); nhẫn chưa có
  const SLOT_OPEN = ['weapon', 'armor', 'shield', 'wing', 'helm', 'pants', 'gloves', 'boots', 'ring1', 'ring2', 'pendant'];
  // ô tháo ra được: mọi ô (DECISIONS B-11, vũ khí / giáp cũng tháo được)
  const SLOT_REMOVABLE = SLOT_OPEN;
  // loại đồ của món mặc được vào ô `slot` (hai ô nhẫn chung loại "ring")
  const slotKind = (slot) => (slot === 'ring1' || slot === 'ring2' ? 'ring' : slot);
  // tên ô: ô khiên đang cầm vũ khí (cầm 2 vũ khí, B-42) ghi "Tay trái"
  const slotLabel = (slot, it) => (slot === 'shield' && it && it.slot === 'weapon' ? 'Tay trái' : SLOT_LABEL[slot]);
  // cầm 2 vũ khí (B-42): lớp được cầm, vũ khí 1 tay, tay phải đang cầm vũ khí 1 tay
  const DUAL = RULES.dualWield || { classes: [] };
  const canLeft = (it) => {
    const w = P && P.equip.weapon && itemOf(P.equip.weapon);
    // gậy chỉ cặp với gậy (`staff_pair_only`)
    // tay phải trống (đã tháo vũ khí) thì không cầm tay trái được; không đọc `ref` của món không có
    const staff = (x) => !!x && String(x.ref || '').startsWith('5/');
    const pair = !DUAL.staff_pair_only || staff(it) === staff(w);
    return !!(it && it.slot === 'weapon' && it.hands === 1 && P && DUAL.classes.includes(P.cls) && w && w.hands !== 2 && pair);
  };
  const WEAR_KINDS = [...new Set(SLOT_OPEN.map(slotKind))];
  // Phase 15c: chữ cho dòng Excellent (giá trị do server gửi trong `exc_lines`)
  const EXC_TEXT = {
    atk_pct: (v) => `Tăng sát thương +${Math.round(v * 100)}%`, crit: (v) => `Tỉ lệ chí mạng +${Math.round(v * 100)}%`,
    heal_kill: (v) => `Hạ quái hồi ${Math.round(v * 100)}% máu`, mp_kill: (v) => `Hạ quái hồi ${Math.round(v * 100)}% MP`,
    hp_pct: (v) => `Máu tối đa +${Math.round(v * 100)}%`, dmg_red: (v) => `Giảm sát thương nhận ${Math.round(v * 100)}%`,
    gold_pct: (v) => `Vàng nhặt được +${Math.round(v * 100)}%`,
    // B-16: đủ 6 dòng mỗi nhóm như MU
    atk_lvl: (v) => `Tăng lực tấn công + cấp × ${v}`, ar_pct: (v) => `Tăng tốc độ đánh (tỉ lệ trúng +${Math.round(v * 100)}%)`,
    mp_pct: (v) => `MP tối đa +${Math.round(v * 100)}%`, reflect: (v) => `Phản sát thương ${Math.round(v * 100)}%`,
    def_rate: (v) => `Tỉ lệ phòng thủ thành công +${Math.round(v * 100)}%`,
  };
  const excLines = (it) => (it.exc_lines && it.exc_lines.length ? `<div class="small exc">✦ Excellent</div>${it.exc_lines.map((l) => `<div class="small exc">· ${(EXC_TEXT[l.id] || ((v) => l.id))(l.value)}</div>`).join('')}` : '');
  // Phase 15d: dòng May mắn (chí mạng chỉ khi là vũ khí, ép ngọc mọi món) / Kỹ năng (vũ khí), số ở RULES.luckSkill
  const lsPct = (v) => Math.round(v * 100);
  const luckSkillLines = (it) => {
    const r = RULES.luckSkill || {};
    let h = '';
    if (it.luck) {
      h += it.slot === 'weapon'
        ? `<div class="small ls">· May mắn (chí mạng +${lsPct(r.luck_crit)}%, ép ngọc +${lsPct(r.luck_upgrade)}%)</div>`
        : `<div class="small ls">· May mắn (ép ngọc +${lsPct(r.luck_upgrade)}%)</div>`;
    }
    if (it.skill) h += `<div class="small ls">· Kỹ năng (sát thương chiêu +${lsPct(r.skill_dmg)}%)</div>`;
    return h;
  };
  // Phase 15e: dòng phụ của cánh (giá trị server gửi trong `wopt_value`)
  const woptLine = (it) => {
    if (!it.wopt) return '';
    const v = it.wopt_value;
    const t = it.wopt === 'hp' ? `Máu tối đa +${v}` : it.wopt === 'mp' ? `MP tối đa +${v}` : `Bỏ qua ${lsPct(v)}% phòng thủ đối thủ`;
    return `<div class="small ls">· Dòng cánh: ${t}</div>`;
  };
  // Phase 15g: đồ Bộ Thần (tooltip) và thưởng Bộ Thần đang mặc (P.view.ancient), số ở RULES.ancient
  const ancLine = (it) => (it.anc ? `<div class="small anc">✦ Đồ Thần: phòng thủ +${lsPct((RULES.ancient || {}).piece_def_pct || 0)}% · mặc nhiều món Thần cùng bộ có thưởng</div>` : '');
  function ancientLine() {
    const a = P.view.ancient;
    if (!a || !a.name) return '';
    const parts = [];
    if (a.atk_pct) parts.push(`+${lsPct(a.atk_pct)}% tấn công`);
    if (a.def_pct) parts.push(`+${lsPct(a.def_pct)}% phòng thủ`);
    if (a.hp) parts.push(`+${a.hp} máu`);
    return `<div class="small"><span class="anc">Bộ Thần ${esc(a.name)} ${a.have}/${a.need}</span> ${parts.length ? parts.join(', ') : '<span class="muted">(mặc từ 2 món để có thưởng)</span>'}</div>`;
  }
  // thưởng đủ bộ giáp (P.view.setBonus)
  function setLine() {
    const b = P.view.setBonus;
    if (!b || !b.name) return '';
    const tip = b.active ? `<span style="color:var(--good)">✓ +${Math.round(RULES.setBonus.def_pct * 100)}% phòng thủ, +${Math.round(RULES.setBonus.atk_pct * 100)}% tấn công, +${b.hp} máu</span>`
      : b.tier < RULES.setBonus.min_tier ? '<span class="muted">(bộ khởi đầu không có thưởng)</span>' : `<span class="muted">mặc đủ ${b.need} món để có thưởng</span>`;
    return `<div class="small"><span>Bộ ${esc(b.name)}</span> ${b.have}/${b.need} ${tip}</div>`;
  }
  const BAG_COLUMNS = 8;
  const BAG_MIN_CELLS = 32;

  // Đồ trong túi theo thứ tự: trang bị (đồ hiếm trước) → bình máu → món ăn → nguyên liệu
  function bagItems() {
    const ids = Object.keys(P.inv).filter((id) => P.inv[id] > 0 && ITEMS[id]);
    const by = (slot) => ids.filter((id) => ITEMS[id].slot === slot);
    // loại đồ (`ring`), không phải tên ô (`ring1`/`ring2`): trước đây nhẫn thường không hiện trong túi
    const gear = bagGear().concat(ids.filter((id) => WEAR_KINDS.includes(ITEMS[id].slot)));
    return gear.concat(by('potion'), by('food'), by('material'));
  }
  const potionCount = () => Object.keys(P.inv).filter((id) => ITEMS[id] && ITEMS[id].heal).reduce((a, id) => a + P.inv[id], 0);

  function cellIcon(it, level) {
    const own = ownIcon(it, level);
    if (own) return `<img src="${own}" alt="" draggable="false" class="own${ownCls(it)}">`;
    return it.sprite ? `<img src="${asset(it.sprite + '.png')}" alt="" draggable="false" class="px">` : `<img src="${asset('icons/' + it.icon + '.svg')}" alt="" draggable="false">`;
  }

  // Ô Thú nuôi: thú đang dắt theo (hình MU nếu thú có `ref`, không thì hình thú); bấm mở Menu → Thú cưng
  function petSlot() {
    const pt = P.pet && petInfo(P.pet);
    const own = pt && pt.ref && ownIcon(pt, 0);
    const img = !pt ? '' : own ? `<img src="${own}" alt="" draggable="false" class="own">` : `<img src="${asset(pt.sprite + '.png')}" alt="" draggable="false" class="px">`;
    return `<button class="slot pet${pt ? '' : ' empty'}${pt && pt.rare ? ' dragon-glow' : ''}" data-act="pet-slot" data-slot="pet" title="${esc(pt ? pt.name : 'Chưa dắt thú nào')}">
        ${img}${pt ? `<span class="lvl">Lv${petLevel(pt.id).lv}</span>` : ''}
        <span class="lbl">${SLOT_LABEL.pet}</span>
      </button>`;
  }

  // Hồ sơ: lưới ô y như Túi đồ → Trang bị đang mặc (viền loại đồ, viền +N, thú hiếm phát sáng); bấm ô xem chi tiết
  // Đấu Sĩ không đội mũ (bộ giáp đủ 4 món, `Data.set_size/2`): ô Mũ trống thành ô ngôi sao lấp lánh, bấm xem giải thích
  // (DECISIONS "Ô Mũ của Đấu Sĩ")
  const MG_HELM_TIP = 'Đấu Sĩ không đội mũ: ô này để trống, bộ giáp chỉ cần 4 món (giáp, quần, găng, giày) là đủ bộ.';
  const mgHelmSlot = (tag) => `<${tag} class="slot mg-helm"${tag === 'button' ? ' data-act="mg-helm"' : ''} title="${MG_HELM_TIP}" aria-label="${MG_HELM_TIP}"><span class="mg-star" aria-hidden="true">✦</span><span class="mg-star s2" aria-hidden="true">✧</span><span class="mg-star s3" aria-hidden="true">✦</span><span class="lbl">Đấu Sĩ</span></${tag}>`;
  function profEquip(pr, cls) {
    return EQUIP_GRID.flat().map((slot) => {
      if (!slot) return '<span class="slot none"></span>';
      if (slot === 'helm' && cls === 'mg' && !pr.equip.some((g) => g.slot === 'helm')) return mgHelmSlot('span');
      if (slot === 'pet') {
        const pt = pr.pet_id && petInfo(pr.pet_id), own = pt && pt.ref && ownIcon(pt, 0);
        const img = !pt ? '' : own ? `<img src="${own}" alt="" draggable="false" class="own">` : `<img src="${asset(pt.sprite + '.png')}" alt="" draggable="false" class="px">`;
        return `<span class="slot pet${pt ? '' : ' empty'}${pt && pt.rare ? ' dragon-glow' : ''}" title="${esc(pt ? pt.name : 'Không dắt thú')}">
          ${img}${pt && pr.pet_lv ? `<span class="lvl">Lv${pr.pet_lv}</span>` : ''}<span class="lbl">${SLOT_LABEL.pet}</span></span>`;
      }
      const i = pr.equip.findIndex((g) => g.slot === slot), g = pr.equip[i];
      const it = g && (g.item || ITEMS[g.id]);
      if (!it) return `<span class="slot empty"><span class="lbl">${SLOT_LABEL[slot]}</span></span>`;
      const kind = g.kind || it.kind;
      return `<button class="slot${kind ? ` b-${kind}` : ''}${upClass(g.up)}" data-act="prof-tip" data-i="${i}" title="${esc(g.name)}">
        ${cellIcon(it, g.up)}${g.up ? `<span class="lvl">+${g.up}</span>` : ''}<span class="lbl">${slotLabel(slot, it)}</span></button>`;
    }).join('');
  }

  function viewBag() {
    const items = bagItems();
    const cells = Math.max(BAG_MIN_CELLS, Math.ceil((items.length + 1) / BAG_COLUMNS) * BAG_COLUMNS);
    const equip = EQUIP_GRID.flat().map((slot) => {
      if (!slot) return '<span class="slot none"></span>';
      if (slot === 'pet') return petSlot();
      if (slot === 'helm' && P.cls === 'mg' && !P.equip.helm) return mgHelmSlot('button');
      const id = SLOT_OPEN.includes(slot) ? P.equip[slot] : null, it = id ? itemOf(id) : null;
      const locked = !SLOT_OPEN.includes(slot);
      // ô khiên khi cầm vũ khí 2 tay: khóa (server cũng chặn)
      const w = P.equip.weapon && itemOf(P.equip.weapon), two = slot === 'shield' && !it && w && w.hands === 2;
      if (two) return `<span class="slot empty locked" title="Vũ khí 2 tay: không cầm khiên"><span class="lockb">🔒</span><span class="lbl">2 tay</span></span>`;
      return `<button class="slot${it ? '' : ' empty'}${locked ? ' locked' : ''}${it && ((P.view || {}).inactive || []).includes(slot) ? ' inactive' : ''}${it && it.kind ? ` b-${it.kind}` : ''}${it ? upClass(upLevel(id)) : ''}" data-act="${it ? 'slot-tip' : 'noop'}" data-slot="${slot}"
          ${locked ? 'title="Sắp có" aria-disabled="true"' : `data-drop-slot="${slot}"`} ${it && SLOT_REMOVABLE.includes(slot) ? `draggable="true" data-drag-equip="${slot}"` : ''}>
        ${it ? cellIcon(it, upLevel(id)) : ''}${it && upLevel(id) ? `<span class="lvl">+${upLevel(id)}</span>` : ''}${it && it.locked ? '<span class="lockb">🔒</span>' : ''}
        <span class="lbl">${slotLabel(slot, it)}</span>
      </button>`;
    }).join('');
    const bag = Array.from({ length: cells }, (_, i) => {
      const id = items[i];
      if (!id) return '<span class="cell empty"></span>';
      const it = itemOf(id), n = isGear(id) ? 1 : P.inv[id];
      const wearable = WEAR_KINDS.includes(it.slot);
      return `<button class="cell${it.kind ? ` b-${it.kind}` : ''}${upClass(upLevel(id))}${cantWear(it) ? ' low' : ''}${freshCls(id)}" data-act="bag-tip" data-id="${esc(id)}"
          ${wearable ? `draggable="true" data-drag-id="${esc(id)}"` : ''} aria-label="${esc(it.name)}">
        ${cellIcon(it, upLevel(id))}${n > 1 ? `<span class="qty num">${n}</span>` : ''}${upLevel(id) ? `<span class="lvl">+${upLevel(id)}</span>` : ''}${it.locked ? '<span class="lockb">🔒</span>' : ''}${betterMark(it, id)}
      </button>`;
    }).join('');
    return `
      <div class="card inv" data-panel="inventory">
        <h3 class="panel-title">Túi đồ</h3>
        <div class="equip">
          <div class="small muted" style="text-align:center">Trang bị đang mặc</div>
          <div class="grid3">${equip}</div>
        </div>
        <div class="bag-head">Túi đồ</div>
        <div class="bag" data-drop-bag style="--cols:${BAG_COLUMNS}">${bag}</div>
        ${items.length ? '' : '<p class="small muted emptytext">Túi trống</p>'}
        <div class="bag-bottom">
          <div class="row"><span class="gold">${icon('two-coins')}${fmt(P.gold)}</span><span class="num">Trang bị ${bagGear().length}/${RULES.gearBag}</span></div>
          <div class="row"><span>${icon('health-potion')} Bình máu ×<b class="num">${potionCount()}</b></span><span class="num">${items.length} món</span></div>
          ${foodNow()}
          ${setLine()}
          ${ancientLine()}
          <p class="small muted">Muốn bán đồ, hãy gặp Thợ Rèn hoặc Bà Lang trong Làng.</p>
        </div>
      </div>`;
  }

  // ---------- Bảng chi tiết món đồ (tooltip kiểu MU Web) ----------
  let tipAt = null; // { id?, slot?, x, y }
  let forgePick = null; // món trong túi vừa ép ở Thợ Rèn (đứng đầu thẻ Trong túi)
  // dòng Ngọc Sinh Mệnh của món đồ
  const lifeLine = (it) => it.opt ? `<div class="small" style="color:var(--good)">${smallIc(RULES.life.jewel, '💚')} ${esc(ITEMS[RULES.life.jewel].name)}: +${it.opt * lineVal(it)} ${atkSlot(it) ? 'tấn công' : 'phòng thủ'} (${it.opt}/${RULES.life.max_lines} dòng)</div>` : '';
  function hideTip() {
    tipAt = null;
    const el = document.getElementById('itemtip');
    if (el) el.remove();
  }
  // Bảng chi tiết kiểu MU: tên màu theo loại đồ (thường / +7 trở lên / hoàn hảo / Thần), yêu cầu (thiếu thì đỏ kèm
  // số thiếu), dải "Dùng cho …", dòng cộng thêm màu xanh, thông tin bộ (mức đã đạt sáng, chưa đạt xám).
  const muOpt = (t) => `<div class="mu-opt">${t}</div>`;
  function muTipBody(it, id, at, n) {
    // `at.view`: món của hồ sơ (mình hoặc người khác), chỉ xem, không nút
    const up = at.view ? at.view.up : upLevel(id), wearable = WEAR_KINDS.includes(it.slot);
    const kind = it.anc ? 'anc' : it.excellent ? 'exc' : up >= 7 ? 'hi' : it.kind === 'opt' ? 'opt' : '';
    const prefix = it.anc ? 'Đồ Thần ' : it.excellent ? 'Đồ hoàn hảo ' : '';
    const h = [`<div class="mu-name ${kind}">${prefix}${esc(it.name)}${up ? ` +${up}` : ''}${it.locked ? ' 🔒' : ''}${!at.slot && n > 1 ? ` <span class="muted num">×${n}</span>` : ''}</div>`];
    if (it.mu_name) h.push(`<div class="small muted" data-notr>${esc(it.mu_name)}</div>`);
    const desc = ['material', 'food'].includes(it.slot) ? esc(it.desc || '') : itemStat(it, id, up, '<br>');
    if (desc) h.push(`<div class="mu-main">${desc}</div>`);
    // vũ khí 1 tay / 2 tay (Item.txt; 2 tay không cầm khiên)
    if (it.slot === 'weapon' && it.hands) h.push(`<div class="small muted">${it.hands === 2 ? 'Vũ khí 2 tay (không cầm khiên)' : 'Vũ khí 1 tay'}</div>`);
    // đang mặc mà chưa đủ cấp / chỉ số (vd vừa chuyển sinh): không có tác dụng tới khi đủ
    if (at.slot && !at.view && ((P.view || {}).inactive || []).includes(at.slot)) h.push('<div class="mu-req bad">⛔ Chưa đủ điều kiện: món này không có tác dụng (không cộng chỉ số, dòng, bộ) tới khi đủ cấp / chỉ số.</div>');
    if (wearable) {
      if (it.level) h.push(`<div class="mu-req ${it.level > P.level ? 'bad' : ''}">Cấp yêu cầu: ${it.level}${it.level > P.level ? ` (thiếu ${it.level - P.level})` : ''}</div>`);
      for (const [k, v] of Object.entries(it.req || {})) {
        const have = P.stats[k] || 0;
        h.push(`<div class="mu-req ${have < v ? 'bad' : ''}">${STAT_VI[k]} yêu cầu: ${v}${have < v ? ` (${STAT_VI[k]}: ${v - have} thiếu)` : ''}</div>`);
      }
      const cls = it.classes && it.classes.length ? it.classes : it.cls ? [it.cls] : [];
      if (cls.length) h.push(`<div class="mu-band ${classOk(it) ? 'ok' : 'no'}">Dùng cho ${cls.map((c) => CLASSES[c] ? CLASSES[c].name : c).join(', ')}</div>`);
      if (it.anc) h.push(muOpt(`Gia tăng phòng thủ +${lsPct((RULES.ancient || {}).piece_def_pct || 0)}%`));
      const r = RULES.luckSkill || {};
      if (it.skill) h.push(muOpt(`Kỹ năng (sát thương chiêu +${lsPct(r.skill_dmg)}%)`));
      if (it.luck) {
        h.push(muOpt(`May mắn (tỉ lệ ép ngọc +${lsPct(r.luck_upgrade)}%)`));
        if (it.slot === 'weapon') h.push(muOpt(`May mắn (tỉ lệ chí mạng +${lsPct(r.luck_crit)}%)`));
      }
      if (it.opt) h.push(muOpt(`Gia tăng ${atkSlot(it) ? 'lực tấn công' : 'phòng thủ'} +${it.opt * lineVal(it)}`));
      for (const l of it.exc_lines || []) h.push(muOpt((EXC_TEXT[l.id] || (() => l.id))(l.value)));
      if (it.wopt) {
        const v = it.wopt_value;
        h.push(muOpt(it.wopt === 'hp' ? `Máu tối đa +${v}` : it.wopt === 'mp' ? `MP tối đa +${v}` : `Bỏ qua ${lsPct(v)}% phòng thủ đối thủ`));
      }
      // thông tin bộ: Bộ Thần (mức thưởng theo số món Thần cùng bộ đang mặc) hoặc bộ giáp thường (thưởng đủ bộ)
      if (it.set) {
        if (it.anc) {
          const a = P.view.ancient || {}, have = a.name === it.set ? a.have : 0, need = a.name === it.set ? a.need : 0;
          const parts = (b) => [b.atk_pct ? `tấn công +${lsPct(b.atk_pct)}%` : '', b.def_pct ? `phòng thủ +${lsPct(b.def_pct)}%` : '', b.hp ? `máu +${b.hp}` : ''].filter(Boolean).join(', ');
          h.push(`<div class="mu-set-h">Bộ Thần ${esc(it.set)}: thông tin tính năng${have ? ` (${have}/${need})` : ''}</div>`);
          for (const b of (RULES.ancient || {}).bonus || []) {
            const on = b.count === 'full' ? need > 0 && have >= need : have >= b.count;
            h.push(`<div class="mu-set ${on ? 'on' : ''}">${b.count === 'full' ? 'Đủ bộ' : `${b.count} món`}: ${parts(b)}</div>`);
          }
        } else {
          const sb = P.view.setBonus || {}, mine = sb.name === it.set;
          h.push(`<div class="mu-set-h"><span>Bộ ${esc(it.set)}</span> (bậc ${it.tier})${mine ? ` ${sb.have}/${sb.need}` : ''}</div>`);
          if (it.tier >= RULES.setBonus.min_tier) h.push(`<div class="mu-set ${mine && sb.active ? 'on' : ''}">Đủ bộ: phòng thủ +${lsPct(RULES.setBonus.def_pct)}%, tấn công +${lsPct(RULES.setBonus.atk_pct)}%, máu +${RULES.setBonus.hp_per_tier * it.tier}</div>`);
        }
      }
      if (!at.slot && !at.view) h.push(`<div class="small">${compare(it, id) ? `So với đồ đang mặc: ${compare(it, id)}` : '<span class="muted">Ngang đồ đang mặc</span>'}</div>`);
    }
    if (it.locked) h.push('<div class="small muted">🔒 Đã khóa: không bán, rao chợ, giao dịch, vứt, bỏ vào máy ghép được.</div>');
    if (at.slot || at.view) h.push('<div class="small" style="color:var(--good)">Đang mặc</div>');
    return h.join('');
  }

  function showTip(at) {
    hideTip();
    if (at.view) return placeTip(at, `<div class="big">${itemIcon(at.view.it, at.view.it.kind, at.view.up)}</div>${muTipBody(at.view.it, null, at, 1)}`);
    const id = at.slot ? P.equip[at.slot] : at.id;
    const it = id && itemOf(id);
    if (!it) return;
    tipAt = at;
    const d = P.view.derived;
    const low = cantWear(it);
    const wearable = WEAR_KINDS.includes(it.slot);
    // khóa đồ: không bán / rao chợ / giao dịch / bỏ vào máy ghép được
    const lockBtn = wearable ? `<button class="btn" data-act="lock" data-id="${esc(id)}" data-on="${it.locked ? '0' : '1'}">${it.locked ? 'Mở khóa' : '🔒 Khóa'}</button>` : '';
    const btns = at.slot
      ? (SLOT_REMOVABLE.includes(at.slot) ? `<button class="btn" data-act="unequip" data-slot="${at.slot}">Tháo</button>` : '<span class="small muted">Mặc món khác cùng loại để thay.</span>') + lockBtn
      : wearable ? `<button class="btn primary" data-act="equip" data-id="${esc(id)}" ${low ? 'disabled' : ''}>Trang bị</button>${canLeft(it) ? `<button class="btn" data-act="equip" data-hand="left" data-id="${esc(id)}" ${low ? 'disabled' : ''}>Cầm tay trái</button>` : ''}${lockBtn}`
      // bình mana: sáng khi MP chưa đầy; bình máu: khi máu chưa đầy (như server `Engine.use_potion/2`)
      : it.slot === 'potion' ? `<button class="btn primary" data-act="use" data-id="${esc(id)}" ${(it.mana ? (P.mp || 0) >= d.maxMp : P.hp >= d.maxHp) ? 'disabled' : ''}>Dùng</button>`
      : it.slot === 'food' ? `<button class="btn primary" data-act="use" data-id="${esc(id)}">${it.drink ? 'Uống' : 'Ăn'}</button>`
      // Ấn thú (DECISIONS "Thú thành vật phẩm"): mở ấn nhận lại thú (chưa có con cùng loại)
      : it.slot === 'petcard' ? `<button class="btn primary" data-act="pet_unseal" data-id="${esc(id)}" ${(P.pets || []).includes(it.pet) ? 'disabled title="Đã có con cùng loại"' : ''}>🐾 Mở ấn</button>` : '';
    const n = isGear(id) ? 1 : P.inv[id] || 0;

    // mở từ bảng đồ nhận sau trận (`at.loot` = số vừa nhặt): nút Hủy đúng số đó
    const dropBtn = !at.slot && !it.locked ? `<button class="btn danger" data-act="discard" data-id="${esc(id)}" data-n="${at.loot ? Math.min(at.loot, n) : n}" data-name="${esc(itemName(id))}">${at.loot ? '🗑 Hủy' : 'Vứt'}</button>` : '';
    placeTip(at, `
      <div class="big">${itemIcon(it, it.kind, upLevel(id))}</div>
      ${muTipBody(it, id, at, n)}
      <div class="btns">${at.loot ? dropBtn : btns + dropBtn}</div>`);
  }
  function placeTip(at, html) {
    tipAt = at;
    const el = document.createElement('div');
    el.id = 'itemtip';
    el.className = 'itemtip mu';
    el.setAttribute('role', 'dialog');
    el.innerHTML = html;
    // đồ nhiều dòng (Excellent, bộ…): phần thông tin cuộn bên trong, hàng nút luôn thấy ở dưới cùng
    const body = document.createElement('div');
    body.className = 'tip-body';
    for (const c of [...el.children]) if (!c.classList.contains('btns')) body.appendChild(c);
    el.prepend(body);
    document.body.appendChild(el);
    // còn dòng bên dưới: mờ dần ở mép dưới để biết cuộn được; cuộn tới cuối thì bỏ
    const more = () => body.classList.toggle('more', body.scrollTop + body.clientHeight < body.scrollHeight - 2);
    body.addEventListener('scroll', more, { passive: true });
    more();
    // đặt cạnh chỗ bấm, không tràn khỏi màn hình
    const r = el.getBoundingClientRect(), pad = 8;
    const left = Math.min(Math.max(pad, at.x + 12), innerWidth - r.width - pad);
    const top = at.y + 12 + r.height > innerHeight - pad ? Math.max(pad, at.y - r.height - 12) : at.y + 12;
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }

  // Kéo thả bằng chuột: kéo đồ trong túi lên ô trang bị để mặc, kéo khiên đang mặc về túi để tháo.
  let dragging = null; // { id } | { equip: 'shield' | 'wing' }
  function onDragStart(e) {
    const t = e.target.closest('[data-drag-id], [data-drag-equip]');
    if (!t) return;
    hideTip();
    dragging = t.dataset.dragId ? { id: t.dataset.dragId } : { equip: t.dataset.dragEquip };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', t.dataset.dragId || t.dataset.dragEquip);
  }
  function dropTarget(e) {
    return dragging && e.target.closest(dragging.id ? '[data-drop-slot]' : '[data-drop-bag]');
  }
  function onDragOver(e) {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    document.querySelectorAll('.over').forEach((x) => x !== t && x.classList.remove('over'));
    t.classList.add('over');
  }
  function onDrop(e) {
    const t = dropTarget(e), from = dragging;
    dragging = null;
    document.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    if (!t || !P) return;
    e.preventDefault();
    if (from.id) {
      const it = itemOf(from.id);
      // vũ khí 1 tay thả vào ô khiên: cầm tay trái (lớp cầm 2 vũ khí)
      if (t.dataset.dropSlot === 'shield' && canLeft(it)) { sendCommand({ act: 'equip', id: from.id, hand: 'left' }); return; }
      if (!it || it.slot !== slotKind(t.dataset.dropSlot)) { toast(`Món này không mặc vào ô ${SLOT_LABEL[t.dataset.dropSlot]}.`, true); return; }
      sendCommand({ act: 'equip', id: from.id });
    } else if (SLOT_REMOVABLE.includes(from.equip)) {
      sendCommand({ act: 'unequip', slot: from.equip });
    }
  }

  // ---------- NPC ----------
  const npcData = () => WORLD.maps[npc.map].npcs.find((n) => n.id === npc.id);

  function shopRow(id) {
    const it = ITEMS[id], slot = it.slot;
    // bình Vừa / Lớn mở theo cấp, đã chuyển sinh thì mua hết (DECISIONS "Bình máu / mana hồi số")
    const need = it.level || (it.buy_level && !(P.rebirths > 0) ? it.buy_level : 0);
    const low = need && P.level < need;
    const short = slot !== 'potion' && (!classOk(it) || reqShort(it));
    const worn = P.equip[slot] === id;
    const owned = P.inv[id] || 0;
    const price = L.shopPrice(it, P.level, RULES.potionPricePerLevel);
    const poor = P.gold < price;
    return `<div class="item">
      ${itemIcon(it)}
      <div class="grow">
        <div class="name">${it.name}</div>
        <div class="small muted">${itemStat(it)} ${slot !== 'potion' ? compare(it, id) : ''}${low ? ` · <span style="color:var(--bad)">Cần cấp ${need}</span>` : ''}${short ? ` · <span style="color:var(--bad)">${!classOk(it) ? 'Lớp khác' : 'Thiếu chỉ số'}</span>` : ''}${worn ? ' · <span style="color:var(--good)">Đang dùng</span>' : ''}${owned ? ` · có ${owned}` : ''}</div>
      </div>
      ${slot === 'potion' ? `<button class="btn" data-act="buy5" data-id="${id}" ${P.gold < price * 5 ? 'disabled' : ''}>×5</button>` : ''}
      <button class="btn ${!low && !poor && !short ? 'primary' : ''}" data-act="buy" data-id="${id}" ${low || poor ? 'disabled' : ''}>${icon('two-coins')}${fmt(price)}</button>
    </div>`;
  }

  // đồ chỉ số ngẫu nhiên trong túi (không đang mặc), hiếm trước
  const KIND_RANK = { '': 0, opt: 1, exc: 2, anc: 3 };
  const bagGear = () => Object.values(P.view.gear).filter((g) => !g.stored && !Object.values(P.equip).includes(g.uid))
    .sort((a, b) => KIND_RANK[b.kind || ''] - KIND_RANK[a.kind || ''] || (b.level || 0) - (a.level || 0)).map((g) => g.uid);

  function sellCard() {
    const ids = Object.keys(P.inv).filter((id) => P.inv[id] > 0).concat(bagGear());
    return `<div class="card"><h3>Bán đồ</h3>
      ${ids.length ? `<div class="list">${ids.map((id) => {
        const it = itemOf(id), n = isGear(id) ? 1 : P.inv[id];
        return `<div class="item">${itemIcon(it, it.kind, upLevel(id))}<div class="grow"><div class="name">${itemName(id)}${n > 1 ? ` <span class="muted num">×${n}</span>` : ''}</div></div>
          ${it.locked ? '<span class="small muted">Đã khóa</span>' : `<button class="btn" data-act="sell" data-id="${id}" aria-label="Bán ${it.name}">Bán ${fmt(it.sell)}</button>`}</div>`;
      }).join('')}</div>` : '<p class="small muted">Túi trống. Đồ đang mặc không bán được.</p>'}
    </div>`;
  }

  // Ép kiểu MU (DECISIONS B-13): Thợ Rèn +1 → +6 Ước Nguyện (chắc chắn), +7 → +9 Tâm Linh (thất bại về +0);
  // +10, +11 ở Máy Hỗn Nguyên (thất bại về +0). `cost.at` do server gửi: "smith" | "chaos".
  const RISK = { down: 'thất bại tụt 1 cấp', reset: 'thất bại về +0', destroy: 'thất bại VỠ ĐỒ' };
  const FORGE_SLOTS = [['weapon', 'Vũ khí'], ['shield', 'Khiên'], ['helm', 'Mũ'], ['armor', 'Giáp'], ['pants', 'Quần'], ['gloves', 'Găng'], ['boots', 'Giày'], ['wing', 'Cánh'], ['ring1', 'Nhẫn 1'], ['ring2', 'Nhẫn 2'], ['pendant', 'Dây chuyền']];
  // Phase 2: Thợ Rèn chọn món theo hai thẻ: đồ đang mặc (theo ô) và đồ trong túi (mọi món ép được)
  let forgeTab = 'wear';
  function forgeSlots() {
    if (forgePick && !P.view.forgeBag[forgePick]) forgePick = null;
    if (forgeTab === 'bag') {
      const ids = Object.keys(P.view.forgeBag).sort((a, b) => (a === forgePick ? -1 : b === forgePick ? 1 : 0));
      return ids.map((id) => [null, id === forgePick ? 'Trong túi (đã chọn)' : 'Trong túi', Object.assign({ id }, P.view.forgeBag[id])]);
    }
    return FORGE_SLOTS.map(([slot, label]) => [slot, slot === 'shield' && P.equip.shield ? slotLabel(slot, itemOf(P.equip.shield)) : label, P.view.forge[slot]]);
  }
  // hướng dẫn gọn: bảng các bước ép, rồi vài dòng ghi chú
  function upGuide() {
    const life = RULES.life;
    // gộp các cấp liền nhau giống hệt nhau (vd. +1…+6 cùng 1 Ước Nguyện, chắc chắn)
    const sig = (st) => JSON.stringify([st.items, st.rate, st.fail || '']);
    const groups = [];
    for (const st of UPGRADE.steps) { const g = groups[groups.length - 1]; if (g && sig(g.st) === sig(st)) g.to = st.level; else groups.push({ st, from: st.level, to: st.level }); }
    const rows = groups.map(({ st, from, to }) => `<tr><td class="num">+${from}${to > from ? `…+${to}` : ''}</td><td>${Object.entries(st.items).map(([id, n]) => `${smallIc(id)}${n > 1 ? `${n} ` : ''}${ITEMS[id].name}`).join(' + ')}</td><td class="num">${Math.round(st.rate * 100)}%</td><td>${st.fail ? `<span style="color:var(--bad)">${RISK[st.fail]}</span>` : '—'}</td></tr>`).join('');
    return `<details class="forge-guide"><summary>Hướng dẫn ép đồ</summary>
      <ol class="small">
        <li>Chọn thẻ <b>Đang mặc</b> hoặc <b>Trong túi</b>, tìm món muốn ép.</li>
        <li>Đủ ngọc và vàng thì nút ${icon('anvil')} sáng lên; bấm để ép lên cấp kế tiếp.</li>
        <li>+10, +11 ép ở Lão Hỗn Nguyên (Máy Hỗn Nguyên).</li>
      </ol>
      <table class="adm-table forge-table"><tr><th>Cấp</th><th>Cần</th><th>Tỉ lệ</th><th>Thất bại</th></tr>${rows}</table>
      <ul class="small muted">
        <li>Chỉ số cộng thêm (so với chỉ số gốc món đồ): ${UPGRADE.steps.map((s) => `+${s.level} ${Math.round(s.eff * RULES.upgradeBonusPct * 100)}%`).join(', ')}. +10 và +11 tăng mạnh hơn hẳn.</li>
        <li>Món có May mắn: tỉ lệ ${UPGRADE.steps.filter((s) => s.luck).map((s) => `+${s.level} +${Math.round(s.luck * 100)}%`).join(', ')}. Thất bại vẫn mất ngọc và vàng.</li>
        <li>${smallIc(life.jewel, '💚')} ${esc(ITEMS[life.jewel].name)}: thêm một dòng cộng thêm +${Math.round(life.per_line_pct * 100)}% tấn công gốc (vũ khí) hoặc phòng thủ gốc (đồ khác), ít nhất +${life.per_line}, tối đa ${life.max_lines} dòng; tỉ lệ ${Math.round(life.rate * 100)}%, thất bại mất một dòng.</li>
      </ul></details>`;
  }
  // Ép đồ gọn (Thợ Rèn, Lão Hỗn Nguyên): mỗi món hai dòng (tên; cấp kế tiếp, tỉ lệ, ngọc cần), chạm vào món thì mở chi tiết
  // (chỉ số tăng, rủi ro). Món ép được ngay lên đầu; món thiếu nguyên liệu / đã tối đa gập lại (DECISIONS "Khung NPC gọn").
  const canPay = (c) => !!c && P.gold >= c.gold && Object.entries(c.items).every(([id, n]) => (P.inv[id] || 0) >= n);
  const needChips = (need) => `<span class="needs chips">${need.map(([id, n]) => { const have = P.inv[id] || 0; return `<span class="${have >= n ? 'ok' : 'lack'}" title="${esc(ITEMS[id].name)}">${smallIc(id) || esc(ITEMS[id].name)} ${Math.min(have, n)}/${n}</span>`; }).join('')}</span>`;
  // số món ép được ngay (cả đang mặc lẫn trong túi) ở Thợ Rèn (`chaos` false) hoặc Lão Hỗn Nguyên: chấm báo trên tab
  const forgeReady = (chaos) => Object.values(P.view.forge).concat(Object.values(P.view.forgeBag))
    .filter((f) => f && f.cost && (f.cost.at === 'chaos') === chaos && canPay(f.cost)).length;
  let forgeOpen = null; // món đang mở chi tiết (ô hoặc uid)
  const folds = new Set(); // các phần gập đang mở, giữ qua các lần vẽ lại (sự kiện `toggle`)
  const fold = (k, title, body) => (body ? `<details class="fold" data-fold="${k}" ${folds.has(k) ? 'open' : ''}><summary>${title}</summary><div class="list">${body}</div></details>` : '');
  const forgeSeg = (nBag) => `<div class="seg"><button class="btn ${forgeTab === 'wear' ? 'primary' : ''}" data-act="forge-tab" data-tab2="wear">Đang mặc</button><button class="btn ${forgeTab === 'bag' ? 'primary' : ''}" data-act="forge-tab" data-tab2="bag">Trong túi <span class="small">${nBag}</span></button></div>`;

  // một món: `chaos` true là ở Lão Hỗn Nguyên (+10, +11), false là Thợ Rèn (+1…+9, Ngọc Sinh Mệnh)
  function forgeRow([slot, label, f], chaos) {
    const life = RULES.life, it = itemOf(f.id), c = f.cost, opt = it.opt || 0;
    const target = slot ? `data-slot="${slot}"` : `data-id="${esc(f.id)}"`;
    const key = slot || f.id, open = forgeOpen === key;
    const here = !!c && (c.at === 'chaos') === chaos, ok = here && canPay(c);
    let meta = '', more = '';
    if (!c) meta = '<span style="color:var(--gold)">Đã nâng tối đa</span>';
    else if (!here) meta = `<span style="color:var(--gold)">Lên +${f.level + 1}: ép ở Lão Hỗn Nguyên</span>`;
    else {
      meta = `Lên +${f.level + 1}${c.rate < 1 ? ` · <b>${Math.round(c.rate * 100)}%</b>` : ''}${c.fail ? ` · <span style="color:var(--bad)">⚠</span>` : ''} <span class="fz-more">${open ? '▴' : '▾'}</span>${needChips(Object.entries(c.items))}`;
      if (open) {
        const per = it.atk || it.def ? Math.max(1, Math.round((it.atk || it.def) * RULES.upgradeBonusPct)) : 0;
        const step = Math.round(per * upEff(f.level + 1)) - Math.round(per * upEff(f.level));
        const wing = slot === 'wing' || it.slot === 'wing' ? (() => { const d = (k) => Math.round((wingUp(k, it.tier, f.level + 1) - wingUp(k, it.tier, f.level)) * 1000) / 10; return `, +${d('dmg')}% sát thương, +${d('absorb')}% hấp thụ`; })() : '';
        more = `<div class="fz-detail small">
          <div class="muted">${chaos ? 'Lên' : `${atkSlot(it) ? 'Tấn công' : 'Phòng thủ'} +${step}${wing} khi lên`} +${f.level + 1}${chaos ? '' : '.'}</div>
          <div>Tỉ lệ <b>${Math.round(c.rate * 100)}%</b>${c.fail ? ` · <span style="color:var(--bad)">${RISK[c.fail]}</span>` : ' · chắc chắn thành công'}</div>
          ${needList(Object.entries(c.items))}</div>`;
      }
    }
    const btn = here ? `<button class="btn ${ok ? (c.fail === 'destroy' ? 'danger' : 'primary') : ''}" data-act="${chaos ? 'chaos_upgrade' : 'upgrade'}" ${target} data-risk="${c.fail || ''}" data-name="${esc(it.name)} +${f.level}" ${ok ? '' : 'disabled'}>${icon(chaos ? 'chaos-machine' : 'anvil')}${fmt(c.gold)}</button>` : '';
    const lifeBtn = chaos ? '' : opt < life.max_lines ? `<button class="btn" data-act="life" ${target} ${P.inv[life.jewel] ? '' : 'disabled'} title="${esc(ITEMS[life.jewel].name)}: ${Math.round(life.rate * 100)}%">${smallIc(life.jewel, '💚')} ${opt}/${life.max_lines}</button>` : `<span class="small" style="color:var(--good)">${smallIc(life.jewel, '💚')} ${opt}/${life.max_lines}</span>`;
    return `<div class="item fz${open ? ' open' : ''}">${itemIcon(it, it.kind, f.level)}<div class="grow"${here ? ` data-act="forge-more" data-k="${esc(key)}" role="button" tabindex="0" aria-expanded="${open}"` : ''}>
        <div class="name">${itemName(f.id)} <span class="small muted">· ${label}</span></div>
        <div class="small muted fz-meta">${meta}</div>${more}</div><div class="fz-btns">${btn}${lifeBtn}</div></div>`;
  }

  // các món theo nhóm: ép được ngay, thiếu nguyên liệu, còn lại (đã tối đa / ép ở nơi khác); `only` lọc món thuộc nơi này
  function forgeGroups(chaos, only) {
    const g = { ready: [], lack: [], rest: [] };
    for (const e of forgeSlots()) {
      const f = e[2];
      if (!f) continue;
      const here = !!f.cost && (f.cost.at === 'chaos') === chaos;
      if (only && !here) continue;
      (here ? (canPay(f.cost) ? g.ready : g.lack) : g.rest).push(e);
    }
    return g;
  }

  function forgeCard() {
    const g = forgeGroups(false), row = (e) => forgeRow(e, false);
    const nBag = Object.keys(P.view.forgeBag).length;
    const restHas = (k) => g.rest.some((e) => (e[0] || e[2].id) === k);
    if (forgePick && restHas(forgePick)) folds.add('forge-rest');
    const body = g.ready.map(row).join('') + g.lack.map(row).join('');
    return `<div class="card"><h3>Ép đồ</h3>
      ${forgeSeg(nBag)}
      ${upGuide()}
      ${body ? `<div class="list">${body}</div>` : g.rest.length ? '' : '<p class="small muted">Không có món nào ép được.</p>'}
      ${fold('forge-rest', `Đã tối đa / ép tiếp ở Lão Hỗn Nguyên (${g.rest.length})`, g.rest.map(row).join(''))}</div>`;
  }

  // Tủ Đồ (Thủ Kho ở Làng): cất / lấy đồ thường (theo loại) và đồ hiếm (theo món), mở rộng chỗ đồ hiếm bằng vàng.
  function wardrobeCard() {
    const st = P.view.storage;
    const row = (id, n, act, label) => {
      const it = itemOf(id);
      return `<div class="item">${itemIcon(it, it.kind, upLevel(id))}<div class="grow"><div class="name">${itemName(id)}${n > 1 ? ` <span class="muted num">×${n}</span>` : ''}</div>${lifeLine(it)}</div>
        ${n > 1 ? `<button class="btn" data-act="${act}" data-id="${esc(id)}" data-n="${n}">${label} hết</button>` : ''}<button class="btn primary" data-act="${act}" data-id="${esc(id)}" data-n="1">${label}</button></div>`;
    };
    const inside = Object.keys(st.inv).map((id) => row(id, st.inv[id], 'unstore', 'Lấy'))
      .concat(st.gear.map((uid) => row(uid, 1, 'unstore', 'Lấy')));
    const bag = Object.keys(P.inv).filter((id) => P.inv[id] > 0).map((id) => row(id, P.inv[id], 'store', 'Cất'))
      .concat(bagGear().map((uid) => row(uid, 1, 'store', 'Cất')));
    const nx = st.next;
    const sg = st.gold || 0;
    const goldCard = `<div class="card"><div class="row"><h3 class="grow">${icon('two-coins')}Vàng trong tủ</h3><span class="tag num">${fmt(sg)}</span></div>
      <p class="small muted">Vàng trong tủ không mất khi chết hay thua đồ sát; muốn tiêu thì rút ra túi.</p>
      <div class="row"><input id="wd-gold" type="number" min="1" inputmode="numeric" placeholder="Số vàng" class="grow">
        <button class="btn primary" data-act="gold_store" ${P.gold > 0 ? '' : 'disabled'}>Cất</button><button class="btn" data-act="gold_take" ${sg > 0 ? '' : 'disabled'}>Rút</button></div>
      <div class="row"><button class="btn grow" data-act="gold_store" data-all="1" ${P.gold > 0 ? '' : 'disabled'}>Cất hết (${fmt(P.gold)})</button><button class="btn grow" data-act="gold_take" data-all="1" ${sg > 0 ? '' : 'disabled'}>Rút hết</button></div></div>`;
    return goldCard + `<div class="card"><div class="row"><h3 class="grow">Trong tủ</h3><span class="tag num">Đồ thường ${Object.keys(st.inv).length}/${st.items_cap} loại · Trang bị ${st.gear.length}/${st.cap}</span></div>
      ${inside.length ? `<div class="list">${inside.join('')}</div>` : '<p class="small muted">Tủ đang trống.</p>'}
      ${nx ? `<button class="btn block" data-act="storage_expand" ${P.gold < nx.gold ? 'disabled' : ''}>Thêm ${nx.gear} chỗ trang bị · ${icon('two-coins')}${fmt(nx.gold)}</button>` : '<p class="small muted">Tủ đã mở rộng tối đa.</p>'}
    </div>
    <div class="card"><h3>Túi đồ</h3><p class="small muted">Đồ trong tủ không mất, không mặc / bán / giao dịch được cho tới khi lấy ra. Đồ đang mặc phải tháo ra trước.</p>
      ${bag.length ? `<div class="list">${bag.join('')}</div>` : '<p class="small muted">Túi trống.</p>'}</div>`;
  }

  // phòng sự kiện đánh chung: số người đang đánh cùng con quái (cập nhật theo sự kiện "shared")
  function roomFighters(b) {
    const e = b.encounter;
    if (!e || !e.room_key) return '';
    const n = sharedKey === e.room_key ? sharedN : e.room_n || 1;
    return n > 1 ? ` · ${n} người cùng đánh` : '';
  }

  // Quảng Trường Quỷ (Phase 18 M1): giờ mở, vé, vào, bảng xếp hạng hôm nay (P.view.ds, Net.dsTop)
  let dsTop = null, dsTopAt = 0, dsTopBest = -1;
  const dsClock = (unix) => new Date(unix * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  // lý do nút vào sự kiện bị khóa: `[[điều kiện, câu], …]` → câu đầu tiên đúng (DECISIONS "Sự kiện: ghi lý do không vào được")
  function whyNot(rows) {
    const r = rows.find(([c]) => c);
    return r ? `<p class="small muted" data-why>🔒 ${r[1]}</p>` : '';
  }

  function dsCard() {
    const d = P.view.ds;
    if (!d) return '';
    // tải lại sau 30 giây, hoặc ngay khi điểm của mình vừa đổi (vừa chơi xong)
    if (Date.now() - dsTopAt > 30000 || d.best !== dsTopBest) {
      dsTopAt = Date.now();
      dsTopBest = d.best;
      Net.dsTop().then((r) => { dsTop = r.top; render(); }).catch(() => null);
    }
    const lowLv = P.level < d.min_level;
    const canEnter = d.open && !d.used && !lowLv && d.tickets > 0 && P.hp > 0;
    const state = d.open ? (d.used ? '<span class="tag">Đã vào đợt này</span>' : `<span class="tag gold">Đang mở tới ${dsClock(d.closes_at)}</span>`)
      : `<span class="tag">Mở lúc ${dsClock(d.next_at)}</span>`;
    const top = (dsTop || []).slice(0, 5).map((r, i) => `<div class="row small"><span class="grow">${i + 1}. ${esc(r.name)}</span><span class="num">${r.score} điểm</span></div>`).join('');
    return `<div class="card" data-panel="devil-square">
      <div class="row"><h3 class="grow">😈 Quảng Trường Quỷ</h3>${state}</div>
      <p class="small muted">Từ cấp ${d.min_level}, mỗi lần mở vào một lần, tốn 1 Vé Quảng Trường. ${d.waves} đợt quái trong ${d.run_minutes} phút, đợt cuối có trùm. Thưởng vàng, kinh nghiệm, ngọc theo điểm; qua hết đợt thêm một món đồ (có thể Excellent / Thần). Top 3 mỗi ngày nhận thêm quà qua thư.</p>
      <p class="small">Đánh chung kiểu MU: người cùng mốc chuyển sinh (và cùng bậc cấp) vào chung một phòng, chung quái, chung máu quái; quái mạnh theo mốc cao nhất của phòng. Ai hạ quái được điểm; người cùng đánh được vàng, kinh nghiệm theo phần sát thương.</p>
      ${lowLv ? `<p class="small" style="color:var(--bad)">Cần cấp ${d.min_level}.</p>` : ''}
      <div class="row small"><span class="grow">Vé đang có: <b class="num">${d.tickets}</b> · Điểm cao nhất hôm nay: <b class="num">${d.best}</b></span></div>
      <div class="btn-row">
        <button class="btn" data-act="ds_buy" ${P.gold >= d.price ? '' : 'disabled'}>${ticketIc('ds_ticket')}Mua vé · ${icon('two-coins')}${fmt(d.price)}</button>
        <button class="btn ${canEnter ? 'primary' : ''}" data-act="ds_enter" ${canEnter ? '' : 'disabled'}>Vào Quảng Trường</button>
      </div>
      ${canEnter || lowLv ? '' : whyNot([[!d.open, `Chưa mở cửa, mở lúc ${dsClock(d.next_at)}.`], [d.used, 'Bạn đã vào đợt này rồi, chờ đợt sau.'], [d.tickets < 1, 'Cần 1 Vé Quảng Trường (mua ở đây hoặc ghép mảnh ở Máy Hỗn Nguyên).'], [P.hp <= 0, 'Cần hồi máu trước.']])}
      ${top ? `<div class="small muted" style="margin-top:8px">Bảng hôm nay</div>${top}` : ''}
    </div>`;
  }

  // Lâu Đài Máu (Phase 18 M2): giờ mở, vé, vào (P.view.bc)
  function bcCard() {
    const d = P.view.bc;
    if (!d) return '';
    const lowLv = P.level < d.min_level;
    const canEnter = d.open && !d.used && !lowLv && d.tickets > 0 && P.hp > 0;
    const state = d.open ? (d.used ? '<span class="tag">Đã vào đợt này</span>' : `<span class="tag gold">Đang mở tới ${dsClock(d.closes_at)}</span>`)
      : `<span class="tag">Mở lúc ${dsClock(d.next_at)}</span>`;
    return `<div class="card" data-panel="blood-castle">
      <div class="row"><h3 class="grow">🏰 Lâu Đài Máu</h3>${state}</div>
      <p class="small muted">Từ cấp ${d.min_level}, mỗi lần mở vào một lần, tốn 1 Vé Lâu Đài. Trong ${d.run_minutes} phút: hạ ${d.guards} quân canh, phá Cổng Thành, rồi hạ Hiệp Sĩ Máu để nhận <b>Lông Vũ Kền Kền</b> (nguyên liệu cánh cấp 3) cùng vàng, kinh nghiệm, ngọc. Không xong thì được thưởng theo số quân canh đã hạ.</p>
      <p class="small">Đánh chung kiểu MU: người cùng mốc chuyển sinh (và cùng bậc cấp) vào chung một lâu đài. Hạ Hiệp Sĩ Máu: người gây nhiều sát thương nhất lên trùm nhận Lông Vũ và thưởng đầy đủ; người khác nhận vàng, kinh nghiệm theo phần sát thương lên trùm cộng thưởng theo số quân canh mình hạ.</p>
      ${lowLv ? `<p class="small" style="color:var(--bad)">Cần cấp ${d.min_level}.</p>` : ''}
      <div class="row small"><span class="grow">Vé đang có: <b class="num">${d.tickets}</b></span></div>
      <div class="btn-row">
        <button class="btn" data-act="bc_buy" ${P.gold >= d.price ? '' : 'disabled'}>${ticketIc('bc_ticket')}Mua vé · ${icon('two-coins')}${fmt(d.price)}</button>
        <button class="btn ${canEnter ? 'primary' : ''}" data-act="bc_enter" ${canEnter ? '' : 'disabled'}>Vào Lâu Đài</button>
      </div>
      ${canEnter || lowLv ? '' : whyNot([[!d.open, `Chưa mở cửa, mở lúc ${dsClock(d.next_at)}.`], [d.used, 'Bạn đã vào đợt này rồi, chờ đợt sau.'], [d.tickets < 1, 'Cần 1 Vé Lâu Đài (mua ở đây hoặc ghép mảnh ở Máy Hỗn Nguyên).'], [P.hp <= 0, 'Cần hồi máu trước.']])}
    </div>`;
  }

  // Hỗn Chiến Thành (B-19): giờ mở, vé, vào (P.view.cc)
  function ccCard() {
    const d = P.view.cc;
    if (!d) return '';
    const lowLv = P.level < d.min_level;
    const canEnter = d.phase === 'entry' && !lowLv && d.tickets > 0 && P.hp > 0;
    const state = d.phase === 'entry' ? `<span class="tag gold">Cho vào tới ${dsClock(d.starts_at)}</span>`
      : d.phase === 'fight' ? `<span class="tag">Đang hỗn chiến tới ${dsClock(d.ends_at)}</span>`
      : `<span class="tag">Mở lúc ${dsClock(d.next_at)}</span>`;
    return `<div class="card" data-panel="chaos-castle">
      <div class="row"><h3 class="grow">⚔ Hỗn Chiến Thành</h3>${state}</div>
      <p class="small muted">Từ cấp ${d.min_level}, tốn 1 Áo Giáp Vệ Binh. Cho vào ${d.entry_minutes} phút, rồi ${d.run_minutes} phút hỗn chiến: quái và người chơi đánh lẫn nhau (đồ sát không mất vàng, không tên đỏ). Gục ngã là bị loại, về Làng. Người trụ lại cuối cùng khi hết quái thắng lớn (vàng + ngọc); trụ đến hết giờ được thưởng nhỏ; hạ người được thêm vàng. Thưởng gửi qua thư.</p>
      ${d.room ? `<p class="small">Phòng của bạn: <b>${d.room}</b> — chia phòng theo số lần chuyển sinh, quái mạnh theo mốc cao nhất của phòng.</p>` : ''}
      ${lowLv ? `<p class="small" style="color:var(--bad)">Cần cấp ${d.min_level}.</p>` : ''}
      <div class="row small"><span class="grow">Vé đang có: <b class="num">${d.tickets}</b>${d.phase !== 'idle' ? ` · Đã vào: <b class="num">${d.players}</b> người` : ''}</span></div>
      <div class="btn-row">
        <button class="btn" data-act="cc_buy" ${P.gold >= d.price ? '' : 'disabled'}>${ticketIc('cc_ticket')}Mua vé · ${icon('two-coins')}${fmt(d.price)}</button>
        <button class="btn ${canEnter ? 'primary' : ''}" data-act="cc_enter" ${canEnter ? '' : 'disabled'}>Vào Hỗn Chiến Thành</button>
      </div>
      ${canEnter || lowLv ? '' : whyNot([[d.phase === 'fight', `Đã hết giờ vào (chỉ vào trong ${d.entry_minutes} phút đầu, rồi đóng cửa hỗn chiến). Lượt sau mở lúc ${dsClock(d.next_at)}.`], [d.phase !== 'entry', `Chưa mở cửa, mở lúc ${dsClock(d.next_at)}.`], [d.tickets < 1, 'Cần 1 Áo Giáp Vệ Binh (mua ở đây hoặc nhặt từ quái).'], [P.hp <= 0, 'Cần hồi máu trước.']])}
    </div>`;
  }

  // Công Thành Chiến (B-22): Chủ Thành, giờ đánh, đăng ký (bang chủ / phó), vào (P.view.cs)
  const csWhen = (unix) => new Date(unix * 1000).toLocaleString('vi-VN', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const gTag = (g) => (g ? `[${esc(g.tag)}] ${esc(g.name)}` : 'chưa có');
  function csCard() {
    const d = P.view.cs;
    if (!d) return '';
    const fight = d.phase === 'fight';
    const lowLv = P.level < d.min_level;
    const canEnter = fight && d.can_enter && !lowLv && P.hp > 0;
    const canReg = !fight && d.staff && !d.mine_registered && !(d.owner && P.guild && d.owner.id === P.guild.id) && P.gold >= d.register_gold;
    const state = fight ? `<span class="tag gold">Đang đánh tới ${dsClock(d.ends_at)}</span>` : `<span class="tag">${csWhen(d.next_at)}</span>`;
    return `<div class="card" data-panel="castle-siege">
      <div class="row"><h3 class="grow">🏰 Công Thành Chiến</h3>${state}</div>
      <p class="small muted">Mỗi tuần một trận ${d.run_minutes} phút. Bang chủ / phó bang đăng ký trước (${fmt(d.register_gold)} vàng). Trong trận, thành viên từ cấp ${d.min_level} vào thành, hạ <b>Vương Miện</b> ở giữa thành và giữ nó tới hết giờ; người các bang khác nhau đánh nhau không mất vàng. Bang giữ Vương Miện lúc hết giờ là <b>Chủ Thành</b>, mọi thành viên nhận vàng + ngọc qua thư.</p>
      <div class="row small"><span class="grow">👑 Chủ Thành: <b>${gTag(d.owner)}</b>${fight ? ` · Đang giữ Vương Miện: <b>${gTag(d.holder)}</b>` : ''} · Bang đã đăng ký: <b class="num">${d.registered_count}</b></span></div>
      ${!P.guild ? '<p class="small" style="color:var(--bad)">Cần ở trong một bang.</p>' : d.mine_registered ? '<p class="small">Bang bạn đã đăng ký.</p>' : ''}
      ${lowLv ? `<p class="small" style="color:var(--bad)">Cần cấp ${d.min_level} để vào thành.</p>` : ''}
      <div class="btn-row">
        ${d.staff && !fight ? `<button class="btn" data-act="cs_register" ${canReg ? '' : 'disabled'}>Đăng ký · ${icon('two-coins')}${fmt(d.register_gold)}</button>` : ''}
        <button class="btn ${canEnter ? 'primary' : ''}" data-act="cs_enter" ${canEnter ? '' : 'disabled'}>Vào thành</button>
      </div>
      ${canEnter || lowLv || !P.guild ? '' : whyNot([[!fight, `Chưa tới giờ đánh (${csWhen(d.next_at)}).`], [!d.can_enter, 'Bang bạn chưa đăng ký trận này (bang chủ / phó bang đăng ký trước giờ đánh).'], [P.hp <= 0, 'Cần hồi máu trước.']])}
    </div>`;
  }

  // Kalima (B-21): đưa Bản Đồ Thất Lạc, cấp Kalima theo cấp nhân vật (P.view.kal)
  function kalCard() {
    const d = P.view.kal;
    if (!d) return '';
    const lowLv = P.level < d.min_level;
    // trong tổ đội: đồng đội đã mở Kalima thì vào cùng không tốn bản đồ (server kiểm)
    const inParty = !!(party && party.members && party.members.length > 1);
    const canEnter = !lowLv && (d.maps > 0 || inParty) && P.hp > 0;
    return `<div class="card" data-panel="kalima">
      <div class="row"><h3 class="grow">👹 Kalima</h3>${d.n ? `<span class="tag gold">Kalima ${d.n}</span>` : ''}</div>
      <p class="small muted">Từ cấp ${d.min_level}, lúc nào cũng vào được, tốn 1 Bản Đồ Thất Lạc (ghép 5 Dấu Ấn Kundun ở Máy Hỗn Nguyên; dấu ấn rơi từ quái cấp 20+). Kalima 1–7 theo cấp nhân vật. Trong ${d.run_minutes} phút: hạ ${d.guards} quái Kalima rồi hạ <b>Kundun</b> để nhận vàng, kinh nghiệm, 3 ngọc và một món đồ (có thể Excellent / Thần). Không xong thì được thưởng theo số quái đã hạ.</p>
      <p class="small">Đi cùng tổ đội: một người dùng Bản Đồ Thất Lạc, đồng đội vào cùng phòng không tốn bản đồ; quái mạnh theo người chuyển sinh nhiều nhất trong tổ đội, hạ Kundun thì cả tổ đội cùng thắng.</p>
      ${lowLv ? `<p class="small" style="color:var(--bad)">Cần cấp ${d.min_level}.</p>` : ''}
      <div class="row small"><span class="grow">Bản Đồ Thất Lạc: <b class="num">${d.maps}</b> · Dấu Ấn Kundun: <b class="num">${d.marks}</b>/5</span></div>
      <div class="btn-row"><button class="btn ${canEnter ? 'primary' : ''}" data-act="kal_enter" ${canEnter ? '' : 'disabled'}>Vào Kalima${d.n ? ' ' + d.n : ''}</button></div>
      ${canEnter || lowLv ? '' : whyNot([[d.maps < 1, 'Cần 1 Bản Đồ Thất Lạc (ghép 5 Dấu Ấn Kundun ở Máy Hỗn Nguyên).'], [P.hp <= 0, 'Cần hồi máu trước.']])}
    </div>`;
  }

  // Máy Hỗn Nguyên (Lão Hỗn Nguyên): chọn công thức, chọn món đồ (nếu cần), xem tỉ lệ rồi ghép.
  let chaosPick = {}; // công thức → uid món đồ chọn
  let chaosCls = {}; // công thức ra theo lớp ({cls}) → lớp chọn (mặc định lớp mình)
  const chaosRate = L.chaosRate;
  // Máy Hỗn Nguyên: ép +10, +11 (bước `at: "chaos"`), thất bại theo `fail` của bước (về +0)
  function chaosUpgradeCard() {
    const g = forgeGroups(true, true), row = (e) => forgeRow(e, true);
    // như Thợ Rèn: hai thẻ Đang mặc / Trong túi (dùng chung `forgeTab`)
    const nBag = Object.values(P.view.forgeBag).filter((f) => f.cost && f.cost.at === 'chaos').length;
    const n = g.ready.length + g.lack.length;
    return `<div class="card" data-panel="chaos-upgrade"><h3>${icon('chaos-machine')} Ép +10, +11</h3>
      <p class="small muted">Đồ +9 lên +10, +10 lên +11. May mắn cộng tỉ lệ. Thất bại thì <b style="color:var(--bad)">về +0</b> (không mất đồ), mất ngọc và vàng.</p>
      ${forgeSeg(nBag)}
      ${g.ready.length ? `<div class="list">${g.ready.map(row).join('')}</div>` : ''}
      ${g.ready.length ? fold('chaos-up-lack', `Chưa đủ nguyên liệu (${g.lack.length})`, g.lack.map(row).join('')) : g.lack.length ? `<div class="list">${g.lack.map(row).join('')}</div>` : ''}
      ${n ? '' : `<p class="small muted">${forgeTab === 'bag' ? 'Trong túi chưa có món nào +9 hoặc +10.' : 'Đồ đang mặc chưa có món nào +9 hoặc +10.'} Ép tới +9 ở Thợ Rèn trước.</p>`}</div>`;
  }

  // món cần bỏ vào máy, gọn: "cánh cấp 1 +5 trở lên" / "vũ khí, giáp, khiên +5 trở lên"
  const SLOT_VI = { weapon: 'vũ khí', armor: 'giáp', shield: 'khiên', helm: 'mũ', pants: 'quần', gloves: 'găng', boots: 'giày', ring: 'nhẫn', pendant: 'dây chuyền', wing: 'cánh' };
  function gearNeed(r) {
    const g = r.gear;
    const what = g.slots.length === 1 && g.slots[0] === 'wing' && g.tier ? `cánh cấp ${g.tier}` : g.slots.length > 4 ? 'đồ / trang sức' : g.slots.map((x) => SLOT_VI[x] || x).join(', ');
    return `1 ${what}${g.min_up ? ` +${g.min_up} trở lên` : ''}`;
  }

  // nhóm công thức Máy Hỗn Nguyên theo dữ liệu (không theo id): ra cánh, pha thêm dòng (`mode`), còn lại (ngọc, vé)
  const chaosGroup = (r) => (r.out && /^wing_/.test(r.out) ? 'wing' : r.mode ? 'lines' : 'misc');
  // một công thức: món phù hợp bỏ vào máy, món đang chọn, đủ nguyên liệu chưa
  function chaosState(r) {
    const fits = r.gear ? bagGear().filter((uid) => {
      const g = itemOf(uid);
      // Phase 15f: công thức `mode` chỉ nhận món còn thêm được dòng
      // B-16: tối đa đủ số dòng Excellent của loại đồ (vũ khí / dây chuyền: nhóm weapon, còn lại armor)
      const excMax = Object.keys((RULES.excOptions || {})[['weapon', 'pendant'].includes(g.slot) ? 'weapon' : 'armor'] || {}).length || 6;
      const room = r.mode === 'excellent' ? (g.exc || []).length < excMax : r.mode === 'luck' ? !g.luck : true;
      return room && r.gear.slots.includes(g.slot) && (!r.gear.tier || g.tier === r.gear.tier) && upLevel(uid) >= r.gear.min_up && !g.locked;
    }) : [];
    const pick = r.gear ? (fits.includes(chaosPick[r.id]) ? chaosPick[r.id] : fits[0]) : null;
    const ok = (!r.gear || !!pick) && canPay(r);
    return { fits, pick, ok };
  }
  // số công thức làm được ngay theo nhóm (chấm báo trên tab)
  const chaosReady = (grp) => CHAOS.filter((r) => chaosGroup(r) === grp && chaosState(r).ok).length;

  function chaosRow(r) {
    const { fits, pick, ok } = chaosState(r);
    const need = Object.entries(r.items);
    const rate = chaosRate(r, pick ? upLevel(pick) : 0);
    const perCls = !!(r.out && r.out.includes('{cls}'));
    const cls = perCls && CLASSES[chaosCls[r.id]] ? chaosCls[r.id] : P.cls;
    const out = r.out ? ITEMS[r.out.replace('{cls}', cls)] : null;
    return `<div class="item fz">${itemIcon(out || { icon: 'chaos-machine' })}<div class="grow">
        <div class="name">${esc(r.name)}${out && out.slot === 'wing' ? ` → ${esc(out.name)}` : ''}</div>
        ${r.mode ? `<div class="small muted">${esc(r.desc)}</div>` : ''}
        ${r.gear ? `<div class="small muted">Bỏ vào: ${gearNeed(r)}</div>` : ''}
        ${perCls ? `<label class="small">Cánh cho lớp <select data-chaos-cls="${r.id}" aria-label="Lớp của món ra">${Object.keys(CLASSES).map((c) => `<option value="${c}" ${c === cls ? 'selected' : ''}>${CLASSES[c].name}${c === P.cls ? ' (mình)' : ''}</option>`).join('')}</select></label>` : ''}
        ${r.gear ? (fits.length ? `<select data-chaos-pick="${r.id}" aria-label="Món đồ bỏ vào máy">${fits.map((uid) => `<option value="${uid}" ${uid === pick ? 'selected' : ''}>${esc(itemOf(uid).name)} +${upLevel(uid)}</option>`).join('')}</select>`
          : `<div class="small" style="color:var(--bad)">Không có món phù hợp trong túi (cần +${r.gear.min_up} trở lên, chưa mặc, chưa khóa).</div>`) : ''}
        <div class="small muted fz-meta">Tỉ lệ <b>${Math.round(rate * 100)}%</b>${needChips(need)}</div>
      </div>
      <button class="btn ${ok ? 'primary' : ''}" data-act="chaos" data-id="${r.id}" data-gear="${pick || ''}" ${r.mode ? 'data-keep="1"' : ''} data-wcls="${perCls ? cls : ''}" ${ok ? '' : 'disabled'}>${icon('two-coins')}${fmt(r.gold)}</button>
    </div>`;
  }

  // Máy Hỗn Nguyên, một nhóm công thức: làm được lên đầu, chưa đủ nguyên liệu gập lại
  const CHAOS_NOTE = { wing: 'Thất bại thì mất nguyên liệu, vàng và <b style="color:var(--bad)">mất luôn món đồ</b> bỏ vào. Đồ cấp nâng cao hơn thì dễ thành hơn (tối đa 60%).', lines: 'Thất bại thì mất nguyên liệu và vàng, món đồ vẫn giữ. Đồ đã khóa không bỏ vào máy được.', misc: 'Thất bại thì mất nguyên liệu và vàng.' };
  function hacCombineCard() {
    const ids = ['long_vuong', 'chim_lac'], pets = P.pets || [];
    const miss = ids.filter((id) => !pets.includes(id) || petLevel(id).lv < petMax(id));
    const nm = (id) => esc((PETS.find((x) => x.id === id) || {}).name || id);
    return `<div class="card"><h3>🐉 Ghép Hắc Long</h3><p class="small">${nm('long_vuong')} và ${nm('chim_lac')} (cả hai cấp tối đa) hòa làm một: <b>Hắc Long</b>, tỉ lệ 100% (hiếm khi ra Hắc Long Chân Thân). Mất cả hai thú; đã có Hắc Long thì con mới vào túi dạng Ấn.</p>
      ${miss.length ? `<p class="small muted">Còn thiếu: ${miss.map((id) => `<b>${nm(id)}</b> ${pets.includes(id) ? `cấp ${petLevel(id).lv}/${petMax(id)}` : '(chưa có)'}`).join(', ')}.</p>` : ''}
      <button class="btn ${miss.length ? '' : 'primary'} block" data-act="hac_combine" ${miss.length ? 'disabled' : ''}>🐉 Ghép Hắc Long</button></div>`;
  }
  function chaosCard(grp) {
    const rs = CHAOS.filter((r) => chaosGroup(r) === grp);
    const ready = rs.filter((r) => chaosState(r).ok), lack = rs.filter((r) => !chaosState(r).ok);
    return `<div class="card"><h3>${icon('chaos-machine')} Máy Hỗn Nguyên</h3>
      <p class="small muted">${CHAOS_NOTE[grp]}</p>
      ${ready.length ? `<div class="list">${ready.map(chaosRow).join('')}</div>` : '<p class="small muted">Chưa đủ nguyên liệu cho công thức nào.</p>'}
      ${fold(`chaos-${grp}-lack`, `Chưa đủ nguyên liệu (${lack.length})`, lack.map(chaosRow).join(''))}</div>`;
  }

  function chestCard() {
    const full = bagGear().length >= RULES.gearBag;
    // B-15: tỉ lệ số dòng cộng thêm (mỗi dòng `lineVal`)
    const odds = (o) => [3, 2, 1].filter((r) => o[r]).map((r) => `<span class="k-opt">${r} dòng ${o[r]}%</span>`).join(' · ');
    return `<div class="card"><h3>Rương Báu</h3>
      <p class="small muted">Mở ra một món đồ hợp cấp của bạn, luôn có dòng cộng thêm.${full ? ' <span style="color:var(--bad)">Túi trang bị đầy, bán bớt đã.</span>' : ''}</p>
      <div class="list">${P.view.chests.map((c) => `<div class="item">
        <img class="ic lg px" src="${asset('items/chest_' + c.id + '.png')}" alt="">
        <div class="grow"><div class="name">${c.name}</div><div class="small">${odds(c.odds)}</div></div>
        <button class="btn ${P.gold >= c.price && !full ? 'primary' : ''}" data-act="chest_buy" data-tier="${c.id}" ${P.gold >= c.price && !full ? '' : 'disabled'}>${icon('two-coins')}${fmt(c.price)}</button>
      </div>`).join('')}</div></div>`;
  }

  // Món đang ăn / đồ đang uống (Crafting.food_bonus): tên và số trận còn tác dụng
  const buffText = (it) => esc(it.desc.replace(/ trong \d+ trận\.?/, ''));
  function foodNow() {
    if (!P.food) return '';
    const it = ITEMS[P.food.id];
    return `<p class="small" style="color:var(--good)">🍽 Đang no bụng: ${esc(it.name)} (${buffText(it)}), còn ${P.food.left} trận.</p>`;
  }
  function drinkNow() {
    if (!P.drink) return '';
    const it = ITEMS[P.drink.id];
    return `<p class="small" style="color:var(--good)">🍺 Đang ngà ngà: ${esc(it.name)} (${buffText(it)}), còn ${P.drink.left} trận.</p>`;
  }

  // Cấp nghề: thanh tiến độ tới cấp sau
  function craftLevel(kind, label) {
    const xp = (P.crafting && P.crafting[kind]) || 0, L = RULES.craftLevels[kind];
    const lv = L.filter((x) => xp >= x).length, next = L[lv];
    return `<div class="row"><span class="grow small">Nghề ${label} <b style="color:var(--gold)">cấp ${lv}</b></span><span class="small muted">${next != null ? `${xp}/${next}` : 'tối đa'}</span></div>
      ${bar('xp', next != null ? xp - L[lv - 1] : 1, next != null ? next - L[lv - 1] : 1, next != null ? `${xp}/${next} kinh nghiệm` : 'Cấp tối đa')}`;
  }

  function cookCard() {
    const lv = P.view.crafting.cook;
    return `<div class="card"><h3>Nấu ăn</h3>${craftLevel('cook', 'Nấu ăn')}
      <p class="small muted">Ăn món ngon ngoài trận (tab Túi đồ) thì mạnh hơn trong một số trận. Mỗi lúc chỉ no một món; cộng dồn với đồ uống của Bà Lang.</p>${foodNow()}
      <div class="list">${RECIPES.filter((r) => r.npc === 'cook').map((r) => {
        const out = ITEMS[r.out], needs = Object.entries(r.needs), need = r.level || 1;
        const ok = lv >= need && needs.every(([id, n]) => (P.inv[id] || 0) >= n);
        return `<div class="item">${itemIcon(out)}<div class="grow"><div class="name">${esc(out.name)}</div>
          <div class="small">${esc(out.desc)}</div>
          <div class="small muted">${lv < need ? `<span style="color:var(--bad)">Cần nghề cấp ${need}</span> · ` : ''}${needs.map(([id, n]) => `${ITEMS[id].name} ${Math.min(P.inv[id] || 0, n)}/${n}`).join(' · ')} · +${r.xp ?? 1} kinh nghiệm nghề</div></div>
          <button class="btn ${ok ? 'primary' : ''}" data-act="cook" data-id="${r.id}" ${ok ? '' : 'disabled'}>Nấu</button></div>`;
      }).join('')}</div></div>`;
  }

  function smithCard() {
    const lv = P.view.crafting.smith, gold = P.view.crafting.smithGold;
    const epic = RULES.smithEpicPerLevel * lv, full = bagGear().length >= RULES.gearBag;
    // Phase 15b: "giáp" rèn ra một món bất kỳ của bộ giáp (mũ / giáp / quần / găng / giày) đúng lớp
    const slots = [['weapon', 'Vũ khí'], ['armor', 'Bộ giáp (mũ, giáp, quần, găng hoặc giày)'], ['shield', 'Khiên']];
    return `<div class="card"><h3>Rèn đồ</h3>${craftLevel('smith', 'Rèn đồ')}
      <p class="small muted">Rèn một món đồ hợp cấp bạn, luôn có dòng cộng thêm: 3 dòng ${epic}%, 2 dòng ${RULES.smithRare}%. Nghề càng cao càng dễ ra 3 dòng.${full ? ' <span style="color:var(--bad)">Túi trang bị đầy.</span>' : ''}</p>
      <div class="list">${slots.map(([slot, label]) => {
        const cost = Object.entries(RULES.smithCosts[slot]);
        const ok = !full && P.gold >= gold && cost.every(([id, n]) => (P.inv[id] || 0) >= n);
        return `<div class="item"><div class="grow"><div class="name">${label}</div>
          <div class="small muted">${cost.map(([id, n]) => `${ITEMS[id].name} ${Math.min(P.inv[id] || 0, n)}/${n}`).join(' · ')} · ${fmt(gold)} vàng</div></div>
          <button class="btn ${ok ? 'primary' : ''}" data-act="smith" data-slot="${slot}" ${ok ? '' : 'disabled'}>${icon('anvil')} Rèn</button></div>`;
      }).join('')}</div></div>`;
  }

  function eventCard() {
    const e = P.view.event;
    if (!e.active) return `<div class="card"><h3>Lễ hội</h3><p class="small muted">Chưa tới mùa lễ hội. Sắp tới: ${e.next.icon} ${esc(e.next.name)} (còn ${e.next.days} ngày).</p></div>`;
    const have = P.inv[e.token] || 0, tok = ITEMS[e.token];
    return `<div class="card"><div class="row"><h3 class="grow">${e.icon} ${esc(e.name)}</h3><span class="tag gold num">${itemIcon(tok)} ${fmt(have)}</span></div>
      <p class="small muted">${esc(e.desc)} Mang ${esc(tok.name)} tới đây đổi quà.</p>
      <div class="list">${e.shop.map((o) => {
        const ok = have >= o.cost;
        return `<div class="item"><div class="grow"><div class="name">${esc(o.name)}</div><div class="small muted">${esc(o.desc)}</div></div>
          <button class="btn ${ok ? 'primary' : ''}" data-act="event_exchange" data-id="${o.id}" ${ok ? '' : 'disabled'}>${o.cost} ${esc(tok.name)}</button></div>`;
      }).join('')}</div></div>`;
  }

  // Bà Lang: pha đồ uống từ Thảo Dược / Linh Chi (cần cấp nghề Nấu ăn, không cộng kinh nghiệm nghề); uống ở tab Túi đồ, cộng dồn với món ăn
  function craftCard() {
    const lv = P.view.crafting.cook;
    return `<div class="card"><h3>Pha chế · đồ uống</h3>
      <p class="small muted">Uống ngoài trận (tab Túi đồ) thì mạnh hơn trong một số trận. Đồ uống cộng dồn với món ăn của Bác Đầu Bếp; mỗi lúc uống một thứ. Pha cần cấp nghề Nấu ăn nhưng không cộng kinh nghiệm nghề; lên nghề ở Bác Đầu Bếp.</p>${drinkNow()}
      <div class="list">${RECIPES.filter((r) => r.npc === 'herbalist').map((r) => {
        const out = ITEMS[r.out], needs = Object.entries(r.needs), need = r.level || 1;
        const ok = lv >= need && needs.every(([id, n]) => (P.inv[id] || 0) >= n);
        return `<div class="item">${itemIcon(out)}<div class="grow"><div class="name">${esc(out.name)}${r.n > 1 ? ` <span class="small num">×${r.n}</span>` : ''}</div>
          <div class="small">${esc(out.desc)}</div>
          <div class="small muted">${lv < need ? `<span style="color:var(--bad)">Cần nghề cấp ${need}</span> · ` : ''}${needs.map(([id, n]) => `${ITEMS[id].name} ${Math.min(P.inv[id] || 0, n)}/${n}`).join(' · ')}</div></div>
          <button class="btn ${ok ? 'primary' : ''}" data-act="craft" data-id="${r.id}" ${ok ? '' : 'disabled'}>Pha</button></div>`;
      }).join('')}</div></div>`;
  }

  // ---------- Miếu Long Vương (DECISIONS "Long Vương") ----------
  // Bia Long Vương: tải từ server khi mở NPC (lệnh dragon_board), giữ tới khi có người câu được thêm
  let dragonBoard = null, dragonAt = 0, dragonLoading = false;
  let secretBoard = null, secretAt = 0, secretLoading = false;
  async function loadSecretBoard() {
    if (secretLoading) return;
    secretLoading = true; secretAt = Date.now();
    try { const r = await Net.send({ act: 'secret_board' }); if (r.ok) { secretBoard = r.board; refresh(); } } catch (e) { /* thử lại lần mở sau */ }
    secretLoading = false;
  }
  async function loadDragonBoard() {
    if (dragonLoading) return;
    dragonLoading = true; dragonAt = Date.now();
    try { const r = await Net.send({ act: 'dragon_board' }); if (r.ok) { dragonBoard = r.board; refresh(); } } catch (e) { /* thử lại lần mở sau */ }
    dragonLoading = false;
  }
  // ---------- Tứ Cực (DECISIONS "Tứ Cực: canh cực") ----------
  // Trạng thái 4 ghế: tải khi mở Đài Canh / Bia hoặc đứng ở bản đồ cực (mỗi 15 giây), sau trận khiêu chiến.
  let poleState = null, poleAt = 0, poleLoading = false;
  const poleHist = {}, poleHistAt = {};
  const POLE_EL = { lightning: '⚡ Lôi', fire: '🔥 Hỏa', earth: '🪨 Thổ', ice: '❄️ Băng' };
  const poleLoc = () => (document.documentElement.lang === 'en' ? 'en-GB' : 'vi-VN');
  const poleWhen = (t) => `<span data-notr>${esc(new Date(t * 1000).toLocaleString(poleLoc(), { weekday: 'long', hour: '2-digit', minute: '2-digit' }))}</span>`;
  const poleDay = (t) => `<span data-notr>${esc(new Date(t).toLocaleDateString(poleLoc()))}</span>`;
  const poleDirHere = () => P && (WORLD.maps[P.pos.map] || {}).pole;
  async function loadPoles(force) {
    if (poleLoading || (!force && Date.now() - poleAt < 15000 && poleState)) return;
    poleLoading = true; poleAt = Date.now();
    try { const r = await Net.send({ act: 'pole_view' }); if (r.ok) { poleState = r.poles; applyPoleNpcs(); refresh(); } } catch (e) { /* thử lại sau */ }
    poleLoading = false;
  }
  // hình nhân chủ cực đứng ở Đài Canh (vẽ như nhân vật mặc đồ); ghế trống: thần thú (hình npcs/pole_<hướng>)
  function applyPoleNpcs() {
    for (const st of (poleState && poleState.seats) || []) {
      const g = ((WORLD.maps[st.map] || {}).npcs || []).find((q) => q.role === 'pole_guard');
      if (!g) continue;
      if (st.holder && st.holder.look) { g.look = st.holder.look; g.name = `✦ ${st.holder.name}`; }
      else { delete g.look; g.name = st.beast.name; }
      // lời thách của chủ cực: bong bóng chat luôn hiện trên đầu hình nhân (map.js)
      if (st.holder && st.holder.motto) g.motto = st.holder.motto; else delete g.motto;
    }
  }
  async function loadPoleHist(dir) {
    if (Date.now() - (poleHistAt[dir] || 0) < 60000) return;
    poleHistAt[dir] = Date.now();
    try { const r = await Net.send({ act: 'pole_history', dir }); if (r.ok) { poleHist[dir] = r.history; refresh(); } } catch (e) { /* thử lại lần mở sau */ }
  }
  // khóa "cuc_an" trong bảng luật = Cực Ấn của cực đang đứng (mỗi cực một loại)
  const poleRewardTxt = (c) => { const d = poleDirHere(); return [c.gold ? `${fmt(c.gold)} vàng` : '', ...Object.entries(c.items || {}).map(([id, n]) => { const k = id === 'cuc_an' && d ? 'cuc_an_' + d : id; return `${n} ${(ITEMS[k] || {}).name || k}`; })].filter(Boolean).join(', '); };
  const fmtDur = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} giờ ${Math.floor((s % 3600) / 60)} phút` : `${Math.max(1, Math.ceil(s / 60))} phút`);
  function poleCard() {
    const dir = poleDirHere();
    if (!poleState || Date.now() - poleAt > 15000) loadPoles();
    if (!poleState) return '<div class="card"><p class="small muted">Đang xem đài canh…</p></div>';
    const st = poleState.seats.find((x) => x.dir === dir), R = poleState.rules;
    if (!st) return '';
    // Cực Ấn riêng từng cực (DECISIONS "Tứ Cực: Cực Ấn riêng từng cực"): Sứ Giả cực này chỉ nhận Cực Ấn của cực này
    const cid = 'cuc_an_' + st.dir, cname = (ITEMS[cid] || {}).name || 'Cực Ấn', oldCuc = P.inv.cuc_an || 0;
    const h = st.holder, me = st.me, charms = P.inv.phan_than_phu || 0, cuc = P.inv[cid] || 0;
    const head = `<div class="row"><h3 class="grow" style="color:${esc(st.color)}">✦ ${esc(st.name)}</h3><span class="tag">${POLE_EL[st.element] || ''}</span>${st.linh_khi ? `<span class="tag gold">Linh Khí bậc ${st.linh_khi}</span>` : ''}</div>
      ${poleInvHtml(st)}
      ${st.occupied_s ? `<p class="small" style="color:var(--bad)">⚠ Tiên nhân đang chiếm đóng cực (còn ${fmtDur(st.occupied_s)}): không phát lộc, khiêu chiến chỉ cần thắng ${R.occupied_streak} trận liên tiếp.</p>` : ''}`;
    const who = h
      ? `<div class="item">${h.look && window.Doll ? `<img class="sprite pole-face" ${window.Doll.src(h.look)} alt="">` : ''}<div class="grow"><div class="name">${esc(h.name)}${h.bot ? ' <span class="small muted">(máy)</span>' : ''}${h.mine ? ' <span class="tag good">bạn</span>' : ''}</div>
          <div class="small muted">${esc((CLASSES[h.cls] || {}).name || h.cls || '')} · Cấp ${h.level} · CS ${h.rebirths} · giữ ${h.days} ngày · hình nhân thủ thắng ${h.defenses} trận${h.deputy ? ` · phó tướng ${esc(h.deputy)}` : ''}</div>
          ${h.motto ? `<div class="pole-motto">“${esc(h.motto)}”</div>` : ''}
          ${h.shield_s ? `<div class="small" style="color:var(--gold)">🛡 Miễn khiêu chiến còn ${fmtDur(h.shield_s)}</div>` : ''}</div></div>`
      : `<div class="item"><img class="sprite" src="${asset('monsters/' + st.beast.sprite + '.png')}" alt=""><div class="grow"><div class="name">${esc(st.beast.name)}</div><div class="small muted">Ghế còn trống: thần thú giữ cực. Thắng một trận là lên làm chủ cực.</div></div></div>`;
    let acts = '';
    if (h && h.mine) {
      acts = `<div class="btn-row"><button class="btn primary" data-act="pole-reinforce" ${h.reinforced_today ? 'disabled' : ''}>🛡 Gia cố</button><button class="btn" data-act="pole-refresh">🔄 Cập nhật hình nhân</button><button class="btn danger" data-act="pole-leave">Rời cực</button></div>
        <p class="small muted">Gia cố: xóa chuỗi thắng của mọi người, hình nhân theo bạn hiện tại (mỗi ngày ${1} lần${h.reinforced_today ? ', hôm nay đã gia cố' : ''}). Lộc ${R.payout_hour} giờ mỗi ngày qua thư: ${poleRewardTxt(R.daily)} (Linh Khí cộng thêm), cộng Cực Ấn mỗi trận hình nhân thủ thắng. Buff hệ ${POLE_EL[st.element] || ''}: +${Math.round(R.buff.dmg * 100)}% sát thương kỹ năng, +${Math.round(R.buff.res * 100)}% kháng khi đánh quái.</p>
        <form id="pole-motto" class="chat-form"><input type="text" maxlength="${R.motto_max}" placeholder="Lời thách (hiện khi người khác bấm vào hình nhân)" value="${esc(h.motto || '')}"><button class="btn" type="submit">Đặt</button></form>
        <form id="pole-deputy" class="chat-form"><input type="text" maxlength="24" placeholder="Phó tướng (tên nhân vật; để trống để bỏ)" value="${esc(h.deputy || '')}"><button class="btn" type="submit">Phó tướng</button></form>
        <p class="small muted">Phó tướng nhận thư báo trước khi Tiên nhân xâm chiếm và phần thưởng khi giữ được cực.</p>`;
    } else {
      const low = ((P.view || {}).wingTier || 0) < R.min_wing_tier;
      acts = `<p class="small">Chuỗi thắng của bạn: <b class="num">${me.streak}/${st.need}</b> · lượt hôm nay còn <b class="num">${me.tries_left}/${R.tries_per_day}</b> · Phân Thân Phù: <b class="num">${charms}</b></p>
        ${low ? `<p class="small" style="color:var(--bad)">Cần đang mặc cánh cấp ${R.min_wing_tier} trở lên.</p>` : ''}
        ${poleState.held && poleState.held !== st.dir ? `<p class="small muted">Bạn đang giữ ${esc((poleState.seats.find((x) => x.dir === poleState.held) || {}).name || '')}: mỗi tài khoản chỉ giữ một cực.</p>` : ''}
        <p class="small muted">⚔ Khiêu chiến: chạm vào ${h ? 'hình nhân' : esc(st.beast.name)} trên Đài Canh (cần Phân Thân Phù trong túi).</p>
        <div class="btn-row"><button class="btn primary" data-act="pole-charm" ${P.gold >= R.charm_price ? '' : 'disabled'}>📜 Mua Phân Thân Phù · ${icon('two-coins')}${fmt(R.charm_price)}</button></div>`;
    }
    const rules = `<p class="small muted">Vào cực cần đang mặc cánh cấp ${R.min_wing_tier}+ (trong cực không tháo cánh được); khiêu chiến cần 1 Phân Thân Phù trong túi. Ghế trống: thắng thần thú 1 trận. Có chủ: thắng hình nhân chủ cực <b>${R.win_streak} trận liên tiếp</b> (thua là chuỗi về 0, máu hình nhân đầy mỗi trận). Mỗi cực ${R.tries_per_day} lượt mỗi ngày. Trận theo luật đồ sát, xong trận mọi thứ trở lại như trước. Thắng mỗi trận: ${poleRewardTxt(R.win)}; đoạt cực: ${poleRewardTxt(R.seize)}, bùa cháy thành hình nhân canh cực, ${R.shield_min} phút miễn khiêu chiến. Mỗi tài khoản giữ một cực.</p>`;
    const rows = R.shop.filter((x) => !x.pole || x.pole === st.dir);
    const shopRow = (x) => {
      const it = ITEMS[x.id] || {}, have = !x.stack && (P.inv[x.id] || 0) > 0, miss = x.needs.some((n) => !(P.inv[n] > 0)), ok = cuc >= x.cost && !miss;
      const owned = x.stack && P.inv[x.id] ? ` <span class="small muted">(có ${fmt(P.inv[x.id])})</span>` : '';
      const btns = x.stack
        ? `<button class="btn ${ok ? 'primary' : ''}" data-act="pole-shop" data-id="${x.id}" ${ok ? '' : 'disabled'}>${x.cost} ✦</button>${cuc >= x.cost * 10 ? `<button class="btn" data-act="pole-shop" data-id="${x.id}" data-n="10">×10</button>` : ''}`
        : `<button class="btn ${ok ? 'primary' : ''}" data-act="pole-shop" data-id="${x.id}" ${ok ? '' : 'disabled'}>${x.cost} ✦</button>`;
      return `<div class="item">${itemIcon(it)}<div class="grow"><div class="name">${esc(it.name || x.id)}${owned}</div><div class="small muted">${esc(x.needs.length ? 'Cần đủ bốn ấn Thanh Long, Chu Tước, Bạch Hổ, Huyền Vũ (mỗi ấn đổi ở cực của nó). Mở danh hiệu “Tứ Tượng Chí Tôn”.' : x.stack ? (it.desc || '') : it.desc || '')}</div></div>${have ? '<span class="tag good">Đã có</span>' : `<div class="btn-row">${btns}</div>`}</div>`;
    };
    const shop = `<h4>Đổi ${esc(cname)} <span class="small muted">(✦ đang có ${fmt(cuc)}; chỉ dùng ở ${esc(st.name)})</span></h4>
      ${oldCuc ? `<div class="item">${itemIcon(ITEMS.cuc_an || {})}<div class="grow"><div class="name">${esc((ITEMS.cuc_an || {}).name || 'Cực Ấn Cũ')} ×${fmt(oldCuc)}</div><div class="small muted">Cực Ấn chung trước đây: đổi 1:1 sang ${esc(cname)}.</div></div><button class="btn primary" data-act="pole-convert">Đổi hết</button></div>` : ''}
      <div class="list">${rows.map(shopRow).join('')}</div>`;
    return `<div class="card pole-card">${head}${who}${poleBorrowHtml()}${acts}${rules}</div>${poleTbHtml()}<div class="card">${shop}</div>`;
  }
  // Tranh Bá (DECISIONS "Tứ Cực: Tranh Bá") và Bang Tứ Tượng: vô địch, bảng tuần trước, lần tới; bang giữ nhiều cực
  function poleTbHtml() {
    const t = poleState && poleState.tranh, R = poleState.rules;
    const name = (d) => esc((poleState.seats.find((x) => x.dir === d) || {}).name || d);
    const champ = t && t.champion && t.champion.until * 1000 > Date.now() ? `<p>👑 <b>${esc(t.champion.name)}</b> <span>(${name(t.champion.dir)}) là Thiên Hạ Đệ Nhất tới</span> ${poleDay(t.champion.until * 1000)}</p>` : '';
    const table = t ? `<div class="list">${t.table.map((r, i) => `<div class="item"><span>${i === 0 ? '🏆' : i + 1}</span><div class="grow">${esc(r.name)} <span class="small muted">${name(r.dir)}</span></div><span class="num">${r.wins} thắng · ${r.losses} thua${r.draws ? ` · ${r.draws} hòa` : ''}</span></div>`).join('')}</div>` : '';
    const gs = (poleState.guilds || []).map((g) => `<p class="small">${g.on ? '🐉' : '·'} Bang <b>[${esc(g.tag)}]</b> giữ ${g.n} cực${g.on ? `: Tứ Tượng hội tụ, cả bang +${Math.round(R.guild_xp * 100)}% kinh nghiệm` : ''}</p>`).join('');
    return `<div class="card"><h3>🏆 Tứ Cực Tranh Bá</h3><p class="small muted">Hình nhân các chủ cực tự đánh vòng tròn mỗi tuần; thắng nhiều nhất là Thiên Hạ Đệ Nhất.</p>${poleState.tb_next ? `<p class="small muted"><span>Lần tới:</span> ${poleWhen(poleState.tb_next)}</p>` : ''}${champ}${table}${gs}</div>`;
  }
  // Tiên nhân xâm chiếm (DECISIONS "Tứ Cực: Tiên nhân"): đợt, số con còn, giờ còn, người góp sức nhiều nhất
  // chủ cực mượn sức hình nhân cực mình lúc Tiên nhân xâm chiếm (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): Sứ Giả ở
  // cực nào cũng chọn được; hết Tiên nhân / rời bản đồ cực thì server tự trả
  function poleBorrowHtml() {
    const iv = poleState && poleState.inv, mine = poleState && poleState.held && poleState.seats.find((x) => x.dir === poleState.held);
    const on = P.effigy_swap;
    if (!on && !(iv && iv.active && mine && mine.holder)) return '';
    const name = esc((poleState.seats.find((x) => x.dir === (on ? on.dir : poleState.held)) || {}).name || '');
    if (on) return `<div class="pole-borrow on"><p class="small"><b>💪 Đang mượn sức hình nhân ${name}</b> · Cấp ${P.level} · CS ${P.rebirths}. Hết Tiên nhân hoặc rời bản đồ cực thì tự trả; trong lúc mượn không đổi đồ, cộng điểm, chuyển sinh được.</p>
      <div class="btn-row"><button class="btn" data-act="pole-unborrow">↩ Trả sức, về như cũ</button></div></div>`;
    const h = mine.holder;
    return `<div class="pole-borrow"><p class="small">🌫 Tiên nhân đang xâm chiếm. Bạn có thể đánh bằng <b>toàn bộ chỉ số hình nhân ${name}</b> (Cấp ${h.level} · CS ${h.rebirths}) thay cho sức hiện tại (Cấp ${P.level} · CS ${P.rebirths || 0}).</p>
      <div class="btn-row"><button class="btn primary" data-act="pole-borrow">💪 Dùng sức hình nhân</button><button class="btn" data-act="npc-close">Giữ sức hiện tại</button></div></div>`;
  }
  function poleInvHtml(st) {
    const iv = poleState && poleState.inv;
    const d = iv && iv.active && iv.dirs[st.dir];
    if (!d) return iv && iv.next_at ? `<p class="small muted"><span>🌫 Tiên nhân xâm chiếm lần tới:</span> ${poleWhen(iv.next_at)}</p>` : '';
    const left = Math.max(0, iv.ends_at - Math.floor(Date.now() / 1000));
    const top = ((iv.top || {})[st.dir] || []).map((c) => `${esc(c.name || '?')} (${c.pts})`).join(', ');
    const what = d.status === 'won' ? '🎉 Đã đẩy lùi Tiên nhân!' : d.wave > d.waves ? `👑 Tiên Tôn đã giáng xuống, hạ nó để giữ cực` : `⚔ Đợt ${d.wave}/${d.waves}: còn ${d.left} Tiên nhân`;
    return `<div class="pole-inv ${d.status}"><b>🌫 Tiên nhân xâm chiếm</b> · ${what}${d.status === 'run' ? ` · còn ${fmtDur(left)}` : ''}${top ? `<div class="small">Góp sức: ${top}</div>` : ''}</div>`;
  }
  function steleCard() {
    const dir = poleDirHere();
    loadPoleHist(dir);
    if (!poleState) loadPoles();
    const st = poleState && poleState.seats.find((x) => x.dir === dir);
    const rows = poleHist[dir];
    const cur = st && st.holder ? `<div class="item"><span>✦</span><div class="grow"><b>${esc(st.holder.name)}</b><div class="small muted">đang giữ · ${st.holder.days} ngày · thủ thắng ${st.holder.defenses}</div></div></div>` : '';
    const why = { lost: 'bị đoạt', left: 'tự rời', admin: 'quản trị đưa về', fell: 'Tiên nhân phá' };
    return `<div class="card"><h3>📜 Bia Ghi Danh ${st ? esc(st.name) : ''}</h3>${rows === undefined ? '<p class="small muted">Đang đọc bia…</p>'
      : cur || rows.length ? `<div class="list">${cur}${rows.map((r) => `<div class="item"><span>${r.bot ? '🤖' : '🏯'}</span><div class="grow">${esc(r.name)}<div class="small muted">${poleDay(r.since)} → ${poleDay(r.until)} <span>· thủ thắng ${r.defenses} · ${why[r.reason] || r.reason}</span></div></div></div>`).join('')}</div>`
        : '<p class="small muted">Bia còn trống. Chưa ai giữ cực này.</p>'}</div>`;
  }
  function poleResult(b, r) {
    const pc = b.encounter.pole;
    if (!pc._seen) { pc._seen = true; setTimeout(() => loadPoles(true), 0); }
    return `<div class="card result ${r}">
        <h2>✦ ${pc.seized ? 'Đoạt cực!' : r === 'win' ? 'Thắng' : 'Thua'}</h2>
        <p>${esc(pc.msg || '')}</p>${pc.got ? `<p class="num">${esc(pc.got)}</p>` : ''}
        <p class="small muted">Máu, bình, vàng trở lại như trước trận (cộng thưởng).</p>
        <div class="btn-row">${pc.seized ? '' : '<button class="btn primary" data-act="pole-again">⚔ Khiêu chiến tiếp</button>'}<button class="btn" data-act="leave">${icon('walk')} Rời</button></div>
      </div>`;
  }
  setInterval(() => { if (poleDirHere()) loadPoles(); }, 15000);
  // tải lại trang / vừa vào bản đồ cực: lấy ghế ngay để Đài Canh hiện hình nhân chủ cực (không đợi 15 giây, trước đó chỉ có
  // hình thần thú mặc định của bản đồ); đổi bản đồ thì gắn lại hình nhân cho NPC của bản đồ mới
  let poleMapSeen = null, poleTryAt = 0;
  setInterval(() => {
    const here = poleDirHere() ? P.pos.map : null;
    if (!here) { poleMapSeen = null; return; }
    if (!poleState) { if (Date.now() - poleTryAt > 2000) { poleTryAt = Date.now(); loadPoles(true); } return; }
    if (poleMapSeen !== here) { poleMapSeen = here; applyPoleNpcs(); refresh(); }
  }, 300);

  // việc mỗi ngày của Ông Lão Câu Cá (Fishing.elder)
  function elderCard() {
    const e = P.view.elder, S = RULES.school;
    return `<div class="card"><h3>🎣 Việc của Ông Lão hôm nay</h3>
      <p class="small">Câu <b>${e.count}</b> con cá ở hồ này (ủng cũ không tính) rồi quay lại đây: <b>${fmt(e.reward.gold)}</b> vàng, <b>${fmt(e.reward.xp)}</b> kinh nghiệm, <b>+${e.reward.long_khi}</b> Long Khí.</p>
      <p class="small">Đã câu: <b class="num">${e.n}/${e.count}</b></p>
      <button class="btn ${e.n >= e.count && !e.done ? 'primary' : ''} block" data-act="elder_claim" ${e.n >= e.count && !e.done ? '' : 'disabled'}>${e.done ? 'Hôm nay đã nhận, mai quay lại' : 'Nhận công'}</button>
      <p class="small muted">✨ Đàn Cá Vàng: khoảng ${Math.round(S.every / 60)} phút một lần, một ô nước lấp lánh trong ${Math.round(S.stay / 60)} phút. Thả câu trúng ô đó thì ${Math.round(S.gold_chance * 100)}% ra Cá Chép Vàng, mỗi con +${S.long_khi} Long Khí.${school ? ' <b style="color:var(--gold)">Đàn đang ở hồ!</b>' : ''}</p></div>`;
  }

  function dragonCard() {
    const D = RULES.dragon, pet = PETS.find((x) => x.id === D.pet), bait = P.inv[D.bait] || 0;
    if (Date.now() - dragonAt > 60000) loadDragonBoard();
    const odds = (k) => `1/${fmt(Math.round(1 / (D.chance * k)))}`;
    const board = dragonBoard || [];
    return `<div class="card"><div class="row">${petPic(pet)}<div class="grow"><h3>🐉 ${esc(pet.name)}</h3><div class="small muted">${esc(pet.desc.replace(/\.$/, ''))} (cấp 1; mỗi cấp thêm ${pctTxt(pet.per_level || RULES.petPerLevel)}, cấp ${petMax(pet.id)} ×${(1 + (petMax(pet.id) - 1) * (pet.per_level || RULES.petPerLevel)).toFixed(2)}).</div></div></div>
      <p class="small">Mỗi giờ ${esc(pet.name)} nổi lên một lần, lúc ngẫu nhiên, ở một ô nước bất kỳ trong hồ (bọt vàng sủi), ở lại ${Math.round(D.stay / 60)} phút. Chỉ thả câu trúng đúng ô đó mới có cơ hội: <b>${odds(1)}</b> mỗi lần thả, nhân thêm theo Long Khí, có ${esc(ITEMS[D.bait].name)} thì gấp ${D.bait_mult} (chỉ tốn mồi khi thả trúng ô Ngài). Có người câu được hoặc hết giờ thì Ngài lặn.</p>
      <p class="small">Long Khí: mỗi con cá câu ở hồ +1, tối đa ${D.long_khi_max} (cơ hội ×${1 + D.long_khi_max / D.long_khi_div}); câu được Ngài thì về 0. Bạn đang có <b>${P.long_khi || 0}</b>, cơ hội hiện tại <b>${odds((1 + (P.long_khi || 0) / D.long_khi_div) * (bait ? D.bait_mult : 1))}</b>.${lake ? ' <b style="color:var(--gold)">Ngài đang nổi!</b>' : ''}</p>
      <p class="small">Bạn đang có <b>${fmt(bait)}</b> ${esc(ITEMS[D.bait].name)}.${(P.pets || []).includes(D.pet) ? ' Bạn đã là chủ của Ngài.' : ''}</p>
      </div>
      <div class="card"><h3>Bia Long Vương</h3>${dragonBoard === null ? '<p class="small muted">Đang đọc bia…</p>'
        : board.length ? `<div class="list">${board.map((b) => `<div class="item"><b class="num" style="color:var(--gold)">#${b.n}</b><div class="grow">${esc(b.name)}</div><span class="small muted">${esc(b.at)}</span></div>`).join('')}</div>`
        : '<p class="small muted">Bia còn trống. Chưa ai câu được Long Vương.</p>'}</div>`;
  }

  // Tiến độ nhiệm vụ đang làm (server vẫn là nơi kiểm tra cuối cùng).
  function questProgress(q) {
    const have = q.type === 'kill' ? (P.quests.active[q.id] || 0)
      : q.type === 'collect' ? (P.inv[q.target] || 0)
      : P.bosses.includes(q.target) ? 1 : 0;
    return [Math.min(have, q.count), q.count];
  }

  function questRow(q, action) {
    const reward = [`${fmt(q.reward.gold)} vàng`, `${fmt(q.reward.xp)} kinh nghiệm`]
      .concat(Object.entries(q.reward.items).map(([id, n]) => `${ITEMS[id].name} ×${n}`)).join(' · ');
    let right = '', progress = '';
    if (action !== 'accept') {
      const [have, need] = questProgress(q);
      progress = `<div class="small ${have >= need ? '' : 'muted'}" style="${have >= need ? 'color:var(--good)' : ''}">${have >= need ? 'Đã xong, về báo Trưởng Làng' : `Tiến độ ${have}/${need}`}</div>`;
      if (action === 'turnin') right = `<button class="btn ${have >= need ? 'primary' : ''}" data-act="quest_turnin" data-id="${q.id}" ${have >= need ? '' : 'disabled'}>Trả</button>`;
    } else {
      right = `<button class="btn primary" data-act="quest_accept" data-id="${q.id}">Nhận</button>`;
    }
    return `<div class="item quest"><div class="grow">
      <div class="name">${q.name} <span class="small muted">· ${q.map ? esc(mapName(q.map)) : ZONES[q.zone].name}</span></div>
      <div class="small muted">${q.desc}</div>
      ${progress}
      <div class="small" style="color:var(--gold)">Thưởng: ${reward}</div>
    </div><div class="btn-col">${action !== 'accept' ? goBtn(q.map) : ''}${right}</div></div>`;
  }

  // nút "📍 Đi tới" bản đồ làm việc (DECISIONS "Bảng Tin theo cấp người chơi"): chỉ khi chưa ở đó và tới được bằng bảng chọn
  function goBtn(id) {
    const m = id && LIB.maps.find((x) => x.id === id);
    if (!m || !P || P.pos.map === id || !travelOpen(m)) return '';
    return `<button class="btn small-btn" data-act="goto-map" data-map="${esc(id)}" title="Dịch chuyển tới ${esc(WORLD.maps[id].name)}">📍 Đi tới</button>`;
  }
  // việc xong chờ nhận thưởng (Bảng Tin, Trưởng Làng): chấm báo ở tab Menu và ô Nhiệm vụ
  function questReady() {
    if (!P || !P.quests) return 0;
    const daily = ((P.daily && P.daily.tasks) || []).filter((t) => t.progress >= t.count && !t.claimed).length;
    const quests = activeQuests().filter((q) => { const [h, n] = questProgress(q); return h >= n; }).length;
    return daily + quests;
  }
  // Trưởng Làng hết việc: việc kế tiếp mở ở cấp nào (vùng chưa mở), hoặc đã xong hết
  function nextQuestNote() {
    const left = QUESTS.filter((q) => !(q.id in P.quests.active) && !P.quests.done.includes(q.id));
    if (!left.length) return 'Đã xong mọi việc của Trưởng Làng. Mỗi ngày xem việc mới ở Bảng Tin.';
    const zl = RULES.zoneLevels || [];
    const locked = left.filter((q) => !P.view.unlocked[q.zone]).map((q) => q.zone).sort((a, b) => (zl[a] || 0) - (zl[b] || 0))[0];
    if (locked != null && left.every((q) => !P.view.unlocked[q.zone] || !q.requires.every((r) => P.quests.done.includes(r)))) return `Việc tiếp theo mở ở cấp ${zl[locked] || '?'} (${ZONES[locked].name}).`;
    return 'Làm xong việc đang nhận để mở việc tiếp theo.';
  }
  const activeQuests = () => QUESTS.filter((q) => q.id in P.quests.active);
  const availableQuests = () => QUESTS.filter((q) => !(q.id in P.quests.active) && !P.quests.done.includes(q.id)
    && P.view.unlocked[q.zone] && q.requires.every((r) => P.quests.done.includes(r)));

  // ---------- Việc hằng ngày ----------
  // Nhiệm vụ bang trong tuần (HacLong.GuildQuests)
  function viewGuildQuest(q) {
    if (!q) return '';
    const d = Math.floor(q.left / 86400), h = Math.floor((q.left % 86400) / 3600);
    const left = d > 0 ? `${d} ngày ${h} giờ` : `${h} giờ ${Math.floor((q.left % 3600) / 60)} phút`;
    return `<div class="card"><div class="row"><h3 class="grow">📜 Nhiệm vụ bang tuần này</h3>${q.done ? '<span class="tag good">Đã xong</span>' : `<span class="small muted">còn ${left}</span>`}</div>
      <p><b>${esc(q.name)}</b>: cả bang cùng làm ${fmt(q.goal)} ${esc(q.unit)}.</p>
      ${bar('xp', Math.min(q.progress, q.goal), q.goal, `${fmt(Math.min(q.progress, q.goal))} / ${fmt(q.goal)}`)}
      <p class="small muted">Thưởng khi xong: quỹ bang +${fmt(q.reward.fund)}; mỗi thành viên ${fmt(q.reward.gold)} vàng, ${fmt(q.reward.xp)} kinh nghiệm qua hộp thư. Việc mới mỗi thứ Hai.</p>
    </div>`;
  }

  function dailyLeft() {
    const s = P.view.dailyLeft, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h} giờ ${m} phút` : `${m} phút`;
  }

  function dailyList(claim) {
    const tasks = (P.daily && P.daily.tasks) || [];
    return `<div class="list">${tasks.map((t, i) => {
      const done = t.progress >= t.count;
      const right = t.claimed ? '<span class="tag good">Đã nhận</span>'
        : claim ? `<button class="btn ${done ? 'primary' : ''}" data-act="daily_claim" data-i="${i}" ${done ? '' : 'disabled'}>Nhận</button>` : '';
      return `<div class="item quest"><div class="grow">
        <div class="name">${esc(t.name)} <span class="small muted">· ${t.map ? esc(mapName(t.map)) : t.zone != null ? ZONES[t.zone].name : t.kind === 'gather' ? 'Bất kỳ đâu' : 'Bất kỳ hồ nào'}</span></div>
        <div class="small ${done ? '' : 'muted'}" style="${done && !t.claimed ? 'color:var(--good)' : ''}">${t.claimed ? 'Xong' : done ? 'Đã xong, đến Bảng Tin nhận thưởng' : `Tiến độ ${t.progress}/${t.count}`}</div>
        <div class="small" style="color:var(--gold)">Thưởng: ${fmt(t.reward.gold)} vàng · ${fmt(t.reward.xp)} kinh nghiệm</div>
      </div><div class="btn-col">${t.claimed || done ? '' : goBtn(t.map)}${right}</div></div>`;
    }).join('')}</div>${dailyBonusNote()}`;
  }
  // làm đủ việc trong ngày: thưởng thêm (RULES.daily.bonus, DECISIONS "Bảng Tin theo cấp người chơi")
  function dailyBonusNote() {
    const b = (RULES.daily || {}).bonus;
    if (!b || !P.daily || !(P.daily.tasks || []).length) return '';
    const got = P.daily.bonus, cuc = P.level >= b.cuc_an_level || (P.rebirths || 0) > 0;
    const items = [b.jewels.map((j) => ITEMS[j] ? ITEMS[j].name : j).join(' / ')].concat(Object.entries(b.items).map(([id, n]) => `${n} ${ITEMS[id] ? ITEMS[id].name : id}`)).concat(cuc ? [`${b.cuc_an} ${ITEMS.cuc_an ? ITEMS.cuc_an.name : 'Cực Ấn'}`] : []);
    return `<p class="small ${got ? 'muted' : ''}" style="${got ? '' : 'color:var(--gold)'}"><span>🎁 Làm đủ việc trong ngày, thưởng thêm:</span> <span>${esc(items.join(', '))}</span> ${got ? '<span>(đã nhận hôm nay)</span>' : ''}</p>`;
  }

  // Khung NPC nhiều phần (Thợ Rèn, Lão Hỗn Nguyên): thanh tab dính trên đầu khi cuộn, nhớ tab đã mở theo NPC (trình duyệt).
  // `tabs`: [khóa, nhãn, số việc làm được ngay (chấm báo)].
  const npcTabKey = (id) => `hl-npc-tab-${id}`;
  function npcTabs(id, tabs, def) {
    const cur = pref(npcTabKey(id), def), active = tabs.some(([k]) => k === cur) ? cur : def;
    return {
      active,
      bar: `<div class="seg npc-tabs" role="tablist">${tabs.map(([k, label, n]) => `<button class="btn ${k === active ? 'primary' : ''}" role="tab" aria-selected="${k === active}" data-act="npc-tab" data-npc="${id}" data-t="${k}">${label}${n ? ` <span class="points-dot">${n}</span>` : ''}</button>`).join('')}</div>`,
    };
  }

  // ---------- Võ Đường (DECISIONS "Võ Đường: phòng riêng, luật đồ sát") ----------
  // Võ Sư ở Làng đưa vào phòng riêng; Võ Sư trong phòng (`training_hall`) cài từng hình nhân (mốc CS, mức, đánh lại) và
  // bao cát (thủ theo mốc); chạm hình nhân / bao cát trên bản đồ là đánh luôn (bật ⚡: từ tầm cánh, đánh ngay trên bản đồ;
  // không: lại sát bên, màn trận). Cài đặt lưu ở máy này.
  const TRAIN_MODES = [['typical', 'Điển hình'], ['strong', 'Chăm'], ['max', 'Tối đa']];
  const TRAIN_CLS = [['dk', 'Kiếm Sĩ'], ['dw', 'Phù Thủy'], ['elf', 'Tiên Nữ'], ['mg', 'Đấu Sĩ']];
  const TR = () => RULES.training || {};
  const trainMaxK = () => TR().maxK != null ? TR().maxK : 10;
  let trainSet = null;
  function trainCfgs() {
    if (!trainSet) {
      try { trainSet = JSON.parse(localStorage.getItem('hl-train') || 'null'); } catch (e) { trainSet = null; }
      if (!trainSet || typeof trainSet !== 'object') trainSet = {};
      const k0 = Math.min((P && P.rebirths) || 0, trainMaxK());
      for (const [c] of TRAIN_CLS.concat([['bag']])) trainSet[c] = { k: k0, mode: 'typical', back: true, ...(trainSet[c] || {}) };
      trainSet.other = trainSet.other || 'self';
    }
    for (const [c] of TRAIN_CLS.concat([['bag']])) trainSet[c].k = Math.max(0, Math.min(trainMaxK(), +trainSet[c].k || 0));
    return trainSet;
  }
  const trainSave = () => { try { localStorage.setItem('hl-train', JSON.stringify(trainSet)); } catch (e) { /* không lưu được thì thôi */ } };
  const trainFoeCfg = (foe) => trainCfgs()[foe] || trainCfgs().dk;
  const trainRules = '<p class="small muted">Luật đồ sát: luân phiên ra đòn, đòn mở màn giảm, hệ số lớp theo chuyển sinh như đánh người thật; hình nhân dùng kỹ năng, buff, thú, bình như người. Vào trận đầy máu; xong trận <b>mọi thứ trở lại như trước</b> (không mất vàng, bình, không chết, cũng không được gì).</p>';
  function trainCard(n) {
    const lv = TR().minLevel || 20, low = P.level < lv;
    const warn = low ? `<p class="small" style="color:var(--bad)">Võ Đường mở từ cấp ${lv}.</p>` : '';
    if (n.role === 'training') {
      return `<div class="card" id="train-card"><div class="row">${icon('crossed-swords', 'lg')}<div class="grow"><h3>🥋 Võ Đường</h3>
          <p class="small muted">Phòng tập riêng của bạn: 4 hình nhân Kiếm Sĩ, Phù Thủy, Tiên Nữ, Đấu Sĩ và bao cát đứng sẵn, chạm vào là đánh. Cài mốc chuyển sinh (tới CS ${trainMaxK()}), mức đầu tư ở Võ Sư trong phòng; có cả bản sao chính mình.</p></div></div>
        ${trainRules}${warn}
        <button class="btn primary block" data-act="train-enter" ${low ? 'disabled' : ''}>🥋 Vào Võ Đường</button></div>`;
    }
    // Võ Sư trong phòng: cài từng hình nhân
    const c = trainCfgs(), top = trainMaxK();
    const kSel = (cls) => `<select data-train-cls="${cls}" data-train-key="k" aria-label="Mốc chuyển sinh">${[...Array(top + 1)].map((_, i) => `<option value="${i}" ${c[cls].k === i ? 'selected' : ''}>CS ${i}</option>`).join('')}</select>`;
    const mSel = (cls) => `<select data-train-cls="${cls}" data-train-key="mode" aria-label="Mức đầu tư">${TRAIN_MODES.map(([v, l]) => `<option value="${v}" ${c[cls].mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const rows = TRAIN_CLS.map(([cls, name]) => `<div class="train-row" data-train-row="${cls}"><b class="tr-name">${name}</b><label class="small tr-back"><input type="checkbox" data-train-cls="${cls}" data-train-key="back" ${c[cls].back ? 'checked' : ''}> đánh lại</label>${kSel(cls)}${mSel(cls)}</div>`).join('');
    const extra = [['self', 'Bản sao mình']].concat(isAdminRole() ? [['custom', 'Nhân vật đã chọn']] : []);
    const q = quickOn();
    return `<div class="card" id="train-card"><div class="row">${icon('crossed-swords', 'lg')}<div class="grow"><h3>🥋 Cài đặt hình nhân</h3>
        <p class="small muted">Chạm hình nhân / bao cát trên bản đồ là đánh luôn: ${q ? '<b>⚡ Đánh nhanh đang bật</b>: đánh từ tầm cánh, ngay trên bản đồ' : '⚡ Đánh nhanh đang tắt: lại sát bên rồi vào màn trận (bật ⚡ để đánh từ tầm cánh, xem hiệu ứng trên bản đồ)'}. Ra Làng bằng cổng phía nam.</p></div></div>
      <div class="train-rows">${rows}
        <div class="train-row" data-train-row="bag"><b class="tr-name">Bao cát</b><span class="small muted tr-back">không đánh lại</span>${kSel('bag')}<span class="small muted tr-note">thủ theo mốc</span></div></div>
      <p class="small muted">Điển hình: đồ của người chơi thật vừa đạt mốc đó. Chăm: ép +7, 2 dòng Excellent, cánh 2. Tối đa: mọi món +11 đủ dòng Excellent và dòng cộng thêm (vũ khí, giáp, nhẫn, dây chuyền), cánh 3, thú Hắc Long Chân Thân, tháp 100.${top > 10 ? ' Quá CS 10: đồ như mốc 10, điểm cộng theo số lần chuyển sinh.' : ''}</p>
      <h4 class="small muted">Đối thủ khác</h4>
      <div class="btn-row">${extra.map(([v, l]) => `<button class="btn" data-act="train-start" data-foe="${v}" ${low ? 'disabled' : ''}>🥋 ${l}</button>`).join('')}</div>
      ${extra.some(([v]) => v === 'custom') ? '<p class="small muted">Quản trị: nhân vật chọn ở Quản trị → tra cứu → 🥋 Làm đối thủ Võ Đường (đánh với cài đặt "đánh lại" của Kiếm Sĩ).</p>' : ''}
      ${trainRules}${warn}</div>`;
  }
  // chạm hình nhân / bao cát: bật ⚡ thì vào tầm cánh là đánh (đánh trên bản đồ), không thì lại sát bên (màn trận)
  async function trainHit(n) {
    if (!P || P.battle || P.pos.map !== TR().room) return;
    const lv = TR().minLevel || 20;
    if (P.level < lv) { toast(`Võ Đường mở từ cấp ${lv}.`, true); return; }
    const reach = quickOn() || handOn() ? myReach() : 1;
    const far = () => !P || Math.max(Math.abs(n.at[0] - P.pos.x), Math.abs(n.at[1] - P.pos.y)) > reach;
    if (far()) {
      walkTo(n.at[0], n.at[1] + 1);
      for (let i = 0; i < 150 && far() && walk && P && !P.battle; i++) await sleep(100);
      walk = null;
      for (let i = 0; i < 40 && busy; i++) await sleep(50);
      if (!P || P.battle) return;
      if (far()) { toast(`Chưa tới được gần ${n.name}.`, true); return; }
    }
    for (let i = 0; i < 40 && busy; i++) await sleep(50);
    const c = trainFoeCfg(n.cls);
    sendCommand({ act: 'train_start', foe: n.cls, k: c.k, mode: c.mode, back: c.back });
  }
  // Tứ Cực (DECISIONS "Tứ Cực: Sứ Giả"): chạm / đụng hình nhân đài canh là khiêu chiến ngay như Võ Đường; chưa có Phân Thân Phù
  // thì chỉ đường tới Sứ Giả (mọi thông tin / thao tác của cực ở Sứ Giả)
  async function poleHit(n) {
    if (!P || P.battle) return;
    if (!((P.inv || {}).phan_than_phu > 0)) {
      const k = ((WORLD.maps[P.pos.map] || {}).npcs || []).find((q) => q.role === 'pole_keeper');
      toast(`Cần Phân Thân Phù để khiêu chiến: gặp ${k ? k.name : 'Sứ Giả'} cạnh đài canh để mua.`, true);
      return;
    }
    const reach = Math.max(myReach(), 1);
    const far = () => !P || Math.max(Math.abs(n.at[0] - P.pos.x), Math.abs(n.at[1] - P.pos.y)) > reach;
    if (far()) {
      walkTo(n.at[0], n.at[1] + 1);
      for (let i = 0; i < 150 && far() && walk && P && !P.battle; i++) await sleep(100);
      walk = null;
      for (let i = 0; i < 40 && busy; i++) await sleep(50);
      if (!P || P.battle) return;
      if (far()) { toast(`Chưa tới được gần ${n.name}.`, true); return; }
    }
    for (let i = 0; i < 40 && busy; i++) await sleep(50);
    sendCommand({ act: 'pole_challenge' }).then(() => loadPoles(true));
  }
  const poleNpcAt = (x, y) => P && ((WORLD.maps[P.pos.map] || {}).npcs || []).find((q) => q.role === 'pole_guard' && q.at[0] === x && q.at[1] === y);
  const trainNpcAt = (x, y) => P && P.pos.map === TR().room && ((WORLD.maps[P.pos.map] || {}).npcs || []).find((q) => q.role === 'training_dummy' && q.at[0] === x && q.at[1] === y);
  function trainResult(b, r) {
    const rp = (b.encounter && b.encounter.report) || {};
    const pc = (x) => `${Math.round((x || 0) * 100)}%`;
    const title = r === 'win' ? 'Thắng' : r === 'lose' ? 'Thua' : 'Dừng';
    return `<div class="card result ${r}">
        <h2>🥋 ${title}</h2>
        <div class="kv"><span>Số lượt</span><span class="num">${rp.turns || 0}</span></div>
        <div class="kv"><span>Sát thương gây</span><span class="num">${fmt(rp.dealt || 0)} · ${fmt(rp.per_turn || 0)} / lượt</span></div>
        <div class="kv"><span>Đòn lớn nhất</span><span class="num">${fmt(rp.best || 0)}</span></div>
        <div class="kv"><span>Tỉ lệ trúng · chí mạng</span><span class="num">${pc(rp.hit_rate)} · ${rp.crits || 0} lần</span></div>
        <div class="kv"><span>Sát thương nhận</span><span class="num">${fmt(rp.taken || 0)}</span></div>
        <div class="kv"><span>Đối thủ đánh trượt</span><span class="num">${rp.foe_miss || 0} / ${rp.foe_swings || 0}</span></div>
        <div class="kv"><span>Bình đã uống</span><span class="num">${rp.potions || 0}</span></div>
        <p class="small muted">Mọi thứ đã trở lại như trước trận.</p>
        <div class="btn-row">
          <button class="btn primary" data-act="train-again">🥋 Đấu lại</button>
          <button class="btn" data-act="train-other">Đổi đối thủ</button>
          <button class="btn" data-act="leave">${icon('walk')} Rời</button>
        </div>
      </div>`;
  }

  // Tết (mục "village"): NPC ở Làng chào Tết nửa số lần
  function npcLine(n) {
    const t = window.TetFx && window.TetFx.feature('village') && P && P.pos.map === 'village' && window.TetFx.info;
    const g = t && t.npc_greetings;
    if (g && g.length && Math.random() < 0.5) return '🧧 ' + g[Math.floor(Math.random() * g.length)];
    return n.lines[Math.floor(Math.random() * n.lines.length)] || '';
  }

  function viewNpc() {
    const n = npcData(), d = P.view.derived;
    const sections = [];
    if (n.role === 'quests') {
      const act = activeQuests(), avail = availableQuests();
      sections.push(goalCard());
      sections.push(`<div class="card"><h3>Nhiệm vụ đang làm</h3>${act.length ? `<div class="list">${act.map((q) => questRow(q, 'turnin')).join('')}</div>` : '<p class="small muted">Chưa nhận nhiệm vụ nào.</p>'}</div>`);
      if (P.level >= RULES.maxLevel || P.rebirths) {
        // chuyển sinh vô hạn (DECISIONS "Chuyển sinh vô hạn"): quá mốc tối đa vẫn được, ít điểm hơn
        const pts = P.view.rebirthPoints, max = false;
        sections.push(`<div class="card"><div class="row">${icon('star-cycle', 'lg')}<div class="grow"><h3>Chuyển sinh</h3>
          <p class="small muted">Đạt cấp ${RULES.maxLevel} thì có thể trở về cấp 1 để luyện lại từ đầu, giữ nguyên vàng, đồ đạc, vùng đã mở, nhiệm vụ và thành tựu. Mỗi lần chuyển sinh cho thêm ${RULES.rebirthPoints} điểm tiềm năng và +${Math.round((RULES.rebirthHpPct || 0) * 100)}% máu tối đa vĩnh viễn; kinh nghiệm lên cấp cần thêm ${Math.round(RULES.rebirthXpPct * 100)}% cho mỗi lần đã chuyển sinh. Từ lần thứ hai, phải hạ chúa tể vùng chuyển sinh trước đó. Sau ${RULES.maxRebirths} lần vẫn chuyển sinh tiếp được: mỗi lần hạ lại chúa tể vùng ${RULES.maxRebirths}, thêm ${RULES.endlessPoints} điểm, kinh nghiệm như lần ${RULES.maxRebirths}.</p>
          ${P.rebirths ? `<p class="small">Đã chuyển sinh ${P.rebirths} lần.</p>` : ''}</div></div>
          ${max ? '' : P.view.rebirthNeed ? `<p class="small" style="color:var(--bad)">Cần hạ ${esc(P.view.rebirthNeed.name)} ở vùng chuyển sinh ${P.view.rebirthNeed.realm}${P.view.rebirthNeed.times > 1 ? ` (đã hạ ${P.view.rebirthNeed.have}/${P.view.rebirthNeed.times} lần)` : ''} trước khi chuyển sinh lần ${(P.rebirths || 0) + 1}.</p>` : ''}
          ${max ? '' : P.level < RULES.maxLevel ? `<p class="small muted">Cần cấp ${RULES.maxLevel} để chuyển sinh lần tiếp theo.</p>` : P.view.rebirthNeed ? ''
            : confirmRebirth ? `<p class="small" style="color:var(--bad)">Về cấp 1 với ${pts} điểm tiềm năng? Không thể hoàn tác.</p>
              <div class="btn-row"><button class="btn" data-act="rebirth-cancel">Thôi</button><button class="btn primary" data-act="rebirth">Chuyển sinh</button></div>`
            : `<button class="btn primary block" data-act="rebirth-ask">${icon('star-cycle')} Chuyển sinh</button>`}
        </div>`);
      }
      sections.push(`<div class="card"><h3>Việc cần người giúp</h3>${avail.length ? `<div class="list">${avail.map((q) => questRow(q, 'accept')).join('')}</div>` : `<p class="small muted">${esc(nextQuestNote())}</p>`}</div>`);
    }
    if (n.role === 'shop' || n.role === 'herbalist') {
      if (n.role === 'herbalist') sections.push(craftCard());
      // Thợ Rèn: mỗi lần một phần (tab), không phải cuộn qua phần ép đồ mới tới Mua / Bán
      const t = n.role === 'shop' ? npcTabs(n.id, [['buy', 'Mua'], ['sell', 'Bán'], ['forge', 'Ép đồ', forgeReady(false)], ['smith', 'Rèn'], ['chest', 'Rương']], 'buy') : null;
      if (t) sections.push(t.bar);
      if (t && t.active === 'forge') sections.push(forgeCard());
      if (t && t.active === 'smith') sections.push(smithCard());
      if (t && t.active === 'chest') sections.push(chestCard());
      // đồ theo lớp (Phase 15b): chỉ hiện đồ của lớp mình
      if (!t || t.active === 'buy') sections.push(`<div class="card"><h3>Mua</h3>${n.role === 'shop' ? `<p class="small muted">Chỉ hiện đồ lớp ${esc(CLASSES[P.cls] ? CLASSES[P.cls].name : P.cls)} mua được. Đồ lớp khác: rơi từ quái, chợ giao dịch.</p>` : ''}<div class="list">${n.stock.filter((id) => ITEMS[id] && classOk(ITEMS[id])).map(shopRow).join('')}</div></div>`);
      if (!t || t.active === 'sell') sections.push(sellCard());
    }
    if (n.role === 'training' || n.role === 'training_hall') sections.push(trainCard(n));
    if (n.role === 'pole_keeper') sections.push(poleCard());
    if (n.role === 'pole_stele') sections.push(steleCard());
    if (n.role === 'inn') {
      const full = P.hp >= d.maxHp && (P.mp || 0) >= d.maxMp, cost = P.view.restCost;
      sections.push(`<div class="card"><button class="btn ${full ? '' : 'primary'} block" data-act="rest" ${full ? 'disabled' : ''}>${full ? 'Máu và MP đang đầy' : cost ? `Nghỉ một đêm · ${fmt(cost)} vàng` : 'Nghỉ một đêm · miễn phí'}</button></div>`);
    }
    if (n.role === 'tower') {
      const best = P.tower_best || 0;
      const starts = []; for (let f = 1; f <= best + 1; f += 10) starts.push(f);
      const pots = ['potion_s', 'potion_m', 'potion_l'].reduce((s, id) => s + (P.inv[id] || 0), 0);
      sections.push(`<div class="card">
        <div class="row"><h3 class="grow">Tháp Vô Tận</h3><span class="tag gold num">Kỷ lục: tầng ${best}</span></div>
        <p class="small muted">Mỗi tầng hạ hết quái thì cầu thang lên mở và bạn nhận thưởng. Tầng N có quái cấp N, cứ 5 tầng có trùm tầng. Trong tháp máu không tự hồi; gục ngã là hết lượt. Muốn về thì đi cầu thang xuống ở đầu tầng.</p>
        ${pots ? '' : '<p class="small" style="color:var(--bad)">Bạn không có bình máu nào.</p>'}
        <div class="btn-row">${starts.map((f) => `<button class="btn ${f === starts[starts.length - 1] ? 'primary' : ''}" data-act="tower_enter" data-floor="${f}" ${P.hp <= 0 ? 'disabled' : ''}>Vào tầng ${f}</button>`).join('')}</div>
        ${starts.length === 1 ? '<p class="small muted">Vượt tầng 10 thì lần sau vào thẳng được tầng 11.</p>' : ''}
      </div>`);
      sections.push(dsCard());
      sections.push(bcCard());
      sections.push(ccCard());
      sections.push(kalCard());
      sections.push(csCard());
    }
    if (n.role === 'daily') {
      sections.push(wbNextCard());
      sections.push(`<div class="card"><div class="row"><h3 class="grow">Việc hôm nay</h3><span class="small muted">Việc mới sau ${dailyLeft()}</span></div>${dailyList(true)}</div>`);
    }
    if (n.role === 'cook') sections.push(cookCard());
    if (n.role === 'event') sections.push(eventCard());
    if (n.role === 'pets') {
      const owned = P.pets || [];
      const cur = P.pet && petView(P.pet);
      if (cur) {
        const poor = cur.feed != null && P.gold < cur.feed;
        sections.push(`<div class="card"><h3>Cho thú ăn</h3><p class="small muted">Mỗi lần cho ăn thú đang dắt được tính ${RULES.petFeedXp} trận thắng; giá tăng theo cấp thú.</p>
          <div class="item">${petPic(petInfo(P.pet))}<div class="grow"><div class="name">${esc(cur.name)} <span class="small num" style="color:var(--gold)">· Cấp ${cur.level}</span></div></div>
          ${cur.feed == null ? '<span class="tag good">Cấp tối đa</span>' : `<button class="btn ${poor ? '' : 'primary'}" data-act="pet_feed" ${poor ? 'disabled' : ''}>🍖 ${icon('two-coins')}${fmt(cur.feed)}</button>`}</div></div>`);
      }
      sections.push(`<div class="card"><h3>Thú cưng</h3><p class="small muted">Dắt theo một con để nó đi sau bạn trên bản đồ và cộng chỉ số (thú không đánh trong trận): ⚔️ Chiến tăng tấn công, chí mạng; 🛡️ Hộ vệ tăng máu, phòng thủ, giảm sát thương nhận; 🍀 Tài lộc tăng kinh nghiệm, vàng. Chỉ số tăng theo cấp thú. Đổi con dắt theo ở tab Nhân vật.</p>
        <div class="list">${PETS.map((pt) => {
          const has = owned.includes(pt.id), poor = P.gold < pt.price;
          return `<div class="item ${pt.rare ? 'rare-pet' : ''}">${petPic(pt)}<div class="grow"><div class="name">${pt.rare ? '🐉 ' : ''}${esc(pt.name)} ${petGroup(pt.group)}</div><div class="small muted">${esc(pt.desc.replace(/\.$/, ''))} (cấp 1).</div></div>
            ${has ? (P.pet === pt.id ? '<span class="tag good">Đang dắt</span>' : `<button class="btn" data-act="pet_choose" data-id="${pt.id}">Dắt theo</button>`)
              : pt.rare ? '<span class="tag" title="Không bán">🎣 Câu ở Biển Long Vương</span>'
              : `<button class="btn ${poor ? '' : 'primary'}" data-act="pet_buy" data-id="${pt.id}" ${poor ? 'disabled' : ''}>${icon('two-coins')}${fmt(pt.price)}</button>`}</div>`;
        }).join('')}</div></div>`);
      const ready = P.view.tameable || [], near = P.view.taming || [];
      sections.push(`<div class="card"><h3>Thuần phục</h3><p class="small muted">Hạ đủ ${RULES.tameKills} con một loài quái thường (trừ trùm, chúa tể) thì mang về thuần được. Quái vùng tự do cho thú thuần mạnh hơn.</p>
        <div class="list">${ready.map((m) => {
          const poor = P.gold < m.price;
          return `<div class="item">${sprite(m.id, '', m.name)}<div class="grow"><div class="name">${esc(m.name)}</div><div class="small muted">${petGroup('war')} ${esc(m.desc)} Đã hạ ${fmt(m.kills)} con.</div></div>
            <button class="btn ${poor ? '' : 'primary'}" data-act="pet_tame" data-id="${m.id}" ${poor ? 'disabled' : ''}>${icon('two-coins')}${fmt(m.price)}</button></div>`;
        }).join('')}${near.map((m) => `<div class="item"><img class="sprite" src="${asset('monsters/' + m.id + '.png')}" alt="" style="opacity:.5"><div class="grow"><div class="name">${esc(m.name)}</div><div class="small muted">Tiến độ ${fmt(m.kills)}/${RULES.tameKills}</div></div></div>`).join('')}
        ${ready.length || near.length ? '' : '<p class="small muted">Chưa có loài nào. Hạ thêm quái đi đã!</p>'}</div></div>`);
    }
    if (n.role === 'market') sections.push(viewMarket());
    if (n.role === 'chaos') {
      const t = npcTabs(n.id, [['up', 'Ép +10/+11', forgeReady(true)], ['wing', 'Cánh', chaosReady('wing')], ['lines', 'Pha dòng', chaosReady('lines')], ['misc', 'Ngọc & vé', chaosReady('misc')]], 'up');
      sections.push(t.bar, t.active === 'up' ? chaosUpgradeCard() : chaosCard(t.active));
      // ghép Hắc Long (thay Long Phượng Hội): Long Vương + Chim Lạc cấp tối đa, 100%
      sections.push(hacCombineCard());
    }
    if (n.role === 'wardrobe') sections.push(wardrobeCard());
    if (n.role === 'talk') {
      sections.push(`<div class="card">${n.lines.map((l) => `<p>“${esc(l)}”</p>`).join('')}</div>`);
    }
    if (n.id === 'fisher') sections.push(elderCard());
    // Động Bí Ẩn (D6): Lão Từ nói đêm nay cửa động có mở không
    if (n.id === 'monk') {
      const sc = P.view.secret || {};
      const say = sc.open ? 'Đêm nay đá trong núi rung lên… Khe đá sau đền đã hé mở, ánh tím hắt ra. Đi đi, trước khi trời sáng.'
        : sc.night ? 'Đêm nay núi yên ắng lạ thường. Khe đá vẫn đóng chặt, hẹn đêm khác.'
          : 'Ban ngày cửa động bị đá phong kín. Chờ trời tối hãy quay lại hỏi lão.';
      sections.push(`<div class="card"><p>“${say}”</p><p class="small muted">Động chỉ mở vài đêm, cần cấp ${(WORLD.maps.vn_dong_bi_an || {}).minLevel || 38} trở lên. Gần sáng (4 giờ 50) đá bắt đầu rơi, 5 giờ động sụp, ai còn trong động bị đẩy ra.</p></div>`);
    }
    // Bia Động Bí Ẩn (D9): người tìm ra động đầu tiên mỗi đêm, người hạ Thạch Long Ẩn
    if (n.role === 'secret_board') {
      if (Date.now() - secretAt > 60000) loadSecretBoard();
      const rows = secretBoard || [];
      sections.push(`<div class="card"><h3>Bia Động Bí Ẩn</h3>${secretBoard === null ? '<p class="small muted">Đang đọc bia…</p>'
        : rows.length ? `<div class="list">${rows.map((r) => `<div class="item"><span>${r.kind === 'boss' ? '⚔' : '🌙'}</span><div class="grow">${esc(r.name)}<div class="small muted">${r.kind === 'boss' ? 'hạ Thạch Long Ẩn' : 'người đầu tiên tìm ra động'}</div></div><span class="small muted">đêm ${esc(r.night)}</span></div>`).join('')}</div>`
          : '<p class="small muted">Bia còn trống. Chưa ai tìm ra động.</p>'}</div>`);
    }
    // Thương Nhân Chợ Nổi: mỗi ngày bày vài món hiếm, mỗi món mua giới hạn lần / ngày
    if (n.role === 'trader') {
      const offers = P.view.trader || [];
      sections.push(`<div class="card"><h3>Hàng hôm nay</h3><p class="small muted">Mỗi ngày một khác. Mỗi món mua tối đa vài lần mỗi ngày.</p>
        <div class="list">${offers.map((o) => {
          const it = ITEMS[o.item] || {}, left = o.limit - o.bought, can = left > 0 && P.gold >= o.price;
          return `<div class="item">${itemIcon(it)}<div class="grow"><div class="name">${esc(o.name)}${o.n > 1 ? ` ×${o.n}` : ''}</div>
            <div class="small muted">${it.desc ? esc(it.desc) + ' · ' : ''}còn ${left}/${o.limit} lần hôm nay</div></div>
            <button class="btn small-btn ${can ? 'primary' : ''}" data-act="trader-buy" data-id="${o.id}" ${can ? '' : 'disabled'}>${icon('two-coins')}${fmt(o.price)}</button></div>`;
        }).join('')}</div></div>`);
    }
    if (n.role === 'dragon') sections.push(dragonCard());
    if (n.role === 'blood_moon') sections.push(bloodMoonCard());
    if (n.role === 'kite') sections.push(kiteElderCard(), birdCard(), hacCard());
    // V5: nút quay về bản đồ ở trên cùng (như "‹ Menu"); vẫn giữ nút Rời đi ở cuối
    return `<div class="row menu-head"><button class="btn" data-act="npc-close">‹ Bản đồ</button><span class="grow"></span></div>
      <div class="card npc-head">
        <div class="row"><img class="sprite npc-doll" ${npcSrc(n.sprite)} alt="${esc(n.name)}"><div class="grow"><h2 class="display">${esc(n.name)}</h2>
        ${n.role !== 'talk' ? `<p class="small muted">“${esc(npc.line)}”</p>` : ''}</div></div>
      </div>
      ${sections.join('')}
      <button class="btn block" data-act="npc-close">${icon('walk')} Rời đi</button>`;
  }

  // ---------- Nhiệm vụ ----------
  function viewQuests() {
    const act = activeQuests();
    return `<h2 class="display">Nhiệm vụ</h2>
      ${goalCard()}${wbNextCard()}
      <div class="card"><div class="row"><h3 class="grow">Việc hằng ngày</h3><span class="small muted">Việc mới sau ${dailyLeft()}</span></div>
        ${dailyList(false)}
        <p class="small muted">Tự tính khi bạn làm; xong thì đến Bảng Tin trong Làng nhận thưởng.</p>
      </div>
      <h3>Nhiệm vụ của Trưởng Làng</h3>
      <div class="card">${act.length ? `<div class="list">${act.map((q) => questRow(q, 'log')).join('')}</div>` : '<p class="small muted">Chưa nhận nhiệm vụ nào. Gặp Trưởng Làng (ông già ở giữa Làng, phía trên) để nhận việc.</p>'}</div>
      <p class="small muted">Đã hoàn thành ${P.quests.done.length}/${QUESTS.length} nhiệm vụ.${availableQuests().length ? ` Trưởng Làng đang có ${availableQuests().length} việc mới.` : ` ${esc(nextQuestNote())}`}</p>`;
  }

  // ---------- Trận đấu ----------
  // Phase 3 (B-29): kỹ năng lớp + kỹ năng tháp; trận dùng bộ đã chọn (server gửi `view.skillSet`)
  // + kỹ năng thú (đang dắt Hắc Long Chân Thân, DECISIONS "Kỹ năng thú: Hắc Long Hỏa Chưởng"): server gửi định nghĩa
  const allSkills = () => CLASSES[P.cls].skills.concat(CLASSES[P.cls].tower_skills || [], (P.view && P.view.petSkills) || []);
  const skillById = (id) => allSkills().find((k) => k.id === id);
  const mySkills = () => (P.view.skillSet || []).map(skillById).filter(Boolean);
  const EL = RULES.elements || { names: {}, icons: {}, beats: {}, strong: 0, weak: 0 };
  const elTag = (el) => (el ? `<span class="el el-${el}" title="${esc(EL.names[el] || el)}">${EL.icons[el] || ''}</span>` : '');
  // thứ tự vòng khắc (Lửa → Băng → Gió → Đất → Sét → Lửa), rồi các hệ còn lại (Ánh Sáng, Bóng Tối)
  const elOrder = () => {
    const beats = EL.beats || {}, out = [];
    for (let e = 'fire'; beats[e] && !out.includes(e); e = beats[e][0]) out.push(e);
    return out.concat(Object.keys(beats).filter((e) => !out.includes(e)));
  };
  // kỹ năng nguyên tố `a` đánh quái nguyên tố `b`: 1 khắc, -1 bị khắc, 0 bình thường
  const elVs = (a, b) => (a && b && (EL.beats[a] || []).includes(b) ? 1 : a && b && (EL.beats[b] || []).includes(a) ? -1 : 0);
  // mô tả kỹ năng tháp dựng từ số trong dữ liệu (không chép chữ, đổi số là chữ đổi theo)
  // Mô tả kỹ năng đúng số của cấp thông thạo hiện tại (`lv`, mặc định cấp của nhân vật; chưa học: cấp 1). Số trong dữ liệu
  // là của cấp tối đa: hệ số × (mult_min → 1), tác dụng phụ × effect_low dưới cấp tối đa (như HacLong.Game.Mastery).
  function skillDesc(k, lv) {
    const SM = RULES.skillMastery || {}, max = SM.max || 10;
    lv = lv || (mastery(k.id) ? mastery(k.id).lv : 1);
    const f = SM.mult_min == null ? 1 : SM.mult_min + (1 - SM.mult_min) * (Math.min(lv, max) - 1) / (max - 1);
    const ef = lv < max ? (SM.effect_low || 1) : 1;
    const pc = (x) => `${Math.round(x * 100)}%`;
    const fx = { rage: 'tấn công +', guard: 'sát thương nhận −', evade: 'né +', weaken: 'tấn công quái −', sunder: 'phòng thủ quái −' };
    const parts = [];
    if (!k.floor) {
      const e = (RULES.skillEffects || {})[k.effect || k.id];
      if (!e) return k.desc;
      parts.push(`Gây ${pc(e.mult * f)} sát thương`);
      if (e.def_mult) parts.push(`xuyên ${pc(1 - e.def_mult)} giáp`);
      if (e.always_crit) parts.push('chắc chắn chí mạng');
      const p = (e.power || 0) * ef, t = e.turns;
      switch (k.effect || k.id) {
        case 'holy': parts.push(`hồi ${pc(e.heal * ef)} máu`); break;
        case 'stun_bash': parts.push(`làm quái choáng mất lượt${ef < 1 ? ` (${pc(ef)} trúng)` : ''}, trùm có ${pc(e.boss_resist)} kháng`); break;
        case 'war_cry': parts.push(`nổi cuồng nộ: tấn công +${pc(p)} trong ${t} lượt`); break;
        case 'venom': parts.push(`${k.element === 'fire' ? 'đốt' : 'tẩm độc'}: quái mất ${pc(p)} sát thương vừa gây mỗi lượt trong ${t} lượt`); break;
        case 'shadow_step': parts.push(`né thêm ${pc(p)} trong ${t} lượt`); break;
        case 'guard': parts.push(`giảm ${pc(p)} sát thương nhận trong ${t} lượt`); break;
        case 'judgement': parts.push(`làm quái suy yếu: tấn công −${pc(p)} trong ${t} lượt`); break;
        default: break;
      }
      return parts.join(', ') + '.';
    }
    parts.push(`Gây ${pc(k.mult * f)} sát thương${k.hits ? ` chia ${k.hits} đòn` : ''}`);
    if (k.def_mult) parts.push(`xuyên ${pc(1 - k.def_mult)} giáp`);
    if (k.crit) parts.push('chắc chắn chí mạng');
    if (k.heal) parts.push(`hồi ${pc(k.heal * ef)} máu`);
    if (k.drain) parts.push(`hút ${pc(k.drain * ef)} sát thương thành máu`);
    if (k.stun) parts.push(`${pc(k.stun * ef)} làm quái mất lượt`);
    const b = k.buff, db = k.debuff;
    if (b && b.id === 'shield') parts.push(`khiên ${pc(b.power * ef)} máu tối đa trong ${b.turns} lượt`);
    else if (b && b.id === 'undying') parts.push(`gục trong ${b.turns} lượt thì đứng dậy với ${pc(b.power * ef)} máu`);
    else if (b) parts.push(`${fx[b.id] || b.id}${pc(b.power * ef)} trong ${b.turns} lượt`);
    if (db && ['poison', 'burn'].includes(db.id)) parts.push(`${db.id === 'burn' ? 'đốt' : 'độc'} ${pc(db.power * ef)} sát thương mỗi lượt, ${db.turns} lượt`);
    else if (db) parts.push(`${fx[db.id] || db.id}${pc(db.power * ef)} trong ${db.turns} lượt`);
    return parts.join(', ') + '.';
  }
  let skillPick = null; // đang chọn bộ kỹ năng: mảng id
  function viewSkillPick() {
    if (!skillPick) return '';
    const open = P.view.skillsOpen || [], max = (RULES.towerSkills || {}).loadout || 4;
    const row = (k) => {
      const on = skillPick.includes(k.id), locked = !open.includes(k.id);
      const lock = k.floor ? `🔒 Tháp tầng ${k.floor}` : `🔒 Cấp ${k.level}`;
      return `<button class="item skill-pick ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-act="skill-pick" data-id="${k.id}" ${locked ? 'disabled' : ''}>
        ${icon(k.icon, 'lg')}<div class="grow"><div class="name">${elTag(k.element)} ${esc(k.name)}${k.floor ? ` <span class="tag">Tầng ${k.floor}</span>` : ''}${k.fx === 'dragons' ? ' <span class="tag">🐉 Thú</span>' : ''}</div>
        <div class="small muted">${esc(skillDesc(k))} ${skillMp(k)} MP, ${k.cooldown ? `hồi ${k.cooldown} lượt` : 'không hồi chiêu'}.${k.fx === 'dragons' ? ' Chỉ có khi đang dắt Hắc Long Chân Thân.' : ''}</div></div>
        <span class="small">${locked ? lock : on ? `✔ ${skillPick.indexOf(k.id) + 1}` : ''}</span></button>`;
    };
    return `<div class="map-dialog card skill-dialog"><div class="row"><h3 class="grow">⚙ Bộ kỹ năng (${skillPick.length}/${max})</h3><button class="btn small-btn" data-act="skill-pick-close">✕</button></div>
      <p class="small muted">Chọn tối đa ${max} kỹ năng mang vào trận. Kỹ năng tháp mở khi kỷ lục Tháp Vô Tận đạt tầng ghi bên cạnh. Đúng hệ khắc nguyên tố quái: +${Math.round(EL.strong * 100)}% sát thương, bị khắc: −${Math.round(EL.weak * 100)}%.</p>
      <div class="list">${allSkills().map(row).join('')}</div>
      <div class="btn-row"><button class="btn primary" data-act="skill-pick-save" ${skillPick.length ? '' : 'disabled'}>Lưu bộ kỹ năng</button></div></div>`;
  }

  // Hiệu ứng trạng thái đang có (độc, choáng, cuồng nộ...).
  const EFFECTS = {
    poison: ['☠', 'Trúng độc', 'bad'], burn: ['🔥', 'Bỏng', 'bad'], bleed: ['🩸', 'Chảy máu', 'bad'],
    stun: ['💫', 'Choáng', 'bad'], weaken: ['⬇', 'Suy yếu', 'bad'], sunder: ['🪓', 'Phá giáp', 'bad'],
    rage: ['⬆', 'Cuồng nộ', 'good'], guard: ['🛡', 'Thủ thế', 'good'], evade: ['💨', 'Ảnh bộ', 'good'],
    shield: ['🔰', 'Khiên', 'good'], undying: ['✨', 'Bất tử', 'good'],
  };
  function effectTags(list) {
    if (!list || !list.length) return '';
    return `<div class="fx-tags">${list.map((e) => {
      const [ic, name, kind] = EFFECTS[e.id] || ['•', e.id, ''];
      const dot = ['poison', 'burn', 'bleed'].includes(e.id) ? ` -${e.power}` : e.id === 'shield' ? ` ${e.power}` : '';
      return `<span class="fx-tag ${kind}" title="${name}">${ic} ${name}${dot}${e.id === 'stun' ? '' : ` · ${e.turns}`}</span>`;
    }).join('')}</div>`;
  }
  function viewBattle() {
    const b = P.battle, m = b.monster, d = P.view.derived;
    // bản đồ phụ (Phase 15a) không thuộc vùng: nền theo `theme`, tên theo `place`
    const z = b.zone != null && ZONES[b.zone] ? ZONES[b.zone] : { id: b.theme || 'forest', name: b.place || '' };
    const skills = mySkills();
    const cd = (id) => { const c = (b.cds || []).find((x) => x.id === id); return c ? c.turns : 0; };
    const fxs = (!b.over && b.effects) || { player: [], monster: [] };
    const dotted = fxs.player.some((e) => ['poison', 'burn', 'bleed'].includes(e.id));
    const pots = ['potion_s', 'potion_m', 'potion_l'].reduce((s, id) => s + (P.inv[id] || 0), 0);
    const manas = ['mana_s', 'mana_m', 'mana_l'].reduce((s, id) => s + (P.inv[id] || 0), 0);
    const floatHtml = fx && fx.mDmg != null
      ? `<span class="float ${fx.crit ? 'crit' : ''} ${fx.mDmg === 0 ? 'miss' : ''}">${fx.mDmg === 0 ? 'Trượt' : '-' + fmt(fx.mDmg)}</span>` : '';
    // đồ sát: luân phiên lượt với người thật, chưa tới lượt thì khóa nút
    const slayEnc = b.live && b.encounter ? b.encounter : null;
    // hạn lượt theo đồng hồ máy mình: server gửi số mili giây còn lại lúc gửi (`view.slayLeft`)
    if (slayEnc && P.view.slayLeft !== slayClock.left) slayClock = { left: P.view.slayLeft, until: Date.now() + (P.view.slayLeft || 0) };
    const wait = slayEnc && !slayEnc.mine ? 'disabled' : '';
    let bottom;
    if (!b.over) {
      bottom = `
        ${slayEnc ? `<p class="slay-turn ${slayEnc.mine ? 'mine' : ''}">${slayEnc.mine ? '🗡 Lượt của bạn' : '⏳ Lượt của đối thủ'} · <span class="num" data-until="${slayClock.until}">${slayLeft(slayClock.until)}</span>s</p>` : ''}
        <div class="actions">
          <button class="btn primary" data-act="attack" ${wait}>${icon('broadsword')}<span class="lbl">Tấn công</span></button>
          ${skills.map((k) => { const kmp = skillMp(k), noMp = (P.mp || 0) < kmp, vs = elVs(k.element, m.element), wxk = b.wx && b.wx.element === k.element; return `<button class="btn ${vs > 0 ? 'el-strong' : vs < 0 ? 'el-weak' : ''}${wxk ? ' wx-on' : ''}" data-act="skill" data-skill="${k.id}" ${cd(k.id) || noMp || wait ? 'disabled' : ''} title="${esc(k.name)} · ${esc(skillDesc(k))} · ${kmp} MP${vs > 0 ? ' · khắc hệ quái' : vs < 0 ? ' · bị hệ quái khắc' : ''}">${icon(k.icon)}<span class="lbl">${elTag(k.element)}${k.name}${vs > 0 ? ' ▲' : vs < 0 ? ' ▼' : ''}</span><span class="sub num">${cd(k.id) ? `chờ ${cd(k.id)}` : `${kmp} MP`}</span>${mastery(k.id) ? `<span class="sk-lv">${mastery(k.id).lv}</span>` : ''}</button>`; }).join('')}
        </div>
        <div class="actions util">
          <button class="btn" data-act="potion" ${pots && (P.hp < d.maxHp || dotted) && !wait ? '' : 'disabled'} title="Uống máu">${icon('health-potion')}<span class="lbl">Máu</span><span class="sub num">${pots}</span></button>
          <button class="btn" data-act="mana" ${manas && (P.mp || 0) < d.maxMp && !wait ? '' : 'disabled'} title="Uống mana">${icon('magic-potion')}<span class="lbl">Mana</span><span class="sub num">${manas}</span></button>
          <button class="btn" data-act="flee" ${wait} title="${slayEnc ? (slayEnc.duel ? 'Bỏ chạy: tính thua (không mất vàng)' : 'Bỏ chạy: tính như gục ngã') : 'Bỏ chạy'}">${icon('walk')}<span class="lbl">Chạy</span>${slayEnc ? `<span class="sub">${slayEnc.duel ? '= thua' : '= chết'}</span>` : ''}</button>
        </div>`;
    } else {
      // nút rời trận đứng trước danh sách đồ rơi: trùm rơi nhiều đồ thì danh sách dài, nút ở cuối bị đẩy khỏi màn hình
      const r = b.result, rw = b.reward;
      const duelEnd = !!(b.encounter && b.encounter.duel);
      const title = r === 'win' ? (m.final ? 'Hắc Long đã chết!' : 'Chiến thắng!') : r === 'lose' ? (duelEnd ? 'Thua trận' : 'Gục ngã') : 'Đã thoát';
      const tr = b.encounter && b.encounter.training;
      if (tr) bottom = trainResult(b, r);
      else if (b.encounter && b.encounter.pole) bottom = poleResult(b, r);
      else bottom = `
        <div class="card result ${r}">
          <h2>${title}</h2>
          ${rw ? `<p class="num">+${fmt(rw.xp)} kinh nghiệm · +${fmt(rw.gold)} vàng</p>` : ''}
          ${rw && rw.levels ? `<p style="color:var(--gold);font-weight:600">Lên cấp ${P.level}! Vào tab Nhân vật để cộng điểm.</p>` : ''}
          <div class="btn-row">
            <button class="btn primary" data-act="leave">${r === 'lose' && !duelEnd ? `${icon('village')} Về Làng` : `${icon('walk')} Tiếp tục`}</button>
          </div>
          ${rw ? lootList(rw) : ''}
          ${r === 'lose' && !duelEnd ? `<p class="small muted">Về nhà trọ được hồi lại ${fmt(P.hp)} / ${fmt(d.maxHp)} máu.</p>` : ''}
          ${r !== 'lose' && P.hp < d.maxHp * 0.35 ? '<p class="small" style="color:var(--bad)">Máu đang thấp. Nên uống máu hoặc về Làng uống nước giếng.</p>' : ''}
        </div>`;
    }
    return `
      <div class="stage ${m.boss ? 'boss' : ''} ${m.world ? 'world' : ''} ${m.golden ? 'golden' : ''}" style="background-image:url('${asset('floors/' + z.id + '.png')}')">
        <span class="eyebrow">${slayEnc ? (slayEnc.duel ? '⚔ Đấu trường trực tiếp' : '🗡 Đồ sát') : b.encounter && b.encounter.training ? '🥋 Võ Đường · luật đồ sát' : b.encounter && b.encounter.pole ? '✦ Tứ Cực · luật đồ sát' : m.pvp ? 'Đấu trường' : b.encounter && b.encounter.shared && sharedN > 1 ? `${z.name} · Đánh cùng tổ đội (${sharedN} người)` : m.world ? 'Trùm thế giới · Tế Đàn' : m.kal || m.bc || m.ds ? (m.kal ? `Kalima${P.tower && P.tower.kal ? ' ' + P.tower.kal.n : ''}${m.elite ? ' · Kundun' : ''}` : m.bc ? `Lâu Đài Máu${m.elite ? ' · Trùm' : ''}` : `Quảng Trường Quỷ${P.tower && P.tower.ds ? ` · Đợt ${P.tower.floor}/${P.tower.ds.waves}` : ''}${m.elite ? ' · Trùm' : ''}`) + roomFighters(b) : m.tower ? `Tháp Vô Tận${P.tower ? ' · Tầng ' + P.tower.floor : ''}${m.elite ? ' · Trùm tầng' : ''}` : z.name + (m.boss ? ' · Trùm' : '')}${b.wx ? ` <span class="wx-tag" title="Thời tiết: kỹ năng hệ ${EL.names[b.wx.element] || b.wx.element} gây thêm ${Math.round(b.wx.pct * 100)}% sát thương">${{ clear: '☀️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️', blizzard: '🌨️', leaves: '🍂', dust: '💨', embers: '🔥' }[b.wx.kind] || ''} ${EL.icons[b.wx.element] || ''} +${Math.round(b.wx.pct * 100)}%</span>` : ''}</span>
        ${m.pvp && !m.beast ? `<img class="sprite ${fx && fx.mDmg ? 'hit' : ''}${auraCls(m.look)}" ${window.Doll.src(m.look)} alt="${esc(m.name)}">` : sprite(m.beast || m.id, fx && fx.mDmg ? 'hit' : '', m.name)}
        ${floatHtml}
        <h2>${elTag(m.element)} ${m.name}</h2>
        <span class="small muted">${m.beast ? 'Thần thú giữ cực · ' : m.pvp && CLASSES[m.cls] ? `${CLASSES[m.cls].name} · CS ${m.rebirths || 0} · ` : ''}Cấp ${m.level}${m.cs_level ? ` <b style="color:var(--gold)" title="Mạnh theo số lần chuyển sinh của bạn">✦ CS ${P.rebirths || ''}</b>` : ''}${m.adapt ? ` <b style="color:var(--gold)" title="Quái thích ứng sức bạn: máu ×${String(m.adapt).replace('.', ',')}, công ×${String(m.adapt_atk).replace('.', ',')}, kinh nghiệm và vàng ×${String(m.adapt).replace('.', ',')}">⚡ ×${String(m.adapt).replace('.', ',')}</b>` : ''} · Tấn công ${m.atk} · Phòng thủ ${m.def}${m.special && !b.live ? ` · ${m.special.name} mỗi ${m.special.every} lượt` : ''}</span>
        ${bar(m.golden ? 'goldbar' : m.boss || m.world || m.elite ? 'boss' : 'hp', m.hp, m.maxHp, `❤ ${fmt(m.hp)} / ${fmt(m.maxHp)}`)}
        ${effectTags(fxs.monster)}
      </div>
      <div class="me ${fx && fx.pDmg ? 'hurt' : ''}">
        ${heroSprite()}
        <div class="grow" style="flex:1;min-width:0">${bar('hp', battleHp(), d.maxHp, `❤ ${fmt(battleHp())} / ${fmt(d.maxHp)}`)}${bar('mp', P.mp || 0, d.maxMp, `💧 ${fmt(P.mp || 0)} / ${fmt(d.maxMp)}`)}${effectTags(fxs.player)}</div>
      </div>
      <div class="log" aria-live="polite">${b.log.map((l, i) => logLine(l, b.log[i - 1])).join('')}</div>
      ${!b.over && m.pvp && (quickFight() || (slayEnc && slayEnc.duel && quickOn() && !b.manual)) ? '<div class="auto-bar on quick-arena"><span class="auto-dot" aria-hidden="true"></span><span class="grow small">⚡ Đang đánh theo combo</span><button class="btn small-btn" data-act="quick-manual" title="✋ Đánh tay: cầm lại trận này">✋ Đánh tay</button></div>' : ''}
      ${P.auto ? `<div class="auto-bar on"><span class="auto-dot" aria-hidden="true"></span><span class="grow small">🤖 Đang tự đánh · đã hạ <b class="num">${fmt(autoKills())}</b></span><button class="btn small-btn danger" data-act="auto-off">Tắt</button></div>` : ''}
      ${bottom}`;
  }

  // Đồ nhận được sau trận: bấm xem chi tiết (bảng như trong túi, có nút Vứt); nút 🗑 hủy nhanh. Món đã vứt / bán
  // thì không còn trong túi, hiện gạch ngang.
  // vật phẩm xếp chồng (bình, ngọc) đã hủy từ bảng này: túi có thể vẫn còn loại đó từ trước nên đếm riêng theo trận
  let lootGone = { key: '', n: {} };
  const lootKey = (rw) => [rw.xp, rw.gold, (rw.gear_ids || []).join(), (rw.items || []).join()].join('|');
  function lootList(rw) {
    if (lootGone.key !== lootKey(rw)) lootGone = { key: lootKey(rw), n: {}, at: Date.now() };
    // hiện dần chỉ ngay sau trận (màn hình vẽ lại nhiều lần thì không chạy lại)
    const fresh = Date.now() - lootGone.at < 1200 ? ' fresh' : '';
    const ids = (rw.gear_ids || []).concat([...new Set(rw.items || [])]);
    const extra = (rw.gear || []).slice((rw.gear_ids || []).length); // đồ gửi Hộp thư (túi đầy)
    if (!ids.length && !extra.length) return '';
    const row = (id) => {
      const it = itemOf(id);
      if (!it) return `<div class="loot-row gone"><span class="small muted">Đã hủy</span></div>`;
      const got = isGear(id) ? 1 : (rw.items || []).filter((x) => x === id).length;
      const n = isGear(id) ? 1 : Math.min(got - (lootGone.n[id] || 0), P.inv[id] || 0), gone = n <= 0;
      const tier = it.kind === 'anc' || it.kind === 'exc' ? it.kind : it.opt || it.kind === 'opt' ? 'opt' : JEWEL_COL[id] ? 'jewel' : '';
      return `<div class="loot-row ${gone ? 'gone' : ''} ${tier ? 'lt-' + tier : ''}${fresh}">
        <button class="loot-item" data-act="loot-tip" data-id="${esc(id)}" data-n="${n}">${itemIcon(it, it.kind, upLevel(id))}<span>${itemName(id)}${got > 1 ? ` ×${gone ? got : n}` : ''}</span></button>
        ${gone || it.locked ? '' : `<button class="btn small-btn danger" data-act="discard" data-id="${esc(id)}" data-n="${n}" data-name="${esc(it.name)}" title="Hủy món này">🗑 Hủy</button>`}</div>`;
    };
    return `<div class="loot">${ids.map(row).join('')}${extra.map((l) => `<div class="loot-row"><span class="small">📬 ${esc(l)} <span class="muted">(Hộp thư)</span></span></div>`).join('')}</div>`;
  }

  let slayClock = { left: null, until: 0 };
  function slayLeft(until) { return Math.max(0, Math.ceil(((until || 0) - Date.now()) / 1000)); }
  // đếm ngược lượt đồ sát (không vẽ lại cả màn hình)
  setInterval(() => { document.querySelectorAll('.slay-turn [data-until]').forEach((el) => { el.textContent = slayLeft(+el.dataset.until); }); }, 500);
  // gỡ kẹt đồ sát (DECISIONS "Đồ sát: gỡ kẹt khi chốt trận lỗi"): "Lượt của đối thủ" quá giờ 15 giây mà không có gì đổi →
  // hỏi server trận còn không (mất ở server thì nhân vật thoát trận, không mất gì); mỗi 10 giây tối đa một lần
  let slayWait = { id: null, since: 0 }, slayChecked = 0;
  setInterval(() => {
    const b = P && P.battle, e = b && !b.over && b.encounter;
    if (!e || e.slay == null || e.mine) { slayWait = { id: null, since: 0 }; return; }
    const key = `${e.slay}:${e.until || ''}`;
    if (slayWait.id !== key) slayWait = { id: key, since: Date.now() };
    const due = (e.until ? e.until : slayWait.since + 30000) + 15000;
    if (Date.now() > due && Date.now() - slayChecked > 10000) { slayChecked = Date.now(); sendCommand({ act: 'slay_check' }).catch(() => {}); }
  }, 3000);

  // ---------- Xử lý thao tác ----------
  // Ghi lại trạng thái trước một lượt đánh để tính hiệu ứng (số sát thương bay lên, rung).
  function snapBattle() {
    return { mHp: P.battle.monster.hp, pHp: battleHp(), logLen: P.battle.log.length, tail: P.battle.log.slice(-3) };
  }

  // Máu hiện ở màn trận: gục ngã thì 0 (server đã hồi một phần máu khi "về nhà trọ", thanh trên đầu trang hiện số đó).
  function battleHp() {
    return P.battle && P.battle.over && P.battle.result === 'lose' ? 0 : P.hp;
  }

  function battleFx(before, action, skill) {
    if (!P || !P.battle) return;
    fx = fxOf(before, action);
    BattleFx.run(battleEvents(before, action, skill, fx));
  }

  // Nhật ký trận dễ đọc (DECISIONS "Nhật ký trận dễ đọc"): dòng có `who` vẽ thành câu ngắn, tên đậm có màu,
  // ⚔ sát thương / ❤ hồi máu / 💥 chí mạng, chỉ hiện máu còn lại của quái; mỗi lượt một khối. Dòng khác giữ chữ cũ.
  function logLine(l, prev) {
    const gap = l.turn != null && prev && prev.turn != null && prev.turn !== l.turn ? ' turn-gap' : '';
    if (!l.who) return `<div class="${l.kind}${gap}">${esc(l.text)}</div>`;
    const who = `<b class="lg-${l.who === 'me' ? 'me' : 'foe'}">${esc(l.name)}</b>`;
    const act = l.act ? `<u class="lg-act">${esc(l.act)}</u>` : '';
    const num = (n) => `<b class="lg-num">${fmt(n)}</b>`;
    const left = l.left != null ? ` <span class="lg-left">(máu còn lại: ${fmt(l.left)})</span>` : '';
    let s;
    if (l.miss) s = `${who} ${act ? `<span>dùng</span> ${act}, ` : ''}<span>đánh trượt.</span>`;
    else if (l.reflect != null) s = `${who} <span>bị phản</span> ⚔ ${num(l.reflect)}${left}`;
    else if (l.dot) s = `${who} <span>mất</span> ⚔ ${num(l.dmg)} <span>vì ${esc(l.dot)}</span>${left}`;
    else if (act && l.dmg == null && l.note) s = `${who} <span>dùng</span> ${act} <span class="lg-left">(${esc(l.note)})</span>`;
    else if (l.status) s = `${who} <span>${esc(l.status)}</span> ${({ 'trúng độc': '☠', 'bị bỏng': '🔥', 'chảy máu': '🩸' })[l.status] || '☠'} <span class="lg-left">(−${fmt(l.per)} máu mỗi lượt, ${l.turns} lượt)</span>`;
    else if (l.mp != null) s = `${who} <span>uống</span> ${esc(l.act)}<span>, hồi</span> 💧 ${num(l.mp)} MP`;
    else if (l.heal != null) s = `${who} ${l.potion ? `<span>uống</span> ${esc(l.act)}` : `<span>dùng</span> ${act}`}<span>, hồi</span> ❤ ${num(l.heal)}`;
    else {
      s = act ? `${who} <span>dùng</span> ${act}. ⚔ ${num(l.dmg)}` : `${who} <span>gây ra</span> ⚔ ${num(l.dmg)}`;
      if (l.hits) s += ` <span>(${l.hits} đòn)</span>`;
      if (l.crit) s += ` 💥 <span class="lg-crit">chí mạng</span>`;
      if (l.note) s += ` <span class="lg-left">(${esc(l.note)})</span>`;
      s += left;
    }
    return `<div class="lg ${l.kind}${gap}">${s}</div>`;
  }

  // số sát thương hai bên của lượt vừa rồi (so với ảnh chụp `before`)
  function fxOf(before, action) {
    // Nhật ký giới hạn 60 dòng: dòng mới tìm theo mấy dòng cuối của lần trước (`freshLines`)
    const newLog = before.logLen ? freshLines(before.tail, P.battle.log) : P.battle.log.slice(-4);
    const struck = action === 'attack' || action === 'skill';
    return {
      mDmg: struck ? before.mHp - P.battle.monster.hp : null,
      pDmg: before.pHp - battleHp() > 0 ? before.pHp - battleHp() : 0,
      crit: newLog.some((l) => l.kind === 'crit'),
    };
  }

  // Hiệu ứng (js/fx.js) cho một lượt: đòn của mình theo lớp / hệ kỹ năng, quái đánh trả, quái gục, thanh máu trễ
  const SELF_FX = ['war_cry', 'guard', 'shadow_step', 'holy', 'heal', 'regen', 'buff'];
  function battleEvents(before, action, skill, f) {
    const b = P.battle, m = b.monster, ev = [];
    const sk = action === 'skill' && skill ? skillById(skill) : null;
    if (f.mDmg > 0) {
      ev.push(sk ? { type: 'skill', element: sk.element, variant: fxVariant(sk), crit: f.crit, dragon: sk.fx === 'dragons' } : { type: 'attack', cls: P.cls, crit: f.crit });
      ev.push({ type: 'ghost', from: Math.max(0, Math.min(100, (before.mHp / m.maxHp) * 100)) });
    } else if (sk && (SELF_FX.includes(sk.effect) || !f.mDmg)) {
      ev.push({ type: 'buff', element: sk.element, heal: ['holy', 'heal', 'regen'].includes(sk.effect) || battleHp() > before.pHp });
    } else if (action === 'attack' && f.mDmg === 0) ev.push({ type: 'miss' });
    const newLog = before.logLen ? freshLines(before.tail, b.log) : b.log.slice(-6);
    // kỹ năng quái theo hệ: luồng hạt màu hệ bay từ quái sang mình
    const msk = newLog.find((l) => l.who === 'foe' && l.el);
    // đối thủ là người (đồ sát / đấu trực tiếp / đấu trường đánh bản sao `m.pvp`): kỹ năng của đối thủ bay về mình trước
    // khi trúng, có vòng niệm chú dưới chân đối thủ, sóng + dấu dưới chân mình (trước đây đấu trường chỉ rung "bị đánh")
    const pvp = (b.encounter && b.encounter.slay != null) || !!m.pvp;
    const fsl = pvp && newLog.find((l) => l.who === 'foe' && l.dmg > 0 && foeSkillFx(l, 0));
    if (fsl) ev.push(foeSkillFx(fsl, 650));
    if (f.pDmg > 0 && !(b.over && b.result === 'win')) ev.push({ type: 'hurt', crit: f.pDmg > (P.view.derived.maxHp || 1) * 0.25, element: msk && msk.el, delay: fsl ? 1130 : pvp ? 650 : 380 });
    // thông thạo kỹ năng lên cấp
    const ml = newLog.find((l) => l.text.startsWith('📘') && / lên cấp \d+!/.test(l.text));
    if (ml) ev.push({ type: 'mastery', text: ml.text.replace(/^📘\s*/, ''), delay: 450 });
    // FX đợt 4: lần đầu hạ trùm / Hắc Long
    if (newLog.some((l) => l.text.startsWith('🏆 Lần đầu hạ') || l.text.startsWith('Hắc Long đã gục ngã'))) ev.push({ type: 'boss', name: m.name, delay: 700 });
    if (b.over && b.result === 'win') ev.push({ type: 'kill', delay: 320 });
    const items = b.over && b.result === 'win' ? lootFx(b.reward) : [];
    if (items.length) ev.push({ type: 'loot', delay: 650, items });
    dropBeams(items);
    return ev;
  }

  // FX đợt 2: cột sáng đồ rơi theo độ quý (Thần vàng, Excellent xanh lá, có dòng cộng xanh dương, ngọc theo màu ngọc)
  const LOOT_COL = { anc: '#ffd24a', exc: '#5fe08a', opt: '#6fa8ff', normal: '#e8e0d0' };
  const JEWEL_COL = { jewel_bless: '#cfe8ff', jewel_soul: '#c49bff', jewel_chaos: '#ff8a5a', jewel_life: '#7ee08a' };
  // E2: đồ Thần / hoàn hảo rơi thì thêm cột sáng màu theo độ hiếm ở chỗ nhân vật trên bản đồ (âm thanh ở js/fx.js `loot`)
  function dropBeams(items) {
    const b = items.find((x) => x.tier === 'anc') || items.find((x) => x.tier === 'exc');
    if (b && Map_.dropBeam) Map_.dropBeam(b.tier, b.col);
  }
  function lootFx(rw) {
    if (!rw) return [];
    const gear = (rw.gear_ids || []).map((id) => {
      const it = itemOf(id);
      if (!it) return null;
      const tier = it.kind === 'anc' || it.kind === 'exc' ? it.kind : it.opt || it.kind === 'opt' ? 'opt' : 'normal';
      return { tier, name: it.name, col: LOOT_COL[tier] };
    });
    const jewels = [...new Set(rw.items || [])].filter((id) => JEWEL_COL[id] && ITEMS[id]).map((id) => ({ tier: 'jewel', name: ITEMS[id].name, col: JEWEL_COL[id] }));
    return gear.filter(Boolean).concat(jewels).slice(0, 6);
  }

  // FX đợt 2: hoạt cảnh ép đồ / Máy Hỗn Nguyên / Ngọc Sinh Mệnh (js/fx.js `forge`); kết quả hiện sau ~0,8 giây
  const FORGE_ACTS = { upgrade: 'upgrade', chaos_upgrade: 'upgrade', chaos: 'chaos', life: 'life' };
  function forgeIcon(cmd) {
    const id = cmd.act === 'chaos' ? cmd.gear : cmd.slot ? P.equip[cmd.slot] : cmd.id;
    const it = id && itemOf(id);
    if (!it) return null;
    return ownIcon(it, upLevel(id)) || (it.sprite ? asset(it.sprite + '.png') : asset('icons/' + it.icon + '.svg'));
  }
  function forgeFx(cmd, r, icon) {
    const up = r.upgrade, ch = r.chaos, life = r.life;
    if (!r.ok || !(up || ch || life) || !BattleFx.enabled()) return false;
    const outcome = up ? (up.result === 'destroyed' ? 'destroy' : up.result) : ch ? (ch.result === 'fail' ? 'fail' : 'success') : life.result === 'success' ? 'success' : 'fail';
    BattleFx.run([{ type: 'forge', mode: FORGE_ACTS[cmd.act] || 'upgrade', icon, outcome, level: up && up.level, n: cmd.act === 'chaos' ? 4 : 2 }]);
    return true;
  }

  // Tên thao tác của nút → lệnh gửi server (xem lib/hac_long/game/commands.ex).
  function command(act, t) {
    const d = t.dataset;
    switch (act) {
      case 'alloc': return { act, stat: d.stat, n: 1 };
      case 'alloc5': return { act: 'alloc', stat: d.stat, n: 5 };
      case 'buy': return { act, id: d.id, n: 1 };
      case 'buy5': return { act: 'buy', id: d.id, n: 5 };
      case 'equip': return d.hand ? { act, id: d.id, hand: d.hand } : { act, id: d.id };
      case 'use': case 'sell': return { act, id: d.id };
      case 'unequip': return { act, slot: d.slot };
      case 'upgrade': case 'chaos_upgrade': return { act, slot: d.slot, id: d.id, confirm: d.risk === 'destroy' };
      case 'life': return { act, slot: d.slot, id: d.id };
      case 'discard': case 'store': case 'unstore': return { act, id: d.id, n: +d.n || 1 };
      // vàng ở Tủ Đồ: số nhập trong ô, hoặc "hết"
      case 'gold_store': case 'gold_take': {
        const all = act === 'gold_store' ? P.gold : (P.view.storage.gold || 0);
        const box = document.getElementById('wd-gold');
        return { act, n: d.all ? all : Math.floor(+(box && box.value) || 0) };
      }
      case 'lock': return { act, id: d.id, on: d.on === '1' };
      case 'chaos': return { act, id: d.id, gear: d.gear || null, cls: d.wcls || null };
      case 'craft': case 'quest_accept': case 'quest_turnin': case 'cook': case 'event_exchange': return { act, id: d.id };
      case 'smith': return { act, slot: d.slot };
      case 'daily_claim': return { act, i: +d.i };
      case 'tower_enter': return { act, floor: +d.floor };
      case 'ds_enter': case 'ds_buy': case 'bc_enter': case 'bc_buy': case 'cc_enter': case 'cc_buy': case 'kal_enter': case 'cs_enter': case 'cs_register': case 'kite_elder': case 'kite_craft': case 'egg_hatch': return { act };
      case 'skill': return { act, skill: d.skill };
      case 'skill_break': return { act, skill: d.skill, pay: d.pay };
      case 'mail_claim': return { act, id: +d.id };
      case 'chest_buy': return { act, tier: d.tier };
      case 'pvp_challenge': return { act, uid: +d.uid };
      case 'market_buy': case 'market_cancel': return { act, listing: +d.listing };
      case 'pet_buy': case 'pet_tame': return { act, id: d.id };
      case 'pet_feed': return { act };
      case 'pet_choose': return { act, id: d.id || null };
      case 'pet_seal': return { act, id: d.id };
      case 'pet_unseal': return { act, uid: d.id };
      case 'title_set': return { act, id: d.id || null };
      default: return { act };
    }
  }

  // Âm thanh cho kết quả một lệnh.
  const CMD_SOUND = { market_buy: 'coin', market_sell: 'coin', market_cancel: 'gather', pet_buy: 'rare', pet_tame: 'rare', pet_feed: 'coin', chest_buy: 'rare', rebirth: 'levelup', buy: 'coin', sell: 'coin', mail_claim: 'coin', mail_claim_all: 'coin', craft: 'brew', cook: 'brew', smith: 'forge', event_exchange: 'rare', upgrade: 'forge', chaos_upgrade: 'forge', life: 'forge', chaos: 'rare', store: 'gather', unstore: 'gather', gold_store: 'coin', gold_take: 'coin', storage_expand: 'coin', discard: 'gather', lock: 'gather', quest_turnin: 'quest', daily_claim: 'quest', elder_claim: 'quest', quest_accept: 'notice', rest: 'potion', use: 'potion', tower_enter: 'portal', ds_enter: 'portal', ds_buy: 'coin', bc_enter: 'portal', bc_buy: 'coin', cc_enter: 'portal', cc_buy: 'coin', kal_enter: 'portal', cs_enter: 'portal', cs_register: 'coin', potion: 'potion', kite_elder: 'quest', kite_craft: 'forge', egg_hatch: 'levelup', star_pick: 'rare' };

  function commandSound(cmd, r, old) {
    if (!r.ok) { Sound.play('error'); return; }
    if (fx) {
      if (cmd.act === 'skill') Sound.play('skill');
      if (cmd.act === 'potion' || cmd.act === 'mana') Sound.play('potion');
      if (fx.mDmg === 0) Sound.play('miss'); else if (fx.mDmg) Sound.play(fx.crit ? 'crit' : 'hit');
      if (fx.pDmg) setTimeout(() => Sound.play('hurt'), 180);
    } else if (CMD_SOUND[cmd.act]) Sound.play(CMD_SOUND[cmd.act]);
    if (cmd.act === 'flee' && P.battle && P.battle.over && P.battle.result === 'fled') Sound.play('flee');
    const ended = old && old.battle && !old.battle.over && P && P.battle && P.battle.over;
    if (ended && P.battle.result === 'win') setTimeout(() => Sound.play('win'), 250);
    if (ended && P.battle.result === 'lose') setTimeout(() => Sound.play('lose'), 250);
    if (old && P && P.level > old.level) setTimeout(() => Sound.play('levelup'), ended ? 700 : 100);
  }

  // Nút trong trận bấm lúc lượt trước còn chờ server: giữ lần bấm mới nhất, chạy ngay khi trả lời về (trước đây bị bỏ
  // qua, phải bấm lại, cảm giác nút chậm / khựng). Nút đã xếp hàng sáng lên (`.queued`).
  let queuedCmd = null;
  const BATTLE_ACTS = ['attack', 'skill', 'potion', 'mana', 'flee'];
  async function sendCommand(cmd) {
    if (busy) {
      if (BATTLE_ACTS.includes(cmd.act) && P && P.battle && !P.battle.over) {
        queuedCmd = cmd;
        document.querySelectorAll('.actions .queued').forEach((b) => b.classList.remove('queued'));
        const sel = cmd.act === 'skill' ? `[data-act="skill"][data-skill="${cmd.skill}"]` : `[data-act="${cmd.act}"]`;
        const btn = document.querySelector(`.actions ${sel}`);
        if (btn) btn.classList.add('queued');
      }
      return;
    }
    busy = true;
    const battle = BATTLE_ACTS.includes(cmd.act) && P && P.battle;
    // đấu trường: chờ màn VS chiếu xong rồi mới ra đòn đầu
    if (battle && Date.now() < vsHold) await new Promise((ok) => setTimeout(ok, vsHold - Date.now()));
    const before = battle ? snapBattle() : null;
    const scroll = $('#view').scrollTop;
    const old = P;
    const ficon = FORGE_ACTS[cmd.act] && P ? forgeIcon(cmd) : null;
    try {
      const r = await Net.send(cmd);
      P = r.player;
      if (forgeFx(cmd, r, ficon)) {
        // âm thanh, chữ lớn phát trong hoạt cảnh lúc ra kết quả; thông báo và màn hình chờ hoạt cảnh xong
        await new Promise((ok) => setTimeout(ok, 850));
        result(r);
        resultFx(cmd, r, old, true);
      } else {
        result(r);
        skyResultFx(r);
        if (r.ok && before && !mapFight()) battleFx(before, cmd.act, cmd.skill);
        commandSound(cmd, r, old);
        resultFx(cmd, r, old);
      }
      if (r.ok) celebrate(old, P);
      if (r.ok && cmd.act === 'chest_buy') BattleFx.run([{ type: 'chest' }]);
      if (r.ok) {
        if (cmd.act === 'leave' || cmd.act === 'create') tab = 'map';
        if (cmd.act === 'reset') tab = 'map';
        if (cmd.act === 'train_start' || cmd.act === 'train_enter') { tab = 'map'; npc = null; }
        if (cmd.act === 'tower_enter' || cmd.act === 'ds_enter' || cmd.act === 'bc_enter' || cmd.act === 'cc_enter' || cmd.act === 'kal_enter' || cmd.act === 'cs_enter') { tab = 'map'; npc = null; }
        if (cmd.act.startsWith('market_')) market.data = null;
        if (cmd.act === 'rebirth' || cmd.act === 'guild_create' || cmd.act === 'guild_donate') board.at = 0;
        if ((cmd.act === 'upgrade' || cmd.act === 'chaos_upgrade' || cmd.act === 'life') && cmd.id && r.uid) forgePick = r.uid;
        if (cmd.act === 'mail_claim_all' && mail.list) mail.list.forEach((m) => { m.claimed = true; });
        if (cmd.act === 'mail_claim' && mail.list) { const m = mail.list.find((x) => x.id === cmd.id); if (m) m.claimed = true; }
        confirmRebirth = false;
        dialog = null;
      }
    } catch (e) {
      toast(e.msg, true);
    }
    busy = false;
    render();
    if (cmd.act === 'create' || cmd.act === 'reset') $('#view').scrollTop = 0;
    else if (!P || !P.battle) $('#view').scrollTop = scroll;
    // lần bấm đã xếp hàng trong lúc chờ: chạy luôn nếu trận còn tiếp
    const q = queuedCmd;
    queuedCmd = null;
    if (q && P && P.battle && !P.battle.over) sendCommand(q);
  }

  // ---------- Đi trên bản đồ ----------
  // Một bước: gửi lên server, server kiểm tra rồi trả vị trí mới (hoặc bắt đầu trận).
  // `cmd`: lệnh khác thay bước đi (đánh quái từ xa: { act: 'engage', x, y })
  async function step(dir, confirm, cmd) {
    if (busy || !P || P.battle) return false;
    if (fishing) { stopFishing(); toast('Bạn đã thu cần.'); }
    if (kite) { stopKite(); toast('Bạn đã thu diều.'); redrawKite(); }
    busy = true;
    const mapBefore = P.pos.map, hadDialog = !!dialog, floorBefore = P.tower ? P.tower.floor : null;
    dialog = null;
    let ok = false;
    try {
      // V9: gặp trùm vào trận luôn như quái thường (không hỏi Đấu / Thôi)
      const r = await Net.send(cmd || { act: 'move', dir, confirm: true });
      P = r.player;
      if (r.msg) result(r);
      if (r.gather) Sound.play('gather');
      else if (P.battle) Sound.play('encounter');
      else if (P.pos.map !== mapBefore) Sound.play('portal');
      else if (r.msg && r.ok) Sound.play('notice');
      if (r.confirm === 'boss') dialog = { type: 'boss', dir, boss: r.boss };
      if (r.npc) {
        const n = WORLD.maps[P.pos.map].npcs.find((x) => x.id === r.npc);
        // hình nhân Võ Đường: đi đụng vào là đánh (không mở bảng NPC)
        if (n.role === 'training_dummy') { trainBump = true; setTimeout(() => trainHit(n), 0); }
        else if (n.role === 'pole_guard') { trainBump = true; setTimeout(() => poleHit(n), 0); }
        else npc = { map: P.pos.map, id: r.npc, line: npcLine(n) };
      }
      // lên tầng tháp cũng như sang bản đồ mới: dừng đường đi đang chạy (B2)
      ok = r.ok && !P.battle && P.pos.map === mapBefore && (P.tower ? P.tower.floor : null) === floorBefore && !dialog && !npc && !trainBump;
      trainBump = false;
    } catch (e) {
      toast(e.msg, true);
    }
    busy = false;
    const newFloor = P && (P.tower ? P.tower.floor : null) !== floorBefore;
    if (!P || P.battle || P.pos.map !== mapBefore || newFloor || dialog || hadDialog || npc) { walk = null; render(); if (npc) $('#view').scrollTop = 0; } else refresh();
    return ok;
  }

  // Đi dần tới ô đích (hoặc đuổi theo con quái đã chạm vào), tính lại đường sau mỗi bước.
  // tầm đánh theo cánh (server tính, `P.view.reach`); đánh từ xa chỉ ở bản đồ chung (không tháp / phòng sự kiện)
  const myReach = () => (P && P.view && P.view.reach) || 1;
  // đánh từ xa ở mọi nơi có quái, kể cả Tháp / phòng sự kiện (server kiểm tầm)
  const canEngage = () => !!P;
  // Đi bộ mượt (DECISIONS "Đi bộ đi trước ở máy"): trước đây mỗi bước chờ server trả lời rồi mới đi bước sau, mạng trễ
  // (hay máy chậm) thì nhân vật đi – khựng – đi. Nay nhân vật đi đều nhịp WALK_MS ở máy (ô kế tiếp tính theo bản đồ),
  // gửi lệnh đi ngay không chờ, tối đa WALK_AHEAD lệnh chưa có trả lời. Server vẫn quyết định từng bước: bước nào bị từ
  // chối, gặp quái / NPC / cổng, hay server đặt chỗ khác thì dừng và lấy đúng chỗ của server.
  // đi trước tối đa 3 lệnh chưa trả lời (mạng di động giật một nhịp vẫn đi đều; server cho dồn 4 bước, `@step_burst`)
  const WALK_MS = 140, WALK_AHEAD = 3;
  // đếm để đo (e2e/perf_walk.mjs): bước đã gửi, bước server trả về chỗ khác chỗ đã đi trước (giật lùi)
  const walkStats = { sent: 0, off: 0, offWhy: {} };
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  async function walkStep(dir, me) {
    const mapBefore = P.pos.map, floorBefore = P.tower ? P.tower.floor : null;
    let r;
    try {
      r = await Net.send({ act: 'move', dir, confirm: true });
    } catch (e) {
      me.pending--;
      if (walk === me) { walk = null; toast(e.msg, true); }
      if (!me.pending) busy = false;
      return false;
    }
    me.pending--;
    const exp = me.expect.shift();
    const live = walk === me;
    P = r.player;
    // còn lệnh đi chưa có trả lời: giữ chỗ đã đi trước ở máy (trả lời này là chỗ cũ hơn)
    const sameSpot = exp && P.pos.x === exp.x && P.pos.y === exp.y;
    walkStats.sent++;
    if (!sameSpot) { walkStats.off++; const k = P.battle ? 'battle' : r.ok ? 'moved-elsewhere' : (r.msg || 'refused'); walkStats.offWhy[k] = (walkStats.offWhy[k] || 0) + 1; }
    if (live && me.pending > 0 && sameSpot) P.pos = { ...P.pos, x: me.at.x, y: me.at.y };
    if (!me.pending) busy = false;
    // trả lời của lệnh đã gửi sau khi dừng (vd đang trong trận): chỉ lấy trạng thái, không báo lỗi
    if (!live && !r.ok) { refresh(); return false; }
    if (r.msg) result(r);
    if (r.gather) Sound.play('gather');
    else if (P.battle) Sound.play('encounter');
    else if (P.pos.map !== mapBefore) Sound.play('portal');
    else if (r.msg && r.ok) Sound.play('notice');
    if (r.confirm === 'boss') dialog = { type: 'boss', dir, boss: r.boss };
    if (r.npc) {
      const n = WORLD.maps[P.pos.map].npcs.find((q) => q.id === r.npc);
      if (n.role === 'training_dummy') setTimeout(() => trainHit(n), 0);
      else if (n.role === 'pole_guard') setTimeout(() => poleHit(n), 0);
      else npc = { map: P.pos.map, id: r.npc, line: npcLine(n) };
    }
    const newFloor = (P.tower ? P.tower.floor : null) !== floorBefore;
    const ok = r.ok && sameSpot && !P.battle && P.pos.map === mapBefore && !newFloor && !dialog && !npc;
    if (!ok) {
      if (walk === me) walk = null;
      if (me.pending) busy = true; // còn lệnh đã gửi: chờ trả lời hết rồi mới nhận trạng thái đẩy về
      render();
      if (npc) $('#view').scrollTop = 0;
    } else refresh();
    return ok;
  }

  async function walkTo(x, y) {
    const target = Map_.monsterAt(x, y);
    if (!target) Map_.mark(x, y);
    const me = { x, y, monster: target ? target.id : null, id: Symbol('walk'), pending: 0, expect: [], at: null };
    walk = me;
    if (busy || !P || P.battle) { if (walk === me) walk = null; return; }
    if (fishing) { stopFishing(); toast('Bạn đã thu cần.'); }
    if (kite) { stopKite(); toast('Bạn đã thu diều.'); redrawKite(); }
    dialog = null;
    // B2: trong tháp, lên tầng vẫn là bản đồ `tower`; tầng đổi thì dừng (không đi tiếp tới cùng toạ độ ở tầng mới)
    const floor0 = P.tower ? P.tower.floor : null;
    const flight = [];
    let next = performance.now();
    for (let i = 0; i < 200 && walk === me && P && !P.battle && (P.tower ? P.tower.floor : null) === floor0; i++) {
      if (me.monster != null) {
        const q = Map_.monsterById(me.monster);
        if (!q) break;
        me.x = q.x; me.y = q.y;
        // trong tầm cánh (không cánh: sát bên; cánh cấp 1 / 2 / 3 = 3 / 5 / 8 ô): đánh luôn, không chạy tới ô quái
        if (canEngage() && Math.max(Math.abs(q.x - P.pos.x), Math.abs(q.y - P.pos.y)) <= myReach()) {
          // chờ các bước đã gửi xong, đứng đúng chỗ server rồi mới đánh
          if (!(await Promise.all(flight)).every(Boolean) || walk !== me) break;
          flight.length = 0;
          await step(null, true, { act: 'engage', x: q.x, y: q.y, confirm: true });
          break;
        }
      }
      const dir = Map_.nextStep(P, me.x, me.y);
      if (!dir) break;
      const [dx, dy] = window.HLLogic.DIRS[dir];
      me.at = { x: P.pos.x + dx, y: P.pos.y + dy };
      me.expect.push(me.at);
      me.pending++;
      busy = true;
      // đi trước ở máy: bản đồ vẽ nhân vật trượt sang ô mới ngay
      P.pos = { ...P.pos, x: me.at.x, y: me.at.y };
      Map_.draw();
      flight.push(walkStep(dir, me));
      // tối đa WALK_AHEAD lệnh chưa trả lời: chờ lệnh cũ nhất
      if (flight.length >= WALK_AHEAD && !(await flight.shift())) break;
      next += WALK_MS;
      const wait = next - performance.now();
      if (wait > 0) await sleep(wait); else next = performance.now();
    }
    await Promise.all(flight);
    if (walk === me) walk = null;
  }

  const TAB_KEY = { hero: 'C', bag: 'I', map: 'M' };
  // Chuyển tab (nút thanh tab và phím tắt dùng chung)
  function goTab(id) {
    // tên tab cũ (Nhiệm vụ, Khác, Quản trị) giờ là mục trong Menu
    const sec = { quests: 'quests', misc: null, admin: 'admin' };
    if (id in sec) { menuSec = sec[id]; id = 'menu'; } else if (id === 'menu' && tab !== 'menu') menuSec = null;
    tab = id; profileUi = { open: false, info: null }; mail.open = false; notes.open = false; guildUi.open = false; friendsUi.open = false;
    stopFishing();
    render(); $('#view').scrollTop = 0;
  }

  // Phím tắt (như MU Web): C Nhân vật, I Túi đồ, M Bản đồ (bấm lại phím của tab đang mở thì về Bản đồ),
  // Q uống bình máu (trong trận: nút Uống máu), Enter gõ chat, Esc đóng bảng đang mở / về Bản đồ.
  // Không chạy khi đang gõ chữ hoặc giữ Ctrl / Alt / Cmd.
  // M: bảng chọn bản đồ (Phase 15a); bấm lại M thì về Bản đồ
  const HOTKEY_TAB = { c: 'hero', i: 'bag', m: 'travel' };
  function hotkeyPotion() {
    if (P.battle) {
      const b = document.querySelector('[data-act="potion"]');
      if (b && !b.disabled) sendCommand({ act: 'potion' }); else toast('Không uống máu được lúc này.', true);
      return;
    }
    if (P.hp >= P.view.derived.maxHp) { toast('Máu đang đầy.'); return; }
    // bình nhỏ nhất đang có (như MU: lấy stack đầu tiên của loại bình)
    const id = Object.keys(ITEMS).find((k) => ITEMS[k].heal && P.inv[k] > 0);
    if (id) sendCommand({ act: 'use', id }); else toast('Hết bình máu. Mua ở Bà Lang trong Làng.', true);
  }
  function hotkeyEscape() {
    if (chatOpen) { toggleChat(false); return true; }
    if (tipAt) { hideTip(); return true; }
    if (npc) { npc = null; market.data = null; render(); return true; }
    if (dialog) { dialog = null; render(); return true; }
    if (mail.open || notes.open || guildUi.open || friendsUi.open) { mail.open = false; notes.open = false; guildUi.open = false; friendsUi.open = false; render(); return true; }
    if (!P.battle && tab !== 'map') { goTab('map'); return true; }
    return false;
  }

  function onKey(e) {
    if ((window.TL && window.TL.isOpen()) || (window.XD && window.XD.isOpen()) || (window.BC && window.BC.isOpen()) || (window.LT && window.LT.isOpen())) return;
    if (!P || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape') { if (hotkeyEscape()) e.preventDefault(); return; }
    // hàng bấm được bằng bàn phím (vd. món ép đồ mở chi tiết)
    if ((k === 'Enter' || k === ' ') && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); return; }
    if (k === 'q') { e.preventDefault(); hotkeyPotion(); return; }
    if (P.battle) return;
    if (e.key === 'Tab' && !P.battle) { e.preventDefault(); goTab(tab === 'menu' ? 'map' : 'menu'); return; }
    if (HOTKEY_TAB[k]) { e.preventDefault(); goTab(tab === HOTKEY_TAB[k] ? 'map' : HOTKEY_TAB[k]); return; }
    if (k === 'Enter' && tab === 'map' && !npc) { e.preventDefault(); toggleChat(true); return; }
    if (tab !== 'map') return;
    if (npc) return;
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[e.key];
    if (!dir) return;
    e.preventDefault();
    walk = null;
    step(dir);
  }

  function onMapTap(e) {
    if (e.target.id !== 'map-canvas' || !P || P.battle) return;
    const [x, y] = Map_.tileFromEvent(e);
    // người chơi khác ở ô bấm: một người → menu của người đó; nhiều người (hoặc có cả quái) → bảng chọn
    const ppl = Map_.playersNear(x, y);
    // B1 / D3 (DECISIONS "Sự kiện, đấu trường, chiến bang trực quan"): đang hỗn chiến (Hỗn Chiến Thành) / Công Thành
    // Chiến thì chạm người đánh được là đồ sát ngay, không mở menu (Công Thành: ưu tiên người bang đang giữ Vương Miện)
    const foes = ppl.filter((o) => warFoe(o) && !slayWhy(o));
    if (foes.length) {
      const hold = P.view.cs && P.view.cs.holder && P.view.cs.holder.tag;
      foes.sort((a, b) => (b.tag === hold) - (a.tag === hold));
      pickSlay(foes[0].id);
      return;
    }
    if (ppl.length) {
      const mob = Map_.monsterAt(x, y);
      pickUi = { x, y, people: ppl.map((o) => o.id), mob: mob ? { name: mob.name || mob.kind, x, y } : null, sel: ppl.length === 1 && !mob ? ppl[0].id : null };
      render();
      return;
    }
    // Võ Đường: chạm hình nhân / bao cát là đánh
    const tn = trainNpcAt(x, y);
    if (tn) { trainHit(tn); return; }
    const pg = poleNpcAt(x, y);
    if (pg) { poleHit(pg); return; }
    // Đồi Sáo Diều: chạm khoảng trời thả diều / giữ dây, chạm Mảnh Sao đi tới nhặt
    if (kiteTap(x, y)) return;
    // chạm vào mặt nước: thả câu (phao rơi đúng ô đó), đang câu thì giật cần
    const m = WORLD.maps[P.pos.map], water = WORLD.water || ['~'];
    if (m && water.includes((m.tiles[y] || '')[x]) && P.pos.map !== 'tower') {
      if (fishing) { reelIn(); return; }
      if (nearWater() && Math.max(Math.abs(x - P.pos.x), Math.abs(y - P.pos.y)) <= 3) { castLine([x, y]); return; }
      toast('Đứng sát mép nước rồi chạm vào mặt nước để câu.');
      return;
    }
    walkTo(x, y);
  }

  function enter(r) {
    secQ = undefined; secForm = false;
    if (prefsIn(r)) return;
    if (r && r.select) { charSel = { del: null }; P = null; loading = false; busy = false; npc = null; dialog = null; render(); return; }
    charSel = null;
    // dữ liệu theo người (chợ, danh sách online, quản trị): đổi tài khoản / nhân vật trên cùng tab thì bỏ, khỏi hiện của người cũ
    resetPerUser();
    P = r ? r.player : null;
    if (r) { Map_.setUser(r.user_id); Net.userId = r.user_id; Net.isAdmin = r.admin; Net.role = r.role || 'player'; blocked = r.blocked || []; mail = { unread: r.mail || 0, list: null, open: false, filter: 'all' }; party = r.party || null; trade = r.trade || null; friendsUi = { open: false, data: null, chat: null, dm: r.dm || 0 }; notes.open = false; loadNotes(); Net.friends('list').then((d) => { friendsUi.data = d; friendsUi.dm = d.unread; refreshHud(); }).catch(() => {}); }
    tab = 'map';
    loading = false;
    render();
    // đang ngồi bàn bài (tải lại trang / ra app khác lâu): tự mở lại bàn, không cần bấm
    if (r && !r.select) loadEventsMenu(true);
    if (r && !r.select) { if (window.TL && TL.resume) TL.resume(); if (window.XD && XD.resume) XD.resume(); if (window.BC && BC.resume) BC.resume(); if (window.LT && LT.resume) LT.resume(); }
  }

  function resetPerUser() {
    market = { tab: 'buy', data: null, q: '', loading: false, kind: 'all', sort: 'new' };
    onlineList = null;
    adm = { reports: null, user: null, loading: false, audit: null, alog: null, glog: null, online: null };
  }

  // Quản trị → Đang online: tự cập nhật (mỗi ADM_ONLINE_MS khi đang mở tab, trang đang hiện), nút ↻ tải lại ngay;
  // chỉ vẽ lại khi danh sách đổi
  const ADM_ONLINE_MS = 5000;
  let admOnlineBusy = false;
  async function admOnline(force) {
    if ((admOnlineBusy && !force) || !Net.isAdmin) return;
    admOnlineBusy = true;
    try {
      const r = await Net.admin('online', {});
      const changed = JSON.stringify(r.online) !== JSON.stringify(adm.online);
      adm.online = r.online;
      // chỉ thay thẻ "Đang online": vẽ lại cả trang làm các form quản trị đang nhập dở về mặc định
      const card = changed && onMenu('admin') && document.getElementById('adm-online');
      if (card) card.outerHTML = viewAdmOnline();
      else if (changed && onMenu('admin')) render();
    } catch (e) { /* lần sau thử lại */ }
    admOnlineBusy = false;
  }
  setInterval(() => { if (P && onMenu('admin') && document.visibilityState === 'visible') admOnline(); }, ADM_ONLINE_MS);

  // người trên bản đồ hết 🛡 bảo vệ / tên đỏ (map.js đếm ngược): vẽ lại tab Quanh đây / bảng chọn để nút Đồ sát sáng lại
  window.addEventListener('hl-players-changed', () => { if (P && (tab === 'people' || pickUi)) render(); });

  function logout() {
    Net.logout();
    resetPerUser();
    P = null;
    charSel = null;
    npc = null; dialog = null; pwForm = false;
    render();
  }

  // 3 nút trên cùng (Bạn bè, Thông báo, Hộp thư): mở bảng này thì đóng bảng kia (màn hình chỉ hiện một bảng)
  const closeCasino = () => ['TL', 'XD', 'BC', 'LT'].forEach((k) => { if (window[k] && window[k].close) window[k].close(); });
  // chiều cao thanh tab cho lớp phủ Sòng bài (CSS `--tabs-h`)
  function syncTabsH() {
    const tb = $('#tabs');
    document.documentElement.style.setProperty('--tabs-h', `${tb && !tb.hidden ? tb.offsetHeight : 0}px`);
  }
  window.addEventListener('resize', syncTabsH);
  const hudClose = () => { friendsUi.open = false; notes.open = false; mail.open = false; };
  function onClick(e) {
    const t = e.target.closest('button, [role="button"][data-act]');
    if (!t) return;
    if (t.dataset.cls) { pickCls = t.dataset.cls; document.querySelectorAll('.class-opt').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cls === pickCls)); return; }
    // B7: Sòng bài (lớp phủ) chừa thanh tab; bấm tab là đóng sòng rồi sang tab đó (DECISIONS "Giao diện B1–B8")
    if (t.dataset.tab && document.body.classList.contains('tl-on')) { closeCasino(); goTab(t.dataset.tab); return; }
    // V4: bấm lại icon dock đang mở thì đóng, về Bản đồ
    if (t.dataset.tab) { const open = tab === t.dataset.tab && t.dataset.tab !== 'map' && !profileUi.open && !mail.open && !notes.open && !guildUi.open && !friendsUi.open; goTab(open ? 'map' : t.dataset.tab); return; }
    // Tiến Lên (Phase 17) mở lớp phủ riêng (tienlen.js), không phải một mục Menu
    if (t.dataset.menu === 'tienlen') { window.TL.open(); return; }
    if (t.dataset.menu) { menuSec = t.dataset.menu; render(); $('#view').scrollTop = 0; if (menuSec === 'admin' && adm.reports == null && !adm.loading) loadReports(); return; }
    if (t.dataset.auth) { authMode = t.dataset.auth; if (authMode === 'forgot') fg = { user: '', q: null, admin: false }; render(); return; }
    if (t.dataset.boardCls !== undefined) { board.cls = t.dataset.boardCls || null; const el = $('#board'); if (el) el.outerHTML = viewBoard(); return; }
    if (t.dataset.board) { board.kind = t.dataset.board; const el = $('#board'); if (el) el.outerHTML = viewBoard(); loadBoard(); return; }
    if (t.dataset.move) { walk = null; step(t.dataset.move); return; }
    const act = t.dataset.act;
    if (act === 'map-zoom') { setPref('hl-zoom', pref('hl-zoom', '0') === '1' ? '0' : '1'); t.classList.toggle('on'); t.setAttribute('aria-pressed', t.classList.contains('on')); Map_.draw(); return; }
    if (act === 'theme') { setPref('hl-theme', t.dataset.theme); render(); return; }
    if (act === 'icon-set') { setPref('hl-icons', t.dataset.set); render(); return; }
    if (act === 'loot-filter') { const f = (P.view.autoCfg || {}).filter || {}; sendCommand({ act: 'loot_filter', on: f.on !== true, keep: Array.isArray(f.keep) ? f.keep : (AUTO.keep_default || []) }); return; }
    if (act === 'ev-alert') { setPref('hl-ev-alert', evAlertOn() ? '0' : '1'); evBanner(null); render(); return; }
    if (act === 'ev-go') { evBanner(null); goEvent(t.dataset.id); return; }
    if (act === 'ev-alert-x') { evBanner(null); return; }
    if (act === 'ev-hist') { evHist.open = !evHist.open; if (evHist.open) { evHist.list = null; loadEvHistory(); } refresh(); return; }
    if (act === 'ev-open') { goTab('menu'); menuSec = 'events'; loadEventsMenu(true); render(); return; }
    if (act === 'mob-names') { setPref('hl-mobname', Map_.mobNames() ? '0' : '1'); render(); return; }
    if (act === 'doll-gear') { setPref('hl-doll-gear', window.Doll.gearOn() ? '0' : '1'); window.Doll.prefsChanged(); render(); return; }
    if (act === 'doll-anim') { setPref('hl-doll-anim', window.Doll.animOn() ? '0' : '1'); window.Doll.prefsChanged(); render(); return; }
    if (act === 'set-grp') { setPref('hl-setgrp', t.dataset.g); render(); return; }
    if (act === 'map-fx') { setPref('hl-fx', Map_.fxOn() ? '0' : '1'); render(); return; }
    if (act === 'auto-set') { autoUi.open = !autoUi.open; render(); return; }
    if (act === 'auto-reset') { Object.assign(autoUi, autoDefaults()); saveAutoUi(); render(); return; }
    // Tứ Cực
    if (act === 'pole-again') { sendCommand({ act: 'leave' }).then(() => sendCommand({ act: 'pole_challenge' })).then(() => loadPoles(true)); return; }
    if (act === 'pole-charm') { sendCommand({ act: 'pole_charm' }); return; }
    if (act === 'pole-borrow' || act === 'pole-unborrow') { sendCommand({ act: act.replace('-', '_') }).then(() => loadPoles(true)); return; }
    if (act === 'pole-reinforce' || act === 'pole-refresh' || act === 'pole-leave') { sendCommand({ act: act.replace('-', '_') }).then(() => loadPoles(true)); return; }
    if (act === 'pole-shop') { sendCommand(t.dataset.n ? { act: 'pole_shop', id: t.dataset.id, n: +t.dataset.n } : { act: 'pole_shop', id: t.dataset.id }); return; }
    if (act === 'pole-convert') { sendCommand({ act: 'pole_convert' }); return; }
    // Võ Đường
    if (act === 'train-enter') { sendCommand({ act: 'train_enter' }); return; }
    if (act === 'train-start' || act === 'train-again') {
      const tr = P.battle && P.battle.encounter && P.battle.encounter.training;
      const foe = act === 'train-again' && tr ? tr.foe : t.dataset.foe;
      const c = act === 'train-again' && tr ? tr : trainFoeCfg(['self', 'custom'].includes(foe) ? 'dk' : foe);
      const go = () => sendCommand({ act: 'train_start', foe, k: c.k, mode: c.mode, back: c.back });
      if (act === 'train-again') sendCommand({ act: 'leave' }).then(go); else go();
      return;
    }
    if (act === 'train-other') {
      sendCommand({ act: 'leave' }).then(() => { npc = null; tab = 'map'; render(); });
      return;
    }
    if (act === 'auto-on') { autoUi.open = false; sendCommand({ act: 'auto', on: true, target: autoUi.target, hp: +autoUi.hp, mp: +autoUi.mp, loot: autoUi.loot, keep: autoUi.keep, range: +autoUi.range, skills: autoUi.skills }); return; }
    if (act === 'auto-off') { sendCommand({ act: 'auto', on: false }); return; }
    if (act === 'auto-toggle') { if (P.auto) sendCommand({ act: 'auto', on: false }); else { autoUi.open = false; sendCommand({ act: 'auto', on: true, target: autoUi.target, hp: +autoUi.hp, mp: +autoUi.mp, loot: autoUi.loot, keep: autoUi.keep, range: +autoUi.range, skills: autoUi.skills }); } return; }
    if (act === 'auto-save') { saveAutoUi(); sendCommand({ act: 'auto_save', target: autoUi.target, hp: +autoUi.hp, mp: +autoUi.mp, loot: autoUi.loot, keep: autoUi.keep, range: +autoUi.range, skills: autoUi.skills }); return; }
    if (act === 'quick-save') {
      const steps = comboEdit || comboSteps();
      comboEdit = null; saveAutoUi();
      (async () => { await sendCommand({ act: 'combo_set', steps }); await sendCommand({ act: 'auto_save', hp: +autoUi.hp, mp: +autoUi.mp }); toast('Đã lưu cài đặt đánh nhanh.'); })();
      return;
    }
    if (act === 'quick-toggle') { modeMenu = !modeMenu; render(); return; }
    if (act === 'fight-mode') { modeMenu = false; sendCommand({ act: 'fight_mode', mode: t.dataset.mode }); return; }
    if (act === 'quick-manual') { sendCommand({ act: 'quick_manual' }); return; }
    if (act === 'duel-op') {
      const op = t.dataset.op;
      if (op !== 'invite') dialog = null;
      if (op === 'invite') { pickUi = null; profileUi = { open: false, info: null }; if (dialog && dialog.type === 'player') dialog = null; }
      Net.duel(op, op === 'invite' ? { uid: +t.dataset.uid } : {}).then((r) => { if (r.msg) toast(r.msg); render(); }, (e) => { toast(e.msg, true); render(); });
      render();
      return;
    }
    if (act === 'quick-filter') { tab = 'menu'; menuSec = 'settings'; render(); const c = $('#loot-filter-card'); if (c) c.scrollIntoView({ block: 'start' }); return; }
    if (act === 'quick-log') { quickLogOpen = !quickLogOpen; render(); return; }
    if (act === 'quick-combo') { tab = 'menu'; menuSec = 'skills'; render(); const c = $('#combo-card'); if (c) c.scrollIntoView({ block: 'start' }); return; }
    if (act === 'combo-add') { const st = (comboEdit || comboSteps()).slice(); if (st.length < QUICK.max_steps) st.push({ id: (mySkills()[0] || {}).id || 'attack', once: false }); comboEdit = st; render(); return; }
    if (act === 'combo-rm') { const st = (comboEdit || comboSteps()).slice(); st.splice(+t.dataset.i, 1); comboEdit = st; render(); return; }
    if (act === 'combo-up') { const st = (comboEdit || comboSteps()).slice(), i = +t.dataset.i; if (i > 0) [st[i - 1], st[i]] = [st[i], st[i - 1]]; comboEdit = st; render(); return; }
    // điền lại theo bộ kỹ năng (ô 1 → ô 5) để sửa; bấm Lưu combo mới lưu
    if (act === 'combo-reset') { comboEdit = setSteps(); render(); return; }
    if (act === 'combo-save') { const steps = comboEdit || []; comboEdit = null; sendCommand({ act: 'combo_set', steps }); return; }
    if (act === 'lang') { if (window.I18N && t.dataset.lang !== window.I18N.lang) window.I18N.set(t.dataset.lang); return; }
    if (act === 'logout') return logout();
    if (act === 'char-enter') return charGo(Net.enterChar(+t.dataset.cid));
    if (act === 'char-new') return charGo(Net.newChar());
    if (act === 'char-switch') return charGo(Net.toSelect());
    if (act === 'char-del') { charSel.del = charSel.del === +t.dataset.cid ? null : +t.dataset.cid; render(); return; }
    if (act === 'char-del-cancel') { charSel.del = null; render(); return; }
    if (act === 'pw-toggle') { pwForm = !pwForm; render(); return; }
    if (act === 'fg-admin') { fg = Object.assign({}, fg, { admin: true }); render(); return; }
    if (act === 'sq-toggle') { secForm = !secForm; render(); return; }
    if (t.dataset.adm) { onAdmin(t); return; }
    if (t.dataset.chat) { chatMenu = chatMenu === +t.dataset.chat ? null : +t.dataset.chat; const log = $('#chat-log'); if (log) log.innerHTML = chats.map(ovLine).join(''); return; }
    if (act === 'chat-report') { Net.report(+t.dataset.id).then(() => toast('Đã gửi báo cáo. Cảm ơn bạn.')).catch((e) => toast(e.msg, true)); chatMenu = null; return; }
    if (act === 'chat-block' || act === 'unblock') {
      const uid = +t.dataset.uid;
      (act === 'unblock' ? Net.unblock(uid) : Net.block(uid)).then((r) => {
        blocked = r.blocked;
        if (act === 'chat-block') { chats = chats.filter((m) => m.uid !== uid); toast('Đã chặn. Bạn sẽ không thấy chat của người này.'); }
        chatMenu = null;
        render();
      }).catch((e) => toast(e.msg, true));
      return;
    }
    if (act === 'logout-all') {
      Net.logoutAll().then(() => { P = null; render(); toast('Đã đăng xuất mọi thiết bị.'); }).catch((err) => toast(err.msg, true));
      return;
    }
    if (!act || !P) return;
    if (act === 'rebirth-ask' || act === 'rebirth-cancel') { confirmRebirth = act === 'rebirth-ask'; render(); return; }
    if (act === 'dialog-close') { dialog = null; render(); return; }
    if (act === 'noop') return;
    if (act === 'alloc-add') { allocAdd(t.dataset.stat); return; }
    if (act === 'loot-tip') {
      if (tipAt && tipAt.id === t.dataset.id) hideTip(); else showTip({ id: t.dataset.id, loot: +t.dataset.n || 1, x: e.clientX, y: e.clientY });
      return;
    }
    if (act === 'mg-helm') { toast(MG_HELM_TIP); return; }
    if (act === 'events-reload') { loadEventsMenu(true); return; }
    if (act === 'ev-help') { evMenu.open = evMenu.open === t.dataset.id ? null : t.dataset.id; refresh(); return; }
    if (act === 'bag-tip' || act === 'slot-tip') {
      const same = tipAt && (act === 'bag-tip' ? tipAt.id === t.dataset.id : tipAt.slot === t.dataset.slot);
      if (same) hideTip(); else showTip(act === 'bag-tip' ? { id: t.dataset.id, x: e.clientX, y: e.clientY } : { slot: t.dataset.slot, x: e.clientX, y: e.clientY });
      return;
    }
    if (act === 'trade-op' && pickUi) pickUi = null;
    if (act === 'trade-op') { const d = t.dataset; tradeOp(d.op, d.uid ? { uid: +d.uid } : {}); return; }
    // hồ sơ → 🗡 Đồ sát: như Quanh đây (cùng bản đồ: trong tầm thì đánh, xa thì sang bản đồ chạy tới rồi đánh)
    if (act === 'slay') {
      const u = +t.dataset.uid;
      if (P && pickPerson(u)) { profileUi = { open: false, info: null }; pickSlay(u); } else slay(u);
      return;
    }
    if (act === 'trade-rm') {
      const d = t.dataset;
      tradeOffer((o) => { if (d.kind === 'item') delete o.items[d.id]; else if (d.kind === 'gear') o.gear = o.gear.filter((u) => u !== d.id); else o.gold = 0; });
      return;
    }
    if (act === 'market-tab') { market.tab = t.dataset.tab2; render(); return; }
    if (act === 'market-reload') { market.data = null; render(); return; }
    if (act === 'party-invite') { partyOp('invite', { uid: +t.dataset.uid }); return; }
    if (act === 'party-accept') { partyOp('accept'); return; }
    if (act === 'party-decline') { partyOp('decline'); return; }
    if (act === 'party-leave') { partyOpen = false; partyOp('leave'); return; }
    if (act === 'party-view') { partyOpen = !partyOpen; const el = $('#party-card'); if (el) el.outerHTML = viewParty(); return; }
    if (act === 'party-kick') { partyOp('kick', { uid: +t.dataset.uid }); return; }
    if (act === 'npc-close') { npc = null; market.data = null; render(); return; }
    if (act === 'tl-open') { window.TL.open(); return; }
    if (act === 'tl-shop') { window.TL.shop(); return; }
    if (act === 'tl-join') { friendsUi.open = false; window.TL.join(t.dataset.id); return; }
    if (act === 'xd-join') { friendsUi.open = false; window.XD.openJoin(t.dataset.id); return; }
    if (act === 'friends-open') { const on = !friendsUi.open; hudClose(); friendsUi.open = on; friendsUi.chat = null; friendsUi.confirm = null; walk = null; render(); $('#view').scrollTop = 0; if (friendsUi.open) loadFriends(); return; }
    if (act === 'friends-close') { friendsUi.open = false; friendsUi.chat = null; render(); return; }
    if (act === 'friend-op') { friendsUi.confirm = null; friendOp(t.dataset.op, { uid: +t.dataset.uid }); return; }
    if (act === 'friend-ask') { friendsUi.confirm = +t.dataset.uid; render(); return; }
    if (act === 'dm-open') { openChat(+t.dataset.uid); return; }
    if (act === 'dm-back') { friendsUi.chat = null; loadFriends(); return; }
    if (act === 'friends-tab') { friendsUi.tab = t.dataset.ftab; render(); return; }
    if (act === 'dm-del') {
      Net.dm('delete', { id: +t.dataset.id }).then(() => { if (friendsUi.chat) openChat(friendsUi.chat.uid); }, (e) => toast(e.msg, true));
      return;
    }
    if (act === 'dm-clear') {
      if (!confirm('Xóa cả cuộc trò chuyện (cho cả hai bên)?')) return;
      const u = +t.dataset.uid;
      Net.dm('clear', { uid: u }).then((r) => { toast(r.msg); if (friendsUi.chat && friendsUi.chat.uid === u) openChat(u); else loadFriends(); }, (e) => toast(e.msg, true));
      return;
    }
    if (act === 'chat-open') { toggleChat(!chatOpen); return; }
    // Tết: chèn biểu tượng vào ô chat; thiệp chúc Tết cho bạn bè
    if (act === 'chat-emo') { const ci = $('#chat-input'); if (ci) { ci.value += t.dataset.e; chatDraft = ci.value; ci.focus(); } return; }
    if (act === 'tet-card') { const u = +t.dataset.uid; tetCardFor = tetCardFor === u ? null : u; tetCardSel = { card: null, wish: 0 }; render(); return; }
    if (act === 'tet-card-pick') { tetCardSel.card = t.dataset.card; const w = $('#tet-card-wish'); if (w) tetCardSel.wish = +w.value; render(); return; }
    if (act === 'tet-card-send') {
      const T = (window.TetFx && window.TetFx.info) || {}, w = $('#tet-card-wish');
      const card = tetCardSel.card || ((T.cards || [])[0] || {}).id;
      Net.tetCard(+t.dataset.uid, card, w ? +w.value : 0).then((r) => { toast(r.msg || 'Đã gửi thiệp.'); tetCardFor = null; render(); }, (e) => toast(e.msg, true));
      return;
    }
    if (act === 'chat-wide') { chatWide = !chatWide; const ov = $('#chat-ov'); if (ov) ov.classList.toggle('open', chatOpen || chatWide); if (chatWide) { const log = $('#chat-log'); if (log) log.scrollTop = log.scrollHeight; } return; }
    if (act === 'menu-back') { menuSec = null; render(); return; }
    if (act === 'pet-slot') { goTab('menu'); menuSec = 'pets'; render(); return; }
    if (act === 'travel') { travelTo(t.dataset.to); return; }
    if (act === 'lib-tab') { libUi = { tab: t.dataset.tab2, q: libUi.q, open: null }; render(); return; }
    if (act === 'lib-open') { libUi.open = libUi.open === t.dataset.key ? null : t.dataset.key; libRefresh(); return; }
    if (act === 'lib-go') { libUi = { tab: t.dataset.tab2, q: t.dataset.q, open: null }; const one = LIB[libUi.tab].filter((x) => L.nameMatch([x.name], libUi.q)); if (one.length === 1) libUi.open = { maps: 'map:', monsters: 'mon:', items: 'item:' }[libUi.tab] + one[0].id; render(); return; }
    if (act === 'profile') { pickUi = null; openPlayer({ id: +t.dataset.uid }); return; }
    if (act === 'people-tab') { peopleTab = t.dataset.t; if (peopleTab === 'online') loadOnline(true); render(); return; }
    if (act === 'people-reload') { loadOnline(true); return; }
    if (act === 'pick-close') { pickUi = null; render(); return; }
    if (act === 'pick-sel') { if (pickUi) pickUi.sel = +t.dataset.uid; render(); return; }
    if (act === 'pick-mob') { const m = pickUi && pickUi.mob; pickUi = null; render(); if (m) walkTo(m.x, m.y); return; }
    if (act === 'pick-slay') { pickSlay(+t.dataset.uid); return; }
    if (act === 'bm-go') { travelTo(RULES.bloodMoon.map); return; }
    if (act === 'bm-top') { bmOpen = !bmOpen; drawBloodChip(); return; }
    if (act === 'people-pin') { Map_.pin(+t.dataset.uid); goTab('map'); return; }
    if (act === 'players-mode') { setPref('hl-players', t.dataset.mode); render(); return; }
    if (act === 'skill-pick-open') { skillPick = (P.view.skillSet || []).slice(); render(); return; }
    if (act === 'skill-pick-close') { skillPick = null; render(); return; }
    if (act === 'skill-pick') {
      const id = t.dataset.id, i = skillPick.indexOf(id), max = (RULES.towerSkills || {}).loadout || 4;
      if (i >= 0) skillPick.splice(i, 1); else if (skillPick.length < max) skillPick.push(id); else toast(`Tối đa ${max} kỹ năng.`, true);
      render(); return;
    }
    if (act === 'skill-pick-save') { const ids = skillPick; skillPick = null; sendCommand({ act: 'skill_set', ids }); return; }
    if (act === 'gift-add') { giftAdd(t); return; }
    if (act === 'gift-rm') { giftRm(t); return; }
    if (act === 'gift-log') { loadGiftLog(); return; }
    if (act === 'prof-tip') {
      const g = profileUi.info && profileUi.info.profile.equip[+t.dataset.i];
      if (g) showTip({ view: { it: g.item || ITEMS[g.id], up: g.up }, x: e.clientX, y: e.clientY });
      return;
    }
    if (act === 'profile-close') { profileUi = { open: false, info: null }; render(); return; }
    // rời hồ sơ khi vào trận
    if (profileUi.open && act === 'pvp_challenge') profileUi = { open: false, info: null };
    if (act === 'notes-open') { const on = !notes.open; hudClose(); notes.open = on; walk = null; if (notes.open) { notes.list.forEach((n) => { n.read = true; }); saveNotes(); } render(); $('#view').scrollTop = 0; return; }
    if (act === 'notes-close') { notes.open = false; render(); return; }
    if (act === 'notes-clear') { notes.list = []; saveNotes(); render(); return; }
    if (act === 'mail-open') { const on = !mail.open; hudClose(); mail.open = on; walk = null; render(); $('#view').scrollTop = 0; if (mail.open) loadMail(); return; }
    if (act === 'mail-close') { mail.open = false; render(); return; }
    if (act === 'fish-cast') { walk = null; castLine(); return; }
    if (act === 'sound-toggle') { Sound.toggle(); render(); return; }
    if (act === 'music-toggle') { Sound.toggleMusic(); render(); return; }
    if (act === 'bestiary-toggle') { bestiaryOpen = !bestiaryOpen; render(); return; }
    if (act === 'guild-open') { guildUi.open = true; guildUi.list = null; guildUi.info = null; render(); $('#view').scrollTop = 0; loadGuild(); return; }
    if (act === 'guild-close') { guildUi.open = false; guildUi.confirm = null; render(); return; }
    if (act === 'guild-ask') { guildUi.confirm = { op: t.dataset.op, uid: t.dataset.uid ? +t.dataset.uid : null, label: t.dataset.label }; render(); return; }
    if (act === 'guild-confirm-no') { guildUi.confirm = null; render(); return; }
    if (act === 'mail-filter') { mail.filter = t.dataset.f; render(); return; }
    if (act === 'mail-delete-read') { if (confirm('Xóa mọi thư đã đọc?')) loadMail('delete_read'); return; }
    if (act === 'guild-war-surrender') { if (confirm('Đầu hàng? Bang địch thắng trận chiến này.')) guildOp('war_surrender'); return; }
    if (act === 'guild-op') { const d = t.dataset; guildOp(d.op, Object.assign({}, d.id ? { id: +d.id } : {}, d.uid ? { uid: +d.uid } : {})); return; }
    if (act === 'chat-to') { const ch = chatChannels(); chatTo = ch[(ch.indexOf(chatTo) + 1) % ch.length]; const f = $('#chat-form'); if (f) f.outerHTML = viewChat().match(/<form id="chat-form"[\s\S]*<\/form>/)[0]; return; }
    if (act === 'fish-reel') { reelIn(); return; }
    if (act === 'kite-fly') { walk = null; flyKite(); return; }
    if (act === 'kite-hold') { holdKite(); return; }
    if (act === 'boss-yes') { const d = dialog; if (d) step(d.dir, true); return; }
    // ép bước có thể vỡ đồ / ghép mất đồ: hỏi lại trước
    if ((act === 'upgrade' || act === 'chaos_upgrade') && t.dataset.risk === 'destroy' && !confirm(`Ép ${t.dataset.name} thất bại sẽ VỠ món đồ. Vẫn ép?`)) return;
    if (act === 'forge-tab') { forgeTab = t.dataset.tab2; render(); return; }
    if (act === 'forge-more') { forgeOpen = forgeOpen === t.dataset.k ? null : t.dataset.k; render(); return; }
    if (act === 'npc-tab') {
      setPref(npcTabKey(t.dataset.npc), t.dataset.t);
      forgeOpen = null;
      render();
      // đang cuộn sâu: đưa đầu phần mới lên ngay dưới thanh tab
      const v = $('#view'), h = $('.npc-head');
      if (v && h) { const d = h.getBoundingClientRect().bottom - v.getBoundingClientRect().top; if (d < 0) v.scrollTop += d; }
      return;
    }
    if (act === 'stat-help') { statHelp = statHelp === t.dataset.k ? null : t.dataset.k; render(); return; }
    if (act === 'travel-seg') { travelSeg = t.dataset.seg; render(); return; }
    if (act === 'trader-buy') { sendCommand({ act: 'trader_buy', id: t.dataset.id }); return; }
    if (act === 'world-map') { travelSeg = 'world'; goTab('travel'); return; }
    if (act === 'mini-map') { setPref('hl-minimap', Map_.miniOn() ? '0' : '1'); render(); return; }
    if (act === 'goto-map') { travelTo(t.dataset.map); return; }
    if (act === 'self-name') { setPref('hl-selfname', Map_.selfNameOn() ? '0' : '1'); render(); return; }
    if (act === 'wide-ui') { setPref('hl-wide', wideOn() ? '0' : '1'); applyWide(); render(); return; }
    if (act === 'discard') {
      const max = +t.dataset.n || 1;
      let n = 1;
      if (max > 1) {
        const a = prompt(`Vứt bao nhiêu ${t.dataset.name}? (1–${max})`, String(max));
        if (a === null) return;
        n = Math.floor(+a);
        if (!(n >= 1 && n <= max)) { toast('Số lượng không hợp lệ.', true); return; }
      } else if (!confirm(`Vứt ${t.dataset.name}? Món đồ sẽ mất hẳn.`)) return;
      // hủy từ bảng đồ rơi sau trận (nút 🗑 hoặc bảng chi tiết mở từ đó): ghi để gạch ngang dòng
      if (t.closest('.loot') || (tipAt && tipAt.loot && tipAt.id === t.dataset.id)) lootGone.n[t.dataset.id] = (lootGone.n[t.dataset.id] || 0) + n;
      hideTip();
      sendCommand({ act: 'discard', id: t.dataset.id, n });
      return;
    }
    // đặt lại điểm miễn phí một lần (DECISIONS "Chí mạng chủ yếu từ đồ")
    if (act === 'respec') {
      if (!confirm('Đặt lại điểm miễn phí? Chỉ số về gốc của lớp, mọi điểm đã cộng trả về điểm tiềm năng để cộng lại. Chỉ được một lần.')) return;
      allocPending = {};
      sendCommand({ act: 'respec' });
      return;
    }
    if (act === 'chaos' && t.dataset.gear && !t.dataset.keep && !confirm(`Ghép thất bại sẽ mất ${itemOf(t.dataset.gear).name} +${upLevel(t.dataset.gear)} cùng nguyên liệu. Vẫn ghép?`)) return;
    sendCommand(command(act, t));
  }

  async function onAuth() {
    if (busy) return;
    const user = $('#auth-user').value.trim(), pass = $('#auth-pass').value;
    if (!user || !pass) { toast('Nhập tên đăng nhập và mật khẩu.', true); return; }
    busy = true;
    // phản hồi ngay khi bấm / Enter: khóa nút, đổi chữ (server cần một lúc để kiểm mật khẩu)
    const btn = $('#auth button[type="submit"]'), label = btn && btn.textContent;
    if (btn) { btn.disabled = true; btn.textContent = authMode === 'register' ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…'; }
    try {
      const reg = authMode === 'register';
      const sec = reg ? { question: $('#auth-q').value, answer: $('#auth-a').value } : null;
      if (reg && (!sec.question || !sec.answer.trim())) throw { msg: 'Chọn câu hỏi bảo mật và nhập câu trả lời.' };
      enter(await Net.login(user, pass, reg, sec));
      toast(authMode === 'register' ? 'Đã tạo tài khoản.' : `Xin chào ${Net.username}!`);
    } catch (err) {
      toast(err.msg, true);
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = label; }
    }
    busy = false;
  }

  async function onFgFind() {
    if (busy) return;
    const user = $('#fg-user').value.trim();
    if (!user) { toast('Nhập tên đăng nhập.', true); return; }
    busy = true;
    try {
      const r = await Net.securityQuestion(user);
      fg = { user, q: r.question || null, admin: !r.question };
    } catch (err) { toast(err.msg, true); }
    busy = false;
    render();
  }

  async function onRecover() {
    if (busy) return;
    const a = $('#rc-a').value, pass = $('#rc-pass').value;
    if (!a.trim() || !pass) { toast('Nhập câu trả lời và mật khẩu mới.', true); return; }
    busy = true;
    try {
      const j = await Net.recover(fg.user, a, pass);
      fg = { user: '', q: null, admin: false };
      authMode = 'login';
      busy = false;
      enter(j);
      toast('Đã đặt mật khẩu mới. Các thiết bị khác đã bị đăng xuất.');
      return;
    } catch (err) { toast(err.msg, true); }
    busy = false;
    render();
  }

  async function onSecurity() {
    if (busy) return;
    busy = true;
    try {
      const r = await Net.setSecurity($('#sq-cur').value, $('#sq-q').value, $('#sq-a').value);
      secQ = r.question;
      secForm = false;
      render();
      toast('Đã lưu câu hỏi bảo mật.');
    } catch (err) { toast(err.msg, true); }
    busy = false;
  }

  async function onForgot() {
    const user = $('#fg-user').value.trim(), contact = $('#fg-contact').value.trim();
    if (!user || !contact) { toast('Nhập tên đăng nhập và cách liên lạc.', true); return; }
    try {
      await Net.forgot(user, contact);
      authMode = 'login'; render();
      toast('Đã gửi yêu cầu. Quản trị viên sẽ liên lạc với bạn.');
    } catch (err) { toast(err.msg, true); }
  }

  async function onPassword() {
    if (busy) return;
    busy = true;
    try {
      const r = await Net.changePassword($('#pw-cur').value, $('#pw-new').value);
      P = r.player;
      pwForm = false;
      render();
      toast('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
    } catch (err) {
      toast(err.msg, true);
    }
    busy = false;
  }

  function onSubmit(e) {
    if (e.target.id === 'auth') { e.preventDefault(); onAuth(); return; }
    if (e.target.id === 'forgot') { e.preventDefault(); onForgot(); return; }
    if (e.target.id === 'fg-find') { e.preventDefault(); onFgFind(); return; }
    if (e.target.id === 'recover') { e.preventDefault(); onRecover(); return; }
    if (e.target.id === 'sq-form') { e.preventDefault(); onSecurity(); return; }
    if (e.target.id === 'pw-form') { e.preventDefault(); onPassword(); return; }
    if (e.target.id === 'chat-form') { e.preventDefault(); onChatSubmit(); return; }
    if (e.target.id === 'arena-find') {
      e.preventDefault();
      const q = $('#arena-q').value.trim();
      if (!q) { arenaFind = { q: '', found: null }; render(); return; }
      Net.arenaFind(q).then((r) => { arenaFind = { q, found: r.found }; render(); }).catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'adm-acc-search') {
      e.preventDefault();
      admAcc.q = $('#adm-acc-q').value; admAcc.bots = !!($('#adm-acc-bots') || {}).checked; admAcc.page = 1; admAcc.del = null;
      admAccLoad();
      return;
    }
    if (e.target.classList && e.target.classList.contains('adm-del-acc')) {
      e.preventDefault();
      Net.admin('delete_account', { uid: +e.target.dataset.uid, confirm: ($('#adm-del-confirm') || {}).value || '' })
        .then((r) => { toast(r.msg); admAcc.del = null; admAccLoad(); })
        .catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'pole-deputy') {
      e.preventDefault();
      sendCommand({ act: 'pole_deputy', name: (e.target.querySelector('input') || {}).value || '' }).then(() => loadPoles(true));
      return;
    }
    if (e.target.id === 'pole-motto') {
      e.preventDefault();
      sendCommand({ act: 'pole_motto', text: (e.target.querySelector('input') || {}).value || '' }).then(() => loadPoles(true));
      return;
    }
    if (e.target.id === 'adm-lookup') {
      e.preventDefault();
      Net.admin('lookup', { name: $('#adm-name').value }).then((r) => { adm.user = r.user; render(); }).catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'adm-maxb') { e.preventDefault(); if (adm.user && !(adm.maxb && adm.maxb.running)) maxBuild(adm.user, new FormData(e.target)); return; }
    if (e.target.id === 'adm-gift' || e.target.id === 'adm-gift-all') { e.preventDefault(); onGift(e.target); return; }
    if (e.target.classList.contains('adm-char')) { e.preventDefault(); onCharOp(e.target); return; }
    if (e.target.id === 'guild-create') {
      e.preventDefault();
      const f = new FormData(e.target);
      sendCommand({ act: 'guild_create', name: f.get('name'), tag: f.get('tag') }).then(() => { if (P && P.guild) loadGuild(); });
      return;
    }
    if (e.target.id === 'guild-war-form') {
      e.preventDefault();
      const tag = ($('#war-tag').value || '').trim().toUpperCase();
      if (tag) guildOp('war_declare', { tag });
      return;
    }
    if (e.target.id === 'guild-donate') {
      e.preventDefault();
      const amount = parseInt($('#donate-amount').value, 10);
      sendCommand({ act: 'guild_donate', amount: amount || 0 }).then(loadGuild);
      return;
    }
    if (e.target.id === 'friend-add') {
      e.preventDefault();
      const name = $('#friend-name').value.trim();
      if (name) friendOp('request', { name });
      return;
    }
    if (e.target.id === 'dm-form') {
      e.preventDefault();
      const input = $('#dm-input'), text = input.value.trim(), c = friendsUi.chat;
      if (!text || !c) return;
      input.value = '';
      Net.dm('send', { uid: c.uid, text }).catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'trade-add') {
      e.preventDefault();
      const f = new FormData(e.target), id = f.get('item');
      if (e.submitter && e.submitter.name === 'set') { tradeOffer((o) => { o.gold = Math.max(0, parseInt(f.get('gold'), 10) || 0); }); return; }
      if (!id) return;
      if (isGear(id)) tradeOffer((o) => { o.gear.push(id); });
      else tradeOffer((o) => { o.items[id] = (o.items[id] || 0) + Math.max(1, +f.get('count') || 1); });
      return;
    }
    if (e.target.id === 'market-search') { e.preventDefault(); market.q = $('#market-q').value.trim(); market.data = null; render(); return; }
    if (e.target.id === 'market-sell') {
      e.preventDefault();
      const f = new FormData(e.target);
      sendCommand({ act: 'market_sell', id: f.get('item'), count: +f.get('count') || 1, price: +f.get('price') || 0 })
        .then(() => { market.data = null; market.tab = 'mine'; render(); });
      return;
    }
    if (e.target.id === 'guild-search') { e.preventDefault(); guildUi.q = $('#guild-q').value.trim(); loadGuild(); return; }
    if (e.target.id === 'guild-settings') {
      e.preventDefault();
      const f = new FormData(e.target);
      guildOp('settings', { notice: f.get('notice') || '', open: f.get('open') === 'on' });
      return;
    }
    if (e.target.id === 'adm-note') {
      e.preventDefault();
      const uid = +e.target.dataset.uid, inp = $('#adm-note-text');
      Net.admin('note', { uid, text: inp.value }).then((r) => { admT.notes = { uid, list: r.notes }; inp.value = ''; toast(r.msg); render(); }).catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'adm-announce') {
      e.preventDefault();
      Net.admin('announce', { text: $('#adm-text').value }).then(() => { toast('Đã gửi thông báo.'); $('#adm-text').value = ''; }).catch((err) => toast(err.msg, true));
      return;
    }
    if (e.target.id === 'char-del-form') {
      e.preventDefault();
      const cid = +e.target.dataset.cid, name = $('#cd-name').value.trim(), pass = $('#cd-pass').value;
      busy = true; render();
      Net.deleteChar(cid, name, pass)
        .then((r) => { busy = false; charSel = { del: null }; toast(r.msg); render(); })
        .catch((err) => { busy = false; toast(err.msg, true); render(); });
      return;
    }
    if (e.target.id !== 'create') return;
    e.preventDefault();
    const name = $('#hero-name').value.trim();
    if (!name) { toast('Hãy đặt tên cho nhân vật.', true); return; }
    sendCommand({ act: 'create', name, cls: pickCls });
  }

  function start() {
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', onKey);
    // phần gập (<details data-fold>) giữ trạng thái mở qua các lần vẽ lại
    document.addEventListener('toggle', (e) => { const k = e.target.dataset && e.target.dataset.fold; if (k) { if (e.target.open) folds.add(k); else folds.delete(k); } }, true);
    document.addEventListener('pointerdown', (e) => { if (tipAt && !e.target.closest('#itemtip, [data-act="bag-tip"], [data-act="slot-tip"], [data-act="prof-tip"], [data-act="loot-tip"]')) hideTip(); });
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', () => { dragging = null; document.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); });
    document.addEventListener('pointerdown', onMapTap);
    window.addEventListener('resize', () => Map_.resize());
    Net.onPlayer((p) => {
      if (busy) return;
      // tự đánh / đánh chung: server đẩy trạng thái trận mới, suy ra hiệu ứng từ máu hai bên
      const ob = P && P.battle, nb = p && p.battle;
      const before = ob && nb && !ob.over && ob.monster.id === nb.monster.id ? snapBattle() : null;
      const old = P;
      P = p;
      // server chuyển sang bản đồ khác khi đang nói chuyện với NPC: vẽ lại để đóng hội thoại cũ
      if (npc && P && npc.map !== P.pos.map) render(); else refresh();
      celebrate(old, P);
      // ⚡ đánh trên bản đồ: hiệu ứng đã dựng ở `quickTrack` (bám vào bản đồ); thêm ở đây thì mỗi đòn / lần gục phát hai lần
      if (before && !mapFight() && (before.mHp !== nb.monster.hp || before.pHp !== battleHp() || nb.over)) {
        const act = before.mHp !== nb.monster.hp ? 'attack' : 'potion';
        BattleFx.run(battleEvents(before, act, null, fxOf(before, act)));
      }
    });
    Net.onMap((snap) => { Map_.setWorld(snap); Sound.music(musicMood()); refreshPeopleDot(); });
    Net.onChat(onChatMessage);
    Net.onWorldBoss(onWorldBoss);
    Net.onLake(onLake);
    Net.onSky(onSky);
    Net.onBloodMoon(onBloodMoon);
    Net.onInvasion(onInvasion);
    Net.onNotice((msg) => {
      note(msg, /hết hạn|từ chối|hủy/.test(msg) ? 'info' : 'good');
      // FX đợt 4: thành tựu / danh hiệu mới: thẻ huy hiệu trượt xuống (có âm riêng)
      if (/Thành tựu mới|Danh hiệu mới/.test(msg)) Celebrate.badge(msg);
      // bước hướng dẫn mới: thẻ hướng dẫn đang hiện thì chỉ cho thẻ nháy sáng, không bật toast đè lên nó (DECISIONS "Giao diện B1–B8")
      else if (/^Hướng dẫn \d/.test(msg) && tutCardShown()) { Sound.play('notice'); flashTut(); }
      else { toast(msg); Sound.play('notice'); }
    });
    window.Doll.onReady(() => { if (P) refresh(); else if (charSel) render(); });
    Net.onParty((pt) => {
      const had = !!party;
      party = pt;
      if (!pt && chatTo === 'party') chatTo = 'world';
      if (had && !pt) toast('Tổ đội đã tan.');
      if (P && !P.battle && tab === 'map' && !npc) { const el = $('#party-card'); if (el) el.outerHTML = viewParty(); }
    });
    Net.onPartyInvite((m) => {
      if (!m.from) { if (dialog && dialog.type === 'invite') { dialog = null; toast('Lời mời tổ đội đã hết hạn.'); if (P && !P.battle) render(); } return; }
      toast(`${m.name || 'Một người chơi'} mời bạn vào tổ đội.`);
      note(`${m.name || 'Một người chơi'} mời bạn vào tổ đội.`, 'invite');
      Sound.play('mail');
      dialog = { type: 'invite', from: m.from, name: m.name };
      if (P && !P.battle) { if (tab !== 'map') tab = 'map'; render(); }
    });
    Net.onDm(onDm);
    Net.onFriends((msg) => {
      if (msg) { toast(msg); Sound.play('notice'); }
      Net.friends('list').then((r) => { friendsUi.data = r; friendsUi.dm = r.unread; if (friendsUi.open && !friendsUi.chat) render(); else refreshHud(); }).catch(() => {});
    });
    Net.onTrade((t) => {
      const was = trade;
      trade = t;
      if (was && !t && dialog && dialog.type === 'trade') dialog = null;
      if (P && !P.battle) render();
    });
    if (window.TL) window.TL.init();
    if (window.XD) window.XD.init();
    if (window.BC) window.BC.init();
    if (window.LT) window.LT.init();
    // chế độ Tết đổi (quản trị): Làng, giao thừa, sòng đổi ngay; pháo hoa thử
    Net.onTet((info) => { RULES.tet = info; if (window.TetFx) window.TetFx.set(info); if (tab === 'menu' && !menuSec) render(); });
    Net.onTetFw((m) => { if (window.TetFx) window.TetFx.giaoThua((m && m.seconds) || 12); });
    // quản trị mở múa lân ngay: map.js tự vẽ lại khi đang ở Làng
    Net.onTetLion((m) => { if (window.TetFx) window.TetFx.lion((m && m.ms) || 0); if (window.MapView) try { window.MapView.draw(); } catch (e) { /* chưa có bản đồ */ } });
    Net.onDuelInvite((m) => {
      Sound.play('mail');
      dialog = { type: 'duel', from: m.from, name: m.name, level: m.level };
      // hết hạn lời mời thì tự đóng
      setTimeout(() => { if (dialog && dialog.type === 'duel' && dialog.from === m.from) { dialog = null; render(); } }, (m.s || 30) * 1000);
      if (P && !P.battle) { if (tab !== 'map') tab = 'map'; npc = null; }
      render();
    });
    Net.onTradeRequest((m) => {
      toast(`${m.name || 'Một người chơi'} muốn giao dịch với bạn.`);
      note(`${m.name || 'Một người chơi'} muốn giao dịch với bạn.`, 'invite');
      Sound.play('mail');
      dialog = { type: 'trade', from: m.from, name: m.name };
      if (P && !P.battle) { if (tab !== 'map') tab = 'map'; npc = null; render(); }
    });
    Net.onShared((m) => {
      // tổ đội (encounter.shared) hoặc phòng sự kiện đánh chung (encounter.room_key)
      const enc = P && P.battle && !P.battle.over && P.battle.encounter;
      if (!enc || (enc.shared || enc.room_key) !== m.key) return;
      P.battle.monster.hp = m.hp;
      // máu chung tăng khi người mạnh vào đánh (trùm Thức Tỉnh)
      if (m.max) P.battle.monster.maxHp = m.max;
      sharedN = m.n;
      sharedKey = m.key;
      render();
    });
    Net.onGuild((g) => {
      if (!P) return;
      const before = P.guild;
      P.guild = g;
      if (!g) chatTo = 'world';
      if (!before && g) toast(`Bạn đã vào bang ${g.name}.`);
      if (before && !g) toast('Bạn không còn ở trong bang.');
      if (guildUi.open) loadGuild(); else if (onMenu('guild')) render();
    });
    Net.onMail((n) => {
      const more = n > mail.unread;
      mail.unread = n;
      if (more) { toast('Bạn có thư mới.'); note('Bạn có thư mới trong Hộp thư.', 'mail'); Sound.play('mail'); if (mail.open) loadMail(); }
      if (P && !P.battle) { $('#hud').innerHTML = viewHud(); tweenGold(); }
    });
    setInterval(() => { const el = $('#wb-left'); if (el && wb.alive) el.textContent = clock(wb.endsAt - wb.skew - Date.now()); }, 1000);
    Net.onChatHistory((msgs) => { chats = msgs; const log = $('#chat-log'); if (log) { log.innerHTML = chats.map(ovLine).join(''); log.scrollTop = log.scrollHeight; } });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'chat-input') chatDraft = e.target.value;
      if (e.target.id === 'travel-q') { travelQ = e.target.value; const l = $('#travel-list'); if (l) l.innerHTML = travelList(); }
      if (e.target.id === 'adm-search') { admQ = e.target.value; admFilter(); }
      if (e.target.id === 'lib-q') { libUi.q = e.target.value; libUi.open = null; libRefresh(); }
      if (e.target.dataset.selQ) { selQ[e.target.dataset.selQ] = e.target.value; filterSel(e.target.dataset.selQ); if (e.target.dataset.selQ === 'adm-gear') syncGearForm(); }
    });
    document.addEventListener('focusin', (e) => { if (e.target.dataset && e.target.dataset.selQ) selFocus = e.target.dataset.selQ; });
    document.addEventListener('focusout', (e) => { if (e.target.dataset && e.target.dataset.selQ) setTimeout(() => { if (!(document.activeElement && document.activeElement.dataset.selQ)) selFocus = null; }, 0); });
    document.addEventListener('change', (e) => {
      if (e.target.matches('form.adm-char[data-op="give_gear"] select[name="base"]')) syncGearForm();
      if (e.target.matches('form.gift-form select[name="gbase"]')) syncGearForm(e.target.closest('form'));
      if (e.target.dataset.trainCls) {
        const c = trainCfgs()[e.target.dataset.trainCls], k = e.target.dataset.trainKey;
        if (c) { c[k] = k === 'back' ? e.target.checked : k === 'k' ? +e.target.value : e.target.value; trainSave(); }
      }
      if (e.target.id === 'volume') { Sound.setVolume(e.target.value / 100); Sound.play('coin'); }
      if (e.target.id === 'music-volume') Sound.setMusicVolume(e.target.value / 100);
      if (e.target.dataset.chaosPick) { chaosPick[e.target.dataset.chaosPick] = e.target.value; render(); }
      if (e.target.dataset.chaosCls) { chaosCls[e.target.dataset.chaosCls] = e.target.value; render(); }
      if (e.target.matches('[data-market-kind]')) { market.kind = e.target.value; render(); }
      if (e.target.matches('[data-market-sort]')) { market.sort = e.target.value; render(); }
      if (e.target.dataset.auto) { const k = e.target.dataset.auto; autoUi[k] = k === 'hp' || k === 'mp' || k === 'range' ? +e.target.value : e.target.value; saveAutoUi(); render(); }
      if (e.target.dataset.lootKeep) {
        const f = (P.view.autoCfg || {}).filter || {}, k = e.target.dataset.lootKeep, cur = Array.isArray(f.keep) ? f.keep : (AUTO.keep_default || []);
        sendCommand({ act: 'loot_filter', on: f.on === true, keep: e.target.checked ? [...new Set(cur.concat(k))] : cur.filter((x) => x !== k) });
      }
      if (e.target.dataset.comboId != null) { const st = (comboEdit || comboSteps()).map((x) => ({ ...x })), i = +e.target.dataset.comboId; st[i].id = e.target.value; if (!isBuffSkill(st[i].id)) st[i].once = false; comboEdit = st; render(); return; }
      if (e.target.dataset.comboOnce != null) { const st = (comboEdit || comboSteps()).map((x) => ({ ...x })); st[+e.target.dataset.comboOnce].once = e.target.checked; comboEdit = st; render(); return; }
      if (e.target.dataset.autoKeep) { const k = e.target.dataset.autoKeep; autoUi.keep = e.target.checked ? [...new Set(autoUi.keep.concat(k))] : autoUi.keep.filter((x) => x !== k); saveAutoUi(); render(); }
    });
    Net.onStatus((st, msg) => {
      const bar = $('#netbar');
      bar.hidden = st === 'online';
      // 'version': server vừa cập nhật, giao diện này cũ → trang tự tải lại
      bar.textContent = st === 'version' ? (msg || 'Đã có bản cập nhật, đang tải lại trang...') : 'Mất kết nối, đang kết nối lại…';
    });
    // vào lại sau khi mất mạng: lấy trạng thái mới nhất từ server
    Net.onRejoin((r) => {
      P = r.player; walk = null; queuedCmd = null; handLeaving = 0; render();
      // 🎮 đang đánh tay ở bản đồ: trận đã xong lúc mất mạng thì rời, còn thì đánh tiếp bằng cột nút
      setTimeout(handTick, 300);
      // mất kết nối / ra app khác rồi vào lại: tự ngồi lại bàn Tiến Lên / Xì Dách (còn trong 30 giây thì vẫn trong ván)
      if (window.TL && window.TL.rejoin) window.TL.rejoin();
      if (window.XD && window.XD.rejoin) window.XD.rejoin();
      if (window.BC && window.BC.rejoin) window.BC.rejoin();
      if (window.LT && window.LT.rejoin) window.LT.rejoin();
    });
    Net.onKicked((msg) => {
      $('#netbar').hidden = true;
      toast(msg, true);
      charGo(Net.toSelect());
    });
    Net.onExpired(() => {
      P = null; npc = null; dialog = null;
      $('#netbar').hidden = true;
      render();
      toast('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', true);
    });
    render();
    Net.resume().then(enter).catch((e) => { toast(e.msg, true); enter(null); });
    if (new URLSearchParams(location.search).get('test') === '1') testHook();
  }

  // Hook cho test tự động (e2e/, chỉ bật khi mở trang với `?test=1`): đọc trạng thái thay vì đoán chữ
  // trên màn hình, và gọi thẳng vài thao tác (đi tới ô, gửi lệnh) như người chơi bấm (FEATURE_CATALOG M8).
  // Chỉ dùng được những gì người chơi vẫn làm được; server vẫn kiểm mọi lệnh.
  function testHook() {
    const copy = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
    window.__hl = {
      player: () => copy(P),
      userId: () => Net.userId,
      ui: () => ({
        loading, busy, tab, logged: !!Net.username,
        npc: npc && npc.id, dialog: dialog && dialog.type, menu: tab === 'menu' ? menuSec || 'grid' : null,
        trade: trade && trade.status, party: copy(party),
        mail: mail.open, notes: notes.open, unreadNotes: notesUnread(), friends: friendsUi.open, guild: guildUi.open, walking: !!walk,
      }),
      world: () => copy(Map_.world()),
      mapStats: () => Map_.stats(),
      walkStats: () => copy(walkStats),
      renderStats: () => copy(renderStats),
      refreshStats: () => copy(refreshStats),
      chats: () => copy(chats),
      npcs: (map) => copy(WORLD.maps[map || (P && P.pos.map)].npcs),
      // đi tới ô (x, y) bằng đúng đường đi của người chơi khi chạm vào bản đồ; xong thì trả vị trí
      walkTo: async (x, y) => { await walkTo(x, y); return P && copy(P.pos); },
      step: (dir) => step(dir),
      send: async (cmd) => { await sendCommand(cmd); return copy(P); },
      tab: (id) => goTab(id),
      menu: (sec) => { goTab('menu'); menuSec = sec || null; render(); },
      // e2e: nạp trạng thái Huyết Nguyệt (như server đẩy `blood_moon`) để chụp dải với tên dài
      bloodMoon: (st) => onBloodMoon(st),
      closeNpc: () => { npc = null; render(); },
      // C1: hiện dải báo sự kiện như lúc sắp mở (e2e)
      evAlert: (id, left) => evBanner((evMenu.list || []).find((x) => x.id === id) || { id, name: id }, left),
      inspect: (uid) => openPlayer({ id: uid }),
    };
  }

  start();
})();
