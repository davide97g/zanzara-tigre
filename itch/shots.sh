#!/usr/bin/env bash
# Screenshot itch (420x640, muto) + copertina 630x500. Uscita: itch/out/
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/itch/out"
mkdir -p "$OUT/screenshots"
bun run build >/dev/null
bunx serve dist -l 5351 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; agent-browser close >/dev/null 2>&1 || true' EXIT
until curl -s -o /dev/null localhost:5351/; do sleep 0.5; done
ab() { agent-browser "$@" >/dev/null; }
ab set viewport 420 640
ab open "http://localhost:5351/?muto"
sleep 1.5
ab eval 'document.activeElement.blur(); 1'
ab screenshot "$OUT/screenshots/01-titolo.png"
ab open "http://localhost:5351/?muto&via&bot"
sleep 9
ab screenshot "$OUT/screenshots/02-volo.png"
sleep 7
ab screenshot "$OUT/screenshots/03-racchette.png"
ab set viewport 630 500
ab open "http://localhost:5351/?muto&cover"
sleep 1.5
ab eval 'document.getElementById("mute").style.display="none"; 1'
ab screenshot "$OUT/cover.png"
ls -R "$OUT"
