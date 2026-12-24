// The name as one glass pipe. Light runs from the first dot to the second and back.
import { studio, GLSL, PAGE } from "./gl.mjs";
import { wordmark } from "./lettering.mjs";

const settings = { size: [1692, 640], seconds: 8, fps: 24, quality: 38, begin: 0.27 };
export default settings;

const TUBE = 0.118, DOT = 0.152, LIFT = 0.2;

export async function start(theme) {
  const [W, H] = settings.size, word = wordmark(), { program, texture, target, pass, pixels } = studio(W, H);
  const box = [-0.7, -0.6, word.width + 1.4, 3], field = distances(word, box, 900);
  const lamps = samples(word);
  const scene = program(sceneShader(word, box, lamps.count)), blur = program(BLUR), finish = program(FINISH);
  const map = texture(field.w, field.h, field.data), lampMap = texture(lamps.count, 1, lamps.data);
  const full = target(W * 2, H * 2), levels = [4, 8, 16].map((k) => [target(W / k * 2 | 0, H / k * 2 | 0), target(W / k * 2 | 0, H / k * 2 | 0)]);
  const light = theme === "light" ? 1 : 0;
  return (t) => {
    const [a, b] = [dot(t, 0), dot(t, 0.5)];
    pass(scene, full, { map, lampMap, t, light, size: [W, H], hop: [a.y, b.y], lit: [a.lit, b.lit] });
    levels.forEach(([a, b], i) => {
      const from = i ? levels[i - 1][0] : full;
      pass(blur, b, { image: from, step_: [1 / b.w, 0], first: i ? 0 : 1 });
      pass(blur, a, { image: b, step_: [0, 1 / a.h], first: 0 });
    });
    pass(finish, null, { image: full, a: levels[0][0], b: levels[1][0], c: levels[2][0], page: PAGE[theme], light, t });
    return pixels();
  };
}

// The dots do the talking: one presses down to send, the other gets kicked up when the light arrives.
const SEND = 0.07, ARRIVE = 0.325;
function dot(t, shift) {
  const sent = (t + shift) % 1, got = (t + shift + 0.5) % 1;
  const bell = (x, w) => Math.exp(-((x / w) ** 2)), hop = (u, from, length, height) => (u > from && u < from + length ? 4 * height * ((u - from) / length) * (1 - (u - from) / length) : 0);
  const u = (got - ARRIVE) * settings.seconds;
  const y = 0.05 * bell(sent - 0.025, 0.018) - 0.235 * bell(sent - SEND, 0.017) + hop(u, 0, 0.62, 0.3) + hop(u, 0.62, 0.34, 0.07);
  const charge = Math.min(1, sent / 0.055) ** 2 * (sent < SEND ? 1 : Math.exp(-(sent - SEND) / 0.022));
  return { y, lit: charge + (got > ARRIVE ? Math.exp(-(got - ARRIVE) / 0.05) : 0) };
}

// Distance to the centre line plus how far light has travelled there, from either dot.
function distances({ strokes, reach, reply }, [x0, y0, bw, bh], w) {
  const h = Math.round((w * bh) / bw), data = new Float32Array(w * h * 4), weld = 0.014;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + ((i + 0.5) / w) * bw, y = y0 + ((j + 0.5) / h) * bh;
    let d = 9, near = 9, there = 0, back = 0;
    strokes.forEach((s, k) => {
      let m = 9, at = 0;
      for (let n = 0; n < s.length; n += 2) { const q = (s[n][0] - x) ** 2 + (s[n][1] - y) ** 2; if (q < m) { m = q; at = n; } }
      for (const n of [at - 1, at + 1]) if (s[n]) { const q = (s[n][0] - x) ** 2 + (s[n][1] - y) ** 2; if (q < m) { m = q; at = n; } }
      m = segment(s, at, x, y);
      if (m < near) { near = m; there = reach[k][at]; back = reply[k][at]; }
      const f = Math.max(weld - Math.abs(d - m), 0) / weld;
      d = Math.min(d, m) - f * f * weld * 0.25;
    });
    data.set([Math.max(d, 0), there, back, 1], (j * w + i) * 4);
  }
  return { w, h, data };
}
function segment(s, at, x, y) {
  let best = Infinity;
  for (const o of [at - 1, at + 1]) {
    if (!s[o]) continue;
    const [ax, ay] = s[at], bx = s[o][0] - ax, by = s[o][1] - ay;
    const f = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by)));
    best = Math.min(best, Math.hypot(x - ax - f * bx, y - ay - f * by));
  }
  return best;
}
// Points along the pipe that light up the page behind it.
function samples({ strokes, reach, reply }) {
  const out = [];
  strokes.forEach((s, k) => { for (let i = 0; i < s.length; i += 5) out.push(s[i][0], s[i][1], reach[k][i], reply[k][i]); });
  return { count: out.length / 4, data: new Float32Array(out) };
}

