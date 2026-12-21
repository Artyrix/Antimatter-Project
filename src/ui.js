// Interface : compteur, magasin, objectif de phase, anomalies, messages.
import { BUILDINGS, PHASES, VERSION } from './data.js';
import {
  state, B, U, rate, prodEach, clickValue, costOf, buy, upgradesAvailable, buyUpgrade,
  phaseInfo, expand, addBuff, reset, save, DEV,
} from './game.js';
import { duration, mass, energy, tnt } from './format.js';

const $ = (s) => document.querySelector(s);
let qty = 1, tab = 0, listSig = '', upSig = null;
let cb = {};

export function init(callbacks) {
  cb = callbacks;
  $('#version').textContent = `v${VERSION}`;

  $('#qty').addEventListener('click', (e) => {
    const q = e.target.dataset.q;
    if (!q) return;
    qty = Number(q);
    document.querySelectorAll('#qty button').forEach((b) => b.classList.toggle('on', b === e.target));
    refresh(true);
  });
  $('#tabs').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    tab = Number(t.dataset.t);
    refresh(true);
  });
  $('#blist').addEventListener('click', (e) => {
    const row = e.target.closest('.bld');
    if (row && !row.classList.contains('unknown') && buy(row.dataset.id, qty)) { refresh(true); showTip(row); }
  });
  $('#upgrades').addEventListener('click', (e) => {
    const t = e.target.closest('.up');
    if (t && buyUpgrade(t.dataset.id)) { hideTip(); refresh(true); }
  });
  $('#views').addEventListener('click', (e) => {
    const v = e.target.dataset.v;
    if (v && !e.target.disabled) cb.onView(v);
  });
  $('#expand').addEventListener('click', () => {
    if (expand()) { cb.onExpand(); refresh(true); }
  });
  $('#reset').addEventListener('click', () => {
    if (confirm('Effacer complètement la partie ?')) { reset(); location.reload(); }
  });
  $('#anomaly').addEventListener('click', clickAnomaly);

  // Infobulles sur le magasin.
  for (const zone of ['#blist', '#upgrades']) {
    $(zone).addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-id]');
      if (t) showTip(t);
    });
    $(zone).addEventListener('mouseleave', hideTip);
  }
  scheduleAnomaly(true);
  refresh(true);
}

// ---------- Magasin ----------

function visibleBuildings() {
  const list = BUILDINGS.filter((b) => b.phase === tab && b.phase <= state.phase);
  const out = [];
  for (const b of list) {
    const seen = state.owned[b.id] > 0 || state.total >= b.cost * 0.4 || b === list[0];
    if (seen) out.push({ b, known: true });
    else { out.push({ b, known: false }); break; }
  }
  return out;
}

function renderList() {
  const vis = visibleBuildings();
  const sig = `${tab}|${qty}|${vis.map((v) => v.b.id + v.known).join(',')}`;
  if (sig !== listSig) {
    listSig = sig;
    $('#blist').innerHTML = vis.map(({ b, known }) => known
      ? `<div class="bld" data-id="${b.id}" style="--c:${b.color}">
           <div class="ico">${b.icon}</div>
           <div class="info"><div class="name">${b.name}</div><div class="cost"><span></span></div></div>
           <div class="count"></div>
         </div>`
      : `<div class="bld unknown"><div class="ico">?</div><div class="info"><div class="name">???</div>
           <div class="cost"><span>${mass(b.cost)}</span></div></div><div class="count"></div></div>`).join('');
  }
  for (const row of document.querySelectorAll('#blist .bld[data-id]')) {
    const b = B[row.dataset.id];
    const c = costOf(b, qty);
    row.querySelector('.cost span').textContent = mass(c);
    row.querySelector('.count').textContent = state.owned[b.id] || '';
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
      : '<div class="none">Aucune amélioration disponible</div>';
  }
  for (const t of document.querySelectorAll('#upgrades .up')) t.classList.toggle('poor', state.am < U[t.dataset.id].cost);
}

function renderTabs() {
  const html = PHASES.map((p, i) => `<button data-t="${i}" class="${i === tab ? 'on' : ''}" ${i > state.phase ? 'disabled' : ''}>
    ${i > state.phase ? '🔒 ' : ''}${p.name}</button>`).join('');
  if ($('#tabs').dataset.sig !== html) { $('#tabs').innerHTML = html; $('#tabs').dataset.sig = html; }
}

// ---------- Infobulle ----------

