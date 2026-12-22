// État de la partie, économie et sauvegarde.
import { sanitizeAuto } from './automation.js';
import { freshDyson, sanitizeDyson, tickDyson, dysonMult, NCELL, bestCell as bestCellD, place as placeD, repair as repairD } from './dyson.js';
import { freshBelt, sanitizeBelt, tickBelt, launchMine, bestDeposit, yardMetal } from './belt.js';
import { newSurvey, reveal as surveyReveal, result as surveyResult, autoResult, traitOf } from './survey.js';
import { shotFactor } from './orbits.js';
import { mineFleet, minesOwned, freshSystems, sanitizeSystems, sysMult, labSpeed, tickSystems, tickModules, partRates, partUse, PROBES, probeCost, canPay, pay, flightTime, yardCost, YARD_MAX, YARD_QMAX } from './systems.js';
import { BUILDINGS, UPGRADES, PHASES, MAX_PHASE, ALL_TECHS, OLD_UPS, PLANETS, FEEDS, TYPE_FEEDS, P2X } from './data.js';

export const DEV = typeof location !== 'undefined' && location.hash.startsWith('#dev');
// Parties d'essai : #slot-<nom> joue sur une sauvegarde à part (chargée par tools/charger.html), jamais la vraie.
export const SLOT = typeof location !== 'undefined' && !DEV ? (location.hash.match(/^#slot-([\w-]+)/) || [])[1] || null : null;
const KEY = DEV ? 'antimatiere.dev3' : SLOT ? `antimatiere.slot.${SLOT}` : 'antimatiere.save.v3';
const OLD_KEYS = ['antimatiere.save.v2', 'antimatiere.save.v1'];
const OFFLINE_CAP = 12 * 3600; // secondes

export const B = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
export const U = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const T = Object.fromEntries(ALL_TECHS.map((t) => [t.id, t]));
export const PL = Object.fromEntries(PLANETS.map((p) => [p.id, p]));

function fresh() {
  return {
    v: 3, am: 0, total: 0, rp: 0, rpTotal: 0, clicks: 0, clickTotal: 0, anomalies: 0,
    owned: Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])),
    ups: [], techs: [], seen: [], colonies: [], mods: {}, phase: 0, view: 'planet', buffs: [],
    wormPeak: 0, wormOpen: false, res: null, resDone: [], rq: [], auto: {}, ach: [], events: 0, alphaDone: false, playTime: 0,
    captured: 0,
    ...freshSystems(), belt: freshBelt(), dyson: freshDyson(), crews: [], guide: { done: [], v: {}, off: false }, pins: [], ore: { metal: 0, rare: 0, glace: 0 }, slag: 0,
    last: Date.now(), started: Date.now(),
  };
}

export const state = fresh();
let cache = null;
export const invalidate = () => { cache = null; };

