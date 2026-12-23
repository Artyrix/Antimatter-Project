#!/usr/bin/env bash
# Fabrique les modèles du jeu (modeles/jeu/*.glb, compressés) : version détaillée et version légère (_l) des flottes.
cd "$(dirname "$(readlink -f "$0")")"; B=${BLENDER:-/mnt/agent-ia/blender/blender-5.2.6-linux-x64/blender}; O=${OUTILS:-/mnt/agent-ia/blender/outils-gltf}
export SORTIE=${SORTIE:-/tmp/antimatiere-jeu}; mkdir -p "$SORTIE" ../../modeles/jeu/tex
D="chantier:chantier sondes:exploration sondes:minage sondes:construction sondes:capteur stations:laser stations:vide stations:moissonneur mega:extracteur mega:polaire mega:injecteur mega:porte sol:piege sol:detecteur sol:collisionneur sol:catapulte roches:metal roches:silicium roches:terres roches:glace"
L="sondes:exploration sondes:minage sondes:construction sondes:capteur sondes:cargo stations:segment stations:laser stations:vide stations:moissonneur mega:extracteur mega:polaire sol:piege sol:detecteur dyson:leger"
[ $# = 0 ] || { D="$*"; L="$*"; }; [ -z "$LEGERS" ] || D=
{ for m in $D; do echo "jeu $m"; done; for m in $L; do echo "leger $m"; done; } | xargs -P 4 -L1 sh -c 'MODE=$0; a=$1; export MODE; '"$B"' -b --factory-startup -P build.py -- ${a%%:*} ${a##*:} > "$SORTIE/$MODE-${a##*:}.log" 2>&1; grep -hE "^OK|Error|line [0-9]+" "$SORTIE/$MODE-${a##*:}.log" | tail -4 | sed "s/^/$MODE /"'
cp optimiser.mjs "$O/"; node "$O/optimiser.mjs" "$SORTIE" "$PWD/../../modeles/jeu"
