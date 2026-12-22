// Contenu du jeu : phases, méthodes de production, améliorations.

export const VERSION = '0.50.0';

export const PHASES = [
  // goal : production à atteindre (AM/s) pour passer à la phase suivante.
  { id: 'planete', num: 'I', name: 'Planète', goal: 1.2e7, next: 'le système solaire', cta: 'Lancer l\'expédition' },
  { id: 'systeme', num: 'II', name: 'Système solaire', goal: 1e11, next: 'le trou de ver', cta: 'Viser au-delà du système' },
  { id: 'porte', num: 'III', name: 'Trou de ver', goal: 5e12, next: 'la galaxie', cta: 'Faire imploser le germe' },
  { id: 'galaxie', num: 'IV', name: 'Galaxie', goal: 1e14, next: 'l\'amas de galaxies', cta: '' },
];
// Dernière phase jouable dans cette version (alpha : on s'arrête au trou de ver ouvert).
export const MAX_PHASE = 2;
// Porte spatiale : nombre de segments pour la terminer (6 anneaux).
export const GATE_SEGMENTS = 60;

// Peu de méthodes, chacune améliorée en 5 paliers qui la transforment.
// tiers[i] = [nom, effet visible ou détail]
export const BUILDINGS = [
  { id: 'laser', phase: 0, icon: '✦', color: '#ff6a5a', cost: 15, prod: 0.1,
    name: 'Lasers orbitaux', unit: 'station', units: 'stations',
    desc: "Des stations en orbite basse tirent en continu, à la verticale, sur la surface. Le faisceau, assez intense, arrache au vide des paires électron-positron.",
    tiers: [
      ['Doublage de fréquence', 'Le faisceau passe de l\'infrarouge au vert (532 nm).'],
      ['Laser à colorant', 'Faisceau cyan (490 nm), plus énergétique.'],
      ['Laser excimère', 'Faisceau ultraviolet (351 nm).'],
      ['Ultraviolet extrême', 'Faisceau à 13 nm, à la limite des rayons X.'],
      ['Laser à rayons X', 'Laser à électrons libres : le faisceau devient blanc.'],
    ] },
  { id: 'labo', phase: 0, res: 'rp', icon: '⟁', color: '#7fffd4', cost: 50, prod: 0.25,
    name: 'Base de recherche lunaire', unit: 'laboratoire', units: 'laboratoires',
    desc: "Des laboratoires enterrés sous la surface de la Lune, loin des vibrations de la planète. Ils produisent les points de recherche qui financent toutes les améliorations.",
    tiers: [
      ['Calcul distribué', 'Les laboratoires partagent leurs données.'],
      ['Télescopes de face cachée', 'Un ciel sans aucune interférence.'],
      ['Intelligence de laboratoire', 'Les expériences se conçoivent seules.'],
      ['Ordinateurs quantiques', 'Des simulations exactes du vide.'],
      ['Théorie unifiée', 'Plus rien n\'échappe aux équations.'],
    ] },
  { id: 'magneto', phase: 0, icon: '◎', color: '#9fb4ff', cost: 100, prod: 1,
    name: 'Pièges magnétiques', unit: 'piège', units: 'pièges',
    desc: "Le champ magnétique de la planète retient des antiprotons naturels et les guide le long de ses lignes jusqu'aux aurores. Des pièges supraconducteurs, posés sous les aurores, les capturent.",
    tiers: [
      ['Bobines supraconductrices', 'Champ de capture plus large.'],
      ['Filets à large bande', 'Les pièges couvrent tout l\'ovale auroral.'],
      ['Pièges de Penning orbitaux', 'Stockage sans perte en orbite.'],
      ['Refroidissement par électrons', 'Les antiprotons capturés ne s\'échappent plus.'],
      ['Ceinture artificielle', 'Un champ magnétique créé de toutes pièces.'],
    ] },
  { id: 'accel', phase: 0, icon: '➶', color: '#b48cff', cost: 1100, prod: 8,
    name: 'Accélérateurs de particules', unit: 'accélérateur', units: 'accélérateurs',
    desc: "Des protons lancés presque à la vitesse de la lumière percutent une cible. Une collision sur un million produit un antiproton, trié puis ralenti.",
    tiers: [
      ['Cavités supraconductrices', 'Les faisceaux gagnent en énergie.'],
      ['Aimants de 16 teslas', 'Des anneaux plus compacts et plus puissants.'],
      ['Anneau orbital', 'Un premier anneau de 40 000 km autour de la planète.'],
      ['Refroidissement stochastique', 'Presque aucun antiproton n\'est perdu.'],
      ['Collisionneur planétaire', 'Un second anneau orbital, incliné.'],
    ] },
  { id: 'vide', phase: 0, icon: '⚛', color: '#ff8ce6', cost: 12000, prod: 47,
    name: 'Extraction du vide', unit: 'plateforme', units: 'plateformes',
    desc: "Le vide n'est jamais vide : des paires de particules y apparaissent et disparaissent sans cesse. Un champ électrique extrême les sépare avant qu'elles ne se recombinent.",
    tiers: [
      ['Plaques de Casimir', 'Le vide est mis sous tension entre deux plaques.'],
      ['Cavités résonantes', 'Les fluctuations sont amplifiées.'],
      ['Effet Schwinger', 'Le champ atteint le seuil de création de paires.'],
      ['Champ critique', 'Chaque plateforme opère à la limite du vide.'],
      ['Rupture contrôlée du vide', 'Le vide cède à la demande.'],
    ] },
  { id: 'catapulte', phase: 0, icon: '⇡', color: '#cfd6e6', cost: 60000, prod: 190,
    name: 'Catapulte lunaire', unit: 'catapulte', units: 'catapultes',
    desc: "Des mines lunaires extraient métaux et cibles ; un rail électromagnétique les lance vers la planète. Sans atmosphère ni champ magnétique, la Lune est le chantier idéal.",
    tiers: [
      ['Rail supraconducteur', 'Les capsules partent plus vite.'],
      ['Mines automatisées', 'L\'extraction ne s\'arrête jamais.'],
      ['Capsules à freinage aérien', 'Les cargos arrivent intacts.'],
      ['Double rail', 'Deux fois plus de lancements.'],
      ['Pont orbital', 'Un flux continu entre la Lune et la planète.'],
    ] },
  { id: 'collune', phase: 0, icon: '◍', color: '#e6d7a8', cost: 300000, prod: 760,
    name: 'Collisionneur lunaire', unit: 'section', units: 'sections',
    desc: "Un anneau d'accélérateur qui fait le tour de la Lune. Pas d'air, pas de pompes à vide : le vide spatial suffit, et la circonférence n'a plus de limite.",
    tiers: [
      ['Aimants lunaires', 'Fabriqués sur place avec le métal des mines.'],
      ['Faisceaux croisés', 'Deux faisceaux en sens contraire.'],
      ['Énergie de la face éclairée', 'Le Soleil alimente l\'anneau sans interruption.'],
      ['Détecteurs géants', 'Chaque collision est exploitée.'],
      ['Anneau polaire', 'Un second anneau passe par les pôles.'],
    ] },
  { id: 'capteur', phase: 0, icon: '⊛', color: '#ffb86b', cost: 1.5e6, prod: 2600,
    name: "Capteurs d'astéroïdes", unit: 'capteur', units: 'capteurs',
    desc: "Des remorqueurs en orbite haute guettent les astéroïdes de passage et les détournent vers les raffineries. Chaque capteur peut aussi intercepter seul un astéroïde qui frôle la planète.",
    tiers: [
      ['Radars à longue portée', 'Les astéroïdes sont détectés plus tôt.'],
      ['Faisceaux tracteurs', 'Prise plus sûre au passage.'],
      ['Raffineries orbitales', 'Le métal capturé est traité sur place.'],
      ['Flotte de remorqueurs', 'Plusieurs interceptions à la fois.'],
      ['Déviation gravitationnelle', 'Plus aucun astéroïde ne passe sans être pris.'],
    ] },

  { id: 'dyson', phase: 1, icon: '✺', color: '#ffe08c', cost: 1e8, prod: 5e4, r: 1.07,
    name: 'Essaim de Dyson', unit: 'essaim', units: 'essaims',
    desc: "Des milliards de collecteurs en orbite de l'étoile captent sa lumière. L'énergie, renvoyée par faisceaux, alimente des usines de paires.",
    tiers: [
      ['Voiles photovoltaïques', 'Des collecteurs plus légers et plus grands.'],
      ['Relais à micro-ondes', 'L\'énergie arrive sans perte.'],
      ['Essaim auto-répliquant', 'Les collecteurs se construisent eux-mêmes.'],
      ['Coquille partielle', 'Un dixième de l\'étoile est couvert.'],
      ['Sphère complète', 'Plus un photon ne s\'échappe.'],
    ] },
  { id: 'catalyseur', phase: 1, icon: '☀', color: '#ff9c7a', cost: 1.5e9, prod: 5e5,
    name: 'Catalyse stellaire', unit: 'catalyseur', units: 'catalyseurs',
    desc: "On ensemence le cœur de l'étoile. Une partie de sa fusion produit directement des paires matière-antimatière, extraites par les pôles magnétiques.",
    tiers: [
      ['Ensemencement du cœur', 'Les premières réactions sont amorcées.'],
      ['Sondes à neutrinos', 'On suit la réaction en temps réel.'],
      ['Fusion dirigée', 'La réaction est guidée vers les paires.'],
      ['Catalyse résonante', 'L\'étoile entière entre en résonance.'],
      ['Étoile domestiquée', 'L\'étoile travaille pour vous.'],
    ] },
  { id: 'gate', phase: 2, icon: '◯', color: '#9fd8ff', cost: 5e9, prod: 2.5e6,
    name: 'Émetteurs de l\'anneau', unit: 'émetteur', units: 'émetteurs',
    desc: "Un grand anneau encercle la graine, avec sa station. Chaque émetteur posé sur l'anneau tire des impulsions dans la graine pour forcer l'espace à s'ouvrir, et récupère au passage l'énergie qui en jaillit.",
    tiers: [
      ['Visée fine', 'Les impulsions frappent le cœur de la graine.'],
      ['Champs de confinement', 'La graine ne s\'échappe plus.'],
      ['Tir synchronisé', 'Les émetteurs tirent en phase.'],
      ['Géométrie exotique', 'L\'espace se courbe autour du germe.'],
      ['Seuil', 'Le germe touche l\'autre côté.'],
    ] },
  { id: 'cond', phase: 2, icon: 'ϟ', color: '#c6a8ff', cost: 8e10, prod: 3e7,
    name: 'Injecteurs de matière exotique', unit: 'injecteur', units: 'injecteurs',
    desc: "De la matière à énergie négative, envoyée par la station. Plus il y en a, plus les émetteurs tirent vite et plus la graine brille.",
    tiers: [
      ['Effet Casimir', 'Les premières gouttes d\'énergie négative.'],
      ['Stockage en antimatière', 'L\'énergie se garde sous forme de paires.'],
      ['Injection pulsée', 'Le germe respire au rythme des injecteurs.'],
      ['Résonance', 'Le germe vibre à sa propre fréquence.'],
      ['Gorge stable', 'Le germe ne se referme plus.'],
    ] },
  { id: 'sonde', phase: 2, icon: '⌁', color: '#8fe3d0', cost: 1e12, prod: 3e8,
    name: 'Sondes de marée', unit: 'sonde', units: 'sondes',
    desc: "Des sondes plongent au bord du germe et se laissent étirer par ses marées. L'énergie de la chute, captée jusqu'au dernier instant, devient des paires.",
    tiers: [
      ['Coques déformables', 'Les sondes plient sans rompre.'],
      ['Chute guidée', 'Chaque sonde suit la meilleure trajectoire.'],
      ['Essaims de sondes', 'Des milliers de sondes en même temps.'],
      ['Récupération', 'Les sondes remontent pour replonger.'],
      ['Marée apprivoisée', 'Le germe nourrit lui-même les sondes.'],
    ] },
  { id: 'ancre', phase: 2, icon: '⚓', color: '#b9a3ff', cost: 3e13, prod: 7e9,
    name: 'Ancres de Casimir', unit: 'ancre', units: 'ancres',
    desc: "Des plaques géantes, posées en couronne autour du germe, tiennent l'espace ouvert. Le vide, pincé entre elles, se vide de ses paires.",
    tiers: [
      ['Plaques miroirs', 'Un écart de quelques atomes à peine.'],
      ['Couronne complète', 'Le germe est cerné de toutes parts.'],
      ['Ancrage profond', 'Les plaques s\'accrochent à l\'autre côté.'],
      ['Résonance de couronne', 'Toutes les ancres vibrent ensemble.'],
      ['Gorge tenue', 'L\'espace ne se referme plus jamais.'],
    ] },
  { id: 'observ', phase: 1, res: 'rp', icon: '⌕', color: '#7fffd4', cost: 2e6, prod: 12,
    name: 'Observatoires interplanétaires', unit: 'observatoire', units: 'observatoires',
    desc: "Des télescopes répartis sur les orbites du système forment un seul instrument géant. Ils produisent les points de recherche de la phase II.",
    tiers: [
      ['Interférométrie', 'Les télescopes combinent leurs images.'],
      ['Base de plusieurs UA', 'L\'instrument a la taille du système.'],
      ['Analyse automatique', 'Les découvertes se trient seules.'],
      ['Lentille gravitationnelle', 'L\'étoile sert de loupe.'],
      ['Regard sur le vide', 'On observe le vide lui-même.'],
    ] },
];