// Les méthodes des systèmes planétaires partagent les recherches et les réglages de leur méthode de Berceau.
const COPIES = {};
for (const b of BUILDINGS) if (b.base) (COPIES[b.base] ||= []).push(b.id);
function compute() {
  const bm = Object.fromEntries(BUILDINGS.map((b) => [b.id, 1]));
  const mulAll = (id, x) => { if (bm[id] === undefined) return; bm[id] *= x; for (const c of COPIES[id] || []) bm[c] *= x; };
  let global = 1, clickMult = 1, clickPct = 0;
  for (const id of state.ups) {
    const u = U[id];
    if (!u) continue;
    if (u.type === 'tier') bm[u.b] *= u.x;
    else if (u.type === 'global') global *= u.x;
    else if (u.type === 'click') clickMult *= u.x;
    else if (u.type === 'clickpct') clickPct += u.pct;
    else if (u.type === 'synergy') bm[u.b] *= 1 + u.pct * state.owned[u.per];
  }
  for (const id of state.techs) {
    const e = T[id] && T[id].effect;
    if (!e || typeof e !== 'object') continue;
    if (e.mult) mulAll(e.mult, e.x);
    if (e.global) global *= e.global;
    if (e.clickpct) clickPct += e.clickpct;
    if (e.click) clickMult *= e.click;
    if (e.syn) mulAll(e.syn, 1 + e.pct * state.owned[e.per]);
    if (e.ptype) for (const b of BUILDINGS) if (b.ptype === e.ptype) bm[b.id] *= e.x;
    if (e.colony) global *= 1 + e.colony * state.colonies.length;
    if (e.home) for (const b of BUILDINGS) if (b.phase === 0 && !b.res) bm[b.id] *= e.home;
  }
  // Héritage : les anciennes méthodes nourrissent les nouvelles.
  const feed = (target, pct, n) => {
    if (!n) return;
    if (target.startsWith('ptype:')) { const ty = target.slice(6); for (const b of BUILDINGS) if (b.ptype === ty) bm[b.id] *= 1 + pct * n; }
    else mulAll(target, 1 + pct * n);
  };
  for (const [src, [target, pct]] of Object.entries(FEEDS)) feed(target, pct, state.owned[src]);
  for (const [ty, [target, pct]] of Object.entries(TYPE_FEEDS)) {
    let n = 0; for (const b of BUILDINGS) if (b.ptype === ty) n += state.owned[b.id];
    feed(target, pct, n);
  }
  // Hauts faits : +1 % de production chacun.
  global *= 1 + 0.01 * (state.ach ? state.ach.length : 0);
  // Commandes des méthodes (recette, zone visée, surrégime, axe des laboratoires).
  for (const id of ['laser', 'magneto', 'accel', 'collune', 'catapulte', 'labo']) bm[id] *= sysMult(state, id);
  // Chaque système planétaire avec ses propres réglages (les chercheurs, eux, sont communs).
  for (const b of BUILDINGS) if (b.base && ['laser', 'magneto', 'accel', 'collune', 'catapulte', 'labo'].includes(b.base)) bm[b.id] *= sysMult(b.base === 'labo' ? state : modOf(b.planet), b.base);
  // Propriétés des mondes explorés : leur richesse et leur site remarquable.
  for (const b of BUILDINGS) {
    const w = b.planet && state.worlds[b.planet];
    if (!w) continue;
    bm[b.id] *= w.rich || 1;
    const tr = w.trait && traitOf(b.ptype, w.trait);
    if (tr) bm[b.id] *= tr.all || (tr.kind === b.base ? tr.x : 1);
  }
  // Minerais de la ceinture : terres rares au collisionneur, glace aux colonies.
  const on = state.oreOn || {};
  if (on.rare) mulAll('collune', 1.5);
  // Essaim de Dyson : réseau de panneaux voisins et cases d'éruption.
  bm.dyson *= dysonMult(state);
  if (on.glace) for (const b of BUILDINGS) if (b.planet) bm[b.id] *= 1.3;
  const each = {};
  let base = 0, rp = 0;
  for (const b of BUILDINGS) {
    if (b.res === 'rp') {
      each[b.id] = b.prod * bm[b.id];
      rp += each[b.id] * state.owned[b.id];
    } else {
      each[b.id] = b.prod * bm[b.id] * global;
      base += each[b.id] * state.owned[b.id];
    }
  }
  cache = { each, base, rp, clickMult, clickPct };
  return cache;
}
const C = () => cache || compute();

function buffMult(kind) {
  const now = Date.now();
  let m = 1;
  for (const bf of state.buffs) if (bf.kind === kind && bf.until > now) m *= bf.x;
  return m;
}

export const rateBase = () => C().base;
export const rate = () => C().base * buffMult('prod');
export const rpRate = () => C().rp;
export const prodEach = (id) => C().each[id];
export const clickValue = () => {
  const c = C();
  return (c.clickMult + rate() * c.clickPct) * buffMult('click');
};

export function doClick() {
  const g = clickValue();
  state.am += g; state.total += g; state.clicks++; state.clickTotal += g;
  return g;
}

// Croissance du prix à chaque exemplaire : plus forte aux grandes échelles.
export const growth = (b) => b.r || (b.phase >= 2 ? 1.2 : b.phase === 1 ? 1.18 : 1.15);
export function costOf(b, q = 1) {
  const r = growth(b);
  return b.cost * Math.pow(r, state.owned[b.id]) * (Math.pow(r, q) - 1) / (r - 1);
}

// Une méthode est disponible à l'achat : sa phase est atteinte, sa recherche faite, sa planète colonisée.
// (Passer une phase n'en ferme aucune : chaque échelle s'ajoute aux précédentes.)
export function available(b) {
  if (b.phase > state.phase) return false;
  if (b.planet) return state.explored.includes(b.planet) && (!b.tech || hasTech(b.tech)); // un système découvert se bâtit tout de suite
  if (b.tech) return hasTech(b.tech);
  return true;
}
// Combien on peut en acheter avec le stock (achat « Max »).
export function maxAfford(b, budget = state.am) {
  const r = growth(b), c0 = b.cost * Math.pow(r, state.owned[b.id]);
  if (budget < c0) return 0;
  return Math.max(1, Math.floor(Math.log(1 + (budget * (r - 1)) / c0) / Math.log(r)));
}
export function buy(id, q = 1) {
  if (!available(B[id]) || q < 1 || id === 'dyson') return false; // l'essaim se bâtit par sondes
  const c = costOf(B[id], q);
  if (state.am < c) return false;
  state.am -= c; state.owned[id] += q; invalidate();
  // Premier bâtiment d'un système planétaire : il devient une colonie (une équipe de plus).
  const pl = B[id].planet;
  if (pl && !state.colonies.includes(pl)) { state.colonies.push(pl); state.newColony = pl; }
  return true;
}

