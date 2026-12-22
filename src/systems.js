import { freshVac, vacYield, vacAuto, vacNowOf } from './vacuum.js';
import { P2X, PLANETS } from './data.js';
// Un module par méthode, commun à tous les systèmes : il compte les bâtiments de Berceau ET ceux de chaque système planétaire.
const PIDS = PLANETS.map((p) => p.id);
export const nAll = (s, id) => { let n = s.owned[id] || 0; for (const p of PIDS) n += s.owned[`${p}-${id}`] || 0; return n; };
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
// Deux paquets partent en sens contraires, symétriques autour d'un point de collision tiré au hasard (z).
// phi = distance angulaire de chaque paquet à ce point. Cliquer quand ils y entrent (|phi| ≤ ACC_ZW) : collision,
// le combo monte, le faisceau accélère, un nouveau point est tiré. Sinon ils font le tour et reviennent au même point.
// Chaque passage manqué ou clic à côté est un raté ; au 3e raté d'affilée le faisceau est perdu (combo à zéro).
export const ACC_W0 = 1.1, ACC_ZW = 0.2, ACC_MISS = 3, ACC_MAX = 40;
export const accW = (s) => ACC_W0 * (1 + 0.06 * s.acc.combo);
export const accMult = (s) => 1 + 0.1 * s.acc.combo;
export const accCap = (plus) => (plus ? 12 : 6); // vitesse que l'automate sait tenir
const wrapA = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
// ex : secondes écoulées depuis le dernier pas de l'économie (pour un dessin et un clic fluides entre deux pas).
export const accPhi = (s, ex = 0) => wrapA(s.acc.phi0 - accW(s) * ((s.playTime || 0) + ex - s.acc.pt0));
function accCount(s) { const el = accW(s) * ((s.playTime || 0) - s.acc.pt0) - s.acc.phi0, T = Math.PI * 2; return [el < 0 ? 0 : Math.floor(el / T) + 1, el - ACC_ZW < 0 ? 0 : Math.floor((el - ACC_ZW) / T) + 1]; }
function accAnchor(s, phi) { s.acc.phi0 = phi; s.acc.pt0 = s.playTime || 0; [s.acc.cx, s.acc.ex] = accCount(s); }
export function accLaunch(s) { const a = s.acc; a.combo = 0; a.miss = 0; a.z = Math.random() * Math.PI * 2; a.rec = s.recipe.accel; accAnchor(s, 1.8 + Math.random() * 1.1); }
function accSuccess(s) {
  const a = s.acc; a.lz = a.z; a.n = (a.n || 0) + 1; a.combo = Math.min(ACC_MAX, a.combo + 1); a.best = Math.max(a.best || 0, a.combo); a.miss = 0;
  a.z = (a.z + 1.2 + Math.random() * 3.9) % (Math.PI * 2); accAnchor(s, 1.8 + Math.random() * 1.1);
}
function accFail(s) { const a = s.acc; a.miss++; a.fails = (a.fails || 0) + 1; if (a.miss >= ACC_MISS) { const p = accPhi(s); a.combo = 0; a.miss = 0; a.lost = (a.lost || 0) + 1; accAnchor(s, p); return 'lost'; } return 'miss'; }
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
  explo: { name: 'Sonde d\'exploration', icon: '⌖', c: '#8fd8e8', build: 60, am: 5e4 * P2X, parts: { p: 150 },
    desc: 'Elle part révéler un monde du système : son type, sa ressource. On ne colonise qu\'un monde exploré.' },
  dyson: { name: 'Sonde de l\'essaim de Dyson', icon: '✺', c: '#ffe08c', build: 25, parts: { e: 80 }, tech: 't-dys',
    desc: 'Un collecteur qui va se mettre en orbite autour de l\'étoile : chaque sonde arrivée agrandit l\'essaim de Dyson.' },
  cargo: { name: 'Navette de fret', icon: '⇋', c: '#ffb070', build: 30, am: 3e6 * P2X, parts: { e: 40 }, tech: 'g-fonderie',
    desc: 'Elle fait la navette entre la raffinerie de la ceinture et la fonderie orbitale, avec le minerai dont la fonderie a besoin.' },
  mine: { name: 'Sonde de minage', icon: '⛏', c: '#d8c39a', build: 40, am: 2e6 * P2X, parts: { d: 60 }, tech: 'g-minage',
    desc: 'Elle part forer un gisement de la ceinture d\'astéroïdes et revient avec des conteneurs de minerai brut.' },
};
// Flotte minière : nombre maximal de sondes de minage (construites, en vol ou au hangar).
export const mineFleet = (s, hasEffect) => (hasEffect('minefleet') ? 6 : 3);
export const cargoFleet = (hasEffect) => (hasEffect && hasEffect('cargofleet') ? 6 : 3);
export const cargosOwned = (s) => (s.yard.hangar.cargo || 0) + s.yard.queue.filter((q) => q.k === 'cargo').length + s.yard.line.filter((q) => q && q.k === 'cargo').length + (s.fond ? s.fond.ships.length : 0);
export const minesOwned = (s) => (s.yard.hangar.mine || 0) + s.yard.queue.filter((q) => q.k === 'mine').length + s.yard.line.filter((q) => q && q.k === 'mine').length + (s.belt ? s.belt.probes.length : 0);
// Chantier : un par monde (Berceau d'abord, puis un par colonie), améliorable.
export const YARD_BASE = 2e5 * P2X, YARD_GROW = 6, YARD_MAX = 5;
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
    part: { e: 0, p: 0, d: 0, ion: 0 }, pcap: PART_CAP, vfocus: 'p', vac: freshVac(), traj: freshTraj(), recipe: { accel: 'cu', collune: 'pp' }, supply: { accel: 1, collune: 1 },
    lfreq: 0.5, coils: [0.5, 0.5, 0.5], coilV: [0, 0, 0], acc: { z: 0, phi0: 2.4, pt0: 0, combo: 0, miss: 0, best: 0, cx: 0, ex: 0, n: 0, lz: 0, rec: '' }, cargo: { reg: 6, he3: 0, ice: 0 }, crew: { theo: 2, eng: 0, obs: 0 }, camp: 0,
    yard: { lv: {}, queue: [], line: [null, null, null, null], hangar: { explo: 0, dyson: 0, mine: 0, cargo: 0 }, flights: [], autoBuild: null, autoLaunch: false },
    explored: [], survey: {}, worlds: {},
  };
}
export function sanitizeSystems(s) {
  const f = freshSystems();
  for (const k of Object.keys(f)) if (s[k] === undefined || s[k] === null || typeof s[k] !== typeof f[k]) s[k] = f[k];
  s.part = { ...f.part, ...s.part }; s.recipe = { ...f.recipe, ...s.recipe }; s.cargo = { ...f.cargo, ...s.cargo }; s.crew = { ...f.crew, ...s.crew };
  s.acc = { ...f.acc, ...s.acc }; s.vac = { ...f.vac, ...s.vac }; s.traj = { ...f.traj, ...s.traj }; delete s.accBoost; delete s.accLock; delete s.autoSync;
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
  if (id === 'accel') { const r = recipeOf(s, id); return (1 + (r.x - 1) * s.supply.accel) * accMult(s) * (1 + 0.1 * s.cargo.he3); }
  if (id === 'collune') { const r = recipeOf(s, id); return (1 + (r.x - 1) * s.supply.collune) * campMult(s); }
  if (id === 'laser') return laserMult(s);
  if (id === 'magneto') return coilMult(s);
  if (id === 'catapulte') return s.cargo.reg / 6 * trajMult(s);
  if (id === 'labo') return 1 + 0.08 * s.crew.theo;
  return 1;
}
export const labSpeed = (s) => 1 + 0.06 * s.crew.eng;

