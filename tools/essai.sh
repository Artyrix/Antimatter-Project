#!/usr/bin/env bash
# Version de test des modèles 3D : son propre serveur (8481), donc ses propres sauvegardes. Le vrai jeu (8480) n'est pas touché.
cd "$(dirname "$(readlink -f "$0")")/.."
if ! ss -ltn | grep -q ":8481 "; then setsid python3 serve.py 8481 >/dev/null 2>&1 & sleep 0.6; fi
xdg-open "http://127.0.0.1:8481/tools/essai.html" >/dev/null 2>&1 &
