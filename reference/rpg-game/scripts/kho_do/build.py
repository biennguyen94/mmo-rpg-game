"""Sinh trang "Kho Đồ Hắc Long" từ dữ liệu game (data.json do export.exs ghi) + bảng hình Pixel."""
import json, html, sys, os
from collections import defaultdict

D = json.load(open(sys.argv[1], encoding="utf-8"))
PIX = json.load(open(sys.argv[2], encoding="utf-8"))
OUT = sys.argv[3]
IT, R, CL = D["items"], D["rules"], D["classes"]
GEAR_SLOTS = {"weapon", "shield", "helm", "armor", "pants", "gloves", "boots", "ring", "pendant", "wing"}
SHOP = {i for i in D["shop"] if i in IT and (IT[i].get("slot") not in GEAR_SLOTS or (
    IT[i].get("sourceType") == "MU_ITEM_TXT" and IT[i].get("price", 0) > 0 and IT[i]["slot"] not in ("ring", "pendant")
    and not IT[i].get("alt") and (IT[i].get("level") or 1) <= D["rules"]["shop"]["smith_max_level"]))}
USED = set()
CLS = [("dk", "Kiếm Sĩ"), ("dw", "Phù Thủy"), ("elf", "Tiên Nữ"), ("mg", "Đấu Sĩ")]
ARMOR = ["helm", "armor", "pants", "gloves", "boots"]
E = html.escape


def n(x):
    if isinstance(x, float) and x.is_integer():
        x = int(x)
    return f"{x:,}" if isinstance(x, int) else str(x).replace(".", ",")


def pct(x, d=1):
    v = round(x * 100, d)
    return (str(int(v)) if v == int(v) else str(v).replace(".", ",")) + "%"


def ic(i):
    p = PIX.get(i)
    if not p:
        return ""
    USED.add(p)
    return f'<img class="px" src="{p}" alt="" width="24" height="24" loading="lazy">'


def nm(it, bold=None):
    b = (not it.get("alt")) if bold is None else bold
    name = E(it["name"]) + (' <span class="shop" title="Bán ở Thợ Rèn">🛒</span>' if it["id"] in SHOP else "")
    # vũ khí 2 tay (cung, nỏ, món rộng 2 ô trong Item.txt): không cầm khiên (B-41)
    if it.get("hands") == 2:
        name += ' <span class="hand2" title="Vũ khí 2 tay: không cầm khiên">2 tay</span>'
    inner = f"{ic(it['id'])}<b>{name}</b>" if b else f'{ic(it["id"])}<span class="alt">{name}</span>'
    return f'<span class="it">{inner}</span>'


mu = [v for v in IT.values() if v.get("sourceType") == "MU_ITEM_TXT"]
gear = lambda cls, slot: [v for v in mu if v["slot"] == slot and cls in v.get("classes", [])]
tiers = sorted({v["tier"] for v in mu})
sets = {v["set"] for v in mu if v.get("set")}
wings = sorted([v for v in IT.values() if v["slot"] == "wing"], key=lambda v: (v["tier"], v["cls"]))

# ---------- Tổng quan ----------
slot_names = [("weapon", "Vũ khí"), ("shield", "Khiên"), ("helm", "Mũ"), ("armor", "Giáp"), ("pants", "Quần"),
              ("gloves", "Găng"), ("boots", "Giày"), ("ring", "Nhẫn"), ("pendant", "Dây chuyền")]
rows = "".join(
    f"<tr><td>{l}</td><td class=n>{sum(1 for v in mu if v['slot']==s and not v.get('alt'))}</td>"
    f"<td class=n>{sum(1 for v in mu if v['slot']==s and v.get('alt')) or '—'}</td></tr>" for s, l in slot_names)
overview = f"""
  <div class="stats">
    <div class="stat"><b>{len(mu) + len(wings)}</b><span>món trang bị (gồm {len(wings)} cánh)</span></div>
    <div class="stat"><b>{len(tiers)}</b><span>bậc đồ</span></div>
    <div class="stat"><b>+{D['upgrade']['max']}</b><span>ép tối đa</span></div>
    <div class="stat"><b>{len(sets)}</b><span>bộ giáp</span></div>
    <div class="stat"><b>40</b><span>kỹ năng tháp (10 mỗi lớp)</span></div>
    <div class="stat"><b>10</b><span>vùng tự do có chúa tể</span></div>
  </div>
  <div class="scroll" style="max-width:460px"><table>
    <thead><tr><th>Loại</th><th>Món chính</th><th>Món phụ</th></tr></thead><tbody>{rows}</tbody></table></div>
  <p class="note">Ô trang bị: vũ khí, khiên, mũ, giáp, quần, găng, giày, 2 nhẫn, dây chuyền, cánh, thú nuôi. Đấu Sĩ không đội mũ.
  Món phụ có công, thủ, cấp như món chính cùng bậc, chỉ khác tên, hình và yêu cầu chỉ số. 🛒: bán ở Thợ Rèn (chỉ món chính cấp ≤ {R['shop']['smith_max_level']});
  món phụ, nhẫn, dây chuyền và đồ cao hơn chỉ có từ quái, rương, sự kiện, chợ. Hình đồ trên trang là bộ <b>Pixel</b> trong game (CC0, Dungeon Crawl Stone Soup).</p>"""

# ---------- Đồ theo lớp ----------
def class_table(c):
    out = []
    for t in tiers:
        w = sorted([v for v in gear(c, "weapon") if v["tier"] == t], key=lambda v: (bool(v.get("alt")), v["name"]))
        arm = [v for s in ARMOR for v in gear(c, s) if v["tier"] == t]
        sh = sorted([v for v in gear(c, "shield") if v["tier"] == t], key=lambda v: (bool(v.get("alt")), v["name"]))
        if not (w or arm or sh):
            continue
        # công bậc = công vũ khí 1 tay; vũ khí 2 tay mạnh hơn theo Item.txt (B-41)
        one = [v for v in w if v.get("hands") != 2]
        two = [v for v in w if v.get("hands") == 2]
        base = [v for v in one if not v.get("alt")] or one or [v for v in w if not v.get("alt")] or w
        atk = ""
        if base and one:
            lo = round(sum(v["atkMin"] for v in base) / len(base)); hi = round(sum(v["atkMax"] for v in base) / len(base))
            atk = f"{round((lo+hi)/2)} ({lo}~{hi})"
        if two:
            a2 = sorted(v["atk"] for v in two)
            atk += ("<br>" if atk else "") + f'<span class="muted">2 tay {a2[0]}{"–" + str(a2[-1]) if a2[-1] != a2[0] else ""}</span>'
        by_set = defaultdict(list)
        for v in arm:
            by_set[(bool(v.get("alt")), v.get("set") or v["name"])].append(v)
        set_cells, main_def = [], None
        for (alt, sname), pieces in sorted(by_set.items()):
            body = next((p for p in pieces if p["slot"] == "armor"), pieces[0])
            # data-set: tên bộ ngắn ("Rồng"), chỉ ô này đổi theo bộ tên mới (từ thường như "Rồng" không đổi bừa cả trang)
            label = f'{ic(body["id"])}' + (f"<b data-set>{E(sname)}</b>" if not alt else f'<span class="alt" data-set>{E(sname)}</span>')
            set_cells.append(f'<span class="it">{label}</span>')
            if not alt and main_def is None:
                main_def = sum(p.get("def", 0) for p in pieces)
        lvl = min([v["level"] for v in w + arm] or [0])
        shc = ", ".join(nm(v) for v in sh)
        shd = f"{sh[0].get('def', 0)} · c{sh[0]['level']}" if sh else "—"
        out.append(f"<tr><td class=n>{t}</td><td class=n>{lvl}</td><td>{', '.join(nm(v) for v in w) or '—'}</td>"
                   f"<td class=n>{atk or '—'}</td><td>{', '.join(set_cells) or '—'}</td><td class=n>{main_def if main_def is not None else '—'}</td>"
                   f"<td>{shc or '—'}</td><td class=n>{shd}</td></tr>")
    return ("<div class=\"scroll\"><table><thead><tr><th>Bậc</th><th>Cấp</th><th>Vũ khí</th><th>Công</th><th>Bộ giáp</th>"
            "<th>Thủ cả bộ</th><th>Khiên</th><th>Thủ · cấp</th></tr></thead><tbody>" + "".join(out) + "</tbody></table></div>")

tabs = "".join(f'<button type="button" class="tab" data-g="cls" data-c="{c}">{l}</button>' for c, l in CLS)
panes = "".join(f'<div class="ctab" data-g="cls" data-c="{c}"{" hidden" if i else ""}>{class_table(c)}</div>' for i, (c, _) in enumerate(CLS))

# ---------- Bậc, cấp, giá ----------
def rng(xs):
    xs = [x for x in xs if x is not None]
    if not xs:
        return "—"
    a, b = min(xs), max(xs)
    return n(a) if a == b else f"{n(a)}–{n(b)}"

trows = ""
for t in tiers:
    ws = [v for v in mu if v["slot"] == "weapon" and v["tier"] == t and not v.get("alt")]
    ar = [v for v in mu if v["slot"] in ARMOR and v["tier"] == t and not v.get("alt")]
    sh = [v for v in mu if v["slot"] == "shield" and v["tier"] == t]
    trows += (f"<tr><td class=n>{t}</td><td class=n>{rng([v['level'] for v in ws])}</td><td class=n>{rng([v['price'] for v in ws])}</td>"
              f"<td class=n>{rng([v['level'] for v in ar])}</td><td class=n>{rng([v['price'] for v in ar])}</td>"
              f"<td class=n>{rng([v['level'] for v in sh])}</td><td class=n>{rng([v.get('def') for v in sh])}</td></tr>")
sb = R["set_bonus"]

# ---------- Trang sức ----------
def jstat(v):
    return ", ".join(s for s in [f"+{v['hp']} máu" if v.get("hp") else "", f"+{v['def']} thủ" if v.get("def") else "",
                                f"+{v['atk']} công" if v.get("atk") else ""] if s)
jew = sorted([v for v in mu if v["slot"] in ("ring", "pendant")], key=lambda v: (v["slot"] != "ring", v["level"]))
jrows = "".join(f"<tr><td>{'Nhẫn' if v['slot']=='ring' else 'Dây chuyền'}</td><td>{nm(v, True)}</td><td class=n>{v['level']}</td>"
                f"<td>{jstat(v)}</td><td class=n>{n(v['price'])}</td></tr>" for v in jew)

# ---------- Cánh ----------
wo = {w["tier"]: w for w in R["wing_options"]["by_tier"]}
wrows = ""
for t in sorted({w["tier"] for w in wings}):
    ws = [w for w in wings if w["tier"] == t]
    names = ", ".join(f'<span class="it">{ic(w["id"])}{E(w["name"])} ({dict(CLS)[w["cls"]]})</span>' for w in ws)
    w0 = ws[0]
    opt = wo.get(t)
    optt = f"1 dòng: +{opt['hp']} máu / +{opt['mp']} MP / bỏ qua {pct(opt['ignore_def'])} thủ" if opt else "—"
    wrows += (f"<tr><td class=n>{t}</td><td>{names}</td><td class=n>{w0['level']}</td><td class=n>{w0['def']}</td>"
              f"<td class=n>+{pct(w0['dmg'])}</td><td class=n>−{pct(w0['absorb'])}</td><td>{optt}</td></tr>")

# ép cánh theo bậc (RULES.wing_upgrade, như Engine.wing_up/3)
WU = R["wing_upgrade"]
def wing_up(key, tier, lv):
    t = WU[key]; i = min(max(tier, 1), len(t["per_level"])) - 1
    return t["per_level"][i] * min(lv, 9) + (t["jump10"][i] if lv >= 10 else 0) + (t["jump11"][i] if lv >= 11 else 0)
WLV = [0, 6, 9, 10, 11]
wuprows = ""
for t in sorted({w["tier"] for w in wings}):
    w0 = [w for w in wings if w["tier"] == t][0]
    dm = " / ".join(pct(w0["dmg"] + wing_up("dmg", t, l)) for l in WLV)
    ab = " / ".join(pct(min(WU["absorb"]["max"], w0["absorb"] + wing_up("absorb", t, l))) for l in WLV)
    wuprows += f"<tr><td class=n>{t}</td><td class=n>+{dm}</td><td class=n>−{ab}</td></tr>"

# ---------- Ép ----------
up = D["upgrade"]
FAIL = {None: "—", "down": "tụt 1 cấp", "reset": "<span class=bad>về +0</span>", "destroy": "<span class=bad>vỡ đồ</span>"}
AT = {"smith": "Thợ Rèn", "chaos": "Máy Hỗn Nguyên"}
erows = ""
ls0 = R["luck_skill"]
def luck_txt(s):
    return f" (May mắn {pct(min(ls0['luck_max_rate'], s['rate'] + s['luck']))})" if s.get("luck") else ""
for s in up["steps"]:
    lv = s["level"]
    eff = f"{n(s['eff'])} ({pct(s['eff'] * R['upgrade']['bonus_pct'], 0)})"
    need = " + ".join(f"{k2} {IT[k]['name']}" for k, k2 in s["items"].items())
    erows += (f"<tr><td class=n>+{lv}</td><td>{AT.get(s['at'], s['at'])}</td><td>vàng + {need}</td><td class=n>{pct(s['rate'])}{luck_txt(s)}</td>"
              f"<td>{FAIL.get(s.get('fail'), s.get('fail'))}</td><td class=n>{eff}</td></tr>")
ls = R["luck_skill"]; life = R["upgrade"]["life"]

# ---------- Dòng phụ ----------
EXC = {"atk_pct": "Tấn công +{}", "crit": "Chí mạng +{}", "heal_kill": "Hồi {} máu khi hạ quái", "mp_kill": "Hồi {} MP khi hạ quái",
       "atk_lvl": "Tấn công + cấp × {}", "ar_pct": "Tỉ lệ trúng +{}", "hp_pct": "Máu tối đa +{}", "dmg_red": "Giảm sát thương nhận {}",
       "gold_pct": "Vàng nhận +{}", "mp_pct": "MP tối đa +{}", "reflect": "Phản {} sát thương quái", "def_rate": "Né +{}"}
ex = R["excellent"]
def exl(group):
    return "".join(f"<li>{EXC[k].format(n(v) if k == 'atk_lvl' else pct(v))}</li>" for k, v in ex["options"][group].items())
anc = R["ancient"]
anc_li = "".join(
    f"<li><b>{'Đủ bộ' if b['count']=='full' else str(b['count']) + ' món'}</b>: " +
    ", ".join(x for x in [f"+{pct(b['atk_pct'])} công" if b["atk_pct"] else "", f"+{pct(b['def_pct'])} thủ" if b["def_pct"] else "",
                          f"+{b['hp']} máu" if b["hp"] else ""] if x) + "</li>" for b in anc["bonus"])
gw = R["loot"]["gear_weights"]; tot = sum(w for _, w in gw)
opt_li = "".join(f"<li><b>{k} dòng</b>: {pct(w/tot)}</li>" for k, w in gw)

# ---------- Tỉ lệ rơi ----------
KIND = [("normal", "Quái thường"), ("night", "Quái đêm"), ("elite", "Tinh anh"), ("boss", "Trùm")]
lrows = "".join(f"<tr><td>{l}</td><td class=n>{pct(R['loot']['gear_chance'][k])}</td><td class=n>{pct(ex['chance'][k])}</td>"
                f"<td class=n>{pct(anc['chance'][k])}</td><td class=n>{pct(ls['luck_chance'][k])}</td><td class=n>{pct(ls['skill_chance'])}</td></tr>"
                for k, l in KIND)
gs = R["loot"]["gear_slots"]; prev = 0; slot_txt = []
SL = {"weapon": "vũ khí", "set": "bộ giáp", "shield": "khiên", "jewelry": "trang sức"}
for p, s in gs:
    slot_txt.append(f"{SL[s]} {pct(p - prev)}"); prev = p
rl = R["realms"]

# ---------- Kỹ năng ----------
def mastery_note():
    sm = R["skill_mastery"]
    br = ", ".join(f"cấp {lv}: {c['cost']} Bí Kíp hoặc {c['alt']} Ngọc Tâm Linh" for lv, c in sorted(sm["break"].items(), key=lambda kv: int(kv[0])))
    need = " / ".join(f"{x:,}".replace(",", ".") for x in sm["need"])
    return E(f"Thông thạo: mỗi kỹ năng có cấp 1–{sm['max']}; số trong bảng là của cấp {sm['max']}. "
             f"Cấp 1 gây {pct(sm['mult_min'])} hệ số, mỗi cấp tăng đều tới 100 %; dưới cấp {sm['mp_level']} tốn MP ×{n(sm['mp_low'])}, "
             f"dưới cấp {sm['cd_level']} hồi chiêu +{sm['cd_low']} lượt, dưới cấp {sm['max']} tác dụng phụ (hồi máu, choáng, buff, độc…) ×{n(sm['effect_low'])}. "
             f"Luyện: mỗi lần dùng với quái +{sm['points']} điểm (tự đánh +{sm['points_auto']}), trùm / tinh anh ×{sm['boss_mult']}, quái thấp hơn quá {sm['level_gap']} cấp không tính, đánh người không tính. "
             f"Tổng điểm lên cấp 2…{sm['max']}: {need}. Đột phá: {br}. "
             f"Bí Kíp: lần đầu hạ mỗi trùm vùng / chúa tể vùng chuyển sinh chắc chắn {sm['drop']['first_boss']} cuốn, Tháp Vô Tận mỗi {sm['drop']['tower_every']} tầng vượt lần đầu 1 cuốn; rơi thêm: trùm hạ lại {pct(sm['drop']['boss'])}, quái tinh anh {pct(sm['drop']['elite'])}, trùm thế giới {pct(sm['drop']['world'])}. "
             f"Nhân vật có trước tính năng: kỹ năng đang có đã ở cấp {sm['max']}.")

EL = R["elements"]
def el(e):
    return f'{EL["icons"][e]} {EL["names"][e]}' if e else "—"
BUFF = {"rage": "cuồng nộ +{} công", "guard": "thủ thế −{} sát thương nhận", "evade": "né +{}", "shield": "khiên hấp thụ {} máu tối đa",
        "undying": "bất tử: gục thì đứng dậy với {} máu (1 lần)"}
DEBUFF = {"weaken": "suy yếu quái −{} công", "sunder": "phá giáp quái −{} thủ", "poison": "độc: mỗi lượt {} sát thương vừa gây",
          "burn": "đốt: mỗi lượt {} sát thương vừa gây"}
def sdesc(k):
    p = []
    if k.get("hits", 1) > 1: p.append(f"{k['hits']} đòn")
    if k.get("def_mult") is not None: p.append(f"xuyên {pct(1 - k['def_mult'])} giáp")
    if k.get("crit"): p.append("chắc chí mạng")
    if k.get("heal"): p.append(f"hồi {pct(k['heal'])} máu")
    if k.get("drain"): p.append(f"hút {pct(k['drain'])} sát thương")
    if k.get("stun"): p.append(f"{pct(k['stun'])} làm quái mất lượt (người: {pct(k['stun'] * R['pvp']['stun_mult'])})")
    if k.get("buff"): b = k["buff"]; p.append(BUFF.get(b["id"], b["id"]).format(pct(b["power"])) + f" ({b['turns']} lượt)")
    if k.get("debuff"): b = k["debuff"]; p.append(DEBUFF.get(b["id"], b["id"]).format(pct(b["power"])) + f" ({b['turns']} lượt)")
    return ", ".join(p) or "đòn mạnh"
# kỹ năng lớp: mô tả lấy từ RULES.skill_effects (số cấp tối đa), như client (ui.js skillDesc)
def cdesc(k):
    e = R["skill_effects"].get(k.get("effect") or k["id"])
    if not e: return k.get("desc") or ""
    p = []
    if e.get("def_mult") is not None: p.append(f"xuyên {pct(1 - e['def_mult'])} giáp")
    if e.get("always_crit"): p.append("chắc chí mạng")
    eff = k.get("effect") or k["id"]
    pw, t = e.get("power", 0), e.get("turns")
    if eff == "holy": p.append(f"hồi {pct(e['heal'])} máu")
    elif eff == "stun_bash": p.append(f"làm quái choáng mất lượt (trùm {pct(e['boss_resist'])} kháng; người: {pct(R['pvp']['stun_mult'])})")
    elif eff == "war_cry": p.append(f"cuồng nộ +{pct(pw)} công ({t} lượt)")
    elif eff == "venom": p.append(f"{'đốt' if k.get('element') == 'fire' else 'độc'}: mỗi lượt {pct(pw)} sát thương vừa gây ({t} lượt)")
    elif eff == "shadow_step": p.append(f"né +{pct(pw)} ({t} lượt)")
    elif eff == "guard": p.append(f"thủ thế −{pct(pw)} sát thương nhận ({t} lượt)")
    elif eff == "judgement": p.append(f"suy yếu quái −{pct(pw)} công ({t} lượt)")
    return ", ".join(p) or "đòn mạnh"

# hệ số cấp thông thạo 1 → tối đa
def mrange(m):
    return f"×{n(round(m * R['skill_mastery']['mult_min'], 2))} → ×{n(m)}"

def skill_table(c):
    rows = ""
    for k in CL[c].get("skills", []):
        rows += (f"<tr><td>cấp {k.get('level', 1)}</td><td><b>{E(k['name'])}</b></td><td>{el(k.get('element'))}</td>"
                 f"<td class=n>{mrange(k.get('mult') or R['skill_effects'].get(k.get('effect'), {}).get('mult', 1))}</td><td class=n>{k.get('mp', 0)}</td><td class=n>{k.get('cooldown', 0)}</td><td>{E(cdesc(k))}</td></tr>")
    for k in CL[c]["tower_skills"]:
        rows += (f"<tr><td>tháp {k['floor']}</td><td><b>{E(k['name'])}</b></td><td>{el(k.get('element'))}</td>"
                 f"<td class=n>{mrange(k['mult'])}</td><td class=n>{k['mp']}</td><td class=n>{k['cooldown']}</td><td>{sdesc(k)}</td></tr>")
    return ("<div class=\"scroll\"><table><thead><tr><th>Mở</th><th>Kỹ năng</th><th>Hệ</th><th>Hệ số (cấp 1 → 10)</th><th>MP</th><th>Hồi</th>"
            "<th>Tác dụng</th></tr></thead><tbody>" + rows + "</tbody></table></div>")
stabs = "".join(f'<button type="button" class="tab" data-g="sk" data-c="{c}">{l}</button>' for c, l in CLS)
spanes = "".join(f'<div class="ctab" data-g="sk" data-c="{c}"{" hidden" if i else ""}>{skill_table(c)}</div>' for i, (c, _) in enumerate(CLS))
cycle = " › ".join(el(e) for e in ["fire", "ice", "wind", "earth", "lightning", "fire"])
bylv = ", ".join(f"cấp {a}+ {el(e)}" for a, e in EL["by_level"])

# ---------- Chỉ số & chiến đấu ----------
C, MON, PV = R["combat"], R["monster"], R["pvp"]
CLN = {"dk": "Kiếm Sĩ", "dw": "Phù Thủy", "elf": "Tiên Nữ", "mg": "Đấu Sĩ"}
pv_cls = "theo bảng hệ số lớp theo số lần chuyển sinh của người bị đánh (dưới bảng này)"
TK = PV.get("class_taken_by_rebirth", {})
def taken_table(TK):
    return "".join(f"<tr><td><b>{k}</b></td>" + "".join(f"<td>×{n(TK[k][c])}</td>" for c in CLN) + "</tr>" for k in sorted(TK, key=int))
taken_rows = taken_table(TK)
cr, cm, dg, hit = C["crit"], C["crit_mult"], C["dodge"], C["hit"]
def srow(name, how, use):
    return f"<tr><td><b>{name}</b></td><td>{how}</td><td>{use}</td></tr>"
