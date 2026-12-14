/**
 * The outline of a rounded box as a sheet that can be pushed about: `out` says how far each point of
 * the edge is moved along its own normal, in px, outwards being positive.
 */
export function membrane(w: number, h: number, corner: number, out: (x: number, y: number, nx: number, ny: number) => number, every = 7) {
  if (w < 1 || h < 1) return "";
  const r = Math.min(corner, w / 2, h / 2);
  const points: string[] = [];
  const add = (x: number, y: number, nx: number, ny: number) => {
    const by = out(x, y, nx, ny);
    points.push(`${(x + nx * by).toFixed(2)} ${(y + ny * by).toFixed(2)}`);
  };
  const line = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / every));
    for (let i = 0; i < n; i++) add(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, nx, ny);
  };
  const turn = (cx: number, cy: number, from: number) => {
    const n = Math.max(4, Math.round(r / 2));
    for (let i = 0; i < n; i++) {
      const a = from + ((Math.PI / 2) * i) / n;
      add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
  };
  line(r, 0, w - r, 0, 0, -1);
  turn(w - r, r, -Math.PI / 2);
  line(w, r, w, h - r, 1, 0);
  turn(w - r, h - r, 0);
  line(w - r, h, r, h, 0, 1);
  turn(r, h - r, Math.PI / 2);
  line(0, h - r, 0, r, -1, 0);
  turn(r, r, Math.PI);
  return `M${points.join("L")}Z`;
}
