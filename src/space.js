// Phase II : le chantier spatial, ses flottes automatiques, la sphère de Dyson et l'énergie de l'étoile.
// Fonctions pures sur l'état (game.js les appelle ; pas d'import de game.js ici).
//  - Le chantier spatial (mégastructure en orbite solaire) s'améliore en trois niveaux :
//    1 sondes d'exploration, 2 sondes de minage, 3 sondes de construction.
//  - On dessine le plan de la sphère (panneau continu ou panneau à éruption, case par case) ; c'est lui qui décide.
//  - Les sondes de minage rapportent exactement le minerai qui manque aux prochaines plaques (aucun hasard).
//  - Les sondes de construction prennent les minerais d'une plaque au chantier et vont la poser.
//  - La sphère donne l'énergie solaire, une jauge qui suit l'activité de l'étoile et ses éruptions.
//  - L'énergie alimente les mégastructures : extracteurs stellaires (antimatière), stations polaires (éruptions),
//    injecteur du germe (fin de phase).
import { P2X } from './data.js';

export const ORE = {
  metal: { name: 'Métal', icon: '⬢', c: '#d8c39a' },
  sil: { name: 'Silicium', icon: '◇', c: '#8fd8ff' },
  rare: { name: 'Terres rares', icon: '◆', c: '#c6a8ff' },
  glace: { name: 'Glace', icon: '❄', c: '#bff4ff' },
};
export const ORE_IDS = Object.keys(ORE);
const env = (k, d) => +(globalThis.process?.env?.[k] || d);

// ---------- Chantier spatial ----------
export const SP_LV = [
  null,
  { name: 'Chantier spatial', am: env('SP1', 2e8), explored: 0, ore: null, what: 'Sondes d\'exploration', desc: 'Une mégastructure en orbite de l\'étoile, peu chère à poser. Elle ne fabrique d\'abord que des sondes d\'exploration.' },
  { name: 'Baie de minage', am: env('SP2', 4e11), explored: 2, ore: null, what: 'Sondes de minage', desc: 'Des sondes qui vont seules dans la ceinture d\'astéroïdes et rapportent le minerai dont le plan a besoin.' },
  { name: 'Dock d\'assemblage', am: env('SP3', 4e12), explored: 4, ore: { metal: 1200, sil: 600, rare: 400, glace: 400 }, what: 'Sondes de construction', desc: 'Des sondes qui fabriquent les plaques de la sphère et vont les poser autour de l\'étoile.' },
];
export const SP_MAX = 3;
export const spLv = (s) => s.sp.lv || 0;
// Vitesse de la chaîne d'assemblage : un cran par niveau.
export const spSpeed = (s) => spLv(s);

// ---------- Sphère de Dyson : le plan ----------
// La sphère dépliée en hexagones (16 × 7, refermée en longitude). Chaque case : vide, panneau continu (c) ou à éruption (e).
export const DW = 16, DH = 7, NCELL = DW * DH;
export const PLATES = {
  c: { name: 'Panneau continu', one: 'continu', icon: '▰', c: '#e3c47e', ore: { metal: 300, sil: 240, glace: 60 },
    desc: 'Il capte la lumière de l\'étoile en continu, mais rien pendant une éruption (il se met à l\'abri).' },
  e: { name: 'Panneau à éruption', one: 'à éruption', icon: '✹', c: '#86d8e8', ore: { metal: 240, rare: 240, glace: 120 },
    desc: 'Il ne capte rien d\'ordinaire, mais encaisse les éruptions : un gros pic d\'énergie à chacune.' },
};
export const PLATE_IDS = Object.keys(PLATES);
// Ordre de construction : de l'équateur vers les pôles, puis de gauche à droite.
export const ORDER = Array.from({ length: NCELL }, (_, i) => i).sort((a, b) => Math.abs(Math.floor(a / DW) - 3) - Math.abs(Math.floor(b / DW) - 3) || a - b);
export function neigh(i) {
  const r = Math.floor(i / DW), q = i % DW, odd = r & 1, out = [];
  const add = (qq, rr) => { if (rr < 0 || rr >= DH) return; out.push(rr * DW + ((qq % DW) + DW) % DW); };
  add(q - 1, r); add(q + 1, r);
  if (odd) { add(q, r - 1); add(q + 1, r - 1); add(q, r + 1); add(q + 1, r + 1); }
  else { add(q - 1, r - 1); add(q, r - 1); add(q - 1, r + 1); add(q, r + 1); }
  return out;
}

