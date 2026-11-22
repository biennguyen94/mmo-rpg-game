defmodule HacLong.Game.TrainingRrTest do
  # Võ Đường: vòng tròn hình nhân của quản trị chạy nền (quá giờ chờ 10 giây của trình duyệt), mỗi lúc một vòng
  use ExUnit.Case, async: false

  alias HacLong.Game.Training

  test "chạy nền, đang chạy thì từ chối vòng thứ hai, xong thì chạy lại được" do
    me = self()

    assert :ok =
             Training.start_round_robin(fn ->
               send(me, {:started, self()})

               receive do
                 :go -> send(me, :done)
               end
             end)

    assert :busy = Training.start_round_robin(fn -> :ok end)
    assert_receive {:started, pid}, 1000
    send(pid, :go)
    assert_receive :done, 1000
    Process.sleep(50)
    assert :ok = Training.start_round_robin(fn -> send(me, :again) end)
    assert_receive :again, 1000
  end

  test "vòng tròn trả tỉ lệ thắng 4 lớp" do
    r = Training.round_robin(0, "max", 1)
    assert Enum.sort(Map.keys(r)) == Enum.sort(Training.classes())
    assert Enum.all?(Map.values(r), &(&1 >= 0 and &1 <= 1))
  end
end
