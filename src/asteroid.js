// Astéroïdes de passage : trajectoire calculée par intégration de la gravité (planète + Lune).
// Le joueur doit cliquer quand l'astéroïde est à portée, près du périgée ; sinon les capteurs
// d'astéroïdes peuvent l'intercepter avec un faisceau tracteur.
import * as THREE from 'three';
import { Flotte, Piece, Y_VERS_Z } from './modeles3d.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const MU = 0.5;              // paramètre gravitationnel de la planète (unités du jeu, temps accéléré)
const MU_MOON = MU * 0.0123; // rapport de masse Lune / Terre
const START = 12;            // distance d'apparition (rayons)
const FADE_IN = 1.5;         // apparition en fondu (s)
const FADE_OUT = [7, 11];    // disparition en fondu en s'éloignant (rayons)
const TRAIL_LIFE = 8;        // durée de vie d'un point de traînée (s)
const RANGE = 3.2;           // portée de capture (rayons)
const KM = 6371;             // rayon de la planète en km, pour l'affichage
const MAX_CATCHERS = 8;

const M = {
  rock: new THREE.MeshStandardMaterial({ color: 0x6d655c, roughness: 0.95, metalness: 0.05, flatShading: true }),
  hull: new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.6, roughness: 0.38 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.6 }),
  amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.4) }),
};

// Rocher irrégulier : icosaèdre déformé.
function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  const k = [rand(1, 3), rand(1, 3), rand(1, 3)], ph = [rand(0, TAU), rand(0, TAU), rand(0, TAU)];
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + 0.18 * Math.sin(v.x * k[0] + ph[0]) * Math.sin(v.y * k[1] + ph[1]) + 0.12 * Math.sin(v.z * k[2] * 2 + ph[2]);
    v.multiplyScalar(d);
    v.x *= 1.35;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Remorqueur-capteur : corps, grand cadre de filet, propulseur.
function catcherModel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 2.2), M.hull);
  g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 6, 40), M.dark);
  ring.position.z = 1.6;
  g.add(ring);
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 0.03), M.dark);
    bar.rotation.z = (i * Math.PI) / 4;
    bar.position.z = 1.6;
    g.add(bar);
  }
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 10, 1, true), M.dark);
  nozzle.rotation.x = -Math.PI / 2;
  nozzle.position.z = -1.4;
  g.add(nozzle);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), M.amber);
  lamp.position.set(0, 0.5, 0.6);
  g.add(lamp);
  return g;
}