// Nombre d'améliorations achetées pour une méthode (0 à 5).
export const tierOf = (id) => state.ups.filter((u) => U[u] && U[u].type === 'tier' && U[u].b === id).length;

// Prochain palier d'une méthode : { u, ready } ou null si les 5 sont acquis.
export function nextTier(id) {
  const u = UPGRADES.find((x) => x.b === id && !state.ups.includes(x.id));
  return u ? { u, ready: u.req(state) } : null;
}

export function buyUpgrade(id) {
  const u = U[id];
  if (!u || state.ups.includes(id) || state.rp < u.cost) return false;
  state.rp -= u.cost; state.ups.push(id); invalidate();
  return true;
}

// ---------- Arbre technologique ----------
export const hasTech = (id) => state.techs.includes(id);
export const hasEffect = (e) => ALL_TECHS.some((t) => t.effect === e && hasTech(t.id));
// 'done' | 'open' (recherchable) | 'locked'
export function techStatus(t) {
  if (hasTech(t.id)) return 'done';
  if ((t.p3 ? 2 : t.sys ? 1 : t.phase || 0) > state.phase || !t.req.every(hasTech)) return 'locked';
  return 'open';
}
// Doctrine en place (une seule), ou null.
export const doctrine = () => state.techs.map((id) => T[id]).find((t) => t.effect && t.effect.doctrine) || null;
// Durée d'une recherche (secondes) : quelques secondes au début, plusieurs minutes ensuite (plafond 30 min).
export const researchTime = (t) => Math.round(Math.min(1800, 3 * Math.pow(t.cost, 0.4)));
// Vitesse de recherche (plus tard : laboratoires, accélérateurs…).
export function researchSpeed() {
  let s = 1;
  for (const id of state.techs) { const e = T[id] && T[id].effect; if (e && e.rspeed) s *= e.rspeed; }
  // Les laboratoires et les observatoires accélèrent aussi la recherche (rendements décroissants).
  s *= 1 + 0.05 * Math.log2(1 + state.owned.labo + 3 * state.owned.observ);
  s *= labSpeed(state);
  return s;
}
// File de recherches (après « Protocoles d'expérience ») : jusqu'à trois en attente.
export const queueMax = () => (hasEffect('queue') ? 3 : 0);
export function enqueue(id) {
  if (!state.res) return research(id);
  if (state.rq.includes(id) || state.res.id === id || state.rq.length >= queueMax() || hasTech(id)) return false;
  state.rq.push(id);
  return true;
}
export function dequeue(id) { state.rq = state.rq.filter((x) => x !== id); }
function pumpQueue() {
  if (state.res || !state.rq.length) return;
  // La première recherche de la file qui peut partir part ; celles devenues impossibles sont retirées.
  state.rq = state.rq.filter((id) => !hasTech(id) && T[id]);
  for (const id of state.rq) {
    const t = T[id];
    if (techStatus(t) === 'open' && state.rp >= t.cost) { dequeue(id); research(id); return; }
  }
}
// Une seule recherche à la fois : les points sont dépensés au lancement, la technologie arrive à la fin.
export function research(id) {
  const t = T[id];
  if (!t || state.res || techStatus(t) !== 'open' || state.rp < t.cost || (t.need && rate() < t.need)) return false;
  state.rp -= t.cost;
  const dur = researchTime(t);
  state.res = { id, dur, left: dur };
  return true;
}
// Annuler : les points sont rendus.
export function cancelResearch() {
  if (!state.res) return false;
  state.rp += T[state.res.id].cost;
  state.res = null;
  return true;
}
function finishResearch() {
  const id = state.res.id, t = T[id];
  state.res = null;
  if (hasTech(id)) return;
  if (t.effect && t.effect.doctrine) state.techs = state.techs.filter((x) => !(T[x].effect && T[x].effect.doctrine));
  state.techs.push(id); invalidate();
  (state.resDone = state.resDone || []).push(id); // l'interface l'annonce puis vide la liste
}
// Avancement de la recherche en cours (0..1), ou null.
export const researchProgress = () => state.res ? 1 - state.res.left / state.res.dur : null;
function advanceResearch(dt) {
  pumpQueue();
  if (!state.res) return;
  state.res.left -= dt * researchSpeed();
  if (state.res.left <= 0) { const over = -state.res.left / researchSpeed(); finishResearch(); pumpQueue(); if (over > 0 && state.res) advanceResearch(over); }
}

// ---------- Colonies (phase II) ----------
export const colonized = (pid) => state.colonies.includes(pid);
export const canColonizeType = (type) => hasTech(`x-${type}`);
export function colonize(pid) {
  const p = PL[pid];
  if (!p || colonized(pid) || state.phase < 1 || !canColonizeType(p.type) || !state.explored.includes(pid) || state.am < p.col) return false;
  state.am -= p.col; state.colonies.push(pid); invalidate();
  return true;
}
// Production d'une planète (AM/s), pour les cartes et les repères.
export function planetRate(pid) {
  let r = 0;
  for (const b of BUILDINGS) if (b.planet === pid) r += C().each[b.id] * state.owned[b.id];
  return r * buffMult('prod');
}
export function homeRate() {
  let r = 0;
  for (const b of BUILDINGS) if (b.phase === 0 && !b.res) r += C().each[b.id] * state.owned[b.id];
  return r * buffMult('prod');
}

