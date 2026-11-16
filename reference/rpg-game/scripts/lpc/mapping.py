# Bảng gán đồ → hình nhân vật LPC (DECISIONS "Hình nhân vật LPC"). Mỗi mảnh: (định nghĩa LPC, màu) — màu là tên bảng
# màu (món đổi màu được: kim loại ceramic / brass / copper / bronze / iron / steel / silver / gold, vải brown / leather /
# white / black / red / … , tóc, da) hoặc tên biến thể (món có file màu riêng). Mảnh thứ ba (tùy chọn): màu kim loại
# tô thêm cho món chỉ có một biến thể (vd kiếm dài vàng).
# Sửa bảng rồi chạy: python3 scripts/lpc/build.py <thư_mục_kho_LPC>  (scripts/lpc/README.md)

# thân, đầu, tóc, râu, tai theo lớp; đồ lót khi ô trống (không mặc giáp / quần / giày)
CLASS = {
    'dk': {'name': 'Kiếm Sĩ', 'body': 'male', 'skin': 'light',
           'base': [('body', 'light'), ('heads_human_male', 'light')],
           'hair': ('hair_plain', 'dark_brown'), 'beard': None,
           'under': {'armor': [('torso_clothes_longsleeve', 'brown')], 'pants': ('legs_pants', 'brown'), 'boots': ('feet_boots_basic', 'brown')}},
    'dw': {'name': 'Phù Thủy', 'body': 'male', 'skin': 'light',
           'base': [('body', 'light'), ('heads_human_male_elderly', 'light')],
           'hair': ('hair_long', 'white'), 'beard': ('beards_winter', 'white'),
           'under': {'armor': [('torso_clothes_longsleeve', 'brown')], 'pants': ('legs_pants', 'brown'), 'boots': ('feet_boots_basic', 'brown')}},
    'elf': {'name': 'Tiên Nữ', 'body': 'female', 'skin': 'light',
            'base': [('body', 'light'), ('heads_human_female', 'light'), ('head_ears_elven', 'light')],
            'hair': ('hair_long', 'blonde'), 'beard': None,
            'under': {'armor': [('torso_clothes_longsleeve', 'green')], 'pants': ('legs_pants', 'forest'), 'boots': ('feet_boots_basic', 'brown')}},
    'mg': {'name': 'Đấu Sĩ', 'body': 'male', 'skin': 'amber',
           'base': [('body', 'amber'), ('heads_human_male', 'amber')],
           'hair': ('hair_buzzcut', 'red'), 'beard': None,
           'under': {'armor': [], 'pants': ('legs_pants', 'maroon'), 'boots': ('feet_boots_basic', 'brown')}},
}

P = lambda d, c, t=None: (d, c, t) if t else (d, c)

