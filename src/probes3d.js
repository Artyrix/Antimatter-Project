// Sondes en vol, visibles sur la carte du système : un point lumineux et sa traînée,
// de Berceau vers un monde (exploration) ou vers l'essaim de Dyson autour de l'étoile.
import * as THREE from 'three';

const MAX = 24, TRAIL = 18;
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const COL = { explo: new THREE.Color('#8fd8e8'), dyson: new THREE.Color('#ffe08c') };
const hash = (s) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return (h >>> 0) / 4294967296; };

export class ProbeFlights {
  constructor(scene, sunR) {
    this.sunR = sunR;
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
      this.group.add(sp, ln); this.items.push({ sp, ln });
    }
  }
  // Point de la trajectoire à l'avancement p (0 → 1) : un arc qui part de Berceau.
  path(f, p, from, to, out) {
    const mid = vM.copy(from).add(to).multiplyScalar(0.5);
    const d = from.distanceTo(to);
    mid.y += d * 0.18 * (hash(f.id) > 0.5 ? 1 : -1);
    const q = 1 - p;
    return out.copy(from).multiplyScalar(q * q).addScaledVector(mid, 2 * q * p).addScaledVector(to, p * p);
  }
  // flights : [{k, to, left, dur}] ; posOf(id) donne la position d'un monde ; visible : carte du système affichée.
  update(flights, home, sunPos, posOf, pixel, visible) {
    for (let i = 0; i < MAX; i++) {
      const it = this.items[i], f = flights[i];
      if (!visible || !f) { it.sp.visible = it.ln.visible = false; continue; }
      const key = f.id || (f.id = `${f.k}${f.to}${Math.random()}`);
      let to;
      if (f.k === 'dyson') {
        // Une place dans l'essaim : un point de la sphère de Dyson propre à chaque sonde.
        const a = hash(key) * Math.PI * 2, b = Math.acos(2 * hash(key + 'b') - 1);
        to = vT.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)).multiplyScalar(this.sunR * 3.2).add(sunPos);
      } else to = posOf(f.to, vT);
      const p = THREE.MathUtils.clamp(1 - f.left / f.dur, 0, 1);
      const c = COL[f.k] || COL.explo;
      this.path(f, p, home, to, it.sp.position);
      it.sp.scale.setScalar(Math.max(1.2, pixel(it.sp.position) * 14));
      it.sp.material.color.copy(c);
      const pos = it.ln.geometry.attributes.position.array, col = it.ln.geometry.attributes.color.array;
      for (let k = 0; k < TRAIL; k++) {
        const pk = Math.max(0, p - k * 0.012);
        this.path(f, pk, home, to, vP); pos[k * 3] = vP.x; pos[k * 3 + 1] = vP.y; pos[k * 3 + 2] = vP.z;
        const a = (1 - k / TRAIL) * 0.8; col[k * 3] = c.r * a; col[k * 3 + 1] = c.g * a; col[k * 3 + 2] = c.b * a;
      }
      it.ln.geometry.attributes.position.needsUpdate = it.ln.geometry.attributes.color.needsUpdate = true;
      it.sp.visible = it.ln.visible = true;
    }
  }
}
const vM = new THREE.Vector3(), vT = new THREE.Vector3(), vP = new THREE.Vector3();
