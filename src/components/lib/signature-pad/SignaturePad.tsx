"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import Scritto from "@scritto/react";
import {
  AnimatePresence,
  animate,
  motion,
  useAnimate,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { warmSound } from "../shared/warm-sound";
import { neutral } from "../../skeu/neutral";
import { cn } from "../../../lib/utils";
import { Button } from "@ui-sdk/react/button";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";

/* ------------------------------------------------------------------ */
/* Public config                                                       */
/* ------------------------------------------------------------------ */

export type SignatureSpringMode = "visual" | "duration" | "physics";

export type SignatureSpring = {
  type: "spring";
  /**
   * How the spring is written: `visual` (visualDuration + bounce), `duration`
   * (seconds + bounce) or `physics` (stiffness, damping, mass). Inferred from the
   * values present when left out, so existing configs keep working.
   */
  mode?: SignatureSpringMode;
  visualDuration?: number;
  duration?: number;
  bounce?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
};

/** The motion options a `SignatureSpring` resolves to. */
export type SignatureSpringTransition = {
  type: "spring";
  restDelta?: number;
  restSpeed?: number;
  visualDuration?: number;
  duration?: number;
  bounce?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
};

/**
 * Reads a spring in whichever of the three languages it was written in, scaling
 * the time-based modes by `slowMo`. Physics springs keep their own rate: they are
 * described by stiffness, not by a duration to stretch.
 */
export function signatureSpring(
  spring: SignatureSpring,
  slowMo = 1,
): SignatureSpringTransition {
  const mode =
    spring.mode ??
    (spring.visualDuration !== undefined
      ? "visual"
      : spring.duration !== undefined
        ? "duration"
        : "physics");

  if (mode === "physics") {
    return {
      type: "spring",
      stiffness: spring.stiffness ?? 320,
      damping: spring.damping ?? 32,
      mass: spring.mass ?? 1,
    };
  }
  if (mode === "duration") {
    return {
      type: "spring",
      duration: Math.max(0.01, (spring.duration ?? 0.4) * slowMo),
      bounce: spring.bounce ?? 0,
    };
  }
  // Written out as physics: Motion drops the starting velocity of a spring given
  // as a visual duration, so one interrupted halfway would stop dead first.
  const root =
    (2 * Math.PI) /
    (Math.max(0.01, (spring.visualDuration ?? 0.4) * slowMo) * 1.2);
  return {
    type: "spring",
    stiffness: root * root,
    damping: 2 * Math.min(1, Math.max(0.05, 1 - (spring.bounce ?? 0))) * root,
    mass: 1,
    restDelta: 0.001,
    restSpeed: 0.01,
  };
}

export type SignatureConfig = {
  geometry: {
    closedWidth: number;
    closedHeight: number;
    width: number;
    minWidth: number;
    padHeight: number;
    trayPad: number;
    gap: number;
    radiusClosed: number;
    radiusOpen: number;
  };
  phases: {
    widthEnd: number;
    heightStart: number;
    shrinkStart: number;
    shrinkEnd: number;
    controlsStart: number;
  };
  springs: {
    openSpring: SignatureSpring;
    closeSpring: SignatureSpring;
    optionsSpring: SignatureSpring;
    /**
     * The width/height morph of the tray, on its own spring so the resize can be
     * tuned without touching the fade and crossfade. Falls back to the open and
     * close springs, which keeps the default choreography unchanged.
     */
    sizeSpring?: SignatureSpring;
  };
  crossfade: {
    /** Maximum blur in px while the pad content enters or exits. */
    blur: number;
    /** Open progress where the content starts entering. */
    start: number;
    /** Open progress where the content has fully entered. */
    end: number;
  };
  controls: {
    /** How long the two round controls take to float in. */
    enter: number;
    /** How long they take to dissolve on the way out. */
    exit: number;
  };
  label: {
    start: string;
    /** The resting label once the pad is open. */
    sign: string;
    /** Shown while the button is held and the signature is traced. */
    verifying: string;
    /** Shown for a moment when the button is let go too early. */
    retry: string;
    /** Shown while the signed beat holds, before the pad closes. */
    success: string;
    /** Written on the empty pad's signature line. */
    hint: string;
    duration: number;
    /**
     * The whole signed beat. The pad starts collapsing partway through it
     * (see `SUCCESS_COLLAPSE_AT`) rather than waiting for the beat to end.
     */
    successDuration: number;
    directional: boolean;
  };
  verify: {
    /** Seconds the button is held while the signature is traced over itself. */
    duration: number;
  };
  brush: {
    sizes: number[];
    defaultIndex: number;
  };
  dust: {
    duration: number;
    spacing: number;
    size: number;
    spread: number;
    rise: number;
    stagger: number;
    maxParticles: number;
  };
  slowMo: number;
};

export const DEFAULT_CONFIG: SignatureConfig = {
  geometry: {
    closedWidth: 196,
    closedHeight: 60,
    width: 360,
    minWidth: 296,
    padHeight: 184,
    trayPad: 4,
    gap: 4,
    radiusClosed: 22,
    radiusOpen: 28,
  },
  phases: {
    widthEnd: 0.7,
    heightStart: 0.15,
    shrinkStart: 0.2,
    shrinkEnd: 0.75,
    controlsStart: 0.55,
  },
  springs: {
    openSpring: { type: "spring", visualDuration: 0.55, bounce: 0.16 },
    closeSpring: { type: "spring", visualDuration: 0.42, bounce: 0 },
    optionsSpring: { type: "spring", visualDuration: 0.38, bounce: 0.12 },
  },
  crossfade: { blur: 14, start: 0.28, end: 0.92 },
  controls: { enter: 0.36, exit: 0.3 },
  label: {
    start: "Start signing",
    sign: "Hold to verify",
    verifying: "Verifying",
    retry: "Keep holding",
    success: "Signed",
    hint: "Sign here",
    duration: 300,
    successDuration: 1200,
    directional: true,
  },
  verify: { duration: 1.6 },
  brush: { sizes: [2, 3.5, 5.5, 8], defaultIndex: 1 },
  dust: {
    duration: 1100,
    spacing: 3,
    size: 1.8,
    spread: 40,
    rise: 70,
    stagger: 0.35,
    maxParticles: 2400,
  },
  slowMo: 1,
};

function resolveConfig(partial?: Partial<SignatureConfig>): SignatureConfig {
  return {
    geometry: { ...DEFAULT_CONFIG.geometry, ...partial?.geometry },
    phases: { ...DEFAULT_CONFIG.phases, ...partial?.phases },
    springs: {
      openSpring: {
        ...DEFAULT_CONFIG.springs.openSpring,
        ...partial?.springs?.openSpring,
      },
      closeSpring: {
        ...DEFAULT_CONFIG.springs.closeSpring,
        ...partial?.springs?.closeSpring,
      },
      optionsSpring: {
        ...DEFAULT_CONFIG.springs.optionsSpring,
        ...partial?.springs?.optionsSpring,
      },
      sizeSpring: partial?.springs?.sizeSpring,
    },
    crossfade: { ...DEFAULT_CONFIG.crossfade, ...partial?.crossfade },
    controls: { ...DEFAULT_CONFIG.controls, ...partial?.controls },
    label: { ...DEFAULT_CONFIG.label, ...partial?.label },
    verify: { ...DEFAULT_CONFIG.verify, ...partial?.verify },
    brush: {
      ...DEFAULT_CONFIG.brush,
      ...partial?.brush,
      sizes:
        partial?.brush?.sizes && partial.brush.sizes.length > 0
          ? partial.brush.sizes
          : DEFAULT_CONFIG.brush.sizes,
    },
    dust: { ...DEFAULT_CONFIG.dust, ...partial?.dust },
    slowMo: partial?.slowMo ?? DEFAULT_CONFIG.slowMo,
  };
}

/* ------------------------------------------------------------------ */
/* Pure helpers                                                        */
/* ------------------------------------------------------------------ */

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const OPTION_SIZE = 40;
const OPTION_GAP = 4;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Space kept between the open pad and the edge of the window. */
const SCREEN_EDGE = 8;

/** How long "Keep holding" stays up after an early release, in milliseconds. */
const RETRY_MS = 1300;

/** Fraction of the success beat before the pad starts folding away. */
const SUCCESS_COLLAPSE_AT = 0.6;

const blurred = (px: number) => (px < 0.05 ? "none" : `blur(${px.toFixed(2)}px)`);

const clampIndex = (index: number, length: number) =>
  Math.min(Math.max(0, index), Math.max(0, length - 1));

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const span = edge1 - edge0;
  const t = span === 0 ? (value >= edge1 ? 1 : 0) : clamp01((value - edge0) / span);
  return t * t * (3 - 2 * t);
};

const windowProgress = (value: number, start: number, end: number) =>
  spanSafe((value - start) / (end - start));

function spanSafe(value: number) {
  return clamp01(value);
}

type ThemeName = "light" | "dark";
type PaletteId = "ink" | "blue" | "orange" | "green";

const PALETTE_IDS: PaletteId[] = ["ink", "blue", "orange", "green"];

const PALETTE: Record<PaletteId, { light: string; dark: string; name: string }> = {
  ink: { light: "#171717", dark: "#ededed", name: "Ink" },
  blue: { light: "#2457e6", dark: "#7aa7ff", name: "Blue" },
  orange: { light: "#e8602a", dark: "#f08a5d", name: "Orange" },
  green: { light: "#1f8a4c", dark: "#3ec27a", name: "Green" },
};

const PALETTE_CLASS: Record<PaletteId, string> = {
  ink: "bg-[var(--sp-palette-ink)] [--sp-swatch:var(--sp-palette-ink)]",
  blue: "bg-[var(--sp-palette-blue)] [--sp-swatch:var(--sp-palette-blue)]",
  orange: "bg-[var(--sp-palette-orange)] [--sp-swatch:var(--sp-palette-orange)]",
  green: "bg-[var(--sp-palette-green)] [--sp-swatch:var(--sp-palette-green)]",
};

