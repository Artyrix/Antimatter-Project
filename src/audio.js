// Bruitages et ambiance, entièrement synthétisés (Web Audio, aucun fichier).
// Ton : SF irréelle, inquiétante, avec des éclaircies d'espoir. Volume bas par défaut, réglable.
const KEY = 'antimatiere.audio';
const prefs = (() => {
  try { return { vol: 0.35, muted: false, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { vol: 0.35, muted: false }; }
})();
const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignoré */ } };

let ctx = null, master, sfx, amb, verb;
let nextSurge = 0, chordIdx = 0, nextTick = 0;
const rand = (a, b) => a + Math.random() * (b - a);

export const getPrefs = () => ({ ...prefs });
export function setVolume(v) { prefs.vol = v; savePrefs(); applyGain(); }
export function setMuted(m) { prefs.muted = m; savePrefs(); applyGain(); }
function applyGain() { if (ctx) master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.vol, ctx.currentTime, 0.1); }

// Le navigateur n'autorise le son qu'après un geste de l'utilisateur.
export function init() {
  const start = () => {
    if (ctx) return;
    ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(comp).connect(ctx.destination);
    verb = ctx.createConvolver();
    verb.buffer = impulse(4.5, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    verb.connect(wet).connect(master);
    sfx = bus(0.9, 0.35);
    amb = bus(0.8, 0.6);
    applyGain();
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
  };
  window.addEventListener('pointerdown', start, { once: true });
  window.addEventListener('keydown', start, { once: true });
}

function bus(dry, send) {
  const g = ctx.createGain(); g.gain.value = dry;
  const s = ctx.createGain(); s.gain.value = send;
  const inp = ctx.createGain();
  inp.connect(g).connect(master);
  inp.connect(s).connect(verb);
  return inp;
}

// Réverbération : bruit qui décroît, légèrement filtré (grand espace vide).
function impulse(secs, decay) {
  const n = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4;
      d[i] = lp * Math.pow(1 - i / n, decay);
    }
  }
  return b;
}
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  return s;
}
function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
function env(g, t, a, peak, r) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
}
function lfo(param, rate, depth) {
  const l = osc('sine', rate), g = ctx.createGain();
  g.gain.value = depth;
  l.connect(g).connect(param);
  l.start();
}

// Éclaircies : accords lumineux et lents, de loin en loin.
const CHORDS = [
  [164.8, 246.9, 370.0, 415.3],   // mi sus2 / add9
  [110.0, 220.0, 329.6, 493.9],   // la add9
  [138.6, 207.7, 329.6, 493.9],   // do# m7
  [123.5, 185.0, 311.1, 370.0],   // si sus
];
function chord(gain = 0.022, att = 4, rel = 7) {
  const t = ctx.currentTime;
  const notes = CHORDS[chordIdx++ % CHORDS.length];
  notes.forEach((f, i) => {
    const o = osc('triangle', f), g = ctx.createGain();
    lfo(o.frequency, 0.2 + i * 0.05, f * 0.002);
    env(g, t + i * 0.35, att, gain, rel);
    o.connect(g).connect(amb);
    o.start(t + i * 0.35);
    o.stop(t + i * 0.35 + att + rel + 0.2);
  });
}

// ---------- Lasers ----------

function surge(level) {
  const t = ctx.currentTime;
  // « Whoum » : souffle qui monte puis retombe, et une basse qui plonge.
  const n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = 3;
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(1400, t + 0.12);
  bp.frequency.exponentialRampToValueAtTime(250, t + 0.8);
  env(g, t, 0.05, 0.03 * level, 0.8);
  n.connect(bp).connect(g).connect(sfx);
  n.start(t); n.stop(t + 1);
  const o = osc('sine', 95), og = ctx.createGain();
  o.frequency.exponentialRampToValueAtTime(48, t + 0.6);
  env(og, t, 0.03, 0.04 * level, 0.6);
  o.connect(og).connect(sfx);
  o.start(t); o.stop(t + 0.8);
}

// Appelé régulièrement avec le nombre de stations laser.
// Compteur : cliquetis discret de roues chiffrées, d'autant plus serré que la production est forte.
function counterTick(t, level) {
  const o = osc('square', rand(2600, 3400));
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = rand(3500, 4500); bp.Q.value = 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.012 * level, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(bp).connect(g).connect(sfx);
  o.start(t); o.stop(t + 0.04);
}

