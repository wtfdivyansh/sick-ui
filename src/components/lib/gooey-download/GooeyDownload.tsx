"use client";

import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionStyle,
  type MotionValue,
  type Transition,
} from "framer-motion";
import Scritto from "@scritto/react";
import { box, melt, outline } from "../shared/liquid";
import { ScrittoLine } from "../shared/scritto-line";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { cn } from "../../../lib/utils";
import { Button } from "@ui-sdk/react/button";

/* -------------------------------------------------------------------------------------------------
 * Public types
 * -----------------------------------------------------------------------------------------------*/

export type GooeyDownloadPhase =
  | "idle"
  | "expanding"
  | "downloading"
  | "completing"
  | "done"
  | "collapsing";

/** The three states a controlled instance listens to. */
export type GooeyDownloadStatus = "idle" | "downloading" | "done";

export type GooeyDownloadVariant = "filled" | "outlined";
export type GooeyDownloadProfile = "steady" | "easeOut" | "stuttery";

export type GooeyDownloadLabels = {
  idle?: string;
  downloading?: string;
  done?: string;
};

export type GooeyDownloadHandle = {
  /** Start an uncontrolled download. No-op unless idle. */
  start: () => void;
  /** Cancel the current download and retract the trays. */
  cancel: () => void;
  /** Reset and immediately start again. */
  replay: () => void;
};

export type GooeyDownloadProps = {
  /** Controlled mode: drive the visual state from outside. */
  status?: GooeyDownloadStatus;
  /** Controlled mode: 0..1. Ignored while `status` is omitted. */
  progress?: number;
  onStart?: () => void;
  onCancel?: () => void;
  onComplete?: () => void;
  labels?: GooeyDownloadLabels;
  className?: string;

  /* Motion */
  trayStiffness?: number;
  trayDamping?: number;
  trayMass?: number;
  /** How long the check stays on screen before collapsing, in seconds. */
  doneHold?: number;

  /* Label animation */
  /** Spring stiffness for the label roll. */
  labelStiffness?: number;
  labelDamping?: number;
  labelMass?: number;

  /* Gooey */
  /** How far the liquid reaches to join two surfaces, in px on a 48px pill. */
  melt?: number;
  /** Half the thickness of the neck while it is whole, in px on a 48px pill. */
  neck?: number;
  /** How much of the neck stays while the drop is out, 0..1. 0 lets it snap off. */
  tether?: number;
  /** How much moving liquid stretches and sloshes. 0 keeps every shape rigid. */
  wobble?: number;
  variant?: GooeyDownloadVariant;
  borderWidth?: number;

  /* Download */
  /** Demo download duration, in seconds. */
  simulatedDuration?: number;
  profile?: GooeyDownloadProfile;
  showPercentage?: boolean;

  /* Look */
  /** Horizontal space on either side of the label. The pill width follows the label. */
  pillPadding?: number;
  height?: number;
  trayGap?: number;
  ringStrokeWidth?: number;
  labelSize?: number;
  successAccent?: boolean;
};

export const GOOEY_DOWNLOAD_DEFAULTS = {
  labels: { idle: "Save", downloading: "Saving", done: "Saved" },
  trayStiffness: 340,
  trayDamping: 21,
  trayMass: 0.9,
  doneHold: 1.2,
  labelStiffness: 380,
  labelDamping: 20,
  labelMass: 1,
  melt: 18,
  neck: 11,
  tether: 0.85,
  wobble: 1,
  variant: "filled" as GooeyDownloadVariant,
  borderWidth: 2,
  simulatedDuration: 6,
  profile: "steady" as GooeyDownloadProfile,
  showPercentage: false,
  pillPadding: 48,
  height: 56,
  trayGap: 10,
  ringStrokeWidth: 3,
  labelSize: 16,
  successAccent: false,
};

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const WIDTH_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 26,
  mass: 0.9,
};

// Scritto takes a per-glyph duration, so the label's spring is read as its natural period.
function labelRollDuration(stiffness: number, mass: number) {
  const omega = Math.sqrt(Math.max(1, stiffness) / Math.max(0.05, mass));
  return Math.round(Math.min(700, Math.max(180, (1000 / omega) * 6)));
}

type LabelKey = "idle" | "downloading" | "done";

type ProfilePoint = [time: number, value: number];

const STUTTER_KEYS: ProfilePoint[] = [
  [0, 0],
  [0.07, 0.035],
  [0.2, 0.035],
  [0.32, 0.24],
  [0.46, 0.28],
  [0.56, 0.28],
  [0.7, 0.6],
  [0.82, 0.64],
  [0.9, 0.64],
  [1, 1],
];

