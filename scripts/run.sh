#!/bin/sh
# Run Battle Room on this machine and open it in the browser (Linux, macOS, WSL).
#   scripts/run.sh            Docker if it is running, otherwise Node 22+
#   scripts/run.sh --node     always Node        PORT=9000 scripts/run.sh   another port
#   scripts/run.sh --stop     stop the Docker version
# Open the game from another device on the same network at http://<this machine's address>:PORT/
set -eu
cd "$(dirname "$0")/.."
PORT="${PORT:-8790}"; export PORT
URL="http://localhost:$PORT/"
MODE="${1:-}"

say() { printf '\033[1m%s\033[0m\n' "$*"; }
open_browser() {
  [ "${NO_BROWSER:-}" = 1 ] && return 0
  for o in wslview xdg-open open; do command -v "$o" >/dev/null 2>&1 && { "$o" "$URL" >/dev/null 2>&1 & return 0; }; done
  command -v cmd.exe >/dev/null 2>&1 && { cmd.exe /c start "" "$URL" >/dev/null 2>&1; return 0; }
  return 0
}
wait_up() {
  i=0; until curl -sf "http://localhost:$PORT/healthz" >/dev/null 2>&1; do
    i=$((i + 1)); [ "$i" -gt 180 ] && { say "The game did not come up on port $PORT."; exit 1; }; sleep 1
  done
}

if [ "$MODE" = --stop ]; then docker compose down; exit 0; fi

if [ "$MODE" != --node ] && command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  say "Building and starting with Docker (the first time takes a few minutes)..."
  docker compose up -d --build
  wait_up; say "Battle Room is running at $URL  (stop it with: scripts/run.sh --stop)"; open_browser
  exit 0
fi

command -v node >/dev/null 2>&1 || { say "Needs Docker or Node.js 22 or newer: https://nodejs.org/"; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || { say "Node.js 22 or newer is needed (found $(node -v))."; exit 1; }
# install only when the lockfile changed since the last install: later runs start in seconds
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  say "Installing (once; a few minutes)..."; npm ci --no-audit --no-fund --loglevel=error
fi
say "Building..."; npm run build --silent
node server/serve.mjs "$PORT" &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' INT TERM EXIT
wait_up; say "Battle Room is running at $URL  (Ctrl+C stops it)"; open_browser
wait $SERVER
