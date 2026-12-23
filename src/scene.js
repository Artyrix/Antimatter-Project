// Rendu 3D : la planète d'origine, son système, le ciel et les installations visibles.
import * as THREE from 'three';
import { BELT, BELT_N, BELT_R } from './space.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  BODY_VS, HOME_FS, CLOUDS_FS, AURORA_FS, SKY_VS, SKY_FS,
} from './shaders.js';
import { bakePlanet, bakeSky } from './bake.js';
import { Installations } from './stations.js';
import { Aurora } from './aurora.js';
import { LunarWorks } from './lune.js';
import { Galaxy, GAL_POS, GAL_R } from './galaxy.js';
import { Asteroids } from './asteroid.js';
import { SkyEvents } from './events3d.js';
import { preparer, regarder } from './modeles3d.js';
import { atmosphere, matiere, anneaux, horloge } from './astres.js';
import { Soleil, RAYONS } from './soleil.js';
import { GasHarvest, Megas } from './megastructures.js';
import { Wormhole } from './trou.js';
import { DysonSphere, Shipyard } from './sphere3d.js';
import { ProbeFlights } from './probes3d.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
// Échelle unique, la même partout : rayon de Berceau = 1. Les distances sont à la vraie proportion de l'étoile (Berceau à
// 215 rayons solaires, la Lune à 60 rayons de Berceau) ; seules les planètes restent plus grosses que nature face au Soleil.
const SUN_R = 18;
const AU = SUN_R * 215; // rayon de l'orbite de Berceau = 1 UA : le Soleil a sa vraie taille dans le ciel
const LUNE_D = 60.3;
const AN = 1500, kepler = (ua) => AN * Math.pow(ua, 1.5); // durée d'une année de Berceau sur la carte (s) ; les autres suivent la loi de Kepler

// Corps du système.
const DEFS = [
  { id: 'hephaistos', name: 'Héphaïstos', sol: 'braise', r: 0.4, orbit: 0.39 * AU, period: kepler(0.39), a0: 1.2, seed: 3.1, relief: 1.1, c: ['#4a4038', '#8d7a68'],
    air: { tM: [0.022, 0.010, 0.004], tE: [0.010, 0.014, 0.018], h: 0.008 } },
  // Cendre : enveloppée de nuages épais, jaunâtres, brassés par des vents violents.
  { id: 'cendre', name: 'Cendre', gaz: 'nuages', r: 0.95, orbit: 0.72 * AU, period: kepler(0.72), a0: 4.0, seed: 7.7,
    air: { tM: [0.20, 0.145, 0.072], tE: [0.16, 0.21, 0.33], h: 0.0075 } },
  { id: 'berceau', name: 'Berceau', home: true, r: 1, orbit: AU, period: AN, a0: 0.6, seed: 12.3, tilt: 0.38 },
  { id: 'ferrum', name: 'Ferrum', sol: 'rouille', r: 0.53, orbit: 1.52 * AU, period: kepler(1.52), a0: 2.6, seed: 21.9, relief: 1.25, c: ['#5a2b1f', '#b0704e'],
    air: { tR: [0.004, 0.012, 0.028], tM: [0.060, 0.034, 0.019], tE: [0.040, 0.055, 0.075], h: 0.007 },
    moons: [{ sol: 'roche', r: 0.05, d: 2.8, p: 40, seed: 41.2, relief: 1.6, c: ['#4a4038', '#8a7d6e'] }, { sol: 'roche', r: 0.035, d: 6.9, p: 70, seed: 17.9, relief: 1.6, c: ['#3a3633', '#77716a'] }] },
  { id: 'colosse', name: 'Colosse', gaz: 'geante', r: 7, orbit: 2.9 * AU, period: kepler(2.9), a0: 5.3, seed: 5.2, ring: true, tilt: 0.25,
    air: { tR: [0.010, 0.020, 0.042], tM: [0.040, 0.029, 0.018], tE: [0.03, 0.045, 0.07], h: 0.0052 },
    moons: [
      { sol: 'glace', r: 0.075, d: 9.4, p: 240, seed: 3.3, c: ['#ddd9d0', '#bfc8cf'] },   // glacée, fissurée de brun
      { sol: 'soufre', r: 0.07, d: 5.9, p: 120, seed: 8.8, c: ['#8c7a3a', '#d8c060'] }, // soufrée, volcanique
      { sol: 'roche', r: 0.1, d: 15, p: 480, seed: 27.5, c: ['#3c3a3a', '#8e8a86'] },
    ] },
  // Glacis : un monde entièrement pris dans la glace, parcouru de fissures, sous un air mince et bleu.
  { id: 'glacis', name: 'Glacis', sol: 'glace', r: 3.8, orbit: 4.3 * AU, period: kepler(4.3), a0: 3.3, seed: 9.4, c: ['#d6dde2', '#aebfcc'],
    air: { tR: [0.012, 0.030, 0.066], tM: [0.012, 0.015, 0.018], h: 0.006 },
    moons: [{ sol: 'roche', r: 0.08, d: 14, p: 260, seed: 61.1, c: ['#2e2c2c', '#6e6a66'] }] },
];

// Où une vue amène la caméra, et jusqu'où on peut s'approcher.
const VIEWS = {
  planet: { dist: 12, min: 1.12 }, moon: { dist: 3.6, min: 0.31 },
  system: { dist: 6.2 * AU, min: SUN_R * 1.5 }, sun: { dist: SUN_R * 4.2, min: SUN_R * 1.5 },
  porte: { dist: 41, min: 4 }, chantier: { dist: 16, min: 7 },
  galaxie: { dist: GAL_R * 3.3, min: GAL_R * 0.3, max: GAL_R * 4.5 },
};
// Voisinage d'un astre : en deçà on est « chez lui » (sa fenêtre Production, pas d'orbites) ; au-delà la carte apparaît en fondu.
const ZONE = { planet: 220, moon: 14, sun: 300, porte: 150, chantier: 70 };
for (const d of DEFS) {
  if (d.home) continue;
  VIEWS[d.id] = { dist: d.r * (d.ring ? 8.3 : 5.2), min: d.r * 1.25 };
  ZONE[d.id] = Math.max(40, d.r * Math.max(4, ...(d.moons || []).map((m) => m.d)) * 2.6);
}
const D_MAX = 12.4 * AU, BORD = 7 * AU; // recul maximal ; jusqu'où l'on peut déplacer la visée
const carte = (v) => v === 'sun' || v === 'system';
const isBody = (v) => !!(bodies[v] && !bodies[v].def.home);

// ---------- Une seule carte ----------
// La caméra tourne autour d'un point de visée : ancre (un astre, qu'elle suit) + décalage libre (off).
// ZQSD déplace le décalage, la molette change la distance ; la vue (view) se déduit de l'endroit où l'on est.
// sel : l'astre choisi d'un clic. Il vient au centre (la caméra garde sa distance et sa direction) et la molette zoome sur lui.
let sel = null, recentre = false;
let verrou = null, ancre = 'planet', zoomBut = null, zoomPt = null, onGlisse = () => {};
const off = new THREE.Vector3(), vit = new THREE.Vector3(), touchesNav = new Set();

let renderer, scene, camera, controls, composer, el, labelLayer, lensPass, overlayCam, bloomPass, flashEl;
const sunPos = new THREE.Vector3();
let bodies = {}, home, moon, sun, sunHit, sunGlow, sky, sunLight, inst, aurora;
let probes, dyson, grid, geo, curtains, gasHarvest, gate, gateMarker, gateBeacon, galaxy;
const GATE_POS = new THREE.Vector3(-1.333, 0.143, -1.81).multiplyScalar(AU);
const orbitLines = [];
let beltPts = null;
let orbitTime = 0;
let view = 'planet', trans = null, pulse = 0, time = 0, viewBlend = 0, moonOrbit;
let onClickCb = () => {}, onPageCb = () => {};
const obst = [], ORIGIN = new THREE.Vector3();
const beltLocal = (i, out) => out.set(Math.cos(BELT.a[i]) * BELT.r[i] * AU, BELT.y[i] * BELT_H, Math.sin(BELT.a[i]) * BELT.r[i] * AU);
let grand = 1; // agrandissement de l'étoile et de ses mégastructures sur la carte
const BELT_H = 0.022 * AU;
let beltT = 0, beltPou, rocs, rocT = 0;
// Les soixante rochers les plus proches, dans le repère de la ceinture ; un rocher récolté disparaît avec son grain.
function rocher() {
  const c = vA.copy(camera.position).applyAxisAngle(UP, -beltPts.rotation.y), l = Math.hypot(c.x, c.z);
  if (Math.abs(l - BELT_R * AU) > 1600 || Math.abs(c.y) > 900) { rocs.visible = false; return; }
  rocs.visible = true; if (time - rocT < 0.4) return; rocT = time;
  const P = beltPts.geometry.attributes.position.array, L = [];
  for (let i = 0; i < BELT_N; i++) { const d = Math.hypot(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z); if (d < 1400) L.push([d, i]); }
  L.sort((a, b) => a[0] - b[0]); rocs.count = Math.min(60, L.length);
  for (let k = 0; k < rocs.count; k++) { const i = L[k][1], t = 0.7 + 2.6 * (BELT.rich[i] - 0.55) ** 2; m4.makeRotationFromEuler(new THREE.Euler(i, i * 1.7 + time * 0.02, i * 2.3)).scale(vB.set(t, t, t)).setPosition(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); rocs.setMatrixAt(k, m4); }
  rocs.instanceMatrix.needsUpdate = true;
}
let yard, yardMk; // chantier spatial : station en orbite inclinée, repère et étiquette
let lunar, asteroids, astroCb = null, onViewCb = () => {};
let megas, soleil, raysPass;
let sky3d, sunMk;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();
const LIGHT_BASE = new THREE.Color(1.0, 0.97, 0.92).multiplyScalar(1.25);
const LIGHT = LIGHT_BASE.clone(); // assombrie à mesure que l'essaim couvre l'étoile
let GLOW, RING;

