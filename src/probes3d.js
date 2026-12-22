// Sondes en vol, visibles sur la carte du système : un point lumineux et sa traînée.
// Chaque sonde a son couloir (hauteur et écart de son arc selon son numéro) : deux trajets ne se superposent jamais.
// Exploration : du chantier vers un monde ; minage : du chantier vers le secteur de la ceinture de son minerai ;
// construction : du chantier vers la case exacte de la sphère où elle assemble sa plaque.
import * as THREE from 'three';

const MAX = 40, TRAIL = 16, ROUTE = 32;
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const COL = { explo: new THREE.Color('#8fd8e8'), mine: new THREE.Color('#d8c39a'), dyson: new THREE.Color('#ffe08c') };

export class ProbeFlights {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const tex = glowTex();
    this.items = [];
    for (let i = 0; i < MAX; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const pos = new Float32Array(TRAIL * 3), col = new Float32Array(TRAIL * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ln.frustumCulled = false; sp.visible = ln.visible = false;
      // Le couloir entier, très discret : on voit où va chaque sonde, et que deux trajets ne se confondent pas.
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROUTE * 3), 3));
      const route = new THREE.Line(rg, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.18, depthWrite: false }));
      route.frustumCulled = false; route.visible = false;
      this.group.add(sp, ln, route); this.items.push({ sp, ln, route });
    }
  }
  // Point de l'arc à l'avancement p (0 → 1). Le couloir : un écart propre à la sonde, en hauteur et sur le côté.
  path(f, p, from, to, out) {
    const d = from.distanceTo(to);
    const mid = vM.copy(from).add(to).multiplyScalar(0.5);
    const side = vS.subVectors(to, from).cross(UPV).normalize();
    const L = f.lane || 0, sg = L % 2 ? 1 : -1, k = 1 + Math.floor(L / 2);
    mid.y += d * (0.06 + 0.035 * k) * sg;
    mid.addScaledVector(side, d * 0.03 * k * (L % 3 - 1));
    const q = 1 - p;
    return out.copy(from).multiplyScalar(q * q).addScaledVector(mid, 2 * q * p).addScaledVector(to, p * p);
  }
  // flights : [{ k, lane, p (0 au départ, 1 à l'arrivée), from, to (Vector3) }] ; pixel(p) : taille d'un pixel à p.
  update(flights, pixel, visible, time) {
    for (let i = 0; i < MAX; i++) {
      const it = this.items[i], f = flights[i];
      if (!visible || !f) { it.sp.visible = it.ln.visible = it.route.visible = false; continue; }
      const c = COL[f.k] || COL.explo;
      const p = THREE.MathUtils.clamp(f.p, 0, 1), dir = f.back ? -1 : 1;
      this.path(f, p, f.from, f.to, it.sp.position);
      // Sur place (forage, assemblage) : la sonde clignote doucement à son poste.
      const hold = f.hold ? 0.7 + 0.3 * Math.sin(time * 6 + i) : 1;
      it.sp.scale.setScalar(Math.max(0.6, pixel(it.sp.position) * 18) * hold);
      it.sp.material.color.copy(c);
      const pos = it.ln.geometry.attributes.position.array, col = it.ln.geometry.attributes.color.array;
      for (let k = 0; k < TRAIL; k++) {
        const pk = THREE.MathUtils.clamp(p - dir * k * 0.02, 0, 1);
        this.path(f, pk, f.from, f.to, vP); pos[k * 3] = vP.x; pos[k * 3 + 1] = vP.y; pos[k * 3 + 2] = vP.z;
        const a = f.hold ? 0 : (1 - k / TRAIL) * 0.8; col[k * 3] = c.r * a; col[k * 3 + 1] = c.g * a; col[k * 3 + 2] = c.b * a;
      }
      it.ln.geometry.attributes.position.needsUpdate = it.ln.geometry.attributes.color.needsUpdate = true;
      const rp = it.route.geometry.attributes.position.array;
      for (let k = 0; k < ROUTE; k++) { this.path(f, k / (ROUTE - 1), f.from, f.to, vP); rp[k * 3] = vP.x; rp[k * 3 + 1] = vP.y; rp[k * 3 + 2] = vP.z; }
      it.route.geometry.attributes.position.needsUpdate = true;
      it.route.material.color.copy(c);
      it.sp.visible = it.ln.visible = it.route.visible = true;
    }
  }
}
const vM = new THREE.Vector3(), vP = new THREE.Vector3(), vS = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
