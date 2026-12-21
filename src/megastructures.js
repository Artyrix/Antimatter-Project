// Mégastructures du système : essaim de Dyson, moissonneurs de Colosse, porte spatiale (phase III).
import * as THREE from 'three';
import { NOISE } from './shaders.js';

const TAU = Math.PI * 2;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---------------------------------------------------------------------------
// Sphère de Dyson : une sphère invisible pavée d'hexagones (polyèdre de Goldberg, avec ses 12 pentagones),
// tous collés les uns aux autres avec un mince jour entre eux. Chaque achat allume des cellules prises
// au hasard sur la sphère ; elles se déploient depuis leur centre. Toute la sphère tourne d'un bloc.
// ---------------------------------------------------------------------------
const CELL_VS = /* glsl */`
attribute vec3 aCenter; attribute float aEdge; attribute float aRank;
uniform float uShown;
varying float vEdge; varying float vGrow; varying vec3 vNw; varying vec3 vW;
void main(){
  float g=clamp((uShown-aRank)/24.0,0.0,1.0);
  g=g*g*(3.0-2.0*g);
  vGrow=g; vEdge=aEdge;
  vec3 p=aCenter+(position-aCenter)*0.955*g; // 0.955 : le jour entre deux panneaux
  vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz;
  vNw=normalize(mat3(modelMatrix)*aCenter);
  gl_Position=g<=0.0 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*viewMatrix*w;
}`;
const CELL_FS = /* glsl */`
varying float vEdge; varying float vGrow; varying vec3 vNw; varying vec3 vW;
void main(){
  if(vGrow<=0.0) discard;
  bool outside=dot(vNw,cameraPosition-vW)>0.0;
  float rim=smoothstep(0.86,0.98,vEdge);
  float inner=smoothstep(0.55,0.6,vEdge)*(1.0-smoothstep(0.62,0.67,vEdge)); // second filet, discret
  vec3 back=vec3(0.03,0.033,0.045)+inner*0.025;   // dos du panneau, dans l'ombre
  vec3 face=vec3(1.6,1.15,0.55)*0.16;               // face tournée vers l'étoile
  vec3 col=outside ? back : face;
  col=mix(col,vec3(0.95,0.62,0.26),rim*(0.45+0.55*vGrow));
  gl_FragColor=vec4(col,1.0);
}`;

// Icosphère subdivisée, sommets fusionnés : chaque sommet devient une cellule.
function icosphere(detail) {
  const raw = new THREE.IcosahedronGeometry(1, detail).attributes.position;
  const key = new Map(), V = [], I = [];
  for (let i = 0; i < raw.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(raw, i).normalize();
    const k = `${Math.round(v.x * 1e5)},${Math.round(v.y * 1e5)},${Math.round(v.z * 1e5)}`;
    let id = key.get(k);
    if (id === undefined) { id = V.length; key.set(k, id); V.push(v); }
    I.push(id);
  }
  return { V, I };
}

