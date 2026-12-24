// Typing pictures: finds the character whose shape comes closest to a patch of light, and prints it.
export const GRID = [4, 8]; // how finely a character's shape is compared
const GLYPHS = ["400", "700"].flatMap((weight) => Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), weight]));

// cell: pixels per character
export const alphabet = (texture, cell) => ({ type: texture(0, 0, typeset(cell)), shapes: texture(GLYPHS.length * GRID[0], GRID[1], shapesOf(typeset(cell.map((n) => n * 4)))) });

// All characters in one row, each in its own cell.
function typeset([w, h]) {
  const sheet = new OffscreenCanvas(GLYPHS.length * w, h), g = sheet.getContext("2d");
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
  GLYPHS.forEach(([letter, weight], i) => {
    g.save(); g.beginPath(); g.rect(i * w, 0, w, h); g.clip();
    g.font = `${weight} ${h * 0.83}px Menlo, monospace`; g.fillText(letter, (i + 0.5) * w, h * 0.76); g.restore();
  });
  return sheet;
}
// How much ink each character has in each part of its cell, bottom row first.
function shapesOf(sheet) {
  const w = sheet.width / GLYPHS.length, h = sheet.height, [gx, gy] = GRID, bw = w / gx, bh = h / gy, { data } = sheet.getContext("2d").getImageData(0, 0, sheet.width, h);
  const out = new Float32Array(GLYPHS.length * gx * gy * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < sheet.width; x++)
    out[((gy - 1 - Math.floor(y / bh)) * GLYPHS.length * gx + Math.floor(x / bw)) * 4] += data[(y * sheet.width + x) * 4 + 3] / 255 / bw / bh;
  return out;
}

// GLSL: which character fits these brightness values, bottom row first?
export const PICK = `
uniform sampler2D shapes;
int closest(float want[${GRID[0] * GRID[1]}]){
  float best=1e9;int pick=0;
  for(int g=0;g<${GLYPHS.length};g++){
    float d=0.,mean=0.;
    for(int i=0;i<${GRID[0] * GRID[1]};i++){float e=min(texelFetch(shapes,ivec2(g*${GRID[0]}+i%${GRID[0]},i/${GRID[0]}),0).r*2.05,1.)-want[i];d+=e*e;mean+=e;}
    d+=mean*mean/${GRID[0] * GRID[1]}.*2.5;if(d<best){best=d;pick=g;}
  }
  return pick;
}
`;
// GLSL: ink of a character at the current pixel.
export const stamp = (cell) => `
uniform sampler2D type;
const ivec2 CELL=ivec2(${cell});
float stamp(int pick){ivec2 p=ivec2(gl_FragCoord.xy)%CELL;return texelFetch(type,ivec2(pick*CELL.x+p.x,p.y),0).a;}
`;
