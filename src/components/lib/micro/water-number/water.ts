/**
 * The water in the field. Its surface is a row of columns, each pulled level and dragging its
 * neighbours with it, which is all it takes for waves to run along, bounce off the sides and cross.
 * It draws straight to the page, and stops altogether once it is still.
 */
const COLUMNS = 56;
const TICK = 1 / 120;
/** How fast waves run, how hard the surface is pulled level, and how soon they die away. */
const SPREAD = 2600;
const LEVEL = 26;
const DRAG = 1.5;
const BLUR = 34;
const BITS = 18;
const FALL = 900;

type Bit = { x: number; y: number; vx: number; vy: number; r: number; age: number; kind: "drop" | "bubble" | null };
type Parts = { front: SVGPathElement; back: SVGPathElement; shine: SVGPathElement; pour: SVGPathElement; bits: SVGCircleElement[] };

export class Water {
  width = 0;
  height = 0;
  /** 0 to 1, where it is and where it is going. */
  full = 0;
  want = 0;
  private rise = 0;
  private u = new Float32Array(COLUMNS);
  private v = new Float32Array(COLUMNS);
  private bits: Bit[] = Array.from({ length: BITS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, age: 0, kind: null }));
  private next = 0;
  private frame = 0;
  private last = 0;
  private spare = 0;
  private time = 0;
  /** How thick the stream coming in is, and how thick it should be. */
  private stream = 0;
  private open = 0;

  constructor(
    private parts: Parts,
    private still: boolean,
    /** Told how the middle of the surface lies, for whatever is floating on it. */
    private float: (lift: number, slope: number) => void,
  ) {}

  size(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.draw();
  }

  set(full: number, now = false) {
    this.want = full;
    if (now || this.still) {
      this.full = full;
      this.rise = 0;
      this.draw();
    } else this.wake();
  }

  /** Push the surface at `x`, down being positive. */
  push(x: number, force: number, spread = 3) {
    if (this.still || !this.width) return;
    const at = (x / this.width) * (COLUMNS - 1);
    for (let i = 0; i < COLUMNS; i++) this.v[i] -= force * Math.exp(-((i - at) ** 2) / (2 * spread * spread));
    this.wake();
  }

  /** Tip the whole lot towards one side: 1 is the right. */
  tip(force: number) {
    if (this.still) return;
    for (let i = 0; i < COLUMNS; i++) this.v[i] += force * -Math.cos((Math.PI * i) / (COLUMNS - 1));
    this.wake();
  }

  pour(thick: number) {
    if (this.still) return;
    this.open = thick;
    this.wake();
  }

  surface(x: number) {
    const i = Math.max(0, Math.min(COLUMNS - 1, (x / Math.max(1, this.width)) * (COLUMNS - 1)));
    const a = Math.floor(i);
    const u = this.u[a] + ((this.u[Math.min(COLUMNS - 1, a + 1)] ?? 0) - this.u[a]) * (i - a);
    return this.height - this.depth() - u * this.calm();
  }

  splash(x: number, many: number, force: number) {
    if (this.still) return;
    for (let i = 0; i < many; i++) {
      const way = (Math.random() - 0.5) * 2;
      this.add({
        x: x + way * 6,
        y: this.surface(x) - 2,
        vx: way * force * 0.55,
        vy: -force * (0.5 + Math.random() * 0.6),
        r: 1.2 + Math.random() * 1.7,
        age: 0,
        kind: "drop",
      });
    }
  }

  bubble(x: number) {
    if (this.still) return;
    this.add({
      x: x + (Math.random() - 0.5) * 18,
      y: this.height - 4 - Math.random() * 8,
      vx: (Math.random() - 0.5) * 10,
      vy: -26 - Math.random() * 26,
      r: 1 + Math.random() * 2,
      age: 0,
      kind: "bubble",
    });
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private add(bit: Bit) {
    this.bits[this.next] = bit;
    this.next = (this.next + 1) % BITS;
  }

  /** Full is a little short of the lid, so there is a surface left to see and room for it to slap. */
  private depth() {
    return this.full * this.height * 0.88;
  }

  /** With next to nothing in it there is nothing to make waves with. */
  private calm() {
    return Math.min(1, this.depth() / 14);
  }

  private wake() {
    if (this.frame || this.still) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.run);
  }

  private run = (now: number) => {
    this.spare += Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    while (this.spare >= TICK) {
      this.step(TICK);
      this.spare -= TICK;
    }
    this.draw();
    let most = Math.abs(this.want - this.full) * 100 + Math.abs(this.rise) * 20 + this.stream + this.open;
    for (let i = 0; i < COLUMNS; i++) most = Math.max(most, Math.abs(this.u[i]), Math.abs(this.v[i]) / 12);
    const loose = this.bits.some((bit) => bit.kind);
    if (most > 0.05 || loose) this.frame = requestAnimationFrame(this.run);
    else {
      this.frame = 0;
      this.u.fill(0);
      this.v.fill(0);
      this.full = this.want;
      this.draw();
    }
  };

  private step(dt: number) {
    const { u, v } = this;
    this.time += dt;
    this.rise += ((this.want - this.full) * 90 - this.rise * 19) * dt;
    this.full += this.rise * dt;
    this.stream += (this.open - this.stream) * Math.min(1, dt * 14);
    let mean = 0;
    for (let i = 0; i < COLUMNS; i++) {
      const l = u[Math.max(0, i - 1)];
      const r = u[Math.min(COLUMNS - 1, i + 1)];
      const vl = v[Math.max(0, i - 1)];
      const vr = v[Math.min(COLUMNS - 1, i + 1)];
      // The last part rubs neighbours together, which takes out the jagged little waves first.
      v[i] += ((l + r - 2 * u[i]) * SPREAD - u[i] * LEVEL - v[i] * DRAG + (vl + vr - 2 * v[i]) * BLUR) * dt;
    }
    for (let i = 0; i < COLUMNS; i++) {
      u[i] += v[i] * dt;
      mean += u[i];
    }
    mean /= COLUMNS;
    const top = this.height - this.depth();
    for (let i = 0; i < COLUMNS; i++) {
      // However it moves there is still the same amount of it.
      u[i] -= mean;
      if (u[i] > top) {
        u[i] = top;
        v[i] *= -0.4;
      }
    }
    for (const bit of this.bits) {
      if (!bit.kind) continue;
      bit.age += dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      const level = this.surface(bit.x);
      if (bit.kind === "drop") {
        bit.vy += FALL * dt;
        if (bit.y < bit.r) {
          // Off the lid.
          bit.y = bit.r;
          bit.vy = Math.abs(bit.vy) * 0.35;
        }
        if (bit.vy > 0 && bit.y > level) {
          bit.kind = null;
          this.push(bit.x, 16 * bit.r, 1.4);
        }
      } else {
        bit.x += Math.sin(bit.age * 9 + bit.r * 5) * 10 * dt;
        if (bit.y < level + bit.r) {
          bit.kind = null;
          this.push(bit.x, -10 * bit.r, 1.2);
        }
      }
    }
  }

  /** The surface as a smooth line, a little different for each layer so one slides over the other. */
  private line(shift: number, size: number) {
    const { width, u } = this;
    const base = this.height - this.depth();
    const calm = this.calm();
    const wave = Math.max(0, Math.min(1, this.restless())) * 1.6;
    const points: [number, number][] = [];
    for (let i = 0; i < COLUMNS; i += 1) {
      const j = Math.max(0, Math.min(COLUMNS - 1, i + shift));
      const y = base - (u[j] * size + Math.sin(i * 0.34 + this.time * (shift ? -4.2 : 5.4)) * wave) * calm;
      points.push([(i / (COLUMNS - 1)) * width, Math.max(0.5, Math.min(this.height, y))]);
    }
    let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(2)}`;
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i];
      const [nx, ny] = points[i + 1];
      d += `Q${x.toFixed(1)} ${y.toFixed(2)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(2)}`;
    }
    const end = points[points.length - 1];
    return `${d}L${end[0].toFixed(1)} ${end[1].toFixed(2)}`;
  }

  /** How much is going on, so the small ripples come and go with the big ones. */
  private restless() {
    let sum = 0;
    for (let i = 0; i < COLUMNS; i += 4) sum += Math.abs(this.u[i]) + Math.abs(this.v[i]) * 0.02;
    return sum / 26;
  }

  private draw() {
    const { width: w, height: h, parts } = this;
    if (!w || !h) return;
    const front = this.line(0, 1);
    const shut = `L${w} ${h}L0 ${h}Z`;
    parts.front.setAttribute("d", front + shut);
    parts.shine.setAttribute("d", front);
    parts.shine.style.opacity = String(Math.min(1, this.depth() / 4));
    parts.back.setAttribute("d", this.line(7, -0.75) + shut);
    const s = this.stream;
    if (s > 0.1) {
      const x = w - 30;
      const y = this.surface(x) + 5;
      const sway = Math.sin(this.time * 17) * 0.7;
      parts.pour.setAttribute(
        "d",
        `M${x - s} -2C${x - s * 0.7} ${y * 0.4} ${x - s * 0.45 + sway} ${y * 0.7} ${x - s * 0.8 + sway} ${y}L${x + s * 0.8 + sway} ${y}C${x + s * 0.45 + sway} ${y * 0.7} ${x + s * 0.7} ${y * 0.4} ${x + s} -2Z`,
      );
    } else parts.pour.setAttribute("d", "");
    this.bits.forEach((bit, i) => {
      const el = parts.bits[i];
      if (!el) return;
      el.setAttribute("r", bit.kind ? bit.r.toFixed(2) : "0");
      if (!bit.kind) return;
      el.setAttribute("cx", bit.x.toFixed(1));
      el.setAttribute("cy", bit.y.toFixed(1));
      el.style.fill = bit.kind === "drop" ? "var(--water)" : "color-mix(in oklab, white 55%, transparent)";
    });
    const left = this.surface(w * 0.36);
    const right = this.surface(w * 0.64);
    const rest = h - this.depth();
    this.float(this.still ? 0 : (left + right) / 2 - rest, this.still ? 0 : ((right - left) / (w * 0.28)) * 57);
  }
}
export const WATER_BITS = BITS;
