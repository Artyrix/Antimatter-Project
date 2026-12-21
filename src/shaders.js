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

// uType : 1 roche nue, 2 géante gazeuse.
export const PLANET_FS = /* glsl */`
uniform vec3 uSun; uniform float uSeed; uniform int uType;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform vec3 uC4;
uniform float uDev; uniform vec3 uLight; uniform float uHot;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
vec3 hash33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// Cratères (bruit cellulaire) : cuvette, rebord surélevé, éjectas ; fresh = cratère jeune et clair.
float crater(vec3 q, float keep, inout float fresh){
  float aa=1.0-smoothstep(0.12,0.45,length(fwidth(q)));
  if(aa<=0.0) return 0.0;
  vec3 i=floor(q), f=fract(q); float h=0.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z); vec3 o=hash33(i+g);
    if(o.z>keep) continue;
    float r=0.18+0.3*o.y;
    float d=length(g+o-f)/r;
    if(d>2.2) continue;
    float bowl=d<1.0 ? (d*d-1.0) : 0.0;
    float rim=exp(-pow((d-1.0)/0.18,2.0))*0.35;
    float ej=0.12*exp(-max(d-1.0,0.0)*3.0)*smoothstep(0.95,1.2,d)*(1.0-smoothstep(1.8,2.2,d));
    h+=(bowl+rim+ej)*r;
    if(o.x>0.95) fresh=max(fresh,(1.0-smoothstep(0.8,2.2,d))*aa);
  }
  return h*aa;
}
void main(){
  vec3 p=normalize(vObj);
  vec3 N=normalize(vN); vec3 L=normalize(uSun-vW);
  float ndl=dot(N,L);
  vec3 albedo;
  float bump=0.0;
  if(uType==1){
    // Corps rocheux : mers sombres et lisses, hauts plateaux clairs criblés de cratères.
    float mare=smoothstep(0.08,0.32,fbm(p*1.25+uSeed+4.0,5)+0.12*fbm(p*5.0+uSeed,3));
    float hl=fbm(p*6.0+uSeed,6);
    float fresh=0.0;
    float h=crater(p*5.0+uSeed,0.35,fresh)*1.0
           +crater(p*14.0+uSeed*1.7,0.3,fresh)*0.4*(1.0-mare*0.75)
           +crater(p*38.0+uSeed*2.3,0.3,fresh)*0.15*(1.0-mare*0.85);
    bump=h*0.01;
    albedo=mix(uC2,uC1,mare*0.85);
    albedo*=0.88+0.22*(hl*0.5+0.5);
    albedo=mix(albedo,uC2*1.25,clamp(fresh,0.0,1.0)*0.5);
  }
  // Relief : perturbation de la normale par le gradient de la hauteur à l'écran.
  if(uType==1){
    vec3 dpx=dFdx(vW), dpy=dFdy(vW);
    float dhx=dFdx(bump), dhy=dFdy(bump);
    vec3 r1=cross(dpy,N), r2=cross(N,dpx);
    float det=dot(dpx,r1);
    vec3 grad=sign(det)*(dhx*r1+dhy*r2);
    N=normalize(abs(det)*N-grad*2.5);
    ndl=dot(N,L);
  }
  if(uType!=1){
    float turb=fbm(p*vec3(1.6,5.0,1.6)+uSeed,7)*0.7;
    float b=sin((p.y*7.0+turb)*3.14159)*0.5+0.5;
    albedo=mix(uC1,uC2,b);
    albedo=mix(albedo,uC3,smoothstep(0.1,0.6,fbm(p*vec3(3.0,11.0,3.0)+uSeed+3.0,5))*0.45);
    float storm=1.0-smoothstep(0.05,0.12,length(vec2(p.x-0.75,(p.y+0.32)*1.7)));
    albedo=mix(albedo,uC4,storm*step(0.0,p.z)*0.8);
  }
  float diff=max(ndl,0.0)*smoothstep(-0.05,0.08,ndl);
  vec3 col=albedo*uLight*diff+albedo*0.002;
  // Monde ardent : fissures de lave dans les plaines basses, visibles surtout côté nuit.
  if(uHot>0.0){
    float lowl=smoothstep(0.1,0.35,fbm(p*1.25+uSeed+4.0,5)+0.12*fbm(p*5.0+uSeed,3));
    float cr=1.0-smoothstep(0.0,0.05,abs(fbm(p*7.0+uSeed+9.0,5)));
    float lava=cr*(0.25+0.75*lowl);
    float night=1.0-smoothstep(-0.2,0.25,ndl);
    col+=vec3(1.0,0.32,0.06)*lava*uHot*(0.15+1.1*night);
  }
  if(uDev>0.0){
    float n=snoise(p*70.0+uSeed)*0.5+0.5, m=fbm(p*6.0+uSeed+11.0,4)*0.5+0.5;
    float th=1.0-uDev*0.55;
    float lit=smoothstep(th,th+0.04,n*0.5+m*0.5);
    col+=vec3(1.0,0.66,0.34)*lit*(1.0-smoothstep(-0.15,0.05,ndl))*1.2;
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

export const SUN_FS = /* glsl */`
uniform float uTime; uniform float uCat; uniform float uFlash; uniform float uDim;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p=normalize(vObj);
  float n=fbm(p*4.0+vec3(0.0,uTime*0.02,0.0),4);
  float g=snoise(p*40.0+vec3(uTime*0.06))*0.5+0.5;
  vec3 c=mix(uC1,uC2,clamp(0.7+n*0.3+g*0.15,0.0,1.0));
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
  float mu=max(dot(N,V),0.0);
  c*=0.4+0.6*pow(mu,0.5);
  c=mix(c,uC3*(0.85+g*0.3),uCat*0.55);
  gl_FragColor=vec4(c*(3.0+uFlash)*uDim,1.0);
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