// ---------- Catapulte : calcul de la trajectoire des cargos (vue du dessus) ----------
// Rayon de Berceau = 1, Lune à 4,6. Le couloir de capture (1,4 à 1,95, arc de 34°) tourne avec la planète.
// La trajectoire est la conique de foyer Berceau qui part de la Lune et dont le périgée est la poignée (rp, om).
// Un calcul prend quelques secondes, puis reste bon un temps : ensuite la Lune et le couloir ont bougé.
export const TRAJ = { RM: 4.6, Z0: 1.4, Z1: 1.95, ZA: 0.6, MOON_T: 240, ZONE_T: 150, CARGO_T: 3 };
const TAU2 = Math.PI * 2, wrapT = (a) => { a = (a + Math.PI) % TAU2; if (a < 0) a += TAU2; return a - Math.PI; };
export const moonAng = (s) => ((s.playTime || 0) * TAU2 / TRAJ.MOON_T) % TAU2;
export const zoneAng = (s) => (2.6 + (s.playTime || 0) * TAU2 / TRAJ.ZONE_T) % TAU2;
export function trajOrbit(rp, om, mA, n = 90) {
  const D = wrapT(mA - om), e = (TRAJ.RM - rp) / (rp - TRAJ.RM * Math.cos(D));
  if (!(e >= 0 && e < 0.995)) return null;
  const p = rp * (1 + e), dir = D > 0 ? -1 : 1, span = Math.abs(D), pts = [];
  for (let i = 0; i <= n; i++) { const th = mA + dir * span * (i / n); pts.push([p / (1 + e * Math.cos(th - om)), th]); }
  return pts;
}
export function trajQuality(pts, zA) {
  if (!pts) return 0; let best = 0; const mid = (TRAJ.Z0 + TRAJ.Z1) / 2, hw = (TRAJ.Z1 - TRAJ.Z0) / 2;
  for (const [r, th] of pts) { const d = Math.max(Math.abs(r - mid) / hw, Math.abs(wrapT(th - zA)) / (TRAJ.ZA / 2)); if (d < 1) best = Math.max(best, 1 - d * d); }
  return best;
}
export const freshTraj = () => ({ rp: 2.6, om: 0, q: 0, valid: 0, vmax: 0, comp: 0, pq: 0, n: 0, arr: 0, lost: 0, cg: 0, c: null });
// Rendement de la catapulte : ×0,6 sans calcul valable, jusqu'à ×1,2 avec un calcul parfait.
export const trajMult = (s) => 0.6 + 0.6 * (s.traj.valid > 0 ? s.traj.q : 0);
export const trajTimes = (fast, long) => ({ comp: fast ? 2 : 6, valid: long ? 150 : 60 });
// Lancer le calcul de la trajectoire réglée (q imposé pour l'automate).
export function trajCompute(s, fast, q = null) {
  const t = s.traj; if (t.comp > 0) return false;
  const mA = moonAng(s), pts = trajOrbit(t.rp, t.om, mA); if (!pts && q == null) return false;
  t.pq = q ?? trajQuality(pts, zoneAng(s)); t.comp = trajTimes(fast).comp; t.pc = { rp: t.rp, om: t.om, mA };
  return true;
}
// Meilleure poignée possible maintenant (pour l'automate et le simulateur).
export function trajBest(s) {
  const mA = moonAng(s), zA = zoneAng(s); let b = -1, out = null;
  for (let r = 1.1; r < TRAJ.RM - 0.3; r += 0.08) for (let a = 0; a < TAU2; a += 0.08) { const q = trajQuality(trajOrbit(r, a, mA, 40), zA); if (q > b) { b = q; out = [r, a]; } }
  return { rp: out[0], om: out[1], q: b };
}
export function tickTraj(s, dt, { fast, long, auto, plus, q = 1 }) {
  const t = s.traj;
  if (!t.set) t.om = moonAng(s) + Math.PI; // poignée de départ : une trajectoire possible, à affiner
  if (t.comp > 0) { t.comp = Math.max(0, t.comp - dt); if (!t.comp) { t.q = t.pq; t.vmax = t.valid = trajTimes(fast, long).valid; t.n++; t.c = t.pc; } }
  else if (t.valid > 0) { t.valid = Math.max(0, t.valid - dt); }
  if (auto && !t.comp && t.valid < 1 && nAll(s, 'catapulte') > 0) { const b = trajBest(s); t.rp = b.rp; t.om = b.om; trajCompute(s, fast, Math.min(b.q, (plus ? 0.85 : 0.65 + Math.random() * 0.1) * q)); }
  // Un cargo toutes les 3 s : il arrive selon la précision du calcul (au jugé sans calcul).
  if (nAll(s, 'catapulte') > 0) { t.cg += dt; while (t.cg >= TRAJ.CARGO_T) { t.cg -= TRAJ.CARGO_T; if (Math.random() < (t.valid > 0 ? 0.25 + 0.75 * t.q : 0.3)) t.arr++; else t.lost++; } }
}

