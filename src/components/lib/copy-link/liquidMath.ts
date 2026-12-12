export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export type WaveInput = {
  width: number;
  height: number;
  level: number;
  time: number;
  slosh: number;
  widthVelocity: number;
  baseAmp: number;
  waveLength: number;
  flowSpeed: number;
  sloshTilt?: number;
  widthTilt?: number;
};

export type Edge = {
  baseX: number;
  amp: number;
  A1: number;
  A2: number;
  phi1: number;
  phi2: number;
  tilt: number;
  width: number;
  height: number;
  at: (y: number) => number;
};

export function computeEdge(input: WaveInput): Edge {
  const {
    width,
    height,
    level,
    time,
    slosh,
    widthVelocity,
    baseAmp,
    waveLength,
    flowSpeed,
    sloshTilt = 0.05,
    widthTilt = 1,
  } = input;

  const amp = baseAmp * 1.5 + 4;
  const safeHeight = Math.max(1, height);
  const baseX = -amp + level * (width + amp * 2);
  const A1 = baseAmp + Math.abs(slosh) * baseAmp * 1.5;
  const A2 = A1 * 0.5;
  const phi1 = time * flowSpeed;
  const phi2 = -time * flowSpeed * 1.37;
  const tilt =
    slosh * sloshTilt +
    -clamp(widthVelocity / 1000, -1, 1) * widthTilt * 0.06;
  const wavelength = Math.max(0.05, waveLength);

  const at = (y: number) =>
    baseX +
    A1 * Math.sin((2 * Math.PI * y) / (safeHeight * wavelength) + phi1) +
    A2 *
      Math.sin(
        (2 * Math.PI * y) / (safeHeight * wavelength * 0.47) + phi2,
      ) +
    tilt * (y - safeHeight / 2);

  return {
    baseX,
    amp,
    A1,
    A2,
    phi1,
    phi2,
    tilt,
    width,
    height,
    at,
  };
}

export function buildSweepPath(edge: Edge, step = 2): string {
  const { height, at } = edge;
  const safeHeight = Math.max(1, height);
  const count = Math.max(2, Math.ceil(safeHeight / step));
  const left = -40;

  let d = `M ${at(0).toFixed(2)} 0`;
  for (let i = 1; i <= count; i += 1) {
    const y = (i / count) * safeHeight;
    d += ` L ${at(y).toFixed(2)} ${y.toFixed(2)}`;
  }
  d += ` L ${left.toFixed(2)} ${safeHeight.toFixed(2)} L ${left.toFixed(2)} 0 Z`;
  return d;
}

export type BubbleSeed = {
  period: number;
  phase: number;
  xFrac: number;
  radius: number;
};

function hash(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function bubbleSeed(index: number): BubbleSeed {
  return {
    period: 2.2 + hash(index, 1) * 1.8,
    phase: hash(index, 2),
    xFrac: 0.08 + hash(index, 3) * 0.84,
    radius: 1.5 + hash(index, 4) * 1.7,
  };
}

export function bubblePosition(
  seed: BubbleSeed,
  time: number,
  edge: Edge,
): { cx: number; cy: number; r: number } {
  const { width, height } = edge;
  const u = ((time / seed.period + seed.phase) % 1 + 1) % 1;
  const wiggle = Math.sin(time * 1.7 + seed.phase * Math.PI * 6) * 1.5;
  const cy = clamp(
    seed.xFrac * height +
      Math.sin(time * 0.8 + seed.phase * Math.PI * 4) * 2,
    seed.radius + 1,
    height - seed.radius - 1,
  );
  const edgeX = edge.at(cy);
  const depth = 5 + u * 14;
  const cx = clamp(
    edgeX - depth + wiggle,
    seed.radius + 1,
    width - seed.radius - 1,
  );
  const distance = Math.max(0, edgeX - cx);
  const r = seed.radius * clamp(distance / 8, 0, 1);
  return { cx, cy, r };
}