function smoothstep(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function profileValue(profile: GooeyDownloadProfile, t: number) {
  const time = clamp01(t);

  if (profile === "easeOut") {
    return 1 - Math.pow(1 - time, 2.4);
  }

  if (profile === "stuttery") {
    for (let index = 1; index < STUTTER_KEYS.length; index += 1) {
      const [toTime, toValue] = STUTTER_KEYS[index];
      const [fromTime, fromValue] = STUTTER_KEYS[index - 1];
      if (time <= toTime) {
        const local = (time - fromTime) / Math.max(0.0001, toTime - fromTime);
        return fromValue + (toValue - fromValue) * smoothstep(local);
      }
    }
    return 1;
  }

  return time;
}

type AnimControl = ReturnType<typeof animate>;

/* -------------------------------------------------------------------------------------------------
 * Liquid
 * -----------------------------------------------------------------------------------------------*/

type ShapeMotion = MotionValue<number> | number;

/** How big the drop is while it hides in the pill, as a share of its full size. */
const SEED = 0.7;

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

type LiquidProps = {
  pillWidth: MotionValue<number>;
  /** 0 hides the drop in the pill, 1 parks it beside the pill. */
  ext: MotionValue<number>;
  grow: MotionValue<number>;
  /** 1 is a whole neck, 0 a broken one. */
  neck: MotionValue<number>;
  /** Px the pill's end is pushed out by the drop leaving or landing. */
  slosh: MotionValue<number>;
  diameter: number;
  trayGap: number;
  goo: { melt: number; neck: number; wobble: number };
  border: number;
  fill: string;
  stroke: string;
  still: boolean;
  stillOpacity: MotionValue<number>;
};

/** The pill, the drop and the neck between them, drawn as one crisp outline. */
function Liquid({
  pillWidth,
  ext,
  grow,
  neck,
  slosh,
  diameter,
  trayGap,
  goo,
  border,
  fill,
  stroke,
  still,
  stillOpacity,
}: LiquidProps) {
  const d = useTransform(() => {
    const half = diameter / 2;
    // Melt and neck are sized for a 48px pill and follow its height.
    const size = diameter / 48;
    const melting = goo.melt * size;
    const waistline = goo.neck * size;
    const out = still ? 0 : ext.get();
    const whole = neck.get();
    const push = still ? 0 : slosh.get() * goo.wobble;
    const width = pillWidth.get();
    const end = width + push;
    // Pushed longer it gets a little thinner, so it reads as the same amount of liquid.
    const tall = half - Math.max(-1.5, Math.min(1.5, push * 0.14));

    const dropX = width - half + (diameter + trayGap) * out;
    const r = half * mix(SEED, 1, grow.get());
    // Speed stretches the drop along its path.
    const stretch = 1 + Math.min(0.16, Math.abs(ext.getVelocity()) * 0.014) * goo.wobble;
    const rx = r * stretch;
    const ry = r / stretch;

    const wet = clamp01(out * 6);
    const reach = Math.max(0.01, melting * wet);
    // The two faces only cling while the neck holds, so the parked drop is fully round.
    const cling = Math.max(0.01, melting * 0.6 * wet * clamp01(whole * 1.4));
    const thick = mix(-melting, waistline, whole);
    // It thins fastest in the middle: an hourglass, then two tips that draw back.
    const pinch = waistline * 3 * whole * (1 - whole);
    const from = end - half * 0.5;
    const to = dropX - r * 0.25;
    const span = Math.max(1, to - from);

    const field = (x: number, y: number) => {
      const cy = y - half;
      let at = box(x - end / 2, cy, end / 2, tall, tall, 2);
      if (wet > 0) {
        const scale = Math.hypot((x - dropX) / rx, cy / ry);
        at = melt(at, (scale - 1) * Math.min(rx, ry), cling);
        if (to > from) {
          const t = clamp01((x - from) / span);
          const waist = thick - pinch * Math.sin(Math.PI * t) ** 2;
          at = melt(at, Math.hypot(Math.max(from - x, 0, x - to), cy) - waist, reach);
        }
      }
      return at + border / 2;
    };

    return outline(
      field,
      -6,
      -6,
      Math.max(end, wet > 0 ? dropX + rx : 0) + 6,
      diameter + 6,
    );
  });
  const restX = useTransform(pillWidth, (width) => width + trayGap + diameter / 2);
  const paint = {
    fill,
    stroke: border > 0 ? stroke : "none",
    strokeWidth: border,
    style: { transition: "fill 280ms ease" },
  };

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 size-px overflow-visible"
    >
      <motion.path d={d} {...paint} />
      {still && (
        <motion.circle
          cx={restX}
          cy={diameter / 2}
          r={(diameter - border) / 2}
          {...paint}
          style={{ ...paint.style, opacity: stillOpacity }}
        />
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Progress ring + check
 * -----------------------------------------------------------------------------------------------*/

type ProgressRingProps = {
  diameter: number;
  progress: MotionValue<number>;
  strokeWidth: number;
  ink: string;
  track: string;
  showPercentage: boolean;
  percentage: number;
  showCheck: boolean;
  reducedMotion: boolean;
};

function ProgressRing({
  diameter,
  progress,
  strokeWidth,
  ink,
  track,
  showPercentage,
  percentage,
  showCheck,
  reducedMotion,
}: ProgressRingProps) {
  const center = diameter / 2;
  const radius = diameter * 0.28;
  const dashOffset = useTransform(progress, (value) => 1 - clamp01(value));
  // A round cap still draws a dot at zero.
  const arcOpacity = useTransform(progress, (value) => (value > 0.002 ? 1 : 0));

  // The ring and the tick are two glyphs, not one shape: the completion is a
  // plain crossfade between them.
  const checkPath = React.useMemo(
    () =>
      [
        `M ${diameter * 0.365} ${diameter * 0.53}`,
        `L ${diameter * 0.455} ${diameter * 0.62}`,
        `L ${diameter * 0.645} ${diameter * 0.4}`,
      ].join(" "),
    [diameter],
  );

  // The ring hands over to the tick as two glyphs in the same ink: a scale,
  // blur and opacity crossfade on a bounceless 0.4s spring. popLayout takes
  // the outgoing glyph out of the flow so both can hold the same box while
  // they overlap.
  const glyphTransition: Transition = reducedMotion
    ? { duration: 0.18, ease: "easeOut" }
    : { type: "spring", bounce: 0, duration: 0.4 };
  const glyphShown = reducedMotion
    ? { opacity: 1 }
    : { opacity: 1, scale: 1, filter: "blur(0px)" };
  const glyphHidden = reducedMotion
    ? { opacity: 0 }
    : { opacity: 0, scale: 0.84, filter: "blur(4px)" };

  return (
    <div className="absolute inset-0">
      <AnimatePresence mode="popLayout" initial={false}>
        {!showCheck && (
      <motion.div
        key="ring"
        className="absolute inset-0"
        initial={glyphHidden}
        animate={glyphShown}
        exit={glyphHidden}
        transition={glyphTransition}
      >
        <svg
          aria-hidden="true"
          width={diameter}
          height={diameter}
          viewBox={`0 0 ${diameter} ${diameter}`}
          className="absolute inset-0 overflow-visible"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            style={{ stroke: track }}
          />
          <motion.circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            pathLength={1}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray="1 1"
            transform={`rotate(-90 ${center} ${center})`}
            style={{ stroke: ink, strokeDashoffset: dashOffset, opacity: arcOpacity }}
          />
        </svg>
        {showPercentage ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center font-medium tabular-nums"
            style={{
              color: ink,
              fontSize: Math.max(9, Math.round(diameter * 0.17)),
              lineHeight: 1,
            }}
          >
            <Scritto value={`${percentage}%`} trend={1} transition={{ duration: 240 }} bounce={false} edgeFade="never" />
          </span>
        ) : null}
      </motion.div>
        )}

        {showCheck && (
      <motion.div
        key="check"
        className="absolute inset-0"
        initial={glyphHidden}
        animate={glyphShown}
        exit={glyphHidden}
        transition={glyphTransition}
      >
        <svg
          aria-hidden="true"
          width={diameter}
          height={diameter}
          viewBox={`0 0 ${diameter} ${diameter}`}
          className="absolute inset-0 overflow-visible"
        >
          <path
            d={checkPath}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: ink }}
          />
        </svg>
      </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Label swap
 * -----------------------------------------------------------------------------------------------*/

const LabelSwap = React.memo(function LabelSwap({
  label,
  trend,
  stiffness,
  damping,
  mass,
  reducedMotion,
}: {
  label: string;
  trend: 1 | -1;
  stiffness: number;
  damping: number;
  mass: number;
  reducedMotion: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="relative block h-full w-full overflow-hidden"
    >
      <span className="absolute inset-0 flex items-center justify-center whitespace-nowrap">
        <ScrittoLine
          value={label}
          trend={trend}
          transition={{ duration: reducedMotion ? 0 : labelRollDuration(stiffness, mass) }}
          bounce={!reducedMotion && damping < 24}
        />
      </span>
    </span>
  );
});

/* -------------------------------------------------------------------------------------------------
 * Label measurement
 * -----------------------------------------------------------------------------------------------*/

function LabelMeasure({
  labels,
  labelKey,
  labelSize,
  pillPadding,
  onMeasure,
}: {
  labels: Required<GooeyDownloadLabels>;
  labelKey: LabelKey;
  labelSize: number;
  pillPadding: number;
  onMeasure: (width: number, snap?: boolean) => void;
}) {
  const refs = React.useRef<Record<LabelKey, HTMLSpanElement | null>>({
    idle: null,
    downloading: null,
    done: null,
  });
  const onMeasureRef = React.useRef(onMeasure);
  const firstMeasureRef = React.useRef(true);
  const label = labels[labelKey];

  onMeasureRef.current = onMeasure;

  // Measure before paint so the first frame is already the right width, then re-measure after
  // webfonts settle. The pill itself is never given a fixed width.
  React.useLayoutEffect(() => {
    let cancelled = false;

    const measure = (snap: boolean) => {
      if (cancelled) return;
      const textWidth = refs.current[labelKey]?.getBoundingClientRect().width ?? 0;
      const fallback = label.length * labelSize * 0.58;
      onMeasureRef.current(
        (textWidth > 0 ? textWidth : fallback) + pillPadding * 2 + 1,
        snap,
      );
    };

    measure(firstMeasureRef.current);
    firstMeasureRef.current = false;

    // A font swap can change the metrics by a few pixels. Snap that correction instead of
    // playing it as a label-change resize. When fonts are already loaded, don't schedule a
    // snap: it would resolve on the next microtask and skip the label's width animation.
    if (
      typeof document !== "undefined" &&
      document.fonts &&
      document.fonts.status !== "loaded"
    ) {
      void document.fonts.ready.then(() => measure(true));
    }

    return () => {
      cancelled = true;
    };
  }, [labelKey, label, labelSize, pillPadding]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0"
      style={{ visibility: "hidden" }}
    >
      {(Object.keys(labels) as LabelKey[]).map((key) => (
        <span
          key={key}
          ref={(node) => {
            refs.current[key] = node;
          }}
          className="block w-max whitespace-nowrap font-medium"
          style={{ fontSize: labelSize, lineHeight: 1 }}
        >
          {labels[key]}
        </span>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content layer
 * -----------------------------------------------------------------------------------------------*/

type ContentLayerProps = {
  phase: GooeyDownloadPhase;
  labels: Required<GooeyDownloadLabels>;
  labelKey: LabelKey;
  announcement: string;
  pillWidth: MotionValue<number>;
  diameter: number;
  expandedWidth: MotionValue<number>;
  labelSize: number;
  labelStiffness: number;
  labelDamping: number;
  labelMass: number;
  reducedMotion: boolean;
  ink: string;
  track: string;
  strokeWidth: number;
  x1: ShapeMotion;
  scale1: ShapeMotion;
  contentOpacity1: MotionValue<number>;
  progress: MotionValue<number>;
  percentage: number;
  showPercentage: boolean;
  showCheck: boolean;
  onPillClick: () => void;
  onPillPointerDown: () => void;
  onPillPointerUp: () => void;
};

function ContentLayer({
  phase,
  labels,
  labelKey,
  announcement,
  pillWidth,
  diameter,
  expandedWidth,
  labelSize,
  labelStiffness,
  labelDamping,
  labelMass,
  reducedMotion,
  ink,
  track,
  strokeWidth,
  x1,
  scale1,
  contentOpacity1,
  progress,
  percentage,
  showPercentage,
  showCheck,
  onPillClick,
  onPillPointerDown,
  onPillPointerUp,
}: ContentLayerProps) {
  const isIdle = phase === "idle";
  const label = labels[labelKey];

  return (
    <motion.div
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: expandedWidth, height: diameter, zIndex: 3 }}
    >
      {/* The button width follows the measured label, so the label can swap without clipping. */}
      <Button
        aria-label={label}
        aria-disabled={!isIdle}
        aria-busy={phase === "downloading" || phase === "expanding"}
        onClick={onPillClick}
        onPointerDown={onPillPointerDown}
        onPointerUp={onPillPointerUp}
        onPointerCancel={onPillPointerUp}
        onPointerLeave={onPillPointerUp}
        className="outline-2 outline-offset-4 outline-transparent focus-visible:outline-(--gd-outline) pointer-events-auto absolute left-0 top-0 rounded-full font-medium"
        render={<motion.button style={{
          width: pillWidth,
          height: diameter,
          color: ink,
          fontSize: labelSize,
          lineHeight: 1,
          cursor: isIdle ? "pointer" : "default",
          touchAction: "manipulation",
        }} />}
      >
        <LabelSwap
          label={label}
          // Saving rolls up, going back to the start rolls down.
          trend={labelKey === "idle" ? -1 : 1}
          stiffness={labelStiffness}
          damping={labelDamping}
          mass={labelMass}
          reducedMotion={reducedMotion}
        />
      </Button>

      {/* Progress / check tray content */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0"
        style={{
          width: diameter,
          height: diameter,
          x: x1,
          scale: scale1,
          opacity: contentOpacity1,
          willChange: "transform, opacity",
        }}
      >
        <ProgressRing
          diameter={diameter}
          progress={progress}
          strokeWidth={strokeWidth}
          ink={ink}
          track={track}
          showPercentage={showPercentage}
          percentage={percentage}
          showCheck={showCheck}
          reducedMotion={reducedMotion}
        />
      </motion.div>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * GooeyDownload
 * -----------------------------------------------------------------------------------------------*/

export const GooeyDownload = React.forwardRef<GooeyDownloadHandle, GooeyDownloadProps>(
  function GooeyDownload(
    {
      status,
      progress: progressProp,
      onStart,
      onCancel,
      onComplete,
      labels: labelsProp,
      className,
      trayStiffness = GOOEY_DOWNLOAD_DEFAULTS.trayStiffness,
      trayDamping = GOOEY_DOWNLOAD_DEFAULTS.trayDamping,
      trayMass = GOOEY_DOWNLOAD_DEFAULTS.trayMass,
      doneHold = GOOEY_DOWNLOAD_DEFAULTS.doneHold,
      labelStiffness = GOOEY_DOWNLOAD_DEFAULTS.labelStiffness,
      labelDamping = GOOEY_DOWNLOAD_DEFAULTS.labelDamping,
      labelMass = GOOEY_DOWNLOAD_DEFAULTS.labelMass,
      melt: meltReach = GOOEY_DOWNLOAD_DEFAULTS.melt,
      neck: neckSize = GOOEY_DOWNLOAD_DEFAULTS.neck,
      tether = GOOEY_DOWNLOAD_DEFAULTS.tether,
      wobble = GOOEY_DOWNLOAD_DEFAULTS.wobble,
      variant = GOOEY_DOWNLOAD_DEFAULTS.variant,
      borderWidth = GOOEY_DOWNLOAD_DEFAULTS.borderWidth,
      simulatedDuration = GOOEY_DOWNLOAD_DEFAULTS.simulatedDuration,
      profile = GOOEY_DOWNLOAD_DEFAULTS.profile,
      showPercentage = GOOEY_DOWNLOAD_DEFAULTS.showPercentage,
      pillPadding = GOOEY_DOWNLOAD_DEFAULTS.pillPadding,
      height = GOOEY_DOWNLOAD_DEFAULTS.height,
      trayGap = GOOEY_DOWNLOAD_DEFAULTS.trayGap,
      ringStrokeWidth = GOOEY_DOWNLOAD_DEFAULTS.ringStrokeWidth,
      labelSize = GOOEY_DOWNLOAD_DEFAULTS.labelSize,
      successAccent = GOOEY_DOWNLOAD_DEFAULTS.successAccent,
    },
    ref,
  ) {
    const reducedMotion = useReduceMotion();
    const labels: Required<GooeyDownloadLabels> = {
      ...GOOEY_DOWNLOAD_DEFAULTS.labels,
      ...labelsProp,
    };
    const isControlled = status !== undefined;

    const diameter = height;

    const [phase, setPhase] = React.useState<GooeyDownloadPhase>("idle");
    const [labelKey, setLabelKey] = React.useState<LabelKey>("idle");
    const [percentage, setPercentage] = React.useState(
      Math.round(clamp01(progressProp ?? 0) * 100),
    );
    const [announcement, setAnnouncement] = React.useState("");
    const [pressed, setPressed] = React.useState(false);

    const phaseRef = React.useRef<GooeyDownloadPhase>("idle");
    const generationRef = React.useRef(0);
    const mountedRef = React.useRef(true);
    const isControlledRef = React.useRef(isControlled);
    const reducedMotionRef = React.useRef(reducedMotion);
    const progressPropRef = React.useRef(progressProp);
    const callbacksRef = React.useRef({ onStart, onCancel, onComplete });
    const tuningRef = React.useRef({
      trayStiffness,
      trayDamping,
      trayMass,
      tether,
      doneHold,
      simulatedDuration,
      profile,
    });
    const actionsRef = React.useRef<GooeyDownloadHandle>({
      start: () => undefined,
      cancel: () => undefined,
      replay: () => undefined,
    });
    const controlledIntentRef = React.useRef<"download" | "complete">("download");
    const lastQuarterRef = React.useRef(0);
    const rafRef = React.useRef<number | null>(null);
    const timersRef = React.useRef<Set<number>>(new Set());
    const controlsRef = React.useRef<Set<AnimControl>>(new Set());

    isControlledRef.current = isControlled;
    reducedMotionRef.current = reducedMotion;
    progressPropRef.current = progressProp;
    callbacksRef.current = { onStart, onCancel, onComplete };
    tuningRef.current = {
      trayStiffness,
      trayDamping,
      trayMass,
      tether,
      doneHold,
      simulatedDuration,
      profile,
    };

    const progress = useMotionValue(clamp01(progressProp ?? 0));
    // Estimate the idle label width so the first paint is never an empty pill. LabelMeasure
    // snaps this to the exact measured width in its layout effect, before the frame paints.
    const estimatedPillWidth =
      labels.idle.length * labelSize * 0.6 + pillPadding * 2 + 1;
    const pillWidth = useMotionValue(estimatedPillWidth);
    const ext1 = useMotionValue(0);
    const grow1 = useMotionValue(0);
    const neck = useMotionValue(1);
    const slosh = useMotionValue(0);
    const [showCheck, setShowCheck] = React.useState(false);
    const hasMeasuredWidthRef = React.useRef(false);
    const widthControlRef = React.useRef<AnimControl | null>(null);

    const expandedWidth = useTransform(
      pillWidth,
      (width) => width + trayGap + diameter,
    );
    const restX1 = useTransform(pillWidth, (width) => width + trayGap);

    // Tray x is a function of both the tray's extension and the animated pill width, so the
    // trays keep their gap when the label (and therefore the pill) changes size.
    const travelX1 = useTransform(() => {
      const extended = ext1.get();
      return pillWidth.get() - diameter + (diameter + trayGap) * extended;
    });
    const contentOpacity1 = useTransform(grow1, [0.45, 0.9], [0, 1]);
    const contentScale1 = useTransform(grow1, (value) => mix(SEED, 1, value));
    // The pill makes room for the drop, so the two stay centred as a pair.
    const rootWidth = useTransform(
      () => pillWidth.get() + (diameter + trayGap) * Math.max(0, ext1.get()),
    );

    // Reduced motion: content stays at the resting tray position and only fades.
    const x1: ShapeMotion = reducedMotion ? restX1 : travelX1;
    const scale1: ShapeMotion = reducedMotion ? 1 : contentScale1;

    const handleMeasure = React.useCallback(
      (width: number, snap = false) => {
        if (snap || !hasMeasuredWidthRef.current) {
          hasMeasuredWidthRef.current = true;
          widthControlRef.current?.stop();
          pillWidth.set(width);
          return;
        }
        if (Math.abs(pillWidth.get() - width) < 0.5) return;

        widthControlRef.current?.stop();
        widthControlRef.current = animate(
          pillWidth,
          width,
          reducedMotionRef.current
            ? { duration: 0.16, ease: EASE_OUT }
            : WIDTH_SPRING,
        );
      },
      [pillWidth],
    );

    const ink =
      variant === "outlined"
        ? "var(--gd-outline, #171717)"
        : "var(--gd-content, #fafafa)";
    const track =
      variant === "outlined"
        ? "color-mix(in srgb, var(--gd-outline, #171717) 24%, transparent)"
        : "var(--gd-track, rgba(250,250,250,0.22))";
    const shapeFill = "var(--gd-fill, #171717)";
    const pageFill = "var(--gd-page, #fafafa)";
    const outlined = variant === "outlined";
    const successTint = successAccent && phase === "done";
    const tintedFill = successTint
      ? "color-mix(in srgb, var(--gd-fill, #171717) 70%, var(--gd-success, #16a34a) 30%)"
      : shapeFill;
    const tintedInnerFill = successTint
      ? "color-mix(in srgb, var(--gd-page, #fafafa) 70%, var(--gd-success, #16a34a) 30%)"
      : pageFill;

    /* ---------------------------------------------------------------- low-level helpers */

    function changePhase(next: GooeyDownloadPhase) {
      // Starting and finishing sound; the stretch in between stays quiet.
      if (next === "expanding" && phaseRef.current === "idle") cue("loading");
      else if (next === "done" && phaseRef.current !== "done") cue("success");
      phaseRef.current = next;
      setPhase(next);
    }

    function isCurrent(generation: number) {
      return mountedRef.current && generation === generationRef.current;
    }

    function stopSimulation() {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }

    function sleep(milliseconds: number) {
      return new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => {
          timersRef.current.delete(timer);
          resolve();
        }, milliseconds);
        timersRef.current.add(timer);
      });
    }

    function runAnim(
      value: MotionValue<number>,
      target: number | number[],
      transition: Transition,
    ) {
      const controls = animate(value, target, transition);
      controlsRef.current.add(controls);
      void Promise.resolve(controls)
        .catch(() => undefined)
        .then(() => controlsRef.current.delete(controls));
      return controls;
    }

    function getTrayTransition(delay: number): Transition {
      if (reducedMotionRef.current) {
        return { duration: 0.18, ease: EASE_OUT };
      }

      const tuning = tuningRef.current;
      return {
        type: "spring",
        stiffness: tuning.trayStiffness,
        damping: tuning.trayDamping,
        mass: tuning.trayMass,
        delay,
      };
    }

    function resetGlyphs() {
      progress.set(0);
      setPercentage(0);
      setShowCheck(false);
    }

    async function animateTrayOut(generation: number) {
      const reduce = reducedMotionRef.current;
      const transition = getTrayTransition(0);
      // Thrown a little harder than its spring, so it tugs on the neck before settling back.
      runAnim(ext1, 1, reduce ? transition : { ...transition, velocity: 5 });
      runAnim(grow1, 1, transition);
      if (!reduce) {
        // The neck thins as the drop pulls on it, then fills back in as the two relax. With no
        // tether it gives way instead, and the pill recoils as it lets go.
        const hold = tuningRef.current.tether;
        runAnim(neck, hold, {
          type: "spring",
          visualDuration: 0.22,
          bounce: hold > 0 ? 0.45 : 0,
          delay: 0.1,
        });
        kick(hold > 0 ? -110 : -190, 0.2);
      }
      await sleep(reduce ? 180 : 380);
      return isCurrent(generation);
    }

    /** Knocks the pill's end out (or in) and lets it ring. */
    function kick(velocity: number, delay: number) {
      runAnim(slosh, 0, {
        type: "spring",
        stiffness: 420,
        damping: 15,
        velocity,
        delay,
      });
    }

    /* ---------------------------------------------------------------- simulation */

    function startSimulation(generation: number) {
      const tuning = tuningRef.current;
      const durationMs = Math.max(0.2, tuning.simulatedDuration) * 1000;
      const startedAt = performance.now();

      const tick = (now: number) => {
        if (!isCurrent(generation)) return;

        const t = Math.min(1, (now - startedAt) / durationMs);
        progress.set(profileValue(tuning.profile, t));

        if (t >= 1) {
          progress.set(1);
          rafRef.current = null;
          void runFinish(generation);
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    }

    /* ---------------------------------------------------------------- flows */

    async function beginControlled() {
      if (isControlledRef.current !== true || phaseRef.current !== "idle") return;

      const generation = ++generationRef.current;
      stopSimulation();
      resetGlyphs();
      setAnnouncement("Saving started");
      changePhase("expanding");
      setLabelKey("downloading");

      const finished = await animateTrayOut(generation);
      if (!finished || isControlledRef.current !== true) return;

      changePhase("downloading");

      // resetGlyphs cleared the motion value while the trays expanded; restore the controlled
      // value so a progress that arrived during mounting is not lost.
      const nextProgress = clamp01(progressPropRef.current ?? 0);
      if (nextProgress > 0) progress.set(nextProgress);

      if (controlledIntentRef.current === "complete" || nextProgress >= 1) {
        await runFinish(generation);
      }
    }

    function startUncontrolled() {
      if (isControlledRef.current || phaseRef.current !== "idle") return;

      const generation = ++generationRef.current;
      stopSimulation();
      resetGlyphs();
      setAnnouncement("Saving started");
      lastQuarterRef.current = 0;
      changePhase("expanding");
      setLabelKey("downloading");
      callbacksRef.current.onStart?.();

      void (async () => {
        const finished = await animateTrayOut(generation);
        if (!finished || isControlledRef.current) return;

        changePhase("downloading");
        startSimulation(generation);
      })();
    }

    async function runFinish(generation: number) {
      if (!isCurrent(generation) || phaseRef.current !== "downloading") return;

      stopSimulation();
      changePhase("completing");
      setLabelKey("done");
      progress.set(1);

      const reduce = reducedMotionRef.current;
      await sleep(reduce ? 40 : 170);
      if (!isCurrent(generation)) return;

      // The ring hands over to the tick: scale, blur and opacity crossfade on
      // a bounceless 0.4s spring, so the tick settles in rather than snapping.
      setShowCheck(true);
      // The drop swells as the tick lands.
      if (!reduce) {
        runAnim(grow1, 1, { type: "spring", stiffness: 420, damping: 16, velocity: 5 });
      }
      await sleep(reduce ? 180 : 400);

      if (!isCurrent(generation)) return;

      changePhase("done");
      setAnnouncement("Saved");
      callbacksRef.current.onComplete?.();

      if (isControlledRef.current) return;

      await sleep(Math.max(0, tuningRef.current.doneHold) * 1000);
      if (!isCurrent(generation)) return;
      await runCollapse("done");
    }

    async function runCollapse(reason: "cancel" | "done" | "external") {
      const previous = phaseRef.current;
      if (previous === "idle" || previous === "collapsing") return;

      const generation = ++generationRef.current;
      stopSimulation();
      changePhase("collapsing");

      if (reason === "cancel") {
        progress.set(0);
        setPercentage(0);
        lastQuarterRef.current = 0;
        setAnnouncement("Save cancelled");
        callbacksRef.current.onCancel?.();
      }

      setLabelKey("idle");
      const reduce = reducedMotionRef.current;
      if (reduce) {
        runAnim(ext1, 0, getTrayTransition(0));
        runAnim(grow1, 0, getTrayTransition(0));
      } else {
        // The neck reaches across first, then the drop rides it home and the pill takes the knock.
        runAnim(neck, 1, { type: "spring", visualDuration: 0.12, bounce: 0 });
        runAnim(ext1, 0, getTrayTransition(0.05));
        runAnim(grow1, 0, getTrayTransition(0.05));
        kick(260, 0.15);
      }
      await sleep(reduce ? 180 : 340);

      if (!isCurrent(generation)) return;

      resetGlyphs();
      changePhase("idle");
    }

    function cancel() {
      if (isControlledRef.current) return;
      void runCollapse("cancel");
    }

    function replay() {
      if (isControlledRef.current) return;

      generationRef.current += 1;
      stopSimulation();
      controlsRef.current.forEach((control) => control.stop());
      controlsRef.current.clear();
      ext1.stop();
      grow1.stop();
      neck.stop();
      slosh.stop();
      // Jumped, not set: a set would read as a burst of speed and throw the next start.
      ext1.jump(0);
      grow1.jump(0);
      neck.jump(1);
      slosh.jump(0);
      resetGlyphs();
      setPressed(false);
      setAnnouncement("");
      setLabelKey("idle");
      changePhase("idle");
      startUncontrolled();
    }

    function handlePillClick() {
      setPressed(false);
      if (phaseRef.current !== "idle") return;

      if (isControlledRef.current) {
        callbacksRef.current.onStart?.();
        return;
      }

      startUncontrolled();
    }

    function handlePillDown() {
      if (phaseRef.current === "idle") setPressed(true);
    }

    function handlePillUp() {
      setPressed(false);
    }

    actionsRef.current = {
      start: startUncontrolled,
      cancel,
      replay,
    };

    /* ---------------------------------------------------------------- paint + effects */

    useMotionValueEvent(progress, "change", (value) => {
      // Scritto rolls each value, so the readout advances in 5% steps that finish before the next.
      const next = Math.round(clamp01(value) * 20) * 5;
      setPercentage((current) => (current === next ? current : next));

      if (phaseRef.current !== "downloading") return;

      const quarter = Math.floor(clamp01(value) * 4) * 25;
      if (quarter >= 25 && quarter <= 75 && quarter !== lastQuarterRef.current) {
        lastQuarterRef.current = quarter;
        setAnnouncement(`Saving, ${quarter}%`);
      }
    });

    // Controlled progress is mirrored into the motion value used by the ring.
    React.useEffect(() => {
      if (!isControlled) return;
      const next = clamp01(progressProp ?? 0);
      progress.set(next);

      if (next >= 1 && phaseRef.current === "downloading") {
        void runFinish(generationRef.current);
      }
      // runFinish is intentionally read from the current render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [progressProp, isControlled, progress]);

    // Controlled status drives expansion, completion and collapse.
    React.useEffect(() => {
      if (!isControlled) return;

      if (status === "idle") {
        controlledIntentRef.current = "download";
        if (phaseRef.current !== "idle") void runCollapse("external");
        return;
      }

      if (status === "downloading") {
        controlledIntentRef.current = "download";
        if (phaseRef.current === "idle") void beginControlled();
        return;
      }

      controlledIntentRef.current = "complete";
      if (phaseRef.current === "idle") {
        void beginControlled();
      } else if (phaseRef.current === "downloading") {
        void runFinish(generationRef.current);
      }
      // If we are still expanding, beginControlled reads the updated intent when it lands.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status, isControlled]);

    React.useImperativeHandle(
      ref,
      () => ({
        start: () => actionsRef.current.start(),
        cancel: () => actionsRef.current.cancel(),
        replay: () => actionsRef.current.replay(),
      }),
      [],
    );

    React.useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        stopSimulation();
        controlsRef.current.forEach((control) => control.stop());
        controlsRef.current.clear();
        widthControlRef.current?.stop();
        timersRef.current.forEach((timer) => window.clearTimeout(timer));
        timersRef.current.clear();
      };
    }, []);

    return (
      <motion.div
        data-gooey-download=""
        data-phase={phase}
        className={cn("relative inline-block select-none align-middle", className)}
        style={
          {
            width: reducedMotion ? pillWidth : rootWidth,
            height: diameter,
            "--gd-ink": ink,
            "--gd-track-now": track,
          } as MotionStyle
        }
        animate={{ scale: pressed && !reducedMotion ? 0.97 : 1 }}
        transition={{ type: "spring", stiffness: 560, damping: 30 }}
      >
        <LabelMeasure
          labels={labels}
          labelKey={labelKey}
          labelSize={labelSize}
          pillPadding={pillPadding}
          onMeasure={handleMeasure}
        />

        <Liquid
          pillWidth={pillWidth}
          ext={ext1}
          grow={grow1}
          neck={neck}
          slosh={slosh}
          diameter={diameter}
          trayGap={trayGap}
          goo={{ melt: meltReach, neck: neckSize, wobble }}
          border={outlined ? borderWidth : 0}
          fill={outlined ? tintedInnerFill : tintedFill}
          stroke="var(--gd-outline, #171717)"
          still={reducedMotion}
          stillOpacity={contentOpacity1}
        />

        <ContentLayer
          phase={phase}
          labels={labels}
          labelKey={labelKey}
          announcement={announcement}
          pillWidth={pillWidth}
          diameter={diameter}
          expandedWidth={expandedWidth}
          labelSize={labelSize}
          labelStiffness={labelStiffness}
          labelDamping={labelDamping}
          labelMass={labelMass}
          reducedMotion={reducedMotion}
          ink={ink}
          track={track}
          strokeWidth={ringStrokeWidth}
          x1={x1}
          scale1={scale1}
          contentOpacity1={contentOpacity1}
          progress={progress}
          percentage={percentage}
          showPercentage={showPercentage}
          showCheck={showCheck}
          onPillClick={handlePillClick}
          onPillPointerDown={handlePillDown}
          onPillPointerUp={handlePillUp}
        />
      </motion.div>
    );
  },
);

GooeyDownload.displayName = "GooeyDownload";