stat_rows = "".join([
    srow("Tấn công", "Hệ số lớp theo Sức mạnh / Nhanh nhẹn / Năng lượng + công vũ khí và dây chuyền + ép + dòng cộng thêm; × (1 + thú cưng + món ăn + Đài Phúc Lành); × (1 + Excellent + đủ bộ + đồ Thần)",
         f"Mỗi đòn lấy ngẫu nhiên {pct(C['damage_spread'][0])}–{pct(C['damage_spread'][1])} tấn công. Kỹ năng nhân hệ số của kỹ năng; cánh, Kỹ năng vũ khí, sổ tay quái nhân thêm."),
    srow("Trúng quái", f"AR / (AR + cấp quái × {n(hit['monster_dr'])}), trong {pct(hit['min'])}–{pct(hit['max'])}; AR = cấp × {n(hit['level'])} + Nhanh nhẹn × {n(hit['agi'])} (+ Excellent)",
         "Chỉ khi đánh quái. Quái cấp cao hơn khó trúng hơn. Kỹ năng luôn trúng. Đánh người thì xem né của đối thủ."),
    srow("Phòng thủ", "Tổng thủ giáp, khiên, cánh, mũ, quần, găng, giày, nhẫn + ép + dòng cộng thêm; × thú / món ăn / Đài; × đủ bộ, đồ Thần",
         f"Sát thương nhận = đòn² / (đòn + thủ), không dưới {pct(C['soft_floor'])} đòn: đòn bằng thủ chỉ còn một nửa. Như nhau khi bị quái hay người đánh."),
    srow("Chí mạng", f"{pct(cr['base'])} + Nhanh nhẹn × {pct(cr['per_agi'], 2)} (tối đa {pct(cr['max'])}) + Excellent + May mắn vũ khí. Hệ số ×({n(cm['base'])} + Nhanh nhẹn × {n(cm['per_agi'])}), tối đa ×{n(cm['max'])}",
         f"Đòn thường và kỹ năng. Đánh người: tỉ lệ ×{n(PV['crit_rate_mult'])}, phần cộng thêm của hệ số ×{n(PV['crit_bonus_mult'])}. Quái chí mạng {pct(MON['crit'])} ×{n(C['monster_crit_mult'])}."),
    srow("Né đòn", f"{pct(dg['base'])} + Nhanh nhẹn × {pct(dg['per_agi'], 2)} (tối đa {pct(dg['max'])}), × Excellent tỉ lệ phòng thủ, trần cuối {pct(dg['max_total'])}; đánh quái cộng buff né, tổng tối đa {pct(dg['max_with_buff'])}; quái mạnh theo chuyển sinh chính xác hơn: né × (1 − {pct(dg['monster_acc_per_cs'])} × mức CS của quái), giảm tối đa {pct(dg['monster_acc_max'])}",
         f"Né đòn thường của quái và của người (đánh người: né ×{n(PV['dodge_mult'])}). Không né được đòn đặc biệt của quái và kỹ năng của người."),
    srow("Cánh", f"Số gốc của cánh + phần ép theo bậc cánh (mục Cánh); hấp thụ tối đa {pct(WU['absorb']['max'])}",
         "+% sát thương mọi đòn và −% sát thương nhận, cả đánh quái lẫn đánh người. Dòng phụ: máu, MP, bỏ qua phòng thủ."),
    srow("Máu", "Hệ số lớp theo Thể lực và cấp + nhẫn máu + đủ bộ + đồ Thần + dòng cánh; × thú / món ăn / Đài; × Excellent", "Hết máu là gục."),
    srow("MP", "Hệ số lớp theo Năng lượng + dòng cánh; × Excellent",
         f"Kỹ năng tốn MP, tăng {pct(C['skill_mp_per_level'])} mỗi cấp nhân vật; hồi {pct(C['mp_regen'])} mỗi lượt và thêm theo Năng lượng."),
])
mode_rows = "".join([
    f"<tr><td><b>Sát thương</b></td><td>đầy đủ</td><td>mọi sát thương lên người (đòn thường, kỹ năng, độc) ×{n(PV['dmg_mult'])}, nhân thêm theo lớp người bị đánh: {pv_cls}</td></tr>",
    "<tr><td><b>Mình trúng</b></td><td>đòn thường theo tỉ lệ trúng quái; quái không né; kỹ năng luôn trúng</td><td>đòn thường theo né đối thủ; kỹ năng luôn trúng</td></tr>",
    "<tr><td><b>Mình bị đánh</b></td><td>né được đòn thường; đòn đặc biệt của quái không né được</td><td>né được đòn thường; kỹ năng của đối thủ không né được</td></tr>",
    f"<tr><td><b>Chí mạng</b></td><td>của mình; quái theo số ở trên</td><td>tỉ lệ ×{n(PV['crit_rate_mult'])}, phần cộng thêm của hệ số ×{n(PV['crit_bonus_mult'])} (thu nhỏ theo tỉ lệ, không chặn trần)</td></tr>",
    f"<tr><td><b>Choáng</b></td><td>quái mất lượt</td><td>tỉ lệ choáng ×{n(PV['stun_mult'])} (mọi kỹ năng, cả Thủy Long Ba); bị choáng mất một lượt; vừa thoát choáng thì kháng {PV['stun_immune']} lượt</td></tr>",
    "<tr><td><b>Hiệu ứng lên nhau</b></td><td>choáng, suy yếu, độc lên quái; buff lên mình</td><td>choáng, suy yếu, độc / bỏng mình gây chuyển sang người bị đánh (độc trừ máu đầu lượt của họ); thủ thế, khiên, Bất Tử, Ảnh Bộ, giảm sát thương của thú (nhóm Hộ vệ, Long Vương) của người bị đánh vẫn đỡ đòn; Long Uy (Long Vương) kháng một nửa choáng / độc / suy yếu; Bất Tử mỗi trận chỉ cứu một lần, dùng lại Bất Tử không cứu thêm</td></tr>",
    f"<tr><td><b>Bình máu</b></td><td>uống được mọi lượt</td><td>hồi ×{n(PV['potion_mult'])} nhưng mỗi bình tối đa {pct(PV['potion_cap_pct'])} máu tối đa (bình to cỡ nào cũng vậy); mỗi {PV['potion_cd']} lượt của mình uống được một lần, tối đa {PV['potion_max']} bình mỗi trận (mất lượt như đánh quái)</td></tr>",
    f"<tr><td><b>Bình mana</b></td><td>uống được mọi lượt</td><td>hồi ×{n(PV['mana_mult'])}, mỗi bình tối đa {pct(PV['mana_cap_pct'])} MP tối đa; mỗi {PV['mana_cd']} lượt một bình, tối đa {PV['mana_max']} bình mỗi trận (đếm riêng với bình máu)</td></tr>",
    f"<tr><td><b>Hồi máu kỹ năng</b></td><td>đầy đủ</td><td>×{n(PV['heal_mult'])} (Hồi Sinh Lực, Tăng Sức Mạnh, Phúc Lành…); thú không hồi máu (chỉ cộng chỉ số); hút máu và khiên không đổi</td></tr>",
    "<tr><td><b>Giảm sát thương</b></td><td>thủ thế, khiên, thú che chắn, hấp thụ cánh, Excellent</td><td>cả hai bên: hấp thụ cánh, Excellent, bỏ qua phòng thủ; thêm thủ thế / khiên / thú của người bị đánh</td></tr>",
    "<tr><td><b>Phản sát thương (Excellent)</b></td><td>quái mất phần phản lại nhưng không chết vì phản đòn (còn ít nhất 1 máu)</td><td>Đồ sát: người đánh mất phần phản lại, còn ít nhất 1 máu; Võ Đường (bản sao): phản đòn hạ được đối thủ, cả hai chiều (Bất Tử vẫn cứu)</td></tr>",
    f"<tr><td><b>Kỹ năng</b></td><td>bộ {R['tower_skills']['loadout']} kỹ năng mang vào trận</td><td>như đánh quái; đối thủ máy (hình nhân, bản sao ở Võ Đường, Tứ Cực) dùng kỹ năng mạnh nhất, thú, buff, hồi máu, uống bình máu dưới một nửa máu, khiên đỡ đòn, chịu độc và suy yếu như người</td></tr>",
    f"<tr><td><b>Thắng thua</b></td><td>hết máu</td><td>hết máu; Đồ sát: luân phiên lượt, người tấn công đi trước, đòn mở màn (lượt đầu) chỉ gây ×{n(R['slay']['first_strike_mult'])} sát thương; Võ Đường, Tứ Cực (đánh bản sao): đòn mở màn của bạn cũng ×{n(R['slay']['first_strike_mult'])}, cả hai cùng gục thì bên bị đánh lố ít hơn thắng</td></tr>",
])
# ---------- Đồ sát: vì sao đồ tối đa thắng (scripts/pvp/gear_gap.exs) và ma trận (scripts/pvp/matrix.exs) ----------
# hai file JSON tùy chọn cạnh data.json (build.sh tạo pvp_gear.json; pvp_matrix.json chép từ tmp/ nếu đã chạy matrix.exs)
def _opt_json(name):
    f = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), name)
    return json.load(open(f, encoding="utf-8")) if os.path.exists(f) else None

def pvp_gear_html(G):
    if not G:
        return ""
    k = G["k"]
    x = lambda v: f"×{v:.2f}".replace(".", ",")
    f0 = lambda v: f"{round(v):,}".replace(",", ".")
    rows = G["rows"]
    stat = [("Ép đồ (giáp)", lambda s: f"+{s['up']}"), ("Công trung bình", lambda s: f0(s["atk"])),
            ("Kỹ năng mạnh nhất (× thông thạo)", lambda s: f"{s['skill_name']} {x(s['skill'])}"),
            ("% sát thương cánh", lambda s: "+" + pct(s["wing_dmg"], 0)), ("% sát thương kỹ năng", lambda s: "+" + pct(s["skill_dmg"], 0)),
            ("Chí mạng", lambda s: f"{pct(s['crit'], 0)} {x(s['crit_mult'])}"), ("Phòng thủ", lambda s: f0(s["def"])),
            ("% hấp thụ cánh", lambda s: pct(s["wing_absorb"], 0)), ("Giảm sát thương Excellent", lambda s: pct(s["exc_absorb"], 0)),
            ("Bỏ qua phòng thủ", lambda s: pct(s["ignore_def"], 0)), ("Né", lambda s: pct(s["dodge"], 0)),
            ("Máu", lambda s: f0(s["hp"])), ("Thú", lambda s: s["pet"] or "—")]
    head = "".join(f"<th>{CLN[r['cls']]}<br><small>tối đa · theo mốc</small></th>" for r in rows)
    body = "".join(f"<tr><td><b>{name}</b></td>" + "".join(f"<td>{fn(r['max'])} · {fn(r['tier'])}</td>" for r in rows) + "</tr>" for name, fn in stat)
    hitrow = lambda lab, key: f"<tr><td><b>{lab}</b></td>" + "".join(
        f"<td>{f0(r[key]['raw'])} → {f0(r[key]['after_def'])} → <b>{f0(r[key]['final'])}</b> (~{r[key]['hits']:.1f} đòn hạ)</td>".replace(".", ",", 1) for r in rows) + "</tr>"
    fac = "".join(f"<tr><td>{fr['name']}</td>" + "".join(f"<td>{x(r['factors'][i]['x'])}</td>" for r in rows) + "</tr>" for i, fr in enumerate(rows[0]["factors"]))
    tot = "<tr><td><b>Tổng (đòn nhận thật hai chiều)</b></td>" + "".join(f"<td><b>{x(r['ratio'])}</b></td>" for r in rows) + "</tr>"
    sim = "<tr><td><b>Mô phỏng: đồ tối đa thắng</b></td>" + "".join(f"<td>{pct(r['win'], 0)} · {r['turns']:.1f} lượt</td>".replace(".", ",") for r in rows) + "</tr>"
    return f"""<h3>Vì sao đồ tối đa gần như luôn thắng</h3>
  <p class="note">Cùng lớp, cùng {k} lần chuyển sinh, cùng cấp {R['character']['max_level']}: <b>đồ tối đa</b> (+11, đủ Excellent, cánh bậc 3, thú, kỹ năng tháp, thông thạo tối đa)
  so với <b>đồ theo mốc</b> (đồ trung bình người vừa tới mốc, hồ sơ priv/game_data/profiles/tier_profile.json). Một đòn đồ sát:
  <b>đòn gốc</b> = công trung bình × hệ số kỹ năng × (1 + % sát thương cánh) × (1 + % sát thương kỹ năng) × kỳ vọng chí mạng (đánh người: tỉ lệ ×{n(G['crit_rate_mult'])}, phần cộng thêm ×{n(G['crit_bonus_mult'])});
  <b>sau thủ</b> = đòn² / (đòn + thủ đối phương × (1 − bỏ qua phòng thủ)), không dưới {pct(G['soft_floor'])} đòn;
  <b>đòn nhận thật</b> = sau thủ × {n(G['dmg_mult'])} (đánh người) × hệ số lớp × (1 − % hấp thụ cánh) × (1 − giảm sát thương Excellent). Đòn thường còn bị né (né ×{n(G['dodge_mult'])} khi đánh người).</p>
  <div class="scroll"><table><thead><tr><th>Chỉ số</th>{head}</tr></thead><tbody>{body}</tbody></table></div>
  <p class="note">Một đòn kỹ năng mạnh nhất: đòn gốc → sau thủ → <b>đòn nhận thật</b> (số đòn để hạ đầy máu, chưa tính bình).</p>
  <div class="scroll"><table><thead><tr><th></th>{"".join(f"<th>{CLN[r['cls']]}</th>" for r in rows)}</tr></thead><tbody>{hitrow("Đồ tối đa đánh", "hit_max")}{hitrow("Đồ theo mốc đánh", "hit_tier")}</tbody></table></div>
  <p class="note">Khoảng cách mỗi đòn tách theo yếu tố: các hệ số <b>nhân với nhau</b> (không cộng), nên mỗi thứ chỉ ×1,2–×2 mà gộp lại ×12–×13. Thủ ít tác dụng khi đòn lớn hơn thủ nhiều (đòn 20 nghìn gặp thủ 250 chỉ mất ~1 %); cánh tác dụng cả hai chiều (tăng đòn mình, giảm đòn nhận). Hệ số lớp (×0,7–×1,3) và chênh CS / cấp chỉ xê dịch vài chục %, không bù được.</p>
  <div class="scroll"><table><thead><tr><th>Yếu tố</th>{"".join(f"<th>{CLN[r['cls']]}</th>" for r in rows)}</tr></thead><tbody>{fac}{tot}{sim}</tbody></table></div>
  <p class="note">Tạo lại: scripts/pvp/gear_gap.exs (K = số lần chuyển sinh, N = số trận mô phỏng mỗi chiều); Kho Đồ tự chạy khi dựng.</p>"""

def pvp_matrix_html(M):
    if not M:
        return ""
    groups = {"same": "Cùng mọi thứ", "level": "Lệch cấp (đồ theo mốc)", "cs": "Lệch CS (đồ theo mốc / tối đa)", "cs_pure": "Lệch CS, cùng đồ tối đa",
              "level_pure": "Lệch cấp, cùng đồ tối đa", "gear": "Lệch đồ", "mix": "Kết hợp"}
    rows = "".join(
        f"<tr><td>{groups.get(s['group'], s['group'])}</td><td>{s['a']}</td><td>{s['b']}</td><td><b>{pct(s['avg'], 0)}</b></td>"
        f"<td>{pct(s['lo'], 0)}–{pct(s['hi'], 0)}</td><td>{' / '.join(pct(v, 0) for v in s['mirror'])}</td><td>{s['turns']:.0f}</td><td>{s['draws']}</td></tr>"
        for s in M["scenarios"])
    return f"""<h3>Ma trận đồ sát: lệch / cùng cấp, CS, đồ</h3>
  <p class="note">Mỗi tình huống: bên A đấu bên B ở cả 16 cặp lớp (kể cả cùng lớp), mỗi chiều {M['n']} trận (A tấn công trước rồi B tấn công trước), đúng đường server.
  Cột "A thắng" là trung bình 16 cặp; "cặp lệch nhất" là cặp thấp nhất – cao nhất; "cùng lớp" theo thứ tự Kiếm Sĩ / Phù Thủy / Tiên Nữ / Đấu Sĩ; trận quá 200 lượt là hòa.
  Đọc nhanh: cùng đồ thì lệch CS / cấp tăng dần (hơn 1 CS ~57 %, hơn 5 CS ~77 %, kém 20 cấp ~95 %); lệch đồ quyết định gần như hết (mục trên);
  đồ theo mốc thấp (CS 0–10) trận kéo rất dài, Tiên Nữ đấu Tiên Nữ hồi máu gần bằng sát thương nên hòa.</p>
  <div class="scroll"><table><thead><tr><th>Nhóm</th><th>Bên A</th><th>Bên B</th><th>A thắng</th><th>Cặp lệch nhất</th><th>Cùng lớp</th><th>Lượt TB</th><th>Hòa</th></tr></thead><tbody>{rows}</tbody></table></div>
  <p class="note">Tạo lại: N=12 mix run --no-start scripts/pvp/matrix.exs (vài phút; ghi tmp/pvp_matrix.json) rồi dựng lại Kho Đồ. Bảng từng cặp lớp: tmp/pvp_matrix.md.</p>"""

PVPGEAR = pvp_gear_html(_opt_json("pvp_gear.json"))
PVPMATRIX = pvp_matrix_html(_opt_json("pvp_matrix.json"))

mh, ma, md = MON["hp"], MON["atk"], MON["def"]
monster_line = (f"Quái cấp L: máu {n(mh['base'])} + {n(mh['level'])}L + {n(mh['level_sq'])}L², công {n(ma['base'])} + {n(ma['level'])}L, "
                f"thủ {n(md['base'])} + {n(md['level'])}L. Quái không né (mình trúng theo tỉ lệ trúng). "
                f"Trùm: máu ×{n(MON['boss']['hp'])}, công ×{n(MON['boss']['atk'])}, thủ ×{n(MON['boss']['def'])}, kinh nghiệm ×{n(MON['boss']['xp'])}, vàng ×{n(MON['boss']['gold'])}, "
                f"thêm chiêu đặc biệt mỗi vài lượt. Quái Bóng Đêm ({pct(R['world']['night_rare_chance'])} quái mới sinh ban đêm): máu / công / thủ ×{n(R['world']['night_rare_mult'])}.")

