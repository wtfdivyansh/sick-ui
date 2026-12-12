"use client";

import * as React from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import Scritto from "@scritto/react";
import type { TaskListLabels, ProgressStyle } from "./types";
import { cn } from "../../../lib/utils";
import { Progress } from "@ui-sdk/react/progress";

/** One glyph's roll, in ms (Scritto's unit). */
const ROLL = { duration: 220 } as const;

/** The gloss band's width as a fraction of the bar. */
const SHEEN_W = 0.35;

type ProgressMeterProps = {
  total: number;
  done: number;
  labels: TaskListLabels;
  progressStyle: ProgressStyle;
  barHeight: number;
  stiffness: number;
  damping: number;
  showPercent: boolean;
  reduced: boolean;
};

export function ProgressMeter({
  total,
  done,
  labels,
  progressStyle,
  barHeight,
  stiffness,
  damping,
  showPercent,
  reduced,
}: ProgressMeterProps) {
  const ratio = total > 0 ? done / total : 0;

  // The gloss follows the count: forward on a check, back on an uncheck. Adjusting
  // it during render keeps the direction correct for the run that is about to mount.
  const [sheen, setSheen] = React.useState({ done, dir: 1 as 1 | -1 });
  if (sheen.done !== done) {
    setSheen({ done, dir: done > sheen.done ? 1 : -1 });
  }
  // Where the band's trailing edge sits when the visible fill ends, in % of its
  // own width: the gloss always crosses the whole filled run, never stopping short.
  const sheenEnd = `${(Math.max(0, Math.min(1, ratio)) / SHEEN_W) * 100}%`;

  const target = useMotionValue(ratio);
  React.useEffect(() => {
    target.set(ratio);
  }, [ratio, target]);

  const progress = useSpring(target, {
    stiffness: reduced ? 620 : stiffness,
    damping: reduced ? 46 : damping,
    mass: reduced ? 0.5 : 1,
  });
  const fillX = useTransform(progress, (value) => `${(value - 1) * 100}%`);

  /* Monochrome ramp: the fill moves toward ink as the list fills, so progress
     reads by tone alone — pale grey at the start, full ink when complete. */
  const fillColor = useTransform(progress, (value) => {
    const clamped = Math.min(1, Math.max(0, value));
    return `color-mix(in srgb, var(--tl-text) ${Math.round(
      28 + clamped * 72,
    )}%, var(--tl-track))`;
  });

  return (
    <div className="w-full">
      <div className="flex h-[22px] items-baseline justify-between gap-3">
        <div
          className="flex items-baseline text-[13px] leading-none"
          style={{ color: "var(--tl-muted)" }}
        >
          <span className="flex items-baseline whitespace-nowrap">
            <span
              className="text-[15px] font-semibold tracking-[-0.01em]"
              style={{ color: "var(--tl-text)" }}
            >
              <Scritto
                value={done}
                transition={ROLL}
                className="tabular-nums"
              />
            </span>
            <span className="flex items-baseline pl-1">
              <span className="pr-1">of</span>
              <span className="text-[15px] font-semibold tracking-[-0.01em]">
                <Scritto
                  value={total}
                  transition={ROLL}
                  className="tabular-nums"
                />
              </span>
              <span className="pl-1">done</span>
            </span>
          </span>
        </div>

        {showPercent ? (
          <div className="flex items-baseline leading-none">
            <span
              className="text-[15px] font-semibold tracking-[-0.01em]"
              style={{ color: "var(--tl-text)" }}
            >
              <Scritto
                value={Math.round(ratio * 100)}
                transition={ROLL}
                className="tabular-nums"
              />
            </span>
            <span
              className="ml-[3px] text-[11.5px] font-medium"
              style={{ color: "var(--tl-muted)" }}
            >
              %
            </span>
          </div>
        ) : null}
      </div>

      {progressStyle === "bar" ? (
        <Progress
          value={done}
          min={0}
          max={Math.max(total, 1)}
          format={() => labels.progressValue(done, total)}
          aria-label={labels.progress}
          className="relative mt-2 w-full overflow-hidden rounded-full"
          style={{ height: barHeight, background: "var(--tl-track)" }}
        >
          <motion.div
            className="tl-progress-fill absolute inset-0 overflow-hidden rounded-full"
            style={{ background: fillColor, x: fillX }}
          >
            {/* A gloss pass every time the count changes: the key is the
                completed count, so each change remounts and replays it. */}
            {/* The gloss crosses the whole filled run: the band is 35% of the
                fill, so it starts just off the left edge and ends with its
                trailing edge on the fill's own end — at 100% that is the end of
                the bar. Unchecking plays the same pass backwards. */}
            <motion.span
              key={done}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[35%]"
              style={{
                background:
                  "linear-gradient(90deg, transparent, var(--tl-sheen) 50%, transparent)",
              }}
              initial={{ x: sheen.dir > 0 ? "-100%" : sheenEnd, opacity: 0 }}
              animate={{
                x: sheen.dir > 0 ? sheenEnd : "-100%",
                opacity: [0, 0.8, 0],
              }}
              transition={{ duration: reduced ? 0 : 0.42, ease: "easeOut" }}
            />
          </motion.div>
        </Progress>
      ) : (
        <Progress
          value={done}
          min={0}
          max={Math.max(total, 1)}
          format={() => labels.progressValue(done, total)}
          aria-label={labels.progress}
          className="mt-2 flex w-full items-stretch gap-[3px]"
          style={{ height: barHeight }}
        >
          <AnimatePresence initial={false}>
            {Array.from({ length: total }, (_, index) => {
              const filled = index < done;
              return (
                <motion.span
                  key={index}
                  layout
                  initial={{ flexGrow: 0, opacity: 0 }}
                  animate={{ flexGrow: 1, opacity: 1 }}
                  exit={{ flexGrow: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 32 }}
                  className="relative min-w-0 overflow-hidden rounded-full"
                  style={{ background: "var(--tl-track)" }}
                >
                  <motion.span
                    className={cn("absolute inset-0 rounded-full")}
                    style={{ background: fillColor }}
                    initial={false}
                    animate={{
                      opacity: filled ? 1 : 0,
                      scale: filled ? 1 : 0.9,
                    }}
                    transition={{
                      duration: reduced ? 0.12 : 0.2,
                      delay: reduced ? 0 : Math.min(index, 8) * 0.02,
                      ease: "easeOut",
                    }}
                  />
                </motion.span>
              );
            })}
          </AnimatePresence>
        </Progress>
      )}
    </div>
  );
}
