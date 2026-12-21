// Rendu 3D : la planète de départ, son système solaire, le ciel, les installations visibles.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BODY_VS, PLANET_FS, CLOUDS_FS, ATMO_FS, SUN_FS, RING_VS, RING_FS, SKY_VS, SKY_FS } from './shaders.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const SUN_R = 6;

// Corps du système. Distances et tailles compressées pour que tout reste lisible.
const DEFS = [
  { id: 'hephaistos', name: 'Héphaïstos', type: 1, r: 0.5, orbit: 15, period: 260, a0: 1.2, seed: 3.1,
    c: ['#4a3f39', '#a8927f', '#000000', '#000000'] },
  { id: 'cendre', name: 'Cendre', type: 2, r: 0.95, orbit: 23, period: 480, a0: 4.0, seed: 7.7,
    c: ['#b8925a', '#e8d3a0', '#a07848', '#e8d3a0'], atmo: '#ffd9a0' },
  { id: 'berceau', name: 'Berceau', type: 0, r: 1, orbit: 34, period: 1500, a0: 0.6, seed: 12.3, home: true,
    c: ['#06204a', '#1b6aa0', '#2c6431', '#7d7d4e'], atmo: '#5fb0ff', clouds: true, tilt: 0.38 },
  { id: 'ferrum', name: 'Ferrum', type: 1, r: 0.65, orbit: 47, period: 2000, a0: 2.6, seed: 21.9,
    c: ['#5e2618', '#c46a45', '#000000', '#000000'], atmo: '#ff9a70' },
  { id: 'colosse', name: 'Colosse', type: 2, r: 4.2, orbit: 78, period: 4200, a0: 5.3, seed: 5.2, ring: true,
    c: ['#9a6c45', '#e9d2b0', '#6e452c', '#c0553a'], tilt: 0.25 },
  { id: 'glacis', name: 'Glacis', type: 2, r: 2.7, orbit: 112, period: 7000, a0: 3.3, seed: 9.4,
    c: ['#2f5f98', '#8fc6e8', '#22477a', '#bfe6ff'], atmo: '#9fd8ff' },
];

const VIEWS = {
  planet: { dist: 4.9, min: 1.8, max: 12 },
  system: { dist: 230, min: 20, max: 420 },
};

let renderer, scene, camera, controls, composer, el, labelLayer;
let sunPos = new THREE.Vector3();
let bodies = {}, home, moon, sun, sunHit, sunGlow, sky;
let syncRings = [], sats, dyson, harvest, grid;
let orbitLines = [];
let view = 'planet', trans = null, pulse = 0, time = 0, viewBlend = 0;
let onClickCb = () => {};
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();
const LIGHT = new THREE.Color(1.0, 0.95, 0.88).multiplyScalar(1.0);

const color = (hex) => new THREE.Color(hex);

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath(); g.arc(32, 32, 26, 0, TAU); g.stroke();
  return new THREE.CanvasTexture(c);
}
let GLOW, RING;

function planetMaterial(def) {
  return new THREE.ShaderMaterial({
    vertexShader: BODY_VS, fragmentShader: PLANET_FS,
    uniforms: {
      uSun: { value: sunPos }, uSeed: { value: def.seed }, uType: { value: def.type },
      uC1: { value: color(def.c[0]) }, uC2: { value: color(def.c[1]) }, uC3: { value: color(def.c[2]) }, uC4: { value: color(def.c[3]) },
      uDev: { value: 0 }, uFlash: { value: 0 }, uLight: { value: LIGHT },
    },
  });
}
function atmoMesh(r, hex, str) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 64, 48),
    new THREE.ShaderMaterial({
      vertexShader: BODY_VS, fragmentShader: ATMO_FS,
      uniforms: { uSun: { value: sunPos }, uColor: { value: color(hex) }, uStr: { value: str } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
}

function makeBody(def) {
  const group = new THREE.Group();          // position sur l'orbite
  const tilt = new THREE.Group();           // inclinaison de l'axe
  tilt.rotation.z = def.tilt || 0;
  group.add(tilt);
  const seg = def.home ? 128 : def.r > 2 ? 96 : 48;
  const mat = planetMaterial(def);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.r, seg, seg * 0.75), mat);
  tilt.add(mesh);
  const b = { def, group, tilt, mesh, mat };
  if (def.clouds) {
    b.clouds = new THREE.Mesh(new THREE.SphereGeometry(def.r * 1.012, seg, seg * 0.75), new THREE.ShaderMaterial({
      vertexShader: BODY_VS, fragmentShader: CLOUDS_FS, transparent: true, depthWrite: false,
      uniforms: { uSun: { value: sunPos }, uTime: { value: 0 }, uSeed: { value: def.seed + 40 }, uLight: { value: LIGHT } },
    }));
    tilt.add(b.clouds);
  }
  if (def.atmo) {
    b.atmo = atmoMesh(def.r * 1.035, def.atmo, def.home ? 1.6 : 0.8);
    tilt.add(b.atmo);
  }
  if (def.ring) {
    const rin = def.r * 1.35, rout = def.r * 2.3;
    const ring = new THREE.Mesh(new THREE.RingGeometry(rin, rout, 160, 1), new THREE.ShaderMaterial({
      vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uIn: { value: rin }, uOut: { value: rout }, uC: { value: color('#d8c09a') }, uSeed: { value: def.seed } },
    }));
    ring.rotation.x = -Math.PI / 2;
    tilt.add(ring);
  }
  // Repère et étiquette de la vue système (style carte tactique).
  b.marker = new THREE.Sprite(new THREE.SpriteMaterial({
    map: RING, color: def.home ? '#6fe8ff' : '#9a93b0', sizeAttenuation: false, depthWrite: false, transparent: true, opacity: 0,
  }));
  b.marker.scale.setScalar(def.home ? 0.034 : 0.026);
  group.add(b.marker);
  b.label = document.createElement('div');
  b.label.className = 'label' + (def.home ? ' home' : '');
  b.label.textContent = def.name;
  labelLayer.appendChild(b.label);
  scene.add(group);
  return b;
}

