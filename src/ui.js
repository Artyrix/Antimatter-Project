// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, ROMAN, TECHS, LANES, SYS_TECHS, SYS_LANES, PLANETS, PTYPES, FEEDS, TYPE_FEEDS, ALL_TECHS, CATS } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, nextTier, buyUpgrade, tierOf,
  phaseInfo, expand, netRate, invalidate, researchTime, researchSpeed, researchProgress, cancelResearch, addBuff, reset, save, DEV, T, techStatus, research, hasEffect, hasTech,
  PL, colonized, canColonizeType, colonize, planetRate, homeRate, doctrine, available, maxAfford, canAuto,
  queueMax, enqueue, dequeue, PHASE_GATES, critMass, growth,
  AUTO, autoOn, rateBase, fondOpen, placeSeed, MOD_EFFS, PER_CREW, autoLevel, crewsOn, autoLoad, autoNeed, autoQ, events as gameEvents, beltOpen, drillHold, surveyClick, endSurvey, yardOpen, yardLv, yardSites, upgradeYard, yardUpCost, probeCostOf, probeOpen, buildProbe, exploreTargets, launchProbe,
} from './game.js';
import { startAtoms } from './atoms.js';
import { worldXY, shot, shotFactor } from './orbits.js';
import { GUIDE_STEPS, PAGE_NAME } from './guide.js';
import { TASKS, crewTotal, crewFree, toggleCrew, addCrew, removeCrew, PLUS } from './automation.js';
import { chamber, spectrum, waveFreqs, vacShares } from './vacuum.js';
import { PIECES, PIECE_IDS, T_ROOM, T_MAX, POUR_WIN, SET_T, QUENCH_ICE, QUENCH_DT, CARGO_LEG, inBand, targetT, pour, quench } from './foundry.js';
import { DW, DH, NCELL, CELL, REPAIR_METAL, neigh, isFlare, cellValue, gainAt, bestCell, dysonMult, place as dyPlace, repair as dyRepair } from './dyson.js';
import { GW, GH, around, hazAround, traitOf, HAZ_COST } from './survey.js';
import { partCap, sysMult, nAll, cargoFleet, cargosOwned } from './systems.js';
import { PARTS, PART_IDS, RECIPES, PROBES, recipeOf, partRates, partUse, yardSpeed, YARD_MAX, YARD_QMAX, flightTime,
  laserPeak, laserMult, absorb, LASER_W, coilImb, coilMult, coilQ, coilCenter, COIL_OK, accPhi, accW, accMult, ACC_ZW, ACC_W0, ACC_MISS, hitPackets, setCoil, CARGO, catSlots, setCargo, ICE_D,
  CREW, crewMax, crewUsed, setCrew, obsMult, campMult, labSpeed, TRAJ, moonAng, zoneAng, trajOrbit, trajQuality, trajMult, trajCompute, mineFleet, minesOwned, STAGES, STAGE_MISS, stageCursor, placeStage } from './systems.js';
import { duration, fmt, am, pr, unitOf, fmtLive, liveDecimals } from './format.js';
import * as Sfx from './audio.js';
import { makeFloat } from './float.js';
import { FEATS, FEAT_CATS, checkFeats } from './feats.js';
import { currentObjectives } from './objectives.js';
import { ORE, ORE_IDS, BAY, CONT, YARD_SLOTS, REF_Q, REF_T, BELT_FLIGHT, GANGUE, W_GANGUE, RARE_USE, ICE_USE, greenOf, launchMine, recallMine, sepYield, bestCut, feedRefinery, yardMetal } from './belt.js';
import * as Music from './music.js';

const $ = (s) => document.querySelector(s);
let qty = 1, listSig = '';
let cb = {};

export function init(callbacks) {
  cb = callbacks;
  $('#version').textContent = `v${VERSION}`;
  // Réglage du son (bas par défaut, mémorisé).
  const pr = Sfx.getPrefs();
  // Fenêtre Paramètres : volume général, effets, environnement, musique.
  const opts = $('#opts');
  makeFloat(opts, 'opts', { at: 'center' });
  for (const inp of opts.querySelectorAll('input[data-k]')) {
    const k = inp.dataset.k, out = inp.nextElementSibling;
    inp.value = Math.round(pr[k] * 100); out.textContent = `${inp.value} %`;
    inp.addEventListener('input', () => {
      const v = inp.value / 100; out.textContent = `${inp.value} %`;
      Sfx.setLevel(k, v);
      if (k === 'vol') Music.setVolume(v);
      if (k === 'music') Music.setLevel(v);
      Sfx.setMuted(false); Music.setMuted(false); $('#mute').classList.remove('off');
    });
  }
  $('#opt-btn').addEventListener('click', () => { opts.hidden = !opts.hidden; Sfx.tick(); });
  opts.querySelector('.fw-x').addEventListener('click', () => { opts.hidden = true; Sfx.tick(); });
  $('#mute').addEventListener('click', () => {
    const m = !$('#mute').classList.contains('off');
    Sfx.setMuted(m); Music.setMuted(m);
    $('#mute').classList.toggle('off', m);
  });

  bindProd();
  // Pages entières : un bouton du menu de gauche ouvre sa page ; « Scène » (ou Échap) revient à la 3D.
  $('#scene-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(null); });
  $('#feat-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'feats' ? null : 'feats'); });
  $('#belt-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'belt' ? null : 'belt'); });
  $('#fond-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'fond' ? null : 'fond'); });
  $('#inst-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'inst' ? null : 'inst'); });
  $('#yard-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'yard' ? null : 'yard'); });
  $('#inst').addEventListener('click', onInstClick);
  // Catapulte : on attrape la trajectoire et on la tire.
  document.addEventListener('pointerdown', (e) => { const cv = e.button === 0 && e.target.closest('canvas[data-pcv="catapulte"]'); if (!cv) return; catDrag = cv; cv.setPointerCapture(e.pointerId); catPick(cv, e); e.preventDefault(); });
  document.addEventListener('pointermove', (e) => { if (catDrag) catPick(catDrag, e); });
  document.addEventListener('pointerup', () => { if (catDrag) { catDrag = null; save(); } });
  // Collision au moment de l'appui (pas au relâchement) : le timing est au plus juste.
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.target.closest('[data-hit]')) return;
    const ph0 = accPhi(state, accEx()), r0 = hitPackets(state, accEx());
    if (r0 === 'hit') { reacts.push(Math.round((ACC_ZW - ph0) / accW(state) * 1000)); if (reacts.length > 10) reacts.shift(); }
    if (r0 === 'hit') Sfx.capture(); else Sfx.tick();
    invalidate();
  });
  const instInput = (e) => {
    const t = e.target;
    if (t.dataset.freq) state.lfreq = +t.value;
    else if (t.dataset.coil) { setCoil(state, +t.dataset.coil, +t.value); state.coilFix = (state.coilFix || 0) + 1; }
    else if (t.dataset.wave) state.vac.s[+t.dataset.wave] = +t.value;
    else return;
    invalidate();
  };
  $('#inst').addEventListener('input', instInput);
  $('#pins').addEventListener('input', instInput);
  $('#pins').addEventListener('click', onPinClick);
  $('#ft-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-fcat]'); if (!b) return; featCat = b.dataset.fcat; Sfx.tick(); renderFeats(); });
  $('#pins').addEventListener('pointerdown', (e) => { if (e.target.matches('input[type=range]')) instDrag = e.target; });
  $('#inst').addEventListener('pointerdown', (e) => { if (e.target.matches('input[type=range]')) instDrag = e.target; });
  window.addEventListener('pointerup', () => { if (instDrag) { if (instDrag.dataset.wave != null) { state.vac.n = (state.vac.n || 0) + 1; const r0 = vacNow(); logPush('vide', `Réglage · ${vIds().map((k) => `${PARTS[k].icon} ${Math.round(r0.sh[k] * 100)} %`).join(' · ')} · énergie ${Math.round(r0.eff * 100)} %`); } instDrag = null; save(); } });
  startAtoms();
  $('#yard').addEventListener('click', onYardClick);
  $('#yard').addEventListener('input', (e) => { const k = e.target.dataset.shot; if (k === 'a') shotA = +e.target.value; else if (k === 'p') shotP = +e.target.value; else if (k === 'c') shotC = +e.target.value; });
  $('#sys-btn').addEventListener('click', (e) => { e.stopPropagation(); openPage(page === 'sys' ? null : 'sys'); });
  $('#syst').addEventListener('click', onSysClick);
  $('#syst').addEventListener('pointerdown', sysMapClick);
  $('#topore').addEventListener('click', (e) => { e.stopPropagation(); openPage(beltOpen() ? 'belt' : 'inst'); });
  $('#toppart').addEventListener('click', (e) => { const p = e.target.closest('[data-page]'); if (p) { e.stopPropagation(); openPage(p.dataset.page); } });
  initBelt();
  initFond();
  document.addEventListener('click', onAutoBlockClick, true);
  initGuide();
  $('#inst').addEventListener('pointermove', (e) => { const cv = instTab === 'dyson' && e.target.closest('#md-cv'); const h = cv ? dyPick(cv, e) : null; if (h !== dyHover) dyHover = h; });
  $('#inst').addEventListener('pointerdown', (e) => {
    const cv = instTab === 'dyson' && e.target.closest('#md-cv'); if (!cv) return;
    const i = dyPick(cv, e); if (i == null) return;
    const c = state.dyson.cells[i];
    if (c === CELL.EMPTY) { if (!state.dyson.pend) { toast('Aucune sonde à poser : fabriquez-en au chantier stellaire et lancez-les vers l\'étoile.', 3, 'error'); return; } if (!dyPlace(state, i)) { toast(`Une case d'éruption ne tient qu'avec un <b>collecteur</b> ${PIECES.col.icon} de la fonderie orbitale.`, 4, 'error'); return; } Sfx.buy(3); }
    else if (c === CELL.DMG) { if (!dyRepair(state, i)) { toast(`Il faut ${REPAIR_METAL} t de métal pour réparer (ceinture d'astéroïdes).`, 3, 'error'); return; } Sfx.upgrade(); }
    else return;
    invalidate(); instSig = ''; save();
  });
  $('#skyhit').addEventListener('click', clickEvent);
  $('#ob-list').addEventListener('click', (e) => { const b = e.target.closest('[data-ob]'); if (b) goObjective(objShown[+b.dataset.ob]); });
  $('#skyedge').addEventListener('click', clickEvent);
  // Arbre de recherche : fenêtre libre. Échap ou un clic ailleurs la ferme.
  $('#tree-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleTree(); });
  $('#rt-cardx').addEventListener('click', () => { pickTech = null; cardSig = ''; treeSig = ''; Sfx.tick(); refresh(true); });
  makeFloat($('#rwin'), 'rwin', { at: 'left' });
  $('#rwin').addEventListener('click', (e) => {
    const u = e.target.closest('[data-unq]');
    if (u) { dequeue(u.dataset.unq); Sfx.tick(); refresh(); return; }
    if (e.target.closest('#rw-x')) { if (cancelResearch()) { Sfx.tick(); toast('Recherche annulée : les points sont rendus.', 4, 'info'); refresh(); } return; }
    if (e.target.closest('.fw-body')) toggleTree(true);
  });
  window.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 't' || e.key === 'T') toggleTree();
    else if (e.key === 'Escape' && page) openPage(null);
  });
  // Glisser pour se déplacer, molette pour zoomer (autour du pointeur).
  let drag = null;
  // Deux doigts : pincer pour zoomer autour du milieu des doigts.
  const tp = new Map(); let pin = null;
  const zoomAt = (mx, my, z1) => { const z0 = treeView.z; z1 = Math.max(0.55, Math.min(1.6, z1)); treeView.x = mx - (mx - treeView.x) * (z1 / z0); treeView.y = my - (my - treeView.y) * (z1 / z0); treeView.z = z1; applyTreeView(); };
  const pinState = () => { const [a, b] = [...tp.values()]; const r = $('#rt-grid').getBoundingClientRect(); return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2 - r.left, my: (a[1] + b[1]) / 2 - r.top }; };
  $('#rt-grid').addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') { tp.set(e.pointerId, [e.clientX, e.clientY]); if (tp.size === 2) { pin = { ...pinState(), z: treeView.z }; drag = { moved: true, x: 0, y: 0, vx: 0, vy: 0, pinch: true }; return; } }
    drag = { x: e.clientX, y: e.clientY, vx: treeView.x, vy: treeView.y, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (tp.has(e.pointerId)) { tp.set(e.pointerId, [e.clientX, e.clientY]); if (pin && tp.size === 2) { const q = pinState(); zoomAt(q.mx, q.my, pin.z * q.d / pin.d); return; } }
    if (!drag || drag.pinch) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) { treeView.x = drag.vx + dx; treeView.y = drag.vy + dy; applyTreeView(); $('#rt-grid').classList.add('dragging'); }
  });
  const tpUp = (e) => { tp.delete(e.pointerId); if (tp.size < 2) pin = null; };
  window.addEventListener('pointercancel', (e) => { tpUp(e); drag = null; });
  window.addEventListener('pointerup', (e) => { tpUp(e); if (drag && drag.pinch && tp.size) return; setTimeout(() => { drag = null; }, 0); $('#rt-grid').classList.remove('dragging'); });
  $('#rt-grid').addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = $('#rt-grid').getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const z0 = treeView.z, z1 = Math.max(0.55, Math.min(1.6, z0 * Math.exp(-e.deltaY * 0.0015)));
    treeView.x = mx - (mx - treeView.x) * (z1 / z0);
    treeView.y = my - (my - treeView.y) * (z1 / z0);
    treeView.z = z1;
    applyTreeView();
  }, { passive: false });
  $('#rt-grid').addEventListener('click', (e) => {
    if (drag && drag.moved) return;
    const n = e.target.closest('.rn[data-id]');
    if (n) { pickTech = n.dataset.id; $('#rt-cardw').hidden = false; Sfx.tick(); cardSig = ''; treeSig = ''; refresh(true); }
  });
  $('#rt-trees').addEventListener('click', (e) => { const b = e.target.closest('[data-tree]'); if (!b) return; e.stopPropagation(); setTree(+b.dataset.tree); pickTech = null; Sfx.tick(); refresh(true); });
  $('#rt-card').addEventListener('click', (e) => {
    const br = e.target.closest('[data-br]'), gl = e.target.closest('[data-goal]');
    if (br || gl) {
      const { ALL, P } = treeLayout();
      let ts;
      if (gl) { ts = [T[gl.dataset.goal]]; pickTech = gl.dataset.goal; cardSig = ''; treeSig = ''; }
      else ts = ALL.filter((t) => t.cat === br.dataset.br);
      const ps = ts.map((t) => P.get(t.id));
      centerTree(ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length);
      Sfx.tick(); refresh(true); return;
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'go' && T[pickTech].need && rate() < T[pickTech].need) toast(`Il faut produire au moins <b>${fmt(T[pickTech].need)} AM/s</b> pour lancer cette recherche.`, 3, 'warn');
    else if (b.dataset.act === 'go' && research(pickTech)) { Sfx.upgrade(); }
    else if (b.dataset.act === 'cancel' && cancelResearch()) Sfx.tick();
    else if (b.dataset.act === 'queue' && enqueue(pickTech)) Sfx.tick();
    else if (b.dataset.act === 'unqueue') { dequeue(pickTech); Sfx.tick(); }
    cardSig = ''; treeSig = ''; refresh(true);
  });
  window.addEventListener('resize', () => { treeView = null; });
  $('#expand').addEventListener('click', () => {
    if (state.wormOpen) { alphaEnd(); return; }
    if (phaseInfo().gate === 'seed') { if (placeSeed()) { Sfx.unlock(true); toast('<b>Germe posé</b><br>Il grossit près de l\'étoile. Remplissez la jauge de masse critique pour ouvrir le passage vers le trou de ver.', 8, 'unlock'); save(); refresh(true); } return; }
    if (expand()) { cb.onExpand(); refresh(true); }
  });
  $('#more').addEventListener('click', (e) => { e.stopPropagation(); $('#more-menu').hidden = !$('#more-menu').hidden; });
  window.addEventListener('click', () => { $('#more-menu').hidden = true; });
  document.querySelectorAll('#dbg-gate button').forEach((b) => b.addEventListener('click', () => cb.debugGate(+b.dataset.k)));
  $('#reset').addEventListener('click', () => {
    if (confirm('Effacer complètement la partie ?')) { reset(); location.reload(); }
  });
  $('#modal').addEventListener('click', (e) => { if (e.target.closest('.cta')) closeModal(); });
  window.addEventListener('keydown', (e) => { if (!$('#modal').hidden && (e.key === 'Enter' || e.key === 'Escape')) closeModal(); });

  // Une partie reprise ne rejoue pas les pop-up des méthodes déjà en service.
  for (const b of BUILDINGS) if (state.owned[b.id] > 0 && !state.seen.includes(b.id)) state.seen.push(b.id);
  refresh(true);
}

// ---------- Fenêtre de production ----------
// Un onglet par lieu (Berceau, Lune, Soleil, système, chaque colonie, trou de ver) : l'onglet suit la caméra,
// et cliquer un onglet y emmène. Une ligne par méthode ; un clic l'ouvre sur place (détail, palier, achat auto).

const LOCS = [
  { id: 'planet', name: 'Berceau', icon: '◉', color: '#6fe8ff' },
  { id: 'moon', name: 'Lune', icon: '☾', color: '#7fffd4' },
  { id: 'sun', name: 'Soleil', icon: '☀', color: '#ffe08c' },
  { id: 'system', name: 'Système', icon: '⊙', color: '#9fb4ff' },
  ...PLANETS.map((p) => ({ id: p.id, name: p.name, icon: PTYPES[p.type].icon, color: PTYPES[p.type].color, colony: true })),
  { id: 'porte', name: 'Trou de ver', icon: '◯', color: '#c6a8ff' },
];
const LOC = Object.fromEntries(LOCS.map((l) => [l.id, l]));
function locOpen(l) {
  if (l.id === 'planet' || l.id === 'moon') return true;
  if (l.colony) return colonized(l.id);
  if (l.id === 'porte') return state.phase >= 2 && hasTech('w-germe');
  return state.phase >= 1;
}
// Lieu affiché : celui que regarde la caméra.
function curLoc() {
  const v = state.view === 'galaxie' ? 'system' : state.view;
  return LOC[v] ? v : 'planet';
}
// Une méthode est connue quand elle est achetable (ou, sans recherche, quand on approche de son prix).
function revealed(b) {
  if (!available(b)) return false;
  if (b.tech || b.planet) return true;
  const first = BUILDINGS.find((x) => x.phase === b.phase) === b;
  return first || state.owned[b.id] > 0 || state.total >= b.cost * 0.4;
}
function locRows(loc) {
  const out = [];
  for (const b of BUILDINGS.filter((x) => x.loc === loc && x.phase <= state.phase)) {
    if (revealed(b)) out.push({ b, known: true });
    else if (!out.some((x) => !x.known)) out.push({ b, known: false }); // une seule méthode inconnue à la fois
  }
  return out;
}
const pips = (n) => `<span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const qtyOf = (b) => (qty === 'max' ? Math.max(1, maxAfford(b)) : qty);
// Héritage : ce que la méthode donne à l'échelle suivante, et ce qu'elle reçoit des anciennes.
function feedText(b) {
  const out = [];
  const f = FEEDS[b.id];
  const tname = (t) => (t.startsWith('ptype:') ? `toutes les ${PTYPES[t.slice(6)].short.toLowerCase()}` : B[t].name);
  if (f) out.push(`Nourrit ${tname(f[0])} : <b>+${fmtPct(f[1] * state.owned[b.id])}</b> <em>(+${fmtPct(f[1])} par ${b.unit})</em>`);
  if (b.ptype && TYPE_FEEDS[b.ptype]) { const [t, pct] = TYPE_FEEDS[b.ptype]; out.push(`Chaque installation de ce type nourrit ${B[t].name} de +${fmtPct(pct)}`); }
  const inc = [];
  for (const [src, [t, pct]] of Object.entries(FEEDS)) if ((t === b.id || t === `ptype:${b.ptype}`) && state.owned[src]) inc.push(`${B[src].name} +${fmtPct(pct * state.owned[src])}`);
  if (inc.length) out.push(`Reçoit : ${inc.join(' · ')}`);
  return out;
}
const fmtPct = (x) => `${(x * 100).toLocaleString('fr-FR', { maximumFractionDigits: x < 0.1 ? 1 : 0 })} %`;

let openRow = null;
function prodHtml(loc, rows) {
  let html = '';
  html += rows.map(({ b, known }) => {
    if (!known) return `<div class="it unk" ${b.tech ? 'data-tree="1"' : ''}><div class="ico">?</div>
      <div><div class="nm">Méthode inconnue</div><div class="sb">${b.tech ? `Recherche : ${T[b.tech].name}` : `Apparaît vers ${am(b.cost * 0.4)} produits`}</div></div><div></div></div>`;
    const op = openRow === b.id;
    const nt = nextTier(b.id), tier = tierOf(b.id);
    let more = '';
    if (op) {
      let tierBox;
      if (!nt) tierBox = '<div class="tier done"><div><div class="a">Les cinq paliers sont acquis</div></div></div>';
      else if (nt.ready) tierBox = `<div class="tier"><div><div class="a">Palier ${nt.u.badge} · ${nt.u.name}</div><div class="b">${nt.u.desc}</div></div><button data-up="${nt.u.id}"></button></div>`;
      else { const need = TIERS_N[tier]; tierBox = `<div class="tier off"><div><div class="a">Palier ${nt.u.badge} · ${nt.u.name}</div><div class="b">Se débloque à ${need} ${need > 1 ? b.units : b.unit}.</div></div></div>`; }
      const auto = canAuto(b) ? `<label class="auto"><input type="checkbox" data-auto="${b.id}" ${state.auto[b.id] ? 'checked' : ''}><span></span>Achat automatique <em>${hasEffect('autotier') ? 'méthode et paliers · ' : ''}au plus 10 % du stock</em></label>` : '';
      const cmd = CMD_IDS.includes(b.id) ? `<button class="cmd" data-page="inst" data-b="${b.id}">⚙ Module : ${cmdSummary(b.id)} ›</button>` : '';
      more = `<div class="more"><p>${b.desc}</p><div class="st"></div><div class="fd"></div>${cmd}${tierBox}${b.id === 'dyson' ? '' : auto}</div>`;
    }
    return `<div class="it${op ? ' open' : ''}" data-id="${b.id}" style="--c:${b.color}">
      <div class="ico">${b.icon}<em></em></div>
      <div class="mid"><div class="nm">${b.name}${state.auto[b.id] && canAuto(b) ? ' <i class="ab" title="Achat automatique">⚙</i>' : ''}</div><div class="sb"><span class="pr"></span></div><div class="shr">${pips(tier)}<s><i></i></s><em></em></div></div>
      ${b.id === 'dyson' ? '<button class="buy yardbtn" data-page="yard"><span>Par sondes</span><b>Au chantier</b></button>' : `<button class="buy" data-buy="${b.id}"><i></i><span></span><b></b></button>`}${more}</div>`;
  }).join('');
  return html;
}
// Fiche d'un système planétaire en tête de la fenêtre : ce que son monde favorise, ses lunes, ce que l'exploration a révélé.
const fmtX = (x) => `×${String(Math.round(x * 100) / 100).replace('.', ',')}`;
function sysCard(p) {
  const T0 = PTYPES[p.type];
  if (!state.explored.includes(p.id)) {
    const fl = state.yard.flights.find((f) => f.to === p.id);
    return `<div class="sysc unexp"><div class="sysc-h"><b>Système inexploré</b><em>${p.au.toLocaleString('fr-FR')} UA</em></div><p>On ne sait presque rien de ${p.name}. Une sonde d'exploration, fabriquée au chantier stellaire, révélera son monde et ses lunes. Une fois découvert, on y bâtit directement d'ici.</p>
      ${state.survey[p.id] ? `<button class="colo-b" data-page="sys" data-sw="${p.id}">Une sonde est en orbite : explorer ${p.name}</button>` : fl ? `<button class="colo-b off">Sonde en route · arrivée dans ${dur(fl.left)}</button>` : `<button class="colo-b" data-page="yard">Envoyer une sonde (chantier stellaire)</button>`}</div>`;
  }
  const w = state.worlds[p.id] || {}, tr = w.trait && traitOf(p.type, w.trait);
  const mods = Object.entries(T0.mods).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<span class="${x >= 1 ? 'mp' : 'mn'}">${B[k].icon} ${B[k].name.split(' ')[0]} ${fmtX(x)}</span>`).join('');
  const moons = p.moons.length ? `${p.moons.length > 1 ? 'Lunes' : 'Lune'} : ${p.moons.map((m) => m.name).join(', ')}` : 'Sans lune';
  return `<div class="sysc" style="--c:${T0.color}"><div class="sysc-h"><b>${T0.name}</b><em>${moons}</em></div>
    <div class="sysc-m">${mods}</div>
    ${w.rich || tr ? `<div class="sysc-w">${w.rich ? `Richesse <b>${fmtX(w.rich)}</b>` : ''}${tr ? ` · <b>${tr.name}</b> : ${tr.desc.split(' : ')[1] || tr.desc}` : ''}</div>` : ''}</div>`;
}
function planetStatus(p) {
  if (colonized(p.id)) return fmt(planetRate(p.id));
  if (!state.explored.includes(p.id)) return state.survey[p.id] ? 'à explorer' : state.yard.flights.some((f) => f.to === p.id) ? 'sonde en route' : 'inexploré';
  return 'découvert';
}
// ---------- Poste de commande (phase II) ----------
// Une puce par système (l'étoile, Berceau, chaque planète) : on choisit le système ici ou d'un clic sur la vue du
// système stellaire, et l'on y bâtit sans y aller. La caméra, elle, ne bouge pas.
let psel = null;
const sysChips = () => [{ id: 'sun', name: 'Soleil', icon: '☀', color: '#ffe08c' }, { id: 'planet', name: 'Berceau', icon: '◉', color: '#6fe8ff' },
  ...PLANETS.map((p) => ({ id: p.id, name: p.name, icon: PTYPES[p.type].icon, color: PTYPES[p.type].color, p })),
  ...(locOpen(LOC.porte) ? [{ id: 'porte', name: 'Trou de ver', icon: '◯', color: '#c6a8ff' }] : [])];
function selOf() {
  if (psel) return psel;
  const v = state.view;
  return v === 'moon' ? 'planet' : PL[v] || v === 'sun' || v === 'porte' ? v : 'planet';
}
export function selectSystem(id) { if (psel === id) return; psel = id; openRow = null; Sfx.tick(); refresh(); }
const grp = (key, L, rows) => ({ key, name: L.name, icon: L.icon, color: L.color, rows });
function chipGroups(id) {
  if (id === 'planet') return ['planet', 'moon'].map((l) => grp(l, LOC[l], locRows(l)));
  if (id === 'sun') return ['sun', 'system'].map((l) => grp(l, LOC[l], locRows(l))).filter((g) => g.rows.length);
  if (id === 'porte') return [grp('porte', LOC.porte, locRows('porte'))];
  const p = PL[id];
  if (!p || !state.explored.includes(id)) return [];
  const rows = locRows(id), T0 = PTYPES[p.type];
  const g = [grp(id, { name: p.name, icon: T0.icon, color: T0.color }, rows.filter((r) => !r.b.onMoon))];
  if (p.moons.length) g.push(grp(`${id}:moon`, { name: p.moons.map((m) => m.name).join(' · '), icon: '☾', color: '#7fffd4' }, rows.filter((r) => r.b.onMoon)));
  return g;
}
const chipRate = (id) => (id === 'planet' ? LOC_RATE('planet') + LOC_RATE('moon') : id === 'sun' ? LOC_RATE('sun') + LOC_RATE('system') : id === 'porte' ? LOC_RATE('porte') : planetRate(id));
function renderChips() {
  const box = $('#pr-sys');
  box.hidden = state.phase < 1;
  if (box.hidden) return;
  const sel = selOf(), chips = sysChips();
  const sig = sel + chips.map((c) => c.id + (c.p ? planetStatus(c.p).replace(/[\d,.\s]/g, '') : '')).join();
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.innerHTML = chips.map((c) => { const off = c.p && !state.explored.includes(c.id);
      return `<button class="psy${c.id === sel ? ' on' : ''}${off ? ' off' : ''}" data-psel="${c.id}" style="--c:${c.color}"><i>${c.icon}</i><b>${c.name}</b><em data-pst="${c.id}"></em></button>`; }).join('');
  }
  for (const e of box.querySelectorAll('[data-pst]')) {
    const id = e.dataset.pst, P = PL[id], v = P && !colonized(id) ? planetStatus(P) : fmt(chipRate(id));
    if (e.textContent !== v) e.textContent = v;
  }
}
// Part de chaque méthode dans la production d'antimatière.
function shares() {
  const out = []; let sum = 0;
  for (const b of BUILDINGS) {
    const n = state.owned[b.id];
    if (!n || b.res === 'rp') continue;
    const v = prodEach(b.id) * n;
    if (v > 0) { out.push({ b, v }); sum += v; }
  }
  return { out: out.sort((a, c) => c.v - a.v), sum };
}

