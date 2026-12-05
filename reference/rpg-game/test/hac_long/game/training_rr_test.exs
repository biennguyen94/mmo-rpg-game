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

  test "bản sao trong Võ Đường theo luật đồ sát cả hai chiều; đối thủ máy không phản sát thương 2 lần" do
    {_, p} = HacLong.Game.Commands.run(nil, %{"act" => "create", "name" => "Vd", "cls" => "dk"})
    c = Training.copy(p, 1)
    assert c.training == true and not Map.has_key?(c, :arena)

    # bản sao trong trận riêng của đối thủ máy không phản (phản tính 1 lần ở trận của người thách đấu)
    mi = HacLong.Game.Engine.mirror(Training.dummy("dw", 0, "max"), Map.put(c, :reflect, 0.2))
    assert mi.battle.monster.reflect == 0
  end
end
