// Guide intégré : une explication courte pour chaque nouvelle chose, au moment où on la rencontre,
// posée à côté de l'élément concerné. Une étape se termine quand on a fait le geste (until),
// ou d'un clic sur « Compris » (ok). lead : l'étape guide jusqu'à sa page (bouton du menu, onglet).
// sel : sélecteur de l'élément ; '@planet' = la planète au centre de la scène.
import { state, hasTech, nextTier, tierOf, yardOpen } from './game.js';
import { laserMult, coilImb, COIL_OK, crewUsed } from './systems.js';

const own = (id) => state.owned[id] || 0;
const y = () => state.yard;

export const GUIDE_STEPS = [
  // ---------- Premiers pas ----------
  { id: 'click', page: null, sel: '@planet', t: 'Tirer sur Berceau',
    x: 'Cliquez sur la planète : chaque tir de laser crée un peu d\'<b>antimatière</b> (AM).', until: () => state.clicks >= 3 },
  { id: 'am', page: null, sel: '#res', t: 'Votre antimatière', ok: true,
    x: 'Votre stock d\'antimatière, et en dessous ce que vous gagnez <b>par seconde</b>. Elle sert à tout bâtir.' },
  { id: 'buy', page: null, sel: '#pr-list [data-buy="laser"]', when: () => state.am >= 12 || own('laser') > 0, t: 'Première station',
    x: 'Construisez une <b>station laser</b> : elle tire seule, sans clic. Chaque achat coûte un peu plus cher que le précédent.', until: () => own('laser') >= 1 },
  { id: 'qty', page: null, sel: '#pr-qty', when: () => own('laser') >= 1, t: 'Acheter par lots', ok: true,
    x: 'Achetez par 1, 10, 100, ou le maximum possible d\'un coup.' },
  { id: 'tier', page: null, sel: '#pr-list [data-up]', when: () => { const n = nextTier('laser'); return !!(n && n.ready); }, t: 'Un palier est prêt',
    x: 'En construisant assez de stations, un <b>palier</b> se débloque : une amélioration qui renforce toute la méthode. Achetez-le.', until: () => tierOf('laser') >= 1 },
  { id: 'moon', page: null, sel: '#pr-tabs [data-loc="moon"]', when: () => own('laser') >= 3, t: 'La Lune',
    x: 'La Lune a ses propres méthodes. Ouvrez son onglet.', until: () => state.view === 'moon' || own('labo') >= 1 },
  { id: 'labo', page: null, sel: '#pr-list [data-buy="labo"]', when: () => state.view === 'moon', t: 'Le laboratoire',
    x: 'Le laboratoire produit des <b>points de recherche</b> (PR), la monnaie de l\'arbre de recherche.', until: () => own('labo') >= 1 },
  { id: 'rp', page: null, sel: '#rp', when: () => own('labo') >= 1, t: 'Points de recherche', ok: true,
    x: 'Vos points de recherche. Ils servent à lancer les recherches, qui débloquent de nouvelles méthodes, modules et automatisations.' },
  { id: 'tree', page: '*', sel: '#tree-btn', when: () => own('labo') >= 1, t: 'L\'arbre de recherche',
    x: 'Ouvrez l\'arbre de recherche (touche <b>T</b>).', until: (c) => c.page === 'tree' || state.techs.length > 0 },
  { id: 'rows', page: 'tree', sel: '#rt-rowlab > div:not([hidden])', t: 'Lire l\'arbre', ok: true,
    x: 'Une ligne par domaine, son nom reste à gauche. Un lien = il faut d\'abord la recherche de gauche. Glissez pour vous déplacer, molette pour zoomer.' },
  { id: 'pick', page: 'tree', sel: '#rt-world .rn.open', t: 'Choisir une recherche',
    x: 'Cliquez une recherche disponible pour voir ce qu\'elle apporte.', until: (c) => !!c.pick || state.techs.length > 0 },
  { id: 'go', page: 'tree', sel: '#rt-card .rc-go', t: 'Lancer la recherche',
    x: 'Lancez-la. Elle prend un peu de temps ; on peut continuer à jouer, la progression reste affichée.', until: () => !!state.res || state.techs.length > 0 },
  { id: 'obj', page: null, sel: '#obj', when: () => !!state.res || state.techs.length > 0, t: 'Les objectifs', ok: true,
    x: 'Les objectifs donnent toujours la prochaine étape. <b>Cliquez-en un</b> pour aller là où il se fait.' },
  { id: 'sky', page: null, sel: '#skyhit:not([hidden])', t: 'Événement du ciel',
    x: 'Quelque chose passe dans le ciel : <b>cliquez vite</b> pour en profiter, il ne reste pas longtemps.', until: () => false, once: true },

  // ---------- Modules ----------
  { id: 'mods', page: '*', sel: '#inst-btn:not([hidden])', when: () => own('laser') >= 5 || state.techs.length > 0, lead: true, t: 'Les modules',
    x: 'Chaque méthode de production a un <b>module</b> qui se règle à la main. Ouvrez la page Modules.', until: (c) => c.page === 'inst' || !!state.guide.v.inst },
  { id: 'laser', page: 'inst', tab: 'laser', sel: '#in-cards [data-freq]', t: 'Viser le pic',
    x: 'Le pic d\'absorption de Berceau <b>dérive</b>. Glissez la fréquence pour mettre le trait blanc sur le pic : sur le pic les lasers rendent ×1,3, loin ×0,7. À gauche, les faisceaux brillent plus quand c\'est bien réglé.', until: () => laserMult(state) >= 1.2 },
  { id: 'head', page: 'inst', sel: '#in-cards .md-k', t: 'Les chiffres du module', ok: true,
    x: 'En direct : la production du module, par unité, sa part dans le total, l\'effet de vos réglages. La courbe en bas montre les deux dernières minutes.' },
  { id: 'abl', page: 'inst', sel: '#in-cards .ab.lock', t: 'Automatiser plus tard', ok: true,
    x: 'Ce bloc indique la recherche (ligne <b>Automatisation</b> de l\'arbre) qui permettra au module de se régler seul.' },
  { id: 'mag', page: 'inst', tab: 'magneto', sel: '#in-cards .ic-coils', when: () => own('magneto') >= 1, lead: true, t: 'Les bobines',
    x: 'Les trois bobines dérivent. Ramenez chaque curseur dans la <b>zone verte</b> : déséquilibré, le nuage fuit (à gauche) et les pièges rendent moins.', until: () => coilImb(state) <= COIL_OK || (state.coilFix || 0) >= 1 },
  { id: 'acc', page: 'inst', tab: 'accel', sel: '#in-cards [data-hit]', when: () => own('accel') >= 1, lead: true, t: 'Faire collisionner',
    x: 'Le gros paquet tourne dans l\'anneau. Cliquez <b>Collision</b> quand il passe dans un détecteur (rectangle vert) : ×2 pendant 10 s. Raté, le faisceau se bloque un moment.', until: () => state.accBoost > 0 },
  { id: 'rec', page: 'inst', tab: 'accel', sel: '#in-cards .ic-rs', when: () => own('vide') >= 1 || Object.values(state.part || {}).some((v) => v > 0), t: 'Les recettes', ok: true,
    x: 'Les meilleures recettes rendent plus mais <b>consomment des particules</b> (en haut de la page). Sans réserve, le rendement retombe.' },
  { id: 'vide', page: 'inst', tab: 'vide', sel: '#in-cards .ic-ps', when: () => own('vide') >= 1, lead: true, t: 'Priorité du vide', ok: true,
    x: 'Les stations arrachent des particules au vide. Donnez la <b>priorité</b> à celle que vos recettes consomment le plus.' },
  { id: 'labs', page: 'inst', tab: 'labo', sel: '#in-cards .ic-crew', when: () => own('labo') >= 1 && state.guide.v.inst, t: 'Les chercheurs',
    x: 'Répartissez les chercheurs avec + et − : théorie = plus de points, ingénierie = recherches plus rapides, observation = plus d\'événements du ciel.', until: () => crewUsed(state) >= 1 },
  { id: 'cat', page: 'inst', tab: 'catapulte', sel: '#in-cards .ic-cargo', when: () => own('catapulte') >= 1, lead: true, t: 'Charger les cargos', ok: true,
    x: 'Remplissez les soutes : le régolithe fait l\'antimatière, l\'hélium-3 renforce les accélérateurs, la glace donne des deutérons.' },
  { id: 'coll', page: 'inst', tab: 'collune', sel: '#in-cards .ic-rs', when: () => own('collune') >= 1, lead: true, t: 'Les campagnes', ok: true,
    x: 'Choisissez une recette et <b>gardez-la</b> : le rendement monte avec la durée de la campagne. En changer repart de zéro.' },
  { id: 'crew', page: 'inst', sel: '.ab:not(.lock) [data-crew-t]', t: 'Une équipe pour automatiser',
    x: 'Cette automatisation est recherchée : <b>affectez une équipe</b> pour qu\'elle tourne seule. Les équipes sont peu nombreuses : mettez-les où elles servent le plus.', until: () => state.crews.length >= 1 },

  // ---------- Système solaire ----------
  { id: 'yard', page: '*', sel: '#yard-btn:not([hidden])', when: () => yardOpen(), lead: true, t: 'Le chantier stellaire',
    x: 'Le système s\'ouvre : le <b>chantier stellaire</b> fabrique les sondes. Ouvrez-le.', until: (c) => c.page === 'yard' || !!state.guide.v.yard },
  { id: 'yup', page: 'yard', sel: '#yd-body [data-yup]', t: 'Bâtir le chantier',
    x: 'Bâtissez le chantier de Berceau. Chaque niveau le rend plus rapide.', until: () => Object.values(y().lv).some((v) => v > 0) },
  { id: 'ybuild', page: 'yard', sel: '#yd-body [data-build]', when: () => Object.values(y().lv).some((v) => v > 0), t: 'Commander une sonde',
    x: 'Commandez une <b>sonde d\'exploration</b>. Elle passe ensuite par la chaîne d\'assemblage.', until: () => y().queue.length + y().line.filter(Boolean).length + y().hangar.explo + y().flights.length > 0 || state.explored.length > 0 },
  { id: 'yline', page: 'yard', sel: '#yd-body .ln', when: () => y().line.some(Boolean), t: 'La chaîne d\'assemblage',
    x: 'Sur chaque poste, un curseur balaie la jauge : cliquez <b>Poser</b> quand il est dans la <b>zone verte</b>. Trois ratés et la pièce est perdue.', until: () => y().hangar.explo + y().hangar.dyson + y().hangar.mine + y().flights.length > 0 || state.explored.length > 0 },
  { id: 'yshot', page: 'yard', sel: '#shot-cv', when: () => y().hangar.explo > 0, t: 'Le calcul de tir',
    x: 'Choisissez une cible, puis réglez <b>angle</b>, <b>poussée</b> et <b>correction</b> pour que la trajectoire touche le monde. Meilleur est le tir, plus vite la sonde arrive et mieux elle explore.', until: () => y().flights.length > 0 || state.explored.length > 0 },
  { id: 'surv', page: '*', sel: '#sys-btn:not([hidden])', when: () => Object.keys(state.survey).length > 0, lead: true, t: 'La sonde est arrivée',
    x: 'Une sonde est en orbite : ouvrez la page <b>Système</b> pour explorer le monde.', until: (c) => c.page === 'sys' || state.explored.length > 0 },
  { id: 'grid', page: 'sys', sel: '#sy-card .sv-g', t: 'Explorer un monde',
    x: 'Chaque case dévoile une part de la richesse cachée ; un chiffre dit ce que valent les <b>cases voisines</b>, comme un démineur. Les balayages sont comptés : suivez les chiffres élevés.', until: () => state.explored.length > 0 },
  { id: 'colo', page: null, sel: '#obj', when: () => state.explored.length > 0 && !state.colonies.length, t: 'Coloniser', ok: true,
    x: 'Un monde exploré peut être colonisé, une fois sa branche recherchée (une par type de planète). Sa <b>richesse</b> multiplie toute la production de la colonie.' },

  // ---------- Ceinture ----------
  { id: 'belt', page: '*', sel: '#belt-btn:not([hidden])', when: () => hasTech('g-minage'), lead: true, t: 'La ceinture d\'astéroïdes',
    x: 'Métal, terres rares et glace attendent entre Ferrum et Colosse. Ouvrez la page <b>Ceinture</b>.', until: (c) => c.page === 'belt' || !!state.guide.v.belt },
  { id: 'deps', page: 'belt', sel: '#bt-body .bds', t: 'Les gisements', ok: true,
    x: 'Choisissez un gisement selon sa <b>pureté</b> et ce qu\'il contient. Il faut une <b>sonde de minage</b>, fabriquée au chantier stellaire.' },
  { id: 'drill', page: 'belt', sel: '#bt-body [data-drill]', t: 'Forer',
    x: 'Maintenez <b>Forer</b> (ou Espace) et gardez la puissance dans la <b>zone verte</b> : trop fort, le minerai est sale et la tête chauffe ; trop faible, c\'est lent.', until: () => state.belt.cont.length > 0 || state.belt.probes.some((p) => p.phase === 'back') },
  { id: 'cont', page: 'belt', sel: '#bt-body .cts', when: () => state.belt.cont.length > 0, t: 'Les conteneurs',
    x: '<b>Glissez</b> un conteneur sur une entrée de la raffinerie. Ctrl + clic : en prendre plusieurs du même minerai.', until: () => state.belt.ref.some((r) => r.q.length || r.cur) },
  { id: 'sep', page: 'belt', sel: '#bt-body .rf', when: () => state.belt.ref.some((r) => r.cur), t: 'Le séparateur', ok: true,
    x: 'Minerai et roche n\'ont pas la même densité. Placez la <b>coupure</b> entre les deux bosses et gardez le côté du minerai (en couleur) ; le reste part en scories.' },

  // ---------- Dyson ----------
  { id: 'dys', page: 'inst', tab: 'dyson', sel: '#in-cards #md-cv', when: () => state.dyson.pend > 0, lead: true, t: 'Poser un panneau',
    x: 'Cliquez une case de la sphère pour poser la sonde. Chaque voisin <b>+10 %</b> ; les cases <b>☀</b> rapportent ×1,8 mais une éruption peut les endommager. La meilleure case est surlignée en vert.', until: () => own('dyson') >= 1 },
];
export const PAGE_NAME = { tree: 'Recherche', inst: 'Modules', yard: 'Chantier', sys: 'Système', belt: 'Ceinture', feats: 'Hauts faits' };
