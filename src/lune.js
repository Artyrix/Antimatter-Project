// Installations lunaires : collisionneur qui fait le tour de la Lune, catapulte électromagnétique
// et cargos qui font l'aller vers la planète (les échanges Lune → planète).
// La Lune n'a ni atmosphère ni champ magnétique : pas d'aurores, pas de pièges, mais le vide parfait.
import * as THREE from 'three';
import { Flotte, Piece } from './modeles3d.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_ENTRIES = 8;
const ENTRY = 2.2; // durée d'une rentrée atmosphérique (s)

export class LunarWorks {
  constructor(moon, moonR, home, glowTex) {
    this.moon = moon;
    this.home = home;
    this.R = moonR;
    this.glowTex = glowTex;
    this.time = 0;

    // --- Collisionneur : anneau équatorial (et anneau polaire au palier V) ---
    this.rings = [];
    const ringMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.47, 0.28), transparent: true, opacity: 0.5,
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

    // Départs : la capsule quitte le rail et s'éloigne en s'estompant (repère de la Lune).
    this.deps = [];
    for (let i = 0; i < 6; i++) this.deps.push({ s: this.sprite(moon, new THREE.Color(2.4, 2.6, 3.2)), t0: -10 });
    // Arrivées : rentrées atmosphériques incandescentes sur la face de la planète tournée vers la Lune.
    this.entries = [];
    for (let i = 0; i < MAX_ENTRIES; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false }));
      line.frustumCulled = false;
      line.visible = false;
      home.add(line);
      const head = this.sprite(home, new THREE.Color(3.2, 1.9, 0.9));
      this.entries.push({ line, head, t0: -10, p0: new THREE.Vector3(), dir: new THREE.Vector3() });
    }
    // Vrais modèles posés sur le sol : détecteur au point de collision, catapulte au bout du rail, cargos au départ.
    const pose = (id, dir, axe, e, enfonce) => { // axe : la direction que suit la longueur (X) du modèle
      const p = new Piece(id, { echelle: e }), y = dir.clone().normalize(), x = axe.clone().projectOnPlane(y).normalize();
      p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
      p.position.copy(y).multiplyScalar(moonR * 1.001 - enfonce * e); p.visible = false; moon.add(p); return p;
    };
    this.detecteurs = [pose('collisionneur_lunaire', new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 0.0017, 0.2), pose('collisionneur_lunaire', new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), 0.0017, 0.2)];
    this.catapulte = pose('catapulte_lunaire', this.railEnd.clone().addScaledVector(this.railDir, -0.032), this.railDir, 0.0018, 0.6); // la bouche du rail au point de départ des cargos
    this.cargos = new Flotte(moon, 'cargo_lunaire', 6, { echelle: 0.0035, taille: 3.5, detail: false, mini: 3 });
    this.nextLaunch = 2;
    this.nextEntry = 8;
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

  // Une rentrée : départ à ~90 km d'altitude, trajectoire rasante qui plonge vers la surface.
  entry(c) {
    const toMoon = this.toHome(new THREE.Vector3(), new THREE.Vector3()).normalize();
    // Sur la face visible, plutôt du côté de la Lune.
    const n = toMoon.clone().multiplyScalar(0.5).add(this.cam || toMoon).add(new THREE.Vector3().randomDirection().multiplyScalar(0.6)).normalize();
    const tang = new THREE.Vector3().randomDirection().projectOnPlane(n).normalize();
    c.p0.copy(n).multiplyScalar(1.07);
    c.dir.copy(tang).multiplyScalar(0.9).addScaledVector(n, -0.42).normalize();
    c.t0 = this.time;
  }

  // pix : taille d'un pixel à la distance de la caméra (pour garder les lueurs visibles de loin).
  update(dt, counts, tiers, pix = 0.001, camWorld = null) {
    if (camWorld) this.cam = this.home.worldToLocal(camWorld.clone()).normalize();
    this.time += dt;
    const tmp = new THREE.Vector3();
    const t = this.time;

    // Collisionneur.
    const nC = counts.collune || 0;
    const pres = this.R / pix > 60; // Lune assez grande à l'écran pour voir ce qui est posé dessus
    const voir = (p, on) => { if (on) p.demander(); p.visible = on && p.pret; };
    voir(this.detecteurs[0], pres && nC > 0); voir(this.detecteurs[1], pres && nC > 0 && (tiers.collune || 0) >= 5);
    this.rings.forEach((R, k) => {
      const on = nC > 0 && (!R.polar || (tiers.collune || 0) >= 5);
      R.line.visible = R.A.visible = R.B.visible = R.hit.visible = on;
      if (!on) return;
      R.line.material.opacity = 0.22 + 0.25 * (1 - Math.exp(-nC / 30));
      const th = t * (1.6 + k * 0.4);
      const at = (a, o) => (R.polar ? o.set(0, Math.cos(a), Math.sin(a)) : o.set(Math.cos(a), 0, Math.sin(a))).multiplyScalar(this.R * 1.006);
      at(th, R.A.position);
      at(-th, R.B.position);
      R.A.scale.setScalar(Math.max(0.008, pix * 4));
      R.B.scale.setScalar(Math.max(0.008, pix * 4));
      at(0, R.hit.position);
      const meet = Math.pow(Math.max(0, Math.cos(th)), 50);
      R.hit.scale.setScalar(0.006 + 0.022 * meet);
      R.hit.material.opacity = 0.3 + 0.7 * meet;
    });

    // Catapulte : départs sur la Lune, rentrées sur la planète.
    const nK = counts.catapulte || 0;
    this.rail.visible = this.muzzle.visible = nK > 0; voir(this.catapulte, pres && nK > 0);
    this.catapulte.poser({ chariot: vC.set(1.2 - 30 * Math.max(0, 1 - (t - this.launchAt) / 1.5) ** 2 * (t - this.launchAt > 0.35 ? 1 : 0), 0, 0) });
    const interval = Math.max(2.5, 20 / Math.sqrt(Math.max(1, nK))) / (1 + 0.25 * (tiers.catapulte || 0));
    if (nK > 0) {
      if (t >= this.nextLaunch) {
        const d = this.deps.find((x) => t - x.t0 > 1.6);
        if (d) { d.t0 = t; this.launchAt = t; }
        this.nextLaunch = t + interval * rand(0.8, 1.2);
      }
      if (t >= this.nextEntry) {
        const c = this.entries.find((x) => t - x.t0 > ENTRY);
        if (c) this.entry(c);
        this.nextEntry = t + interval * rand(0.6, 1.4);
      }
      const e = Math.exp(-(t - this.launchAt) * 4);
      this.muzzle.scale.setScalar(Math.max(0.02, pix * 4) + 0.05 * e);
      this.muzzle.material.opacity = 0.35 + 0.65 * e;
    }
    if (nK > 0) this.cargos.debut();
    for (const d of this.deps) {
      const f = (t - d.t0) / 1.6;
      d.s.visible = nK > 0 && f < 1;
      if (!d.s.visible) continue;
      d.s.position.copy(this.railEnd).addScaledVector(this.railDir, this.R * 2.5 * f * f)
        .addScaledVector(this.railEnd, 1.5 * f * f);
      d.s.scale.setScalar(Math.max(0.015, pix * 5));
      d.s.material.opacity = 1 - f;
      vD.copy(this.railDir).multiplyScalar(this.R * 5 * f).addScaledVector(this.railEnd, 3 * f).normalize(); // il pointe là où il va
      this.cargos.ajouter(d.s.position, qC.setFromUnitVectors(vH, vD.lengthSq() > 0.5 ? vD : this.railDir));
    }
    if (nK > 0) this.cargos.fin();
    for (const c of this.entries) {
      const f = (t - c.t0) / ENTRY;
      const on = nK > 0 && f >= 0 && f < 1;
      c.line.visible = c.head.visible = on;
      if (!on) continue;
      // Échauffement progressif puis extinction en bas de l'atmosphère.
      const heat = Math.sin(Math.PI * Math.min(1, f * 1.15)) ** 0.7;
      const head = tmp.copy(c.p0).addScaledVector(c.dir, 0.16 * f);
      const tail = new THREE.Vector3().copy(c.p0).addScaledVector(c.dir, Math.max(0, 0.16 * f - 0.07));
      const P = c.line.geometry.attributes.position, C = c.line.geometry.attributes.color;
      P.setXYZ(0, tail.x, tail.y, tail.z); P.setXYZ(1, head.x, head.y, head.z);
      C.setXYZ(0, 0, 0, 0); C.setXYZ(1, 2.6 * heat, 1.4 * heat, 0.5 * heat);
      P.needsUpdate = C.needsUpdate = true;
      c.head.position.copy(head);
      c.head.scale.setScalar(Math.max(0.012, pix * 4) * (0.6 + heat));
      c.head.material.opacity = heat;
    }
  }
}
const vC = new THREE.Vector3(), vD = new THREE.Vector3(), vH = new THREE.Vector3(0, 1, 0), qC = new THREE.Quaternion();
