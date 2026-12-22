// État de la partie, économie et sauvegarde.
import { sanitizeAuto } from './automation.js';
import { freshSpace, sanitizeSpace, tickSpace, spLv, upgradeSp, SP_LV, fleetMax, fleetCount, probeCost as spProbeCost, extRate, INJ_GOAL, NCELL, builtCount } from './space.js';
import { newSurvey, reveal as surveyReveal, result as surveyResult, autoResult, traitOf } from './survey.js';
import { shotFactor } from './orbits.js';
import { freshSystems, sanitizeSystems, sysMult, labSpeed, tickSystems, PROBES, probeCost, canPay, pay, flightTime, YARD_QMAX, partCap } from './systems.js';
import { BUILDINGS, UPGRADES, PHASES, MAX_PHASE, ALL_TECHS, OLD_UPS, PLANETS, FEEDS, TYPE_FEEDS, P2X } from './data.js';

export const DEV = typeof location !== 'undefined' && location.hash.startsWith('#dev');
// Parties d'essai : #slot-<nom> joue sur une sauvegarde à part (chargée par tools/charger.html), jamais la vraie.
export const SLOT = typeof location !== 'undefined' && !DEV ? (location.hash.match(/^#slot-([\w-]+)/) || [])[1] || null : null;
// God Mode : copie de la partie (#slot-god) où tout est gratuit et immédiat, pour tester sans toucher la vraie.
export const GOD = SLOT === 'god';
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
    ups: [], techs: [], seen: [], colonies: [], phase: 0, view: 'planet', buffs: [],
    wormPeak: 0, wormOpen: false, res: null, resDone: [], rq: [], auto: {}, ach: [], events: 0, alphaDone: false, playTime: 0,
    captured: 0,
    ...freshSystems(), sp: freshSpace(), crews: [], guide: { done: [], v: {}, off: false }, pins: [], ore: { metal: 0, sil: 0, rare: 0, glace: 0 }, slag: 0,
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
  for (const id of ['laser', 'magneto', 'accel', 'collune', 'catapulte', 'labo']) mulAll(id, sysMult(state, id));
  // Propriétés des mondes explorés : leur richesse et leur site remarquable.
  for (const b of BUILDINGS) {
    const w = b.planet && state.worlds[b.planet];
    if (!w) continue;
    bm[b.id] *= w.rich || 1;
    const tr = w.trait && traitOf(b.ptype, w.trait);
    if (tr) bm[b.id] *= tr.all || (tr.kind === b.base ? tr.x : 1);
  }
  // La sphère de Dyson ne produit plus d'antimatière : elle donne l'énergie solaire (space.js).
  bm.dyson = 0;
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

// Antimatière des extracteurs stellaires : elle suit l'énergie de l'étoile à chaque instant (hors du cache).
export const spAm = () => (state.sp && state.sp.mega.ext ? extRate(state, hasEffect, state.sp.E) * (1 + 0.01 * (state.ach ? state.ach.length : 0)) : 0);
export const rateBase = () => C().base + spAm();
export const rate = () => rateBase() * buffMult('prod');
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
  if (b.phase > state.phase || b.id === 'dyson') return false; // la sphère se bâtit par le plan et les sondes (page Étoile)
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
  if (GOD) return 'open'; // God Mode : tout se recherche, sans prérequis
  if (t.grant) return 'locked'; // obtenue autrement que par la recherche (le germe : la sphère achevée)
  if ((t.p3 ? 2 : t.sys ? 1 : t.phase || 0) > state.phase || !t.req.every(hasTech)) return 'locked';
  if (t.spLv && (state.sp ? state.sp.lv : 0) < t.spLv) return 'locked'; // il faut d'abord ce niveau du chantier spatial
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
// God Mode : stocks toujours pleins (antimatière, points de recherche, particules, minerai), recherche et chantier immédiats.
const GOD_AM = 1e18;
function godFill() {
  state.god = true;
  if (state.am < GOD_AM) { state.total += GOD_AM - state.am; state.am = GOD_AM; }
  if (state.rp < 1e15) state.rp = 1e15;
  if (state.part) for (const k of Object.keys(state.part)) state.part[k] = Math.max(state.part[k], partCap(state));
  for (const k of Object.keys(state.ore || {})) state.ore[k] = Math.max(state.ore[k], 1e5);
  if (state.res) state.res.left = 0;
  for (const it of state.yard ? state.yard.line : []) if (it) it.left = 0;
}
/** Copie la partie en cours dans la sauvegarde du God Mode, puis l'ouvre ; ou revient à la vraie partie. */
export function godSwitch(on) {
  if (on) { save(); try { const c = JSON.parse(JSON.stringify(state)); c.god = true; localStorage.setItem('antimatiere.slot.god', JSON.stringify(c)); } catch { return; } location.hash = '#slot-god'; }
  else location.hash = '';
  location.reload();
}
export function research(id) {
  const t = T[id];
  if (GOD && t && !hasTech(id)) { state.res = { id, dur: 1, left: 0 }; finishResearch(); return true; } // God Mode : acquise d'un clic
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
// Phase I → II : « Automatisation du système » (après l'expédition) ; phase II → III : le germe rempli d'énergie.
export const PHASE_GATES = ['au-systeme', null];
export const injDone = () => !!state.sp && state.sp.injE >= INJ_GOAL;
export const phaseGate = () => {
  if (state.phase === 1) return injDone() ? null : 'inject';
  const g = PHASE_GATES[state.phase]; return g && !hasTech(g) ? g : null;
};
export function placeSeed() { return false; } // v0.51 : le germe naît avec l'injecteur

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
// « Automatisation du système » (fin de phase I) : tous les modules et toutes les tâches tournent seuls, sans équipe.
export const sysAuto = () => hasEffect('sysauto');
export const autoOn = (eff) => (sysAuto() ? hasEffect(eff) || MOD_EFFS.includes(eff) : hasEffect(eff) && state.crews.includes(eff));
// ---------- Charge des automates de modules ----------
// Un module par méthode, commun à tous les systèmes. Son automate doit suivre chaque système où la méthode est bâtie :
// c'est sa charge. Chaque équipe affectée en suit 2 (3, puis 4 avec les améliorations) ; s'il en manque, il décroche.
export const MOD_EFFS = ['autoaim', 'autocoil', 'autosync', 'autocat', 'autofocus', 'autorecipe'];
const MOD_OF = { autoaim: ['laser'], autocoil: ['magneto'], autosync: ['accel'], autocat: ['catapulte'], autofocus: ['vide'], autorecipe: ['accel', 'collune'] };
export const PER_CREW = [0, 2, 3, 4];
export const autoLevel = () => (hasEffect('autoplus_m') ? 3 : hasEffect('autoplus_b') ? 2 : 1);
export const crewsOn = (eff) => state.crews.filter((k) => k === eff).length;
export function autoLoad(eff) {
  const bs = MOD_OF[eff]; if (!bs) return 1;
  const sys = ['planet', ...PLANETS.map((p) => p.id)].filter((loc) => bs.some((b) => (loc === 'planet' ? state.owned[b] : state.owned[`${loc}-${b}`]) > 0));
  return Math.max(1, sys.length);
}
export const autoNeed = (eff) => Math.ceil(autoLoad(eff) / PER_CREW[autoLevel()]);
export const autoQ = (eff) => (sysAuto() || !MOD_OF[eff] ? 1 : Math.min(1, crewsOn(eff) * PER_CREW[autoLevel()] / autoLoad(eff)));
export const AUTO = () => ({ q: { aim: autoQ('autoaim'), coil: autoQ('autocoil'), sync: autoQ('autosync'), cat: autoQ('autocat'), focus: autoQ('autofocus') }, catfast: hasEffect('catfast'), catlong: hasEffect('catlong'), cat: autoOn('autocat'), focus: autoOn('autofocus'), recipe: autoOn('autorecipe'), coil: autoOn('autocoil'), aim: autoOn('autoaim'),
  sync: autoOn('autosync'), build: autoOn('autobuild'), launch: autoOn('autolaunch'),
  plusB: hasEffect('autoplus_b') || sysAuto(), plusY: hasEffect('autoplus_y') });
// Le simulateur d'équilibrage joue la ceinture comme un joueur moyen.
let simAll = false;
export const setSimAll = (v) => { simAll = v; };
// Sonde dont le bouton « Forer » est maintenu (posé par l'interface).
export const drillHold = { id: null };
export const events = []; // sondes arrivées, etc. (lues par l'interface)
export function tick(dt) {
  state.playTime = (state.playTime || 0) + dt;
  if (GOD) godFill();
  runAuto(dt);
  const auto = AUTO();
  const r0 = tickSystems(state, dt, { hasTech, auto, onBuilt: (k) => events.push({ type: 'built', k }) });
  if (r0.changed) invalidate();
  for (const f of r0.arrived) arrive(f);
  runYardAuto(auto);
  state.total += rate() * dt;
  state.am += netRate() * dt;
  const r = rpRate() * dt;
  state.rp += r; state.rpTotal += r;
  advanceResearch(dt);
  const fl0 = state.sp.fl.left > 0, n0 = builtCount(state);
  if (state.phase >= 1 && tickSpace(state, dt, hasEffect)) invalidate();
  if (!fl0 && state.sp.fl.left > 0) events.push({ type: 'flare' });
  state.owned.dyson = builtCount(state);
  if (state.owned.dyson > n0) events.push({ type: 'plate' });
  if (state.buffs.length) state.buffs = state.buffs.filter((b) => b.until > Date.now());
  // Le germe ne grossit qu'à chaque nouveau record de production.
  if (state.phase >= 2 && hasTech('w-germe')) state.wormPeak = Math.max(state.wormPeak || 0, rateBase());
}
// ---------- Chantier spatial et sondes ----------
export const yardOpen = () => state.phase >= 1; // le chantier n'ouvre qu'une fois en phase II
export { spLv, upgradeSp };
// Sondes : exploration au niveau 1, minage au niveau 2, construction au niveau 3.
export const PROBE_LV = { explo: 1, mine: 2, build: 3 };
export const probeCostOf = (k) => (k === 'explo' ? probeCost(state, k) : { ...spProbeCost(state, k), parts: {} });
export const probeOpen = (k) => yardOpen() && spLv(state) >= PROBE_LV[k];
export const fleetFull = (k) => k !== 'explo' && fleetCount(state, k) >= fleetMax(k, hasEffect);
export function buildProbe(k) {
  if (!probeOpen(k) || state.yard.queue.length >= YARD_QMAX || fleetFull(k)) return false;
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
  if (k !== 'explo' || !exploreTargets().some((p) => p.id === to)) return false;
  state.yard.hangar[k]--;
  const t = Math.round(flightTime(PL[to].au) * shotFactor(q.score, q.assist));
  state.yard.flights.push({ k, to, left: t, dur: t });
  return true;
}
function arrive(f) {
  if (f.k === 'explo') {
    if (state.explored.includes(f.to) || state.survey[f.to]) return;
    if (autoOn('autosurvey')) finishSurvey(f.to, autoResult(PL[f.to].type, hasEffect('autoplus_s')));
    else state.survey[f.to] = newSurvey(f.to, PL[f.to].type, hasEffect('surveyplus'));
  }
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
  if (auto.launch) {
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

// Taille du germe (0 à 1) : en phase II il grossit avec l'énergie injectée ; en phase III avec le stock d'antimatière.
export const wormGrow = () => (state.phase === 1 ? (state.sp && state.sp.mega.inj ? 0.15 + 0.6 * state.sp.injE / INJ_GOAL : 0) : !hasTech('w-germe') || state.phase < 2 ? 0 : state.wormOpen ? 1 : Math.min(1, state.am / critMass(2)));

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
  if (state.view === 'chantier') state.view = 'sun'; // la station n'est placée qu'à la première image
  if (!Array.isArray(state.rq)) state.rq = [];
  if (!state.auto || typeof state.auto !== 'object') state.auto = {};
  if (!Array.isArray(state.ach)) state.ach = [];
  sanitizeSystems(state);
  migrateSpace();
  sanitizeSpace(state);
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

// v0.51 : ceinture à la main, fonderie et essaim posé à la main sont remplacés par le chantier spatial et ses flottes.
// Les panneaux déjà posés deviennent des panneaux continus du plan ; un chantier bâti devient le chantier spatial (niveau 1, ou 3 si la sphère était commencée).
function migrateSpace() {
  if (!(state.belt || state.fond || state.dyson)) return;
  state.sp = freshSpace();
  if (state.dyson && Array.isArray(state.dyson.cells)) state.dyson.cells.forEach((c, i) => { if (c) { state.sp.plan[i] = 'c'; state.sp.built[i] = 'c'; } });
  const oldLv = state.yard && state.yard.lv, built = state.sp.built.filter(Boolean).length;
  if (oldLv && (typeof oldLv === 'number' ? oldLv > 0 : Object.values(oldLv).some((v) => v > 0))) state.sp.lv = 1;
  if (built) { state.sp.lv = 3; if (!state.techs.includes('t-dys')) state.techs.push('t-dys'); } // une sphère déjà commencée : le dock d'assemblage est acquis
  if (state.yard && state.yard.hangar) { delete state.yard.hangar.dyson; delete state.yard.hangar.cargo; state.yard.hangar.mine = 0; }
  if (state.yard) { state.yard.queue = (state.yard.queue || []).filter((q) => q.k === 'explo'); state.yard.line = (state.yard.line || []).map((q) => (q && q.k === 'explo' ? q : null)); state.yard.flights = (state.yard.flights || []).filter((f) => f.k === 'explo'); }
  delete state.belt; delete state.fond; delete state.dyson; delete state.oreOn; delete state.slag; if (state.yard) delete state.yard.lv;
  state.techs = state.techs.filter((id) => T[id]);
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