# (tên bộ, cấp, lớp mẫu, mũ, [giáp + vai giáp], quần, găng, giày, áo choàng)
SETS = [
    # Kiếm Sĩ (Đấu Sĩ mặc chung)
    ('Da', 1, 'dk', P('hat_cap_leather', 'leather'), [P('torso_armour_leather', 'leather')], P('legs_pants', 'brown'), P('arms_bracers', 'bronze'), P('feet_boots_basic', 'brown'), None),
    ('Đồng', 3, 'dk', P('hat_helmet_kettle', 'bronze'), [P('torso_chainmail', 'bronze')], P('legs_pants', 'brown'), P('arms_gloves', 'bronze'), P('feet_boots_revised', 'brown'), None),
    ('Vảy', 7, 'dk', P('hat_helmet_nasal', 'iron'), [P('torso_armour_legion', 'iron')], P('legs_pants', 'black'), P('arms_bracers', 'iron'), P('feet_boots_rim', 'black'), None),
    ('Đồng Thau', 12, 'dk', P('hat_helmet_barbarian_viking', 'brass'), [P('torso_armour_legion', 'brass'), P('shoulders_legion', 'brass')], P('legs_pants', 'maroon'), P('arms_gloves', 'brass'), P('feet_boots_revised', 'brown'), None),
    ('Thép Tấm', 17, 'dk', P('hat_helmet_bascinet', 'steel'), [P('torso_armour_plate', 'steel')], P('legs_armour', 'steel'), P('arms_armour', 'steel'), P('feet_armour', 'steel'), None),
    ('Rồng', 22, 'dk', P('hat_helmet_horned', 'steel'), [P('torso_armour_plate', 'steel'), P('shoulders_pauldrons', 'green')], P('legs_armour', 'steel'), P('arms_armour', 'steel'), P('feet_armour', 'steel'), P('cape_solid', 'green')),
    ('Ánh Bạc', 22, 'dk', P('hat_helmet_close', 'silver'), [P('torso_armour_plate', 'silver')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'silver'), P('cape_solid', 'white')),
    ('Hắc Long', 27, 'dk', P('hat_helmet_horned', 'iron'), [P('torso_armour_plate', 'iron'), P('shoulders_pauldrons', 'charcoal')], P('legs_armour', 'iron'), P('arms_armour', 'iron'), P('feet_armour', 'iron'), P('cape_tattered', 'black')),
    ('Kim Cương', 27, 'dk', P('hat_helmet_greathelm', 'silver'), [P('torso_armour_plate', 'silver'), P('shoulders_pauldrons', 'sky')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'silver'), P('cape_solid', 'sky')),
    ('Quạ Tro', 27, 'dk', P('hat_helmet_barbuta', 'iron'), [P('torso_armour_plate', 'iron')], P('legs_armour', 'iron'), P('arms_gloves', 'iron'), P('feet_armour', 'iron'), P('cape_solid', 'gray')),
    ('Vinh Quang', 27, 'dk', P('hat_helmet_armet', 'steel'), [P('torso_armour_plate', 'steel'), P('shoulders_pauldrons', 'yellow')], P('legs_armour', 'steel'), P('arms_armour', 'gold'), P('feet_armour', 'steel'), P('cape_solid', 'red')),
    ('Phượng Hoàng Đen', 32, 'dk', P('hat_helmet_spangenhelm', 'iron'), [P('torso_armour_plate', 'iron'), P('shoulders_pauldrons', 'purple')], P('legs_armour', 'iron'), P('arms_armour', 'iron'), P('feet_armour', 'iron'), P('cape_solid', 'purple')),
    ('Thép Đen', 32, 'dk', P('hat_helmet_close', 'iron'), [P('torso_armour_plate', 'iron')], P('legs_armour', 'iron'), P('arms_armour', 'iron'), P('feet_armour', 'iron'), P('cape_tattered', 'charcoal')),
    ('Titan', 32, 'dk', P('hat_helmet_maximus', 'copper'), [P('torso_armour_plate', 'copper'), P('shoulders_pauldrons', 'orange')], P('legs_armour', 'copper'), P('arms_armour', 'copper'), P('feet_armour', 'copper'), P('cape_solid', 'red')),
    ('Dũng Sĩ', 32, 'dk', P('hat_helmet_barbarian_viking', 'gold'), [P('torso_armour_legion', 'gold'), P('shoulders_legion', 'gold')], P('legs_armour', 'steel'), P('arms_bracers', 'gold'), P('feet_boots_revised', 'brown'), P('cape_solid', 'blue')),
    ('Đại Long', 40, 'dk', P('hat_helmet_horned', 'gold'), [P('torso_armour_plate', 'gold'), P('shoulders_pauldrons', 'yellow')], P('legs_armour', 'gold'), P('arms_armour', 'gold'), P('feet_armour', 'gold'), P('cape_solid', 'yellow')),
    ('Hắc Chủ', 40, 'dk', P('hat_helmet_xeon', 'iron'), [P('torso_armour_plate', 'iron'), P('shoulders_pauldrons', 'maroon')], P('legs_armour', 'iron'), P('arms_armour', 'iron'), P('feet_armour', 'iron'), P('cape_tattered', 'maroon')),
    ('Long Kỵ Sĩ', 48, 'dk', P('hat_helmet_armet', 'silver'), [P('torso_armour_plate', 'silver'), P('shoulders_pauldrons', 'yellow')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'gold'), P('cape_solid', 'blue')),
    ('Ánh Dương', 48, 'dk', P('hat_formal_crown', 'crown_gold'), [P('torso_armour_plate', 'gold'), P('shoulders_pauldrons', 'yellow')], P('legs_armour', 'gold'), P('arms_armour', 'gold'), P('feet_armour', 'gold'), P('cape_solid', 'yellow')),
    ('Bá Vương', 48, 'dk', P('hat_formal_crown', 'crown_red'), [P('torso_armour_plate', 'silver'), P('shoulders_pauldrons', 'red')], P('legs_armour', 'silver'), P('arms_armour', 'gold'), P('feet_armour', 'gold'), P('cape_solid', 'red')),
    # Phù Thủy
    ('Vải Bông', 1, 'dw', P('hat_hood_cloth', 'white'), [P('torso_clothes_longsleeve', 'white')], P('legs_pants', 'white'), None, P('feet_boots_basic', 'brown'), None),
    ('Xương', 3, 'dw', P('hat_hood_cloth', 'gray'), [P('torso_clothes_longsleeve', 'gray')], P('legs_skirts_plain', 'gray'), None, P('feet_boots_basic', 'brown'), None),
    ('Bí Ẩn', 7, 'dw', P('hat_magic_wizard', 'brown'), [P('torso_clothes_longsleeve', 'brown')], P('legs_pants', 'brown'), None, P('feet_boots_basic', 'brown'), None),
    ('Nhân Sư', 7, 'dw', P('hat_magic_large', 'brown'), [P('torso_clothes_longsleeve', 'yellow')], P('legs_pants', 'orange'), None, P('feet_boots_basic', 'tan'), None),
    ('Huyền Thoại', 12, 'dw', P('hat_magic_wizard', 'blue'), [P('torso_clothes_longsleeve', 'blue')], P('legs_pants', 'blue'), None, P('feet_boots_basic', 'black'), None),
    ('Cánh Đỏ', 17, 'dw', P('hat_magic_wizard', 'red'), [P('torso_clothes_longsleeve', 'red')], P('legs_skirts_plain', 'red'), None, P('feet_boots_rim', 'maroon'), None),
    ('Nhật Thực', 22, 'dw', P('hat_hood_cloth', 'black'), [P('torso_clothes_longsleeve', 'black'), P('shoulders_mantal', 'maroon')], P('legs_skirts_plain', 'maroon'), None, P('feet_boots_rim', 'black'), P('cape_solid', 'black')),
    ('Cổ Đại', 22, 'dw', P('hat_magic_wizard', 'forest'), [P('torso_clothes_longsleeve', 'forest'), P('shoulders_mantal', 'tan')], P('legs_pants', 'forest'), None, P('feet_boots_basic', 'brown'), P('cape_solid', 'brown')),
    ('Đại Linh Hồn', 27, 'dw', P('hat_magic_celestial', 'blue'), [P('torso_clothes_longsleeve', 'teal'), P('shoulders_mantal', 'sky')], P('legs_skirts_plain', 'teal'), None, P('feet_boots_rim', 'black'), P('cape_solid', 'sky')),
    ('Hồng Đen', 27, 'dw', P('hat_magic_wizard', 'black'), [P('torso_clothes_longsleeve', 'maroon'), P('shoulders_mantal', 'black')], P('legs_skirts_plain', 'maroon'), None, P('feet_boots_rim', 'black'), P('cape_solid', 'red')),
    ('Hồn Bóng Tối', 32, 'dw', P('hat_hood_cloth', 'charcoal'), [P('torso_clothes_longsleeve', 'charcoal'), P('shoulders_mantal', 'black')], P('legs_pants', 'black'), None, P('feet_boots_rim', 'black'), P('cape_tattered', 'black')),
    ('Diêm Vương', 32, 'dw', P('hat_helmet_horned', 'iron'), [P('torso_clothes_longsleeve', 'black'), P('shoulders_pauldrons', 'maroon')], P('legs_pants', 'black'), None, P('feet_boots_rim', 'black'), P('cape_tattered', 'maroon')),
    ('Huệ Tây', 40, 'dw', P('hat_magic_celestial', 'white'), [P('torso_clothes_longsleeve', 'white'), P('shoulders_mantal', 'sky')], P('legs_skirts_plain', 'white'), None, P('feet_boots_rim', 'white'), P('cape_solid', 'white')),
    ('Sương Độc', 48, 'dw', P('hat_magic_celestial_moon', 'green'), [P('torso_clothes_longsleeve', 'green'), P('shoulders_mantal', 'forest')], P('legs_skirts_plain', 'green'), None, P('feet_boots_rim', 'forest'), P('cape_solid', 'green')),
    ('Hào Quang', 48, 'dw', P('hat_magic_celestial', 'black'), [P('torso_clothes_longsleeve', 'black'), P('shoulders_mantal', 'yellow')], P('legs_pants', 'black'), None, P('feet_boots_rim', 'black'), P('cape_solid', 'yellow')),
    ('Nữ Hoàng', 48, 'dw', P('hat_formal_crown', 'crown_gold'), [P('torso_clothes_longsleeve', 'purple'), P('shoulders_mantal', 'lavender')], P('legs_skirts_plain', 'white'), None, P('feet_boots_rim', 'purple'), P('cape_solid', 'purple')),
    # Tiên Nữ
    ('Dây Leo', 1, 'elf', P('hat_hood_cloth', 'forest'), [P('torso_clothes_longsleeve', 'green')], P('legs_pants', 'forest'), None, P('feet_boots_basic', 'brown'), None),
    ('Lụa', 3, 'elf', P('hat_formal_tiara', 'tiara_silver'), [P('torso_clothes_longsleeve', 'white')], P('legs_skirts_plain', 'white'), None, P('feet_boots_basic', 'white'), None),
    ('Gió', 7, 'elf', P('hat_cap_leather', 'green'), [P('torso_armour_leather', 'leather')], P('legs_skirts_plain', 'green'), P('arms_bracers', 'bronze'), P('feet_boots_fold', 'brown'), None),
    ('Linh Hồn', 12, 'elf', P('hat_hood_cloth', 'sky'), [P('torso_clothes_tunic', 'blue')], P('legs_skirts_plain', 'blue'), None, P('feet_boots_rim', 'navy'), None),
    ('Hộ Vệ', 17, 'elf', P('hat_helmet_nasal', 'bronze'), [P('torso_chainmail', 'steel'), P('torso_jacket_tabard', 'forest')], P('legs_pants', 'forest'), P('arms_bracers', 'bronze'), P('feet_boots_fold', 'brown'), None),
    ('Diên Vĩ', 22, 'elf', P('hat_formal_tiara', 'tiara_silver'), [P('torso_clothes_tunic', 'navy')], P('legs_skirts_plain', 'green'), None, P('feet_boots_rim', 'forest'), P('cape_solid', 'blue')),
    ('Thần Thánh', 27, 'elf', P('hat_formal_tiara', 'tiara_gold'), [P('torso_armour_legion', 'silver')], P('legs_skirts_plain', 'white'), P('arms_bracers', 'silver'), P('feet_boots_rim', 'white'), P('cape_solid', 'white')),
    ('Linh Hồn Đỏ', 32, 'elf', P('hat_formal_tiara', 'tiara_bronze'), [P('torso_armour_leather', 'red')], P('legs_skirts_plain', 'red'), P('arms_bracers', 'copper'), P('feet_boots_rim', 'maroon'), P('cape_solid', 'red')),
    ('Thiên Sứ', 32, 'elf', P('hat_formal_tiara', 'tiara_gold'), [P('torso_armour_plate', 'gold')], P('legs_armour', 'gold'), P('arms_armour', 'gold'), P('feet_armour', 'gold'), P('cape_solid', 'white')),
    ('Đức Tin', 32, 'elf', P('hat_hood_cloth', 'white'), [P('torso_armour_legion', 'silver'), P('shoulders_mantal', 'sky')], P('legs_skirts_plain', 'white'), P('arms_bracers', 'silver'), P('feet_boots_rim', 'white'), P('cape_solid', 'sky')),
    ('Tia Tiên', 48, 'elf', P('hat_formal_tiara', 'tiara_purple'), [P('torso_armour_plate', 'silver'), P('shoulders_pauldrons', 'lavender')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'gold'), P('cape_solid', 'lavender')),
    # Đấu Sĩ (không mũ)
    ('Quạ Bão', 22, 'mg', None, [P('torso_armour_legion', 'iron'), P('shoulders_legion', 'iron')], P('legs_pants', 'charcoal'), P('arms_bracers', 'iron'), P('feet_boots_revised', 'black'), P('cape_tattered', 'gray')),
    ('Dũng Mãnh', 27, 'mg', None, [P('torso_armour_plate', 'copper'), P('shoulders_pauldrons', 'orange')], P('legs_armour', 'copper'), P('arms_bracers', 'copper'), P('feet_boots_revised', 'brown'), P('cape_solid', 'maroon')),
    ('Ưng Sấm', 32, 'mg', None, [P('torso_armour_plate', 'silver'), P('shoulders_pauldrons', 'sky')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'silver'), P('cape_solid', 'sky')),
    ('Cuồng Phong', 32, 'mg', None, [P('torso_armour_plate', 'steel'), P('shoulders_pauldrons', 'yellow')], P('legs_armour', 'steel'), P('arms_armour', 'steel'), P('feet_armour', 'gold'), P('cape_solid', 'blue')),
    ('Núi Lửa', 48, 'mg', None, [P('torso_armour_plate', 'copper'), P('shoulders_pauldrons', 'red')], P('legs_armour', 'copper'), P('arms_armour', 'gold'), P('feet_armour', 'copper'), P('cape_solid', 'red')),
    ('Hủy Diệt', 48, 'mg', None, [P('torso_armour_plate', 'iron'), P('shoulders_pauldrons', 'black')], P('legs_armour', 'iron'), P('arms_armour', 'iron'), P('feet_armour', 'iron'), P('cape_tattered', 'black')),
    ('Bóng Ma', 48, 'mg', None, [P('torso_armour_plate', 'silver')], P('legs_armour', 'silver'), P('arms_armour', 'silver'), P('feet_armour', 'silver'), P('cape_tattered', 'white')),
]

