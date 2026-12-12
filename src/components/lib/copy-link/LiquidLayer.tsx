"use client";

import * as React from "react";
import {
  animate,
  motion,
  motionValue,
  useAnimationFrame,
  useInView,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
import type { CopyStatus } from "./config";
import { bubblePosition, bubbleSeed, buildSweepPath, clamp, computeEdge } from "./liquidMath";
import { useHydrationSafeReducedMotion } from "./useHydrationSafeReducedMotion";

const MAX_BUBBLES = 10;
const OVERSHOOT = [0.32, 1.36, 0.64, 1] as const;

export type LiquidLayerProps = {
  status: CopyStatus;
  runKey: number;
  pillW: MotionValue<number>;
  height: number;
  enabled: boolean;
  level: MotionValue<number>;
  fade: MotionValue<number>;
  pathD: MotionValue<string>;
  startLevel: number;
  baseAmp: number;
  waveLength: number;
  flowSpeed: number;
  sloshKick: number;
  sloshStiffness: number;
  sloshDamping: number;
  widthTilt: number;
  bubbleCount: number;
  bubbleMinLevel: number;
  gooBlur: number;
  gooContrast: number;
  fadeMs: number;
  intensity: number;
  holdMs: number;
  paused: boolean;
  speed: number;
};

export function LiquidLayer({
  status,
  runKey,
  pillW,
  height,
  enabled,
  level,
  fade,
  pathD,
  startLevel,
  baseAmp,
  waveLength,
  flowSpeed,
  sloshKick,
  sloshStiffness,
  sloshDamping,
  widthTilt,
  bubbleCount,
  bubbleMinLevel,
  gooBlur,
  gooContrast,
  fadeMs,
  intensity,
  holdMs,
  paused,
  speed,
}: LiquidLayerProps) {
  const reduce = useHydrationSafeReducedMotion();
  const rawId = React.useId();
  const gooId = `cl-goo-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const layerRef = React.useRef<HTMLDivElement>(null);
  const inView = useInView(layerRef, { amount: 0 });

  const slosh = React.useMemo(() => motionValue(0), []);
  const sloshVelocity = React.useRef(0);
  const levelControl = React.useRef<AnimationPlaybackControls | null>(null);
  const fadeControl = React.useRef<AnimationPlaybackControls | null>(null);

  const seeds = React.useMemo(
    () => Array.from({ length: MAX_BUBBLES }, (_, i) => bubbleSeed(i)),
    [],
  );
  const bubbleValues = React.useMemo(
    () =>
      Array.from({ length: MAX_BUBBLES }, () => ({
        cx: motionValue(0),
        cy: motionValue(0),
        r: motionValue(0),
      })),
    [],
  );

  React.useEffect(() => {
    levelControl.current?.stop();
    levelControl.current = null;
    fadeControl.current?.stop();
    fadeControl.current = null;
    if (!enabled) {
      level.set(0);
      fade.set(1);
      pathD.set("");
      slosh.set(0);
      sloshVelocity.current = 0;
      return;
    }

    const impulse = (amount: number) => {
      sloshVelocity.current += amount * 9;
    };

    if (status === "copied") {
      level.set(0);
      fade.set(1);
      impulse(sloshKick);
      const seconds = Math.max(0.12, holdMs / 1000);
      if (reduce) {
        levelControl.current = animate(level, 1, {
          duration: seconds,
          ease: "linear",
        });
      } else {
        const surge = Math.min(0.25, 260 / Math.max(320, holdMs));
        levelControl.current = animate(level, [0, startLevel, 1], {
          duration: seconds,
          times: [0, surge, 1],
          ease: [OVERSHOOT, "linear"],
        });
      }
    } else if (status === "resetting") {
      // The overlay leaves by fading in place; it never drains back.
      level.set(1);
      if (reduce) {
        fade.set(0);
      } else {
        fadeControl.current = animate(fade, 0, {
          duration: Math.max(0.08, fadeMs / 1000),
          ease: "easeOut",
        });
      }
    } else {
      level.set(0);
      fade.set(1);
      if (Math.abs(slosh.get()) > 0.0005) {
        sloshVelocity.current = 0;
        slosh.set(0);
      }
    }
  }, [
    enabled,
    fade,
    fadeMs,
    holdMs,
    level,
    pathD,
    reduce,
    runKey,
    slosh,
    sloshKick,
    startLevel,
    status,
  ]);

  React.useEffect(() => {
    const control = levelControl.current;
    if (!control || status !== "copied" || reduce) return;
    if (paused) control.pause();
    else control.play();
  }, [paused, reduce, status]);

  React.useEffect(() => {
    return () => {
      levelControl.current?.stop();
      fadeControl.current?.stop();
    };
  }, []);

  const flow = React.useRef({ started: 0, flowing: false, last: 0 });

  useAnimationFrame(() => {
    if (!enabled) return;
    const now = performance.now();
    const previous = flow.current.last || now;
    const dt = Math.min(0.05, (now - previous) / 1000);
    flow.current.last = now;
    if (reduce) return;

    const current = level.get();
    const sloshValue = slosh.get();

    if (Math.abs(sloshValue) > 0.0005 || Math.abs(sloshVelocity.current) > 0.0005) {
      const accel =
        -sloshStiffness * sloshValue - sloshDamping * sloshVelocity.current;
      sloshVelocity.current += accel * dt * speed;
      slosh.set(sloshValue + sloshVelocity.current * dt * speed);
    }

    if (current <= 0.001 && Math.abs(slosh.get()) < 0.002) {
      if (!flow.current.flowing) return;
      flow.current.flowing = false;
      flow.current.started = 0;
      pathD.set("");
      for (const bubble of bubbleValues) bubble.r.set(0);
      return;
    }

    if (!inView || (typeof document !== "undefined" && document.hidden)) {
      return;
    }

    if (!flow.current.flowing) {
      flow.current.flowing = true;
      flow.current.started = now;
    }
    const time = ((now - flow.current.started) / 1000) * speed;
    const width = Math.max(1, pillW.get());
    const edge = computeEdge({
      width,
      height,
      level: current,
      time,
      slosh: slosh.get(),
      widthVelocity: pillW.getVelocity(),
      baseAmp,
      waveLength,
      flowSpeed,
      widthTilt,
    });

    pathD.set(buildSweepPath(edge));

    const showBubbles = current > bubbleMinLevel && bubbleCount > 0;
    for (let i = 0; i < MAX_BUBBLES; i += 1) {
      const bubble = bubbleValues[i];
      if (!showBubbles || i >= bubbleCount) {
        bubble.r.set(0);
        continue;
      }
      const position = bubblePosition(seeds[i], time, edge);
      bubble.cx.set(position.cx);
      bubble.cy.set(position.cy);
      bubble.r.set(position.r);
    }
  });

  if (!enabled) return null;

  const liquidFill = `color-mix(in srgb, var(--cl-liquid) ${Math.round(
    clamp(intensity, 0, 1) * 100,
  )}%, var(--cl-pill))`;
  const filterStyle = {
    "--cl-liquid-fill": liquidFill,
  } as React.CSSProperties;

  if (reduce) {
    return (
      <motion.div
        ref={layerRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        style={{ ...filterStyle, borderRadius: "inherit", opacity: fade }}
      >
        <motion.div
          className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--cl-liquid-fill)]"
          style={{ scaleX: level }}
        />
      </motion.div>
    );
  }

  return (
    <motion.div
      ref={layerRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      style={{ ...filterStyle, borderRadius: "inherit", opacity: fade }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <filter
            id={gooId}
            colorInterpolationFilters="sRGB"
            x="-30%"
            y="-100%"
            width="160%"
            height="300%"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={gooBlur}
              result="blur"
            />
            <feColorMatrix
              in="blur"
              type="matrix"
              values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${gooContrast} ${1 - gooContrast / 2}`}
              result="goo"
            />
            <feComposite
              in="SourceGraphic"
              in2="goo"
              operator="atop"
            />
          </filter>
        </defs>
      </svg>
      <motion.svg
        className="absolute inset-y-0 left-0 h-full overflow-visible"
        style={{ width: pillW }}
        aria-hidden
      >
        <g filter={`url(#${gooId})`}>
          <motion.path
            d={pathD}
            fill="var(--cl-liquid-fill)"
            stroke="var(--cl-liquid-fill)"
            strokeWidth={0.5}
          />
          {bubbleValues.slice(0, Math.max(0, bubbleCount)).map((bubble, i) => (
            <motion.circle
              key={i}
              cx={bubble.cx}
              cy={bubble.cy}
              r={bubble.r}
              fill="var(--cl-liquid-fill)"
            />
          ))}
        </g>
      </motion.svg>
    </motion.div>
  );
}
