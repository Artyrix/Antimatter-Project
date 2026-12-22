// Simulateur d'équilibrage : un joueur automatique raisonnable joue la partie et mesure la durée des phases.
// Usage : node tools/sim.mjs [heures max] [clics par seconde]
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const G = await import('../src/game.js');
const V = await import('../src/vacuum.js');
const D = await import('../src/data.js');
const { state, tick, rate, rpRate, costOf, buy, prodEach, available, nextTier, buyUpgrade, techStatus, research, colonize,
  phaseInfo, expand, clickValue, doClick, hasTech, canColonizeType, colonized, T, researchSpeed } = G;
const { BUILDINGS, ALL_TECHS, PLANETS } = D;
const S = await import('../src/systems.js');
const SP = await import('../src/space.js');
const AU = await import('../src/automation.js');
G.setSimAll(true);

const HMAX = +(process.argv[2] || 30), CPS = +(process.argv[3] || 1);
const DT = 1;
let t = 0;
const marks = [];
const fmtT = (s) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const sci = (x) => x.toExponential(2);
function mark(what) { marks.push([t, what]); console.log(`${fmtT(t).padStart(8)}  ${what.padEnd(46)} prod ${sci(rate())} AM/s · ${sci(rpRate())} PR/s · stock ${sci(state.am)} · PRst ${sci(state.rp)}`); }

function pickResearch() {
  if (state.res) return;
  const open = ALL_TECHS.filter((x) => techStatus(x) === 'open' && !(x.need && rate() < x.need) && !(x.effect && x.effect.doctrine && G.doctrine()));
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
    if (c > state.am || (left < Infinity && bestPb > Math.max(900, left * 0.6))) return;
    buy(best.id, 1);
  }
}
function doColonize() {
  // v0.44 : plus de colonisation, un système découvert se bâtit directement (buyBuildings).
}