export function addBuff(kind, x, secs, name) {
  state.buffs.push({ kind, x, name, until: Date.now() + secs * 1000, secs });
}

// Plus d'entretien : avancer ne coûte que la masse critique du passage.
export const upkeep = () => 0;
// Plus d'injection : passer une phase consomme une masse critique prise sur le stock d'antimatière.
export const injRate = () => 0;
export const netRate = () => Math.max(0, rate() - upkeep());
// Masse critique : l'antimatière qu'il faut avoir en stock (90 s de l'objectif de production de la phase).
export const critMass = (ph = state.phase) => PHASES[ph].goal * 90;
// Ce qu'il faut avoir recherché pour viser la phase suivante (null si rien).
// Le trou de ver (phase III) n'existe qu'une fois son germe recherché, depuis le système.
// Phase I → II : « Navigation interplanétaire » ; phase II → III : le germe de trou de ver.
export const PHASE_GATES = ['l-nav', 'w-germe'];
export const phaseGate = () => { const g = PHASE_GATES[state.phase]; return g && !hasTech(g) ? g : null; };

// ---------- Automatisation ----------
// auto0 : Berceau et Lune ; auto1 : tout le reste. Un achat automatique ne dépense jamais plus de 10 % du stock.
export const AUTO_SHARE = 0.1, AUTO_TIER_SHARE = 0.25;
export const canAuto = (b) => (b.phase === 0 ? hasEffect('auto0') : hasEffect('auto1'));
let autoAcc = 0;
function runAuto(dt) {
  autoAcc += dt;
  if (autoAcc < 0.5) return;
  autoAcc = 0;
  for (const b of BUILDINGS) {
    if (!state.auto[b.id] || !canAuto(b) || !available(b) || b.id === 'dyson') continue;
    let guard = 20;
    while (guard-- > 0 && costOf(b, 1) <= state.am * AUTO_SHARE) { state.am -= costOf(b, 1); state.owned[b.id]++; invalidate(); }
    if (hasEffect('autotier')) {
      const nt = nextTier(b.id);
      if (nt && nt.ready && nt.u.cost <= state.rp * AUTO_TIER_SHARE) buyUpgrade(nt.u.id);
    }
  }
}

// Production des pièges magnétiques : elle va dans les pièges, pas directement au stock.
// Une automatisation tourne si sa recherche est faite ET qu'une équipe y est affectée.
export const autoOn = (eff) => hasEffect(eff) && state.crews.includes(eff);
// ---------- Modules de chaque système planétaire ----------
// Chaque système a ses propres modules (pic laser, bobines, anneau, vide, trajectoire, campagne). Leur état est rangé
// dans state.mods[id] ; à l'usage, il « hérite » de state (temps de jeu, réservoirs de particules, chercheurs…)
// et voit comme siens les bâtiments du système (owned.laser = ferrum-laser…).
const MOD_KEYS = ['vac', 'traj', 'recipe', 'supply', 'lfreq', 'coils', 'coilV', 'acc', 'cargo', 'camp', 'campRec', 'vfocus'];
export const MODULE_IDS = ['laser', 'magneto', 'accel', 'vide', 'catapulte', 'collune'];
export function modOf(id) {
  if (!id || id === 'planet' || !PL[id]) return state;
  state.mods ||= {};
  let m = state.mods[id];
  if (!m || typeof m !== 'object') {
    const f = freshSystems(), i = PLANETS.findIndex((p) => p.id === id);
    m = state.mods[id] = {};
    for (const k of MOD_KEYS) if (f[k] !== undefined) m[k] = f[k];
    m.lph = 1.7 + i * 2.3; // son pic laser dérive à sa façon
    m.coils = [0.32 + 0.07 * i, 0.7 - 0.05 * i, 0.4 + 0.04 * i];
  }
  if (Object.getPrototypeOf(m) !== state) {
    Object.setPrototypeOf(m, state);
    const view = new Proxy({}, { get: (t, k) => (typeof k === 'string' ? state.owned[`${id}-${k}`] || 0 : undefined) });
    Object.defineProperty(m, 'owned', { get: () => view, enumerable: false, configurable: true });
    Object.defineProperty(m, 'sys', { value: id, enumerable: false, configurable: true });
  }
  return m;
}
// Systèmes où au moins un module tourne (Berceau compris).
export const modSystems = () => ['planet', ...PLANETS.filter((p) => MODULE_IDS.some((b) => state.owned[`${p.id}-${b}`] > 0)).map((p) => p.id)];
// Particules : chaque système qui extrait le vide remplit les mêmes réservoirs.
export function allPartRates() {
  const out = partRates(state, hasTech);
  for (const id of modSystems()) if (id !== 'planet') { const r = partRates(modOf(id), hasTech); for (const k in out) out[k] += r[k]; }
  return out;
}
export function allPartUse() {
  const out = partUse(state);
  for (const id of modSystems()) if (id !== 'planet') { const r = partUse(modOf(id)); for (const k in out) out[k] += r[k]; }
  return out;
}
// Équipes : une par module automatisé et par système (« autoaim » pour Berceau, « autoaim@ferrum » ailleurs).
export const crewKey = (eff, sys) => (!sys || sys === 'planet' ? eff : `${eff}@${sys}`);
export const autoOnAt = (eff, sys) => hasEffect(eff) && state.crews.includes(crewKey(eff, sys));
// Plus il y a de modules automatisés dans l'empire, plus la coordination est dure : au-delà de ce que le niveau
// d'automatisation sait tenir, tous les automates de modules décrochent (qualité < 1) tant qu'on ne l'améliore pas.
export const AUTO_CAP = [0, 4, 8, 18];
export const MOD_EFFS = ['autoaim', 'autocoil', 'autosync', 'autocat', 'autofocus', 'autorecipe'];
export const autoLevel = () => (hasEffect('autoplus_m') ? 3 : hasEffect('autoplus_b') ? 2 : 1);
export const modAutoCount = () => state.crews.filter((k) => MOD_EFFS.includes(k.split('@')[0])).length;
export const autoQ = () => Math.min(1, AUTO_CAP[autoLevel()] / Math.max(1, modAutoCount()));
const modAuto = (sys) => ({ catfast: hasEffect('catfast'), catlong: hasEffect('catlong'), cat: autoOnAt('autocat', sys), focus: autoOnAt('autofocus', sys), recipe: autoOnAt('autorecipe', sys),
  coil: autoOnAt('autocoil', sys), aim: autoOnAt('autoaim', sys), sync: autoOnAt('autosync', sys), plusB: hasEffect('autoplus_b') || hasEffect('autoplus_m'),
  q: { aim: autoQ(), coil: autoQ(), sync: autoQ(), cat: autoQ(), focus: autoQ() } });
