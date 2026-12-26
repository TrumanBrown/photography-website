/**
 * The night drive's shaders. Everything stands in road space (`s` along, `d`
 * across) and is bent onto the road in the vertex shader from a table of
 * points (pathFrom in road.ts), so nothing is rebuilt as the car moves. There
 * are two lights and no sun: the low beams and the one you steer.
 *
 * Texture reads inside branches use textureLod or textureGrad, or Direct3D
 * takes most of a minute to compile them (hobby-pages lesson 56).
 */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
`;

/** Puts a point on the road, then on the screen. */
const PLACE = `
uniform sampler2D uPath; uniform float uCar; uniform vec4 uView; uniform vec3 uProj; uniform float uFlip;
out vec3 vP; out vec3 vE;
vec4 path(float s){ float p=clamp(s-uCar+10.0,0.0,126.0),i=floor(p); return mix(texelFetch(uPath,ivec2(int(i),0),0),texelFetch(uPath,ivec2(int(i)+1,0),0),p-i); }
vec3 eyed(vec3 p){ vec3 q=p-vec3(uView.z,uView.w,0.0); return vec3(uView.x*q.x+uView.y*q.z,q.y,uView.x*q.z-uView.y*q.x); }
vec4 shown(vec3 e){ float w=-e.z; return vec4(uProj.x*e.x,uProj.y*e.y+uProj.z*w,(w*160.25-80.0)/159.75,w); }
/** \`uFlip\` is -1 for the picture in the wet road: the same things, upside down under it. */
vec4 stand(float s,float d,float h,out vec4 a){ a=path(s); float c=cos(a.w),n=sin(a.w); vP=vec3(a.x+c*d,a.y+h,a.z+n*d); vE=eyed(vP); return shown(uFlip<0.0?eyed(vec3(vP.x,a.y-h,vP.z)):vE); }
/** A direction beside the road, turned with it. */
vec3 turned(vec3 v,float a){ return vec3(cos(a)*v.x+sin(a)*v.z,v.y,sin(a)*v.x-cos(a)*v.z); }
`;

/** The two lights, the wet air, and how it all goes to the screen. */
const LIGHT = `
in vec3 vP; in vec3 vE;
uniform vec4 uBeam; uniform vec4 uView; uniform float uFlip;
float sm(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.0,1.0); return t*t*(3.0-2.0*t); }
/** The low beams: a wide wash with a cut-off that lifts to the right, a hot patch down the road, and a little spill up into the trees. */
float lamps(vec3 p){ vec3 a=p-vec3(uView.z,0.72,-1.7); float ahead=max(-a.z,0.25); vec2 t=a.xy/ahead; float d2=dot(a,a);
  float low=sm(0.10+0.05*sm(-0.05,0.3,t.x),-0.015,t.y); float x2=t.x*t.x;
  float i=low*(exp(-x2/0.62)*1.0+exp(-x2/0.07)*exp(-pow((t.y+0.03)/0.07,2.0))*1.7)+0.30*exp(-max(t.y,0.0)*1.5)*exp(-x2/1.5);
  return i*270.0/(d2+150.0)*sm(0.0,0.8,-a.z)*mix(0.22,1.0,sm(-0.34,-0.10,t.y)); }
float beam(vec3 e){ float z=max(-e.z,0.2); vec2 t=(e.xy/z-uBeam.xy)/uBeam.zw; float d=length(t); return sm(1.15,0.45,d)*sm(94.0,44.0,z)*(0.55+0.45*sm(1.0,0.0,d))*1300.0/(z*z+1000.0); }
const vec3 WARM=vec3(1.0,0.86,0.66); const vec3 COOL=vec3(0.95,0.98,1.0); const vec3 MOON=vec3(0.010,0.014,0.020);
/** Light on a surface: \`soft\` lets it wrap round things that aren't a flat wall. */
vec3 lit(vec3 n,float soft){ vec3 l=normalize(vec3(uView.z,0.72,-1.2)-vP),b=normalize(vec3(uView.z+0.5,1.7,0.3)-vP);
  return WARM*lamps(vP)*mix(max(dot(n,l),0.0),1.0,soft)+COOL*beam(vE)*mix(max(dot(n,b),0.0),1.0,soft)+MOON*(0.6+0.4*n.y); }
