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
// Phase III : le trou de ver.
// D'abord un germe : une boule d'énergie instable et colorée, tenue par des stabilisateurs.
// Il grossit avec le record de production. Arrivé au bout, il implose (flash, onde de choc),
// et s'ouvre en vrai trou de ver : une sphère qui montre l'autre côté (un autre système),
// avec la lentille gravitationnelle de l'espace autour (passe d'écran, voir scene.js).
// ---------------------------------------------------------------------------
const BB_VS = /* glsl */`
varying vec2 vUv;
void main(){
  vUv = uv * 2. - 1.;
  float s = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
const WNOISE = /* glsl */`
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * n3(p); p *= 2.03; a *= .5; } return s; }`;
// Graine : un cœur sombre, un liseré bleu-blanc, une couronne pâle.
// uUnst : instabilité (interférences) — le bord se déforme et papillote quand la graine est prête.
const GERM_FS = /* glsl */`
uniform float uTime, uPow, uHot, uKick, uUnst;
varying vec2 vUv;
${WNOISE}
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  // instabilité : de toutes petites déformations irrégulières, de plus en plus rapides
  float sp = .4 + 6. * uUnst;
  float wob = uUnst * (.014 * (fbm(vec3(cos(a) * 3., sin(a) * 3., uTime * sp)) - .5) + .006 * (n3(vec3(cos(a) * 13., sin(a) * 13., uTime * sp * 2.3)) - .5));
  float Rc = .3 + wob;
  float core = smoothstep(Rc + .015, Rc - .015, r);
  float n = fbm(vec3(cos(a) * 2., sin(a) * 2., uTime * (.25 + 1.5 * uUnst)));
  float flick = 1. + uUnst * .45 * (n3(vec3(cos(a) * 5., sin(a) * 5., uTime * sp * 3.)) - .5);
  float rim = exp(-pow((r - Rc - .006) / (.006 + .006 * n + .003 * uUnst), 2.)) * (.6 + .5 * n) * flick;
  float fil = fbm(vec3(a * 2.5 + uTime * .1 - r * 4., r * 6., uTime * .08));
  float cor = smoothstep(1., Rc, r) * (1. - core) * pow(Rc / max(r, Rc), 2.2) * (.35 + .65 * fil);
  // éclats d'instabilité : de petites langues de lumière qui partent du bord
  float tongues = uUnst * .6 * smoothstep(.82, .98, n3(vec3(cos(a) * 9., sin(a) * 9., uTime * sp))) * exp(-(r - Rc) * 22.) * step(Rc, r);
  vec3 tint = vec3(.62, .74, 1.);
  float boost = 1. + uKick * .5 + uHot * 3.;
  vec3 col = tint * (rim * .6 + cor * (.22 + .25 * uPow) + tongues * .9) * boost;
  float al = clamp(core + rim + cor * .8 + tongues, 0., 1.);
  gl_FragColor = vec4(col, al);
}`;
// Fumée aspirée : un grand voile en spirale qui s'enroule et tombe vers la graine, discret.
const SWIRL_FS = /* glsl */`
uniform float uTime, uCore, uOn;
varying vec2 vUv;
${WNOISE}
// Une couche de filaments : des stries fines le long d'une spirale logarithmique,
// qui tournent (plus vite près du centre) et tombent lentement vers l'intérieur.
float layer(float a, float lr, float r, float k, float w, float fall, float seed){
  float c = a - k * lr + uTime * w * pow(max(r, .08), -1.5) * .08;
  float v = lr * 1.3 + uTime * fall;
  vec2 cc = vec2(cos(c), sin(c));
  float n = fbm(vec3(cc * 3.5 + seed, v * 1.2));
  float m = fbm(vec3(cc * 1.2 - seed, v * .5 + 7.));
  return smoothstep(.38, .78, n) * (.45 + .55 * m);
}
void main(){
  float r = length(vUv);
  if (r > 1.) discard;
  float a = atan(vUv.y, vUv.x), lr = log(max(r, 1e-3));
  float s = layer(a, lr, r, 2.2, 1.0, .10, 0.)
          + layer(a, lr, r, 3.0, 1.6, .16, 3.7) * .8
          + layer(a, lr, r, 1.6, .6, .07, 9.1) * .7;
  float fade = smoothstep(1., .5, r) * smoothstep(uCore, uCore * 1.4 + .02, r);
  float al = clamp(s * .42, 0., 1.) * fade * uOn;
  vec3 col = mix(vec3(.42, .47, .58), vec3(.78, .85, 1.), smoothstep(.65, .08, r));
  gl_FragColor = vec4(col * al, al);
}`;
// Onde de choc de l'implosion : un anneau qui s'étend et s'efface.
const SHOCK_FS = /* glsl */`
uniform float uT;
varying vec2 vUv;
void main(){
  float r = length(vUv), R = uT;
  float ring = exp(-pow((r - R) / (.008 + .04 * uT), 2.)) * pow(1. - uT, 1.5) * 1.6;
  float inner = pow(1. - uT, 3.) * smoothstep(R, 0., r) * .35;
  vec3 col = mix(vec3(1.6, 1.5, 2.2), vec3(.5, .75, 1.8), uT) * (ring + inner);
  gl_FragColor = vec4(col, clamp(ring + inner, 0., 1.));
}`;
// Gorge du trou de ver : vue « fisheye » de l'autre côté. Le centre montre ce qui est droit devant,
// les bords tout le ciel de l'autre côté, de plus en plus comprimé, jusqu'à l'arrière.
const THROAT_VS = /* glsl */`
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const THROAT_FS = /* glsl */`
uniform samplerCube uCube; uniform vec3 uC; uniform float uR, uOpen, uTime;
varying vec3 vW;
void main(){
  vec3 F = normalize(uC - cameraPosition);
  vec3 e = vW - uC; e -= dot(e, F) * F;
  float rho = clamp(length(e) / uR, 0., 1.);
  vec3 E = length(e) > 1e-5 ? normalize(e) : vec3(0., 1., 0.);
  // le centre agrandit ce qui est en face ; les bords compriment tout le reste du ciel
  float psi = 3.1416 * pow(rho, 2.1) * .985;
  vec3 Q = normalize(cross(F, E));
  float sw = .6 * pow(rho, 3.) + .04 * sin(uTime * .7 + rho * 9.) * rho; // l'espace tourne et ondule près du bord
  vec3 dir = F * cos(psi) + (E * cos(sw) + Q * sin(sw)) * sin(psi);
  vec3 col = textureCube(uCube, dir).rgb * 1.25;
  // bord : une couronne qui miroite (la lumière qui s'enroule autour de la gorge)
  float ang = atan(dot(e, Q), dot(e, E));
  float shim = .7 + .3 * sin(atan(e.y, e.x) * 7. + uTime * 2.1) * sin(atan(e.y, e.x) * 3. - uTime * 1.3);
  col += vec3(.75, .85, 1.1) * exp(-pow((rho - .985) / .03, 2.)) * .9 * shim;
  col *= .8 + .2 * smoothstep(.99, .75, rho);
  gl_FragColor = vec4(col * uOpen, 1.);
}`;

