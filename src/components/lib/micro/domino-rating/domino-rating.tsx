"use client";

import { Rating, RatingItem } from "@ui-sdk/react/rating";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type DominoRatingProps = {
  /** What is being rated, for screen readers. */
  label: string;
  value?: number | null;
  defaultValue?: number | null;
  onValueChange?: (value: number | null) => void;
  max?: number;
  /** How wide each star is, in px. */
  size?: number;
  /** Seconds for one star to fall against the next. */
  pace?: number;
  /** How far a star tips, in degrees. */
  tip?: number;
  className?: string;
};

/** Rounded in the outline itself: a thick stroke would show through, as the ink is translucent. */
const STAR =
  "M11.10 4.40Q12.00 2.50 12.90 4.40L14.55 7.84Q14.94 8.65 15.83 8.77L19.62 9.27Q21.70 9.55 20.18 10.99L17.41 13.63Q16.76 14.25 16.92 15.13L17.61 18.89Q18.00 20.95 16.15 19.95L12.79 18.13Q12.00 17.70 11.21 18.13L7.85 19.95Q6.00 20.95 6.39 18.89L7.08 15.13Q7.24 14.25 6.59 13.63L3.82 10.99Q2.30 9.55 4.38 9.27L8.17 8.77Q9.06 8.65 9.45 7.84Z";

/** The last change: which way the stars are falling, and between which scores. */
type Run = { from: number; to: number };

function Star({ n, run, max, size, pace, tip }: { n: number; run: Run; max: number; size: number; pace: number; tip: number }) {
  const reduce = useReduceMotion();
  const on = n <= run.to;
  const turn = useMotionValue(0);
  const hop = useMotionValue(0);
  const ink = useMotionValue(on ? 1 : 0);
  // The ink comes in where the last star struck this one, and drains back the same way.
  const clip = useTransform(ink, (v) => `circle(${(v * 108).toFixed(1)}% at 10% 46%)`);
  const runRef = React.useRef(run);
  const was = React.useRef(on);

  React.useEffect(() => {
    runRef.current = run;
  });

  React.useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    const { from, to } = runRef.current;
    if (reduce) {
      const fade = animate(ink, on ? 1 : 0, { duration: 0.15 });
      return () => fade.stop();
    }
    const way = on ? 1 : -1;
    const delay = Math.max(0, on ? n - from - 1 : from - n) * pace;
    const last = on ? n === to : n === to + 1;
    // Most are stopped by the next star and thrown back. The last has nothing to lean on, so it teeters.
    const runs = [
      last
        ? animate(turn, [null, way * tip * 1.35, way * -tip * 0.5, way * tip * 0.22, 0], {
            delay,
            duration: 0.78,
            times: [0, 0.2, 0.5, 0.75, 1],
            ease: ["easeOut", "easeInOut", "easeInOut", "easeInOut"],
          })
        : animate(turn, [null, way * tip, way * -tip * 0.3, 0], {
            delay,
            duration: pace + 0.4,
            times: [0, pace / (pace + 0.4), 0.62, 1],
            ease: ["easeIn", "easeOut", "easeInOut"],
          }),
      animate(ink, on ? 1 : 0, { delay, duration: 0.24, ease: "easeOut" }),
    ];
    const knock = window.setTimeout(() => cue("type", { emphasis: "subtle" }), delay * 1000);
    return () => {
      runs.forEach((r) => r.stop());
      window.clearTimeout(knock);
    };
  }, [on, n, pace, tip, reduce, ink, turn]);

  // Full marks: the knock reaches the end and comes back down the row.
  const full = run.to === max && run.from < max;
  React.useEffect(() => {
    if (!full || reduce) return;
    const wait = (max - runRef.current.from) * pace + 0.12 + (max - n) * 0.05;
    const jump = animate(hop, [0, -size * 0.3, 0, -size * 0.06, 0], {
      delay: wait,
      duration: 0.52,
      times: [0, 0.34, 0.68, 0.84, 1],
      ease: ["easeOut", "easeIn", "easeOut", "easeIn"],
    });
    return () => {
      jump.stop();
      hop.set(0);
    };
  }, [full, reduce, max, n, pace, size, hop]);

  return (
    <motion.span className="relative block" style={{ width: size, height: size, rotate: turn, y: hop, originX: 0.5, originY: 0.82 }}>
      <svg viewBox="1 1 22 22" className="absolute inset-0 size-full" aria-hidden>
        <path
          d={STAR}
          className="fill-(--empty) transition-[fill] duration-150 group-data-highlighted/star:fill-(--near)"
        />
      </svg>
      <motion.svg viewBox="1 1 22 22" className="absolute inset-0 size-full" style={{ clipPath: clip }} aria-hidden>
        <path d={STAR} className="fill-(--full)" />
      </motion.svg>
    </motion.span>
  );
}

/**
 * A star rating that falls like dominoes. Pick a score and the first star tips into the next, each
 * passing its ink on as it hits, until the last one teeters and stands. Lower it and they fall back.
 */
export function DominoRating({
  label,
  value,
  defaultValue = null,
  onValueChange,
  max = 5,
  size = 40,
  pace = 0.085,
  tip = 24,
  className,
}: DominoRatingProps) {
  const [own, setOwn] = React.useState(defaultValue);
  const score = (value === undefined ? own : value) ?? 0;
  const [run, setRun] = React.useState<Run>({ from: score, to: score });
  if (run.to !== score) setRun({ from: run.to, to: score });

  return (
    <Rating
      aria-label={label}
      value={score || null}
      onValueChange={(next) => {
        if (value === undefined) setOwn(next);
        onValueChange?.(next);
      }}
      max={max}
      deselectable
      className={cn(
        "inline-flex touch-manipulation select-none [-webkit-tap-highlight-color:transparent]",
        // Solid tones: the ink token is translucent, and the stars overlap as they fall.
        "[--empty:color-mix(in_oklab,var(--lib-ink)_17%,var(--ground))] [--full:var(--lib-ink)] [--near:color-mix(in_oklab,var(--lib-ink)_36%,var(--ground))]",
        className,
      )}
    >
      <RatingItem className="group/star relative cursor-pointer rounded-lg px-0.5 outline-2 outline-transparent has-focus-visible:outline-focus-ring">
        {({ index }: { index: number }) => <Star n={index} run={run} max={max} size={size} pace={pace} tip={tip} />}
      </RatingItem>
    </Rating>
  );
}
