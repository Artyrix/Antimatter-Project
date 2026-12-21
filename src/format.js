// Nombres en français, échelle longue (million, milliard, billion…).
const NAMES = ['million', 'milliard', 'billion', 'billiard', 'trillion', 'trilliard', 'quadrillion', 'quadrilliard',
  'quintillion', 'quintilliard', 'sextillion', 'sextilliard', 'septillion', 'septilliard', 'octillion', 'octilliard',
  'nonillion', 'nonilliard', 'décillion', 'décilliard'];

export function fmt(n, dec = 0) {
  if (!isFinite(n)) return '∞';
  if (n < 1e6) {
    const d = n < 100 ? dec : 0;
    return n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  }
  const e = Math.floor(Math.log10(n) / 3 + 1e-9) * 3;
  const idx = e / 3 - 2;
  if (idx < NAMES.length) {
    const v = n / Math.pow(10, e);
    const name = NAMES[idx] + (v >= 2 ? 's' : '');
    const d = v < 10 ? 3 : v < 100 ? 2 : 1;
    return `${v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d })} ${name}`;
  }
  const [m, x] = n.toExponential(3).split('e');
  return `${m.replace('.', ',')} × 10^${Number(x)}`;
}

export function duration(secs) {
  secs = Math.round(secs);
  if (secs < 60) return `${secs} s`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')}`;
}
