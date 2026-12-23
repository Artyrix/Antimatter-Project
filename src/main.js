import { state, load, save, tick, doClick, DEV, invalidate, tierOf, hasEffect, rate, hasTech, wormGrow, netRate, T, refunded } from './game.js';
import { PHASES } from './data.js';
import { BUILDINGS } from './data.js';
import * as Scene from './scene.js';
import * as UI from './ui.js';
import * as Sfx from './audio.js';
import * as Music from './music.js';
import { initMobile } from './mobile.js';
import { cellProg , FL_LEN } from './space.js';

Sfx.init();
Music.init(Sfx.getPrefs());

const offline = load();

function changeView(v) {
  state.view = v;
  Scene.setView(v); // même si on y est déjà : la vue se recentre
  UI.setTab();
}
// Nombre d'installations par planète, pour la scène.
function planetCounts() {
  const out = {};
  for (const b of BUILDINGS) if (b.planet) out[b.planet] = (out[b.planet] || 0) + state.owned[b.id];
  for (const id of state.colonies) out[id] = Math.max(1, out[id] || 0);
  return out;
}

let astSeen = 0;
Scene.init(document.getElementById('scene'), {
  onView: (v) => changeView(v),
  onGlide: (v) => { state.view = v; UI.setTab(); },
  onPage: (p) => UI.openPage(p),
  onClick: (x, y) => { Sfx.click(); UI.floatText(x, y, doClick()); },
  asteroid: {
    alert: (secs, km) => {
      UI.asteroidAlert();
      // Annonce seulement les premières fois : ensuite l'alerte à l'écran suffit.
      if ((astSeen = astSeen + 1) <= 3) UI.toast(`<b>Astéroïde détecté</b><br>Passage dans ${secs} s à ${km.toLocaleString('fr-FR')} km : cliquez dessus pour le capturer.`, 8, 'event');
    },
    capture: (manual, x, y) => UI.asteroidReward(manual, x, y),
    chance: () => UI.captureChance(),
    freq: () => (hasEffect('radar') ? 0.5 : 1),
  },
});
Scene.setView(state.view, true);
Scene.setSelect((id) => UI.selectSystem(id));

// Debug : la porte spatiale entièrement construite et chargée, pour la voir sans jouer la phase III.
// Debug : voir le germe à différentes tailles, l'implosion et le trou de ver ouvert, sans jouer la phase III.
let dbgWorm = null;
UI.init({
  onTree: (open) => Scene.setPaused(open),
  bodyOnScreen: Scene.bodyOnScreen,
  sky: { start: Scene.skyStart, finish: Scene.skyFinish },
  onView: (v) => changeView(v),
  onGlide: (v) => { state.view = v; UI.setTab(); },
  debugGate: (k) => {
    const g = [0.15, 0.55, 1, 1][k];
    if (k !== 4) dbgWorm = { on: true, grow: g, power: k === 0 ? 0.2 : 0.8, stab: [3, 6, 12, 12][k], open: k === 3, instant: k === 3 };
    if (k === 2) setTimeout(() => { dbgWorm = { ...dbgWorm, open: true, instant: false }; }, 2500); // laisse voir le germe, puis l'implosion
    if (k === 4) { dbgWorm = { ...(dbgWorm && !dbgWorm.open ? dbgWorm : { on: true, grow: 1, power: 0.8, stab: 12 }), open: true, instant: false }; changeView('porte'); return; }
    changeView('porte');
  },
  onExpand: () => {
    if (state.wormOpen) {
      // Le germe implose : on regarde, puis vient le message de fin de l'alpha.
      state.view = 'porte'; Scene.setView('porte'); UI.setTab(); save();
      setTimeout(() => UI.alphaEnd(), 17000);
      return;
    }
    if (state.phase >= 2) {
      UI.phasePopup(2, 'Le système entier travaille pour vous, et chaque monde reste à faire grandir. Au-delà de Ferrum, le germe de trou de ver est né : il grossit avec votre stock d\'antimatière. Construisez l\'anneau, recherchez la suite au bout de la branche de l\'étoile.');
      state.view = 'porte'; Scene.setView('porte'); UI.setTab(); save();
      return;
    }
    arriveP2();
  },
});
function arriveP2() {
  UI.phasePopup(1, 'Le système solaire s\'ouvre à vous. Berceau et la Lune continuent de produire et restent à développer : leurs méthodes nourrissent désormais celles du système. Chaque planète est un système planétaire à développer comme Berceau : envoyez-y une sonde d\'exploration, puis bâtissez-y directement depuis la fenêtre Production, système par système, sans quitter cette vue.');
  state.view = 'system'; Scene.setView('system'); UI.setTab(); save();
}
// Partie d'essai qui vient de franchir une phase (tools/charger.html) : on rejoue l'arrivée.
if (state.arrive === 1) { delete state.arrive; setTimeout(arriveP2, 600); }
UI.offlineReport(offline);
if (refunded) setTimeout(() => UI.toast(`<b>La forge est retirée</b><br>Vos matières et artefacts sont remboursés en minerais raffinés : ${refunded.metal} t de métal, ${refunded.rare} t de terres rares, ${refunded.glace} t de glace.`, 12), 2500);

