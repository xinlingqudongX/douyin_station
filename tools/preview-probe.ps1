param(
  [string]$Dir = "D:\project\douyin_station\cat-balloon",
  [string]$Scene = "feed"
)
$ErrorActionPreference = 'Continue'
$outF = Join-Path $env:TEMP 'pv.out'
$errF = Join-Path $env:TEMP 'pv.err'
Remove-Item $outF, $errF -ErrorAction SilentlyContinue

$cliArgs = @('preview', $Dir, '--json', '--verbose', '--no-open', '--port', '0', '--scene', $Scene)
$p = Start-Process -FilePath 'douyin-interact-bridge-cli' -ArgumentList $cliArgs -RedirectStandardOutput $outF -RedirectStandardError $errF -PassThru -WindowStyle Hidden

$url = $null
for ($i = 0; $i -lt 240; $i++) {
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
if ($url) {
  "OPENED: $url"
  Start-Process $url
} else {
  "NO_URL (exited=$($p.HasExited))"
}
if (-not $p.HasExited) { $p.WaitForExit(180000) | Out-Null }
"exit=$($p.ExitCode)"
"--- stdout ---"
if (Test-Path $outF) { Get-Content $outF -Raw }
"--- stderr ---"
if (Test-Path $errF) { Get-Content $errF -Raw }