// Où se trouve chaque méthode (onglets de la fenêtre de production).
const LOC = { laser: 'planet', magneto: 'planet', accel: 'planet', vide: 'planet', capteur: 'planet',
  labo: 'moon', catapulte: 'moon', collune: 'moon', dyson: 'sun', catalyseur: 'sun', observ: 'system', gate: 'porte', cond: 'porte', sonde: 'porte', ancre: 'porte' };
for (const b of BUILDINGS) if (!b.base) b.loc = LOC[b.id];
// Héritage : une échelle nourrit la suivante. Chaque exemplaire d'une méthode ancienne
// augmente de pct la production de sa cible (une méthode, ou toutes les méthodes d'un type de planète).
export const FEEDS = {
  laser: ['ptype:ardente', 0.005],    // les stations servent de relais aux miroirs des mondes brûlants
  magneto: ['ptype:gazeuse', 0.005],  // la science des pièges sert aux ceintures des géantes
  accel: ['catalyseur', 0.005],       // les faisceaux ensemencent l'étoile
  vide: ['cond', 0.005],              // l'extraction du vide fournit l'énergie négative
  catapulte: ['ptype:rocheuse', 0.005], // les rails lunaires lancent les foreuses
  collune: ['gate', 0.005],           // le collisionneur règle les émetteurs de l'anneau
  capteur: ['ptype:glacee', 0.005],   // les remorqueurs ramènent les glaces
  labo: ['observ', 0.005],            // les laboratoires forment les astronomes
  dyson: ['sonde', 0.003],            // l'essaim éclaire la chute des sondes
  catalyseur: ['ancre', 0.003],       // l'étoile domestiquée alimente la couronne
};
// Les colonies, à leur tour, nourrissent l'étoile et le trou de ver.
export const TYPE_FEEDS = { ardente: ['dyson', 0.002], rocheuse: ['gate', 0.002], gazeuse: ['catalyseur', 0.002], glacee: ['cond', 0.002] };