export class Asteroids {
  // home : groupe de la planète ; layer : calque HTML des repères ; cb : { alert, capture, chance }
  constructor(home, layer, camera, el, glowTex, cb, dev) {
    this.home = home;
    this.camera = camera;
    this.el = el;
    this.cb = cb;
    this.dev = dev;
    this.time = 0;
    this.next = dev ? 6 : rand(50, 90);
    this.a = null;
    this.fade = 0;

    this.mesh = new THREE.Mesh(rockGeometry(), M.rock.clone());
    this.mesh.material.transparent = true;
    this.mesh.visible = false;
    home.add(this.mesh);
    // Vrais rochers : un des quatre types à chaque passage.
    this.types = ['metal', 'silicium', 'terres_rares', 'glace'].map((k) => { const p = new Piece(`asteroide_${k}`); p.visible = false; home.add(p); return p; });
    this.F = new Flotte(home, 'capteur_asteroides', MAX_CATCHERS, { echelle: 0.0058, base: Y_VERS_Z, taille: 7 });
    // Traînée : positions datées ; chaque point s'éteint avec l'âge, elle survit au rocher et s'efface en fondu.
    this.trailN = 260;
    this.hist = [];
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trailN * 3), 3));
    this.trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.trailN * 3), 3));
    this.trail = new THREE.Line(this.trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    home.add(this.trail);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 2.2, 1.2),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.visible = false;
    home.add(this.flash);
    this.flashAt = -10;

    // Capteurs en orbite haute.
    this.catchers = [];
    for (let i = 0; i < MAX_CATCHERS; i++) {
      const m = catcherModel();
      m.scale.setScalar(0.009);
      m.visible = false;
      home.add(m);
      const inc = rand(-0.6, 0.6), node = rand(0, TAU), r = rand(2.6, 3.3);
      this.catchers.push({ m, r, node, inc, ph: rand(0, TAU), w: Math.sqrt(MU / r ** 3) * (Math.random() < 0.5 ? 1 : -1) });
    }
    const bg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    this.beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.0, 0.35), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.visible = false;
    home.add(this.beam);

    // Repère HTML qui suit l'astéroïde.
    this.mark = document.createElement('div');
    this.mark.className = 'astro';
    this.mark.innerHTML = '<div class="br"></div><div class="tx"><b>Astéroïde détecté</b><span></span></div>';
    this.mark.hidden = true;
    layer.appendChild(this.mark);
    this.mark.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.mark.addEventListener('click', (e) => { e.stopPropagation(); this.tryCapture(e.clientX, e.clientY); });
  }

  catcherPos(c, out) {
    const a = c.ph + this.time * c.w;
    out.set(Math.cos(a) * c.r, 0, Math.sin(a) * c.r);
    out.applyAxisAngle(new THREE.Vector3(1, 0, 0), c.inc).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.node);
    return out;
  }

  accel(p, moon, out) {
    const r3 = Math.pow(p.lengthSq(), 1.5);
    out.copy(p).multiplyScalar(-MU / r3);
    const d = p.clone().sub(moon);
    out.addScaledVector(d, -MU_MOON / Math.pow(d.lengthSq(), 1.5));
    return out;
  }

  // Pas de Verlet (vitesse) : stable et suffisamment précis pour un survol.
  step(s, h, moon) {
    const a0 = this.accel(s.p, moon, new THREE.Vector3());
    s.p.addScaledVector(s.v, h).addScaledVector(a0, 0.5 * h * h);
    const a1 = this.accel(s.p, moon, new THREE.Vector3());
    s.v.addScaledVector(a0.add(a1), 0.5 * h);
  }

  spawn(moon) {
    // Hyperbole de survol : vitesse à l'infini et périgée visés, paramètre d'impact déduit.
    const vInf = rand(0.9, 1.2), rp = rand(1.35, 2.3);
    const b = rp * Math.sqrt(1 + (2 * MU) / (rp * vInf * vInf));
    const d = new THREE.Vector3().randomDirection();
    d.y *= 0.45; d.normalize(); // plutôt proche du plan de l'écliptique
    const perp = new THREE.Vector3().randomDirection().projectOnPlane(d).normalize();
    const p = d.clone().multiplyScalar(-START).addScaledVector(perp, b);
    const v = d.clone().multiplyScalar(Math.sqrt(vInf * vInf + (2 * MU) / p.length()));
    this.a = { p, v, age: 0, peri: false, done: false, tractor: null, rMin: Infinity, spin: new THREE.Vector3().randomDirection() };
    this.mesh.scale.setScalar(rand(0.028, 0.045));
    this.mesh.visible = this.trail.visible = true;
    this.mesh.material.opacity = 0;
    this.roche = this.types[Math.floor(Math.random() * 4)]; this.roche.demander();
    this.hist.length = 0;
    this.mark.hidden = false;
    this.mark.className = 'astro';
    // Prévision : on intègre une copie pour annoncer le passage.
    const s = { p: p.clone(), v: v.clone() };
    let tt = 0, best = Infinity, tBest = 0;
    for (let i = 0; i < 6000 && tt < 120; i++) {
      this.step(s, 0.02, moon);
      tt += 0.02;
      const r = s.p.length();
      if (r < best) { best = r; tBest = tt; } else if (r > best + 0.5) break;
    }
    this.cb.alert(Math.round(tBest), Math.max(0, Math.round(((best - 1) * KM) / 100) * 100));
  }

  tryCapture(x, y) {
    const a = this.a;
    if (!a || a.done) return;
    if (this.mark.classList.contains('edge') || this.fade < 0.3) {
      this.mark.classList.remove('nope');
      void this.mark.offsetWidth;
      this.mark.classList.add('nope');
      return;
    }
    this.finish(true, x, y);
  }

  finish(manual, x, y) {
    const a = this.a;
    a.done = true;
    this.flash.position.copy(a.p);
    this.flashAt = this.time;
    this.clear();
    this.cb.capture(manual, x, y);
  }

  clear() {
    this.a = null;
    for (const p of this.types) p.visible = false;
    this.mesh.visible = this.beam.visible = false;
    this.mark.hidden = true;
    this.next = this.time + (this.dev ? rand(8, 14) : rand(70, 150) * (this.cb.freq ? this.cb.freq() : 1));
  }

  // Traînée : plus un point est vieux, plus il est sombre ; elle s'éteint d'elle-même après le passage.
  drawTrail(t) {
    while (this.hist.length && (t - this.hist[0].t > TRAIL_LIFE || this.hist.length > this.trailN - 1)) this.hist.shift();
    const pts = this.a ? [...this.hist, { p: this.a.p, t, k: this.fade }] : this.hist;
    this.trail.visible = pts.length > 1;
    if (!this.trail.visible) return;
    const pos = this.trailGeo.attributes.position.array, col = this.trailGeo.attributes.color.array;
    pts.forEach((h, i) => {
      const k = (1 - (t - h.t) / TRAIL_LIFE) ** 1.4 * h.k * 1.3;
      pos.set([h.p.x, h.p.y, h.p.z], i * 3);
      col.set([0.95 * k, 0.55 * k, 0.25 * k], i * 3);
    });
    this.trailGeo.setDrawRange(0, pts.length);
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.color.needsUpdate = true;
  }

  update(dt, counts, active, moon) {
    this.time += dt;
    const t = this.time;
    const tmp = new THREE.Vector3();

    // Capteurs visibles.
    const nC = counts.capteur > 0 ? Math.min(MAX_CATCHERS, 1 + Math.floor(counts.capteur / 8)) : 0;
    this.F.debut();
    this.catchers.forEach((c, i) => {
      c.m.visible = i < nC && !this.F.pret;
      if (i >= nC) return;
      this.catcherPos(c, c.m.position);
      c.m.lookAt(this.home.getWorldPosition(tmp));
      this.F.ajouter(c.m.position, c.m.quaternion);
    });
    this.F.fin();

    // Flash de capture.
    const f = t - this.flashAt;
    this.flash.visible = f < 0.9;
    if (this.flash.visible) { this.flash.scale.setScalar(0.08 + f * 0.25); this.flash.material.opacity = 1 - f / 0.9; }

    this.drawTrail(t);
    if (!this.a) {
      if (active && t >= this.next) this.spawn(moon);
      return;
    }
    const a = this.a;
    const n = Math.ceil(dt / 0.01);
    for (let i = 0; i < n; i++) this.step(a, dt / n, moon);
    a.age += dt;
    const r = a.p.length();
    const vr = a.p.dot(a.v);
    if (r < a.rMin) a.rMin = r;
    if (!a.peri && vr > 0) a.peri = true;
    this.mesh.position.copy(a.p);
    this.mesh.rotateOnAxis(a.spin, dt * 0.8);

    // Fondu d'entrée puis de sortie.
    const fin = Math.min(1, a.age / FADE_IN);
    const fout = a.peri ? 1 - THREE.MathUtils.smoothstep(r, FADE_OUT[0], FADE_OUT[1]) : 1;
    this.fade = fin * fout;
    this.mesh.material.opacity = this.fade;
    if (this.roche.pret) { // le rocher entre et sort en grandissant, à une distance où il n'est qu'un point
      this.roche.visible = this.fade > 0.01; this.mesh.visible = false;
      this.roche.position.copy(a.p); this.roche.quaternion.copy(this.mesh.quaternion); this.roche.scale.copy(this.mesh.scale).multiplyScalar(Math.max(0.01, this.fade));
    }
    const last = this.hist[this.hist.length - 1];
    if (!last || last.p.distanceTo(a.p) > 0.04) this.hist.push({ p: a.p.clone(), t, k: this.fade });

    // Impact (ne devrait pas arriver avec un périgée > 1,3) : on le fait simplement disparaître.
    if (r < 1.02) { this.clear(); return; }

    // Raté par le joueur : les capteurs tentent l'interception en ressortant de la zone.
    if (a.peri && !a.tractor && r > RANGE - 0.4 && !a.triedAuto) {
      a.triedAuto = true;
      if (nC > 0 && Math.random() < this.cb.chance()) {
        let best = null, bd = Infinity;
        this.catchers.slice(0, nC).forEach((c) => { const d = c.m.position.distanceTo(a.p); if (d < bd) { bd = d; best = c; } });
        a.tractor = { c: best, t0: t };
      }
    }
    if (a.tractor) {
      const from = a.tractor.c.m.position;
      const d = a.p.clone().sub(from);
      const len = d.length();
      this.beam.position.copy(from);
      this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
      this.beam.scale.set(0.004, len, 0.004);
      this.beam.material.opacity = 0.5 + 0.5 * Math.sin((t - a.tractor.t0) * 20) ** 2;
      this.beam.visible = true;
      // Le faisceau ralentit l'astéroïde puis le saisit.
      a.v.multiplyScalar(Math.exp(-dt * 1.5));
      if (t - a.tractor.t0 > 1.6) { this.finish(false); return; }
    }
    if (a.peri && r > FADE_OUT[1]) { this.clear(); return; }

    // Repère à l'écran : collé au bord s'il sort du champ.
    if (!active) { this.mark.hidden = true; return; }
    this.mark.hidden = false;
    this.mesh.getWorldPosition(tmp).project(this.camera);
    const W = this.el.clientWidth, H = this.el.clientHeight;
    let x = ((tmp.x + 1) / 2) * W, y = ((1 - tmp.y) / 2) * H;
    const off = tmp.z > 1 || x < 30 || x > W - 30 || y < 70 || y > H - 30;
    if (tmp.z > 1) { x = W - x; y = H - y; }
    x = Math.min(W - 30, Math.max(30, x));
    y = Math.min(H - 30, Math.max(70, y));
    const near = !off && this.fade > 0.3;
    this.mark.classList.toggle('near', near);
    this.mark.classList.toggle('edge', off);
    this.mark.classList.toggle('left', x > W - 190);
    this.mark.style.transform = `translate(${x}px, ${y}px)`;
    this.mark.style.opacity = this.fade.toFixed(2);
    this.mark.querySelector('b').textContent = a.tractor ? 'Interception' : near ? 'Capturer' : 'Astéroïde détecté';
    this.mark.querySelector('span').textContent = `${Math.max(0, Math.round(((r - 1) * KM) / 100) * 100).toLocaleString('fr-FR')} km`;
  }
}
