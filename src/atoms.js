// Icônes animées des particules (modèle choisi : n° 10 de la page des atomes).
// Toute balise <canvas class="atom" data-k="e|p|d|ion"> visible est dessinée à chaque image.
const TAU = Math.PI * 2;
const COL = { e: '#6fe8ff', p: '#ff9c7a', d: '#b48cff', ion: '#ffe08c' };
function cluster(n, seed) {
  const out = []; let s = seed;
  const R = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < n; i++) { const a = R() * TAU, r = Math.sqrt(R()); out.push([Math.cos(a) * r, Math.sin(a) * r, i % 2]); }
  return out;
}
const NUC = { p: [[0, 0, 1]], d: [[-0.5, 0, 1], [0.5, 0, 0]], ion: cluster(40, 7) };
const glow = (x, cx, cy, r, col, a = 1) => {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalAlpha = a; x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.globalAlpha = 1;
};
const dot = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
export function drawParticle(x, k, cx, cy, S, t, ph = 0) {
  const c = COL[k] || '#fff', u = S / 40; // S : taille de la case
  if (k === 'ah') { // anti-hydrogène : antiproton magenta, positron cyan (modèle n° 8)
    const R = 12 * u, a = t * 1.7 + ph, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R * 0.75;
    x.strokeStyle = 'rgba(111,232,255,.18)'; x.lineWidth = Math.max(1, u * 0.8);
    x.beginPath(); x.ellipse(cx, cy, R, R * 0.75, 0, 0, TAU); x.stroke();
    glow(x, cx, cy, 13 * u, 'rgba(255,90,200,.75)'); dot(x, cx, cy, 3.4 * u, '#ff8ce6');
    glow(x, ex, ey, 7 * u, 'rgba(111,232,255,.9)'); dot(x, ex, ey, 1.8 * u, '#e8ffff');
    return;
  }
  if (k === 'e') {
    glow(x, cx, cy, 16 * u, c); dot(x, cx, cy, 4 * u, '#fff');
    x.globalAlpha = 0.5;
    for (let i = 0; i < 6; i++) { const a = t * 3 + i; dot(x, cx + Math.cos(a) * 9 * u, cy + Math.sin(a * 1.3) * 9 * u, 1 * u, c); }
    x.globalAlpha = 1; return;
  }
  const big = k === 'ion', sc = (big ? 9 : 6) * u;
  glow(x, cx, cy, 18 * u, c, 0.6);
  for (const [a, b, p] of NUC[k]) dot(x, cx + a * sc + Math.sin(t * 7 + a * 9) * 0.6 * u, cy + b * sc + Math.cos(t * 6 + b * 9) * 0.6 * u, (big ? 2.4 : 4.2) * u, p ? c : '#c9cfe6');
  x.strokeStyle = c; x.lineWidth = Math.max(1, u); x.globalAlpha = 0.35;
  x.beginPath(); x.arc(cx, cy, (15 + 2 * Math.sin(t * 2 + ph)) * u, 0, TAU); x.stroke(); x.globalAlpha = 1;
}
let on = false;
export function startAtoms() {
  if (on) return; on = true;
  const frame = (ms) => {
    const t = ms / 1000;
    for (const cv of document.querySelectorAll('canvas.atom')) {
      if (!cv.offsetParent) continue;
      const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
      const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
      drawParticle(x, cv.dataset.k, W / 2, H / 2, Math.min(W, H), t, +(cv.dataset.ph || 0));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
