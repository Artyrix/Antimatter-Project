// Les astres : sols rocheux et glacés cuits en haute définition, géantes gazeuses calculées comme un fluide,
// atmosphères à diffusion réelle, anneaux. Tout est éclairé dans le repère de l'astre (rayon 1) : net même très loin de l'origine.
import * as THREE from 'three';
import { NOISE } from './shaders.js';
import { TACTILE } from './modeles3d.js';

const N_BASES = 9; // bases de recherche au sol
const V = (...a) => new THREE.Vector3(...a);

// ---------- Cuisson dans un cube ----------
const CUBE_VS = 'varying vec3 vObj; void main(){ vObj=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
function cuire(renderer, frag, uniforms, defines, n, demi = false) {
  const rt = new THREE.WebGLCubeRenderTarget(n, { type: demi ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  rt.texture.colorSpace = THREE.NoColorSpace; rt.texture.anisotropy = 4;
  const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ vertexShader: CUBE_VS, fragmentShader: frag, uniforms, defines, side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false }));
  s.add(m); new THREE.CubeCamera(1, 20, rt).update(renderer, s); m.geometry.dispose(); m.material.dispose();
  return rt.texture;
}

// ---------- Sols ----------
const OUTILS = /* glsl */`
vec3 h33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// Cratères de tous âges : cuvette, fond plat pour les grands, rebord, éjectas ; les vieux sont usés, les jeunes ont des rayons clairs.
float gTon=0.;
float crat(vec3 p, float sc, float garde, float plat, float dec, inout float clair){
  vec3 q=p*sc+dec, i=floor(q), f=fract(q); float h=0.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z), o=h33(i+g); if(o.z>garde) continue; vec3 a=h33(i+g+71.3), e=g+a-f; float l=length(e); if(l>1.) continue;
    float r=.09+.34*o.y*o.y, d=l/r*(1.+.10*snoise(normalize(e)*2.2+o*40.)); if(d>1./r) continue;
    float age=o.x, am=mix(.22,1.,age);
    float cuv=d<1.?max(d*d-1.,-plat):0., bord=.30*exp(-pow((d-1.)/.20,2.)), ej=.10*exp(-max(d-1.,0.)*2.2)*step(1.,d), pic=r>.26?.25*exp(-d*d*26.):0.;
    h+=(cuv+bord+ej+pic)*r/sc*am*.62;
    gTon+=(bord*1.5+cuv*.45)*am*r*2.2;
    if(age>.90){ vec3 n=normalize(e-normalize(p)*dot(e,normalize(p))); float ra=pow(.5+.5*snoise(n*5.+o*30.),3.)*1.6+.25; clair=max(clair,(age-.90)*10.*mix(1.,ra,smoothstep(.9,1.8,d))*exp(-max(0.,d-.9)*.42)*(1.-smoothstep(.55,1.,l))); }
  }
  return h;
}
float ligne(float v, float w){ return 1.-smoothstep(w*.35,w,abs(v)); }`;
const SOL = /* glsl */`
uniform float uSeed; uniform vec3 uC1, uC2; varying vec3 vObj; ${NOISE} ${OUTILS}
// Hauteur (en rayons de l'astre), couleur et masque (chaleur).
float sol(vec3 p, out vec3 alb, out float msk){
  float s=uSeed, clair=0., h=0.; msk=0.; gTon=0.;
  vec3 w=vec3(fbm(p*1.7+s,4),fbm(p*1.7+s+11.,4),fbm(p*1.7+s+23.,4));
#if TYPE==1 || TYPE==2
  float m0=fbm(p*1.05+w*.55+s+4.,5)+.05*fbm(p*11.+s,4), mer=smoothstep(.02,.30,m0);
  float usure=1.-mer*.86;
  h+=crat(p,2.1,.55,.36,s,clair)*.55*mix(1.,.35,mer)+crat(p,4.6,.62,.50,s*1.3,clair)*.8*usure+crat(p,10.,.62,.70,s*1.7,clair)*usure+crat(p,23.,.60,.95,s*2.1,clair)*mix(1.,.30,mer)+crat(p,54.,.55,1.,s*2.7,clair)*mix(1.,.45,mer)+crat(p,130.,.50,1.,s*3.3,clair)*mix(1.,.6,mer);
  float haut=ridged(p*3.1+w*.6+s,8); h+=(haut-.45)*.010*(1.-mer)+fbm(p*34.+s,6)*.0016; h-=mer*.006;
  h+=mer*.0007*ligne(snoise(p*5.+w*2.+s),.16); // rides des mers
  alb=mix(uC2*(.80+.34*(fbm(p*5.+w+s,6)*.5+.5)),uC1*(.85+.35*(fbm(p*3.2+w*1.4+s+9.,6)*.5+.5)),mer*.92);
  alb*=mix(vec3(1.05,1.,.93),vec3(.95,.99,1.07),smoothstep(-.3,.3,fbm(p*1.8+s+31.,4)));
  alb*=.90+.20*(fbm(p*60.+s,4)*.5+.5); alb*=clamp(1.+gTon*mix(1.,.5,mer),.62,1.35); alb=mix(alb,min(uC2*1.9,vec3(.62)),clamp(clair,0.,1.)*.62);
#if TYPE==2
  // Monde ardent : les plaines basses sont des lacs de lave sous une croûte qui se fend.
  float bas=smoothstep(.02,.13,m0+.02*w.x), pl=ligne(snoise(p*7.+w*2.2+s),.10)+.8*ligne(snoise(p*16.+w*3.+s*1.3),.12)+.6*ligne(snoise(p*37.+w*5.+s*1.7),.14)+.4*ligne(snoise(p*90.+s*2.3),.18);
  float cou=smoothstep(.12,.42,fbm(p*2.6+w*1.5+s+50.,6)); msk=clamp(bas*(pl*(.30+.9*cou)+cou*cou*.25)+ligne(snoise(p*3.2+w*1.6+s+5.),.012)*.7*(1.-bas),0.,1.);
  alb=mix(alb,vec3(.028,.022,.020)*(1.+.8*fbm(p*20.+s,4)),bas*.90); h-=msk*.0016;
#endif
#elif TYPE==3
  // Monde de rouille : plateaux cratérisés au sud, plaines au nord, volcans en bouclier, un long canyon, calottes.
  float nord=smoothstep(-.12,.22,p.y+.35*fbm(p*1.3+s,5)), us=1.-.75*nord;
  h+=(fbm(p*1.6+w*.5+s,7))*.012-nord*.007+(ridged(p*3.4+w*.5+s,8)-.4)*.0048*(1.-nord*.6);
  h+=crat(p,2.4,.42,.38,s,clair)*.55*us+crat(p,6.,.42,.5,s*1.3,clair)*.75*us+crat(p,15.,.40,.7,s*1.9,clair)*.8*us+crat(p,38.,.40,.9,s*2.3,clair)*.7+crat(p,95.,.36,1.,s*2.9,clair)*.6;
  float vol=0.; for(int i=0;i<4;i++){ vec3 c=normalize(i==0?vec3(-.75,.34,.56):i==1?vec3(-.42,.10,.90):i==2?vec3(-.30,.26,.92):vec3(-.52,-.06,.85)); float R=i==0?.21:.10, d=distance(p,c)*(1.+.08*snoise(p*9.+s))/R; float k=pow(max(0.,1.-d),1.25); vol=max(vol,smoothstep(1.,.7,d)); h+=R*.115*k-R*.030*smoothstep(.15,.10,d)+R*.004*snoise(vec3(p*60.))*k; }
  vec3 cn=normalize(vec3(.22,.97,.10)); float lo=dot(p,normalize(cross(cn,vec3(0.,0.,1.)))), cy=dot(p,cn)+.05+.035*fbm(p*6.+s,5)+.018*sin(lo*13.), cl=smoothstep(.78,.50,abs(lo))*step(0.,p.z);
  float cw=.034*(1.+.6*snoise(p*4.+s)), cd=abs(cy)/cw, can=cl*(1.-smoothstep(.45,1.15,cd+.30*fbm(p*32.+s,5))); h-=can*.016*(1.+.12*floor(can*5.)/5.);
  float bas=smoothstep(.02,.24,fbm(p*1.5+w*.9+s+17.,6)+.10*fbm(p*14.+w*3.+s,4)), trai=fbm(vec3(p.x*7.,p.y*42.,p.z*7.)+w*2.5+s,5);
  alb=mix(vec3(.52,.215,.085),vec3(.62,.325,.155),smoothstep(-.3,.4,fbm(p*2.4+w+s+3.,6))); alb=mix(alb,vec3(.125,.062,.042),bas*.80*(1.-nord*.35)); alb*=.90+.22*trai;
  alb=mix(alb,vec3(.66,.42,.24),vol*.45); float str=.5+.5*sin(can*34.+snoise(p*22.)*1.5); alb=mix(alb,mix(vec3(.30,.115,.055),vec3(.58,.30,.16),str),can*.75);
  alb=mix(alb,vec3(.70,.46,.28),clamp(clair,0.,1.)*.25); alb*=.88+.24*(fbm(p*48.+s,5)*.5+.5); alb*=clamp(1.+gTon*.7*us,.7,1.25);
  float an=atan(p.z,p.x), la=abs(p.y), sp=sin(an*3.*sign(p.y)+la*150.+4.*w.x), cal=smoothstep(.945,.957,la+.022*w.y*2.+.0035*sp*smoothstep(.95,.98,la)+(p.y<0.?-.012:0.));
  alb=mix(alb,vec3(.72,.74,.76)*(.93+.07*sp),cal); h+=cal*(.0035+.0007*sp); alb=mix(alb,vec3(.60,.50,.44),smoothstep(.90,.955,la+.05*w.y)*.45*(1.-cal));
#elif TYPE==4
  // Monde de glace : croûte lisse, longues fractures à double crête teintées de sels, terrains chaotiques.
  float teint=0., net=0.; h+=fbm(p*2.2+w+s,7)*.0028;
  for(int i=0;i<20;i++){ vec3 r=h33(vec3(float(i)*7.3+s,s*3.1,float(i)*1.7)); vec3 a=normalize(r*2.-1.); float l=.0028+.0085*r.x*r.y, v=dot(p,a)+(r.z-.5)*1.1+.055*fbm(p*2.6+float(i)*3.+s,4)+.0025*snoise(p*30.+s), d=abs(v)/l, au=smoothstep(-.1,.45,fbm(p*1.7+float(i)*9.,3)+.25);
    h+=au*l*.30*(exp(-pow((d-.75)/.38,2.))-.75*exp(-d*d*9.)); teint=max(teint,au*(.85*(1.-smoothstep(.2,1.25,d))+.28*exp(-d*.7))); }
  for(int k=0;k<4;k++){ float f=6.*pow(2.35,float(k)), v=snoise(p*f+w*(2.+float(k))+s*float(k+2)), l=.075+.02*float(k); net+=ligne(v,l)*(.55-.09*float(k)); h+=(exp(-pow((abs(v)-l)/(l*.6),2.))-.8*exp(-v*v/(l*l*.25)))*.0016/pow(1.9,float(k)); }
  float ch=smoothstep(.16,.42,fbm(p*2.1+w*.8+s+21.,6)); h+=ch*(ridged(p*34.+s,4)-.5)*.0030; h+=crat(p,5.,.10,.35,s,clair)*.35+crat(p,24.,.12,.7,s*1.7,clair)*.5+fbm(p*70.+s,4)*.00045;
  alb=mix(uC1,uC2,smoothstep(-.35,.45,fbm(p*1.5+w*1.2+s+5.,6))); alb=mix(alb,vec3(.33,.205,.135),clamp(teint*.72+net*.30,0.,.85)); alb=mix(alb,vec3(.40,.29,.215)*(.8+.4*(fbm(p*26.+s,5)*.5+.5)),ch*.55);
  alb=mix(alb,vec3(.40,.56,.70),smoothstep(.1,.5,fbm(p*3.4+w*2.+s+40.,5))*.40*(1.-teint)); alb=mix(alb,vec3(.78,.82,.86),clamp(clair,0.,1.)*.6); alb*=.92+.14*(fbm(p*42.+s,4)*.5+.5);
#else
  // Lune de soufre : plaines jaunes et blanches, auréoles rouges, lacs noirs encore chauds.
  float a=fbm(p*1.8+w*1.1+s,6), b=fbm(p*3.7+w*1.8+s+13.,6); alb=mix(vec3(.62,.47,.13),vec3(.70,.64,.42),smoothstep(-.2,.35,a)); alb=mix(alb,vec3(.50,.24,.06),smoothstep(.05,.45,b)*.75); alb=mix(alb,vec3(.33,.30,.12),smoothstep(.62,.95,abs(p.y)+.2*a)*.7);
  h+=ridged(p*3.+w+s,7)*.004+fbm(p*30.+s,5)*.0009;
  for(int i=0;i<18;i++){ vec3 r=h33(vec3(float(i)*3.7+s,s,float(i)*5.1)), c=normalize(r*2.-1.); float R=.02+.055*r.y*r.x, d=distance(p,c)*(1.+.22*snoise(p*10.+float(i)))/R; alb=mix(alb,vec3(.50,.10,.035),exp(-pow((d-2.4)/.8,2.))*.6*step(.45,r.z)); alb=mix(alb,vec3(.030,.024,.020),1.-smoothstep(.75,1.05,d)); h-=R*.05*(1.-smoothstep(.8,1.05,d)); msk=max(msk,(1.-smoothstep(.3,.95,d))*smoothstep(.1,.5,snoise(p*55.+s)*.5+.4)*step(.4,r.x)); }
  alb*=.88+.22*(fbm(p*40.+s,5)*.5+.5);
#endif
  return h;
}
void main(){
  vec3 p=normalize(vObj), c, c2; float m, m2, h=sol(p,c,m);
  if(MODE==0){ gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),m); return; }
  vec3 t1=normalize(cross(p,abs(p.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.))), t2=cross(p,t1); float e=1.1/float(COTE);
  float h1=sol(normalize(p+t1*e),c2,m2), h2=sol(normalize(p+t2*e),c2,m2); vec3 n=normalize(p-(t1*(h1-h)+t2*(h2-h))/e*RELIEF);
  gl_FragColor=vec4(n*.5+.5,clamp(h*12.+.5,0.,1.));
}`;

