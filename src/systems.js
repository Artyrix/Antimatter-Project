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
export const ZONES = {
  ocean: { name: 'Océans', icon: '≈', desc: 'L\'eau absorbe et se renouvelle vite.' },
  glace: { name: 'Calottes glaciaires', icon: '❄', desc: 'Une cible dense et propre.' },
  roche: { name: 'Déserts de roche', icon: '▲', desc: 'Des minéraux lourds : un bon rendement au début.' },
};
export const Z_MIN = 0.6, Z_MAX = 1.3;

export const PROBES = {
  explo: { name: 'Sonde d\'exploration', icon: '⌖', c: '#8fd8e8', build: 60, am: 5e4, parts: { p: 150 },
    desc: 'Elle part révéler un monde du système : son type, sa ressource. On ne colonise qu\'un monde exploré.' },
  dyson: { name: 'Sonde de l\'essaim de Dyson', icon: '✺', c: '#ffe08c', build: 25, parts: { e: 80 }, tech: 't-dys',
    desc: 'Un collecteur qui va se mettre en orbite autour de l\'étoile : chaque sonde arrivée agrandit l\'essaim de Dyson.' },
};
// Chantier : un par monde (Berceau d'abord, puis un par colonie), améliorable.
export const YARD_BASE = 2e5, YARD_GROW = 6, YARD_MAX = 5;
export const yardCost = (lv) => YARD_BASE * Math.pow(YARD_GROW, lv);
export const yardTotal = (s) => Object.values(s.yard.lv).reduce((a, b) => a + b, 0);
// Vitesse de fabrication : la somme des niveaux de tous les chantiers.
export const yardSpeed = (s) => yardTotal(s);
export const YARD_QMAX = 5;

export function freshSystems() {
  return {
    part: { e: 0, p: 0, d: 0, ion: 0 }, pcap: PART_CAP, vfocus: 'p', recipe: { accel: 'cu', collune: 'pp' }, supply: { accel: 1, collune: 1 },
    trap: 0, zones: { ocean: 1.2, glace: 1.2, roche: 1.2 }, ltarget: 'ocean', labMode: 'exp', cat: { heat: 0, over: false, cool: 0 },
    yard: { lv: {}, queue: [], hangar: { explo: 0, dyson: 0 }, flights: [], autoBuild: null, autoLaunch: false },
    explored: [],
  };
}
export function sanitizeSystems(s) {
  const f = freshSystems();
  for (const k of Object.keys(f)) if (s[k] === undefined || s[k] === null || typeof s[k] !== typeof f[k]) s[k] = f[k];
  s.part = { ...f.part, ...s.part }; s.zones = { ...f.zones, ...s.zones }; s.recipe = { ...f.recipe, ...s.recipe };
  s.yard = { ...f.yard, ...s.yard, hangar: { ...f.yard.hangar, ...(s.yard.hangar || {}) } };
  if (!Array.isArray(s.yard.queue)) s.yard.queue = [];
  if (!Array.isArray(s.yard.flights)) s.yard.flights = [];
  if (!Array.isArray(s.explored)) s.explored = [];
  for (const c of s.colonies || []) if (!s.explored.includes(c)) s.explored.push(c);
}

// ---------- Multiplicateurs (lus par compute()) ----------
export const recipeOf = (s, b) => RECIPES[b].find((r) => r.id === s.recipe[b]) || RECIPES[b][0];
export function sysMult(s, id) {
  if (id === 'accel' || id === 'collune') { const r = recipeOf(s, id); return 1 + (r.x - 1) * s.supply[id]; }
  if (id === 'laser') return s.zones[s.ltarget] || 1;
  if (id === 'catapulte') return s.cat.cool > 0 ? 0.5 : s.cat.over ? 1.6 : 1;
  if (id === 'labo') return s.labMode === 'exp' ? 1.25 : 1;
  return 1;
}
export const labSpeed = (s) => (s.labMode === 'calc' ? 1.25 : 1);
export const trapCap = (s, trapRate) => Math.max(50, trapRate * 120); // deux minutes de production des pièges

