# Credits

## Hình quái vật, nhân vật, nền và ô bản đồ (`priv/static/assets/monsters/`, `floors/`, `tiles/`, `npcs/`, `nodes/`)

Lấy từ bộ tile của **Dungeon Crawl Stone Soup**, đóng gói tại
https://github.com/crawl/tiles (bản `releases/Nov-2015`).

Giấy phép: **CC0 1.0** (public domain). Không bắt buộc ghi tên, nhưng chúng tôi vẫn cảm ơn
các họa sĩ của Dungeon Crawl Stone Soup và dự án RLTiles.
Danh sách họa sĩ: https://github.com/crawl/tiles/blob/master/ARTISTS.md

Ba hình quái xâm lăng (B-20) là hình trên tô lại màu bằng `e2e/tint_sprites.mjs` (vẫn CC0): `red_dragon.png` (từ
`golden_dragon`), `white_wizard.png` (từ `ancient_lich`), `orc_soldier.png` (từ `orc_warrior`). `nodes/ore_rare.png` (Quặng Mithril) cũng tô lại từ `nodes/ore.png` cùng script. 40 hình quái vùng đất chuyển sinh `monsters/r1_…` → `r10_…` (Phase 6) tô lại từ các hình quái CC0 ở trên, danh sách ở `priv/game_data/realms.json` (`REALM_TINTS`).

26 hình quái bản đồ chất Việt `monsters/vn_…` (DECISIONS "Bản đồ đẹp hơn") tô lại từ các hình quái CC0 ở trên bằng
`e2e/tint_sprites.mjs`, danh sách ở `priv/game_data/side.json` (`VN_TINTS`, do `scripts/gen_vn_maps.py` ghi).

Hình nhân vật ghép lớp Dungeon Crawl cũ (`assets/doll/`) đã bỏ từ 2026-11-15, thay bằng hình LPC (mục "Hình nhân vật LPC" bên dưới).