# mũ không che tóc (vương miện, vòng, mũ phù thủy, mũ da…): vẫn vẽ tóc; mũ sắt / mũ trùm thì ẩn tóc
OPEN_HATS = ('hat_formal_crown', 'hat_formal_tiara', 'hat_magic_', 'hat_cap_')

# vũ khí theo mã món: (định nghĩa, màu / biến thể[, kim loại tô thêm])
SW = 'weapon_sword_'
WEAPONS = {
    # kiếm
    'item_0_0': (SW + 'dagger', 'dagger'), 'item_0_1': (SW + 'arming', 'bronze'), 'item_0_2': (SW + 'rapier', 'rapier'),
    'item_0_3': (SW + 'katana', 'katana'), 'item_0_4': (SW + 'dagger', 'dagger'), 'item_0_5': (SW + 'saber', 'saber'),
    'item_0_6': (SW + 'arming', 'iron'), 'item_0_7': (SW + 'scimitar', 'scimitar'), 'item_0_8': (SW + 'arming', 'steel'),
    'item_0_9': (SW + 'longsword_alt', 'longsword_alt'), 'item_0_10': (SW + 'glowsword', 'blue'), 'item_0_11': (SW + 'longsword', 'longsword'),
    'item_0_12': (SW + 'arming', 'silver'), 'item_0_13': (SW + 'longsword_alt', 'longsword_alt', 'gold'), 'item_0_14': (SW + 'arming', 'gold'),
    'item_0_15': (SW + 'longsword', 'longsword', 'gold'), 'item_0_16': (SW + 'glowsword', 'red'), 'item_0_17': (SW + 'longsword', 'longsword', 'iron'),
    'item_0_18': (SW + 'katana', 'katana'), 'item_0_19': (SW + 'longsword_alt', 'longsword_alt', 'silver'), 'item_0_20': (SW + 'longsword', 'longsword', 'copper'),
    'item_0_21': (SW + 'longsword', 'longsword', 'gold'), 'item_0_22': (SW + 'scimitar', 'scimitar'), 'item_0_23': (SW + 'arming', 'gold'),
    'item_0_24': (SW + 'longsword_alt', 'longsword_alt', 'iron'), 'item_0_25': (SW + 'glowsword', 'blue'), 'item_0_26': (SW + 'saber', 'saber'),
    'item_0_27': (SW + 'saber', 'saber', 'gold'), 'item_0_28': (SW + 'longsword', 'longsword', 'gold'), 'item_0_31': (SW + 'glowsword', 'red'),
    # rìu
    'item_1_0': ('tool_axe', 'iron'), 'item_1_1': ('tool_axe', 'steel'), 'item_1_2': ('weapon_blunt_waraxe', 'waraxe'),
    'item_1_3': ('tool_axe', 'bronze'), 'item_1_4': ('weapon_blunt_waraxe', 'waraxe'), 'item_1_5': ('weapon_blunt_waraxe', 'waraxe', 'iron'),
    'item_1_6': ('weapon_blunt_waraxe', 'waraxe', 'silver'), 'item_1_7': ('weapon_blunt_waraxe', 'waraxe', 'copper'), 'item_1_8': ('weapon_blunt_waraxe', 'waraxe', 'gold'),
    # chùy, trượng
    'item_2_0': ('weapon_blunt_mace', 'mace'), 'item_2_1': ('weapon_blunt_flail', 'flail'), 'item_2_2': ('weapon_blunt_flail', 'flail', 'iron'),
    'item_2_3': ('weapon_blunt_mace', 'mace', 'iron'), 'item_2_4': ('weapon_blunt_flail', 'flail', 'gold'), 'item_2_5': ('weapon_blunt_waraxe', 'waraxe', 'bronze'),
    'item_2_6': ('weapon_blunt_waraxe', 'waraxe'), 'item_2_7': ('weapon_blunt_mace', 'mace', 'copper'), 'item_2_8': ('weapon_magic_s', 'brass'),
    'item_2_9': ('tool_hammer', 'steel'), 'item_2_10': ('weapon_blunt_mace', 'mace', 'gold'), 'item_2_11': ('weapon_magic_loop', 'silver'),
    'item_2_12': ('weapon_magic_loop', 'gold'), 'item_2_13': ('weapon_magic_s', 'red'), 'item_2_14': ('weapon_magic_diamond', 'red'),
    'item_2_15': ('weapon_magic_diamond', 'light'), 'item_2_16': ('weapon_magic_diamond', 'steel'), 'item_2_17': ('weapon_magic_s', 'dark'),
    'item_2_18': ('weapon_magic_loop', 'brass'),
    # giáo
    'item_3_0': ('weapon_polearm_spear', 'bronze'), 'item_3_1': ('weapon_polearm_spear', 'iron'), 'item_3_2': ('weapon_polearm_longspear', 'steel'),
    'item_3_3': ('weapon_polearm_trident', 'steel'), 'item_3_4': ('weapon_polearm_trident', 'silver'), 'item_3_5': ('weapon_polearm_halberd', 'halberd'),
    'item_3_6': ('weapon_polearm_halberd', 'halberd', 'gold'), 'item_3_7': ('weapon_polearm_longspear', 'silver'), 'item_3_8': ('weapon_polearm_scythe', 'scythe'),
    'item_3_9': ('weapon_polearm_dragonspear', 'steel'), 'item_3_10': ('weapon_polearm_longspear', 'gold'), 'item_3_11': ('weapon_polearm_dragonspear', 'gold'),
    # cung, nỏ
    'item_4_0': ('weapon_ranged_bow_normal', 'light'), 'item_4_1': ('weapon_ranged_bow_normal', 'medium'), 'item_4_2': ('weapon_ranged_bow_recurve', 'light'),
    'item_4_3': ('weapon_ranged_bow_recurve', 'medium'), 'item_4_4': ('weapon_ranged_bow_great', 'light'), 'item_4_5': ('weapon_ranged_bow_normal', 'steel'),
    'item_4_6': ('weapon_ranged_bow_great', 'medium'), 'item_4_8': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_9': ('weapon_ranged_crossbow', 'crossbow'),
    'item_4_10': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_11': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_12': ('weapon_ranged_crossbow', 'crossbow'),
    'item_4_13': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_14': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_16': ('weapon_ranged_crossbow', 'crossbow'),
    'item_4_17': ('weapon_ranged_bow_recurve', 'silver'), 'item_4_18': ('weapon_ranged_crossbow', 'crossbow'), 'item_4_19': ('weapon_ranged_crossbow', 'crossbow'),
    'item_4_20': ('weapon_ranged_bow_recurve', 'gold'), 'item_4_21': ('weapon_ranged_bow_great', 'silver'), 'item_4_22': ('weapon_ranged_bow_recurve', 'red'),
    'item_4_23': ('weapon_ranged_bow_great', 'gold'), 'item_4_24': ('weapon_ranged_bow_great', 'steel'),
    # gậy phép
    'item_5_0': ('weapon_magic_simple', 'simple'), 'item_5_1': ('weapon_magic_simple', 'simple'), 'item_5_2': ('weapon_magic_gnarled', 'light'),
    'item_5_3': ('weapon_magic_gnarled', 'medium'), 'item_5_4': ('weapon_magic_s', 'dark'), 'item_5_5': ('weapon_magic_loop', 'brass'),
    'item_5_6': ('weapon_magic_diamond', 'steel'), 'item_5_7': ('weapon_magic_gnarled', 'bronze'), 'item_5_8': ('weapon_magic_gnarled', 'dark'),
    'item_5_9': ('weapon_magic_diamond', 'silver'), 'item_5_10': ('weapon_magic_gnarled', 'gold'), 'item_5_11': ('weapon_magic_s', 'red'),
    'item_5_12': ('weapon_magic_gnarled', 'light'), 'item_5_13': ('weapon_magic_loop', 'silver'), 'item_5_14': ('weapon_polearm_cane', 'cane'),
    'item_5_15': ('weapon_polearm_cane', 'cane'), 'item_5_16': ('weapon_magic_diamond', 'red'), 'item_5_17': ('weapon_magic_crystal', 'blue'),
    'item_5_18': ('weapon_magic_s', 'dark'), 'item_5_19': ('weapon_magic_diamond', 'steel'), 'item_5_20': ('weapon_magic_loop', 'gold'),
    'item_5_30': ('weapon_magic_crystal', 'purple'), 'item_5_31': ('weapon_magic_loop', 'silver'), 'item_5_32': ('weapon_magic_crystal', 'yellow'),
    'item_5_33': ('weapon_magic_crystal', 'red'), 'item_5_34': ('weapon_magic_s', 'dark'),
    # đồ cơ bản (items.json)
    'club': ('weapon_blunt_mace', 'mace', 'bronze'), 'dagger': (SW + 'dagger', 'dagger'), 'broadsword': (SW + 'arming', 'steel'),
    'mace': ('weapon_blunt_mace', 'mace'), 'battleaxe': ('weapon_blunt_waraxe', 'waraxe'), 'greatsword': (SW + 'longsword', 'longsword'),
    'waraxe': ('weapon_blunt_waraxe', 'waraxe'), 'relic': (SW + 'glowsword', 'blue'),
}

