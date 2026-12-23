// L'étoile : surface de plasma texturée, régions actives (taches, boucles magnétiques en 3D), tempêtes et couronne en volume.
// Tout se calcule dans le repère de l'étoile (rayon 1) : les tempêtes ont une vraie place et se voient sous tous les angles.
import * as THREE from 'three';
import { NOISE, BODY_VS } from './shaders.js';
import { TACTILE } from './modeles3d.js';

const TAU = Math.PI * 2, NR = 7, NT = 3; // régions actives ; tempêtes simultanées (la dernière est celle du jeu)
const L_N = TACTILE ? 34 : 96, L_P = 40; // lignes de champ par région, points par ligne
const rnd = (a, b) => a + Math.random() * (b - a);
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const CELLULES = /* glsl */`
vec3 h33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float cells(vec3 q, float t){
  vec3 i=floor(q), f=fract(q); float d1=9.0, d2=9.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z), o=0.5+0.4*sin(t*0.4+6.2831*h33(i+g)); float d=length(g+o-f);
    if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d;
  }
  return d2-d1;
}`;

// ---------- Texture de plasma, cuite une fois dans un cube ----------
// R : filaments du plasma ; G : mottes et granulation ; B : grandes masses ; A : filaments sombres (rubans froids suspendus).
const CUIT_FS = /* glsl */`
varying vec3 vObj; ${NOISE} ${CELLULES}
void main(){
  vec3 p=normalize(vObj);
  vec3 w=vec3(fbm(p*2.6+3.1,4),fbm(p*2.6+17.7,4),fbm(p*2.6+41.3,4));
  vec3 w2=vec3(fbm(p*9.+w*1.5,3),fbm(p*9.+w*1.5+9.,3),fbm(p*9.+w*1.5+27.,3));
  float r1=ridged(p*5.+w*1.7+w2*.35,6), r2=ridged(p*17.+w*2.6+w2*1.1,5);
  float fil=clamp(r1*.72+r2*.5-.12,0.,1.);
  float mot=smoothstep(0.,.42,cells(p*62.+w2*1.4,0.))*.6+(fbm(p*48.+w2*2.,4)*.5+.5)*.4;
  float mas=fbm(p*2.1+w*.9,5)*.5+.5;
  float l=abs(fbm(p*1.9+w*.55+60.,4)+.04*fbm(p*30.,3));
  float som=smoothstep(.035,.006,l)*smoothstep(.5,.66,fbm(p*2.4+90.,3)*.5+.5);
  gl_FragColor=vec4(fil,mot,mas,som);
}`;
function cuire(renderer) {
  const n = TACTILE ? 1024 : 2048, rt = new THREE.WebGLCubeRenderTarget(n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.colorSpace = THREE.NoColorSpace; rt.texture.anisotropy = 4;
  const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vObj; void main(){ vObj=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: CUIT_FS, side: THREE.BackSide, blending: THREE.NoBlending, toneMapped: false }));
  s.add(m); new THREE.CubeCamera(1, 20, rt).update(renderer, s); m.geometry.dispose(); m.material.dispose();
  return rt.texture;
}
// Bruit 3D qui se répète sans raccord : la matière des volumes (R : nuage, G : filaments).
function bruit3d() {
  const N = 64, P = new Uint8Array(512), G = [], out = new Uint8Array(N ** 3 * 2);
  let s = 7919; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const perm = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  for (let i = 0; i < 256; i++) { const z = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - z * z); G.push(q * Math.cos(a), q * Math.sin(a), z); }
  const f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const bruit = (x, y, z, per, o) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, a = f(u), b = f(v), c = f(w);
    const g = (i, j, k) => { const h = P[P[P[(X + i) % per] + (Y + j) % per] + (Z + k) % per + o] * 3; return G[h] * (u - i) + G[h + 1] * (v - j) + G[h + 2] * (w - k); };
    const l = (p, q, t) => p + (q - p) * t;
    return l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), c);
  };
  for (let k = 0, i = 0; k < N; k++) for (let j = 0; j < N; j++) for (let e = 0; e < N; e++, i += 2) {
    const x = e / N, y = j / N, z = k / N; let a = 0, b = 0, am = 1;
    for (let o = 0, p = 4; o < 3; o++, p *= 2, am *= 0.5) { a += am * bruit(x * p, y * p, z * p, p, o * 11); b += am * (1 - Math.abs(bruit(x * p, y * p, z * p, p, 60 + o * 13)) * 2.6); }
    out[i] = Math.max(0, Math.min(255, (0.5 + a * 0.75) * 255)); out[i + 1] = Math.max(0, Math.min(255, (b / 1.75) * 255));
  }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// ---------- Surface ----------