// ---------- Flottes ----------
// Sondes rapides à petite soute : beaucoup d'allers-retours, bien visibles sur la carte.
export const MINE_CAP = 2, MINE_T = 6, LEG_MINE = 12, LEG_BUILD = 8, BUILD_T = 300, BUILD_CAP = 40;
// Une plaque = TILE_N tuiles ; une sonde de construction porte et soude UNE tuile par voyage (WELD_T secondes sur place).
export const TILE_N = 24, WELD_T = 110;
const popc = (m) => { let n = 0; while (m) { n += m & 1; m >>>= 1; } return n; }; // BUILD_T : assemblage d'une plaque sur place
// Au quai, deux postes seulement : décharger le minerai (selon la charge) ou charger une plaque. Les sondes font la queue,
// et c'est ce qui les décale naturellement les unes des autres.
export const PORTS = 12, UNLOAD_T = 1, UNLOAD_PER_T = 0.5, LOAD_T = 2.5;
// ---------- La ceinture : des rochers fixes (les mêmes pour le jeu et la scène), récoltés puis repoussés ----------
export const BELT_N = 3600, BELT_SECT = 24, REGROW = 900; // un rocher récolté repousse au bout de 15 min
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const BELT_R = 2.35; // rayon moyen (UA) : une bande étroite, entre Ferrum et Colosse
export const BELT = (() => {
  const rnd = mulberry(20261223), a = new Float32Array(BELT_N), r = new Float32Array(BELT_N), y = new Float32Array(BELT_N), rich = new Float32Array(BELT_N);
  for (let i = 0; i < BELT_N; i++) { a[i] = rnd() * Math.PI * 2; r[i] = BELT_R + (rnd() + rnd() + rnd() - 1.5) * 0.12; y[i] = rnd() - 0.5; rich[i] = 0.55 + rnd(); }
  const sect = [...Array(BELT_SECT)].map(() => []);
  for (let i = 0; i < BELT_N; i++) sect[Math.floor(a[i] / (Math.PI * 2) * BELT_SECT) % BELT_SECT].push(i);
  return { a, r, y, rich, sect };
})();
// Rochers récoltés : numéro → instant où il repousse.
export const rockGone = (s, i) => { const g = s.sp.gone && s.sp.gone[i]; return g !== undefined && g > (s.playTime || 0); };
// Une sonde prend un rocher libre au hasard dans toute la ceinture (ni récolté, ni visé par une autre).
function pickRock(s) {
  const taken = new Set(s.sp.miners.map((x) => x.rock && x.rock.i));
  for (let n = 0; n < 60; n++) { const i = Math.floor(Math.random() * BELT_N); if (!taken.has(i) && !rockGone(s, i)) return { i, rich: BELT.rich[i] }; }
  for (let i = 0; i < BELT_N; i++) if (!taken.has(i) && !rockGone(s, i)) return { i, rich: BELT.rich[i] };
  return null;
}
const legOf = (rock) => { const i = rock.i ?? 0; return 0.75 + 0.5 * ((BELT.r[i] - BELT_R) * 2.3 + 0.35) / 0.7 + 0.25 * Math.abs(Math.sin(BELT.a[i] / 2)); };
const plateT = (kind) => (kind.some((v) => v === 'e') ? BUILD_T * 1.2 : BUILD_T); // les plaques à éruption ont plus de pièces
export const PROBE_COST = { mine: env('PM', 1.2e9), build: env('PB', 4e10) }; // le premier ; ×1,035 par sonde (des flottes d'une centaine)
export const fleetMax = (k, has) => (k === 'mine' ? 60 + (has('minefleet') ? 40 : 0) : 30 + (has('buildfleet') ? 20 : 0));
const legK = (has) => (has('fastleg') ? 0.65 : 1);
export const mineCap = (has) => MINE_CAP * (has('bigbay') ? 1.5 : 1);

