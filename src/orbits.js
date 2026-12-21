// Géométrie de la carte du système (vue de dessus), partagée par la page Système et le calcul de tir.
// Unité : la racine de la distance en UA (les mondes lointains restent sur la carte).
import { PLANETS } from './data.js';

const IDX = { planet: 2.2 };
PLANETS.forEach((p, i) => { IDX[p.id] = i; });
export const AU = Object.fromEntries([['planet', 1], ...PLANETS.map((p) => [p.id, p.au])]);
export function worldXY(id, t) {
  if (id === 'sun') return [0, 0];
  const au = AU[id], a = IDX[id] * 1.7 + t * 0.02 / Math.pow(au, 1.5), r = Math.sqrt(au);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.92];
}
// Trajectoire de tir : depuis Berceau, angle a (0 à 1 = un tour), poussée p (0 à 1), courbure c (−1 à 1).
// Score : 1 si elle finit sur la cible, 0 si elle passe loin. Assistance : un autre monde frôlé en route.
export const SHOT_LEN = 3.6, SHOT_TOL = 0.55, ASSIST_R = 0.2;
export function shot(t, to, a, p, c) {
  const H = worldXY('planet', t), T = worldXY(to, t);
  const ang = a * Math.PI * 2, L = 0.1 + p * SHOT_LEN;
  const E = [H[0] + Math.cos(ang) * L, H[1] + Math.sin(ang) * L];
  const M = [(H[0] + E[0]) / 2 - Math.sin(ang) * c * L * 0.5, (H[1] + E[1]) / 2 + Math.cos(ang) * c * L * 0.5];
  const pts = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40, q = 1 - u; pts.push([q * q * H[0] + 2 * q * u * M[0] + u * u * E[0], q * q * H[1] + 2 * q * u * M[1] + u * u * E[1]]); }
  const miss = Math.hypot(E[0] - T[0], E[1] - T[1]);
  const score = Math.max(0, 1 - miss / SHOT_TOL);
  let assist = null;
  for (const id of Object.keys(AU)) {
    if (id === 'planet' || id === to) continue;
    const W = worldXY(id, t);
    if (pts.slice(5, 36).some((pt) => Math.hypot(pt[0] - W[0], pt[1] - W[1]) < ASSIST_R)) { assist = id; break; }
  }
  return { H, T, E, M, pts, score, assist };
}
// Durée du vol selon la qualité du tir : de ×0,6 (tir parfait) à ×1,6 (tir raté), ×0,75 avec une assistance.
export const shotFactor = (score, assist) => (1.6 - score) * (assist ? 0.75 : 1);
