// Rendu 3D : la planète d'origine, son système, le ciel et les installations visibles.
import * as THREE from 'three';
import { BELT, BELT_N } from './space.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  BODY_VS, HOME_FS, CLOUDS_FS, ATMO_FS, AURORA_FS, PLANET_VS, PLANET_FS, RIM_FS, SUN_FS, CORONA_FS, RING_VS, RING_FS, SKY_VS, SKY_FS,
} from './shaders.js';
import { bakePlanet, bakeSky } from './bake.js';
import { Installations } from './stations.js';
import { Aurora } from './aurora.js';
import { LunarWorks } from './lune.js';
import { Galaxy, GAL_POS, GAL_R } from './galaxy.js';
import { Asteroids } from './asteroid.js';
import { SkyEvents } from './events3d.js';
import { GasHarvest, Wormhole } from './megastructures.js';
import { DysonSphere, Shipyard } from './sphere3d.js';
import { ProbeFlights } from './probes3d.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
// Échelle : rayon de Berceau = 1. Pas réaliste (1 UA vaudrait 23 000), mais les corps restent
// petits et loin les uns des autres ; les repères de carte les rendent lisibles de loin.
const SUN_R = 18;
const AU = 420; // rayon de l'orbite de Berceau = 1 UA
const BODY_SCALE = 0.3; // réduction des autres planètes

// Corps du système. Distances et tailles compressées pour que tout reste lisible.
const DEFS = [
  { id: 'hephaistos', name: 'Héphaïstos', type: 1, hot: 1, r: 0.4, orbit: 0.39 * AU, period: 260, a0: 1.2, seed: 3.1,
    c: ['#3d3631', '#8a7a6c', '#000000', '#000000'] },
  // Cendre : enveloppée de nuages épais, jaunâtres, en chevrons.
  { id: 'cendre', name: 'Cendre', type: 4, r: 0.95, orbit: 0.72 * AU, period: 480, a0: 4.0, seed: 7.7,
    c: ['#c9a86a', '#ecdcb4', '#a88a58', '#f2e8cc'], rim: '#ffe2b0' },
  { id: 'berceau', name: 'Berceau', home: true, r: 1, orbit: AU, period: 1500, a0: 0.6, seed: 12.3, tilt: 0.38 },
  { id: 'ferrum', name: 'Ferrum', type: 1, r: 0.53, orbit: 1.52 * AU, period: 2000, a0: 2.6, seed: 21.9,
    c: ['#5a2b1f', '#b0704e', '#000000', '#000000'], rim: '#e0a080', relief: 1.4,
    moons: [{ type: 1, r: 0.09, d: 2.2, p: 40, seed: 41.2, c: ['#4a4038', '#8a7d6e'] }, { type: 1, r: 0.06, d: 3.4, p: 70, seed: 17.9, c: ['#3a3633', '#77716a'] }] },
  { id: 'colosse', name: 'Colosse', type: 2, r: 7, orbit: 2.9 * AU, period: 4200, a0: 5.3, seed: 5.2, ring: true,
    c: ['#9c7a58', '#dccbb0', '#7a5a40', '#b06048'], tilt: 0.25,
    moons: [
      { type: 3, r: 0.42, d: 3.0, p: 60, seed: 3.3, c: ['#f2f4f7', '#d8e2ec', '#9a6a4c', '#c9b8a8'] },   // glacée, fissurée de brun
      { type: 1, r: 0.5, d: 3.9, p: 95, seed: 8.8, c: ['#8c7a3a', '#d8c060', '#000000', '#000000'], hot: 0.7 }, // soufrée, volcanique
      { type: 1, r: 0.36, d: 5.2, p: 150, seed: 27.5, c: ['#3c3a3a', '#8e8a86'] },
    ] },
  // Glacis : un monde entièrement pris dans la glace, blanc, parcouru de fissures.
  { id: 'glacis', name: 'Glacis', type: 3, r: 3.8, orbit: 4.3 * AU, period: 7000, a0: 3.3, seed: 9.4,
    c: ['#f4f7fb', '#dfe7ef', '#8a6a58', '#b8c8d8'], rim: '#4a5a70',
    moons: [{ type: 1, r: 0.3, d: 1.9, p: 50, seed: 61.1, c: ['#2e2c2c', '#6e6a66'] }] },
];

const VIEWS = {
  // Vues locales : le recul est limité, pour ne jamais voir le système entier depuis un astre (l'échelle casserait).
  planet: { dist: 12, min: 1.12, max: 120 }, // assez de recul pour voir d'en haut toute l'orbite de la Lune (rayon 30)
  moon: { dist: 3.6, min: 0.31, max: 60 },
  system: { dist: 2600, min: 120, max: 5200 },
  porte: { dist: 52, min: 5, max: 120 },
  sun: { dist: SUN_R * 4.2, min: SUN_R * 1.15, max: SUN_R * 18 }, // assez de recul pour voir le chantier spatial et le trafic des sondes
  chantier: { dist: 16, min: 7, max: 90 }, // le chantier spatial, de près
  galaxie: { dist: GAL_R * 3.3, min: GAL_R * 0.3, max: GAL_R * 4.5 },
};
// Vue rapprochée de chaque autre planète (phase II) : distances proportionnelles à sa taille à l'écran.
for (const d of DEFS) {
  if (d.home) continue;
  const rw = d.r * BODY_SCALE * (d.ring ? 1.6 : 1);
  VIEWS[d.id] = { dist: rw * 5.2, min: rw * 1.6, max: Math.max(rw * 18, 4) };
}
const isBody = (v) => !!(bodies[v] && !bodies[v].def.home);