// ---------- Particules ----------
export function partRates(s, hasTech) {
  const n = s.owned.vide || 0, tot = n * VIDE_RATE;
  const ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
  const out = {};
  for (const k of PART_IDS) out[k] = 0;
  if (!ids.length || !tot) return out;
  const focus = ids.includes(s.vfocus) ? s.vfocus : ids[0];
  for (const k of ids) out[k] = tot * (k === focus ? 0.55 : 0.45 / (ids.length - 1 || 1));
  if (ids.length === 1) out[focus] = tot;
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
  const { hasTech, auto, trapRate } = ctx;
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
    if (auto.recipe && (s.owned[b] || 0) > 0) {
      const best = RECIPES[b].filter((x) => (!x.tech || hasTech(x.tech)) && (!x.part || prod[x.part] >= x.use * s.owned[b] * 0.9 || s.part[x.part] > x.use * s.owned[b] * 30))
        .sort((x, y) => y.x - x.x)[0];
      if (best && best.id !== s.recipe[b]) { s.recipe[b] = best.id; changed = true; }
    }
  }
  for (const k of PART_IDS) s.part[k] = Math.min(s.part[k], partCap(s)); // réservoirs pleins : le surplus est perdu
  // Pièges : ils se remplissent ; transfert continu si automatisé.
  let toStock = 0;
  if (trapRate > 0) {
    if (auto.trap) toStock = trapRate * dt;
    else s.trap = Math.min(trapCap(s, trapRate), s.trap + trapRate * dt);
  }
  // Zones des lasers.
  for (const [z] of Object.entries(ZONES)) {
    const v = s.zones[z];
    s.zones[z] = z === s.ltarget && (s.owned.laser || 0) > 0 ? Math.max(Z_MIN, v - 0.003 * dt) : Math.min(Z_MAX, v + 0.0015 * dt);
  }
  if (auto.aim && s.zones[s.ltarget] < 0.95) {
    const best = Object.keys(ZONES).sort((a, b) => s.zones[b] - s.zones[a])[0];
    if (s.zones[best] > s.zones[s.ltarget] + 0.15) s.ltarget = best;
  }
  changed = changed || (s.owned.laser > 0);
  // Catapulte : chaleur.
  const c = s.cat;
  if (c.cool > 0) { c.cool = Math.max(0, c.cool - dt); c.heat = Math.max(0, c.heat - 2 * dt); if (!c.cool) changed = true; }
  else if (c.over && (s.owned.catapulte || 0) > 0) { c.heat += 1.2 * dt; if (c.heat >= 100) { c.heat = 100; c.over = false; c.cool = 45; changed = true; } }
  else c.heat = Math.max(0, c.heat - 2 * dt);
  if (auto.regul && (s.owned.catapulte || 0) > 0 && !c.cool) {
    if (!c.over && c.heat <= 20) { c.over = true; changed = true; }
    else if (c.over && c.heat >= 85) { c.over = false; changed = true; }
  }
  // Chantier : fabrication, puis vols des sondes.
  const y = s.yard, sp = yardSpeed(s);
  if (sp > 0 && y.queue.length) {
    const it = y.queue[0];
    it.left -= dt * sp;
    if (it.left <= 0) { y.queue.shift(); y.hangar[it.k] = (y.hangar[it.k] || 0) + 1; ctx.onBuilt && ctx.onBuilt(it.k); }
  }
  const arrived = [];
  for (const f of y.flights) { f.left -= dt; if (f.left <= 0) arrived.push(f); }
  if (arrived.length) y.flights = y.flights.filter((f) => f.left > 0);
  return { changed, toStock, arrived };
}

// ---------- Actions ----------
export function flushTraps(s) {
  // Vider à la main : la compression manuelle rapporte 10 % de plus.
  const g = s.trap * 1.1; s.trap = 0; return g;
}
export function setOver(s, on) { if (s.cat.cool > 0) return false; s.cat.over = on; return true; }
export function probeAvail(s, k, hasTech) { const P = PROBES[k]; return !P.tech || hasTech(P.tech); }
// Exploration : chaque monde exploré (ou visé) rend la suivante dix fois plus chère.
export function probeCost(s, k, dysonCost) {
  if (k === 'dyson') return { am: dysonCost, parts: PROBES.dyson.parts };
  const n = s.explored.filter((p) => !(s.colonies || []).includes(p)).length + s.explored.filter((p) => (s.colonies || []).includes(p)).length
    + s.yard.queue.filter((q) => q.k === 'explo').length + s.yard.hangar.explo + s.yard.flights.filter((f) => f.k === 'explo').length;
  return { am: PROBES.explo.am * Math.pow(10, n), parts: { p: PROBES.explo.parts.p * (1 + n) } };
}
export function canPay(s, cost) { return s.am >= cost.am && Object.entries(cost.parts).every(([p, n]) => s.part[p] >= n); }
export function pay(s, cost) { s.am -= cost.am; for (const [p, n] of Object.entries(cost.parts)) s.part[p] -= n; }
// Durée de vol (s) vers un monde (orbite en unités astronomiques) ou vers l'étoile.
export const flightTime = (au) => Math.round(40 + 35 * Math.abs(au - 1));
