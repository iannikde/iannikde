// The line above the scene, in script. Once per loop the light of the scene runs through the ink.
import { studio, GLSL, PAGE } from "./gl.mjs";

const settings = { size: [1280, 400], seconds: 8, fps: 24, quality: 34, begin: 0.8 };
export default settings;

const LINES = ["Und wenn du lange in einen Abgrund blickst,", "blickt der Abgrund auch in dich hinein."], NAME = "Friedrich Nietzsche";

export function start(theme) {
  const [W, H] = settings.size, { program, texture, target, pass, pixels } = studio(W, H), light = theme === "light" ? 1 : 0;
  const ink = texture(0, 0, written(W, H)), draw = program(INK), blur = program(BLUR), finish = program(FINISH);
  const a = target(W / 4, H / 4), b = target(W / 4, H / 4);
  return (t) => {
    pass(draw, a, { ink, t, light });
    pass(blur, b, { image: a, step_: [1 / b.w, 0] });
    pass(blur, a, { image: b, step_: [0, 1 / a.h] });
    pass(finish, null, { ink, halo: a, page: PAGE[theme], t, light });
    return pixels();
  };
}

// First line in red, second in green, name in blue, so the light can follow each line although their loops overlap.
function written(W, H) {
  const sheet = new OffscreenCanvas(W * 2, H * 2), g = sheet.getContext("2d");
  const write = (text, y, size, color) => { g.font = `${size}px Zapfino, cursive`; g.fillStyle = g.strokeStyle = color; g.fillText(text, W / 2, y * H); g.strokeText(text, W / 2, y * H); };
  g.fillRect(0, 0, W * 2, H * 2);
  g.scale(2, 2); g.textAlign = "center"; g.globalCompositeOperation = "lighter"; g.lineWidth = 0.8; g.lineJoin = "round";
  g.font = "100px Zapfino, cursive";
  const size = (100 * W * 0.92) / Math.max(...LINES.map((line) => g.measureText(line).width));
  write(LINES[0], 0.36, size, "#f00"); write(LINES[1], 0.645, size, "#0f0"); write(NAME, 0.885, size * 0.58, "#00f");
  return sheet;
}

const LIGHT = `
${GLSL}
uniform sampler2D ink;uniform float t,light;
// The first line, then the second, then a pause.
vec3 gleam(float row){return comet(-1.+19.*t/.62-(uv.x+row)*7.,light);}
float most(vec3 c){return max(c.r,max(c.g,c.b));}
`;
const INK = `${LIGHT}
void main(){vec3 a=texture(ink,uv).rgb,x=gleam(0.),y=gleam(1.);color=vec4(a.r*x*most(x)+a.g*y*most(y),1);}`;
const BLUR = `uniform sampler2D image;uniform vec2 step_;void main(){vec3 s=vec3(0);float w=0.;for(int i=-9;i<=9;i++){float k=exp(-float(i*i)/28.);s+=texture(image,uv+step_*float(i)).rgb*k;w+=k;}color=vec4(s/w,1);}`;
const FINISH = `${LIGHT}
uniform sampler2D halo;uniform vec3 page;
void main(){
  vec3 a=texture(ink,uv).rgb;float all=sat(a.r+a.g+a.b);vec2 e=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(e.x,6.)),1.5)*pow(max(0.,1.-pow(e.y,4.)),1.5);
  vec3 film_=oil(.8,340.+uv.x*260.+uv.y*90.),rest=mix(vec3(.62,.60,.72)+.18*film_,vec3(.075,.06,.13)+.14*film_,light);
  vec3 lit=a.r>=a.g?gleam(0.):gleam(1.);lit*=step(a.b,max(a.r,a.g));
  vec3 pen=mix(rest*(1.-.35*step(max(a.r,a.g),a.b)*(1.-light)),lit*mix(1.5,.8,light),sat(most(lit)*1.4));
  vec3 g=srgb(tone(texture(halo,uv).rgb*1.1*fade));float m=most(g);
  vec3 back=light>.5?page*mix(vec3(1),m>0.?g/m:vec3(1),m*.35):1.-(1.-page)*(1.-g*.7);
  color=vec4(mix(back,srgb(tone(pen*1.35)),all),1);
}`;
