// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, ROMAN, TECHS, LANES, SYS_TECHS, SYS_LANES, PLANETS, PTYPES } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, nextTier, buyUpgrade, tierOf,
  phaseInfo, expand, netRate, addBuff, reset, save, DEV, T, techStatus, research, hasEffect, hasTech,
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
  // Arbre technologique.
  $('#tree-btn').addEventListener('click', () => toggleTree());
  $('#tr-close').addEventListener('click', () => toggleTree(false));
  window.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 't' || e.key === 'T') toggleTree();
    else if (e.key === 'Escape' && !$('#tree').hidden) toggleTree(false);
  });
  // Arbre : glisser pour se déplacer, molette pour zoomer (autour du pointeur).
  let drag = null;
  $('#tr-grid').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vx: treeView.x, vy: treeView.y, moved: false }; });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) { treeView.x = drag.vx + dx; treeView.y = drag.vy + dy; applyTreeView(); $('#tr-grid').classList.add('dragging'); }
  });
  window.addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); $('#tr-grid').classList.remove('dragging'); });
  $('#tr-grid').addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = $('#tr-grid').getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const z0 = treeView.z, z1 = Math.max(0.35, Math.min(1.6, z0 * Math.exp(-e.deltaY * 0.0015)));
    treeView.x = mx - (mx - treeView.x) * (z1 / z0);
    treeView.y = my - (my - treeView.y) * (z1 / z0);
    treeView.z = z1;
    applyTreeView();
  }, { passive: false });
  $('#tr-fit').addEventListener('click', () => { fitTree(true); applyTreeView(); });
  $('#tr-grid').addEventListener('click', (e) => {
    if (drag && drag.moved) return;
    const n = e.target.closest('.tn');
    if (n && research(n.dataset.id)) { Sfx.upgrade(); treeSig = ''; refresh(true); }
  });
  $('#tr-grid').addEventListener('mouseover', (e) => {
    const n = e.target.closest('.tn');
    if (n) treeDetail(T[n.dataset.id]);
  });
  window.addEventListener('resize', () => { treeView = null; });
  $('#views').addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v) cb.onView(v);
  });
  $('#inj-range').addEventListener('input', (e) => { state.inject = e.target.value / 100; refresh(); });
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


// ---------- Arbre technologique ----------

let treeSig = '';
function toggleTree(on) {
  const t = $('#tree');
  t.hidden = on === undefined ? !t.hidden : !on;
  $('#tree-btn').classList.toggle('on', !t.hidden);
  document.body.classList.toggle('tree-open', !t.hidden);
  Sfx.tick();
  hideTip();
  treeSig = '';
  if (!t.hidden) { renderTree(); treeDetail(null); }
}

const statusText = (t, st) => st === 'done' ? (t.effect && t.effect.doctrine ? '✓ En place' : '✓')
  : (t.phase || 0) > state.phase ? `Phase ${PHASES[t.phase].num}` : pr(t.cost);

