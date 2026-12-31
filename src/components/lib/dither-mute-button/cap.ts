import { TILE } from "../shared/tile";

// One key in its hole, lit like a real one: a plate with a rounded rim, a dark gap, and a cap with straight sides, a
// soft shoulder and a hollow top. The light is worked out for every dot, and then each dot is only one of a few tones.

/** Room round the button for the rim and the shade, in pixels. */
export const ROOM = 18;

export type Metal = {
  W: number;
  H: number;
  round: number;
  /** How far the cap stands out of its hole, and how much of that it has left. */
  tall: number;
  up: number;
  /** How wide the gap and the rim are. */
  gap: number;
  rim: number;
  /** How wide the shoulder of the cap is, and how hollow its top. */
  shoulder: number;
  hollow: number;
  shine: number;
  /** Which way the light comes from. */
  lx: number;
  ly: number;
  /** The little lamp: how bright, or minus one for none. */
  lamp: number;
  spread: number;
  shade: number;
};

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

/** How far outside a rounded box a spot is. */
function box(x: number, y: number, hx: number, hy: number, r: number) {
  const ax = Math.abs(x) - hx + r;
  const ay = Math.abs(y) - hy + r;
  if (ax > 0 && ay > 0) return Math.sqrt(ax * ax + ay * ay) - r;
  return Math.max(ax, ay) - r;
}

export type Tones = { cap: number[][]; plate: number[][]; lamp: number[][]; ground: number[] };

export function paint(img: ImageData, step: number, m: Metal, tones: Tones) {
  const { data, width: cols, height: rows } = img;
  const [hx, hy] = [m.W / 2, m.H / 2];
  const high = m.tall * m.up;
  // The cap is smaller than the button by the gap and the rim, and drawn up the page by as much as it stands out.
  const [cx, cy] = [hx - m.gap - m.rim, hy - m.gap - m.rim - m.tall / 2];
  const base = m.tall / 2;
  const r = Math.min(m.round, cy);
  const lampAt = [cx - 17, base - high];
  data.fill(0);
  const put = (n: number, set: number[][], v: number, t: number) => {
    const f = clamp(v) * (set.length - 1.001);
    const low = Math.floor(f);
    data.set(set[low + (f - low > t ? 1 : 0)], n);
    data[n + 3] = 255;
  };
  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * step - ROOM - hy;
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * step - ROOM - hx;
      const t = TILE[j & 7][i & 7];
      const n = (j * cols + i) * 4;

      // The top of the cap.
      const ty = y - base + high;
      const d = box(x, ty, cx, cy, r);
      if (d <= 0) {
        const gx = box(x + 1, ty, cx, cy, r) - d;
        const gy = box(x, ty + 1, cx, cy, r) - d;
        const lean = gx * m.lx + gy * m.ly;
        const s = clamp(1 + d / m.shoulder);
        const u = x / cx;
        const w = ty / cy;
        // A hollow is lit on the side away from the light.
        let v = 0.56 - (u * m.lx * 0.5 + w * m.ly) * 0.2 * m.hollow * (1 - s);
        v += lean * s * s * (lean > 0 ? 0.3 : 0.5);
        // The window it stands under, on the shoulder.
        const window = m.shine * Math.max(0, lean) ** 3 * Math.exp(-(((s - 0.55) / 0.3) ** 2));
        // Where the shoulder meets the hollow there's a soft crease.
        v -= 0.07 * m.hollow * Math.exp(-(((d + m.shoulder + 1) / 2) ** 2));
        // Sunk in its hole, the plate throws its shade over it.
        const sunk = 1 - m.up;
        v -= sunk * 0.42 * Math.exp(-Math.max(0, -box(x + m.lx * 4, ty + m.ly * 4, cx, cy, r)) / 5);
        v -= sunk * 0.07;
        if (m.lamp >= 0) {
          const [a, b] = [x - lampAt[0], y - lampAt[1]];
          const away = Math.sqrt(a * a + b * b);
          if (away < 4.6) {
            // A bead of glass in a dark socket.
            const bead = away < 3.4;
            put(n, tones.lamp, bead ? 0.2 + m.lamp * 0.62 - (a * 0.05 + b * 0.07) * (0.5 + m.lamp) : 0, t);
            continue;
          }
          // Reveal the nearest dots first, feathering the advancing edge.
          const distance = away - 4.6;
          const coverage = clamp((m.spread * 28 - distance) / 3);
          if (coverage * 0.8 * Math.exp(-distance / 5) > t) {
            data.set(tones.lamp[2], n);
            data[n + 3] = 255;
            continue;
          }
        }
        // Its gleam is only ever dots lying on it. They crowd, but they never close up.
        if (Math.min(0.72, window * 0.8) * (0.35 + 0.65 * m.up) > t) {
          data.set(tones.cap[5], n);
          data[n + 3] = 255;
        } else put(n, tones.cap, Math.min(0.8, v), t);
        continue;
      }

      // Its side: the same outline, all the way down to the bottom.
      const foot = box(x, y - clamp(y, base - high, base), cx, cy, r);
      if (foot <= 0 && high > 0.3) {
        const deep = clamp((ty - cy) / Math.max(1, high));
        // It turns away at both ends, and picks up a little from the plate below.
        const end = Math.abs(x) > cx - r ? ((Math.abs(x) - cx + r) / r) ** 2 : 0;
        put(n, tones.cap, 0.27 - end * (0.16 - Math.sign(x) * m.lx * 0.12) + (deep < 0.2 ? 0.12 : 0) - deep * 0.1, t);
        continue;
      }

      // The gap: dark, and darkest on the side the cap shades.
      const out = box(x, y, hx, hy, m.round + m.gap + m.rim);
      const well = out + m.rim;
      if (well <= 0) {
        const near = box(x + m.lx * high * 0.6, y - base + m.ly * high * 0.6, cx, cy, r);
        put(n, tones.plate, 0.02 + 0.3 * clamp(near / 7) * clamp(-well / 2), t);
        continue;
      }
      if (out <= 0) {
        // The rim, rounded over: one side of it up to the light, the other down into the hole.
        const gx = box(x + 1, y, hx, hy, m.round + m.gap + m.rim) - out;
        const gy = box(x, y + 1, hx, hy, m.round + m.gap + m.rim) - out;
        const roll = (well / m.rim) * 2 - 1;
        put(n, tones.plate, 0.66 + (gx * m.lx + gy * m.ly) * roll * 0.42, t);
        continue;
      }
      // And the shade it all leaves on the page.
      const far = box(x + m.lx * 3, y + m.ly * 3 - 2, hx - 1, hy - 1, m.round + 6);
      if (m.shade * (far < 0 ? 1 : Math.max(0, 1 - far / 12) ** 2) > t) {
        data.set(tones.ground, n);
        data[n + 3] = 120;
      }
    }
  }
}