export function update(lasers, prodRate = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  // Seul le sursaut de puissance s'entend : plus de bourdonnement continu.
  if (lasers > 0 && t >= nextSurge) { surge(Math.min(1, 0.4 + lasers / 60)); nextSurge = t + rand(2, 4); }
  // Cadence : de 2 à 14 cliquetis par seconde selon l'ordre de grandeur de la production.
  if (prodRate > 0) {
    const perSec = Math.min(14, 2 + 2 * Math.log10(1 + prodRate));
    if (nextTick < t - 0.5) nextTick = t;
    while (nextTick < t + 0.1) {
      counterTick(nextTick, rand(0.6, 1));
      nextTick += (1 / perSec) * rand(0.75, 1.25);
    }
  }
}

// ---------- Effets ponctuels ----------

// Cloche métallique (FM, rapport non entier : sonorité froide).
function bell(f, t, gain = 0.03, dur = 2.2, ratio = 1.41) {
  const c = osc('sine', f), m = osc('sine', f * ratio), mg = ctx.createGain(), g = ctx.createGain();
  mg.gain.setValueAtTime(f * 2.5, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
  m.connect(mg).connect(c.frequency);
  env(g, t, 0.005, gain, dur);
  c.connect(g).connect(sfx);
  c.start(t); m.start(t); c.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
}
const ok = () => ctx && ctx.state === 'running';

export function click() {
  if (!ok()) return;
  const t = ctx.currentTime;
  const o = osc('sine', 900), g = ctx.createGain();
  o.frequency.exponentialRampToValueAtTime(110, t + 0.22);
  env(g, t, 0.004, 0.05, 0.25);
  o.connect(g).connect(sfx);
  o.start(t); o.stop(t + 0.3);
  const n = noise(), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
  hp.type = 'highpass'; hp.frequency.value = 2500;
  env(ng, t, 0.002, 0.012, 0.06);
  n.connect(hp).connect(ng).connect(sfx);
  n.start(t); n.stop(t + 0.1);
}

const BUY_NOTES = [392, 440, 493.9, 587.3, 659.3, 740, 880];
export function buy(index = 0) {
  if (!ok()) return;
  const t = ctx.currentTime;
  const o = osc('sine', 72), g = ctx.createGain();
  o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
  env(g, t, 0.005, 0.12, 0.35);
  o.connect(g).connect(sfx);
  o.start(t); o.stop(t + 0.4);
  bell(BUY_NOTES[index % BUY_NOTES.length], t + 0.02, 0.022, 1.6);
}

export function upgrade() {
  if (!ok()) return;
  const t = ctx.currentTime;
  bell(493.9, t, 0.03, 2.4, 2.0);
  bell(740, t + 0.14, 0.026, 2.8, 2.0);
}

// Nouvelle méthode : ombre grave qui s'ouvre sur une lumière.
export function unlock(big = false) {
  if (!ok()) return;
  const t = ctx.currentTime;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
  lp.frequency.setValueAtTime(120, t);
  lp.frequency.exponentialRampToValueAtTime(big ? 1600 : 900, t + 2.2);
  const g = ctx.createGain();
  env(g, t, 1.6, big ? 0.07 : 0.05, big ? 4 : 2.6);
  for (const f of [82.4, 82.9, 123.5]) { const o = osc('sawtooth', f); o.connect(lp); o.start(t); o.stop(t + 7); }
  lp.connect(g).connect(sfx);
  [659.3, 830.6, 987.8, big ? 1244.5 : 0].filter(Boolean)
    .forEach((f, i) => bell(f, t + 1.5 + i * 0.22, 0.02, 3, 2.0));
  if (big) setTimeout(() => ok() && chord(0.03, 2, 8), 1800);
}

export function anomaly() {
  if (!ok()) return;
  const t = ctx.currentTime;
  for (const [f, d] of [[880, 0], [932, 0.05]]) {
    const o = osc('sine', f), g = ctx.createGain();
    lfo(o.frequency, 6.5, 9);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 1.6);
    env(g, t + d, 0.3, 0.014, 1.5);
    o.connect(g).connect(sfx);
    o.start(t + d); o.stop(t + 2);
  }
}

export function capture() {
  if (!ok()) return;
  const t = ctx.currentTime;
  [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => bell(f, t + i * 0.06, 0.016, 1.8, 2.0));
}

export function tick() {
  if (!ok()) return;
  const t = ctx.currentTime;
  const o = osc('sine', 1700), g = ctx.createGain();
  env(g, t, 0.002, 0.012, 0.04);
  o.connect(g).connect(sfx);
  o.start(t); o.stop(t + 0.06);
}
