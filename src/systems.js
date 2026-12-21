// Commandes des méthodes (phase I) et Chantier stellaire : tout se règle à la main, puis s'automatise.
// Fonctions pures sur l'état (pas d'import de game.js : il les appelle).
//  - Extraction du vide : produit des particules, on choisit lesquelles favoriser.
//  - Accélérateur et collisionneur lunaire : recettes faisceau + cible, qui consomment des particules.
//  - Pièges magnétiques : ils se remplissent, il faut les vider vers le stock.
//  - Lasers : on choisit la zone visée ; une zone s'épuise quand on la vise et se reconstitue sinon.
//  - Laboratoires : axe de travail. Catapulte : surrégime (plus de cadence, mais elle chauffe).
//  - Chantier stellaire : on y fabrique des sondes (exploration, essaim de Dyson), qu'on lance ensuite.

export const PARTS = {
  e: { name: 'Électrons', icon: 'e⁻', c: '#6fe8ff' },
  p: { name: 'Protons', icon: 'p⁺', c: '#ff9c7a' },
  d: { name: 'Deutérons', icon: 'd⁺', c: '#b48cff' },
  ion: { name: 'Ions lourds', icon: 'Pb', c: '#ffe08c', tech: 'v-ions' },
};
export const PART_IDS = Object.keys(PARTS);
export const VIDE_RATE = 1.5; // particules par seconde et par station d'extraction
// Capacité des réservoirs : la même pour chaque particule (à améliorer plus tard).
export const PART_CAP = 1000;
export const partCap = (s) => s.pcap || PART_CAP;

// Recettes : faisceau (particule consommée) sur cible. x : rendement ; use : particules par seconde et par machine.
export const RECIPES = {
  accel: [
    { id: 'cu', name: 'Hydrogène sur cuivre', part: null, x: 1, use: 0, desc: 'Des protons tirés des réservoirs d\'hydrogène : rien à fournir, rendement de base.' },
    { id: 'ew', name: 'Électrons sur tungstène', part: 'e', x: 1.3, use: 0.6, tech: 't-qed', desc: 'Un faisceau d\'électrons sur une cible lourde : une gerbe de paires.' },
    { id: 'dau', name: 'Deutérons sur or', part: 'd', x: 1.6, use: 0.6, tech: 't-qed', desc: 'Des noyaux plus lourds, une cible plus dense : bien plus d\'antiprotons.' },
    { id: 'ipb', name: 'Ions lourds sur plomb', part: 'ion', x: 2.2, use: 0.6, tech: 'v-ions', desc: 'Des collisions violentes : le meilleur rendement, mais les ions sont rares.' },
  ],
  collune: [
    { id: 'pp', name: 'Protons contre protons', part: null, x: 1, use: 0, desc: 'Deux faisceaux d\'hydrogène : rendement de base.' },
    { id: 'dd', name: 'Deutérons contre deutérons', part: 'd', x: 1.7, use: 3, desc: 'Des noyaux qui se brisent en libérant beaucoup plus de paires.' },
    { id: 'ii', name: 'Ions lourds contre ions lourds', part: 'ion', x: 2.6, use: 3, tech: 'v-ions', desc: 'Un plasma de quarks à chaque collision.' },
  ],
};
// ---------- Lasers : la fréquence d'absorption ----------
// Le pic d'absorption de Berceau dérive (jour, nuit, météo) ; on règle la fréquence pour rester dessus.
export const LASER_W = 0.07; // largeur du pic
export const laserPeak = (s) => { const t = s.playTime || 0; return 0.5 + 0.28 * Math.sin(t / 70) + 0.12 * Math.sin(t / 23 + 1); };
export const absorb = (f, peak) => Math.exp(-Math.pow((f - peak) / LASER_W, 2));
export const laserMult = (s) => 0.7 + 0.6 * absorb(s.lfreq, laserPeak(s));
// ---------- Pièges : trois bobines à équilibrer (0,5 = équilibre) ----------
export const COIL_OK = 0.06; // écart toléré sans perte
export const coilImb = (s) => Math.max(...s.coils.map((c) => Math.abs(c - 0.5)));
// Progressif : plus une bobine est centrée, mieux c'est (100 % au milieu exact, 78 % au bord de la zone verte).
export const coilQ = (s, i) => Math.exp(-(((s.coils[i] - 0.5) / 0.12) ** 2));
export const coilCenter = (s) => (coilQ(s, 0) + coilQ(s, 1) + coilQ(s, 2)) / 3;
export const coilMult = (s) => 0.5 + 0.6 * coilCenter(s);
// ---------- Accélérateurs : les paquets qui se croisent ----------
export const PACK_W = 0.5; // vitesse angulaire des paquets (rad/s) : un croisement toutes les π/W s
export const PACK_T = Math.PI / PACK_W, PACK_WIN = 0.4, PACK_BOOST = 10, PACK_LOCK = 2.5;
export const packPhase = (s) => { const t = s.playTime || 0; const k = Math.round(t / PACK_T); return t - k * PACK_T; }; // écart au croisement (s)
// ---------- Catapulte : les soutes des cargos ----------
export const CARGO = {
  reg: { name: 'Régolithe', icon: '▲', c: '#cfd6e6', desc: 'La cargaison habituelle : de l\'antimatière pour Berceau.' },
  he3: { name: 'Hélium-3', icon: '◌', c: '#ffe08c', desc: 'Un combustible pour les accélérateurs : +10 % de leur production par soute.' },
  ice: { name: 'Glace lunaire', icon: '❄', c: '#b48cff', desc: 'De l\'eau lourde : des deutérons livrés aux réservoirs.' },
};
export const catSlots = (s, hasEffect) => 6 + (hasEffect && hasEffect('catslots') ? 2 : 0);
export const ICE_D = 0.25; // deutérons par seconde, par catapulte et par soute de glace
// ---------- Laboratoires : les chercheurs ----------
export const CREW = {
  theo: { name: 'Théorie', c: '#7fffd4', desc: '+8 % de points de recherche chacun.' },
  eng: { name: 'Ingénierie', c: '#6fe8ff', desc: 'Les recherches avancent 6 % plus vite chacun.' },
  obs: { name: 'Observation', c: '#ffe08c', desc: 'Les événements du ciel arrivent 10 % plus souvent chacun.' },
};
export const crewMax = (s) => Math.min(12, 2 + Math.floor(Math.sqrt(s.owned.labo || 0)));
export const crewUsed = (s) => s.crew.theo + s.crew.eng + s.crew.obs;
export const obsMult = (s) => 1 + 0.1 * s.crew.obs;
// ---------- Collisionneur : la campagne ----------
export const campMult = (s) => 1 + 0.9 * (1 - Math.exp(-(s.camp || 0) / 900));

