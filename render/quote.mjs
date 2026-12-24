// The line above the scene: a still, small, one character per cell, in the same type as the scene below it.
// White on GitHub's dark page, black on the light one, transparent around it. Render with --at 0.
import { studio } from "./gl.mjs";
import { stamp, alphabet } from "./ascii.mjs";

const LINES = [[1, "Und wenn du lange in einen Abgrund blickst,"], [3, "blickt der Abgrund auch in dich hinein."], [6, "Friedrich Nietzsche"]]; // row, words
const COLS = 47, ROWS = 8, CELL = [22, 36]; // characters, and pixels per character: a little wider than the type, so the line can breathe
const settings = { size: [COLS * CELL[0], ROWS * CELL[1]] };
export default settings;

export function start(theme) {
  const { program, texture, pass, pixels } = studio(...settings.size), { type } = alphabet(texture, CELL), text = texture(COLS, ROWS, typed()), print = program(PRINT);
  return () => { pass(print, null, { text, type, ink: theme === "light" ? 0 : 1 }); return pixels(); };
}

// Which character sits in which cell, bottom row first.
function typed() {
  const out = new Float32Array(COLS * ROWS * 4);
  for (const [row, words] of LINES) [...words].forEach((letter, i) => { out[((ROWS - 1 - row) * COLS + (COLS - words.length) / 2 + i) * 4] = letter.charCodeAt(0) - 32; });
  return out;
}

const PRINT = `
uniform sampler2D text;uniform float ink;
${stamp(CELL)}
void main(){color=vec4(vec3(ink),stamp(int(texelFetch(text,ivec2(gl_FragCoord.xy)/CELL,0).r)));}`;
