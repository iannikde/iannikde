// Renders a scene frame by frame on the GPU and writes a looping AVIF.
//   node render/studio.mjs horizon dark                 whole loop to assets/horizon-dark.avif
//   node render/studio.mjs horizon dark --at 0.1 x.png  one frame to look at
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { openChrome } from "./chrome.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [scene, theme, flag, at, still] = process.argv.slice(2);
const { size, seconds = 1, fps = 1, quality = 30, begin = 0 } = (await import(`./${scene}.mjs`)).default;
const [width, height] = size;
const count = Math.round(seconds * fps);
const times = flag === "--at" ? at.split(",").map(Number) : Array.from({ length: count }, (_, i) => (i / count + begin) % 1);
// Limited-range video rounds pure white down by one step, which would show as a faint box on a white page.
const white = theme === "light" ? ",lutyuv=y='val+4*clip((val-900)/40,0,1)'" : "";
// Every frame leans only on earlier ones, with a fresh start each second. Costs a little size, but Safari decodes
// it almost three times as fast and can then play the loops in real time.
const EASY = ["-g", String(fps), "-svtav1-params", "tune=0:pred-struct=1:fast-decode=2:tile-columns=1"];
const raw = ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(fps), "-i", "-", "-vf"];
const output = flag === "--at"
  ? [...raw, `vflip,tile=1x${times.length}`, "-frames:v", "1", "-update", "1", still]
  : [...raw, `vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p10le${white}`, "-c:v", "libsvtav1", "-preset", "4", "-crf", String(quality), ...EASY,
     "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-colorspace", "bt709", "-loop", "0", path.join(here, `../assets/${scene}-${theme}.avif`)];

const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", ...output], { stdio: ["pipe", "inherit", "ignore"] });
const types = { mjs: "text/javascript", html: "text/html" };
const server = createServer(async (req, res) => {
  if (req.method === "POST") {
    for await (const chunk of req) if (!ffmpeg.stdin.write(chunk)) await new Promise((r) => ffmpeg.stdin.once("drain", r));
    return res.end();
  }
  const file = path.normalize(req.url).replace(/^\/+/, "");
  if (!file) return res.setHeader("content-type", "text/html").end("<!doctype html><title>studio</title>");
  try { res.setHeader("content-type", types[file.split(".").pop()] ?? "text/plain").end(await readFile(path.join(here, file))); } catch { res.writeHead(404).end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));

const chrome = await openChrome();
try {
  const page = await chrome.page(`http://127.0.0.1:${server.address().port}/`);
  for (let i = 0; !(await page.run("document.title === 'studio' && document.readyState === 'complete'").catch(() => false)); i++) {
    if (i > 200) throw new Error("page did not load");
    await new Promise((r) => setTimeout(r, 100));
  }
  await page.run(`(async () => { const { start } = await import("/${scene}.mjs"); window.draw = await start(${JSON.stringify(theme)}); })()`);
  for (const t of times) await page.run(`(async () => { await fetch("/frame", { method: "POST", body: await draw(${t}) }); })()`);
} finally {
  await chrome.close();
  server.close();
  ffmpeg.stdin.end();
}
process.exitCode = await new Promise((r) => ffmpeg.on("close", r));