# kiểu ra đòn theo loại vũ khí (tiền tố định nghĩa); không cầm gì: chém (đấm)
ATTACK = [('weapon_ranged_bow', 'shoot'), ('weapon_ranged_crossbow', 'thrust'), ('weapon_polearm_cane', 'thrust'),
          ('weapon_polearm', 'thrust'), ('weapon_magic', 'thrust'), ('weapon_sword_rapier', 'thrust'), ('', 'slash')]

SHIELDS = {
    'item_6_0': ('shield_round', 'brown'), 'item_6_1': ('shield_round', 'black'), 'item_6_2': ('shield_kite', 'kite gray'),
    'item_6_3': ('shield_kite', 'kite gray green'), 'item_6_4': ('shield_round', 'yellow'), 'item_6_5': ('shield_kite', 'kite red gray'),
    'item_6_6': ('shield_spartan', 'spartan'), 'item_6_7': ('shield_round', 'silver'), 'item_6_8': ('shield_kite', 'kite orange'),
    'item_6_9': ('shield_kite', 'kite gray gray'), 'item_6_10': ('shield_round', 'gold'), 'item_6_11': ('shield_kite', 'kite blue gray'),
    'item_6_12': ('shield_heater_wood', 'oak'), 'item_6_14': ('shield_two_engrailed', 'two_engrailed'), 'item_6_15': ('shield_kite', 'kite gray blue'),
    'item_6_16': ('shield_plus', 'plus'), 'item_6_17': ('shield_crusader', 'crusader'), 'item_6_18': ('shield_round', 'green'),
    'item_6_19': ('shield_kite', 'kite blue blue'), 'item_6_20': ('shield_crusader', 'crusader'), 'item_6_21': ('shield_scutum', 'scutum'),
    'round': ('shield_round', 'brown'), 'checked': ('shield_kite', 'kite gray orange'), 'spiked': ('shield_spartan', 'spartan'),
    'dragonshield': ('shield_round', 'gold'),
}

