import type { StrikeEaseName } from "./types";

/* -------------------------------------------------------------------------- */
/*  Basics                                                                    */
/* -------------------------------------------------------------------------- */

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number) => clamp(value, 0, 1);

export const lerp = (from: number, to: number, t: number) =>
  from + (to - from) * t;

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t: number) => t * t * t;
export const easeInOut = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const linear = (t: number) => t;

export const STRIKE_EASES: Record<StrikeEaseName, (t: number) => number> = {
  linear,
  easeInOut,
  easeOut,
};

export const strikeEase = (name: StrikeEaseName) =>
  STRIKE_EASES[name] ?? STRIKE_EASES.easeInOut;

/* -------------------------------------------------------------------------- */
/*  Phases                                                                    */
/* -------------------------------------------------------------------------- */

export type PhaseSpan = { start: number; dur: number };

/**
 * Progress (0..1) of a phase inside the normalized sequence.
 * `start` and `dur` are both fractions of the whole sequence.
 */
export function phase(seq: number, start: number, dur: number): number {
  if (dur <= 0) return seq >= start ? 1 : 0;
  return clamp01((seq - start) / dur);
}

export const spanPhase = (seq: number, span: PhaseSpan) =>
  phase(seq, span.start, span.dur);

export type PenTiming = {
  fill: PhaseSpan;
  check: PhaseSpan;
  hop: PhaseSpan;
  strike: PhaseSpan;
  exit: PhaseSpan;
  /** The dot's 0 -> 1 pop at the start of the check. */
  pop: PhaseSpan;
  /** Unscaled total in seconds, used for the `animate()` duration. */
  totalSeconds: number;
};

export type PenTimingInput = {
  speed: number;
  fill: number;
  check: number;
  hop: number;
  strikeSpeed: number;
  strikeMin: number;
  strikeMax: number;
  overlap: number;
  labelWidth: number;
  reduced: boolean;
};

/**
 * Turns the dials into a normalized timeline:
 * fill -> check (overlapping the tail of fill) -> hop -> strike -> exit.
 */
export function buildPenTiming(input: PenTimingInput): PenTiming {
  const speed = Math.max(0.1, input.speed);
  const fill = Math.max(0.02, (input.reduced ? 0.12 : input.fill) / speed);
  const check = Math.max(0.02, (input.reduced ? 0.12 : input.check) / speed);
  const hop = input.reduced ? 0 : Math.max(0, input.hop / speed);
  const strike = Math.max(
    0.02,
    (input.reduced
      ? 0.15
      : clamp(
          input.labelWidth / Math.max(1, input.strikeSpeed),
          input.strikeMin,
          input.strikeMax,
        )) / speed,
  );
  const exit = input.reduced ? 0 : Math.max(0, 0.14 / speed);
  const overlap = input.reduced
    ? 0
    : clamp(input.overlap / speed, 0, fill * 0.9);

  const checkStart = Math.max(0, fill - overlap);
  const hopStart = checkStart + check;
  const strikeStart = hopStart + hop;
  const exitStart = strikeStart + strike;
  const total = exitStart + exit;
  const norm = (start: number, dur: number): PhaseSpan => ({
    start: start / total,
    dur: dur / total,
  });
  const pop = Math.min(0.06 / speed, check * 0.6);

  return {
    fill: norm(0, fill),
    check: norm(checkStart, check),
    hop: norm(hopStart, hop),
    strike: norm(strikeStart, strike),
    exit: norm(exitStart, exit),
    pop: norm(checkStart, Math.max(0.001, pop)),
    totalSeconds: total,
  };
}

/* -------------------------------------------------------------------------- */
/*  Check polyline                                                            */
/* -------------------------------------------------------------------------- */

export const CHECK_POINTS = [
  { x: 0.28, y: 0.52 },
  { x: 0.44, y: 0.68 },
  { x: 0.73, y: 0.36 },
] as const;

const checkSegmentLengths = [
  Math.hypot(
    CHECK_POINTS[1].x - CHECK_POINTS[0].x,
    CHECK_POINTS[1].y - CHECK_POINTS[0].y,
  ),
  Math.hypot(
    CHECK_POINTS[2].x - CHECK_POINTS[1].x,
    CHECK_POINTS[2].y - CHECK_POINTS[1].y,
  ),
];

const checkLength = checkSegmentLengths[0] + checkSegmentLengths[1];

/**
 * A point on the check polyline at an arc-length fraction (0..1), in box
 * coordinates (0..1). Because the stroke dash runs in arc length too, the dot
 * and the drawn edge stay exactly on top of each other.
 */
export function checkPointAt(fraction: number): { x: number; y: number } {
  const t = clamp01(fraction) * checkLength;
  if (t <= checkSegmentLengths[0]) {
    const local = checkSegmentLengths[0] === 0 ? 0 : t / checkSegmentLengths[0];
    return {
      x: lerp(CHECK_POINTS[0].x, CHECK_POINTS[1].x, local),
      y: lerp(CHECK_POINTS[0].y, CHECK_POINTS[1].y, local),
    };
  }
  const local =
    checkSegmentLengths[1] === 0
      ? 0
      : (t - checkSegmentLengths[0]) / checkSegmentLengths[1];
  return {
    x: lerp(CHECK_POINTS[1].x, CHECK_POINTS[2].x, local),
    y: lerp(CHECK_POINTS[1].y, CHECK_POINTS[2].y, local),
  };
}

