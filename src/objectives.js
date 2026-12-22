// Objectifs : le fil conducteur de chaque phase. Le panneau montre l'étape en cours et les deux suivantes ;
// la dernière ligne de la phase est le passage (masse critique), une fois la recherche de passage faite.
// go : où mène un clic ({ tech } : l'arbre, sur cette recherche ; { loc } : la production de ce lieu).
import { state, rate, hasTech, T } from './game.js';
import { fmt } from './format.js';
import { INJ_GOAL } from './space.js';
const sp = () => state.sp;

const has = (id) => hasTech(id);
const own = (id) => state.owned[id] || 0;
// Recherche qui ouvre un module : elle demande un niveau de production (barre de progression jusque-là).
const gate = (id, h) => ({ t: `Recherchez : ${T[id].name}`, h: `${h} Production demandée : ${fmt(T[id].need || 0)} AM/s.`, test: () => has(id),
  prog: () => [rate(), T[id].need || 1], go: { tech: id } });

export const OBJECTIVES = [
  [
    { t: 'Tirez sur Berceau', h: 'Cliquez la planète : chaque tir crée un peu d\'antimatière.', test: () => state.clicks >= 5, prog: () => [state.clicks, 5] },
    { t: 'Construisez 5 lasers orbitaux', h: 'Ils produisent seuls, sans clic.', test: () => own('laser') >= 5, prog: () => [own('laser'), 5], go: { loc: 'planet' } },
    { t: 'Installez un laboratoire sur la Lune', h: 'Il produit les points de recherche.', test: () => own('labo') >= 1, go: { loc: 'moon' } },
    { t: 'Lancez une première recherche', h: 'Dans l\'arbre : de quoi renforcer les lasers ou les tirs.', test: () => state.techs.length >= 1 || !!state.res, go: { tree: true } },
    gate('t-mag', 'Les pièges magnétiques : une deuxième source, avec son propre réglage.'),
    { t: 'Équilibrez les bobines des pièges', h: 'Modules › Pièges : ramenez les trois bobines au centre.', test: () => (state.coilFix || 0) >= 1 || has('m-transfert'), go: { page: 'inst', b: 'magneto' } },
    gate('t-part', 'Les accélérateurs de particules et leur anneau.'),
    { t: 'Faites un combo ×5 dans l\'anneau', h: 'Modules › Accélérateurs : cliquez dans l\'anneau quand les paquets s\'y croisent.', test: () => (state.acc.best || 0) >= 5 || has('a-synchro'), prog: () => [state.acc.best || 0, 5], go: { page: 'inst', b: 'accel' } },
    { t: 'Affectez une équipe à une automatisation', h: 'Une recherche de la partie Automatisation, puis une équipe sur le module.', test: () => state.crews.length >= 1 || has('au-systeme'), go: { page: 'inst' } },
    gate('t-qed', 'L\'extraction du vide : les particules des recettes.'),
    { t: 'Réglez les ondes du vide', h: 'Modules › Vide : poussez le spectre vers la particule la plus utile.', test: () => (state.vac.n || 0) >= 1 || has('v-repart'), go: { page: 'inst', b: 'vide' } },
    gate('t-orb', 'La catapulte lunaire : des cargos vers Berceau.'),
    { t: 'Calculez une trajectoire de cargos', h: 'Modules › Catapulte : tirez la trajectoire dans le couloir vert, puis Calculer.', test: () => (state.traj.n || 0) >= 1, go: { page: 'inst', b: 'catapulte' } },
    gate('t-col', 'Le collisionneur lunaire : des campagnes de collisions.'),
    gate('t-capt', 'Des remorqueurs qui capturent seuls les astéroïdes.'),
    { t: 'Recherchez l\'expédition interplanétaire', h: 'Il faut avoir fait le tour de Berceau et de la Lune.', test: () => has('l-nav'), go: { tech: 'l-nav' } },
    { t: 'Recherchez l\'automatisation du système', h: 'Le dernier déblocage de la phase I : tout Berceau et la Lune tournent seuls. Ensuite, la masse critique ouvre la phase II.', test: () => has('au-systeme'), go: { tech: 'au-systeme' } },
  ],
  [
    { t: 'Posez le chantier spatial', h: 'Une mégastructure en orbite de l\'étoile : elle fabrique d\'abord des sondes d\'exploration.', test: () => sp().lv >= 1, go: { page: 'yard' } },
    { t: 'Explorez un premier monde', h: 'Fabriquez une sonde d\'exploration, réglez le tir, puis explorez la grille à son arrivée (page Système).', test: () => state.explored.length >= 1, go: () => (Object.keys(state.survey).length ? { page: 'sys' } : { page: 'yard' }) },
    { t: 'Bâtissez dans un nouveau système', h: 'Fenêtre Production : choisissez le système découvert, puis construisez-y comme à Berceau. Son monde favorise certaines méthodes.', test: () => state.colonies.length >= 1, go: () => ({ sys: state.explored[0] || 'hephaistos' }) },
    { t: 'Recherchez l\'astronomie interplanétaire', h: 'Les observatoires : la recherche du système.', test: () => has('g-obs'), go: { tech: 'g-obs' } },
    { t: 'Construisez un observatoire', test: () => own('observ') >= 1, go: { sys: 'sun' } },
    { t: 'Explorez deux mondes', h: 'Il en faut deux pour agrandir le chantier spatial (baie de minage).', test: () => state.explored.length >= 2, prog: () => [state.explored.length, 2], go: { page: 'yard' } },
    { t: 'Ouvrez la baie de minage', h: 'Chantier spatial, niveau 2 : les sondes de minage.', test: () => sp().lv >= 2, go: { page: 'yard' } },
    { t: 'Lancez une flotte minière', h: 'Fabriquez des sondes de minage : elles rapportent seules le minerai qui manque.', test: () => sp().miners.length >= 2, prog: () => [sp().miners.length, 2], go: { page: 'yard' } },
    { t: 'Explorez quatre mondes', h: 'Le dock d\'assemblage en demande quatre.', test: () => state.explored.length >= 4, prog: () => [state.explored.length, 4], go: { page: 'yard' } },
    { t: 'Ouvrez le dock d\'assemblage', h: 'Chantier spatial, niveau 3 : les sondes de construction. Il demande aussi du minerai.', test: () => sp().lv >= 3, go: { page: 'yard' } },
    { t: 'Recherchez la sphère de Dyson', h: 'Elle ouvre le plan de la sphère.', test: () => has('t-dys'), go: { tech: 't-dys' } },
    { t: 'Dessinez le plan de la sphère', h: 'Page Étoile : panneaux continus et panneaux à éruption, case par case.', test: () => sp().plan.filter(Boolean).length >= 20, prog: () => [sp().plan.filter(Boolean).length, 20], go: { page: 'star' } },
    { t: 'Posez 20 panneaux', h: 'Les sondes de construction les posent dans l\'ordre du plan.', test: () => own('dyson') >= 20, prog: () => [own('dyson'), 20], go: { page: 'star' } },
    { t: 'Construisez un extracteur stellaire', h: 'Recherche « Extraction stellaire du vide », puis page Étoile : l\'énergie de la sphère devient de l\'antimatière.', test: () => sp().mega.ext >= 1, go: () => (has('e-ext') ? { page: 'star' } : { tech: 'e-ext' }) },
    { t: 'Recherchez le germe de trou de ver', test: () => has('w-germe'), go: { tech: 'w-germe' } },
    { t: 'Construisez l\'injecteur du germe', h: 'Page Étoile.', test: () => sp().mega.inj >= 1, go: { page: 'star' } },
    { t: 'Remplissez le germe d\'énergie', h: 'L\'injecteur prend sa part de l\'énergie de la sphère : réglez la puissance de chaque mégastructure.', test: () => sp().injE >= INJ_GOAL, prog: () => [sp().injE, INJ_GOAL], go: { page: 'star' } },
  ],
  [
    { t: 'Construisez les émetteurs de l\'anneau', test: () => own('gate') >= 1, go: { loc: 'porte' } },
    { t: 'Recherchez la matière exotique', test: () => has('w-exo'), go: { tech: 'w-exo' } },
    { t: 'Construisez un injecteur', test: () => own('cond') >= 1, go: { loc: 'porte' } },
    { t: 'Recherchez la physique des marées', test: () => has('w-sonde'), go: { tech: 'w-sonde' } },
    { t: 'Recherchez l\'horizon apprivoisé', test: () => has('w-horizon'), go: { tech: 'w-horizon' } },
  ],
];

// Les objectifs de la phase en cours qui restent à faire (dans l'ordre), et combien sont faits.
export function currentObjectives() {
  const list = OBJECTIVES[Math.min(state.phase, OBJECTIVES.length - 1)];
  const left = list.filter((o) => { try { return !o.test(); } catch { return true; } });
  return { left, done: list.length - left.length, total: list.length };
}
