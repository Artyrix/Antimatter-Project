// Shaders GLSL : planètes procédurales, nuages, atmosphère, étoile, anneaux, nébuleuse.

// Bruit simplex 3D (Ashima Arts / Stefan Gustavson, licence MIT).
const NOISE = /* glsl */`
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
float fbm6(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*snoise(p);p=p*2.02+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float fbm4(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*snoise(p);p=p*2.03+vec3(4.1,1.3,7.7);a*=.5;}return s;}
`;

export const BODY_VS = /* glsl */`
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main(){
  vObj=position;
  vN=normalize(mat3(modelMatrix)*normal);
  vec4 w=modelMatrix*vec4(position,1.0);
  vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

// uType : 0 planète tellurique habitable, 1 roche nue, 2 géante gazeuse.
export const PLANET_FS = /* glsl */`
uniform vec3 uSun; uniform float uSeed; uniform int uType;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform vec3 uC4;
uniform float uDev; uniform float uFlash; uniform vec3 uLight;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p=normalize(vObj);
  vec3 N=normalize(vN); vec3 L=normalize(uSun-vW); vec3 V=normalize(cameraPosition-vW);
  float ndl=dot(N,L);
  vec3 albedo; float spec=0.; float land=0.;
  if(uType==0){
    float h=fbm6(p*1.7+uSeed)+fbm4(p*7.0+uSeed*2.0)*0.10;
    if(h<0.0){
      albedo=mix(uC2,uC1,smoothstep(0.0,-0.35,h));
      albedo=mix(albedo,uC2*1.6,smoothstep(-0.04,0.0,h)*0.6);
      spec=1.0;
    } else {
      land=1.0;
      albedo=mix(uC3,uC4,smoothstep(0.0,0.4,h));
      float dry=fbm4(p*3.0+uSeed+5.0);
      albedo=mix(albedo,vec3(0.52,0.42,0.28),smoothstep(0.05,0.4,dry)*(1.0-abs(p.y))*0.8);
      albedo=mix(albedo,vec3(0.36,0.33,0.30),smoothstep(0.32,0.55,h));
    }
    float ice=smoothstep(0.84,0.9,abs(p.y)+fbm4(p*5.0)*0.08);
    albedo=mix(albedo,vec3(0.70,0.75,0.82),ice);
    spec*=1.0-ice;
  } else if(uType==1){
    float h=fbm6(p*2.6+uSeed);
    float cr=smoothstep(0.55,0.72,snoise(p*9.0+uSeed)*0.5+0.5);
    albedo=mix(uC1,uC2,clamp(h*0.7+0.5,0.0,1.0));
    albedo*=1.0-cr*0.3;
    land=1.0;
  } else {
    float turb=fbm6(p*vec3(1.4,4.0,1.4)+uSeed)*0.9;
    float b=sin((p.y*6.0+turb)*3.14159)*0.5+0.5;
    albedo=mix(uC1,uC2,b);
    albedo=mix(albedo,uC3,smoothstep(0.1,0.6,fbm4(p*vec3(3.0,9.0,3.0)+uSeed+3.0))*0.55);
    float storm=1.0-smoothstep(0.06,0.14,length(vec2(p.x-0.75,(p.y+0.32)*1.6)+vec2(p.z*0.0)));
    albedo=mix(albedo,uC4,storm*step(0.0,p.z)*0.9);
  }
  float diff=clamp(ndl*1.1+0.04,0.0,1.0);
  vec3 col=albedo*uLight*diff+albedo*0.012;
  vec3 H=normalize(L+V);
  col+=uLight*pow(max(dot(N,H),0.0),70.0)*spec*0.45*step(0.0,ndl);
  float night=1.0-smoothstep(-0.15,0.1,ndl);
  if(uDev>0.0){
    float n=snoise(p*60.0+uSeed)*0.5+0.5;
    float m=fbm4(p*6.0+uSeed+11.0)*0.5+0.5;
    float v=n*0.55+m*0.45;
    float th=1.0-uDev*0.6;
    float lit=smoothstep(th,th+0.04,v)*land;
    col+=vec3(0.35,0.85,1.0)*lit*(0.2+night*2.4);
  }
  float fr=pow(1.0-max(dot(N,V),0.0),3.0);
  col+=vec3(0.4,0.9,1.0)*fr*uFlash*1.6;
  gl_FragColor=vec4(col,1.0);
}`;

export const CLOUDS_FS = /* glsl */`
uniform vec3 uSun; uniform float uTime; uniform float uSeed; uniform vec3 uLight;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p=normalize(vObj);
  float c=fbm6(p*2.3+vec3(uTime*0.004,0.0,uSeed))+fbm4(p*7.0+uSeed)*0.25;
  float a=smoothstep(0.08,0.55,c)*0.9;
  vec3 N=normalize(vN); vec3 L=normalize(uSun-vW);
  float diff=clamp(dot(N,L)*1.1+0.05,0.0,1.0);
  gl_FragColor=vec4(uLight*diff*0.82+0.01,a*(0.25+0.75*diff)*0.9);
}`;

export const ATMO_FS = /* glsl */`
uniform vec3 uSun; uniform vec3 uColor; uniform float uStr;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW); vec3 L=normalize(uSun-vW);
  float fr=pow(1.0-abs(dot(N,V)),2.6);
  float lit=smoothstep(-0.35,0.5,dot(N,L));
  gl_FragColor=vec4(uColor*fr*lit*uStr,1.0);
}`;

export const SUN_FS = /* glsl */`
uniform float uTime; uniform float uCat; uniform float uFlash;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p=normalize(vObj);
  float n=fbm4(p*4.0+vec3(0.0,uTime*0.02,0.0));
  float g=snoise(p*28.0+vec3(uTime*0.08))*0.5+0.5;
  vec3 c=mix(uC1,uC2,clamp(n*0.6+0.5+g*0.25,0.0,1.0));
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
  float mu=max(dot(N,V),0.0);
  c*=0.45+0.55*pow(mu,0.45);
  c=mix(c,uC3*(0.8+g*0.6),uCat*0.65);
  gl_FragColor=vec4(c*(2.6+uFlash*2.0),1.0);
}`;

export const RING_VS = /* glsl */`
varying vec3 vObj;
void main(){ vObj=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

export const RING_FS = /* glsl */`
uniform float uIn; uniform float uOut; uniform vec3 uC; uniform float uSeed;
varying vec3 vObj;
${NOISE}
void main(){
  float r=length(vObj.xy);
  float t=(r-uIn)/(uOut-uIn);
  float band=snoise(vec3(r*5.0,uSeed,0.0))*0.5+0.5;
  band=mix(band,snoise(vec3(r*23.0,uSeed,1.0))*0.5+0.5,0.35);
  float gap=1.0-smoothstep(0.02,0.0,abs(t-0.62))*0.9;
  float a=smoothstep(0.0,0.04,t)*smoothstep(1.0,0.92,t)*(0.15+0.7*band)*gap;
  gl_FragColor=vec4(uC*(0.5+band*0.6),a*0.85);
}`;

export const SKY_VS = /* glsl */`
varying vec3 vObj;
void main(){ vObj=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

export const SKY_FS = /* glsl */`
varying vec3 vObj;
${NOISE}
void main(){
  vec3 d=normalize(vObj);
  float n=fbm4(d*2.2+3.0);
  float m=fbm4(d*4.5+11.0);
  float band=exp(-pow(d.y*2.4+n*0.7,2.0)*1.4);
  vec3 c=mix(vec3(0.12,0.03,0.20),vec3(0.02,0.13,0.20),smoothstep(-0.3,0.4,m));
  float dens=smoothstep(-0.15,0.7,n+0.3*m)*band;
  float dust=smoothstep(0.05,0.45,fbm4(d*9.0+2.0));
  vec3 col=c*dens*1.5*(1.0-dust*0.65);
  col+=vec3(0.30,0.08,0.32)*pow(max(n+0.15,0.0),3.0)*band*0.9;
  col+=vec3(0.003,0.003,0.008);
  gl_FragColor=vec4(col,1.0);
}`;
