// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, TECHS, LANES } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, nextTier, buyUpgrade, tierOf,
  phaseInfo, expand, addBuff, reset, save, DEV, T, techStatus, research, hasEffect,
} from './game.js';
import { duration, fmt, am, pr, unitOf } from './format.js';
import * as Sfx from './audio.js';
import * as Music from './music.js';

const $ = (s) => document.querySelector(s);
let qty = 1, tab = 0, listSig = '';
let cb = {};

export function init(callbacks) {
  cb = callbacks;
  $('#version').textContent = `v${VERSION}`;
  // Réglage du son (bas par défaut, mémorisé).
  const pr = Sfx.getPrefs();
  $('#vol').value = Math.round(pr.vol * 100);
  $('#mute').classList.toggle('off', pr.muted);
  $('#vol').addEventListener('input', (e) => {
    const v = e.target.value / 100;
    Sfx.setVolume(v); Sfx.setMuted(false); Music.setVolume(v); Music.setMuted(false);
    $('#mute').classList.remove('off');
  });
  $('#mute').addEventListener('click', () => {
    const m = !$('#mute').classList.contains('off');
    Sfx.setMuted(m); Music.setMuted(m);
    $('#mute').classList.toggle('off', m);
  });

  $('#qty').addEventListener('click', (e) => {
    const q = e.target.dataset.q;
    if (!q) return;
    qty = Number(q);
    Sfx.tick();
    document.querySelectorAll('#qty button').forEach((b) => b.classList.toggle('on', b === e.target));
    refresh(true);
  });
  $('#tabs').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    tab = Number(t.dataset.t);
    Sfx.tick();
    refresh(true);
  });
  $('#blist').addEventListener('click', (e) => {
    const tb = e.target.closest('.tier');
    if (tb) {
      if (tb.dataset.up && buyUpgrade(tb.dataset.up)) { Sfx.upgrade(); refresh(true); showTip(tb); }
      return;
    }
    const row = e.target.closest('.bld');
    if (row && row.dataset.tree) { toggleTree(true); return; }
    if (row && !row.classList.contains('unknown') && buy(row.dataset.id, qty)) {
      Sfx.buy(BUILDINGS.findIndex((b) => b.id === row.dataset.id));
      refresh(true); showTip(row);
    }
  });
  // Arbre technologique.
  $('#tree-btn').addEventListener('click', () => toggleTree());
  $('#tr-close').addEventListener('click', () => toggleTree(false));
  window.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 't' || e.key === 'T') toggleTree();
    else if (e.key === 'Escape' && !$('#tree').hidden) toggleTree(false);
  });
  $('#tr-grid').addEventListener('click', (e) => {
    const n = e.target.closest('.tn');
    if (n && research(n.dataset.id)) { Sfx.upgrade(); treeSig = ''; refresh(true); }
  });
  $('#tr-grid').addEventListener('mouseover', (e) => {
    const n = e.target.closest('.tn');
    if (n) treeDetail(T[n.dataset.id]);
  });
  window.addEventListener('resize', () => { treeSig = ''; });
  $('#views').addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v) cb.onView(v);
  });
  $('#expand').addEventListener('click', () => {
    if (expand()) { cb.onExpand(); refresh(true); }
  });
  $('#more').addEventListener('click', (e) => { e.stopPropagation(); $('#more-menu').hidden = !$('#more-menu').hidden; });
  window.addEventListener('click', () => { $('#more-menu').hidden = true; });
  $('#reset').addEventListener('click', () => {
    if (confirm('Effacer complètement la partie ?')) { reset(); location.reload(); }
  });
  $('#modal').addEventListener('click', (e) => { if (e.target.closest('.cta')) closeModal(); });
  window.addEventListener('keydown', (e) => { if (!$('#modal').hidden && (e.key === 'Enter' || e.key === 'Escape')) closeModal(); });

  // Infobulles sur le panneau.
  for (const zone of ['#blist']) {
    $(zone).addEventListener('mouseover', (e) => {
      const t = e.target.closest('.tier[data-up]') || e.target.closest('[data-id]');
      if (t) showTip(t);
    });
    $(zone).addEventListener('mouseleave', hideTip);
  }
  // Une partie reprise ne rejoue pas les pop-up des méthodes déjà en service.
  for (const b of BUILDINGS) if (state.owned[b.id] > 0 && !state.seen.includes(b.id)) state.seen.push(b.id);
  refresh(true);
}

// ---------- Méthodes de production ----------

// Une méthode est révélée quand on approche de son prix (ou si c'est la première de sa phase).
function revealed(b) {
  if (b.phase > state.phase) return false;
  if (b.tech) return T[b.tech] && state.techs.includes(b.tech);
  const first = BUILDINGS.find((x) => x.phase === b.phase) === b;
  return first || state.owned[b.id] > 0 || state.total >= b.cost * 0.4;
}

