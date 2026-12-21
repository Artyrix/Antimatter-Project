// Contenu du jeu : phases, bâtiments, améliorations.

export const VERSION = '0.1.0';

export const PHASES = [
  { id: 'planete', name: 'Planète', goal: 1e7, next: 'le système solaire', cta: 'Étendre au système solaire' },
  { id: 'systeme', name: 'Système solaire', goal: 1e13, next: 'la galaxie', cta: 'Étendre à la galaxie' },
];
// Dernière phase jouable dans cette version.
export const MAX_PHASE = 1;

export const BUILDINGS = [
  { id: 'collecteur', phase: 0, name: 'Collecteur cosmique', short: 'collecteurs', icon: '✦', color: '#7fe3ff', cost: 15, prod: 0.1,
    desc: "Capte les antiparticules nées des rayons cosmiques dans la haute atmosphère." },
  { id: 'piege', phase: 0, name: 'Piège de Penning', short: 'pièges', icon: '◎', color: '#9fb4ff', cost: 100, prod: 1,
    desc: "Retient les positrons dans un champ magnétique, sans qu'ils touchent la matière." },
  { id: 'accel', phase: 0, name: 'Accélérateur linéaire', short: 'accélérateurs', icon: '➶', color: '#b48cff', cost: 1100, prod: 8,
    desc: "Projette des protons sur une cible et trie les antiprotons nés du choc." },
  { id: 'synchro', phase: 0, name: 'Synchrotron orbital', short: 'synchrotrons', icon: '◯', color: '#d98cff', cost: 12000, prod: 47,
    desc: "Un anneau de 40 000 km en orbite basse, autour de toute la planète." },
  { id: 'forge', phase: 0, name: 'Forge à antihydrogène', short: 'forges', icon: '⚛', color: '#ff8ce6', cost: 130000, prod: 260,
    desc: "Assemble antiprotons et positrons en atomes d'antimatière, à la chaîne." },

  { id: 'lunaire', phase: 1, name: 'Station lunaire', short: 'stations lunaires', icon: '☾', color: '#cfd6e6', cost: 1.4e6, prod: 1400,
    desc: "La Lune, creusée de part en part et transformée en accélérateur." },
  { id: 'gazier', phase: 1, name: 'Moissonneur gazeux', short: 'moissonneurs', icon: '♃', color: '#ffc48c', cost: 2e7, prod: 7800,
    desc: "Plonge dans l'atmosphère de Colosse et en aspire l'hydrogène." },
  { id: 'dyson', phase: 1, name: 'Essaim de Dyson', short: 'essaims', icon: '✺', color: '#ffe08c', cost: 3.3e8, prod: 44000,
    desc: "Des milliards de capteurs en orbite de l'étoile alimentent les forges." },
  { id: 'catalyseur', phase: 1, name: 'Catalyseur stellaire', short: 'catalyseurs', icon: '☀', color: '#ff9c7a', cost: 5.1e9, prod: 260000,
    desc: "Ensemence le cœur de l'étoile : sa fusion produit directement de l'antimatière." },
];

const TIERS = [
  { n: 1, c: 10, name: 'Blindage magnétique' },
  { n: 5, c: 50, name: 'Refroidissement cryogénique' },
  { n: 25, c: 500, name: 'Supraconducteurs chauds' },
  { n: 50, c: 50000, name: 'Confinement quantique' },
  { n: 100, c: 5e6, name: 'Résonance du vide' },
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
  { id: 'clic-1', type: 'click', x: 2, cost: 100, icon: '⌖', badge: 'I', color: CLICK, name: 'Gants supraconducteurs',
    desc: 'Le clic produit ×2.', req: (s) => s.clicks >= 1 },
  { id: 'clic-2', type: 'click', x: 2, cost: 500, icon: '⌖', badge: 'II', color: CLICK, name: 'Impulseur magnétique',
    desc: 'Le clic produit ×2.', req: (s) => s.clicks >= 1 && s.total >= 200 },
  { id: 'clic-3', type: 'click', x: 2, cost: 10000, icon: '⌖', badge: 'III', color: CLICK, name: 'Doigt de Dirac',
    desc: 'Le clic produit ×2.', req: (s) => s.total >= 5000 },
  { id: 'clic-4', type: 'clickpct', pct: 0.01, cost: 50000, icon: '⌖', badge: 'IV', color: CLICK, name: 'Faisceau focalisé',
    desc: 'Chaque clic rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e4 },
  { id: 'clic-5', type: 'clickpct', pct: 0.01, cost: 5e6, icon: '⌖', badge: 'V', color: CLICK, name: 'Résonance manuelle',
    desc: 'Chaque clic rapporte en plus 1 % de la production par seconde.', req: (s) => s.total >= 2e6 },
  { id: 'clic-6', type: 'clickpct', pct: 0.02, cost: 5e9, icon: '⌖', badge: 'VI', color: CLICK, name: 'Éruption dirigée',
    desc: 'Chaque clic rapporte en plus 2 % de la production par seconde.', req: (s) => s.phase >= 1 && s.total >= 2e9 },

  { id: 'g-1', type: 'global', x: 1.1, cost: 1e6, icon: 'Σ', badge: 'I', color: '#ffffff', name: 'Équation de Dirac',
    desc: 'Toute la production +10 %.', req: (s) => s.total >= 5e5 },
  { id: 'g-2', type: 'global', x: 1.15, cost: 1e9, icon: 'Σ', badge: 'II', color: '#ffffff', name: 'Symétrie CPT brisée',
    desc: 'Toute la production +15 %.', req: (s) => s.phase >= 1 && s.total >= 3e8 },

  // Synergies : les bâtiments de la planète profitent de ceux du système.
  { id: 'syn-1', type: 'synergy', b: 'collecteur', per: 'lunaire', pct: 0.05, cost: 1e7, icon: '⇄', color: '#7fe3ff',
    name: 'Relais lunaires', desc: 'Collecteurs cosmiques +5 % par station lunaire.', req: (s) => s.owned.lunaire >= 1 },
  { id: 'syn-2', type: 'synergy', b: 'piege', per: 'gazier', pct: 0.03, cost: 2e8, icon: '⇄', color: '#9fb4ff',
    name: 'Pièges à hydrogène', desc: 'Pièges de Penning +3 % par moissonneur gazeux.', req: (s) => s.owned.gazier >= 1 },
  { id: 'syn-3', type: 'synergy', b: 'synchro', per: 'dyson', pct: 0.02, cost: 3e9, icon: '⇄', color: '#d98cff',
    name: 'Anneaux solaires', desc: 'Synchrotrons orbitaux +2 % par essaim de Dyson.', req: (s) => s.owned.dyson >= 1 },
  { id: 'syn-4', type: 'synergy', b: 'forge', per: 'catalyseur', pct: 0.02, cost: 5e10, icon: '⇄', color: '#ff8ce6',
    name: 'Forges stellaires', desc: 'Forges à antihydrogène +2 % par catalyseur stellaire.', req: (s) => s.owned.catalyseur >= 1 },
);
