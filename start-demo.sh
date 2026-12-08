#!/usr/bin/env bash
# Starts everything needed for a local Pragya demo; Ctrl+C stops it all.
# Needs: MongoDB running (brew services start mongodb-community), Ollama with
# deepseek-r1:1.5b + embeddinggemma pulled, and the `chroma` CLI installed.
set -u
cd "$(dirname "$0")"
LOGS=/tmp/pragya-demo
mkdir -p "$LOGS"

# On Ctrl+C (or exit), stop every process this script started: the whole
# process group, so npm/nodemon/vite children go too. Services that were
# already running before the script started are not in this group.
cleanup() {
  trap - INT TERM EXIT
  echo; echo "Stopping..."
  kill -- -$$ 2>/dev/null
  exit 0
}
trap cleanup INT TERM EXIT

wait_for() { # url name
  for _ in $(seq 1 60); do curl -fsS -m 1 "$1" >/dev/null 2>&1 && { echo "  ✓ $2"; return 0; }; sleep 1; done
  echo "  ✗ $2 did not start (see $LOGS)"; return 1
}

echo "Starting Pragya demo (logs in $LOGS)"

pgrep -x mongod >/dev/null && echo "  ✓ MongoDB" \
  || echo "  ! MongoDB not running: brew services start mongodb-community"

if ! curl -fsS -m 1 http://localhost:11434/api/tags >/dev/null 2>&1; then
  ollama serve >"$LOGS/ollama.log" 2>&1 &
fi
wait_for http://localhost:11434/api/tags "Ollama"

if ! curl -fsS -m 1 http://localhost:8000/api/v2/heartbeat >/dev/null 2>&1; then
  chroma run --path backend/proxy/chroma_data --host localhost --port 8000 >"$LOGS/chroma.log" 2>&1 &
fi
wait_for http://localhost:8000/api/v2/heartbeat "ChromaDB"

(cd backend && npm run dev >"$LOGS/backend.log" 2>&1) &
wait_for http://localhost:5001/ "Backend (http://localhost:5001)"

(cd frontend && npx vite --port 5173 >"$LOGS/frontend.log" 2>&1) &
wait_for http://localhost:5173/ "Frontend"

echo
echo "Ready: open http://localhost:5173/chat   (Ctrl+C to stop everything)"
[ -z "${NO_OPEN:-}" ] && open http://localhost:5173/chat 2>/dev/null
wait