function goldberg(detail) {
  const { V, I } = icosphere(detail);
  const nV = V.length, nF = I.length / 3;
  const cent = [], adj = [...Array(nV)].map(() => []);
  for (let f = 0; f < nF; f++) {
    const a = I[f * 3], b = I[f * 3 + 1], c = I[f * 3 + 2];
    cent.push(V[a].clone().add(V[b]).add(V[c]).normalize());
    adj[a].push(f); adj[b].push(f); adj[c].push(f);
  }
  const pos = [], ctr = [], edge = [], rank = [];
  const order = [...Array(nV).keys()];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const rk = new Float32Array(nV); order.forEach((v, k) => { rk[v] = k; });
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  for (let v = 0; v < nV; v++) {
    const n = V[v];
    t1.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
    t2.crossVectors(n, t1);
    const ang = (q) => { const d = q.clone().sub(n); return Math.atan2(d.dot(t2), d.dot(t1)); };
    const ring = adj[v].map((f) => cent[f]).sort((a, b) => ang(a) - ang(b));
    for (let k = 0; k < ring.length; k++) {
      const p1 = ring[k], p2 = ring[(k + 1) % ring.length];
      for (const [q, e] of [[n, 0], [p1, 1], [p2, 1]]) {
        pos.push(q.x, q.y, q.z); ctr.push(n.x, n.y, n.z); edge.push(e); rank.push(rk[v]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(ctr, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('aRank', new THREE.Float32BufferAttribute(rank, 1));
  return { geo: g, cells: nV };
}

export class DysonSwarm {
  constructor(parent, sunR) {
    const { geo, cells } = goldberg(12);
    this.total = cells;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: CELL_VS, fragmentShader: CELL_FS, side: THREE.DoubleSide, uniforms: { uShown: { value: 0 } },
    }));
    this.mesh.scale.setScalar(sunR * 1.75);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.shown = 0;
    parent.add(this.mesh);
  }

  // Fraction de l'étoile couverte (0 à 1), pour assombrir la scène.
  get coverage() { return this.shown / this.total; }

  update(dt, time, n) {
    const want = this.total * (1 - Math.exp(-n / 45));
    // Les cellules s'allument une à une (environ 120 par seconde), jamais d'un coup.
    this.shown += THREE.MathUtils.clamp(want - this.shown, -400 * dt, 120 * dt);
    this.mesh.material.uniforms.uShown.value = this.shown;
    this.mesh.visible = this.shown > 0.5;
    this.mesh.rotation.y = time * 0.01;
  }
}

// ---------------------------------------------------------------------------
// Moissonneurs de Colosse : un satellite par moissonneur (jusqu'à 16), relié à la planète
// par un cône de nuages aspirés qui monte en tourbillonnant.
// ---------------------------------------------------------------------------
const CONE_VS = /* glsl */`
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){
  vUv=uv; vN=normalize(mat3(modelMatrix)*normal);
  vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const CONE_FS = /* glsl */`
uniform float uTime; uniform vec3 uSun; uniform vec3 uC; uniform float uSeed;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  float y=vUv.y; // 0 : surface de la planète, 1 : satellite
  float flow=fbm(vec3(vUv.x*5.0+y*2.0, y*3.0-uTime*0.9, uSeed),4)*0.5+0.5;
  vec3 V=normalize(cameraPosition-vW);
  float edge=pow(abs(dot(normalize(vN),V)),2.2);
  float wisp=smoothstep(0.35,0.8,flow);
  float a=smoothstep(0.0,0.1,y)*(1.0-smoothstep(0.75,1.0,y))*edge*(0.1+0.9*wisp);
  a*=mix(0.55,0.2,y);
  float lit=0.35+0.65*smoothstep(-0.3,0.6,dot(normalize(vN),normalize(uSun-vW)));
  gl_FragColor=vec4(uC*lit*(0.7+0.5*flow),a);
}`;

export class GasHarvest {
  // parent : groupe incliné de la planète (unités locales : rayon r).
  constructor(parent, r, sunPos, glow) {
    this.r = r;
    this.items = [];
    const MAX = 16;
    const satGeo = new THREE.BoxGeometry(r * 0.05, r * 0.03, r * 0.03);
    const satMat = new THREE.MeshStandardMaterial({ color: '#b8bcc6', metalness: 0.6, roughness: 0.4 });
    const panelGeo = new THREE.BoxGeometry(r * 0.14, r * 0.004, r * 0.04);
    const panelMat = new THREE.MeshStandardMaterial({ color: '#1d2a44', metalness: 0.3, roughness: 0.5, emissive: '#0a1430' });
    for (let i = 0; i < MAX; i++) {
      // Directions réparties autour de l'équateur, un peu en latitude.
      const lon = i * 2.39996, lat = Math.sin(i * 1.7) * 0.45;
      const dir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      const h = r * (1.5 + (i % 3) * 0.12);
      const base = dir.clone().multiplyScalar(r * 0.985), top = dir.clone().multiplyScalar(h);
      const len = top.distanceTo(base);
      const coneGeo = new THREE.CylinderGeometry(r * 0.02, r * 0.12, len, 32, 24, true);
      coneGeo.translate(0, len / 2, 0);
      const cone = new THREE.Mesh(coneGeo, new THREE.ShaderMaterial({
        vertexShader: CONE_VS, fragmentShader: CONE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uSun: { value: sunPos }, uC: { value: new THREE.Color('#e3d2b4') }, uSeed: { value: i * 3.1 } },
      }));
      cone.position.copy(base);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const sat = new THREE.Group();
      sat.add(new THREE.Mesh(satGeo, satMat));
      const pnl = new THREE.Mesh(panelGeo, panelMat);
      sat.add(pnl);
      const light = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glow, color: new THREE.Color(1.6, 1.2, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      }));
      light.scale.setScalar(r * 0.12);
      sat.add(light);
      sat.position.copy(top);
      sat.lookAt(0, 0, 0);
      const g = new THREE.Group();
      g.add(cone, sat);
      g.visible = false;
      parent.add(g);
      this.items.push({ g, cone, born: -1 });
    }
  }

  update(dt, time, n) {
    const want = Math.min(this.items.length, n);
    this.items.forEach((it, i) => {
      const on = i < want;
      if (on && it.born < 0) it.born = time;
      if (!on) it.born = -1;
      it.g.visible = on;
      if (!on) return;
      const k = smooth((time - it.born) / 2.5); // le cône se forme en quelques secondes
      it.cone.scale.set(1, Math.max(0.01, k), 1);
      it.cone.material.uniforms.uTime.value = time;
    });
  }
}

// ---------------------------------------------------------------------------
// Porte spatiale (phase III) : un canon accélérateur long de plusieurs centaines d'unités.
// À l'arrière, le réacteur et ses radiateurs ; une poutre en treillis porte une file d'anneaux
// de plus en plus larges jusqu'à la bouche ; des batteries de condensateurs le long du fût.
// Chargée, la porte envoie des impulsions qui accélèrent d'anneau en anneau, avec des arcs entre eux.
// La construction avance de l'arrière vers la bouche.
// ---------------------------------------------------------------------------
export class Gate {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    this.group.lookAt(pos.clone().multiplyScalar(2)); // le canon pointe vers l'extérieur du système
    parent.add(this.group);
    this.L = 440; // longueur, de la culasse (z = -L/2) à la bouche (z = +L/2)
    const z0 = -this.L / 2;
    this.parts = []; // { obj, t } : t = avancement nécessaire (0 à 1)
    const metal = new THREE.MeshStandardMaterial({ color: '#6b7280', metalness: 0.8, roughness: 0.38 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2e36', metalness: 0.7, roughness: 0.5 });
    const rad = new THREE.MeshStandardMaterial({ color: '#4a4f58', metalness: 0.6, roughness: 0.45, emissive: '#000000' });
    this.rad = rad;
    this.heat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.45, 0.1) });
    const glowLine = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 2.2) });
    this.glowLine = glowLine;
    const add = (obj, z) => { this.group.add(obj); this.parts.push({ obj, t: (z - z0) / this.L, s: obj.scale.clone() }); obj.visible = false; };

    // Culasse : réacteur cylindrique, bagues, et quatre grands radiateurs en croix.
    const core = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 56, 32), metal);
    core.rotation.x = Math.PI / 2; core.position.z = z0 + 28;
    add(core, z0);
    for (let k = 0; k < 3; k++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(17.5, 1.2, 8, 48), dark);
      band.position.z = z0 + 10 + k * 18; add(band, z0 + 2);
    }
    for (let k = 0; k < 4; k++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 46, 70), rad);
      const a = (k / 4) * TAU + Math.PI / 4;
      fin.position.set(Math.cos(a) * 40, Math.sin(a) * 40, z0 + 30);
      fin.rotation.z = a - Math.PI / 2;
      add(fin, z0 + 8);
      // liseré incandescent au bord extérieur du radiateur
      const edge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 70), this.heat);
      edge.position.set(Math.cos(a) * 63, Math.sin(a) * 63, z0 + 30);
      edge.rotation.z = a - Math.PI / 2;
      add(edge, z0 + 8);
    }
    // Poutre en treillis : quatre longerons et des entretoises.
    const spineZ0 = z0 + 56, spineZ1 = this.L / 2 - 8;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI / 4;
      const n = 12;
      for (let j = 0; j < n; j++) {
        const za = spineZ0 + ((spineZ1 - spineZ0) * j) / n, zb = spineZ0 + ((spineZ1 - spineZ0) * (j + 1)) / n;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, zb - za), dark);
        rail.position.set(Math.cos(a) * 10, Math.sin(a) * 10, (za + zb) / 2);
        add(rail, za);
      }
    }
    // Anneaux accélérateurs, de plus en plus larges vers la bouche, avec leurs aimants.
    this.rings = [];
    const NR = 12;
    for (let i = 0; i < NR; i++) {
      const f = i / (NR - 1);
      const z = spineZ0 + 14 + f * (spineZ1 - spineZ0 - 20);
      const R = 18 + f * 12 + (i === NR - 1 ? 8 : 0);
      const g = new THREE.Group();
      g.position.z = z;
      g.add(new THREE.Mesh(new THREE.TorusGeometry(R, i === NR - 1 ? 3 : 1.8, 10, 96), metal));
      const line = new THREE.Mesh(new THREE.TorusGeometry(R - 1.9, 0.35, 6, 96), glowLine);
      g.add(line);
      const mags = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 5, 4.4), dark, 12);
      const d = new THREE.Object3D();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU;
        d.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); d.rotation.set(0, 0, a); d.updateMatrix();
        mags.setMatrixAt(k, d.matrix);
      }
      g.add(mags);
      // Rayons qui relient l'anneau à la poutre.
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + Math.PI / 4;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(R - 10, 1.1, 1.1), dark);
        spoke.position.set(Math.cos(a) * (R + 10) / 2, Math.sin(a) * (R + 10) / 2, 0); spoke.rotation.z = a;
        g.add(spoke);
      }
      add(g, z);
      this.rings.push({ g, z, R, spin: i % 2 ? 1 : -1 });
    }
    // Batteries de condensateurs : des nacelles le long du fût, entre les anneaux.
    for (let i = 0; i < NR - 1; i++) {
      const z = (this.rings[i].z + this.rings[i + 1].z) / 2;
      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 16, 16), metal);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 15, 0, z);
        add(pod, z);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 1.2, 16), glowLine);
        cap.rotation.x = Math.PI / 2; cap.position.set(side * 15, 0, z + 8.2);
        add(cap, z);
      }
      if (i % 3 === 1) { // panneaux solaires de service
        const wing = new THREE.Mesh(new THREE.BoxGeometry(60, 0.6, 12), new THREE.MeshStandardMaterial({ color: '#1b2a48', metalness: 0.4, roughness: 0.4, emissive: '#06102a' }));
        wing.position.set(0, 22 + i, z); add(wing, z);
      }
    }
    // Faisceau : l'âme du canon, et des impulsions qui accélèrent vers la bouche.
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, spineZ1 - spineZ0, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 1.8, 3.0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    this.beam.rotation.x = Math.PI / 2; this.beam.position.z = (spineZ0 + spineZ1) / 2;
    this.group.add(this.beam);
    this.spineZ0 = spineZ0; this.spineZ1 = spineZ1;
    this.pulses = [];
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.2, 2.2, 3.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.scale.setScalar(26); sp.visible = false;
      this.group.add(sp);
      this.pulses.push({ sp, u: k / 6 });
    }
    this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.8, 1.5, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.muzzle.scale.setScalar(90); this.muzzle.position.z = spineZ1 + 6;
    this.group.add(this.muzzle);
    // Arcs électriques entre anneaux voisins.
    this.arcs = [];
    const arcMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.4, 3.4, 4.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 16; k++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      const l = new THREE.Line(geo, arcMat.clone());
      l.visible = false;
      this.group.add(l);
      this.arcs.push({ l, t: 0, life: 0 });
    }
    this.light = new THREE.PointLight(0x9fd8ff, 0, 500, 1.2);
    this.light.position.z = spineZ1;
    this.group.add(this.light);
  }

  // progress : 0 à 1 (construction, de la culasse à la bouche) ; power : charge des condensateurs (0 à 1).
  update(dt, time, progress, power) {
    for (const p of this.parts) {
      const on = progress >= p.t - 1e-6;
      p.obj.visible = on;
    }
    const built = this.rings.filter((r) => progress >= (r.z + this.L / 2) / this.L).length;
    for (const r of this.rings) r.g.rotation.z += dt * 0.15 * r.spin * (0.3 + power);
    const done = progress >= 1;
    const live = done ? power : 0;
    this.glowLine.color.setRGB(0.6 + 1.2 * power, 1.4 + 1.4 * power, 2.2 + 1.6 * power);
    this.heat.color.setRGB(0.5 + 1.4 * power, 0.15 + 0.35 * power, 0.04 + 0.08 * power); // les radiateurs rougeoient quand la porte se charge
    this.beam.material.opacity = live * (0.35 + 0.25 * Math.sin(time * 9));
    // Impulsions : elles partent de la culasse et accélèrent jusqu'à la bouche.
    for (const p of this.pulses) {
      p.u += dt * (0.12 + 0.5 * p.u) * (0.4 + live);
      if (p.u > 1) p.u -= 1;
      p.sp.visible = live > 0.05;
      p.sp.position.z = this.spineZ0 + (this.spineZ1 - this.spineZ0) * p.u;
      p.sp.material.opacity = live * (0.4 + 0.6 * p.u);
      p.sp.scale.setScalar(14 + 30 * p.u);
    }
    this.muzzle.material.opacity = live * (0.35 + 0.2 * Math.sin(time * 3));
    this.light.intensity = 500 * live;
    for (const a of this.arcs) {
      a.t += dt;
      if (a.t < a.life) continue;
      a.t = 0; a.life = 0.05 + Math.random() * 0.12;
      const can = built >= 2 && Math.random() < 0.15 + power * 0.75;
      a.l.visible = can;
      if (!can) continue;
      const i = Math.floor(Math.random() * (built - 1));
      const r1 = this.rings[i], r2 = this.rings[i + 1];
      const ang = Math.random() * TAU, ang2 = ang + (Math.random() - 0.5) * 0.6;
      const P = a.l.geometry.attributes.position.array, n = P.length / 3;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1), mid = k && k < n - 1;
        const an = ang + (ang2 - ang) * t, rr = r1.R + (r2.R - r1.R) * t - 1.5 + (mid ? (Math.random() - 0.5) * 5 : 0);
        P[k * 3] = Math.cos(an) * rr + (mid ? (Math.random() - 0.5) * 3 : 0);
        P[k * 3 + 1] = Math.sin(an) * rr + (mid ? (Math.random() - 0.5) * 3 : 0);
        P[k * 3 + 2] = r1.z + (r2.z - r1.z) * t;
      }
      a.l.geometry.attributes.position.needsUpdate = true;
      a.l.material.opacity = 0.6 + Math.random() * 0.4;
    }
  }
}
