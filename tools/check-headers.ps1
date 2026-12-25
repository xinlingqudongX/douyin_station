$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv8.out'
$errF = Join-Path $env:TEMP 'pv8.err'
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
"--- curl -sS -D - -o NUL ---"
& curl.exe -sS -D - -o NUL -H "Referer: http://127.0.0.1:8784/" -H "Origin: http://127.0.0.1:8784" $target
"--- curl -sS --raw -o file, first bytes ---"
$rawFile = Join-Path $env:TEMP 'raw-served.bin'
& curl.exe -sS --raw -o $rawFile -H "Referer: http://127.0.0.1:8784/" -H "Origin: http://127.0.0.1:8784" $target
"raw size: $((Get-Item $rawFile).Length)"
$fs = [System.IO.File]::OpenRead($rawFile)
$buf = New-Object byte[] 8
$null = $fs.Read($buf, 0, 8)
$fs.Close()
"raw magic: " + (($buf | ForEach-Object { $_.ToString('X2') }) -join ' ')
if (-not $p.HasExited) { $p.Kill() }