// Sommets : position, soleil et œil dans le repère de l'astre ; le relief décale vraiment le sol.
const ASTRE_VS = /* glsl */`
uniform vec3 uSun; uniform float uHaut; uniform samplerCube uNor; varying vec3 vP, vL, vE;
void main(){
  vec3 q=position; vP=normalize(position); if(uHaut>0.) q*=1.+(textureLod(uNor,vP,1.).a-.5)/12.*uHaut;
  vec4 w=modelMatrix*vec4(q,1.); vL=transpose(mat3(modelMatrix))*(uSun-w.xyz); vec4 m=modelViewMatrix*vec4(q,1.); vE=transpose(mat3(modelViewMatrix))*(-m.xyz); gl_Position=projectionMatrix*m;
}`;
const BASES = /* glsl */`
uniform vec4 uBase[${N_BASES}];
// Bases de recherche : quelques petits groupes de fenêtres et de balises, pas une planète illuminée.
vec3 bases(vec3 p, float nuit, float PIX){
  vec3 c=vec3(0.); if(nuit<.01) return c;
  for(int i=0;i<${N_BASES};i++){
    float I=uBase[i].w; if(I<.01) continue; vec3 B=uBase[i].xyz; float d=distance(p,B); if(d>.05) continue;
    vec3 u=normalize(cross(B,vec3(.1,1.,.2))), v=cross(B,u); vec2 q=vec2(dot(p,u),dot(p,v))*230.; vec2 k=floor(q), f=fract(q)-.5; vec3 o=h33(vec3(k,float(i)*7.+3.));
    float r=.10+.08*o.y, px=PIX*230., rr=max(r,px*.8); f-=(o.xy-.5)*.5; float on=step(o.z,.62*exp(-d*d*5200.)+.10*step(d,.022));
    c+=I*mix(vec3(1.,.72,.42),vec3(.75,.88,1.),step(.8,o.x))*on*exp(-dot(f,f)/(rr*rr))*min(1.,r*r/(rr*rr))*1.1*(1.-smoothstep(.5,1.6,px));
    c+=I*vec3(1.,.70,.42)*(.022*exp(-d*d*6000.)+.10*exp(-d*d*9000.)*smoothstep(.5,1.6,px));
  }
  return c*nuit;
}`;
const SOL_FS = /* glsl */`
uniform samplerCube uAlb, uNor; uniform vec3 uLight, uBrume; uniform float uTime, uLave, uLambert, uGlace, uMicro; varying vec3 vP, vL, vE; ${NOISE} ${OUTILS} ${BASES}
float micro(vec3 p, float PIX){ float c=0., a=1.-smoothstep(.10,.40,PIX*300.), b=1.-smoothstep(.10,.40,PIX*800.), h=0.; if(a>0.) h+=a*(crat(p,300.,.42,1.,3.1,c)+snoise(p*420.)*.00016); if(b>0.) h+=b*(crat(p,800.,.42,1.,7.7,c)+snoise(p*1300.)*.00006); return h; }
void main(){
  vec3 p=normalize(vP), L=normalize(vL), E=normalize(vE); float PIX=max(length(fwidth(p)),1e-6);
  vec4 A=textureCube(uAlb,p), B=textureCube(uNor,p); vec3 alb=A.rgb*A.rgb, N=normalize(B.xyz*2.-1.);
  if(PIX<.0013){ vec3 t1=normalize(cross(p,abs(p.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.))), t2=cross(p,t1); float e=max(PIX*.8,3e-5), h=micro(p,PIX); N=normalize(N-(t1*(micro(p+t1*e,PIX)-h)+t2*(micro(p+t2*e,PIX)-h))/e*uMicro); }
  float g=dot(p,L), n=max(dot(N,L),0.), mu=max(dot(N,E),.02), t=smoothstep(-.02,.05,g);
  float ls=2.*n/(n+mu), d=mix(ls,n,uLambert)*t; // sol poudreux : le bord du disque ne s'assombrit pas
  vec3 lum=uLight*mix(vec3(1.),mix(vec3(1.),uBrume,1.-smoothstep(0.,.35,g)),step(.001,uBrume.b)); vec3 c=alb*lum*d+alb*.0016;
  if(uGlace>0.){ vec3 H=normalize(L+E); float s=max(dot(N,H),0.); c+=lum*uGlace*t*n*(pow(s,38.)*.22+pow(s,240.)*.30); float sss=smoothstep(-.10,.10,g)*(1.-smoothstep(.10,.35,g)); c+=alb*uLight*vec3(.10,.22,.34)*sss*.22*uGlace; }
  float nuit=1.-smoothstep(-.12,.04,g);
  if(uLave>0.){ float v=.80+.20*snoise(p*6.+vec3(uTime*.05)), l=A.a; vec3 f=mix(vec3(.55,.035,.004),vec3(1.5,.42,.06),smoothstep(.15,.75,l)); f=mix(f,vec3(2.1,1.25,.45),smoothstep(.78,1.,l)); c+=f*smoothstep(.06,.5,l)*v*uLave*(.16+.84*(1.-smoothstep(-.1,.45,g))); }
  c+=bases(p,nuit,PIX);
  gl_FragColor=vec4(c,1.);
}`;

