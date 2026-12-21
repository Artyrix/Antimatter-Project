#!/usr/bin/env bash
# Lance le serveur local du jeu (s'il ne tourne pas déjà) puis ouvre le navigateur.
cd "$(dirname "$(readlink -f "$0")")"
PORT=8480
if ! ss -ltn | grep -q ":$PORT "; then
  setsid python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
  sleep 0.6
fi
xdg-open "http://127.0.0.1:$PORT/" >/dev/null 2>&1 &
