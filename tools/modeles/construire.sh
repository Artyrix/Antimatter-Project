#!/usr/bin/env bash
# Reconstruit des modèles (4 à la fois) : ./construire.sh sondes:minage stations:laser …  (rien = tous)
cd "$(dirname "$(readlink -f "$0")")"; B=${BLENDER:-/mnt/agent-ia/blender/blender-5.2.6-linux-x64/blender}
[ $# = 0 ] && set -- $(for f in sondes stations chantier mega sol dyson roches; do grep -oE '^M = \[.*' $f.py | sed 's/M = \[//;s/\]//;s/,//g' | tr ' ' '\n' | sed "s/^/$f:/"; done)
printf '%s\n' "$@" | xargs -P 4 -I{} sh -c 'a={}; t=$(date +%s); '"$B"' -b --factory-startup -P build.py -- ${a%%:*} ${a##*:} > /tmp/bl_${a##*:}.log 2>&1; grep -E "^OK|Error|error|line [0-9]+" /tmp/bl_${a##*:}.log | tail -5; echo "  {} $(( $(date +%s) - t )) s"'
