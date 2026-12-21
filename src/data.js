// Contenu du jeu : phases, bâtiments, améliorations.

export const VERSION = '0.2.1';

export const PHASES = [
  { id: 'planete', name: 'Planète', goal: 1e7, next: 'le système solaire', cta: 'Étendre au système solaire' },
  { id: 'systeme', name: 'Système solaire', goal: 1e13, next: 'la galaxie', cta: 'Étendre à la galaxie' },
];
// Dernière phase jouable dans cette version.
export const MAX_PHASE = 1;

export const BUILDINGS = [
  { id: 'laser', phase: 0, code: 'LSR', icon: '✦', name: 'Station laser orbitale', short: 'stations laser', color: '#7fe3ff', cost: 15, prod: 0.1,
    desc: "Un laser pétawatt tire depuis l'orbite sur des cibles d'or au sol : chaque impulsion arrache au vide des paires électron-positron." },
  { id: 'magneto', phase: 0, code: 'MAG', icon: '◎', name: 'Collecteur magnétosphérique', short: 'collecteurs', color: '#9fb4ff', cost: 100, prod: 1,
    desc: "Des filets supraconducteurs balaient la ceinture de radiation, où le champ magnétique piège des antiprotons naturels." },
  { id: 'accel', phase: 0, code: 'ACC', icon: '➶', name: "Complexe d'accélérateurs", short: 'complexes', color: '#b48cff', cost: 1100, prod: 8,
    desc: "Des anneaux de cent kilomètres enterrés sous les continents. Les collisions produisent des antiprotons, triés puis ralentis." },
  { id: 'synchro', phase: 0, code: 'SYN', icon: '◯', name: 'Synchrotron orbital', short: 'synchrotrons', color: '#d98cff', cost: 12000, prod: 47,
    desc: "Un anneau de 40 000 km en orbite basse : dans le vide spatial, la taille de l'accélérateur n'a plus de limite." },
  { id: 'forge', phase: 0, code: 'FRG', icon: '⚛', name: "Usine d'antihydrogène", short: 'usines', color: '#ff8ce6', cost: 130000, prod: 260,
    desc: "Usines orbitales où antiprotons et positrons sont assemblés en atomes neutres, stockés en pièges magnétiques." },

  { id: 'lunaire', phase: 1, code: 'LUN', icon: '☾', name: 'Station lunaire', short: 'stations lunaires', color: '#cfd6e6', cost: 1.4e6, prod: 1400,
    desc: "La Lune, creusée de part en part et transformée en accélérateur alimenté par le Soleil." },
  { id: 'gazier', phase: 1, code: 'GAZ', icon: '♃', name: 'Moissonneur gazeux', short: 'moissonneurs', color: '#ffc48c', cost: 2e7, prod: 7800,
    desc: "Plonge dans l'atmosphère de Colosse et en extrait l'hydrogène qui alimente les accélérateurs." },
  { id: 'dyson', phase: 1, code: 'DYS', icon: '✺', name: 'Essaim de Dyson', short: 'essaims', color: '#ffe08c', cost: 3.3e8, prod: 44000,
    desc: "Des milliards de collecteurs en orbite de l'étoile captent une fraction croissante de sa puissance." },
  { id: 'catalyseur', phase: 1, code: 'CAT', icon: '☀', name: 'Catalyseur stellaire', short: 'catalyseurs', color: '#ff9c7a', cost: 5.1e9, prod: 260000,
    desc: "Ensemence le cœur de l'étoile : une partie de sa fusion produit directement des paires matière-antimatière." },
];

