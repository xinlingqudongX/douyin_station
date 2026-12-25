$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv20.out'
$errF = Join-Path $env:TEMP 'pv20.err'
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

$shot = Join-Path $env:TEMP 'cat-balloon-shot.png'
Remove-Item $shot -ErrorAction SilentlyContinue
Push-Location "D:\project\douyin_station\tools"
node cdp-fulfill.mjs $url $shot 2>&1
"node exit=$LASTEXITCODE"
Pop-Location

if (-not $p.HasExited) { $p.WaitForExit(60000) | Out-Null }
"cli exit=$($p.ExitCode)"
if (Test-Path $outF) { Get-Content $outF -Raw }
if (Test-Path $shot) { "SHOT: $shot  $((Get-Item $shot).Length) bytes" }
