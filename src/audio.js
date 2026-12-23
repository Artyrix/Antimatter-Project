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
// v0.43 : un battement grave et feutré, à hauteur fixe (plus de petite gamme qui monte : trop « arcade »).
function counterTick(t, level) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.006 * level, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  const o = osc('sine', rand(196, 202));
  o.connect(g).connect(lp).connect(sfx);
  o.start(t); o.stop(t + 0.25);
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
let lastCt = 0;
export function counterStep(level = 0.8, speed = 0) {
  if (!ok() || ctx.currentTime - lastCt < 0.24) return;
  lastCt = ctx.currentTime; void speed;
  counterTick(ctx.currentTime, level * rand(0.8, 1));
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

// ---------- Interface (v0.43) : sons d'instrument de bord, feutrés, sans mélodie ni clochettes ----------
// Briques : un souffle filtré (air), une note douce à attaque lente (pad), un « tock » grave (corps).
function air(t, f0, f1, dur, gain, q = 2) {
  const n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, dur * 0.35, gain, dur * 0.65);
  n.connect(bp).connect(g).connect(sfx); n.start(t); n.stop(t + dur + 0.05);
}
function pad(t, f, gain, att, rel, type = 'sine', cut = 1800) {
  const o = osc(type, f), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.3;
  env(g, t, att, gain, rel);
  o.connect(lp).connect(g).connect(sfx); o.start(t); o.stop(t + att + rel + 0.05);
}
function tock(t, f, gain, dur = 0.18) {
  const o = osc('sine', f), g = ctx.createGain();
  o.frequency.exponentialRampToValueAtTime(f * 0.55, t + dur);
  env(g, t, 0.004, gain, dur);
  o.connect(g).connect(sfx); o.start(t); o.stop(t + dur + 0.05);
}

// Tir sur la planète : impulsion sourde, un peu d'air.
export function click() {
  if (!ok()) return;
  const t = ctx.currentTime;
  tock(t, 150, 0.05, 0.2);
  air(t, 1800, 600, 0.12, 0.008, 1.2);
}
// Construction : verrouillage mécanique (deux petits chocs graves).
export function buy(index = 0) {
  if (!ok()) return;
  const t = ctx.currentTime; void index;
  tock(t, 110, 0.07, 0.16);
  tock(t + 0.07, 165, 0.03, 0.12);
  air(t, 900, 300, 0.1, 0.006, 3);
}
// Amélioration : une montée feutrée, quinte grave.
export function upgrade() {
  if (!ok()) return;
  const t = ctx.currentTime;
  pad(t, 220, 0.02, 0.12, 0.9, 'triangle', 1200);
  pad(t + 0.1, 330, 0.014, 0.18, 1.1, 'triangle', 1400);
  air(t, 400, 1600, 0.5, 0.004, 4);
}
// Nouvelle méthode : ombre grave qui s'ouvre sur une lumière (sans clochettes).
export function unlock(big = false) {
  if (!ok()) return;
  const t = ctx.currentTime;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
  lp.frequency.setValueAtTime(120, t);
  lp.frequency.exponentialRampToValueAtTime(big ? 1400 : 800, t + 1.8);
  const g = ctx.createGain();
  env(g, t, 1.4, big ? 0.05 : 0.035, big ? 3.5 : 2.2);
  for (const f of [82.4, 82.9, 123.5]) { const o = osc('sawtooth', f); o.connect(lp); o.start(t); o.stop(t + 6); }
  lp.connect(g).connect(sfx);
  pad(t + 1.2, 493.9, 0.012, 0.6, 2.5);
  if (big) { pad(t + 1.5, 740, 0.008, 0.8, 3); setTimeout(() => ok() && chord(0.025, 2, 8), 1800); }
}
export function anomaly() {
  if (!ok()) return;
  const t = ctx.currentTime;
  air(t, 600, 2400, 1.2, 0.012, 6);
  pad(t + 0.2, 880, 0.006, 0.5, 1.2);
}
// Capture : un souffle qui se referme.
export function capture() {
  if (!ok()) return;
  const t = ctx.currentTime;
  air(t, 2600, 500, 0.6, 0.012, 3);
  tock(t + 0.25, 130, 0.04, 0.25);
}
// Sélection : petit contact, très discret.
export function tick() {
  if (!ok()) return;
  const t = ctx.currentTime;
  const o = osc('triangle', 1100), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 2200;
  env(g, t, 0.002, 0.007, 0.05);
  o.connect(lp).connect(g).connect(sfx); o.start(t); o.stop(t + 0.07);
}

