// A black hole rising over a night sea, typed in plain ASCII. Each cell gets the character whose shape fits best.
import { studio, GLSL, PAGE } from "./gl.mjs";

const COLS = 141, ROWS = 47, CELL = [12, 24]; // characters, and pixels per character
const settings = { size: [COLS * CELL[0], ROWS * CELL[1]], seconds: 8, fps: 12, quality: 36, begin: 0.1 };
export default settings;

const GRID = [4, 8]; // how finely a character's shape is compared
const GLYPHS = ["400", "700"].flatMap((weight) => Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), weight]));

export function start(theme) {
  const { program, texture, target, pass, pixels } = studio(...settings.size), light = theme === "light" ? 1 : 0;
  const type = texture(0, 0, typeset(1)), shapes = texture(GLYPHS.length * GRID[0], GRID[1], shapesOf(typeset(4), 4));
  const scene = program(SCENE), match = program(MATCH), blur = program(BLUR), finish = program(FINISH);
  const view = target(COLS * GRID[0] * 2, ROWS * GRID[1] * 2), cells = target(COLS, ROWS), a = target(COLS * 2, ROWS * 4), b = target(COLS * 2, ROWS * 4);
  return (t) => {
    pass(scene, view, { t, light });
    pass(match, cells, { view, shapes, t, light });
    pass(blur, b, { image: view, step_: [1 / b.w, 0] });
    pass(blur, a, { image: b, step_: [0, 1 / a.h] });
    pass(finish, null, { cells, type, halo: a, page: PAGE[theme], light });
    return pixels();
  };
}

// All characters in one row, each in its own cell.
function typeset(scale) {
  const [w, h] = CELL.map((n) => n * scale), sheet = new OffscreenCanvas(GLYPHS.length * w, h), g = sheet.getContext("2d");
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
  GLYPHS.forEach(([letter, weight], i) => {
    g.save(); g.beginPath(); g.rect(i * w, 0, w, h); g.clip();
    g.font = `${weight} ${h * 0.83}px Menlo, monospace`; g.fillText(letter, (i + 0.5) * w, h * 0.76); g.restore();
  });
  return sheet;
}
// How much ink each character has in each part of its cell, bottom row first.
function shapesOf(sheet, scale) {
  const [w, h] = CELL.map((n) => n * scale), [gx, gy] = GRID, bw = w / gx, bh = h / gy, { data } = sheet.getContext("2d").getImageData(0, 0, sheet.width, h);
  const out = new Float32Array(GLYPHS.length * gx * gy * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < sheet.width; x++)
    out[((gy - 1 - Math.floor(y / bh)) * GLYPHS.length * gx + Math.floor(x / bw)) * 4] += data[(y * sheet.width + x) * 4 + 3] / 255 / bw / bh;
  return out;
}

