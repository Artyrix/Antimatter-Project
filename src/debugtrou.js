// Fenêtre de réglage du trou de ver (page d'essai tools/trou.html, adresse index.html?trou). Jamais chargée dans une partie normale.
const CSS = `
#dbg-trou{position:fixed;left:16px;top:16px;width:318px;max-height:calc(100vh - 32px);overflow:auto;z-index:9999;box-sizing:border-box;padding:12px 14px;background:rgba(8,10,20,.90);border:1px solid rgba(111,232,255,.28);color:#e6e3f2;font:13px/1.35 'Noto Sans','Segoe UI',system-ui,sans-serif;user-select:none}
#dbg-trou.plie>:not(header){display:none}
#dbg-trou header{display:flex;justify-content:space-between;align-items:center;font-weight:600}
#dbg-trou .etat{margin:6px 0 2px;color:#6fe8ff;font-variant-numeric:tabular-nums}
#dbg-trou section{border-top:1px solid rgba(255,255,255,.10);margin-top:9px;padding-top:8px}
#dbg-trou label{display:flex;justify-content:space-between;margin-top:5px}
#dbg-trou output{color:#6fe8ff;font-variant-numeric:tabular-nums}
#dbg-trou input[type=range]{width:100%;margin:3px 0 4px;accent-color:#6fe8ff;display:block}
#dbg-trou .r{display:flex;gap:5px;margin-top:5px}
#dbg-trou button{flex:1;padding:5px 4px;background:rgba(111,232,255,.07);border:1px solid rgba(111,232,255,.25);color:inherit;font:inherit;font-size:12px;cursor:pointer}
#dbg-trou button:hover{border-color:#6fe8ff}#dbg-trou button.on{background:rgba(111,232,255,.28);border-color:#6fe8ff}
#dbg-trou header button{flex:none;width:28px}
#dbg-trou .c{justify-content:flex-start;gap:7px;cursor:pointer}
body.trou-seul :not(.trou-garde){visibility:hidden!important}
body.trou-seul .trou-garde{visibility:visible!important}
body.trou-seul #dbg-trou,body.trou-seul #dbg-trou *{visibility:visible!important}`;

const HTML = `
<header><span>Trou de ver · réglages</span><button data-a="plie" title="Replier">–</button></header>
<div class="etat"></div>
<section>
  <label>Chargement <output id="dt-oc"></output></label><input type="range" id="dt-c" min="0" max="100" step="0.1">
  <label>Vitesse de remplissage <output id="dt-ov"></output></label><input type="range" id="dt-v" min="0.5" max="50" step="0.5">
  <div class="r"><button data-a="remplir">Remplir</button><button data-a="vider">Vider</button><button data-a="stop">Arrêter</button></div>
  <label class="c"><input type="checkbox" id="dt-auto"> Exploser tout seul à 100 %</label>
</section>
<section>
  <label>Ouverture <output id="dt-oo"></output></label><input type="range" id="dt-o" min="0" max="15.5" step="0.02">
  <div class="r"><button data-o="0">Tempête</button><button data-o="5">Implosion</button><button data-o="6.4">Silence</button></div>
  <div class="r"><button data-o="7.3">Explosion</button><button data-o="8.2">Gorge</button><button data-a="ouvert">Ouvert</button></div>
  <label>Fermeture <output id="dt-of"></output></label><input type="range" id="dt-f" min="0" max="6" step="0.02">
  <div class="r"><button data-a="ouvrir">▶ Ouvrir</button><button data-a="fermer">▶ Refermer</button></div>
</section>
<section>
  <label>Vitesse du temps <output id="dt-ot"></output></label><input type="range" id="dt-t" min="0" max="4" step="1">
  <div class="r"><button data-a="pause">Pause</button><button data-a="vue">Recentrer la vue</button></div>
  <label class="c"><input type="checkbox" id="dt-ui"> Afficher l'interface du jeu</label>
</section>`;

