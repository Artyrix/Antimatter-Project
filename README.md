# Antimatière

Jeu incrémental web (façon Cookie Clicker) : produire de l'antimatière sur une planète,
puis à l'échelle du système solaire, de la galaxie, de l'amas… jusqu'à l'ascension.

- Lancer : `./lancer.sh` (serveur local sur http://127.0.0.1:8480) ou le raccourci du bureau.
- Aucune compilation : HTML + modules JS, Three.js r169 copié dans `vendor/`.
- Sauvegarde dans le navigateur (localStorage), production hors ligne créditée jusqu'à 12 h.
- Mode test : ajouter `#dev` à l'adresse (partie séparée, objet `dev` dans la console :
  `dev.give(1e9)`, `dev.all(10)`, `dev.view('system')`).

## Fichiers
- `src/data.js` : phases, méthodes de production (7, chacune avec 5 paliers d'amélioration), recherche (tout l'équilibrage est ici).
- `src/game.js` : état, économie, sauvegarde.
- `src/scene.js` + `src/shaders.js` : rendu 3D (étoile, autres planètes, ciel, carte du système).
- `src/bake.js` : textures de la planète d'origine (relief, biomes, nuages, lumières) et fond du ciel, calculées une fois au chargement.
- `src/stations.js` : stations laser géostationnaires (faisceaux continus, couleur selon le palier), plateformes du vide, anneaux d'accélérateur.
- `src/aurora.js` : aurores en 3D (rideaux) et ovale auroral, d'où sortent les lignes du champ magnétique.
- `src/lune.js` : installations lunaires (collisionneur, catapulte et cargos vers la planète).
- `src/asteroid.js` : astéroïdes de passage (trajectoire intégrée : gravité planète + Lune), capteurs et faisceau tracteur.
- `src/audio.js` : sons synthétisés (Web Audio), sans bourdonnement continu.
- `src/music.js` : musique de fond (lecteur YouTube invisible, en boucle, suit le volume du jeu ; nécessite Internet).
- `src/ui.js` : compteur, panneau de production, objectif de phase, pop-up de déblocage, anomalies.
- `vendor/fonts` : police Rajdhani (licence OFL).

Unité : l'AM (antimatière), affichée en nombres à virgule. Mode dev : `dev.follow(objet)` pour suivre une station.
