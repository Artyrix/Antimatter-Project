// Guide intégré : une explication courte pour chaque nouvelle chose, au moment où on la rencontre,
// posée à côté de l'élément concerné. Une étape se termine quand on a fait le geste (until),
// ou d'un clic sur « Compris » (ok). lead : l'étape guide jusqu'à sa page (bouton du menu, onglet).
// sel : sélecteur de l'élément ; '@planet' = la planète au centre de la scène.
import { state, hasTech, nextTier, tierOf, yardOpen } from './game.js';
import { laserMult, coilCenter, crewUsed } from './systems.js';

const own = (id) => state.owned[id] || 0;
const y = () => state.yard;
// Annonce d'un module débloqué : « vous avez débloqué ça », sur le bouton de construction.
const unlocked = (b, tech, t, x) => ({ id: `new-${b}`, page: null, sel: `#pr-list [data-buy="${b}"]`, when: () => hasTech(tech) && own(b) === 0, t: `Débloqué : ${t}`, x, until: () => own(b) >= 1 });

export const GUIDE_STEPS = [
  // ---------- Premiers pas ----------
  { id: 'click', page: null, sel: '@planet', t: 'Tirer sur Berceau',
    x: 'Cliquez sur la planète : chaque tir de laser crée un peu d\'<b>antimatière</b> (AM).', until: () => state.clicks >= 3 || own('laser') >= 1 },
  { id: 'am', page: null, sel: '#res', t: 'Votre antimatière', ok: true,
    x: 'Votre stock d\'antimatière, et en dessous ce que vous gagnez <b>par seconde</b>. Elle sert à tout bâtir.' },
  { id: 'buy', page: null, sel: '#pr-list [data-buy="laser"]', when: () => state.am >= 12 || own('laser') > 0, t: 'Première station',
    x: 'Construisez une <b>station laser</b> : elle tire seule, sans clic. Chaque achat coûte un peu plus cher que le précédent.', until: () => own('laser') >= 1 },
  { id: 'mods', page: '*', sel: '#inst-btn:not([hidden])', when: () => own('laser') >= 1, lead: true, t: 'Les modules',
    x: 'Votre première station tire. Chaque méthode de production a un <b>module</b> qui se règle à la main : ouvrez la page <b>Modules</b> pour régler vos lasers.', until: (c) => c.page === 'inst' || !!state.guide.v.inst },
  { id: 'laser', page: 'inst', tab: 'laser', lead: true, when: () => !!state.guide.v.inst, sel: '#in-cards [data-tool] .psl', t: 'Viser le pic',
    x: 'Le pic d\'absorption de Berceau <b>dérive</b>. Glissez la fréquence pour mettre le trait blanc sur le pic : sur le pic les lasers rendent ×1,3, loin ×0,7. À gauche, les faisceaux brillent plus quand c\'est bien réglé.', until: () => laserMult(state) >= 1.2 },
  { id: 'head', page: 'inst', sel: '#in-cards .md-k', t: 'Les chiffres du module', ok: true,
    x: 'En direct : la production du module, par unité, sa part dans le total, l\'effet de vos réglages. La courbe en bas montre les deux dernières minutes.' },
  { id: 'pin', page: 'inst', tab: 'laser', sel: '#in-cards [data-pin="laser"]', t: 'Épingler le réglage',
    x: 'Le pic continue de dériver : il faudra revenir le viser. <b>Épinglez</b> ce réglage : vous revenez sur la vue 3D, où il reste dans une petite fenêtre avec le rendement.', until: () => (state.pins || []).includes('laser') },
  { id: 'pinw', page: null, sel: '#pins [data-pinw="laser"]', when: () => (state.pins || []).includes('laser'), t: 'Le raccourci',
    x: 'Le réglage des lasers est maintenant sur la vue 3D. Déplacez la fenêtre par sa barre ; <b>⤢</b> ouvre le module complet, <b>✕</b> ferme le raccourci (par exemple une fois le module automatisé). Chaque module a son épingle.', ok: true },
  { id: 'qty', page: null, sel: '#pr-qty', when: () => own('laser') >= 1, t: 'Acheter par lots', ok: true,
    x: 'Achetez par 1, 10, 100, ou le maximum possible d\'un coup.' },
  { id: 'tier', page: null, sel: '#pr-list [data-up]', when: () => { const n = nextTier('laser'); return !!(n && n.ready); }, t: 'Un palier est prêt',
    x: 'En construisant assez de stations, un <b>palier</b> se débloque : une amélioration qui renforce toute la méthode. Achetez-le.', until: () => tierOf('laser') >= 1 },
  { id: 'labo', page: null, sel: '#pr-list [data-buy="labo"]', when: () => own('laser') >= 3, t: 'Le laboratoire',
    x: 'Sur la Lune, le laboratoire produit des <b>points de recherche</b> (PR), la monnaie de l\'arbre de recherche.', until: () => own('labo') >= 1 },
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

  // ---------- Rythme : production demandée, automatisation, expédition ----------
  { id: 'need', page: 'tree', sel: '#rt-card .rc-need', t: 'Une production minimale', ok: true,
    x: 'Les recherches qui ouvrent un <b>nouveau module</b> demandent aussi un niveau de production. Pas de raccourci : bien régler ce que vous avez déjà, c\'est ce qui y mène.' },
  { id: 'autonew', page: '*', sel: '#tree-btn', when: () => hasTech('t-part'), t: 'L\'automatisation arrive', ok: true,
    x: 'Lasers, pièges, laboratoires, accélérateurs : ça fait beaucoup à tenir. La partie <b>Automatisation</b> de l\'arbre s\'ouvre : chaque recherche rend un module capable de se régler seul, un peu moins bien qu\'à la main.' },
  { id: 'exped', page: null, sel: '#boss:not([hidden])', when: () => hasTech('l-nav') && state.phase === 0, t: 'L\'expédition', ok: true,
    x: 'Berceau et la Lune n\'ont plus qu\'un but : réunir le <b>carburant</b> de l\'expédition. Poussez chaque module au maximum ; jauge pleine, l\'expédition part vers le système solaire.' },

  // ---------- Modules ----------
  unlocked('magneto', 't-mag', 'les pièges magnétiques', 'Une deuxième source : des pièges qui captent les antiprotons du champ de Berceau. Construisez-en un, il a son propre réglage.'),
  unlocked('accel', 't-part', 'les accélérateurs', 'Des faisceaux qui se percutent dans un anneau. Construisez-en un pour découvrir l\'anneau à combos.'),
  unlocked('vide', 't-qed', 'l\'extraction du vide', 'Des plateformes qui arrachent des particules au vide : la matière des meilleures recettes des accélérateurs.'),
  unlocked('catapulte', 't-orb', 'la catapulte lunaire', 'Un rail qui lance des cargos de la Lune vers Berceau, à condition de bien calculer leur trajectoire.'),
  unlocked('collune', 't-col', 'le collisionneur lunaire', 'Un anneau autour de la Lune : des collisions plus propres, qui rendent de plus en plus si on garde la même recette.'),
  unlocked('capteur', 't-capt', 'les capteurs d\'astéroïdes', 'Des remorqueurs qui capturent seuls les astéroïdes de passage.'),
  { id: 'abl', page: 'inst', sel: '#in-cards .ab.lock', t: 'Automatiser plus tard', ok: true,
    x: 'Ce bloc indique la recherche (ligne <b>Automatisation</b> de l\'arbre) qui permettra au module de se régler seul.' },
  { id: 'mag', page: 'inst', tab: 'magneto', sel: '#in-cards [data-tool] .pin-in', when: () => own('magneto') >= 1, lead: true, t: 'Le réglage des pièges',
    x: 'Voilà vos pièges. Leurs trois bobines <b>dérivent</b> : ramenez chaque curseur <b>au plus près du centre</b> : plus elles sont centrées, plus les pièges rendent ; déséquilibré, le nuage fuit. Ce réglage aussi peut s\'épingler sur la vue 3D.', until: () => coilCenter(state) >= 0.9 || (state.coilFix || 0) >= 1 },
  { id: 'acc', page: 'inst', tab: 'accel', sel: '#in-cards [data-pcv="accel"]', when: () => own('accel') >= 1, lead: true, t: 'L\'anneau à combos',
    x: 'Voilà l\'anneau. Deux paquets partent vers le <b>point de collision</b> (zone verte) ; le cercle se referme quand ils arrivent. <b>Cliquez dans l\'anneau</b> au contact : combo +1, le faisceau accélère. Manqué, ils refont un tour ; trois ratés d\'affilée et le combo retombe à zéro.', until: () => state.acc.combo >= 3 },
  { id: 'rec', page: 'inst', tab: 'accel', sel: '#in-cards [data-tool] .pin-ch', when: () => own('vide') >= 1 || Object.values(state.part || {}).some((v) => v > 0), t: 'Les recettes', ok: true,
    x: 'Les meilleures recettes rendent plus mais <b>consomment des particules</b> (en haut de la page). Sans réserve, le rendement retombe.' },
  { id: 'vide', page: 'inst', tab: 'vide', sel: '#in-cards [data-tool] .psl.wv', when: () => own('vide') >= 1, lead: true, t: 'Le réglage du vide',
    x: 'Voilà la chambre du vide. Trois ondes répartissent les particules arrachées au vide. Bougez les ondes pour que le spectre tombe dans la bande de la particule voulue : chaque curseur bouge aussi les autres, et deux ondes proches interfèrent. La répartition suit en direct.', until: () => (state.vac.n || 0) >= 1 },
  { id: 'labs', page: 'inst', tab: 'labo', sel: '#in-cards [data-tool] .pin-in', when: () => own('labo') >= 1 && state.guide.v.inst, t: 'Les chercheurs',
    x: 'Répartissez les chercheurs avec + et − : théorie = plus de points, ingénierie = recherches plus rapides, observation = plus d\'événements du ciel.', until: () => crewUsed(state) >= 1 },
  { id: 'cat', page: 'inst', tab: 'catapulte', sel: '#in-cards [data-pcv="catapulte"]', when: () => own('catapulte') >= 1, lead: true, t: 'La trajectoire des cargos',
    x: 'Voilà la catapulte, vue du dessus : les cargos partent de la Lune. <b>Tirez la poignée blanche</b> pour que la trajectoire passe dans le <b>couloir vert</b>, puis <b>Calculer</b>. Le calcul ne reste bon qu\'un temps : il faudra le refaire. Les soutes, dessous, choisissent ce que portent les cargos.', until: () => state.traj.n >= 1 },
  { id: 'coll', page: 'inst', tab: 'collune', sel: '#in-cards [data-tool] .pin-ch', when: () => own('collune') >= 1, lead: true, t: 'Les campagnes', ok: true,
    x: 'Choisissez une recette et <b>gardez-la</b> : le rendement monte avec la durée de la campagne. En changer repart de zéro.' },
  { id: 'pinx', page: null, sel: '#pins .fw', when: () => (state.pins || []).some((id) => state.crews.includes({ laser: 'autoaim', magneto: 'autocoil', accel: 'autosync', vide: 'autofocus', collune: 'autorecipe', dyson: 'autodyson' }[id])), t: 'Plus besoin du raccourci', ok: true,
    x: 'Ce module tourne maintenant seul : vous pouvez fermer son raccourci avec <b>✕</b>. L\'épingle reste disponible sur la page Modules.' },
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
  { id: 'colo', page: null, sel: '#pr-sys', when: () => state.explored.length > 0 && !state.colonies.length, t: 'Débloqué : un nouveau système', ok: true,
    x: 'Un système découvert se bâtit <b>directement d\'ici</b> : choisissez-le en haut de la fenêtre Production (ou d\'un clic sur la vue du système stellaire), puis construisez comme à Berceau. Sa fiche montre les méthodes que son monde <b>favorise</b> ou pénalise, et sa <b>richesse</b>.' },

  { id: 'modsys', page: 'inst', sel: '#in-sys', when: () => state.colonies.length > 0, t: 'Débloqué : les modules de chaque système', ok: true,
    x: 'Chaque système a <b>ses propres modules</b> : son pic laser, ses bobines, son anneau… Choisissez le système en haut de la page Modules (ou dans la fenêtre Production). Une automatisation y prend <b>une équipe par module et par système</b>, et plus il y a de modules automatisés dans l\'empire, plus il faut d\'<b>améliorations</b> pour que les automates suivent.' },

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
