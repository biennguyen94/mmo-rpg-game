import Config

# Configure your database
#
# The MIX_TEST_PARTITION environment variable can be used
# to provide built-in test partitioning in CI environment.
# Run `mix help test` for more information.
config :hac_long, HacLong.Repo,
  username: "postgres",
  password: "postgres",
  hostname: "localhost",
  database: "hac_long_test#{System.get_env("MIX_TEST_PARTITION")}",
  pool: Ecto.Adapters.SQL.Sandbox,
  pool_size: System.schedulers_online() * 2

# We don't run a server during test. If one is required,
# you can enable the server option below.
config :hac_long, HacLongWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: 4002],
  secret_key_base: "B/uddAeH7UpbZT4W1w4hrpl07Jl9y3XBvyMIVQ64vFcAjIgG21gbVQGVekhDacZ/",
  server: false

# Print only warnings and errors during test
config :logger, level: :warning

# Initialize plugs at runtime for faster test compilation
config :phoenix, :plug_init_mode, :runtime

# Băm mật khẩu nhanh trong test
config :pbkdf2_elixir, :rounds, 1

# Quái đứng yên trong test để kết quả không phụ thuộc thời gian
config :hac_long, :wander_ms, nil

# Động Bí Ẩn: không tự thả trùm / đưa người ra (test gọi SecretWatch.tick/2)
config :hac_long, :secret_watch, auto: false
# Long Vương chỉ nổi khi test gọi LakeEvent.summon/1
config :hac_long, :lake_event, auto: false

# Chim Lạc / Đàn Hạc / sao băng / Long Phượng Hội chỉ hiện khi test gọi SkyEvent.summon/2
config :hac_long, :sky_event, auto: false

# Huyết Nguyệt không tự mở theo lịch hằng ngày khi test
config :hac_long, :blood_moon, auto: false
config :hac_long, :game_history, auto: false
config :hac_long, :bounty, auto: false
config :hac_long, :hall_of_fame, auto: false

# thang vùng: không đọc / ghi database, không tự tính lại
config :hac_long, :adaptive, load: false

# Trùm thế giới chỉ xuất hiện khi test gọi WorldBoss.spawn_now/1
config :hac_long, :world_boss,
  first_after_minutes: nil,
  every_minutes: nil,
  duration_minutes: 30,
  hp: 20_000

# sự kiện theo mùa tắt trong test (test sự kiện tự bật)
config :hac_long, :event, "none"

# Bảng xếp hạng không cache trong test (mỗi test một database sạch)
config :hac_long, :leaderboard_cache, false

# Golden Invasion không tự chạy theo lịch trong test (dùng HacLong.Invasion.start_now/1)
config :hac_long, :invasion, auto: false
config :hac_long, :devil_square_board, auto: false
config :hac_long, :chaos_castle, auto: false
config :hac_long, :raids, auto: false

# Tứ Cực: Tiên nhân không tự xâm chiếm theo lịch trong test (`HacLong.Poles.start_invasion/0`)
config :hac_long, :poles, auto: false
config :hac_long, :castle_siege, auto: false
config :hac_long, :battlefield, auto: false

# Phase 16: không chạy người chơi AI khi test
config :hac_long, :bots, count: 0

# Tiến Lên (Phase 17): không cược, không ghi ván, bot đánh ngay trong test (như repo gốc)
config :hac_long, :tienlen_recorder, nil
config :hac_long, :tienlen_economy, nil
config :hac_long, :tienlen_bot_delay, 0
config :hac_long, :tienlen_deal_wait, false
config :hac_long, :xidach_deal_wait, false

# ⚡ đánh người: nhịp nhanh như trước khi có `quick.pvp_tick_ms` (DECISIONS "Nhịp đánh người"); cả bộ test chạy với
# 1100 ms thì trận đấu trực tiếp trong slay_test hay bị trễ quá thời gian chờ
config :hac_long, :quick_pvp_tick_ms, 600
