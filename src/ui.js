// Interface : compteur, panneau de production, objectif de phase, pop-up, anomalies, messages.
import { BUILDINGS, PHASES, VERSION, TECHS, LANES } from './data.js';
import {
  state, B, U, rate, rpRate, prodEach, clickValue, costOf, buy, upgradesAvailable, buyUpgrade, tierOf,
  phaseInfo, expand, addBuff, reset, save, DEV, T, techStatus, research, hasEffect,
} from './game.js';
import { duration, fmt, am, pr, unitOf } from './format.js';
import * as Sfx from './audio.js';
import * as Music from './music.js';

const $ = (s) => document.querySelector(s);
let qty = 1, tab = 0, listSig = '', upSig = null;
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
    const row = e.target.closest('.bld');
    if (row && row.dataset.tree) { toggleTree(true); return; }
    if (row && !row.classList.contains('unknown') && buy(row.dataset.id, qty)) {
      Sfx.buy(BUILDINGS.findIndex((b) => b.id === row.dataset.id));
      refresh(true); showTip(row);
    }
  });
  $('#upgrades').addEventListener('click', (e) => {
    const t = e.target.closest('.up');
    if (t && buyUpgrade(t.dataset.id)) { Sfx.upgrade(); hideTip(); refresh(true); }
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
  $('#reset').addEventListener('click', () => {
    if (confirm('Effacer complètement la partie ?')) { reset(); location.reload(); }
  });
  $('#modal').addEventListener('click', (e) => { if (e.target.closest('.cta')) closeModal(); });
  window.addEventListener('keydown', (e) => { if (!$('#modal').hidden && (e.key === 'Enter' || e.key === 'Escape')) closeModal(); });

  // Infobulles sur le panneau.
  for (const zone of ['#blist', '#upgrades']) {
    $(zone).addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-id]');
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
    row.querySelector('.cost').textContent = am(c);
    row.querySelector('.count').textContent = n || '';
    const sub = `${pips(tierOf(b.id))}<span>${n ? `${fmt(prodEach(b.id) * n)} ${unitOf(b)}/s` : 'Hors service'}</span>`;
    const s = row.querySelector('.sub');
    if (s.dataset.sig !== sub) { s.innerHTML = sub; s.dataset.sig = sub; }
    row.classList.toggle('poor', state.am < c);
  }
}

function renderUpgrades() {
  const ups = upgradesAvailable();
  const sig = ups.map((u) => u.id).join(',');
  if (sig !== upSig) {
    upSig = sig;
    $('#upgrades').innerHTML = ups.length
      ? ups.map((u) => `<div class="up" data-id="${u.id}" style="--c:${u.color}">${u.icon}${u.badge ? `<i>${u.badge}</i>` : ''}</div>`).join('')
      : '<div class="none">Aucune recherche disponible</div>';
  }
  for (const t of document.querySelectorAll('#upgrades .up')) t.classList.toggle('poor', state.rp < U[t.dataset.id].cost);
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

const statusText = (t, st) => st === 'done' ? 'Recherchée'
  : st === 'open' ? pr(t.cost)
  : (t.phase || 0) > state.phase ? `Phase ${PHASES[t.phase].num} · ${pr(t.cost)}` : `Verrouillée · ${pr(t.cost)}`;

function renderTree() {
  // Indication sur le bouton : une technologie est recherchable.
  const can = TECHS.filter((t) => techStatus(t) === 'open' && state.rp >= t.cost).length;
  $('#tree-btn').classList.toggle('ready', can > 0);
  $('#tree-hint').textContent = can ? String(can) : '';
  if ($('#tree').hidden) return;
  $('#tr-rp').innerHTML = `⟁ ${fmt(state.rp)}<span class="per">PR · +${fmt(rpRate())}/s</span>`;
  const g = $('#tr-grid');
  const W = g.clientWidth, H = g.clientHeight;
  const LW = 130; // colonne des noms de branches
  const cols = Math.max(...TECHS.map((t) => t.col)) + 1, rows = LANES.length;
  const pos = (t) => [LW + ((t.col + 0.5) / cols) * (W - LW), ((t.lane + 0.5) / rows) * H];
  const half = Math.min(88, ((W - LW) / cols) * 0.43);
  const sig = `${W}x${H}|${state.techs.join(',')}|${state.phase}`;
  if (sig !== treeSig) {
    treeSig = sig;
    const links = [];
    for (const t of TECHS) for (const r of t.req) {
      const [x1, y1] = pos(T[r]), [x2, y2] = pos(t);
      const st = techStatus(t);
      const cls = st === 'done' ? 'done' : st === 'open' ? 'open' : '';
      const mx = (x1 + half + x2 - half) / 2;
      links.push(`<path class="${cls}" d="M${x1 + half},${y1} C${mx},${y1} ${mx},${y2} ${x2 - half},${y2}"/>`);
    }
    const lanes = LANES.map((l, i) => `<div class="lane" style="top:${(i / rows) * 100}%;height:${100 / rows}%;--c:${l.color}"><span>${l.name}</span></div>`).join('');
    g.innerHTML = lanes + `<svg id="tr-links">${links.join('')}</svg>` + TECHS.map((t) => {
      const [x, y] = pos(t);
      const st = techStatus(t);
      const un = t.unlock ? `Débloque : ${BUILDINGS.find((b) => b.id === t.unlock).name}` : 'Effet permanent';
      return `<div class="tn ${st}" data-id="${t.id}" style="left:${x}px;top:${y}px;width:${half * 2}px;--c:${t.color}">
        <div class="hx">${t.icon}</div><div><div class="nm">${t.name}</div><div class="un">${un}</div><div class="st"></div></div></div>`;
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
  $('#tr-detail').innerHTML = t
    ? `<b>${t.name}</b>${t.desc}${t.req.length ? ` <span style="color:var(--mute)">· Prérequis : ${t.req.map((r) => T[r].name).join(', ')}</span>` : ''}`
    : 'Les technologies se paient en points de recherche (⟁ PR), produits par la base de recherche lunaire. Chacune débloque une méthode de production ou un effet permanent.';
}

// ---------- Infobulle ----------

let tipFor = null;
function showTip(t) {
  if (!$('#modal').hidden) return;
  tipFor = t;
  const tip = $('#tooltip');
  if (t.classList.contains('up')) {
    const u = U[t.dataset.id];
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
  $('#rate').innerHTML = `<span class="tri">▲</span>${fmt(r)} <span class="per">AM/s</span>`;
  const rr = rpRate();
  $('#rp').hidden = state.rp <= 0 && rr <= 0;
  $('#rp').innerHTML = `<span class="sym">⟁</span>${fmt(state.rp)} <span class="per">PR</span><span class="rps">+${fmt(rr)}/s</span>`;
  const now = Date.now();
  $('#buffs').innerHTML = state.buffs.filter((b) => b.until > now)
    .map((b) => `<span class="buff">${b.name} · ${Math.ceil((b.until - now) / 1000)} s</span>`).join('');

  const p = phaseInfo();
  $('#phase-chip').innerHTML = `<em>Phase ${p.num}</em><b>${p.name}</b>`;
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
    $('#goal-title').textContent = 'Objectif de phase';
    $('#goal-label').textContent = p.ready ? `${cap(p.next)} est à portée` : `Atteindre ${p.next}`;
    $('#goal-fill').style.width = `${(p.progress * 100).toFixed(2)}%`;
    $('#goal-num').textContent = `Production ${fmt(p.rate)} AM/s sur ${fmt(p.goal)} AM/s requis`;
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
  renderUpgrades();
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
