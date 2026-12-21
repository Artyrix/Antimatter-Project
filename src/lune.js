// Installations lunaires : collisionneur qui fait le tour de la Lune, catapulte électromagnétique
// et cargos qui font l'aller vers la planète (les échanges Lune → planète).
// La Lune n'a ni atmosphère ni champ magnétique : pas d'aurores, pas de pièges, mais le vide parfait.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_CAPS = 14;
const TAIL = 7;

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

    this.caps = [];
    for (let i = 0; i < MAX_CAPS; i++) {
      const parts = [...Array(TAIL).keys()].map((j) => this.sprite(home, new THREE.Color(2.6, 2.4, 2.0).multiplyScalar(1 - j / TAIL)));
      const flash = this.sprite(home, new THREE.Color(3.0, 2.0, 1.1));
      this.caps.push({ parts, flash, t0: -1, dur: 0, land: new THREE.Vector3(), landAt: -10 });
    }
    // Route de transfert : ligne pointillée entre le rail et la planète.
    this.routeLand = new THREE.Vector3();
    this.routeGeo = new THREE.BufferGeometry().setFromPoints(new Array(64).fill(0).map(() => new THREE.Vector3()));
    this.route = new THREE.Line(this.routeGeo, new THREE.LineDashedMaterial({ color: 0x9fd8ff, dashSize: 0.35, gapSize: 0.25,
      transparent: true, opacity: 0.35, depthWrite: false }));
    this.route.frustumCulled = false;
    this.route.visible = false;
    home.add(this.route);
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
    const t = this.time;
    c.t0 = t;
    c.dur = rand(6, 8);
    // Point d'arrivée : face de la planète tournée vers la Lune, avec un peu d'écart.
    const toMoon = this.toHome(new THREE.Vector3(), new THREE.Vector3()).normalize();
    c.land.copy(toMoon).add(new THREE.Vector3(rand(-0.6, 0.6), rand(-0.5, 0.5), rand(-0.6, 0.6))).normalize().multiplyScalar(1.015);
    this.launchAt = t;
  }

  // Courbe de Bézier : départ tangent au rail, arrivée à la planète.
  capPos(c, s, out) {
    const p0 = this.toHome(this.railEnd, new THREE.Vector3());
    const dirW = this.toHome(this.railEnd.clone().add(this.railDir), new THREE.Vector3()).sub(p0).normalize();
    const p2 = c.land;
    const p1 = p0.clone().lerp(p2, 0.35).addScaledVector(dirW, p0.distanceTo(p2) * 0.35);
    const u = 1 - s;
    return out.copy(p0).multiplyScalar(u * u).addScaledVector(p1, 2 * u * s).addScaledVector(p2, s * s);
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
      const toMoon = this.toHome(new THREE.Vector3(), new THREE.Vector3()).normalize();
      const fake = { land: this.routeLand.copy(toMoon).multiplyScalar(1.015) };
      const arr = this.routeGeo.attributes.position;
      for (let i = 0; i < 64; i++) { this.capPos(fake, i / 63, tmp); arr.setXYZ(i, tmp.x, tmp.y, tmp.z); }
      arr.needsUpdate = true;
      this.route.computeLineDistances();
      this.route.material.dashSize = Math.max(0.15, pix * 8);
      this.route.material.gapSize = Math.max(0.1, pix * 6);
    }
    if (nK > 0) {
      const interval = Math.max(0.5, 7 / Math.sqrt(nK)) / (1 + 0.25 * (tiers.catapulte || 0));
      if (t >= this.nextLaunch) {
        const c = this.caps.find((x) => x.t0 < 0);
        if (c) this.launch(c);
        this.nextLaunch = t + interval * rand(0.7, 1.3);
      }
      const e = Math.exp(-(t - this.launchAt) * 5);
      this.muzzle.scale.setScalar(Math.max(0.02, pix * 5) + 0.08 * e);
      this.muzzle.material.opacity = 0.4 + 0.6 * e;
    }
    for (const c of this.caps) {
      if (c.t0 >= 0) {
        const s = (t - c.t0) / c.dur;
        if (s >= 1) { c.t0 = -1; c.landAt = t; c.flash.position.copy(c.land); }
        else {
          c.parts.forEach((p, j) => {
            const sj = Math.max(0, s - j * 0.006);
            this.capPos(c, sj, p.position);
            p.scale.setScalar(Math.max(0.03, pix * (j ? 3 : 5)) * (1 - j / (TAIL + 2)));
            p.material.opacity = 1 - j / TAIL;
            p.visible = true;
          });
        }
      }
      if (c.t0 < 0) c.parts.forEach((p) => { p.visible = false; });
      // Entrée atmosphérique : lueur brève à l'arrivée.
      const f = t - c.landAt;
      c.flash.visible = f < 0.8;
      if (c.flash.visible) {
        c.flash.scale.setScalar(Math.max(0.04, pix * 7) * (1 + f * 2));
        c.flash.material.opacity = 1 - f / 0.8;
      }
    }
  }
}
