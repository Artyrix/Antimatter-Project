// Sphère de Dyson et chantier spatial, dans la scène 3D.
// La sphère est pavée de petites tuiles hexagonales toutes pareilles (polyèdre de Goldberg : pas de déformation
// aux pôles). Chaque case du plan de la page Étoile (16 × 7, la rangée 3 est l'équateur) regroupe les tuiles
// de sa zone ; quand une sonde l'assemble, ses tuiles apparaissent en vague depuis le centre, chacune en
// trois images (ossature, à moitié couverte, presque finie), puis la plaque finie.
import * as THREE from 'three';
import { charger, Piece, pixels, tour } from './modeles3d.js';

const TAU = Math.PI * 2;
export const DW = 16, DH = 7, NCELL = DW * DH;
export const TILE_N = 24; // tuiles par case (comme space.js)
const LAT_STEP = (16 * Math.PI) / 180; // 16° entre deux rangées du plan : la sphère couvre ±56°, les pôles restent ouverts

// Direction (unitaire) du centre d'une case du plan, dans le repère de la sphère.
export function cellDir(i, out = new THREE.Vector3()) {
  const r = Math.floor(i / DW), q = i % DW;
  const lat = (3 - r) * LAT_STEP, lon = ((q + 0.5 * (r & 1)) / DW) * TAU;
  return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}
// Case du plan à laquelle appartient une direction.
function cellOf(v) {
  const lat = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1));
  const rf = Math.round(3 - lat / LAT_STEP);
  if (rf < 0 || rf > DH - 1) return -1; // calotte polaire : pas de plaque
  const r = rf;
  let lon = Math.atan2(-v.z, v.x); if (lon < 0) lon += TAU;
  const q = ((Math.round((lon / TAU) * DW - 0.5 * (r & 1)) % DW) + DW) % DW;
  return r * DW + q;
}