# ---------- Sự kiện (RULES: devil_square, blood_castle, chaos_castle, kalima, castle_siege, raids, invasion; world_boss) ----------
LIB = D["library"]
MON = {m["id"]: m for m in LIB["monsters"]}
MAPN = {m["id"]: m["name"] for m in LIB["maps"]}
# bản đồ riêng đấu trực tiếp không có trong Thư viện: đọc tên từ file bản đồ
DUELN = json.load(open(os.path.join(os.path.dirname(__file__), f"../../priv/maps/{R['duel']['map']['map']}.json"), encoding="utf-8"))["name"]
def clock(every_h, off_min=0):
    t = [(off_min + every_h * 60 * i) % 1440 for i in range(24 // every_h)]
    s = sorted(t)
    f = lambda m: f"{m // 60}h{m % 60:02d}"
    return f"mỗi {every_h} giờ: {f(s[0])}, {f(s[1])} … {f(s[-1])}"
def items_txt(d):
    return ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in d.items())
def tiers_txt(ts, key="level"):
    return "; ".join(f"cấp {t['from']}+ → quái cấp {t[key]}" + (f" (Kalima {t['n']})" if "n" in t else "") for t in ts)
def ticket_txt(ev):
    t = ev.get("ticket"); s = f"1 {E(IT[t]['name'])}" if t in IT else "—"
    if ev.get("ticket_price"):
        s += f" (Người Gác Tháp {n(ev['ticket_price'])} vàng"
        td = ev.get("ticket_drop") or {}
        if td.get("parts"):
            s += f"; hoặc ghép {' + '.join(E(IT[x]['name']) for x in td['parts'])} ở Máy Hỗn Nguyên, mảnh rơi {pct(td['chance'])} từ quái cấp {td['min_level']}+"
        elif td:
            s += f"; hoặc rơi {pct(td['chance'])} từ quái cấp {td['min_level']}+"
        s += ")"
    return s
ds, bc, cc, ka, cs, rd, inv = R["devil_square"], R["blood_castle"], R["chaos_castle"], R["kalima"], R["castle_siege"], R["raids"], R["invasion"]
WB = D["world_boss"]
WD = ["", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ Nhật"]
def ev_row(name, when, who, entry, how, reward, pk=None, cs=None, tip=None):
    rows = [("Khi nào", when), ("Ai vào", who), ("Vào bằng", entry), ("Diễn biến", how), ("Thưởng", reward)]
    if pk: rows.append(("Đánh người", pk))
    if cs: rows.append(("Theo chuyển sinh", cs))
    if tip: rows.append(("Mẹo", tip))
    return f'<div class="card ev"><h3>{name}</h3><dl>' + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in rows) + "</dl></div>"
waves = " + ".join(str(w["count"]) + (" (trùm)" if w["boss"] else "") for w in ds["waves"])
top = "; ".join(f"hạng {i + 1}: {n(t['gold'])} vàng + {items_txt(t['items'])}" for i, t in enumerate(ds["top"]))
ka_mark = E(IT[ka["mark"]]["name"]) if ka["mark"] in IT else ka["mark"]
# quái sự kiện theo chuyển sinh (scripts/kho_do/event_monsters.exs): chỉ số + so với nhân vật cùng mốc
def evmon_rows():
    out = []
    for m in D.get("event_monsters", []):
        rs = m["rows"]
        for i, r in enumerate(rs):
            head = f'<td rowspan="{len(rs)}"><b>{E(m["name"])}</b><br><span class="muted">cấp {m["level"]}</span></td>' if i == 0 else ""
            vs = "".join(f'<td>{r["vs"][c]["hits"]} đòn · {r["vs"][c]["taken"]}%</td>' for c in ("dk", "dw", "elf", "mg"))
            out.append(f'<tr>{head}<td>{r["k"]}</td><td class=n>{n(r["hp"])}</td><td class=n>{n(r["atk"])}</td><td class=n>{n(r["def"])}</td>{vs}</tr>')
    return "".join(out)
evmon = evmon_rows()

_es, _st, _wbr, _bm = R["event_scale"], R["starter_events"], R["world_boss"], R["blood_moon"]
_bands = ", ".join(f"{a}–{b}" if b < _es["max_k"] else f"{a}+" for a, b in R["event_rooms"]["bands"])
_k10 = R["character"]["max_rebirths"]
_room_cs = (f"phòng theo số lần chuyển sinh ({_bands}); quái của phòng mạnh theo mốc cao nhất của phòng k (tối đa {_es['max_k']}): tới k = {_k10} máu, thủ × (1 + {n(_es['hp_per_rebirth'])} × k), "
            f"công × (1 + {n(_es['atk_per_rebirth'])} × k), vàng, kinh nghiệm × (1 + {n(_es['reward_per_rebirth'])} × k); quá {_k10} nhân thêm máu, thủ × (1 + {n(_es['after']['hp'])} × (k − {_k10})) tới ×{n(_es['after_max']['hp'])}, "
            f"công × (1 + {n(_es['after']['atk'])} × (k − {_k10})) tới ×{n(_es['after_max']['atk'])}, thưởng × (1 + {n(_es['after']['reward'])} × (k − {_k10})) tới ×{n(_es['after_max']['reward'])} (xem bảng dưới)")
_bev = R["bots"]["events"]
_bot_late = f"bot chỉ vào sau {_bev['delay_s'] // 60} phút"
_no_pk = "không (bản đồ riêng theo phòng / tổ đội)"
_jn = ", ".join(E(IT[j]["name"]) for j in _bm["jewels"])
_lake, _school, _bird, _flock, _met = R["fishing"]["dragon"], R["fishing"]["school"], R["sky"]["bird"], R["sky"]["flock"], R["sky"]["meteor"]
_starter = (f"thêm {_st['realm_pick']} vùng tự do ngẫu nhiên mỗi đợt, quái theo cấp và chuyển sinh người đánh; ở bản đồ đầu vùng thường, "
            f"trùm chỉ rơi ngọc / đồ thêm cho người <b>dưới chuyển sinh {_st['jewel_max_rebirths']}</b> (người chuyển sinh cao hạ được vẫn nhận vàng, kinh nghiệm)")
ev_rows = "".join([
    ev_row("😈 Quảng Trường Quỷ", f"{clock(ds['every_hours'], ds['offset_hours'] * 60)}; vào trong {ds['entry_minutes']} phút, đánh {ds['run_minutes']} phút",
           f"cấp {ds['min_level']}+; {tiers_txt(ds['tiers'])}", ticket_txt(ds),
           f"{len(ds['waves'])} đợt quái ({waves}), quái mỗi đợt mạnh dần; điểm: quái {ds['score']['monster']}, trùm {ds['score']['boss']}; cùng phòng chung quái, chung máu quái",
           f"vàng, kinh nghiệm theo điểm; mỗi {ds['reward']['jewel_every']} điểm 1 ngọc; qua hết đợt được 1 món đồ ({pct(ds['reward']['clear_exc_chance'])} Excellent, {pct(ds['reward']['clear_anc_chance'])} Thần). Top ngày (thư lúc 0h): {top}",
           pk=_no_pk, cs=_room_cs, tip="Đi đông người cùng phòng: quái chung máu, ai gây sát thương cũng được phần; giữ kỹ năng mạnh cho trùm đợt cuối."),
    ev_row("🏰 Lâu Đài Máu", f"{clock(bc['every_hours'], bc['offset_minutes'])}; vào trong {bc['entry_minutes']} phút, đánh {bc['run_minutes']} phút",
           f"cấp {bc['min_level']}+; {tiers_txt(bc['tiers'])}", ticket_txt(bc),
           f"hạ {bc['guards']} quái canh → phá {E(bc['gate']['name'])} (không đánh trả, máu ×{bc['gate']['hp_mult']}) → hạ {E(bc['boss']['name'])}",
           f"thắng: vàng, kinh nghiệm, {items_txt(bc['reward']['success']['items'])}, {bc['reward']['success']['jewels']} ngọc; người gây nhiều sát thương nhất lên trùm nhận Lông Vũ; không xong: thưởng theo số quái canh đã hạ",
           pk=_no_pk, cs=_room_cs),
    ev_row("⚔ Hỗn Chiến Thành", f"{clock(cc['every_hours'], cc['offset_minutes'])}; vào trong {cc['entry_minutes']} phút, đánh {cc['run_minutes']} phút",
           f"cấp {cc['min_level']}+; quái quanh cấp trung bình người vào (±{cc['level_spread']})", ticket_txt(cc),
           f"<b>sinh tồn</b>: {cc['total']} đối thủ (quái + người, ít nhất {cc['min_monsters']} quái); gục là <b>bị loại</b>; hết giờ vào thì đóng cửa",
           f"người cuối cùng: {n(cc['reward']['winner']['gold'])} vàng + {items_txt(cc['reward']['winner']['items'])}; trụ tới hết giờ: {n(cc['reward']['survivor']['gold'])} vàng + {items_txt(cc['reward']['survivor']['items'])}; mỗi người hạ được +{n(cc['reward']['per_player_kill'])} vàng",
           pk="có, ai cũng đánh ai khi đã vào giờ hỗn chiến; không mất vàng, không tên đỏ", cs=_room_cs,
           tip="Khác Pháp Trường: ở đây gục là hết lượt, nên trốn và chọn trận quan trọng hơn hạ thật nhiều."),
    ev_row("🩸 Pháp Trường Huyết Nguyệt", f"quản trị mở ({_bm['minutes']} phút mặc định, 1–{_bm['minutes_max']}) hoặc lịch hằng ngày (báo trước {_bm['warn_min']} phút)",
           f"cấp {D['bm_map']['min_level']}+, cổng phía nam Làng", "không cần",
           f"<b>săn người, tranh điểm</b>: bản đồ 60×40 không quái; gục về Làng, {_bm['relock_s']} giây sau vào lại. "
           f"Điểm mỗi mạng {n(_bm['points']['base'])} + {n(_bm['points']['step'])} × (chuyển sinh người gục − mình), từ {n(_bm['points']['min'])} tới {n(_bm['points']['max'])}. "
           f"<b>Huyết Sát</b>: hạ {_bm['streak']['min']} người liên tiếp không gục thì cả bản đồ thấy cột sáng đỏ; hạ được Huyết Sát +{_bm['streak']['bounty_points']} điểm, cơ hội ngọc ×{n(_bm['streak']['bounty_drop_mult'])}. "
           f"<b>Bàn thờ Huyết Ngọc</b> giữa sân: mỗi {_bm['altar']['every_s'] // 60} phút sáng {_bm['altar']['window_s']} giây, đứng một mình đủ {_bm['altar']['hold_s']} giây (không đang đánh) nhận 1 ngọc; người thứ hai lên thì tạm dừng",
           f"hạ người: {pct(_bm['drop_pct'])} rơi 1 viên ({_jn}), × (1 + {n(_bm['rebirth_step'])} × chênh chuyển sinh) tới ×{n(_bm['rebirth_max'])}, hạ lại cùng người ×{n(_bm['repeat_decay'])}; hạ bot chỉ tính điểm. "
           "Trăng lặn: top 3 người thật nhiều điểm nhất (≥ " + str(_bm['min_kills']) + " mạng) nhận ngọc qua thư, mặc định " +
           "; ".join(f"hạng {i + 1}: " + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in rw.items()) for i, rw in enumerate(_bm['top_rewards'])) + " (quản trị chỉnh được)",
           pk="có, cả cùng tổ đội, chỉ lúc trăng mọc; không mất vàng, không tên đỏ (trận bắt đầu lúc trăng mọc vẫn tính vậy dù trăng lặn giữa trận)",
           cs="điểm và cơ hội ngọc cao hơn khi hạ người chuyển sinh nhiều hơn mình; hạ người yếu hơn nhiều gần như không được gì",
           tip="Săn Huyết Sát để lấy điểm thưởng; canh Bàn thờ sáng khi xung quanh vắng; quản trị có thể gọi bot vào cho đông."),
    ev_row("🌀 Kalima", "lúc nào cũng vào được", f"cấp {ka['min_level']}+; {tiers_txt(ka['tiers'])}", ticket_txt(ka) + f" (ghép từ 5 {ka_mark}, rơi {pct(ka['mark_drop']['chance'])} từ quái cấp {ka['mark_drop']['min_level']}+)",
           f"bản đồ riêng theo tổ đội {ka['run_minutes']} phút: hạ {ka['guards']} quái → {E(ka['boss']['name'])} xuất hiện",
           f"hạ {E(ka['boss']['name'])}: vàng, kinh nghiệm, {ka['reward']['success']['jewels']} ngọc, 1 món đồ ({pct(ka['reward']['success']['exc_chance'])} Excellent, {pct(ka['reward']['success']['anc_chance'])} Thần); không xong: theo số quái đã hạ",
           pk=_no_pk, cs="quái mạnh theo người chuyển sinh nhiều nhất trong tổ đội (công thức như phòng sự kiện)", tip="Kundun đánh rất đau ở chuyển sinh cao: đi tổ đội, mang đủ bình máu."),
    ev_row("👑 Công Thành Chiến", f"{WD[cs['weekday']]} {cs['hour']}h{cs['minute']:02d}, {cs['run_minutes']} phút",
           f"thành viên (cấp {cs['min_level']}+) của bang đã đăng ký và bang giữ thành", f"bang chủ / phó đăng ký ở Người Gác Tháp ({n(cs['register_gold'])} vàng)",
           f"đánh {E(cs['crown']['name'])} giữa thành: mỗi 1% máu +{cs['points']['crown_pct']} điểm cho bang, kết liễu +{cs['points']['crown_kill']} và giữ nó (+{str(cs['points']['per_second']).replace('.', ',')}/giây), hiện lại sau {cs['crown']['respawn_s']} giây",
           f"bang nhiều điểm nhất lúc hết giờ là Chủ Thành tới trận sau; mỗi thành viên {n(cs['reward']['gold'])} vàng + {items_txt(cs['reward']['items'])}",
           pk=f"chỉ người bang khác, chỉ trong {cs['crown']['respawn_s']} giây sau khi Vương Miện bị hạ (Vương Miện đang hiện thì không đồ sát mới); hạ người +{cs['points']['kill']} điểm, chủ động đánh mà thua −{cs['points']['attack_lose']}; không mất vàng, không tên đỏ", cs=f"Vương Miện cố định như chuyển sinh {_es['crown_rebirths']}: người chuyển sinh thấp bị đánh rất đau, cần cả bang"),
] + [ev_row(f"{v['icon']} {E(v['name'])}", f"{clock(v['every_hours'], v['offset_minutes'])}, {v['minutes']} phút", "mọi người",
            "không cần", f"{v['leader']['count']} {E(v['leader']['name'])} (cấp + {v['leader']['level_bonus']}, sức ×{n(v['leader']['mult'])})" +
            (f" và {v['minion']['count']} {E(v['minion']['name'])}" if v.get("minion") else "") + f" ở {v['pick']} bản đồ ngẫu nhiên trong {len(v['maps'])} vùng chính + {_st['realm_pick']} vùng tự do; hạ hết thì đợt mới tới ({v.get('waves', 1)} đợt), hạ hết đợt cuối thì xong sớm; {_bot_late}",
            f"thưởng ×{v['reward_mult']}; con đầu đàn chắc chắn rơi ngọc, thêm " + ", ".join(f"{E(IT[k]['name'])} {pct(c)}" for k, c in v["drops"].items()),
            pk="có (luật đồ sát thường: mất vàng, tên đỏ)", cs=_starter)
   for v in rd.values() if isinstance(v, dict) and v.get("leader")] + [
    ev_row("✨ Golden Invasion (quái vàng)", f"{clock(inv['every_hours'])}, {inv['minutes']} phút", "mọi người", "không cần",
           f"{sum(inv['maps'].values())} quái vàng ở {len(inv['maps'])} vùng chính (sức ×{n(inv['strength_mult'])}); hạ hết một bản đồ thì trùm vàng xuất hiện, hạ trùm vàng thì đợt quái vàng mới ({inv.get('waves', 1)} đợt); {_bot_late}; "
           f"+ {_st['invasion_count']} quái vàng ở {_st['realm_pick']} vùng tự do (không trùm vàng)",
           f"thưởng ×{inv['reward_mult']}, quái vàng {pct(inv['jewel_chance'])} rơi ngọc, trùm vàng chắc chắn",
           pk="có (luật đồ sát thường); người đang đánh quái vàng vẫn bị đồ sát", cs=_starter),
    ev_row("🐉 Trùm thế giới Cổ Long", f"lần đầu {WB.get('first_after_minutes')} phút sau khi máy chủ chạy, rồi cứ {WB.get('every_minutes')} phút sau khi con trước gục / bay đi; ở {WB.get('duration_minutes')} phút",
           "mọi người, ở Tế Đàn", "không cần",
           f"cả máy chủ đánh chung một thanh máu: {n(WB.get('hp'))} + {n(_wbr['hp_per_fighter'])} × (1 + {n(_wbr['hp_per_cs'])} × chuyển sinh) cho mỗi người mới vào đánh trong {_wbr['grow_minutes']} phút đầu (tối đa {n(_wbr['hp_cap'])}); "
           f"<b>giáp</b>: không thể gục trước {_wbr['min_minutes']} phút; {_bot_late}, tối đa {_bev['world_boss_max']} bot, sát thương bot ×{n(_bev['world_boss_dmg'])}",
           f"chia vàng, kinh nghiệm theo phần sát thương; gây ≥ {pct(_wbr['join_min_share'])} máu: + " + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in _wbr['join_items'].items()) +
           "; 3 người gây nhiều nhất thêm Vảy Cổ Long + 1 ngọc; đòn cuối thêm vàng (bot không vào top 3, không nhận đòn cuối); hết giờ chưa hạ thì không ai được",
           pk="có (luật thường); bị đồ sát giữa trận với trùm thì trận với trùm bị cắt, sát thương đã gây vẫn tính", cs="công, thủ không theo chuyển sinh; máu thêm theo số người vào đánh và chuyển sinh của họ, có giáp sống tối thiểu nên người chuyển sinh cao không hạ quá nhanh"),
    ev_row("🌫 Tiên nhân xâm chiếm Tứ Cực", ", ".join(WD[x] for x in R['poles']['invasion']['days']) + f" {R['poles']['invasion']['hour']}h{R['poles']['invasion']['minute']:02d}, {R['poles']['invasion']['minutes']} phút; báo trước {R['poles']['invasion']['warn_min']} phút",
           "mọi người (tới bản đồ cực: đang mặc cánh cấp " + str(R['poles']['min_wing_tier']) + "+)", "không cần",
           f"chỉ các cực đang có chủ: {len(R['poles']['invasion']['waves'])} đợt Tiên nhân ({' / '.join(str(w) for w in R['poles']['invasion']['waves'])} con) rồi Tiên Tôn; hạ hết trong giờ thì Linh Khí +1, cả hướng +{pct(R['poles']['invasion']['exp_pct'])} kinh nghiệm {R['poles']['invasion']['exp_hours']} giờ; không kịp thì cực bị chiếm đóng {R['poles']['invasion']['occupy_hours']} giờ",
           "thư cho chủ cực, phó tướng, mọi người góp sức; top 3 thêm ngọc (chi tiết ở mục Tứ Cực)",
           cs="lính và Tiên Tôn mạnh theo chuyển sinh người đánh, Tiên Tôn luôn ≈ 5 lần máu, 2,5 lần công của lính (bảng ở mục Tứ Cực)"),
    ev_row("🏆 Tứ Cực Tranh Bá", f"{WD[R['poles']['tranh_ba']['day']]} {R['poles']['tranh_ba']['hour']}h{R['poles']['tranh_ba']['minute']:02d}, tự chạy",
           "hình nhân các chủ cực (cần ít nhất 2 cực có chủ)", "không cần (giữ cực là dự)",
           f"đánh vòng tròn, mỗi cặp {R['poles']['tranh_ba']['rounds']} trận mỗi bên ra đòn trước (mô phỏng luật đồ sát); thắng nhiều nhất là “{E(R['poles']['tranh_ba']['title'])}” {R['poles']['tranh_ba']['days']} ngày",
           "vô địch nhận thư: " + ", ".join([f"{n(R['poles']['tranh_ba']['reward']['gold'])} vàng", f"{R['poles']['tranh_ba']['reward']['cuc_an']} {E(IT['cuc_an']['name'])}"] + [f"{v} {E(IT[k]['name'])}" for k, v in R['poles']['tranh_ba']['reward']['items'].items() if k in IT]),
           cs="hình nhân là bản nhân vật chủ cực lúc đoạt / gia cố / cập nhật"),
    ev_row("🗼 Tháp Vô Tận", "lúc nào cũng vào (Người Gác Tháp)", "mọi người", "không cần",
           f"leo từng tầng; từ tầng {R['tower']['harder_from']} mỗi tầng mạnh thêm {pct(R['tower']['harder_per_floor'])}; trùm mỗi {R['tower']['boss_every']} tầng; tầng 61–160 dùng quái 10 vùng tự do (trùm tầng là chúa tể), sau đó quay vòng",
           "vàng, kinh nghiệm, đồ theo tầng (bảng ở mục Tháp Vô Tận); kỷ lục tầng 10, 20 … 100 mở kỹ năng Tháp",
           pk=_no_pk, cs="sức quái theo tầng, không theo chuyển sinh"),
    ev_row("🌙 Động Bí Ẩn", f"ban đêm (20h–5h), {pct(R['secret']['open_chance'])} số đêm cửa mở (khe đá sau Đền Cổ); trùm {R['secret']['boss_from_h']}h–{R['secret']['boss_to_h']}h, báo trước {R['secret']['warn_min']} phút",
           "cấp 38+", "khe đá sau Đền Cổ (chỉ đêm mở)",
           f"động tối, chỉ sáng quanh mình; {pct(R['secret']['elite_chance'])} quái là Tinh Anh (sức ×{n(R['secret']['elite_mult'])}, thưởng ×{R['secret']['elite_reward']}, ngọc ×{n(R['secret']['elite_jewel_mult'])}); trùm đêm Thạch Long Ẩn",
           f"trùm: " + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in R['secret']['boss_items'].items() if k in IT) + "; Bia Động Bí Ẩn ghi người tìm ra động đầu tiên mỗi đêm và người hạ trùm",
           pk="có (luật thường); động tối, khó thấy người tới", cs="trùm đêm mạnh theo chuyển sinh người đánh (như trùm vùng); Thức Tỉnh theo mức chênh: người hạ bản thường trong dưới " + str(R["awaken"]["min_turns"]) + " lượt gặp trùm trâu hơn tương ứng (luôn chịu ít nhất ngần ấy lượt, tối đa máu ×" + n(R["awaken"]["bosses"]["secret"]["hp_cap"]) + "), công / thủ tăng theo mức chênh (đòn lớn nhất ≤ " + pct(R["awaken"]["burst"]) + " máu người đánh), thưởng tới ×" + n(R["awaken"]["bosses"]["secret"]["reward"]) + ", thêm " + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in R["awaken"]["bosses"]["secret"]["items"].items() if k in IT) + "; đánh chung tổ đội: mỗi người vào sau cộng " + pct(R["awaken"]["bosses"]["secret"].get("per_player", R["awaken"]["per_player"])) + " máu gốc"),
    ev_row("🎣 Biển Long Vương, Đàn Cá Vàng", f"Long Vương nổi mỗi {_lake['every'] // 60} phút ở một ô nước ngẫu nhiên ({_lake['stay'] // 60} phút); Đàn Cá Vàng mỗi {_school['every'] // 60} phút ({_school['stay'] // 60} phút)",
           f"cấp {D['lake']['min_level']}+", "cổng từ Rừng / Đồi Sáo Diều",
           f"thả câu trúng đúng ô Long Vương: cơ hội 1/{int(1 / _lake['chance'])} mỗi lần, nhân theo Long Khí (mỗi cá +1, tối đa {_lake['long_khi_max']}), Mồi Rồng ×{_lake['bait_mult']}; Đàn Cá Vàng: {pct(_school['gold_chance'])} ra Cá Chép Vàng, +{_school['long_khi']} Long Khí",
           "thần thú Long Vương (đã có thì Cá Chép Vàng); cá, Long Khí",
           pk=f"chỉ từ lúc báo {R['slay']['event_pk']['warn_min']} phút trước khi Ngài nổi tới khi Ngài nổi; ngoài khung đó là vùng an toàn"),
    ev_row("🪁 Đồi Sáo Diều (Chim Lạc, Đàn Hạc, sao băng)", f"Chim Lạc mỗi {_bird['every'] // 60} phút ({_bird['stay'] // 60} phút); Đàn Hạc mỗi {_flock['every'] // 60} phút ({_flock['stay'] // 60} phút); sao băng ban đêm mỗi {_met['every'] // 60} phút ({_met['count']} viên)",
           "cấp 30+", "cổng mép phải Biển Long Vương",
           f"thả diều trúng ô Chim Lạc: cơ hội 1/{int(1 / _bird['chance'])}, nhân theo Phong Khí (tối đa {_bird['phong_khi_max']}), Sáo Đồng ×{_bird['bait_mult']}; Đàn Hạc: +{_flock['phong_khi']} Phong Khí, quà gió quý hơn; nhặt Mảnh Sao rơi trên đồi",
           "thần thú Chim Lạc; Lông Hạc, Mảnh Mây, ngọc, Mảnh Sao (ghép Sáo Đồng)",
           pk=f"chỉ từ lúc báo {R['slay']['event_pk']['warn_min']} phút trước khi Chim Lạc tới tới khi chim xuất hiện"),
])
# đổi vật phẩm lễ hội ở Người Tổ Chức Hội (RULES.events, DECISIONS "Lễ hội: nâng phần thưởng")
EVR = R["events"]
_gw = sum(w for _, w in EVR["gear_weights"])
fest_shop = "".join(f"<tr><td>{a}</td><td class=n>{c}</td></tr>" for a, c in [
    (f"Vàng: ({EVR['gold_base']} + {EVR['gold_per_level']} × cấp) × (1 + {n(EVR.get('gold_per_rebirth', 0))} × số lần chuyển sinh)", EVR["shop"]["gold"]),
    (f"{EVR['potions']} {E(IT['potion_l']['name'])}", EVR["shop"]["potions"]),
    ("Túi Quà Lễ Hội: một món hợp cấp, dòng cộng thêm " + ", ".join(f"+{4 * k} ({k} dòng) {pct(w / _gw)}" for k, w in EVR["gear_weights"]) +
     (f"; {pct(EVR['exc_chance'])} thêm một dòng Excellent" if EVR.get("exc_chance") else ""), EVR["shop"]["gear"]),
] + [(E(IT[j["id"]]["name"]), j["cost"]) for j in EVR.get("jewels", [])])
fest = "".join(f"<tr><td>{e['icon']} <b>{E(e['name'])}</b></td><td>{e['from']} → {e['to']}</td><td>{E(e['desc'])}</td><td>{E(IT[e['token']]['name']) if e.get('token') in IT else '—'}</td></tr>"
               for e in D["festivals"])


# ---------- Quái thích ứng (lib/hac_long/adaptive.ex, RULES.adaptive; thay thang vùng co giãn đã bỏ) ----------
AD = R["adaptive"]
def _adk(t):
    if not AD["target"] or t >= AD["target"]:
        return 1.0, 1.0
    f = min(AD["target"] / t, AD["hp_cap"])
    return f, min(f ** 0.5, AD["atk_cap"])
_ad_rows = "".join(f"<tr><td class=n>{t}</td><td class=n>×{_adk(t)[0]:.2f}</td><td class=n>×{_adk(t)[1]:.2f}</td><td class=n>×{_adk(t)[0]:.2f}</td></tr>".replace(".", ",") for t in (1, 2, 3, 4, 6))
LADDER_HTML = f"""<h3>Quái thích ứng theo sức người đánh</h3>
  <p>Lúc vào trận với quái thường trên bản đồ thường, server ước tính số lượt t bạn cần để hạ nó (công, đồ, cánh, kỹ năng mạnh nhất, thông thạo, chí mạng). t ≥ {n(AD['target'])}: quái giữ nguyên. t nhỏ hơn: máu × {n(AD['target'])} / t (tối đa ×{n(AD['hp_cap'])}), công × √(hệ số máu) (tối đa ×{n(AD['atk_cap'])}), <b>kinh nghiệm và vàng × hệ số máu</b>; thẻ quái ghi ⚡ ×hệ số. Chỉ người đã chuyển sinh. Trùm, chúa tể (có Thức Tỉnh riêng, mục Bản đồ, quái), quái vàng, đột kích, trùm đêm, tháp, sự kiện, Động Bí Ẩn không áp. Quái lính đột kích ở vùng chính mạnh theo chuyển sinh người đánh như quái thường. Quản trị chỉnh mục tiêu và các trần (mặc định ở đây).</p>
  <div class="scroll"><table><thead><tr><th>Bạn cần (lượt)</th><th>Máu quái</th><th>Công quái</th><th>Kinh nghiệm, vàng</th></tr></thead><tbody>{_ad_rows}</tbody></table></div>
  <p class="note">Mô phỏng 30 trận mỗi lớp, quái cấp 50, CS 10 (scripts/balance/cs_fight.exs): người chơi điển hình (tháp 58, cánh 1) cần 6–8 lượt, không đổi; người đầu tư mạnh (tháp 100, cánh 2, đồ +9) từ 3–4 lượt thành 6–7 lượt, mất khoảng một nửa máu mỗi con.</p>"""

# ---------- Bản đồ và quái ----------
def mrow(m):
    lv = "theo cấp bạn" if m.get("free") else "—" if not m["min"] else (f"{m['min']}" if m["min"] == m["max"] else f"{m['min']}–{m['max']}")
    mons = ", ".join(E(MON[k]["name"]) for k in m["monsters"] if k in MON and not MON[k]["boss"])
    bk = [k for k in m["monsters"] if k in MON and MON[k]["boss"]] + ([m["boss"]] if m.get("boss") in MON and m["boss"] not in m["monsters"] else [])
    boss = ", ".join(f"<b>{E(MON[k]['name'])}</b>" for k in bk)
    if m.get("free") and boss:
        boss = boss.replace("<b>", "<b>chúa tể ", 1)
    # như client (travelCost): Làng miễn phí; nơi khác base + per_level × cấp quái thấp nhất (không quái: 0)
    cost = "miễn phí" if m["id"] in R["travel"]["free"] else n(R["travel"]["base"] + R["travel"]["per_level"] * (m["min"] or 0))
    need = "không cần cấp" if m.get("free") else f"CS {m['cs']}, cấp {m['need']}+" if m.get("cs") else (f"cấp {m['min']}+" if m["min"] else "—")
    # nguyên tố quái (DECISIONS "Nguyên tố cạnh tên bản đồ"): như biểu tượng cạnh tên bản đồ trong game
    els = []
    for k in m["monsters"]:
        e = MON.get(k, {}).get("element")
        if e and not MON[k]["boss"] and e not in els:
            els.append(e)
    elc = "".join(f'<span title="{E(R["elements"]["names"][e])}">{R["elements"]["icons"][e]}</span>' for e in els) or "—"
    return f"<tr><td><b>{E(m['name'])}</b></td><td>{elc}</td><td class=n>{lv}</td><td>{need}</td><td>{mons or ''}{(' · ' if mons else '') + ('' if m.get('free') else 'trùm ') + boss if boss else ''}{'—' if not mons and not boss else ''}</td><td class=n>{cost}</td></tr>"
# nhóm như Chọn bản đồ (DECISIONS "Bỏ nhãn chính / phụ / tự do"): dải 5 cấp theo cấp quái thấp nhất, vùng tự do cuối
grp_maps = defaultdict(list)
for m in LIB["maps"]:
    if m["id"] == "tower":
        continue
    key = "Vùng tự do · quái theo cấp bạn" if m.get("free") else (f"Cấp {(m['min'] - 1) // 5 * 5 + 1}–{(m['min'] - 1) // 5 * 5 + 5}" if m["min"] else "Không có quái")
    grp_maps[key].append(m)
order = sorted(grp_maps, key=lambda k: (k.startswith("Vùng tự do"), min((x["min"] or 0) for x in grp_maps[k])))
map_rows = "".join(f"<tr class=grp><td colspan=6>{E(k)} ({len(grp_maps[k])})</td></tr>" + "".join(mrow(m) for m in sorted(grp_maps[k], key=lambda x: (x["min"] or 0, x["name"]))) for k in order)
bosses = sorted([m for m in LIB["monsters"] if m["boss"]], key=lambda m: m["level"])
boss_rows = "".join(f"<tr><td><b>{E(m['name'])}</b></td><td class=n>{m['level']}</td><td>{', '.join(E(w) for w in m['where'])}</td><td class=n>{n(m['hp'])}</td><td class=n>{n(m['atk'])} / {n(m['def'])}</td>"
                    f"<td>{E(m['special']['name']) + ' mỗi ' + str(m['special']['every']) + ' lượt' if m.get('special') else '—'}</td></tr>" for m in bosses)
br = R["boss_rewards"]; fkw = sum(w for _, w in br["first_kill_weights"])
AZ, AL = R["awaken"]["bosses"]["zone"], R["awaken"]["bosses"]["lord"]
boss_awaken = (f"<b>Trùm vùng Thức Tỉnh</b> (đánh lại trùm đã từng hạ, người đã chuyển sinh hoặc cao hơn trùm từ {AZ['level_gap']} cấp; lần đầu mở vùng / thắng game giữ nguyên): "
               f"người hạ trùm dưới {AZ['min_turns']} lượt gặp bản trâu hơn tương ứng (máu tới ×{n(AZ['hp_cap'])}), công tăng để chịu khoảng {R['awaken']['die_turns']} đòn nhưng đòn lớn nhất không quá {pct(R['awaken']['burst'])} máu, thủ tới ×{n(AZ['def'])}, thưởng tới ×{n(AZ['reward'])}; tên thêm \"Thức Tỉnh\". "
               f"<b>Chúa tể Thức Tỉnh</b>: người hạ chúa tể dưới {AL['min_turns']} lượt gặp bản máu tới ×{n(AL['hp_cap'])}, thủ tới ×{n(AL['def'])}, thưởng tới ×{n(AL['reward'])}. Quản trị chỉnh mục tiêu lượt (0 = tắt). ")
boss_note = (boss_awaken + "Hạ trùm vùng lần đầu: 1 món đồ hiếm đúng lớp (" + ", ".join(f"{a} dòng cộng thêm {pct(w / fkw)}" for a, w in br["first_kill_weights"]) +
            "); mỗi ngày lần đầu hạ trùm vùng: " + "; ".join(
                 f"vùng {d['from_zone'] + 1}" + (f"–{br['daily'][i + 1]['from_zone']}" if i + 1 < len(br['daily']) else " trở đi") + f" được {d['n']} {E(IT[d['item']]['name'])}"
                 for i, d in enumerate(br["daily"])) + ".")

# ---------- Tháp Vô Tận ----------
TW = R["tower"]
def tw_mult(f):
    return 1 + max(0, f - TW["harder_from"]) * TW["harder_per_floor"]
tower_rows = "".join(
    f"<tr><td class=n>{r['floor']}</td><td class=n>{r['floor']}</td><td class=n>×{n(round(tw_mult(r['floor']), 2))}</td>"
    f"<td class=n>{(str(TW['boss_monsters']) + ' + trùm') if r['floor'] % TW['boss_every'] == 0 else min(TW['max_monsters'], TW['monsters'] + TW['monsters_per_10'] * (r['floor'] // 10))}</td>"
    f"<td class=n>{n(r['gold'])}</td><td class=n>{n(r['xp'])}</td><td>{items_txt(r['items']) or '—'}{' + 1 ngọc (lần đầu)' if r['floor'] % D['jewels']['tower_every'] == 0 else ''}</td></tr>"
    for r in D["tower_rows"])

# ---------- PK, đồ sát ----------
SL, DU, BF = R["slay"], R["duel"], R["battlefield"]
BFR = BF["reward"]
REACHW = "theo cánh: không cánh đứng sát bên, cánh cấp 1 / 2 / 3 = " + " / ".join(str(x) for x in SL['reach_by_wing'][1:]) + " ô"
pk_items = [
    ("Đồ sát", f"tấn công người khác trên bản đồ chung, trong tầm {REACHW} (bấm là đánh ngay, không cần chạy sát bên; xa hơn thì chạy lại gần cho vào tầm; Biển Long Vương / Đồi Sáo Diều chỉ từ lúc báo {SL['event_pk']['warn_min']} phút trước khi Long Vương nổi / Chim Lạc tới cho tới lúc xuất hiện) (không ở {', '.join(E(MAPN.get(x, x)) for x in SL['safe_maps'])}), cả hai từ cấp {SL['min_level']}. Người kia đang đánh quái vẫn bị đánh ngay (trận đánh quái bị cắt ngang, quái giữ máu); chỉ không đánh được người đang trong trận đồ sát khác, và mình phải không đang trong trận. Luân phiên lượt, mỗi lượt {SL['turn_s']} giây, quá giờ server ra đòn thay bằng kỹ năng mạnh nhất còn dùng được. Thua (hết máu hoặc bỏ chạy) là gục như thường: mất {pct(R['character']['death_gold_loss'])} vàng đang mang, số vàng đó về tay người thắng."),
    ("Tên đỏ", f"thắng một người không tên đỏ thì bị tên đỏ {SL['red_s'] // 60} phút (cộng dồn). Người tên đỏ gục trong đồ sát mất vàng ×{SL['red_gold_mult']}. Hạ người tên đỏ thì không bị đỏ. Tự đánh tắt khi có người tên đỏ trên bản đồ."),
    ("Bảo vệ, giới hạn", f"vừa gục được bảo vệ {SL['protect_s']} giây (tự đi đồ sát thì mất bảo vệ); không giới hạn số lần đồ sát."),
    ("Võ Đường", "đánh thử với hình nhân 4 lớp, bao cát, bản sao chính mình hoặc <b>bản sao người khác</b> (tìm theo tên; họ không cần online); luật đồ sát, không mất gì, không được gì. Gặp Võ Sư ở Làng."),
    ("Đấu trực tiếp", f"mời người đang online, người kia nhận trong {DU['invite_s']} giây; giao hữu: không mất vàng, không tên đỏ, không tính điểm, không giới hạn số trận."),
    ("Chiến Trường", f"bang chủ / phó bang tuyên chiến bang khác, {' / '.join(f'{x}v{x}' for x in BF['sizes'])}, hẹn giờ (trước ít nhất {BF['lead_min_s'] // 60} phút) hoặc đánh ngay (mỗi bang ≥ {BF['now']['min_online']} người online, thưởng ×{n(BF['now']['reward_mult'])}). Trận {BF['minutes']} phút hoặc tới {BF['target']} điểm trên bản đồ riêng: chiếm trụ (+{BF['hold_points']} mỗi {BF['hold_every_s']} giây mỗi trụ), hạ người bang địch +{BF['kill_points']}, phá {E(BF['stone']['name'])} trại địch +{BF['stone']['points']}; gục chờ {BF['respawn_s']} giây ở trại. Thưởng qua thư: quỹ thắng / hòa / thua +{n(BFR['win_fund'])} / {n(BFR['draw_fund'])} / {n(BFR['lose_fund'])}, vàng theo chuyển sinh, MVP thêm ngọc. Hai bang chờ {BF['rematch_hours']} giờ mới đánh lại."),
]
# ---------- Thú cưng ----------
PR = R["pets"]
# thú hiếm (Long Vương): không bán, câu được ở Biển Long Vương (RULES.fishing.dragon)
DRG = R["fishing"]["dragon"]
def pet_price(pt):
    if not pt.get("rare"):
        return n(pt["price"])
    # Đồi Sáo Diều / Hắc Long (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long")
    if pt["id"] == R["sky"]["bird"]["pet"]:
        B = R["sky"]["bird"]
        return (f"🪁 thả diều ở Đồi Sáo Diều khi Chim Lạc lượn (mỗi giờ, {B['stay'] // 60} phút): trúng ô 1/{n(round(1 / B['chance']))}, "
                f"đầy Phong Khí + Sáo Đồng 1/{n(round(1 / (B['chance'] * (1 + B['phong_khi_max'] / B['phong_khi_div']) * B['bait_mult'])))}")
    if pt["id"] in (R["sky"]["egg"]["pet"], R["sky"]["egg"]["rare_pet"]):
        return f"🐉 ghép ở Lão Hỗn Nguyên từ Long Vương + Chim Lạc cấp tối đa (100%){' — ' + pct(R['sky']['egg']['rare_chance']) + ' ra Chân Thân' if pt['id'] == R['sky']['egg']['rare_pet'] else ''}"
    _k = 1 + DRG['long_khi_max'] / DRG['long_khi_div']
    return (f"🎣 câu ở {E(D['lake']['name'])} (cấp {D['lake']['min_level']}+) khi Ngài nổi (mỗi giờ một lần, {DRG['stay'] // 60} phút): "
            f"thả trúng ô Ngài 1/{n(round(1 / DRG['chance']))} mỗi lần, đầy Long Khí + Mồi Rồng 1/{n(round(1 / (DRG['chance'] * _k * DRG['bait_mult'])))}")