export const PROBES = {
  explo: { name: 'Sonde d\'exploration', icon: '⌖', c: '#8fd8e8', build: 60, am: 5e4, parts: { p: 150 },
    desc: 'Elle part révéler un monde du système : son type, sa ressource. On ne colonise qu\'un monde exploré.' },
  dyson: { name: 'Sonde de l\'essaim de Dyson', icon: '✺', c: '#ffe08c', build: 25, parts: { e: 80 }, tech: 't-dys',
    desc: 'Un collecteur qui va se mettre en orbite autour de l\'étoile : chaque sonde arrivée agrandit l\'essaim de Dyson.' },
  mine: { name: 'Sonde de minage', icon: '⛏', c: '#d8c39a', build: 40, am: 2e6, parts: { d: 60 }, tech: 'g-minage',
    desc: 'Elle part forer un gisement de la ceinture d\'astéroïdes et revient avec des conteneurs de minerai brut.' },
};
// Flotte minière : nombre maximal de sondes de minage (construites, en vol ou au hangar).
export const mineFleet = (s, hasEffect) => (hasEffect('minefleet') ? 6 : 3);
export const minesOwned = (s) => (s.yard.hangar.mine || 0) + s.yard.queue.filter((q) => q.k === 'mine').length + s.yard.line.filter((q) => q && q.k === 'mine').length + (s.belt ? s.belt.probes.length : 0);
// Chantier : un par monde (Berceau d'abord, puis un par colonie), améliorable.
export const YARD_BASE = 2e5, YARD_GROW = 6, YARD_MAX = 5;
export const yardCost = (lv) => YARD_BASE * Math.pow(YARD_GROW, lv);
export const yardTotal = (s) => Object.values(s.yard.lv).reduce((a, b) => a + b, 0);
// Vitesse de fabrication : la somme des niveaux de tous les chantiers.
export const yardSpeed = (s) => yardTotal(s);
export const YARD_QMAX = 5;
// La chaîne d'assemblage : quatre postes qui travaillent en même temps, chacun sur une sonde.
export const STAGES = [
  { id: 'chassis', name: 'Châssis', what: 'antimatière' },
  { id: 'moteur', name: 'Moteur', what: 'protons' },
  { id: 'charge', name: 'Charge utile', what: 'capteurs ou collecteur' },
  { id: 'essai', name: 'Essai', what: 'contrôle final' },
];
// Le petit jeu de rythme : un curseur balaie chaque poste ; « Poser » dans la zone verte termine l'étape.
export const STAGE_GREEN = [0.4, 0.6], STAGE_MISS = 3;
export const stageCursor = (s, i) => ((s.playTime || 0) * 0.45 + i * 0.27) % 1;
export function placeStage(s, i) {
  const it = s.yard.line[i];
  if (!it || it.left <= 0) return null;
  const c = stageCursor(s, i);
  if (c >= STAGE_GREEN[0] && c <= STAGE_GREEN[1]) { it.left = 0; return 'hit'; }
  it.left = Math.min(it.dur * 2, it.left + STAGE_MISS); return 'miss';
}

