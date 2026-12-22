// Objectifs : le fil conducteur de chaque phase. Le panneau montre l'étape en cours et les deux suivantes ;
// la dernière ligne de la phase est le passage (masse critique), une fois la recherche de passage faite.
// go : où mène un clic ({ tech } : l'arbre, sur cette recherche ; { loc } : la production de ce lieu).
import { state, rate, hasTech, T } from './game.js';
import { fmt } from './format.js';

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
    { t: 'Affectez une équipe à une automatisation', h: 'Une recherche de la partie Automatisation, puis une équipe sur le module.', test: () => state.crews.length >= 1, go: { page: 'inst' } },
    gate('t-qed', 'L\'extraction du vide : les particules des recettes.'),
    { t: 'Réglez les ondes du vide', h: 'Modules › Vide : poussez le spectre vers la particule la plus utile.', test: () => (state.vac.n || 0) >= 1 || has('v-repart'), go: { page: 'inst', b: 'vide' } },
    gate('t-orb', 'La catapulte lunaire : des cargos vers Berceau.'),
    { t: 'Calculez une trajectoire de cargos', h: 'Modules › Catapulte : tirez la trajectoire dans le couloir vert, puis Calculer.', test: () => (state.traj.n || 0) >= 1, go: { page: 'inst', b: 'catapulte' } },
    gate('t-col', 'Le collisionneur lunaire : des campagnes de collisions.'),
    gate('t-capt', 'Des remorqueurs qui capturent seuls les astéroïdes.'),
    { t: 'Recherchez l\'expédition interplanétaire', h: 'Il faut avoir fait le tour de Berceau et de la Lune.', test: () => has('l-nav'), go: { tech: 'l-nav' } },
  ],
  [
    { t: 'Bâtissez le chantier stellaire', h: 'Sur Berceau : il fabrique les sondes.', test: () => Object.values(state.yard.lv).some((v) => v > 0), go: { page: 'yard' } },
    { t: 'Explorez un premier monde', h: 'Fabriquez une sonde d\'exploration, réglez le tir, puis explorez la grille à son arrivée (page Système).', test: () => state.explored.length > state.colonies.length || state.colonies.length > 0, go: () => (Object.keys(state.survey).length ? { page: 'sys' } : { page: 'yard' }) },
    { t: 'Bâtissez dans un nouveau système', h: 'Fenêtre Production : choisissez le système découvert, puis construisez-y comme à Berceau. Son monde favorise certaines méthodes.', test: () => state.colonies.length >= 1, go: () => ({ sys: state.explored[0] || 'hephaistos' }) },
    { t: 'Recherchez l\'astronomie interplanétaire', h: 'Les observatoires : la recherche du système.', test: () => has('g-obs'), go: { tech: 'g-obs' } },
    { t: 'Construisez un observatoire', test: () => own('observ') >= 1, go: { sys: 'sun' } },
    { t: 'Recherchez la prospection de la ceinture', h: 'Métal, terres rares et glace, entre Ferrum et Colosse.', test: () => has('g-minage'), go: { tech: 'g-minage' } },
    { t: 'Raffinez un premier lot de minerai', h: 'Forez un gisement, puis glissez les conteneurs dans la raffinerie (page Ceinture).', test: () => state.ore.metal + state.ore.rare + state.ore.glace >= 5 && (state.slag > 0 || state.belt.ref.some((r) => r.last)), go: { page: 'belt' } },
    { t: 'Coulez des pièces à la fonderie orbitale', h: 'Recherche « Fonderie orbitale », des navettes au chantier, puis le four : panneaux et structures pour l\'essaim.', test: () => (state.fond ? state.fond.made : 0) >= 2, go: () => (state.techs.includes('g-fonderie') ? { page: 'fond' } : { tech: 'g-fonderie' }) },
    { t: 'Affectez une équipe à une automatisation', h: 'Sur un module (bloc « Automatisation ») : une recherche rend la tâche automatisable, une équipe la fait tourner.', test: () => state.crews.length >= 1, go: { page: 'inst' } },
    { t: 'Développez trois systèmes planétaires', h: 'Au moins un bâtiment dans trois systèmes en plus de Berceau.', test: () => state.colonies.length >= 3, prog: () => [state.colonies.length, 3], go: () => ({ sys: state.explored.find((x) => !state.colonies.includes(x)) || state.explored[0] || 'hephaistos' }) },
    { t: 'Recherchez les mégastructures', h: 'L\'essaim de Dyson autour de l\'étoile.', test: () => has('t-dys'), go: { tech: 't-dys' } },
    { t: 'Posez un panneau de l\'essaim de Dyson', h: 'Fabriqué au chantier stellaire, lancé vers l\'étoile, posé sur la sphère (Modules › Dyson).', test: () => own('dyson') >= 1, go: () => (state.dyson.pend ? { page: 'inst', b: 'dyson' } : { page: 'yard' }) },
    { t: 'Atteignez 30 millions d\'AM par seconde', test: () => rate() >= 3e7, prog: () => [rate(), 3e7] },
    { t: 'Achevez la sphère de Dyson', h: 'Chaque case de la sphère porte un panneau. Les pièces viennent de la fonderie orbitale.', test: () => own('dyson') >= 112, prog: () => [own('dyson'), 112], go: () => (state.dyson.pend ? { page: 'inst', b: 'dyson' } : { page: 'fond' }) },
    { t: 'Posez le germe de trou de ver', h: 'La sphère achevée fait naître un germe : bouton en haut de l\'écran.', test: () => has('w-germe') },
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