PET_GROUP = {"war": "⚔️ Chiến", "guard": "🛡️ Hộ vệ", "luck": "🍀 Tài lộc", "all": "🐉 Thần thú"}
pet_rows = "".join(
    f"<tr><td><b>{E(pt['name'])}</b></td><td>{PET_GROUP.get(pt['group'], pt['group'])}</td><td class=n>{pet_price(pt)}</td><td>{E(pt['desc'])}</td></tr>"
    for pt in sorted(D["pets"], key=lambda x: (x.get("rare", False), x["group"], x["price"])))
pet_rule = (f"Thú lên cấp theo trận thắng khi dắt theo (trùm tính {PR['boss_wins']} trận), cấp N cần {PR['xp_coef']} × N × (N − 1) trận, tối đa cấp {PR['max_level']} "
            f"({n(PR['xp_coef'] * PR['max_level'] * (PR['max_level'] - 1))} trận); phần trăm cộng × (1 + {pct(PR['bonus_per_level'])} × (cấp − 1)); máu / MP cộng số × cấp thú. "
            f"Cho ăn ở Người Nuôi Thú: {n(PR['feed_gold'])} × cấp² vàng được {PR['feed_xp']} trận. "
            + "".join(f"<b>{E(pt['name'])}</b> (thần thú độc nhất): cấp tối đa {pt['max_level']} ({n(PR['xp_coef'] * pt['max_level'] * (pt['max_level'] - 1))} trận), "
                      f"mỗi cấp +{pct(pt.get('per_level', PR['bonus_per_level']))} (cấp {pt['max_level']} ×{n(round(1 + (pt['max_level'] - 1) * pt.get('per_level', PR['bonus_per_level']), 2))}); "
                      + "; ".join(t for t in [
                          pt['traits'].get('ward') and f"Long Uy kháng {pct(pt['traits']['ward'])} hiệu ứng xấu",
                          pt['traits'].get('jewel') and f"ngọc rơi +{pct(pt['traits']['jewel'])}",
                          pt['traits'].get('boss') and f"thưởng trùm thế giới +{pct(pt['traits']['boss'])}",
                          pt['traits'].get('slayer') and f"Long Huyết: đánh Hắc Long / hệ Bóng Tối +{pct(pt['traits']['slayer'])}"] if t) + ". "
                      for pt in D["pets"] if pt.get("max_level")))
# Biển Long Vương: bảng cá riêng, Mồi Rồng (công thức của Bà Lang)
_lake = R["fishing"]["pools"]["lake"]; _tot = sum(w for w, _ in _lake)
_bait = next(r for r in D["recipes"] if r["out"] == DRG["bait"])
pet_rule += (f" <b>{E(D['lake']['name'])}</b> (cấp {D['lake']['min_level']}+, không có quái): cá "
             + ", ".join(f"{E(IT[i]['name'])} {pct(w / _tot)}" for w, i in _lake)
             + f"; mỗi {DRG['every'] // 3600} giờ Long Vương nổi một lần vào lúc ngẫu nhiên, ở một ô nước ngẫu nhiên (bọt vàng, trong tầm {DRG['reach']} ô từ bờ), "
             + f"ở lại {DRG['stay'] // 60} phút; chỉ lần thả câu trúng đúng ô đó mới có cơ hội 1/{n(round(1 / DRG['chance']))} Ngài cắn câu (giật trễ thì mất), "
             + f"× (1 + Long Khí / {DRG['long_khi_div']}) (Long Khí +1 mỗi con cá câu ở hồ, tối đa {DRG['long_khi_max']}, về 0 khi câu được Ngài); có {E(IT[DRG['bait']]['name'])} "
             + f"(Bà Lang pha {_bait.get('n', 1)} mồi từ " + " + ".join(f"{k} {E(IT[i]['name'])}" for i, k in _bait["needs"].items())
             + f", nghề Nấu ăn cấp {_bait['level']}) thì tốn 1 mồi mỗi lần thả trúng ô Ngài, cơ hội ×{DRG['bait_mult']}. Có người câu được hoặc hết giờ thì Ngài lặn. "
             + f"Đàn Cá Vàng: khoảng {R['fishing']['school']['every'] // 60} phút một lần một ô lấp lánh {R['fishing']['school']['stay'] // 60} phút, thả trúng ô đó "
             + f"{pct(R['fishing']['school']['gold_chance'])} ra {E(IT[R['fishing']['school']['gold_fish']]['name'])}, mỗi con +{R['fishing']['school']['long_khi']} Long Khí. "
             + f"Việc của Ông Lão mỗi ngày: câu {R['fishing']['elder']['count']} con cá ở hồ → vàng, kinh nghiệm, +{R['fishing']['elder']['long_khi']} Long Khí. Mỗi nhân vật một con; "
             + "người câu được có tên trên Bia Long Vương và danh hiệu Long Vương Chủ.")
pet_tame = (f"Thuần phục: hạ đủ {PR['tame_kills']} con một loài quái thường (không thuần được trùm, chúa tể) rồi trả "
            f"({n(PR['tame_price'])} + {PR['tame_price_per_level']} × cấp quái) × (1 + {n(PR['tame_realm_price'])} × k) vàng (k: quái vùng tự do thứ k, 0 nếu không phải). "
            f"Thú thuần (nhóm Chiến): công +{pct(PR['tame_bonus'])} + {pct(PR['tame_realm_bonus'])} × k, chí mạng +{pct(PR['tame_crit'])}.")
# DECISIONS "Người chơi trên bản đồ, Đồ sát nhanh": bấm người trên bản đồ, ⚡ Đồ sát nhanh
QK = R["quick"]
pk_items += [
    ("Người chơi trên bản đồ", "người khác vẽ trên bản đồ (hình mặc đồ, tên, tag bang; 🛡 đang được bảo vệ, ⚔ + máu khi đang đồ sát). "
     f"Bấm một người → menu Hồ sơ · Giao dịch · Mời tổ đội · 🗡 Đồ sát (nút mờ kèm lý do nếu không đánh được; trong tầm {REACHW} là đánh ngay); nhiều người cùng ô / có quái → bảng chọn. "
     "Không bấm là đánh ngay (tránh đồ sát nhầm). Cài đặt: Tất cả / Tổ đội & bang / Tắt (chỉ màn hình của mình; người đang đồ sát với mình và đồng đội luôn hiện); "
     "tab Quanh đây đủ danh sách, 📍 chỉ người đó trên bản đồ, 🗡 (🗡⚡ khi bật ⚡) ngay cạnh để đồ sát như trên bản đồ. Đồ sát không có màn VS / K.O.; người xong trận hết ngay dấu ⚔."),
    ("⚡ Đồ sát nhanh", f"đang bật ⚡ thì nút thành 🗡⚡ Đồ sát nhanh: trong tầm ({REACHW}) thì mở trận ngay (xa hơn chạy lại gần cho vào tầm), ở lại bản đồ; lượt của mình server đánh ngay theo combo ⚡ "
     f"(không chờ {SL['turn_s']} giây); ✋ cầm lại lượt. Luật đồ sát không đổi. Không bật ⚡: bảng trận như thường, mỗi lượt {SL['turn_s']} giây, hết giờ server đánh thay một đòn, "
     f"hết giờ {SL['max_timeouts']} lần liên tiếp thì thua."),
]
pk_li = "".join(f"<li><b>{k}</b>: {v}</li>" for k, v in pk_items)
_qcell = lambda on: "ở lại bản đồ, server đánh lượt của mình ngay theo combo" if on else f"bảng trận, tự bấm, {SL['turn_s']} giây / lượt"
pk_quick_rows = "".join(f"<tr><td>{'Bật ⚡' if a else 'Tắt ⚡'}</td><td>{'Bật ⚡' if b else 'Tắt ⚡'}</td><td>{_qcell(a)}</td><td>{_qcell(b)}</td></tr>"
                        for a in (True, False) for b in (True, False))
PK_QUICK = (f"""<h3>Ai đánh thế nào (mỗi bên theo ⚡ của chính mình)</h3>
  <div class="scroll"><table><thead><tr><th>Người tấn công</th><th>Người bị đánh</th><th>Màn người tấn công</th><th>Màn người bị đánh</th></tr></thead><tbody>{pk_quick_rows}</tbody></table></div>
  <p class="note">Bấm từ menu trên bản đồ: chạy tới cạnh rồi mở trận. Bấm từ Hồ sơ (Quanh đây → tên → Hồ sơ): mở trận ngay. Người tấn công luôn đi trước, đòn mở màn ×{n(SL['first_strike_mult'])}. """
            f"Người cùng bản đồ thấy ⚔ và máu trên đầu hai người đang đồ sát.</p>")

# ---------- Tự đánh, ⚡ Đánh nhanh (DECISIONS "Đánh nhanh theo combo") ----------
AU = R["auto"]
AUSK = {"all": "dùng bộ kỹ năng (buff trước)", "basic": "chỉ đòn thường", "boss": "kỹ năng chỉ với trùm / tinh anh / quái vàng / Bóng Đêm"}
AUKEEP = {"exc": "Excellent", "anc": "Đồ Thần", "luck": "May mắn / Kỹ năng", "opt": f"từ {AU['keep_opt_min']} dòng cộng thêm", "better": "tốt hơn đồ đang mặc", "cls": "mặc được (đúng lớp)"}
AMB = R["admin_max_build"]
TOOLS_HTML = f"""<h3>Thanh dưới bản đồ (một hàng)</h3>
  <p><b>Ba chế độ đánh</b> (nút cạnh 🤖, bấm để chọn; nút hiện biểu tượng chế độ đang dùng): <b>⚡ Đánh nhanh</b> (tự đánh theo combo, ở bản đồ) · <b>🎮 Đánh tay trên bản đồ</b> (vào trận ngay ở bản đồ, tự dùng kỹ năng 1; cột nút tròn sát mép phải: ⚔ tấn công, 5 kỹ năng đang mang, ❤ máu, 💧 mana, 🚶 chạy; bấm như màn trận, hiệu ứng vẽ trên bản đồ; áp cho quái, đồ sát, Võ Đường, Tứ Cực; xong trận tự rời) · <b>📋 Mở bảng kỹ năng</b> (màn trận như cũ).</p>
  <p><b>🤖</b> Tự đánh và <b>⚡</b> Đánh nhanh là hai công tắc (sáng khi bật, tối khi tắt), dòng trạng thái, <b>🗑</b> Tự hủy đồ rơi (sáng khi bật, bấm mở cài đặt), <b>📜</b> nhật ký trận đánh nhanh vừa xong (cửa sổ nổi, cuộn được), <b>⚙</b> cài đặt của cả hai. Đang đánh nhanh: "⚡ Đang đánh … ❤ %" và ✋ Đánh tay.</p>
  <h3>⚙ Cài đặt (mỗi phần một nút 💾 Lưu; lưu không tự bật)</h3>
  <div class="grid2"><div class="card"><h3>🤖 Tự đánh</h3><ul>
    <li>Đánh: tất cả quái / quái không cao hơn mình (≤ cấp + 1) / một loại trên bản đồ.</li>
    <li>Phạm vi săn: {', '.join('cả bản đồ' if r == 0 else f'{r} ô quanh chỗ bật' for r in AU['range_options'])}.</li>
    <li>Kỹ năng: {'; '.join(AUSK.get(k, k) for k in AU['skills'])}.</li>
    <li>Đồ rơi: giữ hết, hoặc chỉ giữ: {', '.join(AUKEEP.get(k, k) for k in AU['keep'])} (ngọc, nguyên liệu, cánh, nhẫn, dây chuyền luôn giữ).</li>
    <li>Tự tắt khi hết bình máu, có người tên đỏ, bị đồ sát, gục ngã, rời bản đồ, đóng hết tab.</li></ul></div>
  <div class="card"><h3>⚡ Đánh nhanh</h3><ul>
    <li>Bật rồi tự bấm quái: đi tới, server đánh hết trận theo <b>combo</b>, ở lại bản đồ, xong trận đứng chờ (không tự tìm quái). Nhịp {QK['tick_ms']} ms / lượt.</li>
    <li>Combo tối đa {QK['max_steps']} bước (đòn thường, kỹ năng đang mang), danh sách ưu tiên: mỗi lượt duyệt từ bước 1, dùng bước đầu tiên dùng được (hết hồi chiêu, đủ MP), nên hết vòng tự quay lại kỹ năng đầu; chỉ đánh thường khi mọi bước đang hồi chiêu / thiếu MP; kỹ năng sẵn sàng mà chỉ thiếu MP thì uống mana. Bước buff có "chỉ khi chưa có hiệu ứng"; combo chưa lưu thì theo thứ tự bộ kỹ năng ô 1 → 5. Đòn thường nên để cuối. Đồ sát / đấu trực tiếp: kỹ năng của đối thủ bay về mình; đấu trực tiếp bật ⚡ đánh trên bản đồ như đồ sát nhanh.</li>
    <li>Sửa combo ở ⚙ hoặc Menu → Kỹ năng.</li></ul></div></div>
  <p><b>Chung cho cả hai</b>: uống bình máu khi dưới {AU['hp_pct']['default']}% (chỉnh {AU['hp_pct']['min']}–{AU['hp_pct']['max']}%), bình mana khi dưới {AU['mp_pct']['default']}% ({AU['mp_pct']['min']}–{AU['mp_pct']['max']}%).</p>
  <h3>Hiển thị khi đánh nhanh (ở lại bản đồ)</h3>
  <ul><li>Con đang đánh: nhãn ⚔, thanh máu theo lượt, số sát thương / máu hồi bay lên trên đầu quái và mình; hiệu ứng kỹ năng theo hệ, đòn thường, trượt, buff, quái đánh trúng (kỹ năng quái: hạt màu hệ), quái gục, cột sáng đồ rơi như màn trận (theo công tắc Hiệu ứng động).</li>
    <li>Xong trận: thông báo "⚡ Hạ …: +EXP, +vàng, N món rơi, 🗑 hủy N món"; 📜 xem lại nhật ký.</li>
    <li>Dùng được ở bản đồ thường, Động Bí Ẩn, Tháp và sự kiện có tầng riêng (con đang đánh vẫn vẽ dù tạm vắng khỏi danh sách tầng). Võ Đường (bản sao) cũng tự đánh lượt theo combo ở màn trận; đồ sát xem ⚡ Đồ sát nhanh ở mục PK.</li></ul>
  <h3>Bật cả 🤖 và ⚡</h3>
  <p>Tự đánh tự tìm quái nhưng đánh theo combo ⚡ và ở lại bản đồ (không mở bảng đánh quái); thanh: "🤖 đã hạ N · ⚡ Đang đánh … ❤ %".</p>
  <h3>Tự hủy đồ rơi</h3>
  <p>Menu → Cài đặt: món trang bị rơi không thuộc loại đã chọn bị hủy ngay, không vào túi; áp cho mọi trận (đánh tay, Tự đánh, Đánh nhanh).</p>
  <h3>Tiện ích khác</h3>
  <ul><li>Tháo / mặc / ép đồ giữ tỉ lệ máu; ngoài trận máu / mana không vượt mức tối đa.</li>
    <li>Bản đồ thu nhỏ: giữ và kéo để dời chỗ (nhớ vị trí), bấm nhẹ mở bản đồ thế giới. Chấm: trắng nhấp nháy là mình, hồng người chơi khác, vàng chanh đồng đội, xanh dương bang mình, cam viền trắng bang địch; quái đỏ, NPC xanh lá, cổng tím.</li>
    <li>👫 Quanh đây có tab <b>🟢 Đang online</b>: mọi người đang online (kèm bản đồ họ đứng), chạm tên mở hồ sơ như Quanh đây.</li>
    <li>Nhật ký đồ sát: dòng của đối thủ chi tiết như dòng của mình (tên, chiêu, ⚔ sát thương, máu còn lại); trúng độc / bỏng / chảy máu ghi rõ máu mỗi lượt, số lượt.</li></ul>
  <h3>Quản trị: ⚡ Dựng nhân vật tối đa</h3>
  <p>Tab Quản trị → tra cứu người chơi → chọn cấp, số lần chuyển sinh (0–999; điểm tiềm năng tự tính theo cấp / chuyển sinh rồi tự cộng hết, đủ chỉ số yêu cầu của đồ trước), Excellent / Đồ Thần, tay trái vũ khí / khiên, mặc luôn (túi đầy thì món bị thay ra gửi Hộp thư giữ +N), vàng {n(AMB['gold'])}, vật phẩm (cả đồ thả diều), thần thú {E(', '.join(next((x['name'] for x in D['pets'] if x.get('id') == i), i) for i in AMB['pets']))} cấp tối đa (dắt con cuối), đầy Long Khí / Phong Khí; chọn nhẫn / dây chuyền (có món kháng hệ). Đồ tốt nhất của lớp +{AMB['up']}, {AMB['opt']} dòng, May mắn; kỷ lục tháp {AMB['tower_floor']}, thông thạo kỹ năng {AMB['mastery']}.</p>
"""

# ---------- Sự kiện, Võ Đường, Chiến Trường trực quan (DECISIONS "Sự kiện, đấu trường, chiến bang trực quan"; Đấu trường đã bỏ) ----------
CSR = R["castle_siege"]
EVVIZ_HTML = f"""<h3>Thanh sự kiện (mép trên bản đồ)</h3>
  <p>Một dòng mỗi việc, có thanh tiến độ và đồng hồ đếm ngược; bản đồ nhỏ tự dời xuống dưới thanh.</p>
  <div class="scroll"><table><thead><tr><th>Nơi</th><th>Thanh hiện</th></tr></thead><tbody>
    <tr><td>Quảng Trường Quỷ</td><td>🌊 Đợt n/{len(R['devil_square']['waves'])} · điểm · còn quái / cầu thang mở · giờ còn</td></tr>
    <tr><td>Lâu Đài Máu</td><td>🛡 Quân canh k/{R['blood_castle']['guards']} → 🚪 Phá Cổng Thành (máu cổng) → 🩸 Hạ Hiệp Sĩ Máu</td></tr>
    <tr><td>Kalima</td><td>👹 Quái Kalima k/n → 👹 Hạ Kundun</td></tr>
    <tr><td>Phòng đánh chung</td><td>thêm 👥 số người cùng phòng (người cùng phòng vẽ trên bản đồ)</td></tr>
    <tr><td>Hỗn Chiến Thành</td><td>⏳ Hỗn chiến sau … · số người → ⚔ Còn N người · M quái</td></tr>
    <tr><td>Công Thành Chiến</td><td>👑 [bang] giữ / chưa có chủ · 🛡 không đồ sát (Vương Miện đang hiện) hoặc ⚔ đồ sát · VM hiện sau …s · giờ còn; dòng dưới: bảng điểm 3 bang đầu</td></tr>
    <tr><td>Tế Đàn (Cổ Long)</td><td>🐉 máu % · số người đánh · giờ còn + top 3 sát thương (★ là mình, hạng 4–5 thêm "★ #4"); chưa xuất hiện: "xuất hiện sau …"</td></tr>
    <tr><td>Chiến Trường (mọi bản đồ, trừ Tháp)</td><td>⚔ [MÌNH] a – b [ĐỊCH] · {BF['target']} điểm · giờ còn (thanh xanh / đỏ), dòng dưới: chủ các trụ hoặc diễn biến mới; chờ hồi sinh có thanh đếm ngược</td></tr>
  </tbody></table></div>
  <p>Băng rôn giữa màn khi sang đợt / bước mới (Cổng Thành vỡ, Hiệp Sĩ Máu, Kundun xuất hiện, hoàn thành) và khi Hỗn Chiến Thành bắt đầu.</p>
  <h3>Trên bản đồ</h3>
  <ul><li><b>Cổ Long</b>: quầng đỏ nhấp nháy, thanh máu to có %; bật ⚡ rồi chạm là đánh ngay trên bản đồ (số bay lên chỉ là sát thương của mình).</li>
    <li><b>Vương Miện</b> (Công Thành, ô {CSR['crown']['at'][0]}, {CSR['crown']['at'][1]}): quầng vàng + 👑; khuất thì mũi tên vàng ở mép chỉ hướng. Mỗi bang một màu vòng dưới chân, bang giữ Vương Miện vàng + 👑 trước tên.</li>
    <li><b>Chiến Trường</b>: người bang địch vòng đỏ nhấp nháy, ⚔ trước tên; viền đứt quanh hai trại, vòng chiếm quanh trụ theo màu bang, mũi tên ở mép chỉ trụ khuất, {E(BF['stone']['name'])} có quầng 💎.</li>
    <li><b>Bản đồ nhỏ</b>: Cổ Long (đỏ, to), Vương Miện (vàng), người chơi khác (hồng), đồng đội (vàng chanh), bang mình (xanh dương), bang địch (cam viền trắng).</li></ul>
  <h3>Chạm là đánh</h3>
  <p>Đang hỗn chiến (Hỗn Chiến Thành: ai cũng là đối thủ) hoặc Công Thành Chiến (người bang khác, ưu tiên bang đang giữ Vương Miện): chạm người là đồ sát ngay, không mở menu; bật ⚡ thì ở lại bản đồ.</p>
  <h3>Đồ sát trong Chiến Trường</h3>
  <p>Chỉ đánh người bang địch, không đánh được người đang đứng trong trại bang họ; hạ người +{BF['kill_points']} điểm (người bị hạ hạng chuyển sinh cao hơn thì thêm, tối đa ×{n(BF['max_mult'])}; hạ lại cùng người giảm dần). <b>Không mất vàng, không tên đỏ</b>; quá {BF['max_turns']} lượt thì ai còn nhiều % máu hơn thắng. Gục về trại đầy máu, chờ {BF['respawn_s']} giây, được bảo vệ thêm {BF['protect_s']} giây.</p>
  <h3>Đấu trực tiếp</h3>
  <ul><li><b>⚔ Đấu trực tiếp</b> (menu người trên bản đồ, hồ sơ): người kia nhận trong {DU['invite_s']} giây; mời từ bản đồ nào cũng được, nhận thì cả hai được đưa tới hai đầu <b>{E(DUELN)}</b>, tự đi lại gần trong tầm đánh (theo cánh) rồi bấm Đồ sát nhau ({DU['map']['wait_s']} giây không đánh thì về chỗ cũ); xong trận (thắng, thua, bỏ chạy, hủy) về đúng chỗ cũ; luân phiên lượt {SL['turn_s']} giây như đồ sát (⚡ tự đánh lượt ở màn trận). Vào trận đầy máu, xong trả lại máu cũ; không chết, không mất vàng, không tên đỏ; bỏ chạy = thua. Không tính điểm, không giới hạn số trận (giao hữu).</li></ul>
"""


# ---------- Sự kiện & PK: chơi ở đâu đánh người được, luật từng nơi (bảng anh yêu cầu 2026-11-08) ----------
CH, DSQ, BCQ, CCQ, KAQ, INV, RAIDS, SEC, WBC = R["character"], R["devil_square"], R["blood_castle"], R["chaos_castle"], R["kalima"], R["invasion"], R["raids"], R["secret"], D["world_boss"]


