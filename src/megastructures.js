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
// Porte spatiale (phase III) : quatre propositions, simples et à l'échelle du système
// (quelques unités, l'ordre de grandeur de Colosse). Dessinées en « unités de plan » puis réduites.
//   0 · Anneaux : cinq anneaux fins en file, un faisceau les traverse.
//   1 · Rails   : deux rails parallèles, un accélérateur linéaire ; des impulsions filent entre eux.
//   2 · Triade  : trois satellites en triangle, reliés par des arcs, un champ tendu entre eux.
//   3 · Trou de ver : une ouverture maintenue par quatre stabilisateurs.
// ---------------------------------------------------------------------------
export const GATE_VARIANTS = ['Anneaux', 'Rails', 'Triade', 'Trou de ver'];
const GATE_SCALE = 0.045;

const BB_VS = /* glsl */`
varying vec2 vUv;
void main(){
  vUv = uv * 2. - 1.;
  float s = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
// Trou de ver : un tunnel d'étoiles étirées, un anneau d'Einstein net, un halo déformé autour.
const WORM_FS = /* glsl */`
uniform float uTime, uOpen;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float r = length(vUv) / max(uOpen, 1e-3), a = atan(vUv.y, vUv.x);
  float R = .6;
  vec3 col = vec3(0.); float al = 0.;
  if (r < R) {
    float d = .18 / max(r, .02);
    vec2 g = vec2(a / 6.2832 * 48. + d * 1.5, d * 6. - uTime * 1.6);
    vec2 c = floor(g);
    float st = step(.93, h(c)) * smoothstep(.5, .0, abs(fract(g.x) - .5)) * smoothstep(1., .2, fract(g.y));
    float depth = smoothstep(0., R, r);
    col = mix(vec3(.35, .45, .75), vec3(.03, .02, .09), depth);
    col += st * vec3(.6, .75, 1.1) * (.3 + depth);
    float swirl = .5 + .5 * sin(a * 3. + d * 2. - uTime * 1.2);
    col += vec3(.12, .05, .25) * swirl * depth;
    al = 1.;
  }
  float ring = exp(-pow((r - R) / .012, 2.));
  col += vec3(.9, 1.1, 1.5) * ring;
  float halo = smoothstep(1., R, r) * step(R, r);
  col += vec3(.15, .2, .45) * halo * .35 * (.7 + .3 * sin(a * 5. - uTime * .8 + r * 20.));
  al = max(al, max(ring, halo * .45));
  al *= smoothstep(1., .9, r);
  gl_FragColor = vec4(col * uOpen, al * min(1., uOpen * 1.5));
}`;
// Champ de la triade : des ondes d'interférence sur une membrane translucide.
const FIELD_VS = /* glsl */`
varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FIELD_FS = /* glsl */`
uniform float uTime, uOn;
varying vec2 vUv;
void main(){
  float r = length(vUv);
  if (r > 1.) discard;
  float w = .5 + .5 * sin(r * 28. - uTime * 3.) * sin(atan(vUv.y, vUv.x) * 3. + uTime * .7);
  float a = (.08 + .22 * w) * smoothstep(1., .7, r) + .35 * exp(-r * r * 8.);
  gl_FragColor = vec4(vec3(.55, .8, 1.3) * a * uOn, a * uOn);
}`;

function bolt(parent, n = 12) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.8, 2.5, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  l.visible = false; parent.add(l);
  return { l, t: 0, life: 0 };
}
function zap(b, A, B, jit, on, dt) {
  b.t += dt;
  if (b.t < b.life) return;
  b.t = 0; b.life = 0.05 + Math.random() * 0.1;
  b.l.visible = on && Math.random() < 0.75;
  if (!b.l.visible) return;
  const P = b.l.geometry.attributes.position.array, n = P.length / 3;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), j = Math.sin(t * Math.PI) * jit;
    P[k * 3] = A.x + (B.x - A.x) * t + (Math.random() - 0.5) * j;
    P[k * 3 + 1] = A.y + (B.y - A.y) * t + (Math.random() - 0.5) * j;
    P[k * 3 + 2] = A.z + (B.z - A.z) * t + (Math.random() - 0.5) * j;
  }
  b.l.geometry.attributes.position.needsUpdate = true;
}

