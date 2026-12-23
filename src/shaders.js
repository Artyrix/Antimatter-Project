// Shaders GLSL. Les textures de la planète et le fond du ciel sont calculés une seule fois
// au chargement (passes de « cuisson »), le rendu par image ne fait que les lire.

// Bruit simplex 3D (Ashima Arts / Stefan Gustavson, licence MIT).
export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p,int oct){float a=.5,s=0.;for(int i=0;i<10;i++){if(i>=oct)break;s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float ridged(vec3 p,int oct){float a=.5,s=0.,w=1.;for(int i=0;i<10;i++){if(i>=oct)break;float n=1.-abs(snoise(p));n*=n;n*=w;w=clamp(n*1.8,0.,1.);s+=a*n;p=p*2.1+vec3(3.1,7.4,1.9);a*=.5;}return s;}
`;

// Projection équirectangulaire : direction <-> coordonnées de texture.
const UV = /* glsl */`
const float PI=3.14159265359; const float TAU=6.28318530718;
vec3 uvToDir(vec2 uv){float lon=(uv.x-0.5)*TAU; float th=uv.y*PI; return vec3(sin(th)*cos(lon),cos(th),sin(th)*sin(lon));}
vec2 dirToUv(vec3 p){
  float u=atan(p.z,p.x)/TAU+0.5;
  float u2=fract(u+0.5)-0.5;            // évite la couture de la texture (astuce de Tarini)
  u=fwidth(u)<fwidth(u2)-0.001?u:u2;
  return vec2(u,acos(clamp(p.y,-1.0,1.0))/PI);
}`;

// ---------------------------------------------------------------- cuisson de la planète

export const BAKE_VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

const TERRAIN = /* glsl */`
float terrain(vec3 p,float seed){
  vec3 q=p*1.35+seed;
  vec3 w=vec3(fbm(q,5),fbm(q+vec3(5.2,1.3,2.8),5),fbm(q+vec3(1.7,9.2,4.1),5));
  float h=fbm(q+w*0.75,9)-0.07;
  float land=smoothstep(-0.02,0.18,h);
  float m=ridged(p*4.2+seed+w*0.4,8);
  h+=m*m*0.32*land;
  h+=fbm(p*55.0+seed,4)*0.012;
  return h;
}`;

export const HEIGHT_FS = /* glsl */`
uniform float uSeed; varying vec2 vUv;
${NOISE}${UV}${TERRAIN}
void main(){ gl_FragColor=vec4(terrain(uvToDir(vUv),uSeed),0.0,0.0,1.0); }`;

// uMode 0 : couleur (sRGB) + masque océan. uMode 1 : normale (espace objet) + densité de lumières nocturnes.
export const SURFACE_FS = /* glsl */`
uniform sampler2D uHeight; uniform float uSeed; uniform vec2 uTexel; uniform int uMode; uniform float uBump;
varying vec2 vUv;
${NOISE}${UV}
void main(){
  vec3 p=uvToDir(vUv);
  float h=texture2D(uHeight,vUv).r;
  float lat=abs(p.y);
  float n1=fbm(p*3.0+uSeed+7.0,5);
  float moist=clamp(n1*0.8+0.55+(1.0-smoothstep(0.0,0.15,h))*0.12,0.0,1.0);
  moist-=smoothstep(0.18,0.5,lat)*smoothstep(0.75,0.45,lat)*0.25;        // ceinture désertique subtropicale
  float temp=1.0-lat*1.15-max(h,0.0)*1.4+fbm(p*6.0+uSeed+3.0,4)*0.12;
  float ice=smoothstep(0.86,0.9,lat+fbm(p*9.0+uSeed,5)*0.06);
  if(uMode==0){
    vec3 col;
    if(h<0.0){
      float depth=-h;
      col=mix(vec3(0.10,0.27,0.33),vec3(0.035,0.09,0.17),smoothstep(0.0,0.06,depth));
      col=mix(col,vec3(0.015,0.045,0.11),smoothstep(0.05,0.35,depth));
    } else {
      vec3 forest=vec3(0.11,0.18,0.07), grass=vec3(0.28,0.34,0.14), savanna=vec3(0.52,0.46,0.28);
      vec3 desert=vec3(0.78,0.62,0.42), tundra=vec3(0.40,0.39,0.33), rock=vec3(0.33,0.30,0.27);
      col=mix(savanna,grass,smoothstep(0.35,0.55,moist));
      col=mix(col,forest,smoothstep(0.55,0.75,moist)*smoothstep(0.1,0.35,temp));
      col=mix(col,desert,smoothstep(0.42,0.22,moist)*smoothstep(0.35,0.6,temp));
      col=mix(col,tundra,smoothstep(0.3,0.05,temp));
      col=mix(col,rock,smoothstep(0.16,0.32,h));
      col=mix(col,vec3(0.82,0.84,0.88),smoothstep(0.4,0.5,h+(0.25-temp)*0.15));
      col*=0.82+0.36*(fbm(p*40.0+uSeed,4)*0.5+0.5);
    }
    col=mix(col,vec3(0.86,0.9,0.95),ice);
    gl_FragColor=vec4(pow(col,vec3(1.0/2.2)),h<0.0?1.0-ice:0.0);
  } else {
    float hE=max(texture2D(uHeight,vUv+vec2(uTexel.x,0.0)).r,0.0), hW=max(texture2D(uHeight,vUv-vec2(uTexel.x,0.0)).r,0.0);
    float hS=max(texture2D(uHeight,vUv+vec2(0.0,uTexel.y)).r,0.0), hN=max(texture2D(uHeight,vUv-vec2(0.0,uTexel.y)).r,0.0);
    float lon=(vUv.x-0.5)*TAU, th=vUv.y*PI;
    float dLon=(hE-hW)/(2.0*TAU*uTexel.x), dTh=(hS-hN)/(2.0*PI*uTexel.y);
    vec3 e=vec3(-sin(lon),0.0,cos(lon)), t=vec3(cos(th)*cos(lon),-sin(th),cos(th)*sin(lon));
    vec3 grad=e*(dLon/max(sin(th),0.03))+t*dTh;
    vec3 n=normalize(p-uBump*grad);
    // Lumières nocturnes : villes regroupées près des côtes et dans les régions tempérées.
    float land=step(0.0,h)*(1.0-ice);
    float coast=1.0-smoothstep(0.0,0.1,h);
    float region=smoothstep(-0.1,0.35,fbm(p*6.0+uSeed+20.0,4));
    float cities=pow(clamp(fbm(p*30.0+uSeed+40.0,4)*0.8+0.5,0.0,1.0),2.0);
    float dots=pow(clamp(snoise(p*700.0+uSeed)*0.5+0.5,0.0,1.0),5.0)*1.6;
    float roads=1.0-smoothstep(0.0,0.06,abs(snoise(p*90.0+uSeed+9.0)));
    float habit=smoothstep(0.05,0.35,temp)*(1.0-smoothstep(0.25,0.1,moist)*0.6)*(1.0-smoothstep(0.15,0.3,h));
    float L=land*habit*(region*0.5+coast*0.5)*(cities*(dots+roads*0.25)+dots*0.15);
    gl_FragColor=vec4(n*0.5+0.5,clamp(L*3.0,0.0,1.0));
  }
}`;

export const CLOUDS_BAKE_FS = /* glsl */`
uniform float uSeed; varying vec2 vUv;
${NOISE}${UV}
void main(){
  vec3 p=uvToDir(vUv);
  vec3 q=p*1.8+uSeed;
  vec3 w=vec3(fbm(q,4),fbm(q+5.3,4),fbm(q+9.1,4));
  float c=fbm(q*1.4+w*1.3,8);
  float bands=0.10*cos(abs(p.y)*7.2);
  float cov=smoothstep(0.08,0.5,c+bands-0.02);
  cov*=0.55+0.45*smoothstep(-0.35,0.25,fbm(p*16.0+uSeed+2.0,5));
  cov=pow(cov,1.2);
  gl_FragColor=vec4(cov,cov,cov,1.0);
}`;

// ---------------------------------------------------------------- rendu de la planète d'origine

export const BODY_VS = /* glsl */`
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main(){
  vObj=position;
  vN=normalize(mat3(modelMatrix)*normal);
  vec4 w=modelMatrix*vec4(position,1.0);
  vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

export const HOME_FS = /* glsl */`
uniform sampler2D uAlbedo; uniform sampler2D uNormal; uniform sampler2D uClouds;
uniform vec3 uSun; uniform vec3 uLight; uniform mat3 uRot; uniform float uCloudRot; uniform float uDev;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${UV}
vec3 rotY(vec3 p,float a){return vec3(cos(a)*p.x+sin(a)*p.z,p.y,-sin(a)*p.x+cos(a)*p.z);}
void main(){
  vec3 p=normalize(vObj);
  vec2 uv=dirToUv(p);
  vec4 at=texture2D(uAlbedo,uv);
  vec3 alb=pow(at.rgb,vec3(2.2));
  float ocean=at.a;
  vec4 nt=texture2D(uNormal,uv);
  vec3 N=normalize(uRot*normalize(nt.xyz*2.0-1.0));
  vec3 Ng=normalize(vN);
  vec3 L=normalize(uSun-vW); vec3 V=normalize(cameraPosition-vW);
  float ndlG=dot(Ng,L), ndl=dot(N,L);
  float term=smoothstep(-0.03,0.1,ndlG);
  vec3 Lo=transpose(uRot)*L;
  float shadow=texture2D(uClouds,dirToUv(normalize(rotY(p,uCloudRot)+rotY(Lo,uCloudRot)*0.008))).r;
  vec3 col=alb*uLight*max(ndl,0.0)*term*(1.0-shadow*0.6);
  vec3 H=normalize(L+V);
  float nh=max(dot(Ng,H),0.0);
  float fres=0.02+0.98*pow(1.0-max(dot(Ng,V),0.0),5.0);
  col+=uLight*(pow(nh,220.0)*2.2+pow(nh,30.0)*0.05)*ocean*term*(1.0-shadow)*(0.35+fres);
  col+=alb*0.0015;
  float night=1.0-smoothstep(-0.14,0.03,ndlG);
  float thr=mix(0.32,-0.04,uDev);
  float lit=smoothstep(thr,thr+0.12,nt.a)*step(0.001,uDev);
  col+=vec3(1.0,0.66,0.36)*lit*night*(0.3+nt.a)*1.5*(1.0-shadow*0.6);
  col+=alb*0.004*night;
  gl_FragColor=vec4(col,1.0);
}`;

export const CLOUDS_FS = /* glsl */`
uniform sampler2D uClouds; uniform vec3 uSun; uniform vec3 uLight;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${UV}
void main(){
  float c=texture2D(uClouds,dirToUv(normalize(vObj))).r;
  vec3 N=normalize(vN); vec3 L=normalize(uSun-vW);
  float ndl=dot(N,L);
  float lit=smoothstep(-0.1,0.2,ndl)*(0.3+0.7*max(ndl,0.0));
  vec3 tint=mix(vec3(1.0,0.5,0.25),vec3(1.0),smoothstep(-0.02,0.22,ndl));
  gl_FragColor=vec4(uLight*tint*lit*0.92,c*0.96);
}`;

// Diffusion atmosphérique (Rayleigh + Mie, simple diffusion), d'après glsl-atmosphere (R. Toth, domaine public).
export const ATMO_FS = /* glsl */`
uniform vec3 uCenter; uniform vec3 uSun; uniform float uRp; uniform float uRa;
uniform vec3 uKR; uniform float uKM; uniform float uShR; uniform float uShM; uniform float uISun;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
#define IS 16
#define JS 8
vec2 rsi(vec3 r0,vec3 rd,float sr){
  float b=2.0*dot(rd,r0); float c=dot(r0,r0)-sr*sr; float d=b*b-4.0*c;
  if(d<0.0) return vec2(1e5,-1e5);
  float s=sqrt(d); return vec2((-b-s)*0.5,(-b+s)*0.5);
}
void main(){
  vec3 r0=cameraPosition-uCenter;
  vec3 r=normalize(vW-cameraPosition);
  // Vue de très loin (carte du système) : on rapproche l'origine du rayon de la planète,
  // sinon les intersections perdent toute précision en flottant et produisent des NaN.
  r0+=r*max(0.0,-dot(r0,r)-uRa*2.0);
  vec3 pSun=normalize(uSun-uCenter);
  vec2 p=rsi(r0,r,uRa);
  if(p.x>p.y){ gl_FragColor=vec4(0.0); return; }
  vec2 pp=rsi(r0,r,uRp);
  if(pp.x<pp.y && pp.x>0.0) p.y=min(p.y,pp.x);
  p.x=max(p.x,0.0);
  float iStep=(p.y-p.x)/float(IS);
  float iTime=p.x, iOdR=0.0, iOdM=0.0;
  vec3 totR=vec3(0.0), totM=vec3(0.0);
  float mu=dot(r,pSun), mumu=mu*mu, g=0.76, gg=g*g;
  float pR=3.0/(50.2654825)*(1.0+mumu);
  float pM=3.0/(25.1327412)*((1.0-gg)*(mumu+1.0))/(pow(1.0+gg-2.0*mu*g,1.5)*(2.0+gg));
  for(int i=0;i<IS;i++){
    vec3 iPos=r0+r*(iTime+iStep*0.5);
    float iH=max(length(iPos)-uRp,-0.02);
    float odR=exp(-iH/uShR)*iStep, odM=exp(-iH/uShM)*iStep;
    iOdR+=odR; iOdM+=odM;
    float jStep=rsi(iPos,pSun,uRa).y/float(JS);
    float jTime=0.0, jOdR=0.0, jOdM=0.0;
    for(int j=0;j<JS;j++){
      vec3 jPos=iPos+pSun*(jTime+jStep*0.5);
      float jH=max(length(jPos)-uRp,-0.02);
      jOdR+=exp(-jH/uShR)*jStep; jOdM+=exp(-jH/uShM)*jStep;
      jTime+=jStep;
    }
    vec3 attn=exp(-(uKM*(iOdM+jOdM)+uKR*(iOdR+jOdR)));
    totR+=odR*attn; totM+=odM*attn;
    iTime+=iStep;
  }
  vec3 col=uISun*(pR*uKR*totR+pM*uKM*totM);
  if(any(isnan(col))||any(isinf(col))) col=vec3(0.0);
  gl_FragColor=vec4(min(col,vec3(32.0)),1.0);
}`;

// Aurores polaires (collecteurs magnétosphériques).
export const AURORA_FS = /* glsl */`
uniform vec3 uSun; uniform float uTime; uniform float uAur;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p=normalize(vObj);
  float lon=atan(p.z,p.x);
  float lat=abs(p.y);
  float hemi=p.y>0.0?1.0:7.0;
  float wob=snoise(vec3(lon*2.0,uTime*0.05,hemi))*0.012;
  float lamO=radians(64.0)+radians(2.5)*sin(2.0*lon+0.7)+radians(1.2)*sin(5.0*lon+2.1); // même ovale que aurora.js
  float ring=exp(-pow((asin(lat)-lamO-0.01+wob)/0.022,2.0));
  float cur=snoise(vec3(lon*9.0,uTime*0.12,hemi))*0.5+0.5;
  cur=pow(cur,2.0)*(0.55+0.45*(snoise(vec3(lon*60.0,uTime*0.5,hemi+3.0))*0.5+0.5));
  vec3 N=normalize(vN); vec3 L=normalize(uSun-vW); vec3 V=normalize(cameraPosition-vW);
  float night=1.0-smoothstep(-0.25,0.15,dot(N,L));
  float limb=0.5+0.5/max(abs(dot(N,V)),0.3);
  vec3 c=mix(vec3(0.1,1.0,0.4),vec3(0.8,0.2,0.5),0.0)*ring*cur*night*limb*uAur*0.45;
  gl_FragColor=vec4(c,1.0);
}`;

// ---------------------------------------------------------------- autres corps (procédural en direct)

// Corps procéduraux. uType : 1 roche cratérisée, 2 géante gazeuse, 3 glace craquelée, 4 monde nuageux épais.
// Le relief est calculé dans l'espace de l'objet (différences finies de la hauteur) : net à toute distance,
// sans les blocs 2×2 des dérivées d'écran.
export const PLANET_VS = /* glsl */`
varying vec3 vObj; varying vec3 vN; varying vec3 vW; varying vec3 vR0; varying vec3 vR1; varying vec3 vR2;
void main(){
  vObj=position;
  mat3 m=mat3(modelMatrix);
  vR0=normalize(m[0]); vR1=normalize(m[1]); vR2=normalize(m[2]);
  vN=normalize(m*normal);
  vec4 w=modelMatrix*vec4(position,1.0);
  vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

export const PLANET_FS = /* glsl */`
uniform vec3 uSun; uniform float uSeed; uniform int uType;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform vec3 uC4;
uniform float uDev; uniform vec3 uLight; uniform float uHot; uniform float uRelief;
varying vec3 vObj; varying vec3 vN; varying vec3 vW; varying vec3 vR0; varying vec3 vR1; varying vec3 vR2;
${NOISE}
vec3 hash33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float PIX; // taille d'un pixel sur la sphère unité : les détails plus fins sont effacés (pas de scintillement)
// Cratères (bruit cellulaire) : cuvette, rebord, éjectas ; fresh = jeune et clair.
float crater(vec3 q, float sc, float keep, inout float fresh){
  float aa=1.0-smoothstep(0.08,0.35,PIX*sc);
  if(aa<=0.0) return 0.0;
  vec3 i=floor(q), f=fract(q); float h=0.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z); vec3 o=hash33(i+g);
    if(o.z>keep) continue;
    float r=0.16+0.32*o.y;
    float d=length(g+o-f)/r;
    if(d>2.2) continue;
    float bowl=d<1.0 ? (d*d-1.0)*(0.75+0.25*smoothstep(0.0,0.5,d)) : 0.0;
    float rim=exp(-pow((d-1.0)/0.17,2.0))*0.38;
    float ej=0.1*exp(-max(d-1.0,0.0)*3.0)*smoothstep(0.95,1.2,d)*(1.0-smoothstep(1.8,2.2,d));
    float peak=r>0.4 ? 0.25*exp(-d*d/0.02) : 0.0; // piton central des grands cratères
    h+=(bowl+rim+ej+peak)*r;
    if(o.x>0.93) fresh=max(fresh,(1.0-smoothstep(0.8,2.4,d))*aa);
  }
  return h*aa;
}
float nz(vec3 q, float sc){ return snoise(q*sc)*(1.0-smoothstep(0.15,0.5,PIX*sc)); }
float ridged(vec3 q, float sc){ return (1.0-abs(snoise(q*sc)))*(1.0-smoothstep(0.15,0.5,PIX*sc)); }
// Fissures : lignes fines (zéros d'un bruit), largeur fixe à l'écran au-delà d'une certaine distance.
float crack(vec3 q, float sc, float w){
  float n=snoise(q*sc);
  float ww=max(w, PIX*sc*1.2);
  return (1.0-smoothstep(ww*0.4,ww,abs(n)))*min(1.0,w/ww*1.5)*(1.0-smoothstep(0.3,0.8,PIX*sc));
}

// Hauteur et couleur d'un point de la surface.
float surf(vec3 p, out vec3 alb){
  float s=uSeed;
  if(uType==1){
    float mare=smoothstep(0.05,0.32,fbm(p*1.25+s+4.0,5)+0.12*fbm(p*5.0+s,3));
    float fresh=0.0;
    float h=crater(p*4.0+s,4.0,0.35,fresh)*1.0
           +crater(p*11.0+s*1.7,11.0,0.32,fresh)*0.45*(1.0-mare*0.7)
           +crater(p*30.0+s*2.3,30.0,0.3,fresh)*0.2*(1.0-mare*0.8)
           +crater(p*85.0+s*3.1,85.0,0.3,fresh)*0.08
           +crater(p*240.0+s*4.3,240.0,0.3,fresh)*0.03;
    h+=0.012*(nz(p,60.0+s)+0.5*nz(p,180.0)+0.25*nz(p,520.0));
    h-=mare*0.05;
    float hl=fbm(p*6.0+s,5)*0.5+0.5;
    alb=mix(uC2,uC1,mare*0.85);
    alb*=0.85+0.25*hl+0.08*nz(p,90.0+s);
    alb=mix(alb,uC2*1.3,clamp(fresh,0.0,1.0)*0.5);
    // rayons des cratères jeunes
    return h*uRelief;
  }
  if(uType==3){
    // Glace : croûte blanche, quelques plaines bleutées, réseau de fissures teintées.
    vec3 q=p+0.08*vec3(snoise(p*2.0+s),snoise(p*2.0+s+7.0),snoise(p*2.0+s+13.0));
    float plain=smoothstep(0.1,0.5,fbm(q*1.6+s,5));
    float c1=crack(q+s,3.0,0.035), c2=crack(q+s*1.3,7.5,0.03), c3=crack(q+s*2.1,19.0,0.035), c4=crack(q+s*2.9,48.0,0.05), c5=crack(q+s*3.7,130.0,0.06);
    float chaos=smoothstep(0.55,0.8,fbm(p*3.0+s+21.0,4)*0.5+0.5);
    alb=mix(uC1,uC2,plain*0.6);
    alb*=0.93+0.07*nz(p,40.0+s);
    alb=mix(alb,uC3,clamp(c1*0.9+c2*0.75+c3*0.55,0.0,1.0));
    alb=mix(alb,uC3*1.15,clamp(c4*0.35+c5*0.25,0.0,1.0));
    alb=mix(alb,uC4,chaos*0.45*(0.6+0.4*nz(p,25.0)));
    float fresh=0.0;
    float h=-0.35*(c1+c2*0.7+c3*0.5)+0.18*(crack(q+s,3.0,0.09)+crack(q+s*1.3,7.5,0.08))*0.5 // doubles crêtes
           -0.15*(c4+c5)+0.03*ridged(p+s,30.0)+chaos*0.05*nz(p,60.0)
           +crater(p*9.0+s,9.0,0.12,fresh)*0.25;
    return h*0.02*uRelief;
  }
  if(uType==4){
    // Monde nuageux : voiles en chevrons, cisaillés par la rotation, très peu contrastés.
    float lat=p.y;
    vec3 q=p+0.25*vec3(fbm(p*2.0+s,4),0.0,fbm(p*2.0+s+5.0,4));
    float v=fbm(vec3(q.x*1.5,abs(lat)*3.0+q.z*0.6,q.z*1.5)+s,6)*0.5+0.5;
    float fine=fbm(q*vec3(4.0,14.0,4.0)+s+9.0,5)*0.5+0.5;
    alb=mix(uC1,uC2,v);
    alb=mix(alb,uC3,smoothstep(0.55,0.85,fine)*0.35);
    alb=mix(alb,uC4,smoothstep(0.7,1.0,abs(lat))*0.4);
    return 0.0;
  }
  // Géante gazeuse : bandes déformées, turbulences aux frontières, tourbillons.
  vec3 w=p+0.06*vec3(fbm(p*3.0+s,5),fbm(p*3.0+s+3.0,5),fbm(p*3.0+s+6.0,5));
  float lat=w.y;
  float bands=sin(lat*21.0+1.7*fbm(vec3(p.x*2.0,lat*6.0,p.z*2.0)+s,5))*0.5+0.5;
  float edge=1.0-abs(bands*2.0-1.0);
  vec3 t=w+edge*0.06*vec3(snoise(w*14.0+s),0.0,snoise(w*14.0+s+2.0));
  float b2=sin(t.y*21.0+1.7*fbm(vec3(t.x*2.0,t.y*6.0,t.z*2.0)+s,6))*0.5+0.5;
  float zone=sin(t.y*7.0+s)*0.5+0.5;
  alb=mix(uC1,uC2,b2);
  alb=mix(alb,uC3,zone*0.35*(0.6+0.4*fbm(t*9.0+s,4)));
  alb*=0.92+0.1*nz(t,30.0+s);
  // grande tempête ovale et petites ovales blanches
  float storm=1.0-smoothstep(0.04,0.11,length(vec2(atan(p.z,p.x)-1.3,(p.y+0.33)*2.6)*vec2(0.55,1.0)));
  alb=mix(alb,uC4,storm*0.85);
  vec3 cell=floor(vec3(atan(p.z,p.x)*6.0,p.y*18.0,0.0)+s);
  vec3 o=hash33(cell);
  if(o.x>0.86){ vec2 c=vec2(atan(p.z,p.x)*6.0,p.y*18.0)+s-cell.xy-0.5-0.3*(o.yz-0.5); alb=mix(alb,uC2*1.15,(1.0-smoothstep(0.08,0.2,length(c*vec2(0.6,1.0))))*0.7); }
  return 0.0;
}

void main(){
  vec3 p=normalize(vObj);
  PIX=max(length(fwidth(p)),1e-5);
  vec3 alb;
  float h=surf(p,alb);
  vec3 Ng=normalize(vN);
  vec3 N=Ng;
  if(uType==1||uType==3){
    // gradient de la hauteur par différences finies dans le plan tangent (espace objet)
    vec3 t1=normalize(abs(p.y)<0.99?cross(p,vec3(0.0,1.0,0.0)):cross(p,vec3(1.0,0.0,0.0)));
    vec3 t2=cross(p,t1);
    float e=max(PIX*0.7,2e-5);
    vec3 a2;
    float h1=surf(normalize(p+t1*e),a2), h2=surf(normalize(p+t2*e),a2);
    vec3 nObj=normalize(p-(t1*(h1-h)+t2*(h2-h))/e);
    N=normalize(mat3(vR0,vR1,vR2)*nObj);
  }
  vec3 L=normalize(uSun-vW); vec3 V=normalize(cameraPosition-vW);
  float ndlG=dot(Ng,L), ndl=dot(N,L);
  float term=smoothstep(-0.04,0.08,ndlG);
  float diff;
  if(uType==1||uType==3){
    // roche/glace sans air : diffusion de type lunaire (Lommel-Seeliger mêlé de Lambert), bords non assombris
    float mu0=max(ndl,0.0), mu=max(dot(N,V),0.001);
    float ls=mu0/(mu0+mu);
    diff=mix(mu0,ls*2.0,uType==1?0.55:0.25);
  } else {
    diff=max(ndl,0.0);
  }
  vec3 col=alb*uLight*diff*term+alb*0.002;
  if(uType==3){ // reflet de la glace
    vec3 H=normalize(L+V);
    col+=uLight*pow(max(dot(N,H),0.0),60.0)*0.12*term;
  }
  if(uType==2||uType==4){ // assombrissement du limbe dans l'atmosphère
    float mu=max(dot(Ng,V),0.0);
    col*=0.55+0.45*pow(mu,0.35);
  }
  // Monde ardent : fissures de lave dans les plaines basses, visibles surtout côté nuit.
  if(uHot>0.0){
    float lowl=smoothstep(0.1,0.35,fbm(p*1.25+uSeed+4.0,5)+0.12*fbm(p*5.0+uSeed,3));
    float cr=crack(p+uSeed,3.5,0.05)+0.7*crack(p+uSeed*1.4,9.0,0.05)+0.4*crack(p+uSeed*2.2,24.0,0.07);
    float lava=clamp(cr,0.0,1.0)*(0.25+0.75*lowl);
    float night=1.0-smoothstep(-0.2,0.25,ndlG);
    col+=vec3(1.0,0.32,0.06)*lava*uHot*(0.15+1.1*night);
  }
  if(uDev>0.0){
    float n=snoise(p*70.0+uSeed)*0.5+0.5, m=fbm(p*6.0+uSeed+11.0,4)*0.5+0.5;
    float th=1.0-uDev*0.55;
    float lit=smoothstep(th,th+0.04,n*0.5+m*0.5);
    col+=vec3(1.0,0.66,0.34)*lit*(1.0-smoothstep(-0.15,0.05,ndlG))*1.2;
  }
  gl_FragColor=vec4(col,1.0);
}`;

export const RIM_FS = /* glsl */`
uniform vec3 uSun; uniform vec3 uColor; uniform float uStr;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW); vec3 L=normalize(uSun-vW);
  float fr=pow(1.0-abs(dot(N,V)),4.0);
  gl_FragColor=vec4(uColor*fr*smoothstep(-0.3,0.5,dot(N,L))*uStr,1.0);
}`;

// Étoile : granulation (cellules de convection), taches, facules, assombrissement centre-bord.
export const SUN_FS = /* glsl */`
uniform float uTime; uniform float uCat; uniform float uFlash; uniform float uDim; uniform float uNear;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
vec3 h33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// Voronoï : distance au bord de cellule (F2 - F1).
float cells(vec3 q, float t){
  vec3 i=floor(q), f=fract(q); float d1=9.0, d2=9.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z); vec3 o=h33(i+g);
    o=0.5+0.4*sin(t*0.4+6.2831*o);
    float d=length(g+o-f);
    if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d;
  }
  return d2-d1;
}
void main(){
  vec3 p=normalize(vObj);
  float PIX=max(length(fwidth(p)),1e-5);
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
  float mu=max(dot(N,V),0.0);
  float t=uTime;
  // granulation, à deux échelles, effacée quand elle devient plus fine qu'un pixel
  float g1=smoothstep(0.0,0.35,cells(p*55.0+vec3(0.0,t*0.01,0.0),t))*(1.0-smoothstep(0.1,0.4,PIX*55.0));
  float g2=smoothstep(0.0,0.35,cells(p*160.0,t*1.5))*(1.0-smoothstep(0.1,0.4,PIX*160.0));
  float gran=0.5+0.5*(g1*0.7+g2*0.3)-0.5*(1.0-smoothstep(0.1,0.4,PIX*55.0))*0.0;
  float sup=fbm(p*6.0+vec3(t*0.004),4)*0.5+0.5;
  float n=fbm(p*4.0+vec3(0.0,t*0.02,0.0),4);
  vec3 c=mix(uC1,uC2,clamp(0.4+n*0.22+gran*0.38,0.0,1.0));
  // taches solaires : ombre et pénombre, dans deux bandes de latitude
  float belt=smoothstep(0.45,0.2,abs(abs(p.y)-0.3));
  float sn=fbm(p*7.0+11.0+vec3(t*0.002),4)*0.5+0.5;
  float spot=smoothstep(0.76,0.8,sn)*belt;
  float umbra=smoothstep(0.81,0.84,sn)*belt;
  c*=1.0-spot*0.5-umbra*0.4;
  // facules : régions brillantes vers le bord
  float fac=smoothstep(0.55,0.75,sup)*pow(1.0-mu,1.5);
  c+=uC2*fac*0.35;
  // assombrissement centre-bord
  c*=0.32+0.68*pow(mu,0.55);
  // Éruptions : des régions actives qui s'embrasent tour à tour (rubans brillants, puis retombée).
  for(int k=0;k<3;k++){
    float per=7.0+2.3*float(k), ph=fract(uTime/per+0.37*float(k)), id=floor(uTime/per+0.37*float(k));
    vec3 hh=h33(vec3(id,float(k),3.1));
    float lat=(hh.y-0.5)*0.9, lon=hh.x*6.2831;
    vec3 ctr=normalize(vec3(cos(lon)*cos(lat),sin(lat),sin(lon)*cos(lat)));
    float d=length(p-ctr);
    float env=smoothstep(0.0,0.06,ph)*pow(1.0-ph,2.5);
    float rib=smoothstep(0.55,0.9,fbm(p*45.0+hh*10.0,4)*0.5+0.5);
    c+=vec3(1.0,0.95,0.8)*exp(-d*d/0.004)*(0.4+1.6*rib)*env*1.6;
  }
  c=mix(c,uC3*(0.85+gran*0.3),uCat*0.55);
  // de près : couleurs saturées (jaune-orangé), sinon le rendu délave tout en beige
  // le centre reste blanc-jaune éclatant, le bord vire à l'orangé
  c=mix(c,c*vec3(1.2,0.8,0.42)*(0.75+0.5*gran),uNear*(0.35+0.65*(1.0-mu)));
  c*=mix(1.0,0.55+0.9*gran,uNear); // granulation bien lisible de près
  gl_FragColor=vec4(c*(3.0+uFlash)*uDim,1.0);
}`;

// Couronne et protubérances, vues de près (billboard face caméra).
export const CORONA_FS = /* glsl */`
uniform float uTime; uniform float uR; uniform float uOn; uniform float uDim;
uniform float uFP; uniform float uFA; uniform float uFK; // grande éruption (anomalie) : avancement, angle, intensité
varying vec2 vUv;
${NOISE}
// Une éruption en trois temps (ph : 0 → 1) :
// 1. des boucles magnétiques s'élèvent du bord : quelques filaments fins, torsadés, ancrés sur deux pieds brillants ;
// 2. les boucles se rompent ;
// 3. une éjection part dans l'espace : un front pâle en arc, une cavité sombre, un cœur chaud (comme les vraies CME).
vec3 erupt(float da, float x, float ph, float big, float seed){
  vec3 c=vec3(0.0);
  float rise=smoothstep(0.0,0.5,ph), brk=1.0-smoothstep(0.5,0.68,ph);
  float H=(0.04+0.32*rise)*big;
  float tw=fbm(vec3(da*18.0,x*12.0,uTime*0.4+seed),3)*0.5+0.5;
  for(int i=0;i<4;i++){
    float fi=float(i);
    float o=(fi-1.5)*0.010*big;
    float d=abs(length(vec2(da*(1.25+0.08*fi),x))-(H+o+0.006*sin(da*30.0+uTime*1.5+fi*2.0)));
    float w=(0.00012+0.0006*rise)*big;
    float strand=exp(-d*d/w)*step(0.0,x)*smoothstep(1.0,0.25,abs(da)*1.3/max(H,0.02));
    c+=mix(vec3(1.0,0.36,0.12),vec3(1.0,0.78,0.45),tw)*strand*(0.5+0.6*tw)*brk*smoothstep(0.0,0.06,ph);
  }
  float fp=abs(abs(da)*1.25-H);
  c+=vec3(1.0,0.9,0.7)*exp(-(fp*fp*900.0+x*x*900.0)/big)*smoothstep(0.0,0.1,ph)*brk*1.4;
  float e=max(ph-0.5,0.0)*2.0;
  if(e>0.0){
    float Rf=H+e*1.1*big;
    float L=length(vec2(da*1.05,x));
    float cone=smoothstep(1.0,0.3,abs(da)/max(Rf*0.9,0.05))*step(0.0,x);
    float fade=1.0-smoothstep(0.55,1.0,e);
    float front=exp(-pow((L-Rf)/(0.012+0.05*e*big),2.0));
    float cav=smoothstep(Rf*0.95,Rf*0.5,L);
    float core=exp(-pow(length(vec2(da*1.3,x-Rf*0.55))/(0.02+0.12*e*big),2.0));
    float wisps=fbm(vec3(da*10.0,L*6.0-e*3.0,seed),3)*0.5+0.5;
    c+=cone*fade*(vec3(1.0,0.92,0.8)*front*(0.5+0.7*wisps)*0.9 - vec3(0.15,0.12,0.1)*cav*0.4 + vec3(1.0,0.55,0.25)*core*0.9);
  }
  return max(c,0.0);
}
void main(){
  vec2 q=(vUv-0.5)*2.0; // en unités de demi-taille du panneau
  float r=length(q)/uR; // 1 = bord de l'étoile
  if(r<0.985){ discard; }
  float a=atan(q.y,q.x);
  float x=r-1.0;
  // couronne : rayons fins qui partent de l'étoile
  float streak=fbm(vec3(cos(a)*3.0,sin(a)*3.0,uTime*0.02),5)*0.5+0.5;
  float fine=snoise(vec3(a*40.0,x*2.0-uTime*0.03,0.0))*0.5+0.5;
  float cor=exp(-x*5.0)*(0.35+0.65*streak)*(0.7+0.3*fine);
  // protubérances : arches de plasma qui s'élèvent du bord
  float prom=0.0;
  float n=fbm(vec3(cos(a)*16.0,sin(a)*16.0,x*3.0-uTime*0.05),5);
  float sel=smoothstep(0.35,0.6,fbm(vec3(cos(a)*2.0,sin(a)*2.0,uTime*0.01+5.0),3)*0.5+0.5);
  prom=smoothstep(0.25,0.6,n)*exp(-x*18.0)*sel;
  vec3 col=vec3(1.0,0.82,0.6)*cor*0.9+vec3(1.0,0.38,0.18)*prom*1.3;
  // Tempêtes ordinaires : petites éruptions, de temps en temps, ici et là sur le bord.
  for(int k=0;k<2;k++){
    float per=11.0+5.0*float(k), ph=fract(uTime/per+0.5*float(k)), id=floor(uTime/per+0.5*float(k));
    float ae=fract(sin(id*91.7+float(k)*13.1)*43758.5)*6.2831;
    col+=erupt(atan(sin(a-ae),cos(a-ae)), x, ph, 0.55, id)*0.8;
  }
  // Grande éruption (celle que captent les panneaux, ou une anomalie) : la même, en géante.
  if(uFK>0.0) col+=uFK*erupt(atan(sin(a-uFA),cos(a-uFA)), x, uFP, 1.6, 7.0)*1.5;
  col*=smoothstep(0.985,1.01,r);
  gl_FragColor=vec4(col*uOn*uDim,1.0);
}`;


export const RING_VS = /* glsl */`
varying vec3 vObj; varying vec3 vW;
void main(){ vObj=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const RING_FS = /* glsl */`
uniform float uIn; uniform float uOut; uniform vec3 uC; uniform float uSeed; uniform vec3 uLight;
varying vec3 vObj; varying vec3 vW;
${NOISE}
void main(){
  float r=length(vObj.xy);
  float t=(r-uIn)/(uOut-uIn);
  float band=snoise(vec3(r*5.0,uSeed,0.0))*0.5+0.5;
  band=mix(band,snoise(vec3(r*31.0,uSeed,1.0))*0.5+0.5,0.4);
  float gap=1.0-(1.0-smoothstep(0.0,0.025,abs(t-0.62)))*0.9;
  float a=smoothstep(0.0,0.04,t)*smoothstep(1.0,0.93,t)*(0.15+0.75*band)*gap;
  gl_FragColor=vec4(uC*uLight*(0.35+band*0.5),a*0.9);
}`;

// ---------------------------------------------------------------- ciel

export const SKY_VS = /* glsl */`
varying vec3 vObj;
void main(){ vObj=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

// Fond diffus (Voie lactée, poussières, nébuleuses), cuit une fois dans une cubemap.
export const SKY_BAKE_FS = /* glsl */`
uniform mat3 uGal; varying vec3 vObj;
${NOISE}
void main(){
  vec3 d=uGal*normalize(vObj);
  float b=d.y, l=atan(d.z,d.x);
  float core=exp(-l*l*0.9);
  float width=0.085+0.06*core;
  float warp=fbm(d*3.0,4)*0.045;
  float band=exp(-pow((b+warp)/width,2.0));
  float bulge=exp(-(b*b/0.02+l*l/0.09));
  float mot=fbm(d*9.0,6)*0.5+0.5;
  float glow=band*(0.3+0.25*core)*(0.35+0.9*mot)+bulge*0.15;
  float dust=smoothstep(0.48,0.72,fbm(d*7.0+vec3(fbm(d*3.0,3)),7)*0.5+0.5);
  float lane=exp(-pow((b-0.006+fbm(d*5.0,4)*0.035)/(width*0.28),2.0));
  glow*=1.0-clamp(dust*band*0.45+lane*0.3*(0.4+0.6*mot),0.0,0.7);
  // Teinte de la bande : bleus et violets froids sur les bras, or chaud vers le centre.
  float hue=fbm(d*2.2+7.0,4)*0.5+0.5, hue2=fbm(d*4.5+19.0,3)*0.5+0.5;
  vec3 cool=mix(vec3(0.38,0.48,1.0),vec3(0.72,0.44,1.0),smoothstep(0.35,0.7,hue));
  cool=mix(cool,vec3(0.32,0.82,0.95),smoothstep(0.6,0.85,hue2)*0.6);
  vec3 tint=mix(cool,vec3(1.0,0.7,0.62),clamp(core*0.35+bulge*0.2,0.0,1.0));
  vec3 col=tint*glow*0.065;
  // Régions d'hydrogène ionisé : petits amas roses le long de la bande.
  float hii=pow(max(fbm(d*8.0+11.0,5),0.0),2.5)*band*(0.5+mot);
  col+=vec3(1.0,0.22,0.48)*hii*0.12;
  // Nébuleuses par réflexion : voiles bleus plus diffus.
  float refl=pow(max(fbm(d*4.0+31.0,5)-0.05,0.0),2.0)*(0.25+band);
  col+=vec3(0.25,0.5,1.0)*refl*0.05;
  // Quelques voiles très faibles hors de la bande, pour que le fond ne soit pas uniformément gris.
  float wisp=pow(max(fbm(d*1.6+53.0,5),0.0),2.0);
  col+=mix(vec3(0.35,0.2,0.6),vec3(0.1,0.45,0.5),hue2)*wisp*0.012;
  col+=vec3(0.0006,0.0007,0.0012);
  gl_FragColor=vec4(col,1.0);
}`;

// Ciel affiché : fond cuit + étoiles nettes calculées au pixel près.
export const SKY_FS = /* glsl */`
uniform samplerCube uDiffuse; uniform float uPix;
varying vec3 vObj;
vec3 h33(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec3 stars(vec3 d,float s,float prob,float bright,float size){
  vec3 c=floor(d*s);
  vec3 h=h33(c);
  if(h.x>prob) return vec3(0.0);
  vec3 sp=normalize(c+0.25+0.5*h33(c+17.13));
  float dist=length(d-sp);
  float r=uPix*size;
  float m=pow(h.y,14.0)*bright+0.004*bright;
  vec3 tint=mix(vec3(0.72,0.82,1.0),vec3(1.0,0.82,0.62),h.z);
  tint=mix(tint,vec3(1.0),0.4);
  return tint*m*exp(-dist*dist/(r*r));
}
void main(){
  vec3 d=normalize(vObj);
  vec3 col=textureCube(uDiffuse,d).rgb;
  float dens=clamp(dot(col,vec3(4.0)),0.0,1.0);
  // Étoiles fines et peu nombreuses : une poussière discrète, quelques-unes un peu plus vives.
  col+=stars(d,520.0,0.015+0.06*dens,0.5,0.45);
  col+=stars(d,200.0,0.05+0.05*dens,0.9,0.45);
  col+=stars(d,70.0,0.1,1.8,0.5);
  gl_FragColor=vec4(col,1.0);
}`;