def _sched(every_h, off_min=0):
    def hm(m):
        h, mm = divmod(m % (24 * 60), 60)
        return f"{h}h{mm:02d}" if mm else f"{h}h"
    xs = [hm(off_min + every_h * 60 * i) for i in range(24 // every_h)]
    return f"{xs[0]}, {xs[1]} … {xs[-1]}" if len(xs) > 3 else ", ".join(xs)


_WEEK = {1: "thứ Hai", 2: "thứ Ba", 3: "thứ Tư", 4: "thứ Năm", 5: "thứ Sáu", 6: "thứ Bảy", 7: "Chủ Nhật"}
_YES, _NO = '<b style="color:#c0392b">✅ Có</b>', '<b style="color:#2e7d32">❌ Không</b>'
_normal = "Luật đồ sát thường (mất vàng, tên đỏ)."
BMR = R["blood_moon"]
pk_rows = [
    ("Golden Invasion", f"Mỗi {INV['every_hours']} giờ ({_sched(INV['every_hours'])}), {INV['minutes']} phút, bản đồ đầu mỗi vùng + {R['starter_events']['realm_pick']} vùng tự do ({R['starter_events']['invasion_count']} quái vàng, không trùm vàng)", _YES, _normal + " Người đang đánh quái vàng vẫn bị đồ sát.", f"Thêm {R['starter_events']['realm_pick']} vùng tự do ngẫu nhiên mỗi đợt (quái theo cấp và chuyển sinh người đánh); ở bản đồ đầu vùng, trùm chỉ rơi ngọc cho người dưới chuyển sinh {R['starter_events']['jewel_max_rebirths']}."),
    *[(RAIDS[k]["name"], f"Mỗi {RAIDS[k]['every_hours']} giờ ({_sched(RAIDS[k]['every_hours'], RAIDS[k]['offset_minutes'])}), {RAIDS[k]['minutes']} phút, {RAIDS[k]['pick']} bản đồ vùng ngẫu nhiên + {R['starter_events']['realm_pick']} vùng tự do", _YES, _normal, f"Thêm {R['starter_events']['realm_pick']} vùng tự do ngẫu nhiên mỗi đợt (quái theo cấp và chuyển sinh người đánh); ở bản đồ đầu vùng, trùm chỉ rơi ngọc cho người dưới chuyển sinh {R['starter_events']['jewel_max_rebirths']}.") for k in RAIDS if not k.startswith("_")],
    ("Trùm thế giới Cổ Long (Tế Đàn)", f"Lần đầu sau {WBC['first_after_minutes']} phút, rồi mỗi {WBC['every_minutes']} phút (tính từ khi con trước gục / bay đi), {WBC['duration_minutes']} phút, cả server đánh chung; máu {n(WBC['hp'])} + {n(R['world_boss']['hp_per_fighter'])} × (1 + {n(R['world_boss']['hp_per_cs'])} × chuyển sinh) mỗi người mới vào đánh trong {R['world_boss']['grow_minutes']} phút đầu (tối đa {n(R['world_boss']['hp_cap'])}), sống ít nhất {R['world_boss']['min_minutes']} phút; gây ≥ {pct(R['world_boss']['join_min_share'])} máu: +" + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in R['world_boss']['join_items'].items()), _YES + " (Tế Đàn không phải vùng an toàn)",
     _normal + " Người đang đánh Cổ Long bị đồ sát thì trận với trùm bị cắt; sát thương đã gây vẫn tính thưởng.",
     "Thanh máu to + %, top 3 sát thương (★ mình); bật ⚡ chạm là đánh ngay trên bản đồ (đứng ngoài bản đồ nên dễ bị thấy, bị đồ sát hơn)."),
    ("Quảng Trường Quỷ", f"Mỗi {DSQ['every_hours']} giờ ({_sched(DSQ['every_hours'], DSQ['offset_hours'] * 60)}), vào trong {DSQ['entry_minutes']} phút, chơi {DSQ['run_minutes']} phút, cấp {DSQ['min_level']}+, vé", _NO, "Bản đồ riêng theo phòng (chia theo số lần chuyển sinh).", f"Thanh 🌊 Đợt n/{len(DSQ['waves'])} · điểm · giờ còn; băng rôn sang đợt; 👥 số người cùng phòng."),
    ("Lâu Đài Máu", f"Mỗi {BCQ['every_hours']} giờ ({_sched(BCQ['every_hours'], BCQ['offset_minutes'])}), vào {BCQ['entry_minutes']} phút, chơi {BCQ['run_minutes']} phút, cấp {BCQ['min_level']}+, vé", _NO, "Bản đồ riêng theo phòng.", f"Thanh quân canh k/{BCQ['guards']} → phá Cổng Thành → Hiệp Sĩ Máu; băng rôn mỗi bước."),
    ("Kalima", f"Lúc nào cũng vào, {KAQ['run_minutes']} phút, cấp {KAQ['min_level']}+, Bản Đồ Thất Lạc", _NO, "Bản đồ riêng theo tổ đội.", f"Thanh quái k/{KAQ['guards']} → Kundun; băng rôn."),
    ("Tháp Vô Tận", "Lúc nào cũng vào", _NO, "Bản đồ riêng.", "—"),
    ("Hỗn Chiến Thành", f"Mỗi {CCQ['every_hours']} giờ ({_sched(CCQ['every_hours'], CCQ['offset_minutes'])}), vào {CCQ['entry_minutes']} phút rồi hỗn chiến {CCQ['run_minutes']} phút, cấp {CCQ['min_level']}+, vé",
     _YES + ", chỉ khi đã vào giờ hỗn chiến",
     f"Ai cũng đánh ai (không cần khác bang). <b>Không mất vàng, không tên đỏ</b>; gục là bị loại, về Làng. Mỗi người hạ +{n(CCQ['reward']['per_player_kill'])} vàng thưởng; trụ cuối cùng {n(CCQ['reward']['winner']['gold'])} vàng + ngọc.",
     "<b>Chạm người là đồ sát ngay</b> (không menu); bật ⚡ ở lại bản đồ, server đánh lượt theo combo. Thanh ⚔ Còn N người · M quái, băng rôn hỗn chiến bắt đầu."),
    ("Công Thành Chiến", f"{_WEEK.get(CSR['weekday'], CSR['weekday'])} {CSR['hour']}h{CSR['minute']:02d}, {CSR['run_minutes']} phút, cấp {CSR['min_level']}+, bang đăng ký ({n(CSR['register_gold'])} vàng)",
     _YES + f", chỉ người <b>khác bang</b>, chỉ trong {CSR['crown']['respawn_s']} giây sau khi Vương Miện bị hạ (Vương Miện đang hiện: không đồ sát mới, trận đang dở đánh tiếp)",
     "<b>Không mất vàng, không tên đỏ</b>; cùng bang không đánh nhau. Điểm theo bang: sát thương lên Vương Miện, đòn kết liễu, giữ Vương Miện, hạ người bang khác; bang đang giữ vẫn đánh được Vương Miện. Gục về Làng, vào lại được.",
     "<b>Chạm người bang khác là đồ sát ngay</b> lúc đồ sát mở (ưu tiên bang giữ Vương Miện); Vương Miện 👑 phát sáng + mũi tên khi khuất; mỗi bang một màu vòng chân; thanh 👑 [bang] giữ · 🛡 / ⚔ · giờ còn."),
    ("Động Bí Ẩn", f"Ban đêm, mở {pct(SEC['open_chance'])} số đêm; trùm {SEC['boss_from_h']}h–{SEC['boss_to_h']}h", _YES, _normal + " Động tối, khó thấy người tới.", "Người chơi vẽ trên bản đồ + chấm hồng ở bản đồ nhỏ: dễ phát hiện hơn."),
    ("Biển Long Vương, Đàn Cá Vàng", "Theo giờ", f"Chỉ từ lúc báo {R['slay']['event_pk']['warn_min']} phút trước khi Long Vương nổi tới lúc Ngài nổi; ngoài khung đó là vùng an toàn", _normal + " Người đang câu cá cũng bị đánh.", "Bản đồ 44×26: làng chài, vịnh, mũi cát có ghềnh đá, 5 cầu tàu, sóng dạt bờ (vẽ liền mạch)."),
    ("Đồi Sáo Diều (Chim Lạc, Đàn Hạc, mưa sao băng)", f"Chim Lạc mỗi {R['sky']['bird']['every'] // 3600} giờ ({R['sky']['bird']['stay'] // 60} phút), Đàn Hạc ~{R['sky']['flock']['every'] // 60} phút, sao băng ban đêm; cấp 30+", _YES, _normal + " Người đang thả diều cũng bị đánh.", "Mới: bản đồ thả diều cạnh Biển Long Vương."),
    ("Pháp Trường Huyết Nguyệt", f"Quản trị mở ({BMR['minutes']} phút mặc định, 1–{BMR['minutes_max']}) hoặc lịch hằng ngày, báo trước {BMR['warn_min']} phút; cổng phía nam Làng, cấp {D['bm_map']['min_level']}+",
     _YES + ", chỉ lúc trăng mọc (ngày thường an toàn)",
     f"Ai cũng đánh ai, kể cả cùng tổ đội (trận bắt đầu lúc trăng mọc vẫn theo luật này dù trăng lặn giữa trận). <b>Không mất vàng, không tên đỏ</b>; gục về Làng, {BMR['relock_s']} giây sau mới vào lại. Hạ người: {pct(BMR['drop_pct'])} cơ hội rơi 1 viên ({', '.join(E(IT[j]['name']) for j in BMR['jewels'])}), "
     f"× (1 + {n(BMR['rebirth_step'])} × số lần chuyển sinh người gục hơn mình), chặn 0 – ×{n(BMR['rebirth_max'])}; hạ lại cùng người mỗi lần ×{n(BMR['repeat_decay'])}. Hạ bot / bot hạ chỉ tính điểm, không rơi ngọc. "
     f"Trăng lặn: top {len(BMR['top_rewards'])} người thật (≥ {BMR['min_kills']} mạng) nhận ngọc qua thư, mặc định " + "; ".join(f"hạng {i + 1}: " + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in rw.items()) for i, rw in enumerate(BMR['top_rewards'])) + " (Quản trị chỉnh được).",
     f"Mới: điểm theo chênh chuyển sinh; 🩸 Huyết Sát (hạ {BMR['streak']['min']} người liên tiếp, ai hạ được +{BMR['streak']['bounty_points']} điểm, ngọc ×{n(BMR['streak']['bounty_drop_mult'])}); 🔥 Bàn thờ Huyết Ngọc giữa sân (đứng một mình {BMR['altar']['hold_s']} giây nhận ngọc); bản đồ 60×40 không quái, trăng máu; dải 🩸 giờ / điểm / hạng + top 3, 🏆 top 10; Quản trị gọi tất cả bot vào."),
    ("Bản đồ thường, vùng tự do", "—", _YES, _normal, "—"),
    ("Làng", "—", _NO, "Vùng an toàn.", "—"),
]
pk_ev_rows = "".join(f"""<div class="card"><h3>{a}</h3><p><b>PK:</b> {c}</p>{'' if b == '—' else f'<p class="note"><b>Lịch:</b> {b}</p>'}<p><b>Luật:</b> {d}</p>{'' if e == '—' else f'<p class="note"><b>Mới:</b> {e}</p>'}</div>""" for a, b, c, d, e in pk_rows)
PKEV_HTML = f"""<h3>Luật đồ sát chung</h3>
  <ul><li><b>Ở đâu:</b> chỉ trên bản đồ dùng chung, không phải vùng an toàn ({', '.join('Làng' if m == 'village' else m for m in SL['safe_maps'])}). Tháp và sự kiện theo phòng là bản đồ riêng: không đánh người được.</li>
    <li><b>Điều kiện:</b> cùng bản đồ, cùng từ cấp {SL['min_level']}. Người tấn công phải rảnh tay; người bị đánh đang đánh quái vẫn bị kéo vào trận (quái nhả ra, giữ máu).</li>
    <li><b>Đánh:</b> luân phiên lượt {SL['turn_s']} giây; quá giờ server đánh thay, quá {SL['max_timeouts']} lần liên tiếp thì thua. Đòn mở màn người tấn công ×{n(SL['first_strike_mult'])}.</li>
    <li><b>Sát thương lên người</b> ×{n(PV['dmg_mult'])}, tỉ lệ chí mạng ×{n(PV['crit_rate_mult'])}, né ×{n(PV['dodge_mult'])}; mỗi lớp nhận theo hệ số riêng.</li>
    <li><b>Thua</b> (kể cả bỏ chạy): mất {pct(CH['death_gold_loss'])} vàng (về tay người thắng), về Làng, được bảo vệ {SL['protect_s']} giây.</li>
    <li><b>Tên đỏ:</b> hạ người không tên đỏ thì đỏ {SL['red_s'] // 60} phút (cộng dồn); tên đỏ gục mất {pct(CH['death_gold_loss'] * SL['red_gold_mult'])} vàng; hạ người tên đỏ không bị đỏ.</li></ul>
  <h3>Từng sự kiện</h3>
  <p class="note">Tóm tắt — đánh người được: {', '.join(r[0] for r in pk_rows if r[2].startswith(_YES))}. Không: {', '.join(r[0] for r in pk_rows if r[2] == _NO)}.</p>
  <div class="grid2">{pk_ev_rows}</div>
  <h3>Chiến Trường</h3>
  <ul><li><b>Tuyên chiến:</b> bang chủ / phó bang, Bang hội → ⚔ Chiến Trường; bang kia nhận / từ chối. Bang của bot nhận ngay, tới giờ bot vào đánh.</li>
    <li><b>Điểm:</b> giữ trụ, hạ người bang địch, phá {E(BF['stone']['name'])}. Đứng trại quá {BF['idle_camp_s'] // 60} phút liền thì không có thưởng.</li>
    <li><b>Xem trận:</b> Bang hội → 👁 Xem trận (ai cũng xem được): tỉ số, chủ các trụ, diễn biến.</li>
    <li><b>Xếp hạng mùa:</b> mỗi mùa {R['season']['weeks']} tuần, thắng 3 · hòa 1.</li></ul>
  <h3>⚔ Đấu trực tiếp và 🥋 Võ Đường</h3>
  <ul><li><b>Đấu trực tiếp</b> (giao hữu): mời người đang online (menu người trên bản đồ, hồ sơ, tab 🟢 Đang online); nhận thì cả hai tới hai đầu {E(DUELN)}, xong về chỗ cũ. Vào trận đầy máu, xong trả lại máu cũ; không chết, không mất vàng, không tên đỏ, không tính điểm.</li>
    <li><b>Võ Đường</b>: đánh bản sao (máy đánh) của hình nhân, chính mình hoặc người khác (tìm theo tên, người kia không cần online). Luật đồ sát, xong trận mọi thứ trở lại như trước.</li>
    <li>Đấu trường (thách đấu bản sao, điểm Elo, mùa) <b>đã bỏ</b> (2026-12).</li></ul>
"""


# ---------- Đồi Sáo Diều, Chim Lạc, Hắc Long (DECISIONS cùng tên) ----------
SKR = R["sky"]
_pet = {x["id"]: x for x in D["pets"]}
_iname = lambda i: E(IT[i]["name"]) if i in IT else i
_pool = lambda pool: ", ".join(f"{_iname(i)} {pct(w / sum(x[0] for x in pool))}" for w, i in pool)
SKY_HTML = f"""<p>Bản đồ <b>Đồi Sáo Diều</b> (cổng mép phải Biển Long Vương, từ cấp {D['sky_map']['min_level'] if 'sky_map' in D else 30}): đứng chỗ thoáng trên đồi (không sát cây), chạm vào khoảng trời chỗ nào cũng được (dây diều không giới hạn), hoặc bấm 🪁 Thả diều: diều lên giữa trời, cao hơn mép đồi {SKR['aim']['rise'][0]}–{SKR['aim']['rise'][1]} ô, lệch tối đa {SKR['aim']['spread']} cột (khung nhìn tự nâng lên, thu nhỏ nhẹ cho thấy cả diều lẫn người). Gió giật sau {SKR['wait_ms'][0] // 1000}–{SKR['wait_ms'][1] // 1000} giây, giữ dây trong {SKR['window_ms'] / 1000:g} giây thì được quà gió, +1 Phong Khí (tối đa {SKR['bird']['phong_khi_max']}).</p>
  <div class="grid2">
    <div class="card"><h3>Quà gió</h3><p class="note">Thường: {_pool(SKR['pool'])}.</p><p class="note">🕊 Đàn Hạc (~{SKR['flock']['every'] // 60} phút một lần, {SKR['flock']['stay'] // 60} phút): {_pool(SKR['flock']['pool'])}; +{SKR['flock']['phong_khi']} Phong Khí.</p></div>
    <div class="card"><h3>🐦 Chim Lạc</h3><p class="note">Lượn mỗi {SKR['bird']['every'] // 3600} giờ ở một ô trời, {SKR['bird']['stay'] // 60} phút. Thả trúng ô đó: 1/{round(1 / SKR['bird']['chance']):,} × (1 + Phong Khí / {SKR['bird']['phong_khi_div']}) × {SKR['bird']['bait_mult']} nếu có {_iname(SKR['bird']['bait'])} (chỉ tốn khi trúng). Đã có thì được {SKR['bird']['dupe_n']} {_iname(SKR['bird']['dupe'])}.</p><p class="note">{E(_pet['chim_lac']['desc'])}</p></div>
    <div class="card"><h3>🌠 Mưa sao băng</h3><p class="note">Ban đêm mỗi {SKR['meteor']['every'] // 60} phút rơi {SKR['meteor']['count']} {_iname(SKR['meteor']['item'])} trên đồi, ở {SKR['meteor']['stay'] // 60} phút; chạm để đi tới nhặt, ai tới trước được.</p></div>
    <div class="card"><h3>🪁 Ông Lão Làm Diều</h3><p class="note">Việc mỗi ngày: thả thành công {SKR['elder']['count']} lần ở đồi → vàng, kinh nghiệm, +{SKR['elder']['phong_khi']} Phong Khí. Ghép {_iname('sao_dong')}: {', '.join(f'{n} {_iname(i)}' for i, n in SKR['craft']['sao_dong'].items())}.</p></div>
  </div>
  <h3>🐉 Hắc Long — Con Rồng Cháu Tiên</h3>
  <p>Long Vương (Lạc Long Quân, dưới nước) và Chim Lạc (Âu Cơ, trên trời) kết duyên sinh Hắc Long. <b>Ghép ở Lão Hỗn Nguyên</b> (Làng): có cả hai con <b>cấp tối đa</b> → tỉ lệ 100%, mất cả hai thú, nhận Hắc Long ({pct(SKR['egg']['rare_chance'])} ra Hắc Long Chân Thân); đã có Hắc Long thì con mới vào túi dạng Ấn. Long Phượng Hội đã bỏ.</p>
  <p><b>Thú thành vật phẩm</b>: mọi thú đóng ấn được ở tab Thú cưng (📦 Đóng ấn → món "Ấn &lt;tên&gt; · cấp N" trong túi, giữ cấp), bán ở chợ / giao dịch; mở ấn ở túi đồ khi chưa có con cùng loại. Câu / thả diều được Long Vương, Chim Lạc khi đã có thì con mới vào túi dạng Ấn (không còn đền bù Cá Chép Vàng / Mảnh Sao).</p>
  <div class="scroll"><table><thead><tr><th>Thú</th><th>Chỉ số (cấp 1; mỗi cấp +8 %, tối đa 30)</th></tr></thead><tbody>
    {''.join(f"<tr><td><b>{E(_pet[i]['name'])}</b></td><td>{E(_pet[i]['desc'])}</td></tr>" for i in ['long_vuong', 'chim_lac', 'hac_long', 'hac_long_chan'] if i in _pet)}
  </tbody></table></div>
  <p class="note">Cân bằng (thú cấp 30, Kiếm Sĩ 10 lần chuyển sinh): Hắc Long chỉ nhỉnh hơn Long Vương một chút (công +3 %, thủ +2 %, máu +4 %, thêm chí mạng / né); Chim Lạc thiên chí mạng, né, máu, kinh nghiệm / vàng (không cộng công / thủ). Long Huyết: đánh Hắc Long và quái hệ Bóng Tối +10 % (Chân Thân +15 %).</p>
  <p class="note">Dắt Hắc Long vào trận với trùm cuối Hắc Long: nhật ký có thoại riêng ("Đồng tộc phản bội!…"). Màn đăng nhập ghi tên <b>người đầu tiên của server thuần phục Hắc Long</b> dưới hình rồng; người đó cũng được báo cả server.</p>
"""

# ---------- Lỗ hổng dữ liệu (OPEN_QUESTIONS KD-1): bậc thiếu bộ giáp / vũ khí chính theo lớp ----------
gaps = []
for c, label in CLS:
    for t in tiers:
        miss = [nm_ for s, nm_ in (("armor", "bộ giáp"), ("weapon", "vũ khí")) if not any(v["tier"] == t and not v.get("alt") for v in gear(c, s))]
        # bậc không lớp nào có bộ giáp (vd. bậc chỉ có vũ khí) thì không tính là thiếu
        miss = [x for x in miss if x != "bộ giáp" or any(v["tier"] == t and v["slot"] == "armor" for v in mu)]
        if miss and any(v["tier"] == t for v in mu if c in v.get("classes", [])):
            gaps.append(f"{label} bậc {t} chưa có {' và '.join(miss)} chính")
# Tiên Nữ dùng cung / nỏ: bậc có vũ khí chính nhưng không phải cung / nỏ
for t in tiers:
    w = [v for v in gear("elf", "weapon") if v["tier"] == t and not v.get("alt")]
    if w and not any(("Cung" in v["name"] or "Nỏ" in v["name"]) for v in w):
        gaps.append(f"Tiên Nữ bậc {t} chưa có cung / nỏ chính (đang là {', '.join(v['name'] for v in w)})")
gap_note = ("<p class=\"note\">Dữ liệu còn thiếu, đang chờ chọn thêm món: " + "; ".join(gaps) + ".</p>") if gaps else ""

# ---------- Quy tắc chi tiết ----------
UPR, LS, JW = R["upgrade"], R["luck_skill"], D["jewels"]
max_step = max(st["rate"] for st in D["upgrade"]["steps"] if st["rate"] < 1)
luck_real = max(min(LS["luck_max_rate"], st["rate"] + st.get("luck", LS["luck_upgrade"])) for st in D["upgrade"]["steps"] if st["rate"] < 1)
luck_up = ", ".join(f"+{st['level']} {pct(st['luck'])}" for st in D["upgrade"]["steps"] if st.get("luck"))
jw_tot = sum(JW["weights"].values())
jewel_src = ("Ngọc rơi: quái từ cấp " + str(JW["monster_level"]) + " " + pct(JW["monster_chance"]) + " mỗi con, trùm " + pct(JW["boss_chance"]) +
             ", Tháp Vô Tận mỗi " + str(JW["tower_every"]) + " tầng, rương, sự kiện; loại ngọc: " +
             ", ".join(f"{E(IT[k]['name'])} {pct(w / jw_tot)}" for k, w in JW["weights"].items()) + ".")
def crow(c, label):
    d = CL[c]["derived"]
    f = lambda part: " + ".join(f"{n(v)} × {dict(str='Sức mạnh', agi='Nhanh nhẹn', vit='Thể lực', ene='Năng lượng', level='cấp').get(k, k)}" if k != "base" else n(v) for k, v in part.items())
    b = CL[c]["base"]
    return (f"<tr><td><b>{label}</b></td><td class=n>{b['str']} / {b['agi']} / {b['vit']} / {b['ene']}</td><td class=n>{CL[c]['points']}</td>"
            f"<td>{f(d['atk'])}</td><td>{f(d['def'])}</td><td>{f(d['hp'])}</td><td>{f(d['mp'])}</td></tr>")
class_rows = "".join(crow(c, l) for c, l in CLS)
def chrow(r):
    need = " + ".join(f"{v} {E(IT[k]['name'])}" for k, v in r.get("items", {}).items())
    if r.get("gear"):
        need = f"1 món ({', '.join(r['gear'].get('slots', []))}) +{r['gear'].get('min_up', 0)}" + (" + " + need if need else "")
    rate = pct(r["rate"]) + (f", +{pct(r['per_up'])} mỗi cấp ép trên +{r['gear'].get('min_up', 0)}, tối đa {pct(r['max_rate'])}" if r.get("per_up") else "")
    return f"<tr><td><b>{E(r['name'])}</b></td><td>{need}</td><td class=n>{n(r['gold'])}</td><td>{rate}</td></tr>"
chaos_rows = "".join(chrow(r) for r in D["chaos"])

# ---------- Dòng xanh: lấy thêm sau, ép có đổi gì (ví dụ món "relic") ----------
CHR = {r["id"]: r for r in D["chaos"]}
def chaos_need(r):
    items = " + ".join(f"{k} {IT[i]['name']}" for i, k in r["items"].items())
    return f"món +{r['gear']['min_up']} trở lên + {items} + {n(r['gold'])} vàng, tỉ lệ {pct(r['rate'])}" + (f" (+{pct(r['per_up'])} mỗi cấp ép trên +{r['gear']['min_up']}, tối đa {pct(r['max_rate'])})" if r.get("per_up") else "")
LC = ls["luck_chance"]
MONK = {"normal": "quái thường", "elite": "tinh anh", "night": "quái Bóng Đêm", "boss": "trùm"}
lc_txt = ", ".join(f"{MONK.get(k, k)} {pct(v)}" for k, v in LC.items())
step_eff = {st["level"]: st["eff"] for st in D["upgrade"]["steps"]}
lines_rows = "".join(f"<tr><td><b>{a}</b></td><td>{b}</td><td>{c}</td><td>{d}</td><td>{e}</td></tr>" for a, b, c, d, e in [
    ("Kỹ năng (chỉ vũ khí)", f"{pct(ls['skill_chance'])} vũ khí rơi có", "❌ Không thêm được", "1", f"Không — luôn +{pct(ls['skill_dmg'])} sát thương chiêu"),
    ("May mắn", f"theo loại quái: {lc_txt}", f"✅ Pha May mắn (Lão Hỗn Nguyên): {chaos_need(CHR['add_luck'])}" if "add_luck" in CHR else "—", "1",
     f"Không — vũ khí +{pct(ls['luck_crit'])} chí mạng; mọi món cộng tỉ lệ ép ngọc ({luck_up})"),
    ("Dòng cộng thêm (\"Gia tăng lực tấn công / phòng thủ\")", "0–4 dòng khi rơi (xem thẻ bên trên)",
     f"✅ Ngọc Sinh Mệnh (Thợ Rèn): tỉ lệ {pct(life['rate'])} thêm 1 dòng, thất bại mất 1 dòng", str(life["max_lines"]),
     f"Không — mỗi dòng = {pct(life['per_line_pct'])} công / thủ <b>gốc</b> của món (ít nhất +{life['per_line']}), không tính phần ép"),
    ("Excellent (xanh lam: tốc độ đánh, sát thương, chí mạng, hồi máu / MP…)", "theo tỉ lệ Excellent ở mục Tỉ lệ rơi",
     f"✅ Pha Excellent (Lão Hỗn Nguyên): {chaos_need(CHR['add_exc'])}, mỗi lần thêm 1 dòng" if "add_exc" in CHR else "—", "6",
     "Không — giá trị cố định; riêng dòng \"+ cấp × hệ số\" tăng theo <b>cấp nhân vật</b>"),
])
rel = IT.get("relic")
if rel:
    per = max(1, round(rel["atk"] * R["upgrade"]["bonus_pct"]))
    up11 = round(step_eff.get(11, 0) * per)
    line = max(life["per_line"], round(rel["atk"] * life["per_line_pct"]))
    lines_example = (f"Ví dụ <b>{E(rel['name'])} +11</b>, 4 dòng cộng thêm, 6 Excellent: tấn công gốc {rel['atk']}; phần xanh lá "
        f"<b>+{up11 + 4 * line}</b> = ép +11 ({n(step_eff.get(11, 0))} × {per} = +{up11}) + 4 dòng × {line} (= +{4 * line}). "
        f"Ép thêm chỉ đổi phần ép; 4 dòng × {line} và 6 dòng Excellent giữ nguyên. Món đã đủ 4 dòng cộng thêm và 6 Excellent thì không thêm dòng được nữa.")
else:
    lines_example = ""