export const AUTO = () => ({ ...modAuto('planet'), build: autoOn('autobuild'), launch: autoOn('autolaunch'),
  dplace: simAll || autoOn('autodyson'), drepair: simAll || autoOn('autorepair'),
  drill: simAll || autoOn('autodrill'), crane: simAll || autoOn('autocrane'), sep: simAll || autoOn('autosep'), prospect: false,
  plusY: hasEffect('autoplus_y'), plusC: hasEffect('autoplus_c'), plusD: hasEffect('autoplus_d') });
// Le simulateur d'équilibrage joue la ceinture comme un joueur moyen.
let simAll = false;
export const setSimAll = (v) => { simAll = v; };
// Sonde dont le bouton « Forer » est maintenu (posé par l'interface).
export const drillHold = { id: null };
export const events = []; // sondes arrivées, etc. (lues par l'interface)
export function tick(dt) {
  state.playTime = (state.playTime || 0) + dt;
  runAuto(dt);
  const auto = AUTO();
  const r0 = tickSystems(state, dt, { hasTech, auto, onBuilt: (k) => events.push({ type: 'built', k }) });
  if (r0.changed) invalidate();
  for (const id of modSystems()) if (id !== 'planet' && tickModules(modOf(id), dt, { hasTech, auto: modAuto(id) }).changed) invalidate();
  for (const f of r0.arrived) arrive(f);
  runYardAuto(auto);
  state.total += rate() * dt;
  state.am += netRate() * dt;
  const r = rpRate() * dt;
  state.rp += r; state.rpTotal += r;
  advanceResearch(dt);
  if (beltOpen() && tickBelt(state, dt, { hold: drillHold.id, auto })) invalidate();
  const dy = tickDyson(state, dt, { place: auto.dplace, repair: auto.drepair, plus: auto.plusD });

  if (dy.changed) invalidate();
  if (dy.hit != null) events.push({ type: 'flare', cell: dy.hit });
  if (state.buffs.length) state.buffs = state.buffs.filter((b) => b.until > Date.now());
  // Le germe ne grossit qu'à chaque nouveau record de production.
  if (state.phase >= 2 && hasTech('w-germe')) state.wormPeak = Math.max(state.wormPeak || 0, rateBase());
}
// ---------- Chantier stellaire et sondes ----------
export const beltOpen = () => hasTech('g-minage');
export const yardOpen = () => state.phase >= 1; // le chantier n'ouvre qu'une fois l'expédition partie
export const yardLv = (loc) => state.yard.lv[loc] || 0;
// Lieux où un chantier peut être bâti : Berceau, puis chaque colonie.
export const yardSites = () => (yardOpen() ? ['planet', ...state.colonies] : []);
export function upgradeYard(loc) {
  const lv = yardLv(loc);
  if (!yardSites().includes(loc) || lv >= YARD_MAX) return false;
  const c = yardCost(lv) * (loc === 'planet' ? 1 : (PL[loc] ? PL[loc].m : 1)), m = yardMetal(lv);
  if (state.am < c || state.ore.metal < m) return false;
  state.am -= c; state.ore.metal -= m; state.yard.lv[loc] = lv + 1;
  return true;
}
export const yardUpCost = (loc) => yardCost(yardLv(loc)) * (loc === 'planet' ? 1 : (PL[loc] ? PL[loc].m : 1));
// Une sonde de Dyson coûte ce que coûterait le prochain satellite, en comptant celles déjà en route.
const dysonPending = () => state.dyson.pend + state.yard.hangar.dyson + state.yard.queue.filter((q) => q.k === 'dyson').length + state.yard.line.filter((q) => q && q.k === 'dyson').length + state.yard.flights.filter((f) => f.k === 'dyson').length;
export const probeCostOf = (k) => probeCost(state, k, costOf(B.dyson, 1 + dysonPending()) - costOf(B.dyson, dysonPending()));
export const probeOpen = (k) => yardOpen() && (!PROBES[k].tech || hasTech(PROBES[k].tech));
export function buildProbe(k) {
  if (!probeOpen(k) || state.yard.queue.length >= YARD_QMAX || !Object.values(state.yard.lv).some((x) => x > 0)) return false;
  if (k === 'mine' && minesOwned(state) >= mineFleet(state, hasEffect)) return false;
  if (k === 'dyson' && state.owned.dyson + dysonPending() >= NCELL) return false;
  const c = probeCostOf(k);
  if (!canPay(state, c)) return false;
  pay(state, c);
  state.yard.queue.push({ k });
  return true;
}
// Cibles d'exploration : les mondes du système pas encore explorés (ni déjà visés).
export const exploreTargets = () => PLANETS.filter((p) => !state.explored.includes(p.id) && !state.survey[p.id] && !state.yard.flights.some((f) => f.to === p.id));
// q : qualité du tir ({ score 0 à 1, assist }) ; sans calcul de tir, un tir moyen.
export function launchProbe(k, to, q = { score: 0.6, assist: null }) {
  if (!(state.yard.hangar[k] > 0)) return false;
  if (k === 'explo') { if (!exploreTargets().some((p) => p.id === to)) return false; }
  else to = 'sun';
  state.yard.hangar[k]--;
  const t = k === 'dyson' ? 30 : Math.round(flightTime(PL[to].au) * shotFactor(q.score, q.assist));
  state.yard.flights.push({ k, to, left: t, dur: t });
  return true;
}
function arrive(f) {
  if (f.k === 'explo') {
    if (state.explored.includes(f.to) || state.survey[f.to]) return;
    if (autoOn('autosurvey')) finishSurvey(f.to, autoResult(PL[f.to].type, hasEffect('autoplus_s')));
    else state.survey[f.to] = newSurvey(f.to, PL[f.to].type, hasEffect('surveyplus'));
  }
  else if (f.k === 'dyson') { state.dyson.pend++; events.push({ type: 'dysonwait' }); }
  events.push({ type: 'arrived', k: f.k, to: f.to });
}
let yardAcc = 0;
function runYardAuto(auto) {
  yardAcc += 1; if (yardAcc < 10) return; yardAcc = 0;
  const y = state.yard;
  if (auto.build && y.autoBuild && y.queue.length < 2) {
    const c = probeCostOf(y.autoBuild);
    if (c.am <= state.am * (auto.plusY ? 0.2 : AUTO_SHARE) && canPay(state, { am: 0, parts: c.parts })) buildProbe(y.autoBuild);
  }
  if (auto.launch || auto.prospect) while (y.hangar.mine > 0 && beltOpen()) launchMine(state, bestDeposit(state).id);
  if (auto.launch) {
    while (y.hangar.dyson > 0) launchProbe('dyson', 'sun');
    while (y.hangar.explo > 0 && exploreTargets().length) launchProbe('explo', exploreTargets().sort((a, b) => Math.abs(a.au - 1) - Math.abs(b.au - 1))[0].id, { score: auto.plusY ? 0.9 : 0.6, assist: null });
  }
}

