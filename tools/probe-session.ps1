$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv4.out'
$errF = Join-Path $env:TEMP 'pv4.err'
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
"SESSION_BASE: $cliParam"

$headers = @{
  'User-Agent' = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'
  'Referer'    = 'http://127.0.0.1:8784/'
  'Origin'     = 'http://127.0.0.1:8784'
  'Accept'     = '*/*'
}

foreach ($path in @('package.zip', '', 'game.js', 'index.html')) {
  $u = $cliParam + $path
  try {
    $r = Invoke-WebRequest -Uri $u -Headers $headers -UseBasicParsing -TimeoutSec 20
    $bytes = $r.Content
    $len = if ($bytes -is [byte[]]) { $bytes.Length } else { $bytes.Length }
    $magic = ''
    if ($bytes -is [byte[]] -and $bytes.Length -ge 4) {
      $magic = ($bytes[0..3] | ForEach-Object { $_.ToString('X2') }) -join ' '
    }
    "OK   {0,-14} status={1} len={2} magic=[{3}] type={4}" -f ($path -replace '^$','(root)'), $r.StatusCode, $len, $magic, $r.Headers['Content-Type']
  } catch {
    "FAIL {0,-14} {1}" -f ($path -replace '^$','(root)'), $_.Exception.Message
  }
}
if (-not $p.HasExited) { $p.Kill() }
