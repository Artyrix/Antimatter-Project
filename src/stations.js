// Installations orbitales visibles autour de la planète : stations laser géostationnaires
// (faisceaux continus), plateformes d'extraction du vide, anneaux d'accélérateur. Modèles volontairement simples, faits de primitives.
import * as THREE from 'three';
import { LASER_COLORS } from './data.js';

const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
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

const STATION_SCALE = 0.0075;
const MAX_LASERS = 24, MAX_PLATFORMS = 8;
const GEO_R = 1.6; // orbite géostationnaire (rayons planétaires)
const Z = new THREE.Vector3(0, 0, 1);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// Couleurs du faisceau : cœur très lumineux (pour le bloom) et halo diffus.
function beamColors(hex) {
  const c = new THREE.Color(hex);
  return {
    core: c.clone().multiplyScalar(2.6).add(new THREE.Color(0.35, 0.35, 0.35)),
    halo: c.clone().multiplyScalar(0.16),
    flash: c.clone().multiplyScalar(2.2).add(new THREE.Color(0.6, 0.6, 0.6)),
    lens: c,
  };
}

export class Installations {
  // parent : groupe de la planète (pour les plateformes en orbite inclinée) ;
  // geo : groupe qui tourne avec la surface (stations géostationnaires et leurs cibles fixes).
  constructor(parent, geo, glowTex) {
    this.parent = parent;
    this.geo = geo;
    this.time = 0;
    this.lasers = [];
    this.platforms = [];
    this.strikes = [];
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    this.glowTex = glowTex;
    this.colorTier = -1;
    this.pix = 0.001; // taille d'un pixel à la distance de la caméra
    this.lens = M.lens.clone();
    for (let i = 0; i < MAX_LASERS; i++) {
      const model = laserStationModel();
      model.traverse((m) => { if (m.material === M.lens) m.material = this.lens; });
      model.scale.setScalar(STATION_SCALE);
      // Longitudes réparties au nombre d'or : les premières stations sont bien espacées.
      const lon = i * GOLDEN * 2;
      const pos = new THREE.Vector3(Math.cos(lon), 0, Math.sin(lon)).multiplyScalar(GEO_R);
      model.position.copy(pos);
      model.quaternion.setFromUnitVectors(Z, pos.clone().negate().normalize());
      model.visible = false;
      geo.add(model);
      // Cible fixe au sol, un peu décalée en latitude et en longitude.
      const lat = (((i * 0.618034) % 1) - 0.5) * 0.85;
      const tl = lon + rand(-0.12, 0.12);
      const target = new THREE.Vector3(Math.cos(tl) * Math.cos(lat), Math.sin(lat), Math.sin(tl) * Math.cos(lat)).multiplyScalar(1.0005);
      const from = pos.clone().addScaledVector(target.clone().sub(pos).normalize(), 0.012);
      const beam = this.makeBeam(geo, 0.0012);
      const halo = this.makeBeam(geo, 0.0045);
      const flash = this.makeFlash(geo);
      this.placeBeam(beam, from, target, 1);
      this.placeBeam(halo, from, target, 1);
      flash.position.copy(target);
      this.lasers.push({ model, beam, halo, flash, pos, ph: rand(0, TAU) });
    }
    for (let i = 0; i < MAX_PLATFORMS; i++) {
      const model = factoryModel();
      model.scale.setScalar(STATION_SCALE * 1.8);
      model.visible = false;
      parent.add(model);
      this.platforms.push({ model, o: orbit(1.85, 2.3, 0.5) });
    }
    // Anneaux d'accélérateur en orbite basse (améliorations des accélérateurs).
    this.rings = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.22 + i * 0.05, 0.0016, 6, 512), M.hull));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.22 + i * 0.05, 0.0006, 4, 512), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.6, 2.0) })));
      g.rotation.x = Math.PI / 2;
      if (i === 1) g.rotation.y = 0.45;
      g.visible = false;
      this.rings.push(g);
    }
    // Tirs manuels (clics).
    for (let i = 0; i < 6; i++) {
      this.strikes.push({ beam: this.makeBeam(geo, 0.0016), halo: this.makeBeam(geo, 0.006), flash: this.makeFlash(geo), until: 0 });
    }
    this.si = 0;
  }

  attachRings(tiltGroup) { this.rings.forEach((g) => tiltGroup.add(g)); }

  makeBeam(parent, radius) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.radius = radius;
    m.visible = false;
    parent.add(m);
    return m;
  }
  makeFlash(parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.visible = false;
    parent.add(s);
    return s;
  }
  placeBeam(m, from, to, k) {
    const d = to.clone().sub(from);
    const len = d.length();
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(Y, d.divideScalar(len));
    m.scale.y = len;
    this.widen(m);
    m.material.opacity = k * m.userData.fade;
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

  setColor(tier) {
    if (tier === this.colorTier) return;
    this.colorTier = tier;
    const c = beamColors(LASER_COLORS[Math.min(tier, LASER_COLORS.length - 1)]);
    this.colors = c;
    this.lens.emissive.copy(c.lens);
    for (const L of [...this.lasers, ...this.strikes]) {
      L.beam.material.color.copy(c.core);
      L.halo.material.color.copy(c.halo);
      L.flash.material.color.copy(c.flash);
    }
  }

  // Tir manuel vers un point de la surface (coordonnées monde), depuis la station la plus proche.
  strike(world) {
    const s = this.strikes[this.si++ % this.strikes.length];
    const to = this.geo.worldToLocal(world.clone()).normalize().multiplyScalar(1.0005);
    let from = null, best = Infinity;
    for (const L of this.lasers) {
      if (!L.model.visible) continue;
      const d = L.pos.distanceToSquared(to);
      if (d < best) { best = d; from = L.pos; }
    }
    if (!from || best > 1.2) from = to.clone().normalize().multiplyScalar(GEO_R);
    s.from = from.clone().addScaledVector(to.clone().sub(from).normalize(), 0.012);
    s.to = to;
    s.until = this.time + 0.25;
  }

  update(dt, counts, extra, worldCenter) {
    this.time += dt;
    const t = this.time;
    this.setColor(extra.laserTier || 0);
    if (extra.pix) this.pix = extra.pix;
    const nL = counts.laser > 0 ? Math.min(MAX_LASERS, 1 + Math.floor(counts.laser / 4)) : 0;
    this.lasers.forEach((L, i) => {
      const on = i < nL;
      L.model.visible = L.beam.visible = L.halo.visible = L.flash.visible = on;
      if (!on) return;
      // Faisceau continu, avec un léger scintillement.
      const k = 0.85 + 0.15 * Math.sin(t * 23 + L.ph) * Math.sin(t * 7.3 + L.ph * 2);
      this.widen(L.beam);
      this.widen(L.halo);
      L.beam.material.opacity = k * L.beam.userData.fade;
      L.halo.material.opacity = k * 0.9 * L.halo.userData.fade;
      L.flash.material.opacity = 0.8 + 0.2 * k;
      L.flash.scale.setScalar(0.032 * (0.85 + 0.3 * k));
    });
    for (const s of this.strikes) {
      if (s.to && t < s.until) {
        const k = Math.sin(((s.until - t) / 0.25) * Math.PI);
        this.placeBeam(s.beam, s.from, s.to, k);
        this.placeBeam(s.halo, s.from, s.to, k);
        s.flash.position.copy(s.to);
        s.flash.scale.setScalar(0.055 * (0.5 + k));
        s.flash.material.opacity = k;
        s.flash.visible = true;
      } else {
        s.beam.visible = s.halo.visible = s.flash.visible = false;
      }
    }
    const nP = counts.vide > 0 ? Math.min(MAX_PLATFORMS, 1 + Math.floor(counts.vide / 10)) : 0;
    this.platforms.forEach((F, i) => {
      F.model.visible = i < nP;
      if (!F.model.visible) return;
      orbitPos(F.o, t, F.model.position);
      F.model.lookAt(worldCenter);
      F.model.children.forEach((c) => { if (c.userData.spin) c.rotation.z += dt * 0.4; });
    });
    const at = extra.accelTier || 0;
    this.rings[0].visible = at >= 3;
    this.rings[1].visible = at >= 5;
  }
}
