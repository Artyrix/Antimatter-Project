// Bruitages et ambiance, entièrement synthétisés (Web Audio, aucun fichier).
// Ton : SF irréelle, inquiétante, avec des éclaircies d'espoir. Volume bas par défaut, réglable.
const KEY = 'antimatiere.audio';
const prefs = (() => {
  // vol : volume général ; sfx : effets sonores ; amb : environnement ; music : musique (chacun 0..1).
  const d = { vol: 0.35, sfx: 0.8, amb: 0.7, music: 0.6, muted: false };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return d; }
})();
const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignoré */ } };

let ctx = null, master, sfx, amb, verb;
let nextSurge = 0, chordIdx = 0, nextTick = 0;
const rand = (a, b) => a + Math.random() * (b - a);

export const getPrefs = () => ({ ...prefs });
export function setVolume(v) { prefs.vol = v; savePrefs(); applyGain(); }
export function setMuted(m) { prefs.muted = m; savePrefs(); applyGain(); }
// Réglage d'une catégorie : 'vol' | 'sfx' | 'amb' | 'music'.
export function setLevel(k, v) { prefs[k] = v; savePrefs(); applyGain(); }
function applyGain() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.vol, t, 0.1);
  sfx.gain.setTargetAtTime(prefs.sfx, t, 0.1);
  amb.gain.setTargetAtTime(prefs.amb, t, 0.1);
}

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
// Cliquetis du compteur : petit déclic mécanique feutré (bruit très court filtré + corps grave),
// légèrement varié à chaque coup pour ne pas sonner comme une machine.
// Compteur : une petite note cristalline et feutrée (rien de bruité). Elle monte d'une gamme pentatonique
// quand la production s'emballe, et alterne entre deux notes voisines pour ne pas marteler.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
let ctStep = 0;
function counterTick(t, level, speed = 0) {
  const base = 523.25; // do5
  const i = Math.min(PENTA.length - 2, Math.floor(speed * 7));
  ctStep ^= 1;
  const f = base * Math.pow(2, PENTA[i + ctStep] / 12);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.009 * level, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  const o = osc('sine', f), o2 = osc('triangle', f * 2), g2 = ctx.createGain();
  g2.gain.value = 0.18;
  o.connect(g); o2.connect(g2).connect(g);
  g.connect(lp).connect(sfx);
  o.start(t); o2.start(t); o.stop(t + 0.18); o2.stop(t + 0.18);
}