const SCENE = `
uniform float t,light;
${GLSL}
const float FOCUS=1.12,SEA=-.17,RIN=2.7,ROUT=8.6;
const vec3 HOLE=vec3(.9,5.3,-18.2);
const vec3 N=normalize(vec3(-.17,1.,.45)); // axis of the disc
const vec3 E1=normalize(cross(N,vec3(0,0,1))),E2=cross(E1,N);
// Gas around the hole. Inner orbits are faster, so two copies are sheared and faded into each other without a jump.
float gas(vec2 p,float r){
  float a=atan(p.y,p.x),sum=0.;
  for(int k=0;k<2;k++){float u=fract(t*2.+float(k)*.5),w=1.-abs(2.*u-1.);float b=a+7.5*pow(r,-1.5)*4.*(u+.6);sum+=w*noise(vec2(cos(b),sin(b))*r*.95+float(k)*17.);}
  return sum*(.35+1.3*noise(vec2(r*5.2,3.)));
}
vec3 disc(vec3 p,vec3 v,float r){
  vec2 q=vec2(dot(p,E1),dot(p,E2));float x=(r-RIN)/(ROUT-RIN);
  vec3 along=normalize(cross(N,p));float beta=.62*inversesqrt(r);float shift=1./(1.+beta*dot(along,v));
  float g=gas(q,r);
  return comet(x*3.1,light)*(.07+5.6*g*g*g)*smoothstep(0.,.05,x)*smoothstep(1.,.72,x)*pow(shift,2.4)*2.6;
}
// One shooting star per loop, falling apart into the same colours as the light in the name.
vec3 meteor(vec2 s){
  float u=(t-.52)/.16;if(u<0.||u>1.)return vec3(0);
  vec2 from=vec2(-.60,.47),way=vec2(.21,-.42),dir=normalize(way);vec2 q=s-from-way*u;float back=-dot(q,dir),off=abs(dot(q,vec2(-dir.y,dir.x)));
  return comet(back*13.,light)*smoothstep(.0065,.002,off)*3.4*smoothstep(0.,.12,u)*smoothstep(1.,.7,u);
}
// Light bends around the hole: follow it step by step.
vec3 sky(vec3 v){
  vec3 p=-HOLE,sum=vec3(0);float through=1.,b=dot(p,v),far=dot(p,p)-14.*14.,q=b*b-far;
  if(q<0.||b>0.)return sum;
  p+=v*(-b-sqrt(q));vec3 c=cross(p,v);float spin=dot(c,c),side=dot(p,N);
  for(int i=0;i<170;i++){
    float r=length(p);if(r<1.02)return sum;if(r>14.1)break;
    float h=clamp(.075*r,.03,.7);v+=-1.5*spin*p/pow(r,5.)*h;vec3 to=p+v*h;float s=dot(to,N);
    if(s*side<0.){vec3 at=mix(p,to,side/(side-s));float ar=length(at);if(ar>RIN&&ar<ROUT){vec3 e=disc(at,normalize(v),ar);sum+=through*e;through*=1.-.75*smoothstep(ROUT,ROUT*.6,ar);}}
    p=to;side=s;
  }
  return sum;
}
vec2 slope(vec2 p,float far){
  vec2 s=vec2(0);
  for(int i=0;i<9;i++){float f=float(i),a=1.57+1.15*sin(f*2.4),k=1.1*pow(1.42,f),n=floor(1.+sqrt(k)*1.5);vec2 d=vec2(cos(a),sin(a));s+=d*cos(dot(d,p)*k-TAU*n*t+f*4.7)*.052*exp(-far*k*.012);}
  return s;
}
// Someone on the rocks, watching.
float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){vec2 d=b-a;float h=sat(dot(p-a,d)/dot(d,d));return length(p-a-d*h)-mix(r0,r1,h);}
float person(vec2 p){
  float sway=.003*sin(TAU*t);
  float d=length((p-vec2(sway+.002,.226))*vec2(1.12,.90))-.0175;
  d=min(d,seg(p,vec2(sway*.8,.180),vec2(-.002,.082),.0165,.0300)); // coat
  d=min(d,seg(p,vec2(-.014,.08),vec2(-.019,.0),.0095,.0080));d=min(d,seg(p,vec2(.012,.08),vec2(.019,.0),.0095,.0080));
  float x=-p.x-.010,w=(.016*sin(x*46.-TAU*3.*t)-.10*x)*sat(x*12.);return min(d,max(abs(p.y-.196-w)-.0068+.022*x,max(-x,x-.120-.008*sin(TAU*2.*t)))); // scarf in the wind
}
const vec2 FEET=vec2(-.37,-.362);
float rock(vec2 s){
  float top=-.375-.10*smoothstep(-.33,-.05,s.x)-.20*smoothstep(-.02,.30,s.x)-.12*smoothstep(-.46,-.72,s.x);
  return s.y-top-.030*noise(vec2(s.x*11.,2.))-.014*noise(vec2(s.x*41.,5.));
}
void main(){
  vec2 s=(uv-.5)*vec2(${(settings.size[0] / settings.size[1]).toFixed(4)},1);vec3 v=normalize(vec3(s.x,s.y-SEA,-FOCUS)),c;
  if(v.y>0.)c=sky(v)+meteor(s);
  else{
    float far=1./max(-v.y,.004);vec2 p=vec2(v.x,-v.z)*far;vec2 g=slope(p,far);
    vec3 n=normalize(vec3(-g.x,1.,g.y)),r=reflect(v,n);r.y=abs(r.y);float f=.12+.88*pow(1.-sat(-dot(v,n)),4.);
    c=sky(r)*f*4.+vec3(.02,.03,.10)*smoothstep(.02,.14,g.y)*1.6;
  }
  vec2 e=abs(uv-.5)*2.;c*=pow(max(0.,1.-pow(e.x,5.)),1.2)*pow(max(0.,1.-pow(e.y,6.)),1.2);
  float stone=rock(s),man=person(s-FEET),d=min(stone,man),side=.25+.75*smoothstep(-.75,-.25,s.x);
  // the rock catches light along its edge and sinks into the page below
  float grain=.25+1.1*noise(vec2(s.x*38.,s.y*52.+s.x*20.)),deep=man<0.?1.:exp(min(stone,0.)*mix(20.,15.,light))*grain;
  vec2 near=vec2(.010,.007);float faces=sat((min(rock(s+near),person(s-FEET+near))-d)/length(near));
  vec3 lit=vec3(1.,.50,.36)*side*(1.-light)*faces*smoothstep(-.016,-.004,d)*2.2;
  lit*=pow(max(0.,1.-pow(e.x,5.)),1.2)*pow(max(0.,1.-pow(e.y,8.)),1.2);
  color=vec4(mix(lit,c,smoothstep(-.0015,.0015,d)),smoothstep(.0015,-.0015,d)*deep*pow(max(0.,1.-pow(e.y,8.)),1.2));
}`;

