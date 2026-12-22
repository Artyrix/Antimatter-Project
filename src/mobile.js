// Téléphone : plein écran, écran « tournez le téléphone », boutons de niveau de la vue 3D.
import * as Scene from './scene.js';

const $ = (s) => document.querySelector(s);
const html = document.documentElement;

function fsOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
async function toggleFs() {
  try {
    if (fsOn()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const el = document.documentElement;
    await (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch { /* refusé par le navigateur : rien à faire */ }
}
const fsSync = () => { html.classList.toggle('fs', fsOn()); const b = $('#fs-btn'); if (b) b.title = fsOn() ? 'Quitter le plein écran' : 'Plein écran'; };

export function initMobile() {
  const canFs = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  for (const id of ['#fs-btn', '#turn-fs']) { const b = $(id); if (!b) continue; if (!canFs) b.hidden = true; else b.addEventListener('click', toggleFs); }
  document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync); fsSync();
  // Pas de menu contextuel ni de loupe sur un appui long.
  document.addEventListener('contextmenu', (e) => { if (html.classList.contains('phone')) e.preventDefault(); });
  // Boutons de niveau (remplacent la molette au bout du zoom).
  $('#tnav-up').addEventListener('click', () => Scene.navStep(1));
  $('#tnav-dn').addEventListener('click', () => Scene.navStep(-1));
  let sig = '';
  setInterval(() => {
    const t = Scene.navTargets(), open = document.body.classList.contains('tree-open');
    const s = `${open}|${t.up}|${t.down}`;
    if (s === sig) return; sig = s;
    const nav = $('#tnav');
    nav.hidden = open || (!t.up && !t.down);
    $('#tnav-up').hidden = !t.up; $('#tnav-up span').textContent = t.upName || '';
    $('#tnav-dn').hidden = !t.down; $('#tnav-dn span').textContent = t.downName || '';
  }, 250);
}
