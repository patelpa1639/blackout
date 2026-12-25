import {
  AdditiveBlending,
  DoubleSide,
  ShaderMaterial,
  Vector2,
  type Texture,
} from "three";
import type { Materials } from "./geometry";

export function uniforms() {
  return {
    time: { value: 0 },
    power: { value: new Float32Array([1, 1, 1, 1, 1]) },
    screen: { value: new Vector2(1, 1) },
    scale: { value: 1 },
    depth: { value: 150 },
    flare: { value: 0 },
    mirrorMap: { value: null as Texture | null },
    mirror: { value: 1 },
  };
}
export type Uniforms = ReturnType<typeof uniforms>;
const common = `
uniform float time;
uniform float depth;
uniform float scale;
uniform float power[5];
uniform float flare;
uniform float mirror;
uniform vec2 screen;
float cityPower(float district) {
  return district < -0.5 ? 1.0 : power[int(clamp(district+0.5,0.0,4.0))];
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 f=fract(p),i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 haze(vec3 color,float d){
  float fog=smoothstep(-55.,70.,d-depth)*.20+smoothstep(18.,170.,d-depth)*.79;
  return mix(color,vec3(.082,.14,.237),fog);
}
`;
const vertex = `
attribute vec3 ink;
attribute vec3 code;
varying vec3 vInk,vCode,vWorld;
varying vec2 vUv;
varying float vDepth,vPower;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vec4 view=viewMatrix*world;
  vWorld=world.xyz;
  vUv=uv;
  vInk=ink;
  vCode=code;
  vDepth=-view.z;
  vPower=cityPower(code.y);
  gl_Position=projectionMatrix*view;
}
`;
const buildingFragment = `
varying vec3 vInk,vCode,vWorld;
varying vec2 vUv;
varying float vDepth,vPower;
void main(){
  float k=vCode.x;
  float seed=vCode.z;
  float on=vPower;
  vec3 c=vInk;
  float z=abs(vWorld.y);
  float d=length(vWorld.xz);
  // Streets keep a little reflected light even when the district loses power.
  if(k<.5){
    c*=.63+.37*on;
    c+=vec3(.003,.009,.021)*min(1.,z*.08);
  }else if(k<1.5){
    c*=.09+.93*on;
  }else if(k<2.5 || (k>3.5 && k<4.5)){
    bool glass=k>3.5;
    vec2 grid=vUv*vec2(glass?3.4:2.25,glass?2.05:1.83);
    vec2 cell=floor(grid);
    vec2 edge=abs(fract(grid)-.5);
    vec2 aa=min(vec2(.45),fwidth(grid)*.46);
    vec2 size=glass?vec2(.439,.305):vec2(.319,.24);
    vec2 window=1.-smoothstep(size-aa,size+aa,edge);
    float mask=window.x*window.y;
    float roll=hash(vec2(cell.y,seed*433.8));
    float random=hash(cell+seed*992.);
    float threshold=glass?.406:.555;
    float lit=smoothstep(threshold,threshold+.05,random*.62+roll*.38+seed*.065);
    float warm=step(.48,fract(seed*7.14)+.14*random);
    vec3 light=mix(vec3(.25,.68,.99),vec3(1.,.625,.265),warm);
    if(glass)light=mix(light,vec3(.32,.82,1.),.18);
    light=mix(light,vec3(1.,.96,.79),smoothstep(.83,.95,random)*.63);
    float heightFade=.57+.43*smoothstep(.05,3.2,vUv.y);
    c*=.64+heightFade*.27+roll*.12;
    c+=vec3(.016,.035,.058)*mask;
    c+=light*(.24+random*.646)*lit*mask*heightFade*on;
    c+=light*on*.032*lit;
    c+=vec3(.09,.043,.012)*exp(-vUv.y*1.7)*on;
    c*=.51+.49*on;
    // Suppress subpixel shimmer on the distant skyline.
    c=mix(c,vInk*.83+light*.075*on,smoothstep(.52,1.35,fwidth(grid.x)));
  }else if(k<3.5){
    float y=abs(vUv.y-1.);
    float center=1.-smoothstep(.016,.061+fwidth(y)*.36,y);
    float dash=step(.36,fract(vUv.x*.76));
    c+=vec3(.56,.43,.24)*center*dash;
    c+=vec3(.14,.20,.25)*(1.-smoothstep(.02,.09,abs(y-.8)));
    c+=vec3(.085,.041,.009)*on*pow(y,2.);
  }else if(k<5.5){
    vec2 lines=abs(fract(vUv*1.7)-.5);
    c+=vec3(.006,.011,.012)*step(.44,max(lines.x,lines.y));
    c*=.5+.38*on;
  }else{
    c=mix(vec3(1.,.112,.058)*(.8+.19*sin(time*4.)),c,on);
  }
  c+=vec3(.026,.018,.056)*smoothstep(5.,24.,z);
  c*=.94+.065*smoothstep(0.,9.,z);
  float wave=1.-smoothstep(0.,5.,abs(d-55.*flare));
  c+=vec3(.11,.42,.35)*wave*step(.001,flare)*on;
  gl_FragColor=vec4(haze(c,vDepth),1.);
}
`;
const lightVertex = `
attribute vec3 ink;
attribute vec3 code;
varying vec3 color;
void main(){
  vec4 view=modelViewMatrix*vec4(position,1.);
  float on=cityPower(code.y);
  float blink=code.z==0.?1.:.18+.82*pow(max(0.,sin(time*2.75+code.z)),4.);
  color=(code.z<0.?mix(vec3(1.,.08,.04),ink,on):ink*on)*blink;
  color*=1.-smoothstep(40.,145.,-view.z-depth);
  gl_Position=projectionMatrix*view;
  gl_PointSize=clamp(code.x*scale/max(1.,-view.z),2.,130.);
}
`;
const lightFragment = `
varying vec3 color;
void main(){
  vec2 p=2.*gl_PointCoord-1.;
  float d=length(p);
  float halo=pow(max(0.,1.-d),3.);
  float bulb=1.-smoothstep(.04,.175,d);
  gl_FragColor=vec4(color*(.63*halo+.82*bulb),1.);
}
`;
export function createMaterials(uniforms: Uniforms): Materials {
  return {
    buildings: new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      vertexShader: common + vertex,
      fragmentShader: common + buildingFragment,
    }),
    lights: new ShaderMaterial({
      uniforms,
      vertexShader: common + lightVertex,
      fragmentShader: lightFragment,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  };
}

