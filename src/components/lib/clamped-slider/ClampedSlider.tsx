"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import Scritto from "@scritto/react";
import { cn } from "../../../lib/utils";
import {
  clamp01,
  createVelocityEstimator,
  defaultPageStep,
  maxLabelFadeOpacity,
  maxLabelFits,
  progressOf,
  snapValue,
  thumbWidthOf,
  valueAtProgress,
  type VelocityEstimator,
} from "./clampMath";
import { useMeasuredWidth } from "./useMeasuredWidth";
import { Slider, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";

export type ClampedSliderTone = "same" | "muted";
export type ClampedSliderTrend = "auto" | "up" | "down";
export type ClampedSliderEdgeFade = "auto" | "always" | "never";
export type ClampedSliderSettle = "step" | "none";

export interface ClampedSliderHandle {
  setValue: (value: number) => void;
  stepUp: () => void;
  stepDown: () => void;
}

export interface ClampedSliderProps {
  min?: number;
  max?: number;
  step?: number;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  onValueCommit?: (value: number) => void;
  label?: string | React.ReactNode | ((value: number) => React.ReactNode);
  valueText?: (value: number) => string;
  format?: (value: number) => string;
  formatMax?: (value: number) => string;
  showMax?: boolean;
  disabled?: boolean;
  name?: string;
  "aria-label"?: string;
  className?: string;
  width?: number;
  thumbHeight?: number;
  trackInset?: number;
  fontSize?: number;
  grip?: boolean;
  gripWidth?: number;
  gripHeightRatio?: number;
  labelGapEm?: number;
  labelTone?: ClampedSliderTone;
  rollMs?: number;
  bounce?: boolean;
  trend?: ClampedSliderTrend;
  edgeFade?: ClampedSliderEdgeFade;
  rollWhileDragging?: boolean;
  settleMode?: ClampedSliderSettle;
  stiffness?: number;
  damping?: number;
  mass?: number;
  gripGrow?: number;
  maxLabelFadeEnabled?: boolean;
  maxLabelFade?: number;
  maxLabelGhost?: number;
  pageStep?: number;
}

// The track is a tray and the thumb rides it as a field, so the two read by tone. Focus steps the tray one
// tone in and rings the thumb.
const TOKENS = [
  "[--cs-track:var(--lib-tray)]",
  "[--cs-track-focus:var(--lib-layer)]",
  "[--cs-thumb:var(--lib-field)]",
  "[--cs-thumb-text:var(--lib-ink)]",
  "[--cs-grip:color-mix(in_srgb,var(--lib-ink)_24%,transparent)]",
  "[--cs-grip-strong:color-mix(in_srgb,var(--lib-ink)_48%,transparent)]",
  "[--cs-max-label:var(--lib-muted)]",
  "[--cs-focus:color-mix(in_srgb,var(--lib-ink)_30%,transparent)]",
].join(" ");

export const CLAMPED_SLIDER_DEFAULTS = {
  width: 360,
  thumbHeight: 56,
  trackInset: 4,
  fontSize: 22,
  grip: true,
  gripHeightRatio: 0.3,
  labelGapEm: 0.3,
  labelTone: "same",
  rollMs: 280,
  bounce: false,
  trend: "auto",
  edgeFade: "auto",
  rollWhileDragging: true,
  settleMode: "step",
  stiffness: 320,
  damping: 28,
  mass: 1,
  gripGrow: 1.3,
  maxLabelFadeEnabled: true,
  maxLabelFade: 24,
  maxLabelGhost: 0.08,
} as const;

const TREND_TO_SCRITTO: Record<ClampedSliderTrend, -1 | 0 | 1> = {
  auto: 0,
  up: 1,
  down: -1,
};

/* Type comes from the page (Inter); the slider only sets its own size. */

type AnimationHandle = { state: string; stop: () => void };

type Session = {
  pointerId: number;
  startValue: number;
  targetValue: number;
  grabOffset: number;
  moved: boolean;
  estimator: VelocityEstimator;
  captureEl: HTMLElement;
};

function hasContent(node: React.ReactNode): boolean {
  return node !== null && node !== undefined && node !== false && node !== "";
}

function textOf(node: React.ReactNode): string | undefined {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  return undefined;
}

type ThumbContentProps = {
  number: string;
  label: React.ReactNode;
  labelGap: number;
  labelColor?: string;
  style: React.CSSProperties;
  trend: ClampedSliderTrend;
  duration: number;
  bounce: boolean;
  edgeFade: ClampedSliderEdgeFade;
  animated: boolean;
};

function ThumbContent({
  number,
  label,
  labelGap,
  labelColor,
  style,
  trend,
  duration,
  bounce,
  edgeFade,
  animated,
}: ThumbContentProps) {
  const transition = React.useMemo(() => ({ duration }), [duration]);
  return (
    <span className="whitespace-nowrap" style={style}>
      <Scritto
        value={number}
        trend={TREND_TO_SCRITTO[trend]}
        transition={transition}
        bounce={bounce}
        edgeFade={edgeFade}
        animated={animated}
        aria-hidden="true"
      />
      {hasContent(label) ? (
        <span style={{ marginLeft: labelGap, color: labelColor }}>{label}</span>
      ) : null}
    </span>
  );
}

type ThumbGripProps = {
  active: boolean;
  inset: number;
  width: number;
  height: MotionValue<number>;
};

function ThumbGrip({ active, inset, width, height }: ThumbGripProps) {
  return (
    <motion.span
      aria-hidden="true"
      data-active={active ? "" : undefined}
      className="absolute rounded-full bg-[var(--cs-grip)] transition-colors duration-150 ease-out data-[active]:bg-[var(--cs-grip-strong)]"
      style={{
        right: inset,
        top: "50%",
        y: "-50%",
        width,
        height,
      }}
    />
  );
}

type MaxValueLabelProps = {
  labelRef: React.RefObject<HTMLSpanElement | null>;
  text: string;
  label: React.ReactNode;
  labelGap: number;
  inset: number;
  opacity: MotionValue<number>;
  style: React.CSSProperties;
};

function MaxValueLabel({
  labelRef,
  text,
  label,
  labelGap,
  inset,
  opacity,
  style,
}: MaxValueLabelProps) {
  return (
    <motion.span
      ref={labelRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 whitespace-nowrap"
      style={{
        ...style,
        fontWeight: 500,
        right: inset,
        color: "var(--cs-max-label)",
        opacity,
      }}
    >
      {text}
      {hasContent(label) ? (
        <span style={{ marginLeft: labelGap }}>{label}</span>
      ) : null}
    </motion.span>
  );
}

export const ClampedSlider = React.forwardRef<ClampedSliderHandle, ClampedSliderProps>(
  function ClampedSlider(props, ref) {
    const {
      min = 2,
      max = 7,
      step = 1,
      value: controlledValue,
      defaultValue,
      onValueChange,
      onValueCommit,
      label,
      valueText,
      format = String,
      formatMax,
      showMax = true,
      disabled = false,
      name,
      className,
      width = CLAMPED_SLIDER_DEFAULTS.width,
      thumbHeight = CLAMPED_SLIDER_DEFAULTS.thumbHeight,
      trackInset = CLAMPED_SLIDER_DEFAULTS.trackInset,
      fontSize = CLAMPED_SLIDER_DEFAULTS.fontSize,
      grip = CLAMPED_SLIDER_DEFAULTS.grip,
      gripWidth,
      gripHeightRatio = CLAMPED_SLIDER_DEFAULTS.gripHeightRatio,
      labelGapEm = CLAMPED_SLIDER_DEFAULTS.labelGapEm,
      labelTone = CLAMPED_SLIDER_DEFAULTS.labelTone,
      rollMs = CLAMPED_SLIDER_DEFAULTS.rollMs,
      bounce = CLAMPED_SLIDER_DEFAULTS.bounce,
      trend = CLAMPED_SLIDER_DEFAULTS.trend,
      edgeFade = CLAMPED_SLIDER_DEFAULTS.edgeFade,
      rollWhileDragging = CLAMPED_SLIDER_DEFAULTS.rollWhileDragging,
      settleMode = CLAMPED_SLIDER_DEFAULTS.settleMode,
      stiffness = CLAMPED_SLIDER_DEFAULTS.stiffness,
      damping = CLAMPED_SLIDER_DEFAULTS.damping,
      mass = CLAMPED_SLIDER_DEFAULTS.mass,
      gripGrow = CLAMPED_SLIDER_DEFAULTS.gripGrow,
      maxLabelFadeEnabled = CLAMPED_SLIDER_DEFAULTS.maxLabelFadeEnabled,
      maxLabelFade = CLAMPED_SLIDER_DEFAULTS.maxLabelFade,
      maxLabelGhost = CLAMPED_SLIDER_DEFAULTS.maxLabelGhost,
      pageStep,
      "aria-label": ariaLabelProp,
    } = props;

    const reduce = useReducedMotion();
    const isControlled = controlledValue !== undefined;
    const single = max <= min;
    const gridStep = step > 0 ? step : 1;

    const [internalValue, setInternalValue] = React.useState(() =>
      snapValue(defaultValue ?? min, min, max, gridStep)
    );
    const committedValue = snapValue(isControlled ? controlledValue : internalValue, min, max, gridStep);

    const padX = Math.round(Math.max(16, 0.31 * thumbHeight));
    const gripGap = Math.round(0.24 * thumbHeight);
    const gripInset = Math.round(0.28 * thumbHeight);
    const gripWidthResolved = gripWidth ?? Math.round(Math.max(3, 0.073 * thumbHeight));
    const gripBaseHeight = Math.round(gripHeightRatio * thumbHeight);
    const labelGapPx = labelGapEm * fontSize;
    const overhead = padX + gripGap + gripWidthResolved + gripInset;
    const pageStepResolved = pageStep ?? defaultPageStep(min, max, gridStep);

    const laneRef = React.useRef<HTMLDivElement>(null);
    const thumbRef = React.useRef<HTMLDivElement>(null);
    const sizerRef = React.useRef<HTMLDivElement>(null);
    const maxLabelRef = React.useRef<HTMLSpanElement>(null);

    const { laneW, minW, maxLabelW, maxLabelLeft } = useMeasuredWidth(
      laneRef,
      sizerRef,
      maxLabelRef,
      { overhead, maxLabelInset: padX }
    );

    const p = useMotionValue(progressOf(committedValue, min, max));
    const [dragging, setDragging] = React.useState(false);
    const [focusVisible, setFocusVisible] = React.useState(false);

    const draggingRef = React.useRef(false);
    const trackPressRef = React.useRef(false);
    const sessionRef = React.useRef<Session | null>(null);
    const listenersRef = React.useRef<(() => void) | null>(null);
    const pAnimRef = React.useRef<{ targetP: number; controls: AnimationHandle } | null>(null);
    const lastEmittedRef = React.useRef(committedValue);

    const lastTickRef = React.useRef(0);
    const onValueChangeRef = React.useRef(onValueChange);
    const onValueCommitRef = React.useRef(onValueCommit);
    onValueChangeRef.current = onValueChange;
    onValueCommitRef.current = onValueCommit;

    React.useEffect(() => {
      lastEmittedRef.current = committedValue;
    }, [committedValue]);

    const thumbW = useTransform<number, number>(
      [p, minW, laneW],
      ([progress, minWidth, laneWidth]) =>
        single ? laneWidth : thumbWidthOf(progress, minWidth, laneWidth)
    );

    const maxLabelOpacity = useTransform<number, number>(
      [thumbW, maxLabelLeft, maxLabelW, minW, laneW],
      ([thumbWidth, labelLeft, labelWidth, minWidth, laneWidth]) => {
        if (!showMax || laneWidth <= 0) return 0;
        if (!maxLabelFits(minWidth, gripGap, labelWidth, laneWidth)) return 0;
        if (!maxLabelFadeEnabled) return 1;
        return maxLabelFadeOpacity(labelLeft - thumbWidth, maxLabelFade, maxLabelGhost);
      }
    );

    const gripActive = !disabled && (focusVisible || dragging);
    const gripTargetHeight = gripBaseHeight * (gripActive ? gripGrow : 1);
    const gripHeight = useMotionValue(gripTargetHeight);

    React.useEffect(() => {
      if (reduce) {
        gripHeight.set(gripTargetHeight);
        return;
      }
      const controls = animate(gripHeight, gripTargetHeight, {
        type: "spring",
        stiffness: 520,
        damping: 30,
        mass: 0.7,
      });
      return () => controls.stop();
    }, [gripHeight, gripTargetHeight, reduce]);

    const commitValue = React.useCallback(
      (next: number): number => {
        const snapped = snapValue(next, min, max, gridStep);
        if (snapped === lastEmittedRef.current) return snapped;
        // A soft tick on each step it snaps to, at most one every 40ms so a fling doesn't buzz.
        const now = performance.now();
        if (now - lastTickRef.current > 40) {
          cue("select", { emphasis: "subtle", direction: snapped > lastEmittedRef.current ? "forward" : "back" });
          lastTickRef.current = now;
        }
        lastEmittedRef.current = snapped;
        if (!isControlled) setInternalValue(snapped);
        onValueChangeRef.current?.(snapped);
        return snapped;
      },
      [min, max, gridStep, isControlled]
    );

    const animateP = React.useCallback(
      (targetProgress: number, velocity?: number) => {
        const target = clamp01(targetProgress);
        const inheritedVelocity = p.getVelocity();
        p.stop();
        const controls = reduce
          ? animate(p, target, { duration: 0.12, ease: [0.25, 0.1, 0.25, 1] })
          : animate(p, target, {
              type: "spring",
              stiffness,
              damping,
              mass,
              velocity: velocity ?? inheritedVelocity,
            });
        pAnimRef.current = { targetP: target, controls };
        return controls;
      },
      [p, reduce, stiffness, damping, mass]
    );

    React.useEffect(() => {
      if (draggingRef.current || trackPressRef.current || single) return;
      const targetP = progressOf(committedValue, min, max);
      const running = pAnimRef.current;
      if (
        running &&
        running.controls.state === "running" &&
        Math.abs(running.targetP - targetP) < 1e-4
      ) {
        return;
      }
      const controls = animateP(targetP);
      return () => controls.stop();
    }, [committedValue, min, max, single, animateP]);


    useMotionValueEvent(p, "change", (latest) => {
      if (!draggingRef.current) return;
      commitValue(snapValue(valueAtProgress(latest, min, max), min, max, gridStep));
    });

    const detachWindowListeners = React.useCallback(() => {
      listenersRef.current?.();
      listenersRef.current = null;
    }, []);

    const finishSession = React.useCallback(
      (intent: "commit" | "cancel", releaseVelocity = 0) => {
        const session = sessionRef.current;
        if (!session) return;
        sessionRef.current = null;
        detachWindowListeners();
        trackPressRef.current = false;

        const wasDragging = draggingRef.current;
        draggingRef.current = false;
        setDragging(false);

        try {
          session.captureEl.releasePointerCapture(session.pointerId);
        } catch {
          // capture may already be gone
        }

        if (intent === "cancel") {
          commitValue(session.startValue);
          if (!single) animateP(progressOf(session.startValue, min, max), 0);
          return;
        }

        const finalValue = wasDragging
          ? commitValue(
              snapValue(valueAtProgress(p.get(), min, max), min, max, gridStep)
            )
          : session.targetValue;

        onValueCommitRef.current?.(finalValue);

        if (settleMode === "step" && !single) {
          animateP(
            progressOf(finalValue, min, max),
            wasDragging ? releaseVelocity : 0
          );
        } else {
          p.stop();
        }
      },
      [
        detachWindowListeners,
        commitValue,
        single,
        animateP,
        p,
        min,
        max,
        gridStep,
        settleMode,
      ]
    );

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || single) return;
      if (event.pointerType === "mouse" && (event.button !== 0 || event.ctrlKey)) {
        return;
      }

      const lane = laneRef.current;
      const thumb = thumbRef.current;
      if (!lane || !thumb) return;

      const activeSession = sessionRef.current;
      if (activeSession) {
        let captured = false;
        try {
          captured = activeSession.captureEl.hasPointerCapture(
            activeSession.pointerId
          );
        } catch {
          captured = false;
        }
        if (captured) return;
        finishSession("commit");
      }

      const rect = lane.getBoundingClientRect();
      const laneWidth = rect.width;
      const minWidth = minW.get();
      if (laneWidth <= minWidth) return;

      const inThumb = thumb.contains(event.target as Node);
      const pointerX = event.clientX;
      const currentP = p.get();
      const captureEl = event.currentTarget;

      const session: Session = {
        pointerId: event.pointerId,
        startValue: committedValue,
        targetValue: committedValue,
        grabOffset: inThumb ? pointerX - (rect.left + thumbW.get()) : 0,
        moved: inThumb,
        estimator: createVelocityEstimator(),
        captureEl,
      };
      sessionRef.current = session;

      try {
        captureEl.setPointerCapture(event.pointerId);
      } catch {
        // pointer capture is best-effort
      }

      p.stop();

      if (inThumb) {
        draggingRef.current = true;
        setDragging(true);
        commitValue(snapValue(valueAtProgress(currentP, min, max), min, max, gridStep));
      } else {
        const rawP = clamp01((pointerX - rect.left - minWidth) / (laneWidth - minWidth));
        session.targetValue = snapValue(
          valueAtProgress(rawP, min, max),
          min,
          max,
          gridStep
        );
        trackPressRef.current = true;
        animateP(rawP, 0);
        commitValue(session.targetValue);
      }

      session.estimator.add(p.get(), performance.now());

      const onMove = (moveEvent: PointerEvent) => {
        const active = sessionRef.current;
        if (!active || moveEvent.pointerId !== active.pointerId) return;
        if (moveEvent.pointerType === "mouse" && moveEvent.buttons === 0) {
          finishSession("commit");
          return;
        }
        if (!active.moved) {
          if (Math.abs(moveEvent.clientX - pointerX) < 3) return;
          active.moved = true;
          trackPressRef.current = false;
          draggingRef.current = true;
          setDragging(true);
          p.stop();
        }
        const liveRect = lane.getBoundingClientRect();
        const travel = liveRect.width - minWidth;
        if (travel <= 0) return;
        const desiredRight =
          moveEvent.clientX - liveRect.left - active.grabOffset;
        const nextP = clamp01((desiredRight - minWidth) / travel);
        active.estimator.add(nextP, performance.now());
        p.set(nextP);
      };

      const onUp = (upEvent: PointerEvent) => {
        const active = sessionRef.current;
        if (!active || upEvent.pointerId !== active.pointerId) return;
        const releaseVelocity = draggingRef.current
          ? active.estimator.velocity()
          : 0;
        finishSession("commit", releaseVelocity);
      };

      const onCancel = () => finishSession("commit");
      const onBlur = () => finishSession("commit");
      const onLostCapture = (lostEvent: PointerEvent) => {
        const active = sessionRef.current;
        if (!active || lostEvent.pointerId !== active.pointerId) return;
        if (lostEvent.target !== active.captureEl) return;
        finishSession("commit");
      };
      const onKey = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return;
        keyEvent.preventDefault();
        finishSession("cancel");
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("lostpointercapture", onLostCapture);
      window.addEventListener("blur", onBlur);
      window.addEventListener("keydown", onKey);

      listenersRef.current = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("lostpointercapture", onLostCapture);
        window.removeEventListener("blur", onBlur);
        window.removeEventListener("keydown", onKey);
      };
    };

    React.useEffect(
      () => () => {
        listenersRef.current?.();
        listenersRef.current = null;
      },
      []
    );

    const applyTarget = (target: number) => {
      if (target === committedValue) return;
      commitValue(target);
      onValueCommitRef.current?.(target);
    };

    const stepBy = (delta: number) => {
      if (disabled || single) return;
      applyTarget(snapValue(committedValue + delta, min, max, gridStep));
    };

    React.useImperativeHandle(ref, () => ({
      setValue: (next: number) => {
        if (disabled || single) return;
        applyTarget(snapValue(next, min, max, gridStep));
      },
      stepUp: () => stepBy(gridStep),
      stepDown: () => stepBy(-gridStep),
    }));

    const numberText = format(committedValue);
    const labelNode = typeof label === "function" ? label(committedValue) : label;
    const labelMinNode = typeof label === "function" ? label(min) : label;
    const labelMaxNode = typeof label === "function" ? label(max) : label;
    const currentLabelText = textOf(labelNode);
    const ariaLabel =
      ariaLabelProp ?? (typeof label === "string" && label ? label : "Value");
    const ariaValueText = valueText
      ? valueText(committedValue)
      : currentLabelText
        ? `${numberText} ${currentLabelText}`
        : numberText;
    const maxNumberText = formatMax ? formatMax(max) : format(max);

    const rollAllowed = rollWhileDragging || !dragging;
    const scrittoLabelColor =
      labelTone === "muted" ? "var(--cs-max-label)" : undefined;

    const textStyle: React.CSSProperties = {
      fontSize,
      fontWeight: 600,
      letterSpacing: "-0.02em",
      fontVariantNumeric: "tabular-nums",
      lineHeight: 1,
    };

    return (
      <div
        className={cn(TOKENS, "relative select-none", disabled && "opacity-50", className)}
        style={{
          width: "100%",
          maxWidth: width,
        }}
      >
        <div
          className={cn(
            "relative w-full select-none rounded-full",
            disabled || single ? "cursor-default" : "cursor-pointer"
          )}
          style={{
            padding: trackInset,
            backgroundColor: focusVisible
              ? "var(--cs-track-focus)"
              : "var(--cs-track)",
            touchAction: "pan-y",
          }}
          onPointerDown={handlePointerDown}
        >
          <div ref={laneRef} className="relative" style={{ height: thumbHeight }}>
            <MaxValueLabel
              labelRef={maxLabelRef}
              text={maxNumberText}
              label={labelMaxNode}
              labelGap={labelGapPx}
              inset={padX}
              opacity={maxLabelOpacity}
              style={textStyle}
            />

            {/* ui-sdk owns the control (role, keyboard, value text) through a 1px thumb;
                the visible thumb below keeps its own clamped-width motion and drag physics. */}
            <Slider
              value={committedValue}
              min={min}
              max={max}
              step={gridStep}
              largeStep={pageStepResolved}
              disabled={disabled || single}
              name={name}
              format={() => ariaValueText}
              onValueChange={(next) => applyTarget(snapValue(next, min, max, gridStep))}
              className="pointer-events-none absolute inset-0"
            >
              <SliderTrack className="absolute inset-0">
                <SliderThumb
                  aria-label={ariaLabel}
                  className="size-px opacity-0"
                  onFocus={(event) => setFocusVisible(event.target.matches(":focus-visible"))}
                  onBlur={() => setFocusVisible(false)}
                  onKeyDown={() => setFocusVisible(true)}
                />
              </SliderTrack>
            </Slider>

            <motion.div
              ref={thumbRef}
              aria-hidden="true"
              className={cn(
                "clamped-slider-thumb absolute left-0 top-0 z-10 flex touch-none select-none items-center",
                focusVisible ? "[outline:2px_solid_var(--cs-focus)] [outline-offset:2px]" : "outline-none",
                disabled || single
                  ? "cursor-default"
                  : dragging
                    ? "cursor-grabbing"
                    : "cursor-grab"
              )}
              style={{
                width: thumbW,
                height: thumbHeight,
                borderRadius: 9999,
                paddingLeft: padX,
                backgroundColor: "var(--cs-thumb)",
                color: "var(--cs-thumb-text)",
              }}
            >
              <ThumbContent
                number={numberText}
                label={labelNode}
                labelGap={labelGapPx}
                labelColor={scrittoLabelColor}
                style={textStyle}
                trend={trend}
                duration={rollMs}
                bounce={bounce}
                edgeFade={edgeFade}
                animated={rollAllowed}
              />

              {grip ? (
                <ThumbGrip
                  active={gripActive}
                  inset={gripInset}
                  width={gripWidthResolved}
                  height={gripHeight}
                />
              ) : null}
            </motion.div>

            <div
              ref={sizerRef}
              aria-hidden="true"
              className="pointer-events-none invisible absolute left-0 top-0"
              style={{
                ...textStyle,
                width: "max-content",
              }}
            >
              <span className="block whitespace-nowrap">
                {format(min)}
                {hasContent(labelMinNode) ? (
                  <span style={{ marginLeft: labelGapPx }}>{labelMinNode}</span>
                ) : null}
              </span>
              <span className="block whitespace-nowrap">
                {format(max)}
                {hasContent(labelMaxNode) ? (
                  <span style={{ marginLeft: labelGapPx }}>{labelMaxNode}</span>
                ) : null}
              </span>
            </div>
          </div>
        </div>

      </div>
    );
  }
);

export default ClampedSlider;