export function freshSystems() {
  return {
    part: { e: 0, p: 0, d: 0, ion: 0 }, pcap: PART_CAP, vfocus: 'p', recipe: { accel: 'cu', collune: 'pp' }, supply: { accel: 1, collune: 1 },
    lfreq: 0.5, coils: [0.5, 0.5, 0.5], coilV: [0, 0, 0], accBoost: 0, accLock: 0, cargo: { reg: 6, he3: 0, ice: 0 }, crew: { theo: 2, eng: 0, obs: 0 }, camp: 0,
    yard: { lv: {}, queue: [], line: [null, null, null, null], hangar: { explo: 0, dyson: 0, mine: 0 }, flights: [], autoBuild: null, autoLaunch: false },
    explored: [], survey: {}, worlds: {},
  };
}
export function sanitizeSystems(s) {
  const f = freshSystems();
  for (const k of Object.keys(f)) if (s[k] === undefined || s[k] === null || typeof s[k] !== typeof f[k]) s[k] = f[k];
  s.part = { ...f.part, ...s.part }; s.recipe = { ...f.recipe, ...s.recipe }; s.cargo = { ...f.cargo, ...s.cargo }; s.crew = { ...f.crew, ...s.crew };
  if (!Array.isArray(s.coils) || s.coils.length !== 3) s.coils = f.coils.slice();
  if (!Array.isArray(s.coilV) || s.coilV.length !== 3) s.coilV = f.coilV.slice();
  s.yard = { ...f.yard, ...s.yard, hangar: { ...f.yard.hangar, ...(s.yard.hangar || {}) } };
  if (!Array.isArray(s.yard.queue)) s.yard.queue = [];
  if (!Array.isArray(s.yard.line) || s.yard.line.length !== 4) s.yard.line = [null, null, null, null];
  if (!Array.isArray(s.yard.flights)) s.yard.flights = [];
  if (!Array.isArray(s.explored)) s.explored = [];
  for (const c of s.colonies || []) if (!s.explored.includes(c)) s.explored.push(c);
}

// ---------- Multiplicateurs (lus par compute()) ----------
export const recipeOf = (s, b) => RECIPES[b].find((r) => r.id === s.recipe[b]) || RECIPES[b][0];
export function sysMult(s, id) {
  if (id === 'accel') { const r = recipeOf(s, id); return (1 + (r.x - 1) * s.supply.accel) * (s.accBoost > 0 ? 2 : s.autoSync ? s.autoSync : 1) * (1 + 0.1 * s.cargo.he3); }
  if (id === 'collune') { const r = recipeOf(s, id); return (1 + (r.x - 1) * s.supply.collune) * campMult(s); }
  if (id === 'laser') return laserMult(s);
  if (id === 'magneto') return coilMult(s);
  if (id === 'catapulte') return s.cargo.reg / 6;
  if (id === 'labo') return 1 + 0.08 * s.crew.theo;
  return 1;
}
export const labSpeed = (s) => 1 + 0.06 * s.crew.eng;

