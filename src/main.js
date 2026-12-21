import { state, load, save, tick, doClick, DEV, invalidate } from './game.js';
import * as Scene from './scene.js';
import * as UI from './ui.js';

const offline = load();

Scene.init(document.getElementById('scene'), {
  onClick: (x, y) => UI.floatText(x, y, doClick()),
});
Scene.setView(state.view, true);

UI.init({
  onView: (v) => {
    if (v === state.view) return;
    state.view = v;
    Scene.setView(v);
    UI.setTab(v === 'system' ? 1 : 0);
  },
  onExpand: () => {
    state.view = 'system';
    Scene.setView('system');
    UI.setTab(1);
    UI.banner('Système solaire', 'Toute l\'énergie de l\'étoile est désormais à portée.');
    save();
  },
});
if (state.phase >= 1 && state.view === 'system') UI.setTab(1);
UI.offlineReport(offline);

let last = performance.now();
let lastUi = 0, lastSave = Date.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  Scene.update(dt, state.owned);
  if (now - lastUi > 100) { lastUi = now; UI.refresh(); UI.updateAnomaly(); }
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
