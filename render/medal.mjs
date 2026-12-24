// A glass medal. Light runs through its sign, then both ways around the rim.
//   node render/studio.mjs medal:gamepad dark
import { studio, GLSL, PAGE } from "./gl.mjs";

const settings = { size: [440, 440], seconds: 8, fps: 24, quality: 40, begin: 0.52 };
export default settings;

// Signs live on a 60 by 60 field. `at` says how far the light has come when it enters a pipe.
const pipe = (d, r, at) => ({ d, r, at }), dot = (x, y, r, at) => ({ d: `M${x} ${y}h.01`, r, at });
const orbit = (turn) => { const x = 28 * Math.cos((turn * Math.PI) / 180), y = 28 * Math.sin((turn * Math.PI) / 180); return pipe(`M${30 + x} ${30 + y}A28 10.5 ${turn} 0 1 ${30 - x} ${30 - y}A28 10.5 ${turn} 0 1 ${30 + x} ${30 + y}`, 2.5, 0); };
const SIGNS = {
  infinity: { run: 150, parts: [pipe("M30 30C36 20 42 15 48 15 56 15 60 22 60 30 60 38 56 45 48 45 42 45 36 40 30 30 24 20 18 15 12 15 4 15 0 22 0 30 0 38 4 45 12 45 18 45 24 40 30 30", 3.8, 0)] },
  orbit: { run: 130, parts: [orbit(30), orbit(90), orbit(150), dot(30, 30, 5.4, 118)] },
  bolt: { run: 150, parts: [pipe("M35 1L11 34H28L24 59L49 25H32L35 1", 3.5, 0)] },
  gamepad: { run: 150, parts: [pipe("M19 13H41C54 13 59 29 59 42 59 54 48 53 43 43 41 39 39 38 35 38H25C21 38 19 39 17 43 12 53 1 54 1 42 1 29 6 13 19 13", 3.4, 0), pipe("M13 25H25", 2.6), pipe("M19 19V31", 2.6), dot(38, 29, 3.4, 128), dot(46, 22, 3.4, 138)] },
};
const SPAN = 1.36; // width of the sign in medal radii

export function start(theme, id) {
  const [W, H] = settings.size, { program, texture, target, pass, pixels } = studio(W, H), order = Object.keys(SIGNS).indexOf(id);
  const field = distances(SIGNS[id], 420), map = texture(field.n, field.n, field.data), lamps = texture(field.count, 1, field.lamps);
  const scene = program(scene_(field.count)), blur = program(BLUR), finish = program(FINISH), light = theme === "light" ? 1 : 0;
  const full = target(W * 3, H * 3), a = target(W / 2, H / 2), b = target(W / 2, H / 2);
  return (time) => {
    const t = (time + 1 - order * 0.13) % 1;
    pass(scene, full, { map, lamps, t, turn_: order * 0.21 });
    pass(blur, b, { image: full, step_: [1 / b.w, 0], first: 1 });
    pass(blur, a, { image: b, step_: [0, 1 / a.h], first: 0 });
    pass(finish, null, { image: full, halo_: a, light, page: PAGE[theme] });
    return pixels();
  };
}

// For every point: distance to the nearest pipe, its thickness and how far light has travelled there.
function distances({ run, parts }, n) {
  const data = new Float32Array(n * n * 4), points = [];
  for (const { d, r, at } of parts) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const length = path.getTotalLength(), steps = Math.max(1, Math.ceil(length / 0.25));
    for (let i = 0; i <= steps; i++) { const p = path.getPointAtLength((i / steps) * length); points.push([p.x, 60 - p.y, r, at === undefined ? -9 : (at + (i / steps) * length) / run]); }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * 80 - 10, y = ((j + 0.5) / n) * 80 - 10;
    let best = 1e9, found = points[0], length = 0;
    for (const p of points) { const q = Math.hypot(p[0] - x, p[1] - y); if (q - p[2] < best) { best = q - p[2]; found = p; length = q; } }
    data.set([length / 60, found[2] / 60, found[3], 1], (j * n + i) * 4);
  }
  // the same path as a string of small lamps that light the disc
  const lit = points.filter((p, i) => p[3] > -1 && (i % 7 === 0 || p[2] > 3.9)), lamps = new Float32Array(lit.flatMap(([x, y, , at]) => [((x - 30) / 60) * SPAN, ((y - 30) / 60) * SPAN, at, 1]));
  return { n, data, lamps, count: lit.length };
}

