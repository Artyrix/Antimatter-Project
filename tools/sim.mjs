// Simulateur d'équilibrage : un joueur automatique raisonnable joue la partie et mesure la durée des phases.
// Usage : node tools/sim.mjs [heures max] [clics par seconde]
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const G = await import('../src/game.js');
const D = await import('../src/data.js');
const { state, tick, rate, rpRate, costOf, buy, prodEach, available, nextTier, buyUpgrade, techStatus, research, colonize,
  phaseInfo, expand, clickValue, doClick, hasTech, canColonizeType, colonized, T, researchSpeed } = G;
const { BUILDINGS, ALL_TECHS, PLANETS } = D;

const HMAX = +(process.argv[2] || 30), CPS = +(process.argv[3] || 1);
const DT = 1;
let t = 0;
const marks = [];
const fmtT = (s) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const sci = (x) => x.toExponential(2);
function mark(what) { marks.push([t, what]); console.log(`${fmtT(t).padStart(8)}  ${what.padEnd(46)} prod ${sci(rate())} AM/s · ${sci(rpRate())} PR/s · stock ${sci(state.am)}`); }

function pickResearch() {
  if (state.res) return;
  const open = ALL_TECHS.filter((x) => techStatus(x) === 'open' && !(x.effect && x.effect.doctrine && G.doctrine()));
  open.sort((a, b) => a.cost - b.cost);
  const x = open[0];
  if (x && state.rp >= x.cost) { research(x.id); }
}
function buyTiers() {
  for (const b of BUILDINGS) {
    const nt = nextTier(b.id);
    if (nt && nt.ready && nt.u.cost <= state.rp * 0.5 && state.owned[b.id] > 0) buyUpgrade(nt.u.id);
  }
}
function buyBuildings() {
  const info = phaseInfo();
  const r = Math.max(1e-9, rate());
  const left = info.gate ? Infinity : Math.max(0, info.mass - state.am) / r;
  for (let guard = 0; guard < 200; guard++) {
    let best = null, bestPb = Infinity;
    for (const b of BUILDINGS) {
      if (!available(b) || b.res) continue;
      const pb = costOf(b, 1) / Math.max(1e-12, prodEach(b.id));
      if (pb < bestPb) { bestPb = pb; best = b; }
    }
    // Recherche : on garde des laboratoires à hauteur d'environ 15 % du stock.
    for (const b of BUILDINGS) if (b.res && available(b) && costOf(b, 1) <= state.am * 0.15) buy(b.id, 1);
    if (!best) return;
    const c = costOf(best, 1);
    // On n'achète que si ça se rembourse avant d'avoir la masse critique (sinon on épargne).
    if (c > state.am || (left < Infinity && bestPb > Math.max(120, left * 0.6))) return;
    buy(best.id, 1);
  }
}
function doColonize() {
  for (const p of PLANETS) if (!colonized(p.id) && canColonizeType(p.type) && state.am >= p.col && state.phase >= 1) colonize(p.id);
}

const seen = new Set();
let lastLog = 0;
while (t < HMAX * 3600) {
  // clics
  let c = CPS * DT; while (c-- > 0) doClick();
  tick(DT); t += DT;
  pickResearch(); buyTiers(); doColonize(); buyBuildings();
  for (const b of BUILDINGS) if (state.owned[b.id] > 0 && !seen.has(b.id)) { seen.add(b.id); mark(`1re ${b.name}${b.planet ? ` (${b.planet})` : ''}`); }
  for (const x of ALL_TECHS) if (hasTech(x.id) && !seen.has(x.id)) { seen.add(x.id); if (x.unlock || x.id === 'w-germe' || x.effect === 'auto0' || x.effect === 'auto1') mark(`  recherche ${x.name}`); }
  const info = phaseInfo();
  if (info.ready) {
    const ph = state.phase;
    if (expand()) mark(state.wormOpen ? '=== TROU DE VER OUVERT (fin de l\'alpha)' : `=== PHASE ${ph + 2} atteinte`);
    if (state.wormOpen) break;
  }
  if (t - lastLog >= 1800) { lastLog = t; console.log(`${fmtT(t).padStart(8)}  … prod ${sci(rate())} · PR ${sci(state.rp)} · techs ${state.techs.length}/${ALL_TECHS.length}, vitesse recherche ×${researchSpeed().toFixed(2)}, colonies ${state.colonies.length}`); }
}
console.log(`\nFin à ${fmtT(t)} · recherches ${state.techs.length}/${ALL_TECHS.length} · paliers ${state.ups.length}`);