export function waterMaterial(uniforms: Uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 world; varying float dist;
    void main(){vec4 pos=modelMatrix*vec4(position,1.);
      world=pos.xyz;vec4 v=viewMatrix*pos;dist=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader:
      common +
      `
    varying vec3 world; varying float dist;
    uniform sampler2D mirrorMap;
    void main(){
      vec2 p=world.xz;
      vec2 uv=gl_FragCoord.xy/screen;
      vec2 line=vec2(p.x*.43-p.y*.28,p.x*2.45+p.y*2.9);
      float a=noise(line+vec2(time*.3,time*.56));
      float b=noise(2.8*line-vec2(time*.25,time*.81));
      float c=noise(vec2(p.x*.33,p.y*.48)+time*.075);
      vec2 ripple=vec2(.011*(b-.5)+.015*(a-.5),.077*(a-.5)+.043*(b-.5));
      vec3 reflected=texture2D(mirrorMap,clamp(uv+ripple,.002,.998)).rgb;
      float coast=1.-smoothstep(31.,80.,length(p));
      vec3 sea=mix(vec3(.012,.036,.083),vec3(.019,.102,.156),coast*.77);
      sea+=vec3(.025,.046,.064)*(.75*a+.19*b+.27*c);
      sea+=reflected*vec3(.63,.70,.81)*(.38+.72*a);
      sea+=vec3(.09,.145,.168)*smoothstep(.72,.96,a*.75+b*.25)*c;
      sea+=vec3(.01,.023,.03)*sin(uv.y*22.+a);
      gl_FragColor=vec4(haze(sea,dist),1.);
    }`,
  });
}
export const screenVertex = `
varying vec2 point;
void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
export const bright = `
varying vec2 point;
uniform vec2 pixel;
uniform sampler2D sceneMap;
vec3 glow(vec2 offset){
  vec3 rgb=texture2D(sceneMap,point+pixel*offset).rgb;
  return rgb*smoothstep(.38,.89,max(max(rgb.r,rgb.g),rgb.b));
}
void main(){
  vec3 sum=glow(vec2(0.));
  sum+=glow(vec2(-1.2,-1.2))+glow(vec2(1.2,-1.2))+glow(vec2(1.2,1.2))+glow(vec2(-1.2,1.2));
  gl_FragColor=vec4(sum*.2,1.);
}
`;
export const blur = `
varying vec2 point;
uniform vec2 delta;
uniform sampler2D source;
void main(){
  vec3 sum=.227*texture2D(source,point).rgb;
  sum+=.316*(texture2D(source,point+delta*1.385).rgb+texture2D(source,point-delta*1.385).rgb);
  sum+=.0705*(texture2D(source,point+delta*3.231).rgb+texture2D(source,point-delta*3.231).rgb);
  gl_FragColor=vec4(sum,1.);
}
`;
export const composite = `
varying vec2 point;
uniform sampler2D sceneMap;
uniform sampler2D glowMap;
uniform sampler2D diffused;
void main(){
  vec3 c=texture2D(sceneMap,point).rgb;
  c+=.69*texture2D(glowMap,point).rgb+.26*texture2D(diffused,point).rgb;
  float vignette=1.-.71*dot(point-.5,point-.5);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  c=(c-.085)*1.075+.082;
  c*=vignette;
  gl_FragColor=vec4(c+(grain-.5)*.012,1.);
}
`;
