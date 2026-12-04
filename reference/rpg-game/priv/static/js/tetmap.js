/* Tết trên bản đồ (DECISIONS "Tết: không khí, hiệu ứng, giao diện"): chỉ là hình, vẽ bằng canvas (không dùng ảnh ngoài).
 * Bật khi đang Tết và mục quản trị "map_fx" bật (TetFx.feature). map.js gọi:
 *   TetMap.ground(ctx, o)  — dưới tên: câu đối ở cổng / Đá Dịch Chuyển, bánh chưng cạnh người dân, đèn lồng ở cổng, đoàn múa lân (Làng)
 *   TetMap.sky(ctx, o)     — trên cùng: hoa đào / mai rơi theo vùng, mưa xuân buổi sáng
 *   TetMap.night(ctx, o)   — sau lớp tối: đèn lồng tỏa sáng
 * o = { t, m, id, cx, cy, vw, vh, tile, fx, dark }. Hạt tính thẳng từ thời gian (không giữ trạng thái), giờ theo giờ Việt Nam.
 * Múa lân: Làng, mỗi 2 giờ (8h → 22h) đi một vòng quanh giếng 4 phút; ai ở Làng cũng thấy cùng lúc (theo giờ, không cần server).
 * Quản trị bấm 🦁 Múa lân ngay: server phát `tet_lion` (TetFx.lion), buổi múa chạy ngay 4 phút. */