let renderer, scene, camera, controls, composer, el, labelLayer, lensPass, overlayCam, bloomPass, flashEl;
const sunPos = new THREE.Vector3();
let bodies = {}, home, moon, sun, sunHit, sunGlow, sky, sunLight, inst, aurora, farSun, farGlow, corona;
const FAR_SUN = 12000;
let probes, dyson, grid, geo, curtains, gasHarvest, gate, gateMarker, gateBeacon, galaxy;
const GATE_POS = new THREE.Vector3(-560, 60, -760);
const orbitLines = [];
let beltPts = null;
let orbitTime = 0;
let view = 'planet', trans = null, pulse = 0, time = 0, viewBlend = 0, moonOrbit;
let onClickCb = () => {}, onPageCb = () => {};
const obst = [], ORIGIN = new THREE.Vector3();
const beltLocal = (i, out) => out.set(Math.cos(BELT.a[i]) * BELT.r[i] * AU, BELT.y[i] * 18, Math.sin(BELT.a[i]) * BELT.r[i] * AU);
let beltT = 0;
let yard, yardMk; // chantier spatial : station en orbite inclinée, repère et étiquette
let lunar, asteroids, astroCb = null, onViewCb = () => {};
let sky3d, farR = 1;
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
  const RA = 1.022;
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RA, 128, 96), shaderMat(ATMO_FS, {
    uCenter: { value: group.position }, uSun: { value: sunPos }, uRp: { value: 1 }, uRa: { value: RA },
    uKR: { value: new THREE.Vector3(5.5e-6, 13.0e-6, 22.4e-6).multiplyScalar(6.371e6) }, uKM: { value: 21e-6 * 6.371e6 },
    uShR: { value: 0.0016 }, uShM: { value: 0.0003 }, uISun: { value: 11 },
  }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(atmo);
  scene.add(group);
  const b = { def, group, tilt, mesh, mat, clouds, atmo };
  makeMarker(b, true);
  return b;
}

function planetMat(def) {
  return new THREE.ShaderMaterial({ vertexShader: PLANET_VS, fragmentShader: PLANET_FS, uniforms: {
    uSun: { value: sunPos }, uSeed: { value: def.seed }, uType: { value: def.type },
    uC1: { value: color(def.c[0]) }, uC2: { value: color(def.c[1]) }, uC3: { value: color(def.c[2] || '#000000') }, uC4: { value: color(def.c[3] || '#000000') },
    uDev: { value: 0 }, uLight: { value: LIGHT }, uHot: { value: def.hot || 0 }, uRelief: { value: def.relief || 1 },
  } });
}

