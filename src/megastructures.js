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
// Porte spatiale (phase III) : une chaîne de modules relais qui flottent en ligne, sans se toucher.
// Chaque module porte un émetteur dans l'axe ; un arc électrique saute d'émetteur en émetteur,
// et une fois la porte lancée, des traînées d'énergie filent le long de toute la chaîne.
// Les modules se construisent un à un, de la culasse vers l'avant.
// ---------------------------------------------------------------------------
const TRAIL_VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const TRAIL_FS = /* glsl */`
uniform float uTime, uSeed, uOn; uniform vec3 uColor;
varying vec2 vUv;
void main(){
  float x = vUv.x;
  float s = fract(x * 5. - uTime * .55 + uSeed);
  float streak = smoothstep(0., .55, s) * (1. - smoothstep(.55, 1., s));
  float ends = smoothstep(0., .08, x) * (1. - smoothstep(.9, 1., x));
  float a = (0.25 + 0.75 * streak) * ends * uOn;
  gl_FragColor = vec4(uColor * a, a);
}`;

export class Gate {
  constructor(parent, pos, glow) {
    this.group = new THREE.Group();
    this.group.position.copy(pos);
    this.group.lookAt(pos.clone().multiplyScalar(2));
    parent.add(this.group);
    const N = this.N = 8, SP = 74;
    this.L = (N - 1) * SP;
    // L'axe de la chaîne : une légère courbe.
    const axis = (u) => new THREE.Vector3(0, 26 * (1 - (2 * u - 1) ** 2), -this.L / 2 + u * this.L);
    this.axis = axis;
    const hull = new THREE.MeshStandardMaterial({ color: '#5f6570', metalness: 0.6, roughness: 0.48 });
    const dark = new THREE.MeshStandardMaterial({ color: '#3a3e47', metalness: 0.55, roughness: 0.6 });
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.0, 1.25) });
    const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.2, 2.9) });
    const box = (w, h, d, m, x, y, z, rz = 0, ry = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); return o;
    };
    this.mods = [];
    this.tipSprites = [];
    const spr = (col, s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.scale.setScalar(s); return sp;
    };
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const g = new THREE.Group();
      g.position.copy(axis(u));
      const d = axis(Math.min(1, u + 0.01)).sub(axis(Math.max(0, u - 0.01)));
      g.rotation.x = -Math.atan2(d.y, d.z);
      const side = i % 2 ? 1 : -1; // les bras alternent de côté, comme une colonne vertébrale
      // Coque centrale et émetteur dans l'axe.
      g.add(box(14, 9, 16, hull, 0, 0, 0));
      g.add(box(10, 4, 12, dark, 0, -6, -1));
      const em = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 36, 16), dark);
      em.rotation.x = Math.PI / 2; g.add(em);
      for (const z of [-18, 18]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 3, 16), hull);
        ring.rotation.x = Math.PI / 2; ring.position.z = z * 0.82; g.add(ring);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 8), tipMat);
        tip.position.z = z; g.add(tip);
        const sp = spr(new THREE.Color(0.7, 1.2, 2.0), 11); sp.position.z = z; g.add(sp);
        this.tipSprites.push(sp);
      }
      // Tour de commande, avec ses baies éclairées.
      g.add(box(7, 22, 9, hull, 0, 15, -2, 0));
      g.add(box(9, 5, 12, dark, 0, 27, -3));
      for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) g.add(box(0.4, 2.6, 4.5, lit, sx * 3.7, 9 + k * 5, -2));
      g.add(box(0.4, 1.6, 8, lit, 4.6, 27, -3)); g.add(box(0.4, 1.6, 8, lit, -4.6, 27, -3));
      // Bras coudé : il part sur le côté puis remonte.
      const arm = new THREE.Group(); arm.rotation.y = Math.PI / 2 - 0.35 * side; // vers l'arrière, en remontant
      arm.add(box(26, 4.2, 7, hull, 18, 2, 0, 0.18));
      arm.add(box(20, 3.8, 6.5, hull, 38, 9.5, 0, 0.62));
      arm.add(box(10, 6, 9, dark, 31, 5, 0, 0.4));
      for (let k = 0; k < 3; k++) arm.add(box(4, 0.4, 3, lit, 12 + k * 7, 4.6 + k * 1.3, 0, 0.18));
      arm.add(box(3.5, 0.4, 3, lit, 39, 13.2, 0, 0.62));
      // grilles d'aération
      for (let k = 0; k < 4; k++) arm.add(box(0.5, 3, 7.4, dark, 28 + k * 1.6, 3.5 + k * 0.6, 0, 0.4));
      g.add(arm);
      // Antennes qui pendent sous le module, lumière au bout.
      for (const [x, z, h] of [[0, 4, 20], [side * 26, 0, 14], [-side * 6, -5, 12]]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, h, 6), dark);
        ant.position.set(x, -6 - h / 2, z); g.add(ant);
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), lit); l.position.set(x, -6 - h, z); g.add(l);
      }
      g.visible = false;
      this.group.add(g);
      this.mods.push(g);
    }
    // Arcs électriques entre émetteurs voisins : un cœur lumineux et des filaments qui sautent.
    this.gaps = [];
    const boltMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.2, 3.0, 4.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < N - 1; i++) {
      const a = this.mods[i].localToWorld(new THREE.Vector3(0, 0, 18)); this.group.worldToLocal(a);
      this.mods[i].updateMatrixWorld();
    }
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < N - 1; i++) {
      const A = new THREE.Vector3(0, 0, 18).applyMatrix4(this.mods[i].matrix);
      const B = new THREE.Vector3(0, 0, -18).applyMatrix4(this.mods[i + 1].matrix);
      const len = A.distanceTo(B);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, len, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.2, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      core.position.copy(A).add(B).multiplyScalar(0.5);
      core.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      this.group.add(core);
      const bolts = [];
      for (let k = 0; k < 3; k++) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
        const l = new THREE.Line(geo, boltMat.clone()); l.visible = false; this.group.add(l);
        bolts.push({ l, t: 0, life: 0 });
      }
      this.gaps.push({ A, B, core, bolts });
    }
    // Traînées d'énergie, le long de toute la chaîne, quand la porte est lancée.
    this.trails = [];
    for (let k = 0; k < 5; k++) {
      const pts = [], ph = Math.random() * TAU, tw = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random());
      for (let j = 0; j <= 90; j++) {
        const u = -0.06 + (j / 90) * 1.16;
        const P = axis(Math.min(1, Math.max(0, u)));
        P.z = -this.L / 2 + u * this.L;
        const r = 7 + 5 * Math.sin(u * 9 + ph * 2) + k * 0.8, a = ph + tw * u * TAU;
        P.x += Math.cos(a) * r; P.y += Math.sin(a) * r;
        pts.push(P);
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.22 + Math.random() * 0.22, 5, false);
      const mat = new THREE.ShaderMaterial({ vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() }, uOn: { value: 0 }, uColor: { value: new THREE.Color(2.4, 0.95, 0.35) } } });
      const m = new THREE.Mesh(geo, mat); m.visible = false; this.group.add(m);
      this.trails.push(m);
    }
    this.light = new THREE.PointLight(0x9fd8ff, 0, 600, 1.2);
    this.light.position.copy(axis(0.5));
    this.group.add(this.light);
    // Lumière d'appoint : loin de l'étoile, la structure resterait noire.
    const fill = new THREE.PointLight(0xffd6a8, 1300, 900, 1.0);
    fill.position.set(160, 220, -120); this.group.add(fill);
    const rim = new THREE.PointLight(0x7fb0ff, 800, 900, 1.0);
    rim.position.set(-200, -60, 160); this.group.add(rim);
  }

  // progress : 0 à 1 (construction, module par module) ; power : charge (0 à 1).
  update(dt, time, progress, power) {
    const built = Math.min(this.N, Math.floor(progress * this.N + 1e-6));
    this.mods.forEach((m, i) => { m.visible = i < built; });
    for (const s of this.tipSprites) s.material.opacity = 0.3 + 0.7 * power;
    const live = progress >= 1 ? power : 0;
    this.gaps.forEach((g, i) => {
      const on = i < built - 1 && power > 0.02;
      g.core.material.opacity = on ? power * (0.3 + 0.15 * Math.sin(time * 11 + i)) : 0;
      for (const b of g.bolts) {
        b.t += dt;
        if (b.t < b.life) continue;
        b.t = 0; b.life = 0.04 + Math.random() * 0.09;
        b.l.visible = on && Math.random() < 0.3 + 0.7 * power;
        if (!b.l.visible) continue;
        const P = b.l.geometry.attributes.position.array, n = P.length / 3;
        for (let k = 0; k < n; k++) {
          const t = k / (n - 1), j = k && k < n - 1 ? Math.sin(t * Math.PI) * 2.6 : 0;
          P[k * 3] = g.A.x + (g.B.x - g.A.x) * t + (Math.random() - 0.5) * j;
          P[k * 3 + 1] = g.A.y + (g.B.y - g.A.y) * t + (Math.random() - 0.5) * j;
          P[k * 3 + 2] = g.A.z + (g.B.z - g.A.z) * t + (Math.random() - 0.5) * j * 0.5;
        }
        b.l.geometry.attributes.position.needsUpdate = true;
        b.l.material.opacity = 0.5 + Math.random() * 0.5;
      }
    });
    for (const t of this.trails) {
      t.visible = live > 0.05;
      t.material.uniforms.uTime.value = time;
      t.material.uniforms.uOn.value = live;
    }
    this.light.intensity = 250 * power * (built / this.N);
  }
}
