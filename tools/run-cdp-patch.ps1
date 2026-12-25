$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv14.out'
$errF = Join-Path $env:TEMP 'pv14.err'
Remove-Item $outF, $errF -ErrorAction SilentlyContinue

$cliArgs = @('preview', $dir, '--json', '--no-open', '--port', '0', '--scene', 'feed')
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

Push-Location "D:\project\douyin_station\tools"
node cdp-patch-origin.mjs $url 'http://127.0.0.1:8784' 2>&1
Pop-Location

if (-not $p.HasExited) { $p.WaitForExit(30000) | Out-Null }
"cli exit=$($p.ExitCode)"
if (Test-Path $outF) { Get-Content $outF -Raw }