// ---------- Particules ----------
export function partRates(s, hasTech) {
  const n = s.owned.vide || 0, tot = n * VIDE_RATE;
  const ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
  const out = {};
  for (const k of PART_IDS) out[k] = 0;
  if (!ids.length || !tot) { out.d += (s.owned.catapulte || 0) * ICE_D * s.cargo.ice; return out; }
  const focus = ids.includes(s.vfocus) ? s.vfocus : ids[0];
  for (const k of ids) out[k] = tot * (k === focus ? 0.55 : 0.45 / (ids.length - 1 || 1));
  if (ids.length === 1) out[focus] = tot;
  out.d += (s.owned.catapulte || 0) * ICE_D * s.cargo.ice; // glace lunaire livrée par la catapulte
  return out;
}
export function partUse(s) {
  const use = { e: 0, p: 0, d: 0, ion: 0 };
  for (const b of ['accel', 'collune']) { const r = recipeOf(s, b); if (r.part) use[r.part] += r.use * (s.owned[b] || 0); }
  return use;
}

// ---------- Avancement (appelé par tick) ----------
// auto : { focus, recipe, trap, aim, regul, build, launch } (automatisations acquises)
export function tickSystems(s, dt, ctx) {
  const { hasTech, auto } = ctx;
  // Particules : production, puis consommation par les recettes ; l'approvisionnement fixe le rendement.
  const prod = partRates(s, hasTech), use = partUse(s);
  if (auto.focus) {
    // Répartiteur : favorise la particule la plus demandée par rapport à ce qu'il en reste.
    const want = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech)).sort((a, b) => (use[b] - s.part[b] / 60) - (use[a] - s.part[a] / 60))[0];
    if (want && use[want] > 0) s.vfocus = want;
  }
  for (const k of PART_IDS) s.part[k] += prod[k] * dt;
  let changed = false;
  for (const b of ['accel', 'collune']) {
    const r = recipeOf(s, b);
    let f = 1;
    if (r.part) {
      const need = r.use * (s.owned[b] || 0) * dt;
      if (need > 0) { f = Math.min(1, s.part[r.part] / need); s.part[r.part] = Math.max(0, s.part[r.part] - need * f); }
    }
    if (Math.abs(f - s.supply[b]) > 0.01) { s.supply[b] = f; changed = true; }
    // Sélecteur de faisceau : la meilleure recette dont on a les particules.
    if (auto.recipe && (s.owned[b] || 0) > 0 && (b === 'accel' || s.supply.collune < 0.5 || !recipeOf(s, b).part)) {
      const best = RECIPES[b].filter((x) => (!x.tech || hasTech(x.tech)) && (!x.part || prod[x.part] >= x.use * s.owned[b] * 0.9 || s.part[x.part] > x.use * s.owned[b] * 30))
        .sort((x, y) => y.x - x.x)[0];
      if (best && best.id !== s.recipe[b]) { s.recipe[b] = best.id; changed = true; }
    }
  }
  for (const k of PART_IDS) s.part[k] = Math.min(s.part[k], partCap(s)); // réservoirs pleins : le surplus est perdu
  // Lasers : la fréquence suit le pic si elle est asservie (avec du retard).
  if (auto.aim) s.lfreq += (laserPeak(s) + (auto.plusB ? 0.012 : 0.035) - s.lfreq) * Math.min(1, dt * 0.5); // un léger décalage : la main fait mieux
  // Pièges : les bobines dérivent ; la régulation les ramène doucement.
  for (let i = 0; i < 3; i++) {
    if (!s.coilV[i]) s.coilV[i] = (Math.random() < 0.5 ? -1 : 1) * (0.002 + Math.random() * 0.003);
    s.coils[i] = Math.max(0, Math.min(1, s.coils[i] + s.coilV[i] * dt));
    if (s.coils[i] <= 0 || s.coils[i] >= 1) s.coilV[i] = -s.coilV[i];
    if (auto.coil) s.coils[i] += (0.5 - s.coils[i]) * Math.min(1, dt * (auto.plusB ? 0.12 : 0.04));
  }
  // Accélérateurs : le bonus du croisement s'éteint ; le synchroniseur donne ×1,5 en continu.
  if (s.accBoost > 0) { s.accBoost = Math.max(0, s.accBoost - dt); if (!s.accBoost) changed = true; }
  if (s.accLock > 0) s.accLock = Math.max(0, s.accLock - dt);
  { const v = auto.sync ? (auto.plusB ? 1.75 : 1.5) : 0; if (v !== (s.autoSync || 0)) { s.autoSync = v; changed = true; } }
  // Collisionneur : la campagne s'allonge tant qu'on garde la même recette.
  if (s.campRec !== s.recipe.collune) { s.campRec = s.recipe.collune; s.camp = 0; }
  if ((s.owned.collune || 0) > 0) s.camp = (s.camp || 0) + dt;
  changed = changed || (s.owned.laser > 0) || (s.owned.magneto > 0) || (s.owned.collune > 0);
  // Chantier : fabrication, puis vols des sondes.
  const y = s.yard, sp = yardSpeed(s);
  if (sp > 0) {
    // Du dernier poste au premier : une sonde terminée sort, les autres avancent si le poste suivant est libre.
    for (let i = 3; i >= 0; i--) {
      const it = y.line[i];
      if (!it) continue;
      if (it.left > 0) it.left = Math.max(0, it.left - dt * sp);
      if (it.left > 0) continue;
      if (i === 3) { y.line[3] = null; y.hangar[it.k] = (y.hangar[it.k] || 0) + 1; ctx.onBuilt && ctx.onBuilt(it.k); }
      else if (!y.line[i + 1]) { y.line[i + 1] = { k: it.k, left: it.dur, dur: it.dur }; y.line[i] = null; }
    }
    if (!y.line[0] && y.queue.length) { const q = y.queue.shift(); const d = PROBES[q.k].build / 4; y.line[0] = { k: q.k, left: d, dur: d }; }
  }
  const arrived = [];
  for (const f of y.flights) { f.left -= dt; if (f.left <= 0) arrived.push(f); }
  if (arrived.length) y.flights = y.flights.filter((f) => f.left > 0);
  return { changed, arrived };
}