const color = (hex) => new THREE.Color(hex);
const rand = (a, b) => a + Math.random() * (b - a);

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.12, 'rgba(255,255,255,0.5)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.08)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath(); g.arc(32, 32, 27, 0, TAU); g.stroke();
  return new THREE.CanvasTexture(c);
}

function shaderMat(fragmentShader, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: BODY_VS, fragmentShader, uniforms, ...extra });
}

function makeMarker(b, isHome) {
  b.marker = new THREE.Sprite(new THREE.SpriteMaterial({
    map: RING, color: isHome ? '#8fd8e8' : '#8d889c', sizeAttenuation: false, depthWrite: false, transparent: true, opacity: 0,
  }));
  b.marker.scale.setScalar(isHome ? 0.03 : 0.024);
  b.group.add(b.marker);
  b.label = document.createElement('div');
  b.label.className = 'label' + (isHome ? ' home' : '');
  b.label.innerHTML = `${b.def.name}<span>${(b.def.orbit / AU).toFixed(2).replace('.', ',')} UA</span>`;
  labelLayer.appendChild(b.label);
}

function makeHome(def) {
  const group = new THREE.Group(), tilt = new THREE.Group();
  tilt.rotation.z = def.tilt;
  group.add(tilt);
  const tex = bakePlanet(renderer, { seed: def.seed });
  const mat = shaderMat(HOME_FS, {
    uAlbedo: { value: tex.albedo }, uNormal: { value: tex.normal }, uClouds: { value: tex.clouds },
    uSun: { value: sunPos }, uLight: { value: LIGHT }, uRot: { value: new THREE.Matrix3() }, uCloudRot: { value: 0 }, uDev: { value: 0 },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 128), mat);
  tilt.add(mesh);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.006, 192, 128), shaderMat(CLOUDS_FS, {
    uClouds: { value: tex.clouds }, uSun: { value: sunPos }, uLight: { value: LIGHT },
  }, { transparent: true, depthWrite: false }));
  tilt.add(clouds);
  aurora = new THREE.Mesh(new THREE.SphereGeometry(1.012, 128, 96), shaderMat(AURORA_FS, {
    uSun: { value: sunPos }, uTime: { value: 0 }, uAur: { value: 0 },
  }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  aurora.visible = false;
  tilt.add(aurora);
  const atmo = atmosphere(1, group.position, sunPos, LIGHT, { tR: [0.026, 0.062, 0.145], tM: [0.010, 0.010, 0.010], h: 0.0036, hM: 0.0013, i: 8.5 });
  group.add(atmo);
  scene.add(group);
  const b = { def, group, tilt, mesh, mat, clouds, atmo };
  makeMarker(b, true);
  return b;
}

function makeBody(def) {
  const group = new THREE.Group(), tilt = new THREE.Group();
  tilt.rotation.z = def.tilt || 0;
  group.add(tilt);
  const mat = matiere(renderer, def, sunPos, LIGHT);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.r, 320, 220), mat);
  tilt.add(mesh);
  // Lunes de la planète : vues seulement depuis la planète (elles suivent son groupe).
  const moons = [];
  for (const m of def.moons || []) {
    const piv = new THREE.Group(); piv.rotation.z = (m.seed % 1) * 0.3 - 0.15; tilt.add(piv);
    const mm = new THREE.Mesh(new THREE.SphereGeometry(def.r * m.r, 128, 96), matiere(renderer, m, sunPos, LIGHT, true));
    mm.position.set(def.r * m.d, 0, 0);
    const arm = new THREE.Group(); arm.rotation.y = m.seed; arm.add(mm); piv.add(arm);
    moons.push({ arm, p: m.p, mm, r: def.r * m.r });
  }
  if (def.ring) tilt.add(anneaux(def.r, sunPos, LIGHT));
  if (def.air) group.add(atmosphere(def.r, group.position, sunPos, LIGHT, def.air));
  const b = { def, group, tilt, mesh, mat, moons, air: group.children[1] };
  if (def.id !== 'lune') makeMarker(b, false);
  scene.add(group);
  return b;
}

function pointsCloud(n, size, col) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setDrawRange(0, 0);
  return new THREE.Points(geo, new THREE.PointsMaterial({
    size, map: GLOW, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
}
function randomDir(v = new THREE.Vector3()) {
  const u = rand(-1, 1), t = rand(0, TAU), s = Math.sqrt(1 - u * u);
  return v.set(s * Math.cos(t), u, s * Math.sin(t));
}

function buildSky() {
  const cube = bakeSky(renderer);
  sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 32), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false,
    uniforms: { uDiffuse: { value: cube }, uPix: { value: 0.001 } },
  }));
  sky.renderOrder = -1;
  scene.add(sky);
}

function buildSun() {
  soleil = new Soleil(renderer, SUN_R); sun = soleil.mesh;
  scene.add(sun);
  sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: new THREE.Color(1.0, 0.85, 0.65), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55,
  }));
  sunGlow.scale.setScalar(SUN_R * 6);
  scene.add(sunGlow);
  sunHit = new THREE.Mesh(new THREE.SphereGeometry(SUN_R * 3, 16, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  scene.add(sunHit);
  // L'étoile éclaire tout depuis sa vraie place : chantier, sondes, tuiles et stations sont éclairés du bon côté.
  sunLight = new THREE.PointLight(0xfff4e8, 3.2, 0, 0);
  sunLight.layers.enable(2);
  scene.add(sunLight);
  const amb = new THREE.AmbientLight(0x8090a8, 0.12); amb.layers.enable(2); scene.add(amb);
}

function buildOrbits() {
  for (const def of DEFS) {
    const pts = [];
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * def.orbit, 0, Math.sin(a) * def.orbit));
    }
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({
      color: def.home ? '#4f8c99' : '#3a3846', transparent: true, opacity: 0, depthWrite: false,
    }));
    line.userData.base = def.home ? 0.8 : 0.6;
    orbitLines.push(line);
    scene.add(line);
  }
  // Ceinture d'astéroïdes entre Ferrum et Colosse : un anneau de grains, visible sur la carte du système.
  // Les grains sont les rochers du jeu (space.js) : une sonde de minage en récolte un, il disparaît, puis repousse.
  const bp = new Float32Array(BELT_N * 3);
  for (let i = 0; i < BELT_N; i++) beltLocal(i, vA).toArray(bp, i * 3);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  { const c = new Float32Array(BELT_N * 3); for (let i = 0; i < BELT_N; i++) { const l = 0.35 + 0.65 * (BELT.rich[i] - 0.55), t = (i * 0.618) % 1; c.set([l * (0.74 + 0.10 * t), l * (0.68 + 0.02 * t), l * (0.62 - 0.12 * t)], i * 3); } bg.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  beltPts = new THREE.Points(bg, new THREE.PointsMaterial({ vertexColors: true, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
  // La poussière entre les rochers : une foule de grains à peine visibles, qui dessinent l'anneau en douceur.
  {
    const n = 14000, p = new Float32Array(n * 3), c = new Float32Array(n * 3), gs = () => Math.random() + Math.random() + Math.random() - 1.5;
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), r = (BELT_R + gs() * 0.17) * AU, l = 0.16 + 0.30 * Math.random() ** 2; p.set([Math.cos(a) * r, gs() * BELT_H * 0.7, Math.sin(a) * r], i * 3); c.set([l, l * 0.90, l * 0.78], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    beltPou = new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 1, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false })); beltPou.frustumCulled = false; beltPts.add(beltPou);
  }
  // De près, de vrais rochers : les plus proches de la caméra prennent du relief.
  {
    const ico = new THREE.IcosahedronGeometry(1, 15), q = ico.attributes.position, nr = ico.attributes.normal, v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
    const bos = [...Array(12)].map(() => [randomDir().clone(), rand(0.4, 0.8), rand(-0.16, 0.16)]), cra = [...Array(34)].map(() => [randomDir().clone(), 0.07 + 0.30 * Math.random() ** 2.5]);
    // relief en fonction de la direction : grandes bosses, cratères à bourrelet, puis grain
    const relief = (d, o) => {
      let h = 1; for (const [c, w, k] of bos) { const t = Math.acos(THREE.MathUtils.clamp(d.dot(c), -1, 1)) / w; h += k * Math.exp(-t * t); }
      for (const [c, w] of cra) { const t = Math.acos(THREE.MathUtils.clamp(d.dot(c), -1, 1)) / w; if (t < 1.8) h += w * (t < 1 ? 0.34 * (t * t - 1) + 0.07 : 0.07 * Math.exp(-(t - 1) * 5)); }
      for (let f = 5, k = 0.022; f < 60; f *= 1.9, k *= 0.55) h += k * Math.sin(d.x * f + 1.7 * Math.sin(d.y * f * 0.9)) * Math.sin(d.y * f * 1.1 + 1.3 * Math.sin(d.z * f)) * Math.sin(d.z * f * 0.95 + d.x * f * 0.4 + f);
      return o.set(d.x * h * 1.25, d.y * h * 0.8, d.z * h);
    };
    for (let i = 0; i < q.count; i++) {
      v.fromBufferAttribute(q, i).normalize(); a.set(-v.y, v.x, v.z * 0.3).cross(v).normalize(); b.crossVectors(v, a); relief(v, p0);
      relief(p2.copy(v).addScaledVector(a, 0.012).normalize(), p1).sub(p0); a.copy(p1); relief(p2.copy(v).addScaledVector(b, 0.012).normalize(), p1).sub(p0); a.cross(p1).normalize(); if (a.dot(v) < 0) a.negate();
      q.setXYZ(i, p0.x, p0.y, p0.z); nr.setXYZ(i, a.x, a.y, a.z);
    }
    rocs = new THREE.InstancedMesh(ico, new THREE.MeshStandardMaterial({ color: '#8a7f72', roughness: 0.95, metalness: 0.05 }), 60); rocs.frustumCulled = false; rocs.count = 0; beltPts.add(rocs);
  }
  beltPts.frustumCulled = false;
  scene.add(beltPts);
  grid = new THREE.PolarGridHelper(4.52 * AU, 16, 9, 128, 0x24232c, 0x1a1920);
  grid.material.transparent = true;
  grid.material.opacity = 0;
  grid.material.depthWrite = false;
  scene.add(grid);
}