const SURFACE_FS = /* glsl */`
uniform samplerCube uTex; uniform float uTime, uCat, uFlash, uDim, uNear;
uniform vec4 uSpot[${NR * 2}]; uniform vec4 uReg[${NR}]; uniform vec4 uTa[${NT}], uTb[${NT}], uTc[${NT}];
varying vec3 vObj, vN, vW;
${NOISE} ${CELLULES}
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,s,0.,1.,0.,-s,0.,c); }
vec3 rampe(float x){
  vec3 c=mix(vec3(.05,.004,.001),vec3(.50,.070,.008),smoothstep(0.,.30,x));
  c=mix(c,vec3(1.02,.27,.035),smoothstep(.24,.54,x)); c=mix(c,vec3(1.45,.66,.14),smoothstep(.5,.78,x));
  return mix(c,vec3(2.3,1.65,.85),smoothstep(.76,1.15,x));
}
void main(){
  vec3 p=normalize(vObj), N=normalize(vN), V=normalize(cameraPosition-vW);
  float mu=max(dot(N,V),0.), PIX=max(length(fwidth(p)),1e-5), t=uTime;
  // Le plasma coule : la texture est emportée par un courant lent, en deux temps fondus l'un dans l'autre.
  vec3 v=textureLod(uTex,p.zxy,4.).rgb-vec3(.45,.55,.5); v-=p*dot(v,p);
  float a=fract(t*.021), b=fract(t*.021+.5), k=abs(a*2.-1.);
  vec4 T=mix(textureCube(uTex,p+v*(a-.5)*.16),textureCube(uTex,p+v*(b-.5)*.16),k);
  vec4 U=textureCube(uTex,rotY(2.1+t*.0016)*p.yzx); // une seconde nappe, indépendante
  float fil=T.r*.72+U.r*.28, mas=T.b*.6+U.b*.4;
  // Granulation vivante, de près seulement (elle disparaît quand elle devient plus fine que l'image).
  float gr=T.g, kg=1.-smoothstep(.12,.5,PIX*150.);
  if(kg>0.){ float g1=smoothstep(0.,.38,cells(p*150.+v*3.,t*1.3)); gr=mix(gr,g1,kg*.75); }
  float kf=1.-smoothstep(.12,.5,PIX*430.);
  if(kf>0.) gr=mix(gr,gr*.55+.45*smoothstep(0.,.4,cells(p*430.,t*2.)),kf*.8);
  float x=.02+pow(fil,1.25)*.78+(mas-.5)*.62+(gr-.5)*mix(.09,.30,kg);
  // Régions actives : plages brillantes, et fibrilles qui s'y resserrent.
  float plage=0.;
  for(int i=0;i<${NR};i++){ float d=distance(p,uReg[i].xyz); plage+=uReg[i].w*exp(-d*d*34.)*(.35+.9*fil+.25*gr); }
  x+=plage*.42;
  x-=T.a*.34*(1.-min(1.,plage*1.5)); // filaments froids
  // Taches : ombre presque noire, pénombre striée vers le centre.
  for(int i=0;i<${NR * 2};i++){
    float R=uSpot[i].w; if(R<.004) continue; vec3 e=p-uSpot[i].xyz; float d=length(e); if(d>R*3.2) continue;
    vec3 u=normalize(cross(uSpot[i].xyz,vec3(.13,1.,.07))), w=cross(uSpot[i].xyz,u); float an=atan(dot(e,w),dot(e,u));
    float q=d/R*(1.+.22*snoise(vec3(cos(an)*1.4,sin(an)*1.4,float(i)*3.7+t*.01))), st=snoise(vec3(cos(an)*9.,sin(an)*9.,q*.9-t*.05+float(i)))*.5+.5;
    st=mix(st,snoise(vec3(cos(an)*24.,sin(an)*24.,q*1.4-t*.08))*.5+.5,.5);
    float om=1.-smoothstep(.38,.56,q), pe=1.-smoothstep(.86,1.16,q+.16*(st-.5));
    x=mix(x,.20+.30*st+.10*q,pe*.88); x=mix(x,.015+.05*gr,om);
    x+=.16*smoothstep(1.1,1.3,q)*(1.-smoothstep(1.3,1.9,q))*gr;
  }
  // Pied des tempêtes : deux rubans incandescents qui s'écartent.
  float feu=0.;
  for(int i=0;i<${NT};i++){
    float I=uTc[i].y; if(I<.01) continue; vec3 D=uTa[i].xyz, A=uTb[i].xyz; float ph=uTa[i].w, S=uTb[i].w; if(dot(p,D)<.75) continue;
    float X=dot(p,A), Z=dot(p,cross(A,D)), ec=S*(.05+.13*sqrt(ph))*(.35+.65*sqrt(max(0.,1.-pow(X/(S*.37),2.)))), en=smoothstep(0.,.10,ph)*pow(1.-ph,1.6);
    float on=S*(.045*snoise(vec3(X*2.6/S,float(i)*7.+uTc[i].x,1.))+.010*snoise(vec3(X*9./S,sign(Z)*3.,t*.06))+.022*(fil-.5));
    float ru=exp(-pow((abs(Z+on)-ec)/(.010*S+.002),2.))*smoothstep(S*.40,S*.08,abs(X))*(.45+.9*gr);
    feu+=I*en*(ru*(1.2+1.3*fil)+.35*exp(-(X*X+Z*Z)/(S*S*.05)));
  }
  x+=feu*.5;
  // Bord : plus sombre et plus rouge (on y voit des couches plus hautes et plus froides), puis un liseré vif.
  float bord=pow(mu,.5); x*=mix(.42,1.,bord);
  vec3 c=rampe(x); c=mix(c,c*vec3(1.,.70,.45),(1.-bord)*.8);
  c+=vec3(1.0,.30,.06)*pow(1.-mu,5.)*.55*(.6+.8*fil); c+=vec3(1.5,.85,.34)*feu*.8;
  // De loin l'œil est ébloui : disque blanc doré, presque uni.
  vec3 loin=mix(vec3(1.,.70,.40),vec3(1.,.95,.86),clamp(.35+.5*bord+.2*(x-.5),0.,1.))*(.5+.5*bord);
  c=exp(mix(log(loin*(3.+uFlash)+.002),log(c*(1.+uFlash*.25)+.002),uNear)); // fondu en lumière : du blanc à l'or, puis à l'orange
  float l=dot(c,vec3(.3,.55,.15)); c=mix(c,vec3(.80,.80,1.05)*l*1.25,uCat*.5);
  gl_FragColor=vec4(c*uDim,100.); // opacité hors norme : la marque de l'étoile, lue par la passe des rayons
}`;