// Planche d'images : 4 colonnes (assemblage 1, 2, 3, tuile finie) × 2 lignes (continu, éruption).
// Chaque image est un hexagone pointe en haut qui remplit sa case ; les sommets des tuiles y sont calés un à un.
function plateAtlas() {
  const T = 128, c = document.createElement('canvas');
  c.width = T * 4; c.height = T * 2;
  const x = c.getContext('2d');
  const corner = (ox, oy, j, k = 1) => { const a = Math.PI / 2 + (j * Math.PI) / 3; return [ox + T / 2 + Math.cos(a) * (T / 2) * k, oy + T / 2 - Math.sin(a) * (T / 2) * k]; };
  const hex = (ox, oy, k = 1) => { x.beginPath(); for (let j = 0; j < 6; j++) { const [px, py] = corner(ox, oy, j, k); j ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); };
  // continu : feuille dorée (comme les isolants des sondes) ; à éruption : cellules graphite à reflets glacier.
  // Face intérieure (tournée vers l'étoile) : cellules photovoltaïques. Continu : bleu nuit à grille argent ; à éruption : brun sombre à grille cuivre.
  const COL = [['#8b939e', '#0a1322', '#122238'], ['#8f8579', '#17120d', '#261d14']];
  for (let row = 0; row < 2; row++) {
    const [rim, cell, cellHi] = COL[row];
    for (let st = 0; st < 4; st++) {
      const ox = st * T, oy = row * T;
      x.fillStyle = '#0b0e14'; hex(ox, oy); x.fill(); // fond : la tuile est pleine, sans jour entre elles
      x.save(); hex(ox, oy, 0.92); x.clip();
      const fill = [0, 0.5, 0.85, 1][st];
      if (fill > 0) {
        const n = 4, w = T / n;
        for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
          if ((n - 1 - gy) / n >= fill) continue;
          x.fillStyle = (gx + gy) % 3 === 0 ? cellHi : cell;
          x.fillRect(ox + gx * w + 2, oy + gy * w + 2, w - 4, w - 4);
        }
      }
      x.strokeStyle = st === 3 ? (row ? 'rgba(170,120,70,.45)' : 'rgba(170,185,205,.4)') : '#9aa3b0'; x.lineWidth = st === 3 ? 1.5 : 5;
      x.beginPath();
      for (let j = 0; j < 3; j++) { const [ax, ay] = corner(ox, oy, j), [bx, by] = corner(ox, oy, j + 3); x.moveTo(ax, ay); x.lineTo(bx, by); }
      x.stroke();
      x.restore();
      hex(ox, oy, 0.96); x.strokeStyle = st === 3 ? rim : '#aab2be'; x.lineWidth = st === 3 ? 5 : 6; x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Icosphère subdivisée, sommets fusionnés : chaque sommet devient une tuile (hexagone, ou l'un des 12 pentagones).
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

const PLATE_VS = /* glsl */`
attribute float aStage; attribute float aType; attribute float aShow;
varying vec2 vUv; varying float vStage; varying float vType; varying vec3 vN; varying vec3 vW;
void main(){
  vUv=uv; vStage=aStage; vType=aType;
  vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
  vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=aShow<0.5 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*viewMatrix*w;
}`;
const PLATE_FS = /* glsl */`
uniform sampler2D uMap; uniform float uFlare; uniform float uTime;
varying vec2 vUv; varying float vStage; varying float vType; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 tex=texture2D(uMap, vec2((vUv.x+vStage)/4.0, (vUv.y+(1.0-vType))/2.0)).rgb;
  bool outside=dot(vN, cameraPosition-vW)>0.0; // la normale pointe vers l'extérieur
  vec3 col;
  if(outside && vStage>2.5){
    // Dos des panneaux : tôle de radiateur gris sombre, et de fines stries lumineuses qui ondulent lentement.
    // Bleu froid d'ordinaire, elles virent à l'ambre pendant une éruption.
    float lum=dot(tex,vec3(0.33));
    col=vec3(0.085,0.09,0.105)*(0.75+0.6*lum);
    float rim=smoothstep(0.42,0.5,length(vUv-0.5));
    col+=vec3(0.05)*rim;
    float l1=exp(-pow((vUv.y-0.36)*55.0,2.0)), l2=exp(-pow((vUv.y-0.64)*55.0,2.0));
    float wave=0.5+0.5*sin(dot(vW,vec3(0.11,0.07,-0.09))-uTime*0.9);
    vec3 sc=mix(vec3(0.20,0.55,0.75),vec3(1.0,0.48,0.16),uFlare);
    col+=sc*(l1+l2)*(0.10+0.22*wave)*(0.6+0.8*uFlare);
  } else {
    col=tex;
    if(outside) col*=0.55; // en chantier, vu de dehors
    float on = vStage>2.5 ? (vType<0.5 ? 1.0-0.8*uFlare : uFlare) : 0.0;
    col+= on*(vType<0.5 ? vec3(0.03,0.07,0.13) : vec3(0.16,0.08,0.03));
  }
  gl_FragColor=vec4(col,1.0);
}`;

export class DysonSphere {
  constructor(parent, R) {
    this.R = R;
    this.mesh = new THREE.Group();
    parent.add(this.mesh);
    const { V, I } = icosphere(19); // ≈ 3 600 tuiles
    const nV = V.length, nF = I.length / 3;
    const cent = [], adj = [...Array(nV)].map(() => []);
    for (let f = 0; f < nF; f++) {
      const a = I[f * 3], b = I[f * 3 + 1], c = I[f * 3 + 2];
      cent.push(V[a].clone().add(V[b]).add(V[c]).normalize());
      adj[a].push(f); adj[b].push(f); adj[c].push(f);
    }
    // Tuiles regroupées par case du plan ; dans une case, rang = éloignement du centre (la vague d'assemblage).
    const tileCell = new Int16Array(nV), byCell = [...Array(NCELL)].map(() => []);
    const cd = new THREE.Vector3();
    for (let v = 0; v < nV; v++) { const c = cellOf(V[v]); tileCell[v] = c; if (c >= 0) byCell[c].push(v); }
    const rank = new Float32Array(nV), slotOf = new Int8Array(nV);
    this.byCell = byCell; this.slotOf = slotOf; this.V = V;
    byCell.forEach((list, c) => {
      cellDir(c, cd);
      list.sort((a, b) => V[b].dot(cd) - V[a].dot(cd));
      list.forEach((v, k) => { rank[v] = list.length > 1 ? k / (list.length - 1) : 0; slotOf[v] = Math.min(TILE_N - 1, Math.floor((k * TILE_N) / list.length)); });
    });
    this.poseTuile = new Map(); // tuile → matrice du modèle
    const pos = [], nrm = [], uv = [], tile = [];
    const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), north = new THREE.Vector3(0, 1, 0);
    const GAP = 0.965; // un jour très fin entre deux tuiles
    for (let v = 0; v < nV; v++) {
      if (tileCell[v] < 0) continue;
      const n = V[v];
      // Repère local : l'est et le nord de la tuile (la tuile garde la même orientation partout).
      t1.crossVectors(Math.abs(n.y) > 0.999 ? new THREE.Vector3(1, 0, 0) : north, n).normalize();
      t2.crossVectors(n, t1);
      const ang = (q) => { const d = q.clone().sub(n); return Math.atan2(d.dot(t2), d.dot(t1)); };
      const ring = adj[v].map((f) => cent[f]).sort((a, b) => ang(a) - ang(b));
      const m = ring.length;
      this.poseTuile.set(v, tuileMatrice(n, ring, R));
      // Sommet le plus proche du « haut » de l'image : on cale les coins de l'image sur ceux de la tuile.
      let k0 = 0, best = -9;
      ring.forEach((p, k) => { const a = ang(p), s = Math.cos(a - Math.PI / 2); if (s > best) { best = s; k0 = k; } });
      const cornerUv = (j) => { const a = Math.PI / 2 + (j * TAU) / m; return [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]; };
      const P = (q) => n.clone().addScaledVector(q.clone().sub(n), GAP).normalize().multiplyScalar(R);
      const C = n.clone().multiplyScalar(R);
      for (let j = 0; j < m; j++) {
        const pa = ring[(k0 + j) % m], pb = ring[(k0 + j + 1) % m];
        for (const [q, w] of [[C, [0.5, 0.5]], [P(pa), cornerUv(j)], [P(pb), cornerUv(j + 1)]]) {
          pos.push(q.x, q.y, q.z); nrm.push(n.x, n.y, n.z); uv.push(w[0], w[1]); tile.push(v);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const nv = pos.length / 3;
    this.aStage = new THREE.BufferAttribute(new Float32Array(nv), 1);
    this.aType = new THREE.BufferAttribute(new Float32Array(nv), 1);
    this.aShow = new THREE.BufferAttribute(new Float32Array(nv), 1);
    for (const a of [this.aStage, this.aType, this.aShow]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aStage', this.aStage); geo.setAttribute('aType', this.aType); geo.setAttribute('aShow', this.aShow);
    this.vTile = Int32Array.from(tile);
    this.tileCell = tileCell; this.rank = rank; this.nTiles = nV;
    this.tStage = new Float32Array(nV); this.tType = new Float32Array(nV); this.tShow = new Float32Array(nV);
    this.mat = new THREE.ShaderMaterial({ vertexShader: PLATE_VS, fragmentShader: PLATE_FS, side: THREE.DoubleSide,
      uniforms: { uMap: { value: plateAtlas() }, uFlare: { value: 0 }, uTime: { value: 0 } } });
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false;
    this.mesh.add(mesh); this.plat = mesh; this.lots = null; this.nVu = 0;
    this.shown = 0;
    this.sig = '';
    this.mesh.visible = false;
  }
  get coverage() { return this.shown / NCELL; }
  // Position monde du centre d'une case (là où la sonde vient assembler).
  cellPos(i, out) { cellDir(i, out).multiplyScalar(this.R * 1.03); return this.mesh.localToWorld(out); }
  // Point de travail d'une sonde dans sa case : elle se déplace d'une tuile à l'autre pendant l'assemblage.
  // Tuile n° slot d'une case : là où la sonde soude.
  workPos(i, slot, out) {
    const list = this.byCell[i];
    if (list && list.length) { const t = list.find((v) => this.slotOf[v] === slot) ?? list[0]; out.copy(this.V[t]).multiplyScalar(this.R * 1.01); return this.mesh.localToWorld(out); }
    const p = slot / TILE_N;
    cellDir(i, out);
    const e = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), out).normalize(), n = new THREE.Vector3().crossVectors(out, e);
    const r = 0.11 * Math.sqrt(p), a = p * 9;
    out.addScaledVector(e, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r * 0.8).normalize().multiplyScalar(this.R * 1.03);
    return this.mesh.localToWorld(out);
  }
  // sp : { plan[], built[], prog: Map(case → avancement), flare }.
  update(dt, time, sp) {
    let n = 0, live = 0;
    const prog = sp && sp.prog;
    const sig = sp ? sp.built.join('') + '|' + (prog ? [...prog].map(([c, e]) => c + ':' + e.m + ':' + e.w.map(([k, q]) => k + '.' + Math.floor(q * 3)).join('/')).join(',') : '') : '';
    if (sig !== this.sig) {
      this.sig = sig;
      for (let t = 0; t < this.nTiles; t++) {
        const c = this.tileCell[t]; if (c < 0) continue;
        const b = sp ? sp.built[c] : 0, e = prog ? prog.get(c) : undefined;
        let show = 0, st = 0, ty = 0;
        if (e !== undefined) {
          // Tuile par tuile : finie si sa place est dans le masque, sinon en soudure (trois images) si une sonde y travaille.
          const k = this.slotOf[t]; ty = sp.plan[c] === 'e' ? 1 : 0;
          if (e.m & (1 << k)) { show = 1; st = 3; }
          else { const w = e.w.find((x) => x[0] === k); if (w) { show = 1; st = Math.min(2, Math.floor(w[1] * 3)); } }
        } else if (b) { show = 1; st = 3; ty = b === 'e' ? 1 : 0; }
        this.tShow[t] = show; this.tStage[t] = st; this.tType[t] = ty;
      }
      const S = this.aStage.array, Ty = this.aType.array, Sh = this.aShow.array, vt = this.vTile;
      for (let k = 0; k < vt.length; k++) { const t = vt[k]; S[k] = this.tStage[t]; Ty[k] = this.tType[t]; Sh[k] = this.tShow[t]; }
      this.aRanger = true;
      this.aStage.needsUpdate = this.aType.needsUpdate = this.aShow.needsUpdate = true;
    }
    if (sp) for (let c = 0; c < NCELL; c++) if (sp.built[c]) n++;
    live = prog ? prog.size : 0;
    this.shown = n;
    this.mat.uniforms.uFlare.value += ((sp && sp.flare ? 1 : 0) - this.mat.uniforms.uFlare.value) * Math.min(1, dt * 3);
    this.mesh.visible = n > 0 || live > 0;
    this.mat.uniforms.uTime.value = time;
    this.tuiles(time);
    this.mesh.rotation.y = time * 0.01;
    this.mesh.updateMatrixWorld();
  }
}

// Matrice d'une tuile : le modèle (hexagone de rayon 1, face solaire en +Y) est calé sur les coins de la case, cellules vers l'étoile.
function tuileMatrice(n, ring, R) {
  const N = n.clone().negate(), e1 = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), N).normalize(), e2 = new THREE.Vector3().crossVectors(N, e1);
  const an = (p) => { const a = Math.atan2(p.dot(e2), p.dot(e1)); return a < -Math.PI / 6 ? a + TAU : a; };
  const p = ring.map((q) => q.clone().sub(n)).sort((a, b) => an(a) - an(b)), m = p.length, U = new THREE.Vector3(), W = new THREE.Vector3();
  p.forEach((q, j) => { U.addScaledVector(q, (2 / m) * Math.cos((j / m) * TAU)); W.addScaledVector(q, (2 / m) * Math.sin((j / m) * TAU)); });
  const k = m === 5 ? 0.9 : 1, s = U.length() * R;
  return new THREE.Matrix4().makeBasis(U.multiplyScalar(R * k), N.multiplyScalar(s), W.multiplyScalar(-R * k)).setPosition(n.clone().multiplyScalar(R));
}
// Les vraies tuiles : de près, chacune est une instance du modèle (ossature, un tiers, deux tiers, finie) ; de loin, le dessin plat suffit.
const ETATS = [['ossature', 'c1', 'c2', 'continue'], ['ossature', 'e1', 'e2', 'eruption']], STRIES = [new THREE.Color('#40bfe6'), new THREE.Color('#ff7a29')];
DysonSphere.prototype.tuiles = function (time) {
  const vu = this.mesh.visible && pixels(this.R * this.mesh.scale.x, ZERO) > 260;
  if (vu && !this.appel) {
    this.appel = true;
    charger('tuiles_sphere_l').then((s) => {
      if (!s) return; this.lots = {}; const n = this.poseTuile.size; this.uStrie = { value: 0 }; this.lueurs = []; this.cellules = [];
      for (const e of new Set(ETATS.flat())) {
        this.lots[e] = []; const src = s.getObjectByName(e);
        src.traverse((o) => {
          if (!o.isMesh) return; let mt = o.material;
          if (mt.name.startsWith('solar')) { // cellules vues depuis l'étoile : sans ce réglage, son reflet les délave en brun
            const cont = mt.name === 'solar'; mt = mt.clone(); mt.metalnessMap = mt.roughnessMap = null; mt.metalness = 0; mt.roughness = 0.62; mt.envMapIntensity = 0.3;
            mt.emissiveMap = mt.map; mt.emissive = new THREE.Color('#ffffff'); this.cellules.push({ mt, cont }); // si près de l'étoile, les cellules sont inondées de lumière
          } else if (mt.name === 'metal' || mt.name === 'steel') { // cadres : éclairés en plein par l'étoile
            mt = mt.clone(); mt.metalnessMap = mt.roughnessMap = null; mt.metalness = 0.15; mt.roughness = 0.6; mt.color.set(mt.name === 'metal' ? '#c8ccd4' : '#7d838e');
          } else if (mt.name.startsWith('l_')) { // stries du dos : elles ondulent, et virent à l'ambre pendant une éruption
            mt = mt.clone(); mt.emissiveIntensity = 0.5; this.lueurs.push(mt);
            mt.onBeforeCompile = (sh) => {
              sh.uniforms.uT = this.uStrie;
              sh.vertexShader = 'varying vec3 vMonde;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMonde = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
              sh.fragmentShader = 'uniform float uT; varying vec3 vMonde;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= .35 + .65 * (.5 + .5 * sin(dot(vMonde, vec3(.11, .07, -.09)) - uT * .9));');
            };
          }
          const im = new THREE.InstancedMesh(o.geometry, mt, n); im.frustumCulled = false; im.count = 0; im.visible = false; this.mesh.add(im); this.lots[e].push({ im, m: o.matrixWorld.clone() });
        });
      }
      this.aRanger = true;
    });
  }
  const vrai = vu && !!this.lots; this.plat.visible = !vrai;
  if (!this.lots) return;
  if (vrai && this.aRanger) {
    this.aRanger = false; const c = {}; for (const e in this.lots) c[e] = 0;
    for (const [t, m] of this.poseTuile) {
      if (!this.tShow[t]) continue; const e = ETATS[this.tType[t] ? 1 : 0][this.tStage[t]];
      for (const l of this.lots[e]) l.im.setMatrixAt(c[e], MT.multiplyMatrices(m, l.m)); c[e]++;
    }
    for (const e in this.lots) for (const l of this.lots[e]) { l.im.count = c[e]; l.im.instanceMatrix.needsUpdate = true; }
  }
  for (const e in this.lots) for (const l of this.lots[e]) l.im.visible = vrai && l.im.count > 0;
  this.uStrie.value = time;
  // Pendant une éruption, les tuiles à éruption s'illuminent et les autres baissent.
  const fl = this.mat.uniforms.uFlare.value; for (const c of this.cellules) c.mt.emissiveIntensity = c.cont ? 1.7 - 1.2 * fl : 1.3 + 4 * fl;
  for (const m of this.lueurs) m.emissive.lerpColors(STRIES[0], STRIES[1], this.mat.uniforms.uFlare.value);
};
const ZERO = new THREE.Vector3(), MT = new THREE.Matrix4();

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
    // Le vrai modèle : même place, mêmes trois niveaux.
    this.modele = new Piece('chantier_spatial', { echelle: S * 0.052 }); this.group.add(this.modele); this.t = 0;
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
    const a = 1.1 + orbitTime * TAU / 663;
    this.group.position.set(Math.cos(a) * this.orbitR, 0, Math.sin(a) * this.orbitR);
    this.group.rotation.y += dt * 0.05;
    this.orbit.material.opacity = 0.3 * mapBlend;
    this.pivot.updateMatrixWorld();
    this.group.getWorldPosition(this.pos);
    // De près, le vrai modèle ; en point sur la carte, l'ancien dessin suffit.
    this.t += dt; const px = pixels(this.size * 2 * this.group.scale.x, this.pos), M = this.modele;
    if (px > 12) M.demander();
    const vrai = M.pret && px > 12; M.visible = vrai;
    this.lv1.visible = !vrai; this.lv2.visible = !vrai && lv >= 2; this.lv3.visible = !vrai && lv >= 3;
    if (!vrai) return;
    M.noeud('n2').visible = lv >= 2; M.noeud('n3').visible = lv >= 3;
    P1.set(0, 0, 1.6 * Math.sin(this.t * 0.4)); P2.set(0, 0, 1.6 * Math.sin(this.t * 0.3 + 2));
    M.poser({ n1_anneau: tour(0, 1, 0, this.t * 0.12), n3_pont1: P1, n3_pont2: P2 });
  }
  // Un quai de départ propre à chaque sonde : les trajets ne partent pas tous du même point.
  port(lane, out) {
    const a = lane * 2.39996, T = this.size * this.group.scale.x, r = T * (1.3 + 0.12 * (lane % 4)); // en attente autour de la station, à distance des ailes et des quais
    out.set(Math.cos(a) * r, Math.sin(lane * 1.7) * T * 0.4, Math.sin(a) * r);
    return out.applyQuaternion(this.pivot.quaternion).add(this.pos);
  }
}
const P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
