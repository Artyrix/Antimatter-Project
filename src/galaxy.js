// Phase IV : la galaxie, façon carte stratégique. Une galaxie elliptique épaisse de 5 000 systèmes,
// reliés à leurs voisins par des hyperlignes, dans un voile de poussière et de lumière diffuse.
// On tourne librement autour (dessus, dessous).
import * as THREE from 'three';

export const GAL_POS = new THREE.Vector3(0, -90000, 0); // loin de tout le reste
export const GAL_R = 5000;
const N_SYS = 5000;
const R0 = 0.13, PITCH = 0.36; // bras : spirales logarithmiques qui partent du bout de la barre

// Un point de la galaxie : dans le bulbe/la barre, ou le long d'un bras (dispersion croissante vers l'extérieur).
function spiralPoint(bulge, spreadK = 1) {
  if (bulge) {
    const v = new THREE.Vector3(gauss() * 0.16, gauss() * 0.07, gauss() * 0.07).multiplyScalar(GAL_R); // barre allongée
    if (Math.random() < 0.5) v.set(gauss() * 0.1, gauss() * 0.075, gauss() * 0.1).multiplyScalar(GAL_R); // bulbe rond
    return v;
  }
  const u = Math.random();
  const r = GAL_R * (R0 + (1 - R0) * Math.pow(u, 0.9));
  const minor = Math.random() < 0.3, arm = (Math.random() * 2) | 0;
  const th = Math.log(r / (GAL_R * R0)) / Math.tan(PITCH) + arm * Math.PI + (minor ? Math.PI / 2 : 0);
  const spread = GAL_R * (0.02 + 0.045 * (r / GAL_R)) * (minor ? 1.4 : 1) * spreadK;
  const x = r * Math.cos(th) + gauss() * spread, z = r * Math.sin(th) + gauss() * spread;
  const thick = GAL_R * (0.018 + 0.05 * Math.exp(-r / (GAL_R * 0.25)));
  return new THREE.Vector3(x, gauss() * thick, z);
}

function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// Types d'étoiles : couleur, taille relative, proportion.
const TYPES = [
  { c: [0.62, 0.74, 1.35], s: 1.5, p: 0.06 },  // bleues chaudes
  { c: [0.88, 0.92, 1.15], s: 1.2, p: 0.14 },  // blanches
  { c: [1.15, 1.05, 0.82], s: 1.0, p: 0.25 },  // jaunes
  { c: [1.25, 0.82, 0.48], s: 0.9, p: 0.27 },  // orangées
  { c: [1.2, 0.5, 0.36], s: 0.75, p: 0.25 },   // naines rouges
  { c: [1.4, 1.4, 1.6], s: 2.2, p: 0.03 },     // géantes brillantes
];
function pickType() { let r = Math.random(); for (const t of TYPES) { if ((r -= t.p) <= 0) return t; } return TYPES[2]; }

