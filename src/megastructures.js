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
// Porte spatiale (phase III) : des anneaux coaxiaux, comme un accélérateur, qui tournent
// en sens alternés ; des arcs électriques sautent d'un anneau à l'autre ; une fois terminée,
// un voile lumineux occupe le centre.
// ---------------------------------------------------------------------------
const PORTAL_FS = /* glsl */`
uniform float uTime; uniform float uOn;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p=vUv*2.0-1.0; float r=length(p);
  if(r>1.0) discard;
  float sw=fbm(vec3(p*2.2, uTime*0.25)+vec3(atan(p.y,p.x)*0.6,0.0,0.0),4)*0.5+0.5;
  float ring=smoothstep(1.0,0.75,r);
  vec3 c=mix(vec3(0.25,0.55,1.0),vec3(0.75,0.95,1.0),sw)*(0.35+0.9*sw);
  gl_FragColor=vec4(c*ring*uOn*0.8,ring*uOn*0.6);
}`;
const PORTAL_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

export class Gate {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    this.group.lookAt(0, 0, 0); // l'axe de la porte pointe vers l'étoile
    parent.add(this.group);
    this.R = 46;
    this.N = 6;
    this.rings = [];
    const metal = new THREE.MeshStandardMaterial({ color: '#5d6472', metalness: 0.85, roughness: 0.35 });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 2.2) });
    for (let i = 0; i < this.N; i++) {
      const z = (i - (this.N - 1) / 2) * 30;
      const scale = 1 - Math.abs(i - (this.N - 1) / 2) * 0.06;
      const g = new THREE.Group();
      g.position.z = z;
      g.scale.setScalar(scale);
      const body = new THREE.Mesh(new THREE.TorusGeometry(this.R, 2.2, 12, 160), metal);
      const line = new THREE.Mesh(new THREE.TorusGeometry(this.R - 2.3, 0.45, 6, 160), glowMat);
      // Aimants : des blocs réguliers sur l'anneau.
      const mags = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 7, 6), metal, 24);
      const d = new THREE.Object3D();
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU;
        d.position.set(Math.cos(a) * this.R, Math.sin(a) * this.R, 0);
        d.rotation.set(0, 0, a);
        d.updateMatrix();
        mags.setMatrixAt(k, d.matrix);
      }
      g.add(body, line, mags);
      g.visible = false;
      this.group.add(g);
      this.rings.push({ g, body, line, mags, z, scale, built: 0 });
    }
    // Arcs électriques : segments brisés, régénérés en permanence.
    this.arcs = [];
    const arcMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.4, 3.4, 4.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 22; k++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3));
      const l = new THREE.Line(geo, arcMat.clone());
      l.visible = false;
      this.group.add(l);
      this.arcs.push({ l, t: 0, life: 0 });
    }
    this.portal = new THREE.Mesh(new THREE.CircleGeometry(this.R - 3, 96), new THREE.ShaderMaterial({
      vertexShader: PORTAL_VS, fragmentShader: PORTAL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOn: { value: 0 } },
    }));
    this.group.add(this.portal);
    this.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.7, 1.2, 2.0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.core.scale.setScalar(this.R * 3);
    this.group.add(this.core);
    this.light = new THREE.PointLight(0x9fd8ff, 0, 600, 1.2);
    this.group.add(this.light);
  }

  // progress : 0 à 1 (anneaux construits) ; power : énergie des condensateurs (0 à 1).
  update(dt, time, progress, power) {
    const per = 1 / this.N;
    let lastBuilt = -1;
    this.rings.forEach((r, i) => {
      const f = THREE.MathUtils.clamp((progress - i * per) / per, 0, 1);
      r.g.visible = f > 0;
      if (f > 0 && Math.abs(f - r.built) > 0.01) {
        // Anneau en construction : seule une portion de l'arc existe.
        r.body.geometry.dispose();
        r.body.geometry = new THREE.TorusGeometry(this.R, 2.2, 12, 160, Math.max(0.02, f) * TAU);
        r.line.visible = f >= 1;
        r.mags.count = Math.floor(f * 24);
        r.built = f;
      }
      if (f >= 1) lastBuilt = i;
      r.g.rotation.z += dt * (i % 2 ? 0.25 : -0.18) * (0.3 + power);
    });
    const done = progress >= 1;
    // Arcs entre anneaux terminés voisins ; plus nombreux avec l'énergie.
    for (const a of this.arcs) {
      a.t += dt;
      if (a.t > a.life) {
        a.t = 0; a.life = 0.06 + Math.random() * 0.12;
        const can = lastBuilt >= 1 && Math.random() < 0.25 + power * 0.7;
        a.l.visible = can;
        if (!can) continue;
        const i = Math.floor(Math.random() * lastBuilt);
        const r1 = this.rings[i], r2 = this.rings[i + 1];
        const ang = Math.random() * TAU, ang2 = ang + (Math.random() - 0.5) * 0.5;
        const P = a.l.geometry.attributes.position.array;
        const n = P.length / 3;
        for (let k = 0; k < n; k++) {
          const t = k / (n - 1);
          const an = ang + (ang2 - ang) * t;
          const rr = this.R * (r1.scale + (r2.scale - r1.scale) * t) + (k && k < n - 1 ? (Math.random() - 0.5) * 7 : 0) - 1.5;
          P[k * 3] = Math.cos(an) * rr + (k && k < n - 1 ? (Math.random() - 0.5) * 4 : 0);
          P[k * 3 + 1] = Math.sin(an) * rr + (k && k < n - 1 ? (Math.random() - 0.5) * 4 : 0);
          P[k * 3 + 2] = r1.z + (r2.z - r1.z) * t;
        }
        a.l.geometry.attributes.position.needsUpdate = true;
        a.l.material.opacity = 0.6 + Math.random() * 0.4;
      }
    }
    const on = done ? 0.35 + 0.65 * power : 0;
    this.portal.material.uniforms.uOn.value += (on - this.portal.material.uniforms.uOn.value) * Math.min(1, dt * 1.5);
    this.portal.material.uniforms.uTime.value = time;
    this.core.material.opacity = 0.08 * power + 0.18 * this.portal.material.uniforms.uOn.value;
    this.light.intensity = 450 * (0.2 * power + this.portal.material.uniforms.uOn.value);
  }
}