// ---------- Particules ----------
export function partRates(s, hasTech) {
  const n = nAll(s, 'vide'), tot = n * VIDE_RATE;
  const ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
  const out = {};
  for (const k of PART_IDS) out[k] = 0;
  if (!ids.length || !tot) { out.d += nAll(s, 'catapulte') * ICE_D * s.cargo.ice; return out; }
  // Répartition donnée par le réglage des trois ondes.
  const { sh, eff } = vacNowOf(s.vac, ids), y = tot * vacYield(eff);
  for (const k of ids) out[k] = y * sh[k];
  out.d += nAll(s, 'catapulte') * ICE_D * s.cargo.ice; // glace lunaire livrée par la catapulte
  return out;
}
export function partUse(s) {
  const use = { e: 0, p: 0, d: 0, ion: 0 };
  for (const b of ['accel', 'collune']) { const r = recipeOf(s, b); if (r.part) use[r.part] += r.use * nAll(s, b); }
  return use;
}

// ---------- Avancement (appelé par tick) ----------
// auto : { focus, recipe, trap, aim, regul, build, launch } (automatisations acquises)
export function tickSystems(s, dt, ctx) {
  const { hasTech, auto } = ctx, q = auto.q || {};
  const Q = (k) => (q[k] === undefined ? 1 : q[k]); // couverture de chaque automate (équipes / charge)
  // Particules : production, puis consommation par les recettes ; l'approvisionnement fixe le rendement.
  const prod = partRates(s, hasTech), use = partUse(s);
  if (auto.focus) {
    // Automate : quand la particule la plus demandée change (ou toutes les 2 min), il règle les ondes, plafonné.
    const ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
    const want = ids.slice().sort((a, b) => (use[b] - s.part[b] / 60) - (use[a] - s.part[a] / 60))[0];
    s.vac.autoAt = (s.vac.autoAt || 0) + dt;
    if (want && use[want] > 0 && (want !== s.vac.want || s.vac.autoAt > 120)) { s.vac.autoAt = 0; vacAuto(s.vac, ids, want, (auto.plusB ? 0.85 : 0.7) * Q('focus')); s.vfocus = want; }
  }
  for (const k of PART_IDS) s.part[k] += prod[k] * dt;
  let changed = false;
  for (const b of ['accel', 'collune']) {
    const r = recipeOf(s, b);
    let f = 1;
    if (r.part) {
      const need = r.use * nAll(s, b) * dt;
      if (need > 0) { f = Math.min(1, s.part[r.part] / need); s.part[r.part] = Math.max(0, s.part[r.part] - need * f); }
    }
    if (Math.abs(f - s.supply[b]) > 0.01) { s.supply[b] = f; changed = true; }
    // Sélecteur de faisceau : la meilleure recette dont on a les particules.
    if (auto.recipe && nAll(s, b) > 0 && (b === 'accel' || s.supply.collune < 0.5 || !recipeOf(s, b).part)) {
      const best = RECIPES[b].filter((x) => (!x.tech || hasTech(x.tech)) && (!x.part || prod[x.part] >= x.use * nAll(s, b) * 0.9 || s.part[x.part] > x.use * nAll(s, b) * 30))
        .sort((x, y) => y.x - x.x)[0];
      if (best && best.id !== s.recipe[b]) { s.recipe[b] = best.id; changed = true; }
    }
  }
  for (const k of PART_IDS) s.part[k] = Math.min(s.part[k], partCap(s)); // réservoirs pleins : le surplus est perdu
  // Lasers : la fréquence suit le pic si elle est asservie (avec du retard).
  if (auto.aim) s.lfreq += (laserPeak(s) + (auto.plusB ? 0.012 : 0.035) + 0.09 * (1 - Q('aim')) - s.lfreq) * Math.min(1, dt * 0.5); // un léger décalage : la main fait mieux
  // Pièges : les bobines dérivent ; la régulation les ramène doucement.
  for (let i = 0; i < 3; i++) {
    if (!s.coilV[i]) s.coilV[i] = (Math.random() < 0.5 ? -1 : 1) * (0.002 + Math.random() * 0.003);
    s.coils[i] = Math.max(0, Math.min(1, s.coils[i] + s.coilV[i] * dt));
    if (s.coils[i] <= 0 || s.coils[i] >= 1) s.coilV[i] = -s.coilV[i];
    if (auto.coil) s.coils[i] += (0.5 - s.coils[i]) * Math.min(1, dt * (auto.plusB ? 0.12 : 0.04) * Q('coil'));
  }
  // Accélérateurs : passages au point de collision. L'automate clique au centre tant que le faisceau ne dépasse pas
  // sa vitesse ; au-delà, il laisse filer et le combo redescend d'un cran à chaque passage, sans raté.
  s.acc.tw = Date.now();
  if (nAll(s, 'accel') > 0) {
    const a = s.acc, cap = Math.max(1, Math.round(accCap(auto.plusB) * Q('sync'))), c0 = a.combo;
    if (a.rec !== s.recipe.accel) accLaunch(s);
    const [cx, ex] = accCount(s);
    if (auto.sync && cx > a.cx && a.combo < cap) accSuccess(s);
    else if (ex > a.ex) {
      const n = ex - a.ex; a.cx = cx; a.ex = ex;
      if (auto.sync) { if (a.combo > cap) { const p = accPhi(s); a.combo = Math.max(cap, a.combo - n); accAnchor(s, p); } }
      else for (let i = 0; i < n && a.combo + a.miss > 0; i++) accFail(s);
    } else a.cx = cx;
    if (a.combo !== c0) changed = true;
  }
  tickTraj(s, dt, { fast: auto.catfast, long: auto.catlong, auto: auto.cat, plus: auto.plusB, q: Q('cat') });
  // Collisionneur : la campagne s'allonge tant qu'on garde la même recette.
  if (s.campRec !== s.recipe.collune) { s.campRec = s.recipe.collune; s.camp = 0; }
  if (nAll(s, 'collune') > 0) s.camp = (s.camp || 0) + dt;
  changed = changed || nAll(s, 'laser') > 0 || nAll(s, 'magneto') > 0 || nAll(s, 'collune') > 0;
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
// Clic « Collision » : réussi si les paquets sont dans la zone (ex = temps écoulé depuis le dernier pas).
export function hitPackets(s, ex = 0) {
  if (Math.abs(accPhi(s, ex)) <= ACC_ZW) { accSuccess(s); return 'hit'; }
  return accFail(s);
}
export function setCoil(s, i, v) { s.coils[i] = Math.max(0, Math.min(1, v)); s.coilV[i] = (Math.random() < 0.5 ? -1 : 1) * (0.002 + Math.random() * 0.003); }
export function setCargo(s, k, d, slots) {
  const n = s.cargo[k] + d, used = s.cargo.reg + s.cargo.he3 + s.cargo.ice + d;
  if (n < 0 || used > slots) return false; s.cargo[k] = n; return true;
}
export function setCrew(s, k, d) { const n = s.crew[k] + d; if (n < 0 || (d > 0 && crewUsed(s) >= crewMax(s))) return false; s.crew[k] = n; return true; }
export function probeAvail(s, k, hasTech) { const P = PROBES[k]; return !P.tech || hasTech(P.tech); }
// Exploration : chaque monde exploré (ou visé) rend la suivante EXPLO_X fois plus chère (un système à la fois, pas tous d'un coup).
export const EXPLO_X = +(globalThis.process?.env?.EXPLO_X || 40);
export function probeCost(s, k, dysonCost) {
  if (k === 'dyson') return { am: dysonCost, parts: PROBES.dyson.parts, pieces: { pan: 1, str: 1 } };
  if (k === 'cargo') return { am: PROBES.cargo.am, parts: PROBES.cargo.parts };
  if (k === 'mine') return { am: PROBES.mine.am, parts: PROBES.mine.parts };
  const n = s.explored.length + Object.keys(s.survey || {}).length
    + s.yard.queue.filter((q) => q.k === 'explo').length + s.yard.line.filter((q) => q && q.k === 'explo').length + s.yard.hangar.explo + s.yard.flights.filter((f) => f.k === 'explo').length;
  return { am: PROBES.explo.am * Math.pow(EXPLO_X, n), parts: { p: PROBES.explo.parts.p * (1 + n) } };
}
export function canPay(s, cost) { return s.am >= cost.am && Object.entries(cost.parts).every(([p, n]) => s.part[p] >= n) && Object.entries(cost.pieces || {}).every(([p, n]) => s.fond && s.fond.parts[p] >= n); }
export function pay(s, cost) { s.am -= cost.am; for (const [p, n] of Object.entries(cost.parts)) s.part[p] -= n; for (const [p, n] of Object.entries(cost.pieces || {})) s.fond.parts[p] -= n; }
// Durée de vol (s) vers un monde (orbite en unités astronomiques) ou vers l'étoile.
export const flightTime = (au) => Math.round(40 + 35 * Math.abs(au - 1));
