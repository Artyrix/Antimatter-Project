// État de la partie, économie et sauvegarde.
import { BUILDINGS, UPGRADES, PHASES, MAX_PHASE, ALL_TECHS, OLD_UPS, PLANETS } from './data.js';

export const DEV = location.hash.startsWith('#dev');
const KEY = DEV ? 'antimatiere.dev3' : 'antimatiere.save.v3';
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
    wormPeak: 0, wormOpen: false, inject: 0, crit: 0, res: null, resDone: [],
    last: Date.now(), started: Date.now(),
  };
}

export const state = fresh();
let cache = null;
export const invalidate = () => { cache = null; };

function compute() {
  const bm = Object.fromEntries(BUILDINGS.map((b) => [b.id, 1]));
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
    if (e.mult) bm[e.mult] *= e.x;
    if (e.global) global *= e.global;
    if (e.clickpct) clickPct += e.clickpct;
    if (e.click) clickMult *= e.click;
    if (e.syn) bm[e.syn] *= 1 + e.pct * state.owned[e.per];
    if (e.ptype) for (const b of BUILDINGS) if (b.ptype === e.ptype) bm[b.id] *= e.x;
    if (e.colony) global *= 1 + e.colony * state.colonies.length;
    if (e.home) for (const b of BUILDINGS) if (b.phase === 0 && !b.res) bm[b.id] *= e.home;
  }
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

export function costOf(b, q = 1) {
  const r = 1.15;
  return b.cost * Math.pow(r, state.owned[b.id]) * (Math.pow(r, q) - 1) / (r - 1);
}

// En phase II, Berceau est achevé : ses méthodes tournent toujours mais ne s'achètent plus.
export const frozen = (b) => b.phase === 0 && state.phase >= 1;

export function buy(id, q = 1) {
  if (frozen(B[id])) return false;
  const c = costOf(B[id], q);
  if (state.am < c) return false;
  state.am -= c; state.owned[id] += q; invalidate();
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
export const researchSpeed = () => 1;
// Une seule recherche à la fois : les points sont dépensés au lancement, la technologie arrive à la fin.
export function research(id) {
  const t = T[id];
  if (!t || state.res || techStatus(t) !== 'open' || state.rp < t.cost) return false;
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
  if (!state.res) return;
  state.res.left -= dt * researchSpeed();
  if (state.res.left <= 0) finishResearch();
}

// ---------- Colonies (phase II) ----------
export const colonized = (pid) => state.colonies.includes(pid);
export const canColonizeType = (type) => hasTech(`x-${type}`);
export function colonize(pid) {
  const p = PL[pid];
  if (!p || colonized(pid) || state.phase < 1 || !canColonizeType(p.type) || state.am < p.col) return false;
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

// Entretien : chaque phase passée coûte en continu 10 % de la production qu'elle exigeait
// (le trou de ver ouvert aussi). Un coût fixe, jamais plus que la production.
export const UPKEEP_K = 0.1;
export function upkeep() {
  let u = 0;
  for (let i = 0; i < state.phase; i++) u += PHASES[i].goal * UPKEEP_K;
  if (state.wormOpen) u += PHASES[MAX_PHASE].goal * UPKEEP_K;
  return Math.min(u, rate());
}
// Injection : la part choisie de ce qui reste, envoyée dans la masse critique de la phase.
export const canInject = () => !(state.phase >= MAX_PHASE && (state.wormOpen || !hasTech('w-germe')));
export const injRate = () => canInject() ? (state.inject || 0) * Math.max(0, rate() - upkeep()) : 0;
export const netRate = () => Math.max(0, rate() - upkeep() - injRate());
// Masse critique : une quantité d'antimatière à injecter (90 s de l'objectif de production de la phase).
export const critMass = () => PHASES[state.phase].goal * 90;
export const critSpeed = () => injRate() / critMass();

export function tick(dt) {
  state.total += rate() * dt;
  state.am += netRate() * dt;
  if (canInject()) state.crit = Math.max(0, Math.min(1, (state.crit || 0) + critSpeed() * dt));
  const r = rpRate() * dt;
  state.rp += r; state.rpTotal += r;
  advanceResearch(dt);
  if (state.buffs.length) state.buffs = state.buffs.filter((b) => b.until > Date.now());
  // Le germe ne grossit qu'à chaque nouveau record de production.
  if (state.phase >= 2 && hasTech('w-germe')) state.wormPeak = Math.max(state.wormPeak || 0, rateBase());
}
// Taille du germe (0 à 1) : la masse critique injectée.
export const wormGrow = () => hasTech('w-germe') ? (state.wormOpen ? 1 : state.crit || 0) : 0;

export function phaseInfo() {
  const p = PHASES[state.phase];
  // La jauge est la masse critique : l'antimatière injectée.
  const c = state.crit || 0;
  return { ...p, rate: rate(), inj: injRate(), up: upkeep(), speed: critSpeed(), progress: c, mass: critMass(), canInj: canInject(), ready: c >= 1, lastPlayable: state.phase >= MAX_PHASE };
}

export function expand() {
  const p = PHASES[state.phase];
  // Trou de ver ouvert : on le traverse, la galaxie s'ouvre (phase IV, première version : la vue seule).
  if (state.wormOpen && state.phase === MAX_PHASE) { state.phase = MAX_PHASE + 1; return true; }
  if (state.phase > MAX_PHASE) return false;
  if ((state.crit || 0) < 1) return false;
  state.crit = 0; state.inject = 0;
  if (state.phase >= MAX_PHASE) {
    // Fin de la phase III : le germe implose et s'ouvre en vrai trou de ver.
    if (state.wormOpen || !hasTech('w-germe')) return false;
    state.wormOpen = true;
    return true;
  }
  state.phase++;
  return true;
}

export function save() {
  state.last = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage plein ou refusé */ }
}

// Charge la partie et crédite le temps passé hors du jeu (plafonné).
export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
  if (!raw && !DEV) {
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
  if (state.techs.includes('t-dys') && !state.techs.includes('e-helio')) state.techs.push('e-helio');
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
  const gain = Math.max(0, rateBase() - upkeep()) * secs; // hors ligne : pas d'injection, l'entretien court
  state.am += gain; state.total += gain;
  state.rp += rpRate() * secs; state.rpTotal += rpRate() * secs;
  if (state.res && !T[state.res.id]) state.res = null;
  advanceResearch(secs); // la recherche continue hors ligne
  return { secs, gain };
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