function makeBody(def) {
  const group = new THREE.Group(), tilt = new THREE.Group();
  tilt.rotation.z = def.tilt || 0;
  group.add(tilt);
  const mat = planetMat(def);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.r, 256, 192), mat);
  tilt.add(mesh);
  // Lunes de la planète : vues seulement depuis la planète (elles suivent son groupe).
  const moons = [];
  for (const m of def.moons || []) {
    const piv = new THREE.Group(); piv.rotation.z = (m.seed % 1) * 0.3 - 0.15; tilt.add(piv);
    const mm = new THREE.Mesh(new THREE.SphereGeometry(def.r * m.r, 128, 96), planetMat({ ...m, c: [...m.c, '#000000', '#000000'].slice(0, 4) }));
    mm.position.set(def.r * m.d, 0, 0);
    const arm = new THREE.Group(); arm.rotation.y = m.seed; arm.add(mm); piv.add(arm);
    moons.push({ arm, p: m.p });
  }
  if (def.rim) {
    tilt.add(new THREE.Mesh(new THREE.SphereGeometry(def.r * 1.02, 64, 48), shaderMat(RIM_FS, {
      uSun: { value: sunPos }, uColor: { value: color(def.rim) }, uStr: { value: 0.6 },
    }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  }
  if (def.ring) {
    const rin = def.r * 1.35, rout = def.r * 2.3;
    const ring = new THREE.Mesh(new THREE.RingGeometry(rin, rout, 192, 1), new THREE.ShaderMaterial({
      vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uIn: { value: rin }, uOut: { value: rout }, uC: { value: color('#c9b493') }, uSeed: { value: def.seed }, uLight: { value: LIGHT } },
    }));
    ring.rotation.x = -Math.PI / 2;
    tilt.add(ring);
  }
  // Autres planètes : tailles réduites, pour qu'elles restent des points vues de loin.
  if (def.id !== 'lune') tilt.scale.setScalar(BODY_SCALE);
  const b = { def, group, tilt, mesh, mat, moons };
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
  sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 192, 128), shaderMat(SUN_FS, {
    uTime: { value: 0 }, uCat: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 1 }, uNear: { value: 0 },
    uC1: { value: new THREE.Color(1.0, 0.62, 0.32) }, uC2: { value: new THREE.Color(1.0, 0.93, 0.82) }, uC3: { value: new THREE.Color(0.82, 0.78, 1.0) },
  }));
  scene.add(sun);
  sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: new THREE.Color(1.0, 0.85, 0.65), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55,
  }));
  sunGlow.scale.setScalar(SUN_R * 6);
  scene.add(sunGlow);
  sunHit = new THREE.Mesh(new THREE.SphereGeometry(SUN_R * 3, 16, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  scene.add(sunHit);
  // Le Soleil « à l'infini » des vues locales : même matière, rayon apparent ≈ 0,45°.
  farSun = new THREE.Group();
  const fr = FAR_SUN * Math.tan(THREE.MathUtils.degToRad(0.27)); // vrai rayon apparent du Soleil vu de la Terre
  farR = fr;
  farSun.add(new THREE.Mesh(new THREE.SphereGeometry(fr, 48, 32), sun.material));
  farGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: new THREE.Color(1.0, 0.85, 0.65), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  farGlow.scale.setScalar(fr * 6); farSun.add(farGlow);
  farSun.visible = false; scene.add(farSun);
  // Couronne et protubérances, visibles quand on est près de l'étoile.
  corona = new THREE.Mesh(new THREE.PlaneGeometry(SUN_R * 6, SUN_R * 6), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: CORONA_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uR: { value: 1 / 3 }, uOn: { value: 1 }, uDim: { value: 1 }, uFP: { value: 0 }, uFA: { value: 0 }, uFK: { value: 0 } } }));
  corona.visible = false; scene.add(corona);
  sunLight = new THREE.DirectionalLight(0xfff4e8, 3.2);
  sunLight.layers.enable(2);
  scene.add(sunLight, sunLight.target);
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
  beltPts = new THREE.Points(bg, new THREE.PointsMaterial({ color: '#b8a888', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
  beltPts.frustumCulled = false;
  scene.add(beltPts);
  grid = new THREE.PolarGridHelper(1900, 16, 9, 128, 0x24232c, 0x1a1920);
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
  yardMk.label.innerHTML = 'Chantier spatial<span>orbite solaire · cliquer pour ouvrir</span>';
  yardMk.label.classList.add('yard');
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
    const orb = pointsCloud(400, r0 * 0.022 * BODY_SCALE, col.clone().multiplyScalar(1.6));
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

export function init(container, { onClick, asteroid, onView, onPage }) {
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
  camera = new THREE.PerspectiveCamera(40, 1, 0.01, 20000);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.5;
  controls.zoomSpeed = 1.6;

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
    uniforms: { tDiffuse: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uRs: { value: 0 }, uK: { value: 0 }, uAsp: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uC; uniform float uRs, uK, uAsp; varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        vec2 d = vUv - uC; d.x *= uAsp; float r = length(d);
        float ring = 0.;
        if (uK > 0. && uRs > 0. && r > uRs * .98) {
          // Lentille ponctuelle : un point vu à l'angle r vient de la direction b = r - θE²/r.
          // b < 0 : la source est de l'autre côté (image secondaire, retournée, près du bord).
          float tE = uRs * 1.75;
          float fall = 1. - smoothstep(uRs * 9., uRs * 20., r);
          float b = r - tE * tE / r;
          b = mix(r, b, uK * fall);
          float sw = uK * .25 * pow(uRs / r, 2.);     // un peu d'entraînement : l'espace tourne avec la gorge
          vec2 n = d / r; n = vec2(n.x * cos(sw) - n.y * sin(sw), n.x * sin(sw) + n.y * cos(sw));
          vec2 nd = n * b; nd.x /= uAsp;
          uv = uC + nd;
          // l'anneau d'Einstein : la lumière concentrée juste autour du rayon critique
          ring = 0.;
        }
        vec4 c = texture2D(tDiffuse, uv);
        c.rgb += vec3(.55, .65, .9) * ring * .6;
        gl_FragColor = c;
      }`,
  });
  composer.addPass(lensPass);
  // Par-dessus la lentille : ce qui est au niveau du trou (couche 2), net.
  overlayCam = camera.clone();
  const over = new RenderPass(scene, overlayCam); over.clear = false; over.clearDepth = true;
  composer.addPass(over);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.4, 0.95);
  composer.addPass(bloomPass);
  // Éclair de l'implosion : un voile blanc par-dessus tout.
  flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:absolute;inset:0;background:#f4f8ff;opacity:0;pointer-events:none;z-index:4';
  el.appendChild(flashEl);
  composer.addPass(new OutputPass());

  buildSky();
  buildSun();
  for (const def of DEFS) bodies[def.id] = def.home ? makeHome(def) : makeBody(def);
  home = bodies.berceau;
  const pivot = new THREE.Group();
  home.group.add(pivot);
  moon = makeBody({ id: 'lune', type: 1, r: 0.27, orbit: 0, seed: 31.7, c: ['#3e3d40', '#9a978f', '#000000', '#000000'] });
  scene.remove(moon.group);
  moon.group.position.set(30, 0, 0);
  pivot.add(moon.group);
  moon.pivot = pivot;
  // Orbite de la Lune et son étiquette, visibles quand on recule depuis la planète.
  const mpts = [];
  for (let i = 0; i < 360; i++) { const a = (i / 360) * TAU; mpts.push(new THREE.Vector3(Math.cos(a) * 30, 0, Math.sin(a) * 30)); }
  moonOrbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(mpts), new THREE.LineBasicMaterial({
    color: '#4f8c99', transparent: true, opacity: 0, depthWrite: false }));
  home.group.add(moonOrbit);
  lunar = new LunarWorks(moon.group, 0.27, home.group, GLOW);
  moon.label = document.createElement('div');
  moon.label.className = 'label';
  moon.label.innerHTML = 'Lune<span>191 000 km</span>';
  labelLayer.appendChild(moon.label);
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

// ---------- Navigation libre ----------
// Molette vers l'arrière au bout du zoom : on monte d'un niveau (Lune → planète → système → galaxie).
// Molette vers l'avant au plus près, dans le système : on plonge vers l'astre au centre de l'écran.
// (Dans le système, un clic sur une planète ou le trou de ver y emmène aussi.)
let nav = { sys: false, gal: false }, navPush = 0, navDir = 0, navAt = 0, navHint = null;
export function setNav(n) { nav = n; }
function parentOf(v) {
  if (v === 'moon') return 'planet';
  if (v === 'galaxie') return null;
  if (v === 'system') return nav.gal ? 'galaxie' : null;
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
function showNavHint(text) {
  if (!navHint) { navHint = document.createElement('div'); navHint.className = 'navhint'; el.appendChild(navHint); }
  navHint.textContent = text; navHint.classList.add('on');
  clearTimeout(navHint._t); navHint._t = setTimeout(() => navHint.classList.remove('on'), 1400);
}
const LABEL = { planet: 'Berceau', moon: 'la Lune', system: 'le système', galaxie: 'la galaxie', sun: 'le Soleil', porte: 'le trou de ver' };
function bindWheelNav(cv) {
  cv.addEventListener('wheel', (e) => {
    if (trans || paused) return;
    const now = performance.now();
    const dir = Math.sign(e.deltaY);
    if (dir !== navDir || now - navAt > 700) navPush = 0;
    navDir = dir; navAt = now;
    const d = camera.position.distanceTo(controls.target);
    let to = null;
    if (dir > 0 && d >= controls.maxDistance * 0.97) to = parentOf(view);
    else if (dir < 0 && d <= controls.minDistance * 1.05) to = view === 'galaxie' ? 'system' : view === 'system' ? centerTarget() : null;
    if (!to) { navPush = 0; return; }
    navPush++;
    // Trois crans au bout du zoom : on change de niveau (pas d'erreur sur un geste un peu long).
    if (navPush < 3) { showNavHint(`${dir > 0 ? '▲' : '▼'} Continuez vers ${LABEL[to] || PLANET_NAME(to)}`); return; }
    navPush = 0;
    onViewCb(to);
  }, { passive: true });
}
const PLANET_NAME = (id) => (bodies[id] ? bodies[id].def.name : id);
// Navigation tactile : un niveau vers le haut (dir > 0) ou vers l'astre au centre (dir < 0), sans passer par la molette.
const downOf = () => (view === 'galaxie' ? 'system' : view === 'system' ? centerTarget() : null);
export function navStep(dir) { if (trans || paused) return false; const to = dir > 0 ? parentOf(view) : downOf(); if (!to) return false; onViewCb(to); return true; }
export function navTargets() { const up = parentOf(view), dn = downOf(); return { up, down: dn, upName: up && (LABEL[up] || PLANET_NAME(up)), downName: dn && (LABEL[dn] || PLANET_NAME(dn)) }; }

let selectCb = null, lastSel = { id: null, t: 0 };
export function setSelect(cb) { selectCb = cb; }
function bindPointer() {
  const cv = renderer.domElement;
  bindWheelNav(cv);
  let down = null;
  // Pincer au bout du zoom (deux doigts) : on change de niveau, comme la molette.
  const touches = new Map(); let pinch0 = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { pinch0 = spread(); down = null; } });
  cv.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size !== 2 || !pinch0) return;
    const r = spread() / pinch0, d = camera.position.distanceTo(controls.target);
    if (r < 0.62 && d >= controls.maxDistance * 0.97 && navStep(1)) pinch0 = 0;
    else if (r > 1.6 && d <= controls.minDistance * 1.05 && navStep(-1)) pinch0 = 0;
  });
  const lift = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch0 = 0; };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('pointerdown', (e) => { down = touches.size > 1 ? null : { x: e.clientX, y: e.clientY }; });
  // Un clic sur l'astre suivi produit de l'antimatière ; un clic sur un autre astre y emmène la caméra.
  cv.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved >= 6 || trans) return;
    const t = target(e.clientX, e.clientY);
    if (!t) return;
    if (t.page) { onPageCb(t.page); return; } // repère du chantier spatial : sa page
    // Vue du système stellaire : un clic choisit le système dans la fenêtre Production, un double-clic y emmène.
    if (t.go && view === 'system' && selectCb) {
      const now = performance.now();
      if (lastSel.id === t.go && now - lastSel.t < 450) { lastSel = { id: null, t: 0 }; onViewCb(t.go); return; }
      lastSel = { id: t.go, t: now };
      selectCb(t.go);
      showNavHint(`${LABEL[t.go] || PLANET_NAME(t.go)} · double-clic pour y aller`);
      return;
    }
    if (t.go) { onViewCb(t.go); return; }
    if (view === 'system' && selectCb && t.hit.object === sun) selectCb('sun');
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
    cv.style.cursor = !t ? 'grab' : t.go || t.page ? 'pointer' : 'crosshair';
  });
}

// Que vise le pointeur ? { hit } : l'astre suivi (production) ; { go } : un autre astre (déplacement).
function target(x, y) {
  if ((view === 'system' || view === 'sun' || view === 'chantier') && yard && yard.lv > 0) {
    const r = renderer.domElement.getBoundingClientRect(), p = yard.pos.clone().project(camera);
    const sx = r.left + ((p.x + 1) / 2) * r.width, sy = r.top + ((1 - p.y) / 2) * r.height;
    if (p.z < 1 && Math.hypot(x - sx, y - sy) < 26) return { page: 'yard' };
  }
  if (view === 'system') {
    // Le repère d'une planète y emmène (Berceau : la planète d'origine).
    const r = renderer.domElement.getBoundingClientRect();
    for (const b of Object.values(bodies)) {
      const p = b.group.position.clone().project(camera);
      const sx = r.left + ((p.x + 1) / 2) * r.width, sy = r.top + ((1 - p.y) / 2) * r.height;
      if (p.z < 1 && Math.hypot(x - sx, y - sy) < 24) return { go: b.def.home ? 'planet' : b.def.id };
    }
    if (gate.group.visible) {
      const p = GATE_POS.clone().project(camera);
      const sx = r.left + ((p.x + 1) / 2) * r.width, sy = r.top + ((1 - p.y) / 2) * r.height;
      if (p.z < 1 && Math.hypot(x - sx, y - sy) < 30) return { go: 'porte' };
    }
    const hit = pick(x, y);
    return hit ? { hit } : null;
  }
  const hit = pick(x, y);
  if (!hit) return null;
  if (isBody(view)) return hit.object === bodies[view].mesh ? { hit } : null;
  if (view === 'porte') return null;
  if (view === 'sun') return { hit };
  if (view === 'chantier') return null;
  if (view === 'galaxie') return null;
  const mine = view === 'moon' ? moon.mesh : home.mesh;
  if (hit.object !== mine) return { go: hit.object === moon.mesh ? 'moon' : 'planet' };
  return { hit };
}

function pick(x, y) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = view === 'sun' ? [sun] : view === 'system' || view === 'porte' ? [sun, sunHit] : isBody(view) ? [bodies[view].mesh] : [home.mesh, moon.mesh];
  return raycaster.intersectObjects(targets, false)[0] || null;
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

function applyLimits() {
  if (follow) return;
  controls.minDistance = VIEWS[view].min;
  controls.maxDistance = VIEWS[view].max;
}

export function setView(v, instant = false) {
  const toDir = dirFor(v);
  const toDist = VIEWS[v].dist;
  if (instant) {
    view = v;
    const P = focusPos(v);
    controls.target.copy(P);
    camera.position.copy(P).addScaledVector(toDir, toDist);
    applyLimits();
    controls.update();
    return;
  }
  const off = camera.position.clone().sub(controls.target);
  trans = { from: view, t: 0, dur: v === 'system' || view === 'system' ? 3.0 : 3.4, fromDist: off.length(), toDist, fromDir: off.normalize(), toDir };
  view = v;
  controls.enabled = false;
  controls.minDistance = 0;
  controls.maxDistance = Infinity;
}

export const currentView = () => view;
export const _debug = () => ({ camera, controls, inst, home, moon, asteroids, lunar, THREE, yard });
export function _follow(obj, dist = 0.05) {
  follow = obj;
  controls.minDistance = 0.005;
  controls.target.copy(focusPos(view));
  camera.position.copy(controls.target).add(new THREE.Vector3(dist, dist * 0.5, dist));
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const vA = new THREE.Vector3(), vB = new THREE.Vector3();
const m4 = new THREE.Matrix4();

// vis : nombres de bâtiments possédés, pour faire évoluer la scène.
let paused = false;
export function setPaused(p) { paused = p; if (renderer) renderer.domElement.style.visibility = p ? 'hidden' : ''; if (labelLayer) labelLayer.style.visibility = p ? 'hidden' : ''; }
export function update(dt, vis, extra = {}) {
  time += dt;
  // Les planètes ne parcourent leur orbite que sur la carte du système : vu depuis un astre,
  // le Soleil reste fixe dans le ciel (pas d'effet de tourner autour de lui).
  if (view === 'system' && !trans) orbitTime += dt;
  placeBodies();
  for (const b of Object.values(bodies)) {
    b.mesh.rotation.y += dt * (b.def.home ? 0.012 : 0.03);
    for (const m of b.moons || []) m.arm.rotation.y += (dt * TAU) / m.p;
  }
  home.clouds.rotation.y += dt * 0.0135;
  geo.rotation.y = home.mesh.rotation.y;
  moon.pivot.rotation.y = (time * TAU) / 320;

  // Caméra : transition animée, ou suivi du corps visé.
  if (trans) {
    trans.t = Math.min(1, trans.t + dt / trans.dur);
    const out = trans.toDist > trans.fromDist;
    const eD = ease(THREE.MathUtils.clamp(out ? trans.t / 0.75 : (trans.t - 0.25) / 0.75, 0, 1));
    const eF = ease(THREE.MathUtils.clamp(out ? (trans.t - 0.2) / 0.8 : trans.t / 0.8, 0, 1));
    focusPos(trans.from, vA).lerp(focusPos(view, vB), eF);
    const dist = Math.exp(THREE.MathUtils.lerp(Math.log(trans.fromDist), Math.log(trans.toDist), eD));
    const dir = trans.fromDir.clone().lerp(trans.toDir, ease(trans.t)).normalize();
    controls.target.copy(vA);
    camera.position.copy(vA).addScaledVector(dir, dist);
    camera.lookAt(vA);
    if (trans.t >= 1) { trans = null; controls.enabled = true; applyLimits(); controls.update(); }
  } else {
    focusPos(view, vA);
    camera.position.add(vB.copy(vA).sub(controls.target));
    controls.target.copy(vA);
    controls.update();
  }
  const d = camera.position.distanceTo(controls.target);
  camera.near = THREE.MathUtils.clamp(d * 0.004, 0.0008, 1);
  camera.updateProjectionMatrix();
  sky.position.copy(camera.position);

  // Fondu des éléments de carte selon la distance.
  viewBlend = THREE.MathUtils.clamp((Math.log(d) - Math.log(110)) / (Math.log(700) - Math.log(110)), 0, 1);
  // Deux cartes en une : sur un astre, on reste à l'échelle locale quel que soit le recul ;
  // la carte du système n'existe que dans la vue Système (et pendant le trajet qui y mène ou en part).
  if (view !== 'system' && !(trans && trans.from === 'system')) viewBlend = 0;
  // Échelle locale (planète + Lune) : apparaît en reculant, s'efface vers la carte du système.
  const localBlend = THREE.MathUtils.clamp((Math.log(d) - Math.log(9)) / (Math.log(30) - Math.log(9)), 0, 1) * (1 - viewBlend);
  // Orbite de la Lune : dessinée dès qu'on recule depuis Berceau ou la Lune.
  moonOrbit.material.opacity = (view === 'planet' || view === 'moon' || (trans && (trans.from === 'planet' || trans.from === 'moon'))) ? 0.6 * THREE.MathUtils.clamp((Math.log(d) - Math.log(2)) / (Math.log(8) - Math.log(2)), 0, 1) * (1 - viewBlend) : 0;
  for (const l of orbitLines) l.material.opacity = l.userData.base * viewBlend;
  if (beltPts) { beltPts.material.opacity = 0.55 * viewBlend; beltPts.visible = viewBlend > 0.01; beltPts.rotation.y = -orbitTime * 0.0012; }
  grid.material.opacity = 0.3 * viewBlend;

  // Planète d'origine : rotation des textures, nuages.
  home.mesh.updateMatrixWorld();
  home.mat.uniforms.uRot.value.setFromMatrix4(m4.extractRotation(home.mesh.matrixWorld));
  home.mat.uniforms.uCloudRot.value = home.mesh.rotation.y - home.clouds.rotation.y;

  // Lumière directionnelle pour les modèles des stations.
  sunLight.position.copy(sunPos);
  sunLight.target.position.copy(home.group.position);

  pulse *= Math.exp(-dt * 8);
  sun.material.uniforms.uFlash.value = pulse * 0.6;

  // Installations visibles.
  const o = vis;
  home.mat.uniforms.uDev.value = o.accel > 0 ? 0.08 + 0.92 * (1 - Math.exp(-o.accel / 60)) : 0;
  aurora.visible = o.magneto > 0;
  aurora.material.uniforms.uAur.value = o.magneto > 0 ? 0.25 + 0.75 * (1 - Math.exp(-o.magneto / 40)) : 0;
  aurora.material.uniforms.uTime.value = time;
  curtains.update(time, aurora.material.uniforms.uAur.value);
  // Lumières de la base de recherche lunaire.
  moon.mat.uniforms.uDev.value = o.labo > 0 ? 0.12 + 0.4 * (1 - Math.exp(-o.labo / 40)) : 0;
  asteroids.update(dt, o, (view === 'planet' || view === 'moon') && !trans, moon.group.getWorldPosition(vA).sub(home.group.position));
  // Taille d'un pixel à la distance de chaque astre : les tracés gardent une épaisseur minimale à l'écran,
  // mesurée là où ils sont (sinon, vus depuis la carte du système, ils deviennent énormes).
  const pixAt = (dist) => (dist * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / el.clientHeight;
  // Installations de Berceau : seulement quand on est près de Berceau (pas depuis une autre planète).
  const local = viewBlend < 0.98 && camera.position.distanceTo(home.group.position) < 150;
  const pix = pixAt(camera.position.distanceTo(home.group.position));
  inst.update(dt, o, { ...extra, pix }, home.group.position);
  lunar.update(dt, o, extra.tiers || {}, pixAt(camera.position.distanceTo(moon.group.getWorldPosition(vB))), camera.position);
  // Sur la carte du système, les installations locales disparaissent : la planète n'est qu'un repère.
  geo.visible = moon.group.visible = local;
  dyson.update(dt, time, extra.sphere);
  yard.update(dt, orbitTime, extra.spLv || 0, viewBlend);
  // L'essaim couvre l'étoile : sa lueur et la lumière qu'elle donne baissent peu à peu.
  const cov = dyson.coverage;
  LIGHT.copy(LIGHT_BASE).multiplyScalar(1 - 0.45 * cov);
  sunLight.intensity = 3.2 * (1 - 0.45 * cov);
  gasHarvest.update(dt, time, extra.moisson || 0);
  const worm = extra.worm || { on: false };
  gate.update(dt, time, worm);
  gateMarker.marker.material.opacity = worm.on && view !== 'porte' ? 0.85 * viewBlend : 0;
  // Sur la carte du système : un point très lumineux qui pulse, pour repérer le trou de ver de loin.
  gateBeacon.material.opacity = worm.on ? viewBlend * (0.75 + 0.25 * Math.sin(time * 2.2)) : 0;
  gateBeacon.scale.setScalar(0.035 * (1 + 0.15 * Math.sin(time * 2.2)));
  tmp.copy(GATE_POS).project(camera);
  const gshow = worm.on && view !== 'porte' && viewBlend > 0.05 && tmp.z < 1;
  gateMarker.label.style.opacity = gshow ? viewBlend : 0;
  if (gshow) gateMarker.label.style.transform = `translate(${((tmp.x + 1) / 2) * el.clientWidth + 14}px, ${((1 - tmp.y) / 2) * el.clientHeight - 10}px)`;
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
  sun.material.uniforms.uTime.value = time;
  sun.material.uniforms.uCat.value = o.catalyseur > 0 ? 0.1 + 0.9 * cat : 0;
  sunGlow.material.color.setRGB(1.0 - cat * 0.2, 0.85 - cat * 0.05, 0.65 + cat * 0.35);
  sunGlow.material.opacity = 0.55 * (1 - 0.8 * cov);
  // De près, l'étoile est rendue moins éblouissante pour qu'on en voie la surface.
  const nearSun = view === 'sun' && !trans ? 1 : 0;
  // Filtre solaire : plus on s'approche, plus l'éclat est filtré, pour lire la surface.
  const sunF = nearSun * THREE.MathUtils.smoothstep(SUN_R * 6 - camera.position.length(), 0, SUN_R * 4.4);
  sun.material.uniforms.uDim.value = (1 - 0.75 * cov) * (1 - 0.7 * sunF);
  sun.material.uniforms.uNear.value = nearSun * (0.6 + 0.4 * sunF);

  // Deux échelles. Carte du système : le Soleil et l'essaim à leur place.
  // Sur un astre (ou au trou de ver) : échelle quasi réelle — le Soleil est un petit disque à l'infini,
  // dans sa vraie direction, qui ne bouge pas quand on tourne ; l'essaim et les autres astres sont trop loin pour se voir.
  const isLocal = viewBlend < 0.06 && view !== 'sun' && view !== 'chantier' && !(trans && (trans.from === 'sun' || trans.from === 'chantier'));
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
    for (let i = 0; i < BELT_N; i++) { const gone = g[i] !== undefined && g[i] > now; if (gone) arr[i * 3 + 1] = -1e7; else if (arr[i * 3 + 1] < -1e6) arr[i * 3 + 1] = BELT.y[i] * 18; }
    beltPts.geometry.attributes.position.needsUpdate = true;
  }
  // Obstacles que les trajets contournent : l'étoile et la sphère, les planètes (avec leurs lunes).
  obst.length = 0;
  obst.push({ p: ORIGIN, r: Math.max(SUN_R * 1.4, dyson.mesh.visible ? dyson.R * 1.04 : 0) });
  for (const id in bodies) obst.push({ p: bodies[id].group.position, r: bodies[id].def.r * 6 + 3 });
  probes.obstacles = obst;
  probes.update(fl3, (p) => pixAt(camera.position.distanceTo(p)), !isLocal, time, camera, el.clientWidth, el.clientHeight);
  const atSun = view === 'sun' || (trans && trans.from === 'sun');
  // Phénomènes du ciel (comète, éruption, lueurs).
  {
    const sunDir = sunPos.clone().sub(view === 'moon' ? home.group.position : focusPos(view, vB)).normalize();
    const loc = isLocal;
    const farPos = camera.position.clone().addScaledVector(sunDir, FAR_SUN);
    sky3d.update(dt, { camera, local: loc, sunDir, sunCenter: loc ? farPos : sunPos, sunR: loc ? farR : SUN_R,
      collector: loc ? home.group.position.clone() : (sky3d.ev && sky3d.ev.kind === 'flare' ? sunPos.clone().addScaledVector(camera.position.clone().normalize(), SUN_R * 1.6) : home.group.position.clone()),
      W: el.clientWidth, H: el.clientHeight, time });
  }
  let fl = sky3d.flare;
  // Éruption de la phase II (celle que captent les panneaux) : elle se voit sur la couronne, à un endroit qui change à chaque fois.
  const gf = extra.sphere && extra.sphere.flare;
  if (gf && !(fl.k > 0)) fl = { p: gf, a: ((extra.sphere.flareN * 2.39996) % TAU), k: Math.min(1, gf * 12, (1 - gf) * 6) };
  const flareOn = fl.k > 0 && !isLocal;
  corona.material.uniforms.uFP.value = fl.p; corona.material.uniforms.uFA.value = fl.a; corona.material.uniforms.uFK.value = flareOn ? fl.k : 0;
  if (fl.k > 0) pulse = Math.max(pulse, 0.18 * fl.k * Math.sin(Math.PI * Math.min(1, fl.p * 1.6)));
  // Sur la carte du système, la couronne (agrandie) se montre pendant une éruption.
  const sysFlare = flareOn && !atSun;
  corona.scale.setScalar(sysFlare ? 2.5 : 1);
  corona.material.uniforms.uR.value = sysFlare ? 1 / 7.5 : 1 / 3;
  corona.visible = atSun || sysFlare;
  if (atSun || sysFlare) {
    corona.quaternion.copy(camera.quaternion);
    corona.material.uniforms.uTime.value = time;
    corona.material.uniforms.uDim.value = 1 - 0.7 * cov;
  }
  sunGlow.scale.setScalar(SUN_R * (atSun ? 3.2 : 6));
  sun.visible = sunGlow.visible = !isLocal;
  if (isLocal) { dyson.mesh.visible = false; yard.pivot.visible = false; }
  farSun.visible = isLocal;
  if (isLocal) {
    // direction du Soleil depuis l'astre principal (la Lune prend celle de sa planète : pas de parallaxe)
    const dir = sunPos.clone().sub(view === 'moon' ? home.group.position : focusPos(view, vB)).normalize();
    farSun.position.copy(camera.position).addScaledVector(dir, FAR_SUN);
    farGlow.material.opacity = 0.45 * (1 - 0.8 * cov);
    farGlow.material.color.copy(sunGlow.material.color);
  }
  // Le trou de ver : seulement sur sa vue ou sur la carte.
  if (worm.on) gate.group.visible = view === 'porte' || viewBlend > 0.05;
  home.group.visible = viewBlend > 0.02 || view === 'planet' || view === 'moon' || (trans && (trans.from === 'planet' || trans.from === 'moon'));

  // Repères et étiquettes.
  const W = el.clientWidth, H = el.clientHeight;
  for (const b of Object.values(bodies)) {
    // Depuis la planète ou la Lune, les autres planètes sont invisibles.
    if (!b.def.home) b.tilt.visible = viewBlend > 0.02 || view === b.def.id || (trans && trans.from === b.def.id);
    const colon = (extra.colonies || []).includes(b.def.id);
    b.marker.material.color.set(b.def.home || colon ? '#8fd8e8' : '#8d889c');
    b.label.classList.toggle('col', colon);
    b.marker.material.opacity = 0.85 * viewBlend;
    tmp.copy(b.group.position).project(camera);
    const show = viewBlend > 0.05 && tmp.z < 1;
    b.label.style.opacity = show ? viewBlend : 0;
    if (show) b.label.style.transform = `translate(${((tmp.x + 1) / 2) * W + 14}px, ${((1 - tmp.y) / 2) * H - 10}px)`;
  }
  {
    const on = yard.lv > 0 && !isLocal && (viewBlend > 0.05 || view === 'sun'), k = view === 'sun' ? 1 : viewBlend;
    yardMk.marker.material.opacity = on ? 0.85 * k : 0;
    tmp.copy(yard.pos).project(camera);
    const ys = on && tmp.z < 1;
    yardMk.label.style.opacity = ys ? k : 0;
    if (ys) yardMk.label.style.transform = `translate(${((tmp.x + 1) / 2) * W + 14}px, ${((1 - tmp.y) / 2) * H + 6}px)`; // sous le repère
  }
  moon.group.getWorldPosition(tmp).project(camera);
  const mshow = localBlend > 0.05 && tmp.z < 1 && (view === 'planet' || view === 'moon');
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
  // Implosion : éblouissement, halo renforcé, secousse.
  flashEl.style.opacity = gate.screenFlash.toFixed(3);
  bloomPass.strength = (view === 'sun' && !trans ? 0.8 - 0.45 * sunF : 0.55) + 2.5 * gate.screenFlash;
  const sh = gate.shake * 0.35;
  const shakeV = new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  camera.position.add(shakeV);
  overlayCam.copy(camera); overlayCam.layers.set(2);
  // Galaxie (phase IV) : seule visible dans sa vue ; tout le reste disparaît.
  const atGal = view === 'galaxie' || (trans && trans.from === 'galaxie');
  galaxy.update(dt, time, atGal, camera.position.distanceTo(GAL_POS));
  if (atGal) {
    sky.visible = false; sun.visible = sunGlow.visible = farSun.visible = corona.visible = false; dyson.mesh.visible = false; yard.pivot.visible = false;
    gate.group.visible = false; home.group.visible = false; moon.group.visible = false;
    camera.far = 200000; camera.updateProjectionMatrix();
  } else { sky.visible = true; camera.far = 20000; }
  if (!paused) composer.render(dt); // arbre de recherche ouvert : on ne dessine plus la scène
  camera.position.sub(shakeV);
}

// Phénomènes du ciel : départ, fin, position à l'écran.
export function skyStart(kind, opts) { sky3d.start(kind, opts); }
export function skyFinish(mode) { sky3d.finish(mode); }
export const skyInfo = () => sky3d.screen;
export const skyActive = () => sky3d.active;

// Sons du Soleil : proximité (vue Soleil seulement) et éjections (mêmes instants que dans le shader de la couronne).
const cmeIds = [null, null];
export function sunAudio() {
  const d = camera.position.length();
  const weld = probes ? probes.weldLevel(camera) : 0;
  const near = view === 'sun' ? Math.max(0, Math.min(1, (SUN_R * 10 - d) / (SUN_R * 8))) : 0;
  const ev = [];
  for (let k = 0; k < 2; k++) {
    const id = Math.floor(time / (11 + 5 * k) + 0.5 * k);
    if (cmeIds[k] !== null && id !== cmeIds[k] && near > 0) ev.push('flare');
    cmeIds[k] = id;
  }
  return { near, events: ev, weld };
}

// Sons du trou de ver : événements récents, proximité de la caméra (0 à 1), tension.
export function wormAudio() {
  const on = gate.group.visible;
  const d = camera.position.distanceTo(GATE_POS);
  const near = on ? Math.max(0, Math.min(1, (130 - d) / 100)) : 0;
  return { events: gate.drain(), near, level: on ? (gate.stage === 'open' ? 0.45 : gate.stage === 'collapse' ? 1 : 0.25 + 0.75 * (gate.size - 0.5) / 2.2) : 0 };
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
