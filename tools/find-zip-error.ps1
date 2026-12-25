$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv6.out'
$errF = Join-Path $env:TEMP 'pv6.err'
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

$jsUrl = 'http://127.0.0.1:8784/__sim/site-assets/index-CcBkcVa6.js'
$dest = Join-Path $env:TEMP 'sim-index.js'
Invoke-WebRequest -Uri $jsUrl -OutFile $dest -UseBasicParsing -TimeoutSec 30
"saved: $dest  $((Get-Item $dest).Length) bytes"

$text = [System.IO.File]::ReadAllText($dest, [System.Text.Encoding]::UTF8)
$needle = 'invalid zip data'
$idx = 0
$count = 0
while ($count -lt 4) {
  $i = $text.IndexOf($needle, $idx)
  if ($i -lt 0) { break }
  $start = [Math]::Max(0, $i - 900)
  $len = [Math]::Min(1800, $text.Length - $start)
  "--- hit at $i ---"
  $text.Substring($start, $len)
  $idx = $i + $needle.Length
  $count++
}
if (-not $p.HasExited) { $p.Kill() }