// ---------- Énergie solaire ----------
export const P_CONT = 1, P_FLARE = 6; // TW par panneau (continu, et à éruption pendant une éruption)
export const FL_EVERY = 110, FL_LEN = 15; // une éruption toutes les 110 s environ (sans station polaire), 15 s chacune
// Activité de l'étoile : une houle lente, entre 0,75 et 1,25.
export const activity = (s) => { const t = s.playTime || 0; return 1 + 0.17 * Math.sin(t / 47) + 0.08 * Math.sin(t / 13 + 2); };

// ---------- Mégastructures alimentées ----------
export const MEGA = {
  ext: { name: 'Extracteur stellaire du vide', icon: '⚛', c: '#b48cff', tech: 'e-ext', am: env('MX', 2e12), r: 1.3, ore: { metal: 600, sil: 400 }, draw: 15, max: 40,
    desc: 'L\'extraction du vide de Berceau, à l\'échelle de l\'étoile et sans réglage : elle tire de l\'antimatière du vide à hauteur de l\'énergie qu\'on lui donne.' },
  pole: { name: 'Station polaire', icon: '☄', c: '#ffb070', tech: 'e-pole', am: env('MP', 8e12), r: 1.6, ore: { metal: 800, rare: 600 }, draw: 25, max: 4,
    desc: 'Posée au pôle de l\'étoile, elle tord son champ magnétique et déclenche des éruptions. Plus elle reçoit d\'énergie, plus elles sont fréquentes.' },
  inj: { name: 'Injecteur du germe', icon: '◉', c: '#c6a8ff', tech: 'w-germe', am: env('MI', 5e13), r: 1, ore: { metal: 1600, rare: 800, glace: 1200 }, draw: 150, max: 1,
    desc: 'Il fait naître un germe de trou de ver près de l\'étoile et y injecte l\'énergie de la sphère. Plein, le germe n\'attend plus que l\'antimatière de la masse critique.' },
};
export const MEGA_IDS = Object.keys(MEGA);
export const EXT_AM = env('XA', 5e10); // AM/s d'un extracteur à pleine puissance
export const INJ_GOAL = env('IG', 150 * 1200); // TW·s à injecter dans le germe

export function freshSpace() {
  return { lv: 0, plan: new Array(NCELL).fill(0), built: new Array(NCELL).fill(0), miners: [], builders: [], mega: { ext: 0, pole: 0, inj: 0 }, pow: { ext: 1, pole: 1, inj: 1 },
    order: null, fl: { next: 60, left: 0 }, E: 0, hist: [], injE: 0, made: 0, mined: 0, waitM: 0, waitB: 0 };
}
export function sanitizeSpace(s) {
  const f = freshSpace();
  s.sp = { ...f, ...(s.sp || {}) };
  for (const k of ['plan', 'built']) if (!Array.isArray(s.sp[k]) || s.sp[k].length !== NCELL) s.sp[k] = f[k].slice();
  for (const k of ['miners', 'builders', 'hist']) if (!Array.isArray(s.sp[k])) s.sp[k] = [];
  if (!s.sp.prog || typeof s.sp.prog !== 'object') s.sp.prog = {};
  if (!s.sp.tiles || typeof s.sp.tiles !== 'object') { s.sp.tiles = {}; for (const i in s.sp.prog) s.sp.tiles[i] = (1 << Math.min(TILE_N - 1, Math.floor(s.sp.prog[i] * TILE_N))) - 1; }
  for (const b of s.sp.builders) if (b.st !== 'dock' && b.st !== 'back' && b.kind && b.kind[0] && b.slot === undefined) { b.st = 'back'; b.left = b.dur = 1; } // anciens chargements partiels
  s.sp.mega = { ...f.mega, ...s.sp.mega }; s.sp.pow = { ...f.pow, ...s.sp.pow }; s.sp.fl = { ...f.fl, ...s.sp.fl };
  s.ore = { metal: 0, sil: 0, rare: 0, glace: 0, ...(s.ore || {}) };
}