bm = R["bestiary"]["marks"]
dq = lambda e: R["skill_effects"][e]
rule_items = [
    ("Cấp quái khi tính trúng", "cấp hiện trên quái (quái co giãn theo chuyển sinh giữ cấp; vùng tự do: cấp gặp theo người đánh; chúa tể 60–150 dùng số đó), không phải cấp tính chỉ số."),
    ("Ép cánh", f"sát thương +{pct(WU['dmg']['per_level'][0])} mỗi cấp tới +9, lên +10 thêm {pct(WU['dmg']['jump10'][0])}, lên +11 thêm {pct(WU['dmg']['jump11'][0])}; hấp thụ theo bậc cánh (bảng ở mục Cánh), tổng hấp thụ của cánh tối đa {pct(WU['absorb']['max'])}; phòng thủ cánh theo bảng ép như đồ."),
    ("MP kỹ năng", f"số MP trong bảng là ở cấp 1; tốn = MP × (1 + {n(C['skill_mp_per_level'])} × (cấp − 1)), cộng thẳng, không lũy thừa. Mọi kỹ năng (lớp và tháp) nhân thêm theo lớp: " + ", ".join(f"{CL[c]['name']} ×{n(v)}" for c, v in R['tower_skills'].get('mp_mult', {}).items()) + " (lớp khác ×1)."),
    ("Cột \"Hồi\" (kỹ năng)", "số lượt phải chờ trước khi dùng lại kỹ năng đó (hồi chiêu)."),
    ("Kỹ năng nhiều đòn", "hệ số là tổng, chia đều cho các đòn; chí mạng tính một lần cho cả chiêu, phòng thủ trừ riêng từng đòn."),
    ("Độc, đốt", f"mỗi lượt quái mất một phần sát thương vừa gây (Kiếm Độc Hỏa {pct(dq('venom')['power'])} trong {dq('venom')['turns']} lượt; kỹ năng Tháp ghi ở cột Tác dụng)."),
    ("Phòng thủ của quái", "dùng cùng công thức giảm sát thương: đòn² / (đòn + thủ quái), không dưới " + pct(C["soft_floor"]) + " đòn."),
    ("Đòn đặc biệt của quái", "trùm và một số quái có chiêu riêng, dùng mỗi N lượt (màn trận ghi \"tên chiêu mỗi N lượt\"): mạnh hơn đòn thường, không né được, không chí mạng."),
    ("Sổ tay quái", "hạ đủ " + " / ".join(f"{m['kills']} con (+{pct(m['bonus'])})" for m in bm) + " một loại quái thì đánh loại đó mạnh hơn."),
    ("Đồ rơi theo cấp", "món rơi lấy trong 2 mức cấp cao nhất không quá cấp quái của ô đó, đúng lớp người hạ; \"bộ giáp\" là một món ngẫu nhiên trong mũ, giáp, quần, găng, giày (Đấu Sĩ không có mũ); \"trang sức\" là nhẫn hoặc dây chuyền."),
    ("Đủ bộ, đồ Thần cùng bộ", "đủ bộ tính các món cùng tên bộ, cùng bậc; đồ Thần đếm các món Thần cùng tên bộ. Đấu Sĩ đủ bộ là 4 món (không mũ), cho cả thưởng đủ bộ lẫn mức \"đủ bộ\" của đồ Thần."),
    ("Phí vàng ép", f"max(giá món, {n(UPR['cost_min_price'])}) × {pct(UPR['cost_pct'])} × cấp ép lên."),
    ("May mắn khi ép", f"cộng {luck_up}, trần {pct(LS['luck_max_rate'])}; với bảng ép hiện tại cao nhất là {pct(luck_real)}."),
    ("Thú nuôi", f"ô thú nuôi đeo thú cưng (mua, hoặc thuần hóa loại quái đã hạ {R['pets']['tame_kills']} con); thú cộng % chỉ số (máu / MP cộng số theo cấp thú), không đánh trong trận."),
    ("Nhiều nhân vật", f"mỗi tài khoản tối đa {R['account']['max_characters']} nhân vật, một nhân vật online một lúc. <b>Thủ Kho</b> (đồ thường, đồ hiếm kèm cấp ép, vàng, chỗ mở rộng) dùng chung cả tài khoản; Rương Gia Truyền và quà quản trị gửi mọi người mỗi tài khoản một phần. Bạn bè, bang, thư, chợ, đồ sát tính riêng từng nhân vật; xóa nhân vật thì đồ trên nhân vật đó mất hẳn."),
    ("Đá Dịch Chuyển (ô W)", "Đài Phúc Lành và Rương Gia Truyền đã bỏ: chạm ô W chỉ ghi nhận Đá Dịch Chuyển của bản đồ, không ban phúc, gục ngã thì về Làng."),
    ("Bot (người chơi máy)", f"ép đồ như người thật khi dư vàng (giữ lại {R['bots']['forge']['gold_keep_per_level']} × cấp vàng mua bình): +1 → +9 món đang mặc cấp thấp nhất trước; bước có thể hỏng (+7 trở lên) chỉ thử khi dư {R['bots']['forge']['spare']} viên ngọc bước đó và còn {R['bots']['forge']['risk_reserve']} Ngọc Ước Nguyện để ép lại, không thì giữ +6; thêm dòng Ngọc Sinh Mệnh cho vũ khí, áo giáp; ghép / nâng cánh (cánh đủ cấp ép để ghép bậc kế thì thôi ép, để dành ngọc ghép; cánh 3 ép tiếp tới +11); <b>món dự bị</b>: túi có món chỉ số gốc hơn món đang mặc từ {round(R['bots']['forge']['spare_better'] * 100)}% trở lên thì ép món đó trước, hơn món đang mặc kể cả cấp ép thì thay (món cũ +11 không giữ chỗ mãi), mỗi ô giữ một món dự bị tốt nhất, đồ cũ đem bán; +10 / +11 khoảng 1/{R['bots']['forge']['daring_every']} số bot, từ chuyển sinh {R['bots']['forge']['chaos_from_rebirths']} thì mọi bot. <b>Chọn bãi</b>: bản đồ có quái cấp thấp nhất ≤ cấp mình, cao nhất ≤ cấp mình + 2, hoặc một vùng tự do (quái theo cấp mình), mỗi bot chọn một chỗ trong vài chỗ hợp nhất để không dồn về một nơi (khoảng 1/3 bot ở vùng tự do); gục 3 lần ở một chỗ thì tạm tránh chỗ đó. <b>Chơi theo phiên</b>: online {R['bots']['schedule']['online_h'][0]}–{R['bots']['schedule']['online_h'][1]} giờ rồi thoát {R['bots']['schedule']['offline_h'][0]}–{R['bots']['schedule']['offline_h'][1]} giờ, thỉnh thoảng đứng treo vài phút. <b>Kỹ năng</b>: đủ điểm thông thạo thì đột phá (Bí Kíp, không thì Ngọc Tâm Linh khi dư), có kỹ năng mới (Tháp) thì đổi bộ mang vào trận (giữ một kỹ năng hồi máu, còn lại mạnh nhất); tới lượt leo Tháp là đi trước việc lặt vặt. <b>Rèn đi trước chuyển sinh và sự kiện</b>: có ngọc, dư vàng là về Làng ép. Cấp tối đa thì chuyển sinh (tới CS {R['bots']['max_rebirths']}, tối đa {R['character']['rebirth_per_day']} lần/ngày), cần chúa tể thì tới vùng tự do có chúa tể đó săn; còn lại luyện như mọi lúc (quái mạnh theo chuyển sinh của bot). <b>Săn Hắc Long</b>: từ chuyển sinh {R['bots']['hac']['min_rebirths']}, chưa có Hắc Long thì Long Vương nổi hay Chim Lạc lượn đều đi săn; có con nào chưa cấp tối đa thì dắt con đó, cho ăn khi vàng dư > {R['bots']['hac']['feed_mult']} × giá; đủ hai con cấp tối đa thì về Lão Hỗn Nguyên ghép Hắc Long. Bot không được báo cả server (trừ khi câu được Long Vương), không vào bảng xếp hạng. Bot cũng ra Biển Long Vương câu cá, nhận việc Ông Lão; Long Vương nổi thì khoảng 1/{R['bots']['fish']['chase_every']} số bot (và mọi bot try hard) ra hồ săn, cơ hội như người chơi. Khoảng 1/{R['bots']['tryhard']['every']} số bot là bot try hard: luôn ép liều, nghỉ ít, leo Tháp và câu cá thường hơn."),
]
rule_li = "".join(f"<li><b>{k}</b>: {v}</li>" for k, v in rule_items)

# ---------- Chuyển sinh: quái co giãn theo người đánh, vùng tự do (HacLong.Game.CsScale, DECISIONS "Quái co giãn theo
# chuyển sinh người đánh", "Vùng tự do", "Chúa tể ở vùng tự do") ----------
CSR = R["cs_scale"]
cs_rows = "".join(f"<tr><td class=n>{c['k']}</td><td class=n>{n(c['e'])}</td><td class=n>×{n(round(c['hp'], 2))}</td><td class=n>×{n(round(c['def'], 2))}</td><td class=n>×{n(round(c['atk'], 2))}</td>"
                  f"<td class=n>×{n(round(c['xp'], 2))}</td><td class=n>+{pct(min(rl['loot_max'], rl['loot_per_realm'] * c['rich']))}</td><td class=n>{pct(c['jewel'])}</td></tr>" for c in D["cs_rows"])
LA = R["monster"]["low_atk"]
def _off(o):
    return "cấp bạn" if o == 0 else (f"cấp bạn + {o}" if o > 0 else f"cấp bạn − {-o}")
fz_rows = "".join(
    f"<tr><td class=n>{z['k']}</td><td><b>{E(z['name'])}</b></td><td>{el(z['monsters'][0].get('element'))}</td>"
    f"<td>{', '.join(E(m['name']) + ' <span class=small>(' + _off(m['off']) + ')</span>' for m in z['monsters'])}</td>"
    f"<td><b>{E(z['lord']['name'])}</b></td><td class=n>CS {z['k']}+</td><td class=n>{z['lord']['level']}</td><td class=n>{n(z['lord']['hp'])}</td><td class=n>{n(z['lord']['atk'])} / {n(z['lord']['def'])}</td></tr>"
    for z in D["free_zones"])
rrows = f"""
  <h3>Quái co giãn theo chuyển sinh người đánh</h3>
  <p>Quái thường trên mọi bản đồ thường (vùng chính, bản đồ phụ, chất Việt, vùng tự do) mạnh theo số lần chuyển sinh k của người đánh: mức hiệu lực e = k. Máu, thủ, công, kinh nghiệm nhân theo đường cong mức e (tới mức 10 dốc như vùng chuyển sinh cũ, sau 10 dốc nhỏ), riêng máu thêm × (1 + {n(CSR['hp_extra'])} × e) vì kỹ năng Tháp làm trận quá ngắn; rơi đồ, ngọc như vùng chuyển sinh mức e. <b>Cấp hiện trên quái không đổi.</b> Người chưa chuyển sinh gặp quái gốc. Trùm vùng, trùm đêm mạnh theo chuyển sinh người đánh theo luật trùm riêng (mục Bản đồ, quái).</p>
  <ul>
    <li><b>Đánh chung</b> (tổ đội cùng đánh một con): máu chung lấy theo bản của người mạnh nhất đã vào; chỉ số, thưởng mỗi người theo bản của mình.</li>
    <li><b>Quái cấp thấp đánh đau hơn:</b> công × {n(LA['max'])} ở cấp ≤ {LA['from']}, giảm dần tới ×1 ở cấp {LA['until']} (máu, thủ, thưởng giữ nguyên).</li>
    <li><b>Chính xác, kỹ năng:</b> quái bản CS chính xác hơn: né của bạn × (1 − {pct(R['combat']['dodge']['monster_acc_per_cs'])} × mức), giảm tối đa {pct(R['combat']['dodge']['monster_acc_max'])}; dùng kỹ năng {pct(CSR['skill_chance'])} mỗi lượt (thường {pct(R['monster_skills']['tiers']['normal']['chance'])}), từ cấp {CSR['skill_two_from']} có 2 kỹ năng. Kỹ năng quái luôn trúng.</li>
    <li><b>Quái tinh anh:</b> trên bản đồ thường mỗi con sinh ra có {pct(R['elite']['chance'])} là Tinh Anh: máu, công ×{n(R['elite']['elite_mult'])}, thưởng ×{n(R['elite']['elite_reward'])}.</li>
  </ul>
  <div class="scroll"><table>
    <thead><tr><th>Chuyển sinh</th><th>Mức e</th><th>Máu</th><th>Thủ</th><th>Công</th><th>Kinh nghiệm</th><th>Rơi quý thêm</th><th>Ngọc / con</th></tr></thead>
    <tbody>{cs_rows}</tbody></table></div>
  <h3>10 vùng tự do</h3>
  <p>Mười bản đồ cuối (cổng bên trái Làng nối vùng 1 → 10, hoặc Chọn bản đồ): <b>không cần cấp</b>, quái gặp ở cấp của người đánh (ba loài: cấp bạn − {CSR['free_spread']}, cấp bạn, cấp bạn + {CSR['free_spread']}; tối đa cấp {R['character']['max_level']}), rồi mạnh theo chuyển sinh như mọi quái thường. Mỗi người thấy cấp quái theo mình.
  Vùng k có <b>chúa tể vùng chuyển sinh k</b> đứng ở chỗ xa cổng nhất (hạ xong {D['free_zones'][0]['lord']['respawn']} giây sau xuất hiện lại): chỉ người chuyển sinh ít nhất k lần đánh được; muốn chuyển sinh lần k + 1 phải từng hạ chúa tể k. Chúa tể mạnh theo mức vùng k (người chuyển sinh cao hơn gặp bản mạnh hơn), không theo cấp người đánh; máu, công dưới đây là bản người chuyển sinh đúng k lần gặp.</p>
  <div class="scroll"><table>
    <thead><tr><th>Vùng</th><th>Tên</th><th>Hệ</th><th>Quái</th><th>Chúa tể</th><th>Đánh được</th><th>Cấp</th><th>Máu</th><th>Công / thủ</th></tr></thead>
    <tbody>{fz_rows}</tbody></table></div>"""

# ---------- Vật phẩm khác ----------
# nơi mua: cửa hàng (giá gốc; bình thuốc tăng theo cấp nhân vật), vé ở Người Gác Tháp (RULES.<sự kiện>.ticket_price)
TICKET = {v["ticket"]: v["ticket_price"] for v in R.values() if isinstance(v, dict) and v.get("ticket") and v.get("ticket_price")}
# món ăn / đồ uống: nấu / pha ở NPC nào, nguyên liệu, cấp nghề Nấu ăn, kinh nghiệm nghề được
CRAFT_NPC = {"cook": "Bác Đầu Bếp", "herbalist": "Bà Lang"}
RECIPE_OF = {r["out"]: r for r in D.get("recipes", []) if r.get("npc") in CRAFT_NPC}
COOK_LV = D["rules"]["crafting"]["cook_levels"]
def craft_at(r):
    needs = " + ".join(f"{k} {E(IT[i]['name'])}" for i, k in r["needs"].items())
    xp = r.get("xp", 1)
    return (f"{CRAFT_NPC[r['npc']]}: {needs}<br><small>nghề Nấu ăn cấp {r.get('level') or 1} · "
            + (f"+{xp} kinh nghiệm nghề" if xp else "không cộng kinh nghiệm nghề") + "</small>")
def buy_at(i, v):
    if i in RECIPE_OF:
        return craft_at(RECIPE_OF[i])
    if i in TICKET:
        return f"Người Gác Tháp: {n(TICKET[i])}"
    if i in D["shop"] and v.get("price", 0) > 0:
        return f"Cửa hàng: {n(v['price'])}" + (f" (từ cấp {v['buy_level']}, đã chuyển sinh thì mua được)" if v.get("buy_level") else "")
    return "—"
def grp(title, ids):
    ids = [i for i in ids if i in IT]
    if not ids:
        return ""
    r = f"<tr class=grp><td colspan=4>{title} ({len(ids)})</td></tr>"
    for i in ids:
        v = IT[i]
        use = v.get("desc") or (f"hồi {n(v['heal'])} máu" if v.get("heal") else f"hồi {n(v['mana'])} MP" if v.get("mana") else "")
        r += f"<tr><td>{nm(v, True)}</td><td>{E(use)}</td><td>{buy_at(i, v)}</td><td class=n>{n(v.get('sell') or 0) if v.get('sell') else '—'}</td></tr>"
    return r
other = (grp("Bình máu", ["potion_s", "potion_m", "potion_l"]) + grp("Bình mana", ["mana_s", "mana_m", "mana_l"]) +
         grp(f"Món ăn (Bác Đầu Bếp; nghề Nấu ăn cấp 1–{len(COOK_LV)} ở {' / '.join(map(str, COOK_LV))} kinh nghiệm)", ["cha_ca", "banh_mi_ca", "banh_xeo_luon", "mam_co"]) +
         grp("Đồ uống (Bà Lang, cộng dồn với món ăn)", ["bia_thao_duoc", "ruou_thuoc", "ruou_linh_chi", "ruou_long_huyet"]) +
         grp("Mồi câu (Bà Lang)", ["dragon_bait"]) +
         grp("Ngọc", ["jewel_bless", "jewel_soul", "jewel_chaos", "jewel_life"]) +
         grp("Vé và nguyên liệu sự kiện", ["ds_ticket", "bc_ticket", "cc_ticket", "devil_eye", "devil_key", "archangel_scroll", "blood_bone",
                                           "kundun_mark", "lost_map", "condor_feather"]) +
         grp("Nguyên liệu thu thập", ["herb", "herb_rare", "ore", "ore_rare", "fish_small", "fish_carp", "fish_eel", "fish_gold", "old_boot", "dragon_scale"]) +
         grp("Quà lễ hội", ["moon_cake", "pumpkin_candy", "gift_box", "lucky_apple"]))

# rèn đồ ở Thợ Rèn (Crafting.smith/2): giá, ngưỡng nghề, tỉ lệ số dòng theo cấp nghề
CR = D["rules"]["crafting"]
SMITH_SLOT = {"weapon": "vũ khí", "armor": "giáp (một món của bộ)", "shield": "khiên"}
smith_cost = "; ".join(f"{SMITH_SLOT.get(k, k)} " + " + ".join(f"{q} {E(IT[i]['name'])}" for i, q in c.items())
                       for k, c in CR["smith_costs"].items())
smith_note = (f"<b>Rèn đồ ở Thợ Rèn</b>: ra một món đúng cấp, đúng lớp người rèn, chọn được ô, luôn có ít nhất 1 dòng cộng thêm. "
              f"Giá: {smith_cost}, + cấp nhân vật × {CR['smith_gold_per_level']} vàng. "
              f"Nghề Rèn cấp 1–{len(CR['levels'])} ở {' / '.join(map(str, CR['levels']))} lần rèn (mỗi lần +1). "
              f"Số dòng: 3 dòng {CR['smith_epic_per_level']}% × cấp nghề (cấp {len(CR['levels'])}: {CR['smith_epic_per_level'] * len(CR['levels'])}%), "
              f"2 dòng {CR['smith_rare']}%, còn lại 1 dòng.")
# bộ tên thay cho tên MU (DECISIONS "Bộ tên thay cho tên MU"): ô tick "Tên mới" trên trang đổi chữ theo bảng này
_alt = json.load(open(os.path.join(os.path.dirname(__file__), "../../priv/static/i18n/names_alt.json"), encoding="utf-8"))
names_alt = json.dumps({k: v[0] for g in _alt["groups"].values() for k, v in g.items()}, ensure_ascii=False).replace("</", "<\\/")
# tên bộ giáp dạng ngắn cho ô [data-set]: "Bộ Rồng" → "Bộ Giao Long" thành "Rồng" → "Giao Long"
sets_alt = json.dumps({k[3:]: v[0][3:] for k, v in _alt["groups"].get("Tên bộ giáp", {}).items() if k.startswith("Bộ ") and v[0].startswith("Bộ ")},
                      ensure_ascii=False).replace("</", "<\\/")
# ---------- Thế giới (DECISIONS "Bản đồ đẹp hơn", "Động Bí Ẩn"): thời tiết, bản đồ mới, Thương Nhân, Động Bí Ẩn ----------
WX = R["weather"]
WXN = {"clear": "☀️ Quang", "rain": "🌧️ Mưa", "storm": "⛈️ Giông", "fog": "🌫️ Sương", "snow": "❄️ Tuyết", "blizzard": "🌨️ Bão tuyết",
       "leaves": "🍂 Lá bay", "dust": "💨 Gió cát", "embers": "🔥 Tàn lửa"}
REGN = {"village": "Làng (và bản đồ nền cỏ)", "lake": "Biển Long Vương", "forest": "Rừng", "swamp": "Đầm lầy", "mountain": "Núi",
        "graveyard": "Nghĩa địa", "camp": "Trại", "lair": "Hang"}
ELN = R["elements"]["names"]
ELI = R["elements"]["icons"]
wx_bonus = "".join(f"<tr><td>{WXN.get(k, k)}</td><td>{ELI.get(v['element'], '')} {E(ELN.get(v['element'], v['element']))}</td><td class=n>+{pct(v['pct'])}</td></tr>"
                   for k, v in WX["bonus"].items())
def _wx_region(opts):
    tot = sum(w for _, w in opts)
    return ", ".join(f"{WXN.get(k, k)} {pct(w / tot)}" for k, w in opts)
wx_regions = "".join(f"<tr><td>{E(REGN.get(r, r))}</td><td>{_wx_region(o)}</td></tr>" for r, o in WX["regions"].items())
vn_maps = [m for m in LIB["maps"] if m["id"].startswith("vn_")]
vn_rows = "".join(
    f"<tr><td><b>{E(m['name'])}</b></td><td class=n>{(str(m['min']) + '–' + str(m['max'])) if m['monsters'] else ('cần cấp ' + str(m['min']) if m['min'] else '—')}</td>"
    f"<td>{E(', '.join(MAPN.get(t, t) for t in m['to'] if t in MAPN))}</td><td>{E(', '.join(MON[k]['name'] for k in m['monsters'] if k in MON)) or 'không có quái'}</td></tr>"
    for m in sorted(vn_maps, key=lambda x: x["min"] or 0))
TRD = R["trader"]
trader_rows = "".join(f"<tr><td>{E(IT.get(o['item'], {}).get('name', o['item']))}{' ×' + str(o['n']) if o['n'] > 1 else ''}</td><td class=n>{n(o['price'])}</td><td class=n>{o['limit']}</td></tr>" for o in TRD["offers"])
SEC = R["secret"]
_side = json.load(open(os.path.join(os.path.dirname(__file__), "../../priv/game_data/side.json"), encoding="utf-8"))["SIDE_MONSTERS"]
_boss = next((m for m in _side if m["id"] == SEC["boss"]), {"name": SEC["boss"], "level": "?"})
secret_li = "".join(f"<li>{x}</li>" for x in [
    f"Cổng: <b>Khe Đá Phát Sáng</b> sau bức tường Đền Cổ Trên Núi. Không dịch chuyển tới được, không có trong Thư viện / Chọn map.",
    f"Chỉ mở ban đêm (20–5 giờ), khoảng <b>{pct(SEC['open_chance'])}</b> số đêm (hỏi Lão Từ Giữ Đền). Cần cấp <b>38</b>. Quản trị mở / đóng được.",
    f"Người đầu tiên vào mỗi đêm được báo cả server và khắc tên lên Bia Động Bí Ẩn.",
    f"Trùm đêm <b>{E(_boss['name'])}</b> (cấp {_boss['level']}): thức giấc một lần mỗi đêm mở, lúc ngẫu nhiên {SEC['boss_from_h']}–{SEC['boss_to_h']} giờ, báo cả server. Hạ được: chắc chắn 1 ngọc, thêm "
    + ", ".join(f"{n} {E(IT.get(k, {}).get('name', k))}" for k, n in SEC["boss_items"].items()) + ", tên lên Bia.",
    f"Quái Tinh Anh (viền tím): {pct(SEC['elite_chance'])} quái trong động, chỉ số ×{n(SEC['elite_mult'])}, vàng / kinh nghiệm ×{n(SEC['elite_reward'])}, tỉ lệ rơi ngọc ×{n(SEC['elite_jewel_mult'])}.",
    f"{SEC['warn_min']} phút trước 5 giờ sáng đá bắt đầu rơi; 5 giờ động sụp, ai còn trong động bị đưa ra Đền Cổ (không mất gì).",
    f"Thành tựu: <b>Kẻ Đi Đêm</b> (vào động {SEC['night_walker']} đêm khác nhau), <b>Diệt Thạch Long</b> (hạ trùm đêm).",
])
# ---------- Kỹ năng quái theo hệ, kháng hệ (DECISIONS "Quái dùng kỹ năng theo hệ") ----------
MS = R["monster_skills"]
EFN = {"burn": "bỏng", "poison": "độc", "weaken": "suy yếu", "stun": "choáng"}
def _ms_desc(k):
    out = []
    if k.get("mult"):
        out.append(f"× {n(k['mult'])} công" + (f" ({k['hits']} đòn)" if k.get("hits") else ""))
    e = k.get("effect")
    if e:
        if e["id"] == "stun":
            out.append(f"{pct(e.get('chance', 1))} choáng 1 lượt")
        elif e["id"] == "weaken":
            out.append(f"suy yếu −{pct(e['power'])} công {e['turns']} lượt")
        else:
            out.append(f"{EFN.get(e['id'], e['id'])} {e['turns']} lượt ({pct(e['power'])} công quái mỗi lượt)")
    if k.get("drain"):
        out.append(f"hồi {pct(k['drain'])} sát thương gây ra")
    if k.get("heal"):
        out.append(f"hồi {pct(k['heal'])} máu tối đa")
    if k.get("self"):
        sf = k["self"]
        out.append(("giảm " if sf["id"] == "stone" else "né thêm ") + pct(sf["power"]) + (" sát thương nhận" if sf["id"] == "stone" else " đòn thường") + f" {sf['turns']} lượt")
    return ", ".join(out)
ms_rows = "".join(
    f"<tr><td>{ELI.get(el, '')} {E(ELN.get(el, el))}</td>" + "".join(f"<td><b>{E(k['name'])}</b><br><span class=small>{_ms_desc(k)}</span></td>" for k in ks) + "</tr>"
    for el, ks in MS["by_element"].items())
TIERN = {"normal": f"Quái thường (cấp {MS['min_level']}+)", "elite": "Tinh Anh, Bóng Đêm, quái vàng", "boss": "Trùm (giữ chiêu đặc biệt cũ)", "lord": "Chúa tể vùng chuyển sinh"}
ms_tiers = "".join(f"<tr><td>{TIERN[t]}</td><td class=n>{MS['tiers'][t]['count']}</td><td class=n>{pct(MS['tiers'][t]['chance'])}</td></tr>" for t in ("normal", "elite", "boss", "lord") if t in MS["tiers"])
LS = MS["lord_special"]
lord_li = ", ".join(f"{ELI.get(el, '')} {E(nm)}" for el, nm in LS["names"].items())
RS = MS["resist"]
res_rows = "".join(f"<tr><td>{E(IT[i]['name'])}</td><td>{ELI.get(el, '')} {E(ELN.get(el, el))}</td></tr>" for i, el in RS["items"].items() if i in IT)
MSKILL_HTML = f"""<h3>Quái dùng kỹ năng theo hệ</h3>
  <p>Quái dùng kỹ năng theo nguyên tố của mình (đánh quái; đồ sát, Võ Đường không áp). Kỹ năng luôn trúng, hồi chiêu {MS['cooldown']} lượt; thời tiết cùng hệ cộng như kỹ năng người. Quái dưới cấp {MS['min_level']} chỉ đánh thường.</p>
  <div class="scroll"><table><thead><tr><th>Hệ</th><th>Kỹ năng 1</th><th>Kỹ năng 2</th></tr></thead><tbody>{ms_rows}</tbody></table></div>
  <div class="grid2"><div class="scroll"><table><thead><tr><th>Loại quái</th><th>Số kỹ năng</th><th>Tỉ lệ dùng / lượt</th></tr></thead><tbody>{ms_tiers}</tbody></table></div>
  <div><p class="note">{f"Chúa tể vùng chuyển sinh có thêm chiêu riêng mỗi {LS['every']} lượt (× {n(LS['mult'])} công): {lord_li}." if LS['every'] > 0 else "Chúa tể vùng chuyển sinh dùng 2 kỹ năng của hệ (tỉ lệ thấp hơn quái thường vì chỉ số chúa tể vốn rất cao), không thêm chiêu riêng."} Trùm vùng giữ chiêu đặc biệt cũ.</p></div></div>
  <h3>Kháng hệ (nhẫn, dây chuyền kiểu MU)</h3>
  <p>Mỗi món đang mặc (có tác dụng) kháng {pct(RS['base'])} + {pct(RS['per_up'])} mỗi cấp ép (+11: {pct(RS['base'] + 11 * RS['per_up'])}); nhiều món cùng hệ cộng dồn, tối đa {pct(RS['max'])}. Kháng giảm sát thương kỹ năng quái cùng hệ đúng tỉ lệ đó và cũng là tỉ lệ kháng hiệu ứng xấu (bỏng, độc, suy yếu, choáng) của kỹ năng đó. Như MU: Độc → Bóng Tối, Nước → Ánh Sáng; Nhẫn Phép không có kháng.</p>
  <div class="scroll"><table><thead><tr><th>Món</th><th>Kháng hệ</th></tr></thead><tbody>{res_rows}</tbody></table></div>
"""
WORLD_HTML = f"""<h3>Thời tiết</h3>
  <p>Đổi mỗi {WX['slot_min']} phút (giờ Việt Nam), cả server thấy như nhau; biểu tượng cạnh tên bản đồ. Đánh quái (không tính đánh người): kỹ năng cùng hệ với thời tiết gây thêm sát thương.</p>
  <div class="grid2"><div class="scroll"><table><thead><tr><th>Thời tiết</th><th>Hệ được cộng</th><th>Cộng</th></tr></thead><tbody>{wx_bonus}</tbody></table></div>
  <div class="scroll"><table><thead><tr><th>Vùng</th><th>Thời tiết (tỉ lệ mỗi giờ)</th></tr></thead><tbody>{wx_regions}</tbody></table></div></div>
  <h3>Bản đồ mang chất Việt</h3>
  <div class="scroll"><table><thead><tr><th>Bản đồ</th><th>Cấp quái</th><th>Nối với</th><th>Quái</th></tr></thead><tbody>{vn_rows}</tbody></table></div>
  <p class="note">Ruộng Bậc Thang và Đồng Bằng Sông Nước là bản đồ lớn 50×35. Làng Chài, Chợ Nổi, Đồng Bằng câu cá được (bảng cá vùng sâu).</p>
  <h3>Thương Nhân Phương Xa (Chợ Nổi)</h3>
  <p>Mỗi ngày bày {TRD['show']} trong {len(TRD['offers'])} món (đổi theo ngày), mỗi món mua tối đa vài lần mỗi ngày.</p>
  <div class="scroll"><table><thead><tr><th>Món</th><th>Giá (vàng)</th><th>Lần / ngày</th></tr></thead><tbody>{trader_rows}</tbody></table></div>
  <h3>Động Bí Ẩn</h3><ul>{secret_li}</ul>
  {MSKILL_HTML}"""
