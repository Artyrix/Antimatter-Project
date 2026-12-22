// Sphère de Dyson et chantier spatial, dans la scène 3D.
// La sphère suit exactement le plan de la page Étoile : 16 × 7 cases hexagonales, rangées en latitude
// (la rangée 3 est l'équateur), lignes impaires décalées d'une demi-case. Chaque plaque est une tuile
// plate collée à la sphère, dessinée par trois images d'assemblage puis l'image finie.
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const DW = 16, DH = 7, NCELL = DW * DH;
const LAT_STEP = Math.PI / 8; // 22,5° entre deux rangées

// Direction (unitaire) du centre d'une case, dans le repère de la sphère.
export function cellDir(i, out = new THREE.Vector3()) {
  const r = Math.floor(i / DW), q = i % DW;
  const lat = (3 - r) * LAT_STEP, lon = ((q + 0.5 * (r & 1)) / DW) * TAU;
  return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

// Planche d'images : 4 colonnes (assemblage 1, 2, 3, plaque finie) × 2 lignes (continu, éruption).
function plateAtlas() {
  const T = 128, c = document.createElement('canvas');
  c.width = T * 4; c.height = T * 2;
  const x = c.getContext('2d');
  const hex = (ox, oy, k = 1) => {
    x.beginPath();
    for (let j = 0; j < 6; j++) {
      const a = Math.PI / 2 + (j * Math.PI) / 3;
      const px = ox + T / 2 + Math.cos(a) * (T / 2) * k, py = oy + T / 2 + Math.sin(a) * (T / 2) * k;
      j ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.closePath();
  };
  const COL = [['#8fd8ff', '#16324a', '#2c5f86'], ['#ffb070', '#4a2614', '#8a4a22']];
  for (let row = 0; row < 2; row++) {
    const [rim, cell, cellHi] = COL[row];
    for (let st = 0; st < 4; st++) {
      const ox = st * T, oy = row * T;
      x.save();
      hex(ox, oy, 0.94); x.clip();
      // Panneaux : une grille de cellules, remplie selon l'étape (moitié basse, puis presque tout, puis tout).
      const fill = [0, 0.45, 0.85, 1][st];
      if (fill > 0) {
        const n = 7, w = T / n;
        for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
          if ((n - 1 - gy) / n >= fill) continue; // on remplit depuis le bas
          x.fillStyle = (gx + gy) % 3 === 0 ? cellHi : cell;
          x.fillRect(ox + gx * w + 1.5, oy + gy * w + 1.5, w - 3, w - 3);
        }
      }
      // Ossature : montants et entretoises (toujours là, plus discrète une fois la plaque finie).
      x.strokeStyle = st === 3 ? 'rgba(200,210,225,.35)' : '#b8c0cc';
      x.lineWidth = st === 3 ? 2 : 3;
      x.beginPath();
      for (let j = 0; j < 3; j++) {
        const a = Math.PI / 2 + (j * Math.PI) / 3;
        x.moveTo(ox + T / 2 + Math.cos(a) * T / 2, oy + T / 2 + Math.sin(a) * T / 2);
        x.lineTo(ox + T / 2 - Math.cos(a) * T / 2, oy + T / 2 - Math.sin(a) * T / 2);
      }
      x.stroke();
      x.restore();
      // Cadre de la plaque.
      hex(ox, oy, 0.94);
      x.strokeStyle = st === 3 ? rim : '#c8ced8';
      x.lineWidth = st === 3 ? 6 : 4;
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const PLATE_VS = /* glsl */`
attribute float aStage; attribute float aType; attribute float aShow;
varying vec2 vUv; varying float vStage; varying float vType; varying vec3 vN; varying vec3 vW;
void main(){
  vUv=uv; vStage=aStage; vType=aType;
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.0); vW=w.xyz;
  vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*vec3(0.0,0.0,1.0));
  gl_Position=aShow<0.5 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*viewMatrix*w;
}`;
const PLATE_FS = /* glsl */`
uniform sampler2D uMap; uniform float uFlare; uniform vec3 uSun;
varying vec2 vUv; varying float vStage; varying float vType; varying vec3 vN; varying vec3 vW;
void main(){
  vec4 c=texture2D(uMap, vec2((vUv.x+vStage)/4.0, (vUv.y+(1.0-vType))/2.0));
  if(c.a<0.5) discard;

  bool seen=dot(vN, cameraPosition-vW)>0.0;
  vec3 col=c.rgb;
  if(seen) col*=0.6; // dos de la plaque, un peu dans l ombre
  // Plaque finie : elle s'allume quand elle capte (continue hors éruption, à éruption pendant l'éruption).
  float on = vStage>2.5 ? (vType<0.5 ? 1.0-0.8*uFlare : uFlare) : 0.0;
  col+= on*(vType<0.5 ? vec3(0.10,0.22,0.32) : vec3(0.45,0.22,0.06))*(seen?0.35:1.0);
  gl_FragColor=vec4(col,1.0);
}`;

export class DysonSphere {
  constructor(parent, R) {
    this.R = R;
    this.mesh = new THREE.Group();
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    const s = R * 0.215; // rayon d'une plaque hexagonale
    const geo = new THREE.PlaneGeometry(1, 1);
    this.aStage = new THREE.InstancedBufferAttribute(new Float32Array(NCELL), 1);
    this.aType = new THREE.InstancedBufferAttribute(new Float32Array(NCELL), 1);
    this.aShow = new THREE.InstancedBufferAttribute(new Float32Array(NCELL), 1);
    for (const a of [this.aStage, this.aType, this.aShow]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aStage', this.aStage); geo.setAttribute('aType', this.aType); geo.setAttribute('aShow', this.aShow);
    this.mat = new THREE.ShaderMaterial({ vertexShader: PLATE_VS, fragmentShader: PLATE_FS, side: THREE.DoubleSide,
      uniforms: { uMap: { value: plateAtlas() }, uFlare: { value: 0 }, uSun: { value: new THREE.Vector3() } } });
    this.inst = new THREE.InstancedMesh(geo, this.mat, NCELL);
    this.inst.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), d = new THREE.Vector3(), sc = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1), north = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4();
    for (let i = 0; i < NCELL; i++) {
      cellDir(i, d);
      const lat = Math.asin(d.y);
      // Orientation : la tuile regarde vers l'extérieur, son haut vers le nord.
      const east = new THREE.Vector3().crossVectors(north, d).normalize();
      const up = new THREE.Vector3().crossVectors(d, east).normalize();
      tmpM.makeBasis(east, up, d); q.setFromRotationMatrix(tmpM);
      sc.set(Math.sqrt(3) * s * Math.max(0.35, Math.cos(lat)) * 1.02, 2 * s * 0.98, 1);
      m.compose(d.clone().multiplyScalar(R), q, sc);
      this.inst.setMatrixAt(i, m);
    }
    void zAxis;
    this.mesh.add(this.inst);
    this.shown = 0;
    this.mesh.visible = false;
  }
  get coverage() { return this.shown / NCELL; }
  // Position monde du centre d'une case (là où la sonde vient poser la plaque).
  cellPos(i, out) { cellDir(i, out).multiplyScalar(this.R); return this.mesh.localToWorld(out); }
  // sp : { built[], prog: Map(case → avancement), flare } ; sunPos : centre de l'étoile.
  update(dt, time, sp, sunPos) {
    let n = 0;
    for (let i = 0; i < NCELL; i++) {
      const b = sp && sp.built ? sp.built[i] : 0, p = sp && sp.prog ? sp.prog.get(i) : undefined;
      let st = -1, ty = 0;
      if (p !== undefined) { st = Math.min(2, Math.floor(p * 3)); ty = sp.plan[i] === 'e' ? 1 : 0; } // en assemblage : trois étapes
      else if (b) { st = 3; ty = b === 'e' ? 1 : 0; n++; }
      this.aShow.array[i] = st >= 0 ? 1 : 0;
      this.aStage.array[i] = Math.max(0, st);
      this.aType.array[i] = ty;
    }
    this.aShow.needsUpdate = this.aStage.needsUpdate = this.aType.needsUpdate = true;
    this.shown = n;
    this.mat.uniforms.uFlare.value += ((sp && sp.flare ? 1 : 0) - this.mat.uniforms.uFlare.value) * Math.min(1, dt * 3);
    this.mat.uniforms.uSun.value.copy(sunPos);
    this.mesh.visible = n > 0 || (sp && sp.prog && sp.prog.size > 0);
    this.mesh.rotation.y = time * 0.01;
    this.mesh.updateMatrixWorld();
  }
}

// ---------------------------------------------------------------------------
// Chantier spatial : une station en orbite inclinée autour de l'étoile. Le niveau 1 est une
// station d'assemblage (moyeu, anneau, quais) ; le niveau 2 ajoute la baie de minage, le niveau 3
// le grand dock d'assemblage des plaques de la sphère.
// ---------------------------------------------------------------------------
export class Shipyard {
  constructor(scene, orbitR, size) {
    this.orbitR = orbitR;
    this.size = size;
    this.pivot = new THREE.Group();
    this.pivot.rotation.set(0.48, 0, 0.22); // plan d'orbite incliné, différent de celui des planètes
    scene.add(this.pivot);
    // Lumière de l'étoile, de portée courte : elle n'éclaire que les abords du chantier (pas les stations de Berceau).
    this.light = new THREE.PointLight('#fff1dc', 2.2, orbitR * 1.8, 0);
    scene.add(this.light);
    this.group = new THREE.Group();
    this.pivot.add(this.group);
    const metal = new THREE.MeshStandardMaterial({ color: '#c4cbd6', metalness: 0.45, roughness: 0.45, emissive: '#1c222c' });
    const dark = new THREE.MeshStandardMaterial({ color: '#5a6274', metalness: 0.4, roughness: 0.55, emissive: '#10141c' });
    const panel = new THREE.MeshStandardMaterial({ color: '#1b2c4a', metalness: 0.3, roughness: 0.4, emissive: '#06101e' });
    const lamp = new THREE.MeshBasicMaterial({ color: '#5fbfa0' });
    const S = size;
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
    // Niveau 1 : moyeu, anneau d'habitat, quatre rayons, quais et ailes de panneaux.
    this.lv1 = new THREE.Group(); this.group.add(this.lv1);
    add(this.lv1, new THREE.CylinderGeometry(S * 0.16, S * 0.16, S * 0.9, 16), metal, 0, 0, 0);
    add(this.lv1, new THREE.TorusGeometry(S * 0.55, S * 0.05, 8, 48), metal, 0, 0, 0, Math.PI / 2);
    for (let k = 0; k < 4; k++) add(this.lv1, new THREE.BoxGeometry(S * 1.1, S * 0.03, S * 0.03), dark, 0, 0, 0, 0, (k * Math.PI) / 4);
    for (const sgn of [1, -1]) {
      add(this.lv1, new THREE.BoxGeometry(S * 0.06, S * 0.06, S * 1.1), dark, 0, sgn * S * 0.45, 0);
      add(this.lv1, new THREE.BoxGeometry(S * 0.9, S * 0.01, S * 0.32), panel, S * 0.62 * sgn, sgn * S * 0.45, 0);
      add(this.lv1, new THREE.BoxGeometry(S * 0.04, S * 0.04, S * 0.04), lamp, 0, sgn * S * 0.5, 0);
    }
    // Niveau 2 : baie de minage, trois bras de quai avec leurs sondes amarrées.
    this.lv2 = new THREE.Group(); this.group.add(this.lv2);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU, arm = new THREE.Group(); arm.rotation.y = a; this.lv2.add(arm);
      add(arm, new THREE.BoxGeometry(S * 0.05, S * 0.05, S * 0.7), dark, 0, -S * 0.2, S * 0.85);
      add(arm, new THREE.BoxGeometry(S * 0.22, S * 0.16, S * 0.22), metal, 0, -S * 0.2, S * 1.22);
      add(arm, new THREE.BoxGeometry(S * 0.03, S * 0.03, S * 0.03), lamp, 0, -S * 0.1, S * 1.22);
    }
    // Niveau 3 : dock d'assemblage, un grand cadre ouvert où se préparent les plaques.
    this.lv3 = new THREE.Group(); this.group.add(this.lv3);
    const L = S * 1.6, frame = new THREE.BoxGeometry(S * 0.04, S * 0.04, L);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(this.lv3, frame, dark, x * S * 0.35, S * 0.25 + y * S * 0.18, -S * 1.25);
    for (let k = 0; k < 5; k++) add(this.lv3, new THREE.BoxGeometry(S * 0.74, S * 0.04, S * 0.04), metal, 0, S * 0.07, -S * 0.5 - k * L / 4);
    for (let k = 0; k < 3; k++) {
      const h = add(this.lv3, new THREE.CircleGeometry(S * 0.2, 6), new THREE.MeshStandardMaterial({ color: '#ffe08c', metalness: 0.4, roughness: 0.5, emissive: '#2a1e08', side: THREE.DoubleSide }), 0, S * 0.25, -S * 0.75 - k * S * 0.45, 0, 0, Math.PI / 2);
      h.rotation.y = Math.PI / 2;
    }
    // Orbite : un fin tracé dans le plan incliné.
    const pts = []; for (let k = 0; k <= 128; k++) { const a = (k / 128) * TAU; pts.push(new THREE.Vector3(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR)); }
    this.orbit = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#6fe8ff', transparent: true, opacity: 0, depthWrite: false }));
    this.pivot.add(this.orbit);
    this.pos = new THREE.Vector3();
    this.lv = 0;
    this.pivot.visible = false;
  }
  update(dt, orbitTime, lv, mapBlend) {
    this.lv = lv;
    this.pivot.visible = lv > 0;
    if (!lv) return;
    const a = 1.1 + orbitTime * TAU / 420;
    this.group.position.set(Math.cos(a) * this.orbitR, 0, Math.sin(a) * this.orbitR);
    this.group.rotation.y += dt * 0.05;
    this.lv2.visible = lv >= 2; this.lv3.visible = lv >= 3;
    this.orbit.material.opacity = 0.06 + 0.24 * mapBlend;
    this.pivot.updateMatrixWorld();
    this.group.getWorldPosition(this.pos);
  }
  // Un quai de départ propre à chaque sonde : les trajets ne partent pas tous du même point.
  port(lane, out) {
    const a = lane * 2.39996, r = this.size * 0.9;
    out.set(Math.cos(a) * r, Math.sin(lane * 1.7) * this.size * 0.4, Math.sin(a) * r);
    return out.applyQuaternion(this.pivot.quaternion).add(this.pos);
  }
}
