// Installations orbitales visibles autour de la planète : stations laser (avec leurs tirs),
// usines d'antihydrogène, anneau du synchrotron. Modèles volontairement simples, faits de primitives.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const rand = (a, b) => a + Math.random() * (b - a);

const M = {
  hull: new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.6, roughness: 0.38 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.6 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x14213d, metalness: 0.4, roughness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1.0, roughness: 0.35 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x223322, emissive: 0x3cff6a, emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.2 }),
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

const STATION_SCALE = 0.0055;
const MAX_LASERS = 24, MAX_FACTORIES = 8;

export class Installations {
  constructor(parent, glowTex) {
    this.parent = parent;
    this.time = 0;
    this.lasers = [];
    this.factories = [];
    this.strikes = [];
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    this.beamGeo = beamGeo;
    this.glowTex = glowTex;
    for (let i = 0; i < MAX_LASERS; i++) {
      const model = laserStationModel();
      model.scale.setScalar(STATION_SCALE);
      model.visible = false;
      parent.add(model);
      const beam = this.makeBeam(0.0011, new THREE.Color(0.5, 3.0, 0.8));
      const halo = this.makeBeam(0.004, new THREE.Color(0.05, 0.35, 0.1));
      const flash = this.makeFlash();
      this.lasers.push({ model, beam, halo, flash, o: orbit(1.09, 1.2, 0.9), next: rand(0.5, 4), fireUntil: 0 });
    }
    for (let i = 0; i < MAX_FACTORIES; i++) {
      const model = factoryModel();
      model.scale.setScalar(STATION_SCALE * 2.2);
      model.visible = false;
      parent.add(model);
      this.factories.push({ model, o: orbit(1.45, 1.85, 0.5) });
    }
    // Synchrotron : anneau métallique fin, avec une ligne de faisceau à peine visible.
    this.sync = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.42 + i * 0.1, 0.0016, 6, 512), M.hull));
      const glow = new THREE.Mesh(new THREE.TorusGeometry(1.42 + i * 0.1, 0.0006, 4, 512), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.8, 1.6) }));
      g.add(glow);
      g.rotation.x = Math.PI / 2;
      if (i === 1) g.rotation.y = 0.45;
      g.visible = false;
      this.sync.push(g);
    }
    // Tirs déclenchés par les clics.
    for (let i = 0; i < 6; i++) {
      this.strikes.push({ beam: this.makeBeam(0.0013, new THREE.Color(0.5, 3.0, 0.8)), halo: this.makeBeam(0.005, new THREE.Color(0.05, 0.35, 0.1)), flash: this.makeFlash(), until: 0 });
    }
    this.si = 0;
  }

  attachSync(tiltGroup) { this.sync.forEach((g) => tiltGroup.add(g)); }

  makeBeam(radius, color) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.radius = radius;
    m.visible = false;
    this.parent.add(m);
    return m;
  }
  makeFlash() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(1.5, 3.0, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.visible = false;
    this.parent.add(s);
    return s;
  }
  placeBeam(m, from, to, k) {
    const d = to.clone().sub(from);
    const len = d.length();
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(Y, d.divideScalar(len));
    m.scale.set(m.userData.radius, len, m.userData.radius);
    m.material.opacity = k;
    m.visible = true;
  }

  // Tir laser vers un point de la surface (coordonnées locales au groupe de la planète).
  strike(local) {
    const s = this.strikes[this.si++ % this.strikes.length];
    const n = local.clone().normalize();
    const side = new THREE.Vector3().crossVectors(n, Y).normalize();
    s.from = n.clone().multiplyScalar(1.16).addScaledVector(side, rand(-0.08, 0.08));
    s.to = n.clone().multiplyScalar(1.0005);
    s.until = this.time + 0.22;
  }

  update(dt, counts, worldCenter) {
    this.time += dt;
    const t = this.time;
    const nL = counts.laser > 0 ? Math.min(MAX_LASERS, 1 + Math.floor(counts.laser / 4)) : 0;
    const rate = 1 + Math.log10(1 + counts.laser);
    const tmp = new THREE.Vector3();
    this.lasers.forEach((L, i) => {
      const on = i < nL;
      L.model.visible = on;
      if (!on) { L.beam.visible = L.halo.visible = L.flash.visible = false; return; }
      orbitPos(L.o, t, L.model.position);
      L.model.lookAt(tmp.copy(worldCenter));
      if (t >= L.next) { L.fireUntil = t + 0.2; L.next = t + rand(1.8, 5.5) / rate; }
      const firing = t < L.fireUntil;
      if (firing) {
        const k = Math.sin(((L.fireUntil - t) / 0.2) * Math.PI);
        const target = L.model.position.clone().normalize().multiplyScalar(1.0005);
        this.placeBeam(L.beam, L.model.position, target, k);
        this.placeBeam(L.halo, L.model.position, target, k);
        L.flash.position.copy(target);
        L.flash.scale.setScalar(0.035 * (0.6 + k));
        L.flash.material.opacity = k;
        L.flash.visible = true;
      } else {
        L.beam.visible = L.halo.visible = L.flash.visible = false;
      }
    });
    for (const s of this.strikes) {
      if (s.to && t < s.until) {
        const k = Math.sin(((s.until - t) / 0.22) * Math.PI);
        this.placeBeam(s.beam, s.from, s.to, k);
        this.placeBeam(s.halo, s.from, s.to, k);
        s.flash.position.copy(s.to);
        s.flash.scale.setScalar(0.05 * (0.5 + k));
        s.flash.material.opacity = k;
        s.flash.visible = true;
      } else {
        s.beam.visible = s.halo.visible = s.flash.visible = false;
      }
    }
    const nF = counts.forge > 0 ? Math.min(MAX_FACTORIES, 1 + Math.floor(counts.forge / 10)) : 0;
    this.factories.forEach((F, i) => {
      F.model.visible = i < nF;
      if (!F.model.visible) return;
      orbitPos(F.o, t, F.model.position);
      F.model.lookAt(worldCenter);
      F.model.children.forEach((c) => { if (c.userData.spin) c.rotation.z += dt * 0.4; });
    });
    this.sync[0].visible = counts.synchro >= 1;
    this.sync[1].visible = counts.synchro >= 25;
  }
}