// Éclairs procéduraux : ligne brisée par déplacement du point milieu, ramifications, ruban à largeur décroissante.
const BOLT_MAXV = 1600;
const BOLT_COLORS = [[0.55, 0.72, 1.25], [0.75, 0.78, 0.85], [1, 1, 1.05], [0.45, 0.6, 1.35], [0.82, 0.88, 1.15]];
function boltPath(A, B, rough, depth) {
  let pts = [A.clone(), B.clone()];
  let amp = A.distanceTo(B) * rough;
  for (let d = 0; d < depth; d++) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], m = p.clone().add(q).multiplyScalar(0.5);
      const n = new THREE.Vector2(-(q.y - p.y), q.x - p.x).normalize();
      m.addScaledVector(n, (Math.random() - 0.5) * 2 * amp);
      out.push(m, q);
    }
    pts = out; amp *= 0.55;
  }
  return pts;
}
function buildBolt(geo, A, B, o) {
  const P = geo.attributes.position.array, C = geo.attributes.color.array, I = geo.index.array;
  let v = 0, ix = 0;
  const strip = (pts, w, bright) => {
    if (v + pts.length * 4 > BOLT_MAXV) return;
    for (const [mul, lum] of [[3.2, 0.18], [1, 1]]) { // halo large et pâle, puis cœur
      const base = v;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], r0 = pts[Math.max(0, i - 1)];
        const n = new THREE.Vector2(-(q.y - r0.y), q.x - r0.x).normalize();
        const ww = w * mul * (1 - 0.7 * i / pts.length);
        for (const sgn of [-1, 1]) {
          P[v * 3] = p.x + n.x * ww * sgn; P[v * 3 + 1] = p.y + n.y * ww * sgn; P[v * 3 + 2] = 0;
          const k = bright * lum;
          C[v * 3] = o.col[0] * k; C[v * 3 + 1] = o.col[1] * k; C[v * 3 + 2] = o.col[2] * k;
          v++;
        }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = base + i * 2;
        I[ix++] = a; I[ix++] = a + 1; I[ix++] = a + 2; I[ix++] = a + 1; I[ix++] = a + 3; I[ix++] = a + 2;
      }
    }
  };
  const main = boltPath(A, B, o.rough, 5);
  strip(main, o.w, o.bright);
  for (let k = 0; k < o.branches; k++) {
    const i0 = 4 + ((Math.random() * (main.length - 10)) | 0), p = main[i0];
    const dir = main[Math.min(main.length - 1, i0 + 3)].clone().sub(p).normalize();
    const ang = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.7);
    const d2 = new THREE.Vector2(dir.x * Math.cos(ang) - dir.y * Math.sin(ang), dir.x * Math.sin(ang) + dir.y * Math.cos(ang));
    const end = p.clone().addScaledVector(d2, A.distanceTo(B) * (0.12 + Math.random() * 0.3));
    strip(boltPath(p, end, o.rough * 1.2, 4), o.w * 0.5, o.bright * 0.7);
  }
  geo.setDrawRange(0, ix);
  geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.index.needsUpdate = true;
}

