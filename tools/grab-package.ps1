$ErrorActionPreference = 'Continue'
$dir = "D:\project\douyin_station\cat-balloon"
$outF = Join-Path $env:TEMP 'pv2.out'
$errF = Join-Path $env:TEMP 'pv2.err'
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

# 从 fragment 里解出会话基址
$frag = ($url -split '#', 2)[1]
$cliParam = ($frag -split '&', 2)[0]
$cliParam = [uri]::UnescapeDataString($cliParam.Substring(4))
"SESSION_BASE: $cliParam"

$dest = Join-Path $env:TEMP 'pkg-grab.zip'
Remove-Item $dest -ErrorAction SilentlyContinue
try {
  Invoke-WebRequest -Uri ($cliParam + 'package.zip') -OutFile $dest -UseBasicParsing -TimeoutSec 30
  $fi = Get-Item $dest
  "downloaded: $($fi.Length) bytes"
  $fs = [System.IO.File]::OpenRead($dest)
  $buf = New-Object byte[] 4
  $null = $fs.Read($buf, 0, 4)
  $fs.Close()
  "magic: " + (($buf | ForEach-Object { $_.ToString('X2') }) -join ' ')
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  try {
    $z = [System.IO.Compression.ZipFile]::OpenRead($dest)
    "entries: $($z.Entries.Count)"
    $z.Entries | Select-Object -First 8 | ForEach-Object { "  $($_.FullName)  $($_.Length)" }
    $z.Dispose()
  } catch {
    "ZIP OPEN FAILED: $($_.Exception.Message)"
  }
} catch {
  "DOWNLOAD FAILED: $($_.Exception.Message)"
}
if (-not $p.HasExited) { $p.Kill() }
