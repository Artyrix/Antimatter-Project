// Sondes du système, comme de vraies petites entités : elles quittent leur quai, accélèrent moteur allumé,
// filent sur leur lancée, se retournent et freinent pour arriver doucement, puis travaillent sur place
// (forage autour d'un astéroïde, assemblage d'une tuile à l'autre). Chaque sonde a son couloir : son arc
// a sa propre hauteur et son propre écart, deux trajets ne se superposent pas.
import * as THREE from 'three';
import { Flotte, tour } from './modeles3d.js';

const MAX = 160, TRAIL = 8;
const ACC = 0.2; // part du trajet passée à accélérer (et autant à freiner)
const VMAX = 1 / (1 - ACC);

// Avancement réel selon le temps écoulé u (0 → 1) : accélération, croisière, freinage.
function ease(u) {
  if (u <= 0) return 0; if (u >= 1) return 1;
  if (u < ACC) return 0.5 * VMAX * u * u / ACC;
  if (u > 1 - ACC) return 1 - 0.5 * VMAX * (1 - u) * (1 - u) / ACC;
  return VMAX * (u - ACC / 2);
}
// Poussée : 1 en accélération, -1 au freinage (moteur tourné vers l'avant), 0 sur la lancée.
const thrust = (u) => (u < ACC ? 1 : u > 1 - ACC ? -1 : 0);

