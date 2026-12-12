"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import Scritto from "@scritto/react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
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
  return {
    type: "spring",
    visualDuration: Math.max(0.01, (spring.visualDuration ?? 0.4) * slowMo),
    bounce: spring.bounce ?? 0,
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
    sign: string;
    /** Shown while the signed beat holds, before the pad closes. */
    success: string;
    duration: number;
    /**
     * The whole signed beat. The pad starts collapsing partway through it
     * (see `SUCCESS_COLLAPSE_AT`) rather than waiting for the beat to end.
     */
    successDuration: number;
    directional: boolean;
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
    sign: "Sign",
    success: "Signed",
    duration: 300,
    successDuration: 1200,
    directional: true,
  },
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
    },
    crossfade: { ...DEFAULT_CONFIG.crossfade, ...partial?.crossfade },
    controls: { ...DEFAULT_CONFIG.controls, ...partial?.controls },
    label: { ...DEFAULT_CONFIG.label, ...partial?.label },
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
const OPTION_COUNT = 4;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The sheen sweep across the success face, in seconds. */
const SHEEN_SECONDS = 0.85;

/** Fraction of the success beat before the pad starts folding away. */
const SUCCESS_COLLAPSE_AT = 0.45;

/** Crossfade between the pad's faces: opacity plus a short blur, as the
 *  music pill swaps its steps in place. */
const FACE_IN = { type: "spring", visualDuration: 0.26, bounce: 0 } as const;
const SHEEN_EASE: [number, number, number, number] = [0.25, 0.7, 0.25, 1];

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
const SWATCH_RING =
  "pointer-events-none absolute -inset-1 rounded-full border-[1.5px] border-[var(--sp-swatch)]";

const CONTROL_EDGE = "shadow-[inset_0_1px_rgb(255_255_255_/_5%)]";

const TOOLBAR_EDGE = cn(
  "shadow-[inset_0_1px_rgb(255_255_255_/_7%),inset_0_-1px_rgb(0_0_0_/_6%)]",
  "active:shadow-[inset_0_1px_2px_rgb(0_0_0_/_9%)]",
);

const TOKEN_CLASSES = [
  "[--sp-palette-ink:#171717] [--sp-palette-blue:#2457e6] [--sp-palette-orange:#e8602a] [--sp-palette-green:#1f8a4c]",
  "[--sp-success:#2f9d5a] [--sp-success-ink:#ffffff]",
  "dark:[--sp-palette-ink:#ededed] dark:[--sp-palette-blue:#7aa7ff] dark:[--sp-palette-orange:#f08a5d] dark:[--sp-palette-green:#3ec27a]",
  "dark:[--sp-success:#56d193] dark:[--sp-success-ink:#0f0f11]",
].join(" ");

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
) {
  const color = PALETTE[stroke.colorId][theme];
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
) {
  const pts = stroke.pts;
  if (pts.length === 0) return;
  applyStrokeStyle(ctx, stroke, width, theme);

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
  /** Milliseconds the right-to-left wipe takes to cross the pad. */
  sweep: number;
};

/** Share of the dust duration the wipe front spends crossing the pad. */
const DUST_SWEEP = 0.62;

