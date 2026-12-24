// A small neural network: a drawing on 28 by 28 pixels rises through the layers 64, 32 and 10.
import { card, startCard } from "./card.mjs";
export default { ...card, begin: 0.56 };

const spiral = () => {
  const c = new OffscreenCanvas(28, 28), g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 28, 28);
  // green counts along the stroke, so it can be drawn in time
  const path = Array.from({ length: 90 }, (_, i) => { const a = (i / 89) * Math.PI * 4.6, r = 11.6 - (i / 89) * 10.4; return [14 + r * Math.cos(a), 14 + r * Math.sin(a)]; });
  let run = 0; const total = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
  const image = g.createImageData(28, 28);
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
    let best = 9, at = 0; run = 0;
    path.slice(1).forEach((p, i) => {
      const [ax, ay] = path[i], bx = p[0] - ax, by = p[1] - ay, l = Math.hypot(bx, by);
      const f = Math.min(1, Math.max(0, ((x + 0.5 - ax) * bx + (y + 0.5 - ay) * by) / (l * l)));
      const d = Math.hypot(x + 0.5 - ax - f * bx, y + 0.5 - ay - f * by);
      if (d < best) { best = d; at = (run + f * l) / total; }
      run += l;
    });
    image.data.set([Math.max(0, Math.min(1, 1.45 - best)) * 255, at * 255, 0, 255], (y * 28 + x) * 4);
  }
  g.putImageData(image, 0, 0);
  return c;
};

// Layers as [columns, rows, spacing, height, depth], tilted back like floors, so the signal climbs.
const LAYERS = [[28, 28, 0.0285, -0.33, 0.16], [8, 8, 0.082, 0.09, 0.2], [8, 4, 0.082, 0.35, 0.24], [10, 1, 0.074, 0.53, 0.28]];
const TURN = 1.02, g = (n) => n.toFixed(4);
const pick = (type, value) => LAYERS.map((layer, l) => `if(l==${l})return ${type}(${value(layer)});`).join("");
const picture = `
const vec3 U=vec3(1,0,0),V=vec3(0,${g(Math.cos(TURN))},${g(-Math.sin(TURN))}),N=vec3(0,${g(Math.sin(TURN))},${g(Math.cos(TURN))});
vec2 count(int l){${pick("vec2", ([c, r]) => `${c},${r}`)}return vec2(1);}
float gap(int l){${pick("float", ([, , s]) => g(s))}return 1.;}
vec3 middle(int l){${pick("vec3", ([, , , y, z]) => `0,${g(y)},${g(-z)}`)}return vec3(0);}
vec3 place(int l,float k){vec2 n=count(l),id=vec2(mod(k,n.x),floor(k/n.x))-(n-1.)*.5;return middle(l)+(U*id.x+V*id.y)*gap(l);}
bool cell(vec3 o,vec3 v,int l,out vec2 id,out vec2 f){ // which cell of a layer the view ray meets
  vec3 q=o+v*(dot(middle(l)-o,N)/dot(v,N))-middle(l);vec2 at=vec2(dot(q,U),dot(q,V))/gap(l)+count(l)*.5;id=floor(at);f=fract(at)-.5;
  return all(greaterThanEqual(id,vec2(0)))&&all(lessThan(id,count(l)));
}
float wire(vec3 o,vec3 v,vec3 a,vec3 b,out float f){
  vec3 u=b-a,w=o-a;float A=dot(v,v),B=dot(v,u),C=dot(u,u),D=dot(v,w),E=dot(u,w),den=A*C-B*B;
  f=sat((A*E-B*D)/max(den,1e-6));float s=max((B*f-D)/A,0.);return length(o+v*s-a-u*f);
}
vec3 picture(vec3 o,vec3 v){
  v=normalize(vec3(v.xy*.62,v.z));vec3 sum=vec3(.004,.005,.009);vec2 id,f;
  float draw=smoothstep(.02,.22,t)*1.06,gone=smoothstep(.99,.92,t),flow=(t-.25)*8.;
  for(int l=0;l<3;l++)for(int i=0;i<44;i++){
    // a fixed choice of the many connections; each one climbs almost straight up
    float k=float(i)+float(l)*57.,from=floor(hash(vec2(k,1.3))*(l==0?784.:l==1?64.:32.));vec2 a=count(l),b=count(l+1);
    vec2 cell_=vec2(mod(from,a.x),floor(from/a.x)),aim=clamp(floor((cell_+.5)/a*b+(vec2(hash(vec2(k,2.7)),hash(vec2(k,4.1)))-.5)*1.7),vec2(0),b-1.);
    float to=l==2&&i<26?6.:aim.y*b.x+aim.x;
    float at,h=wire(o,v,place(l,from),place(l+1,to),at),w=.0011,x=flow-float(l)-at;
    sum+=(oil(.7,320.+at*160.+k*5.)*.06+(x>0.?comet(x*1.5,0.):vec3(0))*(l==2&&i>=26?.15:.8))*exp(-h*h/(w*w));
  }
  for(int l=3;l>0;l--)if(cell(o,v,l,id,f)){
    float h=length(f),x=flow-float(l)+.08-.6*id.y/count(l).y,on=l==3?step(abs(id.x-6.),.5):.25+.75*hash(id+float(l)*3.);
    vec3 lit=(x>0.?comet(x*(l==3?.30:.8),0.):vec3(0))*on*gone;
    sum=mix(sum,oil(.7,360.+80.*hash(id+float(l))+40.*sin(TAU*t+id.y))*.13,smoothstep(.27,.22,h));
    sum+=lit*(1.5*smoothstep(.27,.19,h)+.55*exp(-h*h*14.));
  }
  if(cell(o,v,0,id,f)){
    vec4 px=texelFetch(image,ivec2(id),0);float on=px.r*smoothstep(px.g-.02,px.g+.02,draw)*gone;
    float tile=smoothstep(.45,.35,max(abs(f.x),abs(f.y))),pen=bump(px.g-draw,.07)*step(draw,1.04)*px.r;
    vec3 rest=oil(.7,360.+80.*sin(id.x*.19+id.y*.12+TAU*t))*(.028+.05*hash(id));
    sum=mix(vec3(.004,.005,.009),rest,tile)+tile*(on*mix(vec3(1.,.96,.92),oil(.75,300.+px.g*460.)*1.5+.16,smoothstep(.2,.42,t))+pen*vec3(1.5,.7,.2));
  }
  return sum;
}`;

export const start = (theme) => startCard(theme, { phase: 0.5, picture, images: [spiral] });
