// Phénomènes du ciel visibles dans la scène : comète (noyau, chevelure, deux queues), éruption solaire
// (rendue par la couronne de l'étoile : voir scene.js), lueurs (rayon cosmique, sursaut gamma, vide, écho).
// Chaque phénomène a une position à l'écran (pour le clic) et peut être capté par une structure :
// un faisceau part alors du capteur vers le phénomène, qui s'y résorbe.
import * as THREE from 'three';

const TAIL_VS = /* glsl */`
attribute float aT; attribute float aS;
varying float vT; varying float vS;
void main(){ vT=aT; vS=aS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
// vT : 0 au noyau, 1 au bout ; vS : -1..1 en travers.
const TAIL_FS = /* glsl */`
uniform vec3 uC; uniform float uA; uniform float uTime; uniform float uK;
varying float vT; varying float vS;
float h(float n){ return fract(sin(n)*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); return mix(h(i),h(i+1.0),f*f*(3.0-2.0*f)); }
void main(){
  float w=mix(0.18,1.0,pow(vT,0.6));
  float across=exp(-pow(vS/w,2.0)*3.0);
  float along=pow(1.0-vT,1.6)*smoothstep(0.0,0.04,vT+0.02);
  float str=0.65+0.35*n1(vS*uK+uTime*0.0)*n1(vT*6.0-uTime*0.8+vS*3.0);
  float a=across*along*str*uA;
  gl_FragColor=vec4(uC*a,1.0);
}`;

function tail(color, k) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3));
  g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 1]), 1));
  g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array([-1, 1, -1, 1]), 1));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.ShaderMaterial({ vertexShader: TAIL_VS, fragmentShader: TAIL_FS, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 0 }, uTime: { value: 0 }, uK: { value: k } } });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
// Place une queue : de p (noyau) dans la direction dir, longueur len, largeur de w0 à w1, face à la caméra.
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3();
function setTail(mesh, p, dir, len, w0, w1, cam) {
  const a = mesh.geometry.attributes.position.array;
  vA.copy(cam.position).sub(p);
  vB.crossVectors(dir, vA).normalize(); // en travers, face à la caméra
  const e = vC.copy(p).addScaledVector(dir, len);
  const put = (i, o, s, w) => { vD.copy(o).addScaledVector(vB, s * w); a[i * 3] = vD.x; a[i * 3 + 1] = vD.y; a[i * 3 + 2] = vD.z; };
  put(0, p, -1, w0); put(1, p, 1, w0); put(2, e, -1, w1); put(3, e, 1, w1);
  mesh.geometry.attributes.position.needsUpdate = true;
}

const SKY_D = 2400; // distance des phénomènes « à l'infini » dans les vues locales

export class SkyEvents {
  constructor(scene, GLOW) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const spr = (c, s) => {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: new THREE.Color(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false, opacity: 0 }));
      m.scale.setScalar(s); this.group.add(m); return m;
    };
    this.core = spr('#ffffff', 0.02);
    this.coma = spr('#bfefff', 0.07);
    this.flareX = spr('#ffffff', 0.12); // éclat en croix des lueurs
    this.flareY = spr('#ffffff', 0.12);
    this.ion = tail('#7fc8ff', 9);
    this.dust = tail('#fff0d8', 4);
    this.group.add(this.ion, this.dust);
    // Faisceau de capture.
    this.beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.beam = new THREE.Line(this.beamGeo, new THREE.LineBasicMaterial({ color: '#9fffe0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.frustumCulled = false;
    this.group.add(this.beam);
    this.ev = null;
    this.flare = { p: 0, a: 0, k: 0 }; // lu par la couronne
    this.screen = { on: false };
  }

  // kind : 'comet' | 'flare' | 'glint' ; style : 'ray' | 'gamma' | 'void' | 'echo' pour les lueurs.
  start(kind, opts) {
    this.ev = { kind, ...opts, t: 0, end: null, endT: 0, seed: Math.random() * 100, dirs: null };
    // Côté gauche ou haut de l'écran : la fenêtre de production occupe la droite.
    this.flare.a = opts.angle ?? Math.PI * (0.45 + Math.random() * 0.85);
  }
  // mode : 'click' (éclat), 'auto' (capté par une structure), 'gone' (s'éloigne)
  finish(mode) { if (this.ev && !this.ev.end) { this.ev.end = mode; this.ev.endT = 0; } }
  get active() { return !!this.ev; }

  // ctx : { camera, local (vue d'un astre), sunDir (direction du Soleil depuis l'astre, vues locales),
  //         sunCenter (centre du disque à dessiner), sunR (son rayon), collector (point d'où part le faisceau), W, H, time }
  update(dt, ctx) {
    const ev = this.ev, cam = ctx.camera;
    this.screen = { on: false };
    this.flare.k = 0;
    const hideAll = () => { for (const o of [this.core, this.coma, this.flareX, this.flareY]) o.material.opacity = 0; this.ion.visible = this.dust.visible = false; this.beam.material.opacity = 0; };
    if (!ev) { hideAll(); return; }
    ev.t += dt;
    if (ev.end) ev.endT += dt;
    const lifeP = Math.min(1, ev.t / ev.life);
    // Fondu : apparition, puis selon la fin.
    let fade = Math.min(1, ev.t / 1.2);
    let shrink = 1, burst = 0;
    if (ev.end === 'gone') fade *= Math.max(0, 1 - ev.endT / 1.5);
    if (ev.end === 'click') { burst = Math.min(1, ev.endT / 0.7); fade *= 1 - burst; }
    if (ev.end === 'auto') { shrink = Math.max(0, 1 - Math.max(0, ev.endT - 0.5) / 1.1); fade *= shrink; }
    const doneT = ev.end === 'click' ? 0.7 : ev.end === 'auto' ? 1.7 : ev.end === 'gone' ? 1.5 : Infinity;
    if (ev.endT >= doneT) { this.ev = null; hideAll(); return; }

    hideAll();
    const pos = new THREE.Vector3();
    if (ev.kind === 'comet') {
      // Trajectoire : au loin dans le ciel (vues locales), ou autour de l'étoile (carte, vue de l'étoile).
      const s = lifeP * 2 - 1;
      let vel;
      if (ctx.local || ctx.loin) {
        if (!ev.dirs || ev.dirs.cam !== 'local') {
          // Tracée à travers le champ de vision du moment, puis fixe dans le ciel.
          const f = new THREE.Vector3(); cam.getWorldDirection(f);
          const r = new THREE.Vector3().crossVectors(f, cam.up).normalize(), u = new THREE.Vector3().crossVectors(r, f).normalize();
          const side = Math.random() < 0.5 ? 1 : -1, y0 = (Math.random() - 0.5) * 0.5;
          ev.dirs = { cam: 'local', a: f.clone().addScaledVector(r, -0.62 * side).addScaledVector(u, y0 + 0.18).normalize(), b: f.clone().addScaledVector(r, 0.62 * side).addScaledVector(u, y0 - 0.12).normalize() };
        }
        const d = ev.dirs.a.clone().lerp(ev.dirs.b, lifeP).normalize();
        pos.copy(cam.position).addScaledVector(d, SKY_D);
        vel = ev.dirs.b.clone().sub(ev.dirs.a).normalize();
        // Queue : opposée au Soleil, le long du ciel.
        const sd = ctx.sunDir;
        let td = d.clone().multiplyScalar(d.dot(sd)).sub(sd);
        if (td.lengthSq() < 1e-4) td = vel.clone().negate();
        td.normalize();
        const len = SKY_D * 0.32 * fade, wid = len * 0.05;
        setTail(this.ion, pos, td, len, wid * 0.15, wid * 0.7, cam);
        const dd = td.clone().addScaledVector(vel, -0.35).normalize();
        setTail(this.dust, pos, dd, len * 0.7, wid * 0.25, wid * 1.6, cam);
      } else {
        if (!ev.dirs || ev.dirs.cam !== 'world') {
          // Orbite quasi parabolique qui frôle l'étoile, dans un plan incliné au hasard.
          const n = new THREE.Vector3(Math.random() - 0.5, 1.2, Math.random() - 0.5).normalize();
          const e1 = new THREE.Vector3(1, 0, 0).cross(n).normalize(), e2 = new THREE.Vector3().crossVectors(n, e1);
          ev.dirs = { cam: 'world', e1, e2, q: ctx.sunR * 2.6 };
        }
        const { e1, e2, q } = ev.dirs, S = 3.2, ss = s * S;
        pos.copy(e1).multiplyScalar(q * (1 - ss * ss)).addScaledVector(e2, 2 * q * ss);
        vel = e1.clone().multiplyScalar(-2 * q * ss).addScaledVector(e2, 2 * q).normalize();
        const r = pos.length();
        const td = pos.clone().normalize();
        const len = (160 + 520 * Math.pow(q / Math.max(r, q), 0.8)) * fade, wid = len * 0.06;
        setTail(this.ion, pos, td, len, wid * 0.15, wid * 0.6, cam);
        setTail(this.dust, pos, td.clone().addScaledVector(vel, -0.4).normalize(), len * 0.75, wid * 0.25, wid * 1.5, cam);
      }
      this.ion.visible = this.dust.visible = true;
      this.ion.material.uniforms.uC.value.set('#7fc8ff'); this.dust.material.uniforms.uC.value.set('#fff0d8');
      this.ion.material.uniforms.uA.value = 0.9 * fade;
      this.dust.material.uniforms.uA.value = 0.55 * fade;
      this.ion.material.uniforms.uTime.value = this.dust.material.uniforms.uTime.value = ctx.time;
      this.core.position.copy(pos); this.coma.position.copy(pos);
      this.core.material.opacity = fade; this.coma.material.opacity = 0.55 * fade;
      this.core.scale.setScalar(0.014 * (1 + 2 * burst)); this.coma.scale.setScalar(0.06 * (1 + 2 * burst));
      this.core.material.color.set('#ffffff'); this.coma.material.color.set('#bfefff');
    } else if (ev.kind === 'flare') {
      this.flare.p = lifeP;
      this.flare.k = fade * (ev.end === 'auto' ? shrink : 1);
      // Le point chaud : au bord du disque, dans le plan de l'écran.
      const r = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const H = 0.05 + 1.5 * THREE.MathUtils.smoothstep(lifeP, 0.05, 0.55);
      const R2 = lifeP < 0.45 ? H * 0.8 : H * 0.9 + (lifeP - 0.45) * 3; // suit l'arche, puis le nuage éjecté
      const rr = ctx.sunR * (1 + Math.min(R2, 2.2));
      pos.copy(ctx.sunCenter).addScaledVector(r, Math.cos(this.flare.a) * rr).addScaledVector(u, Math.sin(this.flare.a) * rr);
      if (ctx.sommet) pos.copy(ctx.sommet); // la tempête est fixée à l'étoile : le point à cliquer aussi
      if (ctx.local) {
        // Vu d'un astre, l'étoile n'est qu'un petit disque : on montre le jet de plasma qui s'en échappe et l'éclat du disque.
        const out = pos.clone().sub(ctx.sunCenter).normalize();
        const base = ctx.sunCenter.clone().addScaledVector(out, ctx.sunR * 0.9);
        const len = ctx.sunR * (1.5 + 9 * H) * this.flare.k;
        this.dust.material.uniforms.uC.value.set('#ff8a3c'); this.ion.material.uniforms.uC.value.set('#ffe2b0');
        setTail(this.dust, base, out, len, ctx.sunR * 0.5, ctx.sunR * (1 + 3 * H), cam);
        setTail(this.ion, base, out, len * 0.6, ctx.sunR * 0.2, ctx.sunR * 0.9, cam);
        this.dust.material.uniforms.uA.value = 1.4 * this.flare.k; this.ion.material.uniforms.uA.value = 1.1 * this.flare.k;
        this.dust.material.uniforms.uTime.value = this.ion.material.uniforms.uTime.value = ctx.time;
        this.dust.visible = this.ion.visible = true;
        pos.copy(base).addScaledVector(out, len * 0.45);
        this.coma.position.copy(ctx.sunCenter); this.coma.material.color.set('#ffb070');
        this.coma.material.opacity = 0.8 * this.flare.k * Math.sin(Math.PI * Math.min(1, lifeP * 1.3)); this.coma.scale.setScalar(0.09);
      }
      if (burst) { this.core.position.copy(pos); this.core.material.color.set('#ffd9a0'); this.core.material.opacity = 1 - burst; this.core.scale.setScalar(0.03 + 0.12 * burst); }
    } else {
      // Lueur : un point fixe dans le ciel, qui palpite ; éclat en croix.
      if (!ev.dirs) {
        const f = new THREE.Vector3(); cam.getWorldDirection(f);
        const r = new THREE.Vector3().crossVectors(f, cam.up).normalize(), u = new THREE.Vector3().crossVectors(r, f).normalize();
        ev.dirs = { d: f.addScaledVector(r, (Math.random() - 0.5) * 0.9).addScaledVector(u, (Math.random() - 0.3) * 0.5).normalize() };
      }
      pos.copy(cam.position).addScaledVector(ev.dirs.d, SKY_D);
      const beat = 0.75 + 0.25 * Math.sin(ctx.time * (ev.style === 'gamma' ? 9 : 3.5) + ev.seed);
      const c = new THREE.Color(ev.color);
      for (const o of [this.core, this.coma, this.flareX, this.flareY]) { o.position.copy(pos); o.material.color.copy(c); }
      this.core.material.color.set('#ffffff');
      this.core.material.opacity = fade; this.core.scale.setScalar(0.016 * (1 + 2 * burst));
      this.coma.material.opacity = 0.7 * fade * beat; this.coma.scale.setScalar(0.06 * beat * (1 + 2 * burst));
      this.flareX.material.opacity = this.flareY.material.opacity = 0.6 * fade;
      const L = 0.16 * beat * (1 + burst);
      this.flareX.scale.set(L, 0.006, 1); this.flareY.scale.set(0.006, L, 1);
      this.flareX.material.rotation = this.flareY.material.rotation = ev.style === 'ray' ? 0.6 : 0;
    }
    if (ev.end === 'auto') {
      // Faisceau du capteur vers le phénomène, qui s'y résorbe.
      const k = Math.min(1, ev.endT / 0.4);
      const tip = ctx.collector.clone().lerp(pos, k);
      const a = this.beamGeo.attributes.position.array;
      a.set([ctx.collector.x, ctx.collector.y, ctx.collector.z, tip.x, tip.y, tip.z]);
      this.beamGeo.attributes.position.needsUpdate = true;
      this.beam.material.opacity = 0.9 * Math.max(0, 1 - Math.max(0, ev.endT - 1.2) / 0.5);
    }
    // Position à l'écran (pour le clic), ou direction s'il est hors champ.
    const p = pos.clone().project(cam);
    const behind = p.z > 1;
    const x = (p.x + 1) / 2 * ctx.W, y = (1 - p.y) / 2 * ctx.H;
    const inView = !behind && x > 30 && x < ctx.W - 30 && y > 60 && y < ctx.H - 30;
    let ang = Math.atan2(-(p.y), p.x);
    if (behind) ang += Math.PI;
    this.screen = { on: !ev.end, x, y, inView, ang, kind: ev.kind };
  }
}