function visibleBuildings() {
  const out = [];
  for (const b of BUILDINGS.filter((x) => x.phase === tab && x.phase <= state.phase)) {
    if (revealed(b)) out.push({ b, known: true });
    else { out.push({ b, known: false }); break; }
  }
  return out;
}

const pips = (n) => `<span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

function renderList() {
  const vis = visibleBuildings();
  const sig = `${tab}|${qty}|${vis.map((v) => v.b.id + v.known).join(',')}`;
  if (sig !== listSig) {
    listSig = sig;
    $('#blist').innerHTML = vis.map(({ b, known }) => known
      ? `<div class="bld" data-id="${b.id}" style="--c:${b.color}">
           <div class="hex"><span>${b.icon}</span></div>
           <div class="info">
             <div class="name">${b.name}</div>
             <div class="sub"></div>
             <div class="cost"></div>
           </div>
           <div class="count"></div>
           <button class="tier"></button>
         </div>`
      : b.tech
        ? `<div class="bld unknown" data-tree="1"><div class="hex"><span>⟁</span></div><div class="info"><div class="name">Méthode inconnue</div>
           <div class="sub">À rechercher : ${T[b.tech].name}</div><div class="cost">Arbre technologique · ${pr(T[b.tech].cost)}</div></div><div class="count"></div></div>`
        : `<div class="bld unknown"><div class="hex"><span>?</span></div><div class="info"><div class="name">Méthode inconnue</div>
           <div class="sub">Recherche en cours</div><div class="cost">${am(b.cost)}</div></div><div class="count"></div></div>`).join('');
  }
  for (const row of document.querySelectorAll('#blist .bld[data-id]')) {
    const b = B[row.dataset.id];
    const c = costOf(b, qty);
    const n = state.owned[b.id];
    row.querySelector('.cost').textContent = `${qty > 1 ? `Acheter ${qty} : ` : 'Acheter : '}${am(c)}`;
    row.querySelector('.count').textContent = n || '';
    const sub = `${pips(tierOf(b.id))}<span>${n ? `Produit ${fmt(prodEach(b.id) * n)} ${unitOf(b)}/s` : 'Aucune unité'}</span>`;
    const s = row.querySelector('.sub');
    if (s.dataset.sig !== sub) { s.innerHTML = sub; s.dataset.sig = sub; }
    row.classList.toggle('poor', state.am < c);
    // Palier suivant, acheté en points de recherche directement depuis la carte.
    const nt = nextTier(b.id), tb = row.querySelector('.tier');
    let html = '', cls = 'tier', up = '';
    if (nt && nt.ready) {
      up = nt.u.id;
      html = `▲ Palier ${nt.u.badge} · ${pr(nt.u.cost)}`;
      cls += state.rp < nt.u.cost ? ' poor' : ' ok';
    } else if (nt && n > 0) {
      const need = [1, 5, 25, 50, 100][nt.u.tier - 1];
      html = `Palier ${nt.u.badge} à ${need}`;
      cls += ' wait';
    } else cls += ' none';
    if (tb.dataset.sig !== html + cls) { tb.innerHTML = html; tb.className = cls; tb.dataset.up = up; tb.dataset.sig = html + cls; }
  }
}

function renderTabs() {
  const html = PHASES.map((p, i) => `<button data-t="${i}" class="${i === tab ? 'on' : ''}" ${i > state.phase ? 'disabled' : ''}>
    <b>${p.num}</b>${i > state.phase ? 'Verrouillé' : p.name}</button>`).join('');
  if ($('#tabs').dataset.sig !== html) { $('#tabs').innerHTML = html; $('#tabs').dataset.sig = html; }
}

// ---------- Arbre technologique ----------

let treeSig = '';
function toggleTree(on) {
  const t = $('#tree');
  t.hidden = on === undefined ? !t.hidden : !on;
  $('#tree-btn').classList.toggle('on', !t.hidden);
  Sfx.tick();
  hideTip();
  treeSig = '';
  if (!t.hidden) { renderTree(); treeDetail(null); }
}

const statusText = (t, st) => st === 'done' ? '✓'
  : (t.phase || 0) > state.phase ? `Phase ${PHASES[t.phase].num}` : pr(t.cost);

function renderTree() {
  // Indication sur le bouton : une technologie est recherchable.
  const can = TECHS.filter((t) => techStatus(t) === 'open' && state.rp >= t.cost).length;
  $('#tree-btn').classList.toggle('ready', can > 0);
  $('#tree-hint').textContent = can ? String(can) : '';
  if ($('#tree').hidden) return;
  $('#tr-rp').innerHTML = `⟁ ${fmt(state.rp)}<span class="per">PR · +${fmt(rpRate())}/s</span>`;
  const g = $('#tr-grid');
  const W = g.clientWidth, H = g.clientHeight;
  const cx = W / 2, cy = H / 2;
  // Ovale : on profite de la largeur de l'écran. r est normalisé (0 au centre, 1 au bord).
  // Vue de dessus : un vrai cercle.
  const rx = Math.min(W / 2 - 200, H / 2 - 66), ry = rx;
  const R1 = 0.27, step = (1 - R1) / 4, Rmax = 1;
  const nL = LANES.length, sector = (Math.PI * 2) / nL;
  const laneAng = (i) => -Math.PI / 2 + sector / 2 + i * sector; // branches gauche/droite : là où il y a de la place
  const polar = (t) => [R1 + t.col * step, laneAng(t.lane)];
  const xy = ([r, a]) => [cx + r * rx * Math.cos(a), cy + r * ry * Math.sin(a)];
  // Décalage dans la branche : perpendiculaire au rayon, en pixels (écart constant entre voisins).
  const offv = (t) => {
    const a = laneAng(t.lane), o = (t.off || 0) * 100;
    return [-Math.sin(a) * o, Math.cos(a) * o];
  };
  const pos0 = (t) => { const [x, y] = xy(polar(t)), [ox, oy] = offv(t); return [x + ox, y + oy]; };
  // Petite relaxation : deux étiquettes qui se chevauchent glissent le long de leur anneau.
  const P = new Map(TECHS.map((t) => [t.id, pos0(t)]));
  const BW = 108, BH = 66;
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < TECHS.length; i++) for (let j = i + 1; j < TECHS.length; j++) {
      const a = P.get(TECHS[i].id), b = P.get(TECHS[j].id);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const ox = BW - Math.abs(dx), oy = BH - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      for (const [p, sgn] of [[a, -1], [b, 1]]) {
        // direction tangentielle (perpendiculaire au rayon), orientée pour écarter les deux nœuds
        const rx0 = p[0] - cx, ry0 = p[1] - cy, l = Math.hypot(rx0, ry0) || 1;
        let tx = -ry0 / l, ty = rx0 / l;
        if ((tx * dx + ty * dy) * sgn < 0) { tx = -tx; ty = -ty; }
        const k = Math.min(ox, oy) * 0.25 + 0.5;
        const nx = p[0] + tx * k, ny = p[1] + ty * k, nl = Math.hypot(nx - cx, ny - cy);
        p[0] = cx + (nx - cx) * (l / nl); p[1] = cy + (ny - cy) * (l / nl); // on reste sur l'anneau
      }
    }
    if (!moved) break;
  }
  const pos = (t) => P.get(t.id);
  const sig = `${W}x${H}|${state.techs.join(',')}|${state.phase}`;
  if (sig !== treeSig) {
    treeSig = sig;
    const svg = [];
    // Anneaux et séparations des branches, très discrets.
    for (let k = 0; k <= 4; k++) svg.push(`<ellipse class="ring" cx="${cx}" cy="${cy}" rx="${(R1 + k * step) * rx}" ry="${(R1 + k * step) * ry}"/>`);
    for (let i = 0; i < nL; i++) {
      const a = laneAng(i) + sector / 2;
      const [x1, y1] = xy([R1 * 0.6, a]), [x2, y2] = xy([Rmax + 0.06, a]);
      svg.push(`<line class="sep" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    }
    // Liens : du centre vers les racines, puis de chaque prérequis vers sa technologie.
    const link = (ta, tb, cls) => {
      const [x1, y1] = ta ? pos(ta) : [cx, cy], [x2, y2] = pos(tb);
      // Point de contrôle : à mi-rayon, pour des courbes qui suivent la forme circulaire.
      const pa = ta ? polar(ta) : [0, polar(tb)[1]], pb = polar(tb);
      let a1 = pa[1], a2 = pb[1];
      if (a2 - a1 > Math.PI) a1 += Math.PI * 2; else if (a1 - a2 > Math.PI) a2 += Math.PI * 2;
      const [mx, my] = xy([(pa[0] + pb[0]) / 2, (a1 + a2) / 2]);
      const oa = ta ? offv(ta) : [0, 0], ob = offv(tb);
      svg.push(`<path class="${cls}" d="M${x1},${y1} Q${mx + (oa[0] + ob[0]) / 2},${my + (oa[1] + ob[1]) / 2} ${x2},${y2}"/>`);
    };
    for (const t of TECHS) {
      const st = techStatus(t);
      const cls = st === 'done' ? 'done' : st === 'open' ? 'open' : '';
      if (!t.req.length) link(null, t, cls);
      for (const r of t.req) link(T[r], t, cls);
    }
    const names = LANES.map((l, i) => {
      let [x, y] = xy([Rmax + 0.17, laneAng(i)]);
      if (Math.abs(Math.sin(laneAng(i))) > 0.5) x += Math.sign(Math.cos(laneAng(i))) * 95; // à l'écart des nœuds
      y = Math.max(16, Math.min(H - 16, y));
      return `<div class="lane-name" style="left:${x}px;top:${y}px;--c:${l.color}">${l.name}</div>`;
    }).join('');
    g.innerHTML = `<svg id="tr-links">${svg.join('')}</svg>` + names
      + `<div class="tr-core" style="left:${cx}px;top:${cy}px"><b>◈</b><span>Antimatière</span></div>`
      + TECHS.map((t) => {
        const [x, y] = pos(t);
        return `<div class="tn ${techStatus(t)}" data-id="${t.id}" style="left:${x}px;top:${y}px;--c:${t.color}">
          <div class="hx">${t.icon}</div><div class="tx"><div class="nm">${t.name}</div><div class="st"></div></div></div>`;
      }).join('');
  }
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
  $('#tr-detail').innerHTML = t
    ? `<b>${t.name}</b><span class="lane-tag" style="color:${LANES[t.lane].color}">${LANES[t.lane].name}</span> ${t.desc} ${what(t)}
       <span style="color:var(--mute)">${pr(t.cost)}${t.req.length ? ` · Prérequis : ${t.req.map((r) => T[r].name).join(', ')}` : ''}</span>`
    : 'Les technologies se paient en points de recherche (⟁ PR), produits par la base de recherche lunaire. Chacune débloque une méthode de production ou un effet permanent.';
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
  tip.style.left = `${shop.left - tip.offsetWidth - 12}px`;
  tip.style.top = `${y}px`;
}
function hideTip() { tipFor = null; $('#tooltip').style.display = 'none'; }