function tex(draw, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Niveau du son de soudure : sondes au travail près de la caméra (0 à 1).
// Silhouette vue de dessus (nez vers le haut) : corps, deux ailes de panneaux, la tuyère en bas.
const BODY = tex((x, S) => {
  x.translate(S / 2, S / 2);
  x.fillStyle = '#d9dee8'; x.fillRect(-5, -14, 10, 24);          // corps
  x.fillStyle = '#ffffff'; x.fillRect(-3, -18, 6, 5);            // nez
  x.fillStyle = '#b8bec8'; x.fillRect(-20, -6, 13, 9); x.fillRect(7, -6, 13, 9); // panneaux (teintés par le code couleur)
  x.fillStyle = '#9aa4b4'; x.fillRect(-7, -3, 2, 3); x.fillRect(5, -3, 2, 3);    // bras
  x.fillStyle = '#6b7384'; x.fillRect(-4, 10, 8, 5);             // tuyère
});
const GLOW = tex((x, S) => {
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
});
// Code couleur : exploration cyan, minage ambre, construction vert.
const COL = { explo: new THREE.Color('#8fd6e6'), mine: new THREE.Color('#d9a868'), dyson: new THREE.Color('#9fd68a') }; // teintes douces
const FLAME = new THREE.Color('#9fd0ff');

export class ProbeFlights {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.items = [];
    this.quai = new THREE.Vector3(); // centre du chantier spatial
    // Vrais modèles : dès qu'une sonde dépasse une dizaine de pixels, le modèle remplace la silhouette.
    const o = { echelle: LONG / 11, taille: 11, mini: 0 };
    this.flottes = { explo: new Flotte(this.group, 'sonde_exploration', 12, o), mine: new Flotte(this.group, 'sonde_minage', 110, o), dyson: new Flotte(this.group, 'sonde_construction', 60, o) };
    this.welds = []; // points en cours de soudure (pour le son)
    for (let i = 0; i < MAX; i++) {
      const body = new THREE.Sprite(new THREE.SpriteMaterial({ map: BODY, transparent: true, depthWrite: false }));
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: FLAME, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const pos = new Float32Array(TRAIL * 3), col = new Float32Array(TRAIL * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const trail = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      trail.frustumCulled = false;
      body.visible = flame.visible = trail.visible = false;
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const laser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#ffd9a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      laser.frustumCulled = false;
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#fff0c8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      laser.visible = spark.visible = false;
      this.group.add(trail, flame, body, laser, spark); this.items.push({ body, flame, trail, laser, spark });
    }
  }
  // Trajet presque droit : la ligne du quai à la cible, à peine décalée selon le couloir de la sonde (deux trajets ne se
  // superposent pas). Si la ligne passe trop près de l'étoile, elle se courbe autour (la distance à l'étoile glisse
  // d'un bout à l'autre) ; près d'une planète ou de la sphère, elle s'en écarte en douceur.
  curve(f, s, out) {
    const A = f.from, B = f.to;
    const L = f.lane || 0, sg = L % 2 ? 1 : -1, k = 1 + (Math.floor(L / 2) % 7);
    const d = Math.max(20, A.distanceTo(B)), bump = Math.sin(Math.PI * s);
    out.lerpVectors(A, B, s);
    // passage au plus près de l'étoile, sur la ligne droite
    vS.subVectors(B, A); const ll = vS.lengthSq();
    const tc = ll > 0 ? THREE.MathUtils.clamp(-A.dot(vS) / ll, 0, 1) : 0;
    const close = vP2.copy(A).addScaledVector(vS, tc).length();
    const Rs = this.obstacles && this.obstacles[0] ? this.obstacles[0].r : 0;
    const w2 = Rs ? 1 - THREE.MathUtils.smoothstep(close, Rs * 1.15, Rs * 1.9) : 0;
    if (w2 > 0) {
      const rA = A.length(), rB = B.length();
      dA.copy(A).divideScalar(rA || 1); dB.copy(B).divideScalar(rB || 1);
      const om = Math.acos(THREE.MathUtils.clamp(dA.dot(dB), -1, 1));
      if (om > 1e-4) {
        if (Math.PI - om < 1e-3) { vW.crossVectors(dA, UPV).normalize(); dB.copy(dA).negate().addScaledVector(vW, 1e-3).normalize(); }
        const so = Math.sin(om);
        vW.copy(dA).multiplyScalar(Math.sin((1 - s) * om) / so).addScaledVector(dB, Math.sin(s * om) / so).multiplyScalar(rA + (rB - rA) * s);
        out.lerp(vW, w2);
      }
    }
    // couloir de la sonde : un léger écart en hauteur et de côté, nul aux deux bouts
    vS.normalize(); vW.crossVectors(vS, UPV); if (vW.lengthSq() < 1e-6) vW.set(1, 0, 0); vW.normalize();
    out.y += bump * d * 0.007 * k * sg;
    out.addScaledVector(vW, bump * d * 0.005 * k * ((L % 3) - 1));
    // écart doux autour des obstacles (sans cassure) : jusqu'à 1,6 fois leur rayon
    const obs = this.obstacles;
    if (obs) for (let n = 0; n < obs.length; n++) {
      const o = obs[n], R2 = o.r * 1.6; vP2.subVectors(out, o.p); const l = vP2.length();
      if (l < R2) {
        // la cible est sur l'obstacle (une case de la sphère, une planète) : la sonde s'en approche à la fin du trajet
        let atB = o.p.distanceTo(B) < R2 ? 1 - THREE.MathUtils.smoothstep(s, 0.7, 1) : 1;
        if (o.p.distanceTo(A) < R2) atB *= THREE.MathUtils.smoothstep(s, 0, 0.3); // départ posé sur l'obstacle (d'une tuile à l'autre)
        if (atB <= 0) continue;
        if (l < 1e-6) vP2.set(0, 1, 0); else vP2.divideScalar(l);
        out.copy(o.p).addScaledVector(vP2, l + (atB * 0.625 * (R2 - l) * (R2 - l)) / R2);
      }
    }
    return out;
  }
  weldLevel(camera) {
    if (!this.welds.length) return 0;
    let dmin = Infinity; for (const w of this.welds) dmin = Math.min(dmin, camera.position.distanceTo(w));
    const near = THREE.MathUtils.clamp((140 - dmin) / 110, 0, 1);
    return near * Math.min(1, 0.4 + 0.2 * this.welds.length);
  }
  // Position à l'instant u du trajet (aller : quai → cible ; retour : cible → quai).
  at(f, u, out) { const s = ease(u); return this.curve(f, f.back ? 1 - s : s, out); }
  // flights : [{ k, lane, p (0 → 1, temps écoulé du trajet), back, hold, dock, from, to }] ; pixel(p) : taille d'un pixel à p.
  update(flights, pixel, visible, time, camera, W, H) {
    this.welds.length = 0;
    if (visible) this.poses(time);
    for (let i = 0; i < MAX; i++) {
      const it = this.items[i], f = flights[i];
      it.laser.visible = it.spark.visible = false;
      if (!visible || !f) { it.body.visible = it.flame.visible = it.trail.visible = false; continue; }
      const c = COL[f.k] || COL.explo;
      const u = THREE.MathUtils.clamp(f.back ? 1 - f.p : f.p, 0, 1); // temps écoulé du trajet en cours
      let th = 0; const flotte = this.flottes[f.k] || this.flottes.explo;
      if (f.dock) it.body.position.copy(f.from);
      else if (f.hold) {
        // Au travail : petit tour autour du point (forage) ou suivi du point de travail (assemblage, déjà mobile).
        it.body.position.copy(f.to);
        if (f.k === 'dyson') {
          // Soudure : la sonde se tient un peu au-dessus de la tuile et la soude au laser, par impulsions.
          it.body.position.multiplyScalar(1.045);
          const pulse = Math.sin(time * 7 + i * 1.7) > -0.35 ? 1 : 0;
          if (pulse) {
            vW.copy(f.to).multiplyScalar(0.997);
            const a = it.laser.geometry.attributes.position.array;
            a[0] = it.body.position.x; a[1] = it.body.position.y; a[2] = it.body.position.z; a[3] = vW.x; a[4] = vW.y; a[5] = vW.z;
            it.laser.geometry.attributes.position.needsUpdate = true;
            it.laser.material.color.set('#ffd9a0'); it.spark.material.color.set('#fff0c8');
            it.laser.material.opacity = 0.45 + 0.25 * Math.sin(time * 53 + i);
            it.spark.position.copy(vW);
            it.spark.scale.setScalar(pixel(vW) * (3.5 + 1.5 * Math.sin(time * 37 + i * 3)));
            it.laser.visible = it.spark.visible = true;
            this.welds.push(vW.clone());
          }
        }
        if (f.k === 'mine') {
          // Forage : la sonde tourne lentement autour du rocher et le découpe au laser.
          const a = time * 0.8 + i, r = Math.max(pixel(f.to) * 12, LONG * 1.5); it.body.position.x += Math.cos(a) * r; it.body.position.z += Math.sin(a) * r; it.body.position.y += r * 0.4;
          if (Math.sin(time * 5 + i * 2.3) > -0.5) {
            const la = it.laser.geometry.attributes.position.array;
            la[0] = it.body.position.x; la[1] = it.body.position.y; la[2] = it.body.position.z; la[3] = f.to.x; la[4] = f.to.y; la[5] = f.to.z;
            it.laser.geometry.attributes.position.needsUpdate = true;
            it.laser.material.color.set('#e0a060'); it.laser.material.opacity = 0.35 + 0.2 * Math.sin(time * 47 + i);
            it.spark.position.copy(f.to); it.spark.material.color.set('#ffd8a0');
            it.spark.scale.setScalar(pixel(f.to) * (3 + 1 * Math.sin(time * 31 + i)));
            it.laser.visible = it.spark.visible = true;
          }
        }
      } else { this.at(f, u, it.body.position); th = thrust(u); }
      const px = pixel(it.body.position);
      it.body.scale.setScalar(px * (f.dock ? 5 : 8));
      const vrai = visible && flotte.pret && LONG / px > SEUIL;
      if (f.dock && !vrai) { // à quai : rangées le long de la station, chacune à sa place
        const L = f.lane || 0; it.body.position.x += ((L % 14) - 6.5) * px * 5.5; it.body.position.y += (Math.floor(L / 14) - 5) * px * 5.5;
      }
      it.body.material.color.copy(c).lerp(WHITE, 0.12);
      // Cap à l'écran : le nez de la silhouette suit la direction du mouvement.
      if (!f.hold && !f.dock) {
        this.at(f, Math.min(1, u + 0.01), vA); this.at(f, Math.max(0, u - 0.01), vB);
        vA.project(camera); vB.project(camera);
        const dx = (vA.x - vB.x) * W, dy = (vA.y - vB.y) * H;
        if (dx * dx + dy * dy > 1e-6) it.body.material.rotation = Math.atan2(dy, dx) - Math.PI / 2;
      } else if (f.hold) it.body.material.rotation += 0.02;
      // Flamme : derrière la sonde quand elle accélère, devant quand elle freine.
      it.flame.visible = th !== 0;
      if (th) {
        this.at(f, THREE.MathUtils.clamp(u - 0.004 * th, 0, 1), vA);
        it.flame.position.copy(it.body.position).lerp(vA, Math.min(1, (px * 4) / Math.max(1e-6, vA.distanceTo(it.body.position))));
        it.flame.scale.setScalar(px * (4 + 1.5 * Math.sin(time * 40 + i)));
        it.flame.material.opacity = 0.5;
      }
      // Traînée : les positions passées ; longue quand la sonde file, courte quand elle démarre ou freine.
      const pos = it.trail.geometry.attributes.position.array, col = it.trail.geometry.attributes.color.array;
      const moving = !f.hold && !f.dock;
      if (vrai) this.modele(it, f, u, th, px, flotte, time, i);
      for (let k = 0; k < TRAIL; k++) {
        if (moving) this.at(f, Math.max(0, u - k * 0.006), vP); else vP.copy(it.body.position);
        pos[k * 3] = vP.x; pos[k * 3 + 1] = vP.y; pos[k * 3 + 2] = vP.z;
        const a = moving ? (1 - k / TRAIL) * 0.22 : 0; col[k * 3] = c.r * a; col[k * 3 + 1] = c.g * a; col[k * 3 + 2] = c.b * a;
      }
      it.trail.geometry.attributes.position.needsUpdate = it.trail.geometry.attributes.color.needsUpdate = true;
      it.body.visible = !vrai; it.trail.visible = moving;
    }
    if (visible) for (const k in this.flottes) this.flottes[k].fin();
  }
  // Parties mobiles : l'antenne de l'explorateur, les pinces du mineur, les bras du constructeur.
  poses(t) {
    const os = (w, ph, deg) => Math.sin(t * w + ph) * deg * Math.PI / 180;
    this.flottes.explo.debut({ plateforme: tour(0, 1, 0, os(0.5, 0, 28)) });
    const mine = {}; for (let k = 1; k < 4; k++) { mine[`pince${k}_1`] = tour(0, 0, 1, os(0.8, 1 + 2 * k, 9)); mine[`pince${k}_2`] = tour(0, 0, 1, os(0.8, 2 + 2 * k, 14)); }
    this.flottes.mine.debut(mine);
    const bras = {}; for (const [c, d] of [['G', 0], ['D', 2.4]]) [10, 16, 20].forEach((a, k) => { bras[`bras${c}_${k + 1}`] = tour(0, 0, 1, os(0.9, d + k + 1, a)); });
    this.flottes.dyson.debut(bras);
  }
  // Pose le modèle d'une sonde : nez dans le sens du trajet, retourné pour freiner ; tourné vers son travail sur place.
  modele(it, f, u, th, px, flotte, time, i) {
    const p = it.body.position;
    if (f.hold) vA.subVectors(f.to, p); // la tête laser ou les bras vers la cible
    else if (f.dock) vA.subVectors(p, this.quai).setY(0); // à l'attente, nez vers le large
    else { this.at(f, Math.min(1, u + 0.004), vA); this.at(f, Math.max(0, u - 0.004), vB); vA.sub(vB); }
    if (vA.lengthSq() < 1e-12) vA.set(0, 0, 1);
    qA.setFromUnitVectors(UPV, vA.normalize());
    if (!f.hold && !f.dock) {
      const k = THREE.MathUtils.smoothstep(u, 0.5, 0.56); // demi-tour en milieu de course, avant de freiner
      if (k > 0) { vW.set(1, 0, 0).applyQuaternion(qA); qA.premultiply(qB.setFromAxisAngle(vW, Math.PI * k)); }
      if (th) { // la flamme sort des moteurs
        vW.set(0, -1, 0).applyQuaternion(qA); it.flame.position.copy(p).addScaledVector(vW, LONG * 0.42);
        it.flame.scale.setScalar(Math.max(px * 4, LONG * 0.28) * (1 + 0.2 * Math.sin(time * 40 + i)));
      }
    }
    flotte.ajouter(p, qA);
  }
}
const LONG = 0.65, SEUIL = 11; // longueur d'une sonde ; taille à l'écran (px) à partir de laquelle on montre le modèle
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
const dA = new THREE.Vector3(), dB = new THREE.Vector3(), vP2 = new THREE.Vector3(), vW = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), vS = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vP = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color('#ffffff');
