// Fonderie orbitale : les navettes y apportent le minerai raffiné de la ceinture ; un four unique chauffe trois creusets
// (collecteurs, panneaux, structures), chacun dans sa plage de température. Un creuset ne fond que dans sa plage :
// on monte et on descend le four de l'un à l'autre. Fondu, il faut le couler à temps, sinon la charge fige et se perd.
// Les pièces partent avec les sondes de l'essaim de Dyson.

export const PIECES = {
  col: { name: 'Collecteurs', one: 'collecteur', icon: '◈', c: '#c6a8ff', ore: { rare: 2, metal: 2 }, band: [1000, 1200], melt: 18,
    use: 'Seuls à tenir sur une case d\'éruption de la sphère' },
  pan: { name: 'Panneaux', one: 'panneau', icon: '▰', c: '#8fd8ff', ore: { sil: 3, metal: 1 }, band: [1250, 1450], melt: 16,
    use: 'Un par sonde de l\'essaim' },
  str: { name: 'Structures', one: 'structure', icon: '⌗', c: '#d8c39a', ore: { metal: 4 }, band: [1500, 1700], melt: 20,
    use: 'Une par sonde de l\'essaim' },
};
export const PIECE_IDS = Object.keys(PIECES);
export const T_MIN = 200, T_MAX = 1900, T_ROOM = 20;
export const POUR_WIN = 12, SET_T = 10; // fenêtre de coulée, puis temps avant que la charge fige
export const QUENCH_ICE = 2, QUENCH_DT = 260; // trempe : glace consommée, degrés perdus
export const CARGO_CAP = 30, CARGO_LEG = 50; // navette : tonnes par voyage, durée d'un trajet (s)
export const HOP_MAX = 60; // trémie de chaque minerai

export function freshFond() {
  return { T: T_ROOM, pow: 0, quench: 0, hop: { metal: 0, sil: 0, rare: 0, glace: 0 }, parts: { col: 0, pan: 0, str: 0 },
    lines: PIECE_IDS.map((k) => ({ k, on: k !== 'col', st: 'idle', melt: 0, wait: 0 })), ships: [], made: 0, lost: 0, poured: 0 };
}
export function sanitizeFond(s) {
  const f = freshFond();
  s.fond = { ...f, ...(s.fond || {}) };
  s.fond.hop = { ...f.hop, ...s.fond.hop }; s.fond.parts = { ...f.parts, ...s.fond.parts };
  if (!Array.isArray(s.fond.lines) || s.fond.lines.length !== PIECE_IDS.length) s.fond.lines = f.lines;
  if (!Array.isArray(s.fond.ships)) s.fond.ships = [];
}
export const inBand = (T, k) => T >= PIECES[k].band[0] && T <= PIECES[k].band[1];
export const targetT = (pow) => T_MIN + (T_MAX - T_MIN) * pow;
const enough = (hop, k) => Object.entries(PIECES[k].ore).every(([o, n]) => hop[o] >= n);
// Ce que la fonderie réclame : de quoi remplir chaque trémie, en commençant par ce qu'utilisent les creusets allumés.
function wants(F) {
  const need = { metal: 0, sil: 0, rare: 0, glace: 0 };
  for (const L of F.lines) if (L.on) for (const [o, n] of Object.entries(PIECES[L.k].ore)) need[o] += n * 3;
  need.glace = Math.max(need.glace, 8);
  for (const o in need) need[o] = Math.max(0, Math.min(HOP_MAX, need[o]) - F.hop[o]);
  return need;
}
// Pousser la trempe : de la glace jetée dans le four le refroidit d'un coup.
export function quench(s) {
  const F = s.fond;
  if (F.hop.glace < QUENCH_ICE || F.T < T_MIN + 50) return false;
  F.hop.glace -= QUENCH_ICE; F.quench += QUENCH_DT; return true;
}
// Couler un creuset fondu : une pièce.
export function pour(s, i) {
  const F = s.fond, L = F.lines[i];
  if (!L || L.st !== 'ready') return false;
  const n = s.bigCrucible ? 2 : 1;
  F.parts[L.k] += n; F.made += n; F.poured++; L.st = 'idle'; L.melt = 0; L.wait = 0;
  return true;
}

