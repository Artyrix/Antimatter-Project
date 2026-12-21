// Extraction du vide : trois ondes couplées excitent le vide entre les plaques. Chaque particule résonne dans sa bande
// du spectre ; l'énergie qui y tombe la produit, celle qui tombe à côté est perdue. Les ondes interfèrent (phases) et
// chaque curseur déplace aussi les deux autres. Chaque « chambre » (graine) tire de nouvelles bandes et de nouveaux
// couplages : pour changer la répartition, on réamorce une chambre et on règle à nouveau. Jamais de réglage parfait.
const TAU = Math.PI * 2, N = 160;
export const VAC_W = 0.03;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cache = { key: '', C: null };
// La chambre se déduit de sa graine et des particules disponibles (rien de lourd dans la sauvegarde).
export function chamber(seed, ids) {
  const key = seed + ':' + ids.join(',');
  if (cache.key === key) return cache.C;
  const r = mulberry(seed), order = ids.slice().sort(() => r() - 0.5), n = order.length, bands = {};
  order.forEach((k, i) => { const slot = (i + 0.5) / n; bands[k] = { c: 0.08 + 0.84 * (slot + (r() - 0.5) * 0.5 / n), w: 0.035 + r() * 0.03 }; });
  const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : (r() < 0.5 ? -1 : 1) * (0.18 + r() * 0.22))));
  const D = [0, 1, 2].map(() => [0, 1, 2].map(() => (r() - 0.5) * 9));
  const ph = [0, 1, 2].map(() => r() * TAU), amp = [0, 1, 2].map(() => 0.8 + r() * 0.4), floor = 0.015 + r() * 0.025;
  cache.key = key; cache.C = { bands, M, D, ph, amp, floor };
  return cache.C;
}
const G = (x, w) => Math.exp(-(x * x) / (2 * w * w));
export const waveFreqs = (C, s) => [0, 1, 2].map((i) => Math.min(0.98, Math.max(0.02, 0.5 + [0, 1, 2].reduce((a, j) => a + C.M[i][j] * (s[j] - 0.5), 0))));
export const wavePhases = (C, s) => [0, 1, 2].map((i) => C.ph[i] + [0, 1, 2].reduce((a, j) => a + C.D[i][j] * s[j], 0));
export function spectrum(C, s, n = N) {
  const f = waveFreqs(C, s), ph = wavePhases(C, s), out = new Float32Array(n);
  for (let k = 0; k < n; k++) { const x = k / (n - 1); let re = 0, im = 0;
    for (let i = 0; i < 3; i++) { const g = C.amp[i] * G(x - f[i], VAC_W); re += g * Math.cos(ph[i]); im += g * Math.sin(ph[i]); }
    out[k] = re * re + im * im; }
  return out;
}
// Répartition entre les particules et part de l'énergie captée (le reste est perdu).
export function vacShares(C, s, ids) {
  const sp = spectrum(C, s); let tot = 0; for (const v of sp) tot += v;
  const E = {}; let inb = 0;
  for (const k of ids) { const b = C.bands[k]; let e = 0; for (let i = 0; i < N; i++) e += sp[i] * G(i / (N - 1) - b.c, b.w); E[k] = e; inb += e; }
  // Plancher : un peu de tout toujours, plus le « bruit » de l'énergie perdue, réparti au hasard entre les bandes.
  const lost = Math.max(0, tot / 1.6 - inb), fl = C.floor * Math.max(inb, 1e-6) + 0.35 * lost / ids.length, sum = inb + fl * ids.length, sh = {};
  for (const k of ids) sh[k] = (E[k] + fl) / sum;
  return { sh, eff: Math.min(1, inb / Math.max(1e-9, tot) * 1.6) };
}
export const freshVac = () => ({ seed: 1, s: [0.5, 0.5, 0.5], open: false, sh: null, eff: 0.85, n: 0, autoAt: 0, want: '' });
export function vacOpen(v) { v.seed = (Math.random() * 1e9) | 0; v.s = [Math.random(), Math.random(), Math.random()]; v.open = true; v.n = (v.n || 0) + 1; }
export function vacValidate(v, ids) { const r = vacShares(chamber(v.seed, ids), v.s, ids); v.sh = r.sh; v.eff = r.eff; v.open = false; return r; }
// Automate : nouvelle chambre, cherche un réglage qui favorise « want » jusqu'à un plafond (il ne vise pas la perfection).
export function vacAuto(v, ids, want, cap) {
  v.seed = (Math.random() * 1e9) | 0; const C = chamber(v.seed, ids);
  let best = null, bs = -1;
  for (let t = 0; t < 160; t++) { const s = [Math.random(), Math.random(), Math.random()], r = vacShares(C, s, ids), sc = Math.min(r.sh[want] || 0, cap) + 0.25 * r.eff; if (sc > bs) { bs = sc; best = [s, r]; } }
  v.s = best[0]; v.sh = best[1].sh; v.eff = best[1].eff; v.open = false; v.want = want;
  return best[1];
}
// Débit total : ×0,5 sans énergie captée, ×1 vers 83 %, ×1,1 au mieux.
export const vacYield = (v) => 0.5 + 0.6 * (v.eff ?? 0.85);
