$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv3.out'
$errF = Join-Path $env:TEMP 'pv3.err'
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
"URL: $url"

try {
  $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8784/' -UseBasicParsing -TimeoutSec 20
  "simulator page: $($r.StatusCode) len=$($r.RawContentLength)"
  $html = $r.Content
  $scripts = [regex]::Matches($html, 'src="([^"]+\.js[^"]*)"')
  "scripts found: $($scripts.Count)"
  foreach ($s in $scripts) {
    $src = $s.Groups[1].Value
    $full = if ($src -match '^https?:') { $src } else { 'http://127.0.0.1:8784/' + $src.TrimStart('/') }
    try {
      $js = Invoke-WebRequest -Uri $full -UseBasicParsing -TimeoutSec 20
      $text = $js.Content
      "--- $full  len=$($text.Length) ---"
      $hits = [regex]::Matches($text, '.{80}(package\.zip|__sim/session|\.zip).{120}')
      foreach ($h in $hits) { "  >> " + ($h.Value -replace '\s+', ' ') }
    } catch { "  fetch failed: $full" }
  }
} catch { "PAGE FETCH FAILED: $($_.Exception.Message)" }
if (-not $p.HasExited) { $p.Kill() }