Hình Hắc Long ở màn đăng nhập / tạo / chọn nhân vật (`priv/static/assets/art/hac_long.webp`): khung đầu hoạt cảnh "Idle" của
**Dragon - Fully Animated** của **Cethiel** (https://opengameart.org/content/dragon-fully-animated), giấy phép **CC0 1.0**.
Đã cắt sát hình và tô lại sang đen (giữ mắt vàng). Cảm ơn Cethiel.

Icon ứng dụng (`priv/static/app/`, `priv/static/favicon.ico`): đầu rồng vẽ chì **Dragon Portrait** của **MetaShinryu**
(https://opengameart.org/content/dragon-portrait-0), giấy phép **CC BY 3.0** (https://creativecommons.org/licenses/by/3.0/;
tác giả đăng kèm CC BY-SA 3.0, ta dùng CC BY 3.0). Đã tô lại sang đen thép, thêm mắt đỏ rực, đặt trên nền đỏ thẫm tự vẽ (CC0).
Bản gốc: `assets_src/app/dragon_portrait_metashinryu.png`; dựng `priv/static/app/logo.svg` bằng `scripts/app_logo.py`, xuất các cỡ
bằng `e2e/app_icons.mjs`. Cảm ơn MetaShinryu.

Phase 15a (bản đồ phụ): thêm 52 hình quái từ cùng bộ tile (`mon/animals`, `mon/amorphous`, `mon/aquatic`,
`mon/undead`, `mon/fungi_plants`, `mon/nonliving`, `mon/dragons`, `mon/demons` và vài hình ở `mon/`), chép bằng
`scripts/side_monsters.py`; danh sách trong `priv/game_data/side.json`. Không dùng hình nào trong
`TILES_UNDER_UNKNOWN_LICENSE.md` của bộ tile.

## Bộ hình đồ "Pixel" (`priv/static/assets/pixel/`, Phase 7)

Cũng từ bộ tile Dungeon Crawl Stone Soup ở trên (CC0, `releases/Nov-2015`): vũ khí (`item/weapon`, `item/weapon/ranged`),
gậy / quyền trượng / sách (`item/staff`, `item/rod`, `item/book`), khiên, mũ, giáp, găng, giày (`item/armour`), nhẫn và dây
chuyền (`item/ring`, `item/amulet`), bình (`item/potion`), vé / bản đồ (`item/scroll`), ngọc (`item/misc/runes`), đồ vật
(`item/misc`).
Hình quần: **CC0 Leggings Icons** của AntumDeluge (https://opengameart.org/content/cc0-leggings-icons, giấy phép
**CC0**), gom từ bộ hình Flare (https://opengameart.org/node/12815, /node/13879, /node/12818) và các bộ
https://opengameart.org/node/108781, /node/108295, /node/108448; bản 32×32 để ở `assets_src/pixel_extra/leggings/`
(nguồn từng file trong `SOURCES.md` cùng thư mục).
Hình cánh: đôi cánh Draconian của bộ tile Dungeon Crawl ở trên (`player/drcwing`, CC0), đã ghép sát hai cánh và căn giữa,
để ở `assets_src/pixel_extra/wings/`.
Chọn và chép bằng `scripts/pixel_icons.py` (bảng tra `priv/static/assets/pixel_icons.json`); script tự bỏ mọi file có
trong `TILES_UNDER_UNKNOWN_LICENSE.md`. Không dùng hình MU nào.

## Hình đồ uống (`priv/static/assets/food/bia_thao_duoc.png`, `ruou_thuoc.png`, `ruou_linh_chi.png`, `ruou_long_huyet.png`)

Chai thuốc của bộ tile Dungeon Crawl Stone Soup ở trên (CC0, `releases/Nov-2015/item/potion/`: `brown`, `murky`, `golden`,
`puce`), không sửa.

## Icon (`priv/static/assets/icons/`)

Lấy từ **game-icons.net** (https://github.com/game-icons/icons), đã đổi màu và bỏ nền đen.

Giấy phép: **CC BY 3.0** (https://creativecommons.org/licenses/by/3.0/). Bắt buộc giữ phần
ghi tên này khi phát hành game.

Tác giả:
- **Lorc** (http://lorcblog.blogspot.com): anvil, backstab, battle-axe, breastplate, broad-dagger,
  broadsword, campfire, checked-shield, crossed-swords, crowned-skull, dragon-breath,
  dripping-knife, envelope, hammer-drop, lamellar, laurels, leather-vest, medal, open-book,
  relic-blade, scale-mail, scroll-unfurled, shield-reflect, shouting, skull-crossed-bones,
  spiked-mace, sprint, star-cycle, sword-spin, trophy, visored-helm, winged-sword
- **Delapouite** (https://delapouite.com): backpack, cave-entrance, dragon-shield, dungeon-gate,
  fishing-pole, forest, health-potion, hill-fort, leather-armor, magic-potion, mountain-cave,
  person, shield-bash, shop, speaker, speaker-off, spiked-shield, two-coins, two-handed-sword,
  village, walk, war-axe, wood-club
- **Willdabeast** (http://wjbstories.blogspot.com): chain-mail, round-shield
- Tự vẽ cho game này (CC0, Đợt 3): gem-bless, gem-soul, gem-chaos, feathered-wing, padlock,
  chaos-machine. NPC Lão Hỗn Nguyên (`npcs/chaos.png`) cũng tự vẽ (CC0). Cánh trên nhân vật: vẽ bằng
  code trong `doll.js` (cánh ánh sáng, vòng sáng dưới chân), không dùng ảnh.
- Tự vẽ cho game này (CC0, Phase 4): gem-life (Ngọc Sinh Mệnh). NPC Thủ Kho (`npcs/wardrobe.png`, 2026-11-07)
  dùng lại hình người của Thợ Mộc cũ (`npcs/carpenter.png`, bộ Dungeon Crawl Stone Soup CC0 ở trên) thay hình cái tủ.

## Hình nhân vật LPC (`priv/static/assets/lpc/`)

Từ 2026-11-15 hình nhân vật và NPC người dùng **Universal LPC Spritesheet Character Generator**
(https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator), đã đổi màu và cắt hoạt ảnh bằng
`scripts/lpc/build.py`. Giấy phép theo từng file (OGA-BY 3.0, CC-BY-SA 3.0, GPL 3.0, CC0…); tác giả, giấy phép, nguồn của
mọi file dùng tới: `priv/static/assets/lpc/CREDITS.txt`. Hình nhân vật Dungeon Crawl cũ (`assets/doll/`) đã bỏ.

## Thú cưng (`pets/`)

Cũng từ bộ tile Dungeon Crawl Stone Soup ở trên (CC0): thú (`mon/animals`, `mon/hippogriff`), NPC Thợ Mộc (`deep_dwarf`) và
Người Nuôi Thú (`halfling`). Hình dự phòng cho 6 thú theo MU (`pets/panda`, `raven`, `angel`, `satan`, `spirit`,
`daemon`): `mon/animals/black_bear`, `mon/animals/caustic_shrike`, `mon/holy/cherub`, `mon/demons/red_devil`,
`mon/nonliving/insubstantial_wisp`, `mon/demons/crimson_imp` (hình MU thật của anh nằm ở `assets_src/private/`, không vào git). Đã đối chiếu từng file với danh sách chưa rõ giấy phép
(`TILES_UNDER_UNKNOWN_LICENSE.md`) và chỉ dùng file không có trong danh sách đó.

## Món ăn, quà lễ hội, NPC mới (`food/`, `items/`, `npcs/`)

Cũng từ bộ tile Dungeon Crawl Stone Soup ở trên (CC0), đã đối chiếu với danh sách chưa rõ giấy
phép: món ăn (`item/food`: meat_ration, bread_ration, pizza, fruit), quà lễ hội
(`item/food/lump_of_royal_jelly`, `item/food/orange`, `item/misc/misc_box`, `item/food/apple`), NPC Bác Đầu Bếp (`mon/human`) và
Người Tổ Chức Hội (`mon/unique/eustachio`).

## Hình cá (`priv/static/assets/items/`)

- `fish_gold.png` (giant_goldfish), `fish_eel.png` (electric_eel), `old_boot.png` (boots1_brown):
  từ bộ tile Dungeon Crawl Stone Soup ở trên (CC0).
- `fish_small.png`, `fish_carp.png`: tự vẽ cho game này (CC0).

## Lá bài Tiến Lên (`priv/static/assets/cards/`, Phase 17)

52 lá và mặt sau (`1B.svg`) của **Adrian Kennard** (https://www.me.uk/cards/), phát hành
**CC0** (public domain); lấy từ repo `biennguyen94/Tien-Len-Mien-Nam` (cũng dùng bộ này).
NPC Bà Chủ Sòng (`npcs/dealer.png`) và icon `icons/card-fan.svg`: tự vẽ cho game này (CC0).
Icon `icons/gear.svg` (Menu → Cài đặt): tự vẽ cho game này (CC0).
Icon `icons/paw.svg` (Menu → Thú cưng, dấu chân thú): tự vẽ cho game này (CC0).
Icon `icons/guide-book.svg` (Menu → Cẩm nang, sách có dấu hỏi): tự vẽ cho game này (CC0).

## Âm thanh

Không dùng file âm thanh: mọi hiệu ứng được tổng hợp trong trình duyệt bằng Web Audio
(`priv/static/js/sound.js`).

Hình đồ gốc MU (`mu_items/`) không nằm trong repo, xem `docs/ITEMS_PHASE15B.md`.

## Hồ Long Vương, thú Long Vương (`tiles/`, `pets/long_vuong.png`, `npcs/fisher.png`, `items/dragon_bait.png`)

Dựng bằng `scripts/long_vuong_assets.sh` từ bộ tile Dungeon Crawl Stone Soup ở trên (CC0, đã đối chiếu với danh sách chưa rõ
giấy phép): Long Vương (`mon/dragons/quicksilver_dragon`, tô dải màu vàng kim), Ông Lão Câu Cá (`mon/unique/joseph`, vẽ thêm cần
câu), nước sâu Vực Rồng (`dngn/water/deep_water`), cây đước (`dngn/trees/mangrove1`), tượng rồng vàng (`dngn/statues/statue_dragon`).
Bến / cầu gỗ (`pier_v`, `pier_h`), thuyền (`boat`), sen (`lotus`), đèn lồng (`lantern`), hũ Mồi Rồng: tự vẽ cho game này (CC0).

## Đồi Sáo Diều, Chim Lạc, Hắc Long (`priv/static/assets/sky/`, `pets/chim_lac.png`, `pets/hac_long*.png`, `items/…`, `tiles/sky.png`, `npcs/kite_maker.png`)

Dựng bằng `scripts/sky_assets.py` và `scripts/sky_svg_icons.cjs` từ:
- **Chim Lạc** (`sky/chim_lac.png`, `pets/chim_lac.png`): 6 khung bay của **Phoenix (reborn)** của **Chasersgaming**
  (https://opengameart.org/content/phoenix-reborn), giấy phép **CC0 1.0**; tô lại màu đồng thau (trống đồng Đông Sơn).
- **Đàn Hạc** (`sky/hac.png`): **Animated Birds (32x32)** của **MoikMellah** (https://opengameart.org/content/animated-birds-32x32),
  giấy phép **CC0 1.0**; bỏ nền hồng.
- **Mây trôi** (`sky/cloud1.png` … `cloud5.png`, đang dùng): **Cloud Set** của **Sam** (https://opengameart.org/content/cloud-set), giấy phép **CC0 1.0**; bỏ nền xanh, tách từng đám. `sky/clouds.png` (bản pixel cũ, không còn dùng): **Clouds** của **Igor Gundarev** (https://opengameart.org/content/clouds), CC0 1.0.
- **Bọc Trăm Trứng** (`sky/egg.png`, `items/boc_tram_trung.png`): quả trứng đen vân dung nham trong **Dragon Eggs** của **MELLE**
  (https://opengameart.org/content/dragon-eggs), giấy phép **CC0 1.0**.
- **Hắc Long (thú)** (`pets/hac_long.png`, `sky/hac_long.png`, bản Chân Thân có quầng tím): hình Hắc Long ở màn đăng nhập (Cethiel, CC0, ở trên).
- **Icon vật phẩm** Lông Hạc (`feather`, Lorc), Mảnh Mây (`cloud-ring`, Lorc), Mảnh Sao (`fragmented-meteor`, Lorc), Sáo Đồng
  (`flute`, Delapouite), Dây Diều Đứt (`kite`, Delapouite): **game-icons.net**, giấy phép **CC BY 3.0** (như mục Icon ở trên), đã tô màu.
- Trời (dải chuyển màu, ánh nắng, sương chân trời, cỏ mép đồi), diều và dây diều: vẽ bằng code trong `map.js` (CC0); `tiles/sky.png` chỉ còn dùng cho bản đồ nhỏ. NPC Ông Lão Làm Diều
  (`npcs/kite_maker.png`) tô lại từ người dân Làng (`npcs/elder.png`, bộ Dungeon Crawl Stone Soup CC0 ở trên).
  Võ Sư (`npcs/vo_su.png`) dùng lại hình `npcs/elder.png` (cùng bộ CC0); hình LPC của Võ Sư ghép từ các mảnh LPC đã ghi ở
  mục LPC (`scripts/lpc/mapping.py`).
  Bao cát Võ Đường (`npcs/bao_cat.png`, `monsters/training_bag.png`): tự vẽ bằng mã (`scripts/gen_bao_cat.py`, pixel art 32×32), không lấy từ nguồn ngoài.

## Thần thú Tứ Cực (`monsters/pole_*.png`, `npcs/pole_*.png`)

Dựng bằng `scripts/pole_beasts.py` từ ảnh gốc ở `assets_src/pole_beasts/` (cắt khung, phóng to, bỏ nền, tô lại màu):

- Thanh Long (`pole_dong`): một rồng trong **RPG Enemies: 11 Dragons** của **Stephen "Redshrike" Challener**
  (https://opengameart.org/content/rpg-enemies-11-dragons), giấy phép **CC-BY 3.0** (https://creativecommons.org/licenses/by/3.0/).
- Chu Tước (`pole_nam`): **Phoenix Reborn** của **ChasersGaming** (https://opengameart.org/content/phoenix-reborn), giấy phép **CC0**.
- Bạch Hổ (`pole_tay`): **Snow Lion** của **Tracy** (https://opengameart.org/content/snow-lion), giấy phép **CC-BY 3.0**; đã bỏ
  nền đen, sơn thêm vằn.
- Huyền Vũ (`pole_bac`): **Snappa Kappa** của **crisisworks** (https://opengameart.org/content/snappa-kappa), giấy phép
  **CC-BY 4.0** (https://creativecommons.org/licenses/by/4.0/); đã tô lại màu mai và da.


## Quốc kỳ (`priv/static/assets/flags/*.svg`)

**flag-icons** 7.2.3 của **Panayiotis Lipiridis** (https://github.com/lipis/flag-icons), giấy phép **MIT**
(Copyright (c) 2013 Panayiotis Lipiridis). Chép nguyên các tệp tỉ lệ 4:3 có mã 2 chữ, không sửa.

Cảm ơn các tác giả.

Hình `npcs/plinth.png` (bệ tượng Đài Vinh Danh) và `npcs/wanted.png` (Bảng Truy Nã): tự vẽ cho game này bằng `scripts/gen_hof_assets.py` (CC0).
