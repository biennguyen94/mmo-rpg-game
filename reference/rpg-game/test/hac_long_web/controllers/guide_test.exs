defmodule HacLongWeb.GuideTest do
  @moduledoc "Cẩm nang người chơi (DECISIONS \"Cẩm nang người chơi\"): trang tĩnh ở /camnang/."
  use HacLongWeb.ConnCase, async: true

  test "/camnang chuyển tới trang cẩm nang; trang và ảnh được phục vụ", %{conn: conn} do
    assert redirected_to(get(conn, "/camnang")) == "/camnang/index.html"

    page = get(build_conn(), "/camnang/index.html")
    assert page.status == 200
    assert page.resp_body =~ "Cẩm nang Hắc Long"

    for [src] <- Regex.scan(~r/src="(img\/[^"]+)"/, page.resp_body) |> Enum.map(&tl/1) do
      assert get(build_conn(), "/camnang/" <> src).status == 200, src
    end
  end
end
