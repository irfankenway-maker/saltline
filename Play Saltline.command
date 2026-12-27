#!/bin/bash
# Double-click to play. Only this Mac can reach the game. Closing this window stops it; your match is kept.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:$HOME/.local/bin"
command -v node >/dev/null || { echo "Node.js was not found, so the game can't start."; read -r; exit 1; }
[ -f dist/index.html ] || node node_modules/vite/bin/vite.js build || { echo "The game could not be built."; read -r; exit 1; }
URL=http://localhost:5190/
if curl -s -o /dev/null "$URL"; then open "$URL"; exit 0; fi
echo "Saltline is running at $URL"; echo "Leave this window open while you play."
( for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -o /dev/null "$URL" && break; done; open -a "Google Chrome" "$URL" 2>/dev/null || open "$URL" ) &
exec node node_modules/vite/bin/vite.js preview --port 5190 --strictPort
