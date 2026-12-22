// Ceinture d'astéroïdes (entre Ferrum et Colosse) : gisements, sondes de minage et forage à la main,
// aire de conteneurs au retour, raffinerie à séparateur réglable. Les minerais raffinés servent ailleurs :
// surtout à la fonderie orbitale (pièces de l'essaim) ; aussi le métal aux chantiers, les terres rares au collisionneur, la glace aux colonies.

export const ORE = {
  metal: { name: 'Métal', icon: '⬢', c: '#d8c39a', dens: 0.72, use: 'Fonderie (toutes les pièces) · chantiers dès le niveau 3' },
  sil: { name: 'Silicium', icon: '◇', c: '#8fd8ff', dens: 0.36, use: 'Fonderie : panneaux de l\'essaim' },
  rare: { name: 'Terres rares', icon: '◆', c: '#c6a8ff', dens: 0.84, use: 'Fonderie : collecteurs · collisionneur ×1,5' },
  glace: { name: 'Glace', icon: '❄', c: '#bff4ff', dens: 0.27, use: 'Trempe du four · colonies ×1,3' },
};
export const ORE_IDS = Object.keys(ORE);
export const GANGUE = 0.5, W_GANGUE = 0.1;
export const BAY = 40, CONT = 10, YARD_SLOTS = 16, REF_Q = 6, REF_T = 15, BELT_FLIGHT = 75, JAM = 5;
// Consommation (par seconde) : terres rares par le collisionneur, glace par colonie.
export const RARE_USE = 0.1, ICE_USE = 0.04;
const NAMES = ['Ida', 'Mathilde', 'Hygie', 'Eunomia', 'Psyché', 'Thémis', 'Euphrosyne', 'Davida', 'Interamnia', 'Sylvia', 'Hébé', 'Iris', 'Flore', 'Métis', 'Junon', 'Astrée'];

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; f(); f(); return f; }
export function newDeposit(n) {
  const r = rng(n * 7919 + 13), x = r();
  const ore = x < 0.5 ? 'metal' : x < 0.72 ? 'sil' : x < 0.87 ? 'glace' : 'rare';
  return { id: n, name: `${NAMES[n % NAMES.length]}${n >= NAMES.length ? ` ${Math.floor(n / NAMES.length) + 1}` : ''}`, ore,
    q: +(0.35 + r() * 0.5).toFixed(2), w: +(0.05 + r() * 0.05).toFixed(3), size: Math.round(120 + r() * 200) };
}
export function freshBelt() {
  return { seq: 5, deps: [0, 1, 2, 3, 4].map(newDeposit), probes: [], cont: [], cseq: 0,
    ref: [0, 1].map(() => ({ ore: null, q: [], cur: null, cut: 0.62, keep: 'heavy' })), sel: null };
}
export function sanitizeBelt(s) {
  const f = freshBelt();
  s.belt = { ...f, ...(s.belt || {}) };
  if (!Array.isArray(s.belt.ref) || s.belt.ref.length !== 2) s.belt.ref = f.ref;
  s.ore = { metal: 0, sil: 0, rare: 0, glace: 0, ...(s.ore || {}) };
  s.slag = s.slag || 0;
}