const TIERS = [
  { n: 1, c: 10, name: 'Optique adaptative' },
  { n: 5, c: 50, name: 'Refroidissement cryogénique' },
  { n: 25, c: 500, name: 'Supraconducteurs haute température' },
  { n: 50, c: 50000, name: 'Confinement quantique' },
  { n: 100, c: 5e6, name: 'Ingénierie du vide' },
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

export const UPGRADES = [];

BUILDINGS.forEach((b) => TIERS.forEach((t, i) => UPGRADES.push({
  id: `${b.id}-${i + 1}`, type: 'tier', b: b.id, x: 2, cost: b.cost * t.c,
  icon: b.icon, badge: ROMAN[i], color: b.color,
  name: `${t.name} (${b.short})`,
  desc: `Production des ${b.short} ×2.`,
  req: (s) => s.owned[b.id] >= t.n,
})));

const CLICK = '#6fe8ff';
UPGRADES.push(
  { id: 'clic-1', type: 'click', x: 2, cost: 100, icon: '⌖', badge: 'I', color: CLICK, name: 'Pointage assisté',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.clicks >= 1 },
  { id: 'clic-2', type: 'click', x: 2, cost: 500, icon: '⌖', badge: 'II', color: CLICK, name: 'Impulsions femtosecondes',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.clicks >= 1 && s.total >= 200 },
  { id: 'clic-3', type: 'click', x: 2, cost: 10000, icon: '⌖', badge: 'III', color: CLICK, name: 'Cibles en or isotopique',
    desc: 'Chaque tir manuel produit ×2.', req: (s) => s.total >= 5000 },
  { id: 'clic-4', type: 'clickpct', pct: 0.01, cost: 50000, icon: '⌖', badge: 'IV', color: CLICK, name: 'Faisceau focalisé',
    desc: 'Chaque tir manuel rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e4 },
  { id: 'clic-5', type: 'clickpct', pct: 0.01, cost: 5e6, icon: '⌖', badge: 'V', color: CLICK, name: 'Ciblage prédictif',
    desc: 'Chaque tir manuel rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e6 },
  { id: 'clic-6', type: 'clickpct', pct: 0.02, cost: 5e9, icon: '⌖', badge: 'VI', color: CLICK, name: 'Éruption dirigée',
    desc: 'Chaque tir manuel rapporte en plus 2 % de la production par seconde.', req: (s) => s.phase >= 1 && s.total >= 2e9 },

  { id: 'g-1', type: 'global', x: 1.1, cost: 1e6, icon: 'Σ', badge: 'I', color: '#ffffff', name: 'Équation de Dirac',
    desc: 'Toute la production +10 %.', req: (s) => s.total >= 5e5 },
  { id: 'g-2', type: 'global', x: 1.15, cost: 1e9, icon: 'Σ', badge: 'II', color: '#ffffff', name: 'Symétrie CPT brisée',
    desc: 'Toute la production +15 %.', req: (s) => s.phase >= 1 && s.total >= 3e8 },

  // Synergies : les bâtiments de la planète profitent de ceux du système.
  { id: 'syn-1', type: 'synergy', b: 'laser', per: 'lunaire', pct: 0.05, cost: 1e7, icon: '⇄', color: '#7fe3ff',
    name: 'Relais lunaires', desc: 'Stations laser +5 % par station lunaire.', req: (s) => s.owned.lunaire >= 1 },
  { id: 'syn-2', type: 'synergy', b: 'magneto', per: 'gazier', pct: 0.03, cost: 2e8, icon: '⇄', color: '#9fb4ff',
    name: 'Filets à hydrogène', desc: 'Collecteurs magnétosphériques +3 % par moissonneur gazeux.', req: (s) => s.owned.gazier >= 1 },
  { id: 'syn-3', type: 'synergy', b: 'synchro', per: 'dyson', pct: 0.02, cost: 3e9, icon: '⇄', color: '#d98cff',
    name: 'Anneaux solaires', desc: 'Synchrotrons orbitaux +2 % par essaim de Dyson.', req: (s) => s.owned.dyson >= 1 },
  { id: 'syn-4', type: 'synergy', b: 'forge', per: 'catalyseur', pct: 0.02, cost: 5e10, icon: '⇄', color: '#ff8ce6',
    name: 'Usines stellaires', desc: "Usines d'antihydrogène +2 % par catalyseur stellaire.", req: (s) => s.owned.catalyseur >= 1 },
);
