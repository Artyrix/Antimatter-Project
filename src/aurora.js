// Aurores en 3D : rideaux verticaux au-dessus de l'ovale auroral, verts en bas, rouges en haut,
// visibles côté nuit. L'ovale est partagé avec les lignes du champ magnétique (qui en sortent).
import * as THREE from 'three';
import { NOISE } from './shaders.js';

const D = Math.PI / 180;
// Latitude de l'ovale auroral selon la longitude (radians). Même formule dans AURORA_FS.
export const ovalLat = (phi) => 64 * D + 2.5 * D * Math.sin(2 * phi + 0.7) + 1.2 * D * Math.sin(5 * phi + 2.1);

const VS = /* glsl */`
attribute vec3 aTan; attribute float aPhi; attribute float aH;
uniform float uTime;
varying float vPhi; varying float vH; varying vec3 vW;
void main(){
  // Plis du rideau, qui ondulent lentement.
  float fold = 0.011*sin(aPhi*7.0 + uTime*0.22) + 0.006*sin(aPhi*23.0 - uTime*0.55) + 0.0025*sin(aPhi*67.0 + uTime*1.4);
  vec3 p = position + aTan*fold*(1.0 + aH*0.4);
  vec4 w = modelMatrix*vec4(p, 1.0);
  vW = w.xyz; vPhi = aPhi; vH = aH;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const FS = /* glsl */`
uniform float uTime; uniform float uAur; uniform float uSeed; uniform vec3 uSun; uniform vec3 uCenter;
varying float vPhi; varying float vH; varying vec3 vW;
${NOISE}
void main(){
  vec2 c = vec2(cos(vPhi), sin(vPhi));
  float band = smoothstep(0.2, 0.85, 0.5 + 0.5*snoise(vec3(c*0.9 + uSeed, uTime*0.05)));
  float rays = 0.5 + 0.5*snoise(vec3(c*16.0 + uSeed, uTime*0.35));
  rays = pow(rays, 2.2)*0.85 + 0.15;
  float h = vH;
  float prof = smoothstep(0.0, 0.06, h)*exp(-h*2.4);
  vec3 col = mix(vec3(0.12, 1.0, 0.42), vec3(0.95, 0.16, 0.42), smoothstep(0.35, 0.9, h));
  vec3 n = normalize(vW - uCenter);
  float night = 1.0 - smoothstep(-0.22, 0.1, dot(n, normalize(uSun - vW)));
  gl_FragColor = vec4(col*band*rays*prof*night*uAur*2.2, 1.0);
}`;

const SEG = 512, H = 0.085, R0 = 1.009;

export class Aurora {
  constructor(parent, sunPos, center) {
    this.meshes = [];
    // Deux hémisphères, deux rideaux décalés par hémisphère.
    for (const hemi of [1, -1]) {
      for (const [off, hk, seed] of [[0, 1, 0], [1.6 * D, 0.75, 3.7]]) {
        const pos = [], tan = [], phis = [], hs = [], idx = [];
        for (let i = 0; i <= SEG; i++) {
          const phi = (i / SEG) * Math.PI * 2;
          const lam = hemi * (ovalLat(phi) + off);
          const dir = new THREE.Vector3(Math.cos(lam) * Math.cos(phi), Math.sin(lam), Math.cos(lam) * Math.sin(phi));
          const pole = new THREE.Vector3(-Math.sin(lam) * Math.cos(phi), Math.cos(lam), -Math.sin(lam) * Math.sin(phi)).multiplyScalar(hemi);
          for (const h of [0, 1]) {
            const p = dir.clone().multiplyScalar(R0 + h * H * hk);
            pos.push(p.x, p.y, p.z);
            tan.push(pole.x, pole.y, pole.z);
            phis.push(phi);
            hs.push(h);
          }
          if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
        g.setAttribute('aPhi', new THREE.Float32BufferAttribute(phis, 1));
        g.setAttribute('aH', new THREE.Float32BufferAttribute(hs, 1));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
          vertexShader: VS, fragmentShader: FS,
          uniforms: { uTime: { value: 0 }, uAur: { value: 0 }, uSeed: { value: seed + (hemi > 0 ? 0 : 11) }, uSun: { value: sunPos }, uCenter: { value: center } },
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        }));
        m.frustumCulled = false;
        m.visible = false;
        parent.add(m);
        this.meshes.push(m);
      }
    }
  }

  update(time, strength) {
    for (const m of this.meshes) {
      m.visible = strength > 0;
      m.material.uniforms.uTime.value = time;
      m.material.uniforms.uAur.value = strength;
    }
  }
}