/** A wet surface's glint back at the car, from both. */
vec3 glint(vec3 n,float tight){ vec3 v=normalize(vec3(uView.z,uView.w,0.0)-vP); vec3 l=normalize(vec3(uView.z,0.72,-1.2)-vP),b=normalize(vec3(uView.z+0.5,1.7,0.3)-vP);
  return WARM*lamps(vP)*pow(max(dot(n,normalize(l+v)),0.0),tight)+COOL*beam(vE)*pow(max(dot(n,normalize(b+v)),0.0),tight); }
/** The night itself, thicker down the road. */
vec3 night(vec2 t){ float up=sm(-0.02,0.42,t.y); vec3 far=mix(vec3(0.0058,0.0073,0.0092),vec3(0.0007,0.0011,0.0016),up); return far+vec3(0.013,0.0115,0.009)*exp(-t.x*t.x/0.16)*sm(0.24,0.0,t.y); }
vec3 air(vec3 c){ float d=length(vE); vec3 n=night(vE.xy/max(-vE.z,0.2)); c=mix(n,c,exp(-d*0.0095)); return mix(c,n,sm(78.0,101.0,d)); }
vec3 film(vec3 c){ c*=1.9; c=c*(2.51*c+0.03)/(c*(2.43*c+0.59)+0.14); return pow(clamp(c,0.0,1.0),vec3(0.4545)); }
/** The mirror picture keeps its light in square roots, so the dark parts survive 8 bits. */
vec4 seen(vec3 c,float a){ return uFlip<0.0?vec4(sqrt(clamp(c*0.7,0.0,1.0)),a):vec4(film(air(c)),a); }
vec3 bump(vec3 n,float h,float k){ vec3 x=dFdx(vE),y=dFdy(vE); vec3 a=cross(y,n),b=cross(n,x); float det=dot(x,a); vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b); return normalize(abs(det)*n-k*g); }
`;

const NOISE = `
uniform sampler2D uNoise;
float soft(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return textureLod(uNoise,(i+f+0.5)/256.0,0.0).r; }
`;

/* -------------------------------------------------------------- ground */

export const GROUND_V = `${HEAD}${PLACE}
in vec2 aAt; out vec2 vSD; out float vA;
float st(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.0,1.0); return t*t*(3.0-2.0*t); }
float ground(float s,float d){ float o=abs(d)-3.2; if(o<=0.0) return 0.0; float e=d<0.0?-1.0:1.0; float bank=1.05+1.05*sin(s*0.0213+e*1.7)+0.55*sin(s*0.0571+e*2.1);
  return -0.24*st(0.25,1.2,o)*(1.0-st(1.3,2.6,o))+bank*st(1.4,7.5,o)+0.07*st(0.8,2.0,o)*sin(s*1.1+d*0.9)*sin(d*1.3); }
