import { state, load, save, tick, doClick, DEV, invalidate, tierOf, hasEffect, rate } from './game.js';
import { BUILDINGS, GATE_SEGMENTS } from './data.js';
import * as Scene from './scene.js';
import * as UI from './ui.js';
import * as Sfx from './audio.js';
import * as Music from './music.js';

Sfx.init();
Music.init(Sfx.getPrefs());

const offline = load();

function changeView(v) {
  if (v === state.view) return;
  state.view = v;
  Scene.setView(v);
  UI.setTab();
}
// Nombre d'installations par planète, pour la scène.
function planetCounts() {
  const out = {};
  for (const b of BUILDINGS) if (b.planet) out[b.planet] = (out[b.planet] || 0) + state.owned[b.id];
  for (const id of state.colonies) out[id] = Math.max(1, out[id] || 0);
  return out;
}

Scene.init(document.getElementById('scene'), {
  onView: (v) => changeView(v),
  onClick: (x, y) => { Sfx.click(); UI.floatText(x, y, doClick()); },
  asteroid: {
    alert: (secs, km) => {
      UI.asteroidAlert();
      UI.toast(`<b>Astéroïde détecté</b><br>Trajectoire calculée : passage au plus près dans ${secs} s, à ${km.toLocaleString('fr-FR')} km d'altitude. Il passe vite : cliquez dessus pour le capturer.`, 8);
    },
    capture: (manual, x, y) => UI.asteroidReward(manual, x, y),
    chance: () => UI.captureChance(),
    freq: () => (hasEffect('radar') ? 0.5 : 1),
  },
});
Scene.setView(state.view, true);

// Debug : la porte spatiale entièrement construite et chargée, pour la voir sans jouer la phase III.
let debugGate = false, gateVariant = null;
UI.init({
  onView: (v) => changeView(v),
  debugGate: (k) => { debugGate = true; gateVariant = k; changeView('porte'); },
  onExpand: () => {
    if (state.phase >= 2) {
      UI.phasePopup(2, 'Le système entier travaille pour vous. Il est temps de bâtir une porte : six anneaux géants, au-delà de Ferrum, chargés jusqu\'à ce que l\'espace cède. Elle apparaît sur la carte du système.');
      state.view = 'porte';
      Scene.setView('porte');
      UI.setTab();
      save();
      return;
    }
    UI.phasePopup(1, 'Berceau est achevé : sa production continue, mais tout se joue maintenant dans le système. Recherchez une branche de l\'arbre, puis cliquez une planète pour la coloniser.');
    state.view = 'system';
    Scene.setView('system');
    UI.setTab();
    save();
  },
});
UI.offlineReport(offline);

let last = performance.now();
let lastUi = 0, lastSave = Date.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  Scene.update(dt, state.owned, { laserTier: tierOf('laser'), accelTier: tierOf('accel'), tiers: { collune: tierOf('collune'), catapulte: tierOf('catapulte') }, planets: planetCounts(), colonies: state.colonies,
    gate: debugGate ? 1 : Math.min(1, state.owned.gate / GATE_SEGMENTS), gatePower: debugGate ? 1 : 1 - Math.exp(-state.owned.cond / 25),
    gateOn: debugGate || state.phase >= 2, gateVariant,
    moisson: state.owned['colosse-moisson'] });
  if (now - lastUi > 100) { lastUi = now; UI.refresh(); Sfx.update(state.owned.laser, rate()); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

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
  };
}