// ---------- Phase II : les systèmes planétaires ----------
// Chaque planète du système stellaire est un système planétaire, comme Berceau et sa Lune : on y bâtit
// les mêmes méthodes qu'en phase I. Son type favorise ou pénalise certaines méthodes (mods).
export const PTYPES = {
  ardente: { name: 'Planète ardente', short: 'Ardentes', color: '#ff8a5a', icon: '☀',
    desc: "Une surface à plusieurs centaines de degrés, sous une lumière écrasante : l'énergie est partout, mais rien de froid ne tient.",
    mods: { laser: 1.6, accel: 1.2, magneto: 0.4, vide: 0.9, capteur: 0.8 } },
  rocheuse: { name: 'Planète rocheuse', short: 'Rocheuses', color: '#d08a62', icon: '⛏',
    desc: "Un monde de fer et de roche, sans air : idéal pour construire grand et lancer depuis ses lunes.",
    mods: { accel: 1.5, catapulte: 1.6, collune: 1.3, magneto: 0.6, capteur: 1.2 } },
  gazeuse: { name: 'Géante gazeuse', short: 'Gazeuses', color: '#ffc48c', icon: '♃',
    desc: "Une atmosphère sans fond et une magnétosphère immense : un piège naturel à antiprotons, mais les faisceaux s'y perdent.",
    mods: { magneto: 2.2, capteur: 1.4, laser: 0.5, accel: 0.8, labo: 1.3 } },
  glacee: { name: 'Géante de glace', short: 'Glacées', color: '#a8d8ff', icon: '❄',
    desc: "Loin de l'étoile, tout est froid : les aimants deviennent supraconducteurs et le vide se tient tranquille, mais la lumière manque.",
    mods: { vide: 1.6, magneto: 1.3, collune: 1.5, laser: 0.7, catapulte: 0.8 } },
};
// Systèmes planétaires. m : rang du système (prix et production des méthodes × SYS_K[m]) ; col : ancien prix de colonie
// (gardé pour les vieilles sauvegardes) ; moons : ses lunes (sans lune, pas de méthode lunaire).
export const PLANETS = [
  { id: 'hephaistos', name: 'Héphaïstos', type: 'ardente', m: 1, col: 3e5, au: 0.39, temp: 430, g: 0.38, moons: [], no: 'Trop chaud pour les pièges froids et les supraconducteurs.' },
  { id: 'cendre', name: 'Cendre', type: 'ardente', m: 3, col: 3e6, au: 0.72, temp: 460, g: 0.9, moons: [], no: 'Une atmosphère acide écrasante : rien de fragile ne tient au sol.' },
  { id: 'ferrum', name: 'Ferrum', type: 'rocheuse', m: 10, col: 3e7, au: 1.52, temp: -60, g: 0.38, moons: [{ id: 'crainte', name: 'Crainte' }, { id: 'effroi', name: 'Effroi' }], no: 'Sans air ni eau : aucune méthode liquide ou gazeuse.' },
  { id: 'colosse', name: 'Colosse', type: 'gazeuse', m: 30, col: 3e8, au: 2.9, temp: -150, g: 2.5, moons: [{ id: 'io2', name: 'Brasier' }, { id: 'calypso', name: 'Calypso' }], no: 'Pas de sol : tout flotte ou plonge dans l\'atmosphère.' },
  { id: 'glacis', name: 'Glacis', type: 'glacee', m: 100, col: 3e9, au: 4.3, temp: -200, g: 1.1, moons: [{ id: 'nacre', name: 'Nacre' }], no: 'Trop froid pour les fours et les forges à plasma.' },
];
// Échelle d'un système (prix et production de ses méthodes, par rapport à Berceau). P2X s'y ajoute plus bas.
export const SYS_K = (m) => 300 * Math.pow(m, 1.5);
const PLANET_METHODS = ['laser', 'magneto', 'accel', 'vide', 'capteur'];
export const MOON_METHODS = ['labo', 'catapulte', 'collune'];
export const methodMod = (p, base) => PTYPES[p.type].mods[base] || 1;
for (const P of PLANETS) {
  const k = SYS_K(P.m);
  for (const id of [...PLANET_METHODS, ...(P.moons.length ? MOON_METHODS : [])]) {
    const b0 = BUILDINGS.find((x) => x.id === id), onMoon = MOON_METHODS.includes(id);
    // Les laboratoires d'ailleurs ne font pas exploser la recherche : leur rendement suit la racine de l'échelle.
    const kp = b0.res === 'rp' ? Math.sqrt(k) * +(globalThis.process?.env?.LAB || 0.15) : k;
    BUILDINGS.push({ ...b0, id: `${P.id}-${id}`, phase: 1, planet: P.id, base: id, onMoon, ptype: P.type, loc: P.id,
      cost: b0.cost * k, prod: b0.prod * kp * methodMod(P, id) });
  }
}

// Couleur du faisceau laser selon le nombre d'améliorations des lasers (0 à 5).
export const LASER_COLORS = ['#ff3b2e', '#4dff7a', '#3fe6ff', '#8b5cff', '#d86bff', '#f2f6ff'];

const TIERS = [
  { n: 1, c: 10 },
  { n: 5, c: 50 },
  { n: 25, c: 500 },
  { n: 50, c: 50000 },
  { n: 100, c: 5e6 },
];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export const UPGRADES = [];

// Les améliorations se paient en points de recherche (PR). On part d'un coût de référence en AM
// et on le comprime : la recherche progresse bien moins vite que la production.
function rpCost(am, k = 0.35) {
  const v = 10 * Math.pow(am / 100, k);
  const m = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.max(5, Math.round(v / m) * m);
}

BUILDINGS.forEach((b) => TIERS.forEach((t, i) => UPGRADES.push({
  id: `${b.id}-${i + 1}`, type: 'tier', b: b.id, tier: i + 1, x: 2, cost: b.cost * t.c,
  icon: b.icon, badge: ROMAN[i], color: b.id === 'laser' ? LASER_COLORS[i + 1] : b.color,
  name: b.tiers[i][0], group: b.name,
  desc: `${b.tiers[i][1]} ${b.res === 'rp' ? 'Recherche' : 'Production'} des ${b.units} ×2.`,
  req: (s) => s.owned[b.id] >= t.n,
})));

// Conversion finale des coûts en points de recherche (plus chère aux grandes échelles).
const B0 = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
for (const u of UPGRADES) u.cost = rpCost(u.cost, B0[u.b].phase >= 1 ? 0.45 : 0.35);

