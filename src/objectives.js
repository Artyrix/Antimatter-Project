// Objectifs : le fil conducteur de chaque phase. Le panneau montre l'étape en cours et les deux suivantes ;
// la dernière ligne de la phase est le passage (masse critique), une fois la recherche de passage faite.
// go : où mène un clic ({ tech } : l'arbre, sur cette recherche ; { loc } : la production de ce lieu).
import { state, rate, hasTech } from './game.js';

const has = (id) => hasTech(id);
const own = (id) => state.owned[id] || 0;
const sysType = () => ['ardente', 'rocheuse', 'gazeuse', 'glacee'].some((t) => has(`x-${t}`));

export const OBJECTIVES = [
  [
    { t: 'Tirez sur Berceau', h: 'Cliquez la planète : chaque tir crée un peu d\'antimatière.', test: () => state.clicks >= 5, prog: () => [state.clicks, 5] },
    { t: 'Construisez 5 lasers orbitaux', h: 'Ils produisent seuls, sans clic.', test: () => own('laser') >= 5, prog: () => [own('laser'), 5], go: { loc: 'planet' } },
    { t: 'Installez un laboratoire sur la Lune', h: 'Il produit les points de recherche.', test: () => own('labo') >= 1, go: { loc: 'moon' } },
    { t: 'Recherchez la magnétosphère', h: 'Première recherche : de nouveaux pièges à antimatière.', test: () => has('t-mag'), go: { tech: 't-mag' } },
    { t: 'Équilibrez les bobines des pièges', h: 'Page Modules, onglet Pièges : ramenez les trois bobines dans la zone verte.', test: () => (state.coilFix || 0) >= 1 || has('m-transfert'), go: { page: 'inst', b: 'magneto' } },
    { t: 'Atteignez 25 AM par seconde', test: () => rate() >= 25, prog: () => [rate(), 25] },
    { t: 'Recherchez la physique des particules', h: 'Les accélérateurs de particules.', test: () => has('t-part'), go: { tech: 't-part' } },
    { t: 'Atteignez 300 AM par seconde', test: () => rate() >= 300, prog: () => [rate(), 300] },
    { t: 'Recherchez la mécanique orbitale', h: 'Des cargos de la Lune vers Berceau.', test: () => has('t-orb'), go: { tech: 't-orb' } },
    { t: 'Recherchez la navigation interplanétaire', h: 'Elle ouvre le passage vers le système solaire.', test: () => has('l-nav'), go: { tech: 'l-nav' } },
  ],
  [
    { t: 'Bâtissez le chantier stellaire', h: 'Sur Berceau : il fabrique les sondes.', test: () => Object.values(state.yard.lv).some((v) => v > 0), go: { page: 'yard' } },
    { t: 'Explorez un premier monde', h: 'Fabriquez une sonde d\'exploration, réglez le tir, puis explorez la grille à son arrivée (page Système).', test: () => state.explored.length > state.colonies.length || state.colonies.length > 0, go: () => (Object.keys(state.survey).length ? { page: 'sys' } : { page: 'yard' }) },
    { t: 'Recherchez une colonisation', h: 'Une branche par type de planète, dans l\'arbre.', test: sysType, go: { tree: true } },
    { t: 'Colonisez une première planète', h: 'Onglet Système de la production.', test: () => state.colonies.length >= 1, go: { loc: 'system' } },
    { t: 'Recherchez l\'astronomie interplanétaire', h: 'Les observatoires : la recherche du système.', test: () => has('g-obs'), go: { tech: 'g-obs' } },
    { t: 'Construisez un observatoire', test: () => own('observ') >= 1, go: { loc: 'system' } },
    { t: 'Recherchez la prospection de la ceinture', h: 'Métal, terres rares et glace, entre Ferrum et Colosse.', test: () => has('g-minage'), go: { tech: 'g-minage' } },
    { t: 'Raffinez un premier lot de minerai', h: 'Forez un gisement, puis glissez les conteneurs dans la raffinerie (page Ceinture).', test: () => state.ore.metal + state.ore.rare + state.ore.glace >= 5 && (state.slag > 0 || state.belt.ref.some((r) => r.last)), go: { page: 'belt' } },
    { t: 'Affectez une équipe à une automatisation', h: 'Sur un module (bloc « Automatisation ») : une recherche rend la tâche automatisable, une équipe la fait tourner.', test: () => state.crews.length >= 1, go: { page: 'inst' } },
    { t: 'Colonisez trois planètes', test: () => state.colonies.length >= 3, prog: () => [state.colonies.length, 3], go: { loc: 'system' } },
    { t: 'Recherchez les mégastructures', h: 'L\'essaim de Dyson autour de l\'étoile.', test: () => has('t-dys'), go: { tech: 't-dys' } },
    { t: 'Posez un panneau de l\'essaim de Dyson', h: 'Fabriqué au chantier stellaire, lancé vers l\'étoile, posé sur la sphère (Modules › Dyson).', test: () => own('dyson') >= 1, go: () => (state.dyson.pend ? { page: 'inst', b: 'dyson' } : { page: 'yard' }) },
    { t: 'Atteignez 1 million d\'AM par seconde', test: () => rate() >= 1e6, prog: () => [rate(), 1e6] },
    { t: 'Recherchez le germe de trou de ver', h: 'Au bout de la branche de l\'étoile. Il ouvre le passage.', test: () => has('w-germe'), go: { tech: 'w-germe' } },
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
