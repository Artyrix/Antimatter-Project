// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, ROMAN, TECHS, LANES, SYS_TECHS, SYS_LANES, PLANETS, PTYPES } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, nextTier, buyUpgrade, tierOf,
  phaseInfo, expand, netRate, researchTime, researchSpeed, researchProgress, cancelResearch, addBuff, reset, save, DEV, T, techStatus, research, hasEffect, hasTech,
  PL, colonized, canColonizeType, colonize, planetRate, homeRate, doctrine,
} from './game.js';
import { duration, fmt, am, pr, unitOf, fmtLive, liveDecimals } from './format.js';
import * as Sfx from './audio.js';
import { makeFloat } from './float.js';
import * as Music from './music.js';

const $ = (s) => document.querySelector(s);
let qty = 1, listSig = '';
let sel = null; // méthode affichée dans le détail de la fenêtre de production
let shopTab = 'm'; // onglet de la fenêtre de production en vue système : méthodes ou planètes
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

  makeFloat($('#shop'), 'shop');
  $('#ptabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-pt]');
    if (!t) return;
    shopTab = t.dataset.pt; Sfx.tick(); listSig = ''; refresh(true);
  });
  $('#tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (t) { Sfx.tick(); cb.onView(t.dataset.go); }
  });
  $('#blist').addEventListener('click', (e) => {
    const col = e.target.closest('[data-col]');
    if (col) {
      if (colonize(col.dataset.col)) { Sfx.unlock(true); banner(PL[col.dataset.col].name, 'Colonie fondée'); listSig = ''; refresh(true); save(); }
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { Sfx.tick(); cb.onView(go.dataset.go); return; }
    if (e.target.closest('[data-tree]')) { toggleTree(true); return; }
    const row = e.target.closest('.prow');
    if (row && row.dataset.tree) { toggleTree(true); return; }
    if (row && row.dataset.id && sel !== row.dataset.id) { sel = row.dataset.id; Sfx.tick(); detSig = ''; refresh(true); }
  });
  // Détail : construire (×1, ×10, ×100) et palier suivant.
  $('#pdet').addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q && sel && buy(sel, +q.dataset.q)) {
      Sfx.buy(BUILDINGS.findIndex((b) => b.id === sel)); refresh(true); return;
    }
    const up = e.target.closest('[data-up]');
    if (up && buyUpgrade(up.dataset.up)) { Sfx.upgrade(); detSig = ''; refresh(true); return; }
    if (e.target.closest('[data-tree]')) toggleTree(true);
  });
  // Arbre de recherche : fenêtre libre. Échap ou un clic ailleurs la ferme.
  $('#tree-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleTree(); });
  makeFloat($('#rt-cardw'), 'rtcard');
  $('#rt-cardx').addEventListener('click', () => { $('#rt-cardw').hidden = true; Sfx.tick(); });
  makeFloat($('#rwid'), 'rwid', { at: 'left' });
  $('#rwid').addEventListener('click', (e) => { if (e.target.closest('.fw-body')) toggleTree(true); });
  window.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 't' || e.key === 'T') toggleTree();
    else if (e.key === 'Escape' && !$('#rtree').hidden) toggleTree(false);
  });
  window.addEventListener('pointerdown', (e) => {
    if ($('#rtree').hidden || !$('#modal').hidden) return;
    if (e.target.closest('#rtree, #tree-btn, #rwid, #opts, #scene, #rail')) return;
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
    const z0 = treeView.z, z1 = Math.max(0.3, Math.min(1.6, z0 * Math.exp(-e.deltaY * 0.0015)));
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
    cardSig = ''; treeSig = ''; refresh(true);
  });
  window.addEventListener('resize', () => { treeView = null; });
  $('#views').addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v) cb.onView(v);
  });
  $('#expand').addEventListener('click', () => {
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

// ---------- Méthodes de production ----------

// Où l'on est : Berceau en phase I, puis le système, une planète, ou Berceau achevé.
function ctx() {
  if (state.phase < 1) return { kind: 'home' };
  if (state.view === 'system' || state.view === 'porte' || state.view === 'sun' || state.view === 'galaxie') return { kind: 'system' };
  if (PL[state.view]) return { kind: 'planet', p: PL[state.view] };
  return { kind: 'origin' };
}

// Une méthode est révélée quand on approche de son prix (ou si c'est la première de sa phase).
function revealed(b) {
  if (b.phase > state.phase) return false;
  if (b.planet) return colonized(b.planet) && (b.ki === 0 || hasTech(b.tech));
  if (b.tech) return T[b.tech] && state.techs.includes(b.tech);
  const first = BUILDINGS.find((x) => x.phase === b.phase) === b;
  return first || state.owned[b.id] > 0 || state.total >= b.cost * 0.4;
}

function visibleBuildings(c) {
  const out = [];
  const list = c.kind === 'home' ? BUILDINGS.filter((x) => x.phase === 0)
    : c.kind === 'system' ? BUILDINGS.filter((x) => x.phase >= 1 && x.phase <= state.phase && !x.planet).sort((a, b) => b.phase - a.phase)
      : c.kind === 'planet' && colonized(c.p.id) ? BUILDINGS.filter((x) => x.planet === c.p.id) : [];
  for (const b of list) {
    if (revealed(b)) out.push({ b, known: true });
    else { out.push({ b, known: false }); break; }
  }
  return out;
}

const pips = (n) => `<span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

// Cartes de planètes (vue système) et carte de colonisation (planète pas encore colonisée).
function planetCard(p) {
  const T0 = PTYPES[p.type];
  const on = colonized(p.id);
  return `<div class="pl ${on ? 'on' : ''}" data-go="${p.id}" style="--c:${T0.color}">
    <div class="pl-dot"></div><div class="pl-i"><div class="pl-n">${p.name}</div><div class="pl-t">${T0.name}</div></div>
    <div class="pl-s" data-pl="${p.id}"></div></div>`;
}
function planetStatus(p) {
  if (colonized(p.id)) return `<b>${fmt(planetRate(p.id))} AM/s</b>`;
  if (!canColonizeType(p.type)) return `<em>À rechercher</em>`;
  return `<span class="${state.am < p.col ? 'red' : ''}">${am(p.col)}</span>`;
}
function colonyCard(p) {
  const T0 = PTYPES[p.type], tech = T[`x-${p.type}`];
  const can = canColonizeType(p.type);
  return `<div class="colo" style="--c:${T0.color}">
    <div class="colo-k">${T0.name}</div>
    <p>${T0.desc}</p>
    <div class="colo-m">Méthodes : ${T0.kinds.map((k) => `<span>${k.icon} ${k.name}</span>`).join('')}</div>
    ${can ? `<button class="colo-b" data-col="${p.id}">Coloniser ${p.name} · <span class="colo-c"></span></button>`
      : `<button class="colo-b off" data-tree="1">À rechercher d'abord : ${tech.name} · ${pr(tech.cost)}</button>`}
  </div>`;
}
function originCard() {
  return `<div class="colo" style="--c:#8fd8e8"><div class="colo-k">Monde d'origine</div>
    <p>Berceau et sa Lune sont achevés : toutes leurs méthodes continuent de produire, mais l'expansion se joue désormais dans le système.</p>
    <div class="colo-r">Production de Berceau : <b id="home-rate"></b></div>
    <button class="colo-b" data-go="system">Retour au système</button></div>`;
}

function renderCtx(c) {
  let html = '';
  if (c.kind === 'system') html = `<div class="ctx-t"><b>${state.phase >= 2 ? 'III' : 'II'}</b>Système solaire</div><div class="ctx-s">Cliquez une planète sur la carte ou ci-dessous pour vous y rendre.</div>`;
  else if (c.kind === 'planet') {
    const T0 = PTYPES[c.p.type];
    html = `<button class="back" data-go="system">◂ Système</button><div class="ctx-t" style="color:${T0.color}">${c.p.name}</div>
      <div class="ctx-s">${T0.name}${colonized(c.p.id) ? ' · colonisée' : ''}</div>`;
  } else if (c.kind === 'origin') html = `<button class="back" data-go="system">◂ Système</button><div class="ctx-t">Berceau</div><div class="ctx-s">Monde d'origine</div>`;
  const el = $('#tabs');
  if (el.dataset.sig !== html) { el.innerHTML = html; el.dataset.sig = html; el.hidden = !html; }
}

let detSig = '';
// Part de chaque méthode dans la production d'antimatière (toutes méthodes confondues).
function shares() {
  const out = [];
  let sum = 0;
  for (const b of BUILDINGS) {
    const n = state.owned[b.id];
    if (!n || b.res === 'rp') continue;
    const v = prodEach(b.id) * n;
    if (v > 0) { out.push({ b, v }); sum += v; }
  }
  return { out: out.sort((a, b) => b.v - a.v), sum };
}
// Quelque chose à faire sur cette méthode : achat possible ou palier disponible.
function actionable(b) {
  if (state.am >= costOf(b, 1)) return true;
  const nt = nextTier(b.id);
  return !!(nt && nt.ready && state.rp >= nt.u.cost);
}

function renderList() {
  const c = ctx();
  renderCtx(c);
  const vis = visibleBuildings(c);
  const known = vis.filter((v) => v.known).map((v) => v.b);
  if (!known.some((b) => b.id === sel)) { sel = known.length ? known[0].id : null; detSig = ''; }
  const sys = c.kind === 'system';
  const planetsTab = sys && shopTab === 'p';
  const tail = c.kind === 'planet' && !colonized(c.p.id) ? colonyCard(c.p) : c.kind === 'origin' ? originCard() : '';
  const extra = sys ? 'sys' : c.kind === 'planet' && !colonized(c.p.id) ? `colo-${c.p.id}-${canColonizeType(c.p.type)}` : c.kind;
  const sig = `${extra}|${state.view}|${shopTab}|${vis.map((v) => v.b.id + v.known).join(',')}`;
  if (sig !== listSig) {
    listSig = sig; detSig = '';
    $('#ptabs').hidden = !sys;
    document.querySelectorAll('#ptabs button').forEach((b) => b.classList.toggle('on', b.dataset.pt === shopTab));
    const full = planetsTab || (!known.length && tail);
    $('#pwrap').classList.toggle('full', !!full);
    $('#pdet').hidden = !!full;
    if (planetsTab) {
      $('#blist').innerHTML = `${PLANETS.map(planetCard).join('')}
        <div class="pl on" data-go="planet" style="--c:#8fd8e8"><div class="pl-dot"></div><div class="pl-i"><div class="pl-n">Berceau</div>
        <div class="pl-t">Monde d'origine</div></div><div class="pl-s" id="pl-home"></div></div>`;
    } else {
      $('#blist').innerHTML = vis.map(({ b, known: k }) => k
        ? `<div class="prow" data-id="${b.id}" style="--c:${b.color}"><div class="ic">${b.icon}</div>
             <div class="pr-i"><div class="n">${b.name}</div><div class="s"></div></div><div class="k"></div><i class="dot"></i></div>`
        : `<div class="prow unk" ${b.tech ? 'data-tree="1"' : ''}><div class="ic">?</div>
             <div class="pr-i"><div class="n">Méthode inconnue</div><div class="s">${b.tech ? `Recherche : ${T[b.tech].name}` : `Vers ${am(b.cost)}`}</div></div></div>`).join('') + (known.length ? '' : tail);
    }
  }
  // Résumé : production totale et part de chaque méthode.
  const sh = shares();
  $('#psum-v').innerHTML = `+${fmt(netRate())}<i>AM/s</i>`;
  const barSig = sh.out.map((x) => `${x.b.id}:${Math.round((x.v / sh.sum) * 200)}`).join(',');
  const bar = $('#psum-bar');
  if (bar.dataset.sig !== barSig) {
    bar.dataset.sig = barSig;
    const top = sh.out.slice(0, 6), rest = sh.out.slice(6).reduce((a, x) => a + x.v, 0);
    bar.innerHTML = top.map((x) => `<i style="flex:${x.v / sh.sum};background:${x.b.color}" title="${x.b.name} · ${Math.round((x.v / sh.sum) * 100)} %"></i>`).join('')
      + (rest > 0 ? `<i style="flex:${rest / sh.sum};background:#4a4660" title="Autres méthodes · ${Math.round((rest / sh.sum) * 100)} %"></i>` : '');
  }
  // Lignes : part de production, nombre possédé, signal d'action.
  for (const row of document.querySelectorAll('#blist .prow[data-id]')) {
    const b = B[row.dataset.id], n = state.owned[b.id] || 0;
    row.classList.toggle('on', b.id === sel);
    row.querySelector('.k').textContent = n || '';
    const share = sh.out.find((x) => x.b === b);
    const txt = b.res === 'rp' ? (n ? `+${fmt(prodEach(b.id) * n)} PR/s · recherche` : 'Recherche')
      : share ? `${Math.max(1, Math.round((share.v / sh.sum) * 100))} % de la production` : 'Pas encore construite';
    const s = row.querySelector('.s'); if (s.textContent !== txt) s.textContent = txt;
    row.classList.toggle('act', actionable(b));
  }
  for (const el of document.querySelectorAll('#blist [data-pl]')) {
    const h = planetStatus(PL[el.dataset.pl]);
    if (el.dataset.sig !== h) { el.innerHTML = h; el.dataset.sig = h; }
  }
  const ph = $('#pl-home') || $('#home-rate');
  if (ph) ph.innerHTML = `<b>${fmt(homeRate())} AM/s</b>`;
  const cc = $('#shop .colo-c');
  if (cc) { const p = PL[state.view]; cc.textContent = am(p.col); cc.parentElement.classList.toggle('poor', state.am < p.col); }
  renderDetail(sh);
}

// Détail de la méthode choisie : ce qu'elle fait, ce qu'elle rapporte, construire, paliers.
function renderDetail(sh) {
  const det = $('#pdet');
  if (det.hidden) return;
  if (!sel) { if (detSig !== 'none') { det.innerHTML = '<div class="pd-empty">Aucune méthode disponible ici pour l\'instant.</div>'; detSig = 'none'; } return; }
  const b = B[sel], n = state.owned[b.id] || 0, tier = tierOf(b.id), nt = nextTier(b.id);
  const sig = `${sel}|${tier}|${nt ? nt.u.id + nt.ready : ''}`;
  if (sig !== detSig) {
    detSig = sig;
    const tierName = tier ? `Palier ${ROMAN[tier - 1]} · ${b.tiers[tier - 1][0]}` : 'Palier de base';
    const tl = ['I', 'II', 'III', 'IV', 'V'].map((_, i) => `<i class="${i < tier ? 'd' : nt && i === tier ? 'nx' : ''}"></i>`).join('');
    let tierBox;
    if (!nt) tierBox = '<div class="tup done"><div><div class="a">Tous les paliers sont acquis</div></div></div>';
    else if (nt.ready) tierBox = `<div class="tup"><div><div class="a">${nt.u.badge} · ${nt.u.name}</div><div class="b">${nt.u.desc}</div></div><button data-up="${nt.u.id}"></button></div>`;
    else {
      const need = TIERS_N[tier];
      tierBox = `<div class="tup off"><div><div class="a">${nt.u.badge} · ${nt.u.name}</div><div class="b">Se débloque à ${need} ${need > 1 ? b.units : b.unit} (vous en avez ${'<span class="pd-n"></span>'}).</div></div></div>`;
    }
    det.innerHTML = `
      <div class="pd-h" style="--c:${b.color}"><div class="ic">${b.icon}</div><div><div class="n">${b.name}</div><div class="t">${tierName}</div></div></div>
      <div class="pd-desc">${b.desc}</div>
      <div class="pd-stats"><div><span>${cap(b.units)}</span><b class="pd-n"></b></div><div><span>Par ${b.unit}</span><b class="pd-each"></b></div><div><span>Total</span><b class="pd-tot"></b></div></div>
      <div><div class="pd-k">Construire</div><div class="pd-buy">${[1, 10, 100].map((q) => `<button data-q="${q}"><span>×${q}</span><b></b><i></i></button>`).join('')}</div></div>
      <div><div class="pd-k">Paliers <em>chacun double la ${b.res === 'rp' ? 'recherche' : 'production'}</em></div><div class="pd-tiers">${tl}</div>${tierBox}</div>
`;
  }
  const u = unitOf(b), each = prodEach(b.id);
  for (const el of det.querySelectorAll('.pd-n')) el.textContent = n;
  det.querySelector('.pd-each').textContent = `${fmt(each)} ${u}/s`;
  det.querySelector('.pd-tot').textContent = `${fmt(each * n)} ${u}/s`;
  for (const bt of det.querySelectorAll('[data-q]')) {
    const c = costOf(b, +bt.dataset.q), ok = state.am >= c;
    bt.querySelector('b').textContent = am(c).replace(' AM', '');
    bt.className = ok ? 'ok' : 'no';
    bt.querySelector('i').style.width = ok ? '0' : `${Math.min(100, (state.am / c) * 100).toFixed(1)}%`;
  }
  const ub = det.querySelector('[data-up]');
  if (ub) { const uu = U[ub.dataset.up]; ub.textContent = pr(uu.cost); ub.classList.toggle('no', state.rp < uu.cost); }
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
  Sfx.tick();
  hideTip();
  treeSig = ''; cardSig = '';
  if (open) { treeView = null; $('#rt-cardw').hidden = false; renderTree(); }
}

// Rangé par catégorie, en lignes : une ligne par domaine de Berceau, de gauche à droite selon l'avancée.
// Les branches du système prolongent, à droite de la séparation « Système solaire », la ligne du domaine
// dont elles partent. L'ordre des lignes met côte à côte les domaines qui dépendent l'un de l'autre.
const BANDS = [
  { lane: 0, h: 180, sys: [[0, 0]] },              // Optique → Ardentes
  { lane: 1, h: 290, sys: [[2, -75], [3, 75]] },   // Magnétisme → Gazeuses, Glacées
  { lane: 2, h: 200, sys: [[4, 0]] },              // Particules → Étoile
  { lane: 4, h: 200, sys: [[5, 0]] },              // Lune → Logistique
  { lane: 3, h: 180, sys: [[1, 0]] },              // Astéroïdes → Rocheuses
];
const TR = { X0: 340, CW: 205, SYS: 5.5, SPREAD: 100 };
let LAYOUT = null;
function treeLayout() {
  if (LAYOUT) return LAYOUT;
  const ALL = [...TECHS, ...SYS_TECHS];
  const P = new Map();
  const total = BANDS.reduce((a, b) => a + b.h, 0);
  let y = -total / 2;
  const bandY = new Map(), sysY = new Map(), bands = [];
  for (const b of BANDS) {
    const cy = y + b.h / 2;
    bandY.set(b.lane, cy);
    for (const [sl, dy] of b.sys) sysY.set(sl, cy + dy);
    bands.push({ ...b, y0: y, y1: y + b.h, cy });
    y += b.h;
  }
  const xSys = TR.X0 + TR.SYS * TR.CW;
  for (const t of ALL) {
    const x = t.sys ? xSys + 60 + t.col * TR.CW : TR.X0 + t.col * TR.CW;
    const cy = t.sys ? sysY.get(t.lane) : bandY.get(t.lane);
    const sub = t.sys && BANDS.some((b) => b.sys.length > 1 && b.sys.some(([l]) => l === t.lane)) ? 0.62 : 1;
    P.set(t.id, [x, cy + (t.off || 0) * TR.SPREAD * sub]);
  }
  // Deux recherches à la même place : on les écarte verticalement.
  for (let it = 0; it < 40; it++) for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < ALL.length; j++) {
    const a = P.get(ALL[i].id), b = P.get(ALL[j].id);
    if (Math.abs(a[0] - b[0]) < 150 && Math.abs(a[1] - b[1]) < 84) {
      const d = (84 - Math.abs(a[1] - b[1])) / 2, sg = a[1] <= b[1] ? 1 : -1;
      a[1] -= d * sg; b[1] += d * sg;
    }
  }
  const xs = [...P.values()].map((p) => p[0]);
  LAYOUT = { ALL, P, bands, xSys, x1: Math.max(...xs) + 140, y0: -total / 2, y1: total / 2 };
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
  const z = Math.max(0.78, Math.min(1.15, (W - RAIL) / (x1 - x0), H / (y1 - y0))); // jamais trop petit pour être lu
  // Trop large : on cale le centre à gauche (on découvre la suite en glissant vers la droite).
  const fitsX = (x1 - x0) * z <= W - RAIL;
  treeView = { x: fitsX ? RAIL + (W - RAIL) / 2 - ((x0 + x1) / 2) * z : RAIL + 20 - x0 * z, y: H / 2 - ((y0 + y1) / 2) * z, z };
}
function applyTreeView() {
  const w = $('#rt-world');
  if (w && treeView) w.style.transform = `translate(${treeView.x}px, ${treeView.y}px) scale(${treeView.z})`;
}