// ---------- Géantes et mondes nuageux : un fluide sur la sphère ----------
const FLUX = /* glsl */`
uniform float uSeed; varying vec3 vObj; ${NOISE}
#if TYPE==2
const int NO=11;
// Ovales : direction (longitude, latitude), taille, force. Le premier est la grande tempête.
vec4 ovale(int i){ float f=float(i); if(i==0) return vec4(1.95,-.36,.165,1.); if(i<7) return vec4(.6+f*.93+.3*sin(f*7.),-.585+.02*sin(f*3.),.040+.016*sin(f*5.),.8); return vec4(f*1.71,.30+.03*sin(f*9.),.045,-.7); }
float ov(int i, vec3 p, out float a){ vec4 o=ovale(i); float l=atan(p.z,p.x)-o.x; l=mod(l+3.14159,6.28318)-3.14159; vec2 d=vec2(l*sqrt(max(0.,1.-o.y*o.y)),(p.y-o.y)*1.9)/o.z; a=atan(d.y,d.x); return length(d); }
float jets(float y){ return (.40*sin(y*23.+.6)+.14*sin(y*41.+2.))*(1.-smoothstep(.72,.95,abs(y)))+.10; }
float psi(vec3 p){ float t=1.-.35*smoothstep(.6,.9,abs(p.y)), a, r=.0165*t*snoise(p*vec3(3.4,8.,3.4)+uSeed)+.0062*snoise(p*vec3(9.,17.,9.)+uSeed)+.0011*snoise(p*vec3(25.,42.,25.)+uSeed);
  for(int i=0;i<NO;i++){ float d=ov(i,p,a); vec4 o=ovale(i); r=mix(r,r*.25,exp(-d*d*.9))+o.w*o.z*.27*exp(-d*d*1.1); } return r; }
#else
float jets(float y){ return -.55*sqrt(max(0.,1.-y*y))-.10*sin(y*9.); }
float psi(vec3 p){ float r=.030*snoise(p*vec3(1.6,2.6,1.6)+uSeed)+.012*snoise(p*vec3(4.,7.,4.)+uSeed)+.0035*snoise(p*vec3(12.,22.,12.)+uSeed); r+=.10*sign(p.y)*exp(-(1.-abs(p.y))*9.); return r; }
#endif
vec3 vit(vec3 p){ vec3 e=vec3(.0025,0.,0.); float a=psi(p); vec3 g=vec3(psi(p+e.xyy)-a,psi(p+e.yxy)-a,psi(p+e.yyx)-a)/.0025; return cross(p,g)+vec3(-p.z,0.,p.x)*jets(p.y); }`;
const VIT_FS = FLUX + 'void main(){ vec3 p=normalize(vObj); gl_FragColor=vec4(vit(p),1.); }';
const NUAGES_FS = /* glsl */`uniform samplerCube uVit; ` + FLUX + /* glsl */`
void main(){
  vec3 p=normalize(vObj), q=p, q2=p; const int NP=PAS; float dt=DUREE/float(NP);
  for(int i=0;i<NP;i++){ vec3 v=textureCube(uVit,q).xyz, m=normalize(q-v*dt*.5); q=normalize(q-textureCube(uVit,m).xyz*dt); if(i==NP/4) q2=q; } // d'où vient ce bout de nuage ?
  float s=uSeed, y=q.y; vec3 c; float h;
#if TYPE==2
  float f=fbm(q*vec3(7.,16.,7.)+s,6), f2=fbm(q*vec3(16.,38.,16.)+s,6), y2=y+.004*f, b=.5+.5*sin(y2*23.+2.15+.7*sin(y2*9.+s)), z=.5+.5*sin(y2*9.7+s*1.7);
  b=smoothstep(.12,.88,b+.10*f+.10*f2);
  vec3 creme=vec3(.50,.365,.215), ocre=vec3(.36,.160,.052), brun=vec3(.150,.052,.018), gris=vec3(.160,.185,.225);
  c=mix(mix(brun,ocre,smoothstep(.1,.75,z+.35*f)),creme,b); c=mix(c,vec3(.64,.55,.42),smoothstep(.62,1.,b*(.6+.6*z))*.55);
  c=mix(c,vec3(.12,.17,.25),smoothstep(.18,.48,f2)*(1.-b)*.75); // trouées bleutées des couches profondes
  c=mix(c,gris*(.75+.6*(f2*.5+.5)),smoothstep(.60,.92,abs(p.y)+.06*f)*.80);
  h=.18+.52*b+.24*f2+.10*f;
  for(int i=0;i<NO;i++){ float a, d=ov(i,p,a); vec4 o=ovale(i); float sp=.5+.5*sin(a*2.+d*(i==0?9.:6.)+3.*f2), k=1.-smoothstep(.82,1.12,d+.10*f2); vec3 t=i==0?mix(vec3(.42,.075,.022),vec3(.62,.215,.085),sp*.6+.3*d*d):o.w>0.?vec3(.66,.60,.50)*(.82+.2*sp):vec3(.19,.085,.045)*(.9+.4*sp);
    c=mix(c,t,k*.88); h=mix(h,o.w>0.?.80+.16*sp-.20*d*d:.10,k); float an=exp(-pow((d-1.22)/.16,2.)); c=mix(c,creme*1.04,an*.45*step(0.,o.w)); h+=an*.08; }
  c*=.72+.50*(f2*.5+.5)+.22*f;
#else
  float f=fbm(q*vec3(3.,5.5,3.)+s,7), f2=fbm(q2*vec3(9.,20.,9.)+s,6), b=smoothstep(-.35,.45,f+.35*f2); c=mix(vec3(.36,.195,.070),vec3(.66,.48,.24),b); c=mix(c,vec3(.80,.68,.45),smoothstep(.35,.9,b+.4*f2)*.6); c=mix(c,vec3(.42,.24,.095),smoothstep(.15,.55,-f-.3*f2)*.55);
  c=mix(c,vec3(.84,.74,.52),smoothstep(.72,.95,abs(p.y))*.45); h=.25+.5*b+.22*f2;
#endif
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.));
}`;
const ANNEAU = /* glsl */`
float bruit1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5453),fract(sin((i+1.)*127.1)*43758.5453),f); }
// Opacité des anneaux selon le rayon (en rayons de la planète), px : finesse visible.
float dens(float r, float px){
  float t=(r-1.32)/(2.30-1.32); if(t<0.||t>1.) return 0.; float d=.10+.10*bruit1(t*16.); d=mix(d,.92,smoothstep(.22,.27,t)); d=mix(d,.62,smoothstep(.60,.62,t)*.8);
  float n=0., a=.5; for(int i=0;i<6;i++){ float f=22.*pow(2.6,float(i)); n+=a*(bruit1(t*f+float(i)*17.)-.5)*(1.-smoothstep(.25,1.,px*f)); a*=.78; } d*=clamp(1.+1.15*n,.05,1.6);
  d*=1.-.96*smoothstep(.605,.615,t)*(1.-smoothstep(.672,.682,t))*(.9+.1*bruit1(t*300.)); d*=1.-.93*exp(-pow((t-.885)/.0045,2.)); d*=1.-.8*exp(-pow((t-.435)/.004,2.));
  return clamp(d,0.,.97)*smoothstep(0.,.03,t)*(1.-smoothstep(.985,1.,t));
}`;
const GAZ_FS = /* glsl */`
uniform samplerCube uNua, uVit; uniform vec3 uLight, uOmbre; uniform float uTime, uRelief, uEclairs, uAnneau, uFlux; varying vec3 vP, vL, vE; ${ANNEAU}
vec3 h33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
vec3 vv; float ka, kb, km;
vec4 nua(vec3 q){ return mix(textureCube(uNua,q-vv*ka),textureCube(uNua,q-vv*kb),km); }
void main(){
  vec3 p=normalize(vP), L=normalize(vL), E=normalize(vE); float g=dot(p,L), mu=max(dot(p,E),.05), PIX=max(length(fwidth(p)),1e-5);
  vv=textureCube(uVit,p).xyz; float a=fract(uTime*.016), b=fract(uTime*.016+.5); ka=(a-.5)*uFlux; kb=(b-.5)*uFlux; km=abs(a*2.-1.);
  vec3 Et=(E-p*mu)/max(mu,.28); float h=nua(p).a; vec3 q=p-Et*(.5-h)*uRelief; h=nua(q).a; q=normalize(p-Et*(.5-h)*uRelief); // les nuages hauts passent devant les bas
  vec4 C=nua(q); h=C.a; vec3 alb=C.rgb*C.rgb;
  vec3 t1=normalize(cross(q,abs(q.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.))), t2=cross(q,t1); float e=max(PIX*.9,.0011);
  vec3 N=normalize(q-(t1*(nua(q+t1*e).a-h)+t2*(nua(q+t2*e).a-h))/e*uRelief*.62);
  // Ombre portée d'une couche sur l'autre : longue près du terminateur.
  vec3 Lt=(L-p*g); float lt=length(Lt), pente=max(g,.05)/max(lt,1e-3), om=0.; Lt/=max(lt,1e-3);
  for(int i=1;i<=${TACTILE ? 4 : 8};i++){ float k=float(i)/${TACTILE ? '4.' : '8.'}, s=k*k*uRelief*5.; om=max(om,(nua(q+Lt*s).a-h)*uRelief-s*pente); } om=smoothstep(0.,uRelief*.30,om);
  float n=dot(N,L), jour=smoothstep(-.10,.16,g), d=(max(n,0.)*.86+max(g*.5+.12,0.)*.24)*jour*(1.-.62*om);
  vec3 tl=mix(uOmbre,vec3(1.),smoothstep(-.05,.34,g)); vec3 c=alb*uLight*tl*d*(.72+.50*h); c*=.62+.38*pow(mu,.45);
  if(uAnneau>0.&&abs(L.y)>.004){ float s=-p.y/L.y; if(s>0.) c*=1.-.88*dens(length(p+L*s),.004); }
  if(uEclairs>0.){ float nu=1.-smoothstep(-.16,-.02,g); if(nu>0.){ float t=floor(uTime*3.); vec3 k=floor(p*9.), r=h33(k+t); if(r.x>.985){ vec3 o=(k+.25+.5*r.yzx)/9.; float D=distance(p,normalize(o)); c+=vec3(.55,.66,1.)*uEclairs*nu*exp(-D*D*1500.)*(.3+h)*exp(-fract(uTime*3.)*4.)*.5; } } }
  gl_FragColor=vec4(c+alb*.0012,1.);
}`;

