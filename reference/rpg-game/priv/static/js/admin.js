/* Quản trị (DECISIONS "Kỹ thuật F1–F3"): tách từ ui.js; ui.js gọi `window.HLAdmin(C)`, C là đối tượng
 * getter/setter tới biến của ui.js (đọc trễ, không bị TDZ). Hàm/biến ui.js cần thì nằm trong đối tượng trả về. */
window.HLAdmin = function (C) {
  // ---------- Quản trị ----------
  // công tắc bật / tắt giống Cài đặt (`.switch`): data-on là giá trị SẼ đặt khi bấm (handler cũ không đổi)
  const admSwitch = (adm, on, label, extra = '') => `<button class="switch" data-adm="${adm}" data-on="${on ? 0 : 1}" ${extra} aria-pressed="${!!on}" aria-label="${C.esc(label)}"><span class="sw-track" aria-hidden="true"><span class="sw-knob"></span></span><span class="sw-text">${on ? 'Bật' : 'Tắt'}</span></button>`;
  const vnTime = (t) => (!t ? '' : new Date(t).getFullYear() >= 9999 ? 'vĩnh viễn' : 'đến ' + new Date(t).toLocaleString('vi-VN'));

  async function loadReports() {
    C.adm.loading = true;
    try { C.adm.reports = (await C.Net.admin('reports')).reports; } catch (e) { C.toast(e.msg, true); }
    if (isAdminRole()) { try { C.adm.flags = await C.Net.admin('flags'); } catch (e) { /* không tải được: ẩn nút */ } }
    C.adm.loading = false;
    if (C.onMenu('admin')) C.render();
  }

  function viewAdmin() {
    const reports = C.adm.reports == null ? '<p class="small muted">Đang tải…</p>'
      : C.adm.reports.length === 0 ? '<p class="small muted">Không có báo cáo nào chưa xử lý.</p>'
      : `<div class="list">${C.adm.reports.map((r) => `<div class="item quest"><div class="grow">
          <div class="name">${C.esc(r.target)}</div>
          <div>“${C.esc(r.text)}”</div>
          <div class="small muted">Báo cáo bởi ${C.esc(r.reporter)} · ${new Date(r.at).toLocaleString('vi-VN')}</div>
          <div class="btn-row"><button class="btn small-btn" data-adm="resolve" data-id="${r.id}" data-action="dismiss">Bỏ qua</button>
            <button class="btn small-btn" data-adm="resolve" data-id="${r.id}" data-action="mute" data-minutes="60">Cấm chat 1 giờ</button>
            <button class="btn small-btn danger" data-adm="resolve" data-id="${r.id}" data-action="ban" data-minutes="1440">Khóa 1 ngày</button></div>
        </div></div>`).join('')}</div>`;
    const u = C.adm.user;
    const user = !u ? '' : `<div class="card">
        <div class="row"><h3 class="grow">${C.esc(u.character ? u.character.name : u.username)}</h3><span class="small muted">@${C.esc(u.username)}</span></div>
        <p class="small">${u.character ? `Cấp ${u.character.level} · ${C.fmt(u.character.gold)} vàng · ${C.fmt(u.character.kills)} quái` : 'Chưa có nhân vật'} · bị báo cáo ${u.reports} lần</p>
        ${(u.characters || []).length > 1 ? `<p class="small">Nhân vật của tài khoản: ${u.characters.map((c) => c.id === u.id ? `<b>${C.esc(c.name)}</b>` : `<button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(c.name)}">${C.esc(c.name)} · cấp ${c.level}</button>`).join(' ')}</p><p class="small muted">Cấm chat / khóa áp dụng cả tài khoản; chỉnh nhân vật chỉ nhân vật đang xem.</p>` : ''}
        <p class="small">${u.banned_until ? `<span style="color:var(--bad)">Bị khóa ${vnTime(u.banned_until)}${u.ban_reason ? ': ' + C.esc(u.ban_reason) : ''}</span>` : 'Không bị khóa'} · ${u.muted_until ? `<span style="color:var(--bad)">Bị cấm chat ${vnTime(u.muted_until)}</span>` : 'Được chat'}</p>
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
    const S = admSec;
    // mở từ Menu thì dòng "‹ Menu  Quản trị" đã có tiêu đề: không lặp lại
    return `${C.menuSec ? '' : '<h2 class="display">Quản trị</h2>'}
      ${viewAdmFind()}
      ${viewAdmTabs()}
      ${S('players', `${viewAdmAlerts()}<div class="card"><div class="row"><h3 class="grow">Báo cáo chưa xử lý</h3><button class="btn small-btn" data-adm="reload">Tải lại</button></div>${reports}</div>
      ${viewAdmOnline()}
      <div class="card"><h3>Tra cứu người chơi</h3>
        <form id="adm-lookup" class="chat-form"><input type="text" id="adm-name" placeholder="Tên nhân vật hoặc tên đăng nhập (gõ vài chữ cũng được)" autocomplete="off"><button class="btn" type="submit">Tìm</button></form>
        ${viewAdmMatches()}
      </div>
      ${user}
      ${viewAdmAccounts()}`)}
      ${viewAdmTools()}
      ${S('server', `<div class="card"><h3>Thông báo cho cả server</h3>
        <form id="adm-announce" class="chat-form"><input type="text" id="adm-text" maxlength="200" placeholder="Nội dung thông báo" autocomplete="off"><button class="btn" type="submit">Gửi</button></form>
      </div>`)}
      ${isAdminRole() ? `${S('econ', `<div class="card"><h3>Quà cho mọi người</h3><p class="small muted">Gửi vào hộp thư của mọi nhân vật (vd. đền bù bảo trì).</p>${giftForm('adm-gift-all')}</div>`)}
      ${C.adm.flags ? `${S('content', `<div class="card"><h3>Bản đồ</h3><p class="small muted">Quái đi lang thang trên mọi bản đồ, cho cả server. Tắt thì quái đứng yên tại chỗ (vẫn đánh, vẫn hồi sinh như thường).</p>
        <div class="btn-row"><span class="grow">Quái di chuyển</span>${admSwitch('mob_move', C.adm.flags.mob_move, 'Quái di chuyển')}</div>
        <p class="small muted">Gỡ kẹt: đưa người chơi về Làng bằng nút 🏠 ở danh sách online / tra cứu. Bot tự về Làng khi đứng yên quá ${C.RULES.botStuckMin || 10} phút.</p>
        <div class="btn-row"><button class="btn" data-adm="bots_to_village">🏠 Đưa mọi bot về Làng</button></div></div>`)}
      ${S('server', `<div class="card"><h3>🤖 Bật / tắt bot</h3><p class="small muted">Tắt: mọi bot thoát game, không chạy nữa cho tới khi bật lại (tài khoản, nhân vật, đồ của bot vẫn giữ). Giữ nguyên sau khi khởi động lại server.</p>
        <div class="btn-row"><span class="grow">Bot${C.adm.flags.bots_on ? ` <span class="small muted">(${C.adm.flags.bots_running || 0} bot chạy)</span>` : ''}</span>${admSwitch('bots_on', C.adm.flags.bots_on, 'Bot')}</div>
        <div class="btn-row"><span class="grow">Bot chat<br><span class="small muted">Câu bot nói trên kênh chat và câu máy chơi nói trong sòng bài.</span></span>${admSwitch('bots_chat', C.adm.flags.bots_chat !== false, 'Bot chat')}</div></div>`)}
      ${S('content', `<div class="card" data-notr><h3>Bộ tên</h3><p class="small muted">Tên đồ, ngọc, sự kiện, quái, thú… cho cả server: tên MU (Quảng Trường Quỷ, Ngọc Ước Nguyện, Kalima…) hoặc tên mới (Quỷ Môn Trận, Ngọc Lam Tinh, Vực U Minh…). Chỉ đổi chữ hiện ra, đồ và dữ liệu giữ nguyên; người đang chơi tự tải lại trang. Danh sách tên mới: <code>priv/static/i18n/names_alt.json</code>.</p>
        <div class="btn-row"><span class="grow">Đang dùng: <b>${C.adm.flags.name_pack === 'alt' ? 'Tên mới' : 'Tên MU'}</b></span><button class="btn${C.adm.flags.name_pack === 'alt' ? '' : ' primary'}" data-adm="name_pack" data-pack="mu"${C.adm.flags.name_pack === 'alt' ? '' : ' disabled'}>Tên MU</button><button class="btn${C.adm.flags.name_pack === 'alt' ? ' primary' : ''}" data-adm="name_pack" data-pack="alt"${C.adm.flags.name_pack === 'alt' ? ' disabled' : ''}>Tên mới</button></div></div>`)}` : ''}
      ${C.adm.flags && C.adm.flags.secret && S('content', 'x') ? (() => {
        const sc = C.adm.flags.secret, ov = sc.override;
        const state = ov === 'open' ? 'Quản trị đang mở (tới 5 giờ sáng)' : ov === 'close' ? 'Quản trị đang đóng (tới 5 giờ sáng)' : `Theo lịch · đêm nay ${sc.tonight ? 'là đêm mở' : 'không mở'}`;
        return `<div class="card"><h3>Động Bí Ẩn</h3><p class="small muted">Cửa động sau Đền Cổ. Theo lịch: chỉ ban đêm (20–5 giờ), khoảng ${Math.round(((C.RULES.secret || {}).open_chance || 0.6) * 100)}% số đêm. Quản trị mở / đóng có hiệu lực tới 5 giờ sáng kế tiếp (đóng thì người trong động bị đưa ra Đền Cổ).</p>
          <div class="btn-row"><span class="grow">Cửa động: <b>${sc.open ? 'Đang mở' : 'Đang đóng'}</b><br><span class="small muted">${state}</span></span></div>
          <div class="btn-row"><button class="btn${ov === 'open' ? ' primary' : ''}" data-adm="secret" data-mode="open">🌙 Mở ngay</button><button class="btn${ov === 'close' ? ' primary' : ''}" data-adm="secret" data-mode="close">🪨 Đóng</button><button class="btn${!ov ? ' primary' : ''}" data-adm="secret" data-mode="auto">🕒 Theo lịch</button><button class="btn" data-adm="secret_boss" ${sc.open ? '' : 'disabled'}>🐉 Gọi Thạch Long Ẩn</button></div></div>`;
      })() : ''}
      ${S('events', `<div class="card"><h3>Mở sự kiện ngay</h3><p class="small muted">Mở ngay ngoài lịch, báo cả server. Quảng Trường Quỷ / Lâu Đài Máu cho vào trong 10 phút (người chơi vẫn cần vé và đủ cấp).</p>
        <div class="btn-row"><button class="btn" data-adm="world_boss">🐉 Gọi Cổ Long</button><button class="btn" data-adm="world_boss_off">🕊 Cổ Long bay đi</button><button class="btn" data-adm="invasion">✨ Golden Invasion</button><button class="btn" data-adm="lake_summon">🐉 Gọi Long Vương nổi</button><button class="btn" data-adm="lake_school">✨ Gọi Đàn Cá Vàng</button><button class="btn" data-adm="sky_bird">🐦 Gọi Chim Lạc</button><button class="btn" data-adm="sky_flock">🕊 Gọi Đàn Hạc</button><button class="btn" data-adm="sky_meteor">🌠 Mưa sao băng</button>
          <button class="btn" data-adm="open_ds">😈 Mở Quảng Trường Quỷ</button><button class="btn" data-adm="open_bc">🏰 Mở Lâu Đài Máu</button><button class="btn" data-adm="open_cc">⚔ Mở Hỗn Chiến Thành</button><button class="btn" data-adm="raid_red_dragon">🐲 Rồng Đỏ xâm lăng</button><button class="btn" data-adm="raid_white_wizard">🧙 Phù Thủy Trắng xâm lăng</button><button class="btn" data-adm="open_cs">🏰 Mở Công Thành Chiến</button></div></div>
      ${viewAdmPoles()}${viewAdmBloodMoon()}${viewAdmBf()}`)}
      ${S('content', viewAdmFight() + viewAdmAdapt())}
      ${isAdminRole() && C.RULES.tet && S('events', 'x') ? (() => { const T = C.RULES.tet, gtDay = T.giao_thua ? new Date(Date.parse(T.giao_thua) + 7 * 3600e3).toISOString().slice(0, 10) : ''; return `<div class="card adm-tet" id="adm-tet"><h3>🧧 Tết</h3>
        <p class="small muted">Lịch Tết dùng chung: Làng trang trí, đếm ngược giao thừa và chế độ Tết của Sòng bài (thẻ 🎴 Sòng bài).</p><p class="small muted">Hiện: <b>${T.on ? 'đang Tết' : 'không phải Tết'}</b>.</p>
        <div class="kv"><span>Chế độ</span><span><select id="adm-tet-mode">${[['auto', 'Tự động theo ngày'], ['on', 'Bật ngay'], ['off', 'Tắt']].map(([k, l]) => `<option value="${k}" ${k === T.mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <div class="kv"><span>Từ ngày</span><span><input type="date" id="adm-tet-from" value="${C.esc(T.from || '')}"></span></div>
        <div class="kv"><span>Tới ngày</span><span><input type="date" id="adm-tet-to" value="${C.esc(T.to || '')}"></span></div>
        <div class="kv"><span>Mùng 1 Tết (giao thừa 0h)</span><span><input type="date" id="adm-tet-newyear" value="${C.esc(gtDay)}"></span></div>
        <button class="btn primary block" data-adm="tet_mode">💾 Lưu chế độ, ngày</button>
        <h4>Các mục (chạy khi đang Tết)</h4>
        <div class="adm-checks small">${[['village', '🎋 Làng trang trí Tết, NPC chào Tết'], ['countdown', '🧨 Đếm ngược + pháo hoa giao thừa'],
          ['map_fx', '🌸 Bản đồ: hoa đào / mai rơi, đèn lồng ở cổng, mưa xuân sáng sớm, câu đối, bánh chưng, múa lân ở Làng'],
          ['player_fx', '🎉 Nhân vật: pháo giấy + chữ Phúc / Lộc khi lên cấp, chuyển sinh, hạ trùm; tên viền đỏ vàng; lì xì lướt qua khi qua cổng; danh hiệu Đón Xuân'],
          ['screens', '🐐 Màn đăng nhập Tết, lời chúc khi vào game, biểu tượng Tết trong chat'], ['cards', '💌 Thiệp chúc Tết gửi bạn bè qua Hộp thư'],
          ['music', '🎵 Nhạc Tết ở Làng, nhạc + pháo tép lúc giao thừa']].map(([k, l]) => `<label><input type="checkbox" name="tetf" value="${k}" ${(T.features || {})[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div>
        <div class="adm-btns"><button class="btn" data-adm="tet_features">💾 Lưu các mục</button><button class="btn" data-adm="tet_fireworks">🎆 Bắn pháo hoa thử</button><button class="btn" data-adm="tet_lion">🦁 Múa lân ngay</button></div>
        <p class="small muted">Múa lân: thường mỗi 2 giờ (8h → 22h) một buổi 4 phút ở Làng. Bấm 🦁 để mở ngay một buổi cho mọi người đang ở Làng (cần đang Tết và bật mục bản đồ, hoặc máy đang xem trước Tết).</p></div>`; })() : ''}
      ${isAdminRole() && (C.RULES.tet || C.RULES.tlTables) && S('events', 'x') ? `<div class="card" id="adm-casino"><h3>🎴 Sòng bài</h3>
        ${C.RULES.tet ? `<h4>Nút Sòng bài trong Menu</h4>
        <p class="small muted">Hiện: <b>${C.RULES.tet.casino ? 'đang mở' : 'đang đóng'}</b>. Đóng thì người chơi không thấy nút Sòng bài, không vào sảnh / mở bàn mới; bàn đang chơi vẫn chơi tiếp.</p>
        <div class="kv"><span>Sòng bài</span><span><select id="adm-casino-mode">${[['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${(C.RULES.tet.casino ? 'on' : 'off') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="casino_mode">💾 Lưu sòng bài</button>
        <h4>🧧 Chế độ Tết của sòng bài</h4>
        <p class="small muted">Theo lịch Tết ở thẻ 🧧 Tết (hiện <b>${C.RULES.tet.on ? 'đang Tết' : 'không phải Tết'}</b>): giao diện + hiệu ứng Tết, câu chúc / biểu cảm / đồ ném Tết, lì xì thật trong ván (${(C.RULES.tet.lixi || []).map((a) => C.fmt(a)).join(' / ')}).</p>
        <div class="adm-checks small">${[['bots', '🤖 Máy chơi nói câu Tết (Tiến Lên, Xì Dách, Bầu Cua)']].map(([k, l]) => `<label><input type="checkbox" name="tetf" value="${k}" ${(C.RULES.tet.features || {})[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div>
        <button class="btn block" data-adm="tet_features">💾 Lưu</button>
        <h4>🦀 Bầu Cua Tôm Cá</h4>
        <p class="small muted">Hiện: <b>${C.RULES.tet.baucua ? 'đang mở' : 'đang đóng'}</b>. Tự động: mở theo lịch Tết.</p>
        <div class="kv"><span>Bầu Cua</span><span><select id="adm-bc-mode">${[['auto', 'Tự động theo lịch Tết'], ['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${k === C.RULES.tet.baucua_mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="baucua_mode">💾 Lưu Bầu Cua</button>
        <h4>🎱 Lô tô</h4>
        <p class="small muted">Hiện: <b>${C.RULES.tet.loto ? 'đang mở' : 'đang đóng'}</b>. Tự động: mở theo lịch Tết.</p>
        <div class="kv"><span>Lô tô</span><span><select id="adm-lt-mode">${[['auto', 'Tự động theo lịch Tết'], ['on', 'Mở'], ['off', 'Đóng']].map(([k, l]) => `<option value="${k}" ${k === C.RULES.tet.loto_mode ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
        <button class="btn block" data-adm="loto_mode">💾 Lưu Lô tô</button>` : ''}
        ${C.RULES.tlTables ? `<h4>🃏 Mặt bàn (Tiến Lên, Xì Dách)</h4>
        <p class="small muted">Mặt bàn chung cho mọi bàn Tiến Lên và Xì Dách (người chơi không mua được; Bầu Cua có chiếu riêng). Chỉ là hình.</p>
        <div class="kv"><span>Mặt bàn</span><span><select id="adm-tl-table-id">${C.RULES.tlTables.map((t) => `<option value="${t.id}" ${t.id === C.RULES.tlTable ? 'selected' : ''}>${t.icon} ${C.esc(t.name)}</option>`).join('')}</select></span></div>
        <button class="btn primary block" data-adm="tienlen_table">💾 Lưu mặt bàn</button>` : ''}</div>` : ''}
      ${isAdminRole() && C.RULES.petSkill && S('content', 'x') ? `<div class="card" id="adm-pet-skill"><h3>🐉 Kỹ năng thú: ${C.esc(C.RULES.petSkill.name)}</h3>
        <p class="small muted">Người đang dắt Hắc Long Chân Thân có thêm kỹ năng này (mọi lớp, ${C.RULES.petSkill.hits} con rồng, ${C.RULES.petSkill.mp} MP, không hồi chiêu). Hệ số sát thương tổng (chia đều cho các con rồng), ${C.RULES.petSkillMin}–${C.RULES.petSkillMax}.</p>
        <div class="kv"><span>Hệ số sát thương</span><span><input type="number" id="adm-ps-mult" step="0.1" min="${C.RULES.petSkillMin}" max="${C.RULES.petSkillMax}" value="${C.RULES.petSkill.mult}" style="width:5em"></span></div>
        <button class="btn primary" data-adm="pet_skill_set">💾 Lưu</button></div>` : ''}
      ${isAdminRole() && S('server', 'x') ? `<div class="card" id="adm-train-cfg"><h3>🥋 Võ Đường: mốc chuyển sinh hình nhân</h3>
        <p class="small muted">Hình nhân ở Võ Đường chọn được mốc CS 0 tới mốc này (tối đa ${C.TR().maxKLimit || 100}). Quá CS 10 thì đồ theo hồ sơ mốc 10, điểm cộng theo số lần chuyển sinh; mức Tối đa luôn +11 đủ dòng.</p>
        <div class="kv"><span>Mốc CS tối đa</span><span><input type="number" id="adm-tr-maxk" min="0" max="${C.TR().maxKLimit || 100}" value="${C.trainMaxK()}" style="width:5em"></span></div>
        <button class="btn primary" data-adm="training_cfg">💾 Lưu</button></div>` : ''}
      ${isAdminRole() && S('server', 'x') ? `<div class="card" id="adm-train"><h3>🥋 Võ Đường: vòng tròn hình nhân</h3>
        <p class="small muted">4 hình nhân cùng mốc, cùng mức đầu tư đánh vòng tròn theo luật đồ sát thật (hai bên đều đánh như người, luân phiên lượt, như công cụ chỉnh bảng hệ số lớp), in tỉ lệ thắng mỗi lớp. Chạy nền trên server (vài giây tới vài chục giây), xong thì kết quả hiện thành thông báo.</p>
        <div class="kv"><span>Mốc CS</span><span><select id="adm-tr-kp"><option value="">Gõ số →</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 75, 100].filter((x) => x <= (C.TR().maxKLimit || 100)).map((x) => `<option value="${x}"${x === 10 ? ' selected' : ''}>CS ${x}</option>`).join('')}</select> <input type="number" id="adm-tr-k" min="0" max="${C.TR().maxKLimit || 100}" value="10" style="width:4.5em"></span></div>
        <p class="small muted">Chọn mốc có trong bảng hệ số lớp, hoặc chọn "Gõ số" rồi nhập mốc bất kỳ (0 tới ${C.TR().maxKLimit || 100}).</p>
        <div class="kv"><span>Mức</span><span><select id="adm-tr-mode"><option value="typical">Điển hình</option><option value="strong">Chăm</option><option value="max">Tối đa</option></select></span></div>
        <div class="kv"><span>Số trận mỗi chiều</span><span><input type="number" id="adm-tr-n" min="1" max="50" value="20" style="width:4.5em"> <span class="small muted">(20+ cho số ổn định)</span></span></div>
        <button class="btn primary" data-adm="training_rr">▶ Chạy</button></div>` : ''}
      ${S('players', viewPwRequests())}
      ${S('econ', viewAudit())}
      ${S('log', viewAdmLogSearch())}` : ''}`;
  }

  // ---------- D1–D4 (DECISIONS "Quản trị D1–D4") ----------
  // D1: các tab; ô Tìm nhanh có chữ thì hiện mọi tab (lọc thẻ theo tiêu đề như trước). Tab đang chọn lưu `hl-admtab`.
  const ADM_TABS = [['players', '👤 Người chơi'], ['server', '🖥 Server'], ['events', '📅 Sự kiện'], ['econ', '💰 Kinh tế'], ['content', '🧩 Nội dung'], ['log', '📜 Nhật ký'], ['all', '📋 Tất cả']];
  const admTabs = () => (isAdminRole() ? ADM_TABS : ADM_TABS.filter(([k]) => k === 'players' || k === 'server' || k === 'all'));
  const admTab = () => { const t = C.pref('hl-admtab', 'players'); return admTabs().some(([k]) => k === t) ? t : 'players'; };
  const admSec = (g, html) => (admQ.trim() || admTab() === 'all' || admTab() === g ? html : '');
  function viewAdmTabs() {
    const cur = admTab(), q = !!admQ.trim();
    return `<div class="seg adm-tabs" role="tablist">${admTabs().map(([k, l]) => `<button class="btn ${!q && cur === k ? 'primary' : ''}" role="tab" aria-selected="${!q && cur === k}" data-adm="t-tab" data-k="${k}">${l}${k === 'players' && C.adminDot() ? C.adminDot() : ''}</button>`).join('')}</div>
      ${q ? '<p class="small muted">Đang tìm trong mọi tab. Xóa chữ ở ô tìm để về tab.</p>' : ''}`;
  }
  // D4: cảnh báo tự động (báo cáo chưa xử lý, vàng tăng bất thường, lỗi server) — chấm đỏ ở Menu → Quản trị
  const admAlert = { data: null, at: 0, busy: false };
  async function loadAdmAlerts(force) {
    if (!C.P || (C.Net.role !== 'admin' && C.Net.role !== 'mod') || admAlert.busy) return;
    if (!force && Date.now() - admAlert.at < ((C.RULES.adminAlertPoll || 300) * 1000)) return;
    admAlert.busy = true;
    try { admAlert.data = (await C.Net.admin('admin_alerts')).alerts; admAlert.at = Date.now(); } catch (e) { /* lần sau */ }
    admAlert.busy = false;
    if (C.tab === 'menu' && (C.menuSec == null || C.menuSec === 'admin')) C.refresh();
  }
  setInterval(() => { if (document.visibilityState === 'visible') loadAdmAlerts(); }, 30000);
  // "Đã xem": ẩn cảnh báo theo `key` (lưu `hl-adm-hide`, theo tài khoản qua cài đặt C3; giữ 10 mã gần nhất). Cảnh báo
  // có chuyện mới thì mã đổi nên hiện lại.
  const admHidden = () => { try { return JSON.parse(localStorage.getItem('hl-adm-hide')) || []; } catch (e) { return []; } };
  const admVisible = () => { const a = admAlert.data, h = admHidden(); return a ? a.items.filter((x) => !x.key || !h.includes(x.key)) : []; };
  function admHide(keys) {
    const h = admHidden().filter((k) => !keys.includes(k)).concat(keys).slice(-10);
    C.setPref('hl-adm-hide', JSON.stringify(h));
    C.prefsNow();
    C.render();
  }
  // Tra cứu gần đúng: nhiều người khớp thì liệt kê để chọn (bấm Xem = tra cứu đúng tên nhân vật đó)
  function viewAdmMatches() {
    const m = C.adm.matches;
    if (!m || !m.length) return '';
    return `<p class="small muted">${m.length >= 10 ? 'Nhiều người khớp, hiện 10 người đầu — gõ thêm chữ để thu hẹp:' : `${m.length} người khớp:`}</p>
      <ul class="small adm-alert-list">${m.map((x) => `<li><span class="grow"><b>${C.esc(x.name)}</b> · Cấp ${x.level} <span class="muted">@${C.esc(x.username)}${x.bot ? ' · bot' : ''}</span></span><button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(x.name)}">Xem</button></li>`).join('')}</ul>`;
  }
  function viewAdmAlerts() {
    const a = admAlert.data;
    if (!a || !a.n) return '';
    const vis = admVisible(), hid = a.items.length - vis.length;
    if (!vis.length) return `<p class="small muted adm-alerts-hidden">🔕 Đã ẩn ${hid} cảnh báo. <button class="btn small-btn" data-adm="t-alerts-show">Hiện lại</button></p>`;
    return `<div class="card adm-alerts"><div class="row"><h3 class="grow">🔴 Cảnh báo (${vis.length})</h3><button class="btn small-btn" data-adm="t-alerts-hide-all" title="Ẩn mọi cảnh báo đang có; có chuyện mới thì hiện lại">Ẩn tất cả</button><button class="btn small-btn" data-adm="t-alerts" title="Tải lại">↻</button></div>
      <ul class="small adm-alert-list">${vis.map((x) => `<li><span class="grow">${x.kind === 'gold' ? '💰' : x.kind === 'errors' ? '🩺' : '🚩'} ${C.esc(x.text)}</span>${x.key ? `<button class="btn small-btn" data-adm="t-alert-hide" data-key="${C.esc(x.key)}" title="Ẩn cảnh báo này; có chuyện mới thì hiện lại">Đã xem</button>` : ''}</li>`).join('')}</ul>
      <p class="small muted">Vàng: xem thẻ 📊 Kinh tế (tab Kinh tế). Lỗi: thẻ 🩺 Sức khỏe server (tab Server).${hid ? ` Đã ẩn ${hid}.` : ''}</p></div>`;
  }
  // D2: lọc nhật ký quản trị theo người, lệnh, ngày; xuất CSV ngay ở trình duyệt
  const alogF = { admin: '', op: '', from: '', to: '' };
  function viewAdmLogSearch() {
    const l = C.adm.alog && !C.adm.alog.uid ? C.adm.alog.log : null;
    const inp = (k, ph, type) => `<input type="${type || 'text'}" id="adm-alog-${k}" value="${C.esc(alogF[k])}" placeholder="${ph}" autocomplete="off">`;
    return `<div class="card" id="adm-alog"><div class="row"><h3 class="grow">Nhật ký quản trị</h3><button class="btn small-btn" data-adm="admin_log">50 dòng mới nhất</button></div>
      <div class="adm-alog-f">${inp('admin', 'Người (tên quản trị)')}${inp('op', 'Lệnh (vd. ban, gift)')}<label class="small">Từ ${inp('from', '', 'date')}</label><label class="small">Tới ${inp('to', '', 'date')}</label></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-alog">🔎 Lọc</button><button class="btn" data-adm="t-alog-csv" ${l && l.length ? '' : 'disabled'}>⬇ Xuất CSV</button>${l ? `<span class="small muted">${l.length} dòng</span>` : ''}</div>
      ${l ? viewAdminLog(l) : ''}</div>`;
  }
  function alogCsv(l) {
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [['id', 'luc', 'nguoi', 'lenh', 'doi_tuong', 'tham_so', 'ket_qua'].join(',')].concat(l.map((x) => [x.id, x.at, x.admin, x.op, x.target_id, JSON.stringify(x.params || {}), x.result].map(q).join(',')));
    const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `nhat-ky-quan-tri-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  const isAdminRole = () => C.Net.role === 'admin';
  // tên bản đồ trên bản đồ thế giới: dịch / đổi bộ tên TRƯỚC rồi mới cắt cho vừa ô (cắt trước thì tên bị cắt không còn khớp
  // bản dịch / bộ tên mới), phần tử đánh dấu data-notr để không dịch lần nữa
  const wmName = (n) => { const t = window.I18N ? window.I18N.tr(n) : n; return t.length > 17 ? t.slice(0, 16) + '…' : t; };

  // Tài khoản đã đăng ký: tìm theo tên đăng nhập / tên nhân vật, có trang; Tra cứu, Xóa hẳn (gõ tên đăng nhập để xác nhận)
  let admAcc = { q: '', page: 1, bots: false, country: '', data: null, del: null, flag: null };
  function viewAdmAccounts() {
    const a = admAcc, d = a.data;
    const day = (t) => { try { return new Date(t).toLocaleDateString('vi-VN'); } catch (e) { return ''; } };
    const when = (t) => { try { return new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } };
    const rows = d ? d.rows.map((u) => `<div class="item"><div class="grow">
        <div class="name">${u.country ? C.flagImg(u.country) + ' ' : ''}@${C.esc(u.username)}${u.role !== 'player' ? ` <span class="tag">${C.esc(u.role)}</span>` : ''}${u.banned ? ' <span class="tag" style="color:var(--bad)">đang khóa</span>' : ''}</div>
        <div class="small muted">Đăng ký ${day(u.at)} · Đăng nhập gần nhất ${u.last_login ? when(u.last_login) : 'chưa ghi nhận'} · ${u.chars.length ? u.chars.map((c) => `${C.esc(c.name)} (${c.rebirths ? `CS ${c.rebirths} · ` : ''}cấp ${c.level})`).join(', ') : 'chưa có nhân vật'}</div>
        ${a.del === u.id ? `<form class="chat-form adm-del-acc" data-uid="${u.id}"><input type="text" id="adm-del-confirm" placeholder="Gõ ${C.esc(u.username)} để xác nhận" autocomplete="off"><button class="btn danger" type="submit">Xóa hẳn</button></form>
          <p class="small" style="color:var(--bad)">Xóa tài khoản và mọi nhân vật (đồ, vàng, bạn bè, thư, hàng trên chợ). Không hoàn tác được.</p>` : ''}
        ${a.flag === u.id ? `<form class="chat-form adm-flag-acc" data-uid="${u.id}"><input type="text" id="adm-flag-code" maxlength="2" value="${C.esc(u.country || '')}" placeholder="Mã nước 2 chữ (vn, us…), trống = bỏ cờ" autocomplete="off"><button class="btn" type="submit">Đặt cờ</button></form>
          <p class="small muted">Quản trị đổi không giới hạn, không tính lượt 7 ngày của người chơi.</p>` : ''}</div>
        <div class="btn-row"><button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(u.username)}">Tra cứu</button>${isAdminRole() ? `<button class="btn small-btn" data-adm="acc-flag" data-uid="${u.id}" title="Đổi quốc kỳ">🏳️</button>` : ''}${u.role === 'admin' ? '' : `<button class="btn small-btn danger" data-adm="acc-del" data-uid="${u.id}">🗑</button>`}</div></div>`).join('') : '';
    return `<div class="card" id="adm-accounts"><div class="row"><h3 class="grow">Tài khoản đã đăng ký${d ? ` (${C.fmt(d.total)})` : ''}</h3></div>
      <form id="adm-acc-search" class="chat-form"><input type="text" id="adm-acc-q" value="${C.esc(a.q)}" placeholder="Tên đăng nhập hoặc tên nhân vật (để trống: tất cả)" autocomplete="off"><button class="btn" type="submit">Xem</button></form>
      <div class="small adm-acc-filter"><label><input type="checkbox" id="adm-acc-bots" ${a.bots ? 'checked' : ''}> Hiện cả bot</label>
        <input type="text" id="adm-acc-c" class="adm-acc-c" maxlength="4" value="${C.esc(a.country)}" placeholder="Cờ: vn / none" autocomplete="off" title="Mã nước 2 chữ, none = chưa có cờ; bấm Xem"></div>
      ${d ? `<div class="list">${rows || '<p class="small muted">Không có tài khoản nào.</p>'}</div>
        ${d.pages > 1 ? `<div class="btn-row"><button class="btn small-btn" data-adm="acc-page" data-v="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>‹ Trước</button><span class="small">Trang ${d.page}/${d.pages}</span><button class="btn small-btn" data-adm="acc-page" data-v="${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Sau ›</button></div>` : ''}` : ''}
    </div>`;
  }
  async function admAccLoad() {
    try { admAcc.data = (await C.Net.admin('accounts', { q: admAcc.q, page: admAcc.page, bots: admAcc.bots, country: admAcc.country || null })).accounts; } catch (e) { C.toast(e.msg, true); }
    C.render();
  }

  // Quái thích ứng (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"): mục tiêu số lượt, trần máu, trần công
  let adaptSt = null;
  async function admAdapt() {
    try { adaptSt = (await C.Net.admin('adaptive')).adaptive; } catch (e) { return; }
    const el = C.$('#adm-adapt');
    if (el) { const kept = C.keepInputs(el), box = el.parentElement; el.outerHTML = viewAdmAdapt(); C.restoreInputs(box, kept); }
  }
  // ---------- Công cụ quản trị (DECISIONS "Quản trị: 13 tính năng") ----------
  // Mỗi thẻ tải dữ liệu riêng (nút Xem / ↻), chỉ vẽ lại thẻ đó (giữ chữ đang gõ ở thẻ khác).
  const admT = { tried: {} };
  const T_OPS = { maint: ['maintenance_get', 'maintenance'], health: ['health', 'health'], bots: ['bots_status', 'bots'], econ: ['economy', 'economy'], events: ['events_today', 'events'], stats: ['stats', 'stats'], ipg: ['ip_groups', 'groups'], ann: ['announce_list', 'announcements'], drops: ['drop_rates', 'rates'], loto: ['loto_settings', 'settings'] };
  const T_TITLE = { maint: '🛠 Bảo trì', health: '🩺 Sức khỏe server', bots: '🤖 Bảng bot', econ: '📊 Kinh tế toàn server', events: '📅 Lịch sự kiện', stats: '📈 Thống kê người chơi', ipg: '👥 Nghi nhiều nick (cùng IP)', ann: '📢 Thông báo hẹn giờ', drops: '💎 Tỉ lệ rơi ngọc, đồ quý', loto: '🎱 Lô tô: cài đặt', sim: '🧪 Chạy mô phỏng', tetpv: '🧧 Xem trước Tết' };
  const T_AUTO = ['maint', 'ann'];
  const clsName = (c) => (C.CLASSES[c] || {}).name || c || '—';
  const itName = (k) => (C.ITEMS[k] || {}).name || k;
  const tetPreview = () => { try { return localStorage.getItem('hl_tet_preview') === '1'; } catch (e) { return false; } };
  async function admTLoad(k) {
    const [op, key] = T_OPS[k];
    const payload = k === 'econ' ? { days: +((C.$('#adm-ec-days') || {}).value || 1) } : {};
    admT.tried[k] = true;
    try { admT[k] = (await C.Net.admin(op, payload))[key]; } catch (e) { C.toast(e.msg, true); return; }
    admTPaint(k);
  }
  function admTPaint(k) {
    const el = C.$(`#adm-t-${k}`);
    if (el) { const kept = C.keepInputs(el), box = el.parentElement; el.outerHTML = admTCard(k); C.restoreInputs(box, kept); }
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
    if (x.until) return `<td>tới ${evTime(x.until)}</td><td class="small"><b>${C.esc(x.state)}</b><br>còn ${hm(mins(x.until))}</td>`;
    const left = x.at ? mins(x.at) : null;
    return `<td>${x.at ? evTime(x.at) : '—'}</td><td class="small">${x.state ? `<b>${C.esc(x.state)}</b>` : left != null && left > 0 ? `còn ${hm(left)}` : ''}</td>`;
  }
  const T_BODY = {
    maint: (m) => !m ? tLoading('maint') : `<p class="small muted">Hẹn giờ thì cả server được báo trước 10, 5, 3, 1 phút. Tới giờ: người không phải quản trị bị ngắt kết nối và không vào lại được (màn đăng nhập hiện lời nhắn). Mở lại: có thể gửi vàng đền bù vào hộp thư mọi người.</p>
      <p class="small">Hiện: <b>${m.on ? 'Đang bảo trì' : m.at ? 'Đã hẹn' : 'Không bảo trì'}</b>${!m.on && m.at ? ` lúc ${new Date(m.at).toLocaleString('vi-VN')}` : ''}${m.msg ? ` · ${C.esc(m.msg)}` : ''}</p>
      <div class="kv"><span>Bắt đầu sau (phút, 0 = ngay)</span><span><input type="number" id="adm-mt-min" min="0" max="240" value="10" style="width:5em"></span></div>
      <div class="kv"><span>Lời nhắn</span><span><input type="text" id="adm-mt-msg" maxlength="200" placeholder="vd. cập nhật bản mới" autocomplete="off"></span></div>
      <div class="btn-row"><button class="btn danger" data-adm="t-maint" data-action="schedule">🛠 Hẹn bảo trì</button></div>
      <div class="kv"><span>Vàng đền bù mỗi nhân vật</span><span><input type="number" id="adm-mt-gift" min="0" value="0" style="width:8em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-maint" data-action="end"${m.on || m.at ? '' : ' disabled'}>${m.on ? '✅ Mở lại server' : '✖ Hủy hẹn bảo trì'}</button></div>`,
    health: (h) => !h ? tLoading('health') : `<div class="kv"><span>Đang online</span><span title="Bot online / tổng số tài khoản bot">${C.fmt(h.online)} · người ${C.fmt(h.humans ?? h.online)} · bot ${C.fmt(h.bots_online ?? 0)}/${C.fmt(h.bots)}</span></div>
      <div class="kv"><span>Bộ nhớ</span><span>${C.fmt(h.memory_mb)} MB</span></div>
      <div class="kv"><span>Tiến trình</span><span>${C.fmt(h.processes)}</span></div>
      <div class="kv"><span>Hàng đợi CPU</span><span>${C.fmt(h.run_queue)}</span></div>
      <div class="kv"><span>Đã chạy</span><span>${hm(h.uptime_min)}</span></div>
      <div class="kv"><span>Cơ sở dữ liệu</span><span>${h.db.ok ? `<span style="color:var(--good)">ổn</span> · ${h.db.ms} ms` : `<span style="color:var(--bad)">lỗi</span>: ${C.esc(h.db.error || '')}`}</span></div>
      <h4>Lỗi gần đây (${h.errors.length})</h4>${h.errors.length ? `<div class="adm-errs">${h.errors.map((e) => `<div class="small"><span class="muted">${new Date(e.at).toLocaleString('vi-VN')}</span> <code>${C.esc(e.text)}</code></div>`).join('')}</div>` : '<p class="small muted">Không có lỗi từ lúc khởi động.</p>'}`,
    bots: (l) => !l ? tLoading('bots') : !l.length ? '<p class="small muted">Không có bot.</p>' : `<div class="adm-scroll"><table class="adm-table"><tr><th>Bot</th><th>CS · cấp</th><th>Ở đâu</th><th>Vàng (túi / tủ)</th><th>Ngọc</th><th>Gục</th><th>Đang làm</th><th></th></tr>${l.map((b) => `<tr><td><b data-notr>${C.esc(b.name || '#' + b.id)}</b><br><span class="small muted">${C.esc(clsName(b.cls))}</span></td><td class="n">${b.rebirths} · ${b.level || '—'}</td><td>${C.esc(b.map ? C.mapName(b.map) : '—')}</td><td class="n">${C.fmt(b.gold)} / ${C.fmt(b.bank)}</td><td class="small">${Object.entries(b.jewels || {}).filter(([, n]) => n > 0).map(([k, n]) => `${C.esc(itName(k))} ${C.fmt(n)}`).join('<br>') || '—'}</td><td class="n">${C.fmt(b.deaths)}</td><td class="small">${C.esc(b.doing)}</td><td><button class="btn small-btn" data-adm="to_village" data-uid="${b.id}" title="Đưa về Làng">🏠</button>${b.name ? `<button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(b.name)}">Tra</button>` : ''}</td></tr>`).join('')}</table></div>`,
    econ: (e) => `<div class="kv"><span>Dòng vàng trong</span><span><select id="adm-ec-days">${[1, 7, 30].map((d) => `<option value="${d}"${e && e.flow.days === d ? ' selected' : ''}>${d} ngày</option>`).join('')}</select></span></div>` + (!e ? tLoading('econ') : `<p class="small muted">Không tính bot.</p>
      <div class="kv"><span>Vàng trong túi nhân vật</span><span>${C.fmt(e.carried)}</span></div>
      <div class="kv"><span>Vàng gửi Thủ Kho</span><span>${C.fmt(e.banked)}</span></div>
      <div class="kv"><span>Tổng</span><span><b>${C.fmt(e.carried + e.banked)}</b></span></div>
      <h4>Ngọc đang có</h4>${Object.entries(e.jewels).map(([k, n]) => `<div class="kv"><span>${C.esc(itName(k))}</span><span>${C.fmt(n)}</span></div>`).join('')}
      <h4>Vàng vào / ra theo nguồn</h4>${e.flow.by_reason.length ? `<table class="adm-table"><tr><th>Nguồn</th><th>Thu</th><th>Chi</th><th>Số lần</th></tr>${e.flow.by_reason.map((r) => `<tr><td>${C.esc(r.reason)}</td><td class="n" style="color:var(--good)">+${C.fmt(r.in || 0)}</td><td class="n" style="color:var(--bad)">${C.fmt(r.out || 0)}</td><td class="n">${C.fmt(r.n)}</td></tr>`).join('')}</table>` : '<p class="small muted">Chưa có.</p>'}
      <h4>⚠ Tăng vàng bất thường (24 giờ)</h4><p class="small muted">Nhân vật tăng ròng hơn ${C.fmt(e.anomaly_limit)} vàng trong 24 giờ (đổi ở rules.json <code>admin_tools.anomaly_gold_day</code>).</p>
      ${e.anomalies.length ? e.anomalies.map((a) => `<div class="btn-row"><span class="grow">${C.esc(a.name || '#' + a.user_id)}: <b style="color:var(--bad)">+${C.fmt(a.net)}</b></span>${a.name ? `<button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(a.name)}">Tra</button>` : ''}</div>`).join('') : '<p class="small" style="color:var(--good)">Không có ai.</p>'}`),
    // D3: sự kiện bật / tắt được có nút ngay trên dòng (tắt: bỏ lần mở theo lịch, mở tay vẫn được)
    events: (l) => !l ? tLoading('events') : !l.length ? '<p class="small muted">Không có sự kiện nào.</p>' : `<p class="small muted">Công tắc tắt: bỏ các lần mở theo lịch cho tới khi bật lại (giữ qua khởi động lại server); nút Mở ngay ở thẻ Mở sự kiện ngay vẫn dùng được.</p><table class="adm-table"><tr><th>Sự kiện</th><th>Lúc</th><th>Trạng thái</th><th></th></tr>${evRows(l, (x) => `<tr${x.off ? ' class="ev-off"' : ''}><td>${C.esc(x.name)}</td>${evCells(x)}<td>${x.can_off ? admSwitch('t-ev-switch', !x.off, x.name, `data-id="${C.esc(x.id)}"`) : ''}</td></tr>`, 4)}</table>`,
    stats: (s) => !s ? tLoading('stats') : `<p class="small muted">${C.fmt(s.players)} nhân vật người chơi (không tính bot).</p>
      <h4>Theo lớp</h4><table class="adm-table"><tr><th>Lớp</th><th>Số nhân vật</th><th>Gục TB</th><th>Đồ sát</th><th>Tỉ lệ thắng</th></tr>${Object.keys(C.CLASSES).map((c) => { const a = s.by_cls[c] || { n: 0, deaths: 0 }, p = s.pvp[c]; return `<tr><td>${C.esc(clsName(c))}</td><td class="n">${C.fmt(a.n)}</td><td class="n">${C.fmt(a.deaths)}</td><td class="n">${p ? C.fmt(p.n) : 0}</td><td class="n">${p ? Math.round(p.win * 100) + '%' : '—'}</td></tr>`; }).join('')}</table>
      <p class="small muted">Đồ sát thật: ${C.fmt(s.pk_total)} trận có thắng thua.</p>
      <h4>Theo chuyển sinh</h4>${['0', '1–5', '6–10', '11–30', '31–50', '51+'].map((b) => `<div class="kv"><span>CS ${b}</span><span>${C.fmt(s.by_cs[b] || 0)}</span></div>`).join('')}
      <h4>Theo cấp</h4>${Object.keys(s.by_lv).map(Number).sort((a, b) => a - b).map((lv) => `<div class="kv"><span>Cấp ${lv}–${lv + 19}</span><span>${C.fmt(s.by_lv[lv])}</span></div>`).join('')}`,
    ipg: (g) => !g ? tLoading('ipg') : `<p class="small muted">Tài khoản đăng nhập gần nhất cùng một địa chỉ IP (IP được che bớt). Cùng IP chưa chắc là một người (quán net, nhà có nhiều người chơi); lì xì qua lại nhiều trong nhóm là dấu hiệu đáng xem.</p>
      ${g.length ? g.map((x) => `<div class="item"><div class="grow"><div class="name"><code>${C.esc(x.ip)}</code> · ${x.accounts.length} tài khoản</div>
        <div class="btn-row">${x.accounts.map((a) => `<button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(a.username)}">@${C.esc(a.username)}</button>`).join('')}</div>
        <div class="small ${x.lixi.n ? '' : 'muted'}">Lì xì trong nhóm (30 ngày): ${C.fmt(x.lixi.n)} lần, ${C.fmt(x.lixi.gold)} vàng</div></div></div>`).join('') : '<p class="small" style="color:var(--good)">Không có nhóm nào.</p>'}`,
    ann: (l) => !l ? tLoading('ann') : `<p class="small muted">Gửi vào kênh hệ thống: lặp lại mỗi N phút (tối thiểu 10) hoặc mỗi ngày lúc HH:MM (giờ Việt Nam). Điền một trong hai. Bấm 💾 Lưu để áp dụng.</p>
      <div id="adm-ann-list">${l.map((a, i) => `<div class="adm-ann-row" data-i="${i}" data-id="${C.esc(a.id || '')}"><input type="text" name="text" maxlength="200" value="${C.esc(a.text || '')}" placeholder="Nội dung"><div class="btn-row"><label class="small">Mỗi <input type="number" name="every_min" min="10" value="${a.every_min || ''}" style="width:4.5em"> phút</label><label class="small">hoặc lúc <input type="time" name="at" value="${C.esc(a.at || '')}"></label><button class="btn small-btn danger" data-adm="t-ann-del" data-i="${i}" aria-label="Xóa thông báo">✖</button></div></div>`).join('') || '<p class="small muted">Chưa có thông báo hẹn giờ.</p>'}</div>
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
        ${groups.map((g) => `<h4>${C.esc(g)}</h4>${l.filter((x) => x.group === g).map((x) => `<div class="kv drop-row"><span>${x.changed ? '<b class="up">●</b> ' : ''}${C.esc(x.label)}<br><span class="small muted">mặc định ${x.kind === 'chance' ? pc(x.default) + '%' : C.fmt(x.default)}${x.kind === 'weight' ? ` · đang ≈ ${pc(x.value / jsum)}% mỗi lần rơi ngọc` : ''}</span></span><span>${inp(x)}</span></div>`).join('')}`).join('')}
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
        ${row('prices', 'Giá tờ bàn cược vàng', '', list(s.prices.default), `<input type="text" id="adm-lt-prices" value="${C.esc(list(s.prices.value))}" style="width:12em">`)}
        ${row('fun_prices', 'Giá tờ bàn chơi vui (xu)', '', list(s.fun_prices.default), `<input type="text" id="adm-lt-fun" value="${C.esc(list(s.fun_prices.value))}" style="width:12em">`)}
        <div class="btn-row"><button class="btn primary" data-adm="t-loto-save">💾 Lưu</button><button class="btn" data-adm="t-loto-reset">↺ Về mặc định</button></div>`;
    },
    sim: () => {
      const mode = (id) => `<select id="${id}"><option value="typical">Điển hình</option><option value="strong">Chăm</option><option value="max">Tối đa</option></select>`;
      const kmax = C.TR().maxKLimit || 100;
      return `<p class="small muted">Chạy nền trên server, xong thì kết quả hiện thành thông báo (vài giây tới vài phút). Mỗi lần chỉ một mô phỏng.</p>
      <h4>Ma trận đồ sát (16 cặp lớp)</h4>
      <div class="kv"><span>Bên A</span><span>CS <input type="number" id="adm-sm-ka" min="0" max="${kmax}" value="10" style="width:4.5em"> ${mode('adm-sm-ma')}</span></div>
      <div class="kv"><span>Bên B</span><span>CS <input type="number" id="adm-sm-kb" min="0" max="${kmax}" value="10" style="width:4.5em"> ${mode('adm-sm-mb')}</span></div>
      <div class="kv"><span>Số trận mỗi chiều</span><span><input type="number" id="adm-sm-n" min="1" max="30" value="8" style="width:4.5em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-sim-matrix">▶ Chạy ma trận</button></div>
      <h4>Hành trình (một lớp từ cấp 1)</h4>
      <div class="kv"><span>Lớp</span><span><select id="adm-sj-cls">${Object.keys(C.CLASSES).map((c) => `<option value="${c}">${C.esc(clsName(c))}</option>`).join('')}</select></span></div>
      <div class="kv"><span>Tới CS</span><span><input type="number" id="adm-sj-rb" min="0" max="10" value="2" style="width:4.5em"></span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-sim-journey">▶ Chạy hành trình</button></div>
      <h4>Trùm sự kiện (độ khó)</h4>
      <p class="small muted">Vài người cùng mốc đánh trùm phòng sự kiện như trên server (mốc phòng, Thức Tỉnh, máu chung, hệ số sức quái ở thẻ Kiểu đánh chung). Mục tiêu tham khảo: 10–25 vòng.</p>
      <div class="kv"><span>Sự kiện</span><span><select id="adm-se-ev"><option value="ds">Quảng Trường Quỷ</option><option value="bc">Lâu Đài Máu</option><option value="kal">Kalima</option></select></span></div>
      <div class="kv"><span>Người đánh</span><span><input type="number" id="adm-se-n" min="1" max="3" value="3" style="width:3.5em"> người, CS <input type="number" id="adm-se-k" min="0" max="${kmax}" value="45" style="width:4.5em"> ${mode('adm-se-mode')}</span></div>
      <div class="btn-row"><button class="btn primary" data-adm="t-sim-event">▶ Chạy trùm sự kiện</button></div>`;
    },
    tetpv: () => `<p class="small muted">Chỉ máy này của anh thấy: bật mọi hiệu ứng Tết (bản đồ, lên cấp, màn hình, nhạc) để xem trước, không đổi gì cho người khác và không bật chế độ Tết của server. Tải lại trang để thấy đủ.</p>
      <div class="btn-row"><span class="grow">Xem trước</span>${admSwitch('t-tetpv', tetPreview(), 'Xem trước Tết')}</div>`,
  };
  function admTCard(k) {
    const d = admT[k];
    const btn = T_OPS[k] ? `<button class="btn small-btn" data-adm="t-load" data-k="${k}">${d == null ? 'Xem' : '↻'}</button>` : '';
    return `<div class="card adm-tool" id="adm-t-${k}"><div class="row"><h3 class="grow">${T_TITLE[k]}</h3>${btn}</div>${T_BODY[k](d)}</div>`;
  }
  // D1: thẻ công cụ theo tab
  const T_GROUP = { maint: 'server', health: 'server', bots: 'server', econ: 'econ', events: 'events', stats: 'players', ipg: 'players', ann: 'server', drops: 'econ', loto: 'events', sim: 'server', tetpv: 'events' };
  function viewAdmTools() {
    if (!isAdminRole()) return '';
    return ['maint', 'health', 'bots', 'econ', 'events', 'stats', 'ipg', 'ann', 'drops', 'loto', 'sim', ...(C.RULES.tet ? ['tetpv'] : [])].map((k) => admSec(T_GROUP[k], admTCard(k))).join('');
  }
  // 🔍 Tìm nhanh: lọc thẻ theo tiêu đề (bỏ dấu), mục lục bấm để cuộn tới
  let admQ = '';
  const admFold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  function admCards() { const v = C.$('#adm-search'); return v ? [...v.parentElement.parentElement.querySelectorAll(':scope > .card')].filter((c) => c.id !== 'adm-find') : []; }
  function admFilter() {
    const q = admFold(admQ.trim()), cards = admCards();
    cards.forEach((c) => { const h = c.querySelector('h3'); c.hidden = !!q && !(h && admFold(h.textContent).includes(q)); });
    const toc = C.$('#adm-toc');
    if (toc) toc.innerHTML = cards.filter((c) => !c.hidden).map((c, i) => { const h = c.querySelector('h3'); return h ? `<button class="btn small-btn" data-adm="t-goto" data-i="${cards.indexOf(c)}">${C.esc(h.textContent.trim())}</button>` : ''; }).join('');
  }
  function viewAdmFind() {
    setTimeout(admFilter, 0);
    return `<div class="card" id="adm-find"><input type="search" id="adm-search" value="${C.esc(admQ)}" placeholder="Tìm mục quản trị (vd. bảo trì, bot, Tết)" autocomplete="off" aria-label="Tìm mục quản trị">
      <details class="adm-toc-box"><summary class="small">Mục lục</summary><div class="btn-row" id="adm-toc"></div></details></div>`;
  }
  // 🔁 / 📝 ở thẻ tra cứu: ghi chú quản trị, lịch sử đồ và vàng (trả lại)
  function viewAdmUserTools(u) {
    if (!isAdminRole()) return '';
    if (!admT.notes || admT.notes.uid !== u.id) { if (admT.notesFor !== u.id) { admT.notesFor = u.id; setTimeout(() => admNotes(u.id), 0); } }
    const n = admT.notes && admT.notes.uid === u.id ? admT.notes.list : null;
    const h = admT.hist && admT.hist.uid === u.id ? admT.hist : null;
    const gearRows = h ? h.gear.map((g) => `<tr><td>${vnDate(g.at)}</td><td>${C.esc(g.name || g.base)}${g.rarity && g.rarity !== 'normal' ? ` <span class="muted">${C.esc(g.rarity)}</span>` : ''}</td><td>${g.action === 'in' ? '<span style="color:var(--good)">vào</span>' : '<span style="color:var(--bad)">ra</span>'}</td><td class="small">${C.esc(g.reason || '')}${g.ref ? ` <span class="muted">${C.esc(g.ref)}</span>` : ''}</td><td>${g.action === 'out' ? `<button class="btn small-btn" data-adm="t-restore-gear" data-uid="${u.id}" data-base="${C.esc(g.base)}" data-name="${C.esc(g.name || g.base)}">↩ Trả lại</button>` : ''}</td></tr>`).join('') : '';
    const goldRows = h ? h.gold.map((l) => `<tr><td>${vnDate(l.at)}</td><td class="small">${C.esc(l.reason)}${l.ref ? ` <span class="muted">${C.esc(l.ref)}</span>` : ''}</td><td class="n" style="color:var(${l.delta < 0 ? '--bad' : '--good'})">${l.delta > 0 ? '+' : ''}${C.fmt(l.delta)}</td><td class="n">${C.fmt(l.balance)}</td><td>${l.delta < 0 ? `<button class="btn small-btn" data-adm="t-restore-gold" data-uid="${u.id}" data-amount="${-l.delta}">↩ Trả lại</button>` : ''}</td></tr>`).join('') : '';
    return `<div class="card" id="adm-notes"><h3>📝 Ghi chú quản trị</h3><p class="small muted">Chỉ quản trị thấy. Mỗi ghi chú lưu kèm người viết, giờ viết.</p>
        ${n == null ? '<p class="small muted">Đang tải…</p>' : n.length ? n.map((x) => `<div class="small"><span class="muted">${vnDate(x.at)} · ${C.esc(x.by || '')}:</span> ${C.esc(x.text || '')}</div>`).join('') : '<p class="small muted">Chưa có ghi chú.</p>'}
        <form id="adm-note" class="chat-form" data-uid="${u.id}"><input type="text" id="adm-note-text" maxlength="300" placeholder="vd. đã cảnh cáo vì chửi bậy" autocomplete="off"><button class="btn" type="submit">Ghi</button></form></div>
      <div class="card" id="adm-hist"><div class="row"><h3 class="grow">🔁 Lịch sử đồ, vàng (khôi phục)</h3><button class="btn small-btn" data-adm="t-hist" data-uid="${u.id}">${h ? '↻' : 'Xem'}</button></div>
        <p class="small muted">60 dòng mới nhất. Lịch sử đồ chỉ lưu loại đồ và độ hiếm, không lưu cấp ép, dòng cộng thêm, Excellent: khi trả lại anh nhập cấp ép; cần đủ dòng thì dùng "Tặng trang bị" ở Chỉnh nhân vật.</p>
        ${h ? `<h4>Đồ hiếm</h4>${gearRows ? `<div class="adm-scroll"><table class="adm-table"><tr><th>Lúc</th><th>Món</th><th>Vào / ra</th><th>Lý do</th><th></th></tr>${gearRows}</table></div>` : '<p class="small muted">Chưa có.</p>'}
        <h4>Vàng</h4>${goldRows ? `<div class="adm-scroll"><table class="adm-table"><tr><th>Lúc</th><th>Lý do</th><th>Thay đổi</th><th>Số dư</th><th></th></tr>${goldRows}</table></div>` : '<p class="small muted">Chưa có.</p>'}` : ''}</div>`;
  }
  async function admNotes(uid) {
    try { admT.notes = { uid, list: (await C.Net.admin('notes', { uid })).notes }; } catch (e) { return; }
    const el = C.$('#adm-notes');
    if (el && C.adm.user && C.adm.user.id === uid) { const kept = C.keepInputs(el), box = el.parentElement; el.outerHTML = viewAdmUserTools(C.adm.user); C.restoreInputs(box, kept); }
  }
  async function onAdmTool(t) {
    const d = t.dataset, op = d.adm;
    if (op === 't-load') return admTLoad(d.k);
    if (op === 't-tab') { C.setPref('hl-admtab', d.k); admQ = ''; C.render(); C.$('#view').scrollTop = 0; return; }
    if (op === 't-alerts') return loadAdmAlerts(true);
    if (op === 't-alert-hide') return admHide([d.key]);
    if (op === 't-alerts-hide-all') return admHide(admVisible().map((x) => x.key).filter(Boolean));
    if (op === 't-alerts-show') { C.setPref('hl-adm-hide', '[]'); C.prefsNow(); C.render(); return; }
    if (op === 't-alog') {
      for (const k of Object.keys(alogF)) alogF[k] = ((C.$(`#adm-alog-${k}`) || {}).value || '').trim();
      try { C.adm.alog = { uid: null, log: (await C.Net.admin('admin_log_search', { admin: alogF.admin, cmd: alogF.op, from: alogF.from, to: alogF.to })).log }; } catch (e) { C.toast(e.msg, true); return; }
      return C.render();
    }
    if (op === 't-alog-csv') { if (C.adm.alog && C.adm.alog.log) alogCsv(C.adm.alog.log); return; }
    if (op === 't-ev-switch') {
      try { const r = await C.Net.admin('event_switch', { id: d.id, on: d.on === '1' }); admT.events = r.events; C.toast(r.msg); } catch (e) { C.toast(e.msg, true); return; }
      C.evMenu.at = 0;
      return admTPaint('events');
    }
    if (op === 't-goto') { const c = admCards()[+d.i]; if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (op === 't-tetpv') {
      try { if (tetPreview()) localStorage.removeItem('hl_tet_preview'); else localStorage.setItem('hl_tet_preview', '1'); } catch (e) { C.toast('Trình duyệt không cho lưu.', true); return; }
      if (window.TetFx) window.TetFx.set(window.TetFx.info);
      C.toast(tetPreview() ? 'Đã bật xem trước Tết trên máy này. Tải lại trang để thấy đủ.' : 'Đã tắt xem trước Tết.');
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
          const v = (id) => Number(String((C.$(`#adm-lt-${id}`) || {}).value || '').replace(',', '.'));
          const list = (id) => String((C.$(`#adm-lt-${id}`) || {}).value || '').split(/[^0-9]+/).filter(Boolean).map(Number);
          payload = { call_ms: Math.round(v('call') * 1000), sell_ms: Math.round(v('sell') * 1000), max_tickets: Math.round(v('max')), house_cut: Math.round(v('cut') * 10) / 1000, prices: list('prices'), fun_prices: list('fun') };
        }
        const r = await C.Net.admin('loto_set', payload);
        admT.loto = r.settings; C.toast(r.msg); return admTPaint('loto');
      }
      if (op === 't-drops-save' || op === 't-drops-reset') {
        let payload;
        if (op === 't-drops-reset') { if (!confirm('Đưa mọi tỉ lệ rơi về mặc định?')) return; payload = { reset: true }; }
        else {
          const rates = {};
          for (const el of document.querySelectorAll('#adm-t-drops [data-drop-id]')) {
            const v = Number(String(el.value).replace(',', '.'));
            if (!Number.isFinite(v) || v < 0 || (el.dataset.kind === 'chance' && v > 100)) { C.toast('Số không hợp lệ: tỉ lệ 0–100%, trọng số ≥ 0.', true); el.focus(); return; }
            rates[el.dataset.dropId] = el.dataset.kind === 'chance' ? Math.round(v * 100) / 10000 : v;
          }
          payload = { rates };
        }
        const r = await C.Net.admin('drop_rates_set', payload);
        admT.drops = r.rates; C.toast(r.msg); return admTPaint('drops');
      }
      if (op === 't-ann-save') { const r = await C.Net.admin('announce_schedule', { list: annRead() }); admT.ann = r.announcements; C.toast(r.msg); return admTPaint('ann'); }
      if (op === 't-maint') {
        const p = { action: d.action };
        if (d.action === 'schedule') {
          p.minutes = Math.max(0, Math.trunc(+((C.$('#adm-mt-min') || {}).value || 0)));
          p.msg = (C.$('#adm-mt-msg') || {}).value || '';
          if (!confirm(p.minutes === 0 ? 'Bật bảo trì NGAY? Người không phải quản trị bị ngắt kết nối.' : `Hẹn bảo trì sau ${p.minutes} phút? Cả server được báo.`)) return;
        } else p.gift = Math.max(0, Math.trunc(+((C.$('#adm-mt-gift') || {}).value || 0)));
        const r = await C.Net.admin('maintenance', p);
        admT.maint = r.maintenance; C.toast(r.msg); return admTPaint('maint');
      }
      if (op === 't-sim-matrix') {
        const v = (id) => (C.$(`#${id}`) || {}).value;
        const r = await C.Net.admin('sim_matrix', { ka: +v('adm-sm-ka') || 0, ma: v('adm-sm-ma'), kb: +v('adm-sm-kb') || 0, mb: v('adm-sm-mb'), n: +v('adm-sm-n') || 8 });
        return C.toast(r.msg);
      }
      if (op === 't-sim-event') {
        const v = (id) => (C.$(`#${id}`) || {}).value;
        const r = await C.Net.admin('sim_event', { ev: v('adm-se-ev'), k: +v('adm-se-k') || 0, mode: v('adm-se-mode'), n: +v('adm-se-n') || 3 });
        return C.toast(r.msg);
      }
      if (op === 't-sim-journey') {
        const r = await C.Net.admin('sim_journey', { cls: (C.$('#adm-sj-cls') || {}).value, rebirths: +((C.$('#adm-sj-rb') || {}).value || 0) });
        return C.toast(r.msg);
      }
      if (op === 't-hist') { admT.hist = { uid: +d.uid, ...(await C.Net.admin('history', { uid: +d.uid })).history }; return C.render(); }
      if (op === 't-restore-gear') {
        const s = prompt(`Trả lại ${d.name}. Cấp ép (+0 tới +15):`, '0');
        if (s == null) return;
        const up = Math.min(15, Math.max(0, Math.trunc(+s || 0)));
        const r = await C.Net.admin('give_gear', { uid: +d.uid, base: d.base, up, opt: 0, exc: [] });
        return C.toast(r.msg || 'Đã trả lại.');
      }
      if (op === 't-restore-gold') {
        if (!confirm(`Trả lại ${C.fmt(+d.amount)} vàng cho nhân vật này?`)) return;
        const r = await C.Net.admin('add_gold', { uid: +d.uid, amount: +d.amount });
        C.toast(r.msg || 'Đã trả lại.');
        if (C.adm.user) C.adm.user = (await C.Net.admin('lookup', { name: C.adm.user.username })).user;
        return C.render();
      }
    } catch (e) { C.toast(e.msg, true); }
  }
  // thẻ "Đang online" (tự cập nhật: `admOnline` chỉ thay thẻ này, không vẽ lại cả trang)
  function viewAdmOnline() {
    return `<div class="card" id="adm-online"><div class="row"><h3 class="grow">Đang online${C.adm.online ? `: ${C.adm.online.count}` : ''}</h3><span class="small muted" title="Tự cập nhật mỗi ${C.ADM_ONLINE_MS / 1000} giây khi đang mở tab Quản trị">● trực tiếp</span><button class="btn small-btn" data-adm="online-reload" title="Tải lại ngay" aria-label="Tải lại danh sách đang online">↻</button></div>
        ${C.adm.online ? (C.adm.online.players.length ? `<div class="list">${C.adm.online.players.map((o) => `<div class="item"><button class="grow adm-who" data-act="profile" data-uid="${o.id}" aria-label="Xem hồ sơ ${C.esc(o.name)}"><div class="name">${C.esc(o.name)} <span class="small muted">›</span></div><div class="small muted">${C.CLASSES[o.cls] ? C.CLASSES[o.cls].name : ''} · CS ${o.rebirths || 0} · cấp ${o.level} · ${C.esc((C.WORLD.maps[o.map] || {}).name || o.map)}${o.account ? ` · @${C.esc(o.account)}` : ''}</div></button>${isAdminRole() ? `<button class="btn small-btn" data-adm="goto_player" data-uid="${o.id}" title="Tới chỗ người này" aria-label="Tới chỗ ${C.esc(o.name)}">📍</button>` : ''}${isAdminRole() ? `<button class="btn small-btn" data-act="dm-open" data-uid="${o.id}" title="Nhắn riêng" aria-label="Nhắn riêng cho ${C.esc(o.name)}">💬</button>` : ''}${isAdminRole() ? `<button class="btn small-btn" data-adm="to_village" data-uid="${o.id}" title="Đưa về Làng (gỡ kẹt)" aria-label="Đưa về Làng: ${C.esc(o.name)}">🏠</button>` : ''}<button class="btn small-btn" data-adm="online-lookup" data-name="${C.esc(o.name)}">Tra</button></div>`).join('')}</div>` : '<p class="small muted">Không có ai.</p>') : ''}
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
        <p class="small muted">Khi người đánh đã chuyển sinh hoặc cao hơn trùm từ ${C.RULES.awakenZone ? C.RULES.awakenZone.level_gap : 10} cấp, trùm "thức tỉnh": máu tăng để trận kéo dài ít nhất mục tiêu lượt, công, thủ, phần thưởng tăng theo. Số lớn hơn = trùm trâu hơn. 0 = tắt.</p>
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
    const R = C.RULES.bloodMoon, rw = st.rewards || R.topRewards, medal = ['🥇', '🥈', '🥉'];
    // tên ngọc đầy đủ (không cắt "Ngọc "): bộ tên mới / bản tiếng Anh đổi theo nguyên tên
    const head = R.jewels.map((id) => `<th>${C.esc((C.ITEMS[id] || {}).name || id)}</th>`).join('');
    const rows = rw.map((m, i) => `<tr><th>${medal[i] || ''} Hạng ${i + 1}</th>${R.jewels.map((id) => `<td><input type="number" min="0" max="${R.rewardMax}" step="1" id="adm-bm-rw-${i}-${id}" value="${(m || {})[id] || 0}" aria-label="Hạng ${i + 1}: ${C.esc((C.ITEMS[id] || {}).name || id)}"></td>`).join('')}</tr>`).join('');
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
      if (!fightLoading) { fightLoading = true; C.Net.admin('fight_styles').then((r) => { fightSt = r.fight_styles; C.render(); }, (e) => C.toast(e.msg, true)).finally(() => { fightLoading = false; }); }
      return '<div class="card" id="adm-fight"><h3>⚔ Kiểu đánh chung</h3><p class="small muted">Đang tải…</p></div>';
    }
    const F = fightSt;
    const evRows = F.events.map((e) => `<div class="kv"><span>${C.esc(e.name)}</span><span>${e.allowed.length > 1 ? `<select data-fight-ev="${e.id}" aria-label="${C.esc(e.name)}">${e.allowed.map((a) => `<option value="${a.id}" ${a.id === e.style ? 'selected' : ''}>${C.esc(a.name)}${a.id === e.default ? ' (mặc định)' : ''}</option>`).join('')}</select>` : `<b>${C.esc(e.allowed[0] ? e.allowed[0].name : e.style)}</b> <span class="small muted">(cố định)</span>`}</span></div>`).join('');
    const pRow = (x) => `<label class="small">${C.esc(x.label)} <input type="number" step="any" min="${x.min}" max="${x.max}" data-fight-param="${x.key}" value="${x.value}" style="width:7em"> <span class="muted">${x.value !== x.default ? `● mặc định ${x.default}` : 'mặc định'}</span></label>`;
    const pRows = F.params.filter((x) => !x.key.startsWith('tien.') && !x.key.startsWith('ev.')).map(pRow).join('');
    // 💪 Sức quái sự kiện (DECISIONS "Quản trị chỉnh sức quái sự kiện"): mỗi sự kiện một hàng máu / công / thủ
    const pBy = Object.fromEntries(F.params.map((x) => [x.key, x]));
    const evIn = (id, k, w) => { const x = pBy[`ev.${id}.${k}`]; return x ? `<input type="number" step="any" min="${x.min}" max="${x.max}" data-fight-param="${x.key}" value="${x.value}" aria-label="${C.esc(x.label)}" title="${C.esc(w)}${x.value !== x.default ? ` (mặc định ${x.default})` : ''}" class="${x.value !== x.default ? 'changed' : ''}" style="width:4.5em">` : ''; };
    const evTune = (F.tune || []).map((e) => `<tr><td>${C.esc(e.name)}</td><td>${evIn(e.id, 'hp', 'Máu')}</td><td>${evIn(e.id, 'atk', 'Công')}</td><td>${evIn(e.id, 'def', 'Thủ')}</td></tr>`).join('');
    const tRows = F.params.filter((x) => x.key.startsWith('tien.')).map(pRow).join('');
    return `<div class="card" id="adm-fight"><h3>⚔ Kiểu đánh chung</h3>
      <p class="small muted">Cách nhiều người đánh chung một con quái. ${Object.entries(FIGHT_HELP).map(([k, v]) => `<span><b>${C.esc(F.styles[k])}</b>: <span>${v}</span>.</span>`).join(' ')}</p>
      <h4 class="set-sec">Kiểu theo sự kiện</h4>${evRows}
      <h4 class="set-sec">Thông số từng kiểu</h4><div class="fight-params">${pRows}</div>
      <h4 class="set-sec">👑 Sức Tiên nhân (Tứ Cực)</h4><p class="small muted">Nhân thêm máu / công / thủ của lính Tiên nhân và Tiên Tôn sau khi đã mạnh theo chuyển sinh người đánh (1 = như công thức; 0,1–20).</p><div class="fight-params">${tRows}</div>
      ${evTune ? `<h4 class="set-sec">💪 Sức quái sự kiện</h4><p class="small muted">Nhân thêm máu / công / thủ quái của từng sự kiện, sau khi đã mạnh theo chuyển sinh (1 = như công thức; 0,1–20). Lâu Đài Máu, Quảng Trường Quỷ, Kalima: cả quái thường lẫn trùm. Cổ Long: máu nhân lúc xuất hiện lần sau.</p>
      <div class="adm-ev-tune"><table class="small"><thead><tr><th>Sự kiện</th><th>Máu ×</th><th>Công ×</th><th>Thủ ×</th></tr></thead><tbody>${evTune}</tbody></table></div>` : ''}
      <div class="btn-row"><button class="btn primary" data-adm="fight_styles_set">💾 Lưu</button><button class="btn" data-adm="fight_styles_set" data-reset="1">↺ Về mặc định</button></div>
      <p class="small muted">Có hiệu lực ngay với trận mở sau khi lưu; giữ qua khởi động lại (nhật ký quản trị).</p></div>`;
  }
  // Tứ Cực: kiểm tra / sửa mượn sức hình nhân (DECISIONS "Tứ Cực: quản trị kiểm tra mượn sức hình nhân")
  let effigySt = null, effigyLoading = false;
  // ⚔ Chiến Trường: lời tuyên chiến đang chờ, trận hẹn, trận đang đánh (bấm 🔄 để tải)
  let bfSt = null;
  function viewAdmBf() {
    const st = { pending: 'Chờ trả lời', scheduled: 'Đã hẹn', live: 'Đang đánh' };
    const when = (t) => (t ? new Date(t * 1000).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
    const tag = (g) => (g ? `[${C.esc(g.tag)}]` : '[?]');
    const rows = (bfSt || []).map((r) => `<div class="item"><div class="grow"><div>#${r.id} ${tag(r.a)} đấu ${tag(r.b)} · ${r.size}v${r.size}${r.points ? ` · <b class="num">${r.points.a} – ${r.points.b}</b>` : ''}</div>
        <div class="small muted">${st[r.status] || r.status}${r.status === 'live' ? '' : ` · ${r.mode === 'now' ? 'đánh ngay' : 'lúc'} ${when(r.at)}`}</div></div>
        ${r.status === 'live' ? `<button class="btn small-btn danger" data-adm="bf_finish" data-id="${r.id}">⏹ Kết thúc</button>` : `<button class="btn small-btn primary" data-adm="bf_start" data-id="${r.id}">▶ Bắt đầu ngay</button>`}</div>`).join('');
    return `<div class="card" id="adm-bf"><h3>⚔ Chiến Trường</h3>
      <p class="small muted">Bắt đầu ngay một trận hẹn / lời tuyên chiến (bỏ qua giờ hẹn, kể cả lời chưa được nhận), hoặc kết thúc sớm trận đang đánh (chốt theo điểm hiện tại, trả thưởng như hết giờ).</p>
      <div class="btn-row"><button class="btn" data-adm="bf_list">🔄 Tải danh sách</button></div>
      ${bfSt == null ? '' : rows ? `<div class="list">${rows}</div>` : '<p class="small muted">Không có trận nào đang chờ / hẹn / đánh.</p>'}
    </div>`;
  }
  function admEffigyHtml() {
    if (!effigySt && !effigyLoading) { effigyLoading = true; C.Net.admin('effigy_list').then((r) => { effigySt = r.effigy || []; C.render(); }, () => {}).finally(() => { effigyLoading = false; }); }
    const list = effigySt || [], stale = list.filter((x) => x.stale).length;
    const rows = list.map((x) => `<div class="item"><div class="grow"><div class="name">${C.esc(x.name)}${x.bot ? ' 🤖' : ''} <span class="small muted">· hình nhân ${C.esc(((C.poleState && C.poleState.seats.find((st) => st.dir === x.dir)) || {}).name || x.dir)}</span></div>
        <div class="small muted">Đang dùng: Cấp ${x.level} · CS ${x.rebirths} · thật: Cấp ${x.real_level} · CS ${x.real_rebirths} · ở ${C.esc((C.WORLD.maps[x.map] || {}).name || x.map)}${x.battle ? ' · ⚔ đang trận' : ''}${x.xp ? ` · kinh nghiệm chờ cộng ${C.fmt(x.xp)}` : ''}</div>
        ${x.stale ? `<div class="small" style="color:var(--bad)">⚠ ${C.esc(x.stale)}</div>` : ''}</div>
        <button class="btn small-btn ${x.stale ? 'primary' : ''}" data-adm="effigy_fix" data-uid="${x.uid}">↩ Trả sức</button></div>`).join('');
    return `<h4 class="set-sec">💪 Mượn sức hình nhân</h4>
      <p class="small muted">Người (cả bot) đang dùng chỉ số hình nhân lúc Tiên nhân. Bình thường tự trả khi hết Tiên nhân / rời bản đồ cực; ⚠ là ca còn giữ sức mượn bất thường. Trả sức: về nhân vật thật ngay (kể cả đang trận), kinh nghiệm chờ cộng vào nhân vật thật; database luôn là nhân vật thật.</p>
      ${effigySt == null ? '<p class="small muted">Đang tải…</p>' : list.length ? `<div class="list">${rows}</div>` : '<p class="small muted">Không ai đang mượn sức hình nhân.</p>'}
      <div class="btn-row"><button class="btn" data-adm="effigy_list">🔄 Kiểm tra lại</button><button class="btn" data-adm="effigy_fix" data-stale="1" ${stale ? '' : 'disabled'}>🩹 Sửa ca bất thường (${stale})</button><button class="btn danger" data-adm="effigy_fix" data-all="1" ${list.length ? '' : 'disabled'}>↩ Trả sức tất cả</button></div>`;
  }
  function viewAdmPoles() {
    if (!isAdminRole()) return '';
    C.loadPoles();
    const seats = (C.poleState && C.poleState.seats) || [];
    const iv = C.poleState && C.poleState.inv;
    const held = seats.filter((st) => st.holder).length;
    return `<div class="card" id="adm-poles"><h3>✦ Tứ Cực</h3>
      <p class="small muted">Tiên nhân chỉ đánh các cực đang có chủ (hiện ${held}/4). Tranh Bá cần ít nhất 2 cực có chủ. Đưa về thần thú: chủ cực mất ghế, vẫn nhận lộc truyền thừa như khi rời cực. Bỏ miễn: người vừa đoạt cực hết thời gian miễn khiêu chiến, ai cũng đánh được ngay.</p>
      <div class="btn-row"><button class="btn" data-adm="tien_start" ${iv && iv.active ? 'disabled' : ''}>🌫 Tiên nhân xâm chiếm</button><button class="btn" data-adm="tien_end" ${iv && iv.active ? '' : 'disabled'}>🛑 Kết thúc Tiên nhân</button><button class="btn" data-adm="tranh_ba_run" ${held >= 2 ? '' : 'disabled'}>🏆 Chạy Tranh Bá</button><button class="btn" data-adm="pole_bot_wave" title="Bot có cánh cấp 3, đã chuyển sinh lên đài khiêu chiến liền một chuỗi (như giờ tranh cực ${C.esc((((C.RULES.poles || {}).bot_waves || {}).times || []).join(', '))})">⚔ Giờ tranh cực (bot)</button></div>
      <div class="list">${seats.map((st) => `<div class="item"><div class="grow"><div class="name">${C.esc(st.name)}</div><div class="small muted">${st.holder ? `Chủ cực: ${C.esc(st.holder.name)}` : `Thần thú giữ: ${C.esc(st.beast.name)}`}</div></div><button class="btn small-btn" data-adm="pole_unshield" data-dir="${st.dir}" ${st.holder && st.holder.shield_s > 0 ? '' : 'disabled'} title="Bỏ thời gian miễn khiêu chiến sau khi đoạt cực: khiêu chiến được ngay">🛡 Bỏ miễn${st.holder && st.holder.shield_s > 0 ? ` (${Math.ceil(st.holder.shield_s / 60)} phút)` : ''}</button><button class="btn small-btn" data-adm="pole_reset" data-dir="${st.dir}" data-name="${C.esc(st.name)}" ${st.holder ? '' : 'disabled'}>Về thần thú</button></div>`).join('')}</div>
      ${admEffigyHtml()}</div>`;
  }
  function viewAdmBloodMoon() {
    const R = C.RULES.bloodMoon, st = C.bm || { open: false, top: [], players: 0, bots: 0, drops: 0 };
    const state = st.open ? `<b style="color:var(--bad)">Đang mở</b> · còn ${C.clock(st.until - Date.now())}` : st.warn > 0 ? `Sắp mọc (còn ${C.clock(st.warnUntil - Date.now())})` : 'Đang đóng';
    return `<div class="card" id="adm-bm"><h3>🩸 Huyết Nguyệt (Pháp Trường)</h3>
      <p class="small muted">Bản đồ Pháp Trường (cổng phía nam Làng) không có quái, ngày thường an toàn. Mở thì đồ sát tự do; gục không mất vàng, không tên đỏ; hạ người ${Math.round(R.dropPct * 100)}% cơ hội rơi ngọc; hết giờ top 3 nhận ngọc qua thư.</p>
      <div class="btn-row"><span class="grow">${state}<br><span class="small muted">Trên bản đồ: ${st.players} người (bot được gọi: ${st.bots}) · ngọc đã rơi: ${st.drops} · lịch: ${st.daily ? `${C.esc(st.daily)} mỗi ngày` : 'tắt'}</span></span></div>
      <div class="btn-row"><label class="small">Số phút <input type="number" id="adm-bm-min" min="1" max="${R.minutesMax}" value="${R.minutes}" style="width:4.5em"></label>
        <button class="btn danger" data-adm="blood_moon_open" ${st.open ? 'disabled' : ''}>🩸 Mở ngay</button><button class="btn" data-adm="blood_moon_close" ${st.open ? '' : 'disabled'}>🌕 Đóng sớm</button></div>
      <div class="btn-row"><button class="btn" data-adm="blood_moon_bots" ${st.open ? '' : 'disabled'} title="Mọi bot đang chạy vào Pháp Trường, tìm người gần nhất đồ sát">🤖 Gọi tất cả bot vào</button><button class="btn" data-adm="blood_moon_recall" ${st.bots ? '' : 'disabled'}>🏠 Rút bot về</button><button class="btn" data-adm="blood_moon_altar" ${st.open && !st.altar ? '' : 'disabled'} title="Bàn thờ Huyết Ngọc sáng ngay (ngoài lịch ${Math.round(C.RULES.bloodMoon.altar.every_s / 60)} phút)">🔥 Thắp Bàn thờ</button></div>
      <div class="btn-row"><label class="small">Tự mở hằng ngày lúc <input type="time" id="adm-bm-at" value="${C.esc(st.daily || '20:00')}"></label><button class="btn" data-adm="blood_moon_daily">💾 Lưu lịch</button><button class="btn" data-adm="blood_moon_daily" data-off="1" ${st.daily ? '' : 'disabled'}>Tắt lịch</button></div>
      ${admBmRewards(st)}
      ${st.top.length ? `<ol class="board">${st.top.map((t, i) => `<li><span class="num rank">${i + 1}</span><span class="grow">${C.esc(t.name)}${t.bot ? ' 🤖' : ''}</span><span class="num">${C.bmPt(t.points)} điểm · ${t.kills} mạng</span></li>`).join('')}</ol>` : ''}
    </div>`;
  }

  // Quên mật khẩu (DECISIONS "Quên mật khẩu"): yêu cầu người chơi gửi từ màn đăng nhập; mật khẩu tạm vừa đặt
  function viewPwRequests() {
    const temp = C.adm.temp ? `<div class="item" style="border-color:var(--gold)"><div class="grow"><div class="name">Mật khẩu mới của @${C.esc(C.adm.temp.username)}</div>
        <div class="num" style="font-size:1.3rem;color:var(--gold);user-select:all">${C.esc(C.adm.temp.temp)}</div>
        <div class="small muted">Báo cho người chơi qua kênh liên lạc của họ; đăng nhập xong nhắc họ đổi mật khẩu. Mọi thiết bị của họ đã bị đăng xuất.</div></div></div>` : '';
    const list = !C.adm.pw ? '' : C.adm.pw.length ? `<div class="list">${C.adm.pw.map((r) => `<div class="item"><div class="grow">
        <div class="name">@${C.esc(r.username)}</div><div class="small">Liên lạc: ${C.esc(r.contact)}</div><div class="small muted">${new Date(r.at).toLocaleString('vi-VN')}</div>
        <div class="btn-row"><button class="btn small-btn primary" data-adm="reset_password" data-uid="${r.uid}">Đặt lại mật khẩu</button><button class="btn small-btn" data-adm="pw_dismiss" data-id="${r.id}">Bỏ qua</button></div></div></div>`).join('')}</div>`
      : '<p class="small muted">Không có yêu cầu nào.</p>';
    return `<div class="card"><div class="row"><h3 class="grow">🔑 Quên mật khẩu</h3><button class="btn small-btn" data-adm="pw_requests">${C.adm.pw ? 'Tải lại' : 'Xem'}</button></div>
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
    const M = C.RULES.adminMaxBuild, c = u.character;
    if (!M || !c) return '';
    const set = M.sets[c.cls] || {}, st = C.adm.maxb && C.adm.maxb.uid === u.id ? C.adm.maxb : null;
    const busy = st && st.running;
    const chk = (k, label, on = true) => `<label class="small"><input type="checkbox" name="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
    return `<div class="card"><h3>⚡ Dựng nhân vật tối đa</h3>
      <p class="small muted">Cho <b>${C.esc(c.name)}</b> (${C.esc((C.CLASSES[c.cls] || {}).name || c.cls)}): đặt cấp và số lần chuyển sinh, điểm tiềm năng tự tính đúng như người chơi thật ở cấp / chuyển sinh đó ((cấp − 1) × điểm mỗi cấp + điểm chuyển sinh) rồi tự cộng hết (đủ chỉ số yêu cầu của đồ trước, còn lại theo tỉ lệ của lớp); kỷ lục tháp ${M.tower_floor}, thông thạo kỹ năng ${M.mastery}, đồ tốt nhất của lớp +${M.up} ${M.opt} dòng May mắn, 2 nhẫn, dây chuyền (chọn được nhẫn / dây chuyền kháng hệ), cánh cấp 3, thần thú, đầy Long Khí / Phong Khí (đồ cần cấp 45–48: chọn cấp thấp hơn thì đồ vào túi, chưa mặc). Mặc luôn thì đồ cũ về túi, túi đầy thì gửi Hộp thư (giữ +N, dòng). Mỗi bước ghi Nhật ký quản trị; người đó online hay không đều được.</p>
      <form id="adm-maxb" class="stack">
        <div class="btn-row"><label class="small">Cấp <select name="level">${Array.from({ length: C.RULES.maxLevel || M.level }, (_, i) => i + 1).reverse().map((l) => `<option value="${l}" ${l === M.level ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="small">Chuyển sinh <input type="number" name="rebirths" min="0" max="999" step="1" value="${M.rebirths}" style="width:5.5em" title="0–999; quá ${C.RULES.maxRebirths || 10} lần mỗi lần +${C.RULES.endlessPoints || 10} điểm"></label>
          <label class="small">Bộ giáp <select name="armor"><option value="exc">Excellent</option><option value="anc">Đồ Thần</option></select></label>
          ${set.left ? `<label class="small">Tay trái <select name="left"><option value="weapon">Vũ khí thứ hai</option><option value="shield">Khiên</option></select></label>` : ''}</div>
        <div class="btn-row">${jewelSel('ring1', 'Nhẫn 1', 'ring', M.ring)}${jewelSel('ring2', 'Nhẫn 2', 'ring', M.ring)}${jewelSel('pendant', 'Dây chuyền', 'pendant', M.pendant)}</div>
        <div class="btn-row">${chk('equip', 'Mặc luôn đồ')}${chk('gold', `Vàng ${C.fmt(M.gold)}`)}${chk('items', 'Ngọc, bình, vé, nguyên liệu, đồ thả diều')}${(M.pets || []).length ? chk('pet', `Thần thú cấp tối đa (${(M.pets || []).map((id) => C.esc((C.PETS.find((x) => x.id === id) || {}).name || id)).join(', ')}; dắt con cuối)`) : ''}${M.qi ? chk('qi', `Đầy Long Khí ${C.RULES.dragon.long_khi_max}, Phong Khí ${((C.RULES.sky || {}).bird || {}).phong_khi_max}`) : ''}</div>
        <div class="btn-row"><button class="btn primary" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Đang dựng…' : '⚡ Dựng tối đa'}</button></div>
      </form>
      ${st ? `<div class="small adm-maxb-log">${st.lines.map((l) => `<div style="color:var(${l.warn ? '--gold' : l.ok ? '--good' : '--bad'})">${l.warn ? '⚠' : l.ok ? '✓' : '✗'} ${C.esc(l.text)}</div>`).join('')}${st.done ? `<div><b>${st.fail ? `Xong, ${st.fail} bước lỗi (xem dòng ✗).` : st.warn ? `Xong, ${st.warn} món chưa mặc được (xem dòng ⚠).` : 'Xong, không có lỗi.'}</b></div>` : ''}</div>` : ''}
    </div>`;
  }

  // chọn nhẫn / dây chuyền cho Dựng tối đa: mọi món cùng loại, ghi hệ kháng (RULES.monsterSkills.resist) nếu có
  function jewelSel(name, label, slot, def) {
    const rs = (C.RULES.monsterSkills || {}).resist || { items: {} }, E = C.RULES.elements || { names: {}, icons: {} };
    const opts = Object.entries(C.ITEMS).filter(([, it]) => it.slot === slot && !it.legacy).sort((a, b) => (b[1].level || 0) - (a[1].level || 0));
    return `<label class="small">${label} <select name="${name}">${opts.map(([k, it]) => { const el = rs.items[k]; return `<option value="${k}" ${k === def ? 'selected' : ''}>${C.esc(it.name)}${el ? ` · kháng ${(E.icons || {})[el] || ''}${C.esc((E.names || {})[el] || el)}` : ''}</option>`; }).join('')}</select></label>`;
  }

  async function maxBuild(u, f) {
    const M = C.RULES.adminMaxBuild, c = u.character, cls = c.cls, set = M.sets[cls] || {};
    // vũ khí 2 tay (cung Tiên Nữ…) không cầm khiên / tay trái: bỏ qua ô đó
    const twoHand = (C.ITEMS[set.weapon] || {}).hands === 2;
    const rb = Math.floor(Number(f.get('rebirths')));
    if (!(rb >= 0 && rb <= 999)) { C.toast('Số lần chuyển sinh phải từ 0 tới 999.', true); return; }
    const opt = { level: +f.get('level') || M.level, rebirths: rb, anc: f.get('armor') === 'anc', shield: !twoHand && (!set.left || f.get('left') === 'shield'), left: !twoHand && !!set.left && f.get('left') !== 'shield', equip: !!f.get('equip'), gold: !!f.get('gold'), items: !!f.get('items'), pet: !!f.get('pet'), qi: !!f.get('qi'), rings: [f.get('ring1') || M.ring, f.get('ring2') || M.ring], pendant: f.get('pendant') || M.pendant };
    if (!confirm(`Dựng tối đa cho ${c.name} (${(C.CLASSES[cls] || {}).name || cls})? Chỉ số và điểm tiềm năng đặt lại rồi chia lại; đồ mới ${opt.equip ? 'mặc luôn (đồ cũ về túi)' : 'vào túi'}.`)) return;
    const st = C.adm.maxb = { uid: u.id, running: true, lines: [], fail: 0, warn: 0 };
    const paint = () => { const el = document.getElementById('adm-maxb'); if (el) C.render(); };
    const A = async (op, p = {}, label) => {
      try {
        const r = await C.Net.admin(op, { uid: u.id, ...p }), warn = /chưa mặc/.test(r.msg || '');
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
    const base = (C.CLASSES[cls] || {}).base || {}, need = {};
    for (const id of gear) for (const [k, v] of Object.entries((C.ITEMS[id] || {}).req || {})) need[k] = Math.max(need[k] || 0, v - (base[k] || 0));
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
    try { C.adm.user = (await C.Net.admin('lookup', { name: u.username })).user; } catch (e) { /* giữ thông tin cũ */ }
    C.render();
    C.toast(st.fail ? `Dựng xong ${c.name}, ${st.fail} bước lỗi.` : `Đã dựng tối đa ${c.name}.`, !!st.fail);
  }

  function viewCharEdit(u) {
    const all = Object.entries(C.ITEMS);
    const gearBases = all.filter(([, it]) => (GEAR_KINDS.includes(it.slot) || it.slot === 'wing') && !it.legacy);
    // trang bị luôn là món riêng (tặng ở mục Trang bị); mục Đồ thường chỉ còn đồ xếp chồng
    const stackItems = all.filter(([, it]) => !GEAR_KINDS.includes(it.slot) && it.slot !== 'wing');
    const up = `<label class="small">+ <input type="number" name="up" min="0" max="${C.UPGRADE.max}" value="0"></label>`;
    const line = (op, label, inner, btn = 'Làm') => `<form class="adm-char gift-form" data-op="${op}" data-uid="${u.id}"><div class="btn-row"><span class="small grow">${label}</span>${inner}<button class="btn small-btn" type="submit">${btn}</button></div></form>`;
    const num = (name, value, attrs = '') => `<input type="number" name="${name}" value="${value}" ${attrs}>`;
    // DECISIONS "Quản trị: đặt cấp / chuyển sinh tự chia điểm": chỉ số về gốc, điểm đúng theo cấp / chuyển sinh, chia hết như Dựng tối đa
    const autoChk = '<label class="small" title="Chỉ số về gốc, điểm tiềm năng tính đúng theo cấp và chuyển sinh rồi chia hết như Dựng nhân vật tối đa (đủ chỉ số yêu cầu của đồ đang mặc trước, còn lại theo tỉ lệ của lớp)"><input type="checkbox" name="auto" checked> Tự chia điểm</label>';
    const show0 = C.gearShow(gearBases[0] && gearBases[0][0]);
    return `<div class="card"><h3>Chỉnh nhân vật</h3>
      <p class="small muted">Sửa ngay (người chơi đang online thấy liền), ghi vào nhật ký quản trị và nhật ký vàng/đồ với lý do ADMIN.</p>
      ${line('give_xp', 'Kinh nghiệm', num('xp', 1000, 'min="1"'), 'Cộng')}
      ${line('set_level', 'Đặt cấp', num('level', u.character.level, `min="1" max="${C.RULES.maxLevel || 100}"`) + autoChk, 'Đặt')}
      ${line('add_gold', 'Vàng (âm để trừ)', num('amount', 1000), 'Cộng')}
      ${line('set_tower', 'Kỷ lục tháp (mở kỹ năng tháp)', num('floor', 100, 'min="0" max="1000"'), 'Đặt')}
      ${line('set_rebirths', 'Số lần chuyển sinh (mở vùng đất chuyển sinh; quá 10 là chuyển sinh vô hạn)', num('n', u.character.rebirths || 0, 'min="0" max="999"') + autoChk, 'Đặt')}
      ${line('set_mastery', 'Cấp thông thạo mọi kỹ năng đang có', num('lv', 10, `min="1" max="${(C.RULES.skillMastery || {}).max || 10}"`), 'Đặt')}
      ${line('set_qi', 'Long Khí (Biển Long Vương) / Phong Khí (Đồi Sáo Diều)', `<label class="small">🐉 ${num('long', C.RULES.dragon.long_khi_max, `min="0" max="${C.RULES.dragon.long_khi_max}"`)}</label><label class="small">🐦 ${num('phong', ((C.RULES.sky || {}).bird || {}).phong_khi_max, `min="0" max="${((C.RULES.sky || {}).bird || {}).phong_khi_max}"`)}</label>`, 'Đặt')}
      ${line('add_points', 'Điểm tiềm năng (âm để trừ)', num('n', 10), 'Cộng')}
      ${line('add_stats', 'Chỉ số (âm để trừ)', STAT_KEYS.map(([k, l]) => `<label class="small" title="${l}">${k} ${num(k, 0)}</label>`).join(''), 'Cộng')}
      ${line('give_item', 'Đồ thường (bình, ngọc, nguyên liệu, vé…)', `${C.selSearch('adm-item')}<select name="id" data-sel="adm-item">${stackItems.map(([k, it]) => `<option value="${k}">${C.esc(it.name)}${it.drop ? ' (rơi trùm)' : it.price ? '' : ' (không bán)'}</option>`).join('')}</select>${num('count', 1, 'min="1" max="9999" aria-label="Số lượng"')}`, 'Tặng')}
      ${line('give_gear', 'Trang bị (vũ khí, giáp, khiên, trang sức, cánh)', `${C.selSearch('adm-gear')}<select name="base" data-sel="adm-gear">${gearBases.map(([k, it]) => `<option value="${k}">${C.esc(it.name)}</option>`).join('')}</select><select name="opt" aria-label="Dòng cộng thêm">${[0, 1, 2, 3, 4].map((o) => `<option value="${o}">${o} dòng</option>`).join('')}</select>${up}
        <div class="adm-lines small">${[['luck', 'May mắn'], ['skill', 'Kỹ năng (vũ khí)'], ['anc', 'Đồ Thần (bộ giáp)']].map(([k, l]) => `<label${k === 'luck' ? '' : ` data-gear-show="${k}"${show0[k] ? '' : ' hidden'}`}><input type="checkbox" name="${k}"> ${l}</label>`).join(' ')}
          ${C.woptSelect(gearBases[0] && gearBases[0][0])}</div>
        ${[['weapon', 'Excellent vũ khí / dây chuyền'], ['armor', 'Excellent giáp / khiên / nhẫn']].map(([t, l]) => `<div class="adm-lines small" data-gear-show="${t}"${show0[t] ? '' : ' hidden'}><span class="muted">${l}:</span> ${Object.entries((C.RULES.excOptions || {})[t] || {}).map(([id, v]) => `<label><input type="checkbox" name="exc" value="${id}"> ${(C.EXC_TEXT[id] || (() => id))(v)}</label>`).join(' ')}</div>`).join('')}`, 'Tặng')}
      ${line('give_pet', 'Thú cưng (cả Long Vương), đặt cấp thú, dắt theo luôn', `${(() => { const ps = [...C.PETS].sort((a, b) => (b.rare ? 1 : 0) - (a.rare ? 1 : 0) || a.price - b.price); return `<img class="adm-pet-pic" src="assets/${ps[0] ? (ps[0].sprite || 'pets/' + ps[0].id) : ''}.png" alt=""><select name="id">${ps.map((pt) => `<option value="${pt.id}" data-pic="assets/${pt.sprite || 'pets/' + pt.id}.png">${pt.emoji ? pt.emoji + ' ' : ''}${C.esc(pt.name)}</option>`).join('')}</select>`; })()}<label class="small">Cấp ${num('level', C.RULES.petMaxLevel, `min="1" max="${Math.max(C.RULES.petMaxLevel, ...C.PETS.map((x) => x.max_level || 0))}"`)}</label>`, 'Tặng')}
      <div class="btn-row"><button class="btn small-btn" data-adm="heal" data-uid="${u.id}">Hồi đầy máu</button><button class="btn small-btn" data-adm="goto_player" data-uid="${u.id}" title="Nhân vật của mình dịch chuyển tới bản đồ và ô của người này">📍 Đến chỗ</button>${isAdminRole() ? `<button class="btn small-btn" data-act="dm-open" data-uid="${u.id}">💬 Nhắn riêng</button>` : ''}<button class="btn small-btn" data-adm="training_vs" data-uid="${u.id}" title="Võ Đường: đánh thử với bản sao nhân vật này (vào Võ Sư ở Làng, chọn &quot;Nhân vật đã chọn&quot;)">🥋 Làm đối thủ Võ Đường</button><button class="btn small-btn" data-adm="to_village" data-uid="${u.id}" title="Gỡ kẹt: kết thúc trận như bỏ chạy (không mất gì), rời tháp / sự kiện, về Đá Dịch Chuyển ở Làng">🏠 Về Làng</button><button class="btn small-btn" data-adm="reset_stats" data-uid="${u.id}" title="Chỉ số về gốc của lớp; điểm tiềm năng = (cấp − 1) × điểm mỗi cấp + chuyển sinh × 25, chưa cộng">Đặt lại chỉ số</button><button class="btn small-btn" data-adm="grant_respec" data-uid="${u.id}" title="Cho một lượt đặt lại điểm miễn phí: người chơi tự bấm ở tab Nhân vật, chỉ số về gốc, giữ nguyên tổng điểm">↺ Cho lượt đặt lại điểm</button><button class="btn small-btn danger" data-adm="clear_bag" data-uid="${u.id}" title="Hủy mọi thứ trong túi: trang bị (cả món khóa), bình, ngọc, nguyên liệu, vé…; đồ đang mặc và đồ cất Tủ Đồ giữ nguyên">Hủy đồ trong túi</button>
        <button class="btn small-btn" data-adm="gold_log" data-uid="${u.id}">Nhật ký vàng</button>
        <button class="btn small-btn" data-adm="admin_log" data-uid="${u.id}">Nhật ký quản trị</button></div>
      ${C.adm.glog && C.adm.glog.uid === u.id ? viewGoldLog(C.adm.glog.log) : ''}
      ${C.adm.alog && C.adm.alog.uid === u.id ? viewAdminLog(C.adm.alog.log) : ''}
    </div>`;
  }

  function viewGoldLog(log) {
    if (!log.length) return '<p class="small muted">Chưa có nhật ký vàng.</p>';
    return `<table class="adm-table"><tr><th>Lúc</th><th>Lý do</th><th>Đổi</th><th>Còn</th></tr>${log.map((l) => `<tr><td>${vnDate(l.at)}</td><td>${C.esc(l.reason)}${l.ref ? ` <span class="muted">${C.esc(l.ref)}</span>` : ''}</td><td style="color:var(${l.delta < 0 ? '--bad' : '--good'})">${l.delta > 0 ? '+' : ''}${C.fmt(l.delta)}</td><td>${C.fmt(l.balance)}</td></tr>`).join('')}</table>`;
  }

  function viewAdminLog(log) {
    if (!log.length) return '<p class="small muted">Chưa có thao tác nào.</p>';
    return `<table class="adm-table"><tr><th>Lúc</th><th>Ai</th><th>Lệnh</th><th>Kết quả</th></tr>${log.map((l) => `<tr><td>${vnDate(l.at)}</td><td>${C.esc(l.admin)}</td><td>${C.esc(l.op)}${l.target_id ? ` <span class="muted">#${l.target_id}</span>` : ''}<div class="small muted">${C.esc(JSON.stringify(l.params))}</div></td><td>${C.esc(l.result || '')}</td></tr>`).join('')}</table>`;
  }

  function viewAudit() {
    const a = C.adm.audit;
    const body = !a ? '' : `${a.problems.length === 0 ? '<p class="small" style="color:var(--good)">Không có lỗi: vàng khớp nhật ký, không có đồ hiếm trùng.</p>'
      : `<p class="small" style="color:var(--bad)">${a.problems.length} lỗi:</p><ul class="small">${a.problems.map((p) => `<li>[${C.esc(p.kind)}] ${C.esc(p.text)}</li>`).join('')}</ul>`}
      <h4>Vàng ${a.stats.days} ngày qua theo lý do</h4>
      ${a.stats.by_reason.length ? `<table class="adm-table"><tr><th>Lý do</th><th>Vào</th><th>Ra</th><th>Lần</th></tr>${a.stats.by_reason.map((r) => `<tr><td>${C.esc(r.reason)}</td><td>+${C.fmt(r.in)}</td><td>${C.fmt(r.out)}</td><td>${r.n}</td></tr>`).join('')}</table>` : '<p class="small muted">Không có.</p>'}
      <h4>Nhận nhiều vàng nhất</h4>
      ${a.stats.top.length ? `<ol class="small">${a.stats.top.map((t) => `<li>${C.esc(t.name || '(đã xóa) #' + t.user_id)}: +${C.fmt(t.gold)}</li>`).join('')}</ol>` : '<p class="small muted">Không có.</p>'}`;
    return `<div class="card"><div class="row"><h3 class="grow">Kiểm tra vàng</h3>
      <button class="btn small-btn" data-adm="audit" data-days="1">1 ngày</button><button class="btn small-btn" data-adm="audit" data-days="7">7 ngày</button></div>
      <p class="small muted">Đối soát vàng của mọi nhân vật với nhật ký, tìm đồ hiếm trùng mã (dấu hiệu nhân đồ). Như lệnh <code>mix hac_long.audit</code>.</p>${body}</div>`;
  }

  function onCharOp(form) {
    const f = new FormData(form), op = form.dataset.op, payload = { uid: +form.dataset.uid };
    const n = (k) => Math.trunc(+f.get(k) || 0);
    if (op === 'give_xp') payload.xp = n('xp');
    if (op === 'set_level') payload.level = n('level');
    if ((op === 'set_level' || op === 'set_rebirths') && f.get('auto')) payload.auto = true;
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
    C.Net.admin(op, payload).then((r) => { C.toast(r.msg || 'Đã xong.'); if (r.user) C.adm.user = r.user; C.adm.glog = null; C.render(); }).catch((err) => C.toast(err.msg, true));
  }

  // Quà qua hộp thư (Phase 2): giỏ nhiều món (đồ thường + trang bị riêng), lọc người nhận khi gửi mọi người,
  // xem trước số người nhận rồi mới gửi, lịch sử các đợt gửi. Giỏ chỉ vẽ lại phần giỏ để ô nhập không mất chữ.
  const giftBasket = {}; // id form → { khóa món: số }
  function giftForm(id, uid) {
    // trang bị luôn là món riêng: chỉ gửi ở mục Trang bị (chọn dòng, +N); mục Đồ thường chỉ còn đồ xếp chồng
    const items = Object.entries(C.ITEMS).filter(([, it]) => (it.slot !== 'material' || it.price) && !GEAR_KINDS.includes(it.slot) && it.slot !== 'wing');
    const all = !uid;
    giftBasket[id] = giftBasket[id] || {};
    return `<form id="${id}" class="gift-form" ${uid ? `data-uid="${uid}"` : ''}>
      <input type="text" name="subject" maxlength="80" placeholder="Tiêu đề thư" required>
      <input type="text" name="body" maxlength="300" placeholder="Lời nhắn (không bắt buộc)">
      <div class="btn-row"><label class="small">Vàng <input type="number" name="gold" min="0" value="0"></label>
        <label class="small">EXP <input type="number" name="xp" min="0" value="0"></label></div>
      <div class="gift-add"><span class="small muted">Đồ thường (bình, ngọc, nguyên liệu, vé…)</span>
        <div class="btn-row">${C.selSearch(id + '-item')}<select name="item" data-sel="${id}-item">${items.map(([k, it]) => `<option value="${k}">${C.esc(it.name)}</option>`).join('')}</select>
          <label class="small">× <input type="number" name="n" min="1" max="100" value="1"></label>
          <button class="btn small-btn" type="button" data-act="gift-add" data-form="${id}" data-kind="item">+ Thêm</button></div></div>
      <div class="gift-add"><span class="small muted">Trang bị (vũ khí, giáp, khiên, trang sức, cánh)</span>
        ${C.selSearch(id + '-gear')}<select name="gbase" data-sel="${id}-gear">${Object.entries(C.ITEMS).filter(([, it]) => (GEAR_KINDS.includes(it.slot) || it.slot === 'wing') && !it.legacy).map(([k, it]) => `<option value="${k}">${C.esc(it.name)}</option>`).join('')}</select>
        <div class="btn-row"><select name="grar" aria-label="Dòng cộng thêm">${[0, 1, 2, 3, 4].map((o) => `<option value="${o}">${o} dòng</option>`).join('')}</select>
          <label class="small">+ <input type="number" name="gup" min="0" max="${C.UPGRADE.max}" value="0"></label>
          <label class="small">× <input type="number" name="gn" min="1" max="10" value="1"></label>
          <button class="btn small-btn" type="button" data-act="gift-add" data-form="${id}" data-kind="gear">+ Thêm</button></div>
        ${C.gearExtras(Object.keys(C.ITEMS).find((k) => (GEAR_KINDS.includes(C.ITEMS[k].slot) || C.ITEMS[k].slot === 'wing') && !C.ITEMS[k].legacy))}</div>
      <div id="${id}-basket" class="gift-basket">${giftBasketHtml(id)}</div>
      ${all ? `<fieldset class="gift-filter"><legend class="small">Người nhận (bỏ trống = mọi người, không tính bot)</legend>
        <div class="btn-row"><label class="small">Cấp từ <input type="number" name="min_level" min="1" max="${C.RULES.maxLevel}"></label>
          <label class="small">đến <input type="number" name="max_level" min="1" max="${C.RULES.maxLevel}"></label>
          <label class="small">Chuyển sinh ≥ <input type="number" name="min_rebirths" min="0"></label>
          <label class="small"><input type="checkbox" name="online"> Chỉ người đang online</label></div></fieldset>` : ''}
      <div class="btn-row"><button class="btn primary" type="submit">${C.icon('envelope')} ${all ? 'Xem trước và gửi' : 'Gửi quà'}</button>
        ${all ? `<button class="btn" type="button" data-act="gift-log">Lịch sử gửi</button>` : ''}</div>
      ${all ? `<div id="${id}-log">${C.adm.giftLog ? giftLogHtml(C.adm.giftLog) : ''}</div>` : ''}
    </form>`;
  }
  // tên món trong giỏ / thư: đồ thường, hoặc "gear:<mẫu>:<dòng>:<+N>"
  function giftKeyHtml(k, n) {
    let g = k.startsWith('gear:') && k.split(':');
    if (k.startsWith('gearx:')) { try { const x = JSON.parse(atob(k.slice(6).replace(/-/g, '+').replace(/_/g, '/'))); g = ['gear', x.base, x.opt || 0, x.up || 0]; } catch (e) { g = null; } }
    const it = g ? C.ITEMS[g[1]] : C.ITEMS[k];
    return `${it ? C.itemIcon(it, '', g ? +g[3] : 0) : ''}<span class="grow">${C.esc(C.mailItemName(k))}${n > 1 ? ` <span class="muted num">×${n}</span>` : ''}</span>`;
  }
  function giftBasketHtml(id) {
    const e = Object.entries(giftBasket[id] || {});
    if (!e.length) return '<p class="small muted">Chưa kèm món nào.</p>';
    return e.map(([k, n]) => `<div class="gift-row">${giftKeyHtml(k, n)}<button class="btn small-btn" type="button" data-act="gift-rm" data-form="${id}" data-key="${C.esc(k)}" aria-label="Bỏ món">✕</button></div>`).join('');
  }
  function giftLogHtml(log) {
    if (!log.length) return '<p class="small muted">Chưa gửi đợt nào.</p>';
    return `<table class="adm-table gift-log"><tr><th>Lúc</th><th>Người gửi</th><th>Thư</th><th>Kết quả</th></tr>${log.map((l) => {
      const p = l.params || {}, f = p.filter || {};
      const what = [p.gold ? `${C.fmt(p.gold)} vàng` : '', p.xp ? `${C.fmt(p.xp)} EXP` : ''].concat(Object.entries(p.items || {}).map(([k, n]) => `${C.mailItemName(k)}${n > 1 ? ` ×${n}` : ''}`)).filter(Boolean).join(', ');
      const who = p.all ? ['mọi người', f.min_level ? `cấp ≥ ${f.min_level}` : '', f.max_level ? `cấp ≤ ${f.max_level}` : '', f.min_rebirths ? `CS ≥ ${f.min_rebirths}` : '', f.online ? 'đang online' : ''].filter(Boolean).join(', ') : `#${l.target_id}`;
      return `<tr><td>${vnDate(l.at)}</td><td>${C.esc(l.admin)}</td><td><b>${C.esc(p.subject || '')}</b><br><span class="small">${C.esc(what || '—')}</span><br><span class="small muted">${C.esc(who)}</span></td><td class="small">${C.esc(/sent: (\d+)/.test(l.result || '') ? `Đã gửi ${l.result.match(/sent: (\d+)/)[1]} thư` : l.result || '')}</td></tr>`;
    }).join('')}</table>`;
  }
  function giftAdd(t) {
    const form = document.getElementById(t.dataset.form);
    if (!form) return;
    const f = new FormData(form), b = giftBasket[form.id] = giftBasket[form.id] || {};
    let key = t.dataset.kind === 'item' ? f.get('item') : `gear:${f.get('gbase')}:${+f.get('grar') || 0}:${Math.min(C.UPGRADE.max, +f.get('gup') || 0)}`;
    // có tick dòng (May mắn, Excellent…): khóa "gearx:<base64 JSON>" như server (Mailbox), kèm cả +N
    if (t.dataset.kind === 'gear') {
      const x = { base: f.get('gbase') };
      if (+f.get('grar')) x.opt = +f.get('grar');
      if (+f.get('gup')) x.up = Math.min(C.UPGRADE.max, +f.get('gup'));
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
      try { count = (await C.Net.admin('gift_count', { filter })).count; } catch (e) { C.toast(e.msg, true); return; }
      const what = [payload.gold ? `${C.fmt(payload.gold)} vàng` : '', payload.xp ? `${C.fmt(payload.xp)} EXP` : ''].concat(Object.entries(payload.items).map(([k, n]) => `${C.mailItemName(k)}${n > 1 ? ` ×${n}` : ''}`)).filter(Boolean).join(', ') || '(không kèm quà)';
      if (!count) { C.toast('Không có ai khớp bộ lọc.', true); return; }
      if (!confirm(`Gửi thư "${payload.subject}" cho ${count} người?\n\nKèm: ${what}${payload.body ? `\nLời nhắn: ${payload.body}` : ''}`)) return;
    }
    try {
      const r = await C.Net.admin('gift', payload);
      C.toast(`Đã gửi ${r.sent} thư.`);
      form.reset();
      giftBasket[form.id] = {};
      const el = document.getElementById(form.id + '-basket');
      if (el) el.innerHTML = giftBasketHtml(form.id);
      if (payload.all && C.adm.giftLog) loadGiftLog();
    } catch (err) { C.toast(err.msg, true); }
  }
  async function loadGiftLog() {
    try {
      C.adm.giftLog = (await C.Net.admin('gift_log', {})).log;
      const el = document.getElementById('adm-gift-all-log');
      if (el) el.innerHTML = giftLogHtml(C.adm.giftLog);
    } catch (e) { C.toast(e.msg, true); }
  }

  async function onAdmin(t) {
    const d = t.dataset, op = d.adm;
    if (op.startsWith('t-')) return onAdmTool(t);
    if (op === 'reload') { C.adm.reports = null; C.render(); return loadReports(); }
    if (op === 'acc-page') { admAcc.page = +d.v; return admAccLoad(); }
    if (op === 'acc-flag') { admAcc.flag = admAcc.flag === +d.uid ? null : +d.uid; C.render(); return; }
    if (op === 'acc-del') { admAcc.del = admAcc.del === +d.uid ? null : +d.uid; C.render(); return; }
    // Đang online: tải lại ngay, không chờ lượt tự cập nhật
    if (op === 'online-reload') { await C.admOnline(true); C.toast('Đã tải lại.'); return; }
    if (op === 'online-lookup') {
      try { C.adm.user = (await C.Net.admin('lookup', { name: d.name })).user; C.adm.matches = null; C.render(); } catch (e) { C.toast(e.msg, true); }
      return;
    }
    if (op === 'reset_stats' && !confirm('Đặt lại chỉ số về gốc của lớp và trả điểm tiềm năng theo cấp / chuyển sinh?')) return;
    if (op === 'reset_password' && !confirm('Đặt lại mật khẩu tài khoản này? Mật khẩu cũ hết dùng được, mọi thiết bị của họ bị đăng xuất.')) return;
    if (op === 'to_village' && !confirm('Đưa nhân vật này về Làng? Đang đánh thì trận kết thúc như bỏ chạy (không mất gì).')) return;
    if (op === 'bots_to_village' && !confirm('Đưa mọi bot về Làng?')) return;
    if (op === 'tien_end' && !confirm('Kết thúc Tiên nhân xâm chiếm ngay? Cực nào chưa đẩy lùi bị chiếm đóng 24 giờ.')) return;
    if (op === 'pole_reset' && !confirm(`Đưa ${d.name || 'cực này'} về thần thú? Chủ cực hiện tại mất ghế.`)) return;
    if (op === 'blood_moon_close' && !confirm('Đóng Huyết Nguyệt ngay? Bảng xếp hạng chốt luôn, top 3 nhận quà.')) return;
    if (op === 'clear_bag' && !confirm('Hủy MỌI thứ trong túi của nhân vật này (trang bị cả món đang khóa, bình, ngọc, nguyên liệu, vé…)? Đồ đang mặc và đồ trong Tủ Đồ giữ nguyên. Không hoàn tác được.')) return;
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
    if (op === 'blood_moon_open') payload.minutes = +((C.$('#adm-bm-min') || {}).value || C.RULES.bloodMoon.minutes);
    if (op === 'bf_finish' && !confirm(`Kết thúc ngay trận #${d.id}? Chốt theo điểm hiện tại.`)) return;
    if (op === 'blood_moon_rewards' && d.reset && !confirm('Đưa quà top 1, 2, 3 về mức mặc định?')) return;
    if (op === 'blood_moon_rewards' && d.reset) payload.reset = true;
    if (op === 'blood_moon_rewards' && !d.reset) {
      const R = C.RULES.bloodMoon;
      payload.rewards = (R.topRewards || []).map((_, i) => Object.fromEntries(R.jewels.map((id) => [id, Math.max(0, Math.floor(+((C.$(`#adm-bm-rw-${i}-${id}`) || {}).value || 0)))])));
    }
    if (op === 'tienlen_table') payload.id = (C.$('#adm-tl-table-id') || {}).value;
    if (op === 'tet_mode') { payload.mode = (C.$('#adm-tet-mode') || {}).value; payload.from = (C.$('#adm-tet-from') || {}).value; payload.to = (C.$('#adm-tet-to') || {}).value; payload.new_year = (C.$('#adm-tet-newyear') || {}).value; }
    if (op === 'baucua_mode') payload.mode = (C.$('#adm-bc-mode') || {}).value;
    if (op === 'loto_mode') payload.mode = (C.$('#adm-lt-mode') || {}).value;
    if (op === 'casino_mode') payload.mode = (C.$('#adm-casino-mode') || {}).value;
    // các mục Tết nằm ở hai thẻ (🧧 Tết: Làng, giao thừa; 🎴 Sòng bài: máy chơi nói câu Tết): gửi đủ cả hai
    if (op === 'tet_features') document.querySelectorAll('input[name="tetf"]').forEach((c) => { payload[c.value] = c.checked; });
    if (op === 'pet_skill_set') payload.mult = +((C.$('#adm-ps-mult') || {}).value || 0);
    if (op === 'training_cfg') payload.max_k = +((C.$('#adm-tr-maxk') || {}).value || 0);
    if (op === 'training_rr') Object.assign(payload, { k: +(((C.$('#adm-tr-kp') || {}).value) || ((C.$('#adm-tr-k') || {}).value) || 10), mode: (C.$('#adm-tr-mode') || {}).value || 'typical', n: +((C.$('#adm-tr-n') || {}).value || 6) });
    if (op === 'adaptive_set') {
      if (d.reset) { if (!confirm('Đưa quái thích ứng về mặc định?')) return; payload.reset = true; }
      else if (d.off) payload.target = 0;
      else Object.assign(payload, { target: (C.$('#adm-ad-target') || {}).value, hp_cap: (C.$('#adm-ad-hp') || {}).value, atk_cap: (C.$('#adm-ad-atk') || {}).value, boss_target: (C.$('#adm-ad-boss') || {}).value, lord_target: (C.$('#adm-ad-lord') || {}).value });
    }
    if (op === 'free_stat_slope') payload.slope = (C.$('#adm-free-slope') || {}).value;
    if (op === 'lord_rematch_mult') payload.mult = (C.$('#adm-lord-rematch') || {}).value;
    if (op === 'blood_moon_daily') payload.at = d.off ? '' : ((C.$('#adm-bm-at') || {}).value || '');
    try {
      const r = await C.Net.admin(op, payload);
      if (op === 'audit') { C.adm.audit = r.audit; return C.render(); }
      if (op === 'online') { C.adm.online = r.online; return C.render(); }
      if (op === 'mob_move') { C.adm.flags = { ...C.adm.flags, mob_move: r.mob_move }; C.toast(r.msg); return C.render(); }
      if (op === 'bots_chat') { C.adm.flags = { ...C.adm.flags, bots_chat: r.bots_chat }; C.toast(r.msg); return C.render(); }
      if (op === 'bots_on') { C.adm.flags = { ...C.adm.flags, bots_on: r.bots_on, bots_running: r.bots_running }; C.toast(r.msg); return C.render(); }
      if (op === 'name_pack') { C.adm.flags = { ...C.adm.flags, name_pack: r.name_pack }; C.toast(r.msg); return C.render(); }
      if (op === 'secret' || op === 'secret_boss') { C.adm.flags = { ...C.adm.flags, secret: r.secret }; C.toast(r.msg); return C.render(); }
      if (op === 'gold_log') { C.adm.glog = { uid: payload.uid, log: r.log }; return C.render(); }
      if (op === 'admin_log') { C.adm.alog = { uid: payload.uid, log: r.log }; return C.render(); }
      if (op === 'pw_requests') { C.adm.pw = r.requests; return C.render(); }
      if (op === 'reset_password') { C.adm.temp = { username: r.username, temp: r.temp }; if (C.adm.pw) C.adm.pw = C.adm.pw.filter((x) => x.uid !== payload.uid); C.toast(`Đã đặt lại mật khẩu @${r.username}.`); return C.render(); }
      if (op === 'tienlen_table') { C.RULES.tlTable = r.tienlen_table; C.freshInputs = true; C.toast(r.msg); return C.render(); }
      if (op === 'tet_mode' || op === 'tet_features' || op === 'baucua_mode' || op === 'loto_mode' || op === 'casino_mode') { C.RULES.tet = r.tet; if (window.TetFx) window.TetFx.set(r.tet); C.freshInputs = true; C.toast(r.msg); return C.render(); }
      if (op === 'tet_fireworks' || op === 'tet_lion') { C.toast(r.msg); return; }
      if (op === 'pet_skill_set') { C.RULES.petSkill = { ...C.RULES.petSkill, mult: r.mult }; C.freshInputs = true; C.toast(r.msg); return C.render(); }
      if (op === 'training_cfg') { C.RULES.training = { ...C.TR(), maxK: r.max_k }; C.freshInputs = true; C.toast(r.msg); return C.render(); }
      if (r.adaptive) { adaptSt = r.adaptive; C.freshInputs = true; C.toast(r.msg || 'Đã xong.'); return C.render(); }
      if (r.blood_moon) { if (op === 'blood_moon_rewards' || op === 'blood_moon_daily') C.freshInputs = true; C.onBloodMoon(r.blood_moon); C.toast(r.msg || 'Đã xong.'); return C.render(); }
      if (r.effigy) {
        effigySt = r.effigy;
        const bad = r.effigy.filter((x) => x.stale).length;
        // Kiểm tra lại: luôn báo kết quả (danh sách không đổi thì trước đây trông như bấm không ăn)
        if (op === 'effigy_list') C.toast(r.effigy.length ? `Đã kiểm tra: ${r.effigy.length} người đang mượn sức hình nhân, ${bad} ca bất thường.` : 'Đã kiểm tra: không ai đang mượn sức hình nhân.');
        else C.toast(r.msg || 'Đã xong.');
        return C.render();
      }
      if (r.bf) { bfSt = r.bf; if (op !== 'bf_list') C.toast(r.msg || 'Đã xong.'); return C.render(); }
      if (r.fight_styles) { fightSt = r.fight_styles; C.freshInputs = true; C.toast(r.msg || 'Đã lưu.'); return C.render(); }
      if (op === 'pw_dismiss') { C.adm.pw = (C.adm.pw || []).filter((x) => x.id !== payload.id); return C.render(); }
      if (op === 'tien_start' || op === 'tien_end' || op === 'tranh_ba_run' || op === 'pole_reset' || op === 'pole_unshield' || op === 'pole_bot_wave') C.loadPoles(true);
      C.toast(r.msg || 'Đã xong.');
      if (r.user) C.adm.user = r.user;
      if (op === 'resolve') C.adm.reports = C.adm.reports.filter((r) => r.id !== payload.id);
      if (C.adm.user && payload.uid === C.adm.user.id) C.adm.user = (await C.Net.admin('lookup', { name: C.adm.user.username })).user;
      C.render();
    } catch (e) { C.toast(e.msg, true); }
  }


  return {
    loadReports,
    viewAdmin,
    admAlert,
    admAlertN: () => admVisible().length,
    loadAdmAlerts,
    isAdminRole,
    wmName,
    get admAcc() { return admAcc; },
    admAccLoad,
    admT,
    itName,
    evRows,
    evCells,
    get admQ() { return admQ; }, set admQ(v) { admQ = v; },
    admFilter,
    viewAdmOnline,
    viewAdmBloodMoon,
    atkSlot,
    maxBuild,
    onCharOp,
    giftAdd,
    giftRm,
    onGift,
    loadGiftLog,
    onAdmin
  };
};