// Brouillard : nébuleuse sombre, percée autour de ce qui est connu (calculée une fois par changement).
const FOG_STEP = 7;
let FOG_B = null; // { x, y, w, h } : rectangle du monde couvert par le brouillard // demi-taille du monde couvert, pixels du monde par pixel de brouillard
let fogNoise = null;
function drawFog(canvas, holes) {
  const B = FOG_B, NX = Math.round(B.w / FOG_STEP), NY = Math.round(B.h / FOG_STEP);
  canvas.width = NX; canvas.height = NY;
  if (!fogNoise || fogNoise.length !== NX * NY) {
    const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v; };
    fogNoise = new Float32Array(NX * NY);
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      let s0 = 0, a = 0.5, fx = (x * FOG_STEP) / 150, fy = (y * FOG_STEP) / 150;
      for (let o = 0; o < 5; o++) { s0 += a * vn(fx, fy); fx *= 2.03; fy *= 2.03; a *= 0.5; }
      fogNoise[y * NX + x] = s0;
    }
  }
  const clear = new Float32Array(NX * NY);
  for (const h of holes) {
    const cx = (h.x - B.x) / FOG_STEP, cy = (h.y - B.y) / FOG_STEP, R = (h.r * 1.6) / FOG_STEP;
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(NY, Math.ceil(cy + R)); y++) {
      for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(NX, Math.ceil(cx + R)); x++) {
        const d = (Math.hypot(x - cx, y - cy) * FOG_STEP) / h.r;
        const c = 1 - Math.max(0, (d - 0.55) / 1.05);
        if (c > clear[y * NX + x]) clear[y * NX + x] = c;
      }
    }
  }
  const g = canvas.getContext('2d'), img = g.createImageData(NX, NY), D = img.data;
  for (let i = 0; i < NX * NY; i++) {
    const n = fogNoise[i], edge = Math.max(0, Math.min(1, clear[i] * 1.25 - (n - 0.5) * 0.7));
    D[i * 4] = 10 + 22 * n; D[i * 4 + 1] = 9 + 14 * n; D[i * 4 + 2] = 22 + 30 * n; D[i * 4 + 3] = (1 - edge) * (0.9 + 0.1 * n) * 255;
  }
  g.putImageData(img, 0, 0);
}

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
          svg.push(`<line class="rl stub" x1="${x1}" y1="${y1}" x2="${x1 + (x2 - x1) * 0.42}" y2="${y1 + (y2 - y1) * 0.42}" style="--c:${c}"/>`);
          continue;
        }
        if (ps === 'hidden') continue;
        svg.push(`<line class="rl ${ps === 'done' ? 'on' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="--c:${c}"/>`);
      }
    }
    // Catégories : bandes horizontales, nom à gauche ; noms des branches du système au début de leur ligne.
    const Lb = treeLayout();
    const seenLane = (sys, l) => ALL.some((t) => !!t.sys === sys && t.lane === l && st.get(t.id) !== 'hidden');
    let names = '';
    Lb.bands.forEach((b, k) => {
      if (k) svg.unshift(`<line class="rsep" x1="${TR.X0 - 120}" y1="${b.y0}" x2="${Lb.x1}" y2="${b.y0}"/>`);
      if (seenLane(false, b.lane)) names += `<div class="rt-lane band" style="left:${TR.X0 - 78}px;top:${b.cy - 9}px;--c:${LANES[b.lane].color}">${LANES[b.lane].name}</div>`;
      for (const [sl] of b.sys) {
        if (!seenLane(true, sl)) continue;
        const ts = ALL.filter((t) => t.sys && t.lane === sl).map((t) => pos(t));
        const yy = Math.min(...ts.map((p) => p[1]));
        names += `<div class="rt-lane" style="left:${Lb.xSys + 60}px;top:${yy - 52}px;--c:${SYS_LANES[sl].color}">${SYS_LANES[sl].name}</div>`;
      }
    });
    svg.unshift(`<line class="rsep sys" x1="${Lb.xSys - 40}" y1="${Lb.y0}" x2="${Lb.xSys - 40}" y2="${Lb.y1}"/>`);
    if (state.phase >= 1 || ALL.some((t) => t.sys && st.get(t.id) !== 'hidden')) names += `<div class="rt-zone" style="left:${Lb.xSys - 40}px;top:${Lb.y1 + 14}px">Système solaire →</div>`;
    const nodes = ALL.filter((t) => st.get(t.id) !== 'hidden').map((t) => {
      const [x, y] = pos(t), s0 = st.get(t.id), seen = s0 === 'seen';
      return `<div class="rn ${s0}${t.id === pickTech ? ' pick' : ''}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${laneOf(t).color}">
        <div class="ri">${seen ? '?' : t.icon}</div><div class="rx"><div class="rnm">${seen ? 'Inconnue' : t.name}</div><div class="rst"></div></div></div>`;
    }).join('');
    const world = $('#rt-world');
    let fog = world.querySelector('canvas');
    world.innerHTML = `<svg class="rt-links" style="overflow:visible">${svg.join('')}</svg>${names}
      <div class="rt-core"><b>✺</b><span>Antimatière</span></div>${nodes}`;
    if (!fog || refog) {
      fog = document.createElement('canvas');
      const holes = [{ x: 0, y: 0, r: 190 }];
      for (const t of ALL) {
        const s0 = st.get(t.id), [x, y] = pos(t);
        if (s0 === 'done') holes.push({ x, y, r: 135 });
        else if (s0 === 'open' || s0 === 'run') holes.push({ x, y, r: 85 });
        else if (s0 === 'seen') holes.push({ x, y, r: 62 });
      }
      const Lf = treeLayout();
      FOG_B = { x: -500, y: Lf.y0 - 500, w: Lf.x1 + 1000, h: Lf.y1 - Lf.y0 + 1000 };
      drawFog(fog, holes);
    }
    fog.className = 'rt-fog';
    fog.style.cssText = `left:${FOG_B.x}px;top:${FOG_B.y}px;width:${FOG_B.w}px;height:${FOG_B.h}px`;
    world.insertBefore(fog, world.querySelector('.rt-lane') || world.querySelector('.rt-core'));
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
  const sig = `${t.id}|${s0}|${runOther}|${phaseLock}|${state.techs.length}`;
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
    else if (runOther) act = `<div class="rc-lock">Une recherche est déjà en cours : ${T[state.res.id].name}</div>`;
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

