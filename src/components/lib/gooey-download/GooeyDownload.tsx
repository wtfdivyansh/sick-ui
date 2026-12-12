"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionStyle,
  type MotionValue,
  type Transition,
} from "framer-motion";
import Scritto from "@scritto/react";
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
  blur?: number;
  contrast?: number;
  offset?: number;
  keepFilterAlwaysOn?: boolean;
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
  trayStiffness: 300,
  trayDamping: 24,
  trayMass: 0.9,
  doneHold: 1.2,
  labelStiffness: 500,
  labelDamping: 30,
  labelMass: 1,
  blur: 8,
  contrast: 20,
  offset: -9,
  keepFilterAlwaysOn: true,
  variant: "filled" as GooeyDownloadVariant,
  borderWidth: 2,
  simulatedDuration: 6,
  profile: "steady" as GooeyDownloadProfile,
  showPercentage: false,
  pillPadding: 48,
  height: 56,
  trayGap: 12,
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
  stiffness: 340,
  damping: 36,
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
 * Filter defs
 * -----------------------------------------------------------------------------------------------*/

function GooeyFilterDefs({
  id,
  blur,
  contrast,
  offset,
}: {
  id: string;
  blur: number;
  contrast: number;
  offset: number;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute"
      width="0"
      height="0"
      style={{ overflow: "hidden" }}
    >
      <defs>
        <filter
          id={id}
          x="-60%"
          y="-60%"
          width="220%"
          height="220%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${contrast} ${offset}`}
            result="goo"
          />
          {/* Keep the source shapes crisp while the filtered neck fills the gaps. */}
          <feComposite in="SourceGraphic" in2="goo" operator="atop" result="crisp" />
        </filter>
      </defs>
    </svg>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shapes layer
 * -----------------------------------------------------------------------------------------------*/

type ShapeMotion = MotionValue<number> | number;

function TrayBlob({
  diameter,
  inset,
  fill,
  x,
  scale,
  opacity,
}: {
  diameter: number;
  inset: number;
  fill: string;
  x: ShapeMotion;
  scale: ShapeMotion;
  opacity: ShapeMotion;
}) {
  return (
    <motion.div
      className="absolute left-0 top-0"
      style={{
        width: diameter,
        height: diameter,
        x,
        scale,
        opacity,
        willChange: "transform, opacity",
      }}
    >
      <div
        className="absolute rounded-full"
        style={{
          left: inset,
          top: inset,
          width: diameter - inset * 2,
          height: diameter - inset * 2,
          background: fill,
          transition: "background-color 280ms ease",
        }}
      />
    </motion.div>
  );
}

type ShapesLayerProps = {
  filterId: string;
  filterOn: boolean;
  expandedWidth: MotionValue<number>;
  pillWidth: MotionValue<number>;
  diameter: number;
  inset: number;
  pad: number;
  pillFill: string;
  tray1Fill: string;
  x1: ShapeMotion;
  scale1: ShapeMotion;
  opacity1: ShapeMotion;
};

/**
 * A solid-only copy of the pill and both trays. Everything in here is meant to live behind the
 * SVG filter; the content layer above stays crisp.
 */
function ShapesLayer({
  filterId,
  filterOn,
  expandedWidth,
  pillWidth,
  diameter,
  inset,
  pad,
  pillFill,
  tray1Fill,
  x1,
  scale1,
  opacity1,
}: ShapesLayerProps) {
  const layerWidth = useTransform(expandedWidth, (width) => width + pad * 2);
  const innerPillWidth = useTransform(pillWidth, (width) =>
    Math.max(0, width - inset * 2),
  );

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{
        left: -pad,
        top: -pad,
        width: layerWidth,
        height: diameter + pad * 2,
        zIndex: inset > 0 ? 1 : 0,
        filter: filterOn ? `url(#${filterId})` : undefined,
        willChange: filterOn ? "filter" : undefined,
      }}
    >
      <motion.div
        className="absolute"
        style={{ left: pad, top: pad, width: expandedWidth, height: diameter }}
      >
        <motion.div
          className="absolute rounded-full"
          style={{
            left: inset,
            top: inset,
            width: innerPillWidth,
            height: diameter - inset * 2,
            background: pillFill,
            transition: "background-color 280ms ease",
          }}
        />
        <TrayBlob
          diameter={diameter}
          inset={inset}
          fill={tray1Fill}
          x={x1}
          scale={scale1}
          opacity={opacity1}
        />
      </motion.div>
    </motion.div>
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
            style={{ stroke: ink, strokeDashoffset: dashOffset }}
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
            <Scritto value={`${percentage}%`} trend={1} transition={{ duration: 140 }} />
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
  stiffness,
  damping,
  mass,
  reducedMotion,
}: {
  label: string;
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
        <Scritto
          value={label}
          trend={1}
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
      blur = GOOEY_DOWNLOAD_DEFAULTS.blur,
      contrast = GOOEY_DOWNLOAD_DEFAULTS.contrast,
      offset = GOOEY_DOWNLOAD_DEFAULTS.offset,
      keepFilterAlwaysOn = GOOEY_DOWNLOAD_DEFAULTS.keepFilterAlwaysOn,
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
    const reducedMotion = useReducedMotion() ?? false;
    const labels: Required<GooeyDownloadLabels> = {
      ...GOOEY_DOWNLOAD_DEFAULTS.labels,
      ...labelsProp,
    };
    const isControlled = status !== undefined;

    const diameter = height;
    const filterPad = Math.max(16, blur * 3);
    const filterId = `gooey-download-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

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
    const contentOpacity1 = useTransform(grow1, [0.35, 0.9], [0, 1]);

    // Reduced motion: content stays at the resting tray position and only fades.
    const x1: ShapeMotion = reducedMotion ? restX1 : travelX1;
    const scale1: ShapeMotion = reducedMotion ? 1 : grow1;
    const shapeOpacity1: ShapeMotion = reducedMotion ? contentOpacity1 : 1;
    const filterOn =
      !reducedMotion && (keepFilterAlwaysOn || phase !== "idle");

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
    const outlineFill = "var(--gd-outline, #171717)";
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

    async function settle(controls: AnimControl | AnimControl[]) {
      const list = Array.isArray(controls) ? controls : [controls];
      await Promise.all(list.map((control) => Promise.resolve(control).catch(() => undefined)));
    }

    function getTrayTransition(softer: boolean, delay: number): Transition {
      if (reducedMotionRef.current) {
        return { duration: 0.18, ease: EASE_OUT };
      }

      const tuning = tuningRef.current;
      return {
        type: "spring",
        stiffness: softer ? tuning.trayStiffness * 0.8 : tuning.trayStiffness,
        damping: softer ? tuning.trayDamping * 1.06 : tuning.trayDamping,
        mass: tuning.trayMass,
        delay: Math.max(0, delay),
      };
    }

    function resetGlyphs() {
      progress.set(0);
      setPercentage(0);
      setShowCheck(false);
    }

    async function animateTrayOut(generation: number) {
      const transition = getTrayTransition(false, 0);
      await settle([runAnim(ext1, 1, transition), runAnim(grow1, 1, transition)]);
      return isCurrent(generation);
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

      const trayTransition = getTrayTransition(false, 0);
      await settle([
        runAnim(ext1, 0, trayTransition),
        runAnim(grow1, 0, trayTransition),
      ]);

      if (!isCurrent(generation)) return;

      resetGlyphs();
      ext1.set(0);
      grow1.set(0);
      setLabelKey("idle");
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
      ext1.set(0);
      grow1.set(0);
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
            width: pillWidth,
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

        <GooeyFilterDefs
          id={filterId}
          blur={blur}
          contrast={contrast}
          offset={offset}
        />

        {variant === "filled" ? (
          <ShapesLayer
            filterId={filterId}
            filterOn={filterOn}
            expandedWidth={expandedWidth}
            pillWidth={pillWidth}
            diameter={diameter}
            inset={0}
            pad={filterPad}
            pillFill={shapeFill}
            tray1Fill={tintedFill}
            x1={x1}
            scale1={scale1}
            opacity1={shapeOpacity1}
          />
        ) : (
          <>
            <ShapesLayer
              filterId={filterId}
              filterOn={filterOn}
              expandedWidth={expandedWidth}
              pillWidth={pillWidth}
              diameter={diameter}
              inset={0}
              pad={filterPad}
              pillFill={outlineFill}
              tray1Fill={outlineFill}
              x1={x1}
              scale1={scale1}
              opacity1={shapeOpacity1}
            />
            <ShapesLayer
              filterId={filterId}
              filterOn={filterOn}
              expandedWidth={expandedWidth}
              pillWidth={pillWidth}
              diameter={diameter}
              inset={borderWidth}
              pad={filterPad}
              pillFill={pageFill}
              tray1Fill={tintedInnerFill}
              x1={x1}
              scale1={scale1}
              opacity1={shapeOpacity1}
            />
          </>
        )}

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
