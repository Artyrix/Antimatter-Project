// Le trou de ver. D'abord un germe : un cœur noir qui dévore un disque de matière lumineuse, nourri de paquets tirés par les 24 émetteurs
// de l'anneau. Une fois chargé, il s'emballe, avale toute sa lumière, se tait… et explose : la gorge s'ouvre sur un autre monde.
// Tout est en volume, fixé à l'anneau : le disque est traversé par de vrais rayons de lumière courbés (relativité générale,
// photon par photon), donc on peut tourner autour. Seule la courbure du ciel derrière passe par l'écran (scene.js, lensPass).
import * as THREE from 'three';
import { Piece, Y_VERS_Z, pixels, TACTILE } from './modeles3d.js';
import { matiere, anneaux, atmosphere } from './astres.js';

const TAU = Math.PI * 2, RV = 9.05, N_EM = 24;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lisse = (a, b, x) => { const t = borne((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Déroulé de l'ouverture (secondes) : tempête, contraction, silence, explosion.
const T_TEMPETE = 5, T_NOIR = 6.4, T_BOUM = 7.3, T_FIN = 15.5, T_FERME = 6, T_CLAC = 4.2;
export const DUREE_OUVERTURE = T_FIN;

const NUM = /* glsl */`
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * n3(p); p *= 2.03; a *= .5; } return s; }`;

// Bruit qui se répète sans couture : le disque se lit en coordonnées polaires, un tour doit retomber sur lui-même.
function bruit(n = 512) {
  const d = new Uint8Array(n * n * 4), acc = [new Float32Array(n * n), new Float32Array(n * n)];
  let g = 91; const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (const A of acc) for (let o = 0, P = 4, a = 0.5; o < 7; o++, P *= 2, a *= 0.56) {
    const R = new Float32Array(P * P).map(al), q = P / n;
    for (let y = 0; y < n; y++) { const v = y * q, j = v | 0, fv = v - j, sv = fv * fv * (3 - 2 * fv), l0 = j * P, l1 = ((j + 1) % P) * P;
      for (let x = 0; x < n; x++) { const u = x * q, i = u | 0, fu = u - i, su = fu * fu * (3 - 2 * fu), i1 = (i + 1) % P;
        A[y * n + x] += a * ((R[l0 + i] * (1 - su) + R[l0 + i1] * su) * (1 - sv) + (R[l1 + i] * (1 - su) + R[l1 + i1] * su) * sv); } }
  }
  acc.forEach((A, k) => { let mi = 9, ma = -9; for (const v of A) { mi = Math.min(mi, v); ma = Math.max(ma, v); } for (let i = 0; i < n * n; i++) d[i * 4 + k] = 255 * (A[i] - mi) / (ma - mi); });
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------- Le volume : cœur, disque, couronne, jets ----------
const VOL_VS = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const VOL_FS = /* glsl */`
uniform vec3 uO; uniform sampler2D uBruit;
uniform float uRc, uRe, uDens, uFeu, uT, uBras, uTour, uOr, uOa, uNoir, uCour, uLod, uCrise;
varying vec3 vP;
const float TAU = 6.2831853; const int PAS = ${TACTILE ? 44 : 84};
float B(vec2 u, float l){ return textureLod(uBruit, u, max(0., uLod + l)).r; }
float B2(vec2 u, float l){ return textureLod(uBruit, u, max(0., uLod + l)).g; }
// Le disque en un point de son plan. La matière glisse le long de spirales fixes vers le cœur : elle ne s'enroule jamais davantage.
vec4 disque(vec3 q, vec3 d){
  float w0 = (length(q.xy) - uOr) / (.3 + uOr * .12); q.xy *= 1. - uOa * w0 * exp(-w0 * w0) * 2.3 / max(uRc, length(q.xy));   // l'onde d'espace froisse aussi le disque
  float r = length(q.xy), ri = uRc * (uNoir > .5 ? 1.16 : 1.05); if (r < ri * .98 || r > uRe) return vec4(0.);
  float a = atan(q.y, q.x) / TAU - uTour, lr = log(r) * (1. + .8 * uBras), env = smoothstep(ri * .98, ri * 1.22, r) * smoothstep(uRe, uRe * .38, r);
  float w = (B2(vec2(a * 2. - lr * .8 - uT * .05, lr * .4 + uT * .03), -1.) - .5) * .22;      // la houle déforme les filaments
  float s1 = lr + uT * .045, s2 = lr + uT * .075 + w, s3 = lr + uT * .12 + w * 1.5;
  float g = B(vec2(a * 2. - .75 * s1, s1 * .34), -1.3), m = B2(vec2(a * 4. - 1.75 * s2, s2 * .95), 0.), f = B(vec2(a * 9. - 4.2 * s3, s3 * 2.6), 1.1);
  float cr = 1. - abs(2. * m - 1.), fil = pow(max(0., cr), 5.);                                         // crêtes fines : les filaments
  float n = g * .52 + m * .26 + f * .30;
  float de = smoothstep(.40, .78, n) * env, pous = smoothstep(.60, .36, g) * env;              // gaz lumineux ; poussière sombre entre les bras
  float ch = pow(ri / r, 1.45);                                                                // plus chaud vers le centre
  vec3 c = mix(vec3(.050, .075, .21), vec3(.20, .36, .95), smoothstep(.04, .42, ch)); c = mix(c, vec3(1.05, 1.20, 1.55), smoothstep(.42, 1., ch));
  c = mix(c, vec3(.42, .20, .80), .42 * smoothstep(.55, .75, B2(vec2(a * 3. - .9 * s1, s1 * .5 + .3), 0.)) * (1. - ch)); // un peu de violet au large
  float lum = de * (.30 + 1.5 * f * f) + fil * env * (.22 + .5 * ch);
  // Gorge ouverte : trois grands bras nets s'enroulent autour d'elle, le ciel se voit entre eux.
  float bras = pow(.5 + .5 * cos(TAU * (3. * a - 1.30 * s1)), 1.6); lum *= mix(1., .10 + 1.9 * bras, uBras);
  // Doppler : le côté qui vient vers nous est plus vif et plus bleu
  vec2 tg = vec2(-q.y, q.x) / r; float be = .42 * sqrt(ri / r), D = 1. / (1. + be * dot(tg, d.xy)); D = D * D * D;
  c = c * lum * D * uFeu * (.35 + 3.1 * ch) * (1. + uCrise * 1.6 * smoothstep(.62, .85, f));
  return vec4(c, (de * .85 + pous * .55 + fil * env * .3) * uDens * mix(1., .12 + 1.1 * bras, uBras));
}
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; if (q < 0.) return vec2(1., -1.); q = sqrt(q); return vec2(-b - q, -b + q); }
void main(){
  vec3 d = normalize(vP - uO), o = uO; vec2 t = sph(o, d, ${RV.toFixed(2)}); if (t.x > t.y || t.y < 0.) discard;
  vec3 p = o + d * max(0., t.x), v = d, L = cross(p, v); float h2 = dot(L, L), rs = uNoir > .5 ? uRc / 2.6 : 0., a2 = uRc * uRc;
  if (uNoir < .5) { // gorge ouverte : géodésiques d'un vrai trou de ver (métrique d'Ellis) ; aucune zone noire, la lumière s'enroule au bord
    float r0 = length(p), u2 = 1. / (r0 * r0); vec3 er = p / r0, vt = d - er * dot(d, er);
    v = er * sign(dot(d, er)) * sqrt(max(0., (1. - h2 * u2) * (1. - a2 * u2))) + vt / max(1e-5, length(vt)) * sqrt(h2 * u2);
  }
  vec3 col = vec3(0.); float tr = 1.; bool pris = false; float co = 0.;
  for (int i = 0; i < PAS; i++) {
    float r = length(p); if (uNoir > .5 ? r < rs * 1.03 : r < uRc) { pris = true; break; }
    if (r > ${RV.toFixed(2)} + .05 && dot(p, v) > 0.) break;
    float ds = uNoir > .5 ? clamp((r - rs) * .17, rs * .05 + .004, .95) : clamp(r * .14, .03, 1.);
    v += p * ((uNoir > .5 ? -1.5 * rs * h2 / pow(r, 5.) : -a2 / (r * r * r * r) * (2. * h2 / (r * r) - 1.)) * ds); vec3 q = p + v * ds;                          // la lumière tombe elle aussi
    if (p.z * q.z < 0.) {
      vec3 x = mix(p, q, p.z / (p.z - q.z)), dn = normalize(v); float inc = max(.16, abs(dn.z));
      for (int k = -1; k <= 1; k++) {                                                           // trois nappes : l'épaisseur du disque
        vec4 e = disque(x + dn * (float(k) * .045 * length(x.xy) / inc) * vec3(1., 1., 0.), dn);
        float al = 1. - exp(-e.a * .55 / inc); col += tr * e.rgb * .40 / mix(1., inc, .6); tr *= 1. - al;
      }
    }
    co += exp(-max(0., r - uRc) / (uRc * .42)) * ds * tr;
    p = q; if (tr < .01) break;
  }
  // devant le cœur, rien ne brille : le noir doit être noir
  col += vec3(.34, .50, 1.) * co * uCour / max(uRc, .25) * (pris ? .06 : 1.); if (pris && uNoir > .5) tr = 0.;
  if (any(isnan(col)) || any(isinf(col))) { col = vec3(0.); tr = 1.; }
  gl_FragColor = vec4(min(col, vec3(7.)), 1. - tr);
}`;

// ---------- L'espace courbé, pour les objets ----------
// Le ciel est courbé à l'écran (scene.js) ; l'anneau et les paquets le sont ici, sommet par sommet, donc nets et à la bonne profondeur.
// Ce qui passe derrière le trou est repoussé vers l'extérieur, ce qui est devant ne bouge presque pas ; les ondes secouent le tout.
const COURBE = /* glsl */`
uniform vec3 uLP; uniform float uLE, uLR, uLW, uLA, uLS;
vec3 courbe(vec3 P){
  vec3 C = (viewMatrix * vec4(uLP, 1.)).xyz; float D = length(C); vec3 n = C / D; float t = dot(P, n); if (t < D * .05) return P;
  vec3 e = P - n * t; float b = max(1e-4, length(e) * D / t), dr = smoothstep(-1.05, 1.05, (t - D) / uLR), r = .5 * (b + sqrt(b * b + 4. * uLE * uLE * dr * dr));
  float w = (b - uLW) / (.3 * uLR / 9.5 + uLW * .12); r += uLA * w * exp(-w * w) * 2.3 * (.6 + .4 * dr);
  r *= 1. - uLS * exp(-b / uLR); return n * t + e * (r / b);
}`;
function courber(mat, uL) {
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uL); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${COURBE}`).replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * vec4(courbe(mvPosition.xyz), 1.);'); };
  mat.customProgramCacheKey = () => 'courbe'; return mat;
}

// Les longues poutres n'ont de sommets qu'à leurs bouts : on coupe toute arête plus longue que `max`, au milieu, jusqu'à ce qu'elle puisse plier.
// La décision ne dépend que de l'arête : deux faces voisines coupent au même endroit, donc aucune fente.
function affiner(geo, max) {
  const noms = Object.keys(geo.attributes), at = noms.map((n) => geo.attributes[n]), nc = at.map((a) => a.itemSize), pas = nc.reduce((x, y) => x + y, 0), ip = nc.slice(0, noms.indexOf('position')).reduce((x, y) => x + y, 0);
  const lire = (i) => { const o = new Array(pas); let k = 0; at.forEach((a, q) => { for (let c = 0; c < nc[q]; c++) o[k++] = a.getComponent(i, c); }); return o; };
  const L2 = max * max, long = (a, b) => (a[ip] - b[ip]) ** 2 + (a[ip + 1] - b[ip + 1]) ** 2 + (a[ip + 2] - b[ip + 2]) ** 2 > L2, mil = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const ix = geo.index, n = ix ? ix.count : at[0].count, S = [], P = []; let coupe = false; for (let i = 0; i < n; i += 3) S.push([0, 1, 2].map((k) => lire(ix ? ix.getX(i + k) : i + k)));
  while (S.length) {
    const [a, b, c] = S.pop(), x = long(a, b), y = long(b, c), z = long(c, a), m = x + y + z; if (!m) { P.push(a, b, c); continue; } coupe = true;
    if (m === 3) { const d = mil(a, b), e = mil(b, c), f = mil(c, a); S.push([a, d, f], [d, b, e], [f, e, c], [d, e, f]); }
    else { const [p, q, o, deux] = x && !(m === 2 && z) ? [a, b, c, y] : z && !(m === 2 && y) ? [c, a, b, x] : [b, c, a, z], d = mil(p, q); // arête p-q, puis q-o si elle est longue aussi
      if (!deux) S.push([p, d, o], [d, q, o]); else { const e = mil(q, o); S.push([p, d, e], [p, e, o], [d, q, e]); } }
  }
  if (!coupe) return geo; const g = new THREE.BufferGeometry(); let k = 0;
  noms.forEach((nom, q) => { const t = new Float32Array(P.length * nc[q]); let w = 0; for (const v of P) for (let c = 0; c < nc[q]; c++) t[w++] = v[k + c]; k += nc[q]; g.setAttribute(nom, new THREE.BufferAttribute(t, nc[q])); });
  return g;
}

// ---------- Paquets d'antimatière ----------
// N'importe quel émetteur tire, au hasard : une boule de lumière qui tombe vers le cœur, de plus en plus vite.
const N_PAQ = 160;
const PQ_VS = /* glsl */`
attribute vec4 aP; uniform float uH, uFin, uPq; varying vec2 vQ; varying float vA; ${COURBE}
vec3 ou(float s){ float k = pow(s, 1.55), r = mix(9.15, uFin, k), a = aP.x + .30 * s * s; return vec3(cos(a) * r, sin(a) * r, (fract(aP.w * 7.3) - .5) * .5 * s * (1. - s) * 4.); }
void main(){
  float s = (uH - aP.y) / aP.z; float vG; vQ = position.xy; vA = 0.; if (s < 0. || s > 1. || uPq < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 P = courbe((modelViewMatrix * vec4(ou(s), 1.)).xyz), N = courbe((modelViewMatrix * vec4(ou(min(1., s + .02)), 1.)).xyz); float l = length(modelViewMatrix[0].xyz);
  vec3 tg = normalize(N - P + 1e-6), ct = normalize(cross(tg, -normalize(P))); vG = exp(-s * 22.); float g = l * (.34 + .20 * aP.w) * (1. + vG * .35), q = l * (.2 + 1.5 * s) / g;
  P += ct * position.y * g + tg * (position.x < 0. ? position.x * (g + q * g) : position.x * g); vQ.x = position.x < 0. ? position.x * (1. + q) : position.x;
  vA = smoothstep(0., .03, s) * smoothstep(1., .93, s) * uPq * (.75 + .5 * aP.w); gl_Position = projectionMatrix * vec4(P, 1.);
}`;
const PQ_FS = /* glsl */`varying vec2 vQ; varying float vA;
void main(){ float x = vQ.x < 0. ? vQ.x * .38 : vQ.x, d = x * x + vQ.y * vQ.y, y = vQ.y * vQ.y; if (d > 1.) discard; float f = 1. - d;
  gl_FragColor = vec4((vec3(1.5, 1.7, 2.1) * exp(-(vQ.x * vQ.x + y) * 26.) * 1.25 + vec3(.38, .58, 1.35) * exp(-d * 6.5) * .75) * f * vA, 0.); }`;

// ---------- L'explosion ----------
// Coquille de plasma : une vraie sphère qui grandit, plus dense sur ses bords, et qui finit par nous traverser.
const COQ_VS = 'varying vec3 vN, vM; void main(){ vN = position; vec4 m = modelViewMatrix * vec4(position, 1.); vM = transpose(mat3(modelViewMatrix)) * (-m.xyz); gl_Position = projectionMatrix * m; }';
const COQ_FS = /* glsl */`
uniform float uU, uA; varying vec3 vN, vM; ${NUM}
float f3(vec3 p){ return n3(p) * .52 + n3(p * 2.03) * .27 + n3(p * 4.1) * .16; }
void main(){
  vec3 n = normalize(vN), e = normalize(vM); float c = abs(dot(n, e)), bord = pow(clamp(1. - c, 0., 1.), 3.2);
  float a = f3(n * 3.2 + uU * .25), b = f3(n * 9. - uU * .4 + a * 2.), fil = pow(max(0., 1. - abs(2. * b - 1.)), 6.);
  float l = bord * (.35 + 1.5 * smoothstep(.35, .7, a)) + fil * (.10 + .9 * bord) * smoothstep(.4, .65, a);
  vec3 k = mix(vec3(1.5, 1.6, 1.9), vec3(.20, .36, 1.05), smoothstep(.0, 1.1, uU)); k = mix(k, vec3(.42, .18, .75), .5 * smoothstep(.5, .7, a) * smoothstep(.6, 2., uU));
  gl_FragColor = vec4(k * l * uA, 0.);
}`;
// Onde dans le plan de l'anneau : un front mince, déchiré, suivi d'une traîne.
const OND_VS = 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const OND_FS = /* glsl */`
uniform float uA, uU; uniform sampler2D uBruit; varying vec2 vQ;
void main(){
  float r = length(vQ), a = atan(vQ.y, vQ.x) / 6.2831853; if (r > 1.) discard;
  float n = textureLod(uBruit, vec2(a * 5., r * .7 - uU * .22), 0.).r, m = textureLod(uBruit, vec2(a * 23., r * 1.6 - uU * .5), 0.).g;
  float R = .95 + .05 * (n - .5), fr = exp(-pow((r - R) / .010, 2.)) * (.5 + m) + exp(-max(0., R - r) * 9.) * step(r, R) * smoothstep(.42, .85, n * .6 + m * .5) * .55;
  gl_FragColor = vec4(mix(vec3(.30, .46, 1.2), vec3(1.2, 1.3, 1.6), fr) * fr * uA * smoothstep(.0, .25, r), 0.);
}`;
// Colonnes de lumière dans l'axe : elles pivotent autour de leur axe pour nous faire face, mais restent fixées à l'anneau.
const COL_VS = /* glsl */`
uniform float uLong, uLarg; varying vec2 vQ;
void main(){ vQ = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., position.y * uLong, 1.), n = modelViewMatrix * vec4(0., 0., position.y * uLong + .5, 1.);
  m.xyz += normalize(cross(normalize(n.xyz - m.xyz), -normalize(m.xyz))) * position.x * (uLarg * (1. + abs(position.y) * 3.)) * length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix * m; }`;
const COL_FS = /* glsl */`
uniform float uA, uU; uniform sampler2D uBruit; varying vec2 vQ;
void main(){ float z = abs(vQ.y), n = textureLod(uBruit, vec2(z * 3. - uU * 1.3, vQ.x * .12 + sign(vQ.y) * .3), 0.).r;
  float s = vQ.x + (n - .5) * .5 * z, c = exp(-s * s * 90.) * 1.5 + exp(-s * s * 9.) * .30 * (.4 + n); c *= pow(max(0., 1. - z), 1.6);
  gl_FragColor = vec4(mix(vec3(.30, .48, 1.25), vec3(1.3, 1.45, 1.8), exp(-s * s * 60.)) * c * uA, 0.); }`;
// Éclats de matière : chacun a sa direction et sa vitesse, et refroidit en s'éloignant.
const ECL_VS = /* glsl */`
attribute vec4 aD; attribute float aQ; uniform float uU, uPix; varying vec3 vC; varying float vA;
void main(){ float al = fract(aD.w * 57.31), v = aD.w, te = max(0., uU - aQ * (.05 + .05 * uU)); vec3 p = aD.xyz * (2.6 + (7. + 74. * v * v) * (1. - exp(-te * (.55 + .5 * al))) / (.55 + .5 * al) * .62);
  vec4 m = modelViewMatrix * vec4(p, 1.); float vie = 2.2 + 5. * al, k = clamp(1. - uU / vie, 0., 1.);
  vA = (1. - aQ) * k * k * smoothstep(0., .05, uU) * smoothstep(.4, 3., -m.z); vC = mix(mix(vec3(.16, .26, .9), vec3(1.0, .42, .14), step(.80, al)), vec3(1.1, 1.2, 1.5), k * k * k);
  gl_PointSize = clamp(uPix * (.03 + .06 * al) / max(.1, -m.z), 1.3, 9.); gl_Position = projectionMatrix * m; }`;
const TRA_FS = 'varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC * vA * 1.1, 0.); }';
const ECL_FS = 'varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; gl_FragColor = vec4(vC * vA * (exp(-r * 5.) * 1.6), 0.); }';

// ---------- La gorge ----------
// Vue « fisheye » de l'autre côté : le centre montre ce qui est droit devant, les bords tout le reste de son ciel, comprimé.
const GOR_VS = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const GOR_FS = /* glsl */`
uniform samplerCube uCube; uniform vec3 uO; uniform mat3 uM; uniform float uOpen, uTime, uChaos; varying vec3 vP;
${NUM}
void main(){
  vec3 F = normalize(-uO), e = vP - dot(vP, F) * F; float l = length(e), D = length(uO), rho = clamp(l * sqrt(max(1e-4, 1. - 1. / (D * D))) * D / max(.001, D - dot(vP, normalize(uO))) , 0., 1.);
  vec3 E = l > 1e-5 ? e / l : vec3(0., 1., 0.), Q = normalize(cross(F, E));
  float on = (n3(vP * 3. + uTime * .35) - .5) * (.05 + .9 * uChaos);                            // la surface ondule encore quand elle vient de s'ouvrir
  float psi = 3.1416 * pow(clamp(rho + on * rho * .35, 0., 1.), 1.4) * .985, sw = .6 * pow(rho, 3.) + .04 * sin(uTime * .7 + rho * 9.) * rho + uChaos * 2.5 * rho * rho;
  vec3 dir = F * cos(psi) + (E * cos(sw) + Q * sin(sw)) * sin(psi), col = textureCube(uCube, uM * dir).rgb;
  float bord = exp(-pow((rho - .985) / .022, 2.)), sh = .65 + .7 * n3(vec3(E * 5.) + uTime * .5);
  col = col * (.85 + .15 * smoothstep(.99, .75, rho)) + vec3(.62, .80, 1.25) * bord * .75 * sh + vec3(.25, .42, 1.) * pow(rho, 9.) * .16;
  col = mix(col, vec3(1.7, 1.8, 2.1), uChaos * uChaos * .8);
  gl_FragColor = vec4(col * uOpen, 1.);
}`;

// ---------- Éclairs : ligne brisée par déplacement du point milieu, ramifications, ruban à largeur décroissante ----------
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
    this.group = new THREE.Group(); this.group.position.copy(pos); parent.add(this.group);
    this.pos = pos.clone(); this.R = 3.0; const RR = this.RR = 9.5; this.k = 1; // R : rayon de la gorge ouverte ; RR : rayon de l'anneau
    this.lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.9, 1.3) });
    this.uL = { uLP: { value: this.pos }, uLE: { value: 0 }, uLR: { value: 9.5 }, uLW: { value: 0 }, uLA: { value: 0 }, uLS: { value: 0 } }; courber(this.lit, this.uL);
    // La lumière du disque éclaire l'anneau de l'intérieur ; une veilleuse froide garde son relief lisible.
    this.coeur = new THREE.PointLight(0xbcd2ff, 0, 60, 1.1); this.coeur.position.set(0, 0, 0.9); this.group.add(this.coeur);
    const fill = new THREE.PointLight(0xdfe8ff, 16, 40, 1); fill.position.set(3, 4, 5); this.group.add(fill); this.fill = fill;
    this.ring = new THREE.Group(); this.group.add(this.ring);          // orienté dans prepare()
    this.spin = new THREE.Group(); this.ring.add(this.spin);           // ce qui tourne : l'anneau et ses paquets
    // En attendant le modèle : un simple filet.
    this.vieux = [new THREE.Mesh(new THREE.TorusGeometry(RR, 0.07, 10, 200), new THREE.MeshStandardMaterial({ color: '#a3aab5', metalness: 0.55, roughness: 0.42, emissive: '#1c2029' }))]; this.spin.add(...this.vieux);
    this.modele = new Piece('anneau_trou_de_ver', { echelle: RR / 19, base: Y_VERS_Z, remplace: { l_blue: this.lit } }); this.spin.add(this.modele);
    const tex = bruit(), add = (geo, vs, fs, u, o = {}, dans = this.ring) => {
      const me = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...o }));
      me.frustumCulled = false; dans.add(me); return me;
    };
    const f = (v) => ({ value: v }), B = f(tex);
    // Volume. Dessiné par ses faces arrière : il reste juste quand la caméra entre dedans.
    this.vol = add(new THREE.SphereGeometry(RV, 48, 32), VOL_VS, VOL_FS, { uO: f(V()), uBruit: B, uRc: f(0.5), uRe: f(5), uDens: f(1), uFeu: f(1), uT: f(0), uBras: f(0), uTour: f(0), uOr: f(0), uOa: f(0), uNoir: f(1), uCour: f(0.2), uLod: f(0), uCrise: f(0) }, { side: THREE.BackSide });
    this.vol.renderOrder = 2;
    // Jets du germe : deux filets de lumière dans l'axe, qui grandissent avec la charge.
    this.jets = add(new THREE.PlaneGeometry(2, 2, 1, 60), COL_VS, COL_FS, { uU: f(0), uA: f(0), uLong: f(10), uLarg: f(0.3), uBruit: B }, { side: THREE.DoubleSide }); this.jets.renderOrder = 1;
    this.vol.onBeforeRender = (r, s, cam) => {
      this.camD = cam.position.distanceTo(this.pos) / this.k; const u = this.vol.material.uniforms; this.ring.worldToLocal(u.uO.value.copy(cam.position)); r.getSize(taille2);
      u.uLod.value = Math.log2(Math.max(1e-6, (2 * Math.max(0.5, u.uO.value.length() - 4) * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / (taille2.y * r.getPixelRatio()) * 70)); this.vol.material.uniformsNeedUpdate = true;
    };
    // Paquets
    const gq = new THREE.InstancedBufferGeometry(); gq.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 0, -1, 0, 1, -1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 0], 3)); gq.setIndex([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]);
    this.pqA = new THREE.InstancedBufferAttribute(new Float32Array(N_PAQ * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage); gq.setAttribute('aP', this.pqA); gq.instanceCount = N_PAQ;
    this.pq = add(gq, PQ_VS, PQ_FS, { uH: f(0), uFin: f(1), uPq: f(1), ...this.uL }, { side: THREE.DoubleSide }, this.spin); this.pq.renderOrder = 3; this.paquets = []; this.pqN = 0; this.pqAcc = 0; this.heure = 0;
    // Explosion
    this.choc = new THREE.Group(); this.ring.add(this.choc);
    this.coq = add(new THREE.IcosahedronGeometry(1, 24), COQ_VS, COQ_FS, { uU: f(0), uA: f(0) }, { side: THREE.DoubleSide }, this.choc);
    this.ond = add(new THREE.PlaneGeometry(2, 2), OND_VS, OND_FS, { uU: f(0), uA: f(0), uBruit: B }, { side: THREE.DoubleSide }, this.choc);
    this.col = add(new THREE.PlaneGeometry(2, 2, 1, 60), COL_VS, COL_FS, { uU: f(0), uA: f(0), uLong: f(150), uLarg: f(0.8), uBruit: B }, { side: THREE.DoubleSide }, this.choc);
    const NE = TACTILE ? 2200 : 6500, D = new Float32Array(NE * 4), vd = V();
    for (let i = 0; i < NE; i++) { vd.randomDirection(); if (Math.random() < 0.5) { vd.z *= 0.12; vd.normalize(); } D.set([vd.x, vd.y, vd.z, Math.random()], i * 4); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 3), 3)); ge.setAttribute('aD', new THREE.BufferAttribute(D, 4));
    this.ecl = new THREE.Points(ge, new THREE.ShaderMaterial({ vertexShader: ECL_VS, fragmentShader: ECL_FS, uniforms: { uU: f(0), uPix: f(1000) }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    ge.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(NE), 1)); this.ecl.frustumCulled = false; this.choc.add(this.ecl);
    { // chaque éclat laisse une traînée derrière lui
      const D2 = new Float32Array(NE * 8), Q = new Float32Array(NE * 2); for (let i = 0; i < NE; i++) { const s = D.subarray(i * 4, i * 4 + 4); D2.set(s, i * 8); D2.set(s, i * 8 + 4); Q[i * 2 + 1] = 1; }
      const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NE * 6), 3)); gt.setAttribute('aD', new THREE.BufferAttribute(D2, 4)); gt.setAttribute('aQ', new THREE.BufferAttribute(Q, 1));
      const mt = this.ecl.material.clone(); mt.fragmentShader = TRA_FS; mt.uniforms = this.ecl.material.uniforms; const tr = new THREE.LineSegments(gt, mt); tr.frustumCulled = false; this.choc.add(tr);
    } this.choc.visible = false; this.choc.traverse((o) => { o.renderOrder = 5; });
    this.ecl.onBeforeRender = (r, s, cam) => { r.getSize(taille2); this.ecl.material.uniforms.uPix.value = (taille2.y * r.getPixelRatio()) / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2); };
    // Le point de lumière qui reste pendant le silence, puis l'éclair.
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.6, 1.9, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); this.flash.renderOrder = 4; this.group.add(this.flash);
    // Éclairs
    this.bolts = [];
    for (let k = 0; k < 14; k++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BOLT_MAXV * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BOLT_MAXV * 3), 3)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(BOLT_MAXV * 3), 1));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 4; this.ring.add(m); this.bolts.push({ m, t: 0, life: 0, A: new THREE.Vector2(), B: new THREE.Vector2(), opt: null });
    }
    // Gorge
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ vertexShader: GOR_VS, fragmentShader: GOR_FS, uniforms: { uCube: f(null), uO: f(V(0, 0, 9)), uM: f(new THREE.Matrix3()), uOpen: f(0), uTime: f(0), uChaos: f(0) }, transparent: true, depthWrite: false }));
    this.throat.renderOrder = 1;
    // Le disque passe devant la gorge ; ensuite seulement, elle cache ce qui est derrière elle.
    this.masque = new THREE.Mesh(new THREE.SphereGeometry(0.995, 48, 32), new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); this.masque.renderOrder = 2.5; this.group.add(this.masque);
    this.throat.visible = false; this.group.add(this.throat);
    this.throat.onBeforeRender = (r, s, cam) => { const u = this.throat.material.uniforms; this.throat.worldToLocal(u.uO.value.copy(cam.position)); this.throat.material.uniformsNeedUpdate = true; };
    Object.assign(this, { stage: 'germ', t: 0, open: 0, size: 0, germR: 0, radius: 0, screenFlash: 0, shake: 0, sombre: 0, onde: { r: 0, a: 0 }, phase: 0, kick: 0, batt: 0, boltAcc: 0, events: [], niveau: 0, premier: true, camD: 40 });
    // Tout se dessine par-dessus la courbure du ciel, net ; la profondeur entre l'anneau et le disque reste juste.
    this.group.traverse((o) => o.layers.set(2)); this.coeur.layers.enable(0);
  }

  // L'autre côté : un autre système, rendu une fois dans un cube, au moment où le germe apparaît.
  prepare(renderer, forward) {
    const F = forward.clone().normalize(), Up = V(0, 1, 0), Sd = V().crossVectors(F, Up).normalize(), U2 = V().crossVectors(Sd, F);
    this.group.updateMatrixWorld(true); this.ring.lookAt(this.pos.clone().sub(F).addScaledVector(Sd, 0.62).addScaledVector(U2, 0.42));
    this.peindre = () => {
      this.peindre = null; const at = (f, s, u) => F.clone().multiplyScalar(f).addScaledVector(Sd, s).addScaledVector(U2, u), other = new THREE.Scene();
      other.add(new THREE.Mesh(new THREE.SphereGeometry(8000, 64, 32), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: { uF: { value: F }, uS: { value: Sd }, uH: { value: U2 } },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        // une grande nébuleuse : gaz bleu, cœur doré, voiles de poussière qui la découpent
        fragmentShader: `varying vec3 vD; uniform vec3 uF, uS, uH; ${NUM}
          void main(){
            vec3 d = normalize(vD), q = d * 2.1; vec3 w = vec3(fbm(q + 3.1), fbm(q + 11.7), fbm(q - 5.3)) - .5; float a = fbm(d * 2.6 + w * 2.2), b = fbm(d * 6. + w * 3.4 + 4.), c = fbm(d * 9. + w * 4.);
            float x = dot(d, normalize(uH * .9 + uS * .45)), bande = exp(-pow((x + .10 + w.x * .35) / .34, 2.)), coeur = exp(-pow(acos(clamp(dot(d, normalize(uF - uS * .55 + uH * .22)), -1., 1.)) / .55, 2.));
            float gaz = smoothstep(.34, .78, a * .75 + b * .35) * (.18 + bande), fil = pow(max(0., 1. - abs(2. * b - 1.)), 5.) * bande;
            vec3 k = vec3(.030, .11, .30) * gaz * 1.5 + vec3(.05, .30, .42) * fil * .55 + vec3(.20, .07, .34) * smoothstep(.45, .7, a) * bande * .7 + vec3(.95, .50, .20) * coeur * (.20 + .9 * smoothstep(.3, .7, b)) * .62 + vec3(1., .85, .65) * pow(coeur, 5.) * .45;
            k *= 1. - .88 * smoothstep(.50, .66, c * .5 + a * .55) * (bande + coeur) * .8;
            gl_FragColor = vec4(max(k, 0.) + vec3(.004, .007, .018), 1.);
          }` })));
      const n = 7000, P = new Float32Array(n * 3), Cc = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const v = V().randomDirection().multiplyScalar(5000), w = 0.18 + Math.pow(Math.random(), 7) * 3, t = Math.random(); P.set([v.x, v.y, v.z], i * 3); Cc.set([w * (0.7 + 0.5 * t), w * 0.88, w * (1.25 - 0.5 * t)], i * 3); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); other.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true })));
      // Une géante annelée et sa lune, éclairées par une étoile bleue : le premier monde de l'autre côté.
      const so = at(-12, 20, 10), lu = new THREE.Color(1.25, 1.35, 1.6), G = new THREE.Group(); G.position.copy(at(6.6, 0.7, -0.5)); G.quaternion.setFromUnitVectors(V(0, 1, 0), U2.clone().multiplyScalar(0.86).addScaledVector(F, -0.42).addScaledVector(Sd, -0.30).normalize());
      const def = { gaz: 'geante', seed: 44.7 }, pl = new THREE.Mesh(new THREE.SphereGeometry(1.75, 96, 64), matiere(renderer, def, so, lu)); G.add(pl, anneaux(1.75, so, lu)); other.add(G);
      other.add(Object.assign(atmosphere(1.75, G.position, so, lu, { tR: [0.02, 0.05, 0.11], tM: [0.03, 0.03, 0.035], h: 0.006 }), {})); other.children.at(-1).position.copy(G.position);
      const lune = new THREE.Mesh(new THREE.SphereGeometry(0.13, 48, 32), matiere(renderer, { sol: 'glace', seed: 7.7, c: ['#cfd8dd', '#9fb2c2'] }, so, lu, true)); lune.position.copy(at(6.4, -2.1, 0.95)); other.add(lune);
      // et, au loin, la seconde étoile du couple
      const loin = at(60, 26, 21); const st = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.6, 7) })); st.position.copy(loin); other.add(st);
      const ha = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flash.material.map, color: new THREE.Color(1.1, 1.4, 2.2), blending: THREE.AdditiveBlending, depthWrite: false })); ha.scale.setScalar(19); ha.position.copy(loin); other.add(ha);
      const rt = new THREE.WebGLCubeRenderTarget(TACTILE ? 1024 : 2048, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.1, 20000, rt);
      cam.update(renderer, other); this.throat.material.uniforms.uCube.value = rt.texture;
      other.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.uniforms) for (const k in o.material.uniforms) { const t = o.material.uniforms[k].value; if (t && t.isTexture) t.dispose(); } });
    };
  }

  // Agrandissement de l'ensemble sur la carte.
  taille(k) { this.k = k; this.group.scale.setScalar(k); }

  // Se placer à un moment précis (page de réglage) : les sons des étapes déjà passées ne repartent pas.
  aller(etape, T) {
    this.stage = etape; this.t = T; this.fait = {}; this.premier = false; this.open = etape === 'open' || etape === 'fermeture' ? 1 : 0; if (etape === 'fermeture') this.size = 0; if (etape === 'collapse' && T > 0) this.size = 2.7;
    for (const [type, a] of etape === 'fermeture' ? [['suck', T_CLAC - 1.35], ['boom', T_CLAC]] : [['riser', 0], ['suck', T_TEMPETE], ['boom', T_BOUM], ['ouvre', T_BOUM + 0.9]]) if (T > a + 0.05) this.fait[type] = true;
    for (const q of this.bolts) q.t = q.life; this.paquets.length = 0; this.pqA.array.fill(-99); this.pqA.needsUpdate = true;
  }

  // w : { on, grow (0 à 1), power (0 à 1), stab (émetteurs achetés), open, instant, vitesse (1 par défaut, 0 = figé) }
  update(dt, time, w) {
    this.group.visible = !!w.on; this.screenFlash = this.shake = this.sombre = 0; this.onde.a = 0;
    if (!w.on) return;
    if (w.vitesse !== undefined) dt *= w.vitesse;
    if (this.peindre) this.peindre();
    if (pixels(this.RR * this.k, this.pos) > 9) this.modele.demander();
    if (this.modele.pret && this.vieux) { this.spin.remove(...this.vieux); this.vieux = null; const vus = new Map([[this.lit, this.lit]]), geos = new Map(), t0 = performance.now(); let nt = 0; this.modele.updateMatrixWorld(true);
      this.modele.traverse((o) => { o.layers.set(2); if (!o.isMesh) return; o.frustumCulled = false; if (!geos.has(o.geometry)) geos.set(o.geometry, affiner(o.geometry, (0.55 * this.k) / o.matrixWorld.getMaxScaleOnAxis())); o.geometry = geos.get(o.geometry); nt += (o.geometry.index || o.geometry.attributes.position).count / 3; if (!vus.has(o.material)) vus.set(o.material, courber(o.material.clone(), this.uL)); o.material = vus.get(o.material); }); this.mesure = [nt, Math.round(performance.now() - t0)]; }
    const direct = w.instant || this.premier; this.premier = false; // partie reprise avec la gorge déjà ouverte : pas de deuxième explosion
    if (w.open && this.stage === 'germ') { this.stage = direct ? 'open' : 'collapse'; this.t = 0; this.fait = {}; this.open = direct ? 1 : 0; }
    if (!w.open && this.stage !== 'germ') { this.stage = 'germ'; this.open = 0; } // nouvelle partie
    this.t += dt; const T = this.t, dire = (type) => { if (!this.fait[type]) { this.fait[type] = true; this.events.push({ type }); } };
    if (this.stage !== 'fermeture') this.size += (0.5 + 2.2 * (w.grow || 0) - this.size) * Math.min(1, dt * 1.5);

    // ----- Où en est-on ? -----
    const g = borne(w.grow || 0), charge = Math.pow(g, 2.5), feed = w.feed !== undefined ? Math.sqrt(w.feed) : Math.min(1, (w.stab || 0) / 40) * 0.6 + w.power * 0.4;
    let Rc = this.size * 0.34, Re = 3.6 + 4.9 * Math.sqrt(g), dens = 0.55 + 0.45 * g, feu = 0.42 + 0.35 * w.power + 0.55 * charge, vit = 0.7 + 0.8 * w.power + 2.4 * charge, noir = 1, jet = 0.9 * lisse(0.45, 1, g), cour = 0.05 + 0.09 * charge;
    let tirs = (2 + 15 * feed) * (1 + 2.2 * charge), duree = 1.7 / (1 + 1.2 * charge), bras = 0, aspire = 0, crise = charge * 0.6, eclairs = 0.12 + 7 * Math.pow(charge, 1.3), lum = 0.35 + 0.65 * charge, tour_ = 0.05 + 0.1 * w.power + 0.25 * charge, pt = 0, chaos = 0, u = -1, tourne = 0;
    // Le germe bat : à chaque battement le disque s'avive et l'espace tremble en rond autour de lui, de plus en plus vite.
    this.batt += dt * (0.16 + 0.5 * charge); const b = this.batt % 1, coup = Math.exp(-b * 9) * lisse(0, 0.015, b);
    feu *= 1 + (0.18 + 0.4 * charge) * coup; this.onde.r = Rc + b * 26; this.onde.a = (0.0012 + 0.0065 * charge) * Math.exp(-b * 2.6) * lisse(0, 0.04, b);
    this.shake = 0.10 * charge * charge * (0.3 + 0.7 * coup); this.niveau = 0.25 + 0.75 * charge;
    if (this.stage === 'collapse') {
      if (T < T_TEMPETE) { // Tempête : tous les émetteurs à fond, le disque s'emballe, le ciel s'assombrit.
        dire('riser'); const x = T / T_TEMPETE, x2 = x * x; Rc *= 1 + 0.16 * x + 0.025 * x * Math.sin(T * 41); feu *= 1 + 1.5 * x2; vit *= 1 + 4 * x2; crise = 0.6 + x; jet = 1 + 2.6 * x2; tirs = 45 + 45 * x; duree = 0.8 - 0.25 * x; aspire = 0.05 * x2;
        eclairs = 8 + 22 * x; this.sombre = 0.62 * lisse(0, 1, x); this.shake = 0.10 + 0.42 * x2; tour_ *= 1 + 3 * x; lum = 1 + 0.5 * x; this.onde.a *= 1 + x; this.niveau = 1;
      } else if (T < T_NOIR) { // Contraction : tout est avalé, les lumières de l'anneau meurent.
        dire('suck'); const x = (T - T_TEMPETE) / (T_NOIR - T_TEMPETE), y = 1 - x * x * x; Rc = Math.max(0.03, Rc * 1.16 * y); Re = Math.max(Rc * 1.3, Re * (1 - lisse(0.05, 1, x))); feu *= 2.5 * (1 + x); vit *= 5 + 16 * x; jet = 3.6 * (1 - lisse(0, 0.5, x));
        tirs = x < 0.45 ? 90 : 0; duree = 0.5; aspire = 0.05 + 0.13 * x * x; eclairs = 30 * (1 - x); this.sombre = 0.62 + 0.34 * lisse(0, 1, x); this.shake = 0.5 * (1 - x); lum = 1.5 * (1 - lisse(0.2, 1, x)); crise = 1.6; pt = lisse(0.75, 1, x); this.onde = { r: 24 * (1 - x), a: 0.016 * lisse(0, 0.3, x) * (1 - x) }; this.niveau = 1 - x;
      } else if (T < T_BOUM) { // Silence : une tête d'épingle de lumière dans le noir.
        const x = (T - T_NOIR) / (T_BOUM - T_NOIR); Rc = 0.03; Re = 0.04; feu = 0; jet = 0; cour = 0; tirs = 0; aspire = 0.18; eclairs = 0; lum = 0.02; this.sombre = 0.96; pt = 1 + 0.25 * Math.sin(T * 30) - 0.55 * x; this.niveau = 0; tour_ = 0.02;
      } else { // Explosion, puis la gorge s'ouvre et le calme revient.
        dire('boom'); u = T - T_BOUM; if (u > 0.9) dire('ouvre');
        const s = borne((u - 0.35) / 3.6), e = 1 - Math.pow(1 - s, 3); this.open = e * (1 + 0.16 * Math.sin(Math.min(1, s) * Math.PI) * (1 - s)); chaos = Math.exp(-Math.max(0, u - 0.5) * 0.95);
        const calme = lisse(1, 7.5, u); Re = 3.4 + 5.4 * (1 - Math.exp(-u * 1.1)); feu = 0.52 + 3.3 * Math.exp(-u * 0.8); vit = 1.7 + 9 * Math.exp(-u * 0.7); dens = 0.25 + 0.30 * calme; crise = 1.2 * (1 - calme); jet = 0;
        tirs = 7 * lisse(3, 6, u); if (u < 0.5) this.paquets.length = 0; aspire = 0.18 * Math.exp(-u * 9); bras = lisse(0.8, 5, u); tourne = 0.05 + 0.25 * Math.exp(-u * 0.6); eclairs = 9 * Math.exp(-u * 1.1) * lisse(0.4, 0.9, u) + 0.25; lum = 0.75 + 5 * Math.exp(-u * 1.6); tour_ = 0.12 + 0.7 * Math.exp(-u * 0.6);
        this.screenFlash = u < 0.1 ? 1 : Math.pow(Math.max(0, 1 - (u - 0.1) / 1.5), 2.4); this.shake = 1.5 * Math.pow(Math.max(0, 1 - u / 3.2), 2) + 0.9 * Math.exp(-Math.pow((rayonChoc(u) - this.camD) / 7, 2)); // second coup quand le front nous traverse
        this.onde = { r: rayonChoc(u), a: 0.075 * Math.exp(-u * 0.75) }; noir = 0; this.niveau = 0.45 + 0.5 * Math.exp(-u * 0.5);
        if (T > T_FIN) this.stage = 'open';
      }
    }
    if (this.stage === 'fermeture') { // La gorge perd pied, se resserre et claque ; il ne reste qu'un anneau sombre, prêt pour un nouveau germe.
      const x = borne(T / T_CLAC), x3 = x * x * x; jet = 0; this.onde.a = 0; crise = 1.1 * x; tour_ = 0.12 + 0.5 * x3;
      if (T < T_CLAC) {
        if (T > T_CLAC - 1.35) dire('suck'); noir = 0; this.open = (1 - lisse(0.12, 1, x)) * (1 + 0.05 * x * Math.sin(T * 17) + 0.03 * x * Math.sin(T * 41)); chaos = 0.75 * lisse(0.05, 0.85, x);
        Re = 8.8 * (1 - 0.94 * lisse(0.35, 1, x)); feu = 0.52 + 2.5 * x3; vit = 1.7 + 13 * x3; dens = 0.55; tirs = 7 * (1 - lisse(0.1, 0.6, x)); bras = 1; tourne = 0.05 + 0.5 * x3; aspire = 0.10 * x3; eclairs = 0.25 + 15 * x * x; lum = 0.75 * (1 - 0.8 * lisse(0.3, 1, x));
        this.sombre = 0.7 * lisse(0.3, 1, x); this.shake = 0.45 * x3; pt = lisse(0.9, 1, x); this.niveau = 0.45 + 0.4 * x; this.onde = { r: 26 * (1 - (T * 0.9) % 1), a: 0.007 * x };
      } else {
        dire('boom'); const v = T - T_CLAC; noir = 1; this.open = 0; Rc = 0.03; Re = 0.04; feu = 0; cour = 0; tirs = 0; aspire = 0.10 * Math.exp(-v * 6); eclairs = 0; crise = 0; lum = 0.05; tour_ = 0.05 + 0.5 * Math.exp(-v * 2); this.niveau = 0.2 * Math.exp(-v);
        this.sombre = 0.7 * (1 - lisse(0.1, 1.5, v)); this.screenFlash = 0.45 * Math.exp(-v * 7); this.shake = 0.8 * Math.exp(-v * 3); pt = Math.exp(-v * 3.2) * 2.2; this.onde = { r: 1 + 60 * (1 - Math.exp(-v * 1.1)), a: 0.05 * Math.exp(-v * 1.6) };
        if (T > T_FERME) { this.stage = 'germ'; this.size = 0; }
      }
    }
    if (dt === 0) this.shake = 0; // image figée : la caméra ne tremble plus
    if (this.stage === 'open') { this.open = Math.min(1, this.open + dt * 0.4); noir = 0; Re = 8.8; feu = 0.52 + 0.06 * Math.sin(time * 0.5); vit = 1.7; dens = 0.55; crise = 0; jet = 0; tirs = 7; bras = 1; tourne = 0.05; eclairs = 0.25; lum = 0.75; tour_ = 0.12; this.niveau = 0.45; this.onde.a = 0.0060 * Math.exp(-b * 2.6) * lisse(0, 0.04, b); this.onde.r = 3 + b * 24; this.shake = 0; }

    // ----- Gorge -----
    this.radius = noir ? 0 : this.R * this.open * (1 + 0.010 * Math.sin(time * 1.3)); this.germR = noir ? Rc : 0;
    this.throat.visible = this.radius > 0.01; this.throat.scale.setScalar(Math.max(0.001, this.radius)); this.masque.scale.setScalar(Math.max(0.001, this.radius, this.germR));
    const tu = this.throat.material.uniforms; tu.uOpen.value = 1.15; tu.uTime.value = time; tu.uChaos.value = chaos;
    // ----- Volume -----
    this.phase += dt * vit; const vu = this.vol.material.uniforms, set = (o, v) => { for (const k in v) o[k].value = v[k]; };
    set(vu, { uRc: noir ? Rc : Math.max(0.02, this.radius), uRe: Re, uDens: dens, uFeu: feu * (noir ? 1 + 0.45 * this.kick : 0.62 + 0.12 * this.kick), uT: this.phase, uBras: bras, uTour: this.tourD = ((this.tourD || 0) + dt * tourne) % 1, uOr: this.onde.r, uOa: Math.min(0.9, this.onde.a * 40), uNoir: noir, uCour: cour * (noir ? 1 : 0.5), uCrise: crise }); this.vol.visible = Re > 0.05;
    this.jets.visible = jet > 0.02 && noir > 0; set(this.jets.material.uniforms, { uU: time, uA: 0.30 * jet * (1 + 0.6 * coup), uLong: 4 + 7 * Math.sqrt(jet), uLarg: 0.10 + 0.10 * Rc });
    // ----- Anneau et faisceaux -----
    this.spin.rotation.z += dt * tour_;
    this.lit.color.setRGB(0.55 + 0.35 * crise, 0.75 + 0.4 * crise, 1.15 + 0.5 * crise).multiplyScalar(Math.max(0.03, Math.min(1.5, lum * (1 + 0.5 * coup))));
// Paquets : tirés au hasard par n'importe quel émetteur ; chacun ravive le cœur en y tombant.
    this.heure += dt; this.kick *= Math.exp(-dt * 7); this.pqAcc += dt * tirs;
    while (this.pqAcc >= 1) {
      this.pqAcc -= 0.4 + Math.random() * 1.2; const du = duree * (0.8 + 0.4 * Math.random()), n = this.pqN = (this.pqN + 1) % N_PAQ;
      this.pqA.setXYZW(n, ((Math.floor(Math.random() * N_EM) + 0.5) / N_EM) * TAU, this.heure - Math.random() * dt, du, Math.random()); this.pqA.needsUpdate = true; this.paquets.push(this.heure + du);
    }
    this.paquets = this.paquets.filter((t) => { if (t > this.heure) return true; this.kick = Math.min(1, this.kick + 0.35); return false; });
    this.pq.visible = this.paquets.length > 0; set(this.pq.material.uniforms, { uH: this.heure, uFin: noir ? Rc : this.radius * 0.95, uPq: 1 });
    // L'espace courbé emporte aussi l'anneau.
    set(this.uL, { uLE: (noir ? 4.2 * Rc : 1.9 * this.radius) * this.k, uLR: this.RR * this.k, uLW: this.onde.r * this.k, uLA: Math.min(1.6, this.onde.a * 50) * this.k, uLS: aspire });
    this.coeur.intensity = (10 + 46 * lum * (0.6 + 0.4 * w.power)) * (lum < 0.05 ? 0.02 : 1) * (1 + 0.5 * coup + 0.25 * crise * (Math.random() - 0.5)) + 900 * this.screenFlash; this.fill.intensity = 16 * (1 - 0.85 * this.sombre);
    // ----- Explosion -----
    const ex = u >= 0 && u < 9; this.choc.visible = ex;
    if (ex) {
      const r = rayonChoc(u); this.coq.scale.setScalar(Math.max(0.1, r)); set(this.coq.material.uniforms, { uU: u, uA: 1.5 * Math.exp(-u * 0.85) }); this.coq.visible = u < 5;
      this.ond.scale.setScalar(Math.max(0.1, r * 1.25)); set(this.ond.material.uniforms, { uU: u, uA: 1.9 * Math.exp(-u * 0.62) * (1 - lisse(5, 8, u)) });
      set(this.col.material.uniforms, { uU: u, uA: 2.0 * Math.exp(-u * 1.0) * lisse(0, 0.05, u) * (1 - lisse(4, 7, u)), uLong: 30 + 190 * (1 - Math.exp(-u * 2.2)), uLarg: 0.55 + 0.5 * Math.exp(-u * 2) }); this.ecl.material.uniforms.uU.value = u;
    }
    this.flash.material.opacity = Math.min(1, pt + (u >= 0 ? Math.exp(-u * 2.4) : 0)); this.flash.scale.setScalar(u >= 0 ? 4 + 46 * Math.exp(-u * 1.2) : 0.9 * pt); this.flash.visible = this.flash.material.opacity > 0.01;
    // ----- Éclairs -----
    const src = noir ? Rc : this.radius; this.boltAcc += dt * eclairs;
    while (this.boltAcc >= 1) { this.boltAcc -= Math.random() + 0.5; const q = this.bolts.find((x) => x.t >= x.life); if (q && src > 0.05) this.strike(q, src, this.stage === 'collapse' ? 0.35 + 0.65 * Math.random() : Math.random() * (0.25 + 0.75 * charge)); }
    for (const q of this.bolts) {
      if (q.t >= q.life) { q.m.visible = false; continue; }
      q.t += dt; q.m.visible = true; q.m.material.opacity = (0.55 + 0.45 * Math.random()) * (1 - Math.pow(q.t / q.life, 3)); if (Math.random() < 0.12) buildBolt(q.m.geometry, q.A, q.B, q.opt); // il se redessine : l'arc tremble
    }
  }

  // Un éclair : il part du bord de la graine dans n'importe quelle direction et se perd dans l'espace.
  strike(b, src, size) {
    const a0 = Math.random() * TAU;
    b.A.set(Math.cos(a0), Math.sin(a0)).multiplyScalar(src * 1.03);
    const len = src * (0.4 + Math.random() * 1.2) + (this.RR * 0.8 - src) * size * (0.3 + 0.7 * Math.random());
    const da = (Math.random() - 0.5) * 1.2;
    b.B.set(Math.cos(a0 + da), Math.sin(a0 + da)).multiplyScalar(src * 1.03 + len);
    // le plan de l'éclair bascule au hasard autour de la graine : vers nous, vers le fond, de côté
    b.m.rotation.set((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2, 0);
    const pal = BOLT_COLORS[(Math.random() * BOLT_COLORS.length) | 0];
    b.opt = { w: 0.008 + size * (0.02 + 0.03 * Math.random()), col: pal, bright: 0.8 + size * 1.4, rough: 0.12 + Math.random() * 0.18, branches: size > 0.3 ? 1 + ((Math.random() * 4 * size) | 0) : (Math.random() < 0.3 ? 1 : 0) };
    buildBolt(b.m.geometry, b.A, b.B, b.opt);
    b.t = 0; b.life = 0.06 + Math.random() * 0.12 + size * 0.22;
    if (Math.random() < 0.5 || size > 0.5) this.events.push({ type: 'zap', size });
  }

  // Les événements sonores du trou de ver depuis la dernière image.
  drain() { const e = this.events; this.events = []; return e; }

  // Pour la passe de courbure du ciel : la masse au centre, et l'onde qui se propage dans l'espace.
  lens() {
    const k = this.k; if (!this.group.visible) return { pos: this.pos, R: 0, k: 0, onde: 0, ampl: 0, sombre: 0 };
    return { pos: this.pos, R: (this.radius > 0.01 ? this.radius : this.germR) * k, k: this.radius > 0.01 ? Math.min(1, this.open * 1.2) : this.germR > 0.05 ? 1 : 0, onde: this.onde.r * k, ampl: this.onde.a, sombre: this.sombre };
  }
}
const taille2 = new THREE.Vector2(), rayonChoc = (u) => 3 + 105 * (1 - Math.exp(-u * 0.44)); // le front traverse la caméra (≈ 40) vers 1 s