// ---------- Forage ----------
// Zone verte de la puissance : elle bouge avec la dureté de la roche.
export const greenOf = (s, p) => { const c = 0.55 + 0.2 * Math.sin((s.playTime || 0) / 9 + p.id * 1.7); return [c - 0.1, c + 0.1]; };
export const DRILL_RATE = 1.6;
// Avance d'une sonde en forage. hold : le joueur maintient « Forer ». auto : foreuse automatique (moins pure).
function drill(s, p, dt, hold, auto, plus) {
  const dep = s.belt.deps.find((d) => d.id === p.dep);
  if (!dep) { p.phase = 'back'; p.left = p.dur = BELT_FLIGHT; return; }
  const [g0, g1] = greenOf(s, p);
  if (p.jam > 0) { p.jam = Math.max(0, p.jam - dt); p.pow = 0; }
  else if (auto && !hold) p.pow += (g0 + 0.06 - p.pow) * Math.min(1, dt * 2);
  else p.pow = hold ? Math.min(1, p.pow + dt * 0.7) : Math.max(0, p.pow - dt * 0.9);
  // Chaleur : au-dessus de la zone verte la tête chauffe ; à 100 %, elle se bloque quelques secondes.
  if (p.pow > g1) p.heat += dt * (p.pow - g1) * 2.5; else p.heat = Math.max(0, p.heat - dt * 0.12);
  if (p.heat >= 1) { p.heat = 1; p.jam = JAM; }
  if (p.jam > 0) p.heat = Math.max(0, p.heat - dt * 0.12);
  if (p.pow < 0.04 || p.jam > 0) return;
  const bay = s.bigBay ? 60 : BAY, u = Math.min(dt * DRILL_RATE * p.pow, bay - p.bay, dep.size);
  const k = p.pow > g1 ? 0.55 : p.pow >= g0 ? 1 : 0.9;
  p.bay += u; p.pur += u * dep.q * k * (auto && !hold ? (plus ? 0.95 : 0.85) : 1); dep.size -= u;
  if (dep.size <= 0.01) { const i = s.belt.deps.indexOf(dep); s.belt.deps[i] = newDeposit(s.belt.seq++); }
  if (p.bay >= bay - 0.01 || dep.size <= 0.01 || !s.belt.deps.includes(dep)) { p.phase = 'back'; p.left = p.dur = BELT_FLIGHT; }
}
export function launchMine(s, depId) {
  if (!(s.yard.hangar.mine > 0) || !s.belt.deps.some((d) => d.id === depId)) return false;
  s.yard.hangar.mine--;
  s.belt.probes.push({ id: (s.belt.cseq++), dep: depId, phase: 'go', left: BELT_FLIGHT, dur: BELT_FLIGHT, bay: 0, pur: 0, heat: 0, pow: 0, jam: 0 });
  return true;
}
// Remonter tout de suite (soute partielle).
export function recallMine(s, id) { const p = s.belt.probes.find((x) => x.id === id); if (!p || p.phase !== 'drill') return false; p.phase = 'back'; p.left = p.dur = BELT_FLIGHT; return true; }
// Meilleur gisement pour la prospection automatique : le plus pur de la ressource la moins stockée.
export function bestDeposit(s) {
  return [...s.belt.deps].sort((a, b) => (b.q - s.ore[b.ore] / 400) - (a.q - s.ore[a.ore] / 400))[0];
}

// ---------- Raffinerie ----------
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const above = (mu, w, c) => 0.5 * (1 - erf((c - mu) / (w * Math.SQRT2)));
// Part récupérée (par unité de minerai brut) selon la coupure et la sortie gardée (lourd ou léger).
export function sepYield(ore, q, w, cut, keep) {
  const d = ORE[ore].dens;
  let m = above(d, w, cut), g = above(GANGUE, W_GANGUE, cut);
  if (keep === 'light') { m = 1 - m; g = 1 - g; }
  return Math.max(0, q * m - 0.6 * (1 - q) * g);
}
export function bestCut(ore, q, w) {
  let best = [0, 0.5, 'heavy'];
  for (const keep of ['heavy', 'light']) for (let c = 0.05; c <= 0.95; c += 0.005) { const y = sepYield(ore, q, w, c, keep); if (y > best[0]) best = [y, c, keep]; }
  return { y: best[0], cut: best[1], keep: best[2] };
}
// Mettre des conteneurs (ids) dans une entrée : tous de la ressource de l'entrée (la première fixe le type).
export function feedRefinery(s, i, ids) {
  const r = s.belt.ref[i], cs = ids.map((id) => s.belt.cont.find((c) => c.id === id)).filter(Boolean);
  if (!cs.length) return 0;
  const ore = r.ore || cs[0].ore;
  let n = 0;
  for (const c of cs) {
    if (c.ore !== ore || r.q.length >= REF_Q) continue;
    r.ore = ore; r.q.push(c); s.belt.cont = s.belt.cont.filter((x) => x !== c); n++;
  }
  return n;
}

