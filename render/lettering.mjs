// The wordmark as centre lines. One unit is the x-height, y points up.
// Every stroke is a list of points; `reach` is the distance light has travelled from the first dot.
const TAU = Math.PI * 2;
const STEP = 0.012;

const line = (x0, y0, x1, y1) => {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
};
const arc = (cx, cy, rx, ry, from, to) => {
  const n = Math.max(6, Math.ceil((Math.abs(to - from) * Math.max(rx, ry)) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
};
const bezier = (p, q, r, s) => {
  const n = 60;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [0, 1].map((k) => u ** 3 * p[k] + 3 * u * u * t * q[k] + 3 * u * t * t * r[k] + t ** 3 * s[k]);
  });
};
const join = (...parts) => parts.flatMap((p, i) => (i ? p.slice(1) : p));

// Down the stem, around the foot and into the next letter at `to`.
const foot = (x, top, to, r = 0.27, rise = 0.42) =>
  join(line(x, top, x, r), arc(x + r, r, r, r, Math.PI, Math.PI * 1.5), bezier([x + r, 0], [x + r + (to - x - r) * 0.62, 0], [to, rise * 0.35], [to, rise]));

export function wordmark() {
  const strokes = [], dots = [];
  let x = 0;
  const arch = 0.72, gap = 0.62;

  // i
  dots.push([x, 1.5]);
  strokes.push(foot(x, 1, x + gap));
  x += gap;
  // a: the bowl starts where the i arrives
  strokes.push(arc(x + 0.47, 0.5, 0.47, 0.5, Math.PI, Math.PI - TAU));
  x += 0.94;
  strokes.push(foot(x, 1, x + gap));
  x += gap;
  // n, n
  for (let i = 0; i < 2; i++) {
    strokes.push(line(x, 0, x, 1));
    strokes.push(join(line(x, 0.42, x, 0.62), arc(x + arch / 2, 0.62, arch / 2, 0.38, Math.PI, 0), foot(x + arch, 0.62, x + arch + gap)));
    x += arch + gap;
  }
  // i
  dots.push([x, 1.5]);
  strokes.push(foot(x, 1, x + gap));
  x += gap;
  // k
  strokes.push(line(x, 0, x, 1.62));
  strokes.push(bezier([x, 0.36], [x + 0.2, 0.44], [x + 0.46, 0.72], [x + 0.62, 1]));
  strokes.push(bezier([x + 0.24, 0.51], [x + 0.44, 0.42], [x + 0.4, 0.0], [x + 0.78, 0.02]));
  const width = x + 0.78;
  // Stroke 7 is the second i: the reply starts there.
  return { strokes, dots, width, reach: travel(strokes, 0), reply: travel(strokes, 7) };
}

// Shortest way for the light from the top of stroke `from` to every point.
function travel(strokes, from) {
  const nodes = strokes.flatMap((s, k) => s.map((p, i) => ({ p, k, i, d: Infinity })));
  const index = new Map(nodes.map((n, id) => [`${n.k}:${n.i}`, id]));
  const cell = new Map(), key = (p) => `${Math.round(p[0] / 0.03)},${Math.round(p[1] / 0.03)}`;
  nodes.forEach((n, id) => cell.set(key(n.p), [...(cell.get(key(n.p)) ?? []), id]));
  const next = nodes.map((n, id) => {
    const out = [];
    for (const j of [n.i - 1, n.i + 1]) if (index.has(`${n.k}:${j}`)) out.push(index.get(`${n.k}:${j}`));
    const [cx, cy] = key(n.p).split(",").map(Number);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const o of cell.get(`${cx + a},${cy + b}`) ?? []) if (nodes[o].k !== n.k || Math.abs(nodes[o].i - n.i) > 20) out.push(o);
    return out;
  });
  const start = index.get(`${from}:0`);
  let front = [start];
  nodes[start].d = 0;
  while (front.length) {
    const wave = [];
    for (const id of front) for (const o of next[id]) {
      const d = nodes[id].d + Math.hypot(nodes[id].p[0] - nodes[o].p[0], nodes[id].p[1] - nodes[o].p[1]);
      if (d < nodes[o].d - 1e-6) { nodes[o].d = d; wave.push(o); }
    }
    front = wave;
  }
  return strokes.map((s, k) => s.map((_, i) => nodes[index.get(`${k}:${i}`)].d));
}