// Un seul arbre, vu de dessus : Berceau au centre (phase I), le système tout autour (phase II).
// On le parcourt en glissant et en zoomant (molette), comme une carte.
const RI = 380; // rayon de l'arbre de Berceau, en pixels du monde
// Derrière le brouillard : le système avant la phase II, le trou de ver avant la phase III.
const hiddenTech = (t) => t.sys && state.phase < (t.p3 ? 2 : 1);
const SYS_R0 = 1.38, SYS_STEP = 0.3, SYS_RING = 1.22; // anneaux du système, en multiples de RI
let treeView = null; // { x, y, z } : translation et zoom
function treeLayout() {
  const ALL = [...TECHS, ...SYS_TECHS];
  const nL = LANES.length, secI = (Math.PI * 2) / nL;
  const nS = SYS_LANES.length, secS = (Math.PI * 2) / nS;
  const angI = (i) => -Math.PI / 2 + secI / 2 + i * secI;
  const angS = (i) => (SYS_LANES[i].ang * Math.PI) / 180;
  const R1 = 0.27, step = (1 - R1) / 4;
  const polar = (t) => t.sys ? [SYS_R0 + t.col * SYS_STEP, angS(t.lane)] : [R1 + t.col * step, angI(t.lane)];
  const xy = ([r, a]) => [r * RI * Math.cos(a), r * RI * Math.sin(a)];
  const offv = (t) => {
    const a = polar(t)[1], o = (t.off || 0) * (t.sys ? 130 : 100);
    return [-Math.sin(a) * o, Math.cos(a) * o];
  };
  const P = new Map(ALL.map((t) => { const [x, y] = xy(polar(t)), [ox, oy] = offv(t); return [t.id, [x + ox, y + oy]]; }));
  const BW = 108, BH = 66;
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < ALL.length; j++) {
      const a = P.get(ALL[i].id), b = P.get(ALL[j].id);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const ox = BW - Math.abs(dx), oy = BH - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      for (const [p, sgn] of [[a, -1], [b, 1]]) {
        const l = Math.hypot(p[0], p[1]) || 1;
        let tx = -p[1] / l, ty = p[0] / l;
        if ((tx * dx + ty * dy) * sgn < 0) { tx = -tx; ty = -ty; }
        const k = Math.min(ox, oy) * 0.25 + 0.5;
        const nx = p[0] + tx * k, ny = p[1] + ty * k, nl = Math.hypot(nx, ny);
        p[0] = nx * (l / nl); p[1] = ny * (l / nl);
      }
    }
    if (!moved) break;
  }
  return { ALL, P, polar, xy, offv, angI, angS, secI, secS, R1, step };
}

function fitTree(force) {
  const g = $('#tr-grid');
  const W = g.clientWidth, H = g.clientHeight;
  if (treeView && !force) return;
  // Phase I : l'arbre de Berceau remplit l'écran ; ensuite on recule pour voir le système autour.
  const want = state.phase >= 1 ? (SYS_R0 + 3 * SYS_STEP + 0.25) * RI : 1.2 * RI;
  // Jamais trop petit pour être lu : on recule à la molette pour la vue d'ensemble.
  const z = Math.max(state.phase >= 1 ? 0.82 : 0.6, Math.min(1, Math.min(W, H) / 2 / want));
  treeView = { x: W / 2, y: H / 2, z };
}
function applyTreeView() {
  const w = $('#tr-world');
  if (w) w.style.transform = `translate(${treeView.x}px, ${treeView.y}px) scale(${treeView.z})`;
}

