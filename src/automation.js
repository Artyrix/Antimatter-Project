// Automatisation : une recherche rend une tâche automatisable, mais elle ne tourne que si une ÉQUIPE y est affectée
// (on a moins d'équipes que de tâches : c'est un choix). Le bloc d'automatisation est sur chaque module.

// Tâches automatisables : effet de la recherche → nom, lieu de la commande.
export const TASKS = [
  { eff: 'autoaim', name: 'Fréquence des lasers', where: 'Modules › Lasers', icon: '✦' },
  { eff: 'autocoil', name: 'Bobines des pièges', where: 'Modules › Pièges', icon: '◎' },
  { eff: 'autosync', name: 'Synchronisation des paquets', where: 'Modules › Accélérateurs', icon: '➶' },
  { eff: 'autocat', name: 'Calcul des trajectoires', where: 'Modules › Catapulte', icon: '⇡' },
  { eff: 'autofocus', name: 'Priorité de l\'extraction du vide', where: 'Modules › Vide', icon: '⚛' },
  { eff: 'autorecipe', name: 'Choix des recettes', where: 'Modules › Accélérateurs et Collisionneur', icon: '⚗' },
  { eff: 'autobuild', name: 'Fabrication en continu', where: 'Chantier stellaire', icon: '⌖' },
  { eff: 'autolaunch', name: 'Lancement des sondes', where: 'Chantier stellaire', icon: '➹' },
  { eff: 'autosurvey', name: 'Exploration des mondes', where: 'Système', icon: '▦' },
  { eff: 'autodrill', name: 'Forage', where: 'Ceinture', icon: '⛏' },
  { eff: 'autocrane', name: 'Grue des conteneurs', where: 'Ceinture', icon: '⊞' },
  { eff: 'autosep', name: 'Réglage du séparateur', where: 'Ceinture › Raffinerie', icon: '⫼' },
  { eff: 'autodyson', name: 'Pose des panneaux de l\'essaim', where: 'Modules › Dyson', icon: '⬡' },
  { eff: 'autorepair', name: 'Réparation de l\'essaim', where: 'Modules › Dyson', icon: '⚒' },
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
  s.crews = s.crews.filter((e) => typeof e === 'string' && TASK_EFFS.includes(e.split('@')[0]));
  delete s.rules;
}
// key : la tâche, suivie de « @système » pour un module d'un autre système que Berceau.
export function toggleCrew(s, key, hasEffect) {
  if (s.crews.includes(key)) { s.crews = s.crews.filter((e) => e !== key); return true; }
  if (!hasEffect(key.split('@')[0]) || crewFree(s, hasEffect) <= 0) return false;
  s.crews.push(key); return true;
}

// Qualité de l'automatisation : niveau 2 avec la recherche d'amélioration de son groupe.
export const PLUS = { autoaim: 'autoplus_b', autocoil: 'autoplus_b', autosync: 'autoplus_b', autocat: 'autoplus_b', autofocus: 'autoplus_b', autorecipe: 'autoplus_b',
  autobuild: 'autoplus_y', autolaunch: 'autoplus_y', autosurvey: 'autoplus_s', autodrill: 'autoplus_c', autocrane: 'autoplus_c', autosep: 'autoplus_c',
  autodyson: 'autoplus_d', autorepair: 'autoplus_d' };