// Jauge de la recherche en cours, sur la vue principale (fenêtre déplaçable).
function renderResearchWidget() {
  const w = $('#rwid');
  w.hidden = !state.res; // seulement pendant une recherche
  if (w.hidden) return;
  $('#rw-rp').textContent = `${fmt(state.rp)} PR`;
  const r = state.res;
  w.classList.toggle('idle', !r);
  if (r) {
    const t = T[r.id];
    const n = `<span style="color:${laneOf(t).color}">${t.icon}</span> ${t.name}`;
    if ($('#rw-name').dataset.sig !== n) { $('#rw-name').innerHTML = n; $('#rw-name').dataset.sig = n; }
    $('#rw-bar i').style.width = `${(researchProgress() * 100).toFixed(1)}%`;
    $('#rw-time').textContent = `${Math.floor(researchProgress() * 100)} % · reste ${dur(r.left / researchSpeed())}`;
  } else {
    const n = 'Aucune recherche en cours';
    if ($('#rw-name').dataset.sig !== n) { $('#rw-name').textContent = n; $('#rw-name').dataset.sig = n; }
    $('#rw-bar i').style.width = '0';
    $('#rw-time').textContent = 'Ouvrir l\'arbre : clic ici ou touche T';
  }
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
  const shop = $('#shop').getBoundingClientRect();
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

  const p = phaseInfo();
  const goal = $('#goal');
  $('#goal-pct').textContent = `${(p.progress * 100).toFixed(1).replace('.', ',')} %`;
  if (p.lastPlayable && state.wormOpen) {
    goal.className = 'frame done';
    const inGal = state.phase > 2;
    $('#goal-title').textContent = inGal ? `Phase ${p.num} · ${p.name}` : 'Trou de ver ouvert';
    $('#goal-label').textContent = inGal ? 'Votre système n\'est plus qu\'un point parmi des centaines de milliards d\'étoiles. Les méthodes galactiques arrivent dans la prochaine version.' : 'L\'autre côté est là : traversez pour découvrir la galaxie.';
    $('#goal-fill').style.width = '100%';
    $('#goal-num').textContent = '';
    $('#inject').hidden = true;
    $('#expand').hidden = inGal;
    $('#expand').textContent = 'Traverser le trou de ver';
  } else {
    goal.className = `frame${p.ready ? ' ready' : ''}`;
    $('#goal-title').textContent = `Phase ${p.num} · ${p.name}`;
    $('#inject').hidden = true;
    const gateT = p.gate && T[p.gate];
    // Passer la phase consomme la masse critique, prise sur le stock d'antimatière.
    $('#goal-label').textContent = gateT
      ? `Prochaine étape inconnue : recherchez « ${gateT.name} » (${laneOf(gateT).name})`
      : p.lastPlayable
        ? (p.ready ? 'Masse critique en stock : faites imploser le germe' : 'Le germe grossit avec votre stock d\'antimatière')
        : p.ready ? `Masse critique en stock : ${p.next} est à portée` : `Accumulez la masse critique pour atteindre ${p.next}`;
    $('#goal-fill').style.width = `${(p.progress * 100).toFixed(2)}%`;
    const net = netRate(), eta = net > 0 ? Math.max(0, (p.mass - state.am) / net) : 0;
    const etaS = eta < 120 ? Math.ceil(eta) + ' s' : eta < 7200 ? Math.ceil(eta / 60) + ' min' : Math.ceil(eta / 3600) + ' h';
    $('#goal-num').innerHTML = (gateT ? '' : `Stock : ${fmt(Math.min(state.am, p.mass))} / ${fmt(p.mass)} AM · ${p.ready ? 'prêt' : net > 0 ? `atteint dans ${etaS}` : 'production à l\'arrêt'}`)
      + (p.up > 0 ? `${gateT ? '' : '<br>'}Entretien des phases : −${fmt(p.up)} AM/s` : '');
    // Barre de masse critique, en haut, visible partout (seulement quand la prochaine étape est connue).
    const boss = $('#boss');
    boss.hidden = !!gateT;
    if (!boss.hidden) {
      $('#boss-title').textContent = p.lastPlayable ? 'Masse critique du germe' : `Masse critique · vers ${p.next}`;
      $('#boss-num').textContent = `${fmt(Math.min(state.am, p.mass))} / ${fmt(p.mass)} AM`;
      $('#boss-fill').style.width = `${(p.progress * 100).toFixed(3)}%`;
      $('#boss-sub').textContent = p.ready ? `Prête : le passage consommera ${fmt(p.mass)} AM du stock` : net > 0 ? `Atteinte dans ${etaS} au rythme actuel` : 'Production à l\'arrêt';
      boss.classList.toggle('ready', p.ready);
    }
    $('#expand').hidden = !p.ready;
    $('#expand').textContent = `${p.cta} · −${fmt(p.mass)} AM`;
  }
  // Phase I : Planète et Lune ; phase II : le système seul, la planète visitée en fil d'Ariane.
  document.querySelectorAll('#views button').forEach((b) => {
    const v = b.dataset.v;
    b.hidden = v === 'galaxie' ? state.phase < 3 : v === 'porte' ? state.phase < 2 : v === 'system' || v === 'sun' ? state.phase < 1 : false;
    b.classList.toggle('on', v === state.view || (v === 'system' && (PL[state.view] || false) !== false));
  });
  const crumb = state.phase >= 1 && state.view !== 'system' ? (PL[state.view] ? PL[state.view].name : state.view === 'moon' ? 'Lune' : state.view === 'porte' ? 'Trou de ver' : state.view === 'sun' ? 'Soleil' : state.view === 'galaxie' ? 'Galaxie' : 'Berceau') : '';
  if ($('#crumb').textContent !== crumb) $('#crumb').textContent = crumb;
  $('#crumb').hidden = !crumb;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// Nombre court pour le menu de gauche : 1,12 M, 3,4 Md…
function short(n) {
  const u = [[1e12, 'B'], [1e9, 'Md'], [1e6, 'M'], [1e4, 'k']];
  for (const [v, l] of u) if (n >= v) return `${(n / v).toLocaleString('fr-FR', { maximumFractionDigits: n / v < 10 ? 2 : n / v < 100 ? 1 : 0 })} ${l}`;
  return fmt(n);
}

export function refresh() {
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
