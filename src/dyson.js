// Essaim de Dyson : la sphère dépliée en grille d'hexagones (elle fait le tour : la grille se referme à gauche et à droite).
// Chaque sonde arrivée attend qu'on la pose sur une case. Les panneaux voisins forment un réseau (+10 % par voisin) ;
// les cases sous les éruptions rapportent ×1,8 mais une éruption peut endommager le panneau (réparation : du métal).

export const DW = 16, DH = 7, NCELL = DW * DH, NET_PCT = 0.1, FLARE_X = 1.8, REPAIR_METAL = 5, FLARE_N = 8;
const EMPTY = 0, OK = 1, DMG = 2;
export const CELL = { EMPTY, OK, DMG };

function flareCells() {
  let s = 977;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out = new Set();
  while (out.size < FLARE_N) out.add((2 + Math.floor(r() * 3)) * DW + Math.floor(r() * DW));
  return [...out];
}
export function freshDyson() { return { cells: new Array(NCELL).fill(EMPTY), pend: 0, flares: flareCells(), nextFl: 300, lastHit: null }; }
export function sanitizeDyson(s) {
  const f = freshDyson();
  s.dyson = { ...f, ...(s.dyson || {}) };
  if (!Array.isArray(s.dyson.cells) || s.dyson.cells.length !== NCELL) s.dyson.cells = f.cells;
  // Parties d'avant le placement : les satellites déjà en orbite sont posés en grappe.
  const placed = s.dyson.cells.filter((c) => c !== EMPTY).length;
  for (let k = placed; k < Math.min(NCELL, s.owned.dyson || 0); k++) s.dyson.cells[bestCell(s.dyson, 0)] = OK;
}

// Voisins sur une grille décalée (lignes impaires poussées d'une demi-case), refermée en longitude.
export function neigh(i) {
  const r = Math.floor(i / DW), q = i % DW, odd = r & 1, out = [];
  const add = (qq, rr) => { if (rr < 0 || rr >= DH) return; out.push(rr * DW + ((qq % DW) + DW) % DW); };
  add(q - 1, r); add(q + 1, r);
  if (odd) { add(q, r - 1); add(q + 1, r - 1); add(q, r + 1); add(q + 1, r + 1); }
  else { add(q - 1, r - 1); add(q, r - 1); add(q - 1, r + 1); add(q, r + 1); }
  return out;
}
export const isFlare = (d, i) => d.flares.includes(i);
export function cellValue(d, i) {
  if (d.cells[i] !== OK) return 0;
  return (isFlare(d, i) ? FLARE_X : 1) * (1 + NET_PCT * neigh(i).filter((j) => d.cells[j] === OK).length);
}
export const totalValue = (d) => d.cells.reduce((a, _, i) => a + cellValue(d, i), 0);
// Multiplicateur moyen par satellite (les panneaux endommagés ne rapportent rien).
export function dysonMult(s) { const n = s.owned.dyson || 0; return n ? totalValue(s.dyson) / n : 1; }
// Ce que rapporterait un panneau posé sur la case i (lui-même + ce qu'il ajoute à ses voisins).
export function gainAt(d, i) {
  if (d.cells[i] !== EMPTY) return 0;
  const nb = neigh(i), okN = nb.filter((j) => d.cells[j] === OK);
  return (isFlare(d, i) ? FLARE_X : 1) * (1 + NET_PCT * okN.length) + okN.reduce((a, j) => a + NET_PCT * (isFlare(d, j) ? FLARE_X : 1), 0);
}
// Meilleure case (jitter : un peu au hasard parmi les meilleures, pour le placement automatique « moyen »).
export function bestCell(d, jitter = 0, flares = true) {
  const c = [];
  for (let i = 0; i < NCELL; i++) if (d.cells[i] === EMPTY && (flares || !isFlare(d, i))) c.push([gainAt(d, i) + (d.cells.every((x) => x === EMPTY) && Math.floor(i / DW) === 3 ? 0.01 : 0), i]);
  c.sort((a, b) => b[0] - a[0]);
  if (!c.length) return -1;
  return c[Math.min(c.length - 1, Math.floor(Math.random() * (1 + jitter)))][1];
}
export function place(s, i) {
  const d = s.dyson;
  if (!(d.pend > 0) || d.cells[i] !== EMPTY) return false;
  // Une case d'éruption ne tient qu'avec un collecteur de la fonderie.
  if (isFlare(d, i)) { if (!s.fond || !(s.fond.parts.col >= 1)) return false; s.fond.parts.col--; }
  d.cells[i] = OK; d.pend--; s.owned.dyson = (s.owned.dyson || 0) + 1;
  return true;
}
export function repair(s, i) {
  const d = s.dyson;
  if (d.cells[i] !== DMG || s.ore.metal < REPAIR_METAL) return false;
  s.ore.metal -= REPAIR_METAL; d.cells[i] = OK;
  return true;
}
export const freeCells = (d) => d.cells.filter((c) => c === EMPTY).length;
// Éruptions : toutes les 4 à 8 minutes, une case d'éruption est frappée ; son panneau est endommagé.
// auto : { place, repair }. Renvoie { changed, hit }.
export function tickDyson(s, dt, auto = {}) {
  const d = s.dyson;
  let changed = false, hit = null;
  if ((s.owned.dyson || 0) > 0 || d.pend > 0) {
    d.nextFl -= dt;
    if (d.nextFl <= 0) {
      d.nextFl = 240 + Math.random() * 240;
      const i = d.flares[Math.floor(Math.random() * d.flares.length)];
      d.lastHit = i;
      if (d.cells[i] === OK) { d.cells[i] = DMG; hit = i; changed = true; }
    }
  }
  if (auto.place) while (d.pend > 0) { const i = bestCell(d, auto.plus ? 0 : 2, !!(s.fond && s.fond.parts.col >= 1)); if (i < 0 || !place(s, i)) break; changed = true; }
  if (auto.repair) for (let i = 0; i < NCELL; i++) if (d.cells[i] === DMG && repair(s, i)) changed = true;
  return { changed, hit };
}
