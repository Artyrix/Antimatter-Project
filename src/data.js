// Contenu du jeu : phases, méthodes de production, améliorations.

export const VERSION = '0.3.6';

export const PHASES = [
  { id: 'planete', num: 'I', name: 'Planète', goal: 1e7, next: 'le système solaire', cta: 'Étendre au système solaire' },
  { id: 'systeme', num: 'II', name: 'Système solaire', goal: 1e12, next: 'la galaxie', cta: 'Étendre à la galaxie' },
];
// Dernière phase jouable dans cette version.
export const MAX_PHASE = 1;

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

  { id: 'gazier', phase: 1, icon: '♃', color: '#ffc48c', cost: 1.4e6, prod: 1400,
    name: 'Moissonneurs gazeux', unit: 'moissonneur', units: 'moissonneurs',
    desc: "Des vaisseaux plongent dans l'atmosphère de Colosse. La géante gazeuse fournit l'hydrogène des faisceaux, et sa magnétosphère piège des antiprotons par milliards.",
    tiers: [
      ['Sondes de plongée', 'Les moissonneurs descendent plus profond.'],
      ['Raffinage en orbite', 'L\'hydrogène est traité sur place.'],
      ['Flotte de moissonneurs', 'Des milliers de vaisseaux en rotation.'],
      ['Siphon atmosphérique', 'Un flux continu remonte vers l\'orbite.'],
      ['Pompage du noyau', 'L\'hydrogène métallique du cœur est exploité.'],
    ] },
  { id: 'dyson', phase: 1, icon: '✺', color: '#ffe08c', cost: 2e7, prod: 7800,
    name: 'Essaim de Dyson', unit: 'essaim', units: 'essaims',
    desc: "Des milliards de collecteurs en orbite de l'étoile captent sa lumière. L'énergie, renvoyée par faisceaux, alimente des usines de paires.",
    tiers: [
      ['Voiles photovoltaïques', 'Des collecteurs plus légers et plus grands.'],
      ['Relais à micro-ondes', 'L\'énergie arrive sans perte.'],
      ['Essaim auto-répliquant', 'Les collecteurs se construisent eux-mêmes.'],
      ['Coquille partielle', 'Un dixième de l\'étoile est couvert.'],
      ['Sphère complète', 'Plus un photon ne s\'échappe.'],
    ] },
  { id: 'catalyseur', phase: 1, icon: '☀', color: '#ff9c7a', cost: 3.3e8, prod: 44000,
    name: 'Catalyse stellaire', unit: 'catalyseur', units: 'catalyseurs',
    desc: "On ensemence le cœur de l'étoile. Une partie de sa fusion produit directement des paires matière-antimatière, extraites par les pôles magnétiques.",
    tiers: [
      ['Ensemencement du cœur', 'Les premières réactions sont amorcées.'],
      ['Sondes à neutrinos', 'On suit la réaction en temps réel.'],
      ['Fusion dirigée', 'La réaction est guidée vers les paires.'],
      ['Catalyse résonante', 'L\'étoile entière entre en résonance.'],
      ['Étoile domestiquée', 'L\'étoile travaille pour vous.'],
    ] },
];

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

BUILDINGS.forEach((b) => TIERS.forEach((t, i) => UPGRADES.push({
  id: `${b.id}-${i + 1}`, type: 'tier', b: b.id, tier: i + 1, x: 2, cost: b.cost * t.c,
  icon: b.icon, badge: ROMAN[i], color: b.id === 'laser' ? LASER_COLORS[i + 1] : b.color,
  name: b.tiers[i][0], group: b.name,
  desc: `${b.tiers[i][1]} Production des ${b.units} ×2.`,
  req: (s) => s.owned[b.id] >= t.n,
})));

const CLICK = '#6fe8ff';
UPGRADES.push(
  { id: 'clic-1', type: 'click', x: 2, cost: 100, icon: '⌖', badge: 'I', color: CLICK, name: 'Pointage assisté', group: 'Tir manuel',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.clicks >= 1 },
  { id: 'clic-2', type: 'click', x: 2, cost: 500, icon: '⌖', badge: 'II', color: CLICK, name: 'Impulsions femtosecondes', group: 'Tir manuel',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.clicks >= 1 && s.total >= 200 },
  { id: 'clic-3', type: 'click', x: 2, cost: 10000, icon: '⌖', badge: 'III', color: CLICK, name: 'Cibles en or isotopique', group: 'Tir manuel',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.total >= 5000 },
  { id: 'clic-4', type: 'clickpct', pct: 0.01, cost: 50000, icon: '⌖', badge: 'IV', color: CLICK, name: 'Faisceau focalisé', group: 'Tir manuel',
    desc: 'Chaque tir manuel rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e4 },
  { id: 'clic-5', type: 'clickpct', pct: 0.01, cost: 5e6, icon: '⌖', badge: 'V', color: CLICK, name: 'Ciblage prédictif', group: 'Tir manuel',
    desc: 'Chaque tir manuel rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e6 },
  { id: 'clic-6', type: 'clickpct', pct: 0.02, cost: 5e9, icon: '⌖', badge: 'VI', color: CLICK, name: 'Éruption dirigée', group: 'Tir manuel',
    desc: 'Chaque tir manuel rapporte en plus 2 % de la production par seconde.', req: (s) => s.phase >= 1 && s.total >= 2e9 },

  { id: 'g-1', type: 'global', x: 1.1, cost: 1e6, icon: 'Σ', badge: 'I', color: '#ffffff', name: 'Équation de Dirac', group: 'Théorie',
    desc: 'Toute la production +10 %.', req: (s) => s.total >= 5e5 },
  { id: 'g-2', type: 'global', x: 1.15, cost: 1e9, icon: 'Σ', badge: 'II', color: '#ffffff', name: 'Symétrie CPT brisée', group: 'Théorie',
    desc: 'Toute la production +15 %.', req: (s) => s.phase >= 1 && s.total >= 3e8 },

  // Synergies : les méthodes de la planète profitent de celles du système.
  { id: 'syn-1', type: 'synergy', b: 'laser', per: 'dyson', pct: 0.05, cost: 1e8, icon: '⇄', color: LASER_COLORS[2], group: 'Synergie',
    name: 'Lasers alimentés par l\'essaim', desc: 'Lasers orbitaux +5 % par essaim de Dyson.', req: (s) => s.owned.dyson >= 1 },
  { id: 'syn-2', type: 'synergy', b: 'magneto', per: 'gazier', pct: 0.03, cost: 1e7, icon: '⇄', color: '#9fb4ff', group: 'Synergie',
    name: 'Pièges joviens', desc: 'Pièges magnétiques +3 % par moissonneur gazeux.', req: (s) => s.owned.gazier >= 1 },
  { id: 'syn-3', type: 'synergy', b: 'accel', per: 'catalyseur', pct: 0.02, cost: 3e9, icon: '⇄', color: '#b48cff', group: 'Synergie',
    name: 'Protons stellaires', desc: 'Accélérateurs +2 % par catalyseur stellaire.', req: (s) => s.owned.catalyseur >= 1 },
  { id: 'syn-4', type: 'synergy', b: 'vide', per: 'dyson', pct: 0.02, cost: 5e8, icon: '⇄', color: '#ff8ce6', group: 'Synergie',
    name: 'Vide sous tension solaire', desc: 'Extraction du vide +2 % par essaim de Dyson.', req: (s) => s.owned.dyson >= 5 },
);