// Arbre technologique général, en cercle : l'antimatière au centre, une branche par domaine (lane),
// les anneaux (col) s'éloignent du centre ; off décale un nœud dans sa branche (-1 à 1).
// unlock : débloque une méthode ; effect : { mult: id, x } | { global: x } | { click: x } | { clickpct }
//          | { syn: id, per: id, pct } | nom d'effet ('radar', 'traj', 'mine').
// Arbre I (Berceau). L'arbre II (système) est plus bas : SYS_LANES / SYS_TECHS.
export const LANES = [
  { name: 'Optique', color: '#ff6a5a', role: 'Le tir manuel et les lasers orbitaux.' },
  { name: 'Magnétisme', color: '#9fb4ff', role: 'Les pièges magnétiques et le stockage de l\'antimatière.' },
  { name: 'Particules', color: '#b48cff', role: 'Accélérateurs, vide quantique et grandes théories qui renforcent toute la production.' },
  { name: 'Astéroïdes', color: '#ffb86b', role: 'Le ciel : astéroïdes et anomalies, les attraper puis les capter seuls.' },
  { name: 'Lune', color: '#7fffd4', role: 'Laboratoires, file de recherche, automatisation et départ vers le système.' },
];
export const TECHS = [
  // Optique : lasers et tir manuel
  { id: 'o-point', lane: 0, col: 0, off: -0.45, cost: 5, req: [], effect: { click: 2 }, icon: '⌖', color: '#6fe8ff',
    name: 'Pointage assisté', desc: "Chaque tir manuel produit deux fois plus." },
  { id: 'o-adapt', lane: 0, col: 0, off: 0.45, cost: 8, req: [], effect: { mult: 'laser', x: 1.5 }, icon: '✦', color: '#ff6a5a',
    name: 'Optique adaptative', desc: "Des miroirs déformables corrigent le faisceau en temps réel. Lasers orbitaux +50 %." },
  { id: 'o-femto', lane: 0, col: 1, off: -0.45, cost: 40, req: ['o-point'], effect: { click: 2 }, icon: '⌖', color: '#6fe8ff',
    name: 'Impulsions femtosecondes', desc: "Des tirs plus brefs et plus intenses. Chaque tir manuel produit deux fois plus." },
  { id: 'o-autovis', lane: 0, cost: 400, req: ['o-femto'], effect: 'autoaim', icon: '⌖', color: '#ff6a5a',
    name: 'Asservissement de fréquence', desc: "Les lasers suivent seuls le pic d'absorption de Berceau, avec un léger retard." },
  { id: 'o-visee', lane: 0, col: 2, off: -0.45, cost: 250, req: ['o-femto'], effect: { clickpct: 0.01 }, icon: '⌖', color: '#6fe8ff',
    name: 'Visée prédictive', desc: "Le tir manuel anticipe la rotation : chaque tir rapporte en plus 1 % de la production par seconde." },
  { id: 'o-fel', lane: 0, col: 3, off: 0.45, cost: 2500, req: ['o-adapt', 't-qed'], effect: { mult: 'laser', x: 2 }, icon: '✧', color: '#f2f6ff',
    name: 'Laser à électrons libres', desc: "Un faisceau accordable jusqu'aux rayons X. Lasers orbitaux ×2." },
  // Magnétisme
  { id: 't-mag', lane: 1, col: 0, cost: 10, req: [], unlock: 'magneto', icon: '◎', color: '#9fb4ff',
    name: 'Magnétosphère', desc: "Cartographier le champ magnétique de la planète et repérer où il piège les antiprotons." },
  { id: 'm-supra', lane: 1, col: 1, off: 0.4, cost: 80, req: ['t-mag'], effect: { mult: 'magneto', x: 1.5 }, icon: '❄', color: '#9fb4ff',
    name: 'Supraconducteurs chauds', desc: "Des bobines qui restent supraconductrices sans hélium liquide. Pièges magnétiques +50 %." },
  { id: 'm-transfert', lane: 1, cost: 150, req: ['m-supra'], effect: 'autocoil', icon: '⇉', color: '#9fb4ff',
    name: 'Régulation des bobines', desc: "Un asservissement ramène doucement les bobines des pièges vers l'équilibre." },
  { id: 'm-penning', lane: 1, col: 2, off: 0.4, cost: 700, req: ['m-supra'], effect: { global: 1.1 }, icon: '⌬', color: '#9fb4ff',
    name: 'Bouteilles de Penning', desc: "L'antimatière se stocke sans pertes pendant des années. Toute la production +10 %." },
  // Particules
  { id: 't-part', lane: 2, col: 1, off: -0.3, cost: 40, req: ['t-mag'], unlock: 'accel', icon: '➶', color: '#b48cff',
    name: 'Physique des particules', desc: "Accélérer des protons et les écraser sur des cibles pour en tirer des antiprotons." },
  { id: 'th-dirac', lane: 2, col: 2, off: 0.45, cost: 300, req: ['t-part'], effect: { global: 1.1 }, icon: 'Σ', color: '#ffffff',
    name: 'Équation de Dirac', desc: "La théorie qui a prédit l'antimatière, enfin maîtrisée. Toute la production +10 %." },
  { id: 't-qed', lane: 2, col: 2, off: -0.4, cost: 250, req: ['t-part'], unlock: 'vide', icon: '⚛', color: '#ff8ce6',
    name: 'Électrodynamique quantique', desc: "Comprendre comment le vide se polarise, pour séparer ses paires de particules virtuelles." },
  { id: 'v-repart', lane: 2, cost: 900, req: ['t-qed'], effect: 'autofocus', icon: '⇋', color: '#ff8ce6',
    name: 'Répartiteur de particules', desc: "L'extraction du vide favorise seule la particule dont les accélérateurs ont le plus besoin." },
  { id: 'a-select', lane: 2, cost: 1200, req: ['t-qed'], effect: 'autorecipe', icon: '⚙', color: '#b48cff',
    name: 'Sélecteur de faisceau', desc: "Les accélérateurs et le collisionneur choisissent seuls la meilleure recette dont ils ont les particules." },
  { id: 't-col', lane: 2, col: 3, off: -0.2, cost: 3000, req: ['t-qed', 't-orb'], unlock: 'collune', icon: '◍', color: '#e6d7a8',
    name: 'Collisionneur lunaire', desc: "Un anneau autour de la Lune, sans atmosphère et sans séismes : des collisions bien plus propres." },
  { id: 'a-synchro', lane: 2, cost: 2000, req: ['a-select'], effect: 'autosync', icon: '⟳', color: '#b48cff',
    name: 'Synchroniseur de paquets', desc: "L'anneau fait ses collisions seul, jusqu'à un combo ×6 (production ×1,6). Au-delà, à vous de cliquer : le faisceau redescend doucement à la vitesse de l'automate." },
  { id: 'v-ions', lane: 2, cost: 5000, req: ['t-col'], effect: 'ions', icon: 'Pb', color: '#ffe08c',
    name: 'Sources d\'ions lourds', desc: "L'extraction du vide apprend à produire des noyaux lourds : de nouvelles recettes, bien plus rentables." },
  { id: 'p-cpt', lane: 2, col: 4, off: 0.2, cost: 15000, req: ['t-col', 'th-dirac'], effect: { global: 1.25 }, icon: 'Σ', color: '#ffffff',
    name: 'Violation de CPT', desc: "Une asymétrie infime entre matière et antimatière, enfin exploitable. Toute la production +25 %." },
  // Astéroïdes
  { id: 't-radar', lane: 3, col: 1, off: 0, cost: 60, req: ['l-geo'], effect: 'radar', icon: '⌕', color: '#ffb86b',
    name: 'Radar orbital', desc: "Un réseau de radars surveille les abords de la planète : deux fois plus d'astéroïdes repérés." },
  { id: 't-traj', lane: 3, col: 2, off: -0.3, cost: 400, req: ['t-radar'], effect: 'traj', icon: '⌖', color: '#ffb86b',
    name: 'Trajectographie', desc: "Les astéroïdes capturés à la main rapportent deux fois plus." },
  { id: 'a-veille', lane: 3, cost: 150, req: ['t-radar'], effect: 'veille', icon: '✧', color: '#ffb86b',
    name: 'Veille du ciel', desc: "Des télescopes guettent les phénomènes rares : les anomalies à attraper apparaissent deux fois plus souvent et restent plus longtemps." },
  { id: 'a-filet', lane: 3, cost: 800, req: ['a-veille'], effect: 'cap0', icon: '⌗', color: '#bff4ff',
    name: 'Filets de Lagrange', desc: "De grands filets magnétiques tendus aux points d'équilibre autour de Berceau. Ils captent seuls les comètes et les rayons cosmiques qu'on n'a pas attrapés à temps." },
  { id: 't-capt', lane: 3, col: 3, off: 0, cost: 6000, req: ['t-traj', 't-orb'], unlock: 'capteur', icon: '⊛', color: '#ffb86b',
    name: "Interception d'astéroïdes", desc: "Des remorqueurs à filet capturent seuls les astéroïdes : plus besoin de cliquer." },
  { id: 'a-mine', lane: 3, col: 4, off: 0, cost: 25000, req: ['t-capt'], effect: 'mine', icon: '⛏', color: '#ffb86b',
    name: 'Minage spatial', desc: "Chaque astéroïde capturé, à la main ou par les capteurs, rapporte trois fois plus." },
  // Lune
  { id: 'l-geo', lane: 4, col: 0, cost: 20, req: [], effect: { mult: 'labo', x: 1.5 }, icon: '⟁', color: '#7fffd4',
    name: 'Géologie lunaire', desc: "Des carottages profonds sous la base. Recherche des laboratoires +50 %." },
  { id: 'l-calc', lane: 4, col: 1, off: 0.4, cost: 150, req: ['l-geo'], effect: { mult: 'labo', x: 2 }, icon: '⟁', color: '#7fffd4',
    name: 'Calcul distribué', desc: "Les laboratoires partagent leurs données avec la planète. Recherche ×2." },
  { id: 't-orb', lane: 4, col: 2, off: -0.3, cost: 900, req: ['l-geo', 't-part'], unlock: 'catapulte', icon: '⇡', color: '#cfd6e6',
    name: 'Mécanique orbitale', desc: "Calculer des trajectoires Lune → planète assez précises pour y lancer des cargos." },
  { id: 'l-file', lane: 4, cost: 300, req: ['l-calc'], effect: 'queue', icon: '☰', color: '#7fffd4',
    name: 'Protocoles d\'expérience', desc: "Les laboratoires enchaînent seuls les expériences : vous pouvez préparer une file de trois recherches." },
  { id: 'l-reseau', lane: 4, cost: 1500, req: ['l-file'], effect: { rspeed: 1.5 }, icon: '⟁', color: '#7fffd4',
    name: 'Laboratoires en réseau', desc: "Toutes les expériences sont partagées en direct. Les recherches avancent 50 % plus vite." },
  { id: 'l-auto', lane: 4, cost: 2500, req: ['t-orb'], effect: 'auto0', icon: '⚙', color: '#7fffd4',
    name: 'Chantiers automatiques', desc: "Des robots construisent seuls sur Berceau et la Lune. Activez l'achat automatique méthode par méthode : il ne dépense jamais plus de 10 % de votre stock." },
  { id: 'l-nav', lane: 4, cost: 6000, req: ['t-orb', 'th-dirac'], effect: 'nav', icon: '➹', color: '#8fd8e8',
    name: 'Expédition interplanétaire', desc: "Le grand projet de Berceau : des moteurs, des trajectoires et un vaisseau capables d'atteindre les autres mondes. Il faut avoir fait le tour de Berceau et de la Lune, puis réunir une énorme quantité d'antimatière pour le carburant : l'expédition ouvre le système solaire." },
  { id: 'l-chaine', lane: 4, cost: 12000, req: ['l-nav', 'l-auto'], effect: 'autobuild', icon: '⚙', color: '#8fd8e8',
    name: 'Chaîne de montage', desc: "Le chantier stellaire fabrique seul, en continu, le modèle de sonde choisi." },
  { id: 'au-fin', lane: 4, cost: 7000, req: ['l-auto'], effect: 'autoplus_b', icon: '⚙', color: '#6fe8ff',
    name: 'Asservissements fins', desc: "Les automatismes des modules de Berceau et de la Lune font presque aussi bien qu'à la main : lasers au plus près du pic, bobines vite rééquilibrées, synchroniseur jusqu'au combo ×12. Chaque équipe d'automatisation suit 3 systèmes au lieu de 2." },
  { id: 'l-ephem', lane: 4, cost: 1800, req: ['t-orb'], effect: 'catlong', icon: '◷', color: '#cfd6e6',
    name: 'Éphémérides', desc: "Des tables précises du mouvement de la Lune : un calcul de trajectoire reste bon 150 s au lieu de 60." },
  { id: 'l-calcb', lane: 4, cost: 2200, req: ['t-orb', 'l-calc'], effect: 'catfast', icon: '⌁', color: '#cfd6e6',
    name: 'Calculateur de bord', desc: "Un ordinateur dédié sur la catapulte : un calcul de trajectoire prend 2 s au lieu de 6." },
  { id: 'l-pilote', lane: 4, cost: 3000, req: ['l-auto', 'l-ephem'], effect: 'autocat', icon: '⚙', color: '#cfd6e6',
    name: 'Pilote de trajectoire', desc: "La catapulte refait seule son calcul à chaque expiration, avec une précision moyenne (vers 70 %, 85 % avec Asservissements fins)." },
  { id: 'l-regul', lane: 4, cost: 5000, req: ['l-rego'], effect: 'catslots', icon: '▣', color: '#cfd6e6',
    name: 'Soutes élargies', desc: "Des cargos plus grands : la catapulte gagne deux soutes à remplir." },
  { id: 'l-rego', lane: 4, col: 3, off: 0.3, cost: 4000, req: ['t-orb'], effect: { mult: 'catapulte', x: 1.5 }, icon: '⛰', color: '#cfd6e6',
    name: 'Régolithe enrichi', desc: "Le sol lunaire, bombardé de vent solaire depuis des milliards d'années, sert de cible. Catapulte +50 %." },
];

