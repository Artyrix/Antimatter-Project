// Sondes du système, comme de vraies petites entités : elles quittent leur quai, accélèrent moteur allumé,
// filent sur leur lancée, se retournent et freinent pour arriver doucement, puis travaillent sur place
// (forage autour d'un astéroïde, assemblage d'une tuile à l'autre). Chaque sonde a son couloir : son arc
// a sa propre hauteur et son propre écart, deux trajets ne se superposent pas.
import * as THREE from 'three';

const MAX = 48, TRAIL = 22;
const ACC = 0.22; // part du trajet passée à accélérer (et autant à freiner)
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
// Silhouette vue de dessus (nez vers le haut) : corps, deux ailes de panneaux, la tuyère en bas.
const BODY = tex((x, S) => {
  x.translate(S / 2, S / 2);
  x.fillStyle = '#d9dee8'; x.fillRect(-5, -14, 10, 24);          // corps
  x.fillStyle = '#ffffff'; x.fillRect(-3, -18, 6, 5);            // nez
  x.fillStyle = '#4a6a96'; x.fillRect(-20, -6, 13, 9); x.fillRect(7, -6, 13, 9); // panneaux
  x.fillStyle = '#9aa4b4'; x.fillRect(-7, -3, 2, 3); x.fillRect(5, -3, 2, 3);    // bras
  x.fillStyle = '#6b7384'; x.fillRect(-4, 10, 8, 5);             // tuyère
});
const GLOW = tex((x, S) => {
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
});
const COL = { explo: new THREE.Color('#8fd8e8'), mine: new THREE.Color('#e6cf9e'), dyson: new THREE.Color('#ffe08c') };
const FLAME = new THREE.Color('#9fd0ff');

export class ProbeFlights {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.items = [];
    for (let i = 0; i < MAX; i++) {
      const body = new THREE.Sprite(new THREE.SpriteMaterial({ map: BODY, transparent: true, depthWrite: false }));
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: FLAME, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const pos = new Float32Array(TRAIL * 3), col = new Float32Array(TRAIL * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const trail = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      trail.frustumCulled = false;
      body.visible = flame.visible = trail.visible = false;
      this.group.add(trail, flame, body); this.items.push({ body, flame, trail });
    }
  }
  // Courbe du couloir (cubique) : elle s'écarte de la ligne droite d'un côté et en hauteur, selon le numéro de la sonde.
  curve(f, s, out) {
    const A = f.from, B = f.to, d = A.distanceTo(B);
    const L = f.lane || 0, sg = L % 2 ? 1 : -1, k = 1 + (Math.floor(L / 2) % 6);
    vS.subVectors(B, A).cross(UPV); if (vS.lengthSq() < 1e-6) vS.set(1, 0, 0); vS.normalize();
    const lift = d * (0.05 + 0.03 * k) * sg, side = d * 0.025 * k * ((L % 3) - 1);
    v1.lerpVectors(A, B, 0.3).addScaledVector(vS, side); v1.y += lift;
    v2.lerpVectors(A, B, 0.7).addScaledVector(vS, side); v2.y += lift;
    const q = 1 - s;
    return out.copy(A).multiplyScalar(q * q * q).addScaledVector(v1, 3 * q * q * s).addScaledVector(v2, 3 * q * s * s).addScaledVector(B, s * s * s);
  }
  // Position à l'instant u du trajet (aller : quai → cible ; retour : cible → quai).
  at(f, u, out) { const s = ease(u); return this.curve(f, f.back ? 1 - s : s, out); }
  // flights : [{ k, lane, p (0 → 1, temps écoulé du trajet), back, hold, dock, from, to }] ; pixel(p) : taille d'un pixel à p.
  update(flights, pixel, visible, time, camera, W, H) {
    for (let i = 0; i < MAX; i++) {
      const it = this.items[i], f = flights[i];
      if (!visible || !f) { it.body.visible = it.flame.visible = it.trail.visible = false; continue; }
      const c = COL[f.k] || COL.explo;
      const u = THREE.MathUtils.clamp(f.back ? 1 - f.p : f.p, 0, 1); // temps écoulé du trajet en cours
      let th = 0;
      if (f.dock) it.body.position.copy(f.from);
      else if (f.hold) {
        // Au travail : petit tour autour du point (forage) ou suivi du point de travail (assemblage, déjà mobile).
        it.body.position.copy(f.to);
        if (f.k === 'mine') { const a = time * 1.3 + i, r = pixel(f.to) * 10; it.body.position.x += Math.cos(a) * r; it.body.position.z += Math.sin(a) * r; }
      } else { this.at(f, u, it.body.position); th = thrust(u); }
      const px = pixel(it.body.position);
      it.body.scale.setScalar(px * (f.dock ? 9 : 13));
      it.body.material.color.copy(c).lerp(WHITE, 0.35);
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
        it.flame.position.copy(it.body.position).lerp(vA, Math.min(1, (px * 7) / Math.max(1e-6, vA.distanceTo(it.body.position))));
        it.flame.scale.setScalar(px * (8 + 3 * Math.sin(time * 40 + i)));
        it.flame.material.opacity = 0.85;
      }
      // Traînée : les positions passées ; longue quand la sonde file, courte quand elle démarre ou freine.
      const pos = it.trail.geometry.attributes.position.array, col = it.trail.geometry.attributes.color.array;
      const moving = !f.hold && !f.dock;
      for (let k = 0; k < TRAIL; k++) {
        if (moving) this.at(f, Math.max(0, u - k * 0.012), vP); else vP.copy(it.body.position);
        pos[k * 3] = vP.x; pos[k * 3 + 1] = vP.y; pos[k * 3 + 2] = vP.z;
        const a = moving ? (1 - k / TRAIL) * 0.55 : 0; col[k * 3] = c.r * a; col[k * 3 + 1] = c.g * a; col[k * 3 + 2] = c.b * a;
      }
      it.trail.geometry.attributes.position.needsUpdate = it.trail.geometry.attributes.color.needsUpdate = true;
      it.body.visible = true; it.trail.visible = moving;
    }
  }
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), vS = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vP = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color('#ffffff');