let tipFor = null;
function showTip(t) {
  tipFor = t;
  const tip = $('#tooltip');
  if (t.classList.contains('up')) {
    const u = U[t.dataset.id];
    tip.innerHTML = `<div class="tt-head"><b>${u.name}</b><span class="${state.am < u.cost ? 'red' : ''}">${mass(u.cost)}</span></div>
      <div class="tt-desc">${u.desc}</div>`;
  } else {
    const b = B[t.dataset.id];
    const n = state.owned[b.id], each = prodEach(b.id), tot = each * n, r = rate();
    tip.innerHTML = `<div class="tt-head"><b>${b.name}</b><span class="${state.am < costOf(b, qty) ? 'red' : ''}">${mass(costOf(b, qty))}</span></div>
      <div class="tt-desc">${b.desc}</div>
      <div class="tt-stats">Unité : <b>${mass(each)}/s</b>${n ? `<br>${n} en service : <b>${mass(tot)}/s</b> (${r ? Math.round((tot / r) * 100) : 0} % du total)` : ''}</div>`;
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
  $('#am').textContent = mass(state.am, true);
  $('#rate').textContent = `+${mass(rate())}/s`;
  $('#energy').textContent = `${energy(state.am)} · ${tnt(state.am)} TNT`;
  const now = Date.now();
  $('#buffs').innerHTML = state.buffs.filter((b) => b.until > now)
    .map((b) => `<span class="buff">${b.name} · ${Math.ceil((b.until - now) / 1000)} s</span>`).join('');

  const p = phaseInfo();
  const goal = $('#goal');
  if (p.ready && p.lastPlayable) {
    goal.className = 'done';
    $('#goal-label').textContent = `Assez d'antimatière pour ${p.next}. La suite arrive dans la prochaine version.`;
    $('#goal-fill').style.width = '100%';
    $('#goal-num').textContent = '';
    $('#expand').hidden = true;
  } else {
    goal.className = p.ready ? 'ready' : '';
    $('#goal-label').textContent = p.ready ? `Seuil atteint : ${p.next} est à portée` : `Objectif · ${p.next}`;
    $('#goal-fill').style.width = `${(p.progress * 100).toFixed(2)}%`;
    $('#goal-num').textContent = `${mass(Math.min(state.total, p.goal))} / ${mass(p.goal)} produits`;
    $('#expand').hidden = !p.ready;
    $('#expand').textContent = p.cta;
  }
  document.querySelectorAll('#views button').forEach((b) => {
    const i = b.dataset.v === 'system' ? 1 : 0;
    b.hidden = i > state.phase;
    b.classList.toggle('on', b.dataset.v === state.view);
  });
  $('#views').hidden = state.phase < 1;
}

export function refresh(full = false) {
  renderHud();
  renderUpgrades();
  renderTabs();
  renderList();
  if (tipFor && document.body.contains(tipFor)) showTip(tipFor);
  else if (tipFor) hideTip();
}

export function setTab(t) { tab = t; refresh(true); }

// ---------- Effets ----------

export function floatText(x, y, g) {
  const f = document.createElement('div');
  f.className = 'float';
  f.textContent = `+${mass(g)}`;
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

// ---------- Anomalies (bonus à cliquer) ----------

let anomalyAt = 0, anomalyUntil = 0;
function scheduleAnomaly(first = false) {
  const [a, b] = DEV ? [5, 10] : first ? [60, 120] : [90, 210];
  anomalyAt = Date.now() + (a + Math.random() * (b - a)) * 1000;
}

export function updateAnomaly() {
  const el = $('#anomaly');
  const now = Date.now();
  if (!anomalyUntil && now >= anomalyAt) {
    const area = $('#scene').getBoundingClientRect();
    el.style.left = `${area.left + 90 + Math.random() * (area.width - 180)}px`;
    el.style.top = `${area.top + 120 + Math.random() * (area.height - 260)}px`;
    el.className = 'show';
    anomalyUntil = now + 13000;
  } else if (anomalyUntil && now >= anomalyUntil) {
    el.className = '';
    anomalyUntil = 0;
    scheduleAnomaly();
  }
}

function clickAnomaly(e) {
  if (!anomalyUntil) return;
  $('#anomaly').className = '';
  anomalyUntil = 0;
  scheduleAnomaly();
  state.anomalies++;
  if (Math.random() < 0.5 && rate() > 0) {
    addBuff('prod', 7, 45, 'Flux ×7');
    toast('<b>Rayon cosmique capturé</b><br>Gerbe de particules exploitée : production ×7 pendant 45 s.');
  } else {
    const g = Math.max(13, Math.min(state.am * 0.15, rate() * 900) + 13);
    state.am += g; state.total += g;
    toast(`<b>Antinoyau capturé</b><br>+${mass(g)} récupérés dans la gerbe.`);
    floatText(e.clientX, e.clientY, g);
  }
  save();
}

export function offlineReport(r) {
  if (r && r.secs > 60 && r.gain > 0) {
    toast(`<b>Pendant votre absence (${duration(r.secs)})</b><br>+${mass(r.gain)} d'antimatière produits.`, 9);
  }
}
export { clickValue };