// ---------- Coûts ----------
export const megaCost = (s, k) => ({ am: MEGA[k].am * Math.pow(MEGA[k].r, s.sp.mega[k]), ore: MEGA[k].ore });
export const probeCost = (s, k) => ({ am: PROBE_COST[k] * Math.pow(1.035, fleetCount(s, k)) });
export const fleetCount = (s, k) => (k === 'mine' ? s.sp.miners.length : s.sp.builders.length) + s.yard.queue.filter((q) => q.k === k).length + s.yard.line.filter((q) => q && q.k === k).length + (s.yard.hangar[k] || 0);
export const hasOre = (s, ore) => !ore || Object.entries(ore).every(([o, n]) => s.ore[o] >= n - 1e-9);
export function payOre(s, ore, why = 'plate') {
  if (!ore) return;
  const u = s.sp.used || (s.sp.used = {}); // dépenses cumulées, par usage et par minerai (page Flux)
  for (const [o, n] of Object.entries(ore)) { const p = Math.min(s.ore[o], n); s.ore[o] = Math.max(0, s.ore[o] - n); const k = `${why}:${o}`; u[k] = (u[k] || 0) + p; }
}

// ---------- Ce que réclame le plan ----------
// Cases à faire (plan différent de ce qui est posé), dans l'ordre de construction, sans celles déjà prises par une sonde.
// Part d'une case déjà soudée (sp.prog) et part en route (portée par les sondes).
export function inFlight(s) {
  const m = {};
  for (const b of s.sp.builders) if (b.st !== 'dock' && b.cells && b.cells.length && b.st !== 'back') m[b.cells[0]] = (m[b.cells[0]] || 0) + (b.f ?? 1);
  return m;
}
export function pending(s) {
  const fl = inFlight(s), pr = s.sp.prog || {};
  return ORDER.filter((i) => s.sp.plan[i] !== s.sp.built[i] && (s.sp.plan[i] ? (pr[i] || 0) + (fl[i] || 0) < 0.999 : !fl[i]));
}
export const LOOK = 12; // les mineurs préparent les 12 prochaines plaques
// Minerai qui manque : prochaines plaques, prochain niveau du chantier, mégastructure à préparer ; moins le stock et ce qui est en route.
export function oreNeed(s) {
  const need = { metal: 0, sil: 0, rare: 0, glace: 0 };
  if (spLv(s) >= 3) { const fl = inFlight(s), pr = s.sp.prog || {}; for (const i of pending(s).filter((i) => s.sp.plan[i]).slice(0, LOOK)) { const rem = Math.max(0, 1 - (pr[i] || 0) - (fl[i] || 0)); for (const [o, n] of Object.entries(PLATES[s.sp.plan[i]].ore)) need[o] += n * rem; } }
  if (spLv(s) === 2) for (const [o, n] of Object.entries(SP_LV[3].ore)) need[o] += n;
  if (s.sp.order && MEGA[s.sp.order]) for (const [o, n] of Object.entries(MEGA[s.sp.order].ore)) need[o] += n;
  need.g = { ...need }; // besoin brut, avant stock et chargements (pour répartir les mineurs)
  for (const o of ORE_IDS) {
    let road = 0; for (const m of s.sp.miners) if (m.ore === o && m.st !== 'dock') road += m.load;
    need[o] = Math.max(0, need[o] - s.ore[o] - road);
  }
  return need;
}