export class Gate {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    this.group.lookAt(pos.clone().multiplyScalar(2));
    parent.add(this.group);
    this.glow = glow;
    this.metal = new THREE.MeshStandardMaterial({ color: '#8a919c', metalness: 0.6, roughness: 0.4, emissive: '#1a1e26' });
    this.dark = new THREE.MeshStandardMaterial({ color: '#3b404a', metalness: 0.6, roughness: 0.5, emissive: '#0d1016' });
    this.lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.3, 1.8) });
    const fill = new THREE.PointLight(0xdfe8ff, 30, 40, 1); fill.position.set(3, 5, 2); this.group.add(fill);
    this.variants = [this.buildRings(), this.buildRails(), this.buildTriad(), this.buildWorm()];
    for (const v of this.variants) { v.root.scale.setScalar(GATE_SCALE); this.group.add(v.root); }
    let k = 0;
    try { k = +localStorage.getItem('antimatiere-porte') || 0; } catch (e) { /* rien */ }
    this.setVariant(k);
  }
  setVariant(k) {
    this.variant = Math.max(0, Math.min(3, k | 0));
    this.variants.forEach((v, i) => { v.root.visible = i === this.variant; });
    try { localStorage.setItem('antimatiere-porte', String(this.variant)); } catch (e) { /* rien */ }
  }
  sprite(col, s) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sp.scale.setScalar(s); return sp;
  }

  // 0 · Anneaux fins en file.
  buildRings() {
    const root = new THREE.Group(), rings = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(); g.position.z = -40 + i * 20;
      g.add(new THREE.Mesh(new THREE.TorusGeometry(14, 0.7, 8, 80), this.metal));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(13.1, 0.18, 6, 80), this.lit));
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU + i * 0.4;
        const n = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 3), this.dark);
        n.position.set(Math.cos(a) * 14, Math.sin(a) * 14, 0); n.rotation.z = a; g.add(n);
      }
      g.visible = false; root.add(g); rings.push(g);
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 100, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1.8, 2.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    beam.rotation.x = Math.PI / 2; root.add(beam);
    const pulses = [0, 0.33, 0.66].map((u) => { const s = this.sprite(new THREE.Color(1, 1.8, 2.8), 9); root.add(s); return { s, u }; });
    const tip = this.sprite(new THREE.Color(0.8, 1.4, 2.4), 30); tip.position.z = 46; root.add(tip);
    return { root, update: (dt, time, p, pw) => {
      rings.forEach((g, i) => { g.visible = p >= (i + 1) / 5 - 1e-6; g.rotation.z += dt * 0.2 * (i % 2 ? 1 : -1) * (0.3 + pw); });
      const live = p >= 1 ? pw : 0;
      this.lit.color.setRGB(0.5 + 0.6 * pw, 0.8 + 0.7 * pw, 1.1 + 0.9 * pw);
      beam.material.opacity = live * (0.4 + 0.15 * Math.sin(time * 8));
      for (const q of pulses) { q.u = (q.u + dt * 0.5) % 1; q.s.position.z = -50 + q.u * 100; q.s.material.opacity = live * Math.sin(q.u * Math.PI); }
      tip.material.opacity = live * 0.5;
    } };
  }

  // 1 · Deux rails parallèles.
  buildRails() {
    const root = new THREE.Group(), segs = [], N = 10, len = 120;
    for (let i = 0; i < N; i++) {
      const z = -len / 2 + (i + 0.5) * (len / N), g = new THREE.Group(); g.position.z = z;
      for (const x of [-8, 8]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, len / N - 0.8), this.metal); r.position.x = x; g.add(r);
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, len / N - 2), this.lit); l.position.set(x * 0.88, 0, 0); g.add(l);
      }
      const tie = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.8, 1.2), this.dark); tie.position.set(0, -1.4, -len / N / 2 + 0.6); g.add(tie);
      g.visible = false; root.add(g); segs.push(g);
    }
    const pulses = [0, 0.25, 0.5, 0.75].map((u) => { const s = this.sprite(new THREE.Color(1, 1.8, 2.8), 7); root.add(s); return { s, u }; });
    const bolts = [bolt(root), bolt(root), bolt(root)];
    const tip = this.sprite(new THREE.Color(0.8, 1.4, 2.4), 26); tip.position.z = len / 2 + 4; root.add(tip);
    const A = new THREE.Vector3(), B = new THREE.Vector3();
    return { root, update: (dt, time, p, pw) => {
      const built = Math.floor(p * N + 1e-6);
      segs.forEach((g, i) => { g.visible = i < built; });
      const live = p >= 1 ? pw : 0;
      this.lit.color.setRGB(0.5 + 0.6 * pw, 0.8 + 0.7 * pw, 1.1 + 0.9 * pw);
      for (const q of pulses) {
        q.u = (q.u + dt * (0.25 + 0.6 * q.u)) % 1;
        q.s.position.z = -len / 2 + q.u * len; q.s.material.opacity = live * (0.4 + 0.6 * q.u); q.s.scale.setScalar(4 + 8 * q.u);
      }
      for (const b of bolts) {
        const z = -len / 2 + Math.random() * len * (built / N);
        A.set(-7.5, 0, z); B.set(7.5, 0, z + (Math.random() - 0.5) * 4);
        zap(b, A, B, 2.5, built > 1 && pw > 0.05, dt);
      }
      tip.material.opacity = live * 0.5;
    } };
  }

  // 2 · Trois satellites en triangle, un champ tendu entre eux.
  buildTriad() {
    const root = new THREE.Group(), sats = [], R = 24;
    root.rotation.y = 1.15; // le champ se présente de trois quarts
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + Math.PI / 2, g = new THREE.Group();
      g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); g.rotation.z = a;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 12, 12), this.metal); body.rotation.x = Math.PI / 2; g.add(body);
      for (const z of [-6.5, 6.5]) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 12), this.dark); c.rotation.x = z > 0 ? Math.PI / 2 : -Math.PI / 2; c.position.z = z + Math.sign(z) * 1; g.add(c); }
      const emit = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), this.lit); emit.position.x = -1.8; g.add(emit);
      const pan = new THREE.Mesh(new THREE.BoxGeometry(0.3, 10, 5), this.dark); pan.position.x = 2.2; g.add(pan);
      g.visible = false; root.add(g); sats.push(g);
    }
    const field = new THREE.Mesh(new THREE.CircleGeometry(R * 0.82, 64), new THREE.ShaderMaterial({ vertexShader: FIELD_VS, fragmentShader: FIELD_FS,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    root.add(field);
    const bolts = [0, 1, 2, 0, 1, 2].map(() => bolt(root, 14));
    const A = new THREE.Vector3(), B = new THREE.Vector3();
    return { root, update: (dt, time, p, pw) => {
      const built = Math.floor(p * 3 + 1e-6);
      sats.forEach((g, i) => { g.visible = i < built; });
      root.children.forEach((c) => { if (c !== field) c.rotation.z += 0; });
      const live = p >= 1 ? pw : 0;
      this.lit.color.setRGB(0.6 + 1.2 * pw, 0.9 + 1.4 * pw, 1.2 + 1.8 * pw);
      field.material.uniforms.uTime.value = time; field.material.uniforms.uOn.value = live;
      bolts.forEach((b, i) => {
        const k = i % 3, a1 = (k / 3) * TAU + Math.PI / 2, a2 = ((k + 1) / 3) * TAU + Math.PI / 2, r = R - 1.8;
        A.set(Math.cos(a1) * r, Math.sin(a1) * r, 0); B.set(Math.cos(a2) * r, Math.sin(a2) * r, 0);
        zap(b, A, B, 4, live > 0.05, dt);
      });
    } };
  }

  // 3 · Trou de ver maintenu ouvert par quatre stabilisateurs.
  buildWorm() {
    const root = new THREE.Group(), sats = [], R = 30;
    const dirs = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map((d) => new THREE.Vector3(...d).normalize());
    for (const d of dirs) {
      const g = new THREE.Group(); g.position.copy(d).multiplyScalar(R);
      g.lookAt(0, 0, 0);
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(2.4), this.metal); body.scale.z = 1.8; g.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.25, 6, 32), this.lit); g.add(ring);
      g.visible = false; root.add(g); sats.push(g);
    }
    const worm = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ vertexShader: BB_VS, fragmentShader: WORM_FS,
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } }, transparent: true, depthWrite: false }));
    worm.frustumCulled = false; root.add(worm);
    const beams = sats.map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.6, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); root.add(m); return m; });
    let open = 0;
    const UPY = new THREE.Vector3(0, 1, 0);
    return { root, update: (dt, time, p, pw) => {
      const built = Math.floor(p * 4 + 1e-6);
      sats.forEach((g, i) => { g.visible = i < built; g.children[1].rotation.z += dt * 1.5; });
      const target = p >= 1 ? 0.25 + 0.75 * pw : 0;
      open += (target - open) * Math.min(1, dt * 1.2);
      worm.material.uniforms.uTime.value = time; worm.material.uniforms.uOpen.value = open;
      this.lit.color.setRGB(0.5 + 0.4 * pw, 0.7 + 0.5 * pw, 1.0 + 0.6 * pw);
      const rr = 60 * 0.5 * 0.6 * open; // rayon de l'ouverture visible
      beams.forEach((m, i) => {
        const P = sats[i].position, len = Math.max(0.01, P.length() - rr);
        m.visible = open > 0.05 && i < built;
        m.scale.set(1, len, 1); m.position.copy(P).multiplyScalar(1 - len / 2 / P.length());
        m.quaternion.setFromUnitVectors(UPY, P.clone().normalize());
        m.material.opacity = open * (0.25 + 0.1 * Math.sin(time * 9 + i));
      });
    } };
  }

  update(dt, time, progress, power) {
    this.variants[this.variant].update(dt, time, progress, power);
  }
}
