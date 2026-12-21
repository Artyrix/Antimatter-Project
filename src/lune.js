// Installations lunaires : collisionneur qui fait le tour de la Lune, catapulte électromagnétique
// et cargos qui font l'aller vers la planète (les échanges Lune → planète).
// La Lune n'a ni atmosphère ni champ magnétique : pas d'aurores, pas de pièges, mais le vide parfait.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_CAPS = 48;
const ROUTE_N = 160;
const TRANSFER = 55; // durée du transfert Lune → planète (s), proche de la demi-période de Hohmann

export class LunarWorks {
  constructor(moon, moonR, home, glowTex) {
    this.moon = moon;
    this.home = home;
    this.R = moonR;
    this.glowTex = glowTex;
    this.time = 0;

    // --- Collisionneur : anneau équatorial (et anneau polaire au palier V) ---
    this.rings = [];
    const ringMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.3, 1.1, 0.6), transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 2; k++) {
      const pts = [];
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * TAU;
        pts.push(k === 0
          ? new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(moonR * 1.004)
          : new THREE.Vector3(0, Math.cos(a), Math.sin(a)).multiplyScalar(moonR * 1.004));
      }
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
      line.visible = false;
      moon.add(line);
      const A = this.sprite(moon, new THREE.Color(2.4, 2.0, 1.2));
      const B = this.sprite(moon, new THREE.Color(2.4, 2.0, 1.2));
      const hit = this.sprite(moon, new THREE.Color(3.2, 2.6, 1.6));
      this.rings.push({ line, A, B, hit, polar: k === 1 });
    }

    // --- Catapulte : rail sur la face visible, orienté dans le sens de l'orbite ---
    const railGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1, 0, -0.5).normalize().multiplyScalar(moonR * 1.003),
      new THREE.Vector3(-1, 0, 0.35).normalize().multiplyScalar(moonR * 1.003),
    ]);
    this.rail = new THREE.Line(railGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.7, 2.2), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    this.rail.visible = false;
    moon.add(this.rail);
    this.railEnd = new THREE.Vector3(-1, 0, 0.35).normalize().multiplyScalar(moonR * 1.02);
    this.railDir = new THREE.Vector3(0.35, 0, 1).normalize();
    this.muzzle = this.sprite(moon, new THREE.Color(2.2, 2.3, 2.8));
    this.muzzle.position.copy(this.railEnd);

    // Cargos : un simple point lumineux qui glisse le long de la route, comme les impulsions des lignes de champ.
    this.caps = [];
    for (let i = 0; i < MAX_CAPS; i++) {
      const dot = this.sprite(home, new THREE.Color(4.5, 5.0, 6.0));
      const flash = this.sprite(home, new THREE.Color(3.0, 2.0, 1.1));
      this.caps.push({ dot, flash, t0: -1, landAt: -10 });
    }
    // Route de transfert : demi-ellipse de Hohmann, apogée à la Lune, périgée au ras de la planète,
    // parcourue dans le sens inverse de l'orbite lunaire (le cargo freine pour tomber vers la planète).
    this.routeGeo = new THREE.BufferGeometry().setFromPoints(new Array(ROUTE_N).fill(0).map(() => new THREE.Vector3()));
    this.route = new THREE.Line(this.routeGeo, new THREE.LineDashedMaterial({ color: 0x9fd8ff, dashSize: 0.35, gapSize: 0.25,
      transparent: true, opacity: 0.3, depthWrite: false }));
    this.route.frustumCulled = false;
    this.route.visible = false;
    home.add(this.route);
    this.ell = { a: 1, e: 0, P: new THREE.Vector3(), Q: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0) };
    this.prevMoon = null;
    this.nextLaunch = 2;
    this.launchAt = -10;
  }

  sprite(parent, color) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true }));
    s.visible = false;
    parent.add(s);
    return s;
  }

  // Position (repère de la planète) d'un point donné dans le repère de la Lune.
  toHome(v, out) {
    return this.home.worldToLocal(this.moon.localToWorld(out.copy(v)));
  }

  launch(c) {
    c.t0 = this.time;
    this.launchAt = this.time;
  }

  // Met à jour l'ellipse de transfert à partir de la position actuelle de la Lune.
  updateEllipse() {
    const m = this.toHome(new THREE.Vector3(), new THREE.Vector3());
    const E = this.ell;
    if (this.prevMoon && this.prevMoon.distanceToSquared(m) > 1e-10) {
      const n = new THREE.Vector3().crossVectors(this.prevMoon, m);
      if (n.lengthSq() > 1e-12) E.n.copy(n.normalize());
    }
    this.prevMoon = m.clone();
    const ra = m.length(), rp = 1.02;
    E.a = (ra + rp) / 2;
    E.e = (ra - rp) / (ra + rp);
    E.P.copy(m).normalize().negate();                 // direction du périgée (à l'opposé de la Lune)
    E.Q.crossVectors(E.n, m).normalize();             // sens du mouvement de la Lune
  }

  // Position sur l'ellipse pour une anomalie vraie nu (pi : Lune, 2 pi : planète).
  ellPos(nu, out) {
    const E = this.ell;
    const r = (E.a * (1 - E.e * E.e)) / (1 + E.e * Math.cos(nu));
    return out.copy(E.P).multiplyScalar(r * Math.cos(nu)).addScaledVector(E.Q, r * Math.sin(nu));
  }

  // Loi horaire de Kepler : lent près de la Lune, très rapide en plongeant vers la planète.
  nuAt(s) {
    const e = this.ell.e;
    const M = Math.PI * (1 + s);
    let Ea = M;
    for (let i = 0; i < 12; i++) Ea -= (Ea - e * Math.sin(Ea) - M) / (1 - e * Math.cos(Ea));
    return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(Ea / 2), Math.sqrt(1 - e) * Math.cos(Ea / 2));
  }

  // pix : taille d'un pixel à la distance de la caméra (pour garder les lueurs visibles de loin).
  update(dt, counts, tiers, pix = 0.001) {
    this.time += dt;
    const tmp = new THREE.Vector3();
    const t = this.time;

    // Collisionneur.
    const nC = counts.collune || 0;
    this.rings.forEach((R, k) => {
      const on = nC > 0 && (!R.polar || (tiers.collune || 0) >= 5);
      R.line.visible = R.A.visible = R.B.visible = R.hit.visible = on;
      if (!on) return;
      R.line.material.opacity = 0.45 + 0.4 * (1 - Math.exp(-nC / 30));
      const th = t * (1.6 + k * 0.4);
      const at = (a, o) => (R.polar ? o.set(0, Math.cos(a), Math.sin(a)) : o.set(Math.cos(a), 0, Math.sin(a))).multiplyScalar(this.R * 1.006);
      at(th, R.A.position);
      at(-th, R.B.position);
      R.A.scale.setScalar(Math.max(0.022, pix * 5));
      R.B.scale.setScalar(Math.max(0.022, pix * 5));
      at(0, R.hit.position);
      const meet = Math.pow(Math.max(0, Math.cos(th)), 50);
      R.hit.scale.setScalar(0.015 + 0.07 * meet);
      R.hit.material.opacity = 0.3 + 0.7 * meet;
    });

    // Catapulte et cargos.
    const nK = counts.catapulte || 0;
    this.rail.visible = this.muzzle.visible = this.route.visible = nK > 0;
    if (nK > 0) {
      this.updateEllipse();
      const arr = this.routeGeo.attributes.position;
      for (let i = 0; i < ROUTE_N; i++) {
        this.ellPos(Math.PI * (1 + i / (ROUTE_N - 1)), tmp);
        arr.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      arr.needsUpdate = true;
      this.route.computeLineDistances();
      this.route.material.dashSize = Math.max(0.12, pix * 8);
      this.route.material.gapSize = Math.max(0.1, pix * 7);

      const interval = Math.max(2.5, 20 / Math.sqrt(nK)) / (1 + 0.25 * (tiers.catapulte || 0));
      if (t >= this.nextLaunch) {
        const c = this.caps.find((x) => x.t0 < 0);
        if (c) this.launch(c);
        this.nextLaunch = t + interval * rand(0.8, 1.2);
      }
      const e = Math.exp(-(t - this.launchAt) * 4);
      this.muzzle.scale.setScalar(Math.max(0.02, pix * 4) + 0.05 * e);
      this.muzzle.material.opacity = 0.35 + 0.65 * e;
    }
    for (const c of this.caps) {
      if (c.t0 >= 0) {
        const s = (t - c.t0) / TRANSFER;
        if (s >= 1 || nK === 0) {
          c.t0 = -1; c.dot.visible = false;
          if (nK > 0) { c.landAt = t; this.ellPos(2 * Math.PI, c.flash.position); }
        } else {
          this.ellPos(this.nuAt(s), c.dot.position);
          c.dot.scale.setScalar(Math.max(0.03, pix * 10));
          c.dot.material.opacity = Math.min(1, s * 40);
          c.dot.visible = true;
        }
      }
      // Arrivée : brève lueur d'entrée atmosphérique.
      const f = t - c.landAt;
      c.flash.visible = f < 0.8;
      if (c.flash.visible) {
        c.flash.scale.setScalar(Math.max(0.04, pix * 6) * (1 + f * 2));
        c.flash.material.opacity = 1 - f / 0.8;
      }
    }
  }
}