export class Wormhole {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    parent.add(this.group);
    this.pos = pos.clone();
    this.R = 3.0; // rayon de la gorge ouverte
    this.glow = glow;
    const metal = new THREE.MeshStandardMaterial({ color: '#a3aab5', metalness: 0.55, roughness: 0.42, emissive: '#1c2029' });
    const dark = new THREE.MeshStandardMaterial({ color: '#4a505b', metalness: 0.55, roughness: 0.5, emissive: '#0e1117' });
    const panel = new THREE.MeshStandardMaterial({ color: '#1f3358', metalness: 0.35, roughness: 0.35, emissive: '#081226' });
    this.lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.9, 1.3) });
    const fill = new THREE.PointLight(0xdfe8ff, 25, 40, 1); fill.position.set(3, 4, 5); this.group.add(fill);
    this.fill = fill;
    // L'anneau, face à l'arrivée (orienté dans prepare()).
    this.ring = new THREE.Group(); this.group.add(this.ring);
    const RR = this.RR = 9.5; // loin de la gorge : son reflet tombe derrière elle
    this.ring.add(new THREE.Mesh(new THREE.TorusGeometry(RR, 0.07, 10, 360), metal));
    this.ring.add(new THREE.Mesh(new THREE.TorusGeometry(RR - 0.09, 0.012, 6, 360), this.lit));
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * TAU, b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.2), dark);
      b.position.set(Math.cos(a) * RR, Math.sin(a) * RR, 0); b.rotation.z = a; this.ring.add(b);
    }
    const add = (o) => { this.ring.add(o); return o; };
    // Émetteurs + faisceaux de maintien (une fois le trou ouvert).
    this.emit = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + TAU / 24, g = new THREE.Group();
      g.position.set(Math.cos(a) * (RR - 0.12), Math.sin(a) * (RR - 0.12), 0); g.rotation.z = a;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.22, 10), dark); body.rotation.z = Math.PI / 2; body.position.x = -0.06; g.add(body);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.lit); tip.position.x = -0.19; g.add(tip);
      tip.visible = false; add(g);
      this.emit.push({ g, tip, a, cd: Math.random() });
    }
    // La station.
    const st = new THREE.Group(); st.position.set(0, RR + 0.36, 0); st.scale.setScalar(1.3); this.ring.add(st);
    const cyl = (r, l, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 16), m); c.rotation.z = Math.PI / 2; return c; };
    st.add(cyl(0.16, 0.9, metal));
    const m2 = cyl(0.12, 0.5, dark); m2.position.x = 0.65; st.add(m2);
    const m3 = cyl(0.12, 0.5, dark); m3.position.x = -0.65; st.add(m3);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), dark); neck.position.y = -0.17; st.add(neck);
    const hab = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 32), metal); hab.rotation.y = Math.PI / 2; st.add(hab);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.5), dark); arm.position.set(s * 0.65, 0, 0.3); st.add(arm);
      const pv = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.9), panel); pv.position.set(s * 0.65, 0, 0.98); st.add(pv);
      const pv2 = pv.clone(); pv2.position.z = -0.98; st.add(pv2);
      const arm2 = arm.clone(); arm2.position.z = -0.3; st.add(arm2);
    }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), dark); ant.position.set(0.2, 0.35, 0); st.add(ant);
    for (const x of [-0.25, 0, 0.25]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.01), this.lit); w.position.set(x, 0.06, 0.162); st.add(w); }
    // Impulsions.
    this.pulses = [];
    for (let k = 0; k < 24; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.8, 1.1, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.scale.setScalar(0.4); s.visible = false; this.ring.add(s);
      this.pulses.push({ s, live: false, t: 0, from: new THREE.Vector3() });
    }
    // Éclairs procéduraux : c'est la graine (puis la gorge) qui les lâche vers l'installation.
    this.bolts = [];
    for (let k = 0; k < 10; k++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BOLT_MAXV * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BOLT_MAXV * 3), 3));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(BOLT_MAXV * 3), 1));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.visible = false; this.ring.add(m);
      this.bolts.push({ m, t: 0, life: 0, A: new THREE.Vector2(), B: new THREE.Vector2(), opt: null });
    }
    this.boltAcc = 0; this.events = [];
    this.kick = 0;
    const bb = (fs, uniforms, size, blend, parent = this.group) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ vertexShader: BB_VS, fragmentShader: fs, uniforms,
        transparent: true, depthWrite: false, blending: blend }));
      m.frustumCulled = false; parent.add(m); return m;
    };
    this.swirlR = 4.1;
    this.swirl = bb(SWIRL_FS, { uTime: { value: 0 }, uCore: { value: 0.05 }, uOn: { value: 1 } }, 2, THREE.AdditiveBlending);
    this.swirl.scale.setScalar(this.swirlR); this.swirl.renderOrder = -1;
    this.germ = bb(GERM_FS, { uTime: { value: 0 }, uPow: { value: 0 }, uHot: { value: 0 }, uKick: { value: 0 }, uUnst: { value: 0 } }, 2, THREE.NormalBlending);
    this.shock = bb(SHOCK_FS, { uT: { value: 0 } }, 2, THREE.AdditiveBlending); this.shock.visible = false;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(3, 3, 3.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.group.add(this.flash);
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ vertexShader: THROAT_VS, fragmentShader: THROAT_FS,
      uniforms: { uCube: { value: null }, uC: { value: this.pos }, uR: { value: 1 }, uOpen: { value: 0 }, uTime: { value: 0 } } }));
    this.throat.visible = false; this.group.add(this.throat);
    this.stage = 'germ'; this.t = 0; this.open = 0; this.size = 0; this.germR = 0;
    this.screenFlash = 0; this.shake = 0;
    // Seuls le cœur (graine, gorge) et l'éclair de l'implosion se dessinent par-dessus la lentille.
    for (const o of [this.germ, this.shock, this.flash, this.throat]) o.traverse((c) => c.layers.set(2));
    fill.layers.enable(2);
  }

  // L'autre côté : un autre système, rendu une fois dans un cube.
  prepare(renderer, forward) {
    const other = new THREE.Scene();
    const F = forward.clone().normalize();
    const Up = new THREE.Vector3(0, 1, 0), Sd = new THREE.Vector3().crossVectors(F, Up).normalize(), U2 = new THREE.Vector3().crossVectors(Sd, F);
    const at = (f, s, u) => F.clone().multiplyScalar(f).addScaledVector(Sd, s).addScaledVector(U2, u);
    // ciel : une nébuleuse peinte (poussière ambrée, gaz bleu-vert), très douce
    other.add(new THREE.Mesh(new THREE.SphereGeometry(8000, 64, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 vD; ${WNOISE}
        void main(){
          float n = fbm(vD * 2.2 + 3.), m = fbm(vD * 4.5 - 2.), d = fbm(vD * 9. + 7.);
          float band = exp(-pow(dot(vD, normalize(vec3(.2, 1., .3))) / .35, 2.));
          vec3 gas = vec3(.10, .32, .36) * smoothstep(.45, .8, n) + vec3(.42, .22, .10) * smoothstep(.5, .85, m) * band;
          gas *= .55 + .9 * band;
          gas *= 1. - .7 * smoothstep(.55, .75, d) * band; // filaments sombres de poussière
          gl_FragColor = vec4(gas * .55 + vec3(.012, .014, .03), 1.);
        }`,
    })));
    const n = 3000, P = new Float32Array(n * 3), Cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(5000);
      P.set([v.x, v.y, v.z], i * 3);
      const w = 0.3 + Math.pow(Math.random(), 3) * 1.1, t = Math.random();
      Cc.set([w * (0.95 + 0.15 * t), w * 0.93, w * (1.1 - 0.25 * t)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
    other.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true })));
    // l'étoile de l'autre côté, blanc-bleu, un peu de côté
    const starPos = at(0.15, -1, 0.3).normalize().multiplyScalar(3000); // sur le côté : la géante est vue en croissant
    const sp = (c, s) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); o.position.copy(starPos); o.scale.setScalar(s); other.add(o); };
    sp(new THREE.Color(0.7, 0.85, 1.4), 1400); sp(new THREE.Color(2.5, 2.7, 3.2), 220);
    const sun = new THREE.DirectionalLight(0xe8f0ff, 2.2); sun.position.copy(starPos); other.add(sun);
    other.add(new THREE.AmbientLight(0x40506a, 0.8));
    // une géante annelée au premier plan, éclairée de côté (croissant)
    const tex = document.createElement('canvas'); tex.width = 4; tex.height = 256;
    const cx = tex.getContext('2d');
    for (let y = 0; y < 256; y++) {
      const v = 0.62 + 0.25 * Math.sin(y * 0.19) + 0.13 * Math.sin(y * 0.061 + 1.3);
      cx.fillStyle = `rgb(${(150 * v) | 0},${(120 * v) | 0},${(85 * v) | 0})`; cx.fillRect(0, y, 4, 1);
    }
    const pm = new THREE.MeshStandardMaterial({ roughness: 0.85, map: new THREE.CanvasTexture(tex) }); pm.map.colorSpace = THREE.SRGBColorSpace;
    const pl = new THREE.Mesh(new THREE.SphereGeometry(95, 64, 32), pm);
    pl.position.copy(at(330, 150, -70)); pl.rotation.z = 0.35; other.add(pl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(125, 200, 128), new THREE.MeshStandardMaterial({ color: '#cfd8e6', side: THREE.DoubleSide, transparent: true, opacity: 0.55, roughness: 1 }));
    ring.position.copy(pl.position); ring.lookAt(pl.position.clone().addScaledVector(U2, 0.55).addScaledVector(F, -1).addScaledVector(Sd, 0.2)); other.add(ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 16), new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 1 }));
    moon.position.copy(at(300, -60, 90)); other.add(moon);
    const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(1, 20000, rt);
    cam.update(renderer, other);
    this.throat.material.uniforms.uCube.value = rt.texture;
    this.group.updateMatrixWorld(true);
    this.ring.lookAt(this.pos.clone().sub(F).addScaledVector(Sd, 0.38).addScaledVector(U2, 0.22));
  }

  // w : { on, grow (0 à 1), power (0 à 1), stab (émetteurs achetés), open, instant }
  update(dt, time, w) {
    this.group.visible = !!w.on;
    this.screenFlash = 0; this.shake = 0;
    if (!w.on) return;
    if (w.open && this.stage === 'germ') { this.stage = w.instant ? 'open' : 'collapse'; this.t = 0; this.sucked = this.boomed = false; if (w.instant) this.open = 1; }
    if (!w.open && this.stage !== 'germ') { this.stage = 'germ'; this.open = 0; }
    this.t += dt;
    const target = 0.5 + 2.2 * w.grow;
    this.size += (target - this.size) * Math.min(1, dt * 1.5);
    // Tension : monte avec la croissance (quadratique : surtout vers la fin).
    let tension = Math.pow(w.grow, 2.5);
    let germScale = this.size, hot = 0, shockT = -1, flash = 0;
    const T = this.t;
    if (this.stage === 'collapse') {
      // 0–2,5 s : tempête (instabilité maximale, éclairs) ; 2,5–3,1 s : contraction ;
      // 3,1 s : éclair aveuglant, secousse, onde de choc ; 3,3–6,3 s : ouverture.
      tension = 1;
      if (T < 2.5) { germScale = this.size * (1 + 0.15 * (T / 2.5)) * (1 + 0.03 * Math.sin(T * 50)); hot = 0.5 * T / 2.5; }
      else if (T < 3.1) { if (!this.sucked) { this.sucked = true; this.events.push({ type: 'suck' }); } const k = (T - 2.5) / 0.6; germScale = this.size * 1.15 * (1 - k * k * 0.99); hot = 0.5 + 0.5 * k; }
      else {
        germScale = 0; tension = 0;
        if (!this.boomed) { this.boomed = true; this.events.push({ type: 'boom' }); }
        const u = T - 3.1;
        shockT = Math.min(1, u / 3);
        flash = Math.max(0, 1 - u / 1.2);
        this.screenFlash = u < 0.15 ? 1 : Math.max(0, 1 - (u - 0.15) / 1.6) ** 1.6;
        this.shake = Math.max(0, 1 - u / 1.4);
        this.open = Math.min(1, Math.max(0, (u - 0.2) / 3));
      }
      if (T > 6.5) this.stage = 'open';
    } else if (this.stage === 'open') { germScale = 0; tension = 0; this.open = Math.min(1, this.open + dt * 0.4); }
    this.germR = germScale * 0.3;
    this.germ.visible = germScale > 0.001;
    this.germ.scale.setScalar(germScale * 2);
    this.kick = Math.max(0, this.kick - dt * 3);
    const gu = this.germ.material.uniforms;
    gu.uTime.value = time; gu.uPow.value = w.power; gu.uHot.value = hot; gu.uKick.value = this.kick;
    gu.uUnst.value = Math.min(1, tension);
    const o = this.open * this.open * (3 - 2 * this.open);
    this.radius = this.R * o;
    const su = this.swirl.material.uniforms;
    su.uTime.value = time;
    su.uCore.value = Math.max(this.germR, this.radius) / this.swirlR;
    su.uOn.value = this.stage === 'collapse' ? (T < 3.1 ? 1 : 0) : this.stage === 'open' ? 0 : 0.6 + 0.4 * w.grow;
    this.shock.visible = shockT >= 0 && shockT < 1;
    this.shock.scale.setScalar(40); this.shock.material.uniforms.uT.value = Math.max(0, shockT);
    this.flash.material.opacity = flash; this.flash.scale.setScalar(3 + 30 * (1 - flash));
    this.fill.intensity = 25 + 400 * flash;
    // Gorge ouverte : elle respire un peu, la lumière de l'autre côté déborde.
    const breathe = this.stage === 'open' ? 1 + 0.012 * Math.sin(time * 1.3) : 1;
    this.throat.visible = o > 0.002;
    this.throat.scale.setScalar(Math.max(0.001, this.radius * breathe));
    const tu = this.throat.material.uniforms;
    tu.uR.value = Math.max(0.001, this.radius * breathe); tu.uOpen.value = Math.min(1, o * 1.5); tu.uTime.value = time;
    // Émetteurs : tirent pendant la graine (de plus en plus vite), puis maintiennent la gorge par des faisceaux.
    const nOn = Math.min(12, w.stab | 0);
    this.lit.color.setRGB(0.45 + 0.35 * w.power + 0.4 * tension, 0.6 + 0.4 * w.power + 0.4 * tension, 0.9 + 0.5 * w.power + 0.6 * tension);
    const firing = this.stage === 'germ' || (this.stage === 'collapse' && T < 3.1);
    this.emit.forEach((e, i) => {
      e.tip.visible = i < nOn || this.stage !== 'germ';
      if (!firing || (i >= nOn && this.stage === 'germ')) return;
      e.cd -= dt * (0.35 + 1.2 * w.power) * (1 + 4 * tension);
      if (e.cd > 0) return;
      e.cd = 1 + Math.random() * 0.6;
      const p = this.pulses.find((q) => !q.live);
      if (!p) return;
      p.live = true; p.t = 0;
      p.from.set(Math.cos(e.a) * (this.RR - 0.32), Math.sin(e.a) * (this.RR - 0.32), 0);
    });
    for (const p of this.pulses) {
      if (!p.live) { p.s.visible = false; continue; }
      p.t += dt * 1.4 * (4.4 / this.RR) * (1 + tension);
      const k = Math.min(1, p.t), end = this.germR / Math.max(0.01, p.from.length());
      p.s.visible = firing;
      p.s.position.copy(p.from).multiplyScalar(1 - k * (1 - end));
      p.s.material.opacity = 0.5 + 0.5 * k;
      if (k >= 1) { p.live = false; this.kick = Math.min(1, this.kick + 0.35); }
    }
    // Éclairs : la graine en lâche de plus en plus en mûrissant ; une tempête avant l'implosion ;
    // la gorge ouverte en lâche encore, rarement.
    const src = germScale > 0.02 ? this.germR : this.radius;
    const rate = this.stage === 'collapse' ? (T < 3.1 ? 22 : 0) : this.stage === 'open' ? 0.35 * o : 0.15 + 9 * Math.pow(tension, 1.3);
    this.boltAcc += dt * rate;
    while (this.boltAcc >= 1) {
      this.boltAcc -= Math.random() + 0.5;
      const b = this.bolts.find((q) => q.t >= q.life);
      if (b && src > 0.02) this.strike(b, src, this.stage === 'collapse' ? 0.4 + 0.6 * Math.random() : Math.random() * (0.3 + 0.7 * tension));
    }
    for (const b of this.bolts) {
      if (b.t >= b.life) { b.m.visible = false; continue; }
      b.t += dt;
      b.m.visible = true;
      b.m.material.opacity = (0.55 + 0.45 * Math.random()) * (1 - Math.pow(b.t / b.life, 3));
      if (Math.random() < 0.12) buildBolt(b.m.geometry, b.A, b.B, b.opt); // il se redessine : l'arc tremble
    }
  }

  // Un éclair : point de départ sur le bord de la graine, arrivée sur l'installation ou dans le vide.
  strike(b, src, size) {
    const a0 = Math.random() * TAU;
    b.A.set(Math.cos(a0), Math.sin(a0)).multiplyScalar(src * 1.03);
    const kind = Math.random();
    let tgtA, tgtR;
    if (size > 0.55 && kind < 0.6) { const e = this.emit[(Math.random() * 12) | 0]; tgtA = e.a; tgtR = this.RR - 0.3; } // frappe un émetteur
    else if (size > 0.7) { tgtA = Math.PI / 2 + (Math.random() - 0.5) * 0.25; tgtR = this.RR + 0.2; } // frappe la station
    else { tgtA = a0 + (Math.random() - 0.5) * 1.4; tgtR = src + (this.RR - src) * (0.15 + 0.6 * Math.random() * (0.4 + size)); } // se perd dans le vide
    const da = Math.atan2(Math.sin(tgtA - a0), Math.cos(tgtA - a0));
    b.B.set(Math.cos(a0 + da), Math.sin(a0 + da)).multiplyScalar(tgtR);
    const pal = BOLT_COLORS[(Math.random() * BOLT_COLORS.length) | 0];
    b.opt = { w: 0.008 + size * (0.02 + 0.03 * Math.random()), col: pal, bright: 0.8 + size * 1.4, rough: 0.12 + Math.random() * 0.18, branches: size > 0.3 ? 1 + ((Math.random() * 4 * size) | 0) : (Math.random() < 0.3 ? 1 : 0) };
    buildBolt(b.m.geometry, b.A, b.B, b.opt);
    b.t = 0; b.life = 0.06 + Math.random() * 0.12 + size * 0.22;
    if (Math.random() < 0.5 || size > 0.5) this.events.push({ type: 'zap', size });
  }

  // Les événements sonores du trou de ver depuis la dernière image.
  drain() { const e = this.events; this.events = []; return e; }

  // Pour la passe de lentille gravitationnelle.
  lens() {
    if (!this.group.visible) return { pos: this.pos, R: 0, k: 0 };
    if (this.radius > 0.01) return { pos: this.pos, R: this.radius, k: Math.min(1, this.open * 1.2) };
    return { pos: this.pos, R: this.germR, k: 1 };
  }
}