# giáp cửa hàng cũ (items.json)
BASIC_ARMOR = {
    'vest': [('torso_clothes_vest', 'brown')], 'leather': [('torso_armour_leather', 'leather')], 'chain': [('torso_chainmail', 'steel')],
    'scale': [('torso_armour_legion', 'iron')], 'lamellar': [('torso_armour_legion', 'steel')], 'breastplate': [('torso_armour_plate', 'steel')],
}

# bộ đặc trưng mỗi lớp (Cài đặt tắt "Hình nhân vật theo đồ đang mặc"): (tên bộ, mã vũ khí, mã khiên)
SIGNATURE = {'dk': ('Vinh Quang', 'item_0_15', None), 'dw': ('Đại Linh Hồn', 'item_5_10', None),
             'elf': ('Thần Thánh', 'item_4_21', None), 'mg': ('Cuồng Phong', 'item_0_16', None)}

# NPC (theo `sprite` trong priv/maps): thân, đầu, tóc, râu, đồ, cầm gì. Bảng / rương giữ hình cũ.
def npc(body, skin, head, hair, beard=None, wear=(), hold=None, attack='slash'):
    return {'body': body, 'parts': [('body', skin), (head, skin)] + ([hair] if hair else []) + ([beard] if beard else []) + list(wear),
            'weapon': hold, 'attack': attack}