const glsl = (n) => n.toFixed(4);
const sceneShader = ({ dots, width, reach }, box, count) => `
uniform sampler2D map,lampMap;uniform float t,light;uniform vec2 size,hop,lit;
${GLSL}
#define DOT1 (REST1+vec2(0,hop.x))
#define DOT2 (REST2+vec2(0,hop.y))
const vec2 REST1=vec2(${dots[0].map(glsl)}),REST2=vec2(${dots[1].map(glsl)});
const float SPAN=${glsl(reach[7][0])};
// Where the pulse is: 0 while the dot charges, then a steady run, then gone.
float head(float s){return -1.+(SPAN+3.6)*smoothstep(0.,1.,s/.46)*1.;}
vec3 pulse(float g,float s){float x=head(s)-g;return comet(x,light)*(1.+1.4*bump(x-.05,.22))*smoothstep(.47,.37,s);}
vec3 glow(float there,float back){return pulse(there,t)+pulse(back,fract(t+.5));}
vec4 pipe(vec2 p){return texture(map,(p-vec2(${glsl(box[0])},${glsl(box[1])}))/vec2(${glsl(box[2])},${glsl(box[3])}));}
vec2 sdf(vec3 p){
  vec4 m=pipe(p.xy);float out_=max(max(${glsl(box[0])}-p.x,p.x-${glsl(box[0] + box[2])}),max(${glsl(box[1])}-p.y,p.y-${glsl(box[1] + box[3])}));
  float d=length(vec2(m.x+max(out_,0.),p.z))-${glsl(TUBE)};
  float a=length(p-vec3(DOT1,0))-${glsl(DOT)},b=length(p-vec3(DOT2,0))-${glsl(DOT)};
  vec2 r=vec2(d,0);if(a<r.x)r=vec2(a,1);if(b<r.x)r=vec2(b,2);return r;
}
vec3 normal(vec3 p){vec2 e=vec2(.004,0);return normalize(vec3(sdf(p+e.xyy).x-sdf(p-e.xyy).x,sdf(p+e.yxy).x-sdf(p-e.yxy).x,sdf(p+e.yyx).x-sdf(p-e.yyx).x));}
vec3 wall(vec2 q){ // light the pipe throws on the page
  vec3 sum=vec3(0);
  for(int i=0;i<${count};i++){vec4 l=texelFetch(lampMap,ivec2(i,0),0);vec3 e=glow(l.z,l.w);if(e.x+e.y+e.z<.002)continue;vec2 v=q-l.xy;float r=dot(v,v)+.14;sum+=e/(r*sqrt(r));}
  vec2 a=q-DOT1,b=q-DOT2;float ra=dot(a,a)+.16,rb=dot(b,b)+.16;
  return sum*.0034+.034*hot(light)*(lit.x/(ra*sqrt(ra))+lit.y/(rb*sqrt(rb)));
}
float shade(vec2 q){ // soft shadow of the pipe on the page
  float s=0.;q-=vec2(.07,-.13);
  for(int i=0;i<${count};i++){vec2 v=q-texelFetch(lampMap,ivec2(i,0),0).xy;float r=dot(v,v)+.03;s+=1./(r*r);}
  vec2 a=q-DOT1,b=q-DOT2;float ra=dot(a,a)+.03,rb=dot(b,b)+.03;
  return 1.-exp(-s*.00006-.00042*(1./(ra*ra)+1./(rb*rb)));
}
vec4 trace(vec3 o,vec3 d,float far){float s=0.;vec2 r;for(int i=0;i<110;i++){r=sdf(o+d*s);if(r.x<.0007)return vec4(s,r.y,1,0);s+=r.x*.92;if(s>far)break;}return vec4(far,0,0,0);}
vec3 emission(vec3 p,float id,float facing){ // light sits in the core, the glass wall stays dark
  float core=.10+1.25*pow(facing,3.4);
  if(id>.5)return 2.6*hot(light)*(id<1.5?lit.x:lit.y)*(.3+pow(facing,1.6));
  vec4 m=pipe(p.xy);return glow(m.y,m.z)*2.3*core;
}
void main(){
  vec2 s=(uv-.5)*size/size.y;float a=TAU*t;
  vec3 aim=vec3(${glsl(width / 2)},.84,0),eye=aim+9.6*vec3(sin(.24*sin(a)),.10+.07*cos(a),1);eye.z=aim.z+9.6*cos(.24*sin(a));
  vec3 f=normalize(aim-eye),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f),d=normalize(f*2.82+s.x*r+s.y*u);
  vec3 o=eye,through=vec3(1),sum=vec3(0);float cover=0.;vec3 floorLight=vec3(0);float floorShade=0.;
  for(int bounce=0;bounce<4;bounce++){
    float page=d.z<0.?(-${glsl(LIFT)}-o.z)/d.z:1e3,start=bounce==0?6.5:.02;
    vec4 hit=trace(o+d*start,d,min(page,14.)-start);
    if(hit.z<.5){
      if(d.z<0.){vec2 q=(o+d*page).xy;
        if(bounce==0){floorLight=wall(q);floorShade=light>.5?shade(q):0.;}
        else sum+=through*(wall(q)*.8+(light>.5?vec3(.92)*(1.-min(shade(q),.7)):vec3(.006,.008,.012)));
      }else sum+=through*room(d,t,light);
      break;
    }
    if(bounce==0)cover=1.;
    vec3 p=o+d*(start+hit.x),n=normal(p);float c=sat(-dot(n,d)),edge=pow(1.-c,5.);
    float nm=300.+130.*noise(p.xy*1.1+vec2(3.*sin(a)*.12,4.))+90.*noise(p.xy*2.7+7.)+55.*sin(a+p.x*.9)+60.*n.y;
    vec3 skin=oil(c,nm);
    vec3 e=emission(p,hit.y,c);sum+=through*e;through*=1.-light*sat(max(e.r,max(e.g,e.b))*.8);
    vec3 night=mix(skin*.72+.05,vec3(1),edge),day=mix(.30+.64*skin,vec3(1),edge);
    through*=mix(night,day,light);
    o=p+n*.004;d=reflect(d,n);
    if(bounce==3)sum+=through*room(d,t,light)*.5;
  }
  // colour, or light on the page with its shadow in alpha
  color=cover>.5?vec4(sum,1.):vec4(floorLight,-floorShade-1e-4);
}`;

