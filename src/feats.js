// Hauts faits : chacun donne +1 % de production (compté dans game.js). Vérifiés chaque seconde.
import { BUILDINGS, ALL_TECHS, PLANETS } from './data.js';
import { state, rate, tierOf, hasTech, colonized } from './game.js';

const owned = (id) => state.owned[id] || 0;
const totalOwned = () => BUILDINGS.reduce((a, b) => a + owned(b.id), 0);
const tiers = () => state.ups.length;
const fullTier = () => BUILDINGS.some((b) => tierOf(b.id) >= 5);
const n = (x) => x.toLocaleString('fr-FR');

// cat : regroupement dans la fenêtre ; secret : la condition reste cachée tant qu'il n'est pas obtenu.
export const FEATS = [
  ...[[1e3, 'Première étincelle'], [1e6, 'Un million de paires'], [1e9, 'Milliardaire du vide'], [1e12, 'Mille milliards'], [1e15, 'Billiard'], [1e18, 'Trillion']]
    .map(([v, name], i) => ({ id: `tot${i}`, cat: 'Production', name, desc: `Produire ${n(v)} AM au total.`, test: () => state.total >= v })),
  ...[[10, 'Ça tourne'], [1e3, 'Usine à paires'], [1e5, 'Fleuve d\'antimatière'], [1e7, 'Industrie stellaire'], [1e9, 'Torrent'], [1e11, 'Déluge']]
    .map(([v, name], i) => ({ id: `rate${i}`, cat: 'Production', name, desc: `Atteindre ${n(v)} AM par seconde.`, test: () => rate() >= v })),
  ...[[100, 'Doigt léger'], [1000, 'Tireur assidu'], [10000, 'Index d\'acier']]
    .map(([v, name], i) => ({ id: `clk${i}`, cat: 'Gestes', name, desc: `Tirer ${n(v)} fois à la main.`, test: () => state.clicks >= v })),
  ...[[1, 'Premier astéroïde'], [10, 'Chasseur de cailloux'], [50, 'Maître des orbites']]
    .map(([v, name], i) => ({ id: `ast${i}`, cat: 'Gestes', name, desc: `Capturer ${n(v)} astéroïde${v > 1 ? 's' : ''}.`, test: () => state.anomalies >= v })),
  ...[[1, 'Œil ouvert'], [25, 'Guetteur'], [100, 'Rien ne m\'échappe']]
    .map(([v, name], i) => ({ id: `ev${i}`, cat: 'Gestes', name, desc: `Attraper ${n(v)} anomalie${v > 1 ? 's' : ''} du ciel.`, test: () => (state.events || 0) >= v })),
  ...[[10, 'Couronne'], [50, 'Ceinture de feu'], [100, 'Mur de lumière'], [200, 'Soleil artificiel']]
    .map(([v, name], i) => ({ id: `las${i}`, cat: 'Construction', name, desc: `Posséder ${n(v)} lasers orbitaux.`, test: () => owned('laser') >= v })),
  ...[[100, 'Chantier'], [500, 'Métropole orbitale'], [1500, 'Mégapole du vide']]
    .map(([v, name], i) => ({ id: `own${i}`, cat: 'Construction', name, desc: `Posséder ${n(v)} installations en tout.`, test: () => totalOwned() >= v })),
  { id: 'tier1', cat: 'Construction', name: 'Premier palier', desc: 'Acheter un palier d\'amélioration.', test: () => tiers() >= 1 },
  { id: 'tier2', cat: 'Construction', name: 'Ingénieur', desc: 'Acheter 25 paliers.', test: () => tiers() >= 25 },
  { id: 'tier3', cat: 'Construction', name: 'Perfection', desc: 'Acquérir les cinq paliers d\'une méthode.', test: fullTier },
  { id: 'tier4', cat: 'Construction', name: 'Architecte', desc: 'Acheter 75 paliers.', test: () => tiers() >= 75 },
  ...[[5, 'Curieux'], [20, 'Chercheur'], [40, 'Savant'], [60, 'Encyclopédiste']]
    .map(([v, name], i) => ({ id: `res${i}`, cat: 'Recherche', name, desc: `Acquérir ${n(v)} recherches.`, test: () => state.techs.length >= v })),
  { id: 'auto', cat: 'Recherche', name: 'Les robots s\'en chargent', desc: 'Activer un achat automatique.', test: () => Object.values(state.auto || {}).some(Boolean) },
  { id: 'doc', cat: 'Recherche', name: 'Doctrinaire', desc: 'Adopter une doctrine.', test: () => state.techs.some((id) => id.startsWith('d-')) },
  { id: 'ph2', cat: 'Expansion', name: 'Au-delà du Berceau', desc: 'Atteindre le système solaire.', test: () => state.phase >= 1 },
  { id: 'col1', cat: 'Expansion', name: 'Premier pas', desc: 'Fonder une colonie.', test: () => state.colonies.length >= 1 },
  { id: 'col5', cat: 'Expansion', name: 'Empire du système', desc: 'Coloniser les cinq planètes.', test: () => PLANETS.every((p) => colonized(p.id)) },
  { id: 'dys', cat: 'Expansion', name: 'Sous la lumière', desc: 'Construire un essaim de Dyson.', test: () => owned('dyson') >= 1 },
  { id: 'ph3', cat: 'Expansion', name: 'Le germe', desc: 'Faire naître le germe du trou de ver.', test: () => state.phase >= 2 && hasTech('w-germe') },
  { id: 'worm', cat: 'Expansion', name: 'De l\'autre côté', desc: 'Ouvrir le trou de ver.', test: () => !!state.wormOpen },
  { id: 'fast2', cat: 'Défis', secret: true, name: 'Pressé', desc: 'Atteindre le système solaire en moins d\'une heure de jeu.', test: () => state.phase >= 1 && (state.phaseAt1 || Infinity) < 3600 },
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
  { id: 'fo5', cat: 'Ciel', name: 'Pêcheur d\'étoiles', desc: 'Laisser les capteurs récupérer 10 phénomènes.', test: () => (state.captured || 0) >= 10 },
];
const F = Object.fromEntries(FEATS.map((f) => [f.id, f]));
export const featOf = (id) => F[id];
// Renvoie les hauts faits nouvellement obtenus (et les ajoute à la partie).
export function checkFeats() {
  const got = [];
  for (const f of FEATS) if (!state.ach.includes(f.id)) { try { if (f.test()) { state.ach.push(f.id); got.push(f); } } catch { /* rien */ } }
  return got;
}
