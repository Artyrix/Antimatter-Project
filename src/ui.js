// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, ROMAN, TECHS, LANES, SYS_TECHS, SYS_LANES, PLANETS, PTYPES, FEEDS, TYPE_FEEDS } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, nextTier, buyUpgrade, tierOf,
  phaseInfo, expand, netRate, invalidate, researchTime, researchSpeed, researchProgress, cancelResearch, addBuff, reset, save, DEV, T, techStatus, research, hasEffect, hasTech,
  PL, colonized, canColonizeType, colonize, planetRate, homeRate, doctrine, available, maxAfford, canAuto,
  queueMax, enqueue, dequeue,
} from './game.js';
import { duration, fmt, am, pr, unitOf, fmtLive, liveDecimals } from './format.js';
import * as Sfx from './audio.js';
import { makeFloat } from './float.js';
import { FEATS, checkFeats } from './feats.js';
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
  makeFloat($('#feats'), 'feats', { at: 'center' });
  $('#feat-btn').addEventListener('click', (e) => { e.stopPropagation(); $('#feats').hidden = !$('#feats').hidden; featSig = ''; Sfx.tick(); refresh(); });
  $('#feats .fw-x').addEventListener('click', () => { $('#feats').hidden = true; Sfx.tick(); });
  // Arbre de recherche : fenêtre libre. Échap ou un clic ailleurs la ferme.
  $('#tree-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleTree(); });
  makeFloat($('#rt-cardw'), 'rtcard');
  $('#rt-cardx').addEventListener('click', () => { $('#rt-cardw').hidden = true; Sfx.tick(); });
  makeFloat($('#rwin'), 'rwin', { at: 'left' });
  $('#rwin').addEventListener('click', (e) => {
    const u = e.target.closest('[data-unq]');
    if (u) { dequeue(u.dataset.unq); Sfx.tick(); refresh(); return; }
    if (e.target.closest('#rw-x')) { if (cancelResearch()) { Sfx.tick(); toast('Recherche annulée : les points sont rendus.', 4); refresh(); } return; }
    if (e.target.closest('.fw-body')) toggleTree(true);
  });
  window.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 't' || e.key === 'T') toggleTree();
    else if (e.key === 'Escape' && !$('#rtree').hidden) toggleTree(false);
  });
  window.addEventListener('pointerdown', (e) => {
    if ($('#rtree').hidden || !$('#modal').hidden) return;
    if (e.target.closest('#rtree, #tree-btn, #rwin, #opts, #scene, #rail, #feats')) return;
    toggleTree(false);
  }, true);
  // Glisser pour se déplacer, molette pour zoomer (autour du pointeur).
  let drag = null;
  $('#rt-grid').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vx: treeView.x, vy: treeView.y, moved: false }; });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) { treeView.x = drag.vx + dx; treeView.y = drag.vy + dy; applyTreeView(); $('#rt-grid').classList.add('dragging'); }
  });
  window.addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); $('#rt-grid').classList.remove('dragging'); });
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
  $('#rt-card').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'go' && research(pickTech)) { Sfx.upgrade(); }
    else if (b.dataset.act === 'cancel' && cancelResearch()) Sfx.tick();
    else if (b.dataset.act === 'queue' && enqueue(pickTech)) Sfx.tick();
    else if (b.dataset.act === 'unqueue') { dequeue(pickTech); Sfx.tick(); }
    cardSig = ''; treeSig = ''; refresh(true);
  });
  window.addEventListener('resize', () => { treeView = null; });
  $('#expand').addEventListener('click', () => {
    if (state.wormOpen) { alphaEnd(); return; }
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
  ...PLANETS.map((p) => ({ id: p.id, name: p.name, icon: PTYPES[p.type].kinds[0].icon, color: PTYPES[p.type].color, colony: true })),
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
  const L = LOC[loc];
  let html = '';
  if (L.colony && !colonized(loc)) html += colonyCard(PL[loc]);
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
      more = `<div class="more"><p>${b.desc}</p><div class="st"></div><div class="fd"></div>${tierBox}${auto}</div>`;
    }
    return `<div class="it${op ? ' open' : ''}" data-id="${b.id}" style="--c:${b.color}">
      <div class="ico">${b.icon}<em></em></div>
      <div class="mid"><div class="nm">${b.name}${state.auto[b.id] && canAuto(b) ? ' <i class="ab" title="Achat automatique">⚙</i>' : ''}</div><div class="sb">${pips(tier)}<span class="pr"></span></div></div>
      <button class="buy" data-buy="${b.id}"><i></i><span></span><b></b></button>${more}</div>`;
  }).join('');
  if (loc === 'system') {
    html += `<div class="sec">Planètes</div>${PLANETS.map((p) => `<div class="plc" data-go="${p.id}" style="--c:${PTYPES[p.type].color}"><i></i><div><b>${p.name}</b><span>${PTYPES[p.type].name}</span></div><div class="pls" data-pl="${p.id}"></div></div>`).join('')}`;
  }
  if (!rows.length && !(L.colony && !colonized(loc)) && loc !== 'system') html += '<div class="empty">Rien à construire ici pour l\'instant.</div>';
  return html;
}
function colonyCard(p) {
  const T0 = PTYPES[p.type], tech = T[`x-${p.type}`];
  const can = canColonizeType(p.type);
  return `<div class="colo" style="--c:${T0.color}"><div class="colo-k">${T0.name}</div><p>${T0.desc}</p>
    <div class="colo-m">${T0.kinds.map((k) => `<span>${k.icon} ${k.name}</span>`).join('')}</div>
    ${can ? `<button class="colo-b" data-col="${p.id}">Coloniser ${p.name} · <span class="colo-c"></span></button>`
      : `<button class="colo-b off" data-tree="1">À rechercher d'abord : ${tech.name} · ${pr(tech.cost)}</button>`}</div>`;
}
function planetStatus(p) {
  if (colonized(p.id)) return `<b>${fmt(planetRate(p.id))} AM/s</b>`;
  if (!canColonizeType(p.type)) return '<em>À rechercher</em>';
  return `<span class="${state.am < p.col ? 'red' : 'ok'}">Coloniser · ${am(p.col)}</span>`;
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

function renderList() {
  const loc = curLoc();
  // Onglets
  const tabs = LOCS.filter(locOpen);
  const tsig = tabs.map((l) => l.id).join(',') + '|' + loc;
  const te = $('#pr-tabs');
  if (te.dataset.sig !== tsig) {
    te.dataset.sig = tsig;
    te.innerHTML = tabs.map((l) => `<button data-loc="${l.id}" class="${l.id === loc ? 'on' : ''}" style="--c:${l.color}"><i>${l.icon}</i>${l.name}</button>`).join('');
    te.hidden = tabs.length < 2;
  }
  // Total et parts
  const sh = shares();
  $('#pr-tot').innerHTML = `+${fmt(netRate())}<i>AM/s</i>`;
  const top = sh.out.slice(0, 3).map((x) => `${x.b.name} ${Math.round((x.v / sh.sum) * 100)} %`).join(' · ');
  if ($('#pr-sh').textContent !== top) $('#pr-sh').textContent = top || 'Construisez une première méthode.';
  const barSig = sh.out.map((x) => `${x.b.id}:${Math.round((x.v / sh.sum) * 200)}`).join(',');
  const bar = $('#pr-bar');
  if (bar.dataset.sig !== barSig) {
    bar.dataset.sig = barSig;
    const t6 = sh.out.slice(0, 6), rest = sh.out.slice(6).reduce((a, x) => a + x.v, 0);
    bar.innerHTML = t6.map((x) => `<i style="flex:${x.v / sh.sum};background:${x.b.color}" title="${x.b.name} · ${Math.round((x.v / sh.sum) * 100)} %"></i>`).join('')
      + (rest > 0 ? `<i style="flex:${rest / sh.sum};background:#4a4660" title="Autres"></i>` : '');
  }
  // Lignes
  const rows = locRows(loc);
  const sig = `${loc}|${openRow}|${colonized(loc)}|${canColonizeType(PL[loc] ? PL[loc].type : '')}|${hasEffect('autotier')}|`
    + rows.map(({ b, known }) => { const nt = nextTier(b.id); return `${b.id}${known}${tierOf(b.id)}${nt ? nt.ready : ''}${canAuto(b)}${state.auto[b.id] ? 1 : 0}`; }).join(',');
  const list = $('#pr-list');
  if (list.dataset.sig !== sig) { list.dataset.sig = sig; list.innerHTML = prodHtml(loc, rows); }
  for (const it of list.querySelectorAll('.it[data-id]')) {
    const b = B[it.dataset.id], n = state.owned[b.id], each = prodEach(b.id), u = unitOf(b);
    it.querySelector('.ico em').textContent = n || '';
    it.querySelector('.ico em').hidden = !n;
    const p = n ? `<b>${fmt(each * n)}</b> ${u}/s` : `${fmt(each)} ${u}/s par ${b.unit}`;
    const pe = it.querySelector('.pr'); if (pe.innerHTML !== p) pe.innerHTML = p;
    const q = qtyOf(b), c = costOf(b, q), ok = state.am >= c;
    const bt = it.querySelector('.buy');
    bt.classList.toggle('ok', ok); bt.classList.toggle('no', !ok);
    bt.querySelector('span').textContent = q > 1 ? `Construire ×${q}` : 'Construire';
    bt.querySelector('b').textContent = am(c).replace(' AM', '');
    bt.querySelector('i').style.width = ok ? '0' : `${Math.min(100, (state.am / c) * 100).toFixed(1)}%`;
    if (it.classList.contains('open')) {
      const st = `Par ${b.unit} : <b>${fmt(each)} ${u}/s</b>${n ? ` · ${n} ${n > 1 ? b.units : b.unit} : <b>${fmt(each * n)} ${u}/s</b>` : ''}`;
      const se = it.querySelector('.st'); if (se.innerHTML !== st) se.innerHTML = st;
      const fd = feedText(b).map((x) => `<div>${x}</div>`).join('');
      const fe = it.querySelector('.fd'); if (fe.innerHTML !== fd) fe.innerHTML = fd;
      const ub = it.querySelector('[data-up]');
      if (ub) { const uu = U[ub.dataset.up]; ub.textContent = pr(uu.cost); ub.classList.toggle('no', state.rp < uu.cost); }
    }
  }
  for (const el of list.querySelectorAll('[data-pl]')) { const h = planetStatus(PL[el.dataset.pl]); if (el.dataset.sig !== h) { el.innerHTML = h; el.dataset.sig = h; } }
  const cc = list.querySelector('.colo-c');
  if (cc) { const p = PL[loc]; cc.textContent = am(p.col); cc.parentElement.classList.toggle('poor', state.am < p.col); }
  const anyAct = rows.some(({ b, known }) => known && state.am >= costOf(b, 1));
  $('#pr-hint').textContent = rows.some((r) => r.known) ? 'Cliquez une ligne pour le détail, les paliers et l\'achat automatique.' : '';
  void anyAct;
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
  $('#pr-tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-loc]');
    if (t) { Sfx.tick(); cb.onView(t.dataset.loc); }
  });
  $('#pr-list').addEventListener('click', (e) => {
    const col = e.target.closest('[data-col]');
    if (col) { if (colonize(col.dataset.col)) { Sfx.unlock(true); banner(PL[col.dataset.col].name, 'Colonie fondée'); refresh(); save(); } return; }
    if (e.target.closest('[data-tree]')) { toggleTree(true); return; }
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
function toggleTree(on) {
  const t = $('#rtree');
  const open = on === undefined ? t.hidden : on;
  if (open === !t.hidden) return;
  t.hidden = !open;
  $('#tree-btn').classList.toggle('on', open);
  document.body.classList.toggle('tree-open', open);
  if (cb.onTree) cb.onTree(open);
  Sfx.tick();
  hideTip();
  treeSig = ''; cardSig = '';
  if (open) { treeView = null; $('#rt-cardw').hidden = false; renderTree(); }
}

// Règles de rangement de l'arbre :
//  1. une ligne par domaine de Berceau ; les catégories du système continuent la ligne du domaine dont elles partent ;
//  2. la colonne d'une recherche = le nombre d'étapes depuis l'Antimatière (la plus longue chaîne de prérequis) :
//     tous les liens vont de gauche à droite ;
//  3. dans une même case (ligne × colonne), les recherches sont empilées dans l'ordre de leurs prérequis,
//     pour que les liens se croisent le moins possible.
// Lignes : [domaine de Berceau, catégories du système qui le prolongent] — ordre choisi pour que les domaines liés soient voisins.
const ROWS = [[0, [0]], [1, [2, 3]], [2, [4]], [4, [5]], [3, [1]]];
const TR = { X0: 260, CW: 196, SLOT: 86, PAD: 40 };
let LAYOUT = null;
function treeLayout() {
  if (LAYOUT) return LAYOUT;
  const ALL = [...TECHS, ...SYS_TECHS];
  const depth = new Map();
  const dep = (t) => {
    if (depth.has(t.id)) return depth.get(t.id);
    const d = t.req.length ? Math.max(...t.req.map((r) => dep(T[r]))) + 1 : 0;
    depth.set(t.id, d); return d;
  };
  ALL.forEach(dep);
  const rowOf = (t) => ROWS.findIndex(([b, sl]) => (t.sys ? sl.includes(t.lane) : t.lane === b));
  const cells = new Map();
  for (const t of ALL) { const k = `${rowOf(t)}|${depth.get(t.id)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  // Hauteur de chaque ligne : sa plus grande pile.
  const hRow = ROWS.map((_, r) => Math.max(1, ...[...cells].filter(([k]) => +k.split('|')[0] === r).map(([, v]) => v.length)) * TR.SLOT + TR.PAD);
  const total = hRow.reduce((a, b) => a + b, 0);
  const rows = []; let y = -total / 2;
  ROWS.forEach(([b, sl], r) => { rows.push({ lane: b, sysLanes: sl, y0: y, y1: y + hRow[r], cy: y + hRow[r] / 2 }); y += hRow[r]; });
  const P = new Map();
  const maxD = Math.max(...depth.values());
  for (let d = 0; d <= maxD; d++) {
    for (let r = 0; r < ROWS.length; r++) {
      const ts = cells.get(`${r}|${d}`);
      if (!ts) continue;
      const bary = (t) => { const ps = t.req.map((q) => P.get(q)).filter(Boolean); return ps.length ? ps.reduce((a, p) => a + p[1], 0) / ps.length : rows[r].cy + (t.off || 0); };
      ts.sort((a, b) => bary(a) - bary(b) || (a.off || 0) - (b.off || 0));
      ts.forEach((t, k) => P.set(t.id, [TR.X0 + d * TR.CW, rows[r].cy + (k - (ts.length - 1) / 2) * TR.SLOT]));
    }
  }
  LAYOUT = { ALL, P, rows, x1: TR.X0 + maxD * TR.CW + 120, y0: -total / 2, y1: total / 2 };
  return LAYOUT;
}
const laneOf = (t) => (t.sys ? SYS_LANES : LANES)[t.lane];
const gatePhase = (t) => (t.p3 ? 2 : t.sys ? 1 : t.phase || 0);
// 'done' | 'run' (en cours) | 'open' | 'seen' (entrevue) | 'hidden'
function nodeState(t) {
  if (hasTech(t.id)) return 'done';
  if (state.res && state.res.id === t.id) return 'run';
  if (!t.req.length) return gatePhase(t) > state.phase ? 'hidden' : techStatus(t) === 'open' ? 'open' : 'seen';
  if (!t.req.some(hasTech)) return 'hidden';
  return techStatus(t) === 'open' ? 'open' : 'seen';
}

function fitTree(force) {
  if (treeView && !force) return;
  const g = $('#rt-grid'), W = g.clientWidth, H = g.clientHeight;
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

function renderTree() {
  // Indication sur le bouton : une recherche peut être lancée.
  const can = !state.res && [...TECHS, ...SYS_TECHS].some((t) => techStatus(t) === 'open' && state.rp >= t.cost);
  $('#tree-btn').classList.toggle('ready', can);
  $('#tree-hint').textContent = can ? '!' : '';
  renderResearchWidget();
  if ($('#rtree').hidden) return;
  const { ALL, P } = treeLayout();
  fitTree(false);
  const st = new Map(ALL.map((t) => [t.id, nodeState(t)]));
  if (!pickTech || st.get(pickTech) === 'hidden') {
    const first = ALL.find((t) => st.get(t.id) === 'run') || ALL.find((t) => st.get(t.id) === 'open');
    pickTech = first ? first.id : null;
  }
  const sig = `${state.techs.join(',')}|${state.phase}|${state.res ? state.res.id : ''}|${pickTech}`;
  if (sig !== treeSig) {
    const fogSig = `${state.techs.join(',')}|${state.phase}`;
    const refog = !treeSig || treeSig.split('|').slice(0, 2).join('|') !== fogSig;
    treeSig = sig;
    const pos = (t) => P.get(t.id);
    const svg = [];
    for (const t of ALL) {
      const s0 = st.get(t.id), c = laneOf(t).color;
      const reqs = t.req.length ? t.req.map((r) => T[r]) : [null];
      for (const p of reqs) {
        const ps = p ? st.get(p.id) : 'done';
        const [x1, y1] = p ? pos(p) : [0, 0], [x2, y2] = pos(t);
        if (s0 === 'hidden') {
          if (ps !== 'done') continue; // amorce : un lien qui part dans le brouillard
          svg.push(`<path class="rl stub" d="${curve(x1, y1, x1 + (x2 - x1) * 0.45, y1 + (y2 - y1) * 0.45)}" style="--c:${c}"/>`);
          continue;
        }
        if (ps === 'hidden') continue;
        svg.push(`<path class="rl ${ps === 'done' ? 'on' : ''}" d="${curve(x1, y1, x2, y2)}" style="--c:${c}"/>`);
      }
    }
    // Catégories : une ligne chacune, nom à gauche, fines séparations (sous le brouillard là où rien n'est connu).
    const Lb = treeLayout();
    let names = '';
    Lb.rows.forEach((r, k) => {
      if (k) svg.unshift(`<line class="rsep" x1="${TR.X0 - 150}" y1="${r.y0}" x2="${Lb.x1}" y2="${r.y0}"/>`);
      if (ALL.some((t) => !t.sys && t.lane === r.lane && st.get(t.id) !== 'hidden')) {
        names += `<div class="rt-lane band" style="left:${TR.X0 - 64}px;top:${r.cy - 9}px;--c:${LANES[r.lane].color}">${LANES[r.lane].name}</div>`;
      }
      // Catégorie du système : son nom au-dessus de sa première recherche (couleur de la catégorie).
      for (const sl of r.sysLanes) {
        const ts = ALL.filter((t) => t.sys && t.lane === sl && st.get(t.id) !== 'hidden');
        if (!ts.length) continue;
        const first = ts.reduce((a, b) => (pos(a)[0] < pos(b)[0] || (pos(a)[0] === pos(b)[0] && pos(a)[1] < pos(b)[1]) ? a : b));
        const [x, y] = pos(first);
        names += `<div class="rt-lane sysname" style="left:${x}px;top:${y - 48}px;--c:${SYS_LANES[sl].color}">${SYS_LANES[sl].name}</div>`;
      }
    });
    const nodes = ALL.filter((t) => st.get(t.id) !== 'hidden').map((t) => {
      const [x, y] = pos(t), s0 = st.get(t.id), seen = s0 === 'seen';
      return `<div class="rn ${s0}${t.id === pickTech ? ' pick' : ''}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${laneOf(t).color}">
        <div class="ri">${seen ? '?' : t.icon}</div><div class="rx"><div class="rnm">${seen ? 'Inconnue' : t.name}</div><div class="rst"></div></div></div>`;
    }).join('');
    const world = $('#rt-world');
    world.innerHTML = `<svg class="rt-links" style="overflow:visible">${svg.join('')}</svg>${names}
      <div class="rt-core"><b>✺</b><span>Antimatière</span></div>${nodes}`;
    // Trous dans le brouillard et limites de promenade : ce qui est acquis, disponible ou entrevu.
    fogHoles = [{ x: 0, y: 0, r: 190 }];
    const vis = [[0, 0]];
    for (const t of ALL) {
      const s0 = st.get(t.id), [x, y] = pos(t);
      if (s0 === 'hidden') continue;
      vis.push([x, y]);
      fogHoles.push({ x, y, r: s0 === 'done' ? 135 : s0 === 'seen' ? 66 : 88 });
    }
    treeBounds = { x0: Math.min(...vis.map((p) => p[0])), x1: Math.max(...vis.map((p) => p[0])), y0: Math.min(...vis.map((p) => p[1])), y1: Math.max(...vis.map((p) => p[1])) };
    startFog();
  }
  applyTreeView();
  for (const n of $('#rt-world').querySelectorAll('.rn')) {
    const t = T[n.dataset.id], s0 = st.get(t.id);
    const txt = s0 === 'done' ? '✓' : s0 === 'run' ? `${Math.floor(researchProgress() * 100)} %` : s0 === 'seen' ? '' : pr(t.cost);
    const el = n.querySelector('.rst');
    if (el.textContent !== txt) el.textContent = txt;
    n.classList.toggle('poor', s0 === 'open' && state.rp < t.cost);
  }
  renderCard(st);
}

// Carte de la recherche choisie : nom, coût, durée, prérequis, lancement.
function renderCard(st) {
  const el = $('#rt-card');
  const t = pickTech && T[pickTech];
  if (!t) { if (cardSig !== 'none') { el.innerHTML = '<div class="rc-empty">Cliquez une recherche pour voir sa carte.</div>'; cardSig = 'none'; } return; }
  const s0 = st.get(t.id), L = laneOf(t), seen = s0 === 'seen';
  const runOther = state.res && state.res.id !== t.id;
  const phaseLock = gatePhase(t) > state.phase;
  const sig = `${t.id}|${s0}|${runOther}|${phaseLock}|${state.techs.length}|${state.rq.join(',')}`;
  if (sig !== cardSig) {
    cardSig = sig;
    const what = t.unlock ? `<div class="rc-un">Débloque : <b>${BUILDINGS.find((b) => b.id === t.unlock).name}</b></div>` : '';
    const d = doctrine();
    const doc = t.effect && t.effect.doctrine && d && d.id !== t.id ? `<div class="rc-warn">Remplacerait la doctrine en place : ${d.name}.</div>` : '';
    const reqs = t.req.map((r) => `<span class="${hasTech(r) ? 'ok' : 'no'}">${hasTech(r) ? '✓' : '✕'} ${nodeState(T[r]) === 'hidden' ? 'Recherche inconnue' : T[r].name}</span>`).join('');
    let act = '';
    if (s0 === 'done') act = '<div class="rc-done">✓ Recherche acquise</div>';
    else if (s0 === 'run') act = `<div class="rc-run"><div class="rc-bar"><i></i></div><div class="rc-left"></div><button data-act="cancel">Annuler (points rendus)</button></div>`;
    else if (phaseLock) act = `<div class="rc-lock">Disponible en phase ${PHASES[gatePhase(t)].num}</div>`;
    else if (seen) act = '<div class="rc-lock">Prérequis manquant</div>';
    else if (runOther && state.rq.includes(t.id)) act = `<div class="rc-run"><div class="rc-left">Dans la file d'attente (${state.rq.indexOf(t.id) + 1}/${queueMax()})</div><button data-act="unqueue">Retirer de la file</button></div>`;
    else if (runOther && queueMax() && state.rq.length < queueMax()) act = `<button class="rc-go" data-act="queue"><span>Ajouter à la file (${state.rq.length}/${queueMax()})</span><b></b></button>`;
    else if (runOther) act = `<div class="rc-lock">Une recherche est déjà en cours : ${T[state.res.id].name}${queueMax() ? ' · file pleine' : ''}</div>`;
    else act = '<button class="rc-go" data-act="go"><span>Lancer la recherche</span><b></b></button>';
    el.innerHTML = `<div class="rc-k" style="color:${L.color}">${L.name} · ${{ done: 'acquise', run: 'en cours', open: 'disponible', seen: 'entrevue' }[s0]}</div>
      <div class="rc-h" style="--c:${L.color}"><div class="ri">${seen ? '?' : t.icon}</div><div class="rc-n">${seen ? 'Recherche inconnue' : t.name}</div></div>
      ${seen ? '<div class="rc-d">Ses prérequis ne sont pas encore tous acquis : on ne sait pas encore ce qu\'elle apporte.</div>' : `<div class="rc-d">${t.desc}</div>${what}${doc}`}
      <div class="rc-g"><div><span>Coût</span><b>${pr(t.cost)}</b></div><div><span>Durée</span><b>${dur(researchTime(t) / researchSpeed())}</b></div></div>
      ${reqs ? `<div class="rc-r"><span class="rc-rk">Prérequis</span>${reqs}</div>` : ''}
      ${act}`;
  }
  const go = el.querySelector('.rc-go');
  if (go) { go.classList.toggle('no', state.rp < t.cost); go.querySelector('b').textContent = pr(t.cost); }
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
    Sfx.unlock(true);
    toast(`<b>Recherche terminée</b><br>${t.name}${t.unlock ? ` : ${BUILDINGS.find((b) => b.id === t.unlock).name} débloqué.` : '.'}`, 7);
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
    .map((b) => `<span class="buff">${b.name} · ${Math.ceil((b.until - now) / 1000)} s</span>`).join('');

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
    const gateT = p.gate && T[p.gate];
    const net = netRate(), eta = net > 0 ? Math.max(0, (p.mass - state.am) / net) : 0;
    const etaS = eta < 120 ? Math.ceil(eta) + ' s' : eta < 7200 ? Math.ceil(eta / 60) + ' min' : (eta / 3600).toFixed(1).replace('.', ',') + ' h';
    boss.hidden = false;
    boss.classList.toggle('gated', !!gateT);
    if (gateT) {
      $('#boss-title').textContent = `Phase ${p.num} · ${p.name}`;
      $('#boss-num').textContent = '';
      $('#boss-fill').style.width = '0';
      $('#boss-sub').textContent = `Prochaine étape inconnue : recherchez « ${gateT.name} »`;
      boss.classList.remove('ready');
    } else {
      $('#boss-title').textContent = p.lastPlayable ? `Phase ${p.num} · masse critique du germe` : `Phase ${p.num} · masse critique vers ${p.next}`;
      $('#boss-num').textContent = `${fmt(Math.min(state.am, p.mass))} / ${fmt(p.mass)} AM`;
      $('#boss-fill').style.width = `${(p.progress * 100).toFixed(3)}%`;
      $('#boss-sub').textContent = p.ready ? `Prête : le passage consommera ${fmt(p.mass)} AM du stock` : net > 0 ? `Atteinte dans ${etaS} au rythme actuel` : 'Production à l\'arrêt';
      boss.classList.toggle('ready', p.ready);
    }
    $('#expand').hidden = !p.ready;
    $('#expand').textContent = `${p.cta} · −${fmt(p.mass)} AM`;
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
  announceResearch();
  renderHud();
  renderTree();
  renderList();
  checkUnlocks();
  if (tipFor && document.body.contains(tipFor) && tipFor.dataset.id) showTip(tipFor);
  else if (tipFor) hideTip();
}

export function setTab() { listSig = ''; hideTip(); refresh(true); }

// ---------- Pop-up ----------

const queue = [];
function checkUnlocks() {
  for (const b of BUILDINGS) {
    if (!state.seen.includes(b.id) && revealed(b)) {
      state.seen.push(b.id);
      // Une méthode de planète ne se présente qu'une fois, sur la première planète où elle apparaît.
      if (b.planet) {
        if (state.seen.includes(`k:${b.kind}`)) continue;
        state.seen.push(`k:${b.kind}`);
      }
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

export function toast(html, secs = 6) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), secs * 1000);
  setTimeout(() => t.remove(), secs * 1000 + 600);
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
    toast('<b>Astéroïde capturé</b><br>Noyau riche en antiprotons piégés : production ×7 pendant 45 s.');
  } else {
    const g = Math.max(13, Math.min(state.am * 0.15, rate() * 900) + 13) * k;
    state.am += g; state.total += g;
    const rp = Math.max(5, rpRate() * 120) * k;
    state.rp += rp; state.rpTotal += rp;
    toast(manual
      ? `<b>Astéroïde capturé</b><br>Minerai raffiné : +${am(g)} et +${pr(rp)}.`
      : `<b>Interception automatique</b><br>Les capteurs ont détourné l'astéroïde : +${am(g)} et +${pr(rp)}.`);
    if (x != null) floatText(x, y, g);
  }
  save();
}

export function asteroidAlert() { Sfx.anomaly(); }

export function offlineReport(r) {
  if (r && r.secs > 60 && r.gain > 0) {
    toast(`<b>Pendant votre absence</b><br>${duration(r.secs)} de production : +${am(r.gain)}.`, 9);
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
  if (liveStep != null && k !== liveStep && now - lastTickAt > 55) { Sfx.counterStep(0.6 + 0.4 * sp, sp); lastTickAt = now; }
  liveStep = k;
}

// ---------- Anomalies du ciel (à attraper) ----------
// Toutes les deux à quatre minutes, une lueur apparaît quelque part à l'écran ; un clic dessus donne un bonus.
// Leur nature change avec l'échelle atteinte.
const EVENTS = [
  [{ name: 'Rayon cosmique', c: '#9fd8ff' }, { name: 'Sursaut gamma', c: '#e8dcff' }],
  [{ name: 'Éruption solaire', c: '#ffcf7a' }, { name: 'Comète', c: '#bff4ff' }],
  [{ name: 'Fluctuation du vide', c: '#c6a8ff' }, { name: 'Écho du germe', c: '#8fe3d0' }],
];
let evNext = Date.now() + 90e3, evEl = null;
function evDelay() { return (120 + Math.random() * 120) * 1000 * (hasEffect('veille') ? 0.5 : 1); }
function spawnEvent() {
  const kinds = EVENTS[Math.min(2, state.phase)], k = kinds[Math.floor(Math.random() * kinds.length)];
  const el = document.createElement('button');
  el.className = 'skyev';
  el.style.setProperty('--c', k.c);
  el.title = k.name;
  el.innerHTML = `<i></i><span>${k.name}</span>`;
  const W = window.innerWidth, H = window.innerHeight;
  el.style.left = `${120 + Math.random() * (W * 0.55)}px`;
  el.style.top = `${140 + Math.random() * (H - 300)}px`;
  document.body.appendChild(el);
  Sfx.anomaly();
  const life = hasEffect('veille') ? 18000 : 12000;
  const t = setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 600); evEl = null; }, life);
  el.addEventListener('click', (e) => {
    clearTimeout(t); el.remove(); evEl = null;
    state.events = (state.events || 0) + 1;
    eventReward(k, e.clientX, e.clientY);
  });
  evEl = el;
}
function eventReward(k, x, y) {
  Sfx.capture();
  const r = Math.random(), rr = rate();
  if (r < 0.35 && rr > 0) { addBuff('prod', 5, 60, `${k.name} · production ×5`); toast(`<b>${k.name}</b><br>Production ×5 pendant 60 s.`); }
  else if (r < 0.55) { addBuff('click', 25, 20, `${k.name} · tirs ×25`); toast(`<b>${k.name}</b><br>Chaque tir manuel rapporte ×25 pendant 20 s : cliquez la planète !`); }
  else if (r < 0.75 && state.res) {
    const cut = state.res.left * 0.35; state.res.left -= cut;
    toast(`<b>${k.name}</b><br>Une intuition soudaine : la recherche en cours avance de ${dur(cut / researchSpeed())}.`);
  } else {
    const g = Math.max(20, Math.min(state.am * 0.12, rr * 600) + 20);
    state.am += g; state.total += g;
    const rp = Math.max(5, rpRate() * 90); state.rp += rp; state.rpTotal += rp;
    toast(`<b>${k.name}</b><br>Énergie captée : +${am(g)} et +${pr(rp)}.`);
    floatText(x, y, g);
  }
  save();
}
function tickEvents() {
  if (evEl || document.hidden || !$('#modal').hidden || !$('#rtree').hidden) { if (!evEl) evNext = Math.max(evNext, Date.now() + 5000); return; }
  if (Date.now() >= evNext) { spawnEvent(); evNext = Date.now() + evDelay(); }
}

