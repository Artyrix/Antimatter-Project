#!/usr/bin/env bash
# Partie d'essai « début de phase II » : le simulateur joue la phase I comme un joueur normal,
# s'arrête à l'arrivée dans le système solaire, puis le jeu s'ouvre sur cette partie (sauvegarde à part).
# Usage : tools/instance.sh [--rejouer]   (--rejouer : refait la simulation, sinon reprend la partie figée)
cd "$(dirname "$(readlink -f "$0")")/.."
mkdir -p _saves
if [ ! -f _saves/p2.json ] || [ "$1" = "--rejouer" ]; then
  P1=1 DUMP=_saves/p2.json node tools/sim.mjs 6 | tail -3
fi
PORT=8480
if ! ss -ltn | grep -q ":$PORT "; then setsid python3 serve.py "$PORT" >/dev/null 2>&1 & sleep 0.6; fi
xdg-open "http://127.0.0.1:$PORT/tools/charger.html?p=p2" >/dev/null 2>&1 &