const BLUR = `uniform sampler2D image;uniform vec2 step_;uniform float first;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-9;i<=9;i++){float k=exp(-float(i*i)/28.);vec4 c=texture(image,uv+step_*float(i));vec3 v=c.rgb;if(first>.5)v=c.a>0.?max(v-1.1,0.):vec3(0);s+=min(v,vec3(8))*k;w+=k;}color=vec4(s/w,1);}`;

const FINISH = `uniform sampler2D image,a,b,c;uniform vec3 page;uniform float light,t;
${GLSL}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*2;vec3 sum=vec3(0);
  vec2 q=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(q.x,5.)),1.5)*pow(max(0.,1.-pow(q.y,3.)),1.5);
  vec3 halo=(texture(a,uv).rgb*.30+texture(b,uv).rgb*.34+texture(c,uv).rgb*.42)*fade;
  for(int i=0;i<4;i++){
    vec4 s=texelFetch(image,p+ivec2(i&1,i>>1),0);vec3 v;
    if(s.a>0.){v=srgb(tone((s.rgb+halo*.4)*mix(1.25,1.15,light)));}
    else if(light<.5){vec3 g=srgb(tone((s.rgb*.30+halo*.6)*fade));v=1.-(1.-page)*(1.-g*.92);}
    else{vec3 g=tone((s.rgb*.55+halo*.5)*fade);float m=max(g.r,max(g.g,g.b));vec3 hue=m>0.?g/m:vec3(1);v=page*mix(vec3(1),.25+.75*hue,m)*(1.-min(-s.a*fade,1.)*vec3(.5,.48,.43));}
    sum+=v;
  }
  color=vec4(sum/4.,1);
}`;
