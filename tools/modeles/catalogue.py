#!/usr/bin/env python3
"""Catalogue de la page de présentation (modeles/modeles.json)."""
import json, os, re, glob
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../modeles')
Y, Zm, X = [0, 1, 0], [0, 0, 1], [1, 0, 0]
tour = lambda v, a=Y: dict(axe=a, tour=v)
osc = lambda d, a=Zm, w=.6, ph=0: dict(axe=a, osc=d, w=w, ph=ph)
E = lambda *q: [dict(nom=n, noeuds=l) for n, l in q]
M = [
 ('chantier_spatial', 'Chantier et sphère', 'Chantier spatial', 'Le niveau 1 apporte la tour, l’anneau d’habitat et les quais d’exploration. Le niveau 2 ajoute la baie de minage, ses silos et la raffinerie. Le niveau 3 ajoute le grand dock où les tuiles sont assemblées.',
   dict(rot=[0, 172, 0], cam=[1.0, .55, 1.1], etapes=E(('Niveau 1', ['n1', 'n1_anneau']), ('Niveau 2', ['n1', 'n1_anneau', 'n2']), ('Niveau 3', ['n1', 'n1_anneau', 'n2', 'n3'])), anim=dict(n1_anneau=tour(.12), n3_pont1=dict(axe=X, glisse=[0, 0, 1], osc=1.6, w=.4), n3_pont2=dict(axe=X, glisse=[0, 0, 1], osc=1.6, w=.3, ph=2)))),
 ('sphere_dyson', 'Chantier et sphère', 'Sphère de Dyson', 'Environ 3 300 tuiles autour de l’étoile, avec le même découpage que dans le jeu : pôles ouverts, face solaire vers l’intérieur, radiateurs et stries lumineuses au dos.',
   dict(sphere=1, rot=[0, 95, 0], cam=[.55, .42, 1.2], etapes=E(('Début', ['p30', 'etoile', 'lumiere']), ('Avancée', ['p70', 'etoile', 'lumiere']), ('Complète', ['p100', 'etoile', 'lumiere'])), sel=1)),
 ('tuile_continue', 'Chantier et sphère', 'Tuile continue', 'Panneau de la sphère, en quatre étapes de soudure. Face solaire bleue, radiateur et strie cyan au dos.', dict(expo=2.1, cam=[.55, 1, .8], etapes=E(*[(n, [f'etat{i + 1}']) for i, n in enumerate(('Ossature', 'Moitié', 'Presque finie', 'Finie'))]))),
 ('tuile_eruption', 'Chantier et sphère', 'Tuile à éruption', 'Même ossature, avec des cellules brunes à grille de cuivre qui produisent pendant les éruptions. Strie orange au dos.', dict(expo=2.1, cam=[.55, 1, .8], etapes=E(*[(n, [f'etat{i + 1}']) for i, n in enumerate(('Ossature', 'Moitié', 'Presque finie', 'Finie'))]))),
 ('sonde_exploration', 'Sondes', 'Sonde d’exploration', 'Grande antenne, corps isolé à l’or, perche de magnétomètre, générateur isotopique et moteurs ioniques. Repères cyan.', dict(cam=[1.0, .75, 1.1], anim=dict(plateforme=osc(28, Y, .5)))),
 ('sonde_minage', 'Sondes', 'Sonde de minage', 'Huit bennes autour d’une poutre centrale, une tête laser et trois pinces articulées. Repères ambre.', dict(cam=[1.2, .75, 1.0], rot=[50, 0, 0], anim={f'pince{i}_{j}': osc(9 if j == 1 else 14, Zm, .8, i * 2 + j) for i in (1, 2, 3) for j in (1, 2)})),
 ('sonde_construction', 'Sondes', 'Sonde de construction', 'Plateau chargé de trois tuiles, deux bras soudeurs et quatre moteurs en nacelle. Repères verts.', dict(cam=[1.1, .85, .95], rot=[80, 0, 0], anim={f'bras{s}_{j}': osc((10, 16, 20)[j - 1], Zm, .9, j + (0 if s == 'G' else 2.4)) for s in 'GD' for j in (1, 2, 3)})),
 ('station_laser', 'Stations', 'Station laser', 'Télescope laser pointé vers la planète : bloc de gain, tube à bobines, couvercle ouvert et deux ailes doubles.', dict(cam=[1, .6, 1.1], anim=dict(aile0=osc(16, X, .35), aile180=osc(16, X, .35)))),
 ('extracteur_vide', 'Stations', 'Extracteur du vide', 'Deux électrodes pincent un point de vide, entourées de six bobines supraconductrices et d’un anneau tournant. Les pièges à antimatière sont aux deux bouts.', dict(cam=[1, .5, 1.2], anim=dict(anneau=tour(.45)))),
 ('anneau_accelerateur', 'Stations', 'Anneau accélérateur', 'Accélérateur orbital complet : aimants de courbure, tube à vide et quatre stations de service.', dict(cam=[1, .7, 1.2])),
 ('moissonneur_gaz', 'Stations', 'Moissonneur de gaz', 'Il aspire l’atmosphère de Colosse par sa trompe et la stocke dans six sphères.', dict(cam=[1, .4, 1.2])),
 ('extracteur_stellaire', 'Mégastructures', 'Extracteur stellaire du vide', 'Bouclier thermique face à l’étoile, puis cinq bobines qui resserrent le champ jusqu’à la chambre du vide.', dict(cam=[1, .45, 1.2], anim={f'bobine{i}': tour((.35 + i * .12) * (1 if i % 2 else -1)) for i in range(1, 6)})),
 ('station_polaire', 'Mégastructures', 'Station polaire', 'Six griffes magnétiques recourbées vers le pôle de l’étoile, autour d’un rotor de cuivre. Elle déclenche les éruptions.', dict(cam=[1, .5, 1.2], anim=dict(rotor=tour(1.1)))),
 ('injecteur_germe', 'Mégastructures', 'Injecteur du germe', 'Trois lances convergent vers le germe, tenu par trois anneaux gyroscopiques. L’accumulateur est derrière.', dict(cam=[.8, .75, 1.1], anim=dict(gyro1=tour(.5, Y), gyro2=tour(-.38, X), gyro3=tour(.26, Zm)))),
 ('anneau_trou_de_ver', 'Mégastructures', 'Anneau du trou de ver', 'Vingt-quatre émetteurs tournés vers le centre, une double ossature et quatre centrales.', dict(cam=[.75, .25, 1.2], rot=[90, 0, 0])),
 ('piege_magnetique', 'Au sol', 'Piège magnétique', 'Colonne de piégeage sous une couronne supraconductrice, réservoirs de froid et armoires de commande.', dict(cam=[1, .6, 1.2])),
 ('accelerateur_detecteur', 'Au sol', 'Détecteur de l’accélérateur', 'La ligne d’aimants traverse un tonneau à huit bobines, ouvert sur ses disques de mesure.', dict(cam=[.75, .5, 1.2])),
 ('collisionneur_lunaire', 'Au sol', 'Collisionneur lunaire', 'Posé sur le régolithe. Le détecteur sphérique est ouvert : on voit le point de collision.', dict(rot=[0, 180, 0], cam=[-.6, .6, 1.2])),
 ('catapulte_lunaire', 'Au sol', 'Catapulte lunaire', 'Rail électromagnétique à quarante-six bobines, bancs de condensateurs et cargo sur son chariot.', dict(cam=[.8, .6, 1.2], anim=dict(chariot=dict(axe=X, glisse=[1, 0, 0], osc=1.2, w=.5)))),
 ('cargo_lunaire', 'Cargos et astéroïdes', 'Cargo lunaire', 'Capsule lancée par la catapulte : ogive thermique, patins magnétiques et pièges à antimatière.', dict(cam=[1, .35, 1.2])),
 ('capteur_asteroides', 'Cargos et astéroïdes', 'Capteur d’astéroïdes', 'Remorqueur à filet : grand cadre articulé et moteurs ioniques.', dict(cam=[1, .55, 1.2], rot=[35, 0, 0])),
 ('asteroide_metal', 'Cargos et astéroïdes', 'Astéroïde métallique', 'Roche ferreuse aux reflets métalliques.', {}),
 ('asteroide_silicium', 'Cargos et astéroïdes', 'Astéroïde de silicium', 'Roche sombre percée de cristaux miroirs.', {}),
 ('asteroide_terres_rares', 'Cargos et astéroïdes', 'Astéroïde de terres rares', 'Roche rouge à cristaux verts.', {}),
 ('asteroide_glace', 'Cargos et astéroïdes', 'Astéroïde de glace', 'Glace sale et cristaux clairs.', {}),
]
L = []
for id, cat, nom, desc, o in M:
    log = f'/tmp/bl_{id}.log'; L.append(dict(id=id, cat=cat, nom=nom, desc=desc, **o))
cats = list(dict.fromkeys(m['cat'] for m in L))
json.dump(dict(cats=cats, modeles=L), open(f'{D}/modeles.json', 'w'), ensure_ascii=False, indent=1); print(len(L), 'modèles')
