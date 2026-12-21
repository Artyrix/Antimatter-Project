// Automatisation : une recherche rend une tâche automatisable, mais elle ne tourne que si une ÉQUIPE y est affectée
// (on a moins d'équipes que de tâches : c'est un choix). En plus, des RÈGLES « si … alors … » à composer.

// Tâches automatisables : effet de la recherche → nom, lieu de la commande.
export const TASKS = [
  { eff: 'autoaim', name: 'Fréquence des lasers', where: 'Industrie › Lasers', icon: '✦' },
  { eff: 'autocoil', name: 'Bobines des pièges', where: 'Industrie › Pièges', icon: '◎' },
  { eff: 'autosync', name: 'Synchronisation des paquets', where: 'Industrie › Accélérateurs', icon: '➶' },
  { eff: 'autofocus', name: 'Priorité de l\'extraction du vide', where: 'Industrie › Vide', icon: '⚛' },
  { eff: 'autorecipe', name: 'Choix des recettes', where: 'Industrie › Accélérateurs et Collisionneur', icon: '⚗' },
  { eff: 'autobuild', name: 'Fabrication en continu', where: 'Chantier stellaire', icon: '⌖' },
  { eff: 'autolaunch', name: 'Lancement des sondes', where: 'Chantier stellaire', icon: '➹' },
  { eff: 'autosurvey', name: 'Exploration des mondes', where: 'Système', icon: '▦' },
  { eff: 'autodrill', name: 'Forage', where: 'Ceinture', icon: '⛏' },
  { eff: 'autocrane', name: 'Grue des conteneurs', where: 'Ceinture', icon: '⊞' },
  { eff: 'autosep', name: 'Réglage du séparateur', where: 'Ceinture › Raffinerie', icon: '⫼' },
  { eff: 'autodyson', name: 'Pose des panneaux de l\'essaim', where: 'Industrie › Dyson', icon: '⬡' },
  { eff: 'autorepair', name: 'Réparation de l\'essaim', where: 'Industrie › Dyson', icon: '⚒' },
];
export const TASK_EFFS = TASKS.map((t) => t.eff);
// Équipes : 2, +1 par colonie, +3 avec « Équipes de maintenance ».
export const crewTotal = (s, hasEffect) => 2 + s.colonies.length + (hasEffect('crews') ? 3 : 0);
export const crewFree = (s, hasEffect) => crewTotal(s, hasEffect) - s.crews.length;
export function sanitizeAuto(s, hasEffect, fresh = false) {
  if (!Array.isArray(s.crews)) {
    // Partie d'avant les équipes : on affecte d'office aux automatisations déjà recherchées.
    s.crews = [];
    if (!fresh) for (const t of TASKS) if (hasEffect(t.eff) && s.crews.length < crewTotal(s, hasEffect)) s.crews.push(t.eff);
  }
  s.crews = s.crews.filter((e) => TASK_EFFS.includes(e));
  if (!Array.isArray(s.rules)) s.rules = [];
}
export function toggleCrew(s, eff, hasEffect) {
  if (s.crews.includes(eff)) { s.crews = s.crews.filter((e) => e !== eff); return true; }
  if (!hasEffect(eff) || crewFree(s, hasEffect) <= 0) return false;
  s.crews.push(eff); return true;
}

// ---------- Règles « si … alors … » ----------
export const ruleSlots = (s, hasEffect) => 2 + (hasEffect('rules') ? 3 : 0);
// Conditions et actions : id → texte ; avec un paramètre (particule, minerai, sonde), id:param.
export const CONDS = {
  'plow:e': 'électrons < 100', 'plow:p': 'protons < 100', 'plow:d': 'deutérons < 100', 'plow:ion': 'ions lourds < 100',
  'pfull:e': 'électrons pleins', 'pfull:p': 'protons pleins', 'pfull:d': 'deutérons pleins',
  'olow:metal': 'métal < 20', 'olow:rare': 'terres rares < 10', 'olow:glace': 'glace < 20',
  'hang:explo': 'sonde d\'exploration au hangar', 'hang:dyson': 'sonde de Dyson au hangar', 'hang:mine': 'sonde de minage au hangar',
  'yardidle': 'chaîne d\'assemblage vide', 'contfull': 'aire de conteneurs presque pleine', 'drillwait': 'une sonde attend au gisement',
  'dypend': 'un panneau attend sa case', 'dydmg': 'un panneau de l\'essaim est endommagé',
};
export const ACTS = {
  'focus:e': 'priorité aux électrons', 'focus:p': 'priorité aux protons', 'focus:d': 'priorité aux deutérons', 'focus:ion': 'priorité aux ions lourds',
  'build:explo': 'fabriquer une sonde d\'exploration', 'build:dyson': 'fabriquer une sonde de Dyson', 'build:mine': 'fabriquer une sonde de minage',
  'launchmine': 'envoyer une sonde de minage (meilleur gisement)', 'launchdyson': 'lancer les sondes de Dyson vers l\'étoile',
  'recall': 'remonter les sondes qui forent', 'place': 'poser le panneau sur la meilleure case', 'repair': 'réparer les panneaux (métal)',
  'base:accel': 'accélérateurs : recette de base', 'base:collune': 'collisionneur : recette de base',
};
export function addRule(s, hasEffect) {
  if (s.rules.length >= ruleSlots(s, hasEffect)) return false;
  s.rules.push({ c: 'plow:e', a: 'focus:e', on: true, n: 0 }); return true;
}
// Évalue les règles (toutes les 2 s). ctx : fonctions du jeu (condition → vrai/faux, action → fait ou non).
export function runRules(s, ctx) {
  let fired = 0;
  for (const r of s.rules) {
    if (!r.on || !ctx.test(r.c)) continue;
    if (ctx.act(r.a)) { r.n = (r.n || 0) + 1; fired++; }
  }
  return fired;
}
