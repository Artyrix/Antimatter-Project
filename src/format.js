// Nombres en français, échelle longue (million, milliard, billion…), toujours avec l'unité AM.
const NAMES = ['million', 'milliard', 'billion', 'billiard', 'trillion', 'trilliard', 'quadrillion', 'quadrilliard',
  'quintillion', 'quintilliard', 'sextillion', 'sextilliard', 'septillion', 'septilliard', 'octillion', 'octilliard',
  'nonillion', 'nonilliard', 'décillion', 'décilliard'];

const loc = (v, min, max) => v.toLocaleString('fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max });

// precise : compteur principal, décimales fixes pour voir la progression en continu.
export function fmt(n, precise = false) {
  if (!isFinite(n)) return '∞';
  if (n < 0) n = 0;
  if (n < 1e6) {
    if (precise) return loc(n, 2, 2);
    if (n < 10) return loc(n, 0, 2);
    if (n < 1000) return loc(n, 0, 1);
    return loc(n, 0, 0);
  }
  const e = Math.floor(Math.log10(n) / 3 + 1e-9) * 3;
  const idx = e / 3 - 2;
  if (idx < NAMES.length) {
    const v = n / Math.pow(10, e);
    const name = NAMES[idx] + (v >= 2 ? 's' : '');
    const d = precise ? 3 : v < 100 ? 2 : 1;
    return `${loc(v, precise ? d : 0, d)} ${name}`;
  }
  const [m, x] = n.toExponential(3).split('e');
  return `${m.replace('.', ',')} × 10^${Number(x)}`;
}

export const am = (n, precise = false) => `${fmt(n, precise)} AM`;
export const pr = (n) => `${fmt(n)} PR`;
// Unité de production d'une méthode (AM ou points de recherche).
export const unitOf = (b) => (b.res === 'rp' ? 'PR' : 'AM');

export function duration(secs) {
  secs = Math.round(secs);
  if (secs < 60) return `${secs} s`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')}`;
}

// Compteur vivant : le nombre de décimales s'adapte à la production pour que le dernier chiffre
// bouge toujours (entre ~3 et ~40 fois par seconde). Renvoie le texte et la valeur du dernier chiffre.
export function fmtLive(n, d) {
  if (!isFinite(n)) return { head: '∞', tail: '', name: '', unit: 1 };
  if (n < 0) n = 0;
  let e = 0, name = '';
  if (n >= 1e6) {
    e = Math.floor(Math.log10(n) / 3 + 1e-9) * 3;
    const idx = e / 3 - 2;
    if (idx >= NAMES.length) { const [m, x] = n.toExponential(3).split('e'); return { head: `${m.replace('.', ',')} × 10^${Number(x)}`, tail: '', name: '', unit: Math.pow(10, Number(x) - 3) }; }
    const v0 = n / Math.pow(10, e);
    name = NAMES[idx] + (v0 >= 2 ? 's' : '');
  }
  const unit = Math.pow(10, e - d);
  const k = Math.floor(n / unit + 1e-7);
  const v = k / Math.pow(10, d);
  const s = loc(v, d, d);
  const cut = d >= 2 ? 2 : d === 1 ? 1 : 0;
  return { head: cut ? s.slice(0, -cut) : s, tail: cut ? s.slice(-cut) : '', name, unit, step: k };
}
// Vitesse visée pour le dernier chiffre (changements par seconde) : elle grandit avec la production,
// pour que l'on sente le compteur accélérer quand on produit plus.
export const liveSpeed = (r) => Math.max(2, Math.min(30, 1.5 + 3.4 * Math.log10(1 + r)));
// Nombre de décimales pour une valeur n et un débit r (par seconde).
export function liveDecimals(n, r, cur) {
  const e = n >= 1e6 ? Math.floor(Math.log10(n) / 3 + 1e-9) * 3 : 0;
  const max = e ? 6 : 2;
  if (!(r > 0)) return Math.min(max, e ? 3 : 2);
  const f = liveSpeed(r);
  const ideal = Math.max(0, Math.min(max, Math.round(e - Math.log10(r / f))));
  if (cur == null || cur > max) return ideal;
  const speed = r / Math.pow(10, e - cur);
  return speed > f * 4 || speed < f / 4 ? ideal : cur; // hystérésis : pas de va-et-vient
}
