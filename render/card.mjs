// A trading card in black foil. Its picture is a window: behind the glass there is real depth.
import { studio, GLSL, PAGE } from "./gl.mjs";

export const card = { size: [830, 1100], seconds: 8, fps: 24, quality: 42 };

export function startCard(theme, { picture, phase, images = [] }) {
  const [W, H] = card.size, { program, texture, target, pass, pixels } = studio(W, H);
  const extra = images.map((draw) => texture(0, 0, draw()));
  const scene = program(shader(picture)), blur = program(BLUR), finish = program(FINISH);
  const full = target(W * 2, H * 2), a = target(W / 2, H / 2), b = target(W / 2, H / 2), c = target(W / 8 | 0, H / 8 | 0), d = target(W / 8 | 0, H / 8 | 0);
  const light = theme === "light" ? 1 : 0;
  return (t) => {
    pass(scene, full, { ...(extra[0] && { image: extra[0] }), t, phase, light, size: [W, H] });
    pass(blur, b, { image: full, step_: [1.2 / b.w, 0], first: 1 });
    pass(blur, a, { image: b, step_: [0, 1.2 / a.h], first: 0 });
    pass(blur, d, { image: a, step_: [1 / d.w, 0], first: 0 });
    pass(blur, c, { image: d, step_: [0, 1 / c.h], first: 0 });
    pass(finish, null, { image: full, a, b: c, page: PAGE[theme], light });
    return pixels();
  };
}

const shader = (picture) => `
uniform sampler2D image;uniform float t,phase,light;uniform vec2 size;
${GLSL}
const vec2 HALF=vec2(.5,.7);
float slab(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
mat3 turn(){float a=TAU*(t+phase),y=.40*sin(a),x=.15*cos(a);float cy=cos(y),sy=sin(y),cx=cos(x),sx=sin(x);
  return mat3(cy,0,-sy, 0,1,0, sy,0,cy)*mat3(1,0,0, 0,cx,sx, 0,-sx,cx);}
// The window starts at z=0 and looks down the negative z axis.
${picture}
const vec2 WIN=vec2(.452,.652);
float body(vec3 p){vec2 e=vec2(slab(p.xy,HALF,.045),abs(p.z)-.011);return min(max(e.x,e.y),0.)+length(max(e,0.))-.004;}
void main(){
  vec2 s=(uv-.5)*size/size.x;mat3 m=turn();
  vec3 eye=vec3(0,0,4.6),d=normalize(vec3(s*1.30,-4.6));
  vec3 o=eye*m,v=d*m; // into card space
  float z=3.6;bool hit=false;
  for(int i=0;i<90;i++){float h=body(o+v*z);if(h<.0004){hit=true;break;}z+=h*.95;if(z>6.)break;}
  if(!hit){
    // the page: shadow in daylight, spilled light at night
    vec3 q=d*(4.6+.30)/-d.z+eye;vec2 c=(vec3(q.xy,0)*m).xy;float lean=dot(m*vec3(0,0,1),vec3(1,0,0));
    float under=slab(q.xy*vec2(1.+.12*abs(lean),1.)-vec2(-.02,-.07),HALF,.06);
    float shade=light*(.34*smoothstep(.17,-.12,under)+.20*smoothstep(.06,-.03,under));
    color=vec4(vec3(0),-shade-1e-4);return;
  }
  vec3 p=o+v*z;vec2 e=vec2(.0015,0);
  vec3 n=normalize(vec3(body(p+e.xyy)-body(p-e.xyy),body(p+e.yxy)-body(p-e.yxy),body(p+e.yyx)-body(p-e.yyx)));
  bool front=n.z>.9;vec2 q=p.xy;
  float win=slab(q,WIN,.03);
  // fine engraving outside the window bends the reflection a little
  float line=0.;
  if(front){float g=length(q)*150.+2.*sin(q.x*9.)+2.*sin(q.y*7.);line=sin(g)*smoothstep(0.,.02,win);n=normalize(n+vec3(normalize(q+vec2(.001))*line*.035,0));}
  float c=sat(-dot(n,v)),edge=pow(1.-c,5.);vec3 wn=m*n,wr=reflect(d,wn);
  float nm=330.+210.*(q.x*.55+q.y*.35)+420.*wn.x+260.*wn.y+36.*line+70.*noise(q*3.);
  vec3 foil=oil(c,nm),sky=room(wr,t+phase,0.);
  // the face stays black; foil and engraving only wake up inside a strip of light that follows the tilt
  float across=dot(q,vec2(.91,.41))-wn.x*2.1,strip=bump(across,.15)+.45*bump(across+.34,.035);
  vec3 col=vec3(.008,.010,.016)+foil*(.012+strip*(.20+.17*line))+edge*sky*.35;
  if(!front)col=foil*(sky*.8+.10);
  if(front&&win<0.){
    col=picture(vec3(q,0.),v)*smoothstep(0.,-.006,win)+foil*strip*.07;
  }
  float rim=front?bump(win,.0026):0.;col+=rim*(foil*.55+.10)*(.45+1.6*strip);
  color=vec4(col,1);
}`;

const BLUR = `uniform sampler2D image;uniform vec2 step_;uniform float first;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-10;i<=10;i++){float k=exp(-float(i*i)/34.);vec4 c=texture(image,uv+step_*float(i));vec3 v=c.rgb;if(first>.5)v=c.a>0.?max(v-.8,0.):vec3(0);s+=min(v,vec3(6))*k;w+=k;}color=vec4(s/w,1);}`;

const FINISH = `uniform sampler2D image,a,b;uniform vec3 page;uniform float light;
${GLSL}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*2;vec3 sum=vec3(0),halo=texture(a,uv).rgb*.32,wide=texture(b,uv).rgb;
  vec2 q=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(q.x,4.)),1.5)*pow(max(0.,1.-pow(q.y,5.)),1.5);
  for(int i=0;i<4;i++){
    vec4 s=texelFetch(image,p+ivec2(i&1,i>>1),0);
    if(s.a>0.)sum+=srgb(tone((s.rgb+halo+wide*.12)*1.25));
    else{vec3 g=srgb(tone(wide*(light>.5?.25:.5)*fade));vec3 v=light>.5?page*(1.-min(-s.a*fade,1.)*vec3(.62,.6,.55)):1.-(1.-page)*(1.-g*.8);sum+=v;}
  }
  color=vec4(sum/4.,1);
}`;