// ---------- Anneaux ----------
const ANN_VS = 'uniform vec3 uSun; varying vec3 vP, vL, vE; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vL=transpose(mat3(modelMatrix))*(uSun-w.xyz); vec4 m=modelViewMatrix*vec4(position,1.); vE=transpose(mat3(modelViewMatrix))*(-m.xyz); gl_Position=projectionMatrix*m; }';
const ANN_FS = /* glsl */`
uniform vec3 uLight; uniform float uTime, uRp; varying vec3 vP, vL, vE; ${ANNEAU}
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 P=vP/uRp, L=normalize(vL), E=normalize(vE); float r=length(P), px=max(fwidth(r),1e-5)*1.02, d=dens(r,px); if(d<.004) discard; float t=(r-1.32)/.98;
  // grains et amas étirés par la rotation, de près
  float an=atan(P.z,P.x)-uTime*.03/pow(r,1.5), kg=1.-smoothstep(.0006,.003,px); if(kg>0.){ vec2 q=vec2(an*170.,r*700.), i=floor(q), f=fract(q); f=f*f*(3.-2.*f); float n=mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); d*=1.+kg*.7*(n-.5); }
  float dessus=step(0.,L.y*E.y), mu0=abs(L.y), ph=dot(-L,E), k=mix(exp(-d*2.2)*.75,1.,dessus); // face non éclairée : la lumière filtre à travers
  float s=dot(P,L), D=sqrt(max(0.,dot(P,P)-s*s)), om=s<0.?smoothstep(.975,1.02,D):1.; // ombre de la planète
  vec3 c=mix(vec3(.24,.17,.110),vec3(.44,.345,.235),clamp(d*1.1-.1,0.,1.)); c=mix(c,vec3(.36,.33,.31),smoothstep(.60,.70,t)*.55); c*=.88+.24*bruit1(t*60.);
  vec3 col=c*uLight*(.30+.75*pow(mu0,.35))*k*(om*.985+.012)+vec3(1.,.82,.6)*uLight*pow(max(ph,0.),7.)*.55*om*(1.-d);
  gl_FragColor=vec4(col,clamp(d,0.,1.));
}`;