function renderTree() {
  // Indication sur le bouton : une technologie est recherchable.
  const can = [...TECHS, ...SYS_TECHS].filter((t) => techStatus(t) === 'open' && state.rp >= t.cost).length;
  $('#tree-btn').classList.toggle('ready', can > 0);
  $('#tree-hint').textContent = can ? String(can) : '';
  if ($('#tree').hidden) return;
  $('#tr-rp').innerHTML = `⟁ ${fmt(state.rp)}<span class="per">PR · +${fmt(rpRate())}/s</span>`;
  fitTree(false);
  const g = $('#tr-grid');
  const sig = `${state.techs.join(',')}|${state.phase}`;
  if (sig !== treeSig) {
    treeSig = sig;
    const L = treeLayout();
    const { ALL, P, polar, xy, angI, angS, secI, secS, R1, step } = L;
    const pos = (t) => P.get(t.id);
    const svg = [];
    const circ = (r, cls) => svg.push(`<circle class="${cls}" cx="0" cy="0" r="${r * RI}"/>`);
    for (let k = 0; k < 5; k++) circ(R1 + k * step, 'ring');
    for (let k = 0; k < (state.phase >= 2 ? 6 : 4); k++) circ(SYS_R0 + k * SYS_STEP, 'ring');
    circ(SYS_RING, 'ring frontier');
    const sep = (a, r1, r2) => {
      const [x1, y1] = xy([r1, a]), [x2, y2] = xy([r2, a]);
      svg.push(`<line class="sep" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    };
    for (let i = 0; i < LANES.length; i++) sep(angI(i) + secI / 2, R1 * 0.6, 1.06);
    const link = (ta, tb, cls) => {
      const [x2, y2] = pos(tb);
      let x1, y1, pa;
      if (ta) { [x1, y1] = pos(ta); pa = polar(ta); }
      else if (tb.sys) { pa = [SYS_RING, polar(tb)[1]]; [x1, y1] = xy(pa); }
      else { x1 = 0; y1 = 0; pa = [0, polar(tb)[1]]; }
      const pb = polar(tb);
      let a1 = pa[1], a2 = pb[1];
      if (a2 - a1 > Math.PI) a1 += Math.PI * 2; else if (a1 - a2 > Math.PI) a2 += Math.PI * 2;
      const [mx, my] = xy([(pa[0] + pb[0]) / 2, (a1 + a2) / 2]);
      svg.push(`<path class="${cls}" d="M${x1},${y1} Q${mx},${my} ${x2},${y2}"/>`);
    };
    for (const t of ALL) {
      const st = techStatus(t);
      const cls = hiddenTech(t) ? 'ghost' : st === 'done' ? 'done' : st === 'open' ? 'open' : '';
      if (!t.req.length) link(null, t, cls);
      for (const r of t.req) link(T[r], t, cls);
    }
    const lname = (l, r, a, sys) => {
      const [x, y] = xy([r, a]);
      return `<div class="lane-name${sys ? ' sys' : ''}" style="left:${x}px;top:${y}px;--c:${l.color}">${l.name}</div>`;
    };
    const names = LANES.map((l, i) => lname(l, 1.12, angI(i), false)).join('')
      + (state.phase >= 1 ? SYS_LANES.map((l, i) => lname(l, SYS_R0 + 3 * SYS_STEP + 0.22, angS(i), true)).join('') : '');
    const locked = state.phase < 1;
    // Brouillard de guerre : au-delà de ce qui est accessible, on devine qu'il y a une suite, sans la voir.
    const fogR = (locked ? SYS_RING - 0.05 : SYS_R0 + (state.phase >= 2 ? 5 : 3) * SYS_STEP + 0.32) * RI;
    const fogOut = fogR + 1.4 * RI;
    const fog = `<svg class="fog" style="left:${-fogOut}px;top:${-fogOut}px" width="${fogOut * 2}" height="${fogOut * 2}">
      <defs><filter id="fogf" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0045" numOctaves="4" seed="7"/>
        <feColorMatrix values="0 0 0 0 0.16  0 0 0 0 0.22  0 0 0 0 0.30  0 0 0 0.9 -0.28"/></filter>
      <radialGradient id="fogm" cx="50%" cy="50%" r="50%" gradientUnits="objectBoundingBox">
        <stop offset="${(fogR - 60) / fogOut}" stop-color="#fff" stop-opacity="0"/><stop offset="${(fogR + 70) / fogOut}" stop-color="#fff" stop-opacity=".9"/>
        <stop offset="${(fogR + 0.5 * RI) / fogOut}" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <mask id="fogk"><rect width="100%" height="100%" fill="url(#fogm)"/></mask></defs>
      <g mask="url(#fogk)"><circle cx="50%" cy="50%" r="50%" fill="rgb(7,12,20)" opacity=".7"/><circle cx="50%" cy="50%" r="50%" filter="url(#fogf)"/></g></svg>`;
    g.innerHTML = `<div id="tr-world">
      <svg id="tr-links" style="overflow:visible">${svg.join('')}</svg>${names}
      ${ALL.map((t) => {
        const [x, y] = pos(t);
        const hide = hiddenTech(t); // derrière le brouillard : une silhouette, rien de plus
        return hide ? `<div class="tn ghost" style="left:${x}px;top:${y}px"><div class="hx">?</div></div>` : '';
      }).join('')}
      ${fog}
      <div class="tr-frontier" style="top:${-(locked ? SYS_RING : SYS_R0 + (state.phase >= 2 ? 5 : 3) * SYS_STEP + 0.32) * RI}px">${locked ? 'Au-delà de Berceau : inconnu' : state.phase >= 2 ? 'Au-delà du trou de ver : inconnu' : 'Au-delà du système : inconnu'}</div>
      <div class="tr-core"><b>◈</b><span>Antimatière</span></div>
      ${ALL.filter((t) => !hiddenTech(t)).map((t) => {
        const [x, y] = pos(t);
        return `<div class="tn ${techStatus(t)}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${t.color}">
          <div class="hx">${t.icon}</div><div class="tx"><div class="nm">${t.name}</div><div class="st"></div></div></div>`;
      }).join('')}</div>`;
  }
  applyTreeView();
  for (const n of g.querySelectorAll('.tn')) {
    const t = T[n.dataset.id], st = techStatus(t);
    n.classList.toggle('poor', st === 'open' && state.rp < t.cost);
    const txt = statusText(t, st);
    const el = n.querySelector('.st');
    if (el.textContent !== txt) el.textContent = txt;
  }
}

function treeDetail(t) {
  const what = (x) => x.unlock ? `Débloque : ${BUILDINGS.find((b) => b.id === x.unlock).name}.` : '';
  const L = t && (t.sys ? SYS_LANES : LANES)[t.lane];
  const d = doctrine();
  const doc = t && t.effect && t.effect.doctrine && d && d.id !== t.id ? ` <span style="color:#ff9c7a">Remplacerait : ${d.name}.</span>` : '';
  $('#tr-detail').innerHTML = t
    ? `<b>${t.name}</b><span class="lane-tag" style="color:${L.color}">${L.name}</span> ${t.desc} ${what(t)}${doc}
       <span style="color:var(--mute)">${pr(t.cost)}${t.req.length ? ` · Prérequis : ${t.req.map((r) => T[r].name).join(', ')}` : ''}</span>`
    : 'Au centre, Berceau ; tout autour, le système solaire (phase II) : une branche par type de planète, terminée par une doctrine (une seule à la fois). Glissez pour vous déplacer, molette pour zoomer.';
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
    const locked = p.lastPlayable && !hasTech('w-germe');
    $('#goal-label').textContent = p.lastPlayable
      ? (locked ? 'Recherchez le germe de trou de ver (branche de l\'étoile)' : p.ready ? 'Masse critique atteinte : faites imploser le germe' : 'Injectez de l\'antimatière dans le germe')
      : p.ready ? `Masse critique atteinte : ${p.next} est à portée` : `Injectez de l'antimatière pour atteindre ${p.next}`;
    $('#goal-fill').style.width = `${(p.progress * 100).toFixed(2)}%`;
    $('#inject').hidden = locked || p.ready;
    if (document.activeElement !== $('#inj-range')) $('#inj-range').value = Math.round((state.inject || 0) * 100);
    $('#inj-val').textContent = `${Math.round((state.inject || 0) * 100)} %`;
    const eta = p.speed > 0 ? Math.ceil((1 - p.progress) / p.speed) : 0;
    const etaS = eta < 120 ? eta + ' s' : eta < 7200 ? Math.ceil(eta / 60) + ' min' : Math.ceil(eta / 3600) + ' h';
    $('#goal-num').innerHTML = `Injection : ${fmt(p.inj)} AM/s · ${p.ready ? 'masse critique atteinte' : p.speed > 0 ? `pleine dans ${etaS}` : 'à l\'arrêt'}`
      + (p.up > 0 ? `<br>Entretien des phases : −${fmt(p.up)} AM/s` : '');
    // Barre de masse critique, en haut, visible partout.
    const boss = $('#boss');
    boss.hidden = !p.canInj || (p.progress <= 0 && !(state.inject > 0));
    if (!boss.hidden) {
      $('#boss-title').textContent = p.lastPlayable ? 'Masse critique du germe' : `Masse critique · vers ${p.next}`;
      $('#boss-num').textContent = `${fmt(p.progress * p.mass)} / ${fmt(p.mass)} AM`;
      $('#boss-fill').style.width = `${(p.progress * 100).toFixed(3)}%`;
      $('#boss-sub').textContent = p.ready ? (p.lastPlayable ? 'Prête : faites imploser le germe' : 'Prête : lancez le passage') : p.inj > 0 ? `+${fmt(p.inj)} AM/s injectés · pleine dans ${etaS}` : 'Injection à l\'arrêt';
      boss.classList.toggle('ready', p.ready);
    }
    $('#expand').hidden = !p.ready || (p.lastPlayable && !hasTech('w-germe'));
    $('#expand').textContent = p.cta;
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