// ---------- Couronne et protubérances calmes, en volume ----------
const VOL_VS = /* glsl */`varying vec3 vP; varying vec3 vC;
void main(){ vP=position; vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const VOL_FS = /* glsl */`
precision highp sampler3D;
uniform sampler3D uB; uniform float uTime, uPas, uDim, uRs, uCat; uniform vec4 uReg[${NR}];
varying vec3 vP, vC;
const float RO=2.3;
vec2 n3(vec3 q){ return texture(uB,q).rg; }
void main(){
  vec3 ro=vC/uRs, rd=normalize(vP-vC); float b=dot(ro,rd), c=dot(ro,ro), q=b*b-c+RO*RO; if(q<0.) discard;
  float t0=max(0.,-b-sqrt(q)), t1=-b+sqrt(q), s=b*b-c+1.; bool disque=false;
  if(s>0.&&-b-sqrt(s)>0.){ t1=-b-sqrt(s); disque=true; }
  float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453), T=1., t=t0; vec3 col=vec3(0.);
  for(int i=0;i<${TACTILE ? 34 : 84};i++){
    vec3 p=ro+rd*t; float r=length(p), h=r-1.; float dt=(.010+.085*max(h,0.))*uPas; if(i==0){ t+=dt*jit; p=ro+rd*t; r=length(p); h=r-1.; }
    if(t>t1) break; dt=min(dt,t1-t+1e-3); vec3 d=p/r, em=vec3(0.); float ab=0.;
    // Couronne : grands jets, resserrés en s'éloignant, plus nourris au-dessus des régions actives.
    float ac=0.; for(int k=0;k<${NR};k++) ac+=uReg[k].w*smoothstep(.80,1.,dot(d,uReg[k].xyz));
    vec2 n1=n3(d*.62+vec3(uTime*.0012)), n2=n3(d*2.1+vec3(0.,uTime*.002,h*.05));
    float jet=pow(n1.r,2.)*2.2*(.4+.9*n2.g*n2.g)+ac*.55*n2.g, eq=.55+.45*(1.-d.y*d.y);
    float co=(exp(-h*9.5)*.58+exp(-h*2.9)*.17*jet)*(.35+jet)*eq*smoothstep(RO-1.,.7,h);
    em+=mix(vec3(1.0,.30,.065),vec3(.95,.56,.32),smoothstep(.02,.7,h))*co*(disque?.10:1.);
    // Protubérances calmes : des haies de plasma froid au ras de la surface, et la frange de spicules.
    if(h<.20){
      vec2 m=n3(d*1.55+vec3(4.)), n=n3(d*4.2+vec3(uTime*.004,h*1.7-uTime*.010,0.)), f=n3(d*9.+vec3(0.,h*4.-uTime*.02,uTime*.006));
      float pr=smoothstep(.60,.74,m.r)*smoothstep(.52,.90,n.g*.6+f.g*.45)*exp(-h*17.)*smoothstep(0.,.012,h);
      em+=mix(vec3(1.,.15,.028),vec3(1.5,.58,.17),f.g*f.g)*pr*15.; ab+=pr*2.6;
      em+=vec3(1.,.25,.05)*smoothstep(.45,.9,n3(d*22.+uTime*.01).g)*exp(-h*150.)*7.*(disque?.15:1.);
    }
    col+=T*em*dt; T*=exp(-ab*dt); if(T<.03) break; t+=dt;
  }
  col=mix(col,vec3(.8,.82,1.1)*dot(col,vec3(.4,.45,.15)),uCat*.45);
  gl_FragColor=vec4(col*uDim,(1.-T)*.92);
}`;

// ---------- Boucles magnétiques ----------
const BOUCLE_VS = /* glsl */`
attribute vec3 aSuiv; attribute vec4 aInfo; attribute float aCote; uniform float uTime, uPx, uRs; uniform float uE[${NR}]; uniform float uV[${NR}];
varying float vT, vS, vG, vE, vX, vA;
vec3 pose(vec3 q, float g, float s){ float r=length(q); q/=r; float h=(r-1.)*g; q+=.012*h*vec3(sin(uTime*.31+s*9.+q.y*7.),sin(uTime*.27+s*5.),cos(uTime*.23+s*7.)); return q*(1.+h)*uRs; }
void main(){
  int i=int(aInfo.w+.5); float e=uE[i], g=smoothstep(0.,1.,e)*.85+.15; vS=aInfo.y; vT=aInfo.x; vG=aInfo.z; vE=e; vX=aCote; vA=uV[i];
  vec4 A=modelViewMatrix*vec4(pose(position,g,vS),1.), B=modelViewMatrix*vec4(pose(aSuiv,g,vS),1.);
  vec3 t=normalize(B.xyz-A.xyz), n=normalize(cross(t,normalize(A.xyz))); float px=-A.z*uPx, w=max(uRs*.0021*(1.+vG),px*1.1); vE*=min(1.,uRs*.0021*(1.+vG)/w*1.6);
  A.xyz+=n*aCote*w; gl_Position=projectionMatrix*A;
}`;
const BOUCLE_FS = /* glsl */`
uniform float uTime, uDim, uCat; varying float vT, vS, vG, vE, vX, vA;
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
void main(){
  float pied=abs(vT*2.-1.), v=(vT<.5?vT:1.-vT); // la matière s'élève puis retombe vers les deux pieds
  float flux=n1(v*14.+uTime*(.35+.5*vS)+vS*50.), fin=n1(v*46.+uTime*(.9+vS)+vS*90.);
  float br=(.16+.95*flux*flux*flux+.30*fin*flux)*(.55+.9*pow(pied,4.))*(.45+.8*h1(vS*31.7+floor(uTime*.02+vS)));
  float prof=exp(-vX*vX*3.2); vec3 c=mix(vec3(1.,.20,.025),vec3(1.45,.68,.20),clamp(vG*.6+.5*flux,0.,1.)); c=mix(c,vec3(1.8,1.15,.5),vA*.6);
  c=mix(c,vec3(.8,.85,1.2)*c.g,uCat*.5);
  gl_FragColor=vec4(c*br*prof*vE*(.10+.90*vG)*(1.+1.6*vA)*uDim,1.);
}`;

// ---------- Tempêtes : de la vraie géométrie, ancrée sur l'étoile ----------
// Une corde de filaments torsadés, tenue par ses deux pieds, qui monte, se vrille, se rompt et part dans l'espace ;
// dessous, une arcade de boucles incandescentes relie les deux rubans de la surface.
// aB : place le long du filament (0 à 1), angle autour du tube, numéro de tempête, genre (0 corde, 1 arcade) ; aH : quatre hasards par filament.
const CORDE = /* glsl */`
uniform vec4 uTa[${NT}], uTb[${NT}], uTc[${NT}]; uniform float uTime, uPx, uRs;
const float PI=3.14159265;
vec3 gD, gA, gC; float gP, gS, gH, gR, gSd;
void tempete(int i){ gD=uTa[i].xyz; gP=uTa[i].w; gA=uTb[i].xyz; gS=uTb[i].w; gC=cross(gA,gD); gH=uTc[i].z; gSd=uTc[i].x; gR=smoothstep(.46,.80,gP); }
vec3 sol(float x, float y, float z){ return normalize(gD+gA*x+gC*z)*(1.+y); }
// L'axe de la corde : une arche en oméga, vrillée hors de son plan.
vec3 axe(float s){
  float t=PI*s, n=sin(t), k=smoothstep(.04,.5,gP);
  return sol(cos(t)*(gS*.24+gH*.42*n*n), gH*n, gS*(.10+.20*k)*sin(2.*t+.5*sin(gSd))*n+gS*.16*k*sin(gSd*3.)*n*n);
}
vec3 corde(float s, vec4 h, float ecart){
  float t=PI*s, n=sin(t); vec3 a=axe(s), T=normalize(axe(s+.004)-axe(s-.004)), N=normalize(cross(T,gC)), B=cross(T,N);
  float w=gS*(.012+(.045+.10*smoothstep(0.,.55,gP)+.20*gR*(.4+h.w))*n), f=(h.x+.035*sin(h.x*44.))*2.*PI+s*(5.+6.*smoothstep(0.,.5,gP))+uTime*.12;
  float q=(.25+.75*sqrt(h.y))*ecart; vec3 o=(N*cos(f)+B*sin(f))*w*q;
  // la matière ondule, puis se déchire quand la corde se rompt
  float v=gS*(.007+.055*gR)*n, u=s*(9.+7.*h.z)+h.w*20.; o+=v*(N*sin(u+uTime*.5)+B*cos(u*1.3-uTime*.4)+T*sin(u*.7+h.x*9.));
  return a+o+normalize(a)*gH*.30*gR*(h.z-.4)*n;
}
// Une boucle de l'arcade, à cheval sur les deux rubans.
vec3 arcade(float s, vec4 h){
  float t=PI*s, e=gS*(.05+.13*sqrt(gP))*(.80+.34*h.y), x=(h.x-.5)*.74*gS; e*=.35+.65*sqrt(max(0.,1.-pow(abs(h.x-.5)*2.,2.)))+.10*sin(h.x*23.+gSd);
  return sol(x+cos(t)*e*.45+.012*gS*sin(h.z*30.+uTime*.3)*sin(t), e*(1.0+.5*h.w)*sin(t), cos(t)*e);
}`;
const TEMPETE_VS = /* glsl */`
attribute vec4 aB, aH; varying vec3 vN, vV; varying vec4 vI; varying vec2 vK; ${CORDE}
vec3 fil(float s){ return aB.w>.5?arcade(s,aH):corde(s,aH,1.); }
void main(){
  int i=int(aB.z+.5); tempete(i); float I=uTc[i].y, s=aB.x; if(I<.01||gP<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float s0=clamp(s,.002,.998); vec3 p=fil(s0), T=normalize(fil(s0+.002)-fil(s0-.002)), N=normalize(cross(T,gC+gA*.31)), B=cross(T,N), n=N*cos(aB.y)+B*sin(aB.y);
  vec4 c=modelViewMatrix*vec4(p*uRs,1.); float px=-c.z*uPx/uRs, r=gS*(aB.w>.5?.0010+.0016*aH.z:.0009+.0042*aH.z*aH.z*aH.z*(.4+.6*sin(PI*s))), re=max(r,px*.75);
  vN=normalMatrix*n; vV=-(modelViewMatrix*vec4((p+n*re)*uRs,1.)).xyz; vK=vec2(r/re,aH.y);
  // face de la corde tournée vers nous : plus vive ; le dos s'assombrit, l'épaisseur se lit
  vec3 ex=aB.w>.5?normalize(p):normalize(p-axe(s0)+1e-5); vI=vec4(s,I,aB.w,.5+.5*dot(normalize(normalMatrix*ex),normalize(vV)));
  gl_Position=projectionMatrix*modelViewMatrix*vec4((p+n*re)*uRs,1.); vSd=aH.x*37.+aH.w*11.; vP=gP; vR=gR;
}`.replace('varying vec2 vK;', 'varying vec2 vK; varying float vSd, vP, vR;');
const TEMPETE_FS = /* glsl */`
uniform float uTime, uDim, uCat; varying vec3 vN, vV; varying vec4 vI; varying vec2 vK; varying float vSd, vP, vR;
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
void main(){
  float s=vI.x, n=sin(3.14159*s), face=max(0.,dot(normalize(vN),normalize(vV))), pied=min(s,1.-s); vec3 c; float a;
  if(vI.z>.5){ // arcade : très chaude à la naissance, elle refroidit en se vidant
    float fl=n1(s*9.+vSd-uTime*.25)*.6+n1(pied*34.+vSd*2.+uTime*.9)*.4, en=smoothstep(.10+.10*vK.y,.24+.16*vK.y,vP)*(1.-smoothstep(.70,1.,vP)), ch=1.-smoothstep(.25,.95,vP);
    c=mix(vec3(1.,.20,.025),vec3(1.9,1.10,.42),clamp(ch*.8+fl*.45-.15,0.,1.))*(.30+1.0*fl); a=en*smoothstep(.12,.62,fl)*.62;
  } else {
    float g=n1(s*11.+vSd+uTime*.10)*.55+n1(s*37.-uTime*.35+vSd*3.)*.45, tr=smoothstep(.22,.62,g+.18*(1.-vR));
    float ch=clamp((1.-vK.y)*.75+.7*exp(-vP*7.)+.45*exp(-pied*22.)*(1.-vR),0.,1.);
    c=mix(vec3(.70,.045,.006),vec3(1.05,.22,.025),smoothstep(.05,.6,ch)); c=mix(c,vec3(1.6,.66,.16),smoothstep(.62,1.15,ch))*(.45+1.1*g);
    float jambe=mix(1.,smoothstep(.30,.85,n+.35*(n1(s*8.+vSd)-.5)),vR); // rompue, la corde quitte ses pieds
    a=tr*smoothstep(0.,.05,vP)*jambe*(1.-smoothstep(.72,1.,vP))*.62; c*=1.-.45*vR;
  }
  a*=vI.y*vK.x*smoothstep(0.,.75,face); c*=.30+.95*vI.w;
  c=mix(c,vec3(.8,.85,1.2)*c.g,uCat*.5);
  gl_FragColor=vec4(c*a*1.1*uDim,a*.5);
}`;
// Grains de plasma : ils coulent le long de la corde et retombent en pluie sur l'arcade.
const GRAIN_VS = /* glsl */`
attribute vec4 aH; attribute vec3 aM; varying vec4 vC; ${CORDE}
void main(){
  int i=int(aM.x+.5); tempete(i); float I=uTc[i].y; if(I<.01||gP<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  bool arc=aM.z>.78; float v=fract(aM.y+uTime*(.010+.022*aH.z)), s=arc?(aH.y<.5?.5-.48*v*v:.5+.48*v*v):mix(v,1.-v,step(.5,aH.w)), n=sin(PI*s);
  vec3 p=arc?arcade(s,aH.zwxy):corde(clamp(s,.004,.996),aH,1.0+.9*aH.z*aH.z); vec4 m=modelViewMatrix*vec4(p*uRs,1.); gl_Position=projectionMatrix*m;
  float a=arc?smoothstep(.2,.4,gP)*(1.-smoothstep(.75,1.,gP)):smoothstep(.02,.10,gP)*(1.-smoothstep(.75,1.,gP))*mix(1.,smoothstep(.35,.8,n),gR), k=1.-aH.y;
  float r=uRs*gS*.0036*(.35+aH.x)/(-m.z*uPx); gl_PointSize=clamp(r,1.4,5.); a*=min(1.,r*r/1.96);
  vC=vec4(mix(vec3(1.,.14,.018),vec3(1.7,.80,.24),k*k),a*I*.55);
}`;
const GRAIN_FS = /* glsl */`uniform float uDim; varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb*vC.a*smoothstep(1.,.2,d)*uDim,1.); }`;

// ---------- Gerbes : gouttes de plasma projetées par les tempêtes, qui retombent ----------
const GOUTTE_VS = /* glsl */`
attribute vec4 aG; attribute float aI; uniform vec4 uTa[${NT}], uTb[${NT}], uTc[${NT}]; uniform float uPx, uRs; varying float vL;
void main(){
  int i=int(aI+.5); vec3 D=uTa[i].xyz, A=uTb[i].xyz, C=cross(A,D); float ph=uTa[i].w, S=uTb[i].w, u=(ph-.10-aG.w*.30)/(.38+.25*aG.z);
  float an=aG.x*6.2831, o=.12+.42*aG.y; vec3 v=normalize(D+(A*cos(an)+C*sin(an))*o); float h=S*(1.5+1.5*aG.z)*u*(1.-u)*1.25;
  vec3 p=normalize(D+A*(aG.y-.5)*S*.5+C*(aG.x-.5)*S*.12+(v-D)*u*S*1.1)*(1.+h);
  vL=(u>0.&&u<1.&&uTc[i].y>.01)?smoothstep(0.,.08,u)*(1.-u*.75)*uTc[i].y:0.;
  vec4 m=modelViewMatrix*vec4(p*uRs,1.); gl_Position=vL>0.?projectionMatrix*m:vec4(2.,2.,2.,1.); float r=uRs*.0035*(.4+aG.z)/(-m.z*uPx); gl_PointSize=clamp(r,1.3,7.); vL*=min(1.,r*r/1.69);
}`;
const GOUTTE_FS = /* glsl */`uniform float uDim; varying float vL; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(1.1,.25,.04),vec3(1.8,1.,.4),vL)*exp(-d*d*4.)*vL*1.3*uDim,1.); }`;

// Repère local d'une direction : est, nord.
const E1 = new THREE.Vector3(), E2 = new THREE.Vector3(), HAUT = new THREE.Vector3(0, 1, 0), VX = new THREE.Vector3(), VY = new THREE.Vector3(), VZ = new THREE.Vector3(), MI = new THREE.Matrix4();
const repere = (d) => { E1.crossVectors(HAUT, d).normalize(); E2.crossVectors(d, E1); };

export class Soleil {
  constructor(renderer, R) {
    this.R = R; this.t = 0; this.evts = []; this.pres = 0;
    const v4 = (n) => [...Array(n)].map(() => new THREE.Vector4(0, 1, 0, 0));
    const U = this.U = { uTime: { value: 0 }, uDim: { value: 1 }, uCat: { value: 0 }, uRs: { value: R }, uPx: { value: 0.001 }, uReg: { value: v4(NR) }, uSpot: { value: v4(NR * 2) }, uTa: { value: v4(NT) }, uTb: { value: v4(NT) }, uTc: { value: v4(NT) }, uE: { value: new Array(NR).fill(0) }, uV: { value: new Array(NR).fill(0) } };
    this.surface = new THREE.ShaderMaterial({ vertexShader: BODY_VS, fragmentShader: SURFACE_FS, uniforms: { ...U, uDim: { value: 1 }, uTex: { value: cuire(renderer) }, uFlash: { value: 0 }, uNear: { value: 0 } } });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 160), this.surface);
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.volume = new THREE.Mesh(new THREE.SphereGeometry(R * 2.32, 64, 40), new THREE.ShaderMaterial({ vertexShader: VOL_VS, fragmentShader: VOL_FS, uniforms: { ...U, uB: { value: bruit3d() }, uPas: { value: this.pas = TACTILE ? 2.1 : 1 } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.volume.renderOrder = 2; this.volume.frustumCulled = false; this.mesh.add(this.volume);
    // Boucles : un ruban par ligne de champ.
    const n = NR * L_N * L_P * 2, g = this.gb = new THREE.BufferGeometry(), idx = [];
    for (const [k, s] of [['position', 3], ['aSuiv', 3], ['aInfo', 4], ['aCote', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    for (let l = 0; l < NR * L_N; l++) for (let p = 0; p < L_P - 1; p++) { const o = (l * L_P + p) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setIndex(idx);
    this.boucles = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: BOUCLE_VS, fragmentShader: BOUCLE_FS, uniforms: U, side: THREE.DoubleSide, ...add })); this.boucles.frustumCulled = false; this.boucles.renderOrder = 3; this.mesh.add(this.boucles);
    const ng = (TACTILE ? 90 : 260) * NT, gg = new THREE.BufferGeometry(), a = new Float32Array(ng * 4).map(() => Math.random()), ai = new Float32Array(ng).map((_, i) => i % NT);
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ng * 3), 3)); gg.setAttribute('aG', new THREE.BufferAttribute(a, 4)); gg.setAttribute('aI', new THREE.BufferAttribute(ai, 1));
    this.gouttes = new THREE.Points(gg, new THREE.ShaderMaterial({ vertexShader: GOUTTE_VS, fragmentShader: GOUTTE_FS, uniforms: U, ...add })); this.gouttes.frustumCulled = false; this.gouttes.renderOrder = 4; this.mesh.add(this.gouttes);
    // Filaments des tempêtes : de vrais tubes, posés par la carte graphique le long de leur courbe.
    {
      const NC = TACTILE ? 50 : 210, NA = TACTILE ? 22 : 80, SG = TACTILE ? 36 : 64, CO = 4, B = [], H = [], ix = [];
      for (let i = 0; i < NT; i++) for (let f = 0; f < NC + NA; f++) {
        const h = [Math.random(), Math.random(), Math.random(), Math.random()], o = B.length / 4;
        for (let a = 0; a <= SG; a++) for (let c = 0; c < CO; c++) { B.push(a / SG, (c / CO) * TAU, i, f < NC ? 0 : 1); H.push(...h); }
        for (let a = 0; a < SG; a++) for (let c = 0; c < CO; c++) { const u = o + a * CO + c, v = o + a * CO + ((c + 1) % CO); ix.push(u, v, u + CO, v, v + CO, u + CO); }
      }
      const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.BufferAttribute(new Float32Array((B.length / 4) * 3), 3)); gt.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(B), 4)); gt.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(H), 4)); gt.setIndex(ix);
      this.cordes = new THREE.Mesh(gt, new THREE.ShaderMaterial({ vertexShader: TEMPETE_VS, fragmentShader: TEMPETE_FS, uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      const n = (TACTILE ? 2000 : 16000) * NT, gp = new THREE.BufferGeometry(), m = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.set([i % NT, Math.random(), Math.random()], i * 3);
      gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); gp.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(n * 4).map(() => Math.random()), 4)); gp.setAttribute('aM', new THREE.BufferAttribute(m, 3));
      this.grains = new THREE.Points(gp, new THREE.ShaderMaterial({ vertexShader: GRAIN_VS, fragmentShader: GRAIN_FS, uniforms: U, ...add }));
      for (const [o, k] of [[this.cordes, 3], [this.grains, 4]]) { o.frustumCulled = false; o.renderOrder = k; this.mesh.add(o); }
    }
    this.regions = []; for (let i = 0; i < NR; i++) { this.regions.push({}); this.naitre(i, rnd(0.15, 0.7)); }
    this.tempetes = [...Array(NT)].map((_, i) => ({ on: false, attente: i * 5 + 1, dir: new THREE.Vector3(0, 1, 0), axe: new THREE.Vector3(1, 0, 0), taille: 0.95 }));
  }
  // Une région active naît à un nouvel endroit, dans les bandes de latitude des vraies taches.
  naitre(i, age = 0) {
    const r = this.regions[i]; r.dur = rnd(90, 190); r.age = age * r.dur; r.f = rnd(0.55, 1);
    for (let e = 0; e < 14; e++) { // pas trop près d'une autre
      const la = (Math.random() < 0.5 ? -1 : 1) * rnd(0.12, 0.55), lo = rnd(0, TAU); r.dir = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
      if (!this.regions.some((q, j) => j !== i && q.dir && q.dir.distanceTo(r.dir) < 0.62)) break;
    }
    repere(r.dir); const ti = rnd(-0.5, 0.5), ec = rnd(0.055, 0.10) * (0.6 + 0.6 * r.f);
    r.axe = E1.clone().multiplyScalar(Math.cos(ti)).addScaledVector(E2, Math.sin(ti)); const c = new THREE.Vector3().crossVectors(r.dir, r.axe);
    r.t1 = r.dir.clone().addScaledVector(r.axe, ec).normalize(); r.t2 = r.dir.clone().addScaledVector(r.axe, -ec * 1.1).normalize(); r.r1 = rnd(0.032, 0.05) * r.f; r.r2 = r.r1 * rnd(0.45, 0.85);
    // Champ magnétique de charges enterrées sous les taches : les boucles en suivent les vraies lignes.
    const Q = [[ec, 0, -0.035, 1], [-ec * 1.1, 0, -0.035, -1]]; for (let k = 0; k < 4; k++) Q.push([rnd(-1.9, 1.9) * ec, rnd(-1.3, 1.3) * ec, -0.03, rnd(0.1, 0.32) * (k % 2 ? 1 : -1)]);
    const B = (x, y, z, o) => { let a = 0, b = 0, d = 0; for (const q of Q) { const X = x - q[0], Y = y - q[1], Z = z - q[2], s = q[3] / Math.pow(X * X + Y * Y + Z * Z, 1.5); a += X * s; b += Y * s; d += Z * s; } const m = Math.hypot(a, b, d) || 1; o[0] = a / m; o[1] = b / m; o[2] = d / m; };
    const pos = this.gb.attributes.position.array, sui = this.gb.attributes.aSuiv.array, inf = this.gb.attributes.aInfo.array, cot = this.gb.attributes.aCote.array, o = [0, 0, 0];
    const monde = (q, out) => out.copy(r.dir).addScaledVector(r.axe, q[0]).addScaledVector(c, q[1]).normalize().multiplyScalar(1 + q[2]);
    for (let l = 0; l < L_N; l++) {
      let L = null;
      for (let e = 0; e < 8; e++) { // ligne fermée qui retombe sur l'étoile, sinon on en essaie une autre
        const an = rnd(0, TAU), ra = 0.012 + Math.sqrt(Math.random()) * 0.075; let x = ec + Math.cos(an) * ra, y = Math.sin(an) * ra, z = 0.0005; const s = 0.006; L = [[x, y, z]];
        for (let k = 0; k < 420; k++) { B(x, y, z, o); x += o[0] * s; y += o[1] * s; z += o[2] * s; if (z < 0) { z = 0; L.push([x, y, z]); break; } L.push([x, y, z]); }
        if (L.length > 12 && L[L.length - 1][2] === 0) break;
      }
      let hm = 0; for (const q of L) hm = Math.max(hm, q[2]); const sd = Math.random(), ch = Math.max(0, 1 - hm / 0.34) * rnd(0.7, 1), P = []; for (let p = 0; p <= L_P; p++) { const k = Math.min(L.length - 1, (p / (L_P - 1)) * (L.length - 1)), a = Math.floor(k), b = Math.min(L.length - 1, a + 1), f = k - a; P.push(monde([0, 1, 2].map((q) => L[a][q] + (L[b][q] - L[a][q]) * f), new THREE.Vector3())); }
      P[L_P] = P[L_P - 1].clone().multiplyScalar(2).sub(P[L_P - 2]);
      for (let p = 0; p < L_P; p++) for (let s = 0; s < 2; s++) { const v = ((i * L_N + l) * L_P + p) * 2 + s; P[p].toArray(pos, v * 3); P[p + 1].toArray(sui, v * 3); inf.set([p / (L_P - 1), sd, ch, i], v * 4); cot[v] = s ? 1 : -1; }
    }
    for (const k of ['position', 'aSuiv', 'aInfo', 'aCote']) { const at = this.gb.attributes[k], q = L_N * L_P * 2 * at.itemSize; at.addUpdateRange(i * q, q); at.needsUpdate = true; }
  }
  // cam : caméra (monde) ; pres : 0 à 1, l'étoile est filtrée et montrée en détail ; jeu : { p, k, dir | n } l'éruption du jeu.
  update(dt, time, { cam, H, pres, detail, cat, dim, dimSurface, flash, jeu }) {
    this.t += dt; const U = this.U; U.uTime.value = this.t; U.uDim.value = dim; U.uCat.value = cat; U.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / Math.max(1, H);
    const S = this.surface.uniforms; S.uDim.value = dimSurface; S.uFlash.value = flash; S.uNear.value = pres;
    // Finesse du volume : si l'image ralentit, on avance à plus grands pas ; elle remonte quand il y a de la marge.
    if (detail && dt > 0) { this.moy = (this.moy || 0.0167) * 0.96 + Math.min(0.05, dt) * 0.04; this.pas = Math.min(3, Math.max(TACTILE ? 1.8 : 1, this.pas + dt * (this.moy > 0.0188 ? 0.35 : this.moy < 0.0172 ? -0.03 : 0))); this.volume.material.uniforms.uPas.value = this.pas; }
    this.mesh.rotation.y = this.t * 0.006; this.volume.visible = this.boucles.visible = this.gouttes.visible = detail;
    this.cordes.visible = this.grains.visible = detail || !!jeu; // sur la carte, l'éruption du jeu se voit aussi
    this.mesh.updateMatrixWorld(); MI.copy(this.mesh.matrixWorld).invert(); const oeil = VX.copy(cam.position).applyMatrix4(MI).normalize();
    for (let i = 0; i < NR; i++) {
      const r = this.regions[i]; r.age += dt; if (r.age >= r.dur) this.naitre(i);
      const a = r.age / r.dur, e = lisse(0, 0.16, a) * (1 - lisse(0.82, 1, a)); U.uReg.value[i].set(r.dir.x, r.dir.y, r.dir.z, e * r.f); U.uE.value[i] = e; U.uV.value[i] *= Math.exp(-dt * 0.5);
      U.uSpot.value[i * 2].set(r.t1.x, r.t1.y, r.t1.z, r.r1 * e); U.uSpot.value[i * 2 + 1].set(r.t2.x, r.t2.y, r.t2.z, r.r2 * e);
    }
    // Tempêtes ordinaires : elles partent d'une région active, de préférence près du bord visible.
    let eclat = 0;
    this.tempetes.forEach((T, i) => {
      const jx = i === NT - 1;
      if (jx) {
        const on = !!(jeu && jeu.k > 0);
        if (on && !T.on) { // l'éruption du jeu naît près du bord visible, puis reste fixée à l'étoile
          const q = cam.quaternion, R0 = VY.set(1, 0, 0).applyQuaternion(q).multiplyScalar(Math.cos(jeu.a)).add(VZ.set(0, 1, 0).applyQuaternion(q).multiplyScalar(Math.sin(jeu.a)));
          T.dir.copy(R0).transformDirection(MI).addScaledVector(oeil, 0.38).normalize(); T.axe.crossVectors(T.dir, oeil).normalize(); T.axe.applyAxisAngle(T.dir, rnd(-0.7, 0.7));
          T.taille = 0.95; T.gr = Math.random() * 10; this.evts.push('flare');
        }
        T.on = on; T.p = on ? Math.min(0.999, jeu.p) : 0; T.f = on ? 1.25 * jeu.k : 0;
      } else if (T.on) { T.p += dt / T.dur; if (!T.son && T.p > 0.08) { T.son = true; this.evts.push('flare'); } if (T.p >= 1) { T.on = false; T.attente = rnd(3, 9); T.f = 0; } }
      else if ((T.attente -= dt) <= 0) {
        const c = this.regions.map((r, j) => [r, j, r.age / r.dur]).filter(([r, j, a]) => a > 0.12 && a < 0.8 && !this.tempetes.some((q) => q.on && q.reg === j)); if (!c.length) { T.attente = 2; return; }
        c.sort((a, b) => Math.abs(a[0].dir.dot(oeil) - 0.12) - Math.abs(b[0].dir.dot(oeil) - 0.12)); const [r, j] = c[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * c.length)];
        Object.assign(T, { on: true, son: false, p: 0, f: 1, reg: j, dur: rnd(20, 32), taille: rnd(0.34, 0.68), gr: Math.random() * 10 }); T.dir.copy(r.dir); T.axe.copy(r.axe).applyAxisAngle(r.dir, rnd(-0.5, 0.5)); U.uV.value[j] = 1;
      }
      U.uTa.value[i].set(T.dir.x, T.dir.y, T.dir.z, T.p || 0); U.uTb.value[i].set(T.axe.x, T.axe.y, T.axe.z, T.taille || 0.5); T.h = (T.taille || 0.5) * (0.05 + 0.80 * lisse(0, 0.55, T.p || 0) + 1.5 * Math.pow(Math.max(0, (T.p || 0) - 0.45), 1.3));
      U.uTc.value[i].set(T.gr || 0, T.on ? T.f : 0, T.h, 0);
      if (T.on) eclat += T.f * T.taille * lisse(0, 0.08, T.p) * Math.pow(1 - T.p, 2.5);
    });
    this.eclat = eclat; // la lumière donnée par les tempêtes
  }
  // Le sommet de l'éruption du jeu, dans le monde : c'est là qu'on clique.
  sommet(out) { const T = this.tempetes[NT - 1]; return T.on ? out.copy(T.dir).multiplyScalar(this.R * (1 + T.h * 0.85)).applyMatrix4(this.mesh.matrixWorld) : null; }
  sons() { const e = this.evts; this.evts = []; return e; }
}

// ---------- Rayons de lumière : le disque de l'étoile, coupé par ce qui passe devant (tuiles, sondes, stations) ----------
export const RAYONS = {
  uniforms: { tDiffuse: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uRd: { value: 0 }, uK: { value: 0 }, uAsp: { value: 1 }, uCol: { value: new THREE.Color(1, 0.46, 0.17) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform vec2 uC; uniform float uRd, uK, uAsp; uniform vec3 uCol; varying vec2 vUv;
    void main(){
      vec4 c=texture2D(tDiffuse,vUv);
      if(uK>.001){
        vec2 a=vec2(uAsp,1.); float d=length((vUv-uC)*a), s=0.; const int N=${TACTILE ? 18 : 44};
        // on remonte vers l'étoile, et on ne compte que la traversée du disque
        vec2 dir=(uC-vUv); float L=max(d,1e-4), k0=max(0.,(d-uRd)/L), k1=min(1.,(d+uRd*.6)/L);
        float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        for(int i=0;i<N;i++){ float k=mix(k0,k1,(float(i)+j)/float(N)); vec2 u=vUv+dir*k; float q=step(5.,texture2D(tDiffuse,clamp(u,.001,.999)).a); s+=q; }
        s/=float(N); float x=max(0.,d/uRd-1.);
        float nu=1.-smoothstep(2.,8.,c.a); // le disque nu reste net
        c.rgb+=uCol*s*uK*exp(-x*1.5)*nu;
      }
      gl_FragColor=vec4(c.rgb,1.);
    }`,
};
