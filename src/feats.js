// Hauts faits : chacun donne +1 % de production (compté dans game.js). Vérifiés chaque seconde.
import { BUILDINGS, ALL_TECHS, PLANETS } from './data.js';
import { state, rate, tierOf, hasTech, colonized } from './game.js';
import { laserMult, coilCenter, crewUsed, campMult, PART_IDS, PARTS } from './systems.js';
import { vacNowOf } from './vacuum.js';
import { fmt } from './format.js';

const owned = (id) => state.owned[id] || 0;
const totalOwned = () => BUILDINGS.reduce((a, b) => a + owned(b.id), 0);
const tiers = () => state.ups.length;
const fullTier = () => BUILDINGS.some((b) => tierOf(b.id) >= 5);
const n = (x) => (x >= 1e6 ? fmt(x) : x.toLocaleString('fr-FR'));

// Catégories : nom, couleur, picto, phrase.
export const FEAT_CATS = [
  { id: 'Production', c: '#ffe08c', i: '▲', d: 'Ce que vous avez produit, et à quel rythme.' },
  { id: 'Gestes', c: '#6fe8ff', i: '⌖', d: 'Tirs, astéroïdes et phénomènes attrapés à la main.' },
  { id: 'Modules', c: '#b48cff', i: '⚙', d: 'La maîtrise de chaque réglage : pic, bobines, anneau, ondes, trajectoires.' },
  { id: 'Construction', c: '#ff9c7a', i: '▣', d: 'Stations, installations et paliers.' },
  { id: 'Recherche', c: '#7fffd4', i: '⟁', d: 'L\'arbre, les équipes et l\'automatisation.' },
  { id: 'Expansion', c: '#8fd8e8', i: '➹', d: 'De Berceau au système solaire, puis au trou de ver.' },
  { id: 'Ceinture', c: '#d8c39a', i: '⛏', d: 'Forage, conteneurs et raffinerie.' },
  { id: 'Ciel', c: '#ffb86b', i: '✧', d: 'Les capteurs et les filets.' },
  { id: 'Défis', c: '#c6a8ff', i: '?', d: 'Des hauts faits cachés : à découvrir en jouant.' },
];
const vacBest = () => { const ids = PART_IDS.filter((k) => !PARTS[k].tech || hasTech(PARTS[k].tech)); const r = vacNowOf(state.vac, ids); return [Math.max(...ids.map((k) => r.sh[k])), r.eff]; };
// cat : regroupement ; secret : la condition reste cachée tant qu'il n'est pas obtenu ; prog : [actuel, but].
export const FEATS = [
  ...[[1e3, 'Première étincelle'], [1e6, 'Un million de paires'], [1e9, 'Milliardaire du vide'], [1e12, 'Mille milliards'], [1e15, 'Billiard'], [1e18, 'Trillion']]
    .map(([v, name], i) => ({ id: `tot${i}`, cat: 'Production', name, desc: `Produire ${n(v)} AM au total.`, test: () => state.total >= v, prog: () => [state.total, v] })),
  ...[[10, 'Ça tourne'], [1e3, 'Usine à paires'], [1e5, 'Fleuve d\'antimatière'], [1e7, 'Industrie stellaire'], [1e9, 'Torrent'], [1e11, 'Déluge']]
    .map(([v, name], i) => ({ id: `rate${i}`, cat: 'Production', name, desc: `Atteindre ${n(v)} AM par seconde.`, test: () => rate() >= v, prog: () => [rate(), v] })),
  ...[[100, 'Doigt léger'], [1000, 'Tireur assidu'], [10000, 'Index d\'acier']]
    .map(([v, name], i) => ({ id: `clk${i}`, cat: 'Gestes', name, desc: `Tirer ${n(v)} fois à la main.`, test: () => state.clicks >= v, prog: () => [state.clicks, v] })),
  ...[[1, 'Premier astéroïde'], [10, 'Chasseur de cailloux'], [50, 'Maître des orbites']]
    .map(([v, name], i) => ({ id: `ast${i}`, cat: 'Gestes', name, desc: `Capturer ${n(v)} astéroïde${v > 1 ? 's' : ''}.`, test: () => state.anomalies >= v, prog: () => [state.anomalies, v] })),
  ...[[1, 'Œil ouvert'], [25, 'Guetteur'], [100, 'Rien ne m\'échappe']]
    .map(([v, name], i) => ({ id: `ev${i}`, cat: 'Gestes', name, desc: `Attraper ${n(v)} anomalie${v > 1 ? 's' : ''} du ciel.`, test: () => (state.events || 0) >= v, prog: () => [state.events || 0, v] })),
  ...[[10, 'Couronne'], [50, 'Ceinture de feu'], [100, 'Mur de lumière'], [200, 'Soleil artificiel']]
    .map(([v, name], i) => ({ id: `las${i}`, cat: 'Construction', name, desc: `Posséder ${n(v)} lasers orbitaux.`, test: () => owned('laser') >= v, prog: () => [owned('laser'), v] })),
  ...[[100, 'Chantier'], [500, 'Métropole orbitale'], [1500, 'Mégapole du vide']]
    .map(([v, name], i) => ({ id: `own${i}`, cat: 'Construction', name, desc: `Posséder ${n(v)} installations en tout.`, test: () => totalOwned() >= v, prog: () => [totalOwned(), v] })),
  { id: 'tier1', cat: 'Construction', name: 'Premier palier', desc: 'Acheter un palier d\'amélioration.', test: () => tiers() >= 1 },
  { id: 'tier2', cat: 'Construction', name: 'Ingénieur', desc: 'Acheter 25 paliers.', test: () => tiers() >= 25, prog: () => [tiers(), 25] },
  { id: 'tier3', cat: 'Construction', name: 'Perfection', desc: 'Acquérir les cinq paliers d\'une méthode.', test: fullTier },
  { id: 'tier4', cat: 'Construction', name: 'Architecte', desc: 'Acheter 75 paliers.', test: () => tiers() >= 75, prog: () => [tiers(), 75] },
  ...[['magneto', 50, 'Champ de capture'], ['accel', 50, 'Forêt d\'anneaux'], ['vide', 50, 'Mer de Casimir'], ['catapulte', 25, 'Rails jumeaux'], ['collune', 25, 'Couronne lunaire']]
    .map(([b, v, name]) => ({ id: `own-${b}`, cat: 'Construction', name, desc: `Posséder ${v} ${BUILDINGS.find((x) => x.id === b).units}.`, test: () => owned(b) >= v, prog: () => [owned(b), v] })),
  // Modules : la maîtrise des réglages.
  { id: 'm-pic', cat: 'Modules', name: 'Dans le mille', desc: 'Mettre la fréquence des lasers pile sur le pic (rendement ×1,29 ou plus).', test: () => laserMult(state) >= 1.29 },
  { id: 'm-coil', cat: 'Modules', name: 'Équilibriste', desc: 'Centrer les trois bobines des pièges à 98 % ou plus.', test: () => (state.owned.magneto || 0) > 0 && coilCenter(state) >= 0.98 },
  ...[[5, 'Premier croisement'], [10, 'Synchrotron'], [20, 'Collision parfaite'], [40, 'Grand collisionneur']]
    .map(([v, name], i) => ({ id: `m-acc${i}`, cat: 'Modules', name, desc: `Monter un combo ×${v} dans l'anneau des accélérateurs.`, test: () => (state.acc.best || 0) >= v, prog: () => [state.acc.best || 0, v] })),
  { id: 'm-vac', cat: 'Modules', name: 'Chambre accordée', desc: 'Régler le vide à 90 % d\'une particule avec 90 % d\'énergie captée.', test: () => (state.owned.vide || 0) > 0 && vacBest()[0] >= 0.9 && vacBest()[1] >= 0.9 },
  { id: 'm-traj', cat: 'Modules', name: 'Fil d\'Ariane', desc: 'Calculer une trajectoire de cargos précise à 95 %.', test: () => state.traj.valid > 0 && state.traj.q >= 0.95 },
  { id: 'm-traj2', cat: 'Modules', name: 'Navigateur', desc: 'Faire 25 calculs de trajectoire.', test: () => (state.traj.n || 0) >= 25, prog: () => [state.traj.n || 0, 25] },
  { id: 'm-cargo', cat: 'Modules', name: 'Pont de fret', desc: 'Faire arriver 1 000 cargos lunaires.', test: () => (state.traj.arr || 0) >= 1000, prog: () => [state.traj.arr || 0, 1000] },
  { id: 'm-camp', cat: 'Modules', name: 'Campagne au long cours', desc: 'Pousser une campagne du collisionneur à ×1,8.', test: () => (state.owned.collune || 0) > 0 && campMult(state) >= 1.8 },
  { id: 'm-crew', cat: 'Modules', name: 'Laboratoire plein', desc: 'Affecter 6 chercheurs sur la Lune.', test: () => crewUsed(state) >= 6, prog: () => [crewUsed(state), 6] },
  ...[[5, 'Curieux'], [20, 'Chercheur'], [40, 'Savant'], [60, 'Encyclopédiste']]
    .map(([v, name], i) => ({ id: `res${i}`, cat: 'Recherche', name, desc: `Acquérir ${n(v)} recherches.`, test: () => state.techs.length >= v, prog: () => [state.techs.length, v] })),
  { id: 'auto', cat: 'Recherche', name: 'Les robots s\'en chargent', desc: 'Activer un achat automatique.', test: () => Object.values(state.auto || {}).some(Boolean) },
  { id: 'crew1', cat: 'Recherche', name: 'Relève', desc: 'Affecter une équipe à une automatisation.', test: () => state.crews.length >= 1 },
  { id: 'crew4', cat: 'Recherche', name: 'Pilote automatique', desc: 'Faire tourner quatre automatisations en même temps.', test: () => state.crews.length >= 4, prog: () => [state.crews.length, 4] },
  { id: 'doc', cat: 'Recherche', name: 'Doctrinaire', desc: 'Adopter une doctrine.', test: () => state.techs.some((id) => id.startsWith('d-')) },
  { id: 'exp', cat: 'Expansion', name: 'Cap sur les étoiles', desc: 'Rechercher l\'expédition interplanétaire.', test: () => hasTech('l-nav') },
  { id: 'ph2', cat: 'Expansion', name: 'Au-delà du Berceau', desc: 'Atteindre le système solaire.', test: () => state.phase >= 1 },
  { id: 'col1', cat: 'Expansion', name: 'Premier pas', desc: 'Fonder une colonie.', test: () => state.colonies.length >= 1 },
  { id: 'col5', cat: 'Expansion', name: 'Empire du système', desc: 'Coloniser les cinq planètes.', test: () => PLANETS.every((p) => colonized(p.id)) },
  { id: 'dys', cat: 'Expansion', name: 'Sous la lumière', desc: 'Construire un essaim de Dyson.', test: () => owned('dyson') >= 1 },
  { id: 'ph3', cat: 'Expansion', name: 'Le germe', desc: 'Faire naître le germe du trou de ver.', test: () => state.phase >= 2 && hasTech('w-germe') },
  { id: 'worm', cat: 'Expansion', name: 'De l\'autre côté', desc: 'Ouvrir le trou de ver.', test: () => !!state.wormOpen },
  { id: 'fast2', cat: 'Défis', secret: true, name: 'Pressé', desc: 'Atteindre le système solaire en moins de 3 h de jeu.', test: () => state.phase >= 1 && (state.phaseAt1 || Infinity) < 3 * 3600 },
  { id: 'night', cat: 'Défis', secret: true, name: 'Veilleur', desc: 'Jouer 8 heures.', test: () => (state.playTime || 0) >= 8 * 3600 },
  { id: 'still', cat: 'Défis', secret: true, name: 'Les mains dans les poches', desc: 'Atteindre 1 000 AM/s en ayant tiré moins de 50 fois.', test: () => rate() >= 1000 && state.clicks < 50 },
  { id: 'double', cat: 'Défis', secret: true, name: 'Coup double', desc: 'Avoir deux bonus temporaires en même temps.', test: () => state.buffs.filter((b) => b.until > Date.now()).length >= 2 },
  { id: 'answer', cat: 'Défis', secret: true, name: 'La réponse', desc: 'Posséder exactement 42 exemplaires d\'une méthode.', test: () => BUILDINGS.some((b) => owned(b.id) === 42) },
  { id: 'hoard', cat: 'Défis', secret: true, name: 'Épargnant', desc: 'Avoir en stock l\'équivalent d\'une heure de production.', test: () => rate() > 10 && state.am >= rate() * 3600 },
  { id: 'all', cat: 'Défis', secret: true, name: 'Tout savoir', desc: 'Acquérir toutes les recherches (sauf les doctrines).', test: () => ALL_TECHS.every((t) => (t.effect && t.effect.doctrine) || hasTech(t.id)) },
  // Ceinture d'astéroïdes
  { id: 'be0', cat: 'Ceinture', name: 'Premier forage', desc: 'Rapporter un premier conteneur de la ceinture.', test: () => state.belt && (state.belt.cont.length > 0 || state.belt.cseq > 1) },
  { id: 'be1', cat: 'Ceinture', name: 'Fondeur', desc: 'Raffiner 100 t de métal.', test: () => state.ore && state.ore.metal >= 100 },
  { id: 'be2', cat: 'Ceinture', name: 'Terres rares', desc: 'Avoir 50 t de terres rares en stock.', test: () => state.ore && state.ore.rare >= 50 },
  { id: 'be3', cat: 'Ceinture', name: 'Porteur d\'eau', desc: 'Avoir 200 t de glace en stock.', test: () => state.ore && state.ore.glace >= 200 },
  { id: 'be4', cat: 'Ceinture', name: 'Tête brûlée', desc: 'Bloquer une foreuse en surchauffe.', secret: true, test: () => state.belt && state.belt.probes.some((p) => p.jam > 0) },
  { id: 'fo5', cat: 'Ciel', name: 'Pêcheur d\'étoiles', desc: 'Laisser les capteurs récupérer 10 phénomènes.', test: () => (state.captured || 0) >= 10, prog: () => [state.captured || 0, 10] },
  { id: 'fo6', cat: 'Ciel', name: 'Rien ne passe', desc: 'Laisser les capteurs récupérer 100 phénomènes.', test: () => (state.captured || 0) >= 100, prog: () => [state.captured || 0, 100] },
  { id: 'fo7', cat: 'Ciel', name: 'Flotte de remorqueurs', desc: 'Posséder 25 capteurs d\'astéroïdes.', test: () => owned('capteur') >= 25, prog: () => [owned('capteur'), 25] },
  { id: 'fo8', cat: 'Ciel', name: 'Filet tendu', desc: 'Tendre les filets de Lagrange.', test: () => hasTech('a-filet') },
];
const F = Object.fromEntries(FEATS.map((f) => [f.id, f]));
export const featOf = (id) => F[id];
// Renvoie les hauts faits nouvellement obtenus (et les ajoute à la partie).
export function checkFeats() {
  const got = [];
  state.achAt ||= {};
  for (const f of FEATS) if (!state.ach.includes(f.id)) { try { if (f.test()) { state.ach.push(f.id); state.achAt[f.id] = state.playTime || 0; got.push(f); } } catch { /* rien */ } }
  return got;
}