NPCS = {
    'elder': npc('male', 'light', 'heads_human_male_elderly', ('hair_balding', 'white'), ('beards_winter', 'white'),
                 [('torso_clothes_longsleeve', 'tan'), ('legs_skirts_plain', 'brown'), ('feet_shoes_basic', 'brown'), ('cape_solid', 'maroon')], ('weapon_polearm_cane', 'cane')),
    'blacksmith': npc('male', 'amber', 'heads_human_male', ('hair_buzzcut', 'black'), ('beards_beard', 'black'),
                      [('torso_clothes_sleeveless', 'gray'), ('torso_aprons_apron', 'leather'), ('legs_pants', 'charcoal'), ('feet_boots_basic', 'black')], ('tool_hammer', 'iron')),
    'carpenter': npc('male', 'light', 'heads_human_male', ('hair_messy1', 'light_brown'), ('beards_trimmed', 'light_brown'),
                     [('torso_clothes_longsleeve', 'tan'), ('torso_aprons_apron_half', 'brown'), ('legs_pants', 'brown'), ('feet_boots_basic', 'brown')], ('tool_axe', 'steel')),
    'chaos': npc('male', 'light', 'heads_human_male_elderly', ('hair_long', 'white'), ('beards_winter', 'white'),
                 [('torso_clothes_longsleeve', 'purple'), ('shoulders_mantal', 'black'), ('legs_skirts_plain', 'purple'), ('feet_boots_rim', 'black'), ('hat_magic_celestial', 'black')], ('weapon_magic_crystal', 'purple'), 'thrust'),
    'cook': npc('male', 'light', 'heads_human_male_plump', ('hair_plain', 'black'), ('beards_mustache', 'black'),
                [('torso_clothes_longsleeve', 'white'), ('torso_aprons_apron_full', 'white'), ('legs_pants', 'gray'), ('feet_shoes_basic', 'black')]),
    'dealer': npc('male', 'olive', 'heads_human_male', ('hair_parted', 'raven'), ('beards_french', 'raven'),
                  [('torso_clothes_longsleeve', 'white'), ('torso_clothes_vest', 'black'), ('legs_pants', 'black'), ('feet_shoes_basic', 'black'), ('hat_formal_tophat', 'black')]),
    'festival': npc('female', 'light', 'heads_human_female', ('hair_princess', 'raven'), None,
                    [('dress_kimono', 'red'), ('feet_slippers', 'red')]),
    'fisher': npc('male', 'bronze', 'heads_human_male', ('hair_messy2', 'gray'), ('beards_medium', 'gray'),
                  [('torso_clothes_shortsleeve', 'bluegray'), ('legs_pants', 'navy'), ('feet_sandals', 'brown'), ('hat_cap_leather', 'leather')]),
    'girl': npc('female', 'light', 'heads_human_female', ('hair_pigtails', 'blonde'), None,
                [('torso_clothes_blouse', 'pink'), ('legs_skirts_plain', 'pink'), ('feet_shoes_basic', 'brown')]),
    'herbalist': npc('female', 'light', 'heads_human_female_elderly', ('hair_bangs_bun', 'gray'), None,
                     [('torso_clothes_longsleeve', 'forest'), ('legs_skirts_plain', 'green'), ('feet_shoes_basic', 'brown'), ('hat_hood_cloth', 'forest')]),
    'hunter': npc('male', 'light', 'heads_human_male', ('hair_shorthawk', 'chestnut'), ('beards_5oclock_shadow', 'chestnut'),
                  [('torso_armour_leather', 'leather'), ('legs_pants', 'forest'), ('feet_boots_fold', 'brown'), ('cape_solid', 'forest')], ('weapon_ranged_bow_recurve', 'medium'), 'shoot'),
    'innkeeper': npc('female', 'light', 'heads_human_female', ('hair_bangs_bun', 'chestnut'), None,
                     [('torso_clothes_blouse', 'white'), ('torso_aprons_apron', 'blue'), ('legs_skirts_plain', 'brown'), ('feet_shoes_basic', 'brown')]),
    'kite_maker': npc('male', 'light', 'heads_human_male_elderly', ('hair_balding', 'gray'), ('beards_mustache', 'gray'),
                      [('torso_clothes_longsleeve', 'sky'), ('legs_pants', 'tan'), ('feet_sandals', 'brown'), ('hat_cap_leather', 'tan')]),
    'merchant': npc('male', 'light', 'heads_human_male_plump', ('hair_plain', 'dark_brown'), ('beards_trimmed', 'dark_brown'),
                    [('torso_clothes_longsleeve', 'white'), ('torso_jacket_tabard', 'maroon'), ('legs_pants', 'brown'), ('feet_boots_basic', 'brown'), ('hat_cap_cavalier', 'maroon')]),
    'pet_keeper': npc('female', 'amber', 'heads_human_female', ('hair_ponytail', 'ginger'), None,
                      [('torso_clothes_longsleeve', 'orange'), ('torso_aprons_overalls', 'leather'), ('feet_boots_basic', 'brown')]),
    'tower_guard': npc('male', 'light', 'heads_human_male', None, ('beards_beard', 'dark_brown'),
                       [('torso_armour_legion', 'steel'), ('shoulders_legion', 'steel'), ('legs_armour', 'steel'), ('feet_armour', 'steel'), ('hat_helmet_legion', 'steel'), ('cape_solid', 'red')], ('weapon_polearm_halberd', 'halberd'), 'thrust'),
    # Võ Sư (Võ Đường, DECISIONS "Võ Đường: sân tập đánh thử")
    'vo_su': npc('male', 'light', 'heads_human_male_elderly', ('hair_long', 'white'), ('beards_winter', 'white'),
                 [('torso_clothes_longsleeve', 'white'), ('legs_pants', 'black'), ('feet_boots_rim', 'black'), ('cape_solid', 'red')], ('weapon_sword_katana', 'katana'), 'slash'),
    'wardrobe': npc('female', 'light', 'heads_human_female', ('hair_long_straight', 'raven'), None,
                    [('dress_slit', 'purple'), ('feet_slippers', 'black'), ('neck_necklace', 'gold')]),
}

# hoạt ảnh xuất ra mỗi mảnh: (tên, số khung mỗi hướng)
# gậy phép không có khung niệm phép (gậy đứng yên khi tay giơ lên): Phù Thủy đâm gậy, không dựng 'spellcast'
ANIMS = [('walk', 9), ('slash', 6), ('thrust', 8), ('shoot', 13)]
