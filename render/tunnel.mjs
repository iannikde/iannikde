// A look into the pipe itself, with packets of light coming towards you.
import { card, startCard } from "./card.mjs";
export default { ...card, begin: 0.5 };

const picture = `
const float R=.40;
float wide(vec2 p){return length(vec2(p.x,max(abs(p.y)-.20,0.)));} // the pipe is taller than it is wide
vec2 way(float z){float k=smoothstep(0.,7.,z);return k*vec2(.40*sin(z*.31+TAU*t)+.13*sin(z*.67-TAU*t),.27*cos(z*.27+TAU*t));} // the pipe winds, and slowly moves
vec3 picture(vec3 p,vec3 v){
  v=normalize(vec3(v.xy*.42,v.z));
  float ring=wide(p.xy)-R;
  if(ring>0.)return oil(.8,410.+70.*sin(atan(p.y,p.x)+TAU*t))*(.012+.62*bump(ring,.0045)+.07*exp(-ring*20.));
  float s=0.,h=0.;vec3 q=p;
  for(int i=0;i<150;i++){q=p+v*s;h=R-wide(q.xy-way(-q.z));if(h<.0015||-q.z>30.)break;s+=max(h*.8,.002);}
  float z=-q.z;vec2 c=q.xy-way(z);float angle=atan(c.y,c.x)+z*.12;
  vec3 skin=oil(.55+.35*sin(angle+z*.3),390.+110.*sin(angle*2.+z*.5+TAU*t)+70.*sin(z*.8));
  float fog=exp(-z*.13),ribs=pow(.5+.5*cos(TAU*(z*1.25+t*8.)),26.),seams=pow(.5+.5*cos(angle*10.),90.);
  vec3 sum=skin*(.020+.34*ribs+.13*seams)*fog;
  for(int i=0;i<2;i++){ // packets, racing to the viewer with their colours behind them
    float gone=fract(t*2.+float(i)*.5),at=30.*(1.-gone)-5.5;
    sum+=comet((z-at)*.62,0.)*smoothstep(1.,.84,gone)*smoothstep(0.,.05,gone)*(.34+1.3*ribs+.5*seams)*exp(-max(at,0.)*.035);
  }
  return sum+vec3(1.,.96,.90)*smoothstep(11.,27.,z)*.95; // the friend at the other end
}`;

export const start = (theme) => startCard(theme, { phase: 0, picture });