const MATCH = `
uniform sampler2D view,shapes;uniform float t,light;
${GLSL}
void main(){
  vec2 cell_id=floor(gl_FragCoord.xy);ivec2 cell=ivec2(gl_FragCoord.xy)*ivec2(${GRID});float want[${GRID[0] * GRID[1]}];vec3 sum=vec3(0),raw=sum;float top=0.,ink=0.,mean_=0.;
  for(int i=0;i<${GRID[0] * GRID[1]};i++){
    ivec2 p=(cell+ivec2(i%${GRID[0]},i/${GRID[0]}))*2;vec4 c=vec4(0);vec3 vivid=vec3(0);
    for(int k=0;k<4;k++){vec4 s=texelFetch(view,p+ivec2(k&1,k>>1),0);c+=vec4(tone(s.rgb),s.a)*.25;raw+=s.rgb;vivid+=tone(s.rgb*1.5)*.25;}
    float l=pow(max(c.r,max(c.g,c.b)),1.15);l=max(l,c.a*mix(.8,1.,light));want[i]=l;top=max(top,l);sum+=vivid;ink+=c.a;mean_+=l;
  }
  // faint areas become scattered dots instead of rows of dashes
  mean_/=${GRID[0] * GRID[1]}.;float keep=mix(step(hash(vec2(cell)*.37+2.),mean_*4.5)*step(.012,mean_),1.,max(smoothstep(.16,.26,mean_),smoothstep(3.,5.,top/max(mean_,1e-4))));
  // a little more contrast inside the cell, so edges pick slanted and curved characters
  for(int i=0;i<${GRID[0] * GRID[1]};i++)want[i]=top>0.?pow(want[i]/top,1.6)*top*keep:0.;
  float best=1e9;int pick=0;
  for(int g=0;g<${GLYPHS.length};g++){
    float d=0.,mean=0.;
    for(int i=0;i<${GRID[0] * GRID[1]};i++){float e=min(texelFetch(shapes,ivec2(g*${GRID[0]}+i%${GRID[0]},i/${GRID[0]}),0).r*2.05,1.)-want[i];d+=e*e;mean+=e;}
    d+=mean*mean/${GRID[0] * GRID[1]}.*2.5;if(d<best){best=d;pick=g;}
  }
  vec3 c=sum/${GRID[0] * GRID[1]}.;float m=max(c.r,max(c.g,c.b));
  if(light>.5){c=raw;m=max(c.r,max(c.g,c.b));}vec3 hue=m>0.?c/m:vec3(1);
  vec3 shown=light>.5?mix(mix(vec3(1),(.07+.83*pow(hue,vec3(1.25))),.35+.65*sat(top*1.2)),vec3(.10,.09,.14),sat(ink/${GRID[0] * GRID[1]}.*2.)):mix(srgb(hue*(.12+.95*m)),vec3(.27,.23,.38)+c*.9,sat(ink/${GRID[0] * GRID[1]}.*2.));
  // stars, wherever the sky is empty; they crowd along a band behind the hole
  vec2 at=gl_FragCoord.xy/vec2(${COLS},${ROWS}),e=abs(at-.5)*2.,q=(at-.5)*vec2(1.5,1.)-vec2(.055,.155);
  float h=hash(cell_id*vec2(.731,.417)+1.7),band=bump(dot(q,normalize(vec2(-.55,1.))),.17);
  if(top<.05&&at.y>.36&&length(q)>.25&&h>.978-.075*band&&max(e.x,e.y)<.93){
    float big=hash(cell_id*.313+5.),glint=.5+.5*sin(TAU*(t*floor(1.+3.*hash(cell_id*.77))+h*90.));
    vec3 tint=mix(vec3(.50,.60,1.),vec3(1.,.55,.85),hash(cell_id*.519+2.));
    pick=big>.93?(glint>.6?10:11):big>.80?11:big>.55?7:14;
    float glow=(big>.8?.75:.42)*(.55+.45*glint);shown=light>.5?mix(vec3(1),tint*tint*.8,glow):srgb(tint*glow);
  }
  color=vec4(shown,float(pick));
}`;

const BLUR = `uniform sampler2D image;uniform vec2 step_;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-12;i<=12;i++){float k=exp(-float(i*i)/50.);vec4 c=texture(image,uv+step_*float(i));s+=min(c.rgb,vec3(4))*(1.-c.a)*k;w+=k;}color=vec4(s/w,0);}`;

const FINISH = `uniform sampler2D cells,type,halo;uniform vec3 page;uniform float light;
${GLSL}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=ivec2(${CELL});vec4 c=texelFetch(cells,p/size,0);
  float ink=texelFetch(type,ivec2(int(c.a)*size.x+p.x%size.x,p.y%size.y),0).a;
  vec2 e=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(e.x,4.)),1.5)*pow(max(0.,1.-pow(e.y,4.)),1.5);
  vec3 g=srgb(tone(texture(halo,uv).rgb*vec3(.13,.065,.11)*fade));
  vec3 back=light>.5?page:1.-(1.-page)*(1.-g*.8);
  color=vec4(mix(back,c.rgb,ink),1);
}`;