# kỹ năng thú (DECISIONS "Kỹ năng thú: Hắc Long Hỏa Chưởng") và Võ Đường (DECISIONS "Võ Đường: phòng riêng, luật đồ sát")
PS = R['pet_skill']; PSK = PS['skill']
_pet_name = next((x['name'] for x in (D['pets'] if isinstance(D['pets'], list) else D['pets'].values()) if isinstance(x, dict) and x.get('id') == PS['pet']), PS['pet'])
PETSKILL_HTML = (f"<h3>🐉 Kỹ năng thú: {PSK['name']}</h3><p>Đang <b>dắt {_pet_name}</b> thì mọi lớp có thêm kỹ năng này (chưa tự chọn bộ thì tự vào bộ). "
  f"Hệ Lửa, sát thương ×{n(PSK['mult'])} (mặc định; quản trị chỉnh {n(PS['mult_min'])}–{n(PS['mult_max'])}) chia {PSK['hits']} đòn, {PSK['mp']} MP gốc (tăng theo cấp như mọi kỹ năng), "
  f"<b>không hồi chiêu</b>. Hiệu ứng: ấn lửa vàng dưới đối thủ, {PSK['hits']} chưởng lửa giáng xuống, chưởng cuối dựng cột lửa. "
  f"Bỏ dắt thì kỹ năng mất khỏi bộ kỹ năng, combo ⚡ Đánh nhanh, Tự đánh; dắt lại thì có lại.</p>")
TR = R['training']
TRAINING_HTML = (f"<p>Võ Sư ở Làng → <b>Vào Võ Đường</b> (từ cấp {TR['min_level']}): phòng tập riêng mỗi người, 4 hình nhân Kiếm Sĩ / Phù Thủy / Tiên Nữ / Đấu Sĩ đứng như nhân vật mặc đồ và một bao cát. "
  f"Cài từng hình nhân ở Võ Sư trong phòng: mốc chuyển sinh CS 0–{TR['max_k']} (mặc định; quản trị mở tới {TR['max_k_limit']}), mức đầu tư, có đánh lại hay không. "
  "Chạm hình nhân là đánh: bật ⚡ Đánh nhanh thì đánh từ tầm cánh ngay trên bản đồ, tắt thì lại sát bên vào màn trận.</p><ul>"
  "<li><b>Điển hình</b>: đồ của người chơi thật vừa đạt mốc đó. <b>Chăm</b>: ép +7, 2 dòng Excellent, May mắn, cánh 2 +3, tháp ≥ 80. "
  f"<b>Tối đa</b>: mọi món +11 đủ 6 dòng Excellent và dòng cộng thêm tối đa, May mắn (vũ khí, giáp, 2 nhẫn, dây chuyền, cánh 3), thú {_pet_name} cấp tối đa, tháp 100, thông thạo tối đa. Quá CS 10: đồ như mốc 10, điểm cộng theo số lần chuyển sinh.</li>"
  "<li><b>Luật đồ sát</b>: hệ số lớp theo chuyển sinh như đánh người, đòn mở màn giảm; hình nhân dùng kỹ năng, buff, thú, bình như người.</li>"
  "<li><b>Không mất, không được</b>: vào trận đầy máu; xong trận mọi thứ trở lại như trước (máu, MP, bình, vàng), không chết, không có kinh nghiệm / vàng / đồ. Bảng kết quả: số lượt, sát thương / lượt, đòn lớn nhất, tỉ lệ trúng, chí mạng, sát thương nhận.</li>"
  "<li>Bao cát không đánh lại, máu rất nhiều (thủ theo mốc). Võ Sư trong phòng còn có <b>Bản sao mình</b> và <b>Bản sao người khác</b>: gõ tên tìm nhân vật bất kỳ (họ không cần online), 🥋 Đánh là đánh bản sao người đó (đồ, kỹ năng, thú, bình như họ), không thưởng, không tính điểm. Hồ sơ người chơi có nút 🥋 Đánh bản sao. Ra Làng bằng cổng phía nam.</li></ul>")
# Tiến Lên (DECISIONS "Tiến Lên: cóng, chặt heo người đã tới, bỏ chạy, cửa hàng", "Tiến Lên: mặt bàn do quản trị đặt")
TLR = R['tienlen']
_back_rows = "".join(f"<tr><td>{b['icon']} {b['name']}</td><td class=\"num\">{('Có sẵn, mặc định' if b.get('default') else 'Có sẵn') if b['price'] == 0 else n(b['price']) + ' vàng'}</td></tr>" for b in D['tl_backs'])
TIENLEN_HTML = (
    "<p><b>Menu → Sòng bài</b> (nút chỉ hiện khi quản trị mở sòng; mặc định đóng), tab 🃏 Tiến Lên: 2–4 người; chat bàn, biểu cảm, ném đồ (bay từ ghế người ném sang người nhận), ván đã chơi + xem lại, cược bằng vàng Hắc Long (S = mức cược mỗi bàn, tối đa "
    f"{n(TLR['stake_max'])}); cần ít nhất {TLR['min_balance_mult']}×S vàng mới được chia bài. Bàn có máy chơi chỉ cược 0.</p><ul>"
    "<li><b>Tiền hạng</b>: 4 người: Bét → Nhất S, Ba → Nhì ½S; 3 hoặc 2 người: Bét → Nhất S.</li>"
    "<li><b>Tới trắng</b>: mọi người khác trả 2×S cho người tới trắng, ván đó không tính gì khác.</li>"
    "<li><b>Chặt heo / chặt chồng</b>: 2♠/2♣ = 1×S, 2♦/2♥ = 2×S, chặt chồng nhân lên; người bị chặt cuối trả người chặt cuối. "
    "<b>Người đã tới (hết bài)</b> thì không trả tiền chặt.</li>"
    "<li><b>Thối heo</b>: người cuối còn bài trả 1×S mỗi 2 đen, 2×S mỗi 2 đỏ cho người xếp ngay trên.</li>"
    "<li><b>Cóng</b> (nhốt 13 lá): người cuối còn nguyên 13 lá trả thêm 1×S cho Nhất.</li>"
    "<li><b>Bỏ chạy / mất kết nối quá 60 giây</b>: bị loại khỏi ván, xếp bét, trả tiền hạng khi ván xong.</li>"
    "<li>Thiếu vàng: trả tối đa số đang có, chia theo tỉ lệ cho người được nhận.</li></ul>"
    "<p><b>Bàn như thật</b>: bàn bầu dục, 4 ghế quanh bàn (mình ở dưới), mặt sau bài xòe theo số lá; chia bài theo vòng, lá bay "
    "từ ghế vào giữa khi đánh (chặt xoay mạnh + bàn rung); các bộ đã đánh trong vòng chồng lệch giữa bàn; hết ván bài còn lại "
    "của mọi người lật lên; tới trắng lật bài ở giữa bàn.</p>"
    "<h3>Cửa hàng sòng bài (mặt sau lá bài, dùng chung Tiến Lên + Xì Dách)</h3><p>Tab 🛍 ở sảnh sòng (dải tab Tiến Lên / Xì Dách / Bầu Cua / 🛍); "
    "người cùng bàn đều thấy; chỉ là hình, có biểu tượng giữa lá. Ai cũng có sẵn <b>Heo đất</b> (mặc định) và Cổ điển. Giá = giá gốc × "
    f"{n(TLR['shop_price_mult'])}.</p><div class=\"scroll\"><table><thead><tr><th>Mặt sau</th><th>Giá</th></tr></thead><tbody>{_back_rows}</tbody></table></div>"
    f"<p><b>Mặt bàn</b> không bán: quản trị chọn một mặt bàn chung cho mọi bàn Tiến Lên và Xì Dách ({', '.join(t['icon'] + ' ' + t['name'] for t in D['tl_tables'])}). "
    "Góc trên có nút 🖥 / ☀️ / 🌙 đổi giao diện Theo máy / Sáng / Tối (lưu ở máy). Tới lượt mình: dải \"🎯 Tới lượt bạn!\", ghế sáng, thanh thời gian, kêu + rung.</p>"
    "<p><b>Tiền trên ghế</b> (cả 3 trò): biểu tượng và số cùng một hàng, viết tắt làm tròn 2 số lẻ: 950 · 100.38k · 1.15M · 2.5B; giữ ngón / rê chuột để xem số đầy đủ.</p>"
)
# Xì Dách (DECISIONS "Xì Dách: luật", "Xì Dách: bàn, nhà cái, tiền" và các mục sau)
XDR = R['xidach']
XIDACH_HTML = (
    f"<p>Menu → Sòng bài → tab 🂡 Xì Dách: 2–{XDR['max_seats']} người (1 nhà cái + tối đa {XDR['max_seats'] - 1} nhà con), "
    f"1 bộ 52 lá, cược S mỗi nhà con (tối đa {n(XDR['stake_max'])}). Nhà con cần {XDR['min_balance_mult']}×S vàng; nhà cái cần "
    f"{XDR['min_balance_mult']}×S × số nhà con. Bàn có máy chơi chỉ cược 0.</p><ul>"
    "<li><b>Điểm</b>: 2–10 theo số, J/Q/K = 10; Át = 1, 10 hoặc 11 (từ 4 lá Át chỉ tính 1).</li>"
    "<li><b>Lật ngay lúc chia</b>: Xì bàng (2 Át) ăn ×2 &gt; Xì dách (Át + 10/J/Q/K) ăn ×1. Cái có bài đặc biệt thì xử cả bàn ngay.</li>"
    "<li><b>Nhà con</b> rút tối đa 5 lá. Dưới 16 (non) mà <b>dằn</b> (2 lá) / <b>dừng</b> (từ 3 lá) thì thua ×2. "
    "Quắc (trên 21) thua ×1, trên 27 thua ×2; nhà cái cũng quắc thì hòa.</li>"
    "<li><b>Ngũ linh</b> (5 lá ≤ 21) thắng ×1, không tự lật; gặp cái ngũ linh thì ít điểm hơn thắng.</li>"
    "<li><b>Nhà cái xét bài</b>: 2 lá đủ 15, từ 3 lá đủ 16 mới được xét (từng người hoặc xét hết); kết quả tính ngay lúc xét, "
    "cái rút thêm sau đó không đổi kết quả đã xét. Cái quắc thì nhà con chưa quắc thắng ×1; bài thường so điểm, bằng nhau hòa.</li>"
    f"<li><b>Thời gian</b>: nhà con {XDR['turn_ms'] // 1000} giây mỗi lượt; nhà cái {XDR['dealer_turn_ms'] // 1000} giây + "
    f"{XDR['dealer_per_player_ms'] // 1000} giây mỗi nhà con chưa xét (tối đa {XDR['dealer_turn_max_ms'] // 1000}), tính lại sau mỗi lần rút / xét. "
    "Hết giờ: nhà con non thì rút, đủ thì dằn; cái chưa đủ điểm thì rút, đủ thì xét hết.</li>"
    f"<li><b>Mất kết nối / ra app khác</b>: vào lại trong {XDR['disconnect_ms'] // 1000} giây vẫn còn trong ván (tự ngồi lại, kể cả khi tải lại trang); "
    "quá thì nhà con thua ×1, nhà cái thì mọi nhà con chưa xét thắng ×1. Bấm Rời bàn giữa ván cũng vậy.</li></ul>"
    "<h3>Nhà cái, chủ phòng</h3><p>Người mở bàn chọn <b>Tôi làm cái</b> (cố định) hoặc <b>Xoay vòng</b> (mỗi ván người ngồi sau cái "
    "ván trước làm cái). Giữa hai ván chủ phòng bấm 🔄 Cái xoay vòng hoặc 🎩 Đề xuất làm cái; người được đề xuất bấm Đồng ý thì "
    "làm cái cố định và <b>nhận luôn chủ phòng</b>. Chủ phòng: chia bài, + Máy dễ / + Máy thường, 🔒 Ẩn khỏi sảnh, 👥 Mời bạn, đổi mức cược.</p>"
    "<h3>Bàn, vui</h3><p>Như Tiến Lên: 🔊 âm thanh, chat bàn, biểu cảm, ném đồ, 📜 ván đã chơi (bài + kết quả cả bàn). "
    "Bàn bầu dục, bộ bài úp giữa bàn, người chơi ngồi quanh (mình ở dưới); lá bay từ bộ bài khi chia / rút; "
    "tem Thắng / Thua / Hòa khi bị xét; tiền +/- nổi trên ghế. <b>Khoe bài</b>: chọn lá của mình rồi khoe cho cả bàn (không đổi kết quả). "
    "Quản trị ngồi bàn có 👁 xem bài cả bàn, ⛔ đóng bàn (ván đang chơi hủy, không trả tiền).</p>"
)
# Bầu Cua Tôm Cá (DECISIONS "Bầu Cua Tôm Cá" và các mục sau)
BCR = R['baucua']
BAUCUA_HTML = (
    "<p>Menu → Sòng bài → tab 🦀 Bầu Cua. Quản trị mở: <b>Tự động theo lịch Tết</b> / Mở / Đóng. Mở bàn là làm nhà cái; tối đa "
    f"{BCR['max_seats']} người. Bàn <b>cược vàng</b> (chỉ người thật) hoặc <b>chơi vui</b> (xu ảo, mỗi người {n(BCR['fun_start'])} xu, có máy chơi; hết xu xin lại được).</p><ul>"
    "<li><b>Luật</b>: 3 hột, mỗi hột 6 mặt (bầu, cua, tôm, cá, gà, nai). Ô ra 1 / 2 / 3 hột ăn 1 / 2 / 3 lần tiền đặt; không ra thì mất tiền đặt cho nhà cái. Đặt nhiều ô được, mỗi ô tính riêng.</li>"
    f"<li><b>Giới hạn mỗi người mỗi ô</b>: cược vàng {n(BCR['cell_min'])}–{n(BCR['cell_max'])} (chip {', '.join(n(c) for c in BCR['chips'])}); "
    f"chơi vui {n(BCR['fun_cell_min'])}–{n(BCR['fun_cell_max'])} xu. Nhà cái phải đủ tiền cho 3 × tổng tiền ô bị đặt nhiều nhất.</li>"
    f"<li><b>Một ván</b>: nhà cái bấm <b>🥣 Lắc</b> trước (bát úp) → mọi người đặt rồi bấm <b>✅ Sẵn sàng</b> (không đặt / bỏ cược thêm được); "
    f"hết {BCR['bet_ms'] // 1000} giây ai chưa bấm cũng tự sẵn sàng, kể cả chưa đặt → cả bàn sẵn sàng thì nhà cái <b>🔓 Mở bát</b> "
    f"({BCR['open_ms'] // 1000} giây không bấm thì tự mở) → nhà cái bấm Lắc ván mới.</li>"
    "<li><b>Mở hé bát</b>: bát hé dần, hột lộ từng con (“lên lên!”); đủ 3 hột mới sáng ô thắng, hiện ăn / thua.</li>"
    "<li><b>Nhà cái</b>: cố định hoặc xoay vòng (mở bát xong chuyển cái cho người thật kế tiếp; máy không làm cái). Giữa hai ván nhà cái "
    "bấm 🎩 <b>Đề xuất làm cái</b> (bán cái); người được mời bấm Đồng ý mới đổi. Nhà cái rời trước khi mở bát thì bỏ ván, chưa ai mất gì.</li>"
    f"<li>Mất kết nối: vào lại trong {BCR['disconnect_ms'] // 1000} giây vẫn ngồi bàn. Bàn vàng trả một lần mỗi ván (nhật ký vàng ref BAUCUA).</li></ul>"
    "<p>📜 <b>Ván đã chơi</b>: 30 ván gần nhất (3 hột, tiền đặt từng ô, ăn / thua cả bàn); chỉ người đã ngồi ván đó xem được. "
    "Cửa hàng có tab 🦀 Bầu Cua. Quản trị ngồi bàn có ⛔ đóng bàn.</p>"
)
# Sòng bài chế độ Tết (DECISIONS "Sòng bài: chế độ Tết")
TR_ = R['tet']
_tet_throws = "".join(f"<tr><td>{t['emoji']} {t['name']}</td><td class=\"num\">{n(t['price'])} vàng</td><td>{t['mark']}</td></tr>" for t in TR_['throws'])
TET_HTML = (
    f"<p>Quản trị → 🧧 Sòng bài: chế độ Tết: <b>Tự động</b> (từ {TR_['auto_from']} tới {TR_['auto_to']}, giờ Việt Nam: 23 tháng Chạp → mùng 10) "
    f"/ Bật ngay / Tắt, chọn được từ ngày / tới ngày và mùng 1 (giao thừa). Dùng cho cả Tiến Lên, Xì Dách, Bầu Cua ({TR_['year_name']}). "
    "Cùng ô quản trị có <b>🎴 Sòng bài: Mở / Đóng</b> (nút Sòng bài trong Menu) và <b>🦀 Bầu Cua</b>.</p><ul>"
    "<li><b>Giao diện</b>: sòng màu đỏ son viền vàng (giao diện sáng: hồng điều), dải chúc chạy chữ, câu đối hai bên "
    f"(“{TR_['couplet'][0]}” / “{TR_['couplet'][1]}”, màn rộng), đèn lồng, hoa mai / đào rơi (nút 🌸 tắt được). Mặt bàn mặc định tự thành "
    "Chiếu hoa ngày Tết.</li>"
    "<li><b>Các mục bật / tắt riêng</b>: Làng trang trí Tết + NPC chào Tết; đếm ngược + pháo hoa giao thừa (có nút bắn thử); máy chơi nói câu Tết (Tiến Lên, Xì Dách, Bầu Cua).</li>"
    f"<li><b>Biểu cảm, câu chat</b> thêm {' '.join(TR_['reactions'])}; câu chúc: {', '.join(TR_['phrases'][:3])}…</li>"
    "<li><b>Hiệu ứng</b> (chỉ hình / tiếng): tới trắng, ăn lớn → pháo hoa + pháo giấy + trống lân; chặt heo → heo đất vỡ, xu văng; "
    "xì bàng / xì dách / ngũ linh thắng → bao lì xì bung, “Phát tài!”; chia bài có vệt hoa mai.</li></ul>"
    f"<h3>Đồ ném Tết</h3><div class=\"scroll\"><table><thead><tr><th>Món</th><th>Giá</th><th>Dấu trên ghế</th></tr></thead><tbody>{_tet_throws}</tbody></table></div>"
    "<h3>Lì xì thật trong ván</h3><p>Bấm ghế người chơi khác (người thật) → 🧧 Lì xì "
    f"{' / '.join(n(a) for a in TR_['lixi']['amounts'])} vàng → xác nhận: người gửi mất, người nhận được ngay, cả bàn thấy bao lì xì bay sang. "
    f"Mỗi ngày gửi tối đa {n(TR_['lixi']['daily_send_max'])}, nhận tối đa {n(TR_['lixi']['daily_receive_max'])}; "
    f"{TR_['lixi']['cooldown_ms'] // 1000} giây một lần. Chỉ lúc Tết.</p>"
)
# Lô tô (DECISIONS "Lô tô" và các mục sau; RULES.loto, loto.json)
LTR = R['loto']
_calls = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "priv", "game_data", "loto.json"), encoding="utf-8"))["LOTO_CALLS"]
_ncalls = sum(1 for k in _calls if str(k).isdigit())
LOTO_HTML = (
    "<p>Menu → Sòng bài → tab 🎱 Lô tô (trò thứ tư). Quản trị mở như Bầu Cua: <b>Tự động theo lịch Tết</b> / Mở / Đóng. "
    f"Tối đa {LTR['max_seats']} người mỗi bàn, {LTR['max_rooms']} bàn. Bàn <b>cược vàng</b> (giá tờ {' / '.join(n(x) for x in LTR['prices'])}) "
    f"hoặc <b>chơi vui</b> (xu ảo {n(LTR['fun_start'])}, giá tờ {' / '.join(n(x) for x in LTR['fun_prices'])}; có máy chơi).</p><ul>"
    "<li><b>Tờ dò</b>: 9 hàng × 9 cột, mỗi hàng 5 số; cột 1: 1–9, cột 2: 10–19 … cột 9: 80–90; mỗi cột tăng dần từ trên xuống.</li>"
    "<li><b>Kinh</b> = đủ 5 số một hàng ngang; <b>Chờ</b> = hàng thiếu đúng 1 số (hiện ở dải ⏳ Chờ và nhãn trên ghế). "
    "Chỉ người kinh đầu tiên thắng (cùng một số hô thì chia đều).</li>"
    f"<li><b>Một ván</b>: chủ bàn Mở bán ({LTR['sell_ms'] // 1000} giây) → mỗi người mua 0–{LTR['max_tickets']} tờ, Sẵn sàng → "
    f"hô mỗi {LTR['call_ms'] // 1000} giây một số (1–90) kèm câu hô → có người kinh thì chờ {LTR['claim_ms'] // 1000} giây cho người dò tay cùng kinh → kết quả.</li>"
    "<li><b>Tự dò</b> (mặc định): máy kinh hộ ngay. <b>Dò tay</b>: tự bấm ô, bấm KINH!; server kiểm theo số đã hô, kinh sai chỉ báo “chưa đủ”, không phạt.</li>"
    f"<li><b>Tiền</b>: người thua mất tiền tờ; {pct(LTR['house_cut'])} vào hệ thống, còn lại chia đều cho người kinh; tiền tờ của người kinh giữ nguyên.</li>"
    f"<li><b>Mất kết nối</b>: vào lại trong {LTR['disconnect_ms'] // 1000} giây vẫn ngồi bàn. Rời lúc bán thì bỏ tờ; rời lúc hô thì tờ vẫn tự dò tới hết ván. "
    "Chủ bàn rời: người thật kế tiếp làm chủ.</li></ul>"
    f"<h3>Câu hô, lồng cầu, giọng đọc</h3><p>{_ncalls} câu hô kiểu lô tô sân khấu Sài Gòn (ván dùng 1–90), giữ tiếng Việt cả khi chơi tiếng Anh. "
    "Lồng cầu quay vẽ bằng HTML/CSS: bi màu xoay trong lồng xanh đêm, mỗi số mới lồng rung và bi số màu ngà (số đỏ) lăn ra máng. "
    "Bảng 90 số thu gọn sau nút 🔢 (nhớ theo máy). 🗣 Đọc to số vừa hô: chỉ dùng giọng tiếng Việt của máy; máy không có giọng Việt "
    "thì im và hiện cách cài (giọng tiếng Anh đọc chữ Việt sai).</p>"
    f"<p>Quản trị (thẻ 🎱 Lô tô: cài đặt) chỉnh được: giây mỗi số hô, thời gian bán, số tờ tối đa, phần nhà cái, giá tờ. "
    f"📜 Ván đã chơi: {LTR['history']} ván gần nhất.</p>"
    "<h3>Âm thanh sòng bài</h3><p>19 tiếng tổng hợp (không dùng file, bật / tắt chung ở Cài đặt): xào bài, phẩy lá khi chia, đánh lá / "
    "đập bộ lớn, gõ bàn bỏ lượt / dằn, gạt bài hết vòng, <b>chặt heo</b> (đập bàn + chiêng, heo kêu ụt ịt), <b>tới trắng</b> (pháo + kèn), "
    "<b>xì bàng</b> (mưa vàng), <b>xì dách</b>, <b>ngũ linh</b> (năm nốt đi lên), quắc (kèn xìu), phỉnh chạm nhau, tới lượt, mưa xu khi ăn, "
    "bi lăn trong lồng lô tô, chiêng khi có người kinh, mở bát Bầu Cua. Dùng ở cả 4 trò.</p>"
)

# Tứ Cực (DECISIONS "Tứ Cực: …"; RULES.poles, poles.json)
PR = R['poles']; PIV = PR['invasion']; PTB = PR['tranh_ba']; PGU = PR['guild']
_POLES = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "priv", "game_data", "poles.json"), encoding="utf-8"))["POLES"]
_LM = {m['id']: m for m in D['library']['maps']}
def _chain(dst):
    # đường ngắn nhất Làng → bản đồ cực theo cổng (Thư viện `to`)
    prev, q = {'village': None}, ['village']
    for x in q:
        for t in _LM.get(x, {}).get('to', []):
            if t in _LM and t not in prev:
                prev[t] = x; q.append(t)
    path, x = [], dst
    while x:
        path.append(x); x = prev.get(x)
    return path[::-1]
def _rw(d):
    parts = []
    if d.get('gold'): parts.append(f"{n(d['gold'])} vàng")
    if d.get('cuc_an'): parts.append(f"{d['cuc_an']} {E(IT['cuc_an']['name'])}")
    parts += [f"{v} {E(IT[k]['name'])}" for k, v in (d.get('items') or {}).items() if k in IT]
    return ", ".join(parts)
_DIRN = {'dong': ('Đông', 'cổng mép phải Làng'), 'nam': ('Nam', 'cổng mép dưới Làng'), 'tay': ('Tây', 'cổng mép trái Làng'), 'bac': ('Bắc', 'cổng mép trên Làng')}
def _beast_img(sp):
    p = f"monsters/{sp}.png"; USED.add(p)
    return f'<img class="px" src="{p}" alt="" width="48" height="48" loading="lazy" style="width:48px;height:48px;image-rendering:pixelated">'
_prow = ""
for d, (dn, gate) in _DIRN.items():
    P_ = _POLES[d]; ch = _chain(P_['map'])
    names = " → ".join(("<b>" + E(_LM[x]['name']) + "</b>") if x == P_['map'] else E(_LM[x]['name']) for x in ch[1:])
    _prow += (f"<tr><td>{_beast_img(P_['beast']['sprite'])}</td><td><b>{dn}</b> ({gate})<br><span class=\"note\">{names}</span></td>"
              f"<td>{el(P_['element'])}</td><td>{E(P_['beast']['name'])}</td><td>{E(P_['title'])}</td><td>{E(IT[P_['seal']]['name']) if P_['seal'] in IT else P_['seal']}</td></tr>")
_tien = "".join(f"<tr><td class=\"num\">CS {r['k']}</td><td class=\"num\">{n(r['m']['hp'])} / {n(r['m']['atk'])} / {n(r['m']['def'])}</td>"
                f"<td class=\"num\">{n(r['b']['hp'])} / {n(r['b']['atk'])} / {n(r['b']['def'])}</td><td class=\"num\">×{r['b']['hp'] / r['m']['hp']:.1f} máu, ×{r['b']['atk'] / r['m']['atk']:.1f} công</td></tr>"
                for r in D.get('tien_rows', []))