function pointsCloud(n, size, col) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setDrawRange(0, 0);
  const mat = new THREE.PointsMaterial({
    size, map: GLOW, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

function rand(a, b) { return a + Math.random() * (b - a); }
function randomDir(v = new THREE.Vector3()) {
  const u = rand(-1, 1), t = rand(0, TAU), s = Math.sqrt(1 - u * u);
  return v.set(s * Math.cos(t), u, s * Math.sin(t));
}

function buildSky() {
  sky = new THREE.Group();
  const neb = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 32), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false,
  }));
  neb.rotation.set(0.5, 0.2, 0.35);
  neb.renderOrder = -2;
  sky.add(neb);
  const mk = (n, size, bright) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      randomDir(tmp).multiplyScalar(3500);
      pos.set([tmp.x, tmp.y, tmp.z], i * 3);
      const k = bright ? rand(1.2, 3) : Math.pow(Math.random(), 3) * 1.1 + 0.08;
      c.setHSL(rand(0.55, 0.68), rand(0.1, 0.5), 0.75);
      if (Math.random() < 0.18) c.setHSL(rand(0.05, 0.12), 0.6, 0.7);
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size, sizeAttenuation: false, vertexColors: true, depthWrite: false, map: bright ? GLOW : null, transparent: true,
    }));
    pts.renderOrder = -1;
    return pts;
  };
  sky.add(mk(6000, 1.3, false), mk(140, 7, true));
  scene.add(sky);
}

function buildSun() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BODY_VS, fragmentShader: SUN_FS,
    uniforms: {
      uTime: { value: 0 }, uCat: { value: 0 }, uFlash: { value: 0 },
      uC1: { value: new THREE.Color(1.0, 0.36, 0.06) }, uC2: { value: new THREE.Color(1.0, 0.82, 0.45) }, uC3: { value: new THREE.Color(0.75, 0.55, 1.0) },
    },
  });
  sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 96, 64), mat);
  scene.add(sun);
  sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: new THREE.Color(1.0, 0.62, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8,
  }));
  sunGlow.scale.setScalar(SUN_R * 7);
  scene.add(sunGlow);
  // Zone de clic plus large que l'étoile, invisible.
  sunHit = new THREE.Mesh(new THREE.SphereGeometry(SUN_R * 1.9, 16, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  scene.add(sunHit);
}

function buildOrbits() {
  for (const def of DEFS) {
    const pts = [];
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * def.orbit, 0, Math.sin(a) * def.orbit));
    }
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({
      color: def.home ? '#2f8fa8' : '#3d3752', transparent: true, opacity: 0, depthWrite: false,
    }));
    line.userData.base = def.home ? 0.9 : 0.7;
    orbitLines.push(line);
    scene.add(line);
  }
  grid = new THREE.PolarGridHelper(130, 16, 7, 128, 0x2a2442, 0x1b1830);
  grid.material.transparent = true;
  grid.material.opacity = 0;
  grid.material.depthWrite = false;
  scene.add(grid);
}