const BRUSH_NAMES = ["Fine", "Medium", "Bold", "Heavy"];

const FOCUS_RING =
  "focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]";

// The active colour is orbited by a hairline in its own colour, so the
// concentric pair reads as the chosen swatch. Unselected colours stay plain
// dots: the ring is the selection, not decoration.
/** Where Cmd+Z belongs to the text being typed. */
const TYPING = "input, textarea, [contenteditable]";

const SWATCH_RING =
  "pointer-events-none absolute -inset-1 rounded-full border-[1.5px] border-[var(--sp-swatch)]";

const CONTROL_EDGE = "shadow-[inset_0_1px_rgb(255_255_255_/_5%)]";

/** The small pans over the writing surface: close, undo, clear. */
const PAD_TOOL = cn(
  "relative flex h-7 cursor-pointer items-center rounded-full bg-[var(--lib-tray)] text-[12px] font-medium leading-none text-[var(--lib-muted)] transition-colors duration-150 hover:text-[var(--lib-ink)]",
  "before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-['']",
  CONTROL_EDGE,
  FOCUS_RING,
);

const TOOL_ICON =
  "size-3 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.5]";

const TOOLBAR_EDGE = cn(
  "shadow-[inset_0_1px_rgb(255_255_255_/_7%),inset_0_-1px_rgb(0_0_0_/_6%)]",
  "active:shadow-[inset_0_1px_2px_rgb(0_0_0_/_9%)]",
);

const TOKEN_CLASSES = [
  "[--sp-palette-ink:#171717] [--sp-palette-blue:#2457e6] [--sp-palette-orange:#e8602a] [--sp-palette-green:#1f8a4c]",
  "[--sp-success:#23804a]",
  "dark:[--sp-palette-ink:#ededed] dark:[--sp-palette-blue:#7aa7ff] dark:[--sp-palette-orange:#f08a5d] dark:[--sp-palette-green:#3ec27a]",
].join(" ");

/** The verifying pen, bright enough to read over the faded original. */
const TRACE: Record<ThemeName, string> = { light: "#23804a", dark: "#56d193" };