export function installer({ regler, vue, gate, toile }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const P = document.createElement('div'); P.id = 'dbg-trou'; P.innerHTML = HTML; document.body.append(P);
  [toile, document.querySelector('.worm-flash')].forEach((e) => e.classList.add('trou-garde')); document.body.classList.add('trou-seul');
  const $ = (s) => P.querySelector(s), TEMPS = [0.1, 0.25, 0.5, 1, 2], fr = (x, n = 1) => x.toFixed(n).replace('.', ',');
  const w = { on: true, grow: 0.4, power: 0.5, stab: 12, feed: 0.1, open: false, vitesse: 1 };
  let debit = 5, sens = 0, pause = false, temps = 1, dernier = performance.now();
  regler(w); $('#dt-c').value = 40; $('#dt-v').value = debit; $('#dt-t').value = 3;

  // Dernière étape atteinte : c'est le trou de ver lui-même qui fait foi, la fenêtre ne fait que le lire.
  const NOMS = [[0, 'Tempête'], [5, 'Implosion'], [6.4, 'Silence'], [7.3, 'Explosion'], [8.2, 'La gorge s’ouvre']];
  const lire = () => { pause = false; }, enGerme = () => gate.stage === 'germ';
  const aller = (etape, t) => { sens = 0; w.open = etape !== 'germ'; if (etape === 'collapse') w.grow = 1; gate.aller(etape, t); };
  const A = {
    plie: () => P.classList.toggle('plie'),
    remplir: () => { if (!enGerme()) aller('germ', 0); lire(); sens = 1; }, vider: () => { if (!enGerme()) aller('germ', 0); lire(); sens = -1; }, stop: () => { sens = 0; },
    ouvrir: () => { if (gate.stage === 'open') return; if (gate.stage !== 'collapse') aller('collapse', 0); lire(); },
    fermer: () => { if (enGerme()) return; if (gate.stage !== 'fermeture') aller('fermeture', 0); lire(); },
    ouvert: () => { aller('open', 0); }, pause: () => { pause = !pause; }, vue: () => vue(),
  };
  P.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.o !== undefined) { aller('collapse', +b.dataset.o); lire(); } else A[b.dataset.a](); });
  // Les touches de déplacement restent au jeu, même après avoir touché un curseur.
  P.addEventListener('change', (e) => e.target.blur());
  $('#dt-c').oninput = (e) => { if (!enGerme()) aller('germ', 0); sens = 0; w.grow = e.target.value / 100; };
  $('#dt-v').oninput = (e) => { debit = +e.target.value; };
  // Bouger un curseur d'étape met en pause sur cette image ; « Pause » ou ▶ relance.
  $('#dt-o').oninput = (e) => { pause = true; aller('collapse', Math.min(15.49, +e.target.value)); };
  $('#dt-f').oninput = (e) => { pause = true; aller('fermeture', Math.min(5.99, +e.target.value)); };
  $('#dt-t').oninput = (e) => { temps = TEMPS[+e.target.value]; };
  $('#dt-ui').onchange = (e) => document.body.classList.toggle('trou-seul', !e.target.checked);

  const poser = (id, v) => { const i = $(id); if (document.activeElement !== i) i.value = v; };
  (function tour() {
    requestAnimationFrame(tour);
    const t = performance.now(), dt = Math.min(0.1, (t - dernier) / 1000) * (pause ? 0 : temps); dernier = t;
    if (gate.stage === 'germ' && w.open) { w.open = false; w.grow = 0; } // refermé : tout est à refaire
    if (enGerme() && sens) {
      w.grow = Math.min(1, Math.max(0, w.grow + (sens * debit * dt) / 100));
      if (w.grow === 1 && sens > 0) { sens = 0; if ($('#dt-auto').checked) aller('collapse', 0); } else if (w.grow === 0 && sens < 0) sens = 0;
    }
    const f = sens > 0 ? debit / 50 : 0; w.vitesse = pause ? 0 : temps; w.feed = 0.06 + 0.94 * f; w.power = 0.25 + 0.75 * Math.sqrt(f);
    const s = gate.stage, T = gate.t, n = s === 'collapse' ? NOMS.filter(([a]) => T >= a).pop()[1] : s === 'open' ? 'Ouvert' : s === 'fermeture' ? 'Il se referme' : sens > 0 ? 'Germe, en charge' : sens < 0 ? 'Germe, se vide' : 'Germe';
    $('.etat').textContent = n + (pause ? ' (en pause)' : '');
    poser('#dt-c', w.grow * 100); $('#dt-oc').textContent = fr(w.grow * 100) + ' %'; $('#dt-ov').textContent = `${fr(debit)} %/s · plein en ${fr(100 / debit, 0)} s`;
    poser('#dt-o', s === 'collapse' ? T : s === 'germ' ? 0 : 15.5); $('#dt-oo').textContent = s === 'collapse' ? fr(T) + ' s' : '–';
    poser('#dt-f', s === 'fermeture' ? T : 0); $('#dt-of').textContent = s === 'fermeture' ? fr(T) + ' s' : '–'; $('#dt-ot').textContent = '× ' + String(temps).replace('.', ',');
    for (const [a, v] of [['remplir', sens > 0], ['vider', sens < 0], ['pause', pause]]) $(`[data-a=${a}]`).classList.toggle('on', v);
  })();
}
