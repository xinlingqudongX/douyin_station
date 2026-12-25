$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv12.out'
$errF = Join-Path $env:TEMP 'pv12.err'
Remove-Item $outF, $errF -ErrorAction SilentlyContinue

$cliArgs = @('preview', $dir, '--no-open', '--port', '0', '--scene', 'feed')
$p = Start-Process -FilePath 'douyin-interact-bridge-cli' -ArgumentList $cliArgs -RedirectStandardOutput $outF -RedirectStandardError $errF -PassThru -WindowStyle Hidden

$url = $null
for ($i = 0; $i -lt 200; $i++) {
  Start-Sleep -Milliseconds 250
  if (Test-Path $errF) {
    $raw = Get-Content $errF -Raw -ErrorAction SilentlyContinue
    if ($raw) {
      $m = [regex]::Match($raw, 'https?://[A-Za-z0-9.:/_%#?=&+-]+')
      if ($m.Success) { $url = $m.Value; break }
    }
  }
  if ($p.HasExited) { break }
}
if (-not $url) { "NO_URL"; if (-not $p.HasExited) { $p.Kill() }; exit 1 }

$frag = ($url -split '#', 2)[1]
$cliParam = [uri]::UnescapeDataString((($frag -split '&', 2)[0]).Substring(4))
$target = $cliParam + 'package.zip'
"TARGET: $target"
""
"=== A) 无 Origin（模拟 Chrome 实际发的请求） ==="
& curl.exe -sS -D - -o NUL -H "Referer: http://127.0.0.1:8784/" $target
""
"=== B) 带 Origin: http://127.0.0.1:8784 ==="
& curl.exe -sS -D - -o NUL -H "Referer: http://127.0.0.1:8784/" -H "Origin: http://127.0.0.1:8784" $target
""
"=== C) 带 Origin: null ==="
& curl.exe -sS -D - -o NUL -H "Referer: http://127.0.0.1:8784/" -H "Origin: null" $target
if (-not $p.HasExited) { $p.Kill() }