// ---------- Exploration (le petit jeu des sondes) ----------
export function surveyClick(pid, i) {
  const sv = state.survey[pid];
  if (!sv) return null;
  const r = surveyReveal(sv, i);
  if (sv.done) finishSurvey(pid, surveyResult(sv));
  return r;
}
export function finishSurvey(pid, res) {
  state.worlds[pid] = { rich: res.rich, trait: res.trait, q: res.q, auto: !!res.auto };
  if (!state.explored.includes(pid)) state.explored.push(pid);
  delete state.survey[pid];
  invalidate();
  events.push({ type: 'surveyed', to: pid });
}
export function endSurvey(pid) { const sv = state.survey[pid]; if (sv) { sv.done = true; finishSurvey(pid, surveyResult(sv)); } }

// Taille du germe (0 à 1) : il grossit avec le stock d'antimatière, jusqu'à sa masse critique.
export const wormGrow = () => !hasTech('w-germe') || state.phase < 2 ? 0 : state.wormOpen ? 1 : Math.min(1, state.am / critMass(2));

export function phaseInfo() {
  const p = PHASES[state.phase];
  const mass = critMass(), gate = phaseGate();
  const progress = gate ? 0 : Math.min(1, state.am / mass);
  return { ...p, rate: rate(), up: upkeep(), mass, gate, progress, ready: !gate && state.am >= mass, lastPlayable: state.phase >= MAX_PHASE };
}