// Notifications : un son par sorte, court et feutré.
let lastNote = 0;
export function notify(kind = 'info') {
  if (!ok() || ctx.currentTime - lastNote < 0.25) return;
  const t = ctx.currentTime; lastNote = t;
  switch (kind) {
    case 'ok': pad(t, 392, 0.016, 0.03, 0.7); pad(t + 0.12, 523.3, 0.013, 0.04, 1); break; // confirmation douce, montante
    case 'unlock': pad(t, 196, 0.016, 0.25, 1.4, 'triangle', 900); pad(t + 0.2, 293.7, 0.012, 0.3, 1.6, 'triangle', 1100); pad(t + 0.4, 587.3, 0.006, 0.4, 1.8); break;
    case 'feat': [329.6, 415.3, 493.9].forEach((f, i) => pad(t + i * 0.08, f, 0.011, 0.35, 2.4)); air(t + 0.2, 3000, 6000, 1.4, 0.003, 5); break; // accord chaud qui s'ouvre
    case 'event': air(t, 700, 2800, 0.7, 0.01, 5); pad(t + 0.15, 1046.5, 0.004, 0.2, 0.9); break; // souffle qui monte
    case 'system': pad(t, 261.6, 0.012, 0.08, 0.9, 'triangle', 1000); air(t + 0.05, 1200, 2400, 0.5, 0.004, 6); break;
    case 'warn': tock(t, 260, 0.03, 0.14); tock(t + 0.18, 260, 0.025, 0.14); break; // deux battements
    case 'error': tock(t, 140, 0.05, 0.25); air(t, 600, 200, 0.2, 0.005, 1); break; // choc sourd
    default: pad(t, 659.3, 0.008, 0.01, 0.45); pad(t, 329.6, 0.006, 0.01, 0.5); // info
  }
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
// La tempête : cinq secondes de montée, un souffle et une note grave qui grimpent en tremblant.
export function riser(near) {
  if (!ok()) return;
  const t = ctx.currentTime, k = 0.35 + 0.65 * near, D = 5, n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = 1.6; bp.frequency.setValueAtTime(90, t); bp.frequency.exponentialRampToValueAtTime(1500, t + D);
  n.loop = true; n.connect(bp).connect(g).connect(sfx); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.10 * k, t + D); g.gain.linearRampToValueAtTime(0.0001, t + D + 0.25); n.start(t); n.stop(t + D + 0.4);
  for (const [f, v] of [[41, 0.16], [41.6, 0.14], [82, 0.05]]) {
    const o = osc('sawtooth', f), lp = ctx.createBiquadFilter(), og = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(110, t); lp.frequency.exponentialRampToValueAtTime(700, t + D);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + D); o.connect(lp).connect(og).connect(sfx);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(v * k, t + D); og.gain.linearRampToValueAtTime(0.0001, t + D + 0.3); o.start(t); o.stop(t + D + 0.4);
  }
}
// Le cœur avale tout : un souffle qui s'aspire de plus en plus vite, puis plus rien.
export function suck(near) {
  if (!ok()) return;
  const t = ctx.currentTime, D = 1.35, k = 0.4 + 0.6 * near, n = noise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  bp.type = 'bandpass'; bp.Q.value = 2.4; bp.frequency.setValueAtTime(180, t); bp.frequency.exponentialRampToValueAtTime(4200, t + D);
  n.connect(bp).connect(g).connect(sfx);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * k, t + D * 0.94); g.gain.linearRampToValueAtTime(0.0001, t + D); n.start(t); n.stop(t + D + 0.1);
  const o = osc('sine', 200), og = ctx.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(38, t + D); o.connect(og).connect(sfx); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.16 * k, t + D * 0.9); og.gain.linearRampToValueAtTime(0.0001, t + D); o.start(t); o.stop(t + D + 0.1);
}
// L'explosion : le claquement, le coup dans la poitrine, puis un fracas grave qui roule longtemps ; un second souffle quand le front passe.
export function boom(near) {
  if (!ok()) return;
  const t = ctx.currentTime, k = 0.4 + 0.6 * near;
  const souffle = (t0, f0, f1, d, v) => { const n = noise(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); n.loop = true; lp.type = 'lowpass'; lp.frequency.setValueAtTime(f0, t0); lp.frequency.exponentialRampToValueAtTime(f1, t0 + d * 0.7);
    n.connect(lp).connect(g).connect(sfx); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v * k, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d); n.start(t0); n.stop(t0 + d + 0.1); };
  souffle(t, 6000, 900, 0.5, 0.22); souffle(t, 2600, 55, 8, 0.32); souffle(t + 1.3, 700, 90, 2.6, 0.20);
  for (const [f0, f1, d, v] of [[95, 26, 3.2, 0.36], [48, 19, 7, 0.26]]) { const s = osc('sine', f0), sg = ctx.createGain(); s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + d * 0.7); s.connect(sg).connect(sfx); env(sg, t, 0.012, v * k, d); s.start(t); s.stop(t + d + 0.3); }
}
// La gorge s'ouvre : un accord large et doux qui monte du grave, comme une lumière qui se lève.
export function ouvre(near) {
  if (!ok()) return;
  const t = ctx.currentTime, k = 0.35 + 0.65 * near;
  [55, 82.4, 110, 164.8, 220, 277.2, 329.6, 440].forEach((f, i) => { for (const de of [-1.6, 1.9]) {
    const o = osc(i < 3 ? 'triangle' : 'sine', f), g = ctx.createGain(), t0 = t + i * 0.32; o.detune.value = de * 3; o.connect(g).connect(sfx);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime((0.045 / (1 + i * 0.35)) * k, t0 + 2.4); g.gain.setValueAtTime((0.045 / (1 + i * 0.35)) * k, t0 + 3.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 8.5); o.start(t0); o.stop(t0 + 8.7); } });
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

// ---------------------------------------------------------------------------
// Soudure des plaques de la sphère : un souffle aigu et doux (le jet du laser) sur un bourdonnement grave,
// qui enfle et retombe lentement. Fondu continu : ni clic ni crépitement. level : 0 à 1 (proximité × sondes au travail).
// ---------------------------------------------------------------------------
let weldG = null;
function ensureWeld() {
  if (weldG || !ctx) return;
  weldG = ctx.createGain(); weldG.gain.value = 0;
  const n = noise(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
  bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.2;
  lfo(bp.frequency, 0.31, 500); ng.gain.value = 0.5; lfo(ng.gain, 0.23, 0.25);
  n.connect(bp).connect(ng).connect(weldG);
  const h = osc('triangle', 118), hl = ctx.createBiquadFilter(), hg = ctx.createGain();
  hl.type = 'lowpass'; hl.frequency.value = 600; hg.gain.value = 0.35; lfo(h.frequency, 0.4, 4);
  h.connect(hl).connect(hg).connect(weldG);
  weldG.connect(sfx);
  n.start(); h.start();
}
export function weld(level) {
  if (!ok()) return;
  if (level <= 0.001 && !weldG) return;
  ensureWeld();
  weldG.gain.setTargetAtTime(0.05 * level, ctx.currentTime, 0.35);
}