function buildFx() {
  geo = new THREE.Group();
  home.tilt.add(geo);
  geo.add(aurora); // l'ovale auroral tourne avec la planète, comme les lignes de champ
  curtains = new Aurora(geo, sunPos, home.group.position);
  inst = new Installations(home.group, geo, home.tilt, GLOW);
  dyson = new DysonSphere(scene, SUN_R * 2.4);
  probes = new ProbeFlights(scene);
  yard = new Shipyard(scene, 0.58 * AU, 5); // entre Héphaïstos et Berceau, sur une orbite inclinée
  yardMk = { group: yard.group, def: { id: 'chantier', name: 'Chantier spatial', orbit: 0 } };
  makeMarker(yardMk, false);
  yardMk.label.innerHTML = 'Chantier spatial<span>orbite solaire</span>';
  yardMk.label.classList.add('yard');
  megas = new Megas(scene, SUN_R, GATE_POS);
  gasHarvest = new GasHarvest(bodies.colosse.tilt, bodies.colosse.def.r, sunPos, GLOW);
  gate = new Wormhole(scene, GATE_POS, GLOW);
  gate.group.visible = false;
  {
    // L'autre côté se montre dans l'axe de la vue par défaut.
    const ax = GATE_POS.clone().normalize(), sd = new THREE.Vector3().crossVectors(UP, ax).normalize();
    gate.prepare(renderer, ax.multiplyScalar(0.95).addScaledVector(sd, 0.11).addScaledVector(UP, 0.04).negate());
  }
  // Repère et étiquette de la porte sur la carte.
  gateMarker = { group: new THREE.Group(), def: { id: 'porte', name: 'Trou de ver', orbit: GATE_POS.length() } };
  gateMarker.group.position.copy(GATE_POS);
  scene.add(gateMarker.group);
  makeMarker(gateMarker, false);
  gateMarker.label.innerHTML = 'Trou de ver<span>Phase III</span>';
  galaxy = new Galaxy(scene, GLOW, RING);
  sky3d = new SkyEvents(scene, GLOW);
  gateBeacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: new THREE.Color(1.6, 1.9, 2.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, sizeAttenuation: false }));
  gateBeacon.position.copy(GATE_POS); scene.add(gateBeacon);
  // Colonies : installations en orbite (points) et lumières de surface, à la couleur du type de planète.
  for (const b of Object.values(bodies)) {
    if (b.def.home) continue;
    const r0 = b.def.r, col = new THREE.Color(COLONY_COL[b.def.id] || '#ffffff');
    const orb = pointsCloud(400, r0 * 0.012, col.clone().multiplyScalar(1.6));
    const a = orb.geometry.attributes.position.array;
    for (let i = 0; i < 400; i++) {
      const t = rand(0, TAU), r = rand(r0 * 1.12, r0 * (b.def.ring ? 1.3 : 1.45)), y = rand(-0.12, 0.12) * r0;
      a.set([Math.cos(t) * r, y, Math.sin(t) * r], i * 3);
    }
    b.tilt.add(orb);
    b.colony = { orb };
  }
}
const COLONY_COL = { hephaistos: '#ff8a5a', cendre: '#ff8a5a', ferrum: '#ffb27a', colosse: '#ffd59c', glacis: '#bfe6ff' };

