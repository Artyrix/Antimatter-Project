// Vrais modèles 3D (fabriqués dans Blender, tools/modeles), chargés à la demande : tant qu'un modèle n'est pas là,
// l'ancien dessin reste affiché. Deux versions par modèle : détaillée (id) de près, légère (id_l) en nombre.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const V = '0.68.0', DIR = 'modeles/jeu/';
const TEX = new Set(['hull', 'dark', 'gold', 'solar', 'solarb', 'radiator', 'metal', 'copper', 'hazard', 'rock', 'ice', 'iron', 'earth', 'pad', 'white']);
export const TACTILE = matchMedia('(pointer: coarse)').matches; // téléphone : jamais les versions détaillées des flottes
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map(), mats = new Map(), tex = new Map();
let env = null, aniso = 4, compiler = null;

// Œil de la scène : position de la caméra et taille d'un pixel à une unité de distance.
const oeil = { p: new THREE.Vector3(), k: 0.001 };
export function regarder(camera, H) { oeil.p.copy(camera.position); oeil.k = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, H); }
export const pixels = (taille, monde) => taille / Math.max(1e-9, monde.distanceTo(oeil.p) * oeil.k);

export function preparer(renderer, scene, camera) {
  aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Reflets : un ciel noir, l'étoile d'un côté, une lueur froide de l'autre. Sans eux, les métaux seraient noirs.
  const e = new THREE.Scene(); e.background = new THREE.Color('#10141d');
  const q = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  q(8, 8, 9, 6, 6, '#fff0da', 5); q(6, 14, -10, 2, 2, '#9fbfff', 1.6); q(14, 4, 0, 6, -10, '#b9ceff', 1.6); q(20, 20, 0, -9, 0, '#3c4250', 0.7);
  const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(e, 0.03).texture; pm.dispose();
  compiler = (o) => renderer.compileAsync(o, camera, scene);
}
function texture(n, srgb) {
  if (!tex.has(n)) { const t = new THREE.TextureLoader().load(`${DIR}tex/${n}.webp?v=${V}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tex.set(n, t); }
  return tex.get(n);
}
// Un matériau du même nom est commun à tous les modèles.
function materiau(m, ao) {
  const n = m.name, k = n + (ao ? '+' : '');
  if (mats.has(k)) return mats.get(k);
  const r = m.clone(); r.name = n; r.vertexColors = ao; r.side = THREE.DoubleSide; r.envMap = env; r.envMapIntensity = 0.55;
  if (TEX.has(n)) { r.map = texture(`${n}_c`, true); r.normalMap = texture(`${n}_n`); r.roughnessMap = r.metalnessMap = texture(`${n}_orm`); }
  if (n.startsWith('l_')) r.emissiveIntensity *= 0.35; // les lampes restent des lampes, sans halo envahissant
  else r.color.multiplyScalar(n === 'white' || n === 'hull' ? 0.5 : 0.78); // coques un peu moins claires que sur la page de présentation : l'étoile du jeu est plus forte
  mats.set(k, r); return r;
}
// Charge un modèle ; rend la racine (à cloner), une fois ses matériaux compilés pour éviter l'à-coup.
export function charger(id) {
  if (!cache.has(id)) cache.set(id, loader.loadAsync(`${DIR}${id}.glb?v=${V}`).then(async (g) => {
    const s = g.scene;
    s.traverse((o) => { if (o.isMesh) o.material = materiau(o.material, !!o.geometry.attributes.color); });
    s.updateMatrixWorld(true);
    try { await compiler(s); } catch (e) { /* sans gravité */ }
    return s;
  }).catch((e) => { console.warn('modèle indisponible', id, e.message); return null; }));
  return cache.get(id);
}
// Applique les poses (rotation autour du pivot, glissement) aux parties mobiles d'un modèle.
function poser(root, poses) {
  for (const n in poses) {
    const o = root.getObjectByName(n); if (!o) continue;
    const u = o.userData; u.q0 ??= o.quaternion.clone(); u.p0 ??= o.position.clone();
    const p = poses[n];
    if (p.isQuaternion) o.quaternion.copy(u.q0).multiply(p); else o.position.copy(u.p0).add(p);
  }
}
export const tour = (x, y, z, a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), a);

// Un modèle seul (chantier, anneau du trou de ver…). Dans la scène, c'est un groupe ; `pret` dit s'il est chargé.
export class Piece extends THREE.Group {
  constructor(id, { echelle = 1, base = null, remplace = {}, couche = 0 } = {}) {
    super(); this.idModele = id; this.pret = false; this.scale.setScalar(echelle); if (base) this.quaternion.copy(base); this.remplace = remplace;
  }
  demander() {
    if (this.appel) return; this.appel = true;
    charger(this.idModele).then((s) => {
      if (!s) return; this.racine = s.clone();
      this.racine.traverse((o) => { if (o.isMesh && this.remplace[o.material.name]) o.material = this.remplace[o.material.name]; });
      this.add(this.racine); this.pret = true;
    });
  }
  noeud(n) { return this.racine.getObjectByName(n); }
  poser(p) { if (this.pret) poser(this.racine, p); }
}

// Une flotte : le même modèle en grand nombre. La version légère est dessinée d'un coup (instances) ;
// les quelques exemplaires vus de très près prennent la version détaillée.
//   debut() ; ajouter(position, quaternion) pour chacun ; fin()
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), W = new THREE.Vector3();
export class Flotte {
  constructor(parent, id, max, { echelle = 1, base = null, taille = 10, detail = true, seuil = 110, mini = 1.5, nDetail = 3 } = {}) {
    Object.assign(this, { parent, id, max, echelle, base, taille, seuil, mini, detail: detail && !TACTILE, nDetail });
    this.lots = null; this.gros = []; this.n = 0; this.g = 0; this.k = 1;
  }
  get pret() { return !!this.lots; }
  demander() {
    if (this.appel) return; this.appel = true;
    charger(`${this.id}_l`).then((s) => {
      if (!s) return;
      this.modele = s.clone(); this.modele.updateMatrixWorld(true); const lots = [];
      this.modele.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, this.max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false; im.count = 0; im.visible = false; this.parent.add(im); lots.push({ im, o });
      });
      this.lots = lots;
    });
  }
  debut(poses) {
    this.demander(); this.n = this.g = 0; if (!this.lots) return;
    this.poses = poses; if (poses) { poser(this.modele, poses); this.modele.updateMatrixWorld(true); }
    this.k = this.parent.matrixWorld.getMaxScaleOnAxis();
  }
  // Rend la taille apparente en pixels.
  ajouter(p, q, facteur = 1) {
    if (!this.lots) return 0;
    const e = this.echelle * facteur, px = pixels(this.taille * e * this.k, W.copy(p).applyMatrix4(this.parent.matrixWorld));
    if (px < this.mini) return px;
    Q.copy(q); if (this.base) Q.multiply(this.base); S.setScalar(e);
    if (this.detail && px > this.seuil && this.g < this.nDetail) {
      let o = this.gros[this.g];
      if (!o) { o = this.gros[this.g] = new Piece(this.id); o.matrixAutoUpdate = true; this.parent.add(o); o.demander(); }
      if (o.pret) { o.position.copy(p); o.quaternion.copy(Q); o.scale.copy(S); o.visible = true; if (this.poses) o.poser(this.poses); this.g++; return px; }
    }
    if (this.n >= this.max) return px;
    M.compose(P.copy(p), Q, S);
    for (const { im, o } of this.lots) { MI.multiplyMatrices(M, o.matrixWorld); im.setMatrixAt(this.n, MI); }
    this.n++; return px;
  }
  fin() {
    if (!this.lots) return;
    for (const { im } of this.lots) { im.count = this.n; im.visible = this.n > 0; if (this.n) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, this.n * 16); im.instanceMatrix.needsUpdate = true; } }
    for (let i = this.g; i < this.gros.length; i++) this.gros[i].visible = false;
  }
}
const MI = new THREE.Matrix4();
export const Y_VERS_Z = tour(1, 0, 0, Math.PI / 2), MOINS_Y_VERS_Z = tour(1, 0, 0, -Math.PI / 2);
