defmodule HacLong.Application do
  # See https://hexdocs.pm/elixir/Application.html
  # for more information on OTP Applications
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    HacLong.Leaderboard.init_cache()
    # lỗi gần đây cho Quản trị → 🩺 Sức khỏe server
    HacLong.ErrorLog.install()

    children = [
      HacLongWeb.Telemetry,
      HacLong.Repo,
      {DNSCluster, query: Application.get_env(:hac_long, :dns_cluster_query) || :ignore},
      {Phoenix.PubSub, name: HacLong.PubSub},
      HacLong.RateLimit,
      HacLong.Accounts.WsTicket,
      HacLong.Chat,
      HacLong.WorldBoss,
      HacLong.LakeEvent,
      HacLong.SkyEvent,
      # Phase 8: Huyết Nguyệt ở Pháp Trường (DECISIONS "Pháp Trường Huyết Nguyệt")
      HacLong.BloodMoon,
      # thang vùng chuyển sinh co giãn theo người chơi (DECISIONS "Thang vùng co giãn theo server")
      HacLong.Adaptive,
      HacLong.World.SecretWatch,
      HacLong.Party,
      HacLong.Trade,
      HacLong.Slay,
      # Tiến Lên (Phase 17): mỗi phòng một tiến trình
      {Registry, keys: :unique, name: HacLong.TienLen.RoomRegistry},
      {DynamicSupervisor, name: HacLong.TienLen.RoomSupervisor, strategy: :one_for_one},
      {Registry, keys: :unique, name: HacLong.XiDach.Registry},
      {DynamicSupervisor, name: HacLong.XiDach.RoomSupervisor, strategy: :one_for_one},
      {Registry, keys: :unique, name: HacLong.BauCua.Registry},
      {DynamicSupervisor, name: HacLong.BauCua.RoomSupervisor, strategy: :one_for_one},
      # Lô tô (DECISIONS "Lô tô")
      {Registry, keys: :unique, name: HacLong.Loto.Registry},
      {DynamicSupervisor, name: HacLong.Loto.RoomSupervisor, strategy: :one_for_one},
      # dọn "Ván đã chơi" của sòng bài mỗi đêm (DECISIONS "Giới hạn ván đã chơi")
      HacLong.GameHistory,
      # Tứ Cực (DECISIONS "Tứ Cực: canh cực")
      HacLong.Poles,
      HacLong.Battlefield,
      HacLong.Invasion,
      # Rồng Đỏ / Phù Thủy Trắng xâm lăng (B-20)
      HacLong.Raids,
      # Công Thành Chiến (B-22)
      HacLong.CastleSiege,
      # Bảng Truy Nã, Đài Vinh Danh (DECISIONS "Bảng Truy Nã", "Đài Vinh Danh"; sau Tứ Cực, Công Thành)
      HacLong.Bounty,
      HacLong.HallOfFame,
      # Hỗn Chiến Thành (B-19)
      HacLong.ChaosCastle,
      # Quảng Trường Quỷ (Phase 18 M1): bảng xếp hạng ngày + thưởng top 3
      HacLong.DevilSquareBoard,
      # Quảng Trường Quỷ / Lâu Đài Máu / Kalima đánh chung: mỗi phòng một tiến trình
      {Registry, keys: :unique, name: HacLong.EventRoom.Registry},
      {DynamicSupervisor, name: HacLong.EventRoom.Supervisor, strategy: :one_for_one},
      {Registry, keys: :unique, name: HacLong.Game.Registry},
      {DynamicSupervisor, name: HacLong.Game.SessionSupervisor, strategy: :one_for_one},
      # mỗi bản đồ dùng chung (Làng, các vùng) một tiến trình
      {Registry, keys: :unique, name: HacLong.World.Registry},
      %{
        id: HacLong.World.MapSupervisor,
        type: :supervisor,
        start:
          {Supervisor, :start_link,
           [
             Enum.map(HacLong.World.Maps.shared_ids(), &HacLong.World.MapServer.child_spec/1),
             [strategy: :one_for_one, name: HacLong.World.MapSupervisor]
           ]}
      },
      # Phase 16: người chơi AI (sau bản đồ và Session)
      HacLong.Bots,
      # Quản trị: đếm ngược / bật bảo trì, thông báo hẹn giờ
      HacLong.AdminTools.Clock,
      # Start to serve requests, typically the last entry
      HacLongWeb.Endpoint
    ]

    # See https://hexdocs.pm/elixir/Supervisor.html
    # for other strategies and supported options
    opts = [strategy: :one_for_one, name: HacLong.Supervisor]
    Supervisor.start_link(children, opts)
  end

  # Tell Phoenix to update the endpoint configuration
  # whenever the application is updated.
  @impl true
  def config_change(changed, _new, removed) do
    HacLongWeb.Endpoint.config_change(changed, removed)
    :ok
  end
end
