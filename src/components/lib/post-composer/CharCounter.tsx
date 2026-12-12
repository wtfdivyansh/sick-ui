"use client";

import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useFollowValue,
  useMotionValue,
  useTransform,
} from "motion/react";
import { springOptions, type SpringDials } from "./config";

export type CounterState = "normal" | "warn" | "over";

export type CounterSignal = {
  seq: number;
  kind: "pop" | "warn" | "over-first" | "over" | "back";
};

type CharCounterProps = {
  count: number;
  max: number;
  countAt: number;
  ringSize: number;
  ringStroke: number;
  state: CounterState;
  signal: CounterSignal | null;
  pops: SpringDials;
  popScale: number;
  numberShakePx: number;
  halo: boolean;
  reducedMotion: boolean;
  describedById: string;
  remainingLabel: (value: number) => string;
  overLabel: (value: number) => string;
};

const EASE = [0.16, 1, 0.3, 1] as const;

export function CharCounter({
  count,
  max,
  countAt,
  ringSize,
  ringStroke,
  state,
  signal,
  pops,
  popScale,
  numberShakePx,
  halo,
  reducedMotion,
  describedById,
  remainingLabel,
  overLabel,
}: CharCounterProps) {
  const remaining = max - count;
  const used = Math.min(1, Math.max(0, count / Math.max(1, max)));

  const progressSource = useMotionValue(used);
  const progress = useFollowValue(
    progressSource,
    springOptions(pops, reducedMotion),
  );
  const dashOffset = useTransform(progress, (value) => 1 - value);

  React.useEffect(() => {
    progressSource.set(used);
  }, [used, progressSource]);

  const ringScale = useMotionValue(1);
  const numberX = useMotionValue(0);
  const haloScale = useMotionValue(1);
  const haloOpacity = useMotionValue(0);
  const lastSignal = React.useRef(0);

  React.useEffect(() => {
    if (!signal || signal.seq === lastSignal.current) return;
    lastSignal.current = signal.seq;
    if (reducedMotion) return;

    const big =
      signal.kind === "over-first"
        ? popScale + 0.1
        : signal.kind === "back"
          ? 1 + (popScale - 1) * 0.5
          : popScale;

    const ringControls = animate(ringScale, [1, big, 1], {
      duration: 0.6,
      times: [0, 0.4, 1],
      ease: EASE,
    });
    const shakeControls = animate(
      numberX,
      [0, -1, 1, -0.66, 0.66, 0].map((value) => value * numberShakePx),
      { duration: 0.26, ease: "easeInOut" },
    );

    let haloControls: Array<{ stop: () => void }> = [];
    if (signal.kind === "over-first" && halo) {
      haloScale.set(1);
      haloOpacity.set(0.35);
      haloControls = [
        animate(haloScale, 2.2, { duration: 0.52, ease: EASE }),
        animate(haloOpacity, 0, { duration: 0.52, ease: EASE }),
      ];
    }

    return () => {
      ringControls.stop();
      shakeControls.stop();
      haloControls.forEach((control) => control.stop());
    };
  }, [
    signal,
    reducedMotion,
    popScale,
    numberShakePx,
    halo,
    ringScale,
    numberX,
    haloScale,
    haloOpacity,
  ]);

  const center = ringSize / 2;
  const radius = Math.max(0.5, (ringSize - ringStroke) / 2);
  const showNumber = remaining <= countAt;

  return (
    <div
      id={describedById}
      className="pc-counter flex shrink-0 items-center gap-2"
      data-state={state}
    >
      <motion.div
        className="relative shrink-0"
        style={{ width: ringSize, height: ringSize, scale: ringScale }}
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background: "var(--pc-halo)",
            scale: haloScale,
            opacity: haloOpacity,
          }}
        />
        <svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          aria-hidden="true"
          className="relative block"
        >
          <circle
            className="pc-ring-track"
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={ringStroke}
          />
          <motion.circle
            className="pc-ring-progress"
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={ringStroke}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            style={{ strokeDashoffset: dashOffset }}
            transform={`rotate(-90 ${center} ${center})`}
          />
        </svg>
      </motion.div>

      <AnimatePresence mode="popLayout" initial={false}>
        {showNumber ? (
          <motion.span
            key="count"
            aria-hidden="true"
            className="pc-count block min-w-[3ch] text-[13px] leading-none tabular-nums"
            style={{ x: numberX }}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.8, filter: "blur(4px)" }
            }
            animate={
              reducedMotion
                ? { opacity: 1, transition: { duration: 0.12 } }
                : {
                    opacity: 1,
                    scale: 1,
                    filter: "blur(0px)",
                    transition: { type: "spring", ...pops },
                  }
            }
            exit={
              reducedMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : {
                    opacity: 0,
                    scale: 0.8,
                    filter: "blur(4px)",
                    transition: { duration: 0.14, ease: EASE },
                  }
            }
          >
            {remaining < 0 ? `-${-remaining}` : remaining}
          </motion.span>
        ) : null}
      </AnimatePresence>

      <span className="sr-only">
        {remaining < 0 ? overLabel(-remaining) : remainingLabel(remaining)}
      </span>
    </div>
  );
}
