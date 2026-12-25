$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv5.out'
$errF = Join-Path $env:TEMP 'pv5.err'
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
$headers = @{ 'Referer' = 'http://127.0.0.1:8784/'; 'Origin' = 'http://127.0.0.1:8784' }

$dest = Join-Path $env:TEMP 'served.zip'
Remove-Item $dest -ErrorAction SilentlyContinue
Invoke-WebRequest -Uri ($cliParam + 'package.zip') -Headers $headers -OutFile $dest -UseBasicParsing -TimeoutSec 30
"served size: $((Get-Item $dest).Length)"

Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($dest)
"entries: $($z.Entries.Count)"
foreach ($e in $z.Entries) {
  "  {0,-46} raw={1,-8} len={2,-8} method={3}" -f $e.FullName, $e.CompressedLength, $e.Length, $e.CompressionMethod
}
$z.Dispose()

"--- 与 pack 产物对比 ---"
$pack = "D:\project\douyin_station\cat-balloon\.douyin-interact-bridge-cli\douyin-interact-content.zip"
$z2 = [System.IO.Compression.ZipFile]::OpenRead($pack)
"pack entries: $($z2.Entries.Count)"
$z2.Dispose()
"served sha256: $((Get-FileHash $dest -Algorithm SHA256).Hash)"
"pack   sha256: $((Get-FileHash $pack -Algorithm SHA256).Hash)"
if (-not $p.HasExited) { $p.Kill() }
