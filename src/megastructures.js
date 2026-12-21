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
// Germe : un plasma tourbillonnant aux couleurs changeantes, bord déchiqueté, cœur brillant.
const GERM_FS = /* glsl */`
uniform float uTime, uPow, uHot;
varying vec2 vUv;
${WNOISE}
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  float tw = uTime * (.6 + uPow);
  vec2 q = vec2(cos(a + tw * .4 / (r + .3)), sin(a + tw * .4 / (r + .3))) * r;
  float n = fbm(vec3(q * 3.2, tw * .35));
  float n2 = fbm(vec3(q * 7. + 3., tw * .6));
  float edge = .52 + .16 * (n - .5) + .06 * sin(a * 7. + tw * 2.);
  float body = smoothstep(edge, edge - .25, r);
  float core = exp(-r * r * 40.) * (.55 + .2 * sin(uTime * 7.));
  vec3 pal = .5 + .5 * cos(6.2832 * (n * 1.6 + uTime * .05 + vec3(0., .38, .72)));
  pal = pow(pal, vec3(1.6));
  vec3 col = pal * body * (.35 + .8 * n2) + vec3(1., .9, 1.1) * core;
  float halo = smoothstep(1., edge, r) * (1. - body) * .35 * (n2 + .2);
  col += pal * halo;
  col *= 1. + uHot * 1.2;
  float al = clamp(body + halo + core, 0., 1.);
  gl_FragColor = vec4(col * al, al);
}`;
// Onde de choc de l'implosion : un anneau qui s'étend et s'efface.
const SHOCK_FS = /* glsl */`
uniform float uT;
varying vec2 vUv;
void main(){
  float r = length(vUv), R = uT;
  float ring = exp(-pow((r - R) / (.015 + .03 * uT), 2.)) * (1. - uT) * .8;
  vec3 col = mix(vec3(1.4, 1.2, 2.), vec3(.5, .8, 2.), uT) * ring;
  gl_FragColor = vec4(col, ring);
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
  float psi = 3.1416 * pow(rho, 1.7) * .985;
  // léger entraînement de l'espace : la vue tourne un peu plus vers le bord
  vec3 Q = normalize(cross(F, E));
  float sw = .5 * pow(rho, 3.) * sin(uTime * .05 + 1.);
  vec3 dir = F * cos(psi) + (E * cos(sw) + Q * sin(sw)) * sin(psi);
  vec3 col = textureCube(uCube, dir).rgb;
  // l'anneau de photons au bord, et l'assombrissement juste avant
  col *= .75 + .25 * smoothstep(.98, .7, rho);
  col += vec3(.6, .7, 1.) * exp(-pow((rho - .997) / .006, 2.)) * .35;
  gl_FragColor = vec4(col * uOpen, 1.);
}`;

