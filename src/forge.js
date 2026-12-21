// Forge : les phénomènes du ciel captés donnent des matières ; on les combine pour forger des artefacts.
// Les recettes se découvrent en essayant (les échecs sont notés dans le carnet). Seuls les artefacts posés
// sur un socle agissent. Reforger un artefact connu le fait monter de niveau (jusqu'à 5).

export const MATS = {
  poussiere: { name: 'Poussière d\'étoile', icon: '✦', c: '#9fd8ff', from: 'Rayon cosmique' },
  glace: { name: 'Glace cométaire', icon: '❄', c: '#bff4ff', from: 'Comète' },
  plasma: { name: 'Plasma coronal', icon: '✹', c: '#ffb070', from: 'Éruption solaire' },
  gamma: { name: 'Photons gamma', icon: '✧', c: '#e8dcff', from: 'Sursaut gamma' },
  vide: { name: 'Écume du vide', icon: '◌', c: '#c6a8ff', from: 'Fluctuation du vide' },
  echo: { name: 'Écho du germe', icon: '≋', c: '#8fe3d0', from: 'Écho du germe' },
};
export const MAT_IDS = Object.keys(MATS);

// fx : global (toute la production), click, rspeed (vitesse de recherche), rp (points de recherche),
// loc (méthodes d'un lieu), colonies, evbuff (durée des bonus d'anomalie), evfreq (fréquence), capt (rendement des capteurs), offline.
export const ARTS = [
  { id: 'sable', in: ['poussiere', 'poussiere'], icon: '⁘', name: 'Sable d\'étoile', fx: 'global', per: 0.04,
    desc: 'Une poignée de grains qui ont traversé la galaxie : ils servent de cible à toutes les méthodes.' },
  { id: 'noyau', in: ['glace', 'poussiere'], icon: '◉', name: 'Noyau de comète', fx: 'click', per: 0.5,
    desc: 'Un cœur de glace sale et dense : chaque tir manuel s\'y écrase avec plus de force.' },
  { id: 'lentille', in: ['glace', 'glace'], icon: '◎', name: 'Lentille de glace', fx: 'loc', loc: 'planet', per: 0.15,
    desc: 'Une lentille taillée dans la glace d\'une comète : elle concentre les faisceaux de Berceau.' },
  { id: 'braise', in: ['plasma', 'poussiere'], icon: '✺', name: 'Braise stellaire', fx: 'loc', loc: 'sun', per: 0.2,
    desc: 'Un fragment d\'étoile qui ne s\'éteint pas : il ensemence l\'essaim et les catalyseurs.' },
  { id: 'vapeur', in: ['glace', 'plasma'], icon: '♨', name: 'Vapeur ionisée', fx: 'rspeed', per: 0.08,
    desc: 'Le choc du feu et de la glace donne un gaz conducteur : les calculateurs tournent plus vite.' },
  { id: 'fournaise', in: ['plasma', 'plasma'], icon: '☀', name: 'Cœur de fournaise', fx: 'evbuff', per: 0.2,
    desc: 'Un plasma enfermé dans sa propre lumière : les bonus des anomalies durent plus longtemps.' },
  { id: 'prisme', in: ['gamma', 'poussiere'], icon: '◇', name: 'Prisme gamma', fx: 'evfreq', per: 0.1,
    desc: 'Il décompose les rayonnements du ciel : les anomalies apparaissent plus souvent.' },
  { id: 'arc', in: ['gamma', 'plasma'], icon: '⌁', name: 'Arc de Lorentz', fx: 'capt', per: 0.5,
    desc: 'Un arc électrique qui ne retombe jamais : les capteurs récupèrent plus de matière.' },
  { id: 'horloge', in: ['gamma', 'glace'], icon: '⌛', name: 'Horloge de glace', fx: 'offline', per: 0.25,
    desc: 'Une horloge qui bat au rythme des désintégrations : la production continue mieux en votre absence.' },
  { id: 'miroir', in: ['gamma', 'gamma'], icon: '⬡', name: 'Miroir gamma', fx: 'rp', per: 0.1,
    desc: 'Un miroir qui réfléchit ce qu\'aucun miroir ne réfléchit : les instruments voient plus loin.' },
  { id: 'ecume', in: ['vide', 'vide'], icon: '◌', name: 'Écume condensée', fx: 'colonies', per: 0.12,
    desc: 'Du vide plus vide que le vide : les colonies en tirent leur énergie.' },
  { id: 'bulle', in: ['vide', 'plasma'], icon: '○', name: 'Bulle de Casimir', fx: 'loc', loc: 'porte', per: 0.2,
    desc: 'Deux parois de plasma serrées sur le vide : le trou de ver s\'en nourrit.' },
  { id: 'graine', in: ['echo', 'vide'], icon: '❂', name: 'Graine d\'écho', fx: 'global', per: 0.08,
    desc: 'Elle répond quand on lui parle : toute la production en est accordée.' },
  { id: 'astrolabe', in: ['glace', 'plasma', 'gamma'], icon: '✶', name: 'Astrolabe', fx: 'global', per: 0.1,
    desc: 'Glace, feu et lumière réunis : l\'instrument qui mesure tout le système.' },
  { id: 'clef', in: ['echo', 'vide', 'plasma'], icon: '⚷', name: 'Clef du germe', fx: 'global', per: 0.15,
    desc: 'Elle tient dans la main et ouvre pourtant quelque chose de très grand.' },
];
export const A = Object.fromEntries(ARTS.map((a) => [a.id, a]));
export const MAX_LV = 5;
export const comboKey = (mats) => [...mats].sort().join('+');
const BY_KEY = Object.fromEntries(ARTS.map((a) => [comboKey(a.in), a]));
export const recipeFor = (mats) => BY_KEY[comboKey(mats)] || null;