// ---------- Actions ----------
// Clic « Collision » : réussi près d'un croisement (bonus ×2 pendant 10 s), sinon le faisceau se bloque un instant.
export function hitPackets(s) {
  if (s.accLock > 0) return 'lock';
  if (Math.abs(packPhase(s)) <= PACK_WIN) { s.accBoost = PACK_BOOST; return 'hit'; }
  s.accLock = PACK_LOCK; return 'miss';
}
export function setCoil(s, i, v) { s.coils[i] = Math.max(0, Math.min(1, v)); s.coilV[i] = (Math.random() < 0.5 ? -1 : 1) * (0.002 + Math.random() * 0.003); }
export function setCargo(s, k, d, slots) {
  const n = s.cargo[k] + d, used = s.cargo.reg + s.cargo.he3 + s.cargo.ice + d;
  if (n < 0 || used > slots) return false; s.cargo[k] = n; return true;
}
export function setCrew(s, k, d) { const n = s.crew[k] + d; if (n < 0 || (d > 0 && crewUsed(s) >= crewMax(s))) return false; s.crew[k] = n; return true; }
export function probeAvail(s, k, hasTech) { const P = PROBES[k]; return !P.tech || hasTech(P.tech); }
// Exploration : chaque monde exploré (ou visé) rend la suivante dix fois plus chère.
export function probeCost(s, k, dysonCost) {
  if (k === 'dyson') return { am: dysonCost, parts: PROBES.dyson.parts };
  if (k === 'mine') return { am: PROBES.mine.am, parts: PROBES.mine.parts };
  const n = s.explored.length + Object.keys(s.survey || {}).length
    + s.yard.queue.filter((q) => q.k === 'explo').length + s.yard.line.filter((q) => q && q.k === 'explo').length + s.yard.hangar.explo + s.yard.flights.filter((f) => f.k === 'explo').length;
  return { am: PROBES.explo.am * Math.pow(10, n), parts: { p: PROBES.explo.parts.p * (1 + n) } };
}
export function canPay(s, cost) { return s.am >= cost.am && Object.entries(cost.parts).every(([p, n]) => s.part[p] >= n); }
export function pay(s, cost) { s.am -= cost.am; for (const [p, n] of Object.entries(cost.parts)) s.part[p] -= n; }
// Durée de vol (s) vers un monde (orbite en unités astronomiques) ou vers l'étoile.
export const flightTime = (au) => Math.round(40 + 35 * Math.abs(au - 1));