// ---------- Énergie ----------
// Production instantanée (TW) : panneaux continus × activité hors éruption, panneaux à éruption pendant les éruptions.
export function energyOf(s, has) {
  let nc = 0, ne = 0;
  for (const b of s.sp.built) { if (b === 'c') nc++; else if (b === 'e') ne++; }
  // Les tuiles déjà soudées d'une plaque en cours captent déjà leur part.
  const tl = s.sp.tiles || {}; for (const i in tl) { const v = s.sp.plan[i], q = popc(tl[i]) / TILE_N; if (s.sp.built[i]) continue; if (v === 'c') nc += q; else if (v === 'e') ne += q; }
  const fl = s.sp.fl.left > 0, kc = has('panelc') ? 1.5 : 1, ke = has('panele') ? 1.5 : 1;
  const flareK = fl ? Math.sin(Math.PI * Math.min(1, 1 - s.sp.fl.left / FL_LEN)) * 0.5 + 0.75 : 0; // l'éruption monte puis retombe
  return { E: fl ? ne * P_FLARE * ke * flareK : nc * P_CONT * kc * activity(s), nc, ne, fl };
}
// Répartition : chaque mégastructure demande puissance × réglage ; si la sphère ne suffit pas, tout le monde reçoit la même part.
export function powerSplit(s, E) {
  const want = {}; let D = 0;
  for (const k of MEGA_IDS) { want[k] = s.sp.mega[k] * MEGA[k].draw * s.sp.pow[k]; D += want[k]; }
  const f = D > 0 ? Math.min(1, E / D) : 0;
  const got = {}; for (const k of MEGA_IDS) got[k] = want[k] * f;
  return { want, got, D, f };
}
// Antimatière des extracteurs stellaires (AM/s).
export const extRate = (s, has, E) => { const g = powerSplit(s, E).got.ext; return (g / MEGA.ext.draw) * EXT_AM * (has('relais') ? 2 : 1); };
// Intervalle entre deux éruptions : les stations polaires le raccourcissent selon l'énergie reçue.
export const flareEvery = (s, E) => FL_EVERY / (1 + 0.6 * (powerSplit(s, E).got.pole / MEGA.pole.draw));

// ---------- Actions ----------
export function upgradeSp(s) {
  const lv = spLv(s), L = SP_LV[lv + 1];
  if (!L || s.am < L.am || (s.explored.length < L.explored && !s.god) || !hasOre(s, L.ore)) return false;
  s.am -= L.am; payOre(s, L.ore, 'lv'); s.sp.lv = lv + 1;
  return true;
}
export function buyMega(s, k, has) {
  const M = MEGA[k], c = megaCost(s, k);
  if (!M || !s.techs.includes(M.tech) || s.sp.mega[k] >= M.max || s.am < c.am || !hasOre(s, c.ore)) return false;
  s.am -= c.am; payOre(s, c.ore, 'mega'); s.sp.mega[k]++;
  if (s.sp.order === k) s.sp.order = null;
  return true;
}
// Peindre une case du plan (0 : vide).
export function paint(s, i, v) { if (i < 0 || i >= NCELL || s.sp.plan[i] === v) return false; s.sp.plan[i] = v; return true; }

