$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv9.out'
$errF = Join-Path $env:TEMP 'pv9.err'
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

$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$profile = Join-Path $env:TEMP ('chrome-clean-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
"profile: $profile"
$chromeArgs = @('--user-data-dir=' + $profile, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-features=Translate', $url)
Start-Process -FilePath $chrome -ArgumentList $chromeArgs | Out-Null

if (-not $p.HasExited) { $p.WaitForExit(150000) | Out-Null }
"exit=$($p.ExitCode)"
if (Test-Path $outF) { Get-Content $outF -Raw }
