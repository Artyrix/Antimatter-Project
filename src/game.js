// État de la partie, économie et sauvegarde.
import { BUILDINGS, UPGRADES, PHASES, MAX_PHASE } from './data.js';

export const DEV = location.hash.startsWith('#dev');
const KEY = DEV ? 'antimatiere.dev2' : 'antimatiere.save.v2';
const OLD_KEY = 'antimatiere.save.v1';
const OFFLINE_CAP = 12 * 3600; // secondes

export const B = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
export const U = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

function fresh() {
  return {
    v: 2, am: 0, total: 0, clicks: 0, clickTotal: 0, anomalies: 0,
    owned: Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])),
    ups: [], phase: 0, view: 'planet', buffs: [],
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
  const each = {};
  let base = 0;
  for (const b of BUILDINGS) {
    each[b.id] = b.prod * bm[b.id] * global;
    base += each[b.id] * state.owned[b.id];
  }
  cache = { each, base, clickMult, clickPct };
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

export function buy(id, q = 1) {
  const c = costOf(B[id], q);
  if (state.am < c) return false;
  state.am -= c; state.owned[id] += q; invalidate();
  return true;
}

export const upgradesAvailable = () =>
  UPGRADES.filter((u) => !state.ups.includes(u.id) && u.req(state)).sort((a, b) => a.cost - b.cost);

export function buyUpgrade(id) {
  const u = U[id];
  if (!u || state.ups.includes(id) || state.am < u.cost) return false;
  state.am -= u.cost; state.ups.push(id); invalidate();
  return true;
}

export function addBuff(kind, x, secs, name) {
  state.buffs.push({ kind, x, name, until: Date.now() + secs * 1000, secs });
}

export function tick(dt) {
  const g = rate() * dt;
  state.am += g; state.total += g;
  if (state.buffs.length) state.buffs = state.buffs.filter((b) => b.until > Date.now());
}

export function phaseInfo() {
  const p = PHASES[state.phase];
  return { ...p, progress: Math.min(1, state.total / p.goal), ready: state.total >= p.goal, lastPlayable: state.phase >= MAX_PHASE };
}

export function expand() {
  const p = PHASES[state.phase];
  if (state.total < p.goal || state.phase >= MAX_PHASE) return false;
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
    // Reprise d'une partie de la v0.1 : deux bâtiments ont changé de nom.
    try { raw = migrateV1(JSON.parse(localStorage.getItem(OLD_KEY))); } catch { raw = null; }
  }
  if (!raw || raw.v !== 2) return null;
  const f = fresh();
  Object.assign(state, f, raw, { owned: { ...f.owned, ...raw.owned } });
  invalidate();
  const secs = Math.min(OFFLINE_CAP, Math.max(0, (Date.now() - state.last) / 1000));
  const gain = rateBase() * secs;
  state.am += gain; state.total += gain;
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

export function reset() {
  Object.assign(state, fresh());
  invalidate();
  save();
}
