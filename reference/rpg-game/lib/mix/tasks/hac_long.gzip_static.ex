defmodule Mix.Tasks.HacLong.GzipStatic do
  @shortdoc "Nén sẵn js / css / từ điển (.gz) để Plug.Static gửi bản nén (bản release)"
  @moduledoc """
  Ghi `<file>.gz` cạnh mỗi file `priv/static/js/*.js`, `css/*.css`, `i18n/*.json` và `assets/lpc/parts.json`
  (DECISIONS "Kỹ thuật F1–F3"). `Plug.Static` chỉ gửi bản nén có sẵn, không tự nén; bật bằng
  `config :hac_long, :static_gzip, true` (`config/prod.exs`). Dockerfile chạy lệnh này sau `mix compile`.

      mix hac_long.gzip_static            # nén
      mix hac_long.gzip_static --clean    # xóa các file .gz đã sinh

  File `.gz` bị git / Docker bỏ qua (sinh lại khi build), nên không có bản nén cũ lệch với file gốc.
  Máy dev không bật `:static_gzip`: lỡ còn `.gz` cũ cũng không được gửi.
  """
  use Mix.Task

  @globs ~w(js/*.js css/*.css i18n/*.json assets/lpc/parts.json)

  @impl true
  def run(args) do
    files = Enum.flat_map(@globs, &Path.wildcard(Path.join("priv/static", &1)))

    if "--clean" in args do
      gz = Enum.filter(Enum.map(files, &(&1 <> ".gz")), &File.exists?/1)
      Enum.each(gz, &File.rm!/1)
      Mix.shell().info("Đã xóa #{length(gz)} file .gz")
    else
      {raw, packed} =
        Enum.reduce(files, {0, 0}, fn f, {a, b} ->
          data = File.read!(f)
          z = :zlib.gzip(data)
          File.write!(f <> ".gz", z)
          {a + byte_size(data), b + byte_size(z)}
        end)

      Mix.shell().info(
        "Đã nén #{length(files)} file: #{div(raw, 1024)} KB → #{div(packed, 1024)} KB"
      )
    end
  end
end