// Production : une seule fenêtre pour tout le système, une section repliable par astre, rangées en deux colonnes.
let openPl = null;
const rowsRate = (rows) => rows.reduce((a, { b, known }) => a + (known && b.res !== 'rp' ? (prodEach(b.id) || 0) * (state.owned[b.id] || 0) : 0), 0);
const LOC_RATE = (loc) => locRows(loc).reduce((a, { b, known }) => a + (known && b.res !== 'rp' ? (prodEach(b.id) || 0) * (state.owned[b.id] || 0) : 0), 0);
function renderList() {
  const ph2 = state.phase >= 1, sel = ph2 ? selOf() : null;
  const groups = ph2 ? chipGroups(sel) : LOCS.filter(locOpen).filter((l) => locRows(l.id).length).map((l) => grp(l.id, l, locRows(l.id)));
  renderChips();
  state.fold = state.fold || {};
  // Total et parts
  const sh = shares();
  $('#pr-tot').innerHTML = `+${fmt(netRate())}<i>AM/s</i>`;
  const tops = ph2 ? sysChips().map((c) => [c.name, chipRate(c.id)]) : groups.map((g) => [g.name, LOC_RATE(g.key)]);
  const top = tops.filter(([, v]) => v > 0 && sh.sum).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${Math.round((v / sh.sum) * 100)} %`).join(' · ');
  if ($('#pr-sh').textContent !== top) $('#pr-sh').textContent = top || 'Construisez une première méthode.';
  const barSig = sh.out.map((x) => `${x.b.id}:${Math.round((x.v / sh.sum) * 200)}`).join(',');
  const bar = $('#pr-bar');
  if (bar.dataset.sig !== barSig) {
    bar.dataset.sig = barSig;
    const t6 = sh.out.slice(0, 6), rest = sh.out.slice(6).reduce((a, x) => a + x.v, 0);
    bar.innerHTML = t6.map((x) => `<i style="flex:${x.v / sh.sum};background:${x.b.color}" title="${x.b.name} · ${Math.round((x.v / sh.sum) * 100)} %"></i>`).join('')
      + (rest > 0 ? `<i style="flex:${rest / sh.sum};background:#4a4660" title="Autres"></i>` : '');
  }
  // Sections
  const sig = `${sel}|${openRow}|${openPl}|${JSON.stringify(state.fold)}|${hasEffect('autotier')}|${state.explored.length}|${state.colonies.length}|${Object.keys(state.survey).length}|${state.yard.flights.length}|`
    + groups.map((l) => l.key + ':' + l.rows.map(({ b, known }) => { const nt = nextTier(b.id); return `${b.id}${known}${tierOf(b.id)}${nt ? nt.ready : ''}${canAuto(b)}${state.auto[b.id] ? 1 : 0}`; }).join(',')).join('|')
    + PLANETS.map((p) => canColonizeType(p.type)).join('');
  const list = $('#pr-list');
  if (list.dataset.sig !== sig) {
    list.dataset.sig = sig;
    const card = ph2 && PL[sel] ? sysCard(PL[sel]) : '';
    list.innerHTML = card + groups.map((l) => { const shut = !!state.fold[l.key];
      return `<section class="grp${shut ? ' shut' : ''}" style="--c:${l.color}"><div class="grp-h" data-fold="${l.key}"><span class="ar">${shut ? '▸' : '▾'}</span><i>${l.icon}</i>${l.name}<em data-gt="${l.key}"></em></div>${shut ? '' : prodHtml(l.key, l.rows)}</section>`; }).join('');
  }
  for (const e of list.querySelectorAll('[data-gt]')) {
    const g = groups.find((x) => x.key === e.dataset.gt);
    if (!g) continue;
    const v = rowsRate(g.rows), rp = g.rows.find(({ b }) => b.res === 'rp');
    const h = `${fmt(v)} AM/s${rp && state.owned[rp.b.id] ? ` · ${fmt(prodEach(rp.b.id) * state.owned[rp.b.id])} PR/s` : ''}`;
    if (e.textContent !== h) e.textContent = h;
  }
  for (const it of list.querySelectorAll('.it[data-id]')) {
    const b = B[it.dataset.id], n = state.owned[b.id], each = prodEach(b.id), u = unitOf(b);
    it.querySelector('.ico em').textContent = n || '';
    it.querySelector('.ico em').hidden = !n;
    const p = n ? `<b>${fmt(each * n)}</b> ${u}/s` : `${fmt(each)} ${u}/s par ${b.unit}`;
    const pe = it.querySelector('.pr'); if (pe.innerHTML !== p) pe.innerHTML = p;
    { const part = b.res === 'rp' || !sh.sum ? 0 : (each * n) / sh.sum, se = it.querySelector('.shr');
      if (se) { se.querySelector('s i').style.width = `${Math.min(100, part * 100).toFixed(1)}%`; const t = b.res === 'rp' ? 'recherche' : `${(part * 100).toLocaleString('fr-FR', { maximumFractionDigits: part < 0.1 ? 1 : 0 })} %`; const em = se.querySelector('em'); if (em.textContent !== t) em.textContent = t; } }
    const q = qtyOf(b), c = costOf(b, q), ok = state.am >= c;
    const bt = it.querySelector('.buy');
    if (b.id === 'magneto') it.classList.toggle('alert', coilMult(state) < 0.85);
    if (!bt.classList.contains('yardbtn')) {
      bt.classList.toggle('ok', ok); bt.classList.toggle('no', !ok);
      bt.querySelector('span').textContent = q > 1 ? `Construire ×${q}` : 'Construire';
      bt.querySelector('b').textContent = am(c).replace(' AM', '');
      bt.querySelector('i').style.width = ok ? '0' : `${Math.min(100, (state.am / c) * 100).toFixed(1)}%`;
    }
    if (it.classList.contains('open')) {
      const st = `Par ${b.unit} : <b>${fmt(each)} ${u}/s</b>${n ? ` · ${n} ${n > 1 ? b.units : b.unit} : <b>${fmt(each * n)} ${u}/s</b>` : ''}`;
      const se = it.querySelector('.st'); if (se.innerHTML !== st) se.innerHTML = st;
      const fd = feedText(b).map((x) => `<div>${x}</div>`).join('');
      const fe = it.querySelector('.fd'); if (fe.innerHTML !== fd) fe.innerHTML = fd;
      const ub = it.querySelector('[data-up]');
      if (ub) { const uu = U[ub.dataset.up]; ub.textContent = pr(uu.cost); ub.classList.toggle('no', state.rp < uu.cost); }
    }
  }
  $('#pr-hint').textContent = ph2 ? 'Choisissez un système ici ou d\'un clic sur la vue du système stellaire (double-clic : y aller). Un titre replie son astre.' : 'Un titre replie son astre ; une ligne montre le détail, les paliers et l\'achat automatique.';
}

function bindProd() {
  const w = $('#prod');
  makeFloat(w, 'prod');
  $('#pr-qty').addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (!q) return;
    qty = q.dataset.q === 'max' ? 'max' : +q.dataset.q;
    for (const x of $('#pr-qty').children) x.classList.toggle('on', x === q);
    Sfx.tick(); refresh();
  });
  $('#pr-list').addEventListener('click', (e) => {
    const fo = e.target.closest('[data-fold]');
    if (fo) { state.fold = state.fold || {}; state.fold[fo.dataset.fold] = !state.fold[fo.dataset.fold]; Sfx.tick(); save(); refresh(); return; }
    const plo = e.target.closest('[data-plo]');
    if (plo) { openPl = openPl === plo.dataset.plo ? null : plo.dataset.plo; Sfx.tick(); refresh(); return; }
    const col = e.target.closest('[data-col]');
    if (col) { if (colonize(col.dataset.col)) { Sfx.unlock(true); banner(PL[col.dataset.col].name, 'Colonie fondée'); refresh(); save(); } return; }
    if (e.target.closest('[data-tree]')) { toggleTree(true); return; }
    const pg = e.target.closest('[data-page]');
    if (pg) { if (pg.dataset.b) { instTab = pg.dataset.b; instSig = ''; } if (pg.dataset.page === 'sys' && (pg.dataset.sw || openPl)) { sysSel = pg.dataset.sw || openPl; sysSig = ''; } openPage(pg.dataset.page); return; }
    const go = e.target.closest('[data-go]');
    if (go) { Sfx.tick(); cb.onView(go.dataset.go); return; }
    const bb = e.target.closest('[data-buy]');
    if (bb) { const b = B[bb.dataset.buy]; if (buy(b.id, qtyOf(b))) { Sfx.buy(BUILDINGS.indexOf(b)); refresh(); } return; }
    const up = e.target.closest('[data-up]');
    if (up) { if (buyUpgrade(up.dataset.up)) { Sfx.upgrade(); refresh(); } return; }
    if (e.target.closest('.auto, .more')) return;
    const it = e.target.closest('.it[data-id]');
    if (it) { openRow = openRow === it.dataset.id ? null : it.dataset.id; Sfx.tick(); refresh(); }
  });
  $('#pr-sys').addEventListener('click', (e) => { const c = e.target.closest('[data-psel]'); if (c) selectSystem(c.dataset.psel); });
  $('#pr-list').addEventListener('change', (e) => {
    const a = e.target.closest('[data-auto]');
    if (a) { state.auto[a.dataset.auto] = a.checked; Sfx.tick(); save(); refresh(); }
  });
}
const TIERS_N = [1, 5, 25, 50, 100];


// ---------- Arbre de recherche ----------
// L'Antimatière au centre ; une branche par domaine. Un brouillard couvre tout ce qui n'est pas encore entrevu :
// on ne voit que ce qui est acquis et les recherches suivantes ; il recule à mesure que l'on creuse une direction.

let treeSig = '', cardSig = '', pickTech = null;
let treeView = null; // { x, y, z } : translation et zoom
// Page ouverte : null (la scène 3D), 'tree', 'feats', 'inst', 'sys', 'yard', 'belt'.
let page = null;
const PAGES = { tree: ['#rtree', '#tree-btn'], feats: ['#feats', '#feat-btn'], belt: ['#belt', '#belt-btn'], fond: ['#fond', '#fond-btn'], inst: ['#inst', '#inst-btn'], yard: ['#yard', '#yard-btn'], sys: ['#syst', '#sys-btn'] };
function openPage(p) {
  if (p === page) return;
  page = p;
  if (p) state.guide.v[p] = 1;
  for (const [k, [sel, btn]] of Object.entries(PAGES)) { $(sel).hidden = k !== p; $(btn).classList.toggle('on', k === p); }
  $('#scene-btn').classList.toggle('on', !p);
  document.body.classList.toggle('tree-open', !!p);
  if (cb.onTree) cb.onTree(!!p); // la scène 3D n'est plus dessinée sous une page
  Sfx.tick();
  hideTip();
  treeSig = ''; cardSig = ''; featSig = null; beltSig = ''; instSig = ''; yardSig = '';
  if (p === 'tree') { treeView = null; if (treeIdx !== (state.phase >= 1 ? 1 : 0)) setTree(state.phase >= 1 ? 1 : 0); renderTree(); }
  refresh(true);
}
function toggleTree(on) {
  const open = on === undefined ? page !== 'tree' : on;
  openPage(open ? 'tree' : page === 'tree' ? null : page);
}

// Règles de rangement de l'arbre :
//  1. une ligne par domaine de Berceau ; les catégories du système continuent la ligne du domaine dont elles partent ;
//  2. la colonne d'une recherche = le nombre d'étapes depuis l'Antimatière (la plus longue chaîne de prérequis) :
//     tous les liens vont de gauche à droite ;
//  3. dans une même case (ligne × colonne), les recherches sont empilées dans l'ordre de leurs prérequis,
//     pour que les liens se croisent le moins possible.
// Lignes : [domaine de Berceau, catégories du système qui le prolongent] — ordre choisi pour que les domaines liés soient voisins.
const ROWS_ALL = CATS.map((c) => c.id);
const CAT_BY = Object.fromEntries(CATS.map((c) => [c.id, c]));
const TR = { X0: 260, CW: 210, SLOT: 112, PAD: 30 };
// Deux arbres séparés : l'arbre I (Berceau et Lune) et l'arbre II (le système solaire, puis le trou de ver).
// Un prérequis pris dans l'autre arbre se lit comme un lien depuis le cœur de l'arbre.
const LAYOUTS = [null, null];
let treeIdx = 0;
const treeOfTech = (t) => (t.sys ? 1 : 0);
function setTree(i) { if (i === treeIdx) return; treeIdx = i; treeView = null; treeSig = ''; cardSig = ''; $('#rt-rowlab').innerHTML = ''; }
function focusTech(id) { const t = T[id]; if (!t) return; setTree(treeOfTech(t)); fitTree(true); focusTech(id); }
function treeLayout() {
  if (LAYOUTS[treeIdx]) return LAYOUTS[treeIdx];
  const ALL = treeIdx === 0 ? [...TECHS] : [...SYS_TECHS];
  const IN = new Set(ALL.map((t) => t.id));
  // Colonnes par phase : la phase I d'abord, puis le système, puis le trou de ver ; dans une phase,
  // la colonne = la plus longue chaîne de prérequis de cette même phase. Les liens vont toujours de gauche à droite.
  const phOf = (t) => (t.p3 ? 2 : t.sys ? 1 : 0);
  const ld = new Map();
  const dep = (t) => {
    if (ld.has(t.id)) return ld.get(t.id);
    const same = t.req.filter((r) => IN.has(r)).map((r) => T[r]).filter((q) => phOf(q) === phOf(t));
    const d = same.length ? Math.max(...same.map(dep)) + 1 : 0;
    ld.set(t.id, d); return d;
  };
  ALL.forEach(dep);
  const phs = [0, 1, 2].filter((p) => ALL.some((t) => phOf(t) === p));
  const span = [0, 1, 2].map((p) => (phs.includes(p) ? Math.max(0, ...ALL.filter((t) => phOf(t) === p).map((t) => ld.get(t.id))) + 1 : 0));
  const base = [0, span[0], span[0] + span[1]];
  const depth = new Map(ALL.map((t) => [t.id, base[phOf(t)] + ld.get(t.id)]));
  const ROWS = ROWS_ALL.filter((c) => ALL.some((t) => t.cat === c));
  const rowOf = (t) => ROWS.indexOf(t.cat);
  const cells = new Map();
  for (const t of ALL) { const k = `${rowOf(t)}|${depth.get(t.id)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  // Hauteur de chaque ligne : sa plus grande pile.
  const hRow = ROWS.map((_, r) => Math.max(1, ...[...cells].filter(([k]) => +k.split('|')[0] === r).map(([, v]) => v.length)) * TR.SLOT + TR.PAD);
  const total = hRow.reduce((a, b) => a + b, 0);
  const rows = []; let y = -total / 2;
  ROWS.forEach((cat, r) => { rows.push({ cat, y0: y, y1: y + hRow[r], cy: y + hRow[r] / 2 }); y += hRow[r]; });
  const P = new Map();
  const maxD = Math.max(...depth.values());
  for (let d = 0; d <= maxD; d++) {
    for (let r = 0; r < ROWS.length; r++) {
      const ts = cells.get(`${r}|${d}`);
      if (!ts) continue;
      const bary = (t) => { const ps = t.req.filter((q) => IN.has(q)).map((q) => P.get(q)).filter(Boolean); return ps.length ? ps.reduce((a, p) => a + p[1], 0) / ps.length : rows[r].cy + (t.off || 0); };
      ts.sort((a, b) => bary(a) - bary(b) || (a.off || 0) - (b.off || 0));
      ts.forEach((t, k) => P.set(t.id, [TR.X0 + d * TR.CW, rows[r].cy + (k - (ts.length - 1) / 2) * TR.SLOT]));
    }
  }
  // Le cœur (l'antimatière) reste en y = 0, à hauteur des catégories de Berceau : tout est décalé d'autant.
  const roots = ALL.filter((t) => !t.req.some((q) => IN.has(q))).map((t) => P.get(t.id)[1]);
  const oy = roots.reduce((a, b) => a + b, 0) / roots.length;
  for (const [k, v] of P) P.set(k, [v[0], v[1] - oy]);
  for (const r of rows) { r.y0 -= oy; r.y1 -= oy; r.cy -= oy; }
  // Débuts de phase (x), pour les séparations verticales.
  const phK = phs, phX = phs.map((p) => TR.X0 + base[p] * TR.CW - TR.CW / 2);
  const colOf = new Map(ALL.map((t) => [t.id, depth.get(t.id)]));
  LAYOUTS[treeIdx] = { ALL, IN, ROWS, P, rows, phX, phK, phOf, rowOf, colOf, maxD, x1: TR.X0 + maxD * TR.CW + 120, y0: -total / 2 - oy, y1: total / 2 - oy };
  return LAYOUTS[treeIdx];
}
const laneOf = (t) => CAT_BY[t.cat];
const gatePhase = (t) => (t.p3 ? 2 : t.sys ? 1 : t.phase || 0);
// 'done' | 'run' (en cours) | 'open' | 'seen' (entrevue) | 'hidden'
function nodeState(t) {
  if (hasTech(t.id)) return 'done';
  if (state.res && state.res.id === t.id) return 'run';
  if (!t.req.length) return gatePhase(t) > state.phase ? 'hidden' : techStatus(t) === 'open' ? 'open' : 'seen';
  if (!t.req.some(hasTech)) return 'hidden';
  if (t.grant) return 'open';
  return techStatus(t) === 'open' ? 'open' : 'seen';
}

function fitTree(force) {
  if (treeView && !force) return;
  const g = $('#rt-grid'), W = g.clientWidth - PANEL_W, H = g.clientHeight;
  const { ALL, P } = treeLayout();
  const vis = ALL.filter((t) => nodeState(t) !== 'hidden').map((t) => P.get(t.id)).concat([[0, 0]]);
  const x0 = Math.min(...vis.map((p) => p[0])) - 100, x1 = Math.max(...vis.map((p) => p[0])) + 100;
  const y0 = Math.min(...vis.map((p) => p[1])) - 70, y1 = Math.max(...vis.map((p) => p[1])) + 80;
  const RAIL = 90; // la barre d'outils de gauche passe par-dessus l'arbre : on cadre à sa droite
  const TOPB = 64; // la barre du haut passe par-dessus : on cadre en dessous
  const z = Math.max(0.78, Math.min(1.15, (W - RAIL) / (x1 - x0), (H - TOPB) / (y1 - y0))); // jamais trop petit pour être lu
  // Trop large : on cale le centre à gauche (on découvre la suite en glissant vers la droite).
  const fitsX = (x1 - x0) * z <= W - RAIL;
  treeView = { x: fitsX ? RAIL + (W - RAIL) / 2 - ((x0 + x1) / 2) * z : RAIL + 20 - x0 * z, y: TOPB + (H - TOPB) / 2 - ((y0 + y1) / 2) * z, z };
}
// On ne se promène pas à l'infini : le centre de la vue reste près de ce qui est découvert.
let treeBounds = null; // { x0, y0, x1, y1 } en coordonnées du monde
function applyTreeView() {
  const w = $('#rt-world');
  if (!w || !treeView) return;
  if (treeBounds) {
    const g = $('#rt-grid'), W = g.clientWidth, H = g.clientHeight, z = treeView.z, M = 260;
    const cx = (W / 2 - treeView.x) / z, cy = (H / 2 - treeView.y) / z;
    // Plus petit que l'écran : toujours centré ; sinon, on reste près de ce qui est découvert.
    const fx = (treeBounds.x1 - treeBounds.x0 + 2 * M) * z < W, fy = (treeBounds.y1 - treeBounds.y0 + 2 * M) * z < H;
    const nx = fx ? (treeBounds.x0 + treeBounds.x1) / 2 : Math.max(treeBounds.x0 - M, Math.min(treeBounds.x1 + M, cx));
    const ny = fy ? (treeBounds.y0 + treeBounds.y1) / 2 : Math.max(treeBounds.y0 - M, Math.min(treeBounds.y1 + M, cy));
    treeView.x = W / 2 - nx * z; treeView.y = H / 2 - ny * z;
  }
  w.style.transform = `translate(${treeView.x}px, ${treeView.y}px) scale(${treeView.z})`;
  // Noms des catégories collés au bord gauche : on sait toujours dans quelle ligne on est.
  const lab = $('#rt-rowlab'), L = treeLayout(), H = $('#rt-grid').clientHeight;
  if (lab.childElementCount !== L.rows.length) lab.innerHTML = L.rows.map((r) => `<div style="--c:${CAT_BY[r.cat].color}"><b></b><em></em></div>`).join('');
  L.rows.forEach((r, i) => {
    const el = lab.children[i], y0 = treeView.y + r.y0 * treeView.z, y1 = treeView.y + r.y1 * treeView.z;
    const vis = y1 > 70 && y0 < H;
    el.hidden = !vis;
    if (!vis) return;
    el.style.top = `${Math.max(70, y0)}px`; el.style.height = `${Math.max(0, Math.min(H, y1) - Math.max(70, y0))}px`;
    const ts = L.ALL.filter((t) => t.cat === r.cat), known = ts.some((t) => nodeState(t) !== 'hidden');
    const nm = known ? CAT_BY[r.cat].name : '· · ·', cnt = `${ts.filter((t) => hasTech(t.id)).length}/${ts.length}`;
    if (el.firstChild.textContent !== nm) el.firstChild.textContent = nm;
    if (el.lastChild.textContent !== cnt) el.lastChild.textContent = cnt;
  });
  drawMiniView();
}

// Brouillard : dessiné par la carte graphique, à l'écran (sans bord, à l'infini) et animé ;
// percé autour de ce qui est connu. Demi-résolution : il est flou par nature.
let fogHoles = [], fogRaf = 0, fogGL = null;
const FOG_MAX = 160;
const FOG_FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec3 uView; uniform float uT; uniform vec3 uH[${FOG_MAX}]; uniform int uN;
out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * (1.0 / 0.5); // pixels CSS
  vec2 w = (px - uView.xy) / uView.z;           // coordonnées du monde
  float c = 0.;
  for (int k = 0; k < ${FOG_MAX}; k++) { if (k >= uN) break;
    float d = length(w - uH[k].xy) / uH[k].z; c = max(c, 1. - max(0., (d - .55) / 1.05)); }
  vec2 p = w / 170.;
  float q = n(p * .45 + vec2(uT * .22, -uT * .17));
  p += (vec2(q, n(p * .45 + vec2(-uT * .19, 5.2))) - .5) * 1.6;
  float n1 = n(p + vec2(uT * .26, -uT * .09)) * .5 + n(p * 2.03 + vec2(-uT * .38, uT * .12)) * .25 + n(p * 4.1 + vec2(uT * .5, 0.)) * .125;
  float n2 = n(p * .6 + vec2(-uT * .12, uT * .1));
  float v = clamp(((n1 / .875) * .65 + n2 * .35 - .5) * 1.5 + .5, 0., 1.);
  float e = clamp(c * 1.25 - (v - .5) * .7, 0., 1.);
  vec3 col = mix(vec3(.028, .034, .05), vec3(.13, .16, .21), v); // gris-bleu froid
  o = vec4(col, (1. - e) * (.9 + .1 * v));
}`;
function fogInit(cv) {
  const gl = cv.getContext('webgl2', { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0, 1); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FOG_FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (k) => gl.getUniformLocation(pr, k);
  return { gl, uRes: u('uRes'), uView: u('uView'), uT: u('uT'), uH: u('uH'), uN: u('uN') };
}
function fogFrame(now) {
  fogRaf = 0;
  if ($('#rtree').hidden) return;
  fogRaf = requestAnimationFrame(fogFrame);
  const cv = $('#rt-fog'), g0 = $('#rt-grid');
  if (!fogGL) fogGL = fogInit(cv);
  if (!fogGL || !treeView) return;
  const W = Math.ceil(g0.clientWidth * 0.5), H = Math.ceil(g0.clientHeight * 0.5);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const { gl } = fogGL;
  gl.viewport(0, 0, W, H);
  gl.uniform2f(fogGL.uRes, W, H);
  gl.uniform3f(fogGL.uView, treeView.x, treeView.y, treeView.z);
  gl.uniform1f(fogGL.uT, now / 1000);
  const n = Math.min(FOG_MAX, fogHoles.length), arr = new Float32Array(FOG_MAX * 3);
  for (let k = 0; k < n; k++) { arr[k * 3] = fogHoles[k].x; arr[k * 3 + 1] = fogHoles[k].y; arr[k * 3 + 2] = fogHoles[k].r; }
  gl.uniform3fv(fogGL.uH, arr); gl.uniform1i(fogGL.uN, n);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function startFog() { if (!fogRaf) fogRaf = requestAnimationFrame(fogFrame); }

const curve = (x1, y1, x2, y2) => { const m = (x2 - x1) * 0.5; return `M${x1},${y1} C${x1 + m},${y1} ${x2 - m},${y2} ${x2},${y2}`; };
const dur = (s) => s < 60 ? `${Math.ceil(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 >= 1 && s < 600 ? ` ${String(Math.floor(s % 60)).padStart(2, '0')} s` : ''}` : `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;

// Sorte de recherche (picto sur le nœud et étiquette de la carte).
const KINDS = {
  structure: ['⚒', 'Nouvelle structure'], up: ['▲', 'Amélioration'], theory: ['Σ', 'Théorie'], click: ['⌖', 'Tir manuel'],
  auto: ['⚙', 'Automatisation'], research: ['☰', 'Méthode de recherche'], sky: ['☄', 'Ciel'], capt: ['⌗', 'Capteurs'],
  colony: ['⚑', 'Colonisation'], doctrine: ['✪', 'Doctrine'], gate: ['➹', 'Passage de phase'],
};
function techKind(t) {
  const e = t.effect;
  if (PHASE_GATES.includes(t.id)) return 'gate';
  if (t.unlock || (e && e.kind)) return 'structure';
  if (typeof e === 'string') return e.startsWith('auto') ? 'auto' : e.startsWith('cap') ? 'capt' : e === 'queue' ? 'research' : 'sky';
  if (!e) return 'up';
  if (e.colonize) return 'colony';
  if (e.doctrine) return 'doctrine';
  if (e.rspeed) return 'research';
  if (e.click || e.clickpct) return 'click';
  if (e.global || e.colony) return 'theory';
  return 'up';
}
// La recherche à viser : celle qui ouvre le passage vers la phase suivante.
const goalTech = () => { const g = PHASE_GATES[state.phase]; return g && !hasTech(g) ? g : null; };
const PHASE_LABEL = ['Phase I · Berceau et Lune', 'Phase II · Système solaire', 'Phase III · Trou de ver'];
const PANEL_W = 410; // panneau d'explications, fixe à droite

function renderTree() {
  // Indication sur le bouton : une recherche peut être lancée.
  const can = !state.res && [...TECHS, ...SYS_TECHS].some((t) => techStatus(t) === 'open' && state.rp >= t.cost && !(t.need && rate() < t.need));
  $('#tree-btn').classList.toggle('ready', can);
  $('#tree-hint').textContent = can ? '!' : '';
  renderResearchWidget();
  if ($('#rtree').hidden) return;
  const L = treeLayout(), { ALL, P } = L;
  fitTree(false);
  const st = new Map(ALL.map((t) => [t.id, nodeState(t)]));
  const goal = goalTech();
  const sig = `${treeIdx}|${state.techs.join(',')}|${state.phase}|${state.res ? state.res.id : ''}|${pickTech}`;
  { const tb = $('#rt-trees'); tb.hidden = state.phase < 1;
    const h = ['Arbre I · Berceau et Lune', 'Arbre II · Système solaire'].map((n, i) => `<button class="${i === treeIdx ? 'on' : ''}" data-tree="${i}">${n}</button>`).join('');
    if (!tb.hidden && tb.innerHTML !== h) tb.innerHTML = h; }
  if (sig !== treeSig) {
    treeSig = sig;
    const pos = (t) => P.get(t.id);
    const svg = [];
    // Séparations des phases (colonnes) et des branches (lignes).
    L.phX.forEach((x, k) => {
      if (k) svg.push(`<line class="rphase" x1="${x}" y1="${L.y0 - 40}" x2="${x}" y2="${L.y1 + 20}"/>`);
    });
    L.rows.forEach((r, k) => {
      svg.push(`<rect class="rband${k % 2 ? ' alt' : ''}" x="${TR.X0 - 230}" y="${r.y0}" width="${L.x1 - TR.X0 + 230}" height="${r.y1 - r.y0}" style="--c:${CAT_BY[r.cat].color}"/>`);
      if (k) svg.push(`<line class="rsep" x1="${TR.X0 - 230}" y1="${r.y0}" x2="${L.x1}" y2="${r.y0}"/>`);
    });
    // Liens : pleins dans une même catégorie ; d'une catégorie à l'autre, discrets (sauf autour de la recherche choisie).
    // Un lien ne traverse jamais une recherche ni son nom : il tourne dans l'espace libre entre deux colonnes,
    // et passe les colonnes intermédiaires dans un couloir vide.
    const occ = Array.from({ length: L.maxD + 1 }, () => []);
    for (const t of ALL) { const [, y] = pos(t), s0 = st.get(t.id); occ[L.colOf.get(t.id)].push(s0 === 'hidden' ? [y - 12, y + 12] : [y - 27, y + (s0 === 'seen' ? 66 : 80)]); }
    const route = (p, t) => {
      const [x1, y1] = p ? pos(p) : [0, 0], [x2, y2] = pos(t), c1 = p ? L.colOf.get(p.id) : -1, c2 = L.colOf.get(t.id), G = 72;
      const mid = []; for (let c = c1 + 1; c < c2; c++) mid.push(...occ[c]);
      const free = (y) => mid.every(([a, b]) => y < a - 6 || y > b + 6);
      let cy = y2;
      if (!free(cy)) {
        const cand = [y1, y2, ...mid.flatMap(([a, b]) => [a - 10, b + 10])].filter(free);
        cy = cand.sort((a, b) => Math.abs(a - y1) + Math.abs(a - y2) - Math.abs(b - y1) - Math.abs(b - y2))[0] ?? y2;
      }
      const bend = (xa, ya, xb, yb) => { const m = (xb - xa) / 2; return `C${xa + m},${ya} ${xb - m},${yb} ${xb},${yb}`; };
      const xa = x1 + (p ? G : 30), xb = x2 - G;
      if (c2 - c1 <= 1) return `M${x1},${y1} H${xa} ${bend(xa, y1, xb, y2)} H${x2}`;
      const xm = x1 + TR.CW - G, xn = x2 - TR.CW + G;
      return `M${x1},${y1} H${xa} ${bend(xa, y1, xm, cy)} H${xn} ${bend(xn, cy, xb, y2)} H${x2}`;
    };
    const links = [];
    for (const t of ALL) {
      const s0 = st.get(t.id), c = laneOf(t).color;
      const inr = t.req.filter((r) => L.IN.has(r)), reqs = inr.length ? inr.map((r) => T[r]) : [null];
      for (const p of reqs) {
        const ps = p ? st.get(p.id) : 'done';
        const [x1, y1] = p ? pos(p) : [0, 0], [x2, y2] = pos(t);
        const ghost = s0 === 'hidden' || ps === 'hidden';
        const cross = !p || L.rowOf(p) !== L.rowOf(t), hl = pickTech && (t.id === pickTech || (p && p.id === pickTech));
        const cls = `rl ${ghost ? 'ghost' : ps === 'done' ? 'on' : ''}${cross ? ' x' : ''}${hl ? ' hl' : ''}`;
        (hl ? links : svg).push(`<path class="${cls}" data-f="${p ? p.id : ""}" data-t="${t.id}" d="${route(p, t)}" style="--c:${hl ? '#ffffff' : c}"/>`);
      }
    }
    svg.push(...links);
    let names = '';
    // Titres des phases, en haut de chaque colonne de phase.
    L.phX.forEach((x, k) => {
      const lock = k > state.phase;
      names += `<div class="rt-phase${L.phK[k] > state.phase ? ' lock' : ''}" style="left:${x + 18}px;top:${L.y0 - 34}px">${PHASE_LABEL[L.phK[k]]}</div>`;
    });

    const nodes = ALL.map((t) => {
      const [x, y] = pos(t), s0 = st.get(t.id), seen = s0 === 'seen', hid = s0 === 'hidden';
      const k = KINDS[techKind(t)];
      const flag = t.id === goal ? '<div class="rgoal">Objectif</div>' : '';
      if (hid) return `<div class="rn hidden${t.id === pickTech ? ' pick' : ''}${t.id === goal ? ' goal' : ''}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${laneOf(t).color}">${flag}<div class="ri"></div></div>`;
      return `<div class="rn ${s0}${t.id === pickTech ? ' pick' : ''}${t.id === goal ? ' goal' : ''}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${laneOf(t).color}">${flag}
        <div class="ri">${seen ? '?' : t.icon}${seen ? '' : `<i class="rk" title="${k[1]}">${k[0]}</i>`}</div><div class="rx"><div class="rnm">${seen ? 'Inconnue' : t.name}</div><div class="rst"></div></div></div>`;
    }).join('');
    const world = $('#rt-world');
    world.innerHTML = `<svg class="rt-links" style="overflow:visible">${svg.join('')}</svg>${names}
      <div class="rt-core"><b>${treeIdx ? '☉' : '✺'}</b><span>${treeIdx ? 'Système solaire' : 'Antimatière'}</span></div>${nodes}`;
    // Brouillard : grand ouvert sur ce qui est connu, léger sur les silhouettes (on devine la forme de l'arbre).
    fogHoles = [{ x: 0, y: 0, r: 190 }];
    for (const t of ALL) {
      const s0 = st.get(t.id), [x, y] = pos(t);
      fogHoles.push({ x, y, r: s0 === 'done' ? 135 : s0 === 'seen' ? 70 : s0 === 'hidden' ? 46 : 88 });
    }
    const all = [[0, 0], ...ALL.map(pos)];
    treeBounds = { x0: Math.min(...all.map((p) => p[0])), x1: Math.max(...all.map((p) => p[0])), y0: Math.min(...all.map((p) => p[1])), y1: Math.max(...all.map((p) => p[1])) };
    startFog();
  }
  applyTreeView();
  for (const n of $('#rt-world').querySelectorAll('.rn:not(.hidden)')) {
    const t = T[n.dataset.id], s0 = st.get(t.id);
    const txt = s0 === 'done' ? '✓' : s0 === 'run' ? `${Math.floor(researchProgress() * 100)} %` : s0 === 'seen' ? '' : pr(t.cost);
    const el = n.querySelector('.rst');
    if (el.textContent !== txt) el.textContent = txt;
    n.classList.toggle('poor', s0 === 'open' && state.rp < t.cost);
  }
  renderCard(st);
  drawMiniView();
}
// Centrer la vue sur un point du monde de l'arbre.
function centerTree(x, y) {
  const g = $('#rt-grid'), W = g.clientWidth - PANEL_W, H = g.clientHeight;
  if (!treeView) fitTree(true);
  treeView.x = 90 + (W - 90) / 2 - x * treeView.z; treeView.y = 64 + (H - 64) / 2 - y * treeView.z;
  applyTreeView();
}

// Vue d'ensemble (aucune recherche choisie) : à quoi sert l'arbre, comment le lire, où l'on en est.
function renderOverview(st) {
  const el = $('#rt-card');
  const { ALL } = treeLayout();
  const goal = goalTech();
  const sig = `ov|${treeIdx}|${state.techs.join(',')}|${state.phase}|${goal}|${state.res ? state.res.id : ''}`;
  if (cardSig === sig) return;
  cardSig = sig;
  const done = ALL.filter((t) => hasTech(t.id)).length;
  const branch = (L, ts, key) => {
    const d = ts.filter((t) => hasTech(t.id)).length, known = ts.some((t) => st.get(t.id) !== 'hidden');
    return `<button class="ov-b${known ? '' : ' dim'}" data-br="${key}" style="--c:${L.color}"><div><b>${known ? L.name : 'Branche inconnue'}</b><span>${known ? L.role : 'À découvrir plus loin dans l\'arbre.'}</span></div><em>${d}/${ts.length}</em><i style="width:${(d / ts.length * 100).toFixed(0)}%"></i></button>`;
  };
  const list = CATS.filter((C0) => ALL.some((t) => t.cat === C0.id)).map((C0) => [C0, ALL.filter((t) => t.cat === C0.id), C0.id]);
  const known = list.filter(([, ts]) => ts.some((t) => st.get(t.id) !== 'hidden'));
  const unk = list.filter((x) => !known.includes(x));
  const brs = known.map(([L, ts, k]) => branch(L, ts, k)).join('')
    + (unk.length ? `<div class="ov-unk">+ ${unk.length} branche${unk.length > 1 ? 's' : ''} encore inconnue${unk.length > 1 ? 's' : ''} (${unk.reduce((a, [, ts]) => a + ts.length, 0)} recherches), plus loin dans l'arbre</div>` : '');
  const g = goal && T[goal];
  el.innerHTML = `<div class="ov-p">Les recherches se paient en <b>points de recherche</b> (PR), produits par les laboratoires de la Lune puis par les observatoires. Une seule recherche avance à la fois ; elle prend du temps.</div>
    ${g ? `<button class="ov-goal" data-goal="${g.id}"><span>Objectif</span><b>${nodeState(g) === 'hidden' ? 'Une recherche encore inconnue' : g.name}</b><em>Elle ouvre le passage vers la phase suivante. Cliquez pour la situer.</em></button>` : ''}
    <div class="ov-k">Tout l'arbre <em>${done} / ${ALL.length} recherches</em></div>
    <svg id="ov-map"></svg>
    <div class="ov-lg"><span><i class="d done"></i>acquise</span><span><i class="d open"></i>disponible</span><span><i class="d seen">?</i>entrevue</span><span><i class="d hid"></i>inconnue</span></div>
    <div class="ov-lg">${['structure', 'up', 'theory', 'auto', 'colony', 'gate'].map((k) => `<span><b>${KINDS[k][0]}</b>${KINDS[k][1].toLowerCase()}</span>`).join('')}</div>
    <div class="ov-k">Branches</div><div class="ov-bs">${brs}</div>`;
  drawMiniView(true);
}
// Mini-carte de tout l'arbre (silhouettes comprises) avec le cadre de la vue.
function drawMiniView(full) {
  const m = $('#ov-map');
  if (!m) return;
  const L = treeLayout(), { ALL, P } = L;
  const x0 = -60, x1 = L.x1, y0 = L.y0 - 50, y1 = L.y1 + 20, W = 370, H = Math.round(W * (y1 - y0) / (x1 - x0));
  const sx = (x) => ((x - x0) / (x1 - x0)) * W, sy = (y) => ((y - y0) / (y1 - y0)) * H;
  if (full || !m.dataset.ok) {
    m.setAttribute('viewBox', `0 0 ${W} ${H}`); m.style.height = `${H}px`; m.dataset.ok = '1';
    const goal = goalTech();
    let h = L.phX.slice(1).map((x) => `<line x1="${sx(x)}" y1="0" x2="${sx(x)}" y2="${H}" class="mp"/>`).join('');
    for (const t of ALL) for (const r of t.req) { const a = P.get(r), b = P.get(t.id); if (!a) continue; h += `<line x1="${sx(a[0])}" y1="${sy(a[1])}" x2="${sx(b[0])}" y2="${sy(b[1])}" class="ml"/>`; }
    for (const t of ALL) {
      const [x, y] = P.get(t.id), s0 = nodeState(t), c = laneOf(t).color;
      h += `<circle cx="${sx(x)}" cy="${sy(y)}" r="${t.id === goal ? 4.5 : 3}" class="mn ${s0}${t.id === goal ? ' goal' : ''}" style="--c:${c}"/>`;
    }
    h += `<circle cx="${sx(0)}" cy="${sy(0)}" r="5" class="mn core"/><rect id="ov-vp" class="mv"/>`;
    m.innerHTML = h;
    m.onclick = (e) => {
      const r = m.getBoundingClientRect();
      centerTree(x0 + ((e.clientX - r.left) / r.width) * (x1 - x0), y0 + ((e.clientY - r.top) / r.height) * (y1 - y0));
      drawMiniView();
    };
  }
  // Cadre : la partie de l'arbre visible à l'écran.
  const g = $('#rt-grid'), vp = $('#ov-vp');
  if (!treeView || !vp) return;
  const wx0 = (90 - treeView.x) / treeView.z, wx1 = (g.clientWidth - PANEL_W - treeView.x) / treeView.z;
  const wy0 = (64 - treeView.y) / treeView.z, wy1 = (g.clientHeight - treeView.y) / treeView.z;
  vp.setAttribute('x', sx(wx0)); vp.setAttribute('y', sy(wy0)); vp.setAttribute('width', Math.max(4, sx(wx1) - sx(wx0))); vp.setAttribute('height', Math.max(4, sy(wy1) - sy(wy0)));
}

// Carte de la recherche choisie : nom, coût, durée, prérequis, lancement.

// ---------- Carte de recherche : ce que c'est, ce que ça apporte, ce que ça coûte ----------
const LOCN = { planet: 'sur Berceau', moon: 'sur la Lune', sun: 'autour de l\'étoile', system: 'dans tout le système', porte: 'au trou de ver' };
const bName = (id) => B[id].name;
const locText = (b) => LOCN[b.loc] || (PL[b.loc] ? `sur ${PL[b.loc].name}` : '');
function feedLines(bid) {
  const out = [];
  const f = FEEDS[bid];
  if (f) {
    const [tg, pct] = f;
    const to = tg.startsWith('ptype:') ? `toutes les méthodes des ${PTYPES[tg.slice(6)].short.toLowerCase()}` : bName(tg);
    out.push(`Chaque exemplaire renforce ${to} de +${(pct * 100).toLocaleString('fr-FR')} %`);
  }
  for (const [src, [tg, pct]] of Object.entries(FEEDS)) if (tg === bid) out.push(`Renforcée par ${bName(src)} : +${(pct * 100).toLocaleString('fr-FR')} % par exemplaire`);
  return out;
}
// Gain mesuré : on applique la recherche pour de faux, on relève production, recherche et tir, puis on revient en arrière.
function measure(t) {
  const before = state.techs.slice();
  const read = () => { invalidate(); return { am: rate(), rp: rpRate(), click: clickValue(), rs: researchSpeed() }; };
  const has = before.includes(t.id);
  let a, b;
  if (has) { b = read(); state.techs = before.filter((x) => x !== t.id); a = read(); }
  else {
    a = read();
    state.techs = before.concat(t.id);
    if (t.effect && t.effect.doctrine) state.techs = state.techs.filter((x) => x === t.id || !(T[x].effect && T[x].effect.doctrine));
    b = read();
  }
  state.techs = before; invalidate();
  return { a, b, has };
}
const pctTxt = (a, b) => (a > 0 ? `+${Math.round((b / a - 1) * 1000) / 10} %`.replace('.', ',') : '');
export function techInfo(t) {
  const e = t.effect, gains = [], costs = [], notes = [];
  let tag = 'Amélioration', st = null;
  if (t.unlock) {
    const b = B[t.unlock];
    tag = 'Nouvelle structure';
    st = { b, lines: [
      `Se construit ${locText(b)} · premier exemplaire : ${b.res === 'rp' ? am(b.cost) : am(b.cost)}`,
      b.res === 'rp' ? `Chaque observatoire / laboratoire produit ${pr(b.prod)} par seconde au départ` : `Chaque exemplaire produit ${am(b.prod)} par seconde au départ`,
      ...feedLines(b.id),
    ] };
    gains.push(`Débloque la structure <b>${b.name}</b>, à construire avec de l'antimatière`);
  }
  if (typeof e === 'string') {
    const S = {
      radar: ['Ciel', 'Deux fois plus d\'astéroïdes passent près de Berceau'],
      traj: ['Ciel', 'Les astéroïdes attrapés à la main rapportent ×2'],
      mine: ['Ciel', 'Chaque astéroïde capturé (à la main ou par les capteurs) rapporte ×3'],
      veille: ['Ciel', 'Les anomalies du ciel (comètes, éruptions…) apparaissent deux fois plus souvent et restent 50 % plus longtemps'],
      queue: ['Méthode de recherche', 'Une file d\'attente de trois recherches : elles s\'enchaînent seules'],
      auto0: ['Automatisation', 'Achat automatique sur Berceau et la Lune, méthode par méthode (jamais plus de 10 % du stock par achat)'],
      auto1: ['Automatisation', 'L\'achat automatique s\'étend aux colonies, à l\'étoile et au trou de ver'],
      autotier: ['Automatisation', 'Les paliers des méthodes en achat automatique s\'achètent seuls (jamais plus du quart de vos points de recherche)'],
      cap0: ['Capteurs', 'Capte seuls les comètes et les rayons cosmiques manqués : un peu de glace et de métal'],
      cap1: ['Capteurs', 'Capte seuls les éruptions solaires et les sursauts gamma manqués : un peu de terres rares'],
      cap2: ['Capteurs', 'Capte seuls les fluctuations du vide et les échos manqués : un peu de terres rares'],
      surveyplus: ['Exploration', 'Quatre balayages de plus sur la grille d\'exploration de chaque monde'],
      autosurvey: ['Automatisation', 'Les mondes s\'explorent seuls à l\'arrivée de la sonde : richesse ×1,05 environ, site remarquable trouvé une fois sur trois'],
      belt: ['Ceinture', 'Ouvre la page Ceinture : gisements, forage à la main, aire de conteneurs et raffinerie ; sonde de minage au chantier'],
      autodrill: ['Automatisation', 'Les sondes de minage forent seules (minerai 15 % moins pur qu\'à la main)'],
      autocrane: ['Automatisation', 'Les conteneurs vont seuls vers la bonne entrée de la raffinerie'],
      autosep: ['Automatisation', 'Le séparateur de la raffinerie se règle seul, un peu à côté du meilleur réglage'],
      minefleet: ['Ceinture', 'Six sondes de minage au lieu de trois'],
      crews: ['Automatisation', 'Trois équipes de plus à affecter aux automatisations des modules'],
      autoplus_b: ['Automatisation', 'Améliore les automatismes des modules de Berceau et de la Lune : lasers au plus près du pic, bobines vite rééquilibrées, synchroniseur jusqu\'au combo ×12'],
      autoplus_y: ['Automatisation', 'Lancements automatiques avec un bon calcul de tir (précision 90 %) ; fabrication continue jusqu\'à 20 % du stock'],
      autoplus_s: ['Automatisation', 'Exploration automatique : richesse ×1,2 en moyenne, site remarquable trouvé une fois sur deux'],
      autoplus_c: ['Automatisation', 'Foreuses autonomes : minerai 95 % aussi pur qu\'à la main ; séparateur asservi presque au meilleur réglage'],
      autoplus_d: ['Automatisation', 'La pose automatique de l\'essaim choisit toujours la meilleure case'],
      autodyson: ['Automatisation', 'Les sondes de l\'essaim se posent seules sur la sphère, sur une des meilleures cases'],
      autorepair: ['Automatisation', 'Les panneaux de l\'essaim endommagés par les éruptions sont réparés seuls (5 t de métal chacun)'],
      nav: ['Expédition', `Fait apparaître la jauge de l'expédition vers le système solaire (carburant : ${am(critMass(0))} en stock)`],
      autoaim: ['Automatisation', 'La fréquence des lasers suit seule le pic d\'absorption (page Modules, onglet Lasers) : environ ×1,2 au lieu de ×1,3 réglé à la main'],
      autocoil: ['Automatisation', 'Les bobines des pièges reviennent seules vers l\'équilibre (page Modules, onglet Pièges)'],
      autosync: ['Automatisation', 'L\'anneau fait ses collisions seul jusqu\'au combo ×6 ; au-delà, à vous de cliquer'],
      catslots: ['Catapulte', 'Deux soutes de plus à remplir (régolithe, hélium-3 ou glace)'],
      catlong: ['Catapulte', 'Un calcul de trajectoire reste bon 150 s au lieu de 60'],
      catfast: ['Catapulte', 'Un calcul de trajectoire prend 2 s au lieu de 6'],
      autocat: ['Automatisation', 'La catapulte refait seule son calcul de trajectoire à chaque expiration (précision moyenne)'],
      autofocus: ['Automatisation', 'L\'extraction du vide favorise seule la particule la plus demandée par les recettes'],
      autorecipe: ['Automatisation', 'Accélérateurs et collisionneur prennent seuls la meilleure recette dont ils ont les particules'],
      ions: ['Particules', 'L\'extraction du vide produit des ions lourds ; deux recettes nouvelles : ions sur plomb (×2,2) et ions contre ions au collisionneur (×2,6)'],
      autobuild: ['Automatisation', 'Le chantier stellaire fabrique en continu le modèle de sonde choisi (jamais plus de 10 % du stock par sonde)'],
      autolaunch: ['Automatisation', 'Les sondes prêtes partent seules : l\'essaim vers l\'étoile, l\'exploration vers le monde inconnu le plus proche'],
    }[e];
    if (S) { tag = S[0]; gains.push(S[1]); }
    if (e === 'nav') gains.push('Ouvre le chantier stellaire de Berceau : on y fabrique les sondes d\'exploration (et plus tard celles de l\'essaim de Dyson)');
    if (e.startsWith('auto') && e !== 'auto0' && e !== 'auto1' && e !== 'autotier') notes.push('Le réglage fait à la main reste un peu meilleur. Une automatisation ne tourne que si une équipe y est affectée, sur le module lui-même.');
        if (e.startsWith('cap')) notes.push('Une anomalie captée par une structure donne peu de minerai et aucun bonus : l\'attraper au clic en donne le double, plus un bonus.');
  } else if (e) {
    if (e.mult) gains.push(`${bName(e.mult)} : ${B[e.mult].res === 'rp' ? 'recherche' : 'production'} ×${String(e.x).replace('.', ',')}`);
    if (e.global) { tag = 'Théorie'; gains.push(`Toute la production ×${String(e.global).replace('.', ',')}`); }
    if (e.click) { tag = 'Tir manuel'; gains.push(`Chaque tir manuel rapporte ×${e.click}`); }
    if (e.clickpct) { tag = 'Tir manuel'; gains.push(`Chaque tir manuel rapporte en plus ${e.clickpct * 100} % de la production par seconde`); }
    if (e.rspeed) { tag = 'Méthode de recherche'; gains.push(`Toutes les recherches avancent ×${String(e.rspeed).replace('.', ',')} plus vite`); }
    if (e.colonize) {
      tag = 'Colonisation';
      const pls = PLANETS.filter((p) => p.type === e.colonize);
      gains.push(`Permet de coloniser ${pls.map((p) => `<b>${p.name}</b> (${am(p.col)})`).join(', ')}`);
      gains.push(`Chaque colonie ouvre sa première méthode : ${PTYPES[e.colonize].kinds[0].name}`);
    }
    if (e.kind) {
      tag = 'Nouvelle structure';
      const K = PTYPES[e.type].kinds[e.kind];
      gains.push(`Débloque <b>${K.name}</b> sur chaque planète ${PTYPES[e.type].name.toLowerCase()} colonisée`);
      st = { b: null, k: K, lines: [K.desc, `Se construit avec de l'antimatière, sur chaque colonie de ce type ; plus la planète est lointaine, plus elle coûte et rapporte`] };
    }
    if (e.ptype && !e.doctrine) gains.push(`Toutes les méthodes des ${PTYPES[e.ptype].short.toLowerCase()} ×${e.x}`);
    if (e.doctrine) {
      tag = 'Doctrine';
      gains.push(`Toutes les méthodes des ${PTYPES[e.ptype].short.toLowerCase()} ×${e.x}`);
      const d = doctrine();
      costs.push(d && d.id !== t.id ? `Remplace la doctrine en place : <b>${d.name}</b> (son bonus ×4 est perdu)` : 'Une seule doctrine à la fois : en rechercher une autre plus tard retirera celle-ci');
    }
    if (e.colony) { tag = 'Théorie'; gains.push(`Toute la production +${e.colony * 100} % par planète colonisée (actuellement ${state.colonies.length} : +${state.colonies.length * e.colony * 100} %)`); }
    if (e.home) gains.push(`Méthodes de Berceau ×${e.home}`);
  }
  if (PHASE_GATES.includes(t.id) && t.id !== 'l-nav') gains.push('Fait apparaître la jauge de passage vers la phase suivante');
  if (t.id === 'w-germe') tag = 'Passage de phase';
  // Mesure réelle, avec la partie en cours.
  const m = measure(t);
  const live = [];
  if (m.b.am !== m.a.am) live.push(`${m.has ? 'Apporte' : 'Production'} ${m.has ? `${am(m.b.am - m.a.am)}/s` : `${am(m.a.am)}/s → ${am(m.b.am)}/s`} (${pctTxt(m.a.am, m.b.am)})`);
  if (m.b.rp !== m.a.rp) live.push(`Recherche ${pr(m.a.rp)}/s → ${pr(m.b.rp)}/s (${pctTxt(m.a.rp, m.b.rp)})`);
  if (m.b.click !== m.a.click) live.push(`Tir manuel ${am(m.a.click)} → ${am(m.b.click)} par tir`);
  if (m.b.rs !== m.a.rs) live.push(`Vitesse de recherche ${pctTxt(m.a.rs, m.b.rs)}`);
  if (!live.length && e && typeof e === 'object' && (e.mult || e.ptype)) live.push('Rien pour l\'instant : vous n\'en possédez aucun exemplaire');
  if (st && st.b) costs.push(`Chaque exemplaire se paie en antimatière ; le prix monte de ${Math.round((growth(st.b) - 1) * 100)} % à chaque achat`);
  else if (st) costs.push('Chaque exemplaire se paie en antimatière ; le prix monte à chaque achat');
  if (e === 'nav' || t.id === 'w-germe') costs.push('Le passage lui-même consommera la masse critique, prise sur le stock d\'antimatière');
  if (!costs.length) costs.push('Rien n\'est retiré : le bonus s\'ajoute à tout le reste');
  else if (!(e && e.doctrine)) costs.unshift('Rien n\'est retiré de ce que vous avez déjà');
  const next = [...TECHS, ...SYS_TECHS].filter((x) => x.req.includes(t.id) && nodeState(x) !== 'hidden').map((x) => x.name);
  return { tag, gains, costs, notes, st, live, liveDone: m.has, next };
}
function cardBody(t) {
  const I = techInfo(t);
  const sec = (k, cls, arr) => arr.length ? `<div class="rc-s ${cls}"><div class="rc-sk">${k}</div>${arr.map((x) => `<div class="rc-li">${x}</div>`).join('')}</div>` : '';
  const stc = I.st ? `<div class="rc-st"><div class="rc-sk">${I.st.b ? `<i style="color:${I.st.b.color}">${I.st.b.icon}</i> ${I.st.b.name}` : `<i>${I.st.k.icon}</i> ${I.st.k.name}`}</div>${I.st.b ? `<div class="rc-li dim">${I.st.b.desc}</div>` : ''}${I.st.lines.map((x) => `<div class="rc-li">${x}</div>`).join('')}</div>` : '';
  return `<div class="rc-tag">${I.tag}</div><div class="rc-d">${t.desc}</div>
    ${sec('Ce que ça apporte', 'plus', I.gains)}${stc}
    ${sec(I.liveDone ? 'Dans votre partie' : 'Dans votre partie, tout de suite', 'live', I.live)}
    ${sec('Ce que ça coûte ou retire', 'minus', I.costs)}
    ${sec('À savoir', 'note', I.notes)}
    ${I.next.length ? `<div class="rc-nx">Ouvre ensuite : ${I.next.join(' · ')}</div>` : ''}`;
}
function renderCard(st) {
  const el = $('#rt-card');
  const t = pickTech && T[pickTech];
  $('#rt-cardx').hidden = !t;
  $('#rt-cardw .fw-t').textContent = t ? 'Recherche' : 'Arbre de recherche';
  if (!t) { renderOverview(st); return; }
  const s0 = st.get(t.id), L = laneOf(t), seen = s0 === 'seen';
  if (s0 === 'hidden') {
    const sg = `h|${t.id}|${t.id === goalTech()}`;
    if (cardSig !== sg) {
      cardSig = sg;
      const isGoal = t.id === goalTech();
      el.innerHTML = `<div class="rc-k" style="color:${L.color}">${L.name} · inconnue</div>
        <div class="rc-h" style="--c:${L.color}"><div class="ri">·</div><div class="rc-n">Recherche inconnue</div></div>
        <div class="rc-d">Elle se trouve dans la branche <b>${L.name}</b>, en ${PHASE_LABEL[gatePhase(t)].toLowerCase()}. Acquérez les recherches qui y mènent pour la découvrir.</div>
        ${isGoal ? '<div class="rc-s note"><div class="rc-sk">Objectif</div><div class="rc-li">C\'est la recherche qui ouvre le passage vers la phase suivante : suivez les liens qui y mènent.</div></div>' : ''}
        <div class="rc-r"><span class="rc-rk">Il faut d'abord</span>${t.req.map((r) => `<span class="${hasTech(r) ? 'ok' : 'no'}">${hasTech(r) ? '✓' : '✕'} ${nodeState(T[r]) === 'hidden' ? 'Recherche inconnue' : T[r].name}</span>`).join('')}</div>`;
    }
    return;
  }
  const runOther = state.res && state.res.id !== t.id;
  const phaseLock = gatePhase(t) > state.phase;
  const sig = `${t.id}|${s0}|${runOther}|${phaseLock}|${state.techs.length}|${state.rq.join(',')}`;
  if (sig !== cardSig) {
    cardSig = sig;
    const reqs = t.req.map((r) => `<span class="${hasTech(r) ? 'ok' : 'no'}">${hasTech(r) ? '✓' : '✕'} ${nodeState(T[r]) === 'hidden' ? 'Recherche inconnue' : T[r].name}</span>`).join('');
    let act = '';
    if (s0 === 'done') act = '<div class="rc-done">✓ Recherche acquise</div>';
    else if (s0 === 'run') act = `<div class="rc-run"><div class="rc-bar"><i></i></div><div class="rc-left"></div><button data-act="cancel">Annuler (points rendus)</button></div>`;
    else if (phaseLock) act = `<div class="rc-lock">Disponible en phase ${PHASES[gatePhase(t)].num}</div>`;
    else if (t.grant) act = `<div class="rc-lock">Ne se recherche pas : achevez la sphère de Dyson (${state.owned.dyson || 0} / ${NCELL} panneaux), puis posez le germe.</div>`;
    else if (seen) act = '<div class="rc-lock">Prérequis manquant</div>';
    else if (runOther && state.rq.includes(t.id)) act = `<div class="rc-run"><div class="rc-left">Dans la file d'attente (${state.rq.indexOf(t.id) + 1}/${queueMax()})</div><button data-act="unqueue">Retirer de la file</button></div>`;
    else if (runOther && queueMax() && state.rq.length < queueMax()) act = `<button class="rc-go" data-act="queue"><span>Ajouter à la file (${state.rq.length}/${queueMax()})</span><b></b></button>`;
    else if (runOther) act = `<div class="rc-lock">Une recherche est déjà en cours : ${T[state.res.id].name}${queueMax() ? ' · file pleine' : ''}</div>`;
    else act = '<button class="rc-go" data-act="go"><span>Lancer la recherche</span><b></b></button>';
    el.innerHTML = `<div class="rc-k" style="color:${L.color}">${L.name} · ${{ done: 'acquise', run: 'en cours', open: 'disponible', seen: 'entrevue' }[s0]}</div>
      <div class="rc-h" style="--c:${L.color}"><div class="ri">${seen ? '?' : t.icon}</div><div class="rc-n">${seen ? 'Recherche inconnue' : t.name}</div></div>
      ${seen ? '<div class="rc-d">Ses prérequis ne sont pas encore tous acquis : on ne sait pas encore ce qu\'elle apporte.</div>' : cardBody(t)}
      <div class="rc-g"><div><span>Coût</span><b>${pr(t.cost)}</b></div><div><span>Durée</span><b>${dur(researchTime(t) / researchSpeed())}</b></div></div>
      ${reqs || t.need ? `<div class="rc-r"><span class="rc-rk">Prérequis</span>${reqs}${t.need ? `<span class="rc-need"></span>` : ''}</div>` : ''}
      ${act}`;
  }
  const go = el.querySelector('.rc-go');
  if (go) { go.classList.toggle('no', state.rp < t.cost || (t.need && rate() < t.need)); go.querySelector('b').textContent = pr(t.cost); }
  const nd = el.querySelector('.rc-need');
  if (nd) { const ok = rate() >= t.need, tx = `${ok ? '✓' : '✕'} Production ${fmt(t.need)} AM/s${ok ? '' : ` (actuelle ${fmt(rate())})`}`; nd.className = `rc-need ${ok ? 'ok' : 'no'}`; if (nd.textContent !== tx) nd.textContent = tx; }
  if (s0 === 'run') {
    el.querySelector('.rc-bar i').style.width = `${(researchProgress() * 100).toFixed(1)}%`;
    el.querySelector('.rc-left').textContent = `Reste ${dur(state.res.left / researchSpeed())}`;
  }
}

// Recherche en cours, sur la vue principale (fenêtre déplaçable) : anneau de progression et file d'attente.
function renderResearchWidget() {
  const w = $('#rwin');
  w.hidden = !state.res;
  if (w.hidden) return;
  const r = state.res, t = T[r.id], L = laneOf(t);
  const sig = `${r.id}|${state.rq.join(',')}`;
  if (w.dataset.sig !== sig) {
    w.dataset.sig = sig;
    $('#rw-ic').textContent = t.icon; $('#rw-ic').style.color = L.color;
    $('#rw-k').textContent = L.name; $('#rw-k').style.color = L.color;
    $('#rw-n').textContent = t.name;
    $('#rw-q').innerHTML = state.rq.map((id, k) => `<div><span>${k + 1}</span>${T[id].icon} ${T[id].name}<button data-unq="${id}" title="Retirer de la file">✕</button></div>`).join('');
    $('#rw-q').hidden = !state.rq.length;
  }
  const p = researchProgress();
  $('#rw-ring').style.setProperty('--p', (p * 100).toFixed(1));
  $('#rw-tm').innerHTML = `<b>${Math.floor(p * 100)} %</b> · reste ${dur(r.left / researchSpeed())}`;
}

// Fin d'une recherche : annonce.
function announceResearch() {
  while (state.resDone && state.resDone.length) {
    const t = T[state.resDone.shift()];
    if (!t) continue;
    if (t.unlock) Sfx.unlock(true);
    toast(`<b>Recherche terminée</b><br>${t.name}${t.unlock ? ` : ${BUILDINGS.find((b) => b.id === t.unlock).name} débloqué.` : '.'}${PHASE_GATES.includes(t.id) ? '<br>La jauge de passage vers la phase suivante apparaît en haut de l\'écran.' : ''}`, t.unlock || PHASE_GATES.includes(t.id) ? 7 : 4, t.unlock || PHASE_GATES.includes(t.id) ? 'unlock' : 'ok');
    treeSig = ''; cardSig = ''; listSig = '';
  }
}

// ---------- Infobulle ----------

let tipFor = null;
function showTip(t) {
  if (!$('#modal').hidden) return;
  tipFor = t;
  const tip = $('#tooltip');
  if (t.classList.contains('tier')) {
    const u = U[t.dataset.up];
    tip.style.setProperty('--c', u.color);
    tip.innerHTML = `<div class="tt-kick">${u.group}${u.badge ? ` · palier ${u.badge}` : ''}</div>
      <div class="tt-head"><b>${u.name}</b><span class="rp ${state.rp < u.cost ? 'red' : ''}">${pr(u.cost)}</span></div>
      <div class="tt-desc">${u.desc}</div>`;
  } else {
    const b = B[t.dataset.id];
    const n = state.owned[b.id], each = prodEach(b.id), tot = each * n, r = rate();
    tip.style.setProperty('--c', b.color);
    tip.innerHTML = `<div class="tt-kick">Méthode de production · palier ${tierOf(b.id)}/5</div>
      <div class="tt-head"><b>${b.name}</b><span class="${state.am < costOf(b, qty) ? 'red' : ''}">${am(costOf(b, qty))}</span></div>
      <div class="tt-desc">${b.desc}</div>
      <div class="tt-stats"><span>Par ${b.unit} : <b>${fmt(each)} ${unitOf(b)}/s</b></span>
      ${n ? `<span>${n} ${n > 1 ? b.units : b.unit} : <b>${fmt(tot)} ${unitOf(b)}/s</b>${b.res === 'rp' ? '' : ` · ${r ? Math.round((tot / r) * 100) : 0} % du total`}</span>` : ''}
      ${b.id === 'capteur' && n ? `<span>Interception automatique : <b>${Math.round(captureChance() * 100)} %</b> des astéroïdes</span>` : ''}</div>`;
  }
  tip.style.display = 'block';
  const r = t.getBoundingClientRect();
  const shop = $('#prod').getBoundingClientRect();
  const y = Math.min(window.innerHeight - tip.offsetHeight - 8, Math.max(8, r.top + r.height / 2 - tip.offsetHeight / 2));
  // à gauche de la fenêtre de production, ou à droite si elle est collée au bord gauche
  tip.style.left = `${shop.left > tip.offsetWidth + 20 ? shop.left - tip.offsetWidth - 12 : shop.right + 12}px`;
  tip.style.top = `${y}px`;
}
function hideTip() { tipFor = null; $('#tooltip').style.display = 'none'; }

// ---------- Compteur et objectif ----------

function renderHud() {
  const r = rate();
  $('#rate').textContent = `+${fmt(netRate())} par seconde`;
  const rr = rpRate();
  $('#rp').hidden = state.rp <= 0 && rr <= 0;
  $('#rp-v').textContent = fmt(state.rp);
  $('#rp-r').textContent = `+${fmt(rr)} /s`;
  const now = Date.now();
  $('#buffs').innerHTML = state.buffs.filter((b) => b.until > now)
    .map((b) => { const left = (b.until - now) / 1000, k = b.kind === 'click' ? ['⌖', 'tirs'] : ['▲', 'prod.'];
      return `<span class="buff bk-${b.kind}" title="${b.name} : encore ${Math.ceil(left)} s"><i>${k[0]}</i><b>×${String(b.x).replace('.', ',')}</b><em>${Math.ceil(left)} s</em><s style="width:${Math.max(0, Math.min(100, left / (b.secs || left) * 100)).toFixed(1)}%"></s></span>`; }).join('');

  // Jauge de phase, en haut : masse critique à accumuler, bouton de passage quand elle est en stock.
  const p = phaseInfo(), boss = $('#boss');
  if (state.wormOpen) {
    boss.hidden = false; boss.classList.remove('gated'); boss.classList.add('ready', 'end');
    $('#boss-title').textContent = 'Trou de ver ouvert · fin de l\'alpha';
    $('#boss-num').textContent = '';
    $('#boss-fill').style.width = '100%';
    $('#boss-sub').textContent = 'Merci d\'avoir joué ! Vous pouvez continuer à faire grandir votre système.';
    $('#expand').hidden = false;
    $('#expand').textContent = 'Revoir le message de fin';
  } else {
    boss.classList.remove('end');
    const gateT = p.gate && (T[p.gate] || p.gate === 'dyson');
    const seedGate = p.gate === 'seed';
    const net = netRate(), eta = net > 0 ? Math.max(0, (p.mass - state.am) / net) : 0;
    const etaS = eta < 120 ? Math.ceil(eta) + ' s' : eta < 7200 ? Math.ceil(eta / 60) + ' min' : (eta / 3600).toFixed(1).replace('.', ',') + ' h';
    // Pas de jauge tant que la recherche de passage n'est pas faite (Navigation interplanétaire, puis germe de trou de ver).
    boss.hidden = !!gateT;
    boss.classList.remove('gated');
    if (seedGate) {
      $('#boss-title').textContent = 'Sphère de Dyson achevée · un germe de trou de ver est né';
      $('#boss-num').textContent = '';
      $('#boss-fill').style.width = '0%';
      $('#boss-sub').textContent = 'Posez-le près de l\'étoile : la jauge de masse critique apparaîtra.';
      boss.classList.add('ready');
    } else if (!gateT) {
      $('#boss-title').textContent = p.lastPlayable ? `Phase ${p.num} · masse critique du germe` : state.phase === 0 ? 'Expédition vers le système solaire · carburant' : `Phase ${p.num} · masse critique vers ${p.next}`;
      $('#boss-num').textContent = `${fmt(Math.min(state.am, p.mass))} / ${fmt(p.mass)} AM`;
      $('#boss-fill').style.width = `${(p.progress * 100).toFixed(3)}%`;
      $('#boss-sub').textContent = p.ready ? `Prête : le passage consommera ${fmt(p.mass)} AM du stock` : net > 0 ? `Atteinte dans ${etaS} au rythme actuel` : 'Production à l\'arrêt';
      boss.classList.toggle('ready', p.ready);
    }
    $('#expand').hidden = !p.ready && !seedGate;
    $('#expand').textContent = seedGate ? 'Poser le germe près de l\'étoile' : `${p.cta} · −${fmt(p.mass)} AM`;
  }
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// Nombre court pour le menu de gauche : 1,12 M, 3,4 Md…
function short(n) {
  const u = [[1e12, 'B'], [1e9, 'Md'], [1e6, 'M'], [1e4, 'k']];
  for (const [v, l] of u) if (n >= v) return `${(n / v).toLocaleString('fr-FR', { maximumFractionDigits: n / v < 10 ? 2 : n / v < 100 ? 1 : 0 })} ${l}`;
  return fmt(n);
}

export function refresh() {
  tickEvents();
  tickFeats();
  renderFeats();
  renderBelt();
  renderFond();
  renderObjectives();
  renderTopParts();
  renderInst();
  renderPins();
  renderSys();
  renderYard();
  drainGameEvents();
  announceResearch();
  renderHud();
  renderTree();
  renderList();
  checkUnlocks();
  renderGuide();
  if (tipFor && document.body.contains(tipFor) && tipFor.dataset.id) showTip(tipFor);
  else if (tipFor) hideTip();
}

// ---------- Guide intégré : une bulle à côté de l'élément concerné, un cadre autour ----------
let gdKey = '', gdShown = null, gdTarget = null;
const gdVis = (el) => { if (!el || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
function guideFind() {
  const g = state.guide;
  if (g.off) return null;
  const c = { page, tab: instTab, pick: pickTech };
  for (const s of GUIDE_STEPS) {
    if (g.done.includes(s.id)) continue;
    let ok = false; try { ok = !s.when || !!s.when(); } catch { ok = false; }
    if (!ok) continue;
    if (s.until) { let u = false; try { u = !!s.until(c); } catch { u = false; } if (u) { g.done.push(s.id); continue; } }
    if (s.page !== '*' && s.page !== page) {
      if (!s.lead || !s.page) continue;
      const btn = $(PAGES[s.page][1]);
      if (gdVis(btn)) return { s, el: btn, go: `Ouvrez la page <b>${PAGE_NAME[s.page]}</b>.` };
      continue;
    }
    if (s.tab && instTab !== s.tab) {
      if (!s.lead) continue;
      const tb = $(`#in-tabs [data-itab="${s.tab}"]`);
      if (gdVis(tb)) return { s, el: tb, go: `Ouvrez l'onglet <b>${TAB_NAME[s.tab]}</b>.` };
      continue;
    }
    if (s.sel === '@planet') { if (page) continue; return { s, el: 'planet' }; }
    const el = document.querySelector(s.sel);
    if (gdVis(el)) return { s, el };
  }
  return null;
}
function renderGuide() {
  let f = guideFind();
  if (!$('#modal').hidden) f = null;
  // Une étape « once » (événement du ciel) est apprise dès qu'elle a été montrée puis a disparu.
  if (gdShown && gdShown.once && (!f || f.s !== gdShown) && !state.guide.done.includes(gdShown.id)) state.guide.done.push(gdShown.id);
  gdShown = f ? f.s : null;
  const box = $('#gd');
  if (!f) { box.hidden = true; $('#gd-ring').hidden = true; gdTarget = null; gdKey = ''; return; }
  const key = f.s.id + (f.go || '');
  if (key !== gdKey) {
    gdKey = key;
    const n = GUIDE_STEPS.filter((s) => state.guide.done.includes(s.id)).length;
    box.innerHTML = `<div class="gd-k"><span>Guide</span><em>${n + 1} / ${GUIDE_STEPS.length}</em></div><b class="gd-t">${f.s.t}</b><p>${f.go || f.s.x}</p>
      <div class="gd-a">${f.s.ok && !f.go ? '<button class="gd-ok" data-gd="ok">Compris</button>' : ''}<button data-gd="skip">Passer</button><button data-gd="off">Couper le guide</button></div><i class="gd-ar"></i>`;
  }
  gdTarget = f.el;
  box.hidden = false; $('#gd-ring').hidden = false;
  guidePlace();
}
function guidePlace() {
  const box = $('#gd');
  if (box.hidden || !gdTarget) return;
  let r;
  if (gdTarget === 'planet') { const o = cb.bodyOnScreen && cb.bodyOnScreen(state.view === 'moon' ? 'moon' : 'planet'); if (!o) return; const k = o.r * 1.04; r = { left: o.x - k, top: o.y - k, right: o.x + k, bottom: o.y + k }; }
  else { if (!document.body.contains(gdTarget)) return; r = gdTarget.getBoundingClientRect(); }
  const ring = $('#gd-ring'), P = 5;
  Object.assign(ring.style, { left: `${r.left - P}px`, top: `${r.top - P}px`, width: `${r.right - r.left + 2 * P}px`, height: `${r.bottom - r.top + 2 * P}px` });
  ring.classList.toggle('round', gdTarget === 'planet');
  const bw = box.offsetWidth, bh = box.offsetHeight, W = innerWidth, H = innerHeight, G = 16, cy = (r.top + r.bottom) / 2, cx = (r.left + r.right) / 2;
  const clampY = (v) => Math.max(70, Math.min(H - bh - 10, v)), clampX = (v) => Math.max(10, Math.min(W - bw - 10, v));
  const opts = [
    ['r', r.right + G, clampY(cy - bh / 2), r.right + G + bw <= W - 10],
    ['l', r.left - G - bw, clampY(cy - bh / 2), r.left - G - bw >= 10],
    ['b', clampX(cx - bw / 2), r.bottom + G, r.bottom + G + bh <= H - 10],
    ['t', clampX(cx - bw / 2), r.top - G - bh, r.top - G - bh >= 70],
  ];
  const o = opts.find((q) => q[3]) || ['i', clampX(r.right - bw - 12), clampY(r.top + 12), true];
  box.style.left = `${o[1]}px`; box.style.top = `${o[2]}px`; box.dataset.side = o[0];
  const ar = box.querySelector('.gd-ar');
  if (ar) { if (o[0] === 'r' || o[0] === 'l') { ar.style.top = `${Math.max(12, Math.min(bh - 12, cy - o[2]))}px`; ar.style.left = ''; } else { ar.style.left = `${Math.max(12, Math.min(bw - 12, cx - o[1]))}px`; ar.style.top = ''; } }
}
function initGuide() {
  $('#gd').addEventListener('click', (e) => {
    const b = e.target.closest('[data-gd]'); if (!b || !gdShown) return;
    if (b.dataset.gd === 'off') { state.guide.off = true; toast('Guide coupé. Paramètres › Guide pour le remettre.', 4, 'info'); syncGuideOpt(); }
    else state.guide.done.push(gdShown.id);
    Sfx.tick(); save(); gdKey = ''; renderGuide();
  });
  $('#gd-on').addEventListener('change', (e) => { state.guide.off = !e.target.checked; save(); renderGuide(); });
  $('#gd-reset').addEventListener('click', () => { state.guide.done = []; state.guide.off = false; syncGuideOpt(); save(); gdKey = ''; renderGuide(); toast('Les explications reviendront au fil de la partie.', 3, 'info'); });
  syncGuideOpt();
  const loop = () => { requestAnimationFrame(loop); guidePlace(); };
  requestAnimationFrame(loop);
}
const syncGuideOpt = () => { $('#gd-on').checked = !state.guide.off; };

export function setTab() { psel = null; listSig = ''; hideTip(); refresh(true); }

// ---------- Pop-up ----------

const queue = [];
function checkUnlocks() {
  for (const b of BUILDINGS) {
    if (!state.seen.includes(b.id) && revealed(b)) {
      state.seen.push(b.id);
      // Une méthode de planète ne se présente qu'une fois, sur la première planète où elle apparaît.
      if (b.base) continue; // la même méthode qu'à Berceau, dans un autre système : rien de nouveau à présenter
      queue.push(() => methodPopup(b));
    }
  }
  if ($('#modal').hidden && queue.length) queue.shift()();
}

function openModal(color, html) {
  const box = $('#modal .m-box');
  box.style.setProperty('--c', color);
  box.innerHTML = html;
  $('#modal').hidden = false;
  hideTip();
}
function closeModal() {
  $('#modal').hidden = true;
  save();
  if (queue.length) setTimeout(() => queue.length && $('#modal').hidden && queue.shift()(), 250);
}

function methodPopup(b) {
  Sfx.unlock();
  const p = PHASES[b.phase];
  listSig = '';
  openModal(b.color, `
    <div class="m-kick">Nouvelle méthode de production</div>
    <div class="hex"><span>${b.icon}</span></div>
    <div class="m-name">${b.name}</div>
    <div class="m-sub">${b.planet ? `${PTYPES[b.ptype].name} · ${PL[b.planet].name}` : `Phase ${p.num} · ${p.name}`}</div>
    <p class="m-desc">${b.desc}</p>
    <div class="m-stats">
      <div><label>Par ${b.unit}</label><b>${fmt(b.prod)} ${unitOf(b)}/s</b></div>
      <div><label>Coût</label><b>${am(costOf(b, 1))}</b></div>
      <div><label>Améliorations</label><b>5 paliers</b></div>
    </div>
    <button class="cta">Lancer la production</button>`);
}

export function phasePopup(i, sub) {
  const p = PHASES[i];
  queue.unshift(() => (Sfx.unlock(true), openModal('#b07bff', `
    <div class="m-kick">Expansion</div>
    <div class="hex"><span>◈</span></div>
    <div class="m-name">${p.name}</div>
    <div class="m-sub">Phase ${p.num}</div>
    <p class="m-desc">${sub}</p>
    <button class="cta">Continuer</button>`)));
  if ($('#modal').hidden) queue.shift()();
}

// ---------- Effets ----------

export function floatText(x, y, g) {
  const f = document.createElement('div');
  f.className = 'float';
  f.textContent = `+${am(g)}`;
  f.style.left = `${x + (Math.random() - 0.5) * 30}px`;
  f.style.top = `${y - 10}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1100);
}

// Notifications, en bas au centre : une couleur, un picto et un son par sorte.
const TOAST_K = {
  info: ['Info', '#8fb4ff', 'i'], ok: ['Réussi', '#7fffd4', '✓'], unlock: ['Débloqué', '#ffe08c', '◆'], feat: ['Haut fait', '#c6a8ff', '★'],
  event: ['Ciel', '#6fe8ff', '✧'], system: ['Système', '#8fd8e8', '◎'], warn: ['Attention', '#ffb86b', '!'], error: ['Impossible', '#ff6a5a', '✕'],
};
const TOAST_MAX = 3;
export function toast(html, secs = 6, kind = 'info') {
  const [lab, col, ic] = TOAST_K[kind] || TOAST_K.info, box = $('#toasts');
  // Même message encore affiché : on le relance avec un compteur plutôt que de l'empiler.
  for (const o of box.children) if (o.dataset.h === html && !o.classList.contains('out')) {
    const n = (+o.dataset.n || 1) + 1; o.dataset.n = n; o.querySelector('.tn-n').textContent = `×${n}`;
    clearTimeout(o._t1); clearTimeout(o._t2); arm(o, secs); return;
  }
  const m = /^<b>(.*?)<\/b>(?:<br>)?([\s\S]*)$/.exec(html);
  const t = document.createElement('div');
  t.className = `toast tk-${kind}`; t.dataset.h = html; t.style.setProperty('--tc', col); t.style.setProperty('--tt', `${secs}s`);
  t.innerHTML = `<i class="tn-i">${ic}</i><div class="tn-b"><div class="tn-k">${lab}<span class="tn-n"></span></div>${m ? `<div class="tn-t">${m[1].replace(/^★\s*/, '')}</div>${m[2] ? `<div class="tn-x">${m[2]}</div>` : ''}` : `<div class="tn-x solo">${html}</div>`}</div><s class="tn-bar"></s>`;
  t.addEventListener('click', () => { t.classList.add('out'); setTimeout(() => t.remove(), 400); });
  // Sous le compteur d'antimatière (sous la jauge de phase si elle est affichée) : la plus récente en haut, les autres descendent.
  box.style.setProperty('top', $('#boss').hidden ? '84px' : '146px', 'important');
  box.prepend(t);
  while (box.children.length > TOAST_MAX) box.lastElementChild.remove();
  arm(t, secs);
  Sfx.notify(kind);
  function arm(el, sec) { el.style.setProperty('--tt', `${sec}s`); const bar = el.querySelector('.tn-bar'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    el._t1 = setTimeout(() => el.classList.add('out'), sec * 1000); el._t2 = setTimeout(() => el.remove(), sec * 1000 + 450); }
}

export function banner(title, sub) {
  const b = $('#banner');
  b.innerHTML = `<div class="b-title">${title}</div><div class="b-sub">${sub}</div>`;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}

// ---------- Astéroïdes (bonus à capturer) ----------

// Probabilité qu'un astéroïde soit intercepté seul par les capteurs.
export function captureChance() {
  const n = state.owned.capteur || 0;
  if (!n) return 0;
  return Math.min(0.95, 0.15 + 0.08 * Math.log2(1 + n) + 0.05 * tierOf('capteur'));
}

// manual : clic du joueur au bon moment ; sinon interception automatique (récompense réduite).
export function asteroidReward(manual, x, y) {
  state.anomalies++;
  Sfx.capture();
  const k = (manual ? (hasEffect('traj') ? 2 : 1) : 0.5) * (hasEffect('mine') ? 3 : 1);
  if (manual && Math.random() < 0.45 && rate() > 0) {
    addBuff('prod', 7, 45, 'Flux ×7');
    toast('<b>Astéroïde capturé</b><br>Noyau riche en antiprotons piégés : production ×7 pendant 45 s.', 6, 'event');
  } else {
    const g = Math.max(13, Math.min(state.am * 0.15, rate() * 900) + 13) * k;
    state.am += g; state.total += g;
    const rp = Math.max(5, rpRate() * 120) * k;
    state.rp += rp; state.rpTotal += rp;
    // Interception par les capteurs : silencieuse (le gain s'affiche en chiffre flottant).
    if (manual) toast(`<b>Astéroïde capturé</b><br>Minerai raffiné : +${am(g)} et +${pr(rp)}.`, 4, 'event');
    if (x != null) floatText(x, y, g);
  }
  save();
}

export function asteroidAlert() { Sfx.anomaly(); }

export function offlineReport(r) {
  if (r && r.secs > 60 && r.gain > 0) {
    toast(`<b>Pendant votre absence</b><br>${duration(r.secs)} de production : +${am(r.gain)}.`, 9, 'info');
  }
}
export { clickValue };

// ---------- Compteur vivant (appelé à chaque image) ----------
// shown : valeur prédite entre deux pas d'économie ; net : production nette par seconde.
let liveD = null, liveStep = null, liveSig = '', lastTickAt = 0, tickUnit = 0;
export function counter(shown, net) {
  liveD = liveDecimals(shown, net, liveD);
  const f = fmtLive(shown, liveD);
  const sig = f.head + f.tail + f.name;
  if (sig !== liveSig) {
    liveSig = sig;
    $('#am').innerHTML = `${f.head}<span class="am-fast">${f.tail}</span>${f.name ? ` <span class="am-name">${f.name}</span>` : ''}`;
  }
  // Cliquetis : un par changement d'un chiffre qui défile à une vitesse audible (au plus ~14 par seconde).
  if (!(net > 0)) { liveStep = null; return; }
  let u = f.unit; while (net / u > 14) u *= 10;
  if (u !== tickUnit) { tickUnit = u; liveStep = null; }
  const k = Math.floor(shown / u + 1e-7);
  const now = performance.now();
  const sp = Math.min(1, Math.log10(1 + net) / 12);
  if (liveStep != null && k !== liveStep && now - lastTickAt > 110) { Sfx.counterStep(0.6 + 0.4 * sp, sp); lastTickAt = now; }
  liveStep = k;
}

// ---------- Anomalies du ciel (à attraper) ----------
// Toutes les deux à quatre minutes, un phénomène traverse la scène : comète, éruption solaire, lueur.
// Un clic dessus donne un bonus et un peu de minerai ; sinon, une structure de capture peut le récupérer.
const EVK = {
  rayon: { name: 'Rayon cosmique', c: '#9fd8ff', kind: 'glint', style: 'ray', ore: 'metal', cap: 'cap0', ph: 0 },
  comete: { name: 'Comète', c: '#bff4ff', kind: 'comet', ore: 'glace', cap: 'cap0', ph: 0 },
  eruption: { name: 'Éruption solaire', c: '#ffb070', kind: 'flare', ore: 'rare', cap: 'cap1', ph: 0 },
  gamma: { name: 'Sursaut gamma', c: '#e8dcff', kind: 'glint', style: 'gamma', ore: 'rare', cap: 'cap1', ph: 1 },
  vide: { name: 'Fluctuation du vide', c: '#c6a8ff', kind: 'glint', style: 'void', ore: 'rare', cap: 'cap2', ph: 2 },
  echo: { name: 'Écho du germe', c: '#8fe3d0', kind: 'glint', style: 'echo', ore: 'rare', cap: 'cap2', ph: 2 },
};
const CAP_NAME = { cap0: 'Les filets de Lagrange', cap1: 'Les écopes coronales', cap2: 'Les nasses de vide' };
let evNext = Date.now() + 90e3, evCur = null;
function evDelay() { return (120 + Math.random() * 120) * 1000 * (hasEffect('veille') ? 0.5 : 1) / obsMult(state); }
export function devSky(id) { if (evCur) { evCur.done = true; evCur = null; } spawnEvent(id); evNext = Date.now() + 9e5; }
function spawnEvent(force) {
  const pool = Object.entries(EVK).filter(([, k]) => k.ph <= state.phase);
  // Les comètes et les éruptions, plus spectaculaires, reviennent plus souvent.
  const w = pool.map(([id]) => (id === 'comete' || id === 'eruption' ? 2 : 1));
  let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
  while (r > w[i]) r -= w[i++];
  const [id, k] = force ? [force, EVK[force]] : pool[i];
  const life = hasEffect('veille') ? 32 : 22;
  evCur = { id, k, t0: Date.now(), life: life * 1000, done: false };
  cb.sky.start(k.kind, { life, color: k.c, style: k.style });
  const hit = $('#skyhit');
  hit.style.setProperty('--c', k.c);
  hit.querySelector('span').textContent = k.name;
  Sfx.anomaly();
}
function endEvent(mode) {
  if (!evCur || evCur.done) return;
  evCur.done = true;
  cb.sky.finish(mode);
  $('#skyhit').hidden = true; $('#skyedge').hidden = true;
  const k = evCur.k;
  if (mode === 'auto') {
    const n = gainOre(k.ore, 2);
    state.captured = (state.captured || 0) + 1;
    void n; // captée par les capteurs : silencieux (compté dans les hauts faits)
    save();
  }
  setTimeout(() => { evCur = null; }, 1800);
}
function gainOre(m, n) { state.ore[m] = (state.ore[m] || 0) + n; return n; }
// Chaque image : place la cible du clic sur le phénomène, ou une flèche au bord de l'écran s'il est hors champ.
// Dessins animés de la page Modules (courbe des lasers, anneau des accélérateurs, campagne).
// ---------- Animations des modules : elles suivent le nombre de bâtiments et les réglages ----------
const ANIM = {};
const AN = (id) => ANIM[id] || (ANIM[id] = { p: [], fx: [], acc: 0, last: 0, prev: [] });
const modHist = {}; let histAt = 0;
const rnd = (a, b) => a + Math.random() * (b - a);
// Couleur d'une longueur d'onde (400 à 1 000 nm ; au-delà de 700 nm, l'infrarouge est rendu en rouge sombre).
function nmColor(nm) {
  const st = [[400, [130, 60, 255]], [450, [60, 110, 255]], [495, [60, 230, 255]], [540, [80, 255, 120]], [585, [255, 240, 70]], [620, [255, 150, 50]], [680, [255, 50, 40]], [1000, [150, 20, 40]]];
  for (let i = 1; i < st.length; i++) if (nm <= st[i][0]) { const [a, ca] = st[i - 1], [b, cb] = st[i], k = (nm - a) / (b - a); return ca.map((v, j) => Math.round(v + (cb[j] - v) * k)); }
  return [150, 20, 40];
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function label(x, txt, X, Y, c = '#9aa4c4') { if (pinSmall) return; x.fillStyle = c; x.font = '600 12px Rajdhani'; x.fillText(txt, X, Y); }
function drawModule(id, x, W, H, dt) {
  const t = performance.now() / 1000, n = nAll(state, id), a = AN(id);
  if (id === 'laser') {
    const pk = laserPeak(state), ab = absorb(state.lfreq, pk), nm = 400 + state.lfreq * 600, col = nmColor(nm);
    const R = W * 1.1, cx = W / 2, cy = H * 0.72 + R;
    const g = x.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.04);
    g.addColorStop(0, '#0c2a3a'); g.addColorStop(0.92, '#164d63'); g.addColorStop(1, 'rgba(111,232,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.04, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(111,232,255,.35)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, R, Math.PI * 1.2, Math.PI * 1.8); x.stroke();
    const show = Math.min(48, n), Ro = R + H * 0.42, span = 0.5;
    x.strokeStyle = 'rgba(140,190,255,.12)'; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, Ro, Math.PI * 1.3, Math.PI * 1.7); x.stroke();
    for (let i = 0; i < show; i++) {
      const ang = -Math.PI / 2 + (((i / Math.max(1, show) + t * 0.004 * (1 + (i % 3) * 0.3)) % 1) - 0.5) * span * 2;
      const sx = cx + Math.cos(ang) * Ro, sy = cy + Math.sin(ang) * Ro, gx = cx + Math.cos(ang) * R, gy = cy + Math.sin(ang) * R;
      const flick = 0.75 + 0.25 * Math.sin(t * 9 + i * 1.7);
      x.strokeStyle = rgba(col, (0.12 + 0.55 * ab) * flick); x.lineWidth = 1 + 2.2 * ab; x.beginPath(); x.moveTo(sx, sy); x.lineTo(gx, gy); x.stroke();
      // impulsions qui descendent le long du faisceau
      for (let k = 0; k < 2; k++) { const u = (t * 0.9 + i * 0.13 + k * 0.5) % 1; x.fillStyle = rgba(col, 0.8 * ab + 0.1); x.beginPath(); x.arc(sx + (gx - sx) * u, sy + (gy - sy) * u, 1.6, 0, Math.PI * 2); x.fill(); }
      const ig = x.createRadialGradient(gx, gy, 0, gx, gy, 10 + 14 * ab); ig.addColorStop(0, rgba(col, 0.55 * ab)); ig.addColorStop(1, rgba(col, 0));
      x.fillStyle = ig; x.beginPath(); x.arc(gx, gy, 10 + 14 * ab, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#dfe6ff'; x.fillRect(sx - 3, sy - 1.5, 6, 3); x.fillStyle = 'rgba(111,232,255,.6)'; x.fillRect(sx - 7, sy - 0.5, 14, 1);
    }
    label(x, `${n} station${n > 1 ? 's' : ''} en orbite${n > show ? ` (${show} montrées)` : ''}`, 12, 20, '#eef1ff');
    label(x, `faisceau ${nm.toFixed(0)} nm · absorption ${Math.round(ab * 100)} %`, 12, 38, rgba(col, 1));
    label(x, `énergie déposée ≈ ${fmt(n * 1.2e12 * ab)} J/s`, 12, 56);
  } else if (id === 'magneto') {
    const leak = (1 - coilCenter(state)) * 0.35, cx = W / 2, cy = H * 0.52, rx = W * 0.36, ry = H * 0.26;
    for (let k = 1; k <= 5; k++) { x.strokeStyle = `rgba(159,180,255,${0.05 + k * 0.025})`; x.lineWidth = 1; x.beginPath(); x.ellipse(cx, cy, rx * (0.35 + k * 0.16), ry * (0.5 + k * 0.12), 0, 0, Math.PI * 2); x.stroke(); }
    [0, 1, 2].forEach((k) => {
      // Couleur continue : rouge loin du centre, de plus en plus vert en s'en approchant ; halo quand c'est parfait.
      const v = state.coils[k], q = coilQ(state, k), px = cx + (k - 1) * rx * 0.95;
      const rc = [Math.round(255 + (127 - 255) * q), Math.round(122 + (255 - 122) * q), Math.round(122 + (212 - 122) * q)].join(',');
      x.shadowColor = `rgba(${rc},1)`; x.shadowBlur = 4 + 12 * q * q; x.strokeStyle = `rgba(${rc},${0.55 + 0.4 * q})`; x.lineWidth = 3 + v * 4;
      x.beginPath(); x.ellipse(px, cy, 10, ry * 1.25, 0, 0, Math.PI * 2); x.stroke(); x.shadowBlur = 0;
      label(x, `B${k + 1} · centrage ${Math.round(q * 100)} %`, px - 34, cy + ry * 1.25 + 18, `rgb(${rc})`);
    });
    const want = Math.min(160, 14 + n * 3);
    while (a.p.length < want) a.p.push({ ph: rnd(0, 6.28), r: rnd(0.15, 1), w: rnd(0.8, 1.6) * (Math.random() < 0.5 ? 1 : -1), z: rnd(0, 6.28) });
    a.p.length = Math.min(a.p.length, want);
    for (const p of a.p) {
      p.ph += p.w * dt * 1.4;
      const wob = (0.8 + leak * 0.8) * (1 + leak * 3 * Math.sin(t * 3 + p.z));
      const px = cx + Math.cos(p.ph) * rx * p.r * wob, py = cy + Math.sin(p.ph) * ry * p.r * 0.8 * wob;
      x.fillStyle = 'rgba(255,140,230,.85)'; x.beginPath(); x.arc(px, py, 1.8, 0, Math.PI * 2); x.fill();
    }
    // Fuites : des antiprotons s'échappent et s'annihilent sur la paroi.
    a.acc += dt * leak * (6 + Math.sqrt(n) * 3);
    while (a.acc > 1) { a.acc--; const an = rnd(0, 6.28); a.fx.push({ x: cx + Math.cos(an) * rx * 0.5, y: cy + Math.sin(an) * ry * 0.5, vx: Math.cos(an) * 120, vy: Math.sin(an) * 80, life: 1 }); }
    a.fx = a.fx.filter((f) => (f.life -= dt * 0.9) > 0);
    for (const f of a.fx) { f.x += f.vx * dt; f.y += f.vy * dt; x.fillStyle = `rgba(255,122,122,${f.life})`; x.beginPath(); x.arc(f.x, f.y, 2 + (1 - f.life) * 6, 0, Math.PI * 2); x.fill(); }
    label(x, `${n} piège${n > 1 ? 's' : ''} · nuage de ${fmt(Math.round(modProd('magneto') * 3600))} antiprotons par heure`, 12, 20, '#eef1ff');
    label(x, leak > 0 ? `fuites : ${Math.round(leak * 100 * 3)} % du nuage s'échappe` : 'nuage stable, aucune fuite', 12, 38, leak > 0 ? '#ff9c9c' : '#7fffd4');
  } else if (id === 'accel') {
    if (!x.canvas.dataset.hit) x.canvas.dataset.hit = '1';
    drawCollider(x, W, H);
  } else if (id === 'vide') {
    const pr0 = partRates(state, hasTech), ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
    const tot = ids.reduce((s0, k) => s0 + (pr0[k] || 0), 0), y1 = H * 0.25, y2 = H * 0.75, x0 = W * 0.06, x1 = W * 0.68;
    x.fillStyle = 'rgba(200,210,240,.25)'; x.fillRect(x0, y1 - 6, x1 - x0, 6); x.fillRect(x0, y2, x1 - x0, 6);
    a.acc += dt * Math.min(90, 6 + Math.log10(tot + 1) * 18);
    while (a.acc > 1) {
      a.acc--;
      let r0 = Math.random() * Math.max(tot, 1e-9), k = ids[0]; for (const kk of ids) { r0 -= pr0[kk] || 0; if (r0 <= 0) { k = kk; break; } }
      a.p.push({ x: rnd(x0 + 10, x1 - 10), y: rnd(y1 + 8, y2 - 8), k, life: 1, out: Math.random() < 0.18, vx: 0 });
    }
    a.p = a.p.filter((p) => (p.out ? p.x < W * 0.8 + 40 : (p.life -= dt * 1.4) > 0));
    for (const p of a.p) {
      const c = PARTS[p.k].c;
      if (p.out) { p.vx += dt * 260; p.x += p.vx * dt; p.y += ((H * (0.2 + 0.6 * (ids.indexOf(p.k) + 0.5) / ids.length)) - p.y) * Math.min(1, dt * 3); x.fillStyle = c; x.beginPath(); x.arc(p.x, p.y, 2.5, 0, Math.PI * 2); x.fill(); continue; }
      const sp = (1 - p.life) * 10;
      x.globalAlpha = p.life; x.fillStyle = c; x.beginPath(); x.arc(p.x - sp, p.y, 2.2, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(p.x + sp, p.y, 2.2, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
    }
    // Réservoirs de chaque particule.
    ids.forEach((k, i) => {
      const bx = W * 0.8, bh = (H * 0.6) / ids.length - 8, by = H * 0.2 + i * (bh + 8), f = Math.min(1, state.part[k] / partCap(state));
      x.strokeStyle = PARTS[k].c; x.globalAlpha = state.vfocus === k ? 1 : 0.5; x.strokeRect(bx, by, W * 0.15, bh); x.globalAlpha = 0.45; x.fillStyle = PARTS[k].c; x.fillRect(bx, by + bh * (1 - f), W * 0.15, bh * f); x.globalAlpha = 1;
      label(x, `${PARTS[k].icon} ${fmt(Math.floor(state.part[k]))}`, bx + 4, by + 13, '#eef1ff');
    });
    label(x, `${n} station${n > 1 ? 's' : ''} · ${fmt(tot)} particules arrachées au vide par seconde`, 12, 20, '#eef1ff');
    label(x, `priorité : ${PARTS[state.vfocus].name.toLowerCase()}`, 12, 38, PARTS[state.vfocus].c);
  } else if (id === 'labo') {
    const zones = [['theo', 'Théorie'], ['eng', 'Ingénierie'], ['obs', 'Observation']], zw = W / 3;
    zones.forEach(([k, nm2], i) => {
      x.strokeStyle = 'rgba(127,255,212,.18)'; x.strokeRect(i * zw + 8, H * 0.3, zw - 16, H * 0.62);
      label(x, `${nm2} · ${state.crew[k]}`, i * zw + 16, H * 0.3 + 16, CREW[k].c);
      const want = state.crew[k];
      a[k] = a[k] || []; while (a[k].length < want) a[k].push({ x: rnd(0.1, 0.9), y: rnd(0.3, 0.9), tx: rnd(0.1, 0.9), ty: rnd(0.3, 0.9) }); a[k].length = want;
      for (const p of a[k]) {
        p.x += (p.tx - p.x) * Math.min(1, dt * 0.8); p.y += (p.ty - p.y) * Math.min(1, dt * 0.8);
        if (Math.abs(p.tx - p.x) < 0.02) { p.tx = rnd(0.1, 0.9); p.ty = rnd(0.3, 0.9); }
        const px = i * zw + 8 + p.x * (zw - 16), py = H * 0.3 + 20 + p.y * (H * 0.62 - 30);
        x.fillStyle = CREW[k].c; x.beginPath(); x.arc(px, py - 7, 3.5, 0, Math.PI * 2); x.fill(); x.fillRect(px - 3, py - 3, 6, 9);
      }
    });
    a.acc += dt; if (a.acc > 0.7) { a.acc = 0; a.fx.push({ x: rnd(W * 0.1, W * 0.9), y: H * 0.28, life: 1, v: modProd('labo') * 0.7 }); }
    a.fx = a.fx.filter((f) => (f.life -= dt * 0.6) > 0);
    for (const f of a.fx) { x.globalAlpha = f.life; label(x, `+${pr(f.v)}`, f.x, f.y - (1 - f.life) * 40, '#7fffd4'); x.globalAlpha = 1; }
    const r0 = state.res;
    label(x, `${n} laboratoire${n > 1 ? 's' : ''} · ${pr(modProd('labo'))} points de recherche par seconde`, 12, 20, '#eef1ff');
    label(x, r0 ? `en cours : ${T[r0.id].name} · ${Math.floor(researchProgress() * 100)} %` : 'aucune recherche en cours', 12, 38, r0 ? '#7fffd4' : '#ff9c9c');
    if (r0) { x.fillStyle = 'rgba(127,255,212,.15)'; x.fillRect(12, 46, W - 24, 6); x.fillStyle = '#7fffd4'; x.fillRect(12, 46, (W - 24) * researchProgress(), 6); }
  } else if (id === 'catapulte') {
    const gy = H * 0.82;
    x.fillStyle = '#1b1d24'; x.fillRect(0, gy, W, H - gy); x.strokeStyle = 'rgba(207,214,230,.3)'; x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke();
    for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(207,214,230,.08)'; x.beginPath(); x.ellipse((i * 137) % W, gy + 10 + (i * 31) % 20, 14 + (i % 3) * 8, 3, 0, 0, Math.PI * 2); x.stroke(); }
    const bx = W * 0.86, by = H * 0.2; const bg = x.createRadialGradient(bx, by, 2, bx, by, 26); bg.addColorStop(0, '#6fe8ff'); bg.addColorStop(1, 'rgba(40,90,140,0)'); x.fillStyle = bg; x.beginPath(); x.arc(bx, by, 26, 0, Math.PI * 2); x.fill();
    label(x, 'Berceau', bx - 20, by + 40, '#8fd8e8');
    const r0 = [W * 0.08, gy - 4], r1 = [W * 0.45, gy - H * 0.32];
    x.strokeStyle = 'rgba(207,214,230,.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(...r0); x.lineTo(...r1); x.stroke(); x.lineWidth = 1;
    const iv = Math.max(0.18, 5 / Math.sqrt(n + 1));
    a.acc += dt; if (a.acc > iv && n) { a.acc = 0; const sl = state.cargo, tot = sl.reg + sl.he3 + sl.ice || 1, rr = Math.random() * tot; a.p.push({ u: 0, k: rr < sl.reg ? 'reg' : rr < sl.reg + sl.he3 ? 'he3' : 'ice' }); }
    a.p = a.p.filter((p) => (p.u += dt * 0.45) < 2);
    for (const p of a.p) {
      let px, py, s0 = 5;
      if (p.u < 0.35) { const k = (p.u / 0.35) ** 2; px = r0[0] + (r1[0] - r0[0]) * k; py = r0[1] + (r1[1] - r0[1]) * k; }
      else { const k = (p.u - 0.35) / 1.65; px = r1[0] + (bx - r1[0]) * k; py = r1[1] + (by - r1[1]) * k - Math.sin(k * Math.PI) * H * 0.15; s0 = 5 * (1 - k * 0.8); }
      x.fillStyle = CARGO[p.k].c; x.fillRect(px - s0, py - s0 * 0.6, s0 * 2, s0 * 1.2);
    }
    label(x, `${n} catapulte${n > 1 ? 's' : ''} · ${fmt(60 / iv)} cargos lancés par minute`, 12, 20, '#eef1ff');
    label(x, `soutes : ${state.cargo.reg} régolithe · ${state.cargo.he3} hélium-3 · ${state.cargo.ice} glace`, 12, 38);
  } else if (id === 'collune') {
    const cx = W / 2, cy = H * 0.54, R = Math.min(W, H) * 0.42;
    [0.15, 0.35, 0.6, 0.8, 1].forEach((k, i) => { x.strokeStyle = `rgba(230,215,168,${0.1 + i * 0.04})`; x.lineWidth = i === 4 ? 2 : 1; x.beginPath(); x.arc(cx, cy, R * k, 0, Math.PI * 2); x.stroke(); });
    const rec = recipeOf(state, 'collune'), c = rec.part ? PARTS[rec.part].c : '#e6d7a8';
    const rate0 = Math.min(10, 0.6 + Math.log2(n + 1) * 1.1);
    a.acc += dt * rate0;
    while (a.acc > 1) { a.acc--; a.fx.push({ life: 1, tr: Array.from({ length: Math.round(rnd(6, 20) * (1 + rec.x * 0.2)) }, () => [rnd(0, 6.28), rnd(0.4, 1.1) * (Math.random() < 0.5 ? 1 : -1)]) }); }
    a.fx = a.fx.filter((f) => (f.life -= dt * 0.8) > 0);
    for (const f of a.fx) for (const [an, cu] of f.tr) {
      x.strokeStyle = c; x.globalAlpha = f.life * 0.7; x.lineWidth = 1.2; x.beginPath(); x.moveTo(cx, cy);
      const L = R * (0.55 + 0.45 * Math.abs(cu)), mx = cx + Math.cos(an + cu * 0.5) * L * 0.5, my = cy + Math.sin(an + cu * 0.5) * L * 0.5;
      x.quadraticCurveTo(mx, my, cx + Math.cos(an + cu) * L, cy + Math.sin(an + cu) * L); x.stroke(); x.globalAlpha = 1;
    }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 3, 0, Math.PI * 2); x.fill();
    label(x, `${n} collisionneur${n > 1 ? 's' : ''} · ${rate0.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} événements montrés par seconde (${fmt(rate0 * 4e7)} réels)`, 12, 20, '#eef1ff');
    label(x, `${rec.name.toLowerCase()} · campagne ${x2(campMult(state))}`, 12, 38, c);
  }
}
function drawSpark(id) {
  const cv = $('#md-spark'); if (!cv || !cv.clientWidth) return;
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
  const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
  const h = modHist[id] || []; if (h.length < 2) return;
  const mx = Math.max(...h) || 1, mn = Math.min(...h);
  const lo = mn > mx * 0.6 ? mn * 0.95 : 0;
  x.strokeStyle = B[id].color; x.lineWidth = 1.5; x.beginPath();
  h.forEach((v, i) => { const px = W - (h.length - 1 - i) * (W / 119), py = H - 3 - (v - lo) / (mx - lo || 1) * (H - 8); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
  x.fillStyle = '#6d7695'; x.font = '600 10px Rajdhani'; x.fillText(`max ${B[id].res === 'rp' ? pr(mx) : am(mx)}/s`, 4, 10);
}

// Grille de l'essaim : géométrie des hexagones (pointe en haut, lignes impaires décalées d'une demi-case).
let dyHover = null;
function dyGeom(W, H) { const s = Math.min(W / (DW + 0.5) / Math.sqrt(3), H / (DH * 1.5 + 0.5)); return { s, w: Math.sqrt(3) * s, ox: (W - (DW + 0.5) * Math.sqrt(3) * s) / 2, oy: (H - (DH * 1.5 + 0.5) * s) / 2 + s }; }
function dyCenter(g, i) { const r = Math.floor(i / DW), q = i % DW; return [g.ox + g.w * (q + 0.5 + (r & 1) * 0.5), g.oy + r * 1.5 * g.s]; }
function dyPick(cv, e) {
  const b = cv.getBoundingClientRect(), g = dyGeom(b.width, b.height), x = e.clientX - b.left, y = e.clientY - b.top;
  let best = null, bd = 1e9;
  for (let i = 0; i < NCELL; i++) { const [cx, cy] = dyCenter(g, i), d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = i; } }
  return bd < g.s * 0.95 ? best : null;
}
function drawDyson(fit) {
  const cv = $('#md-cv');
  if (!cv || !cv.clientWidth) return;
  const [x, W, H] = fit(cv), g = dyGeom(W, H), d = state.dyson, t = performance.now() / 1000;
  const hexP = (cx, cy, s) => { x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = cx + Math.cos(a) * s, py = cy + Math.sin(a) * s; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); };
  const best = d.pend ? bestCell(d, 0) : -1;
  for (let i = 0; i < NCELL; i++) {
    const [cx, cy] = dyCenter(g, i), c = d.cells[i], fl = isFlare(d, i);
    hexP(cx, cy, g.s * 0.93);
    if (c === CELL.OK) { const v = cellValue(d, i), sh = 0.08 * Math.sin(t * 2.2 + i * 0.7); x.fillStyle = fl ? `rgba(255,176,112,${0.45 + 0.1 * v + sh})` : `rgba(255,224,140,${0.25 + 0.12 * v + sh})`; x.fill(); }
    else if (c === CELL.DMG) { x.fillStyle = `rgba(255,90,90,${0.25 + 0.15 * Math.sin(t * 4)})`; x.fill(); }
    else if (d.pend && i === best) { x.fillStyle = 'rgba(127,255,212,.14)'; x.fill(); }
    x.strokeStyle = i === dyHover ? '#6fe8ff' : fl ? 'rgba(255,156,122,.7)' : 'rgba(255,224,140,.3)'; x.lineWidth = i === dyHover ? 2 : 1; x.stroke();
    if (fl && c === CELL.EMPTY) { x.fillStyle = 'rgba(255,156,122,.7)'; x.font = `${Math.round(g.s * 0.6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('☀', cx, cy); }
    if (c === CELL.DMG) { x.fillStyle = '#ff7a7a'; x.font = `${Math.round(g.s * 0.7)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✕', cx, cy); }
  }
  // Liens du réseau entre panneaux voisins en service.
  x.strokeStyle = 'rgba(255,224,140,.35)'; x.lineWidth = 1;
  for (let i = 0; i < NCELL; i++) if (d.cells[i] === CELL.OK) for (const j of neigh(i)) if (j > i && d.cells[j] === CELL.OK) {
    const [ax, ay] = dyCenter(g, i), [bx, by] = dyCenter(g, j);
    if (Math.abs(ax - bx) > g.w * 2) continue; // lien qui fait le tour de la sphère
    x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
  }
  // L'énergie captée remonte vers la Lune : un trait de lumière par panneau, plus dense avec le réseau.
  const okc = []; for (let i = 0; i < NCELL; i++) if (d.cells[i] === CELL.OK) okc.push(i);
  for (let k = 0; k < Math.min(40, okc.length); k++) { const i = okc[(k * 7 + Math.floor(t * 3)) % okc.length], [cx, cy] = dyCenter(g, i), u = (t * 0.7 + k * 0.137) % 1;
    x.fillStyle = `rgba(255,236,170,${0.8 * (1 - u)})`; x.fillRect(cx - 1, cy - u * g.s * 3, 2, 5); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  label(x, `${state.owned.dyson} panneau${state.owned.dyson > 1 ? 'x' : ''} sur ${NCELL} · ${am(modProd('dyson'))}/s · réseau ${x2(dysonMult(state))}`, 12, 20, '#eef1ff');
}
function drawSpectrum(f) {
  const [x, W, H] = f, pk = laserPeak(state), b = H - 18;
    x.strokeStyle = 'rgba(140,190,255,.15)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, b); x.lineTo(W, b); x.stroke();
    // spectre visible en fond, très discret
    const g = x.createLinearGradient(0, 0, W, 0); ['#7a3cff', '#3c7aff', '#3cffb0', '#e8ff3c', '#ff9c3c', '#ff3c3c'].forEach((c, i) => g.addColorStop(i / 5, c));
    x.globalAlpha = 0.08; x.fillStyle = g; x.fillRect(0, 0, W, b); x.globalAlpha = 1;
    x.strokeStyle = '#ff6a5a'; x.lineWidth = 2; x.beginPath();
    for (let i = 0; i <= W; i += 2) { const f = i / W, y = b - absorb(f, pk) * (b - 14); i ? x.lineTo(i, y) : x.moveTo(i, y); }
    x.stroke();
    const fx = state.lfreq * W, ok = absorb(state.lfreq, pk);
    x.strokeStyle = ok > 0.6 ? '#7fffd4' : '#ffffff'; x.lineWidth = 2; x.beginPath(); x.moveTo(fx, 4); x.lineTo(fx, b); x.stroke();
    x.fillStyle = '#6d7695'; x.font = '600 11px Rajdhani'; x.fillText('400 nm', 4, H - 4); x.textAlign = 'right'; x.fillText('1 000 nm', W - 4, H - 4); x.textAlign = 'left';
  }
// ---------- Vide : scène des paires, spectre des bandes ----------
const WAVE_C = ['#ff8ce6', '#8cc8ff', '#c8ff8c'];
const vIds = () => PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech));
// Répartition affichée : en cours de réglage, l'aperçu ; sinon le réglage validé.
function vacNow() { const ids = vIds(); return vacShares(chamber(state.vac.seed, ids), state.vac.s, ids); }
const vacFx = { p: [], acc: 0, last: 0 };
function drawVacScene(x, W, H) {
  const now = performance.now() / 1000, dt = Math.min(0.1, now - (vacFx.last || now)); vacFx.last = now;
  const big = H > 220, top = big ? 30 : 20, ids = vIds(), { sh, eff } = vacNow(), n = nAll(state, 'vide'), live = instDrag && instDrag.dataset.wave != null, auto = autoOn('autofocus');
  x.fillStyle = '#05070e'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(140,170,220,.06)'; x.lineWidth = 1; for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo(i * W / 12, top); x.lineTo(i * W / 12, H); x.stroke(); } for (let j = 1; j < 5; j++) { x.beginPath(); x.moveTo(0, top + j * (H - top) / 5); x.lineTo(W, top + j * (H - top) / 5); x.stroke(); }
  const y1 = top + (H - top) * 0.2, y2 = top + (H - top) * 0.82, x0 = W * 0.05, x1 = W * 0.66;
  x.fillStyle = 'rgba(200,210,240,.28)'; x.fillRect(x0, y1 - 6, x1 - x0, 6); x.fillRect(x0, y2, x1 - x0, 6);
  vacFx.acc += dt * Math.min(80, (8 + Math.log2(n + 1) * 8) * (0.4 + 0.8 * eff));
  while (vacFx.acc > 1) { vacFx.acc--; let r0 = Math.random(), k = ids[0]; for (const kk of ids) { r0 -= sh[kk]; if (r0 <= 0) { k = kk; break; } }
    vacFx.p.push({ x: x0 + 12 + Math.random() * (x1 - x0 - 24), y: y1 + 10 + Math.random() * (y2 - y1 - 20), k, life: 1, out: Math.random() < 0.3 + 0.4 * eff, vx: 0 }); }
  vacFx.p = vacFx.p.filter((q) => (q.out ? q.x < W * 0.8 : (q.life -= dt * 1.5) > 0));
  const R = big ? 2.8 : 2.2;
  for (const q of vacFx.p) { const c = PARTS[q.k].c;
    if (q.out) { q.vx += dt * 300; q.x += q.vx * dt; const ty = top + (H - top) * (0.14 + 0.72 * (ids.indexOf(q.k) + 0.5) / ids.length); q.y += (ty - q.y) * Math.min(1, dt * 3); x.fillStyle = c; x.beginPath(); x.arc(q.x, q.y, R, 0, Math.PI * 2); x.fill(); continue; }
    const sp = (1 - q.life) * 11; x.globalAlpha = q.life; x.fillStyle = c; x.beginPath(); x.arc(q.x - sp, q.y, R, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(q.x + sp, q.y, R, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
  ids.forEach((k, i) => { const bx = W * 0.8, bh = (H - top) * 0.72 / ids.length - 6, by = top + (H - top) * 0.14 + i * (bh + 6), fr = Math.min(1, state.part[k] / partCap(state));
    x.strokeStyle = PARTS[k].c; x.globalAlpha = 0.85; x.strokeRect(bx, by, W * 0.16, bh); x.globalAlpha = 0.4; x.fillStyle = PARTS[k].c; x.fillRect(bx, by + bh * (1 - fr), W * 0.16, bh * fr); x.globalAlpha = 1;
    x.fillStyle = '#eef1ff'; x.font = `700 ${big ? 13 : 11}px Rajdhani`; const lt = `${PARTS[k].icon} ${Math.round(sh[k] * 100)} %`; if (bh >= 17) x.fillText(lt, bx + 5, by + (big ? 16 : 13)); else { x.textAlign = 'right'; x.fillText(lt, bx - 5, by + bh / 2 + 4); x.textAlign = 'left'; } });
  x.fillStyle = 'rgba(4,6,12,.85)'; x.fillRect(0, 0, W, top - 6); x.font = `700 ${big ? 13 : 10}px Rajdhani`; x.fillStyle = '#ff8ce6'; x.fillText(`ÉNERGIE CAPTÉE ${Math.round(eff * 100)} %`, 6, big ? 16 : 10.5);
  x.textAlign = 'right'; x.fillStyle = live ? '#ffe08c' : auto ? '#7fffd4' : '#8f9abb'; x.fillText(live ? 'RÉGLAGE EN COURS' : auto ? 'RÉGLAGE AUTOMATIQUE' : 'TROIS ONDES COUPLÉES', W - 6, big ? 16 : 10.5); x.textAlign = 'left';
}
function drawVacSpec(x, W, H) {
  const ids = vIds(), v = state.vac, C = chamber(v.seed, ids), sp = spectrum(C, v.s), n = sp.length, big = H > 140, b = H - (big ? 16 : 13), top = 4;
  x.fillStyle = '#05070e'; x.fillRect(0, 0, W, H);
  let mx = 2.2; for (const q of sp) mx = Math.max(mx, q);
  for (const k of ids) { const B0 = C.bands[k], c = PARTS[k].c, a0 = (B0.c - 2 * B0.w) * W, a1 = (B0.c + 2 * B0.w) * W;
    const g = x.createLinearGradient(a0, 0, a1, 0); g.addColorStop(0, c + '00'); g.addColorStop(0.5, c + '38'); g.addColorStop(1, c + '00'); x.fillStyle = g; x.fillRect(a0, top, a1 - a0, b - top);
    x.fillStyle = c; x.font = `700 ${big ? 12 : 10}px Rajdhani`; x.textAlign = 'center'; x.fillText(PARTS[k].icon, B0.c * W, H - 3); x.textAlign = 'left'; }
  for (let i = 0; i < n - 1; i++) { const u = i / (n - 1); let best = null, bw = 0.25; for (const k of ids) { const w = Math.exp(-((u - C.bands[k].c) ** 2) / (2 * C.bands[k].w ** 2)); if (w > bw) { bw = w; best = k; } }
    const c = best ? PARTS[best].c : '#59607a', ya = b - sp[i] / mx * (b - top - 4), yb = b - sp[i + 1] / mx * (b - top - 4);
    x.fillStyle = c + (best ? '55' : '30'); x.beginPath(); x.moveTo(u * W, b); x.lineTo(u * W, ya); x.lineTo((i + 1) / (n - 1) * W, yb); x.lineTo((i + 1) / (n - 1) * W, b); x.fill();
    x.strokeStyle = c; x.lineWidth = 1.5; x.beginPath(); x.moveTo(u * W, ya); x.lineTo((i + 1) / (n - 1) * W, yb); x.stroke(); }
  waveFreqs(C, v.s).forEach((f, i) => { x.strokeStyle = WAVE_C[i]; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(f * W, top); x.lineTo(f * W, b); x.stroke(); x.setLineDash([]); x.fillStyle = WAVE_C[i]; x.font = '700 11px Rajdhani'; x.fillText(String(i + 1), f * W + 3, top + 11); });
}

// ---------- Catapulte : vue du dessus, trajectoire à tirer jusqu'au couloir de capture ----------
let catDrag = null; const catFx = [];
function catGeom(cv) { const W = cv.clientWidth, H = cv.clientHeight, top = H > 220 ? 30 : 20; return { cx: W / 2, cy: top + (H - top) / 2, k: Math.min(W, H - top) / 2 / (TRAJ.RM + 0.45), top }; }
function catPick(cv, e) { const g = catGeom(cv), r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; state.traj.rp = Math.max(1.05, Math.min(TRAJ.RM - 0.3, Math.hypot(mx - g.cx, my - g.cy) / g.k)); state.traj.om = Math.atan2(my - g.cy, mx - g.cx); state.traj.set = true; }
function drawCatapult(x, W, H, cv) {
  const t = state.traj, g = catGeom(cv), big = H > 220, TAU = Math.PI * 2, mA = moonAng(state), zA = zoneAng(state), P = (r, th) => [g.cx + Math.cos(th) * r * g.k, g.cy + Math.sin(th) * r * g.k];
  x.fillStyle = '#05070e'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(140,170,220,.06)'; x.lineWidth = 1; for (let i = 1; i < 14; i++) { x.beginPath(); x.moveTo(i * W / 14, g.top); x.lineTo(i * W / 14, H); x.stroke(); } for (let j = 1; j < 7; j++) { x.beginPath(); x.moveTo(0, g.top + j * (H - g.top) / 7); x.lineTo(W, g.top + j * (H - g.top) / 7); x.stroke(); }
  x.strokeStyle = 'rgba(207,214,230,.25)'; x.setLineDash([4, 6]); x.beginPath(); x.arc(g.cx, g.cy, TRAJ.RM * g.k, 0, TAU); x.stroke(); x.setLineDash([]);
  const pts = trajOrbit(t.rp, t.om, mA), q = trajQuality(pts, zA), inZ = q > 0;
  x.beginPath(); x.arc(g.cx, g.cy, TRAJ.Z1 * g.k, zA - TRAJ.ZA / 2, zA + TRAJ.ZA / 2); x.arc(g.cx, g.cy, TRAJ.Z0 * g.k, zA + TRAJ.ZA / 2, zA - TRAJ.ZA / 2, true); x.closePath();
  x.fillStyle = `rgba(127,255,212,${inZ ? 0.3 : 0.13})`; x.fill(); x.strokeStyle = 'rgba(127,255,212,.8)'; x.lineWidth = 1.3; x.stroke();
  const gr = x.createRadialGradient(g.cx - g.k * 0.3, g.cy - g.k * 0.3, 0, g.cx, g.cy, g.k); gr.addColorStop(0, '#5fa8d8'); gr.addColorStop(0.7, '#1f4e7a'); gr.addColorStop(1, '#0c2238');
  x.fillStyle = gr; x.beginPath(); x.arc(g.cx, g.cy, g.k, 0, TAU); x.fill();
  const line = (ps) => { x.beginPath(); ps.forEach(([r, th], i) => { const [px, py] = P(r, th); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  // Calcul en mémoire (jaune, s'efface avec sa validité), puis trajectoire en cours de réglage (pointillés).
  const cp = t.c && t.valid > 0 ? trajOrbit(t.c.rp, t.c.om, t.c.mA) : null;
  if (cp) { x.strokeStyle = `rgba(255,224,140,${0.25 + 0.6 * t.valid / t.vmax})`; x.lineWidth = 2; line(cp); }
  if (pts) { x.strokeStyle = inZ ? '#7fffd4' : '#ff9c7a'; x.setLineDash([6, 5]); x.lineWidth = 1.6; line(pts); x.setLineDash([]); }
  // Cargos en vol sur le calcul (au jugé sans calcul) : 4 s de vol, un départ toutes les 3 s.
  const now = state.playTime || 0, fl = cp || trajOrbit(3, mA + Math.PI * 0.8, mA, 90);
  if (fl && state.owned.catapulte > 0) for (let k = 0; k < 2; k++) { const f = ((now / TRAJ.CARGO_T) % 1 + k) * TRAJ.CARGO_T / 4; if (f > 1) continue; const [r, th] = fl[Math.min(fl.length - 1, Math.floor(f * (fl.length - 1)))], [px, py] = P(r, th);
    x.fillStyle = cp ? '#ffe08c' : '#ff9c7a'; x.beginPath(); x.arc(px, py, big ? 3.5 : 2.6, 0, TAU); x.fill(); }
  { const [hx, hy] = P(t.rp, t.om), s0 = big ? 6 : 4.5; x.fillStyle = '#eef1ff'; x.fillRect(hx - s0, hy - s0, 2 * s0, 2 * s0); x.strokeStyle = 'rgba(238,241,255,.4)'; x.beginPath(); x.arc(hx, hy, s0 * 2.4 + 2 * Math.sin(performance.now() / 250), 0, TAU); x.stroke(); }
  { const [mx, my] = P(TRAJ.RM, mA); x.fillStyle = '#b9bcc8'; x.beginPath(); x.arc(mx, my, Math.max(5, g.k * 0.26), 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(4,6,12,.85)'; x.fillRect(0, 0, W, g.top - 6); x.font = `700 ${big ? 13 : 10}px Rajdhani`; x.fillStyle = '#cfd6e6';
  x.fillText(t.comp ? `CALCUL… ${t.comp.toFixed(1)} s` : t.valid > 0 ? `CALCUL ${Math.round(t.q * 100)} % · ${Math.ceil(t.valid)} s` : 'SANS CALCUL', 6, big ? 16 : 10.5);
  x.textAlign = 'right'; x.fillStyle = inZ ? '#7fffd4' : '#ff9c7a'; x.fillText(pts ? (inZ ? `COULOIR ${Math.round(q * 100)} %` : 'HORS COULOIR') : 'IMPOSSIBLE', W - 6, big ? 16 : 10.5); x.textAlign = 'left';
}

// ---------- Accélérateurs : l'anneau à combos (module et épingle) ----------
// Les deux paquets partent de part et d'autre du point de collision ; leur trajet restant est tracé, un cercle
// d'approche se resserre sur la zone. Clic dans la zone = collision : combo, faisceau plus rapide, nouveau point.
const accFx = { list: [], n: null, fails: null, lost: null };
function accWatch() {
  const a = state.acc, now = performance.now();
  if (accFx.n !== null && a.n > accFx.n) accFx.list.push({ k: 'hit', z: a.lz, t0: now, c: a.combo, tr: Array.from({ length: 16 }, () => [Math.random() * 6.283, 0.5 + Math.random()]) });
  if (accFx.fails !== null && (a.fails || 0) > accFx.fails) accFx.list.push({ k: 'miss', z: a.z, t0: now });
  if (accFx.lost !== null && (a.lost || 0) > accFx.lost) accFx.list.push({ k: 'lost', z: a.z, t0: now });
  accFx.n = a.n; accFx.fails = a.fails || 0; accFx.lost = a.lost || 0;
  accFx.list = accFx.list.filter((f) => now - f.t0 < 1400);
}
const accEx = () => Math.min(0.15, Math.max(0, (Date.now() - (state.acc.tw || Date.now())) / 1000));
function drawCollider(x, W, H) {
  const a = state.acc, now = performance.now(), T = now / 1000, phi = accPhi(state, accEx()), w = accW(state), TAU = Math.PI * 2;
  const big = H > 300, top = big ? 30 : 22, cx = W / 2, cy = top + (H - top) / 2, rx = Math.min(W * 0.44, (H - top) * 0.42), ry = rx;
  const sc = Math.max(1, Math.min(1.8, ry / 60)), P = (an) => [cx + Math.cos(an) * rx, cy + Math.sin(an) * ry];
  const arc = (a0, a1) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * 24)); x.beginPath(); for (let i = 0; i <= n; i++) { const [px, py] = P(a0 + (a1 - a0) * i / n); i ? x.lineTo(px, py) : x.moveTo(px, py); } };
  const inZ = Math.abs(phi) <= ACC_ZW, heat = Math.min(1, a.combo / 20);
  // Anneau : gaine sombre, ligne de faisceau, flux d'énergie qui défile avec la vitesse.
  x.lineCap = 'round';
  arc(0, TAU); x.strokeStyle = 'rgba(180,140,255,.08)'; x.lineWidth = 14; x.stroke();
  x.strokeStyle = `rgba(180,140,255,${0.35 + 0.3 * heat})`; x.lineWidth = 1.4; x.stroke();
  x.setLineDash([2, 16]); x.lineDashOffset = -T * w * 60; x.strokeStyle = `rgba(214,190,255,${0.25 + 0.4 * heat})`; x.lineWidth = 2; x.stroke(); x.setLineDash([]);
  // Zone de collision : s'éclaire à l'approche, pleine quand les paquets y sont.
  const app = phi > 0 ? 1 - phi / Math.PI : 0, [zx, zy] = P(a.z);
  const fl = accFx.list.find((f) => f.k !== 'hit' && now - f.t0 < 350);
  const zc = fl ? '255,110,110' : '127,255,212';
  arc(a.z - ACC_ZW, a.z + ACC_ZW); x.lineWidth = 12 * sc; x.strokeStyle = `rgba(${zc},${inZ ? 0.55 : 0.1 + 0.25 * app ** 3})`; x.stroke();
  x.lineWidth = 1.5; x.strokeStyle = `rgba(${zc},${inZ ? 1 : 0.45 + 0.4 * app})`; x.stroke();
  for (const s0 of [-1, 1]) { const [bx, by] = P(a.z + s0 * ACC_ZW); x.beginPath(); x.moveTo(bx, by - 9 * sc); x.lineTo(bx, by + 9 * sc); x.stroke(); }
  // Cercle d'approche : se referme sur la zone au moment où il faut cliquer.
  if (phi > -ACC_ZW && phi < 1.6) { const k = Math.max(0, phi) / 1.6; x.strokeStyle = `rgba(${zc},${0.15 + 0.7 * (1 - k)})`; x.lineWidth = 1.5; x.beginPath(); x.arc(zx, zy, 7 * sc + Math.min(46 * sc, ry * 0.8) * k, 0, TAU); x.stroke(); }
  if (inZ) { const g = x.createRadialGradient(zx, zy, 0, zx, zy, 26); g.addColorStop(0, 'rgba(127,255,212,.45)'); g.addColorStop(1, 'rgba(127,255,212,0)'); x.fillStyle = g; x.fillRect(zx - 26, zy - 26, 52, 52); }
  // Trajet restant de chaque paquet jusqu'à la zone.
  const rem = phi > 0 ? phi : TAU + phi;
  x.setLineDash([3, 5]); x.lineWidth = 1.5;
  arc(a.z - phi, a.z - phi + rem); x.strokeStyle = 'rgba(111,232,255,.32)'; x.stroke();
  arc(a.z + phi, a.z + phi - rem); x.strokeStyle = 'rgba(255,156,122,.32)'; x.stroke(); x.setLineDash([]);
  // Paquets : tête lumineuse et traînée, plus longue quand le faisceau va vite.
  const comet = (an, dir, c) => {
    const L = 0.12 + 0.05 * w;
    for (let i = 14; i >= 0; i--) { const [px, py] = P(an - dir * L * i / 14); x.globalAlpha = (1 - i / 15) ** 1.6; x.fillStyle = c; x.beginPath(); x.arc(px, py, 4.6 * sc * (1 - i / 17), 0, TAU); x.fill(); }
    const [hx, hy] = P(an); x.globalAlpha = 1; x.shadowColor = c; x.shadowBlur = 14; x.fillStyle = '#ffffff'; x.beginPath(); x.arc(hx, hy, 2.6 * sc, 0, TAU); x.fill(); x.shadowBlur = 0;
  };
  comet(a.z - phi, 1, '#6fe8ff'); comet(a.z + phi, -1, '#ff9c7a');
  // Effets : gerbe de collision, raté, faisceau perdu.
  for (const f of accFx.list) {
    const e = (now - f.t0) / 1000, [fx, fy] = P(f.z);
    if (f.k === 'hit') {
      const k = Math.min(1, e / 0.9);
      x.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; x.lineWidth = 2 * (1 - k) + 0.5; x.beginPath(); x.arc(fx, fy, 6 + 60 * k, 0, TAU); x.stroke();
      for (const [an, sp] of f.tr) { const r0 = 6 + 70 * sp * k, r1 = r0 + 10 * (1 - k); x.strokeStyle = `rgba(220,200,255,${1 - k})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(fx + Math.cos(an) * r0, fy + Math.sin(an) * r0); x.lineTo(fx + Math.cos(an) * r1, fy + Math.sin(an) * r1); x.stroke(); }
      if (e < 0.12) { x.fillStyle = `rgba(255,255,255,${0.5 * (1 - e / 0.12)})`; x.beginPath(); x.arc(fx, fy, 22, 0, TAU); x.fill(); }
      x.globalAlpha = Math.max(0, 1 - e / 1.3); x.fillStyle = '#eef1ff'; x.font = '700 16px Rajdhani'; x.textAlign = 'center'; x.fillText(`×${f.c}`, fx, fy - 16 - e * 26); x.textAlign = 'left'; x.globalAlpha = 1;
    } else if (f.k === 'lost') {
      const k = Math.min(1, e / 1.2); arc(0, TAU); x.strokeStyle = `rgba(255,90,90,${0.7 * (1 - k)})`; x.lineWidth = 6 * (1 - k) + 1; x.stroke();
      x.globalAlpha = 1 - k; x.fillStyle = '#ff7a7a'; x.font = '700 13px Rajdhani'; x.textAlign = 'center'; x.fillText('FAISCEAU PERDU', cx, cy + 4); x.textAlign = 'left'; x.globalAlpha = 1;
    }
  }
  // Bandeau : combo, vitesse, ratés.
  const fs = big ? 14 : 11, by = big ? 16 : 11.5, sq = big ? 15 : 11;
  x.fillStyle = 'rgba(4,6,12,.85)'; x.fillRect(0, 0, W, top - 6);
  x.font = `700 ${fs}px Rajdhani`; x.fillStyle = a.combo ? '#d8c8ff' : '#8f9abb'; x.fillText(`COMBO ×${a.combo}`, big ? 10 : 6, by);
  x.fillStyle = '#8f9abb'; x.fillText(`VITESSE ${x2(w / ACC_W0)} · PRODUCTION ${x2(accMult(state))}`, big ? 110 : 78, by);
  x.textAlign = 'right'; x.fillText('RATÉS', W - 8 - ACC_MISS * sq, by); x.textAlign = 'left';
  for (let i = 0; i < ACC_MISS; i++) { x.fillStyle = i < a.miss ? '#ff7a7a' : 'rgba(255,255,255,.12)'; x.fillRect(W - 8 - (ACC_MISS - i) * sq + 3, big ? 6 : 4, sq - 4, sq - 4); }
}
function drawInst() {
  const fit = (cv) => { const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); return [x, W, H]; };
  const now = performance.now();
  if (now - histAt > 1000) { histAt = now; for (const id of CMD_IDS) { const h = modHist[id] || (modHist[id] = []); h.push(modProd(id)); if (h.length > 120) h.shift(); const m = multHist[id] || (multHist[id] = []); m.push(sysMult(state, id)); if (m.length > 120) m.shift(); } }
  accWatch(); logWatch();
  if (!page) drawPins(); else if (page === 'inst' && instTab !== 'dyson') drawPins('#in-cards canvas[data-pcv]');
  if ($('#inst').hidden) return;
  const mdt = Math.min(0.1, (now - (drawInst.last || now)) / 1000); drawInst.last = now;
  if (instTab === 'dyson') drawDyson(fit);

  drawHist($('#md-spark'), modHist[instTab], B[instTab].color, (m) => `max ${B[instTab].res === 'rp' ? pr(m) : am(m)}/s`);
  drawHist($('#md-mult'), multHist[instTab], '#7fffd4', (m) => `max ${x2(m)}`);
  let cv = $('#lz-cv');
  if (cv && cv.clientWidth) drawSpectrum(fit(cv));
  cv = $('#camp-cv');
  if (cv && cv.clientWidth) {
    const [x, W, H] = fit(cv), b = H - 16, T0 = 3600, y = (tt) => b - (0.9 * (1 - Math.exp(-tt / 900))) / 0.9 * (b - 10);
    x.strokeStyle = 'rgba(140,190,255,.15)'; x.beginPath(); x.moveTo(0, b); x.lineTo(W, b); x.stroke();
    x.strokeStyle = '#e6d7a8'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= W; i += 2) { const yy = y(i / W * T0); i ? x.lineTo(i, yy) : x.moveTo(i, yy); } x.stroke();
    const cx2 = Math.min(1, (state.camp || 0) / T0) * W; x.fillStyle = '#fff'; x.beginPath(); x.arc(cx2, y(Math.min(T0, state.camp || 0)), 4, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#6d7695'; x.font = '600 11px Rajdhani'; x.fillText('0', 2, H - 3); x.textAlign = 'right'; x.fillText('1 h', W - 2, H - 3); x.textAlign = 'left';
  }
}
if (DEV) window.__treeZoom = (z, x = 1400, y = 0) => { fitTree(true); treeView.z = z; centerTree(x, y); };
export function skyFrame(info) {
  drawInst();
  drawSys();
  drawYard();
  drawBelt();
  drawFond();
  const hit = $('#skyhit'), edge = $('#skyedge');
  if (!evCur || evCur.done || !info || !info.on) { hit.hidden = true; edge.hidden = true; return; }
  if (info.inView) {
    hit.hidden = false; edge.hidden = true;
    hit.style.transform = `translate(${info.x - 32}px, ${info.y - 32}px)`;
  } else {
    hit.hidden = true; edge.hidden = false;
    const W = window.innerWidth, H = window.innerHeight, cx = W / 2, cy = H / 2;
    const dx = Math.cos(info.ang), dy = Math.sin(info.ang);
    const t = Math.min((W / 2 - 90) / Math.abs(dx || 1e-6), (H / 2 - 90) / Math.abs(dy || 1e-6));
    edge.style.transform = `translate(${cx + dx * t - 22}px, ${cy + dy * t - 22}px)`;
    edge.querySelector('i').style.transform = `rotate(${info.ang}rad)`;
    edge.style.setProperty('--c', evCur.k.c);
    edge.querySelector('span').textContent = evCur.k.name;
  }
}
function clickEvent(e) {
  if (!evCur || evCur.done) return;
  const k = evCur.k;
  endEvent('click');
  state.events = (state.events || 0) + 1;
  const n = gainOre(k.ore, 4);
  eventReward(k, e.clientX, e.clientY, n);
}
function eventReward(k, x, y, n) {
  Sfx.capture();
  const r = Math.random(), rr = rate(), dm = 1;
  const mat = `<br><span class="tmat">+${n} ${ORE[k.ore].icon} ${ORE[k.ore].name}</span>`;
  if (r < 0.35 && rr > 0) { addBuff('prod', 5, 60 * dm, `${k.name} · production ×5`); toast(`<b>${k.name}</b><br>Production ×5 pendant ${Math.round(60 * dm)} s.${mat}`, 6, 'event'); }
  else if (r < 0.55) { addBuff('click', 25, 20 * dm, `${k.name} · tirs ×25`); toast(`<b>${k.name}</b><br>Chaque tir manuel rapporte ×25 pendant ${Math.round(20 * dm)} s : cliquez la planète !${mat}`, 6, 'event'); }
  else if (r < 0.75 && state.res) {
    const cut = state.res.left * 0.35; state.res.left -= cut;
    toast(`<b>${k.name}</b><br>Une intuition soudaine : la recherche en cours avance de ${dur(cut / researchSpeed())}.${mat}`, 6, 'event');
  } else {
    const g = Math.max(20, Math.min(state.am * 0.12, rr * 600) + 20);
    state.am += g; state.total += g;
    const rp = Math.max(5, rpRate() * 90); state.rp += rp; state.rpTotal += rp;
    toast(`<b>${k.name}</b><br>Énergie captée : +${am(g)} et +${pr(rp)}.${mat}`, 6, 'event');
    floatText(x, y, g);
  }
  save();
}
function tickEvents() {
  if (evCur) {
    if (evCur.done) return;
    const p = (Date.now() - evCur.t0) / evCur.life;
    if (hasEffect(evCur.k.cap) && p >= 0.75) endEvent('auto');
    else if (p >= 1) endEvent('gone');
    return;
  }
  if (document.hidden || !$('#modal').hidden || page) { evNext = Math.max(evNext, Date.now() + 5000); return; }
  if (Date.now() >= evNext) { spawnEvent(); evNext = Date.now() + evDelay(); }
}

// ---------- Installations : les commandes de chaque méthode (Berceau, Lune) ----------
const CMD_IDS = ['laser', 'magneto', 'accel', 'vide', 'labo', 'catapulte', 'collune', 'dyson'];
let instSig = '', instTab = 'laser', instDrag = null;
const TAB_NAME = { laser: 'Lasers', magneto: 'Pièges', accel: 'Accélérateurs', vide: 'Vide', labo: 'Laboratoires', catapulte: 'Catapulte', collune: 'Collisionneur', dyson: 'Dyson' };
const x2 = (v) => `×${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`;
function cmdSummary(id) {
  if (id === 'laser') return `fréquence ${x2(laserMult(state))}`;
  if (id === 'magneto') return `bobines ${x2(coilMult(state))}`;
  if (id === 'accel') { const r = recipeOf(state, id); return `${r.name.toLowerCase()}${state.acc.combo ? ` · combo ×${state.acc.combo}` : ''}`; }
  if (id === 'collune') { const r = recipeOf(state, id); return `${r.name.toLowerCase()} · campagne ${x2(campMult(state))}`; }
  if (id === 'vide') { const { sh } = vacNow(); const k = vIds().reduce((a0, q) => (sh[q] > sh[a0] ? q : a0), vIds()[0]); return `${PARTS[k].name.toLowerCase()} ${Math.round(sh[k] * 100)} %`; }
  if (id === 'labo') return `${crewUsed(state)} / ${crewMax(state)} chercheurs`;
  if (id === 'catapulte') return state.traj.valid > 0 ? `trajectoire ${Math.round(state.traj.q * 100)} % · ${Math.ceil(state.traj.valid)} s` : 'trajectoire à calculer';
  if (id === 'dyson') return `réseau ${x2(dysonMult(state))}${state.dyson.pend ? ` · ${state.dyson.pend} à poser` : ''}`;
  return '';
}
// ---------- Épingles : le réglage d'un module dans une petite fenêtre sur la vue 3D ----------
// Rien d'autre que le réglage et le rendement : on règle sans quitter la scène, on ferme une fois automatisé.
const PIN_AUTO = { catapulte: 'autocat', laser: 'autoaim', magneto: 'autocoil', accel: 'autosync', vide: 'autofocus', collune: 'autorecipe', dyson: 'autodyson' };
let pinSig = '';
// Contrôles soignés des épingles : grands curseurs dessinés (piste, zone à viser, poignée), boutons pleine largeur,
// et en bas des pastilles de chiffres comme dans la Production.
const pinSlider = (attr, v, extra = '', cls = '') => `<div class="psl ${cls}">${extra}<input type="range" ${attr} min="0" max="1" step="0.001" value="${v}"></div>`;
function pinBody(id) {
  const cv = `<div class="pin-scr"><canvas class="pin-cv" data-pcv="${id}"></canvas></div>`;
  if (id === 'laser') return `${cv}<div class="pin-lab"><span>Fréquence des lasers</span><em data-pl="nm"></em></div>${pinSlider('data-freq="1"', state.lfreq, '<i class="psl-pk" data-pl="pk"></i>', 'spec')}`;
  if (id === 'magneto') return `${cv}${[0, 1, 2].map((k) => `<div class="pin-lab"><span>Bobine ${k + 1}</span><em data-pl="coil:${k}"></em></div>${pinSlider(`data-coil="${k}"`, state.coils[k], '<i class="psl-z"></i>')}`).join('')}`;
  if (id === 'accel') return `<div class="pin-scr"><canvas class="pin-cv acc" data-pcv="accel" data-hit="1" title="Cliquez quand les paquets entrent dans la zone"></canvas></div><div class="pin-lab"><span>Faisceau</span><em>cliquez dans l'anneau au contact</em></div><div class="pin-ch">${RECIPES.accel.map((r) => { const lock = r.tech && !hasTech(r.tech); return `<button class="${state.recipe.accel === r.id ? 'on' : ''}" data-rec="accel:${r.id}" ${lock ? 'disabled' : ''}>${r.name}<em>${x2(r.x)}</em></button>`; }).join('')}</div>`;
  if (id === 'vide') { const v = state.vac;
    return `<div class="pin-scr"><canvas class="pin-cv" data-pcv="vide"></canvas></div><div class="pin-scr spec"><canvas class="pin-cv" data-pcv="vspec"></canvas></div>
      ${[0, 1, 2].map((i) => `<div class="pin-lab"><span style="color:${WAVE_C[i]}">Onde ${i + 1}</span><em data-pl="wave:${i}"></em></div><div class="psl wv" style="--w:${WAVE_C[i]}"><input type="range" data-wave="${i}" min="0" max="1" step="0.001" value="${v.s[i]}"></div>`).join('')}`; }
  if (id === 'labo') return `${cv}${Object.entries(CREW).map(([k, C0]) => `<div class="pin-pm" style="--cc:${C0.c}"><b>${C0.name}</b><button data-crew="${k}:-1">−</button><em>${state.crew[k]}</em><button data-crew="${k}:1">+</button></div>`).join('')}`;
  if (id === 'catapulte') return `<div class="pin-scr"><canvas class="pin-cv cat" data-pcv="catapulte" title="Tirez la trajectoire jusqu'au couloir vert"></canvas></div><button class="pin-go" data-ccalc="1">Calculer la trajectoire</button>${Object.entries(CARGO).map(([k, C0]) => `<div class="pin-pm" style="--cc:${C0.c}"><b><i>${C0.icon}</i>${C0.name}</b><button data-cargo="${k}:-1">−</button><em>${state.cargo[k]}</em><button data-cargo="${k}:1">+</button></div>`).join('')}`;
  if (id === 'collune') return `${cv}<div class="pin-lab"><span>Recette de la campagne</span></div><div class="pin-ch col">${RECIPES.collune.map((r) => { const lock = r.tech && !hasTech(r.tech); return `<button class="${state.recipe.collune === r.id ? 'on' : ''}" data-rec="collune:${r.id}" ${lock ? 'disabled' : ''}>${r.name}<em>${x2(r.x)}</em></button>`; }).join('')}</div>`;
  if (id === 'dyson') return `${cv}<button class="pin-go" data-dbest="1">Poser sur la meilleure case</button>`;
  return cv;
}
const chip = (k, v, cls = '') => `<span><i>${k}</i><b class="${cls}">${v}</b></span>`;
function pinLive(id) {
  const auto = PIN_AUTO[id] && autoOn(PIN_AUTO[id]) ? chip('Mode', 'automatique', 'ok') : '';
  const prod = chip('Production', `${B[id].res === 'rp' ? pr(modProd(id)) : am(modProd(id))}/s`);
  if (id === 'laser') { const a = absorb(state.lfreq, laserPeak(state)); return chip('Rendement', x2(laserMult(state)), laserMult(state) >= 1.2 ? 'ok' : laserMult(state) < 1 ? 'red' : '') + chip('Absorption', `${Math.round(a * 100)} %`) + prod + auto; }
  if (id === 'vide') { const { sh, eff } = vacNow(); return vIds().map((k) => chip(PARTS[k].icon, `${Math.round(sh[k] * 100)} %`)).join('') + chip('Énergie', `${Math.round(eff * 100)} %`, eff > 0.75 ? 'ok' : eff < 0.45 ? 'red' : '') + prod + auto; }
  if (id === 'magneto') return chip('Rendement', x2(coilMult(state)), coilMult(state) >= 1.05 ? 'ok' : coilMult(state) < 0.9 ? 'red' : '') + chip('Centrage', `${Math.round(coilCenter(state) * 100)} %`) + prod + auto;
  if (id === 'accel') return chip('Combo', `×${state.acc.combo}`, state.acc.combo ? 'ok' : '') + chip('Record', `×${state.acc.best || 0}`) + prod + auto;
  if (id === 'collune') return chip('Campagne', dur(state.camp || 0)) + chip('Rendement', x2(campMult(state))) + prod + auto;
  if (id === 'dyson') return chip('À poser', String(state.dyson.pend), state.dyson.pend ? 'ok' : '') + chip('Réseau', x2(dysonMult(state))) + prod + auto;
  if (id === 'labo') return chip('Chercheurs', `${crewUsed(state)} / ${crewMax(state)}`) + prod;
  if (id === 'catapulte') { const t = state.traj; return chip('Trajectoire', t.comp ? `calcul ${t.comp.toFixed(1)} s` : t.valid > 0 ? `${Math.round(t.q * 100)} % · ${Math.ceil(t.valid)} s` : 'à calculer', t.valid > 0 ? 'ok' : 'red') + chip('Rendement', x2(trajMult(state))) + prod + (PIN_AUTO.catapulte && autoOn('autocat') ? chip('Mode', 'automatique', 'ok') : ''); }
  return prod + auto;
}
function renderPins() {
  const box = $('#pins');
  const ids = (state.pins || []).filter((id) => CMD_IDS.includes(id) && bOpen(id));
  const sig = JSON.stringify([ids, state.techs.length, state.recipe, state.vfocus, state.crew, state.cargo, crewMax(state)]);
  if (sig !== pinSig) {
    pinSig = sig;
    for (const el of [...box.children]) if (!ids.includes(el.dataset.pinw)) el.remove();
    ids.forEach((id, k) => {
      let el = box.querySelector(`[data-pinw="${id}"]`);
      const fresh = !el;
      if (fresh) {
        el = document.createElement('aside'); el.className = 'fw pin'; el.dataset.pinw = id; el.style.setProperty('--c', B[id].color);
        el.innerHTML = `<div class="fw-head" title="Glisser pour déplacer"><i class="pin-i">${B[id].icon}</i><span class="fw-t">${TAB_NAME[id]}</span><button class="pin-h" data-pingo="${id}" title="Ouvrir le module">⤢</button><button class="pin-h" data-pinx="${id}" title="Fermer le raccourci">✕</button></div><div class="fw-body"><div class="pin-in"></div><div class="pin-k" data-pl="st"></div></div>`;
        box.appendChild(el);
        el.querySelector('.pin-in').innerHTML = pinBody(id);
// Place par défaut : la première case libre (de gauche à droite, puis en dessous), sans chevaucher les autres épingles.
        const others = [...box.children].filter((o) => o !== el).map((o) => o.getBoundingClientRect()), bw = el.offsetWidth || 296, bh = el.offsetHeight || 280, A = box.getBoundingClientRect();
        let px = 96, py = 90, found = false;
        for (let yy = 76; yy + bh <= A.height - 8 && !found; yy += 20) for (let xx = 96; xx + bw <= A.width - 430 && !found; xx += 20) {
          if (others.every((o) => xx + bw <= o.left - A.left - 6 || xx >= o.right - A.left + 6 || yy + bh <= o.top - A.top - 6 || yy >= o.bottom - A.top + 6)) { px = xx; py = yy; found = true; }
        }
        makeFloat(el, `pin-${id}`, { at: 'left', x: px, y: py });
      }
      if (!(instDrag && el.contains(instDrag))) el.querySelector('.pin-in').innerHTML = pinBody(id);
    });
  }
  for (const el of box.children) toolLive(el, el.dataset.pinw);
}
// Valeurs vivantes d'un réglage (épingle ou module : c'est le même outil).
function toolLive(el, id) {
  {
    const st = el.querySelector('[data-pl="st"]'), h = pinLive(id);
    if (st.innerHTML !== h) st.innerHTML = h;
    for (const inp of el.querySelectorAll('input[type=range]')) {
      if (inp === instDrag) continue;
      const v = inp.dataset.freq ? state.lfreq : inp.dataset.wave ? state.vac.s[+inp.dataset.wave] : state.coils[+inp.dataset.coil];
      if (Math.abs(+inp.value - v) > 0.0005) inp.value = v;
    }
    for (const c of el.querySelectorAll('[data-pl^="coil:"]')) { const i = +c.dataset.pl.split(':')[1], q = coilQ(state, i), t = `${q < 0.97 ? (state.coils[i] > 0.5 ? 'trop fort · ' : 'trop faible · ') : ''}centrage ${Math.round(q * 100)} %`; if (c.textContent !== t) c.textContent = t; c.className = q >= 0.9 ? 'ok' : q < 0.5 ? 'red' : ''; }
    for (const c of el.querySelectorAll('[data-pl^="wave:"]')) { const i = +c.dataset.pl.split(':')[1], f = waveFreqs(chamber(state.vac.seed, vIds()), state.vac.s)[i], t = `curseur ${Math.round(state.vac.s[i] * 100)} · position ${Math.round(f * 100)}`; if (c.textContent !== t) c.textContent = t; }
    const pk = el.querySelector('[data-pl="pk"]'); if (pk) pk.style.left = `${laserPeak(state) * 100}%`;
    const nmE = el.querySelector('[data-pl="nm"]'); if (nmE) { const t = `${(400 + state.lfreq * 600).toFixed(0)} nm`; if (nmE.textContent !== t) nmE.textContent = t; }
  }
}
function togglePin(id) {
  state.pins = state.pins || [];
  const i = state.pins.indexOf(id);
  if (i >= 0) state.pins.splice(i, 1); else state.pins.push(id);
  pinSig = ''; instSig = ''; save(); renderPins();
}
function onPinClick(e) {
  const b = e.target.closest('[data-pinx], [data-pingo], [data-dbest]');
  if (b && b.dataset.pinx) { togglePin(b.dataset.pinx); Sfx.tick(); renderInst(); return; }
  if (b && b.dataset.pingo) { instTab = b.dataset.pingo; instSig = ''; openPage('inst'); return; }
  if (b && b.dataset.dbest) { const i = bestCell(state.dyson, 0, state.fond.parts.col >= 1); if (!state.dyson.pend || i < 0) { toast('Aucune sonde à poser.', 2, 'error'); return; } dyPlace(state, i); Sfx.buy(3); invalidate(); save(); pinSig = ''; return; }
  onInstClick(e); pinSig = '';
}
// Réglages épinglés : mi-oscilloscope (tracé à persistance, graduations, valeurs en tête), mi-scène vivante,
// toujours aux couleurs du module. Oscilloscope pour les réglages « courbe » (lasers, labos, collisionneur),
// mini-scène pour ce qui se voit (pièges, accélérateurs, vide, catapulte, Dyson).
const PIN_SCOPE = new Set(['laser', 'labo', 'collune']);
let pinSmall = false, pinLast = 0;
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function drawPins(sel = '#pins canvas[data-pcv]') {
  const now = performance.now(), dt = Math.min(0.1, (now - (pinLast || now)) / 1000); pinLast = now;
  for (const cv of document.querySelectorAll(sel)) {
    if (!cv.clientWidth) continue;
    const id = cv.dataset.pcv, W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    if (id === 'accel') { x.clearRect(0, 0, W, H); x.fillStyle = '#05070e'; x.fillRect(0, 0, W, H); drawCollider(x, W, H); continue; }
    if (id === 'vide') { drawVacScene(x, W, H); continue; }
    if (id === 'catapulte') { drawCatapult(x, W, H, cv); continue; }
    if (id === 'vspec') { drawVacSpec(x, W, H); continue; }
    const col = hexRGB(B[id].color), rc = (a) => `rgba(${col[0]},${col[1]},${col[2]},${a})`;
    // Persistance : l'image précédente s'efface lentement (traînées), sur un fond teinté du module.
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = `rgba(5,7,14,${PIN_SCOPE.has(id) ? 0.38 : 0.45})`; x.fillRect(0, 0, W, H);
    // Graduations d'oscilloscope.
    x.strokeStyle = 'rgba(140,170,220,.07)'; x.lineWidth = 1;
    for (let i = 1; i < 10; i++) { x.beginPath(); x.moveTo(i * W / 10, 14); x.lineTo(i * W / 10, H); x.stroke(); }
    for (let j = 1; j < 5; j++) { x.beginPath(); x.moveTo(0, 14 + j * (H - 14) / 5); x.lineTo(W, 14 + j * (H - 14) / 5); x.stroke(); }
    let L = '', R = '', rcol = rc(1);
    if (id === 'laser') {
      const pk = laserPeak(state), b = H - 6, a = absorb(state.lfreq, pk), nmv = 400 + state.lfreq * 600, wc = nmColor(nmv);
      // L'onde prend la couleur de chaque longueur d'onde le long de l'axe ; le fond ne change pas.
      const sg = x.createLinearGradient(0, 0, W, 0); for (let k = 0; k <= 12; k++) sg.addColorStop(k / 12, rgba(nmColor(400 + k * 50), 1));
      x.shadowColor = rgba(wc, 0.9); x.shadowBlur = 6; x.strokeStyle = sg; x.lineWidth = 1.8; x.beginPath();
      for (let i = 0; i <= W; i += 2) { const y = b - absorb(i / W, pk) * (b - 22) + Math.sin(i * 0.7 + performance.now() / 33) * 0.4; i ? x.lineTo(i, y) : x.moveTo(i, y); }
      x.stroke(); x.shadowBlur = 0;
      const fx = state.lfreq * W, y = b - a * (b - 22);
      x.strokeStyle = rgba(wc, 0.85); x.setLineDash([3, 3]); x.beginPath(); x.moveTo(fx, 14); x.lineTo(fx, H); x.stroke(); x.setLineDash([]);
      x.shadowColor = rgba(wc, 1); x.shadowBlur = 6 + 10 * a; x.fillStyle = rgba(wc, 1); x.beginPath(); x.arc(fx, y, 3 + 1.5 * Math.sin(performance.now() / 160), 0, 7); x.fill(); x.shadowBlur = 0;
      L = `λ ${nmv.toFixed(0)} nm`; R = a > 0.6 ? 'SUR LE PIC' : `ABS ${Math.round(a * 100)} %`; rcol = a > 0.6 ? '#7fffd4' : '#9aa4c4';
    } else if (id === 'labo') {
      const h = modHist.labo || [], mx = Math.max(1e-9, ...h);
      x.shadowColor = rc(1); x.shadowBlur = 8; x.strokeStyle = rc(0.95); x.lineWidth = 1.6; x.beginPath();
      h.forEach((v, i) => { const px = W - (h.length - 1 - i) * (W / 119), py = H - 6 - (v / mx) * (H - 28); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.shadowBlur = 0;
      if (state.res) { x.fillStyle = rc(0.25); x.fillRect(0, H - 3, W, 3); x.fillStyle = rc(1); x.fillRect(0, H - 3, W * researchProgress(), 3); }
      L = `${pr(modProd('labo'))} PR/s`; R = state.res ? `${T[state.res.id].name.slice(0, 18)} ${Math.floor(researchProgress() * 100)} %` : 'AUCUNE RECHERCHE'; rcol = state.res ? rc(1) : '#ff9c9c';
    } else if (id === 'collune') {
      const T0 = 3600, b = H - 6, yv = (tt) => b - (1 - Math.exp(-tt / 900)) * (b - 22);
      x.shadowColor = rc(1); x.shadowBlur = 8; x.strokeStyle = rc(0.9); x.lineWidth = 1.6; x.beginPath();
      for (let i = 0; i <= W; i += 2) { const yy = yv(i / W * T0); i ? x.lineTo(i, yy) : x.moveTo(i, yy); } x.stroke(); x.shadowBlur = 0;
      const c0 = Math.min(1, (state.camp || 0) / T0) * W; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 10; x.beginPath(); x.arc(c0, yv(Math.min(T0, state.camp || 0)), 3.5, 0, 7); x.fill(); x.shadowBlur = 0;
      L = `CAMPAGNE ${dur(state.camp || 0)}`; R = x2(campMult(state));
    } else if (id === 'dyson') {
      const g = dyGeom(W, H - 14), dd = state.dyson;
      for (let i = 0; i < NCELL; i++) { const [cx, cy] = dyCenter(g, i), c = dd.cells[i]; x.fillStyle = c === CELL.OK ? rc(0.55 + 0.15 * Math.sin(performance.now() / 400 + i)) : c === CELL.DMG ? 'rgba(255,90,90,.6)' : isFlare(dd, i) ? 'rgba(255,156,122,.18)' : rc(0.08);
        x.beginPath(); x.arc(cx, cy + 14, g.s * 0.55, 0, 7); x.fill(); }
      L = `${state.owned.dyson} / ${NCELL} PANNEAUX`; R = `RÉSEAU ${x2(dysonMult(state))}`;
    } else {
      // Mini-scène : la même animation que le module, en petit, avec des traînées.
      x.save(); x.beginPath(); x.rect(0, 14, W, H - 14); x.clip(); x.translate(0, 7);
      pinSmall = true; drawModule(id, x, W, H - 10, dt); pinSmall = false; x.restore();
      if (id === 'magneto') { const cc = coilCenter(state); L = `CONFINEMENT ${Math.round(cc * 100)} %`; R = x2(coilMult(state)); rcol = cc >= 0.9 ? '#7fffd4' : cc < 0.5 ? '#ff9c9c' : '#e8d27a'; }
    }
    // Bandeau de mesure en tête, comme sur un appareil.
    const big = H > 220, hb = big ? 22 : 14;
    x.fillStyle = 'rgba(4,6,12,.85)'; x.fillRect(0, 0, W, hb);
    x.font = `700 ${big ? 13 : 10}px Rajdhani`; x.textAlign = 'left'; x.fillStyle = id === 'laser' ? rgba(nmColor(400 + state.lfreq * 600), 1) : ['labo', 'collune', 'dyson', 'vide', 'catapulte'].includes(id) ? rc(1) : rcol; x.fillText(L, big ? 8 : 4, big ? 15.5 : 10.5);
    x.textAlign = 'right'; x.fillStyle = rcol; x.fillText(R, W - (big ? 8 : 4), big ? 15.5 : 10.5); x.textAlign = 'left';
  }
}

// ---------- Bloc d'automatisation, sur chaque module ----------
// Une recherche débloque l'automatisation ; une équipe la fait tourner ; une seconde recherche l'améliore.
const TECH_OF = (eff) => ALL_TECHS.find((t) => t.effect === eff);
function autoBlock(eff) {
  const task = TASKS.find((x) => x.eff === eff), t = TECH_OF(eff), pe = PLUS[eff], tp = pe && TECH_OF(pe);
  if (!task || !t) return '';
  if (!hasEffect(eff)) return `<div class="ab lock"><div class="ab-h"><i>⚙</i><b>Automatisation</b><em>${task.name}</em></div>
    <div class="ab-r">À débloquer dans l'arbre, ligne Automatisation : <button class="ab-t" data-tech="${t.id}">${t.name} · ${pr(t.cost)} ›</button></div></div>`;
  const on = state.crews.includes(eff), free = crewFree(state, hasEffect), tot = crewTotal(state, hasEffect), lv2 = pe && hasEffect(pe);
  if (MOD_EFFS.includes(eff)) {
    // Module commun à tous les systèmes : ses équipes doivent suivre chaque système où la méthode est bâtie.
    const lv = autoLevel(), k = crewsOn(eff), load = autoLoad(eff), need = autoNeed(eff), q = autoQ(eff), nxt = lv < 3 ? T[lv === 1 ? 'au-fin' : 'au-flotte'] : null;
    return `<div class="ab${k ? ' on' : ''}"><div class="ab-h"><i>⚙</i><b>Automatisation</b><em>${task.name} · niveau ${lv}</em></div>
      <div class="ab-r ab-q">À suivre : <b>${load}</b> système${load > 1 ? 's' : ''} · une équipe en suit <b>${PER_CREW[lv]}</b> · il en faut <b>${need}</b>${k ? ` · cadence suivie <b class="${q < 1 ? 'red' : 'ok'}">${Math.round(q * 100)} %</b>` : ''}</div>
      <div class="ab-r"><button class="yb" data-crew-rm="${eff}" ${k ? '' : 'disabled'}>−</button><b class="ab-n${k && q < 1 ? ' red' : ''}">⚇ ${k} / ${need}</b><button class="yb${k < need && free > 0 ? ' go' : ''}" data-crew-add="${eff}" ${free > 0 && k < need ? '' : 'disabled'}>+ équipe</button><span>équipes libres <b>${free}</b> / ${tot}</span></div>
      ${nxt && !hasTech(nxt.id) ? `<div class="ab-r">Amélioration : <button class="ab-t" data-tech="${nxt.id}">${nxt.name} : ${PER_CREW[lv + 1]} systèmes par équipe · ${pr(nxt.cost)} ›</button></div>` : ''}</div>`;
  }
  return `<div class="ab${on ? ' on' : ''}"><div class="ab-h"><i>⚙</i><b>Automatisation</b><em>${task.name} · niveau ${lv2 ? 2 : 1}</em></div>
    <div class="ab-r"><button class="yb${on ? ' go' : ''}" data-crew-t="${eff}">${on ? '⚇ En marche · retirer l\'équipe' : free > 0 ? '⚇ Affecter une équipe' : 'Aucune équipe libre'}</button><span>équipes libres <b>${free}</b> / ${tot}</span></div>
    ${tp && !lv2 ? `<div class="ab-r">Amélioration : <button class="ab-t" data-tech="${tp.id}">${tp.name} · ${pr(tp.cost)} ›</button></div>` : ''}</div>`;
}
// Clics des blocs d'automatisation, où qu'ils soient (modules, chantier, ceinture, système).
function onAutoBlockClick(e) {
  const b = e.target.closest('.ab [data-crew-t], .ab [data-tech], .ab [data-crew-add], .ab [data-crew-rm]');
  if (!b) return;
  e.stopPropagation();
  if (b.dataset.tech) { openPage('tree'); pickTech = b.dataset.tech; cardSig = ''; treeSig = ''; focusTech(pickTech); refresh(true); return; }
  if (b.dataset.crewRm) { removeCrew(state, b.dataset.crewRm); Sfx.tick(); invalidate(); instSig = ''; pinSig = ''; save(); refresh(true); return; }
  if (b.dataset.crewAdd ? !addCrew(state, b.dataset.crewAdd, hasEffect) : !toggleCrew(state, b.dataset.crewT, hasEffect)) { toast('Aucune équipe libre : retirez-en une d\'un autre module, ou recherchez « Équipes de maintenance » (une équipe de plus par colonie aussi).', 4, 'warn'); return; }
  Sfx.tick(); invalidate(); instSig = ''; yardSig = ''; beltSig = ''; sysSig = ''; save(); refresh(true);
}
const bOpen = (id) => state.owned[id] > 0 || (B[id].tech ? hasTech(B[id].tech) : true);
function recipeBody(id) {
  return `<div class="ic-rs">${RECIPES[id].map((r) => {
      const lock = r.tech && !hasTech(r.tech), on = state.recipe[id] === r.id;
      return `<button class="ic-r${on ? ' on' : ''}${lock ? ' lock' : ''}" data-rec="${id}:${r.id}" ${lock ? 'disabled' : ''}><b>${r.name}</b><span>${lock ? `recherche « ${T[r.tech].name} »` : r.desc}</span>
        <em>${x2(r.x)}${r.part ? ` · ${PARTS[r.part].icon} ${fmt(r.use * nAll(state, id))}/s` : ''}</em></button>`;
    }).join('')}</div><div class="ic-st" data-live="sup:${id}"></div>`;
}
// Module : en-tête (chiffres en direct), animation à gauche, réglages + courbe + automatisation à droite.
// ---------- Page Modules en cockpit : réglages à gauche, outil au centre, chiffres et journal à droite, courbes en bas ----------
const modLog = {}, logPrev = {}, reacts = [], peakT = { on: 0, all: 0 };
let logAt = 0;
function logPush(id, t, c = '') {
  const L = modLog[id] || (modLog[id] = []), d = new Date();
  L.unshift({ h: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`, t, c });
  if (L.length > 40) L.length = 40;
}
// Repère les événements de chaque module (une fois par 200 ms) pour son journal.
function logWatch() {
  const now = performance.now(); if (now - logAt < 200) return; const dt = logAt ? (now - logAt) / 1000 : 0; logAt = now;
  const P = logPrev, a = state.acc;
  if (state.owned.laser > 0) { const on = absorb(state.lfreq, laserPeak(state)) > 0.6; peakT.all += dt; if (on) peakT.on += dt;
    if (P.lz !== undefined && on !== P.lz) logPush('laser', on ? `Sur le pic · ${(400 + state.lfreq * 600).toFixed(0)} nm` : 'Le pic s\'éloigne', on ? 'ok' : 'red'); P.lz = on; }
  if (state.owned.magneto > 0) { const c = coilCenter(state), b = c >= 0.9 ? 2 : c >= 0.5 ? 1 : 0;
    if (P.mg !== undefined && b !== P.mg) logPush('magneto', ['Nuage qui fuit', 'Confinement moyen', 'Nuage bien tenu'][b] + ` · ${Math.round(c * 100)} %`, ['red', '', 'ok'][b]); P.mg = b; }
  if (state.owned.accel > 0) {
    if (P.an !== undefined && a.n > P.an) logPush('accel', `Collision · combo ×${a.combo}`, 'ok');
    if (P.af !== undefined && (a.fails || 0) > P.af) logPush('accel', `Raté ${a.miss || ACC_MISS} / ${ACC_MISS}`, 'red');
    if (P.al !== undefined && (a.lost || 0) > P.al) logPush('accel', 'Faisceau perdu · combo à zéro', 'red');
    P.an = a.n; P.af = a.fails || 0; P.al = a.lost || 0; }
  for (const [j, [k, v, txt]] of [['vide', state.vac.want, (v) => { const r0 = vacNow(); return `Réglage automatique · ${vIds().map((k) => `${PARTS[k].icon} ${Math.round(r0.sh[k] * 100)} %`).join(' · ')}`; }], ['accel', state.recipe.accel, (v) => `Recette : ${RECIPES.accel.find((r) => r.id === v).name}`],
    ['collune', state.recipe.collune, (v) => `Campagne : ${RECIPES.collune.find((r) => r.id === v).name}`], ['labo', JSON.stringify(state.crew), () => `Équipe : ${Object.entries(CREW).map(([q, C0]) => `${C0.name} ${state.crew[q]}`).join(' · ')}`],
    ['catapulte', JSON.stringify(state.cargo), () => `Soutes : ${state.cargo.reg} rég. · ${state.cargo.he3} He-3 · ${state.cargo.ice} glace`], ['labo', state.res ? state.res.id : '', (v) => v ? `Recherche lancée : ${T[v].name}` : 'Aucune recherche en cours']].entries()) {
    const key = 'e' + j; if (P[key] !== undefined && P[key] !== v) logPush(k, txt(v)); P[key] = v; }
  if (state.owned.catapulte > 0) { const t = state.traj;
    if (P.cn !== undefined && t.n > P.cn) logPush('catapulte', `Calcul enregistré · précision ${Math.round(t.q * 100)} % · bon ${Math.round(t.vmax)} s`, t.q > 0.5 ? 'ok' : t.q > 0 ? '' : 'red');
    if (P.cv && !(t.valid > 0) && !t.comp) logPush('catapulte', 'Calcul expiré : la Lune et le couloir ont bougé', 'red');
    P.cn = t.n; P.cv = t.valid > 0; }
  if (state.owned.dyson > 0) { if (P.dy !== undefined && state.owned.dyson > P.dy) logPush('dyson', `Panneau posé · ${state.owned.dyson} / ${NCELL}`, 'ok'); P.dy = state.owned.dyson; }
}
const ck = (k, v, c = '') => `<span><i>${k}</i><b class="${c}">${v}</b></span>`;
function modStats(id) {
  const p = modProd(id), n = nAll(state, id), tot = Math.max(1e-9, rateBase()), rp = B[id].res === 'rp', u = (v) => rp ? pr(v) : am(v);
  let h = ck('Production', `${u(p)}/s`) + ck('Par unité', `${u(n ? p / n : 0)}/s`) + (rp ? '' : ck('Part du total', `${(p / tot * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`)) + ck('Réglage', x2(sysMult(state, id)), sysMult(state, id) > 1.001 ? 'ok' : sysMult(state, id) < 0.999 ? 'red' : '');
  if (id === 'laser') h += ck('Longueur d\'onde', `${(400 + state.lfreq * 600).toFixed(0)} nm`) + ck('Absorption', `${Math.round(absorb(state.lfreq, laserPeak(state)) * 100)} %`) + ck('Temps sur le pic', peakT.all > 5 ? `${Math.round(peakT.on / peakT.all * 100)} %` : '—');
  if (id === 'magneto') h += [0, 1, 2].map((k) => ck(`Bobine ${k + 1}`, `${Math.round(coilQ(state, k) * 100)} %`, coilQ(state, k) >= 0.9 ? 'ok' : coilQ(state, k) < 0.5 ? 'red' : '')).join('') + ck('Confinement', `${Math.round(coilCenter(state) * 100)} %`);
  if (id === 'accel') { const a = state.acc, tr = (a.n || 0) + (a.fails || 0);
    h += ck('Combo', `×${a.combo}`, a.combo ? 'ok' : '') + ck('Record', `×${a.best || 0}`) + ck('Vitesse', x2(accW(state) / ACC_W0)) + ck('Collisions', fmt(a.n || 0)) + ck('Réussite', tr ? `${Math.round((a.n || 0) / tr * 100)} %` : '—')
      + ck('Ratés', `${a.miss} / ${ACC_MISS}`, a.miss ? 'red' : '') + ck('Réaction', reacts.length ? `${Math.round(reacts.reduce((s0, v) => s0 + v, 0) / reacts.length)} ms` : '—'); }
  if (id === 'vide') { const r = partRates(state, hasTech); h += PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech)).map((k) => ck(PARTS[k].name, `${fmt(r[k])}/s`, state.vfocus === k ? 'ok' : '')).join(''); }
  if (id === 'labo') h += ck('Chercheurs', `${crewUsed(state)} / ${crewMax(state)}`) + ck('Vitesse', x2(labSpeed(state))) + ck('Recherche', state.res ? `${Math.floor(researchProgress() * 100)} %` : 'aucune', state.res ? '' : 'red');
  if (id === 'catapulte') h += ck('Précision', state.traj.valid > 0 ? `${Math.round(state.traj.q * 100)} %` : '—') + ck('Validité', state.traj.valid > 0 ? `${Math.ceil(state.traj.valid)} s` : 'expiré', state.traj.valid > 0 ? '' : 'red') + ck('Cargos arrivés', fmt(state.traj.arr)) + ck('Cargos perdus', fmt(state.traj.lost)) + ck('Calculs', fmt(state.traj.n)) + ck('Soutes', `${state.cargo.reg + state.cargo.he3 + state.cargo.ice} / ${catSlots(state, hasEffect)}`) + ck('Bonus accél.', x2(1 + 0.1 * state.cargo.he3));
  if (id === 'collune') h += ck('Campagne', dur(state.camp || 0)) + ck('Rendement', x2(campMult(state)));
  if (id === 'dyson') h += ck('Panneaux', `${state.owned.dyson} / ${NCELL}`) + ck('À poser', String(state.dyson.pend), state.dyson.pend ? 'ok' : '') + ck('Réseau', x2(dysonMult(state)));
  return h + ck('Nombre', String(n));
}
const multHist = {};
function drawHist(cv, arr, col, lbl) {
  if (!cv || !cv.clientWidth) return;
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
  const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
  x.strokeStyle = 'rgba(140,170,220,.07)'; x.lineWidth = 1; for (let j = 1; j < 4; j++) { x.beginPath(); x.moveTo(0, j * H / 4); x.lineTo(W, j * H / 4); x.stroke(); }
  if (!arr || arr.length < 2) return;
  const mx = Math.max(...arr), mn = Math.min(...arr), lo = mn > mx * 0.6 ? mn * 0.95 : 0, rg = (mx - lo) || 1, n = arr.length, X = (i) => W - (n - 1 - i) * (W / 119), Y = (v) => H - 4 - (v - lo) / rg * (H - 18);
  x.beginPath(); arr.forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))));
  x.strokeStyle = col; x.lineWidth = 1.6; x.shadowColor = col; x.shadowBlur = 6; x.stroke(); x.shadowBlur = 0;
  x.lineTo(X(n - 1), H); x.lineTo(X(0), H); x.closePath(); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fill();
  x.fillStyle = '#6d7695'; x.font = '600 11px Rajdhani'; x.fillText(lbl(mx), 6, 12);
}
function modCard(id, help, side) {
  const b = B[id];
  if (!bOpen(id)) return `<div class="md lock" style="--c:${b.color}"><div class="md-h"><i>${b.icon}</i><b>${b.name}</b></div><p class="md-lock">À débloquer : ${b.tech ? `recherche « ${T[b.tech].name} »` : 'continuez à produire'}.</p></div>`;
  // Les blocs d'automatisation vont dans leur propre panneau, le reste dans « Réglages ».
  const tp = document.createElement('div'); tp.innerHTML = side;
  const abs = [...tp.querySelectorAll(':scope > .ab')].map((e) => { e.remove(); return e.outerHTML; }).join('');
  const rest = tp.innerHTML.trim(), cp = (cls, ic, t, inner, em = '') => `<section class="cp ${cls}"><div class="cp-h"><i>${ic}</i>${t}${em ? `<em>${em}</em>` : ''}</div>${inner}</section>`;
  return `<div class="md" style="--c:${b.color}">
    <div class="md-h"><i>${b.icon}</i><b>${b.name}</b><span class="md-n">×${nAll(state, id)}</span><div class="md-k" data-live="head:${id}"></div><button class="md-pin${(state.pins || []).includes(id) ? ' on' : ''}" data-pin="${id}" title="Afficher ce réglage dans une petite fenêtre sur la vue 3D">${(state.pins || []).includes(id) ? '◆ Épinglé sur la vue 3D' : '◇ Épingler sur la vue 3D'}</button></div>
    <div class="md-b ck">
      <div class="ck-l">${cp('', '?', 'Principe', `<p class="md-help">${help}</p>`)}${rest ? cp('', '⚗', 'Réglages', rest) : ''}${abs ? cp('', '⚙', 'Automatisation', abs) : ''}</div>
      ${id === 'dyson' ? cp('ck-tool', b.icon, 'Sphère dépliée', '<div class="md-a"><canvas id="md-cv"></canvas></div>', 'cliquez une case pour poser') : `<section class="cp ck-tool pin tool" data-tool="${id}" style="--c:${b.color}"><div class="cp-h"><i>${b.icon}</i>${TAB_NAME[id]}<em>le même réglage que l'épingle de la vue 3D</em></div><div class="pin-in">${pinBody(id)}</div><div class="pin-k" data-pl="st"></div></section>`}
      <div class="ck-r">${cp('', '▤', 'Chiffres', `<div class="pin-k ck-k" data-live="stats:${id}"></div>`)}${cp('ck-log', '≡', 'Journal', `<div class="mlog" data-live="log:${id}"></div>`)}</div>
      ${cp('ck-c1', '∿', 'Production', '<canvas class="ck-cv" id="md-spark"></canvas>', '2 dernières minutes')}
      ${cp('ck-c2', '∿', 'Réglage', '<canvas class="ck-cv" id="md-mult"></canvas>', 'multiplicateur, 2 dernières minutes')}
    </div></div>`;
}
function renderInst() {
  const btn = $('#inst-btn'); btn.hidden = !(state.owned.laser > 0);
  const w = $('#inst');
  if (w.hidden) return;
  const sig = JSON.stringify([MOD_EFFS.map(autoLoad), instTab, state.pins, state.techs.length, state.recipe, state.vfocus, state.crew, state.cargo, crewMax(state), state.crews, CMD_IDS.map((id) => state.owned[id] > 0), nAll(state, instTab)]);
  if (sig !== instSig) {
    instSig = sig;
    if (!CMD_IDS.includes(instTab)) instTab = 'laser';
    $('#in-tabs').innerHTML = CMD_IDS.map((id) => `<button class="${instTab === id ? 'on' : ''}${bOpen(id) ? '' : ' lock'}" data-itab="${id}" title="${B[id].name}"><i style="color:${B[id].color}">${B[id].icon}</i>${TAB_NAME[id]}${TASKS.some((t) => MOD_AUTO[id] && MOD_AUTO[id].includes(t.eff) && state.crews.includes(t.eff)) ? '<s class="tab-auto">⚙</s>' : ''}</button>`).join('');
    const id = instTab;
    let h = '';
    if (id === 'laser') h = modCard(id, `Le <b>pic d'absorption</b> <b>dérive</b> (jour, nuit, météo). Gardez la fréquence des lasers de tous les systèmes dessus : sur le pic ×1,3, loin ×0,7.`,
      `<div class="ic-st" data-live="lz"></div>${autoBlock('autoaim')}`);
    else if (id === 'magneto') h = modCard(id, `Trois <b>bobines</b> tiennent le nuage d'antiprotons ; leur courant <b>dérive</b>. Plus chaque bobine est <b>centrée</b>, mieux le nuage est tenu : ×1,1 au centre parfait ; décentrées, elles <b>fuient</b> (jusqu'à ×0,5).`,
      `<div class="ic-st" data-live="coils"></div>${autoBlock('autocoil')}`);
    else if (id === 'accel') h = modCard(id, `Choisissez la <b>recette</b> : deux paquets partent en sens inverse vers un point de collision. <b>Cliquez dans l'anneau</b> quand ils entrent dans la zone : chaque collision ajoute un <b>combo</b> (+10 % de production) et accélère le faisceau. Manqué, ils refont un tour ; trois <b>ratés</b> d'affilée et le faisceau est perdu.`,
      `<div class="ic-st" data-live="sup:accel"></div>${autoBlock('autosync')}${autoBlock('autorecipe')}`);
    else if (id === 'vide') h = modCard(id, `Trois <b>ondes</b> excitent le vide entre les plaques ; chaque particule résonne dans sa <b>bande</b> du spectre, l'énergie qui tombe à côté est perdue. Les ondes sont <b>couplées</b> (un curseur bouge les autres) et <b>interfèrent</b>. Réglez quand vous voulez : la répartition suit les curseurs en direct, et un même réglage redonne la même répartition. Aucun réglage n'est parfait.`,
      `<div class="ic-st">Réglages faits : <b>${state.vac.n || 0}</b></div>${autoBlock('autofocus')}`);
    else if (id === 'labo') h = modCard(id, `Répartissez les <b>chercheurs</b> (un de plus à 1, 4, 9, 16… laboratoires) : théorie = points de recherche, ingénierie = vitesse, observation = événements du ciel.`,
      `<div class="ic-st">${Object.values(CREW).map((C0) => `<b style="color:${C0.c}">${C0.name}</b> : ${C0.desc}`).join('<br>')}</div>
       <div class="ic-st">Chercheurs <b>${crewUsed(state)} / ${crewMax(state)}</b> · points ${x2(1 + 0.08 * state.crew.theo)} · vitesse ${x2(1 + 0.06 * state.crew.eng)} · ciel ${x2(obsMult(state))}</div>`);
    else if (id === 'catapulte') h = modCard(id, `Tirez la <b>trajectoire</b> des cargos (la poignée blanche) pour qu'elle passe dans le <b>couloir vert</b>, puis <b>Calculer</b>. Le calcul prend quelques secondes et reste bon un temps (${hasEffect('catlong') ? 150 : 60} s) : ensuite la Lune et le couloir ont bougé. Sans calcul, la catapulte rend ×0,6 ; avec un calcul parfait, ×1,2. Chaque cargo a <b>${catSlots(state, hasEffect)} soutes</b>. Le régolithe fait l'antimatière ; l'hélium-3 renforce les accélérateurs ; la glace donne des deutérons.`,
      `<div class="ic-st">Catapulte ${x2(state.cargo.reg / 6)} · accélérateurs ${x2(1 + 0.1 * state.cargo.he3)} · deutérons +${fmt(nAll(state, 'catapulte') * ICE_D * state.cargo.ice)}/s${state.cargo.reg + state.cargo.he3 + state.cargo.ice < catSlots(state, hasEffect) ? ' · <span class="red">des soutes sont vides</span>' : ''}</div>
       ${autoBlock('autocat')}${hasEffect('catslots') ? '' : `<div class="ab lock"><div class="ab-r">Plus de soutes : <button class="ab-t" data-tech="l-regul">${T['l-regul'].name} ›</button></div></div>`}`);
    else if (id === 'collune') h = modCard(id, `Une <b>campagne</b> sur une recette affine les réglages : le rendement <b>monte avec la durée</b> (jusqu'à ×1,9). Changer de recette repart de zéro.`,
      `<div class="ic-st" data-live="camp"></div><div class="ic-st" data-live="sup:collune"></div>${autoBlock('autorecipe')}`);
    else if (id === 'dyson') h = modCard(id, `Posez chaque sonde arrivée sur la sphère dépliée (le bord gauche touche le droit). <b>+10 % par voisin</b> ; les cases <b class="or">☀</b> rapportent <b>×1,8</b> mais une éruption peut y endommager le panneau (réparation ${REPAIR_METAL} ${ORE.metal.icon}) et la case demande un <b>collecteur</b> ${PIECES.col.icon} de la fonderie.`,
      `<div class="ic-st" data-live="dy"></div><div class="ic-st" data-live="dyh"></div>${autoBlock('autodyson')}${autoBlock('autorepair')}`);
    $('#in-cards').innerHTML = h;
  }
  { const tot = crewTotal(state, hasEffect), el = $('#in-crew'), h = tot && hasEffect('autoaim') + hasEffect('autocoil') + state.crews.length ? `⚇ Équipes d'automatisation <b>${crewFree(state, hasEffect)}</b> libres / ${tot}` : '';
    if (el.innerHTML !== h) el.innerHTML = h; }
  // Valeurs vivantes.
  { const tl = $('#in-cards [data-tool]'); if (tl) toolLive(tl, tl.dataset.tool); }
  const pr0 = partRates(state, hasTech), use = partUse(state);
  const pids = bOpen('vide') ? PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech)) : [];
  const ip = $('#in-parts'), psig = pids.join(',');
  if (ip.dataset.sig !== psig) {
    ip.dataset.sig = psig;
    ip.innerHTML = `<div class="pc am"><canvas class="atom" data-k="ah"></canvas><div><b data-pn="am"></b><span>Antimatière</span></div><em data-pr="am"></em></div>` + (pids.length ? pids.map((k, i) => `<div class="pc" style="--pc:${PARTS[k].c}"><canvas class="atom" data-k="${k}" data-ph="${i}"></canvas><div><b data-pn="${k}"></b><span>${PARTS[k].name} <i>${PARTS[k].icon}</i></span></div><em data-pr="${k}"></em></div>`).join('')
      : '<div class="pc none">Les particules apparaîtront avec l\'extraction du vide.</div>');
  }
  ip.querySelector('[data-pn="am"]').textContent = am(state.am);
  ip.querySelector('[data-pr="am"]').textContent = `+${am(netRate())}/s`;
  for (const k of pids) {
    const net = pr0[k] - use[k];
    ip.querySelector(`[data-pn="${k}"]`).textContent = `${fmt(Math.floor(state.part[k]))} / ${fmt(partCap(state))}`;
    const e = ip.querySelector(`[data-pr="${k}"]`); e.textContent = `${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}/s`; e.classList.toggle('red', net < 0);
  }
  for (const el of $('#in-cards').querySelectorAll('input[type=range]')) {
    if (el === instDrag) continue;
    const v = el.dataset.freq ? state.lfreq : el.dataset.wave ? state.vac.s[+el.dataset.wave] : state.coils[+el.dataset.coil];
    if (Math.abs(+el.value - v) > 0.0005) el.value = v;
  }
  for (const el of $('#in-cards').querySelectorAll('[data-live]')) {
    const [k, v] = el.dataset.live.split(':');
    let html = null;
    if (k === 'head') html = modHead(v);
    else if (k === 'stats') html = modStats(v);
    else if (k === 'log') html = (modLog[v] || []).map((e) => `<div><em>${e.h}</em><b class="${e.c}">${e.t}</b></div>`).join('') || '<div class="none">Rien encore : les événements du module s\'afficheront ici.</div>';
    else if (k === 'lz') html = `Fréquence <b>${(400 + state.lfreq * 600).toFixed(0)} nm</b> · pic à ${(400 + laserPeak(state) * 600).toFixed(0)} nm · rendement <b class="${laserMult(state) < 1 ? 'red' : ''}">${x2(laserMult(state))}</b>`;
    else if (k === 'coil') { const q = coilQ(state, v); el.textContent = `${q < 0.97 ? (state.coils[v] > 0.5 ? 'trop fort · ' : 'trop faible · ') : ''}centrage ${Math.round(q * 100)} %`; el.className = q >= 0.9 ? 'ok' : q < 0.5 ? 'red' : ''; continue; }
    else if (k === 'coils') html = `Confinement <b>${Math.round(coilCenter(state) * 100)} %</b> · rendement des pièges <b class="${coilMult(state) < 1 ? 'red' : ''}">${x2(coilMult(state))}</b>`;
    else if (k === 'acc') html = `Combo <b class="${state.acc.combo ? 'ok' : ''}">×${state.acc.combo}</b> · faisceau ${x2(accW(state) / ACC_W0)} · production <b>${x2(accMult(state))}</b> · record ×${state.acc.best || 0} · ratés ${state.acc.miss} / ${ACC_MISS}`;
    else if (k === 'dy') { const d = state.dyson, dm = d.cells.filter((c) => c === CELL.DMG).length;
      html = `<b class="${d.pend ? 'ok' : ''}">${d.pend}</b> sonde${d.pend > 1 ? 's' : ''} à poser · ${state.owned.dyson} panneaux sur ${NCELL}${dm ? ` · <b class="red">${dm} endommagé${dm > 1 ? 's' : ''}</b>` : ''}<br>Réseau : chaque panneau rend en moyenne <b>${x2(dysonMult(state))}</b> · prochaine éruption dans ${dur(Math.max(0, d.nextFl))} environ`; }
    else if (k === 'dyh') { const i = dyHover, d = state.dyson;
      html = i == null ? 'Survolez une case de la sphère.' : `Case ${Math.floor(i / DW) + 1}·${(i % DW) + 1}${isFlare(d, i) ? ' · <b class="or">éruption</b>' : ''} : ${d.cells[i] === CELL.EMPTY ? `poser ici rapporte <b>${x2(gainAt(d, i))}</b> d'un panneau` : d.cells[i] === CELL.DMG ? `<b class="red">endommagé</b> : cliquez pour réparer (${REPAIR_METAL} métal)` : `panneau en service : ${x2(cellValue(d, i))}`}`; }
    else if (k === 'camp') html = `Campagne « ${recipeOf(state, 'collune').name} » depuis <b>${dur(state.camp || 0)}</b> · rendement ${x2(campMult(state))}`
      + (beltOpen() || state.ore.rare > 0 ? `<br>Cible exotique (terres rares) : ${state.oreOn && state.oreOn.rare ? '<b class="ok">×1,5 active</b>' : '<b class="red">plus de terres rares</b>'}` : '');
    else if (k === 'sup') { const r = recipeOf(state, v); html = r.part ? `Approvisionnement en ${PARTS[r.part].name.toLowerCase()} : <b class="${state.supply[v] < 0.99 ? 'red' : ''}">${Math.round(state.supply[v] * 100)} %</b> · rendement ${x2(1 + (r.x - 1) * state.supply[v])}` : `Rendement ${x2(r.x)}`; }
    else if (k === 'pp') { if (!(PARTS[v].tech && !hasTech(PARTS[v].tech))) html = `${fmt(pr0[v])}/s produits`; }
    if (html != null && el.innerHTML !== html) el.innerHTML = html;
  }
}
// Quelles automatisations appartiennent à quel module (pour l'icône ⚙ de l'onglet).
const MOD_AUTO = { catapulte: ['autocat'], laser: ['autoaim'], magneto: ['autocoil'], accel: ['autosync', 'autorecipe'], vide: ['autofocus'], collune: ['autorecipe'], dyson: ['autodyson', 'autorepair'] };
// Chiffres en direct de l'en-tête d'un module.
function modProd(id) { let p = (prodEach(id) || 0) * (state.owned[id] || 0); for (const P of PLANETS) { const c = `${P.id}-${id}`; if (B[c]) p += (prodEach(c) || 0) * (state.owned[c] || 0); } return p; }
function modHead(id) {
  const b = B[id], p = modProd(id), n = nAll(state, id);
  if (b.res === 'rp') return `<span><b>${pr(p)}</b>/s</span><span>par laboratoire <b>${pr(n ? p / n : 0)}</b>/s</span><span>recherche en cours <b>${state.res ? `${Math.floor(researchProgress() * 100)} %` : '—'}</b></span>`;
  const tot = Math.max(1e-9, rateBase());
  return `<span><b>${am(p)}</b>/s</span><span>par unité <b>${am(n ? p / n : 0)}</b>/s</span><span>part de la production <b>${(p / tot * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</b></span><span>réglage <b>${x2(sysMult(state, id) * (id === 'dyson' ? dysonMult(state) : 1))}</b></span>`;
}
// Barre du haut, à gauche : chaque particule apparaît en petit quand elle est débloquée.
function renderTopParts() {
  const box = $('#toppart');
  const pr0 = partRates(state, hasTech), use = partUse(state);
  const ids = PART_IDS.filter((k) => (!PARTS[k].tech || hasTech(PARTS[k].tech)) && (pr0[k] > 0 || state.part[k] > 0));
  const oids = ORE_IDS.filter((k) => beltOpen() || state.ore[k] >= 1);
  const sig = ids.join(',') + '|' + oids.join(',');
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.innerHTML = ids.map((k, i) => `<button class="tp" data-page="inst" style="--pc:${PARTS[k].c}" title="${PARTS[k].name}"><canvas class="atom" data-k="${k}" data-ph="${i}"></canvas><div><b data-tp="${k}"></b><s class="tpg"><s data-tg="${k}"></s></s><em data-tr="${k}"></em></div></button>`).join('')
      ;
    $('#topore').innerHTML = oids.map((k) => `<div class="to" style="--pc:${ORE[k].c}" title="${ORE[k].name} : ${ORE[k].use}"><i>${ORE[k].icon}</i><b data-to="${k}"></b><em data-tor="${k}"></em></div>`).join('');
    $('#topore').hidden = !oids.length;
  }
  const on = state.oreOn || {};
  for (const k of oids) {
    $(`#topore [data-to="${k}"]`).textContent = fmt(Math.floor(state.ore[k]));
    const e = $(`#topore [data-tor="${k}"]`);
    e.textContent = on[k] ? `−${String(+(k === 'rare' ? RARE_USE : ICE_USE * state.colonies.length).toFixed(3)).replace('.', ',')}/s` : ORE[k].name.toLowerCase();
  }
  for (const k of ids) {
    const net = pr0[k] - use[k], el = box.querySelector(`[data-tp="${k}"]`);
    const cap = partCap(state);
    el.textContent = fmt(Math.floor(state.part[k]));
    el.classList.toggle('red', net < 0 && state.part[k] < Math.max(1, use[k]) * 30);
    box.querySelector(`[data-tg="${k}"]`).style.width = `${Math.min(100, state.part[k] / cap * 100).toFixed(1)}%`;
    el.closest('.tp').title = `${PARTS[k].name} : ${fmt(Math.floor(state.part[k]))} sur ${fmt(cap)} (capacité des réservoirs)`;
    el.closest('.tp').classList.toggle('full', state.part[k] >= cap - 0.5);
    const r = box.querySelector(`[data-tr="${k}"]`);
    const full = state.part[k] >= partCap(state) - 0.5 && net >= 0;
    r.textContent = full ? 'plein' : `${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}/s`; r.classList.toggle('red', net < 0 || full);
  }
}
function onInstClick(e) {
  const g = (sel) => e.target.closest(sel);
  let b;
  if ((b = g('[data-itab]'))) instTab = b.dataset.itab;
  else if ((b = g('[data-pin]'))) { togglePin(b.dataset.pin); Sfx.tick(); if (state.pins.includes(b.dataset.pin)) { openPage(null); } else renderInst(); return; }
  else if ((b = g('[data-rec]'))) { const [id, r] = b.dataset.rec.split(':'); state.recipe[id] = r; }
  else if ((b = g('[data-focus]'))) state.vfocus = b.dataset.focus;
  else if ((b = g('[data-ccalc]'))) { if (!trajOrbit(state.traj.rp, state.traj.om, moonAng(state))) { toast('Trajectoire impossible : rapprochez la poignée de la planète.', 2, 'error'); return; } if (trajCompute(state, hasEffect('catfast'))) Sfx.tick(); }

  else if ((b = g('[data-crew]'))) { const [k, d] = b.dataset.crew.split(':'); if (!setCrew(state, k, +d)) return; }
  else if ((b = g('[data-cargo]'))) { const [k, d] = b.dataset.cargo.split(':'); if (!setCargo(state, k, +d, catSlots(state, hasEffect))) return; }
  else if ((b = g('[data-page]'))) { openPage(b.dataset.page); return; }
  else if ((b = g('[data-tech]'))) { openPage('tree'); pickTech = b.dataset.tech; cardSig = ''; treeSig = ''; focusTech(pickTech); refresh(true); return; }
  else return;
  Sfx.tick(); invalidate(); instSig = ''; save(); renderInst();
}

// ---------- Page Système : une fiche par monde, la carte, et l'exploration ----------
let sysSig = '', sysSel = 'planet', sysHits = [];
const SYS_WORLDS = () => ['planet', 'moon', ...PLANETS.map((p) => p.id)];
const worldName = (w) => (w === 'planet' ? 'Berceau' : w === 'moon' ? 'Lune' : PL[w].name);
const sysOpen = () => state.phase >= 1 || yardOpen();
function renderSys() {
  $('#sys-btn').hidden = !sysOpen();
  if ($('#syst').hidden) return;
  const pend = Object.keys(state.survey);
  const sig = JSON.stringify([sysSel, state.explored, pend, state.colonies, state.worlds, state.yard.lv, state.yard.flights.map((f) => f.to), state.techs.length,
    state.crews, sysSel in state.survey ? state.survey[sysSel].cells.map((c) => (c.open ? 1 : 0)).join('') + state.survey[sysSel].scans : '']);
  if (sig !== sysSig) {
    sysSig = sig;
    $('#sy-tabs').innerHTML = SYS_WORLDS().map((w) => {
      const p = PL[w], c = p ? (state.explored.includes(w) ? PTYPES[p.type].color : '#6d7695') : w === 'planet' ? '#6fe8ff' : '#cfd6e6';
      return `<button class="${sysSel === w ? 'on' : ''}" data-sw="${w}"><i style="color:${c}">●</i>${worldName(w)}${state.survey[w] ? ' <em class="sy-pend">à explorer</em>' : ''}</button>`;
    }).join('');
    $('#sy-left').innerHTML = state.survey[sysSel] ? surveyHtml(sysSel) : '<canvas id="sy-map"></canvas><div class="sy-legend">Cliquez un monde pour sa fiche · les sondes en vol sont en pointillés · cercle vert : colonie</div>';
    $('#sy-card').innerHTML = worldCard(sysSel);
  }
  for (const el of $('#sy-card').querySelectorAll('[data-live]')) {
    const [k, v] = el.dataset.live.split(':');
    if (k === 'wr') el.textContent = `${am(v === 'planet' ? homeRate() : planetRate(v))}/s`;
    else if (k === 'fl') { const f = state.yard.flights.find((x) => x.to === v); el.textContent = f ? `arrivée dans ${dur(f.left)}` : ''; }
  }
}
function surveyHtml(pid) {
  const sv = state.survey[pid], p = PL[pid];
  const cells = sv.cells.map((c, i) => {
    if (!c.open) return `<button class="sv-c" data-sv="${i}"></button>`;
    if (c.t === 'd') return `<div class="sv-c op dep v${c.v}"><b>◆</b><em>${c.v}</em></div>`;
    if (c.t === 's') return `<div class="sv-c op site"><b>✦</b></div>`;
    if (c.t === 'h') return `<div class="sv-c op haz"><b>⚠</b></div>`;
    const n = around(sv, i), h = hazAround(sv, i);
    return `<div class="sv-c op e">${n ? `<b class="n${Math.min(6, n)}">${n}</b>` : ''}${h ? `<i>${'<s class="sv-dot"></s>'.repeat(h)}</i>` : ''}</div>`;
  }).join('');
  return `<div class="sv">
    <div class="sv-h"><b>Exploration de ${p.name}</b><span>Balayages restants <em>${sv.scans}</em> · valeur trouvée <em>${sv.found}</em>${sv.hits ? ` · dangers touchés <em class="red">${sv.hits}</em>` : ''}</span></div>
    <div class="sv-g" style="grid-template-columns:repeat(${GW},1fr)">${cells}</div>
    <div class="sv-l"><span><b class="n2">3</b> valeur des gisements voisins</span><span><i><s class="sv-dot"></s></i> danger voisin (−${HAZ_COST} balayages si on en touche un)</span><span><b class="g">◆</b> gisement</span><span><b class="s">✦</b> site remarquable</span>
      <button class="yb" data-svend="${pid}">Terminer${sv.scans ? ` (${sv.scans} balayages perdus)` : ''}</button></div></div>`;
}
function worldCard(w) {
  if (w === 'planet' || w === 'moon') {
    const bs = BUILDINGS.filter((b) => b.loc === w && state.owned[b.id] > 0);
    return `<div class="wc"><div class="wc-h"><b>${worldName(w)}</b><span>${w === 'planet' ? 'Monde d\'origine · 1 UA' : 'Satellite de Berceau'}</span></div>
      ${w === 'planet' ? `<div class="wc-k">Production</div><div class="wc-big" data-live="wr:planet"></div>` : ''}
      <div class="wc-k">Installations</div><div class="wc-bs">${bs.map((b) => `<span style="--c:${b.color}"><i>${b.icon}</i>${b.name} <em>${state.owned[b.id]}</em></span>`).join('') || '<em>aucune</em>'}</div>
      ${w === 'planet' && yardOpen() ? `<div class="wc-k">Chantier stellaire</div><div>Niveau ${yardLv('planet')} / ${YARD_MAX}</div>` : ''}
      <div class="wc-a"><button class="yb" data-page="inst">Modules</button>${yardOpen() ? '<button class="yb" data-page="yard">Chantier</button>' : ''}<button class="yb go" data-go3d="${w}">Voir en 3D</button></div></div>`;
  }
  const p = PL[w], ex = state.explored.includes(w), T0 = PTYPES[p.type], wd = state.worlds[w];
  const head = `<div class="wc-h"><b>${p.name}</b><span>${ex ? T0.name : 'Monde inexploré'} · ${String(p.au).replace('.', ',')} UA · ${p.temp > 0 ? '+' : ''}${p.temp} °C · ${String(p.g).replace('.', ',')} g</span></div>`;
  if (!ex) {
    const fl = state.yard.flights.find((f) => f.to === w);
    if (state.survey[w]) return `<div class="wc">${head}<p>Une sonde est en orbite : <b>explorez ce monde</b> sur la grille à gauche.</p>
      <div class="wc-k">Comment jouer</div>
      <p>• Chaque clic sur une case coûte <b>un balayage</b>.<br>• Une case vide montre la <b>valeur des gisements</b> qui la touchent (cases voisines, diagonales comprises) et ses <b class="red">dangers voisins</b> en points rouges.<br>• Un gisement ◆ vaut 1 à 3 ; le <b>site remarquable</b> ✦ vaut 4 et donne une propriété unique au monde.<br>• Toucher un danger ⚠ coûte ${HAZ_COST} balayages de plus.</p>
      <div class="wc-k">Ce que ça décide</div>
      <p>La <b>richesse</b> du monde va de ×0,6 à ×1,5 : elle multiplie toute la production de la future colonie. Trouver environ 60 % de la valeur cachée donne la note maximale.</p>${autoBlock('autosurvey')}</div>`;
    return `<div class="wc">${head}<p>On ne sait presque rien de ce monde. ${fl ? 'Une sonde est en route.' : 'Envoyez une sonde d\'exploration depuis le chantier stellaire.'}</p>
      ${fl ? `<div class="wc-k">Sonde</div><div data-live="fl:${w}"></div>` : ''}${!state.survey[w] && !fl ? '<div class="wc-a"><button class="yb go" data-page="yard">Chantier stellaire</button></div>' : ''}</div>`;
  }
  const tr = wd && wd.trait && traitOf(p.type, wd.trait), col = colonized(w);
  const bs = BUILDINGS.filter((b) => b.planet === w);
  return `<div class="wc">${head}<p>${T0.desc}</p>
    <div class="wc-k">Propriétés</div>
    <div class="wc-prop"><span>Richesse <b class="${wd && wd.rich < 1 ? 'red' : 'ok'}">×${String(wd ? wd.rich : 1).replace('.', ',')}</b></span>${wd && !wd.auto ? `<span>Exploration ${Math.round((wd.q || 0) * 100)} %</span>` : wd && wd.auto ? '<span>Exploration automatique</span>' : ''}</div>
    ${tr ? `<div class="wc-trait"><b>✦ ${tr.name}</b><span>${tr.desc}</span></div>` : '<div class="wc-none">Aucun site remarquable trouvé.</div>'}
    <div class="wc-k">Ce monde favorise</div><div class="wc-bs">${Object.entries(T0.mods).sort((a, c) => c[1] - a[1]).map(([k, x]) => `<span class="${x >= 1 ? 'ok' : 'red'}"><i>${B[k].icon}</i>${B[k].name} ×${String(x).replace('.', ',')}</span>`).join('')}</div>
    <div class="wc-k">Lunes</div><div>${p.moons.length ? p.moons.map((m) => m.name).join(', ') : 'Aucune : pas de méthode lunaire ici.'}</div>
    <div class="wc-k">Contraintes</div><div class="wc-no">✗ ${p.no}</div>
    ${col ? `<div class="wc-k">Colonie</div><div class="wc-big" data-live="wr:${w}"></div><div class="wc-bs">${bs.filter((b) => state.owned[b.id] > 0).map((b) => `<span><i>${b.icon}</i>${b.name} <em>${state.owned[b.id]}</em></span>`).join('') || '<em>aucune installation</em>'}</div>`
      : '<div class="wc-k">Colonie</div><div class="wc-none">Rien de bâti : choisissez ce système dans la fenêtre Production.</div>'}
    <div class="wc-a"><button class="yb go" data-psel="${w}">Bâtir ici</button><button class="yb" data-go3d="${w}">Voir en 3D</button></div></div>`;
}
function onSysClick(e) {
  const g = (sel) => e.target.closest(sel);
  let b;
  if ((b = g('[data-psel]'))) { openPage(null); selectSystem(b.dataset.psel); return; }
  if ((b = g('[data-sw]'))) { sysSel = b.dataset.sw; Sfx.tick(); }
  else if ((b = g('[data-sv]'))) {
    const r0 = surveyClick(sysSel, +b.dataset.sv);
    if (r0 === 'h') Sfx.tick(); else if (r0 === 'd' || r0 === 's') Sfx.capture(); else if (r0) Sfx.tick();
    save();
  }
  else if ((b = g('[data-svend]'))) { const sv = state.survey[b.dataset.svend]; if (sv && sv.scans && !confirm(`Terminer l'exploration ? Les ${sv.scans} balayages restants seront perdus.`)) return; endSurvey(b.dataset.svend); save(); }
  else if ((b = g('[data-go3d]'))) { openPage(null); cb.onView(b.dataset.go3d); return; }
  else if ((b = g('[data-col]'))) { if (colonize(b.dataset.col)) { Sfx.unlock(true); banner(PL[b.dataset.col].name, 'Colonie fondée'); save(); } }
  else if ((b = g('[data-page]'))) { openPage(b.dataset.page); return; }
  else return;
  sysSig = ''; renderSys();
}
// La carte : les orbites vues de dessus, les mondes, les sondes en vol.
function drawSys() {
  const cv = $('#sy-map');
  if (!cv || $('#syst').hidden || !cv.clientWidth) return;
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
  const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, K = Math.min(W, H) * 0.46 / Math.sqrt(4.3), t = (state.playTime || 0);
  const R = (au) => Math.sqrt(au) * K;
  const pos = (au, i, id) => { const v = worldXY(id, t); return [cx + v[0] * K, cy + v[1] * K]; };
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, 34); g.addColorStop(0, '#fff6d8'); g.addColorStop(0.35, '#ffd27a'); g.addColorStop(1, 'rgba(255,156,58,0)');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 34, 0, Math.PI * 2); x.fill();
  const worlds = [{ id: 'planet', au: 1, i: 2.2, c: '#6fe8ff', n: 'Berceau' }, ...PLANETS.map((p, i) => ({ id: p.id, au: p.au, i, c: state.explored.includes(p.id) ? PTYPES[p.type].color : '#6d7695', n: p.name, p }))];
  sysHits = [];
  x.lineWidth = 1;
  for (const w of worlds) { x.strokeStyle = sysSel === w.id ? 'rgba(111,232,255,.45)' : 'rgba(140,190,255,.12)'; x.beginPath(); x.ellipse(cx, cy, R(w.au), R(w.au) * 0.92, 0, 0, Math.PI * 2); x.stroke(); }
  const P0 = {};
  for (const w of worlds) {
    const [px, py] = pos(w.au, w.i, w.id); P0[w.id] = [px, py];
    const r = w.id === 'colosse' ? 9 : w.id === 'glacis' ? 7 : 5;
    x.fillStyle = w.c; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    if (sysSel === w.id) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(px, py, r + 5, 0, Math.PI * 2); x.stroke(); x.lineWidth = 1; }
    if (colonized(w.id) || w.id === 'planet') { x.strokeStyle = '#7fffd4'; x.beginPath(); x.arc(px, py, r + 2.5, 0, Math.PI * 2); x.stroke(); }
    x.fillStyle = '#cfd6ea'; x.font = '700 12px Rajdhani'; x.fillText(w.n, px + r + 7, py + 4);
    if (w.p) {
      const ic = [w.p.temp > 300 ? 'brûlant' : w.p.temp < -120 ? 'glacé' : '', w.p.g > 2 ? 'lourd' : '', w.p.type === 'gazeuse' ? 'sans sol' : ''].filter(Boolean).join(' · ');
      x.fillStyle = '#8f9abb'; x.font = '600 11px Rajdhani'; x.fillText(ic + (state.survey[w.id] ? ' à explorer' : !state.explored.includes(w.id) ? ' ?' : ''), px + r + 7, py + 17);
    }
    sysHits.push([px, py, w.id]);
  }
  // Sondes en vol : de Berceau vers leur cible.
  for (const f of state.yard.flights) {
    const a = P0.planet, b = f.k === 'dyson' ? [cx, cy] : P0[f.to]; if (!a || !b) continue;
    const p = 1 - f.left / f.dur, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - 30;
    x.strokeStyle = 'rgba(143,216,232,.3)'; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(mx, my, b[0], b[1]); x.stroke(); x.setLineDash([]);
    const q = 1 - p, px = q * q * a[0] + 2 * q * p * mx + p * p * b[0], py = q * q * a[1] + 2 * q * p * my + p * p * b[1];
    x.fillStyle = f.k === 'dyson' ? '#ffe08c' : '#8fd8e8'; x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fill();
  }
}
function sysMapClick(e) {
  const cv = e.target.closest('#sy-map'); if (!cv) return;
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  let best = null, bd = 26;
  for (const [px, py, id] of sysHits) { const dd = Math.hypot(px - mx, py - my); if (dd < bd) { bd = dd; best = id; } }
  if (best) { sysSel = best; sysSig = ''; Sfx.tick(); renderSys(); }
}

// ---------- Chantier stellaire ----------
let yardSig = '', exploPick = null, shotA = 0.5, shotP = 0.4, shotC = 0;
// Calcul de tir courant (vers la cible choisie), et dessin animé de la chaîne et de la carte de tir.
const curShot = () => shot(state.playTime || 0, exploPick, shotA, shotP, shotC);
function drawYard() {
  if ($('#yard').hidden) return;
  const y = state.yard;
  for (let i = 0; i < 4; i++) {
    const it = y.line[i], c = $(`[data-lnc="${i}"]`); if (!c) return;
    c.style.left = `${(stageCursor(state, i) * 100).toFixed(1)}%`;
    const pe = $(`[data-lnp="${i}"]`), be = $(`[data-lnb="${i}"]`), bt = $(`[data-place="${i}"]`);
    const txt = it ? `${PROBES[it.k].icon} ${PROBES[it.k].name}${it.left <= 0 ? ' · prête, attend le poste suivant' : ''}` : 'libre';
    if (pe.textContent !== txt) pe.textContent = txt;
    be.style.width = it ? `${((1 - it.left / it.dur) * 100).toFixed(1)}%` : '0';
    bt.disabled = !it || it.left <= 0;
    c.parentElement.classList.toggle('on', !!it && it.left > 0);
  }
  const cv = $('#shot-cv');
  if (cv && cv.clientWidth && exploPick) {
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
    const S0 = curShot(), K = Math.min(W, H) * 0.47 / Math.sqrt(4.3), cx = W / 2, cy = H / 2, P = (v) => [cx + v[0] * K, cy + v[1] * K], t = state.playTime || 0;
    x.fillStyle = '#ffd27a'; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI * 2); x.fill();
    for (const id of ['planet', ...PLANETS.map((p) => p.id)]) {
      const r = Math.sqrt(id === 'planet' ? 1 : PL[id].au) * K;
      x.strokeStyle = 'rgba(140,190,255,.1)'; x.beginPath(); x.ellipse(cx, cy, r, r * 0.92, 0, 0, Math.PI * 2); x.stroke();
      const [px, py] = P(worldXY(id, t)), tg = id === exploPick, as = id === S0.assist;
      x.fillStyle = id === 'planet' ? '#6fe8ff' : tg ? '#ff9c7a' : as ? '#ffe08c' : '#6d7695'; x.beginPath(); x.arc(px, py, tg || id === 'planet' ? 5 : 3.5, 0, Math.PI * 2); x.fill();
      if (tg) { x.strokeStyle = '#ff9c7a'; x.beginPath(); x.arc(px, py, 0.55 * K * 0.5 + 6, 0, Math.PI * 2); x.stroke(); }
      if (as) { x.strokeStyle = '#ffe08c'; x.beginPath(); x.arc(px, py, 0.2 * K + 2, 0, Math.PI * 2); x.stroke(); }
    }
    x.strokeStyle = S0.score > 0.7 ? '#7fffd4' : S0.score > 0.2 ? '#ffe08c' : '#ff7a7a'; x.lineWidth = 1.6; x.setLineDash([5, 4]); x.beginPath();
    S0.pts.forEach((pt, i) => { const [px, py] = P(pt); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.setLineDash([]); x.lineWidth = 1;
    const [ex, ey] = P(S0.E); x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(ex - 4, ey - 4); x.lineTo(ex + 4, ey + 4); x.moveTo(ex + 4, ey - 4); x.lineTo(ex - 4, ey + 4); x.stroke();
    const st = $('#shot-st'), f = shotFactor(S0.score, S0.assist), T0 = Math.round(flightTime(PL[exploPick].au) * f);
    const html = `Précision <b class="${S0.score > 0.7 ? 'ok' : S0.score > 0.2 ? '' : 'red'}">${Math.round(S0.score * 100)} %</b>${S0.assist ? ` · <b style="color:#ffe08c">assistance de ${PL[S0.assist].name}</b>` : ''} · vol <b>${dur(T0)}</b>`;
    if (st.innerHTML !== html) st.innerHTML = html;
  }
}
const siteName = (loc) => (loc === 'planet' ? 'Berceau' : PL[loc].name);
function renderYard() {
  $('#yard-btn').hidden = !yardOpen();
  const w = $('#yard');
  if (w.hidden) return;
  const y = state.yard, built = Object.values(y.lv).some((v) => v > 0);
  const sig = JSON.stringify([yardSites(), y.lv, y.hangar, y.queue.length, y.flights.length, exploPick, minesOwned(state), state.crews, y.autoBuild, state.techs.length, exploreTargets().map((p) => p.id), state.explored]);
  if (sig !== yardSig) {
    yardSig = sig;
    const sites = yardSites().map((loc) => {
      const lv = yardLv(loc);
      return `<div class="ys"><div><b>${siteName(loc)}</b><span class="pips">${Array.from({ length: YARD_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span></div>
        ${lv >= YARD_MAX ? '<em>niveau maximal</em>' : `<button class="yb" data-yup="${loc}"><span>${lv ? `Agrandir au niveau ${lv + 1}` : 'Bâtir le chantier'}</span><b data-live="yc:${loc}"></b></button>`}</div>`;
      /* le métal est affiché dans la valeur vivante yc */
    }).join('');
    const plans = Object.entries(PROBES).map(([k, P]) => {
      if (!probeOpen(k)) return `<div class="yp lock"><div class="yp-h"><i>${P.icon}</i><b>${P.name}</b></div><p>À débloquer : recherche « ${T[P.tech].name} ».</p></div>`;
      const autoB = autoOn('autobuild') ? `<label class="yauto"><input type="radio" name="yauto" data-autob="${k}" ${y.autoBuild === k ? 'checked' : ''}><span></span>Fabriquer en continu</label>` : '';
      return `<div class="yp" style="--c:${P.c}"><div class="yp-h"><i>${P.icon}</i><b>${P.name}</b><em>${k === 'mine' ? `flotte ${minesOwned(state)}/${mineFleet(state, hasEffect)}` : `${y.hangar[k] || 0} au hangar`}</em></div><p>${P.desc}</p>
        <div class="yp-c" data-live="pc:${k}"></div><div class="yp-a"><button class="yb go" data-build="${k}">Fabriquer</button>${autoB}</div></div>`;
    }).join('');
    const q = y.queue.length ? `<div class="yw">${y.queue.map((it) => `<span title="${PROBES[it.k].name}">${PROBES[it.k].icon}</span>`).join('')}</div>` : '<div class="yq none">Aucune commande en attente.</div>';
    const line = STAGES.map((st, i) => `<div class="ln" data-ln="${i}"><div class="ln-h"><b>${i + 1}. ${st.name}</b><span>${st.what}</span></div>
      <div class="ln-p" data-lnp="${i}"></div><div class="ic-bar"><s data-lnb="${i}"></s></div>
      <div class="ln-g"><i></i><s data-lnc="${i}"></s></div><button class="yb" data-place="${i}">Poser</button></div>`).join('');
    const tg = exploreTargets();
    if (!tg.some((p) => p.id === exploPick)) exploPick = tg.length ? tg[0].id : null;
    const launchE = (y.hangar.explo || 0) > 0 ? (tg.length ? `<div class="yl"><span>Calcul de tir · sonde d'exploration</span><div class="yl-t">${tg.map((p) => `<button class="${exploPick === p.id ? 'on' : ''}" data-tgt="${p.id}"><b>${p.name}</b><em>${String(p.au).replace('.', ',')} UA</em></button>`).join('')}</div>
      <canvas id="shot-cv"></canvas>
      <div class="sh-s"><label>Angle<input type="range" class="ic-rg" data-shot="a" min="0" max="1" step="0.001" value="${shotA}"></label><label>Poussée<input type="range" class="ic-rg" data-shot="p" min="0" max="1" step="0.001" value="${shotP}"></label><label>Courbure<input type="range" class="ic-rg" data-shot="c" min="-1" max="1" step="0.01" value="${shotC}"></label></div>
      <div class="ic-st" id="shot-st"></div><button class="yb go" data-launch="explo">Lancer vers ${PL[exploPick].name}</button></div>` : '<div class="yl"><span>Tous les mondes sont explorés ou visés.</span></div>') : '';
    const launchD = (y.hangar.dyson || 0) > 0 ? `<div class="yl"><span>${y.hangar.dyson} sonde${y.hangar.dyson > 1 ? 's' : ''} de l'essaim prête${y.hangar.dyson > 1 ? 's' : ''}</span><button class="yb go" data-launch="dyson">Lancer vers l'étoile</button>${y.hangar.dyson > 1 ? '<button class="yb" data-launch="dyson-all">Tout lancer</button>' : ''}</div>` : '';
    const launchM = (y.hangar.mine || 0) > 0 ? `<div class="yl"><span>${y.hangar.mine} sonde${y.hangar.mine > 1 ? 's' : ''} de minage prête${y.hangar.mine > 1 ? 's' : ''}</span><button class="yb go" data-page="belt">Choisir un gisement (page Ceinture)</button></div>` : '';
    $('#yd-body').innerHTML = !yardOpen() ? '<div class="yd-lock">Recherchez « Navigation interplanétaire » pour ouvrir le chantier stellaire.</div>' : `
      <div class="yc"><div class="yk">Chantiers <em data-live="speed"></em></div>${autoBlock('autobuild')}<p class="yd-p">Un chantier par monde ; leurs niveaux s'additionnent pour la vitesse de la chaîne.</p>${sites}
        <div class="yk">Commandes <em>${y.queue.length}/${YARD_QMAX}</em></div>${built ? '' : '<p class="yd-p red">Bâtissez d\'abord un chantier.</p>'}${plans}</div>
      <div class="yc"><div class="yk">Chaîne d'assemblage</div><p class="yd-p">Quatre postes travaillent en même temps. Cliquez <b>Poser</b> quand le curseur est dans la <b>zone verte</b> : l'étape se termine d'un coup. À côté, le poste perd ${STAGE_MISS} s.</p>
        <div class="lns">${line}</div><div class="yk">En attente</div>${q}</div>
      <div class="yc"><div class="yk">Hangar et lancements</div>${launchE}${launchD}${launchM}${!launchE && !launchD && !launchM ? '<p class="yd-p">Les sondes fabriquées attendent ici qu\'on les lance.</p>' : ''}
        ${autoBlock('autolaunch')}
        <div class="yk">En vol</div><div id="yd-fl"></div></div>`;
  }
  // Valeurs vivantes.
  for (const el of $('#yd-body').querySelectorAll('[data-live]')) {
    const [k, v] = el.dataset.live.split(':');
    if (k === 'yc') { const c = yardUpCost(v), m = yardMetal(yardLv(v)); el.innerHTML = am(c) + (m ? ` + <span class="${state.ore.metal < m ? 'red' : ''}">${m} ${ORE.metal.icon}</span>` : ''); el.parentElement.classList.toggle('no', state.am < c || state.ore.metal < m); }
    else if (k === 'speed') el.textContent = `vitesse ×${yardSpeed(state)}`;
    else if (k === 'pc') { const c = probeCostOf(v); const ok = state.am >= c.am && Object.entries(c.parts).every(([p, n]) => state.part[p] >= n) && Object.entries(c.pieces || {}).every(([p, n]) => state.fond.parts[p] >= n);
      el.innerHTML = `${am(c.am)} ${Object.entries(c.parts).map(([p, n]) => `+ <span class="${state.part[p] < n ? 'red' : ''}">${n} ${PARTS[p].icon}</span>`).join(' ')}${Object.entries(c.pieces || {}).map(([p, n]) => ` + <span class="${state.fond.parts[p] < n ? 'red' : ''}">${n} ${PIECES[p].icon}</span>`).join('')} · ${dur(PROBES[v].build / Math.max(1, yardSpeed(state)))}`;
      const bt = el.parentElement.querySelector('[data-build]'); if (bt) bt.classList.toggle('no', !ok || !built || y.queue.length >= YARD_QMAX); }

  }
  const fl = $('#yd-fl');
  if (fl) fl.innerHTML = y.flights.length ? y.flights.map((f) => `<div class="yq"><i>${PROBES[f.k].icon}</i><b>${f.k === 'dyson' ? 'Vers l\'étoile' : `Vers ${PL[f.to].name}`}</b><div class="ic-bar"><s style="width:${((1 - f.left / f.dur) * 100).toFixed(1)}%"></s></div><em>${dur(f.left)}</em></div>`).join('') : '<div class="yq none">Aucune sonde en vol.</div>';
}
function onYardClick(e) {
  const g = (sel) => e.target.closest(sel);
  let b;
  if ((b = g('[data-yup]'))) { if (!upgradeYard(b.dataset.yup)) return; Sfx.upgrade(); }
  else if ((b = g('[data-build]'))) { if (!buildProbe(b.dataset.build)) { toast('Il manque de l\'antimatière, des particules, un chantier, ou la file est pleine.', 3, 'error'); return; } Sfx.buy(2); }
  else if ((b = g('[data-tgt]'))) { exploPick = b.dataset.tgt; Sfx.tick(); }
  else if ((b = g('[data-place]'))) { const r0 = placeStage(state, +b.dataset.place); if (r0 === 'hit') Sfx.capture(); else if (r0 === 'miss') Sfx.tick(); else return; drawYard(); save(); return; }
  else if ((b = g('[data-launch]'))) {
    const k = b.dataset.launch;
    if (k === 'dyson-all') { while (state.yard.hangar.dyson > 0) launchProbe('dyson', 'sun'); }
    else if (k === 'explo') { const S0 = curShot(); if (!launchProbe(k, exploPick, { score: S0.score, assist: S0.assist })) return; }
    else if (!launchProbe(k, exploPick)) return;
    Sfx.capture();
  }
  else if ((b = g('[data-autob]'))) { state.yard.autoBuild = state.yard.autoBuild === b.dataset.autob ? null : b.dataset.autob; if (!state.yard.autoBuild) b.checked = false; Sfx.tick(); }
  else if ((b = g('[data-tech]'))) { openPage('tree'); pickTech = b.dataset.tech; cardSig = ''; treeSig = ''; focusTech(pickTech); refresh(true); return; }
  else return;
  yardSig = ''; save(); renderYard();
}
// Messages de la partie : sondes prêtes, arrivées.
function drainGameEvents() {
  while (gameEvents.length) {
    const ev = gameEvents.shift();
    if (ev.type === 'dysonwait' && !autoOn('autodyson')) toast(`<b>Une sonde de l'essaim est arrivée</b><br>Posez-la sur la sphère : Modules › Dyson.`, 4, 'system');
    if (ev.type === 'flare' && !autoOn('autorepair')) toast(`<b>Éruption solaire</b><br>Un panneau de l'essaim est endommagé${autoOn('autorepair') ? ' : les drones le réparent.' : ` : réparez-le (Modules › Dyson, ${REPAIR_METAL} métal).`}`, 5, 'warn');
    if (ev.type === 'built' && !autoOn('autolaunch')) toast(`<b>${PROBES[ev.k].name} prête</b><br>Elle attend au hangar du chantier stellaire.`, 4, 'system');
    if (ev.type === 'arrived' && ev.k === 'explo' && state.survey[ev.to]) {
      toast(`<b>Sonde en orbite de ${PL[ev.to].name}</b><br>Explorez ce monde depuis la page Système : vos balayages décident de ses propriétés.`, 9, 'system');
      sysSel = ev.to; sysSig = ''; listSig = '';
    }
    if (ev.type === 'surveyed') {
      const p = PL[ev.to], w = state.worlds[ev.to], tr = w.trait && traitOf(p.type, w.trait);
      Sfx.unlock(true); banner(p.name, 'Monde exploré');
      toast(`<b>${p.name} : ${PTYPES[p.type].name.toLowerCase()}</b><br>Richesse ×${String(w.rich).replace('.', ',')}${tr ? ` · site remarquable : ${tr.name}` : ''}`, 9, 'system');
      sysSig = ''; listSig = '';
    }
  }
}

// ---------- Objectifs ----------
let objSig = '', objDone = null;
function renderObjectives() {
  const { left, done, total } = currentObjectives();
  const P = PHASES[Math.min(state.phase, PHASES.length - 1)];
  $('#ob-t').textContent = state.wormOpen ? 'Fin de l\'alpha' : `Objectifs · Phase ${P.num}`;
  $('#ob-n').textContent = `${done}/${total}`;
  // Annonce d'un objectif atteint (pas au chargement).
  if (objDone !== null && done > objDone && done <= total) { toast(`<b>Objectif atteint</b><br>${left.length ? `Suivant : ${left[0].t}.` : 'Tous les objectifs de la phase sont faits.'}`, 5, 'ok'); }
  objDone = done;
  const show = left.slice(0, 3);
  const sig = `${state.phase}|${show.map((o) => o.t).join('|')}`;
  if (sig !== objSig) {
    objSig = sig;
    $('#ob-list').innerHTML = show.map((o, i) => `<button class="ob${i ? ' next' : ' cur'}" data-ob="${i}"${o.go ? '' : ' disabled'}>
      <i>${i ? '' : '▸'}</i><div><b>${o.t}</b>${i === 0 && o.h ? `<span>${o.h}</span>` : ''}${i === 0 && o.prog ? '<div class="ob-bar"><s></s></div>' : ''}</div></button>`).join('')
      || (state.wormOpen ? '' : '<div class="ob-all">Tous les objectifs de la phase sont faits.</div>');
    $('#ob-list').dataset.n = show.length;
    objShown = show;
  }
  const cur = objShown[0];
  if (cur && cur.prog) {
    const [a, b] = cur.prog();
    const bar = $('#ob-list .ob-bar s');
    if (bar) bar.style.width = `${Math.min(100, (a / b) * 100).toFixed(1)}%`;
  }
}
let objShown = [];
function goObjective(o) {
  if (!o || !o.go) return;
  Sfx.tick();
  if (typeof o.go === 'function') o = { go: o.go() };
  if (o.go.page === 'sys' && Object.keys(state.survey).length) { sysSel = Object.keys(state.survey)[0]; sysSig = ''; }
  if (o.go.tech || o.go.tree) { openPage('tree'); if (o.go.tech) { pickTech = o.go.tech; cardSig = ''; treeSig = ''; focusTech(o.go.tech); } refresh(true); return; }
  if (o.go.page) { if (o.go.b) { instTab = o.go.b; instSig = ''; } openPage(o.go.page); return; }
  if (o.go.loc) { openPage(null); cb.onView(o.go.loc); }
  if (o.go.sys) { openPage(null); selectSystem(o.go.sys); }
}

// ---------- Ceinture d'astéroïdes ----------
let beltSig = '', beltDep = null, beltProbe = null, dragIds = null;
const contSel = new Set();
const pctF = (x) => `${Math.round(x * 100)} %`;
const tons = (x) => `${fmt(Math.round(x))} t`;
function beltDrilling() { return state.belt.probes.filter((p) => p.phase === 'drill'); }
function renderBelt() {
  const open = beltOpen();
  $('#belt-btn').hidden = !open;
  if (!open) return;
  const b = state.belt, dr = beltDrilling();
  $('#belt-n').textContent = dr.length && !autoOn('autodrill') ? '!' : b.cont.length && !autoOn('autocrane') ? String(b.cont.length) : '';
  const w = $('#belt');
  if (w.hidden) return;
  if (!b.deps.some((d) => d.id === beltDep)) beltDep = b.deps[0].id;
  if (!dr.some((p) => p.id === beltProbe)) beltProbe = dr.length ? dr[0].id : null;
  for (const id of [...contSel]) if (!b.cont.some((c) => c.id === id)) contSel.delete(id);
  const sig = JSON.stringify([b.deps.map((d) => [d.id, d.ore]), b.probes.map((p) => [p.id, p.phase]), b.cont.map((c) => c.id), [...contSel], b.ref.map((r) => [r.ore, r.q.length, !!r.cur, r.keep]),
    state.yard.hangar.mine, beltDep, beltProbe, state.techs.length, state.crews]);
  if (sig !== beltSig) {
    beltSig = sig;
    const deps = b.deps.map((d) => `<button class="bd${d.id === beltDep ? ' on' : ''}" data-dep="${d.id}" style="--c:${ORE[d.ore].c}"><i>${ORE[d.ore].icon}</i><div><b>${d.name}</b><span>${ORE[d.ore].name}</span></div>
      <em>pureté <b>${pctF(d.q)}</b><br><span data-bl="dep:${d.id}"></span></em></button>`).join('');
    const nm = state.yard.hangar.mine || 0, D = b.deps.find((d) => d.id === beltDep);
    const fleet = `<div class="yl"><span>${nm ? `${nm} sonde${nm > 1 ? 's' : ''} de minage au hangar` : 'Aucune sonde de minage au hangar.'}</span>
      ${nm ? `<button class="yb go" data-mlaunch>Envoyer vers ${D.name}</button>` : '<button class="yb" data-page="yard">Fabriquer au chantier stellaire</button>'}</div>`;
    const tabs = dr.map((p) => { const d = b.deps.find((x) => x.id === p.dep); return `<button class="${p.id === beltProbe ? 'on' : ''}" data-bp="${p.id}">⛏ ${d ? d.name : '?'}</button>`; }).join('');
    const drill = beltProbe == null ? '<p class="yd-p">Aucune sonde sur un gisement. Envoyez-en une : à son arrivée, maintenez <b>Forer</b> pour remplir sa soute.</p>' : `
      <div class="dr-tabs">${tabs}</div>
      <div class="dr-k">Puissance <em>restez dans la zone verte</em></div><div class="dr-g"><i data-dg></i><s data-dp></s></div>
      <div class="dr-k">Chaleur <em data-dj></em></div><div class="dr-g hot"><s data-dh></s></div>
      <div class="dr-k">Soute <em data-ds></em></div><div class="dr-g bay"><s data-db></s></div>
      <div class="dr-a"><button class="yb go dr-btn" data-drill>Forer · maintenir (ou Espace)</button><button class="yb" data-recall>Remonter</button></div>
      <p class="yd-p">Au-dessus de la zone verte : minerai sale et la tête chauffe ; en dessous : propre mais lent.${autoOn('autodrill') ? ' Lâché, la foreuse autonome reprend.' : ''}</p>`;
    const slots = Array.from({ length: YARD_SLOTS }, (_, i) => {
      const c = b.cont[i];
      if (!c) return '<div class="ct none"></div>';
      return `<div class="ct${contSel.has(c.id) ? ' sel' : ''}" draggable="true" data-cid="${c.id}" style="--c:${ORE[c.ore].c}" title="${ORE[c.ore].name} brut · ${c.n} t · pureté ${pctF(c.q)}"><i>${ORE[c.ore].icon}</i><b>${c.n} t</b><span>${pctF(c.q)}</span></div>`;
    }).join('');
    const ins = b.ref.map((r, i) => `<div class="rf" data-in="${i}">
      <div class="rf-h"><b>Entrée ${'AB'[i]}</b><span>${r.ore ? `${ORE[r.ore].icon} ${ORE[r.ore].name}` : 'libre : déposez des conteneurs'}</span><em>${r.q.length}/${REF_Q} en attente</em></div>
      <div class="ic-bar"><s data-rp="${i}"></s></div>
      <canvas class="rf-cv" data-rc="${i}"></canvas>
      <div class="rf-s"><label>Coupure<input type="range" class="ic-rg" data-cut="${i}" min="0.05" max="0.95" step="0.005" value="${r.cut}"></label>
        <div class="rf-k"><button class="${r.keep === 'heavy' ? 'on' : ''}" data-keep="${i}:heavy">Garder le lourd</button><button class="${r.keep === 'light' ? 'on' : ''}" data-keep="${i}:light">Garder le léger</button></div></div>
      <div class="ic-st" data-ry="${i}"></div></div>`).join('');
    $('#bt-body').innerHTML = `
      <div class="yc"><div class="yk">Gisements</div><div class="bds">${deps}</div>${fleet}<div class="yk">En vol</div><div id="bt-fl"></div></div>
      <div class="yc"><div class="yk">Forage</div>${drill}
        <div class="yk">Aire de conteneurs <em>${b.cont.length}/${YARD_SLOTS}</em></div><div class="cts">${slots}</div>
        <p class="yd-p">Glissez un conteneur vers une entrée de la raffinerie. Ctrl + clic : en prendre plusieurs du même minerai.${autoOn('autocrane') ? ' La grue automatique s\'en charge.' : ''}</p>${autoBlock('autodrill')}${autoBlock('autocrane')}</div>
      <div class="yc"><div class="yk">Raffinerie</div><div class="ores" id="bt-ores"></div>${ins}
        <p class="yd-p">Le minerai utile et la roche n'ont pas la même densité : placez la coupure entre les deux bosses et gardez le bon côté. Le reste part en scories.</p>${autoBlock('autosep')}</div>`;
  }
  drawBelt();
}
// Valeurs vivantes et dessins (chaque image).
function drawBelt() {
  const w = $('#belt');
  if (w.hidden || !beltOpen()) return;
  const b = state.belt;
  for (const el of w.querySelectorAll('[data-bl]')) { const d = b.deps.find((x) => `dep:${x.id}` === el.dataset.bl); if (d) el.textContent = `reste ${tons(d.size)}`; }
  const p = b.probes.find((x) => x.id === beltProbe && x.phase === 'drill');
  if (p) {
    const [g0, g1] = greenOf(state, p), q = (sel) => w.querySelector(sel);
    q('[data-dg]').style.cssText = `left:${(g0 * 100).toFixed(1)}%;width:${((g1 - g0) * 100).toFixed(1)}%`;
    q('[data-dp]').style.left = `${(p.pow * 100).toFixed(1)}%`;
    q('[data-dp]').className = p.pow > g1 ? 'red' : p.pow >= g0 ? 'ok' : '';
    q('[data-dh]').style.width = `${(p.heat * 100).toFixed(1)}%`;
    q('[data-dj]').textContent = p.jam > 0 ? `tête bloquée : ${Math.ceil(p.jam)} s` : pctF(p.heat);
    q('[data-dj]').classList.toggle('red', p.jam > 0);
    q('[data-db]').style.width = `${(p.bay / BAY * 100).toFixed(1)}%`;
    q('[data-ds]').textContent = `${tons(p.bay)} sur ${BAY} · pureté ${p.bay ? pctF(p.pur / p.bay) : '—'}`;
  }
  const fl = $('#bt-fl');
  if (fl) {
    const html = b.probes.filter((x) => x.phase !== 'drill').map((x) => { const d = b.deps.find((y) => y.id === x.dep);
      return `<div class="yq"><i>⛏</i><b>${x.phase === 'go' ? `Vers ${d ? d.name : '?'}` : `Retour · ${Math.ceil(x.bay / CONT - 1e-6)} conteneur${x.bay > CONT ? 's' : ''}`}</b><div class="ic-bar"><s style="width:${((1 - x.left / x.dur) * 100).toFixed(1)}%"></s></div><em>${x.left > 0 ? dur(x.left) : 'aire pleine'}</em></div>`; }).join('')
      || '<div class="yq none">Aucune sonde en vol.</div>';
    if (fl.innerHTML !== html) fl.innerHTML = html;
  }
  const ores = $('#bt-ores');
  if (ores) {
    const on = state.oreOn || {};
    const html = ORE_IDS.map((k) => `<div class="oreq" style="--c:${ORE[k].c}"><i>${ORE[k].icon}</i><div><b>${fmt(Math.floor(state.ore[k]))}</b><span>${ORE[k].name}</span></div><em class="${on[k] ? 'ok' : ''}">${ORE[k].use}${k === 'rare' ? ` · ${String(RARE_USE).replace('.', ',')}/s` : k === 'glace' ? ` · ${String(ICE_USE).replace('.', ',')}/s par colonie` : ''}</em></div>`).join('');
    if (ores.innerHTML !== html) ores.innerHTML = html;
  }
  b.ref.forEach((r, i) => {
    const bar = w.querySelector(`[data-rp="${i}"]`); if (!bar) return;
    bar.style.width = r.cur ? `${((1 - r.cur.left / REF_T) * 100).toFixed(1)}%` : '0';
    const sl = w.querySelector(`[data-cut="${i}"]`);
    if (sl && document.activeElement !== sl && Math.abs(+sl.value - r.cut) > 0.004) sl.value = r.cut;
    const c = r.cur ? r.cur.c : r.q[0];
    const ore = c ? c.ore : r.ore, qq = c ? c.q : 0.6, ww = c ? c.w || 0.07 : 0.07;
    const st = w.querySelector(`[data-ry="${i}"]`);
    const y = ore ? sepYield(ore, qq, ww, r.cut, r.keep) : 0;
    const html = ore ? `Ce lot : pureté ${pctF(qq)} · on récupère <b class="${y / qq > 0.8 ? 'ok' : y / qq < 0.4 ? 'red' : ''}">${pctF(y / qq)}</b> du minerai utile${r.last ? ` · dernier lot +${fmt(Math.round(r.last.out * 10) / 10)} ${ORE[r.last.ore].icon}` : ''}` : (r.last ? `Dernier lot +${fmt(Math.round(r.last.out * 10) / 10)} ${ORE[r.last.ore].icon}` : 'En attente de minerai.');
    if (st.innerHTML !== html) st.innerHTML = html;
    const cv = w.querySelector(`[data-rc="${i}"]`);
    if (!cv.clientWidth) return;
    const W = cv.clientWidth, H = cv.clientHeight, dp = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== W * dp || cv.height !== H * dp) { cv.width = W * dp; cv.height = H * dp; }
    const x = cv.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, W, H);
    const gauss = (mu, s, d) => Math.exp(-((d - mu) ** 2) / (2 * s * s)) / s;
    const top = Math.max(gauss(0, W_GANGUE, 0) * (1 - qq), gauss(0, ww, 0) * qq) * 1.1;
    const cx = r.cut * W;
    x.fillStyle = 'rgba(127,255,212,.07)';
    if (r.keep === 'heavy') x.fillRect(cx, 0, W - cx, H); else x.fillRect(0, 0, cx, H);
    const curve = (mu, s, k, col) => { x.beginPath(); x.moveTo(0, H); for (let px = 0; px <= W; px += 2) { const d = px / W; x.lineTo(px, H - 4 - (H - 10) * gauss(mu, s, d) * k / top); } x.lineTo(W, H); x.closePath(); x.fillStyle = col; x.fill(); };
    curve(GANGUE, W_GANGUE, 1 - qq, 'rgba(140,150,170,.45)');
    if (ore) curve(ORE[ore].dens, ww, qq, ORE[ore].c + 'aa');
    x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, H); x.stroke();
    x.fillStyle = '#6d7695'; x.font = '10px sans-serif'; x.fillText('léger', 4, 11); x.fillText('lourd', W - 30, 11);
  });
}
function initBelt() {
  const w = $('#belt');
  w.addEventListener('click', (e) => {
    const g = (sel) => e.target.closest(sel); let el;
    if ((el = g('[data-dep]'))) { beltDep = +el.dataset.dep; Sfx.tick(); }
    else if ((el = g('[data-mlaunch]'))) { if (!launchMine(state, beltDep)) return; Sfx.buy(2); save(); }
    else if ((el = g('[data-bp]'))) { beltProbe = +el.dataset.bp; Sfx.tick(); }
    else if ((el = g('[data-recall]'))) { recallMine(state, beltProbe); Sfx.tick(); }
    else if ((el = g('[data-keep]'))) { const [i, k] = el.dataset.keep.split(':'); state.belt.ref[+i].keep = k; Sfx.tick(); }
    else if ((el = g('[data-cid]'))) {
      const id = +el.dataset.cid, c = state.belt.cont.find((x) => x.id === id);
      const first = state.belt.cont.find((x) => contSel.has(x.id));
      if (e.ctrlKey || e.metaKey || document.documentElement.classList.contains('phone')) { if (first && first.ore !== c.ore) contSel.clear(); contSel.has(id) ? contSel.delete(id) : contSel.add(id); }
      else if (contSel.size === 1 && contSel.has(id)) contSel.clear();
      else { contSel.clear(); contSel.add(id); }
      Sfx.tick();
    }
    else if ((el = g('[data-in]')) && contSel.size && !g('input,button')) { dropInto(+el.dataset.in, [...contSel]); }
    else if ((el = g('[data-page]'))) { openPage(el.dataset.page); return; }
    else return;
    beltSig = ''; renderBelt();
  });
  w.addEventListener('input', (e) => { const i = e.target.dataset.cut; if (i != null) state.belt.ref[+i].cut = +e.target.value; });
  w.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-cid]'); if (!el) return;
    const id = +el.dataset.cid;
    dragIds = contSel.has(id) ? [...contSel] : [id];
    e.dataTransfer.setData('text/plain', dragIds.join(',')); e.dataTransfer.effectAllowed = 'move';
  });
  w.addEventListener('dragover', (e) => { const el = e.target.closest('[data-in]'); if (!el || !dragIds) return; e.preventDefault(); w.querySelectorAll('.rf.drop').forEach((x) => x !== el && x.classList.remove('drop')); el.classList.add('drop'); });
  w.addEventListener('dragleave', (e) => { const el = e.target.closest('[data-in]'); if (el && !el.contains(e.relatedTarget)) el.classList.remove('drop'); });
  w.addEventListener('drop', (e) => { const el = e.target.closest('[data-in]'); if (!el || !dragIds) return; e.preventDefault(); el.classList.remove('drop'); dropInto(+el.dataset.in, dragIds); dragIds = null; beltSig = ''; renderBelt(); });
  w.addEventListener('dragend', () => { dragIds = null; w.querySelectorAll('.rf.drop').forEach((x) => x.classList.remove('drop')); });
  // Forer : maintenir le bouton (ou la barre d'espace, page ouverte).
  const stop = () => { drillHold.id = null; w.querySelector('[data-drill]')?.classList.remove('hold'); };
  w.addEventListener('pointerdown', (e) => { const el = e.target.closest('[data-drill]'); if (!el) return; drillHold.id = beltProbe; el.classList.add('hold'); });
  addEventListener('pointerup', stop); addEventListener('blur', stop);
  addEventListener('keydown', (e) => { if (e.code === 'Space' && !w.hidden && beltProbe != null && !e.repeat) { e.preventDefault(); drillHold.id = beltProbe; w.querySelector('[data-drill]')?.classList.add('hold'); } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') stop(); });
}
function dropInto(i, ids) {
  const r = state.belt.ref[i], cs = ids.map((id) => state.belt.cont.find((c) => c.id === id)).filter(Boolean);
  const n = feedRefinery(state, i, ids);
  if (!n) { toast(r.q.length >= REF_Q ? 'Cette entrée est pleine.' : `L'entrée ${'AB'[i]} traite déjà ${ORE[r.ore].name.toLowerCase()} : un seul minerai par entrée.`, 3, 'error'); return; }
  for (const c of cs) contSel.delete(c.id);
  if (n < cs.length) toast(`${n} conteneur${n > 1 ? 's' : ''} déposé${n > 1 ? 's' : ''} ; les autres ne vont pas dans cette entrée.`, 3, 'warn');
  Sfx.buy(1); save();
}

// ---------- Fonderie orbitale ----------
let fondSig = '', fondDrag = false;
const deg = (t) => `${Math.round(t).toLocaleString('fr-FR')} °C`;
function renderFond() {
  const open = fondOpen();
  $('#fond-btn').hidden = !open;
  if (!open) return;
  const F = state.fond;
  $('#fond-n').textContent = F.lines.some((L) => L.st === 'ready') && !autoOn('autofond') ? '!' : '';
  if ($('#fond').hidden) return;
  const sig = JSON.stringify([F.ships.length, F.lines.map((L) => [L.on, L.st]), cargosOwned(state), state.techs.length, state.crews, state.yard.queue.length]);
  if (sig === fondSig) return;
  fondSig = sig;
  const nf = cargosOwned(state), cap = cargoFleet(hasEffect);
  const lines = F.lines.map((L, i) => { const P = PIECES[L.k];
    return `<div class="fl-c${L.on ? '' : ' off'}" style="--c:${P.c}"><div class="fl-h"><i>${P.icon}</i><b>${P.name}</b><span>${deg(P.band[0])} – ${deg(P.band[1])}</span>
      <button class="fl-on${L.on ? ' on' : ''}" data-fline="${i}">${L.on ? 'Allumé' : 'Éteint'}</button></div>
      <div class="fl-r">${Object.entries(P.ore).map(([o, n]) => `<span style="color:${ORE[o].c}">${n} ${ORE[o].icon}</span>`).join(' + ')} → 1 ${P.one} · ${P.melt} s dans la plage</div>
      <div class="ic-bar fl-b"><s data-fb="${i}"></s></div>
      <div class="fl-a"><em data-fs="${i}"></em><button class="yb" data-pour="${i}">Couler</button></div></div>`; }).join('');
  $('#fd-body').innerHTML = `
    <div class="yc"><div class="yk">Navettes de fret <em>${F.ships.length} en service · ${nf} / ${cap}</em></div><div id="fd-ships"></div>
      ${nf < cap ? `<div class="yl"><span>Une navette de plus : plus de minerai livré.</span><button class="yb" data-page="yard">Fabriquer au chantier stellaire</button></div>` : ''}
      <div class="yk">Raffinerie de la ceinture <em>en stock</em></div><div class="fd-ores" data-fo="ore"></div>
      <div class="yk">Trémies de la fonderie</div><div class="fd-ores" data-fo="hop"></div>
      <p class="yd-p">Chaque navette charge ce qui manque aux creusets allumés, puis fait l'aller (${CARGO_LEG} s) et le retour. Le minerai vient de la page Ceinture.</p></div>
    <div class="yc fd-four"><div class="yk">Four <em data-ft></em></div><canvas id="fd-cv"></canvas>
      <div class="dr-k">Puissance <em data-fp></em></div><input type="range" class="ic-rg" id="fd-pow" min="0" max="1" step="0.005" value="${F.pow}">
      <div class="fd-a"><button class="yb" data-quench>Trempe · −${QUENCH_DT} °C · ${QUENCH_ICE} ${ORE.glace.icon}</button><span data-fq></span></div>
      <p class="yd-p">La température suit la puissance avec retard. Un creuset ne fond que dans sa plage (bande colorée) : passez de l'un à l'autre. La trempe refroidit d'un coup avec de la glace.</p>${autoBlock('autofond')}</div>
    <div class="yc"><div class="yk">Creusets</div>${lines}
      <div class="yk">Pièces <em>pour l'essaim de Dyson</em></div><div class="fd-ores" data-fo="parts"></div>
      <p class="yd-p">Une sonde de l'essaim emporte <b>1 panneau + 1 structure</b>. Une case d'éruption de la sphère demande en plus <b>1 collecteur</b>.</p></div>`;
}
function drawFond() {
  const w = $('#fond');
  if (w.hidden || !fondOpen()) return;
  const F = state.fond, q = (s) => w.querySelector(s);
  const ft = q('[data-ft]'); if (!ft) return;
  ft.textContent = deg(F.T);
  q('[data-fp]').textContent = `vise ${deg(targetT(F.pow))}`;
  const sl = q('#fd-pow'); if (!fondDrag && Math.abs(+sl.value - F.pow) > 0.004) sl.value = F.pow;
  q('[data-fq]').textContent = `glace en trémie : ${fmt(Math.floor(F.hop.glace))}`;
  q('[data-quench]').disabled = F.hop.glace < QUENCH_ICE;
  const ore = (src, ids) => ids.map((k) => `<div class="oreq" style="--c:${ORE[k].c}"><i>${ORE[k].icon}</i><div><b>${fmt(Math.floor(src[k] || 0))}</b><span>${ORE[k].name}</span></div></div>`).join('');
  const set = (sel, h) => { const e = q(sel); if (e && e.innerHTML !== h) e.innerHTML = h; };
  set('[data-fo="ore"]', ore(state.ore, ['metal', 'sil', 'rare', 'glace']));
  set('[data-fo="hop"]', ore(F.hop, ['metal', 'sil', 'rare', 'glace']));
  set('[data-fo="parts"]', PIECE_IDS.map((k) => `<div class="oreq" style="--c:${PIECES[k].c}"><i>${PIECES[k].icon}</i><div><b>${fmt(F.parts[k])}</b><span>${PIECES[k].name}</span></div><em>${PIECES[k].use}</em></div>`).join(''));
  set('#fd-ships', F.ships.map((s) => { const t = s.ph === 'go' ? 'Vers la fonderie' : s.ph === 'back' ? 'Retour à la raffinerie' : 'Chargement';
    const ld = Object.entries(s.load || {}).map(([o, n]) => `${Math.round(n)} ${ORE[o].icon}`).join(' ');
    return `<div class="yq"><i>⇋</i><b>${t}${ld ? ` · ${ld}` : ''}</b><div class="ic-bar"><s style="width:${s.ph === 'load' ? 0 : ((1 - Math.max(0, s.left) / (s.dur || CARGO_LEG)) * 100).toFixed(1)}%"></s></div><em>${s.ph === 'load' ? (s.left > 0 ? 'attend du minerai' : '') : dur(Math.max(0, s.left))}</em></div>`; }).join('') || '<div class="yq none">Aucune navette : fabriquez-en au chantier stellaire.</div>');
  F.lines.forEach((L, i) => {
    const b = q(`[data-fb="${i}"]`), st = q(`[data-fs="${i}"]`), btn = q(`[data-pour="${i}"]`); if (!b) return;
    const inb = inBand(F.T, L.k), left = POUR_WIN - L.wait;
    b.style.width = `${(L.st === 'ready' ? 100 : L.melt * 100).toFixed(1)}%`;
    b.className = L.st === 'ready' ? (left > 0 ? 'ok' : 'red') : '';
    const h = !L.on ? 'éteint' : L.st === 'idle' ? '<span class="red">attend du minerai</span>' : L.st === 'melt' ? `fond · ${Math.floor(L.melt * 100)} %${inb ? ' · <b class="ok">dans sa plage</b>' : F.T < PIECES[L.k].band[0] ? ' · trop froid' : ' · trop chaud'}`
      : left > 0 ? `<b class="ok">fondu : coulez !</b> ${Math.ceil(left)} s` : `<b class="red">la charge fige</b> · perdue dans ${Math.ceil(POUR_WIN + SET_T - L.wait)} s`;
    if (st.innerHTML !== h) st.innerHTML = h;
    btn.disabled = L.st !== 'ready'; btn.classList.toggle('go', L.st === 'ready');
  });
  // Thermomètre : plages des creusets, température, consigne.
  const cv = q('#fd-cv'); if (!cv || !cv.clientWidth) return;
  const W = cv.clientWidth, H = cv.clientHeight, dp = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== W * dp || cv.height !== H * dp) { cv.width = W * dp; cv.height = H * dp; }
  const x = cv.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, W, H);
  const Y = (t) => H - 10 - (t - T_ROOM) / (T_MAX - T_ROOM) * (H - 20), cx = W * 0.5, tw = 34;
  x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(cx - tw / 2, 10, tw, H - 20);
  F.lines.forEach((L) => { const P = PIECES[L.k], y0 = Y(P.band[1]), y1 = Y(P.band[0]);
    x.fillStyle = P.c + (L.on ? '33' : '14'); x.fillRect(10, y0, W - 20, y1 - y0);
    x.fillStyle = P.c; x.font = '600 12px Rajdhani'; x.fillText(`${P.icon} ${P.name}`, 14, y0 + 14);
    if (L.st === 'melt') { x.fillText(`${Math.floor(L.melt * 100)} %`, cx + tw / 2 + 8, y0 + 14); } });
  const yt = Y(F.T), grad = x.createLinearGradient(0, H, 0, 0); grad.addColorStop(0, '#ffb070'); grad.addColorStop(1, '#ff5a5a');
  x.fillStyle = grad; x.fillRect(cx - tw / 2 + 6, yt, tw - 12, H - 10 - yt);
  x.fillStyle = '#fff'; x.fillRect(cx - tw / 2 - 6, yt - 1, tw + 12, 2);
  const yg = Y(targetT(F.pow)); x.strokeStyle = '#7fffd4'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(cx - tw, yg); x.lineTo(cx + tw, yg); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#6d7695'; x.font = '10px sans-serif'; for (let t = 400; t <= 1800; t += 200) x.fillText(String(t), W - 34, Y(t) + 3);
}
function initFond() {
  const w = $('#fond');
  w.addEventListener('click', (e) => {
    const g = (s) => e.target.closest(s); let el;
    if ((el = g('[data-pour]'))) { if (pour(state, +el.dataset.pour)) { Sfx.buy(2); save(); } }
    else if ((el = g('[data-fline]'))) { const L = state.fond.lines[+el.dataset.fline]; L.on = !L.on; Sfx.tick(); save(); }
    else if ((el = g('[data-quench]'))) { if (quench(state)) Sfx.tick(); }
    else if ((el = g('[data-page]'))) { openPage(el.dataset.page); return; }
    else return;
    fondSig = ''; renderFond();
  });
  w.addEventListener('input', (e) => { if (e.target.id === 'fd-pow') { fondDrag = true; state.fond.pow = +e.target.value; } });
  addEventListener('pointerup', () => { fondDrag = false; });
}

// ---------- Hauts faits ----------
let featSig = null;
let featCat = 'Production';
const playT = (x) => { const m = Math.floor((x || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
function renderFeats() {
  const w = $('#feats');
  $('#feat-n').textContent = `${state.ach.length}/${FEATS.length}`;
  if (w.hidden) return;
  const has = (f) => state.ach.includes(f.id), at = state.achAt || {};
  const sig = `${state.ach.join(',')}|${featCat}`;
  if (sig !== featSig) {
    featSig = sig;
    const N = state.ach.length, P = N / FEATS.length;
    $('#ft-sum').innerHTML = `<div class="fs-k">Hauts faits</div><div class="fs-n"><b>${N}</b><span>/ ${FEATS.length}</span></div>
      <div class="fs-bar"><s style="width:${(P * 100).toFixed(1)}%"></s></div>
      <div class="fs-g"><div><span>Bonus de production</span><b>+${N} %</b></div><div><span>Complété</span><b>${Math.round(P * 100)} %</b></div></div>`;
    $('#ft-cats').innerHTML = FEAT_CATS.map((c) => { const L = FEATS.filter((f) => f.cat === c.id), n = L.filter(has).length;
      return `<button class="fc${c.id === featCat ? ' on' : ''}${n === L.length ? ' full' : ''}" data-fcat="${c.id}" style="--fc:${c.c}"><i>${c.i}</i><b>${c.id}</b><em>${n}/${L.length}</em><s style="width:${(n / L.length * 100).toFixed(0)}%"></s></button>`; }).join('');
    const last = FEATS.filter(has).sort((x, y) => (at[y.id] ?? -1) - (at[x.id] ?? -1)).slice(0, 4);
    $('#ft-last').innerHTML = `<div class="fs-k">Derniers obtenus</div>${last.map((f) => { const c = FEAT_CATS.find((k) => k.id === f.cat);
      return `<div class="fl" style="--fc:${c.c}"><i>${c.i}</i><b>${f.name}</b><span>${at[f.id] != null ? playT(at[f.id]) : '—'}</span></div>`; }).join('') || '<div class="fl-0">Aucun pour l\'instant.</div>'}`;
    const C = FEAT_CATS.find((k) => k.id === featCat), L = FEATS.filter((f) => f.cat === featCat);
    $('#ft-h').innerHTML = `<i style="color:${C.c}">${C.i}</i><div><b>${C.id}</b><span>${C.d}</span></div><em>${L.filter(has).length} / ${L.length}</em>`;
    $('#ft-list').style.setProperty('--fc', C.c);
    $('#ft-list').innerHTML = L.map((f) => { const on = has(f), hid = f.secret && !on;
      return `<div class="fk${on ? ' on' : ''}${hid ? ' sec' : ''}" data-fk="${f.id}"><i>${on ? C.i : hid ? '?' : C.i}</i><div class="fk-b"><b>${hid ? 'Secret' : f.name}</b><span>${hid ? 'Un haut fait caché : à découvrir en jouant.' : f.desc}</span>
        <div class="fk-f">${on ? `<em>Obtenu${at[f.id] != null ? ` · à ${playT(at[f.id])} de jeu` : ''}</em>` : f.prog && !hid ? '<div class="fk-bar"><s></s></div><em class="fk-p"></em>' : '<em>À obtenir</em>'}</div></div></div>`; }).join('');
  }
  // Progression en direct.
  for (const el of $('#ft-list').querySelectorAll('.fk:not(.on)')) {
    const f = FEATS.find((x) => x.id === el.dataset.fk), p = el.querySelector('.fk-p');
    if (!p || !f.prog) continue;
    let [a, b] = [0, 1]; try { [a, b] = f.prog(); } catch { /* rien */ }
    el.querySelector('.fk-bar s').style.width = `${Math.min(100, a / b * 100).toFixed(1)}%`;
    const t = `${fmt(Math.min(a, b))} / ${fmt(b)}`; if (p.textContent !== t) p.textContent = t;
  }
}
let featAt = 0;
function tickFeats() {
  if (Date.now() - featAt < 1000) return;
  featAt = Date.now();
  const got = checkFeats();
  if (got.length) {
    invalidate();
    if (got.length <= 2) for (const f of got) toast(`<b>${f.name}</b><br>${f.desc} Production +1 %.`, 7, 'feat');
    else toast(`<b>${got.length} hauts faits obtenus</b><br>${got.slice(0, 3).map((f) => f.name).join(' · ')}${got.length > 3 ? ` et ${got.length - 3} autres` : ''}<br>Production +${got.length} %.`, 9, 'feat');
    save();
  }
}

// ---------- Fin de l'alpha ----------
export function alphaEnd() {
  state.alphaDone = true;
  const h = (state.playTime || 0) / 3600;
  const time = h >= 1 ? `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}` : `${Math.round(h * 60)} min`;
  openModal('#c6a8ff', `
    <div class="m-kick">Fin de l'alpha</div>
    <div class="hex"><span>◉</span></div>
    <div class="m-name">Merci d'avoir joué !</div>
    <div class="m-sub">Le trou de ver est ouvert</div>
    <p class="m-desc">Vous êtes allé au bout de ce que contient cette version d'Antimatière. De l'autre côté du trou de ver, une galaxie entière attend : elle arrive dans les prochaines versions.<br><br>Merci du fond du cœur d'avoir testé l'alpha. Chaque remarque compte : ce qui vous a plu, ce qui vous a ennuyé, là où vous avez bloqué.</p>
    <div class="m-stats">
      <div><label>Temps de jeu</label><b>${time}</b></div>
      <div><label>Antimatière produite</label><b>${fmt(state.total)}</b></div>
      <div><label>Hauts faits</label><b>${state.ach.length}/${FEATS.length}</b></div>
    </div>
    <button class="cta">Continuer à jouer</button>`);
  Sfx.unlock(true);
  save();
}
