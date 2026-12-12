export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function precisionOf(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const [mantissa, exponent] = String(value).split("e-");
  const decimals = (mantissa.split(".")[1] ?? "").length;
  return exponent ? decimals + Number(exponent) : decimals;
}

export function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

export function snapValue(raw: number, min: number, max: number, step: number): number {
  if (max <= min) return min;
  const safeStep = step > 0 ? step : 1;
  const bounded = clamp(raw, min, max);
  const steps = Math.round((bounded - min) / safeStep);
  const snapped = clamp(min + steps * safeStep, min, max);
  return roundTo(snapped, Math.max(precisionOf(safeStep), precisionOf(min), precisionOf(max)));
}

export function progressOf(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return clamp01((value - min) / (max - min));
}

export function valueAtProgress(progress: number, min: number, max: number): number {
  return min + clamp01(progress) * (max - min);
}

export function thumbWidthOf(progress: number, minWidth: number, laneWidth: number): number {
  if (laneWidth <= 0) return 0;
  if (laneWidth <= minWidth) return laneWidth;
  return clamp(minWidth + clamp01(progress) * (laneWidth - minWidth), minWidth, laneWidth);
}

export function maxLabelFadeOpacity(
  gap: number,
  fadeDistance: number,
  restOpacity = 0
): number {
  const rest = clamp01(restOpacity);
  if (!(fadeDistance > 0)) return gap > 0 ? 1 : rest;
  const t = clamp01(gap / fadeDistance);
  return rest + (1 - rest) * t * t * (3 - 2 * t);
}

export function maxLabelFits(
  minWidth: number,
  gap: number,
  maxLabelWidth: number,
  laneWidth: number
): boolean {
  return minWidth + gap + maxLabelWidth <= laneWidth;
}

export function defaultPageStep(min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const raw = Math.abs(max - min) * 0.1;
  const snapped = Math.round(raw / safeStep) * safeStep;
  return Math.max(safeStep, roundTo(snapped, precisionOf(safeStep)));
}

export type KeyboardSliderRange = {
  min: number;
  max: number;
  step: number;
  pageStep: number;
};

export function keyboardTarget(
  key: string,
  value: number,
  { min, max, step, pageStep }: KeyboardSliderRange
): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return snapValue(value + step, min, max, step);
    case "ArrowLeft":
    case "ArrowDown":
      return snapValue(value - step, min, max, step);
    case "PageUp":
      return snapValue(value + pageStep, min, max, step);
    case "PageDown":
      return snapValue(value - pageStep, min, max, step);
    case "Home":
      return min;
    case "End":
      return snapValue(max, min, max, step);
    default:
      return null;
  }
}

export type VelocityEstimator = {
  add: (progress: number, time: number) => void;
  velocity: (now?: number) => number;
  reset: () => void;
};

export function createVelocityEstimator(windowMs = 100): VelocityEstimator {
  let samples: { progress: number; time: number }[] = [];
  return {
    add(progress, time) {
      samples.push({ progress, time });
      const cutoff = time - windowMs;
      while (samples.length > 2 && samples[0].time < cutoff) samples.shift();
    },
    velocity(now = performance.now()) {
      const cutoff = now - windowMs;
      while (samples.length > 1 && samples[1].time < cutoff) samples.shift();
      if (samples.length < 2) return 0;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const seconds = (last.time - first.time) / 1000;
      return seconds > 0 ? (last.progress - first.progress) / seconds : 0;
    },
    reset() {
      samples = [];
    },
  };
}
