// Exploration d'un monde : un petit jeu façon démineur, joué quand une sonde d'exploration arrive.
// La grille cache des gisements (valeur 1 à 3), un site remarquable (valeur 4) et des dangers.
// Chaque case vide révélée affiche la somme des gisements voisins ; un danger coûte 2 balayages.
// Le résultat donne les propriétés du monde : sa richesse (×0,6 à ×1,5) et, si on l'a trouvé, son site remarquable.

export const GW = 10, GH = 6;
export const SCANS = 12, SCANS_PLUS = 4, HAZ_COST = 2;
export const N_DEP = 8, N_HAZ = 7;

// Sites remarquables : un par monde, propre à son type.
export const TRAITS = {
  ardente: [
    { id: 'miroir', name: 'Plaine de verre', desc: 'Une plaine vitrifiée qui renvoie la lumière : lasers orbitaux ×1,6.', kind: 'laser', x: 1.6 },
    { id: 'faille', name: 'Faille de magma', desc: 'Une faille ouverte sur le manteau : accélérateurs ×1,6.', kind: 'accel', x: 1.6 },
    { id: 'coeur', name: 'Cœur incandescent', desc: 'Un point chaud géant : toutes les méthodes de ce monde ×1,25.', all: 1.25 },
  ],
  rocheuse: [
    { id: 'filon', name: 'Filon de métaux lourds', desc: 'Un filon d\'osmium et de tungstène : catapultes lunaires ×1,6.', kind: 'catapulte', x: 1.6 },
    { id: 'plateau', name: 'Plateau équatorial', desc: 'Un sol plat tout autour de l\'équateur : accélérateurs ×1,6.', kind: 'accel', x: 1.6 },
    { id: 'cratere', name: 'Cratère riche', desc: 'Un impact ancien a concentré les métaux : toutes les méthodes de ce monde ×1,25.', all: 1.25 },
  ],
  gazeuse: [
    { id: 'tempete', name: 'Grande tempête', desc: 'Un cyclone éternel qui brasse les couches : capteurs d\'astéroïdes ×1,6.', kind: 'capteur', x: 1.6 },
    { id: 'aurore', name: 'Aurores permanentes', desc: 'Des ceintures de radiation très denses : pièges magnétiques ×1,6.', kind: 'magneto', x: 1.6 },
    { id: 'abysse', name: 'Abysse métallique', desc: 'L\'hydrogène métallique remonte près de la surface : toutes les méthodes ×1,25.', all: 1.25 },
  ],
  glacee: [
    { id: 'geyser', name: 'Geysers de deutérium', desc: 'De l\'eau lourde jaillit du sol : collisionneurs lunaires ×1,6.', kind: 'collune', x: 1.6 },
    { id: 'ombre', name: 'Vallée d\'ombre', desc: 'Une vallée où la température frôle le zéro absolu : extraction du vide ×1,6.', kind: 'vide', x: 1.6 },
    { id: 'reseau', name: 'Réseau cristallin', desc: 'Une glace ordonnée sur des kilomètres : toutes les méthodes ×1,25.', all: 1.25 },
  ],
};

let seedN = 1;
const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };

export function newSurvey(pid, ptype, plus) {
  seedN = Math.floor(Math.random() * 2147483646) + 1;
  const cells = Array.from({ length: GW * GH }, () => ({ t: 'e', v: 0, open: false }));
  const free = () => { for (;;) { const i = Math.floor(rnd() * cells.length); if (cells[i].t === 'e') return i; } };
  for (let k = 0; k < N_DEP; k++) { const i = free(); cells[i].t = 'd'; cells[i].v = 1 + Math.floor(rnd() * 3); }
  const ti = free(); cells[ti].t = 's'; cells[ti].v = 4;
  for (let k = 0; k < N_HAZ; k++) cells[free()].t = 'h';
  const list = TRAITS[ptype] || TRAITS.rocheuse;
  const sv = { pid, cells, scans: SCANS + (plus ? SCANS_PLUS : 0), found: 0, hits: 0, trait: list[Math.floor(rnd() * list.length)].id, gotTrait: false, done: false };
  // Le point d'atterrissage de la sonde : une case vide, révélée avec ses voisines sûres.
  const land = cells.map((c, i) => i).filter((i) => cells[i].t === 'e' && neigh(i).every((j) => cells[j].t !== 'h'));
  if (land.length) { const i = land[Math.floor(rnd() * land.length)]; reveal(sv, i, true); for (const j of neigh(i)) if (cells[j].t === 'e') reveal(sv, j, true); }
  return sv;
}
export function neigh(i) {
  const x = i % GW, y = Math.floor(i / GW), out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < GW && ny < GH) out.push(ny * GW + nx);
  }
  return out;
}
// Valeur des gisements voisins (ce que montre une case vide) et nombre de dangers voisins.
export const around = (sv, i) => neigh(i).reduce((a, j) => a + (sv.cells[j].t === 'd' || sv.cells[j].t === 's' ? sv.cells[j].v : 0), 0);
export const hazAround = (sv, i) => neigh(i).filter((j) => sv.cells[j].t === 'h').length;
export const totalValue = (sv) => sv.cells.reduce((a, c) => a + (c.t === 'd' || c.t === 's' ? c.v : 0), 0);

// Révéler une case. free : sans dépenser de balayage (atterrissage, cascade des zéros).
export function reveal(sv, i, free = false) {
  const c = sv.cells[i];
  if (sv.done || c.open) return null;
  if (!free) { if (sv.scans <= 0) return null; sv.scans--; }
  c.open = true;
  if (c.t === 'd' || c.t === 's') { sv.found += c.v; if (c.t === 's') sv.gotTrait = true; }
  else if (c.t === 'h') { sv.hits++; sv.scans = Math.max(0, sv.scans - HAZ_COST); }
  else if (around(sv, i) === 0 && hazAround(sv, i) === 0) for (const j of neigh(i)) if (sv.cells[j].t === 'e') reveal(sv, j, true);
  if (sv.scans <= 0) sv.done = true;
  return c.t;
}
// Résultat : la qualité (0 à 1) et la richesse du monde.
export function result(sv) {
  const q = Math.min(1, sv.found / Math.max(1, totalValue(sv)) * 1.6); // trouver ~60 % des gisements = la note maximale
  const rich = Math.max(0.6, 0.6 + 0.9 * q - 0.04 * sv.hits);
  return { q, rich: Math.round(rich * 100) / 100, trait: sv.gotTrait ? sv.trait : null };
}
// Exploration automatique : un résultat moyen.
export function autoResult(ptype, plus = false) {
  const list = TRAITS[ptype] || TRAITS.rocheuse;
  return { q: plus ? 0.65 : 0.5, rich: plus ? 1.2 : 1.05, trait: Math.random() < (plus ? 0.5 : 0.4) ? list[Math.floor(Math.random() * list.length)].id : null, auto: true };
}
export const traitOf = (ptype, id) => (TRAITS[ptype] || []).find((t) => t.id === id) || null;
