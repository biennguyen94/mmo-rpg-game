import Config

# Do not print debug messages in production
config :logger, level: :info

# Plug.Static gửi file .gz nén sẵn (Dockerfile chạy `mix hac_long.gzip_static`)
config :hac_long, :static_gzip, true

# Runtime production configuration, including reading
# of environment variables, is done on config/runtime.exs.
