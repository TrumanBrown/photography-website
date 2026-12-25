/** The shaders' shared parts: fog that comes in banks, and the ground's textures. */
export const FOG = `
varying vec3 vWP;
uniform float uSee; uniform float uClear; uniform float uTime; uniform vec3 uFogHi; uniform vec3 uFogLo;
uniform sampler2D uNoise;
float soft(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return textureLod(uNoise,(i+f+0.5)/256.0,0.0).r; }
float fogAt(vec3 p,float d){ float bank=soft(p.xy*0.012+vec2(uTime*0.04,-uTime*0.025))*0.6+soft(p.yx*0.04-vec2(uTime*0.07,p.z*0.05))*0.4;
  float f=1.0-exp(-pow(d/uSee,1.5)*(0.5+1.0*bank));
  if(uClear<=0.0) return f;
  // Once it lifts, the cloud still sits on the tops, as it did that day.
  float lid=smoothstep(735.0,960.0,p.z+(soft(p.xy*0.0045+uTime*0.012)-0.5)*190.0+(soft(p.xy*0.016-uTime*0.02)-0.5)*70.0);
  return f*(1.0-uClear)+uClear*max(1.0-exp(-d/4600.0),lid); }
vec3 fogColour(vec3 way){ return mix(uFogLo,uFogHi,clamp(way.z*1.5+0.4,0.0,1.0)); }
`;
export const FOG_END = `{ float fd=length(vWP-cameraPosition); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColour((vWP-cameraPosition)/max(fd,0.001)),clamp(fogAt(vWP,fd),0.0,1.0)); }`;
/** The ground knows its fog already. */
export const FOG_GROUND = `{ vec3 way=vWP-cameraPosition; gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColour(way/max(length(way),0.001)),clamp(gFog,0.0,1.0)); }`;
export const WORLD = `{ vec4 wq=vec4(transformed,1.0);
#ifdef USE_INSTANCING
  wq=instanceMatrix*wq;
#endif
  vWP=(modelMatrix*wq).xyz; }`;