function buildFx() {
  // Anneaux du synchrotron autour de Berceau (dans le plan de son équateur).
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 + i * 0.12, 0.0035, 8, 320), new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 1.6, 2.2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    ring.rotation.x = Math.PI / 2;
    if (i === 1) ring.rotation.y = 0.5;
    ring.visible = false;
    home.tilt.add(ring);
    syncRings.push(ring);
  }
  // Satellites en orbite de Berceau (pièges et forges).
  sats = pointsCloud(160, 0.05, new THREE.Color(0.6, 1.5, 2.0));
  sats.userData.orbits = Array.from({ length: 160 }, () => {
    const n = randomDir(new THREE.Vector3());
    const u = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const r = rand(1.2, 2.1);
    return { u, v, r, ph: rand(0, TAU), w: 0.5 / Math.pow(r, 1.5) };
  });
  home.group.add(sats);
  // Essaim de Dyson autour de l'étoile.
  dyson = pointsCloud(5000, 0.35, new THREE.Color(2.2, 1.6, 0.7));
  {
    const a = dyson.geometry.attributes.position.array;
    for (let i = 0; i < 5000; i++) { randomDir(tmp).multiplyScalar(rand(SUN_R * 1.5, SUN_R * 1.9)); a.set([tmp.x, tmp.y, tmp.z], i * 3); }
  }
  scene.add(dyson);
  // Moissonneurs autour de Colosse.
  harvest = pointsCloud(500, 0.22, new THREE.Color(2.0, 1.2, 0.6));
  {
    const a = harvest.geometry.attributes.position.array, r0 = bodies.colosse.def.r;
    for (let i = 0; i < 500; i++) {
      const t = rand(0, TAU), r = rand(r0 * 1.08, r0 * 1.3), y = rand(-0.6, 0.6) * r0;
      a.set([Math.cos(t) * r, y, Math.sin(t) * r], i * 3);
    }
  }
  bodies.colosse.tilt.add(harvest);
}

export function init(container, { onClick }) {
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
  camera = new THREE.PerspectiveCamera(42, 1, 0.01, 20000);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.5;
  controls.zoomSpeed = 0.8;

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.5, 0.92));
  composer.addPass(new OutputPass());

  buildSky();
  buildSun();
  for (const def of DEFS) bodies[def.id] = makeBody(def);
  home = bodies.berceau;
  // La Lune de Berceau.
  const pivot = new THREE.Group();
  home.group.add(pivot);
  moon = makeBody({ id: 'lune', name: 'Lune', type: 1, r: 0.27, orbit: 0, seed: 31.7, c: ['#4d4b4f', '#aaa6a0', '#000000', '#000000'] });
  scene.remove(moon.group);
  moon.label.remove();
  moon.group.remove(moon.marker);
  moon.group.position.set(3.4, 0, 0);
  pivot.add(moon.group);
  moon.pivot = pivot;
  buildOrbits();
  buildFx();
  placeBodies();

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
}

function bindPointer() {
  const cv = renderer.domElement;
  let down = null;
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < 6 && !trans && pick(e.clientX, e.clientY)) {
      pulse = 1;
      onClickCb(e.clientX, e.clientY);
    }
  });
  let last = 0;
  cv.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - last < 50 || e.buttons) return;
    last = now;
    cv.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : 'grab';
  });
}

function pick(x, y) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = view === 'planet' ? [home.mesh, home.atmo] : [sun, sunHit];
  return raycaster.intersectObjects(targets, false).length > 0;
}

function placeBodies() {
  for (const b of Object.values(bodies)) {
    const a = b.def.a0 + (time * TAU) / b.def.period;
    b.group.position.set(Math.cos(a) * b.def.orbit, 0, Math.sin(a) * b.def.orbit);
  }
}

function focusPos(v, out = new THREE.Vector3()) {
  return v === 'planet' ? out.copy(home.group.position) : out.set(0, 0, 0);
}

function dirFor(v) {
  const h = home.group.position.clone().normalize();
  const toSun = h.clone().negate();
  const tangent = new THREE.Vector3().crossVectors(UP, toSun).normalize();
  if (v === 'planet') return toSun.multiplyScalar(0.35).addScaledVector(tangent, 0.9).addScaledVector(UP, 0.3).normalize();
  return h.multiplyScalar(0.55).addScaledVector(UP, 0.75).addScaledVector(tangent, 0.25).normalize();
}

function applyLimits() {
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
  trans = { from: view, t: 0, dur: v === 'system' ? 3.2 : 2.4, fromDist: off.length(), toDist, fromDir: off.normalize(), toDir };
  view = v;
  controls.enabled = false;
  controls.minDistance = 0;
  controls.maxDistance = Infinity;
}