_PN = {d: v['name'] for d, v in _POLES.items() if isinstance(v, dict)}
_shop = "".join(f"<tr><td>{nm(IT[x['id']]) if x['id'] in IT else x['id']}</td><td class=\"num\">{x['cost']}</td><td>{'chỉ ở ' + E(_PN[x['pole']]) if x.get('pole') else 'cả 4 cực'}</td><td>{'cần đủ ' + ', '.join(E(IT[y]['name']) for y in x['needs']) if x.get('needs') else ('đổi bao nhiêu lần cũng được' if x.get('stack') else 'một lần')}</td></tr>" for x in PR['shop'])
_daily = _rw(PR['daily']) + (f"; Linh Khí bậc ≥ 3 thêm {_rw({'items': PR['daily']['items_lk3']})}" if PR['daily'].get('items_lk3') else "")
POLES_HTML = (
    "<p>Từ Làng đi bốn cổng, cấp tăng theo chiều kim đồng hồ: bản đồ thường → vùng tự do → <b>cực</b> ở cuối mỗi hướng. "
    f"Vào bản đồ cực (đi bộ hay dịch chuyển) phải <b>đang mặc cánh cấp {PR['min_wing_tier']}+</b>; ở trong cực không tháo / đổi xuống cánh thấp hơn. "
    "Vùng tự do trước cực không cần cánh. Chọn bản đồ có nhóm riêng “✦ Tứ Cực” ở cuối tab Bản đồ. Thiên Giới Hỗn Mang (cõi 10, chúa tể Hỗn Mang Chi Chủ) "
    "là vùng tự do cuối nhánh Bắc, trước Bắc Cực (không còn Trung Cực).</p>"
    "<div class=\"scroll\"><table><thead><tr><th></th><th>Hướng, đường đi</th><th>Hệ</th><th>Thần thú Hộ Cực</th><th>Danh hiệu chủ</th><th>Ấn</th></tr></thead>"
    f"<tbody>{_prow}</tbody></table></div>"
    "<p class=\"note\">Hình thần thú: Thanh Long (Redshrike, CC-BY 3.0), Chu Tước (ChasersGaming, CC0), Bạch Hổ (sư tử tuyết của Tracy, CC-BY 3.0, sơn vằn), "
    "Huyền Vũ (Snappa Kappa của crisisworks, CC-BY 4.0, tô mai đen huyền); dựng bằng <code>scripts/pole_beasts.py</code>.</p>"
    "<h3>Bản đồ cực</h3><p>Bầu trời, đất, vật cảnh vẽ riêng mỗi cực (Bắc cực quang + bão tuyết, Nam núi lửa + tàn lửa, Tây đồi cát hoàng hôn + gió cát, "
    "Đông giông sét + núi đá). Giữa là <b>Đài Canh</b> (vòng phù văn, hình nhân chủ cực hoặc thần thú), cạnh đó <b>Sứ Giả</b> và <b>Bia Ghi Danh</b> "
    "(các đời chủ cực), Đài Phúc Lành. Không có quái thường.</p>"
    "<h3>Khiêu chiến</h3><ul>"
    "<li><b>Chạm (hay đi đụng) hình nhân Đài Canh là đánh ngay trên bản đồ</b> (không mở màn trận, kể cả khi chưa bật ⚡): đi vào tầm cánh, "
    "tự đánh theo combo, hiệu ứng kỹ năng bám vào hình nhân, xong trận hiện thông báo kết quả (chế độ 🎮 Đánh tay trên bản đồ thì tự bấm cột nút; ✋ Đánh tay thì về màn trận). "
    "Lời thách của chủ cực luôn hiện như chat trên đầu hình nhân. "
    f"Cần 1 <b>{E(IT['phan_than_phu']['name'])}</b> trong túi ({n(PR['charm_price'])} vàng, mua ở <b>Sứ Giả</b>); chưa có thì game nhắc đi gặp Sứ Giả.</li>"
    "<li><b>Sứ Giả</b> giữ mọi thông tin của cực: ai đang giữ, chuỗi thắng, lượt còn lại, luật, mua bùa, thao tác chủ cực, đổi Cực Ấn, Tranh Bá, Tiên nhân "
    "(không có nút khiêu chiến).</li>"
    f"<li>Ghế trống: thần thú Hộ Cực giữ (như hình nhân Võ Đường mức “{PR['beast_mode']}” theo chuyển sinh người khiêu chiến); thắng 1 trận là lên làm chủ cực.</li>"
    f"<li>Có chủ: đánh hình nhân của chủ cực (máu đầy mỗi trận); thắng <b>{PR['win_streak']} trận liên tiếp</b> là đoạt cực, thua một trận là chuỗi về 0 "
    f"(cực đang bị chiếm đóng chỉ cần {PR['occupied_streak']}).</li>"
    f"<li>Mỗi cực {PR['tries_per_day']} lượt mỗi ngày (giờ VN); mỗi tài khoản giữ tối đa 1 cực; người vừa lên được miễn khiêu chiến {PR['shield_min']} phút.</li>"
    "<li>Trận theo luật đồ sát; xong trận máu, bình, vàng trở lại như trước rồi mới cộng thưởng: "
    f"thắng {_rw(PR['win_reward'])}, thua {_rw(PR['lose_reward'])}; <b>đoạt cực</b>: {_rw(PR['seize_chest'])} (bùa cháy thành hình nhân).</li></ul>"
    "<h3>Làm chủ cực</h3><ul>"
    f"<li>Lộc {PR['payout_hour']} giờ mỗi ngày qua thư: {_daily}; × (1 + {n(PR['linh_khi_step'])} × bậc Linh Khí) cho vàng, Cực Ấn "
    f"(Linh Khí tối đa {PR['linh_khi_max']}). Hình nhân thủ thắng: +{PR['defense_cuc_an']} Cực Ấn mỗi trận (tối đa {PR['defense_cap_day']} mỗi ngày).</li>"
    f"<li>Buff khi đánh quái: kỹ năng cùng hệ cực +{pct(PR['buff']['dmg'])} sát thương, kháng đòn kỹ năng quái cùng hệ +{pct(PR['buff']['res'])}. Tên có danh hiệu chủ cực.</li>"
    f"<li>Ai thắng hình nhân {PR['alert_streak']} trận liên tiếp thì chủ cực nhận thư “⚠ đang bị công”. 🛡 <b>Gia cố</b> ({PR['reinforce_per_day']} lần mỗi ngày): xóa chuỗi mọi người, "
    "hình nhân theo đồ hiện tại; 🔄 Cập nhật hình nhân; đặt lời thách và phó tướng.</li>"
    f"<li>Mất cực hay rời cực: <b>lộc truyền thừa</b> {_rw(PR['legacy_per_day'])} mỗi ngày đã giữ (tối đa {PR['legacy_cap_days']} ngày).</li>"
    f"<li>Bot cũng khiêu chiến (mỗi {PR['bot_every_min']} phút một trận lẻ) và giữ cực được nhưng không nhận thưởng. "
    f"<b>Giờ tranh cực</b> mỗi ngày {', '.join(PR['bot_waves']['times'])} (giờ VN): mỗi cực tối đa {PR['bot_waves']['per_pole']} bot (cánh cấp {PR['min_wing_tier']}, đã chuyển sinh) "
    f"(không tính bot đang giữ cực) bay / đi tới bản đồ cực, đứng cạnh Đài Canh mới đánh liền một chuỗi tới khi thua / đoạt cực (đứng lại {PR['bot_waves']['linger_s'] // 60} phút; quá {PR['bot_waves']['visit_s'] // 60} phút chưa tới thì vẫn đánh),"
    " tranh cả thần thú, chủ cực người thật lẫn bot khác. Lúc Tiên nhân xâm chiếm, bot đủ điều kiện tự tới cực bị đánh giúp hạ quân.</li></ul>"
    "<h3>Cực Ấn riêng từng cực, đổi ở Sứ Giả</h3><p>Mỗi cực một loại: <b>Cực Ấn Đông / Nam / Tây / Bắc</b>. Thưởng ở cực nào (khiêu chiến, đoạt cực, lộc ngày, thủ thắng, lộc truyền thừa, Tiên nhân) là Cực Ấn của cực đó; Tranh Bá trả Cực Ấn của cực vô địch đang giữ. "
    "Sứ Giả cực nào chỉ nhận Cực Ấn của cực đó. Cực Ấn chung trước đây (Cực Ấn Cũ) đổi 1:1 sang Cực Ấn của cực đang đứng.</p>"
    "<div class=\"scroll\"><table><thead><tr><th>Món</th><th>Cực Ấn của cực</th><th>Ở đâu</th><th>Điều kiện</th></tr></thead>"
    f"<tbody>{_shop}</tbody></table></div><p class=\"note\">Mỗi ấn thần thú chỉ đổi ở cực của nó (mở danh hiệu “… Hộ Pháp”); gom đủ 4 ấn thì đổi Ấn Tứ Tượng ở cực nào cũng được (danh hiệu “Tứ Tượng Chí Tôn”). Chọn danh hiệu ở tab Nhân vật.</p>"
    f"<h3>🌫 Tiên nhân xâm chiếm</h3><p>{', '.join(WD[x] for x in PIV['days'])} lúc {PIV['hour']}h{PIV['minute']:02d} giờ VN, {PIV['minutes']} phút; "
    f"báo trước {PIV['warn_min']} phút (thư cho chủ cực, phó tướng). Chỉ các cực đang có chủ bị đánh: {len(PIV['waves'])} đợt "
    f"({' / '.join(str(w) for w in PIV['waves'])} con), hạ hết đợt này mới ra đợt sau, cuối cùng <b>Tiên Tôn</b> giáng xuống. Ai cũng tới giúp được.</p><ul>"
    f"<li>Hạ hết: Linh Khí +1, <b>cả hướng +{pct(PIV['exp_pct'])} kinh nghiệm {PIV['exp_hours']} giờ</b>; chủ cực {_rw(PIV['holder_reward'])}, phó tướng {_rw(PIV['deputy_reward'])}, "
    f"mỗi người góp sức {_rw(PIV['helper_reward'])}; top {PIV['top_n']} người hạ nhiều nhất thêm {_rw(PIV['top_reward'])} (Tiên Tôn tính {PIV['boss_points']} điểm).</li>"
    f"<li>Hết giờ chưa xong: cực bị <b>chiếm đóng {PIV['occupy_hours']} giờ</b> (không lộc ngày, khiêu chiến chỉ cần {PR['occupied_streak']} trận liên tiếp).</li>"
    "<li>Quân mạnh theo chuyển sinh người đánh. Tiên Tôn tăng cùng công thức với lính nên ở mọi mức luôn mạnh hơn hẳn (đòn Tiên Ấn mỗi 3 lượt):</li></ul>"
    "<div class=\"scroll\"><table><thead><tr><th>Người đánh</th><th>Lính Tiên nhân (máu / công / thủ)</th><th>Tiên Tôn (máu / công / thủ)</th><th>Tiên Tôn so với lính</th></tr></thead>"
    f"<tbody>{_tien}</tbody></table></div>"
    f"<h3>🏆 Tranh Bá</h3><p>{WD[PTB['day']]} {PTB['hour']}h{PTB['minute']:02d} giờ VN, cần ít nhất 2 cực có chủ: hình nhân các chủ cực đánh vòng tròn, mỗi cặp "
    f"{PTB['rounds']} trận mỗi bên ra đòn trước (mô phỏng luật đồ sát thật). Thắng nhiều nhất là <b>“{E(PTB['title'])}”</b> {PTB['days']} ngày (hiện trên tên), "
    f"người thật nhận {_rw(PTB['reward'])}. Hòa: ai thắng đối đầu, rồi ai giữ cực lâu hơn.</p>"
    f"<h3>Bang Tứ Tượng</h3><p>Bang có thành viên giữ từ {PGU['min_poles']} cực trở lên: cả bang “Tứ Tượng hội tụ”, +{pct(PGU['xp'])} kinh nghiệm khi đánh quái.</p>"
    "<h3>Mượn sức hình nhân</h3><p>Lúc Tiên nhân xâm chiếm, chủ cực đứng ở bản đồ cực bất kỳ gặp Sứ Giả chọn <b>💪 Dùng sức hình nhân</b> (toàn bộ chỉ số hình nhân cực mình: cấp, chuyển sinh, điểm, đồ đang mặc, kỹ năng, thú) hoặc giữ sức hiện tại. "
    "Hết Tiên nhân hoặc rời bản đồ cực thì tự trả; trong lúc mượn không đổi đồ, cộng điểm, chuyển sinh, giao dịch được; kinh nghiệm kiếm được cộng cho nhân vật thật.</p>"
    "<h3>Quản trị</h3><p>Thẻ ✦ Tứ Cực (cạnh thẻ Sự kiện): 🌫 Tiên nhân xâm chiếm / 🛑 Kết thúc, 🏆 Chạy Tranh Bá (cần 2 cực có chủ), từng cực “🛡 Bỏ miễn” (khiêu chiến ngay, không chờ hết miễn) và “Về thần thú” "
    "(chủ cũ vẫn nhận lộc truyền thừa). Lịch sự kiện có sẵn 2 dòng Tranh Bá, Tiên nhân.</p>"
)
# Kiểu đánh chung (DECISIONS "Kiểu đánh chung"; RULES.fight_styles, lib/hac_long/fight_styles.ex)
FS = R['fight_styles']; FSP = FS['params']
_FSN = {"world": "Cổ Long", "room": "Phòng sự kiện", "party": "Tổ đội", "solo": "Một mình"}
_FSE = [("world_boss", "🐉 Cổ Long (trùm thế giới)"), ("event_room", "😈 Quảng Trường Quỷ / 🏰 Lâu Đài Máu / Kalima"),
        ("tien_ton", "👑 Tiên Tôn (Tứ Cực)"), ("tien_nhan", "🌫 Lính Tiên nhân (Tứ Cực)"),
        ("invasion", "✨ Quái vàng Golden Invasion"), ("map", "Quái thường, trùm vùng trên bản đồ")]
_cap = FSP['room.cap_mult']
FIGHT_HTML = (
    "<p>Ba cách nhiều người đánh chung một con quái, cộng kiểu một mình. Mỗi sự kiện gán một kiểu; quản trị đổi được kiểu và số.</p>"
    "<div class=\"scroll\"><table><thead><tr><th>Kiểu</th><th>Ai vào</th><th>Máu quái</th><th>Công / thủ quái</th><th>Thưởng</th></tr></thead><tbody>"
    f"<tr><td><b>Cổ Long</b></td><td>cả server</td><td>+{n(FSP['world.hp_per_fighter'])} mỗi người mới vào trong {n(FSP['world.grow_minutes'])} phút đầu, tối đa {n(FSP['world.hp_cap'])}</td><td>cố định</td><td>theo phần sát thương; gây ≥ {pct(FSP['world.join_min_share'])} máu nhận quà tham gia</td></tr>"
    f"<tr><td><b>Phòng sự kiện</b></td><td>ai cũng vào</td><td>người vào sau +{n(FSP['room.per_player'])} × máu gốc, chỉ trong {FSP['room.grow_s']} giây đầu, "
    + (f"tối đa × {n(_cap)} máu gốc" if _cap else "không giới hạn") +
    "</td><td>theo <b>chuyển sinh cao nhất</b> trong số người đã vào</td><td>theo sự kiện</td></tr>"
    f"<tr><td><b>Tổ đội</b></td><td>cùng tổ đội</td><td>cộng theo số người</td><td>theo chuyển sinh từng người</td><td>mỗi người × {n(FSP['party.share_bonus'])} / số người</td></tr>"
    "<tr><td><b>Một mình</b></td><td>người chạm trước (quái khóa)</td><td>—</td><td>theo người đánh</td><td>một người</td></tr>"
    "</tbody></table></div>"
    "<p>Sát thương quái lên người luôn tính riêng từng người.</p>"
    "<div class=\"scroll\"><table><thead><tr><th>Sự kiện</th><th>Kiểu mặc định</th><th>Chọn được</th></tr></thead><tbody>"
    + "".join(f"<tr><td>{a}</td><td><b>{_FSN[FS['events'][k]]}</b></td><td>{', '.join(_FSN[x] for x in FS['allowed'][k])}</td></tr>" for k, a in _FSE)
    + "</tbody></table></div>"
    f"<p><b>👑 Tiên Tôn đánh chung</b>: bấm vào Tiên Tôn đang giao chiến để vào đánh cùng, không cần tổ đội. Điểm góp sức Tiên nhân theo phần sát thương "
    f"(10 % máu = 1 điểm, ít nhất 1, nhiều nhất {PIV['boss_points']}). Bot đang săn Tiên nhân cũng vào đánh chung.</p>"
    "<h3>Quản trị</h3><p>Thẻ ⚔ Kiểu đánh chung (dưới thẻ Tứ Cực): chọn kiểu cho từng sự kiện, sửa 8 thông số (có giới hạn), mục 👑 Sức Tiên nhân: hệ số máu / công / thủ riêng cho lính Tiên nhân và Tiên Tôn " f"(đang dùng: lính máu ×{n(FSP['tien.soldier_hp'])}, công ×{n(FSP['tien.soldier_atk'])}, thủ ×{n(FSP['tien.soldier_def'])}; Tiên Tôn máu ×{n(FSP['tien.boss_hp'])}, công ×{n(FSP['tien.boss_atk'])}, thủ ×{n(FSP['tien.boss_def'])}), 💾 Lưu / ↺ Về mặc định. "
    "Có hiệu lực với trận mở sau khi lưu, giữ qua khởi động lại. Thông số Phòng sự kiện áp cả phòng sự kiện thật lẫn Tiên Tôn.</p>"
)
# Bảng Tin (DECISIONS "Bảng Tin theo cấp người chơi"; RULES.daily, lib/hac_long/game/daily.ex)
DY = R['daily']; DYR = DY['reward']; DYB = DY['bonus']
_DK = [("kill", "Hạ N một loại quái ở một bản đồ săn", DY['kill']), ("map", "Hạ N quái bất kỳ ở một bản đồ săn", DY['zone']),
       ("gather", "Hái / đào N nguyên liệu có ở bản đồ săn", DY['gather']), ("fish", "Câu N con cá (hồ bất kỳ)", DY['fish'])]
DAILY_HTML = (
    f"<p>Mỗi ngày (0 giờ VN) 4 việc, cố định theo tên nhân vật và ngày. Bản đồ săn: bản đồ tới được bằng Chọn bản đồ có cấp quái cao nhất trong "
    f"[cấp − {DY['level_window'][0]}, cấp + {DY['level_window'][1]}], gần cấp nhất trước, tối đa {DY['maps']} bản; cấp vượt mọi bản đồ thì cả 10 vùng tự do (quái theo cấp người đánh).</p>"
    "<div class=\"scroll\"><table><thead><tr><th>Việc</th><th>Số lượng</th><th>Kinh nghiệm</th><th>Vàng</th></tr></thead><tbody>"
    + "".join(f"<tr><td>{d}</td><td class=\"num\">{a}–{b}</td><td class=\"num\">{pct(DYR['level_pct'][k])} một cấp</td><td>{'vàng một quái cùng cấp × ' + n(DYR['gold_kills'][k]) + (' × số con' if k in ('kill', 'map') else '')}</td></tr>" for k, d, (a, b) in _DK)
    + "</tbody></table></div>"
    f"<p>Cả 4 việc ≈ {pct(sum(DYR['level_pct'].values()))} kinh nghiệm một cấp ở mọi mốc cấp. <b>Làm đủ 4 việc</b>: +1 ngọc ({' / '.join(E(IT[j]['name']) for j in DYB['jewels'])}), "
    + ", ".join(f"{v} {E(IT[k]['name'])}" for k, v in DYB['items'].items())
    + f"; từ cấp {DYB['cuc_an_level']} hoặc đã chuyển sinh thêm {DYB['cuc_an']} Cực Ấn của một cực.</p>"
    "<p>Mỗi việc và nhiệm vụ Trưởng Làng đang làm có nút <b>📍 Đi tới</b> (dịch chuyển tới bản đồ của việc, tốn vàng như Chọn bản đồ). Tab Menu hiện số việc xong chờ nhận thưởng.</p>"
)
page = open(os.path.join(os.path.dirname(__file__), "tpl.html"), encoding="utf-8").read()
for k, v in dict(OVERVIEW=overview, TABS=tabs, PANES=panes, TIERS=trows, JEW=jrows, WINGS=wrows, WINGUP=wuprows, UPG=erows, EXC_W=exl("weapon"),
                 EXC_A=exl("armor"), ANC=anc_li, OPT=opt_li, LOOT=lrows, SLOTS=", ".join(slot_txt), STABS=stabs, SPANES=spanes,
                 CYCLE=cycle, BYLV=bylv, REALMS=rrows, LADDER=LADDER_HTML, OTHER=other, STATROWS=stat_rows, MODEROWS=mode_rows, TAKENROWS=taken_rows, PVPGEAR=PVPGEAR, PVPMATRIX=PVPMATRIX, EVMON=evmon, MONSTER=monster_line, RULELI=rule_li, GAPS=gap_note, EVROWS=ev_rows, FEST=fest, FESTSHOP=fest_shop, MAPROWS=map_rows, BOSSROWS=boss_rows, BOSSNOTE=boss_note, TOWERROWS=tower_rows, PKLI=pk_li, PKQUICK=PK_QUICK, TOOLS=TOOLS_HTML, EVVIZ=EVVIZ_HTML, PKEV=PKEV_HTML, SKY=SKY_HTML, PETROWS=pet_rows, PETSKILL=PETSKILL_HTML, TRAINING=TRAINING_HTML, TIENLEN=TIENLEN_HTML, XIDACH=XIDACH_HTML, LOTO=LOTO_HTML, POLES=POLES_HTML, FIGHTSTYLES=FIGHT_HTML, DAILY=DAILY_HTML, BAUCUA=BAUCUA_HTML, TET=TET_HTML, PETRULE=pet_rule, PETTAME=pet_tame, TWHARD=str(TW['harder_from']), TWPER=pct(TW['harder_per_floor']), TWBOSS=str(TW['boss_every']), TWELITE=n(TW['elite_mult']), TWOFF=str(TW['level_offset']), TRAVEL=f"{R['travel']['base']} + {R['travel']['per_level']} × cấp quái thấp nhất", CLASSROWS=class_rows, EVSCALE=f"<b>Sự kiện đánh chung theo phòng (kiểu MU)</b>: Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến Thành chia phòng theo số lần chuyển sinh ({_bands}); cùng phòng thì chung bản đồ, chung quái, chung máu quái. Kalima theo tổ đội. Quái mạnh theo mốc k của <b>phòng</b> (mốc cao nhất của khoảng; Kalima: người chuyển sinh nhiều nhất trong tổ đội; Vương Miện Công Thành Chiến cố định k = {R['event_scale']['crown_rebirths']}): máu và thủ × (1 + {n(R['event_scale']['hp_per_rebirth'])} × k), công × (1 + {n(R['event_scale']['atk_per_rebirth'])} × k), kinh nghiệm và vàng × (1 + {n(R['event_scale']['reward_per_rebirth'])} × k) tới k = {R['character']['max_rebirths']}; quá mốc đó vẫn mạnh thêm (máu, thủ +{pct(R['event_scale']['after']['hp'])} mỗi mốc tới ×{n(R['event_scale']['after_max']['hp'])}, công +{pct(R['event_scale']['after']['atk'])} tới ×{n(R['event_scale']['after_max']['atk'])}, thưởng +{pct(R['event_scale']['after']['reward'])} tới ×{n(R['event_scale']['after_max']['reward'])}), k tối đa {R['event_scale']['max_k']}. Người hạ quái được điểm, người cùng đánh được vàng / kinh nghiệm theo phần sát thương; Lâu Đài: người gây nhiều sát thương nhất lên trùm nhận Lông Vũ. Quái vàng, trùm thế giới và tháp không áp.", SMITH=smith_note, CHAOSROWS=chaos_rows, LINESROWS=lines_rows, LINESEX=lines_example, JEWELSRC=jewel_src, POTLV=pct(R['shop']['potion_price_per_level']), RLOOT=pct(rl['loot_per_realm']), RLOOTMAX=pct(rl['loot_max']), LUCKREAL=pct(luck_real), COSTMIN=n(UPR['cost_min_price']), COSTPCT=pct(UPR['cost_pct']),
                 SB=f"+{pct(sb['def_pct'])} thủ, +{pct(sb['atk_pct'])} công, +{sb['hp_per_tier']} máu × bậc bộ",
                 UPPCT=pct(R['upgrade']['bonus_pct']), ANNOUNCE=str(up['announce_from']), DOUBLE=str(up['double_from']),
                 LUCKUP=luck_up, LUCKMAX=pct(ls['luck_max_rate']), LUCKCRIT=pct(ls['luck_crit']), SKILLDMG=pct(ls['skill_dmg']),
                 LIFE=f"{pct(life['per_line_pct'])} công / thủ gốc của món (ít nhất +{life['per_line']}) mỗi dòng, tối đa {life['max_lines']} dòng, {pct(life['rate'])}",
                 EXCLINES=", ".join(f"{a} dòng {pct(b/sum(w for _, w in ex['lines']))}" for a, b in ex["lines"]),
                 EXCPRICE=n(ex['price_mult']), DMGRED=pct(ex['max_dmg_red']), REFL=pct(ex['max_reflect']),
                 ANCDEF=pct(anc['piece_def_pct']), ANCPRICE=n(anc['price_mult']), PERLINE=f"{pct(life['per_line_pct'])} công / thủ gốc của món (ít nhất +{life['per_line']})",
                 STRONG=pct(EL['strong']), WEAK=pct(EL['weak']), LOADOUT=str(R['tower_skills']['loadout']), MASTERY=mastery_note(),
                 RMIN=str(rl['min_level']), MAXLV=str(R['character']['max_level']),
                 # loài quái cao nhất (vùng tự do: free_mid + free_spread) và cấp yêu cầu cao nhất của đồ mặc được
                 MONLV=str(R['cs_scale']['free_mid'] + R['cs_scale']['free_spread']), ITEMLV=str(max((i.get('level') or 0) for i in IT.values() if i.get('slot') in GEAR_SLOTS)), REBIRTH=f"Tối đa {R['character']['rebirth_per_day']} lần chuyển sinh mỗi ngày. Trùm vùng và trùm đêm Động Bí Ẩn mạnh lên theo số lần chuyển sinh của người đánh (như quái sự kiện). Chuyển sinh lần n: +{R['character']['rebirth_points']} × n điểm tiềm năng, máu tối đa × (1 + {pct(R['character']['rebirth_hp_pct'])} × n) (quá {R['character']['max_rebirths']} lần mỗi lần thêm {pct(R['character']['endless_hp_pct'])}), kinh nghiệm lên cấp × (1 + {pct(R['character']['rebirth_xp_pct'])} × n); từ lần {R['character']['rebirth_lord_from'] + 1}, muốn chuyển sinh lần k + 1 phải từng hạ chúa tể vùng k. Không giới hạn: quá {R['character']['max_rebirths']} lần mỗi lần chỉ +{R['character']['endless_points']} điểm, kinh nghiệm lên cấp mỗi lần thêm {pct(R['character'].get('rebirth_xp_after', 0))}, phải hạ lại chúa tể vùng {R['character']['max_rebirths']} (tổng n − {R['character']['max_rebirths'] - 1} lần).", RSTAT=str(rl['stat_level']), RMULT=n(rl['mult_per_realm']), RXP=n(rl['xp_mult_per_realm']), RBOSS=n(rl['boss_mult']), RATK=n(rl['atk_mult_per_realm']), RLATK=n(rl['lord_atk_mult']), RMAPS=str(rl['maps_per_realm']), RSTEP=n(rl['depth_step']),
                 SELL=pct(R['shop']['sell_ratio']), NAMESALT=names_alt, SETSALT=sets_alt, WORLD=WORLD_HTML, NAMESN=str(len(json.loads(names_alt))), TURNS=str(R["slay"]["turn_s"])).items():
    page = page.replace("{{" + k + "}}", v)
assert "{{" not in page, page[page.index("{{"):page.index("{{") + 40]
open(OUT, "w", encoding="utf-8").write(page)
json.dump(sorted(USED), open(OUT + ".files.json", "w"))
print(len(page), "bytes,", len(USED), "hình")