function buildDust(
  source: HTMLCanvasElement,
  width: number,
  dpr: number,
  options: {
    duration: number;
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
  const sweep = duration * DUST_SWEEP;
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
        (1 - x / Math.max(1, width)) * sweep +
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

/** One white gradient sweep across the success face, clipped to that pan. */
function Sheen({
  onDone,
  slowMo,
  delay = 0,
}: {
  onDone: () => void;
  slowMo: number;
  delay?: number;
}) {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[3] overflow-hidden"
    >
      <motion.span
        className="absolute inset-0 bg-[linear-gradient(105deg,transparent_32%,rgba(255,255,255,0.28)_50%,transparent_68%)]"
        initial={{ x: "-115%" }}
        animate={{ x: "115%" }}
        transition={{
          duration: SHEEN_SECONDS * slowMo,
          ease: SHEEN_EASE,
          delay,
        }}
        onAnimationComplete={onDone}
      />
    </motion.span>
  );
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
  const { geometry, phases, label, brush, dust, crossfade, controls, springs } =
    config;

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
  const clearingRef = React.useRef(false);
  const successRef = React.useRef(false);
  const collapseTimerRef = React.useRef<number | null>(null);

  const [layer, setLayer] = React.useState<Layer>("none");
  const [hoveredColor, setHoveredColor] = React.useState<PaletteId | null>(null);
  const [colorId, setColorId] = React.useState<PaletteId>("ink");
  const [brushIndex, setBrushIndex] = React.useState(() =>
    clampIndex(brush.defaultIndex, brush.sizes.length),
  );
  const [hasInk, setHasInk] = React.useState(false);
  const [succeeded, setSucceeded] = React.useState(false);
  const [sheenOn, setSheenOn] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState({ text: "", seq: 0 });

  const activeBrushIndex = clampIndex(brushIndex, brush.sizes.length);
  const brushSize = brush.sizes[activeBrushIndex] ?? 2;

  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const onSignRef = React.useRef(onSign);
  onSignRef.current = onSign;
  const onClearRef = React.useRef(onClear);
  onClearRef.current = onClear;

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
    setSheenOn(false);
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
    markHasInk(false);
  }, [markHasInk]);

  const finishClose = React.useCallback(() => {
    if (!pendingSignClear.current) return;
    pendingSignClear.current = false;
    clearInkInstant();
    // The green held through the fold; it blooms back to the field's own tone
    // once the collapsed pill has landed, so the beat never delays the fold.
    if (successRef.current) {
      successRef.current = false;
      setSucceeded(false);
      setSheenOn(false);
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
    if (isOpen) pendingSignClear.current = false;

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

  const trayWidth = useTransform([sizeP, invalidation], ([latest]: number[]) => {
    const uw = Math.min(
      latest / Math.max(0.0001, phases.widthEnd),
      1 + Math.max(0, latest - 1),
    );
    return (
      geometry.closedWidth +
      (openWidth - geometry.closedWidth) * Math.max(0, uw)
    );
  });

  const trayHeight = useTransform([sizeP, invalidation], ([latest]: number[]) => {
    const uf = Math.max(
      0,
      (latest - phases.heightStart) / Math.max(0.0001, 1 - phases.heightStart),
    );
    return geometry.closedHeight + (openHeight - geometry.closedHeight) * uf;
  });

  const trayRadius = useTransform([p, invalidation], ([latest]: number[]) =>
    lerp(geometry.radiusClosed, geometry.radiusOpen, clamp01(latest)),
  );

  // Detached: the tray keeps its bottom-centre anchor but travels to the middle
  // of the viewport as it opens, so the surface is never pinned to the pill.
  const trayWindowShift = useTransform(
    [p, trayWidth, trayHeight],
    ([latest, , latestH]: number[]) => {
      const root = rootRef.current;
      if (!detached || !root || typeof window === "undefined") {
        return { dx: 0, dy: 0 };
      }
      const rect = root.getBoundingClientRect();
      const k = clamp01(latest);
      return {
        dx: (window.innerWidth / 2 - (rect.left + rect.width / 2)) * k,
        // The tray hangs off the root's bottom edge, so a downward move is a
        // negative `bottom`.
        dy: (rect.bottom - (window.innerHeight / 2 + latestH / 2)) * k,
      };
    },
  );
  const trayLeft = useTransform(trayWindowShift, (shift) =>
    detached ? `calc(50% + ${shift.dx.toFixed(2)}px)` : undefined,
  );
  const trayBottom = useTransform(trayWindowShift, (shift) =>
    detached ? `${shift.dy.toFixed(2)}px` : undefined,
  );

  // The pad is laid out at its open size from the first frame and pinned to
  // the bottom of the tray: the growing pill's own overflow is what reveals
  // it, so the writing surface never stretches or reflows on the way in.
  const padFrameRadius = Math.max(
    0,
    Math.min(
      geometry.radiusOpen - geometry.trayPad,
      Math.min(canvasWidth, geometry.padHeight) / 2,
    ),
  );

  const signWidth = useTransform(
    [trayWidth, p, invalidation],
    ([latestW, latestP]: number[]) => {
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

  const controlsOpacity = useTransform([controlsShown, invalidation], ([latest]: number[]) =>
    clamp01(latest),
  );

  const controlsScale = useTransform([controlsShown, invalidation], ([latest]: number[]) =>
    0.72 + 0.28 * clamp01(latest),
  );

  const controlsFilter = useTransform([controlsShown, invalidation], ([latest]: number[]) =>
    `blur(${(4 * (1 - clamp01(latest))).toFixed(2)}px)`,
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
      return `blur(${((1 - visible) * crossfade.blur).toFixed(2)}px)`;
    },
  );

  const padVisibility = useTransform(p, (latest) =>
    latest <= 0.0001 ? "hidden" : "visible",
  );

  const padPointerEvents = useTransform(p, (latest) =>
    latest > 0.999 ? "auto" : "none",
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

  const layerWidth = (value: number) =>
    rowHeight +
    (OPTION_COUNT * (OPTION_SIZE + OPTION_GAP) + OPTION_GAP) * value;

  const colorLayerWidth = useTransform(
    [oc, invalidation],
    ([latest]: number[]) => layerWidth(latest),
  );
  const brushLayerWidth = useTransform(
    [ob, invalidation],
    ([latest]: number[]) => layerWidth(latest),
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

  const signOpacity = useTransform(
    [oc, ob, invalidation],
    ([latestC, latestB]: number[]) => {
      const recede = 1 - Math.max(latestC, latestB);
      return isOpen && !hasInk ? recede * 0.4 : recede;
    },
  );

  const signPointerEvents = useTransform([oc, ob], ([latestC, latestB]: number[]) =>
    Math.max(latestC, latestB) > 0.001 ? "none" : "auto",
  );

  const colorOpacity = useTransform(
    [controlsShown, ob, invalidation],
    ([latestShown, latestB]: number[]) =>
      clamp01(latestShown) * (1 - latestB),
  );

  const colorPointerEvents = useTransform(
    [p, ob],
    ([latestP, latestB]: number[]) =>
      latestP > 0.999 && latestB < 0.001 ? "auto" : "none",
  );

  const brushPointerEvents = useTransform(p, (latest) =>
    latest > 0.999 ? "auto" : "none",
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

  React.useLayoutEffect(() => {
    themeRef.current = readTheme();
  }, []);

  React.useLayoutEffect(() => {
    const ink = inkRef.current;
    const fx = fxRef.current;
    if (!ink || !fx) return;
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
    ink
      .getContext("2d", { willReadFrequently: true })
      ?.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.getContext("2d")?.clearRect(0, 0, canvasWidth, geometry.padHeight);
    redrawInk();
  }, [canvasWidth, geometry.padHeight, redrawInk]);

  React.useEffect(() => {
    if (!hasInk) return;
    const root = document.documentElement;
    const read = () => {
      const next = readTheme();
      if (next === themeRef.current) return;
      themeRef.current = next;
      redrawInk();
    };
    const observer = new MutationObserver(read);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => observer.disconnect();
  }, [hasInk, redrawInk]);

  const endStroke = React.useCallback(() => {
    const stroke = activeStrokeRef.current;
    const ink = inkRef.current;
    const pointerId = pointerIdRef.current;
    activeStrokeRef.current = null;
    pointerIdRef.current = null;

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
    if (clearingRef.current || successRef.current) return;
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
    };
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

    const ink = inkRef.current;
    const inkCtx = ink?.getContext("2d") ?? null;
    if (inkCtx) inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const alive: DustBatch[] = [];
    batchesRef.current.forEach((batch) => {
      const elapsed = now - batch.start;
      if (elapsed >= batch.duration) return;
      alive.push(batch);
      drawDust(ctx, batch, elapsed);

      // Erase the ink behind the same right-to-left front, so the stroke is
      // eaten column by column as its dust lifts rather than blinking out.
      if (inkCtx && batch.sweep > 0) {
        const front = 1 - clamp01(elapsed / batch.sweep);
        const left = w * front;
        inkCtx.clearRect(left, 0, Math.max(0, w - left), h);
      }
    });
    batchesRef.current = alive;

    if (alive.length > 0) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }

    rafRef.current = null;
    ctx.clearRect(0, 0, w, h);
    if (clearingRef.current) {
      clearingRef.current = false;
      clearInkInstant();
    }
  }, [clearInkInstant]);

  const clearSignature = () => {
    if (!hasInkRef.current || clearingRef.current || successRef.current) return;
    cue("close");
    const ink = inkRef.current;
    if (!ink) return;

    const { w, dpr } = metricsRef.current;
    const dustDuration = Math.max(1, dust.duration * slowMo);
    const particles = reducedMotion
      ? []
      : buildDust(ink, w, dpr, { ...dust, duration: dustDuration });

    announce("Signature cleared");
    onClearRef.current?.();

    if (particles.length === 0) {
      clearInkInstant();
      return;
    }

    // The ink stays painted for the wipe to eat; it is dropped from the model
    // first so nothing can repaint it behind the front.
    strokesRef.current = [];
    activeStrokeRef.current = null;
    markHasInk(false);
    clearingRef.current = true;

    const duration = particles.reduce(
      (longest, particle) =>
        Math.max(longest, particle.delay + particle.life),
      1,
    );

    batchesRef.current.push({
      particles,
      start: performance.now(),
      duration,
      sweep: dustDuration * DUST_SWEEP,
    });

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tick);
    }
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

    // The face turns green and the sheen sweeps it, but the pad starts folding
    // partway through — the collapse overlaps the beat instead of waiting for
    // the animation to finish, the way the music pill overlaps its steps.
    successRef.current = true;
    cue("success");
    setSucceeded(true);
    setSheenOn(!reducedMotion);
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
    }
    const beat = Math.max(600, label.successDuration * slowMo);
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      commitOpen(false);
    }, Math.max(240, beat * SUCCESS_COLLAPSE_AT));
  };

  const handleMainClick = () => {
    if (!isOpen) {
      cue("open");
      requestOpenChange(true);
      return;
    }
    if (!hasInkRef.current) return;
    sign();
  };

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
      (which === "color" ? colorTriggerRef : brushTriggerRef).current?.focus();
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
    setHoveredColor(null);
    changeLayer(layerRef.current === "color" ? "none" : "color");
  };

  const toggleBrushLayer = () => {
    changeLayer(layerRef.current === "brush" ? "none" : "brush");
  };

  /* ------------------------------- interaction ---------------------------- */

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
      selected.focus();
      if (document.activeElement !== selected) {
        retry = requestAnimationFrame(() => selected.focus());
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
      if (event.key !== "Escape") return;
      if (layerRef.current !== "none") {
        const which = layerRef.current;
        event.preventDefault();
        changeLayer("none");
        (which === "color" ? colorTriggerRef : brushTriggerRef).current?.focus();
        return;
      }
      event.preventDefault();
      requestOpenChange(false);
      signRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, changeLayer, requestOpenChange]);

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

      if (!root.contains(target)) requestOpenChange(false);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [isOpen, changeLayer, requestOpenChange]);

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
      ? label.sign
      : label.start;
  const labelDuration = Math.max(1, Math.round(label.duration * slowMo));
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const colorLayerId = `sp-color-layer-${uid}`;
  const brushLayerId = `sp-brush-layer-${uid}`;

  const optionEntrance = (isLayerOpen: boolean, distance: number) => {
    if (!isLayerOpen) {
      return {
        initial: false as const,
        animate: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
        transition: { duration: 0 },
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
          className="pointer-events-none fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--lib-ink)_14%,transparent)]"
          style={{ opacity: p }}
        />
      ) : null}

      <motion.div
        className={cn(
          "absolute bottom-0 left-1/2 overflow-hidden bg-neutral-200 dark:bg-[var(--lib-tray)]",
          detached && "z-50",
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
          className="absolute overflow-hidden bg-[var(--lib-field)] shadow-[inset_0_1px_rgb(0_0_0_/_4%)]"
          style={{
            left: geometry.trayPad,
            bottom: geometry.trayPad + geometry.gap + rowHeight,
            width: canvasWidth,
            height: geometry.padHeight,
            borderRadius: padFrameRadius,
            visibility: padVisibility,
            pointerEvents: padPointerEvents,
          }}
        >
          <motion.div
            className="absolute inset-0"
            style={{
              opacity: contentOpacity,
              filter: padContentBlur,
            }}
          >
            <canvas
              ref={inkRef}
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
              ref={fxRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
          </motion.div>

          <Button
            aria-disabled={!hasInk || succeeded}
            onClick={clearSignature}
            className={cn(
              "absolute right-2.5 top-2.5 z-10 flex h-7 cursor-pointer items-center rounded-full bg-[var(--lib-tray)] px-3 text-[12px] font-medium leading-none text-[var(--lib-muted)]",
              CONTROL_EDGE,
              "before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-['']",
              FOCUS_RING,
            )}
            render={<motion.button style={{ opacity: contentOpacity, filter: padContentBlur }} />}
          >
            <span className={hasInk && !succeeded ? undefined : "opacity-45"}>
              Clear
            </span>
          </Button>
        </motion.div>

        <Button
          ref={signRef}
          aria-label={labelValue}
          aria-disabled={isOpen && !hasInk}
          onClick={handleMainClick}
          className={cn(
            "absolute flex items-center justify-center overflow-hidden text-[15px] font-medium text-[var(--lib-ink)]",
            "transition-colors duration-[240ms] ease-out motion-reduce:transition-none",
            succeeded
              ? "bg-[var(--sp-success)]"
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
            pointerEvents: signPointerEvents,
          }} />}
        >
          {/* The button itself changes colour: green on success, the field's
              own tone on the way back, both over the same crossfade. */}
          {succeeded && sheenOn ? (
            <Sheen
              onDone={() => setSheenOn(false)}
              slowMo={slowMo}
              delay={reducedMotion ? 0 : 0.16}
            />
          ) : null}

          <span className="relative z-10 grid place-items-center">
            {/* One Scritto for the whole label: the success word is a value
                change, not a second face, so it is written in by the same
                letter animation as "Sign" and "Start signing". Only the ink
                crossfades, over the success wash. */}
            <motion.span
              className={cn(
                "col-start-1 row-start-1 whitespace-nowrap transition-colors duration-[240ms] ease-out motion-reduce:transition-none",
                succeeded && "text-[var(--sp-success-ink)]",
              )}
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, filter: "blur(6px)" }
              }
              animate={{ opacity: 1, filter: "blur(0px)" }}
              transition={reducedMotion ? { duration: 0.12 } : FACE_IN}
            >
              <Scritto
                value={labelValue}
                trend={
                  label.directional ? (isOpen || succeeded ? 1 : -1) : undefined
                }
                transition={{ duration: labelDuration }}
              />
            </motion.span>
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
            pointerEvents: colorPointerEvents,
          }}
        >
          <motion.div
            id={colorLayerId}
            ref={colorLayerRef}
            inert={layer !== "color"}
            className="absolute right-0 top-0 h-full overflow-hidden rounded-full bg-[var(--lib-field)]"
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
              onPointerLeave={() => setHoveredColor(null)}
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
                    // Enter picks and closes, as it did when these were plain buttons.
                    onKeyDown={(event) => {
                      if (event.key === "Enter") pickColor(id);
                    }}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setHoveredColor(id);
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
                      {(hoveredColor ?? colorId) === id && (
                        // The ring belongs to the swatch it marks: it appears
                        // there with a short jitter instead of sliding across
                        // from the previous swatch.
                        <motion.span
                          aria-hidden
                          className={SWATCH_RING}
                          initial={reducedMotion ? false : { opacity: 0, scale: 0.84 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : {
                                  default: {
                                    type: "spring",
                                    stiffness: 900,
                                    damping: 18,
                                    mass: 0.45,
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
            pointerEvents: brushPointerEvents,
          }}
        >
          <motion.div
            id={brushLayerId}
            ref={brushLayerRef}
            inert={layer !== "brush"}
            className="absolute right-0 top-0 h-full overflow-hidden rounded-full bg-[var(--lib-field)]"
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