out vec3 vN;
void main(){ float s=uCar+aAt.x,d=aAt.y; float h=ground(s,d); vec4 a; gl_Position=stand(s,d,h,a); vSD=vec2(s,d); vA=a.w;
  float e=0.35; vec3 n=normalize(vec3(ground(s,d-e)-ground(s,d+e),2.0*e,ground(s-e,d)-ground(s+e,d))); vN=turned(n,a.w); }`;

export const GROUND_F = `${HEAD}${LIGHT}${NOISE}
in vec2 vSD; in vec3 vN; in float vA; out vec4 o;
uniform sampler2DArray uGround; uniform sampler2D uMirror; uniform vec2 uSize; uniform float uTime; uniform float uWet;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  float s=vSD.x,d=vSD.y,off=abs(d); vec2 dx=dFdx(vSD),dy=dFdy(vSD); vec3 n=normalize(vN); float far=length(vE);
  float rag=(soft(vSD*2.1)-0.5)*0.35+(soft(vSD*9.0)-0.5)*0.12; float road=1.0-sm(3.2,3.34,off+rag*0.5);
  vec3 c; float puddle=0.0; float height=0.0; float leaf=0.0;
  if(road>0.0){
    vec3 t=textureGrad(uGround,vec3(vSD/2.3,0.0),dx/2.3,dy/2.3).rgb; height=dot(t,vec3(0.4));
    // Worn paler where the wheels run, patched here and there.
    float wheel=min(abs(abs(d-1.5)-0.75),abs(abs(d+1.5)-0.75)); c=t*mix(0.62,0.8,sm(0.45,0.05,wheel))*(0.75+0.5*soft(vSD*vec2(0.16,0.4)+3.0));
    c*=0.44;
    // Water stands in the wheel tracks and along the edges.
    float pool=soft(vSD*vec2(0.27,0.85))*0.62+soft(vSD*vec2(0.9,2.3)+11.0)*0.26+0.17*sm(0.5,0.05,wheel)+0.14*sm(2.4,3.2,off);
    puddle=sm(0.665,0.72,pool)*road;
    float worn=soft(vSD*6.0)*0.6+soft(vSD*17.0)*0.4;
    float edge=sm(0.062,0.045,abs(off-2.98)); float mid=sm(0.062,0.045,abs(d))*sm(0.02,0.05,fract(s/12.0))*sm(0.29,0.26,fract(s/12.0));
    float paint=sm(0.22,0.42,worn); c=mix(c,vec3(0.62,0.62,0.58),edge*paint*0.85*(1.0-puddle*0.75)); c=mix(c,vec3(0.70,0.47,0.10),mid*paint*0.9*(1.0-puddle*0.75));
    // Leaves stuck to the wet: thick at the edges, one here and there in the middle.
    vec2 g=vSD*3.1; vec2 cell=floor(g); float r=hash(cell); vec2 at=fract(g)-0.5-0.28*vec2(hash(cell+3.1)-0.5,hash(cell+7.7)-0.5);
    float turn=r*40.0; at=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*at; float ang=atan(at.y,at.x),rad=length(at);
    float point=abs(fract(ang/1.0472+0.5)-0.5)*2.0; float shape=0.155*(0.45+0.55*(1.0-point)*(0.75+0.25*cos(ang))+0.10*abs(sin(ang*13.0)))*(0.75+0.6*hash(cell+1.3))*sm(3.1,2.5,abs(ang)); float many=mix(0.05,0.62,sm(1.7,3.2,off+rag));
    leaf=step(r,many)*max(sm(shape,shape-0.025,rad),sm(0.012,0.004,abs(at.y))*step(at.x,0.0)*step(rad,0.15))*sm(34.0,20.0,far); vec3 lc=mix(vec3(0.20,0.085,0.025),vec3(0.36,0.22,0.06),hash(cell+5.0))*(0.4+0.6*hash(cell+9.0)); lc*=0.8+0.35*sm(0.02,0.0,abs(at.y)-0.004); c=mix(c,lc,leaf*(1.0-puddle*0.5)); }
  if(road<1.0){
    vec3 l=textureGrad(uGround,vec3(vSD/1.7,1.0),dx/1.7,dy/1.7).rgb,f=textureGrad(uGround,vec3(vSD/2.6,2.0),dx/2.6,dy/2.6).rgb,m=textureGrad(uGround,vec3(vSD/1.9,5.0),dx/1.9,dy/1.9).rgb;
    float q=soft(vSD*0.55)*0.6+soft(vSD*1.9)*0.4; float out1=off-3.2;
    vec3 v=mix(l*0.62,f*vec3(0.5,0.56,0.42),sm(0.42,0.6,q+out1*0.03)); v=mix(v,m*vec3(0.55,0.44,0.34),sm(0.55,0.72,soft(vSD*0.8+20.0)+0.03*out1)); v*=0.4+0.7*soft(vSD*3.3+7.0);
    height=mix(dot(v,vec3(0.5)),height,road); c=mix(v,c,road); }
  float near=sm(46.0,16.0,far); vec3 flatN=n; n=bump(n,height*(1.0-puddle),0.035*near);
  float drop=0.0;
  if(road>0.5&&far<24.0&&uTime>=0.0){
    // Raindrops landing: a ring that opens and goes.
    vec2 g=vSD*4.6; vec2 cell=floor(g); float t=uTime*2.6+hash(cell)*9.0; float k=fract(t); vec2 at=fract(g)-0.5-0.6*vec2(hash(cell+floor(t))-0.5,hash(cell+floor(t)+4.2)-0.5);
    float rad=length(at); drop=sm(0.045,0.0,abs(rad-k*0.2))*(1.0-k)*(1.0-k)*sm(20.0,6.0,far)*step(0.45,hash(cell+floor(t)*1.7)); n=normalize(n+vec3(at.x,0.0,at.y)*drop*3.0*(0.25+puddle)); }
  vec3 light=lit(n,mix(0.27,0.34,1.0-road)); vec3 col=c*light;
  if(road>0.0){
    // The wet road: what stands beyond it, upside down, smeared toward the car.
    float up=clamp(dot(normalize(-vE),flatN),0.0,1.0); float mirror=0.06+0.92*pow(1.0-up,4.0); float rough=(1.0-puddle)*(1.0-leaf);
    vec2 at=gl_FragCoord.xy/uSize; vec2 shake=(vec2(soft(vSD*vec2(9.0,13.0)),soft(vSD*vec2(12.0,17.0)+9.0))-0.5)*vec2(0.008,0.03)*(0.25+0.75*rough); float spread=mix(0.004,0.055,rough)*uWet; vec3 r=vec3(0.0);
    for(int i=0;i<5;i++){ float k=(float(i)-1.0)*spread; vec3 q=textureLod(uMirror,at+shake+vec2(0.0,k),0.6+rough*1.9).rgb; r+=q*q/0.7; }
    r/=5.0; col=mix(col,r*mix(1.15,1.5,puddle),mirror*mix(0.62,0.97,puddle)*road*(1.0-0.6*leaf));
    col+=glint(n,mix(90.0,500.0,puddle))*(0.10+0.55*puddle)*road+vec3(0.9,0.95,1.0)*drop*0.045*(lamps(vP)+beam(vE));
  }
  o=vec4(film(air(col)),1.0);
}`;

/* -------------------------------------------------------------- plants */

/** One of a kind: where it stands, how it's turned, its size and its seed. */
const EACH = `in vec4 iAt; in vec4 iTurn;`;

export const PLANT_V = `${HEAD}${PLACE}
in vec3 aPos; in vec3 aNor; in vec2 aUV; in float aKind; ${EACH}
uniform float uTime; out vec2 vUV; out vec3 vN; out float vSeed; out float vUp;
void main(){ float c=cos(iAt.w),n=sin(iAt.w); vec3 p=aPos*iTurn.x; p=vec3(c*p.x-n*p.z,p.y,n*p.x+c*p.z); vec3 q=vec3(c*aNor.x-n*aNor.z,aNor.y,n*aNor.x+c*aNor.z);
  // Wet leaves nod as the drops land.
  p.y-=aKind*aKind*0.03*(0.5+0.5*sin(uTime*2.3+iTurn.y*40.0+aPos.x*5.0)); p.x+=aKind*0.02*sin(uTime*1.1+iTurn.y*30.0);
  vec4 a; gl_Position=stand(iAt.x+p.z,iAt.y+p.x,iAt.z+p.y,a); vN=turned(q,a.w); vUV=aUV; vSeed=iTurn.y; vUp=aPos.y; }`;

export const PLANT_F = `${HEAD}${LIGHT}
in vec2 vUV; in vec3 vN; in float vSeed; in float vUp; out vec4 o; uniform sampler2D uSheet; uniform vec4 uTint;
void main(){ vec4 t=texture(uSheet,vUV); vec2 z=fwidth(vUV)*1024.0; float lod=log2(max(max(z.x,z.y),1.0)); float a=t.a*(1.0+0.22*lod);
  if(uFlip<0.0){ if(a<0.5) discard; a=1.0; } else { a=clamp((a-0.5)/max(fwidth(a),0.02)+0.5,0.0,1.0); if(a<0.04) discard; }
  vec3 n=normalize(vN); vec3 v=normalize(-vE); vec3 ve=normalize(vec3(uView.z,uView.w,0.0)-vP); if(dot(n,ve)<0.0) n=-n;
  vec3 c=t.rgb*uTint.rgb*mix(0.72,1.2,vSeed); c*=mix(0.45,1.0,sm(0.0,0.45,vUp));
  vec3 col=c*lit(n,0.38)*1.25+glint(n,24.0)*uTint.w*(0.3+c*2.0);
  o=seen(col,a); }`;

/* ------------------------------------------- trunks, limbs and posts */

export const SOLID_V = `${HEAD}${PLACE}
in vec3 aPos; in vec3 aNor; in vec2 aUV; in float aKind; ${EACH}
uniform float uTrunk; out vec2 vUV; out vec3 vN; flat out float vKind; out float vSeed; out float vUp;
void main(){ vec3 p,q; float c=cos(iAt.w),n=sin(iAt.w);
  if(uTrunk>0.5){ float t=aPos.x*6.28319,h=aPos.y*34.0,r=iTurn.x; float foot=exp(-h/0.38); r*=(1.0+0.85*foot)*(1.0-0.024*h); r*=1.0+(0.05+0.13*exp(-h/1.1))*sin(t*5.0+iTurn.y*31.0)+0.05*sin(t*3.0+h*0.4+iTurn.y*17.0);
    float lean=(iTurn.y-0.5)*0.035*h; p=vec3(cos(t)*r+lean,h,sin(t)*r); q=normalize(vec3(cos(t),0.35*foot,sin(t))); vUV=vec2(aPos.x*max(1.0,floor(iTurn.x*5.0+0.5)),h/1.5); vUp=h; }
  else { p=aPos*iTurn.x; p=vec3(c*p.x-n*p.z,p.y,n*p.x+c*p.z); q=vec3(c*aNor.x-n*aNor.z,aNor.y,n*aNor.x+c*aNor.z); vUV=aUV; vUp=aNor.y; }
  vec4 a; gl_Position=stand(iAt.x+p.z,iAt.y+p.x,iAt.z+p.y,a); vN=turned(q,a.w); vKind=aKind; vSeed=iTurn.y; }`;

export const SOLID_F = `${HEAD}${LIGHT}${NOISE}
in vec2 vUV; in vec3 vN; flat in float vKind; in float vSeed; in float vUp; out vec4 o; uniform sampler2DArray uGround; uniform vec2 uMoss;
void main(){ vec3 n=normalize(vN); vec2 dx=dFdx(vUV),dy=dFdy(vUV); vec3 c; float wet=0.05;
  if(vKind>8.5){ // The reflector throws the light straight back.
    float back=lamps(vP)+beam(vE); o=seen(vec3(1.0,0.62,0.16)*(0.05+back*2.6),1.0); return; }
  if(vKind>7.5){ c=vec3(0.26,0.26,0.245)*(0.55+0.45*soft(vUV*30.0+vSeed*50.0)); }
  else { bool rail=vKind>6.5; c=textureGrad(uGround,vec3(rail?vUV*vec2(0.6,0.5):vUV,rail?3.0:vKind),dx,dy).rgb; if(rail) c=mix(vec3(0.075,0.070,0.062),c*0.8,0.35); float h=dot(c,vec3(0.45)); float far=length(vE); n=bump(n,h,0.045*sm(20.0,6.0,far)*sm(0.05,0.4,dot(n,normalize(vec3(uView.z,uView.w,0.0)-vP))));
    c*=mix(0.72,1.05,vSeed); if(vKind>3.5&&vKind<6.0) c=mix(vec3(dot(c,vec3(0.4,0.4,0.2))),c,0.42)*vec3(1.05,0.98,0.9);
    // Moss: over the maples, up one side of the rest, thickest at the foot.
    vec2 m=vP.xz*0.0+vec2(vUV.x*3.0,vUV.y*2.2)+vSeed*37.0; float patchy=soft(m*vec2(1.0,0.55))*0.42+soft(m*vec2(3.7,2.6))*0.31+soft(m*vec2(13.0,9.0))*0.27; float grown=sm(0.97-uMoss.x,1.20-uMoss.x,patchy+uMoss.y*(exp(-vUp/0.9)*0.45)+0.12*n.x);
    if(grown>0.0){ vec3 g=textureGrad(uGround,vec3(vUV*1.7,5.0),dx*1.7,dy*1.7).rgb; float tuft=soft(vUV*vec2(58.0,46.0)+vSeed*9.0)*0.6+soft(vUV*vec2(140.0,110.0))*0.4; tuft=mix(0.5,tuft,sm(24.0,7.0,far)); vec3 moss=vec3(dot(g,vec3(0.3,0.5,0.2)))*mix(vec3(0.44,0.48,0.19),vec3(0.98,0.96,0.42),tuft)*(0.7+0.6*soft(m*2.3+5.0)); c=mix(c,moss*(0.45+0.8*tuft),grown); wet=0.02; n=bump(n,tuft*grown,0.012*sm(14.0,5.0,far)); } }
  o=seen(c*lit(n,0.10)*1.15+glint(n,30.0)*wet,1.0); }`;

/* ------------------------------------------------------------- animals */

export const BEAST_V = `${HEAD}${PLACE}
in vec2 aAt; uniform vec4 uOn; uniform vec4 uBody; uniform vec4 uGait; uniform vec4 uRect; uniform float uShade; out vec2 vUV; out vec2 vAt;
/* uOn: s, d, length, height. uBody: which way, how far off the ground, stretch, tilt. uGait: phase, sway, legs, wave count. */
void main(){ float u=aAt.x,v=aAt.y; vUV=uRect.xy+vec2(uBody.x>0.0?u:u,1.0-v)*uRect.zw; vAt=vec2(u,v);
  float away=1.0-u; float wave=sin(u*uGait.w*6.28319-uGait.x)*uGait.y*(0.25+0.9*away*away);
  // Each pair of feet swings in turn, under a body that bends against them.
  float low=1.0-smoothstep(0.0,0.55,v); float fore=exp(-pow((u-0.80)/0.09,2.0)),hind=exp(-pow((u-0.42)/0.10,2.0)); float swing=(fore*sin(uGait.x)-hind*sin(uGait.x))*uGait.z*low;
  vec2 q=vec2((u-0.5+swing)*uOn.z*uBody.z,v*uOn.w/uBody.z+wave*uOn.z*(0.35+0.65*v)); float t=uBody.w; q=vec2(q.x*cos(t)-q.y*sin(t),q.x*sin(t)+q.y*cos(t)); q.x*=uBody.x;
  vec4 a=path(uOn.x); vec3 foot=vec3(a.x+cos(a.w)*uOn.y,a.y,a.z+sin(a.w)*uOn.y); vec3 right=vec3(uView.x,0.0,uView.y);
  if(uShade>1.5){ // One lying down: a shadow in its own shape, close round it.
    vP=foot+right*q.x+vec3(0.0,q.y+uBody.y-0.012-0.022*uOn.z,0.0); }
  else if(uShade>0.5){ // Its shadow lies on the road behind it, longer the lower the lamps come in.
    vec3 lamp=vec3(uView.z,0.0,-1.7); vec3 way=foot-lamp; way.y=0.0; way=normalize(way); float reach=(v*uOn.w+uBody.y)*min(6.0,length(foot-lamp)/0.55); 
    float side=(u-0.5)*uOn.z*uBody.z*1.06*uBody.x; vP=foot+right*side+way*(reach-0.045); vec4 b=a; vP.y=a.y+0.006; }
  else vP=foot+right*q.x+vec3(0.0,q.y+uBody.y-0.012,0.0);
  vE=eyed(vP); gl_Position=shown(uFlip<0.0?eyed(vec3(vP.x,2.0*a.y-vP.y,vP.z)):vE); }`;

export const BEAST_F = `${HEAD}${LIGHT}
in vec2 vUV; in vec2 vAt; out vec4 o; uniform sampler2D uSheet; uniform vec4 uBody; uniform float uShade; uniform vec4 uRect; uniform float uShow; uniform float uKeep;
void main(){
  if(uShade>1.5){ o=vec4(0.0,0.0,0.0,textureLod(uSheet,vUV,2.6).a*0.62*uShow); return; }
  if(uShade>0.5){ float a=textureLod(uSheet,vUV,3.0).a; float foot=exp(-pow(vAt.y/0.26,2.0))*sm(0.0,0.2,vAt.x)*sm(1.0,0.84,vAt.x)*0.72; o=vec4(0.0,0.0,0.0,max(a*0.72*(1.0-0.55*vAt.y),foot)*sm(0.0,0.16,vAt.y)*uShow); return; }
  vec4 t=texture(uSheet,vUV); float a=t.a; a=uFlip<0.0?step(0.5,a):clamp((a-0.45)/max(fwidth(a),0.02)+0.5,0.0,1.0); if(a<0.04) discard;
  // Its roundness, read from its own outline a few sizes down, then its skin.
  vec2 e=vec2(uRect.z,0.0)*0.03,f=vec2(0.0,uRect.w)*0.07; vec2 g=vec2(textureLod(uSheet,vUV-e,3.2).a-textureLod(uSheet,vUV+e,3.2).a,textureLod(uSheet,vUV+f,3.2).a-textureLod(uSheet,vUV-f,3.2).a);
  float skin=dot(t.rgb,vec3(0.33)); vec3 face=normalize(vec3(uView.z,uView.w,0.0)-vP); vec3 n=normalize(face*1.1+vec3(uView.x,0.0,uView.y)*g.x*uBody.x*1.1+vec3(0.0,1.0,0.0)*(g.y*1.2+0.35)); n=bump(n,skin,0.004);
  vec3 c=t.rgb*(0.9+0.35*vAt.y)*sm(-0.12,0.22,vAt.y+0.06);
  c=max(mix(vec3(dot(c,vec3(0.3,0.5,0.2))),c,1.12),0.0); vec3 light=lit(n,0.24)*uKeep; light/=1.0+1.15*max(light.r,max(light.g,light.b)); vec3 col=c*light+glint(normalize(n+vec3(0.0,0.7,0.0)),90.0)*0.022;
  o=seen(col,a*uShow); if(uFlip>0.0) o.rgb*=1.0; }`;

/* ------------------------------------------------------- eyes and rain */

/** Small lights on the glass: eyes, and what the reflectors throw. */
export const DOT_V = `${HEAD}
in vec2 aAt; in vec4 iDot; in vec4 iCol; uniform vec2 uHalf; out vec2 vAt; out vec4 vCol;
void main(){ vAt=aAt*2.0-1.0; vCol=iCol; gl_Position=vec4((iDot.xy+vAt*(iDot.w+1.0))/uHalf*vec2(1.0,-1.0)+vec2(-1.0,1.0),iDot.z,1.0); vAt*=(iDot.w+1.0)/iDot.w; }`;
export const DOT_F = `${HEAD}
in vec2 vAt; in vec4 vCol; out vec4 o; void main(){ float d=length(vAt); float a=1.0-smoothstep(0.72,1.12,d); o=vec4(vCol.rgb*(1.0+0.6*(1.0-d)),1.0)*a*vCol.a; }`;

export const RAIN_V = `${HEAD}${PLACE}
in vec2 aAt; in vec4 iAt; uniform float uTime; uniform float uPx; out float vA; out vec2 vX;
void main(){ float z=1.6+pow(fract(iAt.z-uCar/24.0),1.4)*24.0; float fall=7.5+2.5*iAt.w; float y=mod(iAt.y*7.0-uTime*fall,7.0)-1.1; vec3 p=vec3(uView.z+(iAt.x*2.0-1.0)*(2.6+z*0.62),y,-z);
  float len=0.13+0.16*iAt.w; vec3 q=p+vec3(0.10,1.0,-0.16)*len*aAt.y; vP=q; vE=eyed(q); vec4 c=shown(vE); float w=max(0.0022*uProj.x/c.w,uPx); c.x+=(aAt.x-0.5)*w*c.w; vX=vec2(aAt.x*2.0-1.0,aAt.y); vA=(0.5+0.5*iAt.w)*smoothstep(1.6,3.4,z); gl_Position=c; }`;
export const RAIN_F = `${HEAD}${LIGHT}
in float vA; in vec2 vX; out vec4 o; void main(){ float l=lamps(vP)*1.1+beam(vE)*0.8+0.004; o=vec4(vec3(0.80,0.86,0.92)*min(l,1.6)*vA*(1.0-vX.x*vX.x)*sin(vX.y*3.14159)*0.42,0.0); }`;

/** Behind everything: the dark, a little paler down the road. */
export const SKY_V = `${HEAD}
in vec2 aAt; uniform vec3 uProj; out vec3 vP; out vec3 vE; void main(){ vec2 p=aAt*2.0-1.0; gl_Position=vec4(p,0.9999,1.0); vE=vec3(p.x/uProj.x,(p.y-uProj.z)/uProj.y,-1.0); vP=vE; }`;
export const SKY_F = `${HEAD}${LIGHT}
out vec4 o; void main(){ vec3 c=night(vE.xy); o=uFlip<0.0?vec4(sqrt(c*0.7),1.0):vec4(film(c),1.0); }`;

/**
 * The hood, along the bottom of the windshield: dark paint, wet, showing the
 * trees that go by overhead. It's drawn in the frame's own space, so it stays
 * put while the road moves.
 */
export const HOOD_V = `${HEAD}
in vec2 aAt; uniform vec3 uHood; out vec2 vAt; void main(){ vAt=vec2(aAt.x,aAt.y*uHood.x*1.35); gl_Position=vec4(vAt*2.0-1.0,-0.999,1.0); }`;
export const HOOD_F = `${HEAD}${NOISE}
in vec2 vAt; out vec4 o; uniform sampler2D uMirror; uniform vec3 uHood; uniform float uTime; uniform vec2 uSize;
/* uHood: its height as a share of the frame, the frame's shape, and how lit the road ahead is. */
float edge(float x){ float t=(x-0.60)/0.78; return uHood.x*(1.0-0.42*t*t-0.35*pow(abs(t),6.0)); }
void main(){ float x=vAt.x,top=edge(x),y=vAt.y; float px=1.0/uSize.y; float a=smoothstep(top+px,top-px,y); if(a<=0.0) discard;
  float k=clamp(y/top,0.0,1.0); vec2 p=vec2(x*uHood.y,y)*uSize.y/900.0;
  // The bonnet's crease on each side, and the seam at its lip.
  float crease=0.0; for(int i=0;i<2;i++){ float c=i==0?0.25:0.93; float at=x-(c+(k-1.0)*(i==0?-0.05:0.05)); crease+=exp(-pow(at/0.004,2.0))*0.5-exp(-pow((at-0.010)/0.007,2.0))*0.5; }
  // Beads of water, each with the light behind it.
  vec2 g=p*vec2(74.0,96.0); vec2 cell=floor(g); float r=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453),q=fract(r*57.31); vec2 at=fract(g)-0.5-0.5*(vec2(q,fract(q*31.7))-0.5); float size=0.07+0.30*r*r*r; float d=length(at*vec2(1.0,1.35))/size; float drop=step(0.42,q)*smoothstep(1.0,0.8,d);
  vec2 lens=drop*at*vec2(0.10,-0.35);
  // Trees overhead, from the road's own mirror picture, stretched over the curve.
  vec2 up=vec2(0.5+(x-0.5)*0.9,0.10+0.42*pow(1.0-k,0.8))+lens+(vec2(soft(p*7.0),soft(p*6.0+4.0))-0.5)*0.012; vec3 m=textureLod(uMirror,up,1.6).rgb; m=m*m/0.7;
  float graze=pow(k,2.2); vec3 c=vec3(0.0035,0.0045,0.0048)+m*(0.30+0.75*graze); c+=vec3(0.055,0.050,0.040)*uHood.z*pow(k,14.0); c+=vec3(0.02)*crease*graze; c+=vec3(0.034,0.033,0.030)*uHood.z*drop*smoothstep(0.9,0.1,length(at/size-vec2(-0.2,0.4)))*(0.15+0.85*k);
  c*=1.9; c=c*(2.51*c+0.03)/(c*(2.43*c+0.59)+0.14); o=vec4(pow(clamp(c,0.0,1.0),vec3(0.4545)),a); }`;