// Quantité de chaque matière à mettre pour forger (le premier exemplaire coûte 1 de chaque, puis double).
export const forgeQty = (state, art) => (art ? Math.pow(2, state.arts[art.id] || 0) : 1);
// Durée du forgeage (s).
export const forgeTime = (state, art) => (art ? 45 * ((state.arts[art.id] || 0) + 1) : 30);
export const socketMax = (state) => (state.phase >= 1 ? 3 : 2);

// Niveau total actif d'un effet (somme sur les socles) : fx et éventuel lieu.
export function artFx(state, fx, loc) {
  let v = 0;
  for (const id of state.sock || []) {
    const a = A[id];
    if (a && a.fx === fx && (!loc || a.loc === loc)) v += a.per * (state.arts[id] || 0);
  }
  return v;
}
export function artFxText(a, lv = 1) {
  const p = Math.round(a.per * lv * 100);
  return {
    global: `Toute la production +${p} %`, click: `Tir manuel +${p} %`, rspeed: `Recherches ${p} % plus rapides`,
    rp: `Points de recherche +${p} %`, colonies: `Production des colonies +${p} %`,
    loc: `Méthodes ${{ planet: 'de Berceau', sun: 'de l\'étoile', porte: 'du trou de ver' }[a.loc]} +${p} %`,
    evbuff: `Bonus des anomalies : durée +${p} %`, evfreq: `Anomalies ${p} % plus fréquentes`,
    capt: `Capteurs : +${p} % de matière captée`, offline: `Gain hors ligne +${p} %`,
  }[a.fx];
}

// Lancer un forgeage : mats = liste de 2 ou 3 matières.
export function startForge(state, mats) {
  if (state.forge || mats.length < 2) return false;
  const art = recipeFor(mats);
  if (art && (state.arts[art.id] || 0) >= MAX_LV) return false;
  const q = forgeQty(state, art);
  const need = {};
  for (const m of mats) need[m] = (need[m] || 0) + q;
  for (const [m, n] of Object.entries(need)) if ((state.mats[m] || 0) < n) return false;
  for (const [m, n] of Object.entries(need)) state.mats[m] -= n;
  const t = forgeTime(state, art);
  state.forge = { mats: [...mats], art: art ? art.id : null, left: t, dur: t };
  return true;
}
export function tickForge(state, dt) { if (state.forge && state.forge.left > 0) state.forge.left = Math.max(0, state.forge.left - dt); }
// Attiser le feu : chaque geste avance le forgeage de 4 % (à la main seulement).
export function stoke(state) { if (state.forge && state.forge.left > 0) state.forge.left = Math.max(0, state.forge.left - state.forge.dur * 0.04); }
// Récupérer le résultat : { art, level } ou { fail: true }.
export function collectForge(state) {
  const f = state.forge;
  if (!f || f.left > 0) return null;
  state.forge = null;
  const key = comboKey(f.mats);
  if (!state.tried.includes(key)) state.tried.push(key);
  if (!f.art) {
    // Échec : il reste un peu de la première matière.
    state.mats[f.mats[0]] = (state.mats[f.mats[0]] || 0) + 1;
    return { fail: true, mats: f.mats };
  }
  state.arts[f.art] = Math.min(MAX_LV, (state.arts[f.art] || 0) + 1);
  if (!state.sock.includes(f.art) && state.sock.length < socketMax(state)) state.sock.push(f.art);
  return { art: A[f.art], level: state.arts[f.art] };
}
export function toggleSocket(state, id) {
  if (state.sock.includes(id)) { state.sock = state.sock.filter((x) => x !== id); return true; }
  if (!state.arts[id] || state.sock.length >= socketMax(state)) return false;
  state.sock.push(id); return true;
}