export function init(container, { onClick, asteroid, onView, onPage, onGlide }) {
  if (onGlide) onGlisse = onGlide;
  astroCb = asteroid;
  if (onPage) onPageCb = onPage;
  onViewCb = onView;
  el = container;
  onClickCb = onClick;
  GLOW = glowTexture();
  RING = ringTexture();
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  el.appendChild(renderer.domElement);
  labelLayer = document.createElement('div');
  labelLayer.className = 'labels';
  el.appendChild(labelLayer);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.01, 40 * AU);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false; controls.enableZoom = false; // zoom et déplacement : voir « Une seule carte »
  controls.rotateSpeed = 0.5;

  // Anticrénelage : la chaîne d'effets rend dans des cibles multi-échantillonnées (MSAA ×4).
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  // Filet de sécurité : un pixel invalide (NaN) serait étalé par le halo en un grand carré noir.
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv);'
      + ' if(any(isnan(c))||any(isinf(c))) c=vec4(0.0,0.0,0.0,1.0); gl_FragColor=min(c,vec4(10.0)); }',
  }));
  // Lentille gravitationnelle du trou de ver : l'espace autour de la gorge est courbé (image d'Einstein, double image).
  lensPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uRs: { value: 0 }, uK: { value: 0 }, uAsp: { value: 1 }, uW: { value: 0 }, uWa: { value: 0 }, uSo: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uC; uniform float uRs, uK, uAsp, uW, uWa, uSo; varying vec2 vUv;
      void main(){
        vec2 uv = vUv, d = vUv - uC; d.x *= uAsp; float r = length(d); vec2 n = d / max(r, 1e-5);
        if (uK > 0. && uRs > 0. && r > uRs * .98) {
          // Lentille ponctuelle : un point vu à l'angle r vient de la direction b = r - θE²/r.
          // b < 0 : la source est de l'autre côté (image secondaire, retournée, près du bord).
          float tE = uRs * 1.75, fall = 1. - smoothstep(uRs * 9., uRs * 20., r), b = mix(r, r - tE * tE / r, uK * fall);
          float sw = uK * .55 * pow(uRs / r, 2.);     // un peu d'entraînement : l'espace tourne avec la gorge
          vec2 q = vec2(n.x * cos(sw) - n.y * sin(sw), n.x * sin(sw) + n.y * cos(sw)) * b; q.x /= uAsp; uv = uC + q;
        }
        // L'onde : une ride de l'espace qui s'éloigne du centre ; elle sépare un peu les couleurs au passage.
        vec3 c; float w = (r - uW) / (.010 + uW * .10), o = uWa * w * exp(-w * w) * 2.3; vec2 dv = n * o; dv.x /= uAsp;
        if (abs(o) > 1e-5) c = vec3(texture2D(tDiffuse, uv + dv * .82).r, texture2D(tDiffuse, uv + dv).g, texture2D(tDiffuse, uv + dv * 1.2).b);
        else c = texture2D(tDiffuse, uv).rgb;
        gl_FragColor = vec4(c * (1. - uSo), 1.);
      }`,
  });
  composer.addPass(lensPass);
  // Par-dessus la lentille : ce qui est au niveau du trou (couche 2), net.
  overlayCam = camera.clone();
  const over = new RenderPass(scene, overlayCam); over.clear = false; over.clearDepth = true;
  composer.addPass(over);
  raysPass = new ShaderPass(RAYONS); composer.addPass(raysPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.4, 0.95);
  composer.addPass(bloomPass);
  // Éclair de l'implosion : un voile blanc par-dessus tout.
  flashEl = document.createElement('div'); flashEl.className = 'worm-flash';
  flashEl.style.cssText = 'position:absolute;inset:0;background:#f4f8ff;opacity:0;pointer-events:none;z-index:4';
  el.appendChild(flashEl);
  composer.addPass(new OutputPass());

  preparer(renderer, scene, camera);
  buildSky();
  buildSun();
  for (const def of DEFS) bodies[def.id] = def.home ? makeHome(def) : makeBody(def);
  home = bodies.berceau;
  const pivot = new THREE.Group();
  home.group.add(pivot);
  moon = makeBody({ id: 'lune', sol: 'roche', plat: true, r: 0.27, orbit: 0, seed: 31.7, c: ['#4c4a4b', '#8f8a82'] }); // sol sans décalage : les installations y sont posées
  scene.remove(moon.group);
  moon.group.position.set(LUNE_D, 0, 0);
  pivot.add(moon.group);
  moon.pivot = pivot;
  // Orbite de la Lune et son étiquette, visibles quand on recule depuis la planète.
  const mpts = [];
  for (let i = 0; i < 360; i++) { const a = (i / 360) * TAU; mpts.push(new THREE.Vector3(Math.cos(a) * LUNE_D, 0, Math.sin(a) * LUNE_D)); }
  moonOrbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(mpts), new THREE.LineBasicMaterial({
    color: '#4f8c99', transparent: true, opacity: 0, depthWrite: false }));
  home.group.add(moonOrbit);
  lunar = new LunarWorks(moon.group, 0.27, home.group, GLOW);
  moon.label = document.createElement('div');
  moon.label.className = 'label';
  moon.label.innerHTML = 'Lune<span>384 000 km</span>';
  labelLayer.appendChild(moon.label);
  sunMk = { group: new THREE.Group(), def: { id: 'sun', name: 'Soleil', orbit: 0 } }; scene.add(sunMk.group);
  makeMarker(sunMk, false); sunMk.label.innerHTML = 'Soleil';
  buildOrbits();
  buildFx();
  asteroids = new Asteroids(home.group, labelLayer, camera, el, GLOW, astroCb, location.hash.startsWith('#dev'));
  placeBodies();
  // Tous les matériaux préparés dès le chargement (astéroïdes, système, trou de ver, galaxie…) :
  // plus d'à-coup la première fois qu'un objet apparaît.
  {
    const hidden = [];
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try { renderer.compile(scene, camera); } catch (e) { /* sans gravité */ }
    for (const o of hidden) o.visible = false;
  }

  new ResizeObserver(resize).observe(el);
  resize();
  bindPointer();
  setTimeout(() => showNavHint('ZQSD : se déplacer · molette : zoomer · glisser : tourner', 9000), 2500);
}

function resize() {
  const w = el.clientWidth, h = el.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  sky.material.uniforms.uPix.value = THREE.MathUtils.degToRad(camera.fov) / (h * renderer.getPixelRatio());
}

// ---------- Navigation ----------
let nav = { sys: false, gal: false }, navHint = null;
export function setNav(n) { nav = n; }
function parentOf(v) {
  if (v === 'moon') return 'planet';
  if (v === 'galaxie') return null;
  if (v === 'system' || (v === 'sun' && !nav.sys)) return nav.gal ? 'galaxie' : null;
  return nav.sys ? 'system' : null; // Berceau, autres planètes, Soleil, trou de ver
}
function centerTarget() {
  // L'astre le plus proche du centre de l'écran, dans la vue du système.
  const c = [];
  for (const b of Object.values(bodies)) c.push([b.group.position, b.def.home ? 'planet' : b.def.id]);
  c.push([sun.position || new THREE.Vector3(), 'sun']);
  if (gate.group.visible) c.push([GATE_POS, 'porte']);
  let best = null, bd = Infinity;
  for (const [p, id] of c) { const q = p.clone().project(camera); if (q.z >= 1) continue; const d = Math.hypot(q.x, q.y); if (d < bd) { bd = d; best = id; } }
  return best;
}
function showNavHint(text, ms = 1400) {
  if (!navHint) { navHint = document.createElement('div'); navHint.className = 'navhint'; el.appendChild(navHint); }
  navHint.textContent = text; navHint.classList.add('on');
  clearTimeout(navHint._t); navHint._t = setTimeout(() => navHint.classList.remove('on'), ms);
}
const LABEL = { planet: 'Berceau', moon: 'la Lune', chantier: 'le chantier spatial', system: 'le système', galaxie: 'la galaxie', sun: 'le Soleil', porte: 'le trou de ver' };
const dist = () => camera.position.distanceTo(controls.target);
const cible = (out) => focusPos(ancre, out).add(off);
// Change d'astre suivi sans bouger la visée.
function ancrer(id) { cible(vN); ancre = id; off.copy(vN).sub(focusPos(id, vN2)); }
const vN = new THREE.Vector3(), vN2 = new THREE.Vector3(), vN3 = new THREE.Vector3(), vK = new THREE.Vector3();
function lieux() { // les astres où l'on peut aller
  const L = ['moon', 'planet'];
  if (nav.sys) { for (const b of Object.values(bodies)) if (!b.def.home) L.push(b.def.id); if (yard.lv > 0) L.push('chantier'); if (gate.group.visible) L.push('porte'); L.push('sun'); }
  return L;
}
function ecran(p, out) { // position à l'écran (pixels) ; null si derrière
  const r = renderer.domElement.getBoundingClientRect(); out.copy(p).project(camera);
  return out.z >= 1 ? null : [r.left + ((out.x + 1) / 2) * r.width, r.top + ((1 - out.y) / 2) * r.height];
}
function sousPointeur(x, y, rayon) {
  let best = null, bd = rayon;
  for (const id of lieux()) {
    if (id === 'moon' && viewBlend > 0.1) continue;
    const e = ecran(focusPos(id, vN3), vN2); if (!e) continue;
    const l = Math.hypot(e[0] - x, e[1] - y); if (l < bd) { bd = l; best = id; }
  }
  return best;
}
// Molette ou pincement : k > 1 recule, k < 1 approche. On approche de ce que vise le pointeur.
function zoomer(k, x, y) {
  if (paused) return;
  if (trans) { if (trans.t < 0.4) return; lacher(); }
  if (view === 'galaxie') { zoomBut = THREE.MathUtils.clamp((zoomBut ?? dist()) * k, VIEWS.galaxie.min, VIEWS.galaxie.max); zoomPt = null; return; }
  zoomBut = THREE.MathUtils.clamp((zoomBut ?? dist()) * k, 0.3, dMax());
  if (k >= 1) { zoomPt = null; verrou = null; return; }
  if (sel && sel === ancre) { zoomPt = 'centre'; return; }
  // Tant que le pointeur ne bouge pas, on garde l'astre visé au départ (il glisse vers le centre, le pointeur ne le touche plus).
  if (verrou && Math.hypot(x - verrou.x, y - verrou.y) < 30 && verrou.id === ancre) { zoomPt = 'centre'; return; }
  const v = sousPointeur(x, y, 44);
  if (v) { ancrer(v); zoomPt = 'centre'; verrou = { id: v, x, y }; return; }
  verrou = null;
  if (viewBlend > 0.3) { // en pleine carte : le point du plan sous le pointeur ne bouge pas
    const r = renderer.domElement.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera); const o = raycaster.ray.origin, q = raycaster.ray.direction, t = Math.abs(q.y) > 0.02 ? (controls.target.y - o.y) / q.y : -1;
    if (t > 0 && t < dist() * 4) { zoomPt = o.clone().addScaledVector(q, t).sub(focusPos(ancre, vN)); return; }
  }
  zoomPt = !nav.sys || off.length() < 3 * rayonDe(ancre) ? 'centre' : null; // en début de partie, il n'y a que Berceau et la Lune : on y revient
}
// Un clic : l'astre devient le centre. Très loin par rapport à ce que l'on voit, on y vole plutôt.
function choisir(id) {
  sel = id; verrou = null; zoomPt = null; lieuVise = null;
  if (controls.target.distanceTo(focusPos(id, vN)) > 25 * dist()) { onViewCb(id); sel = id; return; }
  ancrer(id); recentre = true;
  if (selectCb && id !== 'chantier') selectCb(id === 'moon' ? 'planet' : id);
}
// Double-clic dans le vide de la carte : cet endroit devient le centre.
function centrerIci(x, y) {
  const r = renderer.domElement.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin, q = raycaster.ray.direction, t = Math.abs(q.y) > 0.02 ? -o.y / q.y : -1; if (t < 0 || t > dist() * 4) return;
  sel = null; ancrer('sun'); lieuVise = o.clone().addScaledVector(q, t); recentre = true;
}
let lieuVise = null;
const rayonDe = (id) => VIEWS[id].min;
const dMax = () => (nav.sys ? D_MAX : ancre === 'sun' ? SUN_R * 18 : 170);
// Le vol en cours est abandonné : on reprend la main là où l'on est.
function lacher() { if (!trans) return; vN.copy(controls.target); trans = null; ancre = nav.sys ? 'sun' : view === 'sun' ? 'sun' : 'planet'; off.copy(vN).sub(focusPos(ancre, vN2)); controls.enabled = true; rattacher(); }
// Après un déplacement : suivre l'astre près duquel se trouve la visée, sinon rester dans le repère du Soleil.
function rattacher() {
  if (view === 'galaxie') return;
  cible(vN); let best = nav.sys ? 'sun' : ancre === 'sun' ? 'sun' : 'planet', bd = 1;
  for (const id of lieux()) { const l = vN.distanceTo(focusPos(id, vN3)) / (id === 'moon' ? 6 : ZONE[id]); if (l < bd && (id === 'moon' || best !== 'moon')) { bd = l; best = id; } }
  if (best !== ancre) ancrer(best);
}
// Déplace la visée dans le plan de l'écliptique, dans le sens du regard : x à droite, y vers l'avant, z vers le haut.
function deplacer(x, y, z) {
  sel = null; recentre = false; lieuVise = null;
  const f = vN.copy(controls.target).sub(camera.position); f.y = 0;
  if (f.lengthSq() < 1e-9 * dist() ** 2) f.set(0, 1, 0).applyQuaternion(camera.quaternion).setY(0);
  f.normalize(); off.addScaledVector(f, y).addScaledVector(vN2.crossVectors(f, UP), x); off.y += z;
  if (!nav.sys) off.clampLength(0, ancre === 'sun' ? 100 : 75);
  else { cible(vN); if (vN.length() > BORD) off.add(vN2.copy(vN).setLength(BORD).sub(vN)); }
  rattacher();
}
// Distance à la surface la plus proche : règle la vitesse, le plan proche de la caméra et empêche d'entrer dans un astre.
const corps = [];
function listerCorps() {
  corps.length = 0; corps.push({ p: ORIGIN, r: SUN_R, m: VIEWS.sun.min }, { p: moon.group.getWorldPosition(new THREE.Vector3()), r: 0.27, m: VIEWS.moon.min });
  for (const b of Object.values(bodies)) {
    corps.push({ p: b.group.position, r: b.def.r, m: b.def.home ? VIEWS.planet.min : b.def.r * 1.25 });
    if (b.moons && camera.position.distanceTo(b.group.position) < 400) for (const l of b.moons) corps.push({ p: l.mm.getWorldPosition(new THREE.Vector3()), r: l.r, m: l.r * 1.25 });
  }
}
const surface = () => { let s = Infinity; for (const c of corps) s = Math.min(s, camera.position.distanceTo(c.p) - c.r); return Math.max(1e-3, s); };
const TOUCHES = { KeyW: [0, 1, 0], KeyS: [0, -1, 0], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], KeyQ: [0, 0, -1], KeyE: [0, 0, 1] };
// Une image de navigation : clavier (démarrage et arrêt doux), zoom amorti, caméra tenue hors des astres.
function naviguer(dt) {
  vK.set(0, 0, 0);
  if (!paused && view !== 'galaxie') for (const c of touchesNav) if (TOUCHES[c]) { const t = TOUCHES[c]; vK.x += t[0]; vK.y += t[1]; vK.z += t[2]; }
  const appui = vK.lengthSq() > 0;
  if (appui && trans) lacher();
  if (trans) return;
  if (appui) vK.normalize().multiplyScalar(touchesNav.has('ShiftLeft') || touchesNav.has('ShiftRight') ? 3 : 1);
  vit.lerp(vK, 1 - Math.exp(-dt * (appui ? 6 : 9)));
  if (vit.lengthSq() > 1e-6) { if (appui) zoomPt = null; const v = Math.max(dist() * 0.75, Math.min(surface() * 0.6, 0.6 * AU)) * dt; deplacer(vit.x * v, vit.y * v, vit.z * v); }
  else vit.set(0, 0, 0);
  if (recentre) {
    const but = lieuVise || vN3.set(0, 0, 0); off.lerp(but, 1 - Math.exp(-dt * 6));
    if (off.distanceTo(but) < 0.0005 * dist()) { off.copy(but); recentre = false; if (lieuVise) { lieuVise = null; rattacher(); } }
  }
  if (zoomBut) {
    const d0 = dist(), l = Math.log(zoomBut / d0), fin = Math.abs(l) < 0.002, d1 = fin ? zoomBut : d0 * Math.exp(l * (1 - Math.exp(-dt * 8))), k = d1 / d0;
    if (zoomPt === 'centre') off.multiplyScalar(Math.min(1, k ** 1.7));
    else if (zoomPt) { off.lerp(zoomPt, 1 - Math.min(1, k)); }
    camera.position.sub(controls.target).multiplyScalar(k).add(controls.target);
    if (fin) { zoomBut = null; if (zoomPt && zoomPt !== 'centre') rattacher(); zoomPt = null; }
  }
  cible(vN); camera.position.add(vN2.copy(vN).sub(controls.target)); controls.target.copy(vN);
  controls.update();
  if (follow || view === 'galaxie') return;
  for (const c of corps) { const l = vN.copy(camera.position).sub(c.p).length(); if (l < c.m) { camera.position.copy(c.p).addScaledVector(vN, c.m / Math.max(l, 1e-6)); if (zoomBut && zoomBut < dist()) zoomBut = null; } }
  const v = lieu(); if (v !== view) { view = v; onGlisse(v); }
}
// La vue où l'on se trouve. Un peu de marge pour en sortir, pour ne pas hésiter à la frontière.
function lieu() {
  const pres = (id, z = ZONE[id]) => camera.position.distanceTo(focusPos(id, vN3)) < z * (view === id ? 1.3 : 1);
  if (controls.target.distanceTo(focusPos('moon', vN3)) < 3 && pres('moon')) return 'moon';
  let best = null, bd = Infinity;
  for (const id of lieux()) { if (id === 'moon' || !pres(id)) continue; const l = camera.position.distanceTo(focusPos(id, vN3)) / ZONE[id]; if (l < bd) { bd = l; best = id; } }
  return best || (nav.sys ? 'system' : ancre === 'sun' ? 'sun' : 'planet');
}
function bindWheelNav(cv) {
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = THREE.MathUtils.clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -240, 240);
    zoomer(Math.exp(px * 0.003), e.clientX, e.clientY);
  }, { passive: false });
  // Clavier : position des touches (ZQSD sur un clavier français, WASD sur un anglais), et les flèches.
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || paused || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (TOUCHES[e.code] || e.code.startsWith('Shift')) touchesNav.add(e.code);
  });
  window.addEventListener('keyup', (e) => touchesNav.delete(e.code));
  window.addEventListener('blur', () => touchesNav.clear());
  // Clic droit ou molette enfoncée : tirer la carte.
  let tire = null;
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button > 0) { tire = [e.clientX, e.clientY]; if (e.button === 1) e.preventDefault(); } });
  window.addEventListener('pointermove', (e) => { if (!tire || !e.buttons) { tire = null; return; } glisser(e.clientX - tire[0], e.clientY - tire[1]); tire = [e.clientX, e.clientY]; });
  window.addEventListener('pointerup', () => { tire = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}
function glisser(dx, dy) {
  if (paused || view === 'galaxie') return; if (trans) lacher(); zoomPt = null;
  const px = (dist() * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / el.clientHeight, pente = Math.max(0.35, Math.abs(camera.position.y - controls.target.y) / dist());
  deplacer(-dx * px, (dy * px) / pente, 0);
}
const PLANET_NAME = (id) => (bodies[id] ? bodies[id].def.name : id);
// Navigation tactile : un niveau vers le haut (dir > 0) ou vers l'astre au centre (dir < 0), sans passer par la molette.
const downOf = () => (view === 'galaxie' ? 'system' : view === 'system' ? centerTarget() : null);
export function navStep(dir) { if (trans || paused) return false; const to = dir > 0 ? parentOf(view) : downOf(); if (!to) return false; onViewCb(to); return true; }
export function navTargets() { const up = parentOf(view), dn = downOf(); return { up, down: dn, upName: up && (LABEL[up] || PLANET_NAME(up)), downName: dn && (LABEL[dn] || PLANET_NAME(dn)) }; }

let selectCb = null, lastSel = { id: null, t: 0, x: 0, y: 0 };
export function setSelect(cb) { selectCb = cb; }
function bindPointer() {
  const cv = renderer.domElement;
  bindWheelNav(cv);
  let down = null;
  // Deux doigts : pincer pour zoomer, glisser pour se déplacer.
  const touches = new Map(); let pince = null;
  const etat = () => { const [a, b] = [...touches.values()]; return { l: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { pince = etat(); down = null; } });
  cv.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size !== 2 || !pince) return;
    const n = etat(), dx = n.x - pince.x, dy = n.y - pince.y;
    if (Math.abs(n.l - pince.l) > 1) zoomer(THREE.MathUtils.clamp(pince.l / Math.max(20, n.l), 0.6, 1.6) ** 1.6, n.x, n.y);
    if (Math.hypot(dx, dy) > 0.5) glisser(dx, dy);
    pince = n;
  });
  const lift = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pince = null; };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('pointerdown', (e) => { down = touches.size > 1 || e.button > 0 ? null : { x: e.clientX, y: e.clientY }; });
  // Un clic sur l'astre suivi produit de l'antimatière ; un clic sur un autre astre y emmène la caméra.
  cv.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved >= 6 || trans) return;
    // Deuxième clic au même endroit : on y vole (l'astre a déjà commencé à glisser vers le centre).
    const now = performance.now(), deux = now - lastSel.t < 450 && Math.hypot(e.clientX - lastSel.x, e.clientY - lastSel.y) < 12, avant = lastSel.id;
    if (deux) { lastSel = { id: null, t: 0 }; if (avant) onViewCb(avant); else if (viewBlend > 0.3) centrerIci(e.clientX, e.clientY); return; }
    const t = target(e.clientX, e.clientY), go = t && t.id && !(t.id === ancre && !recentre && off.length() < 0.02 * dist()) ? t.id : null;
    lastSel = { id: go, t: !t || go ? now : 0, x: e.clientX, y: e.clientY };
    if (!t) return;
    if (go) { choisir(go); showNavHint(`${LABEL[go] || PLANET_NAME(go)} · molette pour approcher, double-clic pour y aller`, 2600); return; }
    if (t.id === 'chantier') { onPageCb('yard'); return; } // déjà choisi : sa page
    if (!t.hit) return;
    if (t.hit.object === home.mesh) inst.strike(t.hit.point.clone());
    else if (view === 'system') pulse = 1;
    onClickCb(e.clientX, e.clientY);
  });
  let last = 0;
  cv.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - last < 50 || e.buttons) return;
    last = now;
    const t = trans ? null : target(e.clientX, e.clientY);
    cv.style.cursor = !t ? 'grab' : t.id !== sel || t.id === 'chantier' ? 'pointer' : 'crosshair';
  });
}

// Que vise le pointeur ? { id, hit } : l'astre, et le point touché si le pointeur est vraiment sur sa surface.
function target(x, y) {
  if (view === 'galaxie') return null;
  const hit = pick(x, y);
  // les repères et les petits astres d'abord ; le Soleil seulement si rien d'autre n'est aussi près du pointeur
  const v = sousPointeur(x, y, 26); if (v && (viewBlend > 0.05 || v === 'chantier' || v === 'porte') && !(hit && idDe(hit.object) === v)) return { id: v };
  if (!hit) return null;
  const id = idDe(hit.object);
  return !nav.sys && id !== 'moon' && id !== 'planet' && id !== view ? null : { id, hit };
}
const idDe = (o) => (o === sun || o === sunHit ? 'sun' : o === moon.mesh ? 'moon' : o === home.mesh ? 'planet' : Object.values(bodies).find((b) => b.mesh === o).def.id);

function pick(x, y) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const L = [sun, moon.mesh, ...Object.values(bodies).filter((b) => b.tilt.visible).map((b) => b.mesh)]; if (viewBlend > 0.05) L.push(sunHit);
  return raycaster.intersectObjects(L, false)[0] || null;
}

function placeBodies() {
  for (const b of Object.values(bodies)) {
    const a = b.def.a0 + (orbitTime * TAU) / b.def.period;
    b.group.position.set(Math.cos(a) * b.def.orbit, 0, Math.sin(a) * b.def.orbit);
  }
}

let follow = null; // mode dev : la caméra suit un objet
function focusPos(v, out = new THREE.Vector3()) {
  if (follow && v === 'planet') return follow.getWorldPosition(out);
  if (v === 'moon') return moon.group.getWorldPosition(out);
  if (isBody(v)) return out.copy(bodies[v].group.position);
  if (v === 'porte') return out.copy(GATE_POS);
  if (v === 'sun') return out.set(0, 0, 0);
  if (v === 'chantier') return out.copy(yard.pos);
  if (v === 'galaxie') return out.copy(GAL_POS);
  return v === 'planet' ? out.copy(home.group.position) : out.set(0, 0, 0);
}

function dirFor(v) {
  if (v === 'galaxie') return new THREE.Vector3(0.25, 0.75, 0.62).normalize(); // trois quarts au-dessus : l'ovale se lit
  const h = home.group.position.clone().normalize();
  const toSun = h.clone().negate();
  const tangent = new THREE.Vector3().crossVectors(UP, toSun).normalize();
  if (v === 'planet') return toSun.multiplyScalar(0.45).addScaledVector(tangent, 0.9).addScaledVector(UP, 0.22).normalize();
  if (v === 'porte') {
    // De flanc, un peu en enfilade : on voit la chaîne de modules filer vers l'avant.
    const ax = GATE_POS.clone().normalize();
    const sd = new THREE.Vector3().crossVectors(UP, ax).normalize();
    // Depuis l'extérieur du système : l'étoile et les orbites passent derrière la gorge, la lentille les courbe.
    return ax.multiplyScalar(0.95).addScaledVector(sd, 0.11).addScaledVector(UP, 0.04).normalize();
  }
  if (v === 'chantier') {
    // De trois quarts, l'étoile et la sphère en arrière-plan.
    const p = yard.pos.clone().normalize();
    const t = new THREE.Vector3().crossVectors(UP, p).normalize();
    return p.multiplyScalar(0.7).addScaledVector(t, 0.55).addScaledVector(UP, 0.45).normalize();
  }
  if (isBody(v)) {
    // Comme pour Berceau : de biais, le terminateur visible, un peu au-dessus de l'écliptique.
    const pb = bodies[v].group.position.clone().normalize().negate();
    const tb = new THREE.Vector3().crossVectors(UP, pb).normalize();
    return pb.multiplyScalar(0.55).addScaledVector(tb, 0.85).addScaledVector(UP, 0.25).normalize();
  }
  if (v === 'moon') {
    // Face visible de la Lune (tournée vers la planète), éclairée de biais par l'étoile.
    const m = moon.group.getWorldPosition(new THREE.Vector3());
    const toPlanet = home.group.position.clone().sub(m).normalize();
    // Caméra de biais par rapport à l'étoile : le terminateur fait ressortir les cratères.
    const side = new THREE.Vector3().crossVectors(UP, toSun).normalize();
    if (side.dot(toPlanet) < 0) side.negate();
    return side.multiplyScalar(0.85).addScaledVector(toSun, 0.45).addScaledVector(UP, 0.3).normalize();
  }
  return h.multiplyScalar(0.55).addScaledVector(UP, 0.75).addScaledVector(tangent, 0.25).normalize();
}

export function setView(v, instant = false) {
  zoomBut = zoomPt = verrou = lieuVise = null; recentre = false; sel = v === 'system' ? 'sun' : v; vit.set(0, 0, 0);
  // Entre l'étoile et la carte, on ne change que la distance : la caméra garde sa direction.
  const garde = !instant && !trans && carte(v) && carte(view), but = v === 'system' ? 'sun' : v;
  const d1 = VIEWS[v].dist, dir = garde ? camera.position.clone().sub(controls.target).normalize() : dirFor(v);
  if (instant) {
    view = v; ancre = but; off.set(0, 0, 0); trans = null;
    controls.target.copy(focusPos(but)); camera.position.copy(controls.target).addScaledVector(dir, d1); controls.enabled = true; controls.update();
    return;
  }
  if (trans) { vN.copy(controls.target); ancre = 'sun'; off.copy(vN); }
  const e = camera.position.clone().sub(controls.target), a = new THREE.Spherical().setFromVector3(e), b = new THREE.Spherical().setFromVector3(dir);
  let dth = (b.theta - a.theta) % TAU; if (dth > Math.PI) dth -= TAU; if (dth < -Math.PI) dth += TAU;
  // Vol façon van Wijk : on prend de la hauteur, on traverse, on redescend, sans à-coup de vitesse à l'écran.
  const w0 = e.length(), w1 = d1, u1 = Math.max(1e-6, focusPos(ancre, vN).add(off).distanceTo(focusPos(but, vN2))), rho = 1.25, r2 = rho * rho, r4 = r2 * r2;
  let S, vol;
  if (u1 < 0.02 * Math.min(w0, w1)) { const k = Math.log(w1 / w0); S = Math.abs(k) / rho; vol = (s) => [s / Math.max(S, 1e-6), w0 * Math.exp((k * s) / Math.max(S, 1e-6))]; }
  else {
    const r0 = -Math.asinh((w1 * w1 - w0 * w0 + r4 * u1 * u1) / (2 * w0 * r2 * u1)), rr = -Math.asinh((w1 * w1 - w0 * w0 - r4 * u1 * u1) / (2 * w1 * r2 * u1));
    S = (rr - r0) / rho; const c0 = Math.cosh(r0), s0 = Math.sinh(r0);
    vol = (s) => [THREE.MathUtils.clamp(((w0 / r2) * (c0 * Math.tanh(rho * s + r0) - s0)) / u1, 0, 1), (w0 * c0) / Math.cosh(rho * s + r0)];
  }
  trans = { from: view, but, t: 0, dur: THREE.MathUtils.clamp(0.9 + S * 0.26, 1.2, 4.6), S, vol, a, dphi: b.phi - a.phi, dth };
  view = v; controls.enabled = false;
}

export const currentView = () => view;
export const _debug = () => ({ camera, controls, inst, home, moon, asteroids, lunar, THREE, yard, dyson, probes, megas, gate, gasHarvest, renderer, scene, bodies, soleil, sky3d });
export function _follow(obj, dist = 0.05) {
  follow = obj; ancre = 'planet'; off.set(0, 0, 0);
  controls.target.copy(focusPos(view));
  camera.position.copy(controls.target).add(new THREE.Vector3(dist, dist * 0.5, dist));
}
const vA = new THREE.Vector3(), vB = new THREE.Vector3();
const m4 = new THREE.Matrix4();

// vis : nombres de bâtiments possédés, pour faire évoluer la scène.
let paused = false;
export function setPaused(p) { paused = p; if (renderer) renderer.domElement.style.visibility = p ? 'hidden' : ''; if (labelLayer) labelLayer.style.visibility = p ? 'hidden' : ''; }
export function update(dt, vis, extra = {}) {
  time += dt; horloge(time);
  // Les planètes parcourent leur orbite quand on les regarde de loin ; près d'un astre, le mouvement s'endort
  // peu à peu et le Soleil reste fixe dans le ciel (pas d'effet de tourner autour de lui).
  orbitTime += dt * viewBlend;
  placeBodies();
  for (const b of Object.values(bodies)) {
    b.mesh.rotation.y += dt * (b.def.home ? 0.012 : 0.03);
    for (const m of b.moons || []) m.arm.rotation.y += (dt * TAU) / m.p;
  }
  home.clouds.rotation.y += dt * 0.0135;
  geo.rotation.y = home.mesh.rotation.y;
  moon.pivot.rotation.y = (time * TAU) / 900;

  listerCorps();
  // Caméra : vol vers un astre, ou navigation libre.
  naviguer(dt);
  if (trans) {
    trans.t = Math.min(1, trans.t + dt / trans.dur);
    const e = trans.t < 0.5 ? 2 * trans.t * trans.t : 1 - 2 * (1 - trans.t) ** 2, [u, w] = trans.t >= 1 ? [1, VIEWS[view].dist] : trans.vol(e * trans.S);
    controls.target.copy(cible(vA).lerp(focusPos(trans.but, vB), u));
    camera.position.setFromSpherical(new THREE.Spherical(w, trans.a.phi + trans.dphi * e, trans.a.theta + trans.dth * e)).add(controls.target);
    camera.lookAt(controls.target);
    if (trans.t >= 1) { ancre = trans.but; off.set(0, 0, 0); trans = null; controls.enabled = true; controls.update(); }
  }
  const d = camera.position.distanceTo(controls.target), sol = surface();
  camera.near = THREE.MathUtils.clamp(Math.min(d, sol) * 0.02, 0.0006, 40);
  camera.updateProjectionMatrix();
  sky.position.copy(camera.position);

  // Une seule échelle : la carte (orbites, repères, noms) apparaît en fondu quand on s'éloigne de tout astre.
  const fondu = (p, z) => { const l = camera.position.distanceTo(p); return THREE.MathUtils.smoothstep(Math.log(l), Math.log(z), Math.log(z * 4)); };
  let loinPl = 1; for (const b of Object.values(bodies)) loinPl = Math.min(loinPl, fondu(b.group.position, ZONE[b.def.home ? 'planet' : b.def.id]));
  viewBlend = Math.min(loinPl, fondu(ORIGIN, 130)); if (gate.group.visible) viewBlend = Math.min(viewBlend, fondu(GATE_POS, 130)); if (yard.lv > 0) viewBlend = Math.min(viewBlend, fondu(yard.pos, 60));
  if (view === 'galaxie') viewBlend = 0;
  const isLocal = loinPl < 0.06; // tout près d'une planète
  const dh = camera.position.distanceTo(home.group.position);
  const localBlend = THREE.MathUtils.clamp((Math.log(dh) - Math.log(9)) / (Math.log(30) - Math.log(9)), 0, 1) * (1 - fondu(home.group.position, ZONE.planet));
  // Orbite de la Lune : dessinée dès qu'on recule depuis Berceau ou la Lune.
  moonOrbit.material.opacity = 0.6 * THREE.MathUtils.clamp((Math.log(dh) - Math.log(2)) / (Math.log(8) - Math.log(2)), 0, 1) * (1 - fondu(home.group.position, ZONE.planet));
  moonOrbit.visible = moonOrbit.material.opacity > 0.01;
  for (const l of orbitLines) { l.material.opacity = l.userData.base * viewBlend; l.visible = viewBlend > 0.01; }
  if (beltPts) {
    beltPts.material.opacity = 0.75 * viewBlend; beltPou.material.opacity = 0.8 * viewBlend; beltPts.visible = viewBlend > 0.01; beltPts.rotation.y = -orbitTime * 0.0012;
    rocher();
  }
  grid.material.opacity = 0.3 * viewBlend; grid.visible = viewBlend > 0.01;

  // Planète d'origine : rotation des textures, nuages.
  home.mesh.updateMatrixWorld();
  home.mat.uniforms.uRot.value.setFromMatrix4(m4.extractRotation(home.mesh.matrixWorld));
  home.mat.uniforms.uCloudRot.value = home.mesh.rotation.y - home.clouds.rotation.y;

  // Lumière directionnelle pour les modèles des stations.
  sunLight.position.copy(sunPos);

  pulse *= Math.exp(-dt * 8);

  // Installations visibles.
  const o = vis;
  home.mat.uniforms.uDev.value = o.accel > 0 ? 0.08 + 0.92 * (1 - Math.exp(-o.accel / 60)) : 0;
  aurora.visible = o.magneto > 0;
  aurora.material.uniforms.uAur.value = o.magneto > 0 ? 0.25 + 0.75 * (1 - Math.exp(-o.magneto / 40)) : 0;
  aurora.material.uniforms.uTime.value = time;
  curtains.update(time, aurora.material.uniforms.uAur.value);
  // Lumières de la base de recherche lunaire.
  moon.mat.uniforms.uDev.value = o.labo > 0 ? 0.12 + 0.4 * (1 - Math.exp(-o.labo / 40)) : 0;
  regarder(camera, el.clientHeight);
  asteroids.update(dt, o, (view === 'planet' || view === 'moon') && !trans, moon.group.getWorldPosition(vA).sub(home.group.position));
  // Taille d'un pixel à la distance de chaque astre : les tracés gardent une épaisseur minimale à l'écran,
  // mesurée là où ils sont (sinon, vus depuis la carte du système, ils deviennent énormes).
  const pixAt = (dist) => (dist * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / el.clientHeight;
  // Installations de Berceau : seulement quand on est près de Berceau (pas depuis une autre planète).
  const local = dh < 700;
  const pix = pixAt(camera.position.distanceTo(home.group.position));
  inst.update(dt, o, { ...extra, pix }, home.group.position);
  lunar.update(dt, o, extra.tiers || {}, pixAt(camera.position.distanceTo(moon.group.getWorldPosition(vB))), camera.position);
  // Sur la carte du système, les installations locales disparaissent : la planète n'est qu'un repère.
  geo.visible = local; moon.group.visible = dh < 3000;
  // Sur la carte, l'étoile et tout ce qu'on bâtit gardent une taille lisible : à partir d'un certain recul, ils cessent
  // de rapetisser. De près et vus d'une planète, tailles et distances restent les vraies.
  const garde = (rayon, p, part) => { const v = (part * el.clientHeight * pixAt(camera.position.distanceTo(p))) / rayon * loinPl; return Math.pow(1 + v ** 4, 0.25); };
  grand = garde(SUN_R, ORIGIN, 0.0085); const R_S = SUN_R * grand, loinS = 1 - 1 / grand;
  for (const o of [sun, sunHit, dyson.mesh, megas.group]) { o.scale.setScalar(grand); o.updateMatrixWorld(); }
  dyson.update(dt, time, extra.sphere);
  megas.update(time, extra.mega, !isLocal, 1 + 2 * loinS);
  { const g = garde(yard.size, yard.pos, 0.015); yard.group.scale.setScalar(g); yardMk.marker.scale.setScalar(0.034 / g); }
  yard.update(dt, orbitTime, extra.spLv || 0, viewBlend);
  // L'essaim couvre l'étoile : sa lueur et la lumière qu'elle donne baissent peu à peu.
  const cov = dyson.coverage;
  LIGHT.copy(LIGHT_BASE).multiplyScalar(1 - 0.45 * cov);
  sunLight.intensity = 3.2 * (1 - 0.45 * cov);
  gasHarvest.update(dt, time, extra.moisson || 0);
  const worm = extra.worm || { on: false };
  const gG = garde(gate.RR, GATE_POS, 0.018); gate.taille(gG);
  gate.update(dt, time, worm);
  gateMarker.marker.material.opacity = worm.on && view !== 'porte' ? 0.85 * viewBlend : 0;
  // Sur la carte du système : un point très lumineux qui pulse, pour repérer le trou de ver de loin.
  gateBeacon.material.opacity = worm.on ? viewBlend * (0.45 + 0.2 * Math.sin(time * 2.2)) : 0;
  gateBeacon.scale.setScalar(0.02 * (1 + 0.15 * Math.sin(time * 2.2)));
  const pc = extra.planets || {};
  for (const b of Object.values(bodies)) {
    if (!b.colony) continue;
    const n = pc[b.def.id] || 0;
    b.colony.orb.geometry.setDrawRange(0, n ? Math.min(400, 6 + n * 3) : 0);
    // Lumières de la colonie côté nuit (même rendu que la base lunaire).
    b.mat.uniforms.uDev.value = n ? 0.15 + 0.6 * (1 - Math.exp(-n / 60)) : 0;
    b.colony.orb.rotation.y += dt * 0.15;
  }
  const cat = 1 - Math.exp(-o.catalyseur / 30);
  sunGlow.material.color.setRGB(1.0 - cat * 0.2, 0.85 - cat * 0.05, 0.65 + cat * 0.35);
  sunGlow.material.opacity = 0.55 * (1 - 0.8 * cov);
  // L'étoile a le même aspect à toutes les distances ; seul le petit disque du ciel, vu d'un astre, éblouit.
  const presSoleil = loinPl;

  // Sondes : départ d'un quai du chantier (ou de Berceau avant lui), arrivée sur un monde, un secteur de la ceinture ou une case de la sphère.
  const fl3 = [];
  for (const f of extra.flights || []) {
    const from = f.fromCell !== undefined ? dyson.workPos(f.fromCell, f.fromSlot ?? 0, new THREE.Vector3()).multiplyScalar(1.045) : f.from === 'yard' && yard.lv > 0 ? yard.port(f.lane || 0, new THREE.Vector3()) : home.group.position.clone();
    let to;
    if (f.dock) to = from;
    else if (f.cell !== undefined && f.hold) to = dyson.workPos(f.cell, f.work || 0, new THREE.Vector3());
    else if (f.rock) { beltPts.updateMatrixWorld(); to = beltLocal(f.rock.i, new THREE.Vector3()).applyMatrix4(beltPts.matrixWorld); }
    else if (f.cell !== undefined) to = f.slot !== undefined ? dyson.workPos(f.cell, f.slot, new THREE.Vector3()).multiplyScalar(1.045) : dyson.cellPos(f.cell, new THREE.Vector3());
    else if (bodies[f.to]) to = bodies[f.to].group.position.clone();
    else continue;
    fl3.push({ ...f, from, to });
  }
  // Rochers récoltés : retirés de la ceinture tant qu'ils n'ont pas repoussé.
  beltT += dt;
  if (beltT > 0.5 && beltPts && extra.sphere) {
    beltT = 0;
    const g = extra.sphere.gone || {}, now = extra.sphere.now, arr = beltPts.geometry.attributes.position.array;
    for (let i = 0; i < BELT_N; i++) { const gone = g[i] !== undefined && g[i] > now; if (gone) arr[i * 3 + 1] = -1e7; else if (arr[i * 3 + 1] < -1e6) arr[i * 3 + 1] = BELT.y[i] * BELT_H; }
    beltPts.geometry.attributes.position.needsUpdate = true;
  }
  // Obstacles que les trajets contournent : l'étoile et la sphère, les planètes (avec leurs lunes).
  obst.length = 0;
  obst.push({ p: ORIGIN, r: Math.max(SUN_R * 1.4, dyson.mesh.visible ? dyson.R * 1.04 : 0) * grand });
  for (const id in bodies) obst.push({ p: bodies[id].group.position, r: bodies[id].def.r * 6 + 3 });
  probes.obstacles = obst; probes.quai.copy(yard.pos);
  probes.update(fl3, (p) => pixAt(camera.position.distanceTo(p)), !isLocal, time, camera, el.clientWidth, el.clientHeight);
  // Phénomènes du ciel (comète, éruption, lueurs).
  {
    const sunDir = sunPos.clone().sub(camera.position).normalize();
    const loc = isLocal;
    sky3d.update(dt, { camera, local: loc, loin: camera.position.length() > 1500, sunDir, sunCenter: sunPos, sunR: R_S, sommet: loc ? null : soleil.sommet(vB),
      collector: loc ? home.group.position.clone() : (sky3d.ev && sky3d.ev.kind === 'flare' ? sunPos.clone().addScaledVector(camera.position.clone().normalize(), R_S * 1.6) : home.group.position.clone()),
      W: el.clientWidth, H: el.clientHeight, time });
  }
  let fl = sky3d.flare;
  // Éruption de la phase II (celle que captent les panneaux) : elle se voit sur la couronne, à un endroit qui change à chaque fois.
  const gf = extra.sphere && extra.sphere.flare;
  if (gf && !(fl.k > 0)) fl = { p: gf, a: ((extra.sphere.flareN * 2.39996) % TAU), k: Math.min(1, gf * 12, (1 - gf) * 6) };
  const flareOn = fl.k > 0 && !isLocal;
  if (fl.k > 0) pulse = Math.max(pulse, 0.18 * fl.k * Math.sin(Math.PI * Math.min(1, fl.p * 1.6)));
  const pres3d = !isLocal;
  soleil.update(dt, time, { cam: camera, H: el.clientHeight, pres: presSoleil, detail: pres3d, cat: o.catalyseur > 0 ? 0.1 + 0.9 * cat : 0,
    dim: 1 - 0.55 * cov, dimSurface: 1 - 0.6 * cov, flash: pulse * 0.6, jeu: flareOn ? { p: fl.p, a: fl.a, k: fl.k } : null });
  // Les tempêtes éclairent : la lumière monte et chauffe un peu.
  sunLight.intensity *= 1 + 0.12 * Math.min(1.5, soleil.eclat);
  sunLight.color.setRGB(1, 0.905 - 0.1 * Math.min(1, soleil.eclat), 0.807 - 0.2 * Math.min(1, soleil.eclat));
  // De très loin, l'étoile n'a plus que quelques pixels : son éclat garde une taille lisible, comme une étoile proche.
  const pxS = pixAt(camera.position.length()), petite = 1 - THREE.MathUtils.smoothstep(R_S / pxS, 3, 12);
  sunGlow.scale.setScalar(Math.max(R_S * (6 + presSoleil), pxS * 52 * petite));
  sunGlow.material.opacity *= THREE.MathUtils.lerp(1, THREE.MathUtils.lerp(0.10 * (1 + 0.8 * soleil.eclat), 0.9, petite), presSoleil);
  sun.visible = sunGlow.visible = true;
  if (isLocal) yard.pivot.visible = false;
  // Le trou de ver : seulement sur sa vue ou sur la carte.
  // Il se dessine par-dessus le reste : on le cache quand un astre (ou la sphère) passe devant.
  if (worm.on) {
    vA.copy(GATE_POS).sub(camera.position); const lg = vA.length(); vA.divideScalar(lg);
    const cache = (p, r) => { const t = vB.copy(p).sub(camera.position).dot(vA); return t > 0 && t < lg && vB.addScaledVector(vA, -t).length() < r; };
    gate.group.visible = !isLocal && !corps.some((c) => cache(c.p, c.p === ORIGIN ? R_S : c.r)) && !(dyson.coverage > 0.1 && cache(ORIGIN, dyson.R * grand));
  }
  home.group.visible = true;

  // Repères et étiquettes : deux noms ne se recouvrent jamais (le Soleil et Berceau passent d'abord).
  const poses = [];
  const nommer = (l, p, a, dy = -10, dx = 14) => {
    tmp.copy(p).project(camera); let v = a > 0.05 && tmp.z < 1;
    const x = ((tmp.x + 1) / 2) * el.clientWidth + dx, y = ((1 - tmp.y) / 2) * el.clientHeight + dy;
    if (v && poses.some((q) => Math.abs(q[0] - x) < 105 && Math.abs(q[1] - y) < 28)) v = false;
    if (v) { poses.push([x, y]); l.style.transform = `translate(${x}px, ${y}px)`; }
    l.style.opacity = v ? a : 0;
  };
  nommer(sunMk.label, ORIGIN, viewBlend * petite, -10, 8 + ((dyson.mesh.visible ? 2.5 : 1.2) * R_S) / pxS); nommer(home.label, home.group.position, viewBlend);
  nommer(gateMarker.label, GATE_POS, worm.on && view !== 'porte' ? viewBlend : 0);
  const W = el.clientWidth, H = el.clientHeight;
  for (const b of Object.values(bodies)) {
    // Moins d'un demi-pixel : inutile de dessiner l'astre (son repère suffit). Un astre déjà gros à l'écran n'a pas besoin de repère.
    const pxB = b.def.r / pixAt(camera.position.distanceTo(b.group.position)), rep = 1 - THREE.MathUtils.smoothstep(pxB, 8, 20);
    b.tilt.visible = pxB > 0.4; if (b.air) b.air.visible = pxB > 1.5;
    const colon = (extra.colonies || []).includes(b.def.id);
    b.marker.material.color.set((b.def.home ? 'planet' : b.def.id) === sel ? '#ffffff' : b.def.home || colon ? '#8fd8e8' : '#8d889c'); // l'astre choisi : repère blanc
    b.label.classList.toggle('col', colon);
    b.marker.material.opacity = 0.85 * viewBlend * rep;
    if (b !== home) nommer(b.label, b.group.position, viewBlend);
  }
  sunMk.marker.material.opacity = 0;
  {
    const k = yard.lv > 0 && !isLocal && view !== 'chantier' ? (carte(view) ? 1 : viewBlend) : 0;
    yardMk.marker.material.opacity = 0.85 * k; yardMk.marker.material.color.set(sel === 'chantier' ? '#ffffff' : '#8d889c'); nommer(yardMk.label, yard.pos, k, 6); // sous le repère
  }
  moon.group.getWorldPosition(tmp).project(camera);
  const mshow = localBlend > 0.05 && tmp.z < 1 && ancre !== 'moon';
  moon.label.style.opacity = mshow ? localBlend : 0;
  if (mshow) moon.label.style.transform = `translate(${((tmp.x + 1) / 2) * W + 14}px, ${((1 - tmp.y) / 2) * H - 10}px)`;

  // Lentille : centre et rayon de la gorge à l'écran.
  const L = gate.lens();
  tmp.copy(L.pos).project(camera);
  const lu = lensPass.uniforms;
  const dist = camera.position.distanceTo(L.pos);
  lu.uC.value.set((tmp.x + 1) / 2, (tmp.y + 1) / 2);
  lu.uRs.value = L.R / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / 2;
  lu.uK.value = tmp.z < 1 && L.R > 0 ? L.k : 0;
  lu.uAsp.value = camera.aspect;
  const ech = 1 / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / 2;
  lu.uW.value = L.onde * ech; lu.uWa.value = tmp.z < 1 ? L.ampl * Math.min(1, 60 / dist) : 0; lu.uSo.value = L.sombre * THREE.MathUtils.smoothstep(400 - dist, 0, 250);
  // Implosion : éblouissement, halo renforcé, secousse.
  const eclair = gate.screenFlash * THREE.MathUtils.smoothstep(4000 - dist, 0, 3000); // très loin, on ne voit qu'un point s'allumer
  flashEl.style.opacity = eclair.toFixed(3);
  bloomPass.strength = 0.55 - 0.13 * presSoleil + 1.3 * eclair;
  // Rayons de lumière autour de l'étoile, découpés par la sphère et les machines.
  {
    const ru = raysPass.uniforms; tmp.set(0, 0, 0).project(camera); const ds = camera.position.length();
    ru.uC.value.set((tmp.x + 1) / 2, (tmp.y + 1) / 2); ru.uAsp.value = camera.aspect; ru.uRd.value = Math.tan(Math.asin(Math.min(0.99, R_S / ds))) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / 2;
    ru.uK.value = pres3d && tmp.z < 1 ? 0.12 * loinPl * (1 - petite) * Math.min(1, 0.4 / ru.uRd.value) ** 1.6 * (1 - 0.35 * cov) * (1 + 0.8 * soleil.eclat) : 0; raysPass.enabled = ru.uK.value > 0;
  }
  const presG = THREE.MathUtils.smoothstep(400 - dist, 0, 250), sh = gate.shake * 0.35 * presG;
  const shakeV = new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  camera.position.add(shakeV);
  overlayCam.copy(camera); overlayCam.layers.set(2);
  // Galaxie (phase IV) : seule visible dans sa vue ; tout le reste disparaît.
  const atGal = view === 'galaxie' || !!(trans && trans.from === 'galaxie'); // un vrai booléen : three dessine tout objet dont visible n'est pas exactement false
  galaxy.update(dt, time, atGal, camera.position.distanceTo(GAL_POS));
  if (atGal) {
    sky.visible = false; sun.visible = sunGlow.visible = false; dyson.mesh.visible = false; yard.pivot.visible = false;
    gate.group.visible = false; megas.group.visible = false; home.group.visible = false; moon.group.visible = false;
    camera.far = 200000; camera.updateProjectionMatrix();
  } else { sky.visible = true; camera.far = 40 * AU; }
  if (!paused) composer.render(dt); // arbre de recherche ouvert : on ne dessine plus la scène
  camera.position.sub(shakeV);
}

// Phénomènes du ciel : départ, fin, position à l'écran.
export function skyStart(kind, opts) { sky3d.start(kind, opts); }
export function skyFinish(mode) { sky3d.finish(mode); }
export const skyInfo = () => sky3d.screen;
export const skyActive = () => sky3d.active;

// Sons du Soleil : proximité (vue Soleil seulement) et éjections (mêmes instants que dans le shader de la couronne).
export function sunAudio() {
  const d = camera.position.length();
  const weld = probes ? probes.weldLevel(camera) : 0;
  const near = view === 'sun' ? Math.max(0, Math.min(1, (SUN_R * 10 - d) / (SUN_R * 8))) : 0;
  const ev = soleil ? soleil.sons().filter(() => near > 0) : [];
  return { near, events: ev, weld };
}

// Sons du trou de ver : événements récents, proximité de la caméra (0 à 1), tension.
export function wormAudio() {
  const on = gate.group.visible;
  const d = camera.position.distanceTo(GATE_POS);
  const near = on ? Math.max(0, Math.min(1, (130 - d) / 100)) : 0;
  return { events: gate.drain(), near, level: on ? gate.niveau : 0 };
}
// Où est la planète (ou la Lune) à l'écran : centre et rayon apparent, pour le guide.
export function bodyOnScreen(which = 'planet') {
  if (!camera || !home) return null;
  const b = which === 'moon' ? moon : home, p = b.group.getWorldPosition(new THREE.Vector3());
  const r0 = which === 'moon' ? 0.27 : 1, cv = renderer.domElement.getBoundingClientRect();
  const d = p.distanceTo(camera.position), q = p.clone().project(camera);
  if (q.z > 1) return null;
  const rad = (r0 / (d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) * (cv.height / 2);
  return { x: cv.left + ((q.x + 1) / 2) * cv.width, y: cv.top + ((1 - q.y) / 2) * cv.height, r: Math.max(18, rad) };
}