// ---------- Hauts faits ----------
let featSig = '';
function renderFeats() {
  const w = $('#feats');
  $('#feat-n').textContent = `${state.ach.length}/${FEATS.length}`;
  if (w.hidden) return;
  const sig = state.ach.join(',');
  if (sig === featSig) return;
  featSig = sig;
  const cats = [...new Set(FEATS.map((f) => f.cat))];
  $('#ft-sum').innerHTML = `<b>${state.ach.length}</b> sur ${FEATS.length} · bonus de production <b>+${state.ach.length} %</b>`;
  $('#ft-list').innerHTML = cats.map((c) => `<div class="ft-c">${c}</div><div class="ft-g">${FEATS.filter((f) => f.cat === c).map((f) => {
    const on = state.ach.includes(f.id);
    return `<div class="ft ${on ? 'on' : ''}" title="${on || !f.secret ? f.desc : 'Haut fait secret'}"><i>${on ? '★' : f.secret ? '?' : '☆'}</i><div><b>${on || !f.secret ? f.name : 'Secret'}</b><span>${on || !f.secret ? f.desc : 'À découvrir en jouant.'}</span></div></div>`;
  }).join('')}</div>`).join('');
}
let featAt = 0;
function tickFeats() {
  if (Date.now() - featAt < 1000) return;
  featAt = Date.now();
  const got = checkFeats();
  if (got.length) {
    invalidate();
    if (got.length <= 2) for (const f of got) toast(`<b>★ Haut fait : ${f.name}</b><br>${f.desc} Production +1 %.`, 7);
    else toast(`<b>★ ${got.length} hauts faits obtenus</b><br>${got.map((f) => f.name).join(' · ')}<br>Production +${got.length} %.`, 9);
    Sfx.unlock(true);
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