export class Galaxy {
  constructor(parent, glow, ring) {
    this.group = new THREE.Group();
    this.group.position.copy(GAL_POS);
    this.group.visible = false;
    parent.add(this.group);
    // Systèmes : une spirale barrée comme la nôtre. Bulbe et barre au centre, deux grands bras
    // et deux bras secondaires qui s'enroulent ; les systèmes suivent les bras.
    const pos = [];
    for (let i = 0; i < N_SYS; i++) pos.push(spiralPoint(Math.random() < 0.2));
    const P = new Float32Array(N_SYS * 3), C = new Float32Array(N_SYS * 3), S = new Float32Array(N_SYS);
    pos.forEach((v, i) => {
      const t = pickType();
      P.set([v.x, v.y, v.z], i * 3); C.set(t.c, i * 3); S[i] = t.s * (0.8 + 0.4 * Math.random());
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(S, 1));
    const ptMat = (k, minPx, maxPx, bright) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uMap: { value: glow } },
      vertexShader: `attribute float aSize; varying vec3 vC; varying float vA;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.);
          float px = aSize * ${k.toFixed(1)} / -mv.z; vA = clamp(px / ${minPx.toFixed(1)}, .35, 1.);
          gl_PointSize = clamp(px, ${minPx.toFixed(1)}, ${maxPx.toFixed(1)}); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vA;
        void main(){ float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vC * a * ${bright.toFixed(2)} * vA, 1.); }`,
    });
    this.stars = new THREE.Points(geo, ptMat(40000, 2.5, 14, 0.8));
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
    // Halo de chaque étoile, large et pâle.
    const halo = new THREE.Points(geo, ptMat(160000, 5, 30, 0.018));
    halo.frustumCulled = false; this.group.add(halo);

    // Hyperlignes : chaque système relié à ses 2 ou 3 plus proches voisins (grille d'accélération).
    const cell = GAL_R * 0.12, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
    pos.forEach((v, i) => {
      const k = key(Math.floor(v.x / cell), Math.floor(v.y / cell), Math.floor(v.z / cell));
      (grid.get(k) || grid.set(k, []).get(k)).push(i);
    });
    const seen = new Set(), L = [];
    pos.forEach((v, i) => {
      const cx = Math.floor(v.x / cell), cy = Math.floor(v.y / cell), cz = Math.floor(v.z / cell);
      const near = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const j of grid.get(key(cx + dx, cy + dy, cz + dz)) || []) if (j !== i) near.push([v.distanceToSquared(pos[j]), j]);
      }
      near.sort((a, b) => a[0] - b[0]);
      const k = 2 + (Math.random() < 0.4 ? 1 : 0);
      for (const [d2, j] of near.slice(0, k)) {
        if (d2 > cell * cell) continue;
        const id = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (seen.has(id)) continue;
        seen.add(id); L.push(v.x, v.y, v.z, pos[j].x, pos[j].y, pos[j].z);
      }
    });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
    this.lanes = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(0.35, 0.6, 0.9), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.lanes.frustumCulled = false; this.group.add(this.lanes);

    // Lumière des bras : des centaines de milliers d'étoiles trop faibles pour être des systèmes.
    const ND = 160000, DP = new Float32Array(ND * 3), DC = new Float32Array(ND * 3), DS = new Float32Array(ND);
    for (let i = 0; i < ND; i++) {
      const bulge = Math.random() < 0.25, v = spiralPoint(bulge, 1.15);
      DP.set([v.x, v.y, v.z], i * 3);
      const t = Math.random();
      const c = bulge ? [1.0, 0.8, 0.55] : t < 0.55 ? [0.55, 0.7, 1.1] : t < 0.97 ? [0.9, 0.88, 0.85] : [1.3, 0.42, 0.66];
      DC.set(c, i * 3); DS[i] = t >= 0.97 && !bulge ? 2.5 : 0.7 + Math.random() * 0.6;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(DP, 3)); dg.setAttribute('color', new THREE.BufferAttribute(DC, 3)); dg.setAttribute('aSize', new THREE.BufferAttribute(DS, 1));
    const dust = new THREE.Points(dg, ptMat(14000, 1, 6, 0.11));
    dust.frustumCulled = false; this.group.add(dust);
    // Lueur diffuse du disque, avec les bandes de poussière sombres le long des bras.
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(GAL_R * 2.6, GAL_R * 2.6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uR: { value: GAL_R } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uR; varying vec2 vP;
        float armAt(float r, float a, float off){ return pow(.5 + .5 * cos(2. * (a - log(max(r, .06) / ${R0}) / tan(${PITCH}) - off)), 6.); }
        void main(){
          float r = length(vP) / uR, a = atan(-vP.y, vP.x);
          float arm = armAt(r, a, 0.) + .45 * armAt(r, a, 1.5708);
          float lane = armAt(r, a, -.22); // la poussière court sur le bord intérieur des bras
          float core = exp(-r * r / .02) * 1.4;
          float d = exp(-r * 2.6) * (.15 + .85 * arm) * (1. - .55 * lane * smoothstep(.12, .3, r));
          vec3 c = vec3(1., .78, .52) * core + vec3(.5, .62, 1.) * d * .9;
          gl_FragColor = vec4(c * .3 * smoothstep(1.15, .9, r), 1.);
        }`,
    }));
    disk.rotation.x = -Math.PI / 2; this.group.add(disk);
    // Cœur lumineux.
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.0, 0.82, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.16 }));
    core.scale.set(GAL_R * 0.9, GAL_R * 0.9, 1); this.group.add(core);

    // Notre système : un système à mi-rayon, repéré.
    let best = 0, bd = Infinity;
    pos.forEach((v, i) => { const d = Math.abs(v.length() - GAL_R * 0.6) + Math.abs(v.y) * 2; if (d < bd) { bd = d; best = i; } });
    this.home = pos[best].clone();
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring, color: '#8fd8e8', sizeAttenuation: false, depthWrite: false, transparent: true, depthTest: false }));
    this.marker.scale.setScalar(0.03); this.marker.position.copy(this.home); this.group.add(this.marker);
  }
  update(dt, time, on) {
    this.group.visible = on;
    if (!on) return;
    this.group.rotateY(dt * 0.003); // la galaxie tourne, très lentement
    this.marker.material.opacity = 0.7 + 0.3 * Math.sin(time * 2);
  }
  homeWorld(out = new THREE.Vector3()) { return this.group.localToWorld(out.copy(this.home)); }
}