/* Layers in ground.webp: 0 asphalt, 1 gravel, 2 grass, 3 heath, 4 mossy rock, 5 cliff, 6 scree, 7 dry-stone wall. */
export const GROUND = `
uniform mediump sampler2DArray uTex; uniform mediump sampler2DArray uNor; uniform sampler2D uLand; uniform sampler2D uRelief; uniform sampler2D uCover; uniform vec4 uBox; uniform vec3 uSky;
varying vec3 vWN;
#ifdef STRIP
varying vec4 vRoad;
#endif
vec3 gN; vec3 gCol; float gGloss; float gFog;
/** Metres each scan covers. */
float sizeOf(int l){ return l<4?(l<2?(l==0?4.2:3.2):(l==2?5.5:8.0)):(l<6?(l==4?15.0:8.0):(l==6?10.0:2.9)); }
vec3 gP; vec3 gDx; vec3 gDy;
void lay(int l,float big,bool bumps,out vec3 c,out vec3 b){
  float s=1.0/(sizeOf(l)*big); float k=float(l); vec3 n=gP; b=vec3(0.0); float top=smoothstep(0.5,0.74,n.z); bool x=abs(n.x)>abs(n.y);
  // Seen from above, or from the side it faces. Where it's in between, both.
  vec2 u=x?vWP.yz:vWP.xz,ux=x?gDx.yz:gDx.xz,uy=x?gDy.yz:gDy.xz;
#ifdef STRIP
  if(l==7){ u=vec2(vRoad.y,vWP.z); ux=vec2(gDx.x+gDx.y,gDx.z); uy=vec2(gDy.x+gDy.y,gDy.z); top=0.0; }
#endif
  if(top>0.5){ u=vWP.xy; ux=gDx.xy; uy=gDy.xy; }
  c=textureGrad(uTex,vec3(u*s,k),ux*s,uy*s).rgb; if(bumps){ vec3 m=textureGrad(uNor,vec3(u*s,k),ux*s,uy*s).rgb*2.0-1.0; b=top>0.5?vec3(m.xy,0.0):(x?vec3(0.0,m.x,m.y):vec3(m.x,0.0,m.y)); }
}
#define TRY(v,i) if((v)>wa){ c=a; wc=wa; a=i; wa=(v); } else if((v)>wc){ c=i; wc=(v); }
void ground(){
  vec3 n=normalize(vWN); float d=length(vWP-cameraPosition); gGloss=0.0; gDx=dFdx(vWP); gDy=dFdy(vWP);
  // Lost in the fog: nothing to work out.
  gFog=fogAt(vWP,d); if(gFog>0.985){ gN=n; gCol=vec3(0.3); return; }
  // Its edges between top and sides are ragged, so they never show as a line.
  gP=normalize(n+(soft(vWP.xy*0.9+vWP.z*0.7)-0.5)*0.35);
#ifdef LITE
  bool bumps=d<18.0;
#else
  bool bumps=d<75.0;
#endif
#ifdef STRIP
  float o=abs(vRoad.x);
  if(o<2.5){
    // Asphalt and nothing else: worn where the wheels run, damp in places, dashed at its edges.
    vec3 c,b; lay(0,1.0,bumps,c,b); float side=vRoad.x; float track=min(abs(abs(side-1.15)-0.72),abs(abs(side+1.15)-0.72)); c*=1.0-0.13*(1.0-smoothstep(0.1,0.42,track));
    c*=0.84+0.32*soft(vWP.xy*0.09+5.0); float wear=soft(vWP.xy*5.0); float line=(1.0-smoothstep(0.045,0.07,abs(o-2.36)))*step(fract(vRoad.y/6.0),0.5)*smoothstep(0.16,0.42,wear+0.12); c=mix(c,vec3(0.68,0.68,0.66),line*0.85);
    float wet=smoothstep(0.55,0.70,soft(vWP.xy*0.23)*0.7+soft(vWP.xy*1.3)*0.3); c*=1.0-0.34*wet; gGloss=wet; gN=normalize(n+b*0.35*(1.0-wet*0.8)); gCol=c; return;
  }
#endif
  vec2 at=vec2(vWP.x/uBox.x,1.0-vWP.y/uBox.y); vec2 ax=vec2(gDx.x/uBox.x,-gDx.y/uBox.y),ay=vec2(gDy.x/uBox.x,-gDy.y/uBox.y); bool here=at.x>0.0&&at.y>0.0&&at.x<1.0&&at.y<1.0; float sunk=0.6;
#ifndef STRIP
  if(here&&textureLod(uCover,at,0.0).r>0.5) discard;
#endif
  if(here){ vec3 r=textureGrad(uRelief,at,ax,ay).rgb; sunk=r.b;
#ifndef STRIP
    vec2 g=r.rg*2.0-1.0; n=normalize(vec3(g,sqrt(max(0.02,1.0-dot(g,g))))+n*0.25);
#endif
  }
  float steep=max(1.0-n.z,(1.0-normalize(vWN).z)*0.85); float patchy=soft(vWP.xy*0.035)*0.6+soft(vWP.xy*0.13+7.0)*0.4; float fine=soft(vWP.xy*0.6+vWP.z*0.4);
  // What grows here: grass, heath, scree and woods, with a ragged edge between them.
  vec4 land=here?textureLod(uLand,at+(vec2(soft(vWP.xy*0.17),soft(vWP.yx*0.17+9.0))-0.5)*vec2(0.007,0.0055),0.0):vec4(0.6,0.4,0.0,0.0); if(!here&&vWP.z>1000.0) land=vec4(0.0,0.1,0.9,0.0);
  float grass=land.x+land.w,heath=land.y,scree=land.z,gravel=0.0,moss=0.0,cliff=0.0,wall=0.0;
  float rocky=smoothstep(0.10,0.30,steep+(patchy-0.5)*0.34)*0.85; float bare=smoothstep(0.30,0.50,steep+(fine-0.5)*0.12+(patchy-0.5)*0.16); if(vWP.z>1000.0) bare=max(bare,0.5);
  float left=(1.0-rocky)*(1.0-bare); grass*=left; heath*=left; scree*=left; moss=rocky*(1.0-bare); cliff=bare; float paved=0.0;
#ifdef STRIP
  { float rag=(soft(vWP.xy*1.1)-0.5)*0.5+(soft(vWP.xy*4.0)-0.5)*0.16; paved=1.0-smoothstep(2.58,2.72,o+rag*0.35);
    float shelf=(1.0-smoothstep(vRoad.z-0.7,vRoad.z+0.5,o+rag*1.4))*(1.0-smoothstep(0.13,0.27,steep+(fine-0.5)*0.12)); wall=smoothstep(0.4,0.6,vRoad.w)*smoothstep(0.25,0.4,steep);
    float k=(1.0-shelf)*(1.0-wall)*(1.0-paved); grass*=k; heath*=k; scree*=k; moss*=k; cliff*=k; gravel=shelf*(1.0-wall)*(1.0-paved); wall*=1.0-paved; }
#endif
  int a=0,c=1; float wa=-1.0,wc=-1.0; TRY(paved,0) TRY(gravel,1) TRY(grass,2) TRY(heath,3) TRY(moss,4) TRY(cliff,5) TRY(scree,6) TRY(wall,7)
  vec3 ca,ba; float far=a==7?0.0:smoothstep(28.0,110.0,d);
  if(far<1.0) lay(a,1.0,bumps,ca,ba); if(far>0.0){ vec3 c2,b2; lay(a,5.5,false,c2,b2); if(far<1.0){ ca=mix(ca,c2,far); ba=mix(ba,b2,far); } else { ca=c2; ba=b2; } }
  float mixed=wc/max(0.001,wa+wc);
  if(mixed>0.08){ vec3 cc,bc; lay(c,d<60.0||c==7?1.0:5.5,bumps&&d<40.0,cc,bc); float t=smoothstep(0.38,0.62,mixed+dot(cc-ca,vec3(0.42))+(fine-0.5)*0.2); if(a==0||c==0) t=smoothstep(0.42,0.58,mixed); ca=mix(ca,cc,t); ba=mix(ba,bc,t); }
  ca=mix(ca,ca*vec3(0.62,0.78,0.6),land.w*left);
  // Broad light and dark, warmer and cooler, so nothing repeats.
  if(a!=0&&a!=7) ca*=mix(vec3(0.80,0.84,0.86),vec3(1.16,1.12,1.0),soft(vWP.xy*0.011+3.0)); ca*=0.86+0.28*soft(vWP.xy*0.06+vWP.z*0.03);
  float snow=smoothstep(1180.0,1420.0,vWP.z)*smoothstep(0.5,0.62,patchy)*(1.0-bare); ca=mix(ca,vec3(0.78,0.82,0.87),snow);
  if(a!=0) ca*=mix(1.0,mix(0.52,1.12,smoothstep(0.18,0.72,sunk)),0.9);
  gN=normalize(n+ba*0.95*(1.0-0.55*far)); gCol=ca;
}
`;
