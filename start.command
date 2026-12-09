#!/bin/bash
# Double-click (macOS) to start Thai Study on http://localhost:8642 and open it in the browser.
# Running from localhost (instead of opening index.html directly) lets the browser use the
# microphone for the pronunciation check.
cd "$(dirname "$0")"
PORT=8642
open "http://localhost:$PORT/index.html" 2>/dev/null || xdg-open "http://localhost:$PORT/index.html" 2>/dev/null &
echo "Thai Study is running at http://localhost:$PORT — close this window to stop it."
python3 -m http.server "$PORT" --bind 127.0.0.1
