// Installations visibles autour de la planète, une par méthode de production, chacune en action :
// stations laser en orbite (faisceau continu + sursauts), lignes du champ magnétique et pièges au sol,
// anneaux d'accélérateur au sol, plateformes d'extraction du vide. Modèles simples, faits de primitives.
import * as THREE from 'three';
import { LASER_COLORS } from './data.js';
import { ovalLat } from './aurora.js';
import { Flotte, tour, Y_VERS_Z } from './modeles3d.js';

const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const rand = (a, b) => a + Math.random() * (b - a);

const M = {
  hull: new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.6, roughness: 0.38 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.6 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x14213d, metalness: 0.4, roughness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1.0, roughness: 0.35 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x223322, emissive: 0x6fe8ff, emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.2 }),
  nav: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.2) }),
};

// Axe de la station = +Z, pointé vers le centre de la planète (lookAt).
function laserStationModel() {
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 14), M.hull);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  const mli = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.6, 14), M.gold);
  mli.rotation.x = Math.PI / 2;
  mli.position.z = -0.5;
  g.add(mli);
  const truss = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 0.08), M.dark);
  g.add(truss);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.9), M.panel);
    p.position.x = s * 1.9;
    g.add(p);
  }
  const rad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 1.0), M.dark);
  rad.position.set(0, 0.8, -0.2);
  g.add(rad);
  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.6, 14), M.dark);
  emitter.rotation.x = Math.PI / 2;
  emitter.position.z = 1.15;
  g.add(emitter);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), M.lens);
  lens.position.z = 1.46;
  g.add(lens);
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), M.nav);
  nav.position.set(2.85, 0, 0);
  g.add(nav);
  return g;
}

function factoryModel() {
  const g = new THREE.Group();
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5, 12), M.hull);
  spine.rotation.x = Math.PI / 2;
  g.add(spine);
  for (let i = 0; i < 3; i++) {
    const mod = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.9, 16), i === 1 ? M.gold : M.hull);
    mod.rotation.x = Math.PI / 2;
    mod.position.z = -1.6 + i * 1.6;
    g.add(mod);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 8, 48), M.hull);
  ring.userData.spin = true;
  g.add(ring);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), M.dark);
    spoke.rotation.z = (i * Math.PI) / 2;
    spoke.position.set(Math.sin((i * Math.PI) / 2) * -1.0, Math.cos((i * Math.PI) / 2) * 1.0, 0);
    ring.add(spoke);
  }
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.2, 1.2), M.panel);
    p.position.set(s * 0.9, 0, 2.6);
    p.rotation.y = s * 0.2;
    g.add(p);
  }
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), M.nav);
  nav.position.set(0, 0, -2.6);
  g.add(nav);
  return g;
}


function orbit(rMin, rMax, maxInc) {
  const inc = rand(-maxInc, maxInc), node = rand(0, TAU);
  const u = new THREE.Vector3(Math.cos(node), 0, Math.sin(node));
  const v = new THREE.Vector3(-Math.sin(node) * Math.cos(inc), Math.sin(inc), Math.cos(node) * Math.cos(inc));
  const r = rand(rMin, rMax);
  return { u, v, r, ph: rand(0, TAU), w: (0.09 / Math.pow(r, 1.5)) * (Math.random() < 0.5 ? 1 : -1) };
}
function orbitPos(o, t, out) {
  const a = o.ph + t * o.w;
  return out.copy(o.u).multiplyScalar(Math.cos(a) * o.r).addScaledVector(o.v, Math.sin(a) * o.r);
}

const SCALE = 0.0065;
const N_SEG = 720;
const MAX_LASERS = 24, MAX_FIELD = 20, MAX_RINGS = 16, MAX_PLATFORMS = 8;

// Enveloppe d'un sursaut de puissance : montée brève, retombée plus lente.
const surge = (dt) => (dt < 0 ? 0 : dt < 0.06 ? dt / 0.06 : Math.exp(-(dt - 0.06) * 6));