export function update(lasers, prodRate = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  // Seul le sursaut de puissance s'entend : plus de bourdonnement continu.
  // (v0.20.1) Plus de sursaut périodique des lasers : ce souffle revenait toutes les 2-4 s partout, c'était pénible.
  void t; void lasers;
}
// Un cliquetis du compteur : déclenché par l'affichage, quand un chiffre change réellement.
// speed : 0 (lent) .. 1 (très rapide) — le déclic devient plus vif et plus aigu quand ça s'emballe.
export function counterStep(level = 0.8, speed = 0) {
  if (!ok()) return;
  counterTick(ctx.currentTime, level * rand(0.8, 1), speed);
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

// ---------------------------------------------------------------------------
// Trou de ver : éclairs, grondement de la graine (selon la distance), implosion.
// Tout passe par le volume général ; niveaux bas.
// ---------------------------------------------------------------------------
let rumbleG = null;
function ensureRumble() {
  if (rumbleG || !ctx) return;
  rumbleG = ctx.createGain(); rumbleG.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 85; lp.Q.value = 0.7;
  const n = noise(); const ng = ctx.createGain(); ng.gain.value = 0.9;
  n.connect(ng).connect(lp);
  const s1 = osc('sine', 36), s2 = osc('sine', 52.5), sg = ctx.createGain(); sg.gain.value = 0.25;
  s1.connect(sg); s2.connect(sg); sg.connect(lp);
  lfo(s1.frequency, 0.07, 3); lfo(sg.gain, 0.13, 0.12);
  lp.connect(rumbleG).connect(amb);
  n.start(); s1.start(); s2.start();
}
// level : 0 à 1 (proximité × tension).
export function rumble(level) {
  if (!ok()) return;
  ensureRumble();
  rumbleG.gain.setTargetAtTime(0.11 * level, ctx.currentTime, 0.4);
}
// Un éclair : un grésillement électrique (bruit filtré + bourdonnement), jamais un clic sec.
// size : 0 (petit) à 1 (grand) ; near : proximité 0 à 1.
export function zap(size, near) {
  if (!ok() || near < 0.02) return;
  const t = ctx.currentTime + rand(0, 0.02);
  const dur = rand(0.08, 0.16) + size * rand(0.1, 0.35);
  const gain = (0.012 + 0.05 * size) * near;
  const n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = rand(1.5, 6);
  const f0 = rand(1800, 5200) * (1 - 0.4 * size);
  bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f0 * rand(0.35, 0.7), t + dur);
  n.connect(bp).connect(g).connect(sfx);
  // amplitude hachée : le crépitement d'un arc
  g.gain.setValueAtTime(0.0001, t);
  const steps = 6 + ((dur * 60) | 0);
  for (let i = 0; i < steps; i++) g.gain.setValueAtTime(gain * rand(0.25, 1), t + (dur * i) / steps);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
  n.start(t, rand(0, 1.5)); n.stop(t + dur + 0.1);
  const b = osc('sawtooth', rand(70, 160)), bg = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 900;
  b.connect(lp).connect(bg).connect(sfx);
  env(bg, t, 0.005, gain * 0.5, dur);
  b.start(t); b.stop(t + dur + 0.1);
  if (size > 0.6) { // les grands claquent un peu dans les graves
    const th = noise(), tl = ctx.createBiquadFilter(), tg = ctx.createGain();
    tl.type = 'lowpass'; tl.frequency.value = 260;
    th.connect(tl).connect(tg).connect(sfx);
    env(tg, t, 0.01, gain * 1.6, 0.6 + size);
    th.start(t, rand(0, 1.5)); th.stop(t + 2);
  }
}
// La graine se contracte : un souffle qui monte et s'aspire.
export function suck(near) {
  if (!ok()) return;
  const t = ctx.currentTime, n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = 3;
  bp.frequency.setValueAtTime(150, t); bp.frequency.exponentialRampToValueAtTime(3500, t + 0.6);
  n.connect(bp).connect(g).connect(sfx);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * (0.4 + 0.6 * near), t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
  n.start(t); n.stop(t + 0.8);
}
// L'implosion : un fracas grave qui roule longtemps.
export function boom(near) {
  if (!ok()) return;
  const t = ctx.currentTime, k = 0.4 + 0.6 * near;
  const n = noise(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(70, t + 3.5);
  n.connect(lp).connect(g).connect(sfx);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * k, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
  n.start(t); n.stop(t + 5.2);
  const s = osc('sine', 70), sg = ctx.createGain();
  s.frequency.setValueAtTime(70, t); s.frequency.exponentialRampToValueAtTime(24, t + 3);
  s.connect(sg).connect(sfx);
  env(sg, t, 0.02, 0.3 * k, 4);
  s.start(t); s.stop(t + 4.5);
}

// ---------------------------------------------------------------------------
// Soleil : un grondement de fournaise près de l'étoile (souffle grave qui ondule), et un souffle
// qui enfle à chaque éjection. Pas de crépitement, niveaux bas.
// ---------------------------------------------------------------------------
let roarG = null;
function ensureRoar() {
  if (roarG || !ctx) return;
  roarG = ctx.createGain(); roarG.gain.value = 0;
  const n = noise(), lp = ctx.createBiquadFilter(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 140; lp.Q.value = 0.5;
  bp.type = 'bandpass'; bp.frequency.value = 320; bp.Q.value = 0.6;
  const bg = ctx.createGain(); bg.gain.value = 0.18;
  n.connect(lp).connect(ng); n.connect(bp).connect(bg).connect(ng);
  lfo(bp.frequency, 0.05, 120); lfo(ng.gain, 0.09, 0.3);
  ng.gain.value = 0.8;
  const s1 = osc('sine', 29), sg = ctx.createGain(); sg.gain.value = 0.2;
  lfo(s1.frequency, 0.04, 2); s1.connect(sg).connect(ng);
  ng.connect(roarG).connect(amb);
  n.start(); s1.start();
}
export function sunRoar(level) {
  if (!ok()) return;
  if (level <= 0 && !roarG) return;
  ensureRoar();
  roarG.gain.setTargetAtTime(0.13 * level, ctx.currentTime, 0.5);
}
export function sunFlare(near) {
  if (!ok() || near < 0.02) return;
  const t = ctx.currentTime, dur = rand(3, 4.5);
  const n = noise(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  lp.type = 'lowpass'; lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(90, t); lp.frequency.exponentialRampToValueAtTime(rand(700, 1100), t + dur * 0.35); lp.frequency.exponentialRampToValueAtTime(80, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * near, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(lp).connect(g).connect(sfx);
  n.start(t, rand(0, 1.5)); n.stop(t + dur + 0.1);
}