// ---------- Arbre II : le système ----------
// Une branche par type de planète : colonisation, deuxième et troisième méthode, bonus, puis une doctrine.
// Doctrine : une seule à la fois ; en rechercher une autre remplace la précédente.
// ang : direction de la branche (degrés), alignée sur la branche de Berceau dont elle prolonge la recherche.
export const SYS_LANES = [
  { name: 'Ardentes', color: '#ff8a5a', ang: -58, role: 'Coloniser les mondes brûlants et y bâtir.' },   // prolonge l'Optique
  { name: 'Rocheuses', color: '#d08a62', ang: 160, role: 'Coloniser les mondes de fer et de roche.' },  // prolonge les Astéroïdes
  { name: 'Gazeuses', color: '#ffc48c', ang: -6, role: 'Exploiter les géantes gazeuses et leurs ceintures.' },    // prolonge le Magnétisme
  { name: 'Glacées', color: '#a8d8ff', ang: 44, role: 'S\'installer sur les géantes de glace, loin de l\'étoile.' },     // prolonge le Magnétisme (supraconducteurs)
  { name: 'Étoile', color: '#ffe08c', ang: 100, role: 'L\'essaim de Dyson, la catalyse de l\'étoile, puis le trou de ver.' },     // prolonge les Particules
  { name: 'Logistique', color: '#7fffd4', ang: 228, role: 'Observatoires, réseau des colonies et automatisation du système.' }, // prolonge la Lune
];
// Racine de chaque branche du système : la technologie de Berceau qui y mène.
const SYS_ROOT = { ardente: 'o-fel', rocheuse: 'a-mine', gazeuse: 'm-penning', glacee: 'm-supra' };
const typeLane = (lane, type, ic, c, names) => [
  { id: `x-${type}`, lane, col: 0, cost: c[0], req: [SYS_ROOT[type]], effect: { ptype: type, x: 1.5 }, icon: ic[0],
    name: names[0][0], desc: `${names[0][1]} Méthodes des ${PTYPES[type].short.toLowerCase()} ×1,5.` },
  { id: `x-${type}-2`, lane, col: 1, off: 0, cost: c[1], req: [`x-${type}`], effect: { ptype: type, x: 1.5 }, icon: ic[1],
    name: names[1][0], desc: `${names[1][1]} Méthodes des ${PTYPES[type].short.toLowerCase()} ×1,5.` },
  { id: `x-${type}-m`, lane, col: 2, off: -0.32, cost: c[2], req: [`x-${type}-2`], effect: { ptype: type, x: 2 }, icon: '▲',
    name: names[2][0], desc: `${names[2][1]} Méthodes des ${PTYPES[type].short.toLowerCase()} ×2.` },
  { id: `x-${type}-3`, lane, col: 2, off: 0.32, cost: c[3], req: [`x-${type}-2`], effect: { ptype: type, x: 1.5 }, icon: ic[2],
    name: names[3][0], desc: `${names[3][1]} Méthodes des ${PTYPES[type].short.toLowerCase()} ×1,5.` },
  { id: `d-${type}`, lane, col: 3, off: 0, cost: c[4], req: [`x-${type}-m`, `x-${type}-3`], effect: { doctrine: type, ptype: type, x: 4 }, icon: '✪',
    name: names[4][0], desc: `${names[4][1]} Méthodes des ${PTYPES[type].short.toLowerCase()} ×4. Une seule doctrine à la fois : en choisir une autre remplace celle-ci.` },
];
export const SYS_COST_K = 20;
export const SYS_TECHS = [
  ...typeLane(0, 'ardente', ['☀', '♨', '✹'], [100, 1500, 6000, 15000, 120000], [
    ['Boucliers thermiques', "Des habitats qui résistent à 500 °C."],
    ['Géothermie extrême', "Exploiter la roche en fusion sous la croûte."],
    ['Miroirs sans fin', "Des concentrateurs qui couvrent des continents entiers."],
    ['Fusion de surface', "Allumer des étoiles artificielles sur le sol."],
    ['Doctrine du feu', "Tout le système se tourne vers les mondes brûlants."],
  ]),
  ...typeLane(1, 'rocheuse', ['⛏', '◍', '◉'], [2000, 6000, 15000, 40000, 120000], [
    ['Exploitation minière', "Des colonies-mines sans atmosphère."],
    ['Génie planétaire', "Des chantiers à l'échelle d'un continent."],
    ['Cibles de tungstène', "Des cibles plus denses pour les faisceaux."],
    ['Relance du noyau', "Rallumer la dynamo d'une planète morte."],
    ['Doctrine de la forge', "Tout le système se tourne vers les mondes de fer."],
  ]),
  ...typeLane(2, 'gazeuse', ['♃', '◎', '⇣'], [10000, 25000, 60000, 150000, 120000], [
    ['Ingénierie gazière', "Plonger dans une atmosphère sans fond et en revenir."],
    ['Magnétosphères géantes', "Cartographier les ceintures de radiation."],
    ['Flottes de plongée', "Des milliers de moissonneurs en rotation."],
    ['Hydrogène métallique', "Atteindre le cœur sous des millions de bars."],
    ['Doctrine des géantes', "Tout le système se tourne vers les géantes gazeuses."],
  ]),
  ...typeLane(3, 'glacee', ['❄', '◇', '❅'], [40000, 80000, 150000, 300000, 120000], [
    ['Cryogénie', "Vivre et bâtir à -200 °C."],
    ['Chimie des glaces', "Extraire le deutérium des glaces profondes."],
    ['Stockage sans perte', "Plus un antiproton ne s'échappe."],
    ['Supraconduction ambiante', "Le froid fait tout le travail."],
    ['Doctrine du froid', "Tout le système se tourne vers les mondes gelés."],
  ]),
  // Étoile
  { id: 'e-helio', lane: 4, col: 0, cost: 300, req: ['th-dirac'], effect: { global: 1.1 }, icon: '☼', color: '#ffe08c',
    name: 'Héliophysique', desc: "Comprendre les cycles de l'étoile. Toute la production +10 %." },
  { id: 't-dys', lane: 4, col: 1, off: 0, cost: 3000, req: ['e-helio', 'g-fonderie'], unlock: 'dyson', icon: '✺', color: '#ffe08c',
    name: 'Mégastructures', desc: "Des milliards de collecteurs en orbite autour de l'étoile." },
  { id: 'e-ecope', lane: 4, cost: 4000, req: ['t-dys'], effect: 'cap1', icon: '⌓', color: '#ffb070',
    name: 'Écopes coronales', desc: "Des collecteurs plongent dans la couronne au moment des éruptions. Ils captent seuls les éruptions solaires et les sursauts gamma qu'on n'a pas attrapés à temps." },
  { id: 'e-pose', lane: 4, cost: 8000, req: ['t-dys'], effect: 'autodyson', icon: '⬡', color: '#ffe08c',
    name: 'Pose automatique', desc: "Les sondes de l'essaim se posent seules sur une bonne case de la sphère (pas toujours la meilleure)." },
  { id: 'e-repar', lane: 4, cost: 15000, req: ['e-pose', 'g-minage'], effect: 'autorepair', icon: '⚒', color: '#ffe08c',
    name: 'Drones de réparation', desc: "Les panneaux endommagés par les éruptions sont réparés seuls, avec le métal en stock." },
  { id: 'au-dyson', lane: 4, cost: 25000, req: ['e-pose'], effect: 'autoplus_d', icon: '⬡', color: '#6fe8ff',
    name: 'Pose optimisée', desc: "La pose automatique choisit toujours la meilleure case de la sphère." },
  { id: 'e-relais', lane: 4, col: 2, off: -0.32, cost: 20000, req: ['t-dys'], effect: { mult: 'dyson', x: 2 }, icon: '⇄', color: '#ffe08c',
    name: 'Relais à micro-ondes', desc: "L'énergie de l'essaim est renvoyée sans perte. Essaim de Dyson ×2." },
  { id: 't-cat', lane: 4, col: 2, off: 0.32, cost: 60000, req: ['t-dys'], unlock: 'catalyseur', icon: '☀', color: '#ff9c7a',
    name: 'Catalyse stellaire', desc: "Plonger des catalyseurs dans l'étoile elle-même." },
  { id: 'o-erupt', lane: 4, col: 3, off: 0, cost: 150000, req: ['e-relais', 't-cat'], effect: { clickpct: 0.02 }, icon: '☄', color: '#6fe8ff',
    name: 'Éruption dirigée', desc: "Chaque clic déclenche une éruption de l'étoile : +2 % de la production par seconde à chaque clic." },
  // Phase III : le trou de ver, au bout de la branche de l'étoile.
  { id: 'w-germe', lane: 4, col: 4, off: -0.2, cost: 5e5, req: ['t-dys'], unlock: 'gate', icon: '◉', color: '#c6a8ff', grant: true,
    name: 'Germe de trou de ver', desc: "Il ne se recherche pas : quand la sphère de Dyson est achevée, son énergie pince l'espace-temps jusqu'à faire naître un germe. Posez-le près de l'étoile (bouton en haut de l'écran), puis remplissez la jauge de masse critique pour passer au trou de ver." },
  { id: 'w-exo', p3: true, lane: 4, col: 5, off: 0.2, cost: 2e7, req: ['w-germe'], unlock: 'cond', icon: 'ϟ', color: '#c6a8ff',
    name: 'Matière exotique', desc: "De l'énergie négative pour garder la gorge ouverte : débloque les injecteurs." },
  { id: 'w-nasse', p3: true, lane: 4, cost: 3e7, req: ['w-exo'], effect: 'cap2', icon: '⌬', color: '#c6a8ff',
    name: 'Nasses de vide', desc: "Des pièges posés autour du germe. Ils captent seuls les fluctuations du vide et les échos qu'on n'a pas attrapés à temps." },
  { id: 'w-sonde', p3: true, lane: 4, cost: 4e7, req: ['w-exo'], unlock: 'sonde', icon: '⌁', color: '#8fe3d0',
    name: 'Physique des marées', desc: "Survivre assez longtemps au bord du germe pour en tirer quelque chose : débloque les sondes de marée." },
  { id: 'w-stab', p3: true, lane: 4, cost: 6e7, req: ['w-exo'], effect: { mult: 'gate', x: 3 }, icon: '◯', color: '#9fd8ff',
    name: 'Stabilisation de la gorge', desc: "Les émetteurs tirent en cadence avec les battements du germe. Émetteurs de l'anneau ×3." },
  { id: 'w-lent', p3: true, lane: 4, cost: 1e8, req: ['w-sonde'], effect: { global: 1.5 }, icon: '◌', color: '#c6a8ff',
    name: 'Lentille du germe', desc: "Le germe courbe la lumière de l'étoile vers les collecteurs. Toute la production +50 %." },
  { id: 'w-ancre', p3: true, lane: 4, cost: 2e8, req: ['w-stab', 'w-lent'], unlock: 'ancre', icon: '⚓', color: '#b9a3ff',
    name: 'Ancrage de l\'espace', desc: "Tenir l'espace ouvert avec des plaques plutôt qu'avec de l'énergie : débloque les ancres de Casimir." },
  { id: 'w-echo', p3: true, lane: 4, cost: 3e8, req: ['w-ancre'], effect: { mult: 'cond', x: 3 }, icon: '≋', color: '#c6a8ff',
    name: 'Échos de l\'autre côté', desc: "Quelque chose répond depuis l'autre côté du germe. Injecteurs de matière exotique ×3." },
  { id: 'w-horizon', p3: true, lane: 4, cost: 5e8, req: ['w-echo'], effect: { global: 2 }, icon: '◉', color: '#e8dcff',
    name: 'Horizon apprivoisé', desc: "On sait enfin ce qui se passe au bord du germe. Toute la production ×2." },
  // Logistique
  { id: 'g-obs', lane: 5, col: 0, cost: 150, req: ['t-orb'], unlock: 'observ', icon: '⌕', color: '#7fffd4',
    name: 'Astronomie interplanétaire', desc: "Des télescopes sur toutes les orbites : la recherche de la phase II." },
  { id: 'g-reseau', lane: 5, col: 1, off: -0.32, cost: 2500, req: ['g-obs'], effect: { colony: 0.1 }, icon: '⬡', color: '#7fffd4',
    name: 'Réseau interplanétaire', desc: "Les colonies s'échangent énergie et matériaux : toute la production +10 % par planète colonisée." },
  { id: 'g-calc', lane: 5, col: 1, off: 0.32, cost: 10000, req: ['g-obs'], effect: { mult: 'observ', x: 2 }, icon: '⌕', color: '#7fffd4',
    name: 'Calcul à la vitesse de la lumière', desc: "Les observatoires calculent ensemble. Recherche des observatoires ×2." },
  { id: 'g-capteurs', lane: 5, cost: 250, req: ['g-obs'], effect: 'surveyplus', icon: '⌕', color: '#7fffd4',
    name: 'Capteurs de sol', desc: "Les sondes d'exploration emportent de meilleurs capteurs : quatre balayages de plus pour explorer un monde." },
  { id: 'g-carto', lane: 5, cost: 1500, req: ['g-capteurs'], effect: 'autosurvey', icon: '▦', color: '#7fffd4',
    name: 'Cartographie automatique', desc: "Les sondes explorent seules les mondes où elles arrivent. Le résultat est moyen : explorer à la main fait mieux." },
  { id: 'g-minage', lane: 5, cost: 3000, req: ['g-obs', 'l-nav'], effect: 'belt', icon: '⛏', color: '#d8c39a',
    name: 'Prospection de la ceinture', desc: "Ouvre la ceinture d'astéroïdes : sondes de minage au chantier, forage, aire de conteneurs et raffinerie. Métal, terres rares et glace." },
  { id: 'g-foreuse', lane: 5, cost: 6000, req: ['g-minage'], effect: 'autodrill', icon: '⛏', color: '#d8c39a',
    name: 'Foreuses autonomes', desc: "Les sondes forent seules en restant au bas de la zone verte. Minerai un peu moins pur qu'à la main." },
  { id: 'g-grue', lane: 5, cost: 5000, req: ['g-minage'], effect: 'autocrane', icon: '⊞', color: '#d8c39a',
    name: 'Grue automatique', desc: "Les conteneurs qui arrivent partent seuls vers l'entrée de la raffinerie qui traite leur minerai." },
  { id: 'g-separ', lane: 5, cost: 9000, req: ['g-grue'], effect: 'autosep', icon: '⫼', color: '#d8c39a',
    name: 'Séparateur asservi', desc: "La raffinerie règle seule sa coupure et sa sortie, un peu à côté du meilleur réglage." },
  { id: 'g-fonderie', lane: 5, cost: 4000, req: ['g-minage'], effect: 'fonderie', icon: '♨', color: '#ffb070',
    name: 'Fonderie orbitale', desc: "Des navettes portent le minerai raffiné jusqu'à une fonderie en orbite : son four coule les panneaux, les structures et les collecteurs dont l'essaim de Dyson a besoin." },
  { id: 'g-fondeur', lane: 5, cost: 9000, req: ['g-fonderie'], effect: 'autofond', icon: '♨', color: '#ffb070',
    name: 'Fondeur automatique', desc: "Le four se règle seul d'un creuset à l'autre et coule les pièces à temps (un peu moins vite qu'à la main)." },
  { id: 'g-navettes', lane: 5, cost: 15000, req: ['g-fonderie'], effect: 'cargofleet', icon: '⇋', color: '#ffb070',
    name: 'Flotte de fret', desc: "Six navettes de fret au lieu de trois : la fonderie ne manque plus de minerai." },
  { id: 'g-propul', lane: 5, cost: 12000, req: ['g-fonderie'], effect: 'cargofast', icon: '⇋', color: '#ffb070',
    name: 'Propulsion ionique', desc: "Les navettes font le trajet entre la ceinture et la fonderie 40 % plus vite." },
  { id: 'g-induction', lane: 5, cost: 10000, req: ['g-fonderie'], effect: 'fastfurnace', icon: '♨', color: '#ffb070',
    name: 'Four à induction', desc: "Le four suit la puissance deux fois plus vite : on passe d'un creuset à l'autre sans attendre." },
  { id: 'g-creusets', lane: 5, cost: 40000, req: ['g-induction'], effect: 'bigcrucible', icon: '♨', color: '#ffb070',
    name: 'Creusets doubles', desc: "Chaque coulée donne deux pièces au lieu d'une, pour la même charge de minerai." },
  { id: 'au-fond', lane: 5, cost: 25000, req: ['g-fondeur'], effect: 'autoplus_f', icon: '♨', color: '#6fe8ff',
    name: 'Fondeur expert', desc: "Le fondeur automatique vise le cœur de chaque plage et coule sans attendre." },
  { id: 'g-forage', lane: 5, cost: 8000, req: ['g-minage'], effect: 'bigbay', icon: '⛏', color: '#d8c39a',
    name: 'Soutes renforcées', desc: "Les sondes de minage remontent 60 tonnes de minerai au lieu de 40." },
  { id: 'g-equipes-2', lane: 5, cost: 60000, req: ['g-equipes', 'au-flotte'], effect: 'crews2', icon: '⚇', color: '#7fffd4',
    name: 'Équipages du système', desc: "Quatre équipes d'automatisation de plus, recrutées dans tout le système solaire." },
  { id: 'g-flotte-m', lane: 5, cost: 12000, req: ['g-minage'], effect: 'minefleet', icon: '⛏', color: '#d8c39a',
    name: 'Flotte minière', desc: "Six sondes de minage au lieu de trois." },
  { id: 'g-equipes', lane: 5, cost: 2000, req: ['g-obs'], effect: 'crews', icon: '⚇', color: '#7fffd4',
    name: 'Équipes de maintenance', desc: "Trois équipes de plus à affecter aux automatisations des modules (chaque système développé en donne aussi une)." },
  { id: 'au-flotte', lane: 5, cost: 20000, req: ['g-equipes'], effect: 'autoplus_m', icon: '⚙', color: '#6fe8ff',
    name: 'Automates de système', desc: "Chaque équipe d'automatisation de module suit 4 systèmes au lieu de 3 : moins d'équipes pour tenir la cadence d'un grand empire." },
  { id: 'au-mission', lane: 5, cost: 6000, req: ['g-mission'], effect: 'autoplus_y', icon: '➹', color: '#6fe8ff',
    name: 'Navigation autonome', desc: "Les lancements automatiques calculent un bien meilleur tir (vols plus courts) et la fabrication continue peut dépenser jusqu'à 20 % du stock." },
  { id: 'au-carto', lane: 5, cost: 9000, req: ['g-carto'], effect: 'autoplus_s', icon: '▦', color: '#6fe8ff',
    name: 'Cartographie fine', desc: "L'exploration automatique trouve plus : richesse ×1,2 en moyenne et le site remarquable plus souvent." },
  { id: 'au-ceinture', lane: 5, cost: 15000, req: ['g-separ', 'g-foreuse'], effect: 'autoplus_c', icon: '⛏', color: '#6fe8ff',
    name: 'Raffinage intelligent', desc: "Foreuses autonomes presque aussi propres qu'à la main ; le séparateur asservi se règle presque au mieux." },
  { id: 'g-mission', lane: 5, cost: 400, req: ['g-obs'], effect: 'autolaunch', icon: '➹', color: '#7fffd4',
    name: 'Contrôle de mission', desc: "Les sondes prêtes partent seules : celles de l'essaim vers l'étoile, celles d'exploration vers le monde inconnu le plus proche." },
  { id: 'g-flotte', lane: 5, col: 2, off: 0, cost: 40000, req: ['g-reseau'], effect: { global: 1.25 }, icon: '➶', color: '#7fffd4',
    name: 'Flotte de transport', desc: "Des cargos relient toutes les planètes en continu. Toute la production +25 %." },
  { id: 'g-auto', lane: 5, cost: 8000, req: ['g-obs', 'l-auto'], effect: 'auto1', icon: '⚙', color: '#7fffd4',
    name: 'Chantiers interplanétaires', desc: "L'achat automatique s'étend aux colonies, à l'étoile et au trou de ver." },
  { id: 'g-ingen', lane: 5, cost: 50000, req: ['g-auto', 'g-calc'], effect: 'autotier', icon: '⚙', color: '#7fffd4',
    name: 'Ingénieurs autonomes', desc: "Les paliers des méthodes en achat automatique s'achètent seuls, sans jamais dépenser plus du quart de vos points de recherche." },
  { id: 'g-plan', lane: 5, cost: 200000, req: ['g-ingen'], effect: { rspeed: 2 }, icon: '☰', color: '#7fffd4',
    name: 'Planification à long terme', desc: "Les observatoires et les laboratoires travaillent ensemble. Les recherches avancent deux fois plus vite." },
  { id: 'g-berceau', lane: 5, col: 3, off: 0, cost: 100000, req: ['g-flotte', 'g-calc'], effect: { home: 10 }, icon: '◈', color: '#8fd8e8',
    name: 'Retour aux sources', desc: "Les techniques du système reviennent sur Berceau : sa production ×10." },
];
// ---------- Catégories de l'arbre (une ligne chacune) ----------
export const CATS = [
  { id: 'optique', name: 'Optique', color: '#ff6a5a', role: 'Le tir manuel et les lasers orbitaux.' },
  { id: 'magnet', name: 'Magnétisme', color: '#9fb4ff', role: 'Les pièges magnétiques et le stockage.' },
  { id: 'part', name: 'Particules', color: '#b48cff', role: 'Accélérateurs, vide quantique, collisionneur et grandes théories.' },
  { id: 'ciel', name: 'Ciel', color: '#ffb86b', role: 'Astéroïdes et anomalies : les attraper, puis les capter seuls.' },
  { id: 'lune', name: 'Lune et recherche', color: '#7fffd4', role: 'Laboratoires, catapulte et méthode de recherche.' },
  { id: 'auto', name: 'Automatisation', color: '#6fe8ff', role: 'Débloquer puis améliorer l\'automatisation de chaque module ; équipes et achat automatique.' },
  { id: 'nav', name: 'Navigation et exploration', color: '#8fd8e8', role: 'Chantier stellaire, sondes, observatoires et réseau des colonies.' },
  { id: 'col', name: 'Colonies', color: '#d08a62', role: 'Coloniser chaque type de monde, ses méthodes et sa doctrine.' },
  { id: 'ceinture', name: 'Ceinture d\'astéroïdes', color: '#d8c39a', role: 'Minage, raffinage, fonderie orbitale : du minerai aux pièces de l\'essaim.' },
  { id: 'etoile', name: 'Étoile et trou de ver', color: '#ffe08c', role: 'L\'essaim de Dyson, la catalyse de l\'étoile, puis le trou de ver.' },
];
export const AUTO_EFFS = ['autoaim', 'autocoil', 'autosync', 'autocat', 'autofocus', 'autorecipe', 'autobuild', 'autolaunch', 'autosurvey', 'autodrill', 'autocrane', 'autosep',
  'autodyson', 'autorepair', 'autofond', 'autoplus_f', 'crews2', 'auto0', 'auto1', 'autotier', 'crews', 'autoplus_b', 'autoplus_y', 'autoplus_s', 'autoplus_c', 'autoplus_d', 'autoplus_m'];
