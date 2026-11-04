# Run Battle Room on this machine and open it in the browser (Windows PowerShell 5+ or PowerShell 7).
#   powershell -ExecutionPolicy Bypass -File scripts\run.ps1           Docker if it is running, otherwise Node 22+
#   powershell -ExecutionPolicy Bypass -File scripts\run.ps1 -Node     always Node
#   powershell -ExecutionPolicy Bypass -File scripts\run.ps1 -Stop     stop the Docker version
#   -Port 9000 for another port, -NoBrowser to not open one
# Just want to play? The installer from the Releases page needs none of this.
param([switch]$Node, [switch]$Stop, [switch]$NoBrowser, [int]$Port = $(if ($env:PORT) { [int]$env:PORT } else { 8790 }))
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:PORT = "$Port"
$url = "http://localhost:$Port/"
function Say($t) { Write-Host $t -ForegroundColor Cyan }
function Wait-Up {
  for ($i = 0; $i -lt 180; $i++) {
    # 127.0.0.1, not localhost: Windows resolves localhost to ::1 first, and the server listens on IPv4, so every try on
    # localhost spent about two seconds on ::1 before falling back: as long as the old two-second timeout, so it failed
    try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://127.0.0.1:$Port/healthz").StatusCode -eq 200) { return } } catch { }
    Start-Sleep -Seconds 1
  }
  throw "The game did not come up on port $Port."
}
function Open-Game { if (-not $NoBrowser) { Start-Process $url } }
function Have($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

if ($Stop) { docker compose down; exit $LASTEXITCODE }

$dockerUp = $false
if (-not $Node -and (Have docker)) { docker info *> $null; $dockerUp = ($LASTEXITCODE -eq 0) }
if ($dockerUp) {
  Say 'Building and starting with Docker (the first time takes a few minutes)...'
  docker compose up -d --build; if ($LASTEXITCODE) { exit $LASTEXITCODE }
  Wait-Up; Say "Battle Room is running at $url  (stop it with: scripts\run.ps1 -Stop)"; Open-Game
  exit 0
}

if (-not (Have node)) { throw 'Needs Docker Desktop or Node.js 22 or newer: https://nodejs.org/ (or use the installer from the Releases page)' }
if ([int](node -p "process.versions.node.split('.')[0]") -lt 22) { throw "Node.js 22 or newer is needed (found $(node -v))." }
# install only when the lockfile changed since the last install: later runs start in seconds
$stamp = 'node_modules\.package-lock.json'
if (-not (Test-Path $stamp) -or (Get-Item 'package-lock.json').LastWriteTime -gt (Get-Item $stamp).LastWriteTime) {
  Say 'Installing (once; a few minutes)...'
  npm ci --no-audit --no-fund --loglevel=error; if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
Say 'Building...'
npm run build --silent; if ($LASTEXITCODE) { exit $LASTEXITCODE }
$server = Start-Process node -ArgumentList 'server/serve.mjs', "$Port" -NoNewWindow -PassThru
try { Wait-Up; Say "Battle Room is running at $url  (Ctrl+C stops it)"; Open-Game; $server.WaitForExit() }
finally { if (-not $server.HasExited) { Stop-Process -Id $server.Id } }
