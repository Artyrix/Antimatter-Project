# Antimatière

Jeu incrémental web (façon Cookie Clicker) : produire de l'antimatière sur une planète,
puis à l'échelle du système solaire, de la galaxie, de l'amas… jusqu'à l'ascension.

- Lancer : `./lancer.sh` (serveur local sur http://127.0.0.1:8480) ou le raccourci du bureau.
- Aucune compilation : HTML + modules JS, Three.js r169 copié dans `vendor/`.
- Sauvegarde dans le navigateur (localStorage), production hors ligne créditée jusqu'à 12 h.
- Mode test : ajouter `#dev` à l'adresse (partie séparée, objet `dev` dans la console :
  `dev.give(1e9)`, `dev.all(10)`, `dev.view('system')`).

## Fichiers
- `src/data.js` : phases, bâtiments, améliorations (tout l'équilibrage est ici).
- `src/game.js` : état, économie, sauvegarde.
- `src/scene.js` + `src/shaders.js` : rendu 3D (étoile, autres planètes, ciel, carte du système).
- `src/bake.js` : textures de la planète d'origine (relief, biomes, nuages, lumières) et fond du ciel, calculées une fois au chargement.
- `src/stations.js` : stations laser et usines orbitales (modèles simples), tirs laser, synchrotron.

Unités : l'unité interne est le microgramme d'antimatière ; l'interface affiche masse, énergie
d'annihilation (E = 2mc²) et équivalent TNT. Mode dev : `dev.follow(objet)` pour suivre une station.
- `src/ui.js` : compteur, magasin, objectif de phase, anomalies.