function readTheme(): ThemeName {
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  return root.classList.contains("dark") ||
    root.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

/* ------------------------------------------------------------------ */
/* Ink                                                                 */
/* ------------------------------------------------------------------ */

type InkPoint = { x: number; y: number };

type InkStroke = {
  colorId: PaletteId;
  /** Line width divided by the canvas CSS width. */
  size: number;
  /** Both coordinates divided by the canvas CSS width. */
  pts: InkPoint[];
  /** When each point was drawn, in milliseconds. */
  times: number[];
};

const toPx = (point: InkPoint, width: number) => ({
  x: point.x * width,
  y: point.y * width,
});

const midpoint = (a: InkPoint, b: InkPoint) =>
  ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function applyStrokeStyle(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  theme: ThemeName,
  color = PALETTE[stroke.colorId][theme],
) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(0.5, stroke.size * width);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

/** Full trace of a stored stroke, including the closing half segment. */
function paintStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  theme: ThemeName,
  color?: string,
) {
  const pts = stroke.pts;
  if (pts.length === 0) return;
  applyStrokeStyle(ctx, stroke, width, theme, color);

  if (pts.length === 1) {
    const point = toPx(pts[0], width);
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(0.5, ctx.lineWidth / 2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const first = toPx(pts[0], width);
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);

  if (pts.length === 2) {
    const a = toPx(pts[0], width);
    const b = toPx(pts[1], width);
    const mid = midpoint(a, b);
    ctx.lineTo(mid.x, mid.y);
  } else {
    for (let index = 1; index < pts.length - 1; index += 1) {
      const control = toPx(pts[index], width);
      const edge = toPx(pts[index + 1], width);
      const mid = midpoint(control, edge);
      ctx.quadraticCurveTo(control.x, control.y, mid.x, mid.y);
    }
  }

  const last = toPx(pts[pts.length - 1], width);
  ctx.quadraticCurveTo(last.x, last.y, last.x, last.y);
  ctx.stroke();
}

/** Draws only the newest quadratic segment of a stroke in progress. */
function paintLatestSegment(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  theme: ThemeName,
) {
  const pts = stroke.pts;
  const count = pts.length;
  if (count < 2) return;
  applyStrokeStyle(ctx, stroke, width, theme);
  ctx.beginPath();

  if (count === 2) {
    const a = toPx(pts[0], width);
    const b = toPx(pts[1], width);
    const mid = midpoint(a, b);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(mid.x, mid.y);
  } else {
    const a = toPx(pts[count - 3], width);
    const b = toPx(pts[count - 2], width);
    const c = toPx(pts[count - 1], width);
    const from = midpoint(a, b);
    const to = midpoint(b, c);
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(b.x, b.y, to.x, to.y);
  }

  ctx.stroke();
}

/** Finishes a stroke at its last recorded point. */
function paintStrokeTail(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  theme: ThemeName,
) {
  const pts = stroke.pts;
  const count = pts.length;
  if (count < 2) return;
  applyStrokeStyle(ctx, stroke, width, theme);
  const a = toPx(pts[count - 2], width);
  const b = toPx(pts[count - 1], width);
  const from = midpoint(a, b);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(b.x, b.y, b.x, b.y);
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* Trace                                                               */
/* ------------------------------------------------------------------ */

type TraceStroke = {
  stroke: InkStroke;
  /** When each point is reached, 0 to 1 across the whole hold. */
  at: number[];
};

/**
 * Lays the signature out along one hold, in the rhythm it was written: half the
 * pace comes from distance and half from the recorded time, with pauses cut short
 * so the pen never seems to stall.
 */
function buildTrace(strokes: InkStroke[]): TraceStroke[] {
  const drawn = strokes.filter((stroke) => stroke.pts.length > 0);
  const step = (stroke: InkStroke, index: number) => {
    const a = stroke.pts[index - 1];
    const b = stroke.pts[index];
    const dt = (stroke.times[index] ?? 0) - (stroke.times[index - 1] ?? 0);
    return {
      far: Math.hypot(b.x - a.x, b.y - a.y),
      long: Math.min(40, Math.max(0, dt)),
    };
  };

  let far = 0;
  let long = 0;
  drawn.forEach((stroke) => {
    for (let index = 1; index < stroke.pts.length; index += 1) {
      const next = step(stroke, index);
      far += next.far;
      long += next.long;
    }
  });

  // The pen hops between strokes and rests on dots, for a small share of the hold.
  const hop = Math.min(0.06, 0.3 / Math.max(1, drawn.length));
  let clock = 0;
  const laid = drawn.map((stroke, order) => {
    if (order > 0) clock += hop;
    const at = [clock];
    for (let index = 1; index < stroke.pts.length; index += 1) {
      const next = step(stroke, index);
      clock +=
        (next.far / Math.max(far, 1e-6)) * 0.5 +
        (next.long / Math.max(long, 1e-6)) * 0.5;
      at.push(clock);
    }
    if (stroke.pts.length === 1) clock += hop;
    return { stroke, at };
  });
  const total = Math.max(clock, 1e-6);
  return laid.map(({ stroke, at }) => ({
    stroke,
    at: at.map((value) => value / total),
  }));
}

/** Paints the trace up to `progress`, with the nib at its head. */
function drawTrace(
  ctx: CanvasRenderingContext2D,
  trace: TraceStroke[],
  progress: number,
  width: number,
  theme: ThemeName,
) {
  const color = TRACE[theme];
  let nib: InkPoint | null = null;
  let nibSize = 0;

  for (let order = 0; order < trace.length; order += 1) {
    const { stroke, at } = trace[order];
    if (progress < at[0]) {
      // In the air, on the way to this stroke.
      const before = trace[order - 1];
      if (!before) break;
      const from = before.stroke.pts[before.stroke.pts.length - 1];
      const left = before.at[before.at.length - 1];
      const t = smoothstep(left, at[0], progress);
      nib = {
        x: lerp(from.x, stroke.pts[0].x, t),
        y: lerp(from.y, stroke.pts[0].y, t),
      };
      nibSize = stroke.size * 0.7;
      break;
    }

    let reached = 1;
    while (reached < at.length && at[reached] <= progress) reached += 1;
    const pts = stroke.pts.slice(0, reached);
    if (reached < at.length) {
      const t = clamp01(
        (progress - at[reached - 1]) /
          Math.max(1e-6, at[reached] - at[reached - 1]),
      );
      const a = stroke.pts[reached - 1];
      const b = stroke.pts[reached];
      pts.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
    }
    // A hair wider than the original, so no edge of it shows from underneath.
    paintStroke(
      ctx,
      { ...stroke, size: stroke.size + 0.8 / Math.max(1, width), pts },
      width,
      theme,
      color,
    );
    nib = pts[pts.length - 1];
    nibSize = stroke.size;
    if (reached < at.length) break;
  }

  if (!nib || progress >= 1) return;
  const point = toPx(nib, width);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(point.x, point.y, (nibSize * width) / 2 + 2, 0, Math.PI * 2);
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/* Dust                                                                */
/* ------------------------------------------------------------------ */

type DustParticle = {
  /** Origin in CSS px. */
  x: number;
  y: number;
  color: string;
  /** Diameter in CSS px. */
  size: number;
  /** Milliseconds before this particle lifts off. */
  delay: number;
  /** Milliseconds of visible travel. */
  life: number;
  /** Horizontal scatter in CSS px. */
  dx: number;
  /** Upward travel in CSS px. */
  dy: number;
  alpha: number;
  phase: number;
  sway: number;
};

type DustBatch = {
  particles: DustParticle[];
  start: number;
  duration: number;
  /** Milliseconds the right-to-left wipe takes to cross the ink. */
  sweep: number;
  /** The leaving ink, eaten away behind the wipe. */
  snapshot: HTMLCanvasElement;
  /** The ink's left and right edges, in CSS px. */
  span: { left: number; right: number };
};

/** Share of the dust duration the wipe front spends crossing the pad. */
const DUST_SWEEP = 0.62;

function buildDust(
  source: HTMLCanvasElement,
  span: { left: number; right: number },
  dpr: number,
  options: {
    duration: number;
    sweep: number;
    spacing: number;
    size: number;
    spread: number;
    rise: number;
    stagger: number;
    maxParticles: number;
  },
): DustParticle[] {
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const { data } = ctx.getImageData(0, 0, source.width, source.height);
  const step = Math.max(1, Math.round(Math.max(0.5, options.spacing) * dpr));
  const duration = Math.max(1, options.duration);
  const height = Math.max(1, source.height / dpr);
  // The wipe travels right → left: distance from the right edge decides when a
  // mote lifts, so the ink leaves as one front with dust trailing behind it
  // instead of the whole signature dissolving at once.
  const sweep = options.sweep;
  const reach = Math.max(1, span.right - span.left);
  const noise = Math.max(0, options.stagger) * 190;
  const particles: DustParticle[] = [];

  for (let top = 0; top < source.height; top += step) {
    for (let left = 0; left < source.width; left += step) {
      const right = Math.min(source.width, left + step);
      const bottom = Math.min(source.height, top + step);
      let alpha = 0;
      let red = 0;
      let green = 0;
      let blue = 0;

      for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) {
          const index = (y * source.width + x) * 4;
          const next = data[index + 3];
          if (next <= alpha) continue;
          alpha = next;
          red = data[index];
          green = data[index + 1];
          blue = data[index + 2];
        }
      }

      if (alpha < 24) continue;

      // Jitter each mote inside its sampling cell so the ink does not read as
      // a grid; dust should feel loose and organic.
      const x = left / dpr + Math.random() * options.spacing;
      const y = top / dpr + Math.random() * options.spacing;
      const delay =
        clamp01((span.right - x) / reach) * sweep +
        (y / height) * noise * 0.45 +
        Math.random() * noise;
      const life = duration * (0.42 + Math.random() * 0.42);

      particles.push({
        x,
        y,
        color: `rgb(${red},${green},${blue})`,
        size: options.size * (0.45 + Math.random() * 0.75),
        delay,
        life,
        // The front carries the ink leftward, so the motes drift that way too.
        dx: -(0.2 + Math.random() * 0.8) * options.spread,
        dy: -options.rise * (0.35 + Math.random() * 0.65),
        alpha: Math.min(1, 0.35 + (alpha / 255) * 0.75),
        phase: Math.random() * Math.PI * 2,
        sway: 1.5 + Math.random() * 4,
      });
    }
  }

  let selected = particles;
  if (selected.length > options.maxParticles) {
    const stride = Math.ceil(
      selected.length / Math.max(1, options.maxParticles),
    );
    selected = selected.filter((_, index) => index % stride === 0);
  }

  return selected;
}

function drawDust(
  ctx: CanvasRenderingContext2D,
  batch: DustBatch,
  elapsed: number,
) {
  for (let index = 0; index < batch.particles.length; index += 1) {
    const particle = batch.particles[index];
    const local = elapsed - particle.delay;
    if (local <= 0 || local >= particle.life) continue;

    const t = local / particle.life;
    const ease = 1 - Math.pow(1 - t, 3);
    const x =
      particle.x +
      particle.dx * ease +
      Math.sin(particle.phase + t * 5) * particle.sway * t;
    const y = particle.y + particle.dy * ease - Math.pow(t, 1.7) * 10;
    const fade = Math.pow(1 - t, 1.5);
    const radius = Math.max(
      0.3,
      (particle.size * (0.6 + 0.4 * (1 - t))) / 2,
    );

    ctx.globalAlpha = particle.alpha * fade;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

type Layer = "none" | "color" | "brush";

export type SignaturePadProps = {
  onSign?: (dataUrl: string) => void;
  onClear?: () => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  config?: Partial<SignatureConfig>;
  padLabel?: string;
  className?: string;
  /**
   * Opens the pad away from its resting spot: the card glides to the middle of
   * the viewport over a scrim instead of growing out of the pill, so nothing
   * around it moves. The closed pill still sits where it always did.
   */
  detached?: boolean;
};

export function SignaturePad({
  onSign,
  onClear,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  config: configProp,
  padLabel = "Signature pad",
  className,
  detached = false,
}: SignaturePadProps) {
  const config = resolveConfig(configProp);
  const slowMo = Math.max(0.01, config.slowMo);
  const {
    geometry,
    phases,
    label,
    verify,
    brush,
    dust,
    crossfade,
    controls,
    springs,
  } = config;

  const rowHeight = Math.max(0, geometry.closedHeight - geometry.trayPad * 2);
  const openHeight =
    geometry.trayPad * 2 + geometry.padHeight + geometry.gap + rowHeight;

  const isControlled = openProp !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] =
    React.useState<boolean>(defaultOpen);
  const isOpen = isControlled ? Boolean(openProp) : uncontrolledOpen;

  const [parentWidth, setParentWidth] = React.useState<number | null>(null);
  const measuredWidth = parentWidth ?? geometry.width;
  const openWidth = Math.min(
    Math.max(measuredWidth, geometry.minWidth),
    geometry.width,
  );
  const canvasWidth = Math.max(0, openWidth - geometry.trayPad * 2);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const signRef = React.useRef<HTMLButtonElement>(null);
  const colorWrapRef = React.useRef<HTMLDivElement>(null);
  const brushWrapRef = React.useRef<HTMLDivElement>(null);
  const colorLayerRef = React.useRef<HTMLDivElement>(null);
  const brushLayerRef = React.useRef<HTMLDivElement>(null);
  const colorTriggerRef = React.useRef<HTMLButtonElement>(null);
  const brushTriggerRef = React.useRef<HTMLButtonElement>(null);
  const inkRef = React.useRef<HTMLCanvasElement>(null);
  const fxRef = React.useRef<HTMLCanvasElement>(null);
  const traceCanvasRef = React.useRef<HTMLCanvasElement>(null);
  const toolsRef = React.useRef<HTMLDivElement>(null);

  const strokesRef = React.useRef<InkStroke[]>([]);
  const activeStrokeRef = React.useRef<InkStroke | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const metricsRef = React.useRef({
    w: canvasWidth,
    h: geometry.padHeight,
    dpr: 1,
  });
  const themeRef = React.useRef<ThemeName>("light");
  const hasInkRef = React.useRef(false);
  const colorIdRef = React.useRef<PaletteId>("ink");
  const brushSizeRef = React.useRef(brush.sizes[0] ?? 2);
  const pendingSignClear = React.useRef(false);
  const batchesRef = React.useRef<DustBatch[]>([]);
  const rafRef = React.useRef<number | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const layerRef = React.useRef<Layer>("none");
  const isOpenRef = React.useRef(isOpen);
  const traceRef = React.useRef<TraceStroke[]>([]);
  const holdingRef = React.useRef(false);
  const holdAnimationRef = React.useRef<{ stop: () => void } | null>(null);
  const keyHeldRef = React.useRef(false);
  const ignoreClickRef = React.useRef(false);
  const retryTimerRef = React.useRef<number | null>(null);
  const offsetRef = React.useRef({ dx: 0, dy: 0, bottom: 0, height: 0 });
  const successRef = React.useRef(false);
  const collapseTimerRef = React.useRef<number | null>(null);

  const [layer, setLayer] = React.useState<Layer>("none");
  const [colorId, setColorId] = React.useState<PaletteId>("ink");
  const [brushIndex, setBrushIndex] = React.useState(() =>
    clampIndex(brush.defaultIndex, brush.sizes.length),
  );
  const [hasInk, setHasInk] = React.useState(false);
  const [succeeded, setSucceeded] = React.useState(false);
  const [drawing, setDrawing] = React.useState(false);
  const [holding, setHolding] = React.useState(false);
  const [retry, setRetry] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState({ text: "", seq: 0 });

  const activeBrushIndex = clampIndex(brushIndex, brush.sizes.length);
  const brushSize = brush.sizes[activeBrushIndex] ?? 2;

  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const onSignRef = React.useRef(onSign);
  onSignRef.current = onSign;
  const onClearRef = React.useRef(onClear);
  onClearRef.current = onClear;

  React.useLayoutEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);
  React.useEffect(() => warmSound(), []);
  React.useEffect(() => {
    brushSizeRef.current = brushSize;
  }, [brushSize]);
  React.useEffect(() => {
    colorIdRef.current = colorId;
  }, [colorId]);

  /** Commits an open state without touching the signed beat. */
  const commitOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChangeRef.current?.(next);
    },
    [isControlled],
  );

  /** Drops the signed beat: any move the user makes takes the pad back. */
  const clearSuccess = React.useCallback(() => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    if (!successRef.current) return;
    successRef.current = false;
    setSucceeded(false);
  }, []);

  const requestOpenChange = React.useCallback(
    (next: boolean) => {
      clearSuccess();
      commitOpen(next);
    },
    [clearSuccess, commitOpen],
  );

  const announce = React.useCallback((text: string) => {
    setAnnouncement((previous) => ({ text, seq: previous.seq + 1 }));
  }, []);

  const markHasInk = React.useCallback((next: boolean) => {
    hasInkRef.current = next;
    setHasInk(next);
  }, []);

  const changeLayer = React.useCallback((next: Layer) => {
    layerRef.current = next;
    setLayer(next);
  }, []);

  const p = useMotionValue(isOpen ? 1 : 0);
  // Width and height ride their own progress so the resize spring can differ
  // from the one that drives the fades, the label and the crossfade.
  const sizeP = useMotionValue(isOpen ? 1 : 0);
  const invalidation = useMotionValue(0);
  React.useLayoutEffect(() => {
    invalidation.set(invalidation.get() + 1);
  });

  const reducedMotion = useReducedMotion() === true;

  /** How far the hold has come, 0 to 1: the trace and the button's fill read it. */
  const held = useMotionValue(0);
  /** The written ink fades back while it is being traced. */
  const inkOpacity = useMotionValue(1);

  const resetTrace = React.useCallback(() => {
    holdAnimationRef.current?.stop();
    holdAnimationRef.current = null;
    holdingRef.current = false;
    setHolding(false);
    setRetry(false);
    held.stop();
    held.set(0);
    inkOpacity.stop();
    inkOpacity.set(1);
  }, [held, inkOpacity]);

  const clearInkInstant = React.useCallback(() => {
    const ink = inkRef.current;
    const { w, h, dpr } = metricsRef.current;
    if (ink) {
      const ctx = ink.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
      }
    }
    const pointerId = pointerIdRef.current;
    if (ink && pointerId !== null && ink.hasPointerCapture(pointerId)) {
      ink.releasePointerCapture(pointerId);
    }
    strokesRef.current = [];
    activeStrokeRef.current = null;
    pointerIdRef.current = null;
    setDrawing(false);
    markHasInk(false);
    resetTrace();
  }, [markHasInk, resetTrace]);

  const finishClose = React.useCallback(() => {
    if (!pendingSignClear.current) return;
    pendingSignClear.current = false;
    clearInkInstant();
    // The green held through the fold; it blooms back to the field's own tone
    // once the collapsed pill has landed, so the beat never delays the fold.
    if (successRef.current) {
      successRef.current = false;
      setSucceeded(false);
    }
  }, [clearInkInstant]);

  // The springs are read through their serialised values so live dial edits
  // retarget without the effect restarting on every parent render, whatever mode
  // they are written in.
  const openSpringKey = JSON.stringify(springs.openSpring);
  const closeSpringKey = JSON.stringify(springs.closeSpring);
  const sizeSpringKey = JSON.stringify(springs.sizeSpring ?? null);

  React.useEffect(() => {
    const target = isOpen ? 1 : 0;
    // Reopened before the fold landed: what was signed is gone, the pad is blank.
    if (isOpen) finishClose();

    if (reducedMotion) {
      p.set(target);
      sizeP.set(target);
      if (target === 0) finishClose();
      return;
    }

    const spring = isOpen ? springs.openSpring : springs.closeSpring;
    const controls = animate(p, target, {
      ...signatureSpring(spring, slowMo),
      velocity: p.getVelocity(),
    });
    // The tray morph is usually described by the open/close spring itself; when it
    // has its own numbers it still follows that spring's mode.
    const sizeSpring = springs.sizeSpring
      ? { ...springs.sizeSpring, mode: springs.sizeSpring.mode ?? spring.mode }
      : spring;
    const sizeControls = animate(sizeP, target, {
      ...signatureSpring(sizeSpring, slowMo),
      velocity: sizeP.getVelocity(),
    });
    let cancelled = false;
    controls.then(() => {
      if (!cancelled && target === 0) finishClose();
    });
    return () => {
      cancelled = true;
      controls.stop();
      sizeControls.stop();
    };
    // Spring objects are read through their primitives so live edits retarget
    // without restarting the effect on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    reducedMotion,
    openSpringKey,
    closeSpringKey,
    sizeSpringKey,
    slowMo,
    p,
    sizeP,
    finishClose,
  ]);

  React.useLayoutEffect(() => {
    const parent = rootRef.current?.parentElement;
    if (!parent) return;

    const commit = (width: number) => {
      setParentWidth((previous) =>
        previous !== null && Math.abs(previous - width) < 0.5 ? previous : width,
      );
    };

    commit(parent.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      commit(entry ? entry.contentRect.width : parent.clientWidth);
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  /* ---------------------------- tray geometry ---------------------------- */

  // Everything inside the tray works its size out from the spring itself, not
  // from the tray's own value, which would leave it a frame behind.
  const widthAt = (latest: number) => {
    // Eased into its stop, so the width settles instead of hitting a wall.
    const t = clamp01(latest / Math.max(0.0001, phases.widthEnd));
    const uw = 1 - (1 - t) * (1 - t) + Math.max(0, latest - 1);
    return (
      geometry.closedWidth +
      (openWidth - geometry.closedWidth) * Math.max(0, uw)
    );
  };

  const heightAt = (latest: number) => {
    const t = Math.max(
      0,
      (latest - phases.heightStart) / Math.max(0.0001, 1 - phases.heightStart),
    );
    // Gathers speed over its first third, so the height doesn't lurch off.
    const uf = (t < 0.3 ? (t * t) / 0.6 : t - 0.15) / 0.85;
    return geometry.closedHeight + (openHeight - geometry.closedHeight) * uf;
  };

  const trayWidth = useTransform([sizeP, invalidation], ([latest]: number[]) =>
    widthAt(latest),
  );
  const trayHeight = useTransform([sizeP, invalidation], ([latest]: number[]) =>
    heightAt(latest),
  );

  const trayRadius = useTransform([p, invalidation], ([latest]: number[]) =>
    lerp(geometry.radiusClosed, geometry.radiusOpen, clamp01(latest)),
  );

  // Where the open tray goes. Attached, it grows up and out of its pill, and
  // gives way only as far as the window's edges need. Detached, it travels to
  // the middle of the viewport.
  React.useLayoutEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const root = rootRef.current;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      const viewWidth = document.documentElement.clientWidth;
      const centre = rect.left + rect.width / 2;
      let dx = 0;
      let dy = 0;
      if (detached) {
        dx = viewWidth / 2 - centre;
      } else if (rect.bottom > 0 && rect.top < window.innerHeight) {
        const half = openWidth / 2 + SCREEN_EDGE;
        if (half * 2 <= viewWidth) {
          dx = Math.min(viewWidth - half, Math.max(half, centre)) - centre;
        }
        const over = SCREEN_EDGE - (rect.bottom - openHeight);
        dy = Math.min(openHeight - geometry.closedHeight, Math.max(0, over));
      }
      offsetRef.current = {
        dx,
        dy,
        bottom: rect.bottom,
        height: window.innerHeight,
      };
      invalidation.set(invalidation.get() + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    if (detached) window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [
    isOpen,
    detached,
    openWidth,
    openHeight,
    geometry.closedHeight,
    invalidation,
  ]);

  const trayLeft = useTransform([p, invalidation], ([latest]: number[]) =>
    `calc(50% + ${(offsetRef.current.dx * clamp01(latest)).toFixed(2)}px)`,
  );
  const trayBottom = useTransform(
    [p, sizeP, invalidation],
    ([latest, size]: number[]) => {
      const latestH = heightAt(size);
      const { dy, bottom, height } = offsetRef.current;
      // The tray hangs off the root's bottom edge: down is a negative `bottom`.
      const shift = detached ? bottom - (height + latestH) / 2 : -dy;
      return `${(shift * clamp01(latest)).toFixed(2)}px`;
    },
  );

  // The pad's pan grows with the tray, so its rim and round corners hold all the
  // way. What is on it is laid out at the open size from the first frame and
  // pinned to the bottom, so the writing never stretches or reflows.
  const padWidth = useTransform([sizeP, invalidation], ([latest]: number[]) =>
    Math.max(0, widthAt(latest) - geometry.trayPad * 2),
  );
  const padHeightAt = (latest: number) =>
    Math.max(
      0,
      heightAt(latest) - geometry.trayPad * 2 - geometry.gap - rowHeight,
    );
  const padHeight = useTransform([sizeP, invalidation], ([latest]: number[]) =>
    padHeightAt(latest),
  );
  // While it is only a sliver it has no corners to speak of, so it fades.
  const padOpacity = useTransform([sizeP, invalidation], ([latest]: number[]) =>
    smoothstep(4, 44, padHeightAt(latest)),
  );
  const padFrameRadius = Math.max(
    0,
    Math.min(
      geometry.radiusOpen - geometry.trayPad,
      Math.min(canvasWidth, geometry.padHeight) / 2,
    ),
  );

  const signWidth = useTransform(
    [sizeP, p, invalidation],
    ([latestSize, latestP]: number[]) => {
      const latestW = widthAt(latestSize);
      const shrink = smoothstep(
        phases.shrinkStart,
        phases.shrinkEnd,
        latestP,
      );
      return Math.max(
        0,
        latestW -
          geometry.trayPad * 2 -
          (rowHeight * 2 + geometry.gap * 2) * shrink,
      );
    },
  );

  const signRadius = useTransform([p, invalidation], ([latest]: number[]) =>
    Math.max(
      0,
      lerp(geometry.radiusClosed, geometry.radiusOpen, clamp01(latest)) -
        geometry.trayPad,
    ),
  );

  /* The two round controls keep their own beat instead of riding the tray's
     spring: they arrive a touch after the pad has opened, slowly, and leave on
     a short dissolve so the pair is gone before the tray finishes folding. */
  const controlsShown = useMotionValue(isOpen ? 1 : 0);

  React.useEffect(() => {
    if (!isOpen) {
      const out = animate(controlsShown, 0, {
        duration: (reducedMotion ? 0.12 : controls.exit) * slowMo,
        ease: "easeOut",
      });
      return () => out.stop();
    }

    // They wait for the pad's own open progress to reach `controlsStart`, then
    // take their time: a short blur-out and scale that reads as the pair
    // floating in after the surface, not as part of the tray morph.
    const threshold = clamp01(phases.controlsStart);
    let started = false;
    let controlsAnimation: { stop: () => void } | null = null;
    const start = () => {
      if (started) return;
      started = true;
      controlsAnimation = animate(controlsShown, 1, {
        duration: (reducedMotion ? 0.12 : controls.enter) * slowMo,
        ease: EASE,
      });
    };

    let stopListening: (() => void) | null = null;
    if (reducedMotion || clamp01(p.get()) >= threshold) {
      start();
    } else {
      const unwatch = p.on("change", (latest) => {
        if (clamp01(latest) < threshold) return;
        unwatch();
        start();
      });
      stopListening = unwatch;
    }

    return () => {
      stopListening?.();
      controlsAnimation?.stop();
    };
  }, [
    isOpen,
    reducedMotion,
    slowMo,
    controlsShown,
    p,
    phases.controlsStart,
    controls.enter,
    controls.exit,
  ]);

  // On the way out they are gone before the button grows back over their spot.
  const controlsRoom = (latestP: number) =>
    smoothstep(
      phases.shrinkEnd - 0.1,
      Math.min(1, phases.shrinkEnd + 0.15),
      latestP,
    );

  const controlsOpacity = useTransform(
    [controlsShown, p, invalidation],
    ([latest, latestP]: number[]) => clamp01(latest) * controlsRoom(latestP),
  );

  const controlsScale = useTransform([controlsShown, invalidation], ([latest]: number[]) =>
    0.72 + 0.28 * clamp01(latest),
  );

  const controlsFilter = useTransform([controlsShown, invalidation], ([latest]: number[]) =>
    blurred(4 * (1 - clamp01(latest))),
  );

  const fadeStart = crossfade.start;
  const fadeEnd = Math.max(fadeStart + 0.001, crossfade.end);

  const padContentOpacity = useTransform(
    [p, invalidation],
    ([latest]: number[]) => windowProgress(latest, fadeStart, fadeEnd),
  );

  const padContentBlur = useTransform(
    [p, invalidation],
    ([latest]: number[]) => {
      const visible = reducedMotion
        ? latest > 0.0001
          ? 1
          : 0
        : windowProgress(latest, fadeStart, fadeEnd);
      return blurred((1 - visible) * crossfade.blur);
    },
  );

  // The pad goes only once both springs are home: hiding it while the tray is
  // still folding would leave a hole.
  const padVisibility = useTransform([p, sizeP], ([latest, size]: number[]) =>
    latest <= 0.0001 && size <= 0.0001 ? "hidden" : "visible",
  );

  /* ---------------------------- options layers --------------------------- */

  const oc = useMotionValue(layer === "color" ? 1 : 0);
  const ob = useMotionValue(layer === "brush" ? 1 : 0);

  const optionsSpringKey = JSON.stringify(springs.optionsSpring);
  const optionsTransition = React.useMemo(
    () => signatureSpring(springs.optionsSpring, slowMo),
    // The key is the springs' serialised value: the object itself is rebuilt on
    // every parent render, its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [optionsSpringKey, slowMo],
  );

  React.useEffect(() => {
    const targets: Array<[typeof oc, number]> = [
      [oc, layer === "color" ? 1 : 0],
      [ob, layer === "brush" ? 1 : 0],
    ];
    const controls = targets.map(([value, target]) => {
      if (reducedMotion) {
        value.set(target);
        return null;
      }
      return animate(value, target, {
        ...optionsTransition,
        velocity: value.getVelocity(),
      });
    });
    return () => {
      controls.forEach((controlsValue) => controlsValue?.stop());
    };
  }, [
    layer,
    reducedMotion,
    optionsTransition,
    oc,
    ob,
  ]);

  const layerWidth = (value: number, count: number) =>
    rowHeight +
    (count * (OPTION_SIZE + OPTION_GAP) + OPTION_GAP) * Math.max(0, value);

  const colorLayerWidth = useTransform(
    [oc, invalidation],
    ([latest]: number[]) => layerWidth(latest, PALETTE_IDS.length),
  );
  const brushLayerWidth = useTransform(
    [ob, invalidation],
    ([latest]: number[]) => layerWidth(latest, brush.sizes.length),
  );

  const colorLayerVisibility = useTransform(oc, (latest) =>
    latest <= 0.001 ? "hidden" : "visible",
  );
  const brushLayerVisibility = useTransform(ob, (latest) =>
    latest <= 0.001 ? "hidden" : "visible",
  );

  const triggerScale = (value: number) => {
    const inset = Math.max(0, Math.min(4, rowHeight / 2));
    const closed = (rowHeight - inset * 2) / Math.max(1, rowHeight);
    return 1 + (closed - 1) * value;
  };

  const colorTriggerScale = useTransform(
    [oc, invalidation],
    ([latest]: number[]) => triggerScale(latest),
  );
  const brushTriggerScale = useTransform(
    [ob, invalidation],
    ([latest]: number[]) => triggerScale(latest),
  );

  // The button waits at half strength until there is something to verify.
  const waiting = isOpen && !hasInk && !succeeded;
  const ready = useMotionValue(waiting ? 0.5 : 1);
  React.useEffect(() => {
    const animation = animate(ready, waiting ? 0.5 : 1, {
      duration: 0.24 * slowMo,
      ease: EASE,
    });
    return () => animation.stop();
  }, [waiting, slowMo, ready]);

  const signOpacity = useTransform(
    [oc, ob, ready],
    ([latestC, latestB, latestReady]: number[]) =>
      (1 - clamp01(Math.max(latestC, latestB))) * latestReady,
  );

  const colorOpacity = useTransform(
    [controlsShown, p, ob, invalidation],
    ([latestShown, latestP, latestB]: number[]) =>
      clamp01(latestShown) * controlsRoom(latestP) * (1 - clamp01(latestB)),
  );

  // The round controls take presses once they can be seen, not once every
  // spring has come to rest.
  const controlsPointerEvents = useTransform(controlsShown, (latest) =>
    latest > 0.5 ? "auto" : "none",
  );

  /* -------------------------------- canvas -------------------------------- */

  const redrawInk = React.useCallback(() => {
    const ink = inkRef.current;
    if (!ink) return;
    const { w, h, dpr } = metricsRef.current;
    const ctx = ink.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const theme = themeRef.current;
    strokesRef.current.forEach((stroke) =>
      paintStroke(ctx, stroke, w, theme),
    );
  }, []);

  const redrawTrace = React.useCallback(() => {
    const ctx = traceCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { w, h, dpr } = metricsRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const progress = held.get();
    if (progress <= 0) return;
    if (reducedMotion) {
      // No travelling pen: the whole trace fades up instead.
      ctx.globalAlpha = progress;
      traceRef.current.forEach(({ stroke }) =>
        paintStroke(ctx, stroke, w, themeRef.current, TRACE[themeRef.current]),
      );
      ctx.globalAlpha = 1;
      return;
    }
    drawTrace(ctx, traceRef.current, progress, w, themeRef.current);
  }, [held, reducedMotion]);

  React.useEffect(() => held.on("change", redrawTrace), [held, redrawTrace]);

  React.useLayoutEffect(() => {
    themeRef.current = readTheme();
  }, []);

  React.useLayoutEffect(() => {
    const ink = inkRef.current;
    const fx = fxRef.current;
    const trace = traceCanvasRef.current;
    if (!ink || !fx || !trace) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(canvasWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(geometry.padHeight * dpr));
    metricsRef.current = { w: canvasWidth, h: geometry.padHeight, dpr };

    if (ink.width !== pixelWidth || ink.height !== pixelHeight) {
      ink.width = pixelWidth;
      ink.height = pixelHeight;
    }
    if (fx.width !== pixelWidth || fx.height !== pixelHeight) {
      fx.width = pixelWidth;
      fx.height = pixelHeight;
    }
    if (trace.width !== pixelWidth || trace.height !== pixelHeight) {
      trace.width = pixelWidth;
      trace.height = pixelHeight;
    }
    ink.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.getContext("2d")?.clearRect(0, 0, canvasWidth, geometry.padHeight);
    redrawInk();
    redrawTrace();
  }, [canvasWidth, geometry.padHeight, redrawInk, redrawTrace]);

  React.useEffect(() => {
    if (!hasInk) return;
    const root = document.documentElement;
    const read = () => {
      const next = readTheme();
      if (next === themeRef.current) return;
      themeRef.current = next;
      redrawInk();
      redrawTrace();
    };
    const observer = new MutationObserver(read);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => observer.disconnect();
  }, [hasInk, redrawInk, redrawTrace]);

  const endStroke = React.useCallback(() => {
    const stroke = activeStrokeRef.current;
    const ink = inkRef.current;
    const pointerId = pointerIdRef.current;
    activeStrokeRef.current = null;
    pointerIdRef.current = null;
    setDrawing(false);

    if (stroke && ink && stroke.pts.length > 1) {
      const { w, dpr } = metricsRef.current;
      const ctx = ink.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintStrokeTail(ctx, stroke, w, themeRef.current);
      }
    }

    if (ink && pointerId !== null && ink.hasPointerCapture(pointerId)) {
      ink.releasePointerCapture(pointerId);
    }
  }, []);

  const pointFromEvent = React.useCallback(
    (event: { clientX: number; clientY: number }): InkPoint => {
      const ink = inkRef.current;
      if (!ink) return { x: 0, y: 0 };
      const rect = ink.getBoundingClientRect();
      const { w, h } = metricsRef.current;
      const cssX = rect.width
        ? (event.clientX - rect.left) * (w / rect.width)
        : 0;
      const cssY = rect.height
        ? (event.clientY - rect.top) * (h / rect.height)
        : 0;
      return { x: cssX / (w || 1), y: cssY / (w || 1) };
    },
    [],
  );

  const handlePointerDown = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (!isOpen || !event.isPrimary || event.button !== 0) return;
    if (pointerIdRef.current !== null) return;
    if (holdingRef.current || successRef.current) return;
    // Writing again drops whatever is left of an abandoned hold.
    if (held.get() > 0) resetTrace();
    // The pen touching down; the stroke itself is silent.
    cue("tap", { emphasis: "subtle", input: event.pointerType === "pen" ? "pen" : event.pointerType === "touch" ? "touch" : "mouse" });
    const ink = inkRef.current;
    const ctx = ink?.getContext("2d");
    if (!ink || !ctx) return;

    const theme = readTheme();
    if (theme !== themeRef.current) {
      themeRef.current = theme;
      redrawInk();
    }

    event.preventDefault();
    ink.setPointerCapture(event.pointerId);
    pointerIdRef.current = event.pointerId;

    const { w, dpr } = metricsRef.current;
    const point = pointFromEvent(event);
    const wasEmpty = strokesRef.current.length === 0;
    const stroke: InkStroke = {
      colorId: colorIdRef.current,
      size: brushSizeRef.current / (w || 1),
      pts: [point],
      times: [event.timeStamp],
    };
    setDrawing(true);
    strokesRef.current.push(stroke);
    activeStrokeRef.current = stroke;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintStroke(ctx, stroke, w, themeRef.current);

    if (wasEmpty) {
      markHasInk(true);
      announce("Signature added");
    }
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (pointerIdRef.current !== event.pointerId) return;
    const stroke = activeStrokeRef.current;
    const ink = inkRef.current;
    const ctx = ink?.getContext("2d");
    if (!stroke || !ctx) return;

    const native = event.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    const samples = coalesced.length > 0 ? coalesced : [native];
    const { w, dpr } = metricsRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const sample of samples) {
      const point = pointFromEvent(sample);
      const previous = stroke.pts[stroke.pts.length - 1];
      if (previous && previous.x === point.x && previous.y === point.y) {
        continue;
      }
      stroke.pts.push(point);
      stroke.times.push(sample.timeStamp);
      paintLatestSegment(ctx, stroke, w, themeRef.current);
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    endStroke();
  };

  React.useEffect(() => {
    if (isOpen) return;
    endStroke();
  }, [isOpen, endStroke]);

  React.useEffect(() => {
    const handleBlur = () => endStroke();
    window.addEventListener("blur", handleBlur);
    return () => window.removeEventListener("blur", handleBlur);
  }, [endStroke]);

  /* --------------------------------- clear -------------------------------- */

  const tick = React.useCallback((now: number) => {
    const fx = fxRef.current;
    const ctx = fx?.getContext("2d");
    if (!fx || !ctx) {
      rafRef.current = null;
      return;
    }

    const { w, h, dpr } = metricsRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const alive: DustBatch[] = [];
    batchesRef.current.forEach((batch) => {
      const elapsed = now - batch.start;
      if (elapsed >= batch.duration) return;
      alive.push(batch);

      // Eat the leaving ink behind the same right-to-left front, with a soft
      // edge, so it goes column by column as its dust lifts.
      const inkCtx = batch.snapshot.getContext("2d");
      if (inkCtx && elapsed < batch.sweep) {
        const { left, right } = batch.span;
        const front = right - (right - left) * clamp01(elapsed / batch.sweep);
        const edge = inkCtx.createLinearGradient(front - 10, 0, front, 0);
        edge.addColorStop(0, "rgb(0 0 0 / 0)");
        edge.addColorStop(1, "rgb(0 0 0 / 1)");
        inkCtx.globalCompositeOperation = "destination-out";
        inkCtx.fillStyle = edge;
        inkCtx.fillRect(front - 10, 0, w - front + 10, h);
        ctx.drawImage(batch.snapshot, 0, 0, w, h);
      }
      drawDust(ctx, batch, elapsed);
    });
    batchesRef.current = alive;

    if (alive.length > 0) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }

    rafRef.current = null;
    ctx.clearRect(0, 0, w, h);
  }, []);

  /**
   * Blows strokes away. They leave from the effects canvas, so the pad itself is
   * free to write on at once.
   */
  const dustAway = (strokes: InkStroke[]) => {
    if (reducedMotion || strokes.length === 0) return;
    const { w, h, dpr } = metricsRef.current;
    const snapshot = document.createElement("canvas");
    snapshot.width = Math.max(1, Math.round(w * dpr));
    snapshot.height = Math.max(1, Math.round(h * dpr));
    const ctx = snapshot.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    strokes.forEach((stroke) => paintStroke(ctx, stroke, w, themeRef.current));

    let left = w;
    let right = 0;
    strokes.forEach((stroke) => {
      const half = (stroke.size * w) / 2 + 1;
      stroke.pts.forEach((point) => {
        left = Math.min(left, point.x * w - half);
        right = Math.max(right, point.x * w + half);
      });
    });
    const span = { left: Math.max(0, left), right: Math.min(w, right) };

    // A short stroke is gone sooner than one that crosses the pad.
    const full = Math.max(1, dust.duration * slowMo);
    const share = clamp01((span.right - span.left) / Math.max(1, w));
    const sweep = full * DUST_SWEEP * (0.25 + 0.75 * share);
    const particles = buildDust(snapshot, span, dpr, {
      ...dust,
      duration: full,
      sweep,
    });
    batchesRef.current.push({
      particles,
      start: performance.now(),
      duration: particles.reduce(
        (longest, particle) => Math.max(longest, particle.delay + particle.life),
        sweep,
      ),
      sweep,
      snapshot,
      span,
    });
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(tick);
  };

  /** Clear and Undo leave with the ink, so the keyboard moves to the button. */
  const keepFocus = () => {
    if (toolsRef.current?.contains(document.activeElement)) {
      signRef.current?.focus({ preventScroll: true });
    }
  };

  const clearSignature = () => {
    if (!hasInkRef.current || holdingRef.current || successRef.current) return;
    cue("close");
    const leaving = strokesRef.current;
    announce("Signature cleared");
    onClearRef.current?.();
    keepFocus();
    clearInkInstant();
    dustAway(leaving);
  };

  const undoStroke = () => {
    if (holdingRef.current || successRef.current) return;
    if (activeStrokeRef.current) return;
    const last = strokesRef.current[strokesRef.current.length - 1];
    if (!last) return;
    if (strokesRef.current.length === 1) {
      clearSignature();
      return;
    }
    cue("tap", { emphasis: "subtle" });
    resetTrace();
    strokesRef.current = strokesRef.current.slice(0, -1);
    redrawInk();
    dustAway([last]);
    announce("Last stroke removed");
  };

  /* --------------------------------- sign --------------------------------- */

  const sign = () => {
    if (!hasInkRef.current || strokesRef.current.length === 0) return;
    if (successRef.current) return;
    const { w, dpr } = metricsRef.current;
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(w * dpr));
    offscreen.height = Math.max(1, Math.round(geometry.padHeight * dpr));
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, geometry.padHeight);
    strokesRef.current.forEach((stroke) =>
      paintStroke(ctx, stroke, w, "light"),
    );

    onSignRef.current?.(offscreen.toDataURL("image/png"));
    announce("Signed");
    pendingSignClear.current = true;

    // The pad starts folding partway through the signed beat, so the collapse
    // overlaps it instead of waiting for it to end.
    successRef.current = true;
    cue("success");
    setSucceeded(true);
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
    }
    const beat = Math.max(600, label.successDuration * slowMo);
    collapseTimerRef.current = window.setTimeout(() => {
      commitOpen(false);
      // A parent that keeps the pad open gets a blank one back.
      collapseTimerRef.current = window.setTimeout(() => {
        collapseTimerRef.current = null;
        if (isOpenRef.current) finishClose();
      }, 900 * slowMo);
    }, Math.max(240, beat * SUCCESS_COLLAPSE_AT));
  };

  /* -------------------------------- verify -------------------------------- */

  const [nudgeScope, animateNudge] = useAnimate<HTMLDivElement>();

  /** Nothing to verify yet: the signature line asks for it. */
  const nudge = () => {
    announce("Draw your signature first");
    if (reducedMotion || !nudgeScope.current) return;
    animateNudge(
      nudgeScope.current,
      { x: [0, -6, 5, -3, 0] },
      { duration: 0.36 * slowMo, ease: "easeInOut" },
    );
  };

  const startVerify = () => {
    if (holdingRef.current || successRef.current) return;
    if (!hasInkRef.current || strokesRef.current.length === 0) {
      nudge();
      return;
    }
    endStroke();
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setRetry(false);
    holdingRef.current = true;
    setHolding(true);
    traceRef.current = buildTrace(strokesRef.current);
    animate(inkOpacity, 0.26, { duration: 0.2 * slowMo, ease: "easeOut" });
    holdAnimationRef.current?.stop();
    // Picks up from wherever an earlier hold has run back to.
    holdAnimationRef.current = animate(held, 1, {
      duration: Math.max(0.2, verify.duration * slowMo) * (1 - held.get()),
      ease: "linear",
      onComplete: () => {
        if (!holdingRef.current) return;
        holdingRef.current = false;
        holdAnimationRef.current = null;
        setHolding(false);
        navigator.vibrate?.(12);
        sign();
      },
    });
  };

  /** Let go too early: the pen runs back the way it came. */
  const cancelVerify = React.useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);
    holdAnimationRef.current?.stop();
    holdAnimationRef.current = animate(held, 0, {
      duration: (0.16 + 0.34 * held.get()) * slowMo,
      ease: EASE,
    });
    animate(inkOpacity, 1, { duration: 0.3 * slowMo, ease: "easeOut" });
    if (!isOpenRef.current) return;
    setRetry(true);
    announce("Not verified yet. Keep holding until it finishes.");
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
    }
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      setRetry(false);
    }, RETRY_MS);
  }, [announce, held, inkOpacity, slowMo]);

  React.useEffect(() => {
    if (!isOpen) cancelVerify();
  }, [isOpen, cancelVerify]);

  React.useEffect(() => {
    window.addEventListener("blur", cancelVerify);
    return () => window.removeEventListener("blur", cancelVerify);
  }, [cancelVerify]);

  const handleMainPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    ignoreClickRef.current = false;
    if (!isOpen || !event.isPrimary || event.button !== 0) return;
    // The click that ends a hold must not open the pad it has just closed.
    ignoreClickRef.current = true;
    // Held by the button, so a finger that drifts off it doesn't let go.
    event.currentTarget.setPointerCapture(event.pointerId);
    startVerify();
  };

  const handleMainKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    ignoreClickRef.current = false;
    if (!isOpen) return;
    event.preventDefault();
    keyHeldRef.current = true;
    startVerify();
  };

  const handleMainKeyUp = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!keyHeldRef.current || (event.key !== " " && event.key !== "Enter")) {
      return;
    }
    event.preventDefault();
    keyHeldRef.current = false;
    cancelVerify();
  };

  const handleMainClick = () => {
    if (ignoreClickRef.current) {
      ignoreClickRef.current = false;
      return;
    }
    if (!isOpen) {
      cue("open");
      requestOpenChange(true);
      return;
    }
    // A click with no press behind it comes from a screen reader or voice
    // control, which can't hold: the trace runs by itself.
    startVerify();
  };

  /** Closes the pad. The ink stays for next time, unless it has been signed. */
  const closePad = React.useCallback(() => {
    if (successRef.current) {
      commitOpen(false);
      return;
    }
    cancelVerify();
    requestOpenChange(false);
  }, [cancelVerify, commitOpen, requestOpenChange]);

  /* ------------------------------- selections ----------------------------- */

  const selectColor = (id: PaletteId) => {
    colorIdRef.current = id;
    setColorId(id);
  };

  const selectBrush = (index: number) => {
    const next = clampIndex(index, brush.sizes.length);
    setBrushIndex(next);
    brushSizeRef.current = brush.sizes[next] ?? 2;
  };

  const finishLayerSoon = (which: Layer) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (layerRef.current !== which) return;
      changeLayer("none");
      (which === "color" ? colorTriggerRef : brushTriggerRef).current?.focus({
        preventScroll: true,
      });
    }, 120 * slowMo);
  };

  const pickColor = (id: PaletteId) => {
    selectColor(id);
    finishLayerSoon("color");
  };

  const pickBrush = (index: number) => {
    selectBrush(index);
    finishLayerSoon("brush");
  };

  const toggleColorLayer = () => {
    if (holdingRef.current || successRef.current) return;
    changeLayer(layerRef.current === "color" ? "none" : "color");
  };

  const toggleBrushLayer = () => {
    if (holdingRef.current || successRef.current) return;
    changeLayer(layerRef.current === "brush" ? "none" : "brush");
  };

  /* ------------------------------- interaction ---------------------------- */

  const undoRef = React.useRef(undoStroke);
  React.useEffect(() => {
    undoRef.current = undoStroke;
  });

  React.useEffect(() => {
    if (!isOpen) changeLayer("none");
  }, [isOpen, changeLayer]);

  React.useEffect(() => {
    if (layer === "none") return;
    const container =
      layer === "color" ? colorLayerRef.current : brushLayerRef.current;
    if (!container) return;

    let retry = 0;
    const frame = requestAnimationFrame(() => {
      const selected = container.querySelector<HTMLButtonElement>(
        '[role="radio"][aria-checked="true"]',
      );
      if (!selected) return;
      // Scrolling to it would slide the whole pad sideways inside its tray.
      selected.focus({ preventScroll: true });
      if (document.activeElement !== selected) {
        retry = requestAnimationFrame(() =>
          selected.focus({ preventScroll: true }),
        );
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(retry);
    };
  }, [layer]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (
        event.key.toLowerCase() === "z" &&
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        strokesRef.current.length > 0 &&
        !(event.target instanceof Element && event.target.closest(TYPING))
      ) {
        event.preventDefault();
        undoRef.current();
        return;
      }
      if (event.key !== "Escape") return;
      if (holdingRef.current) {
        event.preventDefault();
        cancelVerify();
        return;
      }
      if (layerRef.current !== "none") {
        const which = layerRef.current;
        event.preventDefault();
        changeLayer("none");
        (which === "color" ? colorTriggerRef : brushTriggerRef).current?.focus({
        preventScroll: true,
      });
        return;
      }
      event.preventDefault();
      closePad();
      signRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, changeLayer, cancelVerify, closePad]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      const target = event.target;
      if (!root || !(target instanceof Node)) return;

      if (layerRef.current !== "none") {
        const wrapper =
          layerRef.current === "color" ? colorWrapRef.current : brushWrapRef.current;
        if (wrapper && wrapper.contains(target)) return;
        changeLayer("none");
        return;
      }

      if (!root.contains(target)) closePad();
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [isOpen, changeLayer, closePad]);

  const previousOpenRef = React.useRef(isOpen);
  React.useEffect(() => {
    if (isOpen && !previousOpenRef.current) announce("Signature pad open");
    previousOpenRef.current = isOpen;
  }, [isOpen, announce]);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      holdAnimationRef.current?.stop();
      rafRef.current = null;
      batchesRef.current = [];
    };
  }, []);

  /* --------------------------------- render ------------------------------- */

  const reducedPadOpacity = useMotionValue(isOpen ? 1 : 0);
  React.useEffect(() => {
    if (!reducedMotion) return;
    const controls = animate(reducedPadOpacity, isOpen ? 1 : 0, {
      duration: 0.12 * slowMo,
      ease: EASE,
    });
    return () => controls.stop();
  }, [reducedMotion, isOpen, slowMo, reducedPadOpacity]);

  const contentOpacity = reducedMotion ? reducedPadOpacity : padContentOpacity;
  const labelValue = succeeded
    ? label.success
    : isOpen
      ? holding
        ? label.verifying
        : retry
          ? label.retry
          : label.sign
      : label.start;
  // Everything but the signature steps back while the pen is down or tracing.
  const chromeShown = !drawing && !holding && !succeeded;
  const toolsShown = hasInk && chromeShown;
  const chromeFade = { duration: 0.18 * slowMo, ease: "easeOut" } as const;
  // Within the hold the words keep up with the hand.
  const labelDuration = Math.max(
    1,
    Math.round(
      (holding || retry || succeeded
        ? Math.min(label.duration, 240)
        : label.duration) * slowMo,
    ),
  );
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const colorLayerId = `sp-color-layer-${uid}`;
  const brushLayerId = `sp-brush-layer-${uid}`;

  const optionEntrance = (isLayerOpen: boolean, distance: number) => {
    if (!isLayerOpen) {
      return {
        initial: false as const,
        animate: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
        transition: { duration: reducedMotion ? 0 : 0.14 * slowMo },
      };
    }
    return {
      initial: false as const,
      animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
      transition: {
        duration: reducedMotion ? 0 : 0.28 * slowMo,
        ease: EASE,
        delay: reducedMotion ? 0 : (0.04 + 0.03 * distance) * slowMo,
      },
    };
  };

  return (
    <div
      ref={rootRef}
      className={cn("relative", neutral, TOKEN_CLASSES, className)}
      style={{ width: geometry.closedWidth, height: geometry.closedHeight }}
    >
      {detached ? (
        <motion.div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--lib-ink)_14%,transparent)]"
          style={{ opacity: p, pointerEvents: isOpen ? "auto" : "none" }}
        />
      ) : null}

      <motion.div
        className={cn(
          "absolute overflow-clip bg-neutral-200 dark:bg-[var(--lib-tray)]",
          detached ? "z-50" : "z-10",
        )}
        style={{
          x: "-50%",
          left: trayLeft,
          bottom: trayBottom,
          width: trayWidth,
          height: trayHeight,
          borderRadius: trayRadius,
        }}
      >
        <motion.div
          inert={!isOpen}
          className="absolute overflow-clip bg-[var(--lib-field)] shadow-[inset_0_1px_rgb(0_0_0_/_4%)]"
          style={{
            left: geometry.trayPad,
            bottom: geometry.trayPad + geometry.gap + rowHeight,
            width: padWidth,
            height: padHeight,
            opacity: padOpacity,
            borderRadius: padFrameRadius,
            visibility: padVisibility,
            pointerEvents: isOpen ? "auto" : "none",
          }}
        >
          <div
            className="absolute bottom-0 left-1/2 -translate-x-1/2"
            style={{ width: canvasWidth, height: geometry.padHeight }}
          >
            <motion.div
              className="absolute inset-0"
              style={{
                opacity: contentOpacity,
                filter: padContentBlur,
              }}
            >
              <div
                ref={nudgeScope}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-dashed border-[var(--lib-layer)]"
              >
                <motion.span
                  className="block pb-1.5 text-[13px] leading-none text-[var(--lib-muted)]"
                  initial={false}
                  animate={{ opacity: hasInk ? 0 : 1 }}
                  transition={{
                    duration: 0.2 * slowMo,
                    ease: "easeOut",
                    delay: hasInk ? 0 : 0.2 * slowMo,
                  }}
                >
                  {label.hint}
                </motion.span>
              </div>
              <motion.canvas
                ref={inkRef}
                style={{ opacity: inkOpacity }}
                role="img"
                aria-label={`${padLabel}. Draw with a pointer or finger.`}
                className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onLostPointerCapture={endStroke}
              />
              <canvas
                ref={traceCanvasRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
              <canvas
                ref={fxRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            </motion.div>

            <motion.div
              className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between"
              style={{ opacity: contentOpacity, filter: padContentBlur }}
            >
              <motion.div
                inert={!chromeShown}
                className={chromeShown ? "pointer-events-auto" : undefined}
                initial={false}
                animate={{ opacity: chromeShown ? 1 : 0 }}
                transition={chromeFade}
              >
                <Button
                  aria-label="Close signature pad"
                  onClick={() => {
                    closePad();
                    signRef.current?.focus({ preventScroll: true });
                  }}
                  className={cn(PAD_TOOL, "w-7 justify-center")}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true" className={TOOL_ICON}>
                    <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                  </svg>
                </Button>
              </motion.div>
              <motion.div
                ref={toolsRef}
                inert={!toolsShown}
                className={cn(
                  "flex gap-2",
                  toolsShown && "pointer-events-auto",
                )}
                initial={false}
                animate={{ opacity: toolsShown ? 1 : 0 }}
                transition={chromeFade}
              >
                <Button
                  aria-label="Undo last stroke"
                  onClick={undoStroke}
                  className={cn(PAD_TOOL, "w-7 justify-center")}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true" className={TOOL_ICON}>
                    <path d="M4 1.75L1.75 4 4 6.25M2 4h5.25a3 3 0 010 6H4.5" />
                  </svg>
                </Button>
                <Button onClick={clearSignature} className={cn(PAD_TOOL, "px-3")}>
                  Clear
                </Button>
              </motion.div>
            </motion.div>
          </div>
        </motion.div>

        <Button
          ref={signRef}
          // Steady through the hold, so the name doesn't change under a reader.
          aria-label={isOpen && !succeeded ? label.sign : labelValue}
          aria-disabled={waiting}
          onClick={handleMainClick}
          onPointerDown={handleMainPointerDown}
          onPointerUp={cancelVerify}
          onPointerCancel={cancelVerify}
          onLostPointerCapture={cancelVerify}
          onKeyDown={handleMainKeyDown}
          onKeyUp={handleMainKeyUp}
          onBlur={cancelVerify}
          onContextMenu={(event) => {
            // A long press on a phone would open the menu mid-hold.
            if (isOpen) event.preventDefault();
          }}
          className={cn(
            "absolute flex touch-none select-none items-center justify-center overflow-hidden text-[15px] [-webkit-touch-callout:none] font-medium text-[var(--lib-ink)]",
            "transition-colors duration-[240ms] ease-out motion-reduce:transition-none",
            succeeded
              ? "bg-[var(--sp-success)] text-white"
              : !isOpen || hasInk
                ? "bg-neutral-900 text-white dark:bg-neutral-700"
                : "bg-[var(--lib-field)]",
            (!isOpen || hasInk) && TOOLBAR_EDGE,
            isOpen && !hasInk ? "cursor-default" : "cursor-pointer",
            FOCUS_RING,
          )}
          render={<motion.button style={{
            left: geometry.trayPad,
            bottom: geometry.trayPad,
            height: rowHeight,
            width: signWidth,
            borderRadius: signRadius,
            opacity: signOpacity,
            pointerEvents: layer === "none" ? "auto" : "none",
          }} />}
        >
          {/* Fills in step with the pen: full means verified. */}
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 origin-left bg-[var(--sp-success)]"
            style={{ scaleX: held }}
          />
          <span className="relative z-10 flex items-center whitespace-nowrap">
            <AnimatePresence initial={false}>
              {succeeded ? (
                <motion.svg
                  key="check"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="h-4 shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]"
                  initial={{ width: 0, marginRight: 0, opacity: 0 }}
                  animate={{ width: 16, marginRight: 6, opacity: 1 }}
                  exit={{ width: 0, marginRight: 0, opacity: 0 }}
                  transition={{
                    duration: (reducedMotion ? 0 : 0.28) * slowMo,
                    ease: EASE,
                  }}
                >
                  <motion.path
                    d="M3 8.5l3.5 3.5L13 4.5"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: (reducedMotion ? 0 : 0.3) * slowMo,
                      delay: (reducedMotion ? 0 : 0.08) * slowMo,
                      ease: "easeOut",
                    }}
                  />
                </motion.svg>
              ) : null}
            </AnimatePresence>
            <Scritto
              value={labelValue}
              trend={
                label.directional ? (isOpen || succeeded ? 1 : -1) : undefined
              }
              transition={{ duration: labelDuration }}
            />
          </span>
        </Button>

        <motion.div
          ref={colorWrapRef}
          inert={!isOpen}
          className="absolute"
          style={{
            right: geometry.trayPad + rowHeight + geometry.gap,
            bottom: geometry.trayPad,
            width: rowHeight,
            height: rowHeight,
            opacity: colorOpacity,
            scale: controlsScale,
            filter: controlsFilter,
            pointerEvents:
              isOpen && layer !== "brush" ? controlsPointerEvents : "none",
          }}
        >
          <motion.div
            id={colorLayerId}
            ref={colorLayerRef}
            inert={layer !== "color"}
            className="absolute right-0 top-0 h-full overflow-clip rounded-full bg-[var(--lib-field)]"
            style={{
              width: colorLayerWidth,
              visibility: colorLayerVisibility,
            }}
          >
            <RadioGroup
              value={colorId}
              loop
              onValueChange={(next, details) => {
                if (!next) return;
                if (details.reason === "item-press") pickColor(next as PaletteId);
                else selectColor(next as PaletteId);
              }}
              aria-label="Ink color"
              className="flex h-full items-center justify-end gap-1"
              style={{ paddingLeft: 4, paddingRight: rowHeight }}
            >
              {PALETTE_IDS.map((id, index) => {
                const selected = colorId === id;
                const distance = PALETTE_IDS.length - 1 - index;
                return (
                  <Radio
                    key={id}
                    value={id}
                    aria-label={PALETTE[id].name}
                    // Enter picks and closes.
                    onKeyDown={(event) => {
                      if (event.key === "Enter") pickColor(id);
                    }}
                    render={<motion.button {...optionEntrance(layer === "color", distance)} />}
                    className={cn(
                      "relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent transition-colors duration-200 hover:bg-[var(--lib-layer)]",
                      FOCUS_RING,
                    )}
                  >
                    <span
                      className={cn(
                        "relative block size-[22px] rounded-full",
                        PALETTE_CLASS[id],
                      )}
                    >
                      {selected && (
                        // The ring closes in on the colour just picked.
                        <motion.span
                          aria-hidden
                          className={SWATCH_RING}
                          initial={{ opacity: 0, scale: 1.25 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : {
                                  default: {
                                    type: "spring",
                                    stiffness: 520,
                                    damping: 32,
                                  },
                                  opacity: { duration: 0.08, ease: "easeOut" },
                                }
                          }
                        />
                      )}
                    </span>
                    {selected ? (
                      <span className="absolute size-1.5 rounded-full bg-[var(--lib-field)]" />
                    ) : null}
                  </Radio>
                );
              })}
            </RadioGroup>
          </motion.div>

          <Button
            ref={colorTriggerRef}
            aria-expanded={layer === "color"}
            aria-controls={colorLayerId}
            aria-label="Ink color"
            onClick={toggleColorLayer}
            className={cn(
              TOOLBAR_EDGE,
              "absolute right-0 top-0 flex cursor-pointer items-center justify-center rounded-full bg-neutral-300 dark:bg-[var(--lib-layer)]",
              FOCUS_RING,
            )}
            render={<motion.button style={{
              width: rowHeight,
              height: rowHeight,
              scale: colorTriggerScale,
            }} />}
          >
            <span
              className={cn(
                "relative block size-[22px] rounded-full",
                PALETTE_CLASS[colorId],
              )}
            >
              <span className={SWATCH_RING} />
            </span>
          </Button>
        </motion.div>

        <motion.div
          ref={brushWrapRef}
          inert={!isOpen}
          className="absolute"
          style={{
            right: geometry.trayPad,
            bottom: geometry.trayPad,
            width: rowHeight,
            height: rowHeight,
            opacity: controlsOpacity,
            scale: controlsScale,
            filter: controlsFilter,
            pointerEvents: isOpen ? controlsPointerEvents : "none",
          }}
        >
          <motion.div
            id={brushLayerId}
            ref={brushLayerRef}
            inert={layer !== "brush"}
            className="absolute right-0 top-0 h-full overflow-clip rounded-full bg-[var(--lib-field)]"
            style={{
              width: brushLayerWidth,
              visibility: brushLayerVisibility,
            }}
          >
            <RadioGroup
              value={String(activeBrushIndex)}
              loop
              onValueChange={(next, details) => {
                if (next === null) return;
                if (details.reason === "item-press") pickBrush(Number(next));
                else selectBrush(Number(next));
              }}
              aria-label="Brush size"
              className="flex h-full items-center justify-end gap-1"
              style={{ paddingLeft: 4, paddingRight: rowHeight }}
            >
              {brush.sizes.map((size, index) => {
                const selected = activeBrushIndex === index;
                const distance = brush.sizes.length - 1 - index;
                return (
                  <Radio
                    key={`${size}-${index}`}
                    value={String(index)}
                    aria-label={BRUSH_NAMES[index] ?? `Size ${index + 1}`}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") pickBrush(index);
                    }}
                    render={<motion.button {...optionEntrance(layer === "brush", distance)} />}
                    className={cn(
                      "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent transition-colors duration-200 hover:bg-[var(--lib-layer)]",
                      FOCUS_RING,
                    )}
                  >
                    <span
                      className={cn(
                        "block rounded-full",
                        selected
                          ? "bg-[var(--lib-ink)]"
                          : "bg-[var(--lib-muted)]",
                      )}
                      style={{ width: size * 2, height: size * 2 }}
                    />
                  </Radio>
                );
              })}
            </RadioGroup>
          </motion.div>

          <Button
            ref={brushTriggerRef}
            aria-expanded={layer === "brush"}
            aria-controls={brushLayerId}
            aria-label="Brush size"
            onClick={toggleBrushLayer}
            className={cn(
              TOOLBAR_EDGE,
              "absolute right-0 top-0 flex cursor-pointer items-center justify-center rounded-full bg-neutral-300 dark:bg-[var(--lib-layer)]",
              FOCUS_RING,
            )}
            render={<motion.button style={{
              width: rowHeight,
              height: rowHeight,
              scale: brushTriggerScale,
            }} />}
          >
            <span
              className="block rounded-full bg-[var(--lib-ink)]"
              style={{ width: brushSize * 2, height: brushSize * 2 }}
            />
          </Button>
        </motion.div>
      </motion.div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement.text ? (
          <span key={announcement.seq}>{announcement.text}</span>
        ) : null}
      </div>
    </div>
  );
}

export default SignaturePad;

