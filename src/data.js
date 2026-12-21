// Contenu du jeu : phases, méthodes de production, améliorations.

export const VERSION = '0.6.1';

export const PHASES = [
  // goal : production à atteindre (AM/s) pour passer à la phase suivante.
  { id: 'planete', num: 'I', name: 'Planète', goal: 4000, next: 'le système solaire', cta: 'Étendre au système solaire' },
  { id: 'systeme', num: 'II', name: 'Système solaire', goal: 1e7, next: 'la galaxie', cta: 'Étendre à la galaxie' },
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

  { id: 'gazier', phase: 1, icon: '♃', color: '#ffc48c', cost: 8e6, prod: 9000,
    name: 'Moissonneurs gazeux', unit: 'moissonneur', units: 'moissonneurs',
    desc: "Des vaisseaux plongent dans l'atmosphère de Colosse. La géante gazeuse fournit l'hydrogène des faisceaux, et sa magnétosphère piège des antiprotons par milliards.",
    tiers: [
      ['Sondes de plongée', 'Les moissonneurs descendent plus profond.'],
      ['Raffinage en orbite', 'L\'hydrogène est traité sur place.'],
      ['Flotte de moissonneurs', 'Des milliers de vaisseaux en rotation.'],
      ['Siphon atmosphérique', 'Un flux continu remonte vers l\'orbite.'],
      ['Pompage du noyau', 'L\'hydrogène métallique du cœur est exploité.'],
    ] },
  { id: 'dyson', phase: 1, icon: '✺', color: '#ffe08c', cost: 1e8, prod: 60000,
    name: 'Essaim de Dyson', unit: 'essaim', units: 'essaims',
    desc: "Des milliards de collecteurs en orbite de l'étoile captent sa lumière. L'énergie, renvoyée par faisceaux, alimente des usines de paires.",
    tiers: [
      ['Voiles photovoltaïques', 'Des collecteurs plus légers et plus grands.'],
      ['Relais à micro-ondes', 'L\'énergie arrive sans perte.'],
      ['Essaim auto-répliquant', 'Les collecteurs se construisent eux-mêmes.'],
      ['Coquille partielle', 'Un dixième de l\'étoile est couvert.'],
      ['Sphère complète', 'Plus un photon ne s\'échappe.'],
    ] },
  { id: 'catalyseur', phase: 1, icon: '☀', color: '#ff9c7a', cost: 1.5e9, prod: 400000,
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

// Les améliorations se paient en points de recherche (PR). On part d'un coût de référence en AM
// et on le comprime : la recherche progresse bien moins vite que la production.
function rpCost(am) {
  const v = 10 * Math.pow(am / 100, 0.35);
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

// Conversion finale des coûts en points de recherche.
for (const u of UPGRADES) u.cost = rpCost(u.cost);

// Arbre technologique : une branche par domaine (lane), technologies payées en PR.
// unlock : débloque une méthode ; effect : { mult: id, x } | { global: x } | { clickpct } | nom d'effet.
export const LANES = [
  { name: 'Optique', color: '#ff6a5a' },
  { name: 'Magnétisme', color: '#9fb4ff' },
  { name: 'Particules', color: '#b48cff' },
  { name: 'Lune', color: '#cfd6e6' },
  { name: 'Astéroïdes', color: '#ffb86b' },
  { name: 'Système solaire', color: '#ffe08c' },
];
export const TECHS = [
  // Optique
  { id: 'o-adapt', lane: 0, col: 0, cost: 8, req: [], effect: { mult: 'laser', x: 1.5 }, icon: '✦', color: '#ff6a5a',
    name: 'Optique adaptative', desc: "Des miroirs déformables corrigent le faisceau en temps réel. Lasers orbitaux +50 %." },
  { id: 'o-visee', lane: 0, col: 1, cost: 60, req: ['o-adapt'], effect: { clickpct: 0.01 }, icon: '⌖', color: '#6fe8ff',
    name: 'Visée prédictive', desc: "Le tir manuel anticipe la rotation : chaque tir rapporte en plus 1 % de la production par seconde." },
  { id: 'o-fel', lane: 0, col: 3, cost: 2500, req: ['o-visee', 't-qed'], effect: { mult: 'laser', x: 2 }, icon: '✧', color: '#f2f6ff',
    name: 'Laser à électrons libres', desc: "Un faisceau accordable jusqu'aux rayons X. Lasers orbitaux ×2." },
  // Magnétisme
  { id: 't-mag', lane: 1, col: 0, cost: 10, req: [], unlock: 'magneto', icon: '◎', color: '#9fb4ff',
    name: 'Magnétosphère', desc: "Cartographier le champ magnétique de la planète et repérer où il piège les antiprotons." },
  { id: 'm-supra', lane: 1, col: 1, cost: 80, req: ['t-mag'], effect: { mult: 'magneto', x: 1.5 }, icon: '❄', color: '#9fb4ff',
    name: 'Supraconducteurs chauds', desc: "Des bobines qui restent supraconductrices sans hélium liquide. Pièges magnétiques +50 %." },
  { id: 'm-penning', lane: 1, col: 2, cost: 700, req: ['m-supra'], effect: { global: 1.1 }, icon: '⌬', color: '#9fb4ff',
    name: 'Bouteilles de Penning', desc: "L'antimatière se stocke sans pertes pendant des années. Toute la production +10 %." },
  // Particules
  { id: 't-part', lane: 2, col: 1, cost: 40, req: ['t-mag'], unlock: 'accel', icon: '➶', color: '#b48cff',
    name: 'Physique des particules', desc: "Accélérer des protons et les écraser sur des cibles pour en tirer des antiprotons." },
  { id: 't-qed', lane: 2, col: 2, cost: 250, req: ['t-part'], unlock: 'vide', icon: '⚛', color: '#ff8ce6',
    name: 'Électrodynamique quantique', desc: "Comprendre comment le vide se polarise, pour séparer ses paires de particules virtuelles." },
  { id: 't-col', lane: 2, col: 3, cost: 3000, req: ['t-qed', 't-orb'], unlock: 'collune', icon: '◍', color: '#e6d7a8',
    name: 'Collisionneur lunaire', desc: "Un anneau autour de la Lune, sans atmosphère et sans séismes : des collisions bien plus propres." },
  { id: 'p-cpt', lane: 2, col: 4, cost: 15000, req: ['t-col', 'm-penning'], effect: { global: 1.25 }, icon: 'Σ', color: '#ffffff',
    name: 'Violation de CPT', desc: "Une asymétrie infime entre matière et antimatière, enfin exploitable. Toute la production +25 %." },
  // Lune
  { id: 'l-geo', lane: 3, col: 0, cost: 20, req: [], effect: { mult: 'labo', x: 1.5 }, icon: '⟁', color: '#7fffd4',
    name: 'Géologie lunaire', desc: "Des carottages profonds sous la base. Recherche des laboratoires +50 %." },
  { id: 't-orb', lane: 3, col: 2, cost: 900, req: ['l-geo', 't-part'], unlock: 'catapulte', icon: '⇡', color: '#cfd6e6',
    name: 'Mécanique orbitale', desc: "Calculer des trajectoires Lune → planète assez précises pour y lancer des cargos." },
  { id: 'l-rego', lane: 3, col: 3, cost: 4000, req: ['t-orb'], effect: { mult: 'catapulte', x: 1.5 }, icon: '⛰', color: '#cfd6e6',
    name: 'Régolithe enrichi', desc: "Le sol lunaire, bombardé de vent solaire depuis des milliards d'années, sert de cible. Catapulte +50 %." },
  // Astéroïdes
  { id: 't-radar', lane: 4, col: 1, cost: 60, req: ['l-geo'], effect: 'radar', icon: '⌕', color: '#ffb86b',
    name: 'Radar orbital', desc: "Un réseau de radars surveille les abords de la planète : deux fois plus d'astéroïdes repérés." },
  { id: 't-traj', lane: 4, col: 2, cost: 400, req: ['t-radar'], effect: 'traj', icon: '⌖', color: '#ffb86b',
    name: 'Trajectographie', desc: "Les astéroïdes capturés à la main rapportent deux fois plus." },
  { id: 't-capt', lane: 4, col: 3, cost: 6000, req: ['t-traj', 't-orb'], unlock: 'capteur', icon: '⊛', color: '#ffb86b',
    name: "Interception d'astéroïdes", desc: "Des remorqueurs à filet capturent seuls les astéroïdes : plus besoin de cliquer." },
  { id: 'a-mine', lane: 4, col: 4, cost: 25000, req: ['t-capt'], effect: 'mine', icon: '⛏', color: '#ffb86b',
    name: 'Minage spatial', desc: "Chaque astéroïde capturé, à la main ou par les capteurs, rapporte trois fois plus." },
  // Système solaire
  { id: 't-gaz', lane: 5, col: 2, cost: 20000, req: ['t-orb'], phase: 1, unlock: 'gazier', icon: '♃', color: '#ffc48c',
    name: 'Ingénierie gazière', desc: "Plonger des sondes dans les géantes gazeuses. Nécessite le système solaire." },
  { id: 't-dys', lane: 5, col: 3, cost: 120000, req: ['t-gaz'], phase: 1, unlock: 'dyson', icon: '✺', color: '#ffe08c',
    name: 'Mégastructures', desc: "Des milliards de collecteurs en orbite autour de l'étoile. Nécessite le système solaire." },
  { id: 't-cat', lane: 5, col: 4, cost: 600000, req: ['t-dys', 't-col'], phase: 1, unlock: 'catalyseur', icon: '☀', color: '#ff9c7a',
    name: 'Catalyse stellaire', desc: "Plonger des catalyseurs dans l'étoile elle-même. Nécessite le système solaire." },
];
for (const t of TECHS) {
  if (t.unlock) BUILDINGS.find((b) => b.id === t.unlock).tech = t.id;
}