export function expand() {
  // Alpha : le trou de ver ouvert est la fin du voyage (la galaxie viendra plus tard).
  if (state.wormOpen || state.phase > MAX_PHASE) return false;
  const info = phaseInfo();
  if (!info.ready) return false;
  state.am -= info.mass; // la masse critique est prise sur le stock
  if (state.phase >= MAX_PHASE) {
    // Fin de la phase III : le germe implose et s'ouvre en vrai trou de ver.
    state.wormOpen = true;
    return true;
  }
  state.phase++;
  if (state.phase === 1 && !state.phaseAt1) state.phaseAt1 = state.playTime || 0;
  return true;
}

// v0.44 : les méthodes propres à chaque type de monde sont remplacées par celles de Berceau ; on rembourse ce qui était bâti.
const OLD_KINDS = ['four', 'thermo', 'plasma', 'foreuse', 'equat', 'noyau', 'moisson', 'ceinture', 'siphon', 'cryo', 'deut', 'super'];
export let refundedKinds = 0;
function refundKinds() {
  for (const [id, n] of Object.entries(state.owned)) {
    if (B[id] || !n) { if (!B[id]) delete state.owned[id]; continue; }
    const [pid, k] = id.split('-'), p = PL[pid], ki = OLD_KINDS.indexOf(k) % 3;
    if (p && ki >= 0) { const c0 = [4e5, 5e6, 6e7][ki] * p.m * P2X; refundedKinds += c0 * (Math.pow(1.18, n) - 1) / 0.18; }
    delete state.owned[id];
  }
  state.am += refundedKinds;
}

export function save() {
  state.last = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage plein ou refusé */ }
}

// Charge la partie et crédite le temps passé hors du jeu (plafonné).
export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
  if (!raw && !DEV && !SLOT) {
    // Reprise d'une partie d'une version précédente.
    for (const k of OLD_KEYS) {
      try { raw = JSON.parse(localStorage.getItem(k)); } catch { raw = null; }
      if (raw) break;
    }
    if (raw && raw.v === 1) raw = migrateV1(raw);
    if (raw && raw.v === 2) raw = migrateV2(raw);
  }
  if (!raw || raw.v !== 3) return null;
  const f = fresh();
  Object.assign(state, f, raw, { owned: { ...f.owned, ...raw.owned } });
  // Anciennes améliorations remplacées par des technologies.
  for (const [old, t] of Object.entries(OLD_UPS)) if (state.ups.includes(old) && !state.techs.includes(t)) state.techs.push(t);
  // v0.8 : les moissonneurs gazeux deviennent ceux de la colonie de Colosse.
  if (raw.owned && raw.owned.gazier) {
    state.owned['colosse-moisson'] += raw.owned.gazier;
    if (!state.colonies.includes('colosse')) state.colonies.push('colosse');
    if (!state.techs.includes('x-gazeuse')) state.techs.push('x-gazeuse');
    state.ups = state.ups.map((u) => u.replace(/^gazier-/, 'colosse-moisson-'));
  }
  delete state.owned.gazier;
  refundKinds();
  if (state.techs.includes('t-dys') && !state.techs.includes('e-helio')) state.techs.push('e-helio');
  // Alpha : la galaxie est retirée ; une partie qui l'avait atteinte revient au trou de ver ouvert.
  if (state.phase > MAX_PHASE) { state.phase = MAX_PHASE; state.wormOpen = true; state.alphaDone = true; }
  if (state.view === 'galaxie') state.view = 'porte';
  if (!Array.isArray(state.rq)) state.rq = [];
  if (!state.auto || typeof state.auto !== 'object') state.auto = {};
  if (!Array.isArray(state.ach)) state.ach = [];
  sanitizeSystems(state);
  sanitizeBelt(state);
  sanitizeDyson(state);
  sanitizeAuto(state, hasEffect);
  // Guide : une ancienne partie déjà lancée ne revoit pas les tout premiers pas.
  if (!state.guide || typeof state.guide !== 'object') state.guide = { done: state.techs.length >= 3 || state.total > 1e4 ? ['click', 'am', 'buy', 'qty', 'tier', 'moon', 'labo', 'rp', 'tree', 'rows', 'pick', 'go', 'obj'] : [], v: {}, off: false };
  if (!Array.isArray(state.guide.done)) state.guide.done = [];
  if (!Array.isArray(state.pins)) state.pins = [];
  if (!state.guide.v || typeof state.guide.v !== 'object') state.guide.v = {};
  refundForge();
  state.ups = state.ups.filter((id) => U[id]);
  state.techs = state.techs.filter((id) => T[id]);
  const addReq = (id) => T[id].req.forEach((r) => { if (!state.techs.includes(r)) { state.techs.push(r); addReq(r); } });
  [...state.techs].forEach(addReq);
  // Partie d'avant l'arbre technologique : les méthodes déjà en service sont considérées comme recherchées.
  for (const b of BUILDINGS) {
    if (b.tech && state.owned[b.id] > 0 && !state.techs.includes(b.tech)) {
      const add = (id) => { if (!state.techs.includes(id)) { state.techs.push(id); T[id].req.forEach(add); } };
      add(b.tech);
    }
  }
  invalidate();
  const secs = Math.min(OFFLINE_CAP, Math.max(0, (Date.now() - state.last) / 1000));
  // Hors ligne : les pièges se remplissent jusqu'à leur capacité (sauf transfert continu).
  const gain = rateBase() * secs;
  state.am += gain; state.total += gain;
  state.rp += rpRate() * secs; state.rpTotal += rpRate() * secs;
  if (state.res && !T[state.res.id]) state.res = null;
  advanceResearch(secs); // la recherche continue hors ligne
  return { secs, gain };
}

