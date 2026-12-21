// Phase IV : la galaxie vue de l'extérieur. Une spirale barrée de ~140 000 étoiles,
// bulbe doré, bras bleutés semés de nébuleuses roses, et un repère sur notre système.
import * as THREE from 'three';

export const GAL_POS = new THREE.Vector3(0, -90000, 0); // loin de tout le reste
export const GAL_R = 5000;

function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export class Galaxy {
  constructor(parent, glow, ring) {
    this.group = new THREE.Group();
    this.group.position.copy(GAL_POS);
    this.group.rotation.x = 0.55; this.group.rotation.z = 0.12;
    this.group.visible = false;
    parent.add(this.group);
    const N = 220000, P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N);
    const arms = 2, pitch = 0.23; // bras en spirale logarithmique
    for (let i = 0; i < N; i++) {
      let x, y, z, col, size;
      const k = Math.random();
      if (k < 0.2) { // bulbe
        const r = Math.abs(gauss()) * GAL_R * 0.13;
        const t = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, sq = Math.sqrt(1 - u * u);
        x = r * sq * Math.cos(t) * 1.25; z = r * sq * Math.sin(t) * 0.8; y = r * u * 0.55;
        const w = 0.8 + 0.4 * Math.random();
        col = [1.0 * w, 0.82 * w, 0.55 * w]; size = 1;
      } else if (k < 0.32) { // disque diffus
        const r = -Math.log(1 - Math.random() * 0.97) * GAL_R * 0.28;
        const t = Math.random() * Math.PI * 2;
        x = r * Math.cos(t); z = r * Math.sin(t); y = gauss() * GAL_R * 0.012;
        col = [0.75, 0.75, 0.82]; size = 0.8;
      } else { // bras
        const r = GAL_R * (0.12 + 0.88 * Math.pow(Math.random(), 0.85));
        const arm = (Math.random() * arms) | 0, minor = Math.random() < 0.3;
        const th = Math.log(r / (GAL_R * 0.12)) / Math.tan(pitch) + arm * Math.PI + (minor ? Math.PI / 2 : 0);
        const spread = GAL_R * (0.025 + 0.035 * r / GAL_R) * (minor ? 1.6 : 1);
        x = r * Math.cos(th) + gauss() * spread; z = r * Math.sin(th) + gauss() * spread; y = gauss() * GAL_R * 0.01;
        const young = Math.random();
        col = young < 0.6 ? [0.6, 0.75, 1.15] : young < 0.975 ? [0.95, 0.92, 0.9] : [1.25, 0.45, 0.7]; // bleues, blanches, rares nébuleuses roses
        size = young >= 0.975 ? 1.8 : 0.8;
        if (minor) col = col.map((c) => c * 0.7);
      }
      P.set([x, y, z], i * 3); C.set(col, i * 3); S[i] = size * (0.6 + Math.random() * 0.8);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(S, 1));
    this.stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uMap: { value: glow }, uScale: { value: 1 } },
      vertexShader: `attribute float aSize; varying vec3 vC; uniform float uScale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(aSize * uScale * 6000. / -mv.z, 1., 24.); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC;
        void main(){ float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vC * a * .28, 1.); }`,
    }));
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
    // Lueur diffuse du disque (lumière des étoiles trop faibles pour être vues une à une).
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(GAL_R * 2.6, GAL_R * 2.6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uR: { value: GAL_R } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uR; varying vec2 vP;
        void main(){
          float r = length(vP) / uR, a = atan(vP.y, vP.x);
          float arm = pow(.5 + .5 * cos(2. * (a - log(max(r, .05) / .12) / tan(.23))), 4.);
          float core = exp(-r * r / .012) * 1.6;
          float d = exp(-r * 3.2) * (.25 + .75 * arm) * .5;
          vec3 c = vec3(1., .8, .55) * core + vec3(.55, .65, 1.) * d;
          gl_FragColor = vec4(c * .45, 1.);
        }`,
    }));
    disk.rotation.x = -Math.PI / 2;
    this.group.add(disk);
    // Notre système : dans un bras, à mi-rayon.
    const r = GAL_R * 0.55, th = Math.log(r / (GAL_R * 0.12)) / Math.tan(0.23) + 0.08;
    this.home = new THREE.Vector3(r * Math.cos(th), 0, r * Math.sin(th));
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring, color: '#8fd8e8', sizeAttenuation: false, depthWrite: false, transparent: true, depthTest: false }));
    this.marker.scale.setScalar(0.03); this.marker.position.copy(this.home); this.group.add(this.marker);
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.6, 1.4, 1.0), sizeAttenuation: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, depthTest: false }));
    this.dot.scale.setScalar(0.012); this.dot.position.copy(this.home); this.group.add(this.dot);
  }
  update(dt, time, on) {
    this.group.visible = on;
    if (!on) return;
    this.group.rotateY(dt * 0.004); // la galaxie tourne, très lentement
    this.marker.material.opacity = 0.7 + 0.3 * Math.sin(time * 2);
  }
  homeWorld(out = new THREE.Vector3()) { return this.group.localToWorld(out.copy(this.home)); }
}