/** SVG path for the check inside a square of `size` px. */
export function checkPolyline(size: number): string {
  return CHECK_POINTS.map(
    (point, index) =>
      `${index === 0 ? "M" : "L"} ${point.x * size} ${point.y * size}`,
  ).join(" ");
}


/* -------------------------------------------------------------------------- */
/*  Dot                                                                       */
/* -------------------------------------------------------------------------- */

export type RowGeometry = {
  boxLeft: number;
  boxTop: number;
  boxSize: number;
  titleLeft: number;
  titleWidth: number;
  titleCenterY: number;
};

export type DotState = { x: number; y: number; scale: number; opacity: number };

export type DotOptions = {
  showDot: boolean;
  reduced: boolean;
  hopArc: number;
  flick: number;
  strikePad: number;
  strikeEaseName: StrikeEaseName;
  /** 1 forward, 0 while reversing. */
  gate: number;
};

/** The pen tip's position, in row-local pixels, for the current `seq`. */
export function dotStateAt(
  seq: number,
  timing: PenTiming,
  geometry: RowGeometry,
  options: DotOptions,
): DotState {
  const boxPoint = (point: { x: number; y: number }) => ({
    x: geometry.boxLeft + point.x * geometry.boxSize,
    y: geometry.boxTop + point.y * geometry.boxSize,
  });
  const start = boxPoint(checkPointAt(0));
  const hidden: DotState = { x: start.x, y: start.y, scale: 0, opacity: 0 };

  if (!options.showDot || options.reduced || options.gate <= 0) return hidden;
  if (seq < timing.check.start) return hidden;

  // 1. check: sit on the polyline at the stroke's arc-length edge.
  if (seq < timing.hop.start) {
    const point = boxPoint(checkPointAt(spanPhase(seq, timing.check)));
    const pop = spanPhase(seq, timing.pop);
    return {
      x: point.x,
      y: point.y,
      scale: clamp(easeOutBack(pop), 0, 1.2),
      opacity: clamp01(easeOut(pop) * 3),
    };
  }

  // 2. hop: arc from the last vertex to the title's left edge.
  if (seq < timing.strike.start) {
    const hop = easeInOut(spanPhase(seq, timing.hop));
    const from = boxPoint(checkPointAt(1));
    return {
      x: lerp(from.x, geometry.titleLeft, hop),
      y:
        lerp(from.y, geometry.titleCenterY, hop) -
        options.hopArc * Math.sin(Math.PI * hop),
      scale: 1,
      opacity: 1,
    };
  }

  // 3. strike: the leading edge of the line.
  if (seq < timing.exit.start) {
    const strike = strikeEase(options.strikeEaseName)(
      spanPhase(seq, timing.strike),
    );
    return {
      x:
        geometry.titleLeft +
        strike * (geometry.titleWidth + options.strikePad),
      y: geometry.titleCenterY,
      scale: 1,
      opacity: 1,
    };
  }

  // 4. exit: flick forward and shrink away.
  const exit = spanPhase(seq, timing.exit);
  const endX = geometry.titleLeft + geometry.titleWidth + options.strikePad;
  return {
    x: endX + options.flick * easeOut(exit),
    y: geometry.titleCenterY,
    scale: 1 - easeIn(exit),
    opacity: 1 - easeIn(exit),
  };
}

/* -------------------------------------------------------------------------- */
/*  Dot lean                                                                  */
/* -------------------------------------------------------------------------- */

export type DotPose = DotState & {
  /** Direction of travel in degrees, so the tip leans into its own motion. */
  angle: number;
  /** 0..1 how hard the tip leans; scaled speed against a full-lean reference. */
  stretch: number;
};

/** Speed, in px/s, at which the tip leans as far as it can. */
const DOT_LEAN_SPEED = 780;
/** Slice of the sequence used to read which way the tip is travelling. */
const DOT_LEAN_STEP = 0.006;

/**
 * The tip's position plus its direction of travel: sampling the pen a sliver
 * ahead gives both the angle and how fast it is going there, which is what
 * makes the dot stretch along its own path and thin out across it.
 */
export function dotPoseAt(
  seq: number,
  timing: PenTiming,
  geometry: RowGeometry,
  options: DotOptions,
): DotPose {
  const pose = dotStateAt(seq, timing, geometry, options);
  const still: DotPose = { ...pose, angle: 0, stretch: 0 };

  // A hidden tip has no travel to point at, and the last sliver of the
  // sequence has nothing ahead of it.
  if (pose.opacity < 0.4 || pose.scale < 0.4) return still;

  const ahead = dotStateAt(
    Math.min(1, seq + DOT_LEAN_STEP),
    timing,
    geometry,
    options,
  );
  if (ahead.opacity < 0.4 || ahead.scale < 0.4) return still;

  const dx = ahead.x - pose.x;
  const dy = ahead.y - pose.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.05) return still;

  const seconds = DOT_LEAN_STEP * Math.max(0.001, timing.totalSeconds);
  return {
    ...pose,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    stretch: clamp01(distance / seconds / DOT_LEAN_SPEED),
  };
}

/* -------------------------------------------------------------------------- */
/*  Title sweep                                                               */
/* -------------------------------------------------------------------------- */

/** Complementary clip-paths: the done layer follows the dot, the base trails it. */
export function sweepClips(strike: number): { base: string; done: string } {
  const p = clamp01(strike);
  return {
    base: `inset(0 0 0 ${p * 100}%)`,
    done: `inset(0 ${(1 - p) * 100}% 0 0)`,
  };
}