// v0.30 : la forge est retirée ; matières et artefacts sont remboursés en minerais raffinés.
const MAT_ORE = { poussiere: 'metal', glace: 'glace', plasma: 'rare', gamma: 'rare', vide: 'rare', echo: 'rare' };
const ART_IN = { sable: ['poussiere', 'poussiere'], noyau: ['glace', 'poussiere'], lentille: ['glace', 'glace'], braise: ['plasma', 'poussiere'], vapeur: ['glace', 'plasma'],
  fournaise: ['plasma', 'plasma'], prisme: ['gamma', 'poussiere'], arc: ['gamma', 'plasma'], horloge: ['gamma', 'glace'], miroir: ['gamma', 'gamma'], ecume: ['vide', 'vide'],
  bulle: ['vide', 'plasma'], graine: ['echo', 'vide'], astrolabe: ['glace', 'plasma', 'gamma'], clef: ['echo', 'vide', 'plasma'] };
export let refunded = null;
function refundForge() {
  const back = { metal: 0, rare: 0, glace: 0 };
  for (const [m, n] of Object.entries(state.mats || {})) if (MAT_ORE[m]) back[MAT_ORE[m]] += n * 5;
  for (const [a, lv] of Object.entries(state.arts || {})) for (const m of ART_IN[a] || []) back[MAT_ORE[m]] += (Math.pow(2, lv) - 1) * 5;
  if (state.forge && state.forge.mats) for (const m of state.forge.mats) back[MAT_ORE[m]] += 5;
  for (const k of ['mats', 'arts', 'sock', 'tried', 'forge', 'forged']) delete state[k];
  if (back.metal + back.rare + back.glace > 0) { for (const k in back) state.ore[k] += back[k]; refunded = back; }
}

function migrateV1(old) {
  if (!old || old.v !== 1) return null;
  const ren = { collecteur: 'laser', piege: 'magneto' };
  const owned = {};
  for (const [k, n] of Object.entries(old.owned || {})) owned[ren[k] || k] = n;
  const ups = (old.ups || []).map((id) => id.replace(/^collecteur-/, 'laser-').replace(/^piege-/, 'magneto-'));
  return { ...old, v: 2, owned, ups };
}

// v0.3 : moins de méthodes. Le synchrotron devient l'extraction du vide ;
// les usines et stations lunaires disparaissent et leur coût est remboursé.
function migrateV2(old) {
  const owned = { ...old.owned };
  let refund = 0;
  const gone = { forge: 130000, lunaire: 1.4e6 };
  for (const [id, base] of Object.entries(gone)) {
    const n = owned[id] || 0;
    refund += base * (Math.pow(1.15, n) - 1) / 0.15;
    delete owned[id];
  }
  owned.vide = owned.synchro || 0;
  delete owned.synchro;
  const ups = (old.ups || []).map((id) => id.replace(/^synchro-/, 'vide-'))
    .filter((id) => !/^(forge|lunaire|syn)-/.test(id));
  return { ...old, v: 3, owned, ups, am: (old.am || 0) + refund, seen: [] };
}

export function reset() {
  Object.assign(state, fresh());
  invalidate();
  save();
}