const scene_ = (count) => `
uniform sampler2D map,lamps;uniform float t,turn_;
${GLSL}
const float SPAN=${SPAN.toFixed(3)},RIM=.092,HIGH=.115;
mat3 turn(){float a=TAU*(t+turn_),y=.50*sin(a),x=.20*cos(a);float cy=cos(y),sy=sin(y),cx=cos(x),sx=sin(x);
  return mat3(cy,0,-sy, 0,1,0, sy,0,cy)*mat3(1,0,0, 0,cx,sx, 0,-sx,cx);}
vec4 sign_(vec2 p){return texture(map,(p/SPAN*60.+40.)/80.);}
vec2 sdf(vec3 p){
  vec4 m=sign_(p.xy);vec2 r=vec2(length(vec2(m.x*SPAN,p.z-HIGH))-m.y*SPAN,1);
  float l=length(p.xy),ring=length(vec2(l-1.,p.z))-RIM;if(ring<r.x)r=vec2(ring,2);
  vec2 e=vec2(l-.97,abs(p.z+.03)-.03);float disc=min(max(e.x,e.y),0.)+length(max(e,0.));if(disc<r.x)r=vec2(disc,0);
  return r;
}
vec3 normal(vec3 p){vec2 e=vec2(.003,0);return normalize(vec3(sdf(p+e.xyy).x-sdf(p-e.xyy).x,sdf(p+e.yxy).x-sdf(p-e.yxy).x,sdf(p+e.yyx).x-sdf(p-e.yyx).x));}
vec3 inside(float run){if(run<-1.)return vec3(0);return comet((-.03+1.75*sat((t-.05)/.42)-run)*3.4,0.)*smoothstep(.50,.42,t);} // through the sign
vec3 around(vec2 p){float a=abs(atan(p.x,p.y))/3.14159;return comet((-.05+2.*sat((t-.30)/.42)-a)*3.,0.)*smoothstep(.74,.66,t);} // then both ways round the rim
vec3 shine(vec2 p){vec3 sum=vec3(0);
  for(int i=0;i<${count};i++){vec4 l=texelFetch(lamps,ivec2(i,0),0);vec3 e=inside(l.z);if(e.x+e.y+e.z<.003)continue;vec2 v=p-l.xy;float q=dot(v,v)+.018;sum+=e/(q*sqrt(q));}
  return sum*${(0.055 / 1).toFixed(3)}/float(${count});}
void main(){
  vec2 s=uv-.5;mat3 m=turn();vec3 eye=vec3(0,0,7),d=normalize(vec3(s*2.66,-7.));
  vec3 o=eye*m,v=d*m,sum=vec3(0),through=vec3(1);float cover=0.;
  for(int bounce=0;bounce<4;bounce++){
    float z=bounce==0?5.6:.015;vec2 h;bool hit=false;
    for(int i=0;i<96;i++){h=sdf(o+v*z);if(h.x<.0006){hit=true;break;}z+=h.x*.85;if(z>9.)break;}
    if(!hit){if(bounce==0)break;sum+=through*room(m*v,t+turn_+.12,0.);break;}
    cover=1.;vec3 p=o+v*z,n=normal(p);vec4 g=sign_(p.xy);
    if(h.y<.5){ // black foil with a fine engraving, lit by the pipes above it
      vec3 wn=m*vec3(0,0,1);float rings=length(p.xy)*92.,line=sin(rings),across=dot(p.xy,vec2(.88,.47))*.62-wn.x*1.35;
      float strip=bump(across,.17)+.4*bump(across+.36,.04),c=sat(dot(wn,-(m*v)));
      vec3 foil=oil(c,330.+150.*p.x+90.*p.y+420.*wn.x+34.*line);float near=max(g.x-g.y,0.)*SPAN;
      vec3 col=vec3(.006,.008,.013)+foil*(.016+strip*(.22+.17*line));
      col+=shine(p.xy)+around(p.xy)*.5*exp(-pow((.95-length(p.xy))*7.,2.));
      col*=1.-.55*exp(-near*near*420.);sum+=through*col;break;
    }
    float c=sat(-dot(n,v)),edge=pow(1.-c,5.);
    vec3 skin=oil(c,330.+130.*noise(p.xy*2.1+3.*h.y)+80.*sin(TAU*t+p.x*1.6)+70.*n.y),e=h.y<1.5?inside(g.z):around(p.xy);
    sum+=through*e*2.5*(.12+1.2*pow(c,2.6));
    through*=mix(h.y<1.5?skin*1.05+.20:skin*.80+.06,vec3(1),edge);o=p+n*.004;v=reflect(v,n);
    if(bounce==3)sum+=through*room(m*v,t+turn_+.12,0.)*.5;
  }
  color=vec4(sum,cover);
}`;

const BLUR = `uniform sampler2D image;uniform vec2 step_;uniform float first;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-9;i<=9;i++){float k=exp(-float(i*i)/26.);vec4 c=texture(image,uv+step_*float(i));vec3 v=c.rgb;if(first>.5)v=c.a>0.?max(v-.9,0.):vec3(0);s+=min(v,vec3(7))*k;w+=k;}color=vec4(s/w,1);}`;

const FINISH = `uniform sampler2D image,halo_;uniform float light;uniform vec3 page;
${GLSL}
void main(){
  ivec2 p=ivec2(floor(gl_FragCoord.xy))*3;vec3 sum=vec3(0),halo=texture(halo_,uv).rgb;
  vec2 q=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(max(q.x,q.y),4.)),1.5),under=length(uv-vec2(.5,.485));
  vec3 glow=srgb(tone(halo*.9*fade)),bare;
  if(light>.5){float m=max(glow.r,max(glow.g,glow.b));bare=page*mix(vec3(1),m>0.?glow/m:vec3(1),m*.6)*(1.-.30*smoothstep(.45,.32,under)*fade);}else bare=1.-(1.-page)*(1.-glow*.8);
  for(int i=0;i<9;i++){vec4 s=texelFetch(image,p+ivec2(i%3,i/3),0);sum+=s.a>.5?srgb(tone((s.rgb+halo*.45)*1.3)):bare;}
  color=vec4(sum/9.,1);
}`;
