defmodule HacLong.Bots.ChatTest do
  @moduledoc "DECISIONS \"Quản trị: bật / tắt bot chat\": tắt thì máy chơi trong sòng bài không nói (câu Tết), bật lại thì nói."
  use ExUnit.Case, async: false

  alias HacLong.Bots
  alias HacLong.TienLen.Tet

  setup do
    mode = Tet.mode()
    Tet.set_mode("on")

    on_exit(fn ->
      Bots.set_chat(true)
      Tet.set_mode(mode)
    end)

    :ok
  end

  test "tắt bot chat: máy chơi không có câu nói; bật lại: có" do
    Bots.set_chat(true)
    assert Bots.chat_on?()
    with_lines = Tet.bot_lines(:start, :xd)
    assert with_lines != []

    Bots.set_chat(false)
    refute Bots.chat_on?()
    assert Tet.bot_lines(:start, :xd) == []
    assert Tet.bot_say(:start, :xd) == nil

    Bots.set_chat(true)
    assert Tet.bot_lines(:start, :xd) == with_lines
  end
end