export class Wormhole {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    parent.add(this.group);
    this.pos = pos.clone();
    this.R = 2.2; // rayon de la gorge ouverte (Colosse ≈ 2,1)
    this.glow = glow;
    const metal = new THREE.MeshStandardMaterial({ color: '#9aa2ae', metalness: 0.6, roughness: 0.4, emissive: '#1e222b' });
    this.lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.2, 1.7) });
    const fill = new THREE.PointLight(0xdfe8ff, 20, 30, 1); fill.position.set(3, 4, 3); this.group.add(fill);
    // Stabilisateurs : de petits satellites sur trois orbites inclinées.
    this.sats = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), metal); b.scale.y = 1.8; g.add(b);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.007, 6, 24), this.lit); g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.4, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
      this.group.add(beam);
      g.visible = false; this.group.add(g);
      this.sats.push({ g, ring, beam, ph: (i / 8) * TAU, tilt: [0.3, -0.5, 1.1][i % 3], sp: 0.5 + (i % 3) * 0.15 });
    }
    const bb = (fs, uniforms, size) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ vertexShader: BB_VS, fragmentShader: fs, uniforms,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.frustumCulled = false; this.group.add(m); return m;
    };
    this.germ = bb(GERM_FS, { uTime: { value: 0 }, uPow: { value: 0 }, uHot: { value: 0 } }, 2);
    this.shock = bb(SHOCK_FS, { uT: { value: 0 } }, 2); this.shock.visible = false;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(2.5, 2.3, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.group.add(this.flash);
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ vertexShader: THROAT_VS, fragmentShader: THROAT_FS,
      uniforms: { uCube: { value: null }, uC: { value: this.pos }, uR: { value: 1 }, uOpen: { value: 0 }, uTime: { value: 0 } } }));
    this.throat.visible = false; this.group.add(this.throat);
    this.stage = 'germ'; this.t = 0; this.open = 0; this.size = 0;
  }

  // L'autre côté : un autre système (étoile, planète annelée, nébuleuse), rendu une fois dans un cube.
  prepare(renderer, forward) {
    const other = new THREE.Scene();
    const F = forward.clone().normalize();
    const Up = new THREE.Vector3(0, 1, 0), Sd = new THREE.Vector3().crossVectors(F, Up).normalize(), U2 = new THREE.Vector3().crossVectors(Sd, F);
    const at = (f, s, u) => F.clone().multiplyScalar(f).addScaledVector(Sd, s).addScaledVector(U2, u);
    // étoiles
    const n = 2500, P = new Float32Array(n * 3), Cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(5000);
      P.set([v.x, v.y, v.z], i * 3);
      const w = 0.25 + Math.pow(Math.random(), 3) * 0.9, t = Math.random();
      Cc.set([w * (0.9 + 0.2 * t), w * 0.92, w * (1.15 - 0.3 * t)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
    other.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, vertexColors: true })));
    // nébuleuse : de grands voiles colorés, autres teintes que chez nous
    const neb = [['#2fb7a8', 0.4, 0.2, 2600], ['#e0702f', -0.5, 0.3, 2200], ['#b03fd0', 0.1, -0.45, 2400], ['#2f6fe0', -0.2, -0.1, 3000], ['#d9b44a', 0.6, -0.3, 1600]];
    for (const [c, s, u, sz] of neb) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: c, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.5, depthWrite: false }));
      sp.position.copy(at(1, s, u).normalize().multiplyScalar(4000)); sp.scale.setScalar(sz * 1.9); other.add(sp);
    }
    // l'étoile de l'autre côté
    const starPos = at(0.35, -1, 0.45).normalize().multiplyScalar(3000); // de côté : la planète est éclairée à moitié
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: new THREE.Color(1.6, 1.3, 0.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    star.position.copy(starPos); star.scale.setScalar(900); other.add(star);
    const star2 = star.clone(); star2.material = star.material.clone(); star2.material.color = new THREE.Color(3, 2.8, 2.4); star2.scale.setScalar(160); other.add(star2);
    const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.position.copy(starPos); other.add(sun);
    other.add(new THREE.AmbientLight(0x223344, 0.25));
    // une planète annelée au premier plan
    const pl = new THREE.Mesh(new THREE.SphereGeometry(70, 64, 32), new THREE.MeshStandardMaterial({ color: '#c79a6a', roughness: 0.9 }));
    const tex = document.createElement('canvas'); tex.width = 4; tex.height = 256;
    const cx = tex.getContext('2d');
    for (let y = 0; y < 256; y++) { const v = 0.6 + 0.4 * Math.sin(y * 0.21) * Math.sin(y * 0.047 + 1); cx.fillStyle = `rgb(${200 * v | 0},${150 * v | 0},${110 * v | 0})`; cx.fillRect(0, y, 4, 1); }
    pl.material.map = new THREE.CanvasTexture(tex); pl.material.map.colorSpace = THREE.SRGBColorSpace;
    pl.position.copy(at(300, 45, -28)); other.add(pl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(95, 150, 96), new THREE.MeshStandardMaterial({ color: '#d8c4a0', side: THREE.DoubleSide, transparent: true, opacity: 0.6, roughness: 1 }));
    ring.position.copy(pl.position); ring.lookAt(pl.position.clone().add(new THREE.Vector3(0.3, 1, 0.2))); other.add(ring);
    const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(1, 20000, rt);
    cam.update(renderer, other);
    this.throat.material.uniforms.uCube.value = rt.texture;
  }

  // w : { on, grow (0 à 1), power (0 à 1), stab (nombre), open, instant }
  update(dt, time, w) {
    this.group.visible = !!w.on;
    if (!w.on) return;
    if (w.open && this.stage === 'germ') { this.stage = w.instant ? 'open' : 'collapse'; this.t = 0; if (w.instant) this.open = 1; }
    if (!w.open && this.stage !== 'germ') { this.stage = 'germ'; this.open = 0; }
    this.t += dt;
    // Taille du germe : suit la croissance, sans à-coups.
    const target = 0.45 + 1.6 * w.grow;
    this.size += (target - this.size) * Math.min(1, dt * 1.5);
    let germScale = this.size, hot = 0, shockT = -1, flash = 0;
    if (this.stage === 'collapse') {
      // 0 à 1,6 s : le germe se contracte et chauffe ; 1,6 s : flash ; ensuite la gorge s'ouvre.
      const T = this.t;
      if (T < 1.6) { const k = T / 1.6; germScale = this.size * (1 - k * k * 0.97) * (1 + 0.08 * Math.sin(T * 40)); hot = k * k; }
      else { germScale = 0; shockT = Math.min(1, (T - 1.6) / 2.2); flash = Math.max(0, 1 - (T - 1.6) / 0.9); this.open = Math.min(1, Math.max(0, (T - 1.9) / 2.5)); }
      if (T > 4.5) this.stage = 'open';
    } else if (this.stage === 'open') { germScale = 0; this.open = Math.min(1, this.open + dt * 0.5); }
    this.germ.visible = germScale > 0.001;
    this.germ.scale.setScalar(germScale * 2);
    const gu = this.germ.material.uniforms;
    gu.uTime.value = time; gu.uPow.value = w.power; gu.uHot.value = hot;
    this.shock.visible = shockT >= 0 && shockT < 1;
    this.shock.scale.setScalar(9); this.shock.material.uniforms.uT.value = Math.max(0, shockT);
    this.flash.material.opacity = flash * 0.7; this.flash.scale.setScalar(1.5 + 5 * (1 - flash));
    // La gorge : une ouverture qui s'évase en douceur.
    const o = this.open * this.open * (3 - 2 * this.open);
    this.radius = this.R * o;
    this.throat.visible = o > 0.002;
    this.throat.scale.setScalar(Math.max(0.001, this.radius));
    const tu = this.throat.material.uniforms;
    tu.uR.value = Math.max(0.001, this.radius); tu.uOpen.value = Math.min(1, o * 1.5); tu.uTime.value = time;
    // Stabilisateurs : en orbite autour du germe (puis de la gorge), un faisceau vers le centre tant que c'est un germe.
    const orbit = Math.max(germScale * 0.75, this.radius) + 0.5;
    const nVis = Math.min(8, w.stab | 0);
    this.lit.color.setRGB(0.35 + 0.25 * w.power, 0.5 + 0.3 * w.power, 0.75 + 0.35 * w.power);
    this.sats.forEach((s, i) => {
      const vis = i < nVis;
      s.g.visible = vis;
      const a = s.ph + time * s.sp * 0.4;
      s.g.position.set(Math.cos(a) * orbit, Math.sin(a) * Math.sin(s.tilt) * orbit, Math.sin(a) * Math.cos(s.tilt) * orbit);
      s.ring.rotation.x += dt * 2;
      const P = s.g.position, len = Math.max(0.01, P.length() - germScale * 0.5);
      s.beam.visible = vis && this.stage === 'germ' && germScale > 0.01;
      s.beam.scale.set(1, len, 1);
      s.beam.position.copy(P).multiplyScalar(1 - len / 2 / Math.max(0.01, P.length()));
      s.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), P.clone().normalize());
      s.beam.material.opacity = 0.25 + 0.35 * w.power * (0.6 + 0.4 * Math.sin(time * 13 + i));
    });
  }

  // Pour la passe de lentille gravitationnelle : position, rayon de la gorge, intensité.
  lens() { return { pos: this.pos, R: this.radius || 0, k: this.group.visible ? Math.min(1, this.open * 1.2) : 0 }; }
}