// ---------- Avancement ----------
export function tickSpace(s, dt, has) {
  const sp = s.sp, k = legK(has);
  let changed = false;
  // Rochers repoussés : on les retire de la liste de temps en temps.
  sp.gc = (sp.gc || 0) + dt;
  if (sp.gc > 10 && sp.gone) { sp.gc = 0; const t = s.playTime || 0; for (const i in sp.gone) if (sp.gone[i] <= t) delete sp.gone[i]; }
  // Les sondes sorties du chantier rejoignent leur flotte.
  while ((s.yard.hangar.mine || 0) > 0) { s.yard.hangar.mine--; sp.miners.push({ st: 'dock', left: 0, ore: null, load: 0 }); changed = true; }
  while ((s.yard.hangar.build || 0) > 0) { s.yard.hangar.build--; sp.builders.push({ st: 'dock', left: 0, cells: [] }); changed = true; }
  // Mineurs : au quai, ils partent chercher le minerai le plus en manque ; rien ne manque, ils attendent.
  let need = null;
  let busy = sp.miners.filter((m) => m.st === 'unload').length + sp.builders.filter((b) => b.st === 'load').length;
  for (const m of sp.miners) {
    if (m.st === 'wait') { if (busy < PORTS) { busy++; m.st = 'unload'; m.left = m.dur = UNLOAD_T + UNLOAD_PER_T * m.load; changed = true; } continue; }
    if (m.st === 'dock') {
      need = need || oreNeed(s);
      const o = ORE_IDS.filter((x) => need[x] > 0.01).sort((a, b) => need[b] / (need.g[b] + 1) - need[a] / (need.g[a] + 1))[0]; // le minerai qui manque le plus, en proportion
      if (!o) { sp.waitM += dt; continue; }
      m.ore = o; m.load = Math.min(mineCap(has), need[o]); need[o] -= m.load; m.rock = pickRock(s); if (!m.rock) { m.st = 'dock'; m.ore = null; m.load = 0; continue; } m.st = 'go'; m.left = m.dur = LEG_MINE * k * legOf(m.rock); changed = true;
      continue;
    }
    m.left -= dt;
    if (m.left > 0) continue;
    const rock = m.rock && m.rock.i !== undefined ? m.rock : (m.rock = pickRock(s) || { i: 0, rich: 1 });
    if (m.st === 'go') { m.st = 'mine'; m.left = m.dur = MINE_T * (m.load / MINE_CAP) / rock.rich; }
    else if (m.st === 'mine') { (sp.gone || (sp.gone = {}))[rock.i] = (s.playTime || 0) + REGROW * (0.7 + 0.6 * Math.random()); m.st = 'back'; m.left = m.dur = LEG_MINE * k * legOf(rock); }
    else if (m.st === 'back') { if (busy < PORTS) { busy++; m.st = 'unload'; m.left = m.dur = UNLOAD_T + UNLOAD_PER_T * m.load; } else m.st = 'wait'; }
    else { busy--; s.ore[m.ore] += m.load; sp.mined += m.load; const mb = sp.minedBy || (sp.minedBy = {}); mb[m.ore] = (mb[m.ore] || 0) + m.load; m.st = 'dock'; m.ore = null; m.load = 0; need = null; }
    changed = true;
  }
  // Constructeurs : la sonde charge au quai le minerai de quelques tuiles (CARRY) d'un même type de panneau, part souder
  // une tuile au hasard sur la sphère (là où le plan en demande), puis, tant qu'il lui reste du minerai, file vers une
  // autre tuile au hasard ; à vide, elle rentre. Chaque tuile a sa place exacte ; 8 sondes au plus sur une même case.
  const prog = sp.prog || (sp.prog = {}), tiles = sp.tiles || (sp.tiles = {});
  const fT = 1 / TILE_N, CARRY = has('doubleplate') ? 6 : 3;
  let todo = null;
  const workMap = () => {
    const work = {}, used = {};
    for (const x of sp.builders) if (x.st !== 'dock' && x.st !== 'back' && x.cells && x.cells.length) { const c = x.cells[0]; work[c] = (work[c] || 0) + 1; if (x.slot !== undefined) (used[c] = used[c] || new Set()).add(x.slot); }
    return { work, used };
  };
  const freeSlots = (i, used) => { const m = tiles[i] || 0, out = []; for (let q = 0; q < TILE_N; q++) if (!(m & (1 << q)) && !(used[i] && used[i].has(q))) out.push(q); return out; };
  const pickTile = (kind) => {
    todo = todo || pending(s);
    const { work, used } = workMap();
    const cand = todo.filter((i) => sp.plan[i] === kind && (work[i] || 0) < 8 && freeSlots(i, used).length);
    if (!cand.length) return null;
    const i = cand[Math.floor(Math.random() * cand.length)], fs = freeSlots(i, used);
    return { i, slot: fs[Math.floor(Math.random() * fs.length)] };
  };
  const tileOre = (v, n) => { const part = {}; for (const [o, q] of Object.entries(PLATES[v].ore)) part[o] = q * fT * n; return part; };
  for (const b of sp.builders) {
    if (b.st === 'dock') {
      if (busy >= PORTS) continue; // les postes du quai sont pris
      todo = todo || pending(s);
      if (!todo.length) continue;
      // Un panneau à retirer : un voyage, rien à porter.
      const { work } = workMap();
      const rm = todo.find((i) => !sp.plan[i] && !work[i]);
      if (rm !== undefined) { b.cells = [rm]; b.kind = [0]; b.f = 1; b.slot = undefined; b.carry = 0; busy++; b.st = 'load'; b.left = b.dur = LOAD_T * 0.3; changed = true; todo = null; continue; }
      // Type de panneau : au hasard parmi ceux que le plan demande et dont on a le minerai d'au moins une tuile.
      const opts = [];
      for (const v of PLATE_IDS) {
        const n = todo.filter((i) => sp.plan[i] === v).length; if (!n) continue;
        let cap = Infinity; for (const [o, q] of Object.entries(PLATES[v].ore)) cap = Math.min(cap, Math.floor(s.ore[o] / (q * fT) + 1e-9));
        if (cap >= 1) opts.push({ v, n, cap });
      }
      if (!opts.length) { sp.waitB += dt; continue; }
      let r = Math.random() * opts.reduce((a, o) => a + o.n, 0), ch = opts[0];
      for (const o of opts) { if ((r -= o.n) <= 0) { ch = o; break; } }
      const t = pickTile(ch.v); if (!t) continue;
      const carry = Math.min(CARRY, ch.cap);
      payOre(s, tileOre(ch.v, carry));
      b.cells = [t.i]; b.kind = [ch.v]; b.f = fT; b.slot = t.slot; b.carry = carry; todo = null;
      busy++; b.st = 'load'; b.left = b.dur = LOAD_T * (0.4 + 0.2 * carry); changed = true;
      continue;
    }
    b.left -= dt;
    if (b.left > 0) continue;
    if (b.st === 'load') { busy--; b.st = 'go'; b.left = b.dur = LEG_BUILD * k * (0.85 + 0.3 * Math.abs(Math.sin(b.cells[0] * 0.37))); } // la distance jusqu'à la case
    else if (b.st === 'go' || b.st === 'hop') { b.st = 'build'; b.left = b.dur = b.kind[0] ? WELD_T * (b.kind[0] === 'e' ? 1.2 : 1) : 6; } // soudure de la tuile
    else if (b.st === 'build') {
      const i = b.cells[0], v = b.kind[0];
      if (!v) { sp.built[i] = 0; b.carry = 0; }
      else if (sp.plan[i] === v && b.slot !== undefined) {
        tiles[i] = (tiles[i] || 0) | (1 << b.slot);
        prog[i] = popc(tiles[i]) / TILE_N;
        if (prog[i] >= 0.999) { sp.built[i] = v; sp.made++; delete prog[i]; delete tiles[i]; }
        b.carry = Math.max(0, (b.carry || 1) - 1);
      }
      b.last = i; b.lastSlot = b.slot;
      const nx = v && b.carry > 0 ? (todo = null, pickTile(v)) : null;
      if (nx) {
        // Il reste du minerai : la sonde file vers une autre tuile, au hasard.
        b.from = { i, slot: b.slot }; b.cells = [nx.i]; b.slot = nx.slot; b.st = 'hop';
        b.left = b.dur = 3 + 5 * Math.min(1, Math.abs(nx.i - i) / NCELL * 2);
      } else {
        if (v && b.carry > 0) { const back = tileOre(v, b.carry); for (const o in back) s.ore[o] += back[o]; } // rien à faire : le minerai revient au stock
        b.st = 'back'; b.left = b.dur = LEG_BUILD * k; b.cells = []; b.kind = []; b.f = 0; b.slot = undefined; b.carry = 0;
      }
    } else b.st = 'dock';
    changed = true;
  }
  // Énergie et éruptions.
  const en = energyOf(s, has);
  sp.E = en.E;
  const fl = sp.fl;
  if (fl.left > 0) { fl.left = Math.max(0, fl.left - dt); if (!fl.left) { fl.next = flareEvery(s, sp.E); changed = true; } }
  else { fl.next -= dt; if (fl.next <= 0) { fl.left = FL_LEN; fl.n = (fl.n || 0) + 1; changed = true; } }
  // Injection dans le germe.
  if (sp.mega.inj > 0 && sp.injE < INJ_GOAL) { sp.injE = Math.min(INJ_GOAL, sp.injE + powerSplit(s, sp.E).got.inj * dt); }
  // Courbe des 3 dernières minutes (un point toutes les 2 s).
  sp.histAcc = (sp.histAcc || 0) + dt;
  if (sp.histAcc >= 2) { sp.histAcc = 0; sp.hist.push(+sp.E.toFixed(2)); if (sp.hist.length > 90) sp.hist.shift(); }
  return changed;
}
// Plaques en cours d'assemblage : case → avancement (0 à 1).
// Avancement affiché de chaque case en cours : la part soudée, plus ce que soudent les sondes en ce moment.
// Cases en cours : tuiles finies (masque m) et tuiles en soudure ([tuile, avancement]) ; p = part faite (pour la page Étoile).
export function cellProg(s) {
  const m = new Map(), tl = s.sp.tiles || {};
  const get = (i) => { let e = m.get(i); if (!e) { e = { m: tl[i] || 0, w: [], p: popc(tl[i] || 0) / TILE_N }; m.set(i, e); } return e; };
  for (const i in tl) if (tl[i] && s.sp.plan[i] && !s.sp.built[i]) get(+i);
  for (const b of s.sp.builders) if (b.st === 'build' && b.dur && b.kind[0] && b.slot !== undefined) { const e = get(b.cells[0]); const q = 1 - b.left / b.dur; e.w.push([b.slot, q]); e.p += q / TILE_N; }
  return m;
}
export const builtCount = (s) => s.sp.built.filter(Boolean).length;
export const plannedCount = (s) => s.sp.plan.filter(Boolean).length;
// Où ça coince (pour le voyant du chantier).
export function bottleneck(s) {
  const mIdle = s.sp.miners.filter((m) => m.st === 'dock').length, bIdle = s.sp.builders.filter((b) => b.st === 'dock').length;
  const todo = pending(s).length;
  if (spLv(s) >= 3 && !plannedCount(s)) return { k: 'plan', t: 'Le plan de la sphère est vide : dessinez-le (page Étoile).' };
  if (spLv(s) >= 3 && todo && !s.sp.builders.length) return { k: 'build', t: 'Aucune sonde de construction : fabriquez-en au chantier.' };
  if (spLv(s) >= 2 && !s.sp.miners.length) return { k: 'mine', t: 'Aucune sonde de minage : fabriquez-en au chantier.' };
  if (todo && bIdle && !mIdle) return { k: 'ore', t: 'Les constructeurs attendent du minerai : il manque des sondes de minage.' };
  if (todo && mIdle && !bIdle && s.sp.builders.length) return { k: 'builders', t: 'Les mineurs attendent : il manque des sondes de construction.' };
  if (spLv(s) >= 3 && !todo) return { k: 'done', t: 'Le plan est entièrement posé.' };
  return { k: 'ok', t: 'Les flottes tournent.' };
}