// Couleur d'une longueur d'onde (même échelle que le réglage des lasers : 400 nm violet → 1000 nm infrarouge sombre).
function nmRGB(nm) {
  const st = [[400, [130, 60, 255]], [450, [60, 110, 255]], [495, [60, 230, 255]], [540, [80, 255, 120]], [585, [255, 240, 70]], [620, [255, 150, 50]], [680, [255, 50, 40]], [1000, [150, 20, 40]]];
  for (let i = 1; i < st.length; i++) if (nm <= st[i][0]) { const [a, ca] = st[i - 1], [b, cb] = st[i], k = (nm - a) / (b - a); return ca.map((v, j) => (v + (cb[j] - v) * k) / 255); }
  return [150 / 255, 20 / 255, 40 / 255];
}
function beamColors(hex) {
  const c = typeof hex === 'number' ? new THREE.Color(hex) : new THREE.Color().setRGB(...hex, THREE.SRGBColorSpace);
  return {
    core: c.clone().multiplyScalar(2.4).add(new THREE.Color(0.3, 0.3, 0.3)),
    halo: c.clone().multiplyScalar(0.16),
    flash: c.clone().multiplyScalar(2.0).add(new THREE.Color(0.6, 0.6, 0.6)),
    lens: c,
  };
}

export class Installations {
  // parent : groupe de la planète (non tourné) ; geo : tourne avec la surface ; tilt : plan équatorial.
  constructor(parent, geo, tilt, glowTex) {
    this.parent = parent;
    this.geo = geo;
    this.time = 0;
    this.pix = 0.001;
    this.glowTex = glowTex;
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    this.colorTier = -1;
    this.lens = M.lens.clone();

    // --- Lasers orbitaux ---
    this.lasers = [];
    for (let i = 0; i < MAX_LASERS; i++) {
      const model = laserStationModel();
      model.traverse((m) => { if (m.material === M.lens) m.material = this.lens; });
      model.scale.setScalar(SCALE);
      model.visible = false;
      parent.add(model);
      this.lasers.push({
        model, o: orbit(1.12, 1.3, 1.0),
        beam: this.makeBeam(parent, 0.0011), halo: this.makeBeam(parent, 0.0042),
        flash: this.makeSprite(parent), muzzle: this.makeSprite(parent),
        next: rand(0.5, 4), at: -10, ph: rand(0, TAU),
      });
    }
    // Tirs manuels (clics), toujours à la verticale du point visé.
    this.strikes = [];
    for (let i = 0; i < 6; i++) {
      this.strikes.push({ beam: this.makeBeam(parent, 0.0016), halo: this.makeBeam(parent, 0.006), flash: this.makeSprite(parent), until: 0 });
    }
    this.si = 0;

    // --- Pièges magnétiques : lignes du champ dipolaire, antiprotons guidés jusqu'aux pièges au sol ---
    this.field = [];
    const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false });
    const trapMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.45, 0.7, 1.8), transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < MAX_FIELD; i++) {
      // Comme sur une vraie planète, les lignes sortent de l'ovale auroral : leur pied est sur l'ovale,
      // et la forme dipolaire r = L cos²(lat) fixe leur altitude à l'équateur.
      const phi = i * 2.399963 + 0.3;                  // longitude (angle d'or)
      const lam0 = ovalLat(phi);                       // latitude du pied de la ligne
      const L = 1.0015 / Math.cos(lam0) ** 2;
      // st : déformation commune du champ (respiration + torsion), appliquée loin des pieds, qui restent ancrés.
      const st = { a: 0, s: 0 };
      const at = (lam, out = new THREE.Vector3()) => {
        const w = 1 - (lam / lam0) ** 2;
        const r = L * Math.cos(lam) ** 2 * (1 + st.a * w), ph = phi + st.s * w;
        return out.set(r * Math.cos(lam) * Math.cos(ph), r * Math.sin(lam), r * Math.cos(lam) * Math.sin(ph));
      };
      const pts = [];
      for (let k = 0; k <= 90; k++) pts.push(at(-lam0 + (2 * lam0 * k) / 90));
      // Ligne presque invisible au sommet, plus marquée près des pièges.
      const col = [];
      for (let k = 0; k <= 90; k++) { const q = 0.12 + 0.88 * Math.abs(k / 45 - 1) ** 2; col.push(0.25 * q, 0.42 * q, 1.1 * q); }
      const lg = new THREE.BufferGeometry().setFromPoints(pts);
      lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const line = new THREE.Line(lg, lineMat);
      line.visible = false;
      geo.add(line);
      // Un piège à chaque pied de la ligne : petit anneau posé au sol + lueur.
      const traps = [-1, 1].map((sg) => {
        const c = at(sg * lam0).normalize();
        const u = new THREE.Vector3().crossVectors(c, Y).normalize();
        const v = new THREE.Vector3().crossVectors(c, u);
        const rp = [];
        for (let k = 0; k < 24; k++) {
          const th = (k / 24) * TAU;
          rp.push(c.clone().multiplyScalar(1.0015).addScaledVector(u, Math.cos(th) * 0.012).addScaledVector(v, Math.sin(th) * 0.012));
        }
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rp), trapMat);
        ring.visible = false;
        geo.add(ring);
        const glow = this.makeSprite(geo, new THREE.Color(0.8, 1.3, 3.0));
        glow.position.copy(c).multiplyScalar(1.002);
        const pos = c.clone().multiplyScalar(1.0008), q = new THREE.Quaternion().setFromUnitVectors(Y, c);
        return { ring, glow, at: -10, pos, q };
      });
      const pulse = this.makeSprite(geo, new THREE.Color(1.0, 1.5, 3.2));
      this.field.push({ line, traps, pulse, at, st, phi, lam0, period: rand(3.5, 5.5), ph: rand(0, 10), last: -1 });
    }

    // --- Accélérateurs : anneaux au sol, deux paquets en sens contraire, collision au détecteur ---
    this.accel = [];
    const ringMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.3, 1.3), transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < MAX_RINGS; i++) {
      const lat = (Math.random() * 2 - 1) * 1.0, lon = rand(0, TAU);
      const c = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      const u = new THREE.Vector3().crossVectors(c, Y).normalize();
      const v = new THREE.Vector3().crossVectors(c, u);
      const a = rand(0.035, 0.085);
      const pt = (th, out = new THREE.Vector3()) => out.copy(c).multiplyScalar(Math.cos(a))
        .addScaledVector(u, Math.cos(th) * Math.sin(a)).addScaledVector(v, Math.sin(th) * Math.sin(a)).multiplyScalar(1.0015);
      const pts = [];
      for (let k = 0; k < 96; k++) pts.push(pt((k / 96) * TAU));
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
      line.visible = false;
      geo.add(line);
      const A = this.makeSprite(geo, new THREE.Color(1.6, 1.2, 3.0));
      const B = this.makeSprite(geo, new THREE.Color(1.6, 1.2, 3.0));
      const hit = this.makeSprite(geo, new THREE.Color(3.0, 2.2, 3.4));
      hit.position.copy(pt(0));
      // Le détecteur, posé au point de collision, sa ligne d'aimants dans l'axe de l'anneau.
      const haut = pt(0).normalize(), axe = v.clone().projectOnPlane(haut).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axe, haut, new THREE.Vector3().crossVectors(axe, haut)));
      const pos = haut.clone().multiplyScalar(1.0006);
      this.accel.push({ line, A, B, hit, pt, q, pos, w: rand(2.2, 3.4), ph: rand(0, TAU) });
    }
    // Anneaux orbitaux (paliers III et V des accélérateurs).
    this.rings = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.22 + i * 0.05, 0.0016, 6, 512), M.hull));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.22 + i * 0.05, 0.0006, 4, 512), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.6, 2.0) })));
      g.rotation.x = Math.PI / 2;
      if (i === 1) g.rotation.y = 0.45;
      g.visible = false;
      tilt.add(g);
      this.rings.push(g);
    }

    // --- Extraction du vide : plateformes au cœur pulsant, éclairs de création de paires ---
    this.platforms = [];
    for (let i = 0; i < MAX_PLATFORMS; i++) {
      const model = factoryModel();
      model.scale.setScalar(SCALE * 1.9);
      model.visible = false;
      parent.add(model);
      this.platforms.push({ model, o: orbit(1.65, 2.05, 0.5), core: this.makeSprite(parent, new THREE.Color(2.6, 0.9, 2.2)),
        next: rand(0.5, 3), at: -10 });
    }
    this.flottes();
  }

  // Vrais modèles (l'ancien dessin reste tant qu'ils ne sont pas chargés).
  flottes() {
    this.F = {
      laser: new Flotte(this.parent, 'station_laser', MAX_LASERS, { echelle: 0.0022, base: Y_VERS_Z, taille: 22 }),
      vide: new Flotte(this.parent, 'extracteur_vide', MAX_PLATFORMS, { echelle: 0.0034, base: Y_VERS_Z, taille: 20 }),
      piege: new Flotte(this.geo, 'piege_magnetique', MAX_FIELD * 2, { echelle: 0.0024, taille: 11, mini: 4 }),
      detecteur: new Flotte(this.geo, 'accelerateur_detecteur', MAX_RINGS, { echelle: 0.0014, taille: 25, mini: 4 }),
    };
    // Anneaux orbitaux : un segment (aimants, bobines, rails) répété tout autour de la planète.
    this.arcs = this.rings.map((g, i) => {
      const r = 1.22 + i * 0.05, F = new Flotte(g, 'segment_accelerateur', N_SEG, { echelle: (TAU * r) / N_SEG / 2.2, detail: false, mini: 0 });
      return { F, r, g };
    });
  }
  arc(A, on) {
    if (on) A.F.demander();
    const vrai = on && A.F.pret && 0.0045 / this.pix > 1.2; // de loin, le tube fin suffit
    A.g.children[0].visible = A.g.children[1].visible = !vrai;
    if (vrai && !A.fait) { // les segments ne bougent pas dans leur anneau : posés une fois
      A.fait = true; A.F.debut(); const q = new THREE.Quaternion(), p = new THREE.Vector3();
      for (let k = 0; k < N_SEG; k++) { const a = (k / N_SEG) * TAU; p.set(Math.cos(a) * A.r, Math.sin(a) * A.r, 0); A.F.ajouter(p, q.setFromAxisAngle(Z, a)); }
      A.F.fin();
    } else if (A.fait) for (const l of A.F.lots) l.im.visible = vrai;
  }

  makeBeam(parent, radius) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.radius = radius;
    m.userData.fade = 1;
    m.visible = false;
    parent.add(m);
    return m;
  }
  makeSprite(parent, color) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    if (color) s.material.color.copy(color);
    s.visible = false;
    parent.add(s);
    return s;
  }
  placeBeam(m, from, to) {
    const d = to.clone().sub(from);
    const len = d.length();
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(Y, d.divideScalar(len));
    m.scale.y = len;
    this.widen(m);
    m.visible = true;
  }
  // Épaisseur minimale à l'écran (sinon le faisceau devient pointillé de loin) ;
  // plus il est élargi, plus il est atténué pour garder la même luminosité.
  widen(m) {
    const r0 = m.userData.radius;
    const r = Math.max(r0, this.pix * (r0 > 0.003 ? 2.6 : 0.7));
    m.scale.x = m.scale.z = r;
    m.userData.fade = Math.min(1, Math.pow(r0 / r, 0.6));
  }

  // Les faisceaux prennent la couleur de la fréquence réglée sur le module Lasers.
  setColor(f) {
    const key = Math.round(f * 300);
    if (key === this.colorKey) return;
    this.colorKey = key;
    this.colors = beamColors(nmRGB(400 + (key / 300) * 600));
    this.lens.emissive.copy(this.colors.lens);
    for (const s of this.strikes) {
      s.beam.material.color.copy(this.colors.core);
      s.halo.material.color.copy(this.colors.halo);
      s.flash.material.color.copy(this.colors.flash);
    }
  }

  // Tir manuel vers un point de la surface (coordonnées monde), tiré à la verticale.
  strike(world) {
    const s = this.strikes[this.si++ % this.strikes.length];
    const n = this.parent.worldToLocal(world.clone()).normalize();
    s.from = n.clone().multiplyScalar(1.22);
    s.to = n.clone().multiplyScalar(1.0005);
    s.until = this.time + 0.3;
  }

  update(dt, counts, extra, worldCenter) {
    this.time += dt;
    const t = this.time;
    this.setColor(extra.lfreq ?? 0.5);
    if (extra.pix) this.pix = extra.pix;
    const C = this.colors, F3 = this.F, spin = this.time * 0.4;
    F3.laser.debut(); F3.vide.debut({ anneau: tour(0, 1, 0, spin) }); F3.piege.debut(); F3.detecteur.debut();
    const v = new THREE.Vector3(), w = new THREE.Vector3();

    // Lasers : la station vise le centre de la planète, le faisceau part de l'émetteur et tombe à la verticale.
    const nL = counts.laser > 0 ? Math.min(MAX_LASERS, 1 + Math.floor(counts.laser / 4)) : 0;
    this.lasers.forEach((L, i) => {
      const on = i < nL;
      L.model.visible = L.beam.visible = L.halo.visible = L.flash.visible = L.muzzle.visible = on;
      if (!on) return;
      orbitPos(L.o, t, L.model.position);
      L.model.lookAt(worldCenter);
      L.model.visible = !F3.laser.pret; F3.laser.ajouter(L.model.position, L.model.quaternion);
      const p = L.model.position;
      const down = v.copy(p).normalize().negate();
      const from = w.copy(p).addScaledVector(down, F3.laser.pret ? 0.0022 * 7.4 : SCALE * 1.5);
      const to = down.clone().multiplyScalar(-1.0005);
      if (t >= L.next) { L.at = t; L.next = t + rand(2, 4); }
      const e = surge(t - L.at);
      const k = 0.88 + 0.12 * Math.sin(t * 23 + L.ph) * Math.sin(t * 7.3 + L.ph * 2);
      this.placeBeam(L.beam, from, to);
      this.placeBeam(L.halo, from, to);
      L.beam.scale.x = L.beam.scale.z *= 1 + 1.4 * e;
      L.halo.scale.x = L.halo.scale.z *= 1 + 1.8 * e;
      L.beam.material.color.copy(C.core).multiplyScalar(1 + 1.6 * e);
      L.halo.material.color.copy(C.halo).multiplyScalar(1 + 2.5 * e);
      L.beam.material.opacity = k * L.beam.userData.fade;
      L.halo.material.opacity = k * 0.9 * L.halo.userData.fade;
      L.flash.material.color.copy(C.flash);
      L.flash.position.copy(to);
      L.flash.scale.setScalar(0.028 * (0.9 + 0.15 * k) * (1 + 2.2 * e));
      L.flash.material.opacity = Math.min(1, 0.75 + e);
      L.muzzle.material.color.copy(C.flash);
      L.muzzle.position.copy(from);
      L.muzzle.scale.setScalar(0.008 * (1 + 3 * e));
      L.muzzle.material.opacity = 0.5 + 0.5 * e;
    });
    for (const s of this.strikes) {
      if (s.to && t < s.until) {
        const k = Math.sin(((s.until - t) / 0.3) * Math.PI);
        this.placeBeam(s.beam, s.from, s.to);
        this.placeBeam(s.halo, s.from, s.to);
        s.beam.material.opacity = k * s.beam.userData.fade;
        s.halo.material.opacity = k * s.halo.userData.fade;
        s.flash.position.copy(s.to);
        s.flash.scale.setScalar(0.055 * (0.5 + k));
        s.flash.material.opacity = k;
        s.flash.visible = true;
      } else {
        s.beam.visible = s.halo.visible = s.flash.visible = false;
      }
    }

    // Pièges : chaque antiproton part du sommet de la ligne de champ et accélère jusqu'au piège.
    const nF = counts.magneto > 0 ? Math.min(MAX_FIELD, 3 + Math.floor(counts.magneto / 3)) : 0;
    this.field.forEach((F, i) => {
      const on = i < nF;
      F.line.visible = F.pulse.visible = on;
      F.traps.forEach((T) => { T.ring.visible = on && !F3.piege.pret; T.glow.visible = on; });
      if (!on) return;
      for (const T of F.traps) F3.piege.ajouter(T.pos, T.q);
      // Mouvement d'ensemble du champ, sans hasard : toute la magnétosphère respire au même rythme,
      // une onde de compression fait le tour de la planète, et les lignes se tordent toutes ensemble.
      F.st.a = 0.035 * Math.sin(t * 0.42) + 0.022 * Math.sin(t * 0.7 - F.phi);
      F.st.s = 0.03 * Math.sin(t * 0.31 + 0.8);
      const P = F.line.geometry.attributes.position;
      for (let k = 0; k <= 90; k++) { F.at(-F.lam0 + (2 * F.lam0 * k) / 90, v); P.setXYZ(k, v.x, v.y, v.z); }
      P.needsUpdate = true;
      const cyc = (t + F.ph) / F.period;
      const n = Math.floor(cyc), f = cyc - n;
      const sg = n % 2 ? 1 : -1;                         // alterne nord / sud
      F.at(sg * F.lam0 * Math.pow(f, 1.6), F.pulse.position);
      F.pulse.scale.setScalar(0.012 + 0.008 * f);
      F.pulse.material.opacity = Math.min(1, f * 6);
      if (n !== F.last) { if (F.last >= 0) F.traps[(n - 1) % 2 ? 1 : 0].at = t; F.last = n; }
      F.traps.forEach((T) => {
        const e = surge(t - T.at);
        T.glow.scale.setScalar(0.014 * (1 + 2.5 * e));
        T.glow.material.opacity = 0.45 + 0.55 * e;
      });
    });

    // Accélérateurs au sol.
    const nA = counts.accel > 0 ? Math.min(MAX_RINGS, 1 + Math.floor(counts.accel / 4)) : 0;
    this.accel.forEach((R, i) => {
      const on = i < nA;
      R.line.visible = R.A.visible = R.B.visible = R.hit.visible = on;
      if (!on) return;
      F3.detecteur.ajouter(R.pos, R.q);
      const th = R.ph + t * R.w;
      R.pt(th, R.A.position);
      R.pt(-th, R.B.position);
      R.A.scale.setScalar(0.016);
      R.B.scale.setScalar(0.016);
      const meet = Math.pow(Math.max(0, Math.cos(th)), 60);
      R.hit.scale.setScalar(0.006 + 0.03 * meet);
      R.hit.material.opacity = 0.35 + 0.65 * meet;
    });
    const at = extra.accelTier || 0;
    this.rings[0].visible = at >= 3;
    this.rings[1].visible = at >= 5;
    this.arcs.forEach((A, i) => this.arc(A, this.rings[i].visible));

    // Plateformes du vide.
    const nP = counts.vide > 0 ? Math.min(MAX_PLATFORMS, 1 + Math.floor(counts.vide / 10)) : 0;
    this.platforms.forEach((F, i) => {
      F.model.visible = F.core.visible = i < nP;
      if (i >= nP) return;
      orbitPos(F.o, t, F.model.position);
      F.model.lookAt(worldCenter);
      F3.vide.ajouter(F.model.position, F.model.quaternion); F.model.visible = !F3.vide.pret;
      F.model.children.forEach((c) => { if (c.userData.spin) c.rotation.z += dt * 0.4; });
      if (t >= F.next) { F.at = t; F.next = t + rand(1.5, 3.5); }
      const e = surge(t - F.at);
      F.core.position.copy(F.model.position);
      F.core.scale.setScalar(0.026 * (0.85 + 0.15 * Math.sin(t * 3 + i)) * (1 + 3 * e));
      F.core.material.opacity = 0.7 + 0.3 * e;
    });
    for (const n in F3) F3[n].fin();
  }
}