// Les commandes, réglées comme un joueur attentif (pièges vidés toutes les CHORE secondes).
const CHORE = +(process.argv[4] || 45);
let lastChore = 0;
function chores() {
  if (t - lastChore < CHORE) return; lastChore = t;
  // Réglages faits à la main toutes les CHORE secondes : fréquence sur le pic, bobines remises à l'équilibre.
  state.lfreq = S.laserPeak(state);
  if ((state.owned.catapulte || 0) > 0 && !state.traj.comp && state.traj.valid < CHORE + 2) { const b = S.trajBest(state); state.traj.rp = b.rp; state.traj.om = b.om; S.trajCompute(state, G.hasEffect('catfast'), b.q * 0.9); }
  for (let k = 0; k < 3; k++) S.setCoil(state, k, 0.5);
  const pr = S.partRates(state, hasTech);
  for (const b of ['accel', 'collune']) {
    const n = state.owned[b] || 0; if (!n) continue;
    const ok = S.RECIPES[b].filter((x) => (!x.tech || hasTech(x.tech)) && (!x.part || pr[x.part] >= x.use * n * 0.5 || state.part[x.part] > x.use * n * CHORE)).sort((x, y) => y.x - x.x)[0];
    if (ok && (b === 'accel' || state.supply.collune < 0.5 || ok.x > S.recipeOf(state, b).x * 1.3)) state.recipe[b] = ok.id;
  }
  const use = S.partUse(state);
  const want = S.PART_IDS.filter((k) => use[k] > 0).sort((a, b) => use[b] - use[a])[0];
  if (want && (want !== state.vac.want)) { const ids = S.PART_IDS.filter((k) => !S.PARTS[k].tech || hasTech(S.PARTS[k].tech)); V.vacAuto(state.vac, ids, want, 0.85); state.vfocus = want; }
  // Chercheurs : tout en théorie ; soutes : tout en régolithe.
  while (S.setCrew(state, 'theo', 1));
  while (S.setCargo(state, 'reg', 1, S.catSlots(state, G.hasEffect)));
  // Équipes : affectées aux automatisations recherchées, dans l'ordre de la liste.
  for (const t of AU.TASKS) if (G.hasEffect(t.eff) && !state.crews.includes(t.eff)) AU.toggleCrew(state, t.eff, G.hasEffect);
  // Puis des équipes en plus sur les modules qui ne suivent plus la cadence.
  for (let g = 0; g < 20; g++) { const e = G.MOD_EFFS.find((x) => G.hasEffect(x) && G.autoQ(x) < 1); if (!e || !AU.addCrew(state, e, G.hasEffect)) break; }
  G.invalidate();
  // Exploration : un joueur correct (richesse ×1,2, site trouvé une fois sur deux).
  for (const pid of Object.keys(state.survey)) G.finishSurvey(pid, { rich: 1.2, trait: Math.random() < 0.5 ? state.survey[pid].trait : null, q: 0.7 });
  // Chantier spatial, flottes, plan de la sphère, mégastructures.
  if (G.yardOpen() && state.phase >= 1) {
    const lv = SP.spLv(state), L = SP.SP_LV[lv + 1];
    if (L && state.am >= L.am && state.explored.length >= L.explored && SP.hasOre(state, L.ore) && (lv === 0 || L.am < state.am * 0.6)) { G.upgradeSp(state); mark(`  chantier spatial niveau ${SP.spLv(state)}`); }
    if (lv >= 2 && L && L.ore && !SP.hasOre(state, L.ore)) {} // les mineurs le ramènent (oreNeed)
    if (G.probeOpen('explo') && G.exploreTargets().length && !state.yard.queue.some((q) => q.k === 'explo') && state.yard.hangar.explo === 0) G.buildProbe('explo');
    while (state.yard.hangar.explo > 0 && G.exploreTargets().length) G.launchProbe('explo', G.exploreTargets().sort((a, b) => a.col - b.col)[0].id);
    for (const k of ['mine', 'build']) if (G.probeOpen(k) && !G.fleetFull(k) && G.probeCostOf(k).am < state.am * 0.3) G.buildProbe(k);
    // Plan : l'équateur en panneaux à éruption, le reste en continus (dessiné une fois la recherche faite).
    if (hasTech('t-dys') && !SP.plannedCount(state)) for (let i = 0; i < SP.NCELL; i++) SP.paint(state, i, Math.floor(i / SP.DW) === 3 ? 'e' : 'c');
    for (const k of ['inj', 'pole', 'ext']) {
      const M = SP.MEGA[k]; if (!hasTech(M.tech) || state.sp.mega[k] >= M.max) continue;
      const c = SP.megaCost(state, k);
      if (k !== 'inj' && c.am > state.am * 0.5) continue;
      if (!SP.hasOre(state, c.ore)) { if (!state.sp.order) state.sp.order = k; continue; }
      if (state.am >= c.am && SP.buyMega(state, k, G.hasEffect)) { G.invalidate(); if (state.sp.mega[k] === 1 || k === 'pole') mark(`  ${M.name} n° ${state.sp.mega[k]}`); }
    }
    for (const k of [8, 16, 32, 64, 112]) if (SP.builtCount(state) >= k && !seen.has('pl' + k)) { seen.add('pl' + k); mark(`  ${k} panneaux posés · ${state.sp.E.toFixed(0)} TW`); }
    if (state.sp.injE >= SP.INJ_GOAL && !seen.has('inj')) { seen.add('inj'); mark('  germe plein d\'énergie'); }
  }
}
const seen = new Set();
let lastLog = 0;
while (t < HMAX * 3600) {
  // clics
  let c = CPS * DT; while (c-- > 0) doClick();
  tick(DT); t += DT;
  pickResearch(); buyTiers(); chores(); doColonize(); buyBuildings();
  for (const b of BUILDINGS) if (state.owned[b.id] > 0 && !seen.has(b.id)) { seen.add(b.id); mark(`1re ${b.name}${b.planet ? ` (${b.planet})` : ''}`); }
  for (const x of ALL_TECHS) if (hasTech(x.id) && !seen.has(x.id)) { seen.add(x.id); if (process.env.ALLT || x.unlock || x.id === 'w-germe' || x.effect === 'auto0' || x.effect === 'auto1') mark(`  recherche ${x.name}`); }
  const info = phaseInfo();
  if (info.ready) {
    const ph = state.phase;
    if (expand()) mark(state.wormOpen ? '=== TROU DE VER OUVERT (fin de l\'alpha)' : `=== PHASE ${ph + 2} atteinte`);
    if (process.env.P1 && state.phase >= 1) break;
    if (state.wormOpen) break;
  }
  if (state.explored.length && !seen.has('ex' + state.explored.length)) { seen.add('ex' + state.explored.length); mark(`  exploré ${state.explored[state.explored.length - 1]}`); }
  if (t - lastLog >= (process.env.P1 ? 600 : 1800)) { lastLog = t; console.log(`${fmtT(t).padStart(8)}  … prod ${sci(rate())} · PR ${sci(state.rp)} · techs ${state.techs.length}/${ALL_TECHS.length}, vitesse recherche ×${researchSpeed().toFixed(2)}, colonies ${state.colonies.length}, sphère ${state.owned.dyson}, chantier ${state.sp.lv}, E ${state.sp.E.toFixed(0)} TW, méga ${JSON.stringify(state.sp.mega)}, germe ${Math.round(state.sp.injE)}, mineurs ${state.sp.miners.length} constr ${state.sp.builders.length}, minerais ${Object.entries(state.ore).map(([k, v]) => k + ' ' + Math.round(v)).join(' ')}`); }
}
if (process.env.DBG) console.log(["t-dys","e-ext","e-pole","e-relais","w-germe","au-systeme"].map((id) => id + ":" + techStatus(T[id])).join(" "), JSON.stringify(state.res), state.rq, state.sp.order, JSON.stringify(state.ore), JSON.stringify(state.sp.mega), state.am.toExponential(2), state.sp.miners.map((m) => m.st).join(","));
console.log(`\nFin à ${fmtT(t)} · recherches ${state.techs.length}/${ALL_TECHS.length} · paliers ${state.ups.length}`);

// DUMP=fichier.json : enregistre l'état de fin comme une sauvegarde (partie d'essai, voir tools/instance.sh).
if (process.env.DUMP) {
  const F = await import('../src/feats.js');
  const GD = await import('../src/guide.js');
  const fs = await import('node:fs');
  F.checkFeats();
  // Le guide : tout ce qui précède la phase atteinte a été vu.
  const stop = state.phase >= 1 ? GD.GUIDE_STEPS.findIndex((x) => x.id === 'yard') : GD.GUIDE_STEPS.length;
  state.guide = { done: GD.GUIDE_STEPS.slice(0, stop).map((x) => x.id), v: { inst: true }, off: false };
  state.arrive = state.phase >= 1 ? 1 : 0;
  state.view = 'planet';
  fs.writeFileSync(process.env.DUMP, JSON.stringify(state));
  console.log(`Partie enregistrée : ${process.env.DUMP} (${state.ach.length} hauts faits)`);
}
