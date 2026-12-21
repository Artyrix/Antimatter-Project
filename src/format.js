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

// ---------- Grandeurs physiques ----------
// L'unité interne du jeu est le microgramme d'antimatière (converti ici en nanogrammes).
const UNIT_NG = 1e3;
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c]).join('');

function num(v, precise) {
  const d = precise ? (v < 10 ? 3 : v < 100 ? 2 : 1) : (v < 10 ? 2 : v < 100 ? 1 : 0);
  return v.toLocaleString('fr-FR', { minimumFractionDigits: precise ? d : 0, maximumFractionDigits: d });
}
export function sci(x, digits = 2) {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(x));
  const m = x / Math.pow(10, e);
  return `${m.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} × 10${sup(e)}`;
}

const MASS = [[1, 'ng'], [1e3, 'µg'], [1e6, 'mg'], [1e9, 'g'], [1e12, 'kg'], [1e15, 't'], [1e18, 'kt'], [1e21, 'Mt'], [1e24, 'Gt']];
const EARTH_NG = 5.972e36, SUN_NG = 1.989e42;

export function mass(n, precise = false) {
  if (!isFinite(n)) return '∞';
  n *= UNIT_NG;
  if (n <= 0) return '0 ng';
  if (n >= SUN_NG * 0.01) return `${num(n / SUN_NG, precise)} M☉`;
  if (n >= EARTH_NG * 0.001) return `${num(n / EARTH_NG, precise)} M⊕`;
  if (n >= 1e27) return `${sci(n / 1e15)} t`;
  let u = MASS[0];
  for (const m of MASS) if (n >= m[0]) u = m;
  return `${num(n / u[0], precise)} ${u[1]}`;
}

// Énergie libérée par l'annihilation avec autant de matière : E = 2mc².
const J_PER_NG = 2 * 1e-12 * 299792458 ** 2;
const EPREF = [[1, 'J'], [1e3, 'kJ'], [1e6, 'MJ'], [1e9, 'GJ'], [1e12, 'TJ'], [1e15, 'PJ'], [1e18, 'EJ'], [1e21, 'ZJ'], [1e24, 'YJ']];
export function energy(n) {
  const j = n * UNIT_NG * J_PER_NG;
  if (j <= 0) return '0 J';
  if (j >= 1e27) return `${sci(j)} J`;
  let u = EPREF[0];
  for (const p of EPREF) if (j >= p[0]) u = p;
  return `${num(j / u[0])} ${u[1]}`;
}
const TNT = [[1e-3, 'kg'], [1, 't'], [1e3, 'kt'], [1e6, 'Mt'], [1e9, 'Gt']];
export function tnt(n) {
  const t = (n * UNIT_NG * J_PER_NG) / 4.184e9;
  if (t <= 0) return '0 kg';
  if (t >= 1e12) return `${sci(t)} t`;
  let u = TNT[0];
  for (const p of TNT) if (t >= p[0]) u = p;
  return `${num(t / u[0])} ${u[1]}`;
}