(function () {
  'use strict';
  const on = () => !!(window.TetFx && window.TetFx.feature('map_fx'));
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const wrap = (v, n) => ((v % n) + n) % n;
  const vnHour = () => { const d = new Date(); return (d.getUTCHours() + 7 + d.getUTCMinutes() / 60) % 24; };

  // hoa đào (hồng) cho vùng mát, hoa mai (vàng) cho vùng nóng: sa mạc, núi lửa, đầm lầy, biển, trại
  const kind = (m) => (/desert|sand|volcan|lava|swamp|marsh|beach|lake|sea|camp|dune/.test(m.floor || '') ? 'mai' : 'dao');
  function flower(ctx, x, y, r, col, core, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = col;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function petals(ctx, o) {
    const mai = kind(o.m) === 'mai', n = 18;
    for (let i = 0; i < n; i++) {
      const x = wrap(rnd(i, 1) * o.vw + o.t * (0.018 + rnd(i, 3) * 0.02) + Math.sin(o.t / 900 + i) * 16 - o.cx * 0.3, o.vw + 20) - 10;
      const y = wrap(rnd(i, 2) * o.vh + o.t * (0.03 + rnd(i, 4) * 0.025) - o.cy * 0.3, o.vh + 20) - 10;
      const r = 2.6 + rnd(i, 5) * 2.2, rot = o.t / (600 + rnd(i, 6) * 600) + i;
      if (i % 3 === 0) flower(ctx, x, y, r + 0.6, mai ? 'rgba(255, 214, 64, 0.9)' : 'rgba(255, 170, 200, 0.9)', mai ? '#e08a00' : '#d84a7a', rot);
      else {
        // cánh lẻ
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
        ctx.fillStyle = mai ? 'rgba(255, 220, 90, 0.85)' : 'rgba(255, 186, 210, 0.85)';
        ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }
  // mưa xuân lất phất: sáng sớm 6h–9h (giờ Việt Nam), hạt nhỏ, xiên nhẹ, sương mỏng
  function drizzle(ctx, o) {
    const h = vnHour();
    if (h < 6 || h >= 9) return;
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.32)'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 55; i++) {
      const x = wrap(rnd(i, 7) * o.vw + o.t * 0.04 - o.cx, o.vw + 20) - 10, y = wrap(rnd(i, 8) * o.vh + o.t * 0.22 - o.cy, o.vh);
      ctx.moveTo(x, y); ctx.lineTo(x - 1.2, y + 5);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(225, 232, 245, 0.07)'; ctx.fillRect(0, 0, o.vw, o.vh);
  }

  // đèn lồng đỏ (thân bầu, đai vàng, tua)
  function lantern(ctx, x, y, s, sway) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -s * 0.9); ctx.lineTo(0, -s * 0.55); ctx.stroke();
    ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.55, s * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd35a'; ctx.fillRect(-s * 0.4, -s * 0.62, s * 0.8, s * 0.14); ctx.fillRect(-s * 0.4, s * 0.48, s * 0.8, s * 0.14);
    ctx.strokeStyle = 'rgba(255, 211, 90, 0.7)'; ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(0, s * 0.5); ctx.stroke();
    ctx.strokeStyle = '#ffd35a'; ctx.beginPath(); ctx.moveTo(0, s * 0.62); ctx.lineTo(0, s * 0.95); ctx.stroke();
    ctx.restore();
  }
  // chỗ treo đèn lồng / câu đối: hai bên mỗi cổng và ô trên chỗ xuất hiện (`entry`, chỗ Đá Dịch Chuyển cũ)
  const wsAt = (m) => (Array.isArray(m.entry) ? [m.entry[0], m.entry[1] - 1] : null);
  const spots = (m) => [...(m.portals || []).map((p) => p.at).filter(Array.isArray), ...(wsAt(m) ? [wsAt(m)] : [])];

  // câu đối: hai dải đỏ dọc, chữ vàng (4 chữ mỗi bên)
  const COUPLET = [['Phúc', 'Lộc', 'Thọ', 'Khang'], ['An', 'Vui', 'Phát', 'Tài']];
  function couplet(ctx, x, y, words) {
    const w = 9, h = 34;
    ctx.fillStyle = '#b3161b'; ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.strokeStyle = '#ffd35a'; ctx.lineWidth = 0.8; ctx.strokeRect(x - w / 2 + 0.5, y - h + 0.5, w - 1, h - 1);
    ctx.fillStyle = '#ffd35a'; ctx.font = '700 5px "Be Vietnam Pro", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    words.forEach((c, i) => ctx.fillText(c[0], x, y - h + 5 + i * 8));
  }
  // bánh chưng: khối vuông xanh lá dong, lạt buộc chữ thập
  function banhChung(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.5, s * 0.6, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7d32'; ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = '#4caf50'; ctx.fillRect(x - s / 2, y - s / 2, s, s * 0.25);
    ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - s / 2, y); ctx.lineTo(x + s / 2, y); ctx.moveTo(x, y - s / 2); ctx.lineTo(x, y + s / 2); ctx.stroke();
  }

  // múa lân: con lân đỏ vàng (đầu to, mắt, sừng, thân vải lượn), người đánh trống đi sau
  const LION_EVERY_H = 2, LION_FROM = 8, LION_TO = 22, LION_MIN = 4;
  function lionPhase() {
    // quản trị mở múa lân ngay: chạy hết buổi rồi về lịch thường
    const until = (window.TetFx && window.TetFx.lionUntil) || 0, left = until - Date.now();
    if (left > 0) return Math.min(1, Math.max(0, 1 - left / (LION_MIN * 60000)));
    const h = vnHour(), hh = Math.floor(h), min = (h - hh) * 60;
    if (hh < LION_FROM || hh > LION_TO || (hh - LION_FROM) % LION_EVERY_H !== 0 || min >= LION_MIN) return null;
    return min / LION_MIN; // 0..1 trong buổi múa
  }
  function lion(ctx, o) {
    const k = lionPhase();
    const ws = wsAt(o.m);
    if (k == null || !ws) return;
    const [wx, wy] = ws, T = o.tile;
    const cxw = wx * T - o.cx + T / 2, cyw = (wy - 3) * T - o.cy + T / 2;
    const a = k * Math.PI * 4, R = T * 4.2;
    const x = cxw + Math.cos(a) * R, y = cyw + Math.sin(a) * R * 0.55;
    const dir = -Math.sin(a) >= 0 ? 1 : -1, bob = Math.sin(o.t / 120) * 3;
    // thân vải lượn sau đầu
    for (let i = 5; i >= 1; i--) {
      const b = a - i * 0.12, bx = cxw + Math.cos(b) * R, by = cyw + Math.sin(b) * R * 0.55 + Math.sin(o.t / 160 - i) * 3;
      ctx.fillStyle = i % 2 ? '#e8b923' : '#d62828';
      ctx.beginPath(); ctx.ellipse(bx, by - 8, 9 - i * 0.6, 7 - i * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(bx - 3, by - 2, 2, 7); ctx.fillRect(bx + 1, by - 2, 2, 7);
    }
    // đầu lân
    ctx.save(); ctx.translate(x, y - 14 + bob); ctx.scale(dir, 1);
    ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.ellipse(4, 3, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(3, -4, 3.4, 0, Math.PI * 2); ctx.arc(9, -3, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(4, -4, 1.6, 0, Math.PI * 2); ctx.arc(10, -3, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(2, -17); ctx.lineTo(5, -10); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -6); ctx.quadraticCurveTo(-18, -12 + bob, -14, -18); ctx.stroke();
    ctx.restore();
    // người đánh trống phía sau
    const b = a - 0.9, dx = cxw + Math.cos(b) * R, dy = cyw + Math.sin(b) * R * 0.55;
    ctx.fillStyle = '#b3161b'; ctx.beginPath(); ctx.ellipse(dx, dy - 6, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8d9a8'; ctx.beginPath(); ctx.ellipse(dx, dy - 9, 6, 2, 0, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(o.t / 90) > 0.6) { ctx.fillStyle = 'rgba(255, 211, 90, 0.9)'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('♪', dx + 8, dy - 16); }
    // tiếng trống thưa (mỗi ~1,5 giây), chỉ khi đang ở Làng
    if (o.t - lastDrum > 1500) { lastDrum = o.t; try { window.Sound && window.Sound.play('drum'); } catch (e) { /* bỏ qua */ } }
  }
  let lastDrum = 0;

  const TetMap = {
    on,
    lionActive: () => on() && lionPhase() != null,
    ground(ctx, o) {
      if (!on()) return;
      const T = o.tile;
      for (const [x, y] of spots(o.m)) {
        const px = x * T - o.cx, py = y * T - o.cy;
        if (px < -T * 2 || py < -T * 2 || px > o.vw + T * 2 || py > o.vh + T * 2) continue;
        if (o.id === 'village') { couplet(ctx, px - 4, py + T, COUPLET[0]); couplet(ctx, px + T + 4, py + T, COUPLET[1]); }
        const sw = o.fx ? Math.sin(o.t / 700 + x) * 0.18 : 0;
        lantern(ctx, px - 2, py + 6, 10, sw); lantern(ctx, px + T + 2, py + 6, 10, -sw);
      }
      if (o.id === 'village') {
        for (const n of o.m.npcs || []) {
          const px = n.at[0] * T - o.cx + T - 6, py = n.at[1] * T - o.cy + T - 6;
          if (px < -T || py < -T || px > o.vw + T || py > o.vh + T || rnd(n.at[0], n.at[1]) < 0.4) continue;
          banhChung(ctx, px, py, 9);
        }
        if (o.fx) lion(ctx, o);
      }
    },
    sky(ctx, o) {
      if (!on() || !o.fx) return;
      petals(ctx, o);
      drizzle(ctx, o);
    },
    night(ctx, o) {
      if (!on() || o.dark < 0.3) return;
      const T = o.tile;
      for (const [x, y] of spots(o.m)) {
        for (const ox of [-2, T + 2]) {
          const lx = x * T - o.cx + ox, ly = y * T - o.cy + 6, f = o.fx ? 0.85 + 0.15 * Math.sin(o.t / 230 + x + ox) : 1;
          const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, T * 1.4);
          g.addColorStop(0, `rgba(255, 90, 60, ${0.5 * o.dark * f})`); g.addColorStop(1, 'rgba(255, 90, 60, 0)');
          ctx.fillStyle = g; ctx.fillRect(lx - T * 1.4, ly - T * 1.4, T * 2.8, T * 2.8);
        }
      }
    },
  };
  // để test / e2e kiểm lịch múa lân
  TetMap._lionPhase = lionPhase;
  TetMap._kind = kind;
  window.TetMap = TetMap;
})();