// Sondes pour la scène : chacune a son couloir (lane) ; p va de 0 (au chantier) à 1 (à destination).
const ORE_ANG = { metal: 0.3, sil: 1.9, rare: 3.5, glace: 5.0 }; // un secteur de la ceinture par minerai
function flights3d() {
  // L'économie avance par pas de 0,1 s : on prolonge l'avancement jusqu'à l'instant de l'image (vol fluide).
  const since = Math.min(0.15, (Date.now() - lastEco) / 1000);
  const prog = (o) => (o.dur ? Math.max(0, Math.min(1, 1 - (o.left - since) / o.dur)) : 1);
  const out = state.yard.flights.map((f, i) => ({ k: 'explo', from: 'yard', to: f.to, p: prog(f), lane: 150 + i }));
  if (!state.sp) return out;
  state.sp.miners.forEach((m, i) => {
    if (m.st === 'dock' || m.st === 'wait' || m.st === 'unload' || !m.ore || !m.rock) { out.push({ k: 'mine', from: 'yard', dock: true, lane: i, p: 0 }); return; }
    const f = { k: 'mine', from: 'yard', rock: m.rock, lane: i };
    if (m.st === 'go') out.push({ ...f, p: prog(m) });
    else if (m.st === 'mine') out.push({ ...f, p: 1, hold: true });
    else out.push({ ...f, p: 1 - prog(m), back: true });
  });
  state.sp.builders.forEach((b, i) => {
    const cell = b.st === 'back' ? b.last : b.cells && b.cells[0];
    if (b.st === 'dock' || b.st === 'load' || cell == null) { out.push({ k: 'dyson', from: 'yard', dock: true, lane: 100 + i, p: 0 }); return; }
    const f = { k: 'dyson', from: 'yard', cell, slot: b.st === 'back' ? b.lastSlot : b.slot, lane: 100 + i };
    if (b.st === 'go') out.push({ ...f, p: prog(b) });
    else if (b.st === 'hop' && b.from) out.push({ ...f, fromCell: b.from.i, fromSlot: b.from.slot, p: prog(b) }); // d'une tuile à la suivante
    else if (b.st === 'build') out.push({ ...f, p: 1, hold: true, work: b.slot ?? 0 });
    else out.push({ ...f, p: 1 - prog(b), back: true });
  });
  return out;
}

