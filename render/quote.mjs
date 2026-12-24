// The line above the scene: plain letters, typed with the same characters as the scene below it.
import { studio, GLSL, PAGE } from "./gl.mjs";
import { GRID, PICK, stamp, alphabet } from "./ascii.mjs";

const LINES = ["Und wenn du lange", "in einen Abgrund blickst,", "blickt der Abgrund", "auch in dich hinein."], NAME = "Friedrich Nietzsche";
const WIDE = 7, TALL = 4, PITCH = 9; // a letter is WIDE characters across, its body TALL rows high, and lines are PITCH rows apart
const COLS = 188, ROWS = LINES.length * PITCH + 10, CELL = [9, 18]; // characters, and pixels per character
const settings = { size: [COLS * CELL[0], ROWS * CELL[1]], seconds: 8, fps: 12, quality: 36, begin: 0.8 };
export default settings;

export function start(theme) {
  const { program, texture, target, pass, pixels } = studio(...settings.size), light = theme === "light" ? 1 : 0;
  const { type, shapes } = alphabet(texture, CELL), pen = texture(0, 0, written());
  const match = program(MATCH), blur = program(BLUR), finish = program(FINISH), cells = target(COLS, ROWS), a = target(COLS * 2, ROWS * 4), b = target(COLS * 2, ROWS * 4);
  return (t) => {
    pass(match, cells, { pen, shapes, t, light });
    pass(blur, b, { cells, image: cells, step_: [1 / b.w, 0], first: 1 });
    pass(blur, a, { cells, image: b, step_: [0, 1 / a.h], first: 0 });
    pass(finish, null, { cells, type, halo: a, page: PAGE[theme], light });
    return pixels();
  };
}

// One unit is the height of one character. Every letter sits on whole characters, so the same letter always looks the same.
function written() {
  const k = 32, sheet = new OffscreenCanvas((COLS * k) / 2, ROWS * k), g = sheet.getContext("2d"), em = 100;
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = "#fff"; g.font = `700 ${em}px Menlo, monospace`;
  const advance = g.measureText("n").width, { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = g.measureText("o");
  const write = (text, wide, tall, base) => {
    const left = Math.round((COLS - text.length * wide) / 2);
    g.setTransform((k * wide) / 2 / advance, 0, 0, (k * tall) / (up + down), (left * k) / 2, (base - (tall * down) / (up + down)) * k); g.fillText(text, 0, 0);
  };
  LINES.forEach((line, i) => write(line, WIDE, TALL, PITCH * i + 8));
  write(NAME, 6, 3, PITCH * LINES.length + 7);
  return sheet;
}

const GLEAM = `
// Light runs along the lines, one after the other, then rests.
vec3 gleam(float row,float x){return comet((-1.+${(LINES.length * 7 + 4).toFixed(1)}*t/.72)-(x+row)*7.,light);}
`;
const MATCH = `
uniform sampler2D pen;uniform float t,light;
${GLSL}${PICK}${GLEAM}
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);vec2 at=(vec2(id)+.5)/vec2(${COLS},${ROWS});float want[${GRID[0] * GRID[1]}],all=0.;
  for(int i=0;i<${GRID[0] * GRID[1]};i++){want[i]=min(textureLod(pen,(vec2(id*ivec2(${GRID})+ivec2(i%${GRID[0]},i/${GRID[0]}))+.5)/vec2(${COLS * GRID[0]},${ROWS * GRID[1]}),2.).r*1.05,1.);all+=want[i];}
  int pick=all>1.2?closest(want):0;
  float row=floor((float(${ROWS}-id.y)-2.5)/${PITCH.toFixed(1)});vec3 lit=gleam(row,at.x);
  float power=sat(max(lit.r,max(lit.g,lit.b))*1.3);
  vec3 rest=light>.5?mix(vec3(.27,.15,.66),vec3(.72,.13,.44),at.x):srgb(mix(vec3(.62,.56,.95),vec3(1.,.66,.78),at.x));
  if(row>${(LINES.length - 0.5).toFixed(1)}){lit=vec3(0);power=0.;rest=mix(rest,light>.5?vec3(1):vec3(.05,.066,.09),light>.5?.12:.3);} // the name steps back
  vec3 bright=light>.5?.07+.83*pow(lit/max(max(lit.r,max(lit.g,lit.b)),1e-3),vec3(1.25)):srgb(tone(lit*2.2));
  color=vec4(mix(rest,bright,power),float(pick)+(pick>0?.5*power*.98:0.));
}`;
const BLUR = `uniform sampler2D image,cells;uniform vec2 step_;uniform float first;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-10;i<=10;i++){float k=exp(-float(i*i)/34.);vec2 at=uv+step_*float(i);vec3 v;
  if(first>.5){vec4 c=texelFetch(cells,clamp(ivec2(at*vec2(textureSize(cells,0))),ivec2(0),textureSize(cells,0)-1),0);v=c.a>=1.?c.rgb*(.05+2.*fract(c.a)):vec3(0);}else v=texture(image,at).rgb;
  s+=v*k;w+=k;}color=vec4(s/w,1);}`;
const FINISH = `uniform sampler2D cells,halo;uniform vec3 page;uniform float light;
${GLSL}${stamp(CELL)}
void main(){
  vec4 c=texelFetch(cells,ivec2(gl_FragCoord.xy)/CELL,0);vec2 e=abs(uv-.5)*2.;float fade=pow(max(0.,1.-pow(e.x,6.)),1.5)*pow(max(0.,1.-pow(e.y,6.)),1.5);
  vec3 g=srgb(tone(texture(halo,uv).rgb*vec3(.20,.12,.19)*fade));
  vec3 back=light>.5?page:1.-(1.-page)*(1.-g*.8);
  color=vec4(mix(back,c.rgb,stamp(int(c.a))),1);
}`;