// ---------- Atmosphère : diffusion de la lumière, avec absorption (le sol se voile au bord) ----------
const AIR_VS = 'uniform vec3 uSun, uCentre; varying vec3 vR, vO; uniform vec3 uCam; uniform float uRw; void main(){ vec3 p=mat3(modelMatrix)*position/uRw; vO=uCam; vR=p-uCam; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const AIR_FS = /* glsl */`
uniform vec3 uDirS, uLight, uKR, uKM, uKE; uniform float uRa, uHR, uHM, uI; varying vec3 vR, vO;
const int IS=${TACTILE ? 10 : 18}, JS=${TACTILE ? 5 : 7};
vec2 sph(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, q=b*b-c; if(q<0.) return vec2(1e5,-1e5); q=sqrt(q); return vec2(-b-q,-b+q); }
void main(){
  vec3 d=normalize(vR), o=vO; o+=d*max(0.,-dot(o,d)-uRa*2.); vec2 t=sph(o,d,uRa); if(t.x>t.y) discard; vec2 s=sph(o,d,1.); if(s.x<s.y&&s.x>0.) t.y=min(t.y,s.x); t.x=max(t.x,0.); if(t.y<=t.x) discard;
  float mu=dot(d,uDirS), g=.72, pr=.0597*(1.+mu*mu), pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(max(1e-3,1.+g*g-2.*g*mu),1.5)); pm=mix(pm,.085,.72);
  float st=(t.y-t.x)/float(IS), oR=0., oM=0.; vec3 sR=vec3(0.), sM=vec3(0.);
  for(int i=0;i<IS;i++){
    vec3 p=o+d*(t.x+st*(float(i)+.5)); float h=max(length(p)-1.,0.), a=exp(-h/uHR)*st, b=exp(-h/uHM)*st; oR+=a; oM+=b;
    // ombre de l'astre, adoucie : le crépuscule déborde sur la nuit
    float c=dot(p,uDirS), D=sqrt(max(0.,dot(p,p)-c*c)), om=c<0.?smoothstep(1.-uHR*3.2,1.,D):1.; if(om<=0.) continue;
    float js=sph(p,uDirS,uRa).y/float(JS), jR=0., jM=0.; for(int j=0;j<JS;j++){ float k=max(length(p+uDirS*js*(float(j)+.5))-1.,0.); jR+=exp(-k/uHR)*js; jM+=exp(-k/uHM)*js; }
    vec3 T=exp(-(uKR*(oR+jR)+uKE*(oM+jM)))*om; sR+=a*T; sM+=b*T;
  }
  vec3 c=uI*uLight*(pr*uKR*sR+pm*uKM*sM), T=exp(-(uKR*oR+uKE*oM)); if(any(isnan(c))||any(isinf(c))){ c=vec3(0.); T=vec3(1.); }
  gl_FragColor=vec4(min(c,vec3(8.)),1.-dot(T,vec3(.33333)));
}`;
// tR : diffusion bleutée ; tM : brume (couleur) ; tE : ce que la brume absorbe. Épaisseurs optiques à la verticale ; h : hauteur d'échelle en rayons.
export function atmosphere(Rw, centre, sun, light, { tR = [0, 0, 0], tM = [0, 0, 0], tE = null, h, hM = h, i = 8 }) {
  const ra = 1 + Math.max(h, hM) * 7, k = (t, H) => V(...t).divideScalar(H);
  const m = new THREE.ShaderMaterial({ vertexShader: AIR_VS, fragmentShader: AIR_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uSun: { value: sun }, uCentre: { value: centre }, uCam: { value: V() }, uDirS: { value: V(1, 0, 0) }, uRw: { value: Rw }, uLight: { value: light }, uKR: { value: k(tR, h) }, uKM: { value: k(tM, hM) }, uKE: { value: k(tE || tM, hM) }, uRa: { value: ra }, uHR: { value: h }, uHM: { value: hM }, uI: { value: i } } });
  const o = new THREE.Mesh(new THREE.SphereGeometry(Rw * ra * 1.002, 160, 100), m);
  o.onBeforeRender = (r, s, cam) => { m.uniforms.uCam.value.copy(cam.position).sub(o.getWorldPosition(m.uniforms.uDirS.value)).divideScalar(Rw); m.uniforms.uDirS.value.negate().add(sun).normalize(); m.uniformsNeedUpdate = true; };
  return o;
}

// ---------- Fabrique ----------
const GENRE = { roche: 1, braise: 2, rouille: 3, glace: 4, soufre: 5 };
const temps = { value: 0 };
export const horloge = (t) => { temps.value = t; };
// Le matériau d'un astre : def.sol (roche, braise, rouille, glace, soufre) ou def.gaz (geante, nuages).
export function matiere(renderer, def, sun, light, petit = false) {
  const seg = petit ? 512 : 1024, n = TACTILE ? seg / 2 : seg, commun = { uSun: { value: sun }, uLight: { value: light }, uTime: temps };
  if (def.gaz) {
    const geante = def.gaz === 'geante', d = { TYPE: geante ? 2 : 4 }, u = { uSeed: { value: def.seed } }, vit = cuire(renderer, VIT_FS, u, d, 512, true);
    const nua = cuire(renderer, NUAGES_FS, { ...u, uVit: { value: vit } }, { ...d, PAS: TACTILE ? 48 : 96, DUREE: geante ? '1.5' : '2.2' }, geante ? n * 2 : n);
    return new THREE.ShaderMaterial({ vertexShader: ASTRE_VS, fragmentShader: GAZ_FS, uniforms: { ...commun, uNor: { value: nua }, uHaut: { value: 0 }, uNua: { value: nua }, uVit: { value: vit }, uRelief: { value: geante ? 0.013 : 0.010 }, uOmbre: { value: geante ? V(1, 0.52, 0.28) : V(1, 0.55, 0.25) }, uEclairs: { value: geante ? 1 : 0.7 }, uAnneau: { value: def.ring ? 1 : 0 }, uFlux: { value: geante ? 0.11 : 0.2 }, uDev: { value: 0 } } });
  }
  const g = GENRE[def.sol], u = { uSeed: { value: def.seed }, uC1: { value: new THREE.Color(def.c[0]) }, uC2: { value: new THREE.Color(def.c[1]) } }, d = { TYPE: g, COTE: n, RELIEF: (def.relief || 1).toFixed(2) };
  const alb = cuire(renderer, SOL, u, { ...d, MODE: 0 }, n), nor = cuire(renderer, SOL, u, { ...d, MODE: 1 }, n, !petit && !TACTILE);
  const bases = []; let s = Math.floor(def.seed * 1000) % 2147483647; const al = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < N_BASES; i++) { const y = (al() - 0.5) * 1.3, a = al() * Math.PI * 2, r = Math.sqrt(1 - y * y); bases.push(new THREE.Vector4(Math.cos(a) * r, y, Math.sin(a) * r, 0)); }
  const m = new THREE.ShaderMaterial({ vertexShader: ASTRE_VS, fragmentShader: SOL_FS, uniforms: { ...commun, uAlb: { value: alb }, uNor: { value: nor }, uHaut: { value: def.plat ? 0 : def.relief || 1 }, uBase: { value: bases }, uLave: { value: g === 2 ? 1 : g === 5 ? 0.8 : 0 }, uLambert: { value: g === 3 ? 0.75 : g === 4 ? 0.7 : 0.42 }, uGlace: { value: g === 4 ? 1 : 0 }, uMicro: { value: (g === 4 ? 0.35 : 0.9) * (def.relief || 1) }, uBrume: { value: g === 3 ? V(1, 0.62, 0.42) : V() }, uDev: { value: 0 } } });
  // uDev (0 à 1) : une base de plus s'allume à mesure qu'on construit.
  m.onBeforeRender = () => { const k = m.uniforms.uDev.value; bases.forEach((b, i) => { b.w = Math.max(0, Math.min(1, k * 1.7 * N_BASES - i)); }); };
  return m;
}
export function anneaux(R, sun, light) {
  const g = new THREE.RingGeometry(R * 1.31, R * 2.31, 256, 1); g.rotateX(-Math.PI / 2);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: ANN_VS, fragmentShader: ANN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: sun }, uLight: { value: light }, uTime: temps, uRp: { value: R } } }));
  o.renderOrder = 1; return o;
}