let last = performance.now();
let lastUi = 0, lastSave = Date.now();
function frame(now) {
  // L'image suivante est demandée d'abord : une erreur dans une image ne peut plus figer le jeu.
  requestAnimationFrame(frame);
  try { step(now); } catch (err) { console.error(err); (window.__errors = window.__errors || []).push(String(err && err.stack || err)); }
}
function step(now) {
  const gap = now - last;
  const dt = Math.max(0, Math.min(0.1, gap / 1000));
  last = now;
  const p0 = performance.now();
  Scene.setNav({ sys: state.phase >= 1, gal: false }); // alpha : pas de galaxie
  Scene.update(dt, state.owned, { laserTier: tierOf('laser'), lfreq: state.lfreq, accelTier: tierOf('accel'), tiers: { collune: tierOf('collune'), catapulte: tierOf('catapulte') }, planets: planetCounts(), colonies: state.colonies,
    worm: dbgWorm || { on: state.phase >= 1 && hasTech('w-germe'), grow: wormGrow(), power: 1 - Math.exp(-state.owned.cond / 25),
      stab: state.owned.gate, open: !!state.wormOpen, feed: state.phase >= 2 && !state.wormOpen ? wormGrow() : 0 },
    moisson: state.owned['colosse-moisson'], mega: state.sp ? state.sp.mega : null, flights: flights3d(), sphere: state.sp ? { plan: state.sp.plan, built: state.sp.built, prog: cellProg(state), gone: state.sp.gone, now: state.playTime || 0, flare: state.sp.fl.left > 0 ? Math.max(0.001, 1 - state.sp.fl.left / FL_LEN) : 0, flareN: state.sp.fl.n || 0 } : null, spLv: state.sp ? state.sp.lv : 0 });
  UI.skyFrame(Scene.skyInfo());
  const sa = Scene.sunAudio();
  Sfx.sunRoar(sa.near);
  Sfx.weld(sa.weld);
  for (const e of sa.events) Sfx.sunFlare(sa.near);
  const wa = Scene.wormAudio();
  Sfx.rumble(wa.near * wa.level);
  for (const e of wa.events) {
    if (e.type === 'zap') Sfx.zap(e.size, wa.near);
    else if (e.type === 'riser') Sfx.riser(wa.near);
    else if (e.type === 'suck') Sfx.suck(wa.near);
    else if (e.type === 'ouvre') Sfx.ouvre(wa.near);
    else if (e.type === 'boom') Sfx.boom(wa.near);
  }
  // Compteur : valeur prédite entre deux pas d'économie, pour qu'il défile à chaque image.
  { const net = netRate(); UI.counter(state.am + net * Math.max(0, Math.min(0.2, (Date.now() - lastEco) / 1000)), net); }
  const p1 = performance.now();
  if (now - lastUi > 100) { lastUi = now; UI.refresh(); Sfx.update(state.owned.laser, rate()); }
  const p2 = performance.now();
  // Sonde de blocages : toute image anormalement longue est notée (console : __perf).
  if (gap > 250 || p2 - p0 > 120) {
    const e = { t: Math.round(now / 1000), gap: Math.round(gap), scene: Math.round(p1 - p0), ui: Math.round(p2 - p1), view: state.view };
    (window.__perf = window.__perf || []).push(e);
    if (window.__perf.length > 50) window.__perf.shift();
    if (DEV) console.warn('image longue', JSON.stringify(e));
  }
}
initMobile();
requestAnimationFrame(frame);
// Page d'essai du trou de ver : sa fenêtre de réglage.
if (new URLSearchParams(location.search).has('trou') && location.hash === '#slot-trou') import('./debugtrou.js').then((m) => {
  m.installer({ regler: (w) => { dbgWorm = w; }, vue: () => changeView('porte'), gate: Scene._debug().gate, toile: Scene._debug().renderer.domElement });
  state.view = 'porte'; Scene.setView('porte', true);
});

// L'économie avance en temps réel, même si l'onglet est en arrière-plan.
let lastEco = Date.now();
setInterval(() => {
  const now = Date.now();
  tick((now - lastEco) / 1000);
  lastEco = now;
  if (now - lastSave > 10000) { save(); lastSave = now; }
}, 100);
window.addEventListener('beforeunload', save);

// Outils de test : ouvrir la page avec #dev (partie séparée, jamais la vraie sauvegarde).
if (DEV) {
  window.dev = {
    state,
    give(n) { state.am += n; state.total += n; },
    all(n = 10) { for (const k in state.owned) state.owned[k] += n; invalidate(); },
    view: (v) => { state.view = v; Scene.setView(v); },
    scene: Scene._debug,
    follow: Scene._follow,
    sky: (id) => UI.devSky(id),
    cards: () => Object.values(T).map((t) => { try { const i = UI.techInfo(t); return i.gains.length ? null : t.id + ":vide"; } catch (e) { return t.id + ":" + e.message; } }).filter(Boolean),
  };
}
