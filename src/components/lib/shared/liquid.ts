/**
 * Liquid surfaces drawn as one crisp vector outline: describe each surface as a distance, `melt` them
 * together, and `outline` walks the edge. The springs keep their speed when they are redirected.
 */

export type LiquidSpring = { visualDuration: number; bounce: number };

/* ------------------------------------------------------------------ springs */

export type Body = { x: number; v: number; to: number; wait: number; k: number; c: number };

export const body = (x: number): Body => ({ x, v: 0, to: x, wait: 0, k: 300, c: 34 });

/** Same meaning of duration and bounce as motion's springs. Speed carries over when it is redirected. */
export function send(b: Body, to: number, s: LiquidSpring, delay: number) {
  const w = (2 * Math.PI) / (Math.max(0.01, s.visualDuration) * 1.2);
  b.to = to;
  b.wait = delay;
  b.k = w * w;
  b.c = 2 * Math.min(1, Math.max(0.05, 1 - s.bounce)) * w;
}

export function rest(b: Body, to: number) {
  b.x = b.to = to;
  b.v = b.wait = 0;
}

const STEP = 1 / 240;

/** Moves a body on by `dt` and says whether it is still going. */
export function step(b: Body, dt: number, precision: number) {
  for (let left = dt; left > 1e-6; left -= STEP) {
    const h = Math.min(STEP, left);
    if (b.wait > 0) {
      b.wait -= h;
      continue;
    }
    b.v += (b.k * (b.to - b.x) - b.c * b.v) * h;
    b.x += b.v * h;
  }
  if (b.wait <= 0 && Math.abs(b.to - b.x) < precision && Math.abs(b.v) < precision * 20) {
    rest(b, b.to);
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------- liquid */

/** Distance from a point to a rounded box centred on the origin. `p` above 2 squares the corners off. */
export function box(x: number, y: number, hw: number, hh: number, r: number, p: number) {
  const qx = Math.abs(x) - hw + r;
  const qy = Math.abs(y) - hh + r;
  if (qx > 0 && qy > 0) return (qx ** p + qy ** p) ** (1 / p) - r;
  return Math.max(qx, qy) - r;
}

/** Joins two distances so the surfaces flow into each other within `k` px. */
export function melt(a: number, b: number, k: number) {
  const h = k - Math.abs(a - b);
  return h > 0 ? Math.min(a, b) - (h * h) / (4 * k) : Math.min(a, b);
}

const CELL = 3;

/**
 * Walks the edge of a liquid (where `field` crosses zero) and returns it as one SVG path, so the
 * shape stays a crisp vector at any zoom. The inside of the liquid is negative.
 */
export function outline(
  field: (x: number, y: number) => number,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  const cols = Math.ceil((right - left) / CELL) + 1;
  const rows = Math.ceil((bottom - top) / CELL) + 1;
  const d = new Float32Array(cols * rows);
  for (let j = 0, i = 0; j < rows; j++)
    for (let c = 0; c < cols; c++, i++) d[i] = field(left + c * CELL, top + j * CELL);

  // Crossings are named by grid edge: 2i is the edge to the right of point i, 2i+1 the one below it.
  const next = new Map<number, number>();
  for (let j = 0; j < rows - 1; j++)
    for (let c = 0; c < cols - 1; c++) {
      const i = j * cols + c;
      const code =
        (d[i] < 0 ? 8 : 0) |
        (d[i + 1] < 0 ? 4 : 0) |
        (d[i + cols + 1] < 0 ? 2 : 0) |
        (d[i + cols] < 0 ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const n = 2 * i;
      const s = 2 * (i + cols);
      const w = 2 * i + 1;
      const e = 2 * (i + 1) + 1;
      // Liquid is always on the same side of the walk, so every piece chains into the next.
      if (code === 1) next.set(w, s);
      else if (code === 2) next.set(s, e);
      else if (code === 3) next.set(w, e);
      else if (code === 4) next.set(e, n);
      else if (code === 5) next.set(w, n).set(e, s);
      else if (code === 6) next.set(s, n);
      else if (code === 7) next.set(w, n);
      else if (code === 8) next.set(n, w);
      else if (code === 9) next.set(n, s);
      else if (code === 10) next.set(n, e).set(s, w);
      else if (code === 11) next.set(n, e);
      else if (code === 12) next.set(e, w);
      else if (code === 13) next.set(e, s);
      else next.set(s, w);
    }

  const point = (edge: number) => {
    const i = edge >> 1;
    const down = edge & 1;
    const a = d[i];
    const t = (a / (a - d[down ? i + cols : i + 1])) * CELL;
    const x = left + (i % cols) * CELL + (down ? 0 : t);
    const y = top + Math.floor(i / cols) * CELL + (down ? t : 0);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
  };

  let path = "";
  for (const start of next.keys()) {
    if (!next.has(start)) continue;
    let at: number | undefined = start;
    let pen = "M";
    while (at !== undefined) {
      const to: number | undefined = next.get(at);
      if (to === undefined) break;
      next.delete(at);
      path += pen + point(at);
      pen = "L";
      at = to;
    }
    path += "Z";
  }
  return path;
}
