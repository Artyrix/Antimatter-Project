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