function catOf(t) {
  if (typeof t.effect === 'string' && AUTO_EFFS.includes(t.effect)) return 'auto';
  if (!t.sys) return t.id === 'l-nav' ? 'nav' : ['optique', 'magnet', 'part', 'ciel', 'lune'][t.lane];
  if (t.lane <= 3) return 'col';
  if (t.lane === 4) return 'etoile';
  return ['g-minage', 'g-flotte-m', 'g-fonderie', 'g-navettes', 'g-propul', 'g-induction', 'g-creusets', 'g-forage'].includes(t.id) ? 'ceinture' : 'nav';
}
// Recherches du système : à l'échelle des points produits à ce stade (le trou de ver a déjà ses prix).
for (const t of SYS_TECHS) { t.sys = true; if (!t.color) t.color = SYS_LANES[t.lane].color; if (!t.p3 && t.id !== 'w-germe') t.cost *= SYS_COST_K; }
for (const t of [...TECHS, ...SYS_TECHS]) t.cat = catOf(t);
// ---------- Équilibrage de la phase I ----------
// tech : multiplicateur des coûts de l'arbre I ; need : production minimale (AM/s) pour lancer une recherche
// qui ouvre un module (on garde chaque outil le temps de l'apprendre avant le suivant).
// P2X : la phase I dure ~3 h et finit bien plus haut qu'avant ; tout ce qui se paie en AM à partir du système
// (méthodes, colonies, chantier, sondes, objectifs) est mis à la même échelle.
export const P2X = +(globalThis.process?.env?.P2X || 30);
export const BAL = { tier: +(globalThis.process?.env?.KU || 4), lab: +(globalThis.process?.env?.LAB || 0.15), tech: +(globalThis.process?.env?.KT || 1), need: JSON.parse(globalThis.process?.env?.NEED || '{"t-mag":22,"t-part":800,"t-qed":5600,"t-orb":28000,"t-col":200000,"t-capt":700000}'), cost: JSON.parse(globalThis.process?.env?.COST || '{}') };
const T0 = Object.fromEntries(TECHS.map((t) => [t.id, t]));
const nice = (v) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / m) * m; };
for (const t of TECHS) { t.cost = nice(t.cost * BAL.tech * (2 + Math.pow(t.cost, 0.35))); if (BAL.need[t.id]) t.need = BAL.need[t.id]; }
for (const [id, c] of Object.entries(BAL.cost)) T0[id].cost = c;
for (const u of UPGRADES) if (B0[u.b].phase === 0) u.cost = nice(u.cost * BAL.tier);
BUILDINGS.find((b) => b.id === 'labo').prod *= BAL.lab;
// Les méthodes des systèmes planétaires profitent déjà des recherches de Berceau : leur production n'est pas mise à l'échelle P2X.
const SYS_PK = +(globalThis.process?.env?.SYS_PK || 0.3);
for (const b of BUILDINGS) if (b.phase >= 1) { b.cost *= P2X; if (!b.res) b.prod *= b.base ? SYS_PK : P2X; }
for (const p of PLANETS) p.col *= P2X;
for (let i = 1; i < PHASES.length; i++) PHASES[i].goal *= P2X;
// Fin de phase I : l'expédition demande d'avoir fait le tour de Berceau et de la Lune.
T0['l-nav'].req = ['p-cpt', 't-capt', 'l-reseau', 'l-auto'];
// L'automatisation n'arrive qu'avec les accélérateurs : trois ou quatre outils à régler en même temps.
for (const id of ['o-autovis', 'm-transfert']) TECHS.find((t) => t.id === id).req.push('t-part');

// Anciennes améliorations (grille retirée) → technologies équivalentes, pour les parties en cours.
export const OLD_UPS = { 'clic-1': 'o-point', 'clic-2': 'o-femto', 'clic-3': 'o-femto', 'clic-4': 'o-visee', 'clic-5': 'o-visee',
  'g-1': 'th-dirac' };
export const ALL_TECHS = [...TECHS, ...SYS_TECHS];
for (const t of ALL_TECHS) {
  if (t.unlock) BUILDINGS.find((b) => b.id === t.unlock).tech = t.id;
}
// Méthodes des systèmes planétaires : la même recherche qu'à Berceau.
for (const b of BUILDINGS) if (b.base) b.tech = BUILDINGS.find((x) => x.id === b.base).tech;