export const currentView = () => view;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const vA = new THREE.Vector3(), vB = new THREE.Vector3();

// vis : nombres de bâtiments possédés, pour faire évoluer la scène.
export function update(dt, vis) {
  time += dt;
  placeBodies();
  for (const b of Object.values(bodies)) b.mesh.rotation.y += dt * (b.def.home ? 0.025 : 0.04);
  home.clouds.rotation.y += dt * 0.006;
  home.clouds.material.uniforms.uTime.value = time;
  moon.pivot.rotation.y = time * TAU / 320;

  // Caméra : transition animée, ou suivi du corps visé.
  if (trans) {
    trans.t = Math.min(1, trans.t + dt / trans.dur);
    // En dézoomant on recule d'abord, puis on glisse vers la nouvelle cible ; l'inverse en zoomant.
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
  sky.position.copy(camera.position);

  // Fondu progressif des éléments de carte selon la distance.
  const d = camera.position.distanceTo(controls.target);
  viewBlend = THREE.MathUtils.clamp((Math.log(d) - Math.log(8)) / (Math.log(70) - Math.log(8)), 0, 1);
  for (const l of orbitLines) l.material.opacity = l.userData.base * viewBlend;
  grid.material.opacity = 0.35 * viewBlend;

  // Clic : petite pulsation du corps cliqué.
  pulse *= Math.exp(-dt * 10);
  const s = 1 - 0.03 * Math.sin(Math.min(pulse, 1) * Math.PI);
  home.tilt.scale.setScalar(view === 'planet' ? s : 1);
  sun.scale.setScalar(view === 'system' ? s : 1);
  home.mat.uniforms.uFlash.value = view === 'planet' ? pulse : 0;
  sun.material.uniforms.uFlash.value = view === 'system' ? pulse * 0.5 : 0;

  // Installations visibles.
  const o = vis;
  const w = o.collecteur + o.piege * 2 + o.accel * 3 + o.synchro * 4 + o.forge * 6;
  home.mat.uniforms.uDev.value = w > 0 ? 0.12 + 0.88 * (1 - Math.exp(-w / 300)) : 0;
  moon.mat.uniforms.uDev.value = o.lunaire > 0 ? 0.2 + 0.8 * (1 - Math.exp(-o.lunaire / 25)) : 0;
  syncRings.forEach((r, i) => {
    const need = i === 0 ? 1 : 25;
    r.visible = o.synchro >= need;
    r.material.opacity = Math.min(1, 0.35 + o.synchro / 40);
    r.rotation.z += dt * 0.05 * (i ? -1 : 1);
  });
  const nSat = Math.min(160, o.piege + o.forge * 3);
  sats.geometry.setDrawRange(0, nSat);
  const pa = sats.geometry.attributes.position.array;
  for (let i = 0; i < nSat; i++) {
    const s2 = sats.userData.orbits[i];
    const a = s2.ph + time * s2.w;
    const ca = Math.cos(a) * s2.r, sa = Math.sin(a) * s2.r;
    pa[i * 3] = s2.u.x * ca + s2.v.x * sa;
    pa[i * 3 + 1] = s2.u.y * ca + s2.v.y * sa;
    pa[i * 3 + 2] = s2.u.z * ca + s2.v.z * sa;
  }
  sats.geometry.attributes.position.needsUpdate = true;
  dyson.geometry.setDrawRange(0, Math.min(5000, o.dyson * 40));
  dyson.rotation.y += dt * 0.04;
  harvest.geometry.setDrawRange(0, Math.min(500, o.gazier * 8));
  harvest.rotation.y += dt * 0.15;
  const cat = 1 - Math.exp(-o.catalyseur / 30);
  sun.material.uniforms.uTime.value = time;
  sun.material.uniforms.uCat.value = o.catalyseur > 0 ? 0.15 + 0.85 * cat : 0;
  sunGlow.material.color.setRGB(1.0 - cat * 0.25, 0.62 - cat * 0.1, 0.3 + cat * 0.6);
  sunGlow.scale.setScalar(SUN_R * (7 + cat * 3));

  // Repères et étiquettes.
  const W = el.clientWidth, H = el.clientHeight;
  for (const b of Object.values(bodies)) {
    b.marker.material.opacity = 0.9 * viewBlend;
    tmp.copy(b.group.position).project(camera);
    const show = viewBlend > 0.05 && tmp.z < 1;
    b.label.style.opacity = show ? viewBlend : 0;
    if (show) b.label.style.transform = `translate(${((tmp.x + 1) / 2) * W + 12}px, ${((1 - tmp.y) / 2) * H - 9}px)`;
  }

  composer.render(dt);
}