// auto : { on, plus } — le fondeur automatique.
export function tickFond(s, dt, { auto = {}, ships = 0, fast = false, leg = CARGO_LEG, big = false } = {}) {
  const F = s.fond;
  let changed = false;
  // Navettes : les nouvelles rejoignent la flotte ; chacune fait raffinerie → fonderie → raffinerie.
  while (F.ships.length < ships) { F.ships.push({ ph: 'load', left: 0, load: {} }); changed = true; }
  for (const sh of F.ships) {
    sh.left -= dt;
    if (sh.left > 0) continue;
    if (sh.ph === 'load') {
      const need = wants(F), tot = Object.values(need).reduce((a, b) => a + b, 0);
      if (tot < 1) { sh.left = 2; continue; }
      let room = CARGO_CAP; sh.load = {};
      for (const o of Object.keys(need)) {
        const t = Math.min(s.ore[o] || 0, need[o] / tot * CARGO_CAP, room);
        if (t > 0.01) { sh.load[o] = t; s.ore[o] -= t; room -= t; }
      }
      if (CARGO_CAP - room < 1) { for (const o in sh.load) s.ore[o] += sh.load[o]; sh.load = {}; sh.left = 3; continue; }
      sh.ph = 'go'; sh.left = sh.dur = leg; changed = true;
    } else if (sh.ph === 'go') {
      for (const [o, t] of Object.entries(sh.load)) F.hop[o] = Math.min(HOP_MAX * 1.5, F.hop[o] + t);
      sh.load = {}; sh.ph = 'back'; sh.left = sh.dur = leg; changed = true;
    } else { sh.ph = 'load'; sh.left = 0; }
  }
  // Fondeur automatique : il vise le creuset chargé le moins avancé, ou chauffe vers le prochain à charger.
  if (auto.on) {
    const busy = F.lines.filter((L) => L.on && L.st === 'melt');
    const L = busy.sort((a, b) => b.melt - a.melt)[0] || F.lines.find((x) => x.on && x.st === 'idle' && enough(F.hop, x.k));
    if (L) {
      const [a, b] = PIECES[L.k].band, mid = (a + b) / 2 + (auto.plus ? 0 : 40);
      F.pow = Math.max(0, Math.min(1, (mid - T_MIN) / (T_MAX - T_MIN) + (mid - F.T) / 1200));
      if (F.T > b + 60 && F.hop.glace >= QUENCH_ICE + 6) quench(s);
    }
  }
  // Four : la température suit la puissance avec de l'inertie ; la trempe la fait chuter.
  const tg = targetT(F.pow), k = (tg > F.T ? 0.07 : 0.05) * (fast ? 2 : 1);
  F.T += (tg - F.T) * Math.min(1, dt * k);
  if (F.quench > 0) { const d = Math.min(F.quench, dt * QUENCH_DT / 1.5); F.T -= d; F.quench -= d; }
  F.T = Math.max(T_ROOM, F.T);
  // Creusets.
  F.lines.forEach((L, i) => {
    const P = PIECES[L.k];
    if (L.st === 'idle' && L.on && enough(F.hop, L.k)) { for (const [o, n] of Object.entries(P.ore)) F.hop[o] -= n; L.st = 'melt'; L.melt = 0; changed = true; }
    else if (L.st === 'melt') { if (inBand(F.T, L.k)) L.melt += dt / P.melt; if (L.melt >= 1) { L.st = 'ready'; L.wait = 0; changed = true; } }
    else if (L.st === 'ready') {
      L.wait += dt;
      if (auto.on && L.wait > (auto.plus ? 1 : 2 + (i * 1.7) % 4)) { pour(s, i); changed = true; return; }
      if (L.wait >= POUR_WIN + SET_T) { L.st = 'idle'; L.melt = 0; L.wait = 0; F.lost++; changed = true; }
    }
  });
  return changed;
}