// ---------- Compteur et objectif ----------

function renderHud() {
  $('#am').textContent = fmt(state.am, true);
  const r = rate();
  $('#rate').textContent = `+${fmt(r)} par seconde`;
  const rr = rpRate();
  $('#rp').hidden = state.rp <= 0 && rr <= 0;
  $('#rp-v').textContent = fmt(state.rp);
  $('#rp-r').textContent = `+${fmt(rr)} par seconde`;
  const now = Date.now();
  $('#buffs').innerHTML = state.buffs.filter((b) => b.until > now)
    .map((b) => `<span class="buff">${b.name} · ${Math.ceil((b.until - now) / 1000)} s</span>`).join('');

  const p = phaseInfo();
  const goal = $('#goal');
  $('#goal-pct').textContent = `${(p.progress * 100).toFixed(1).replace('.', ',')} %`;
  if (p.ready && p.lastPlayable) {
    goal.className = 'frame done';
    $('#goal-title').textContent = 'Objectif atteint';
    $('#goal-label').textContent = `Assez d'antimatière pour ${p.next}. La suite arrive dans la prochaine version.`;
    $('#goal-fill').style.width = '100%';
    $('#goal-num').textContent = '';
    $('#expand').hidden = true;
  } else {
    goal.className = `frame${p.ready ? ' ready' : ''}`;
    $('#goal-title').textContent = `Phase ${p.num} · ${p.name}`;
    $('#goal-label').textContent = p.ready ? `${cap(p.next)} est à portée` : `Objectif : atteindre ${p.next}`;
    $('#goal-fill').style.width = `${(p.progress * 100).toFixed(2)}%`;
    $('#goal-num').textContent = `Il faut produire ${fmt(p.goal)} AM/s · actuellement ${fmt(p.rate)} AM/s`;
    $('#expand').hidden = !p.ready;
    $('#expand').textContent = p.cta;
  }
  document.querySelectorAll('#views button').forEach((b) => {
    const i = b.dataset.v === 'system' ? 1 : 0;
    b.hidden = i > state.phase;
    b.classList.toggle('on', b.dataset.v === state.view);
  });
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function refresh() {
  renderHud();
  renderTree();
  renderTabs();
  renderList();
  checkUnlocks();
  if (tipFor && document.body.contains(tipFor)) showTip(tipFor);
  else if (tipFor) hideTip();
}

export function setTab(t) { tab = t; refresh(true); }

// ---------- Pop-up ----------

const queue = [];
function checkUnlocks() {
  for (const b of BUILDINGS) {
    if (!state.seen.includes(b.id) && revealed(b)) {
      state.seen.push(b.id);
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
  if (b.phase !== tab) { tab = b.phase; listSig = ''; }
  openModal(b.color, `
    <div class="m-kick">Nouvelle méthode de production</div>
    <div class="hex"><span>${b.icon}</span></div>
    <div class="m-name">${b.name}</div>
    <div class="m-sub">Phase ${p.num} · ${p.name}</div>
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