// ---------- Tic ----------
// hold : id de la sonde dont le bouton « Forer » est maintenu. auto : { drill, crane, sep, prospect }.
export function tickBelt(s, dt, { hold = null, auto = {} } = {}) {
  const b = s.belt;
  let changed = false;
  for (const p of b.probes) {
    if (p.phase === 'go') { p.left -= dt; if (p.left <= 0) { p.phase = 'drill'; changed = true; } }
    else if (p.phase === 'drill') { const was = p.phase; drill(s, p, dt, hold === p.id, auto.drill, auto.plusC); if (p.phase !== was) changed = true; }
    else if (p.phase === 'back') {
      p.left = Math.max(0, p.left - dt);
      const n = Math.ceil(p.bay / CONT - 1e-6), dep = p.ore || (b.deps.find((d) => d.id === p.dep) || {}).ore;
      if (!p.ore) p.ore = dep || 'metal';
      if (p.left <= 0 && b.cont.length + n <= YARD_SLOTS) {
        const q = p.bay > 0 ? p.pur / p.bay : 0, w = p.w || 0.07;
        for (let k = 0; k < n; k++) { const u = Math.min(CONT, p.bay - k * CONT); b.cont.push({ id: b.cseq++, ore: p.ore, q: +q.toFixed(3), w, n: +u.toFixed(1) }); }
        p.phase = 'done'; s.yard.hangar.mine = (s.yard.hangar.mine || 0) + 1; changed = true;
      }
    }
    if (p.phase === 'drill' && p.w == null) { const d = b.deps.find((x) => x.id === p.dep); p.w = d ? d.w : 0.07; p.ore = d ? d.ore : 'metal'; }
  }
  if (b.probes.some((p) => p.phase === 'done')) b.probes = b.probes.filter((p) => p.phase !== 'done');
  // Grue automatique : chaque conteneur va à l'entrée de sa ressource (ou à une entrée libre).
  if (auto.crane) for (const c of [...b.cont]) {
    const i = b.ref.findIndex((r) => r.ore === c.ore && r.q.length < REF_Q);
    const j = i >= 0 ? i : b.ref.findIndex((r) => !r.ore);
    if (j >= 0) { feedRefinery(s, j, [c.id]); changed = true; }
  }
  for (const r of b.ref) {
    if (!r.cur && r.q.length) { r.cur = { c: r.q.shift(), left: REF_T }; changed = true; }
    if (auto.sep && r.cur) { const o = bestCut(r.cur.c.ore, r.cur.c.q, r.cur.c.w || 0.07); const off = auto.plusC ? 0.012 : 0.035; r.cut = o.cut + (o.keep === 'heavy' ? off : -off); r.keep = o.keep; }
    if (r.cur) {
      r.cur.left -= dt;
      if (r.cur.left <= 0) {
        const c = r.cur.c, out = c.n * sepYield(c.ore, c.q, c.w || 0.07, r.cut, r.keep);
        s.ore[c.ore] += out; s.oreMade = s.oreMade || {}; s.oreMade[c.ore] = (s.oreMade[c.ore] || 0) + out; s.slag += c.n - out; r.last = { ore: c.ore, out, n: c.n };
        r.cur = null; changed = true;
        if (!r.q.length) r.ore = null;
      }
    }
  }
  // Consommation : terres rares par le collisionneur, glace par les colonies.
  const on = { rare: false, glace: false };
  if ((s.owned.collune || 0) > 0 && s.ore.rare > 0) { s.ore.rare = Math.max(0, s.ore.rare - RARE_USE * dt); on.rare = true; }
  const nc = s.colonies.length;
  if (nc && s.ore.glace > 0) { s.ore.glace = Math.max(0, s.ore.glace - ICE_USE * nc * dt); on.glace = true; }
  if (!s.oreOn || s.oreOn.rare !== on.rare || s.oreOn.glace !== on.glace) { s.oreOn = on; changed = true; }
  return changed;
}
// Coût en métal d'un niveau de chantier (à partir du niveau 3).
export const yardMetal = (lv) => (lv >= 2 ? Math.round(25 * Math.pow(3, lv - 2)) : 0);
