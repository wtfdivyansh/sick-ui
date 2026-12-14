"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { Checkbox } from "@ui-sdk/react/checkbox";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";

// One line: round the box from a third of the way down its left side, back to there, in, and through the tick.
const ROUND = 65.7;
const WAY_IN = 6.25;
const TICK = 14;
const LINE = ROUND + WAY_IN + TICK;
const THREAD =
  "M1.5 8.5V14.5A6 6 0 0 0 7.5 20.5H14.5A6 6 0 0 0 20.5 14.5V7.5A6 6 0 0 0 14.5 1.5H7.5A6 6 0 0 0 1.5 7.5V8.5C1.5 10.5 4 10.3 6.6 11.3L10 14.8L15.6 7.6";

/** The outline of the box comes loose, runs round and pulls itself into the tick. */
export function ThreadCheckbox({
  defaultChecked = false,
  onCheckedChange,
  children,
}: {
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const [checked, setChecked] = React.useState(defaultChecked);
  const pull = useMotionValue(defaultChecked ? 1 : 0);

  React.useEffect(() => {
    const to = checked ? 1 : 0;
    if (reduce) {
      pull.set(to);
      return;
    }
    const controls = animate(pull, to, { duration: checked ? 0.46 : 0.4, ease: [0.45, 0.05, 0.2, 1] });
    return () => controls.stop();
  }, [checked, pull, reduce]);

  // The tail follows the head; the head is already at the end of the box when it sets off.
  const tail = useTransform(pull, (t) => -(ROUND + WAY_IN) * t);
  const dash = useTransform(pull, (t) => {
    const head = ROUND + (LINE - ROUND) * Math.min(1, t * 1.35);
    return `${head - (ROUND + WAY_IN) * t} 200`;
  });
  const fill = useTransform(pull, [0.3, 0.95], [0, 1]);
  const size = useTransform(pull, [0.3, 1], [0.55, 1]);
  const stroke = useTransform(
    pull,
    (t) => `color-mix(in oklab, var(--lib-field) ${Math.round(Math.min(1, Math.max(0, (t - 0.45) / 0.3)) * 100)}%, var(--thread))`,
  );

  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[14px] font-medium text-(--lib-ink) select-none">
      <Checkbox
        checked={checked}
        onCheckedChange={(next) => {
          cue("select", { direction: next ? "forward" : "back" });
          setChecked(!!next);
          onCheckedChange?.(!!next);
        }}
        className={cn("block size-[22px] shrink-0 rounded-[7px]", FOCUS)}
      >
        <svg
          viewBox="0 0 22 22"
          fill="none"
          aria-hidden
          className="size-full overflow-visible [--thread:color-mix(in_oklab,var(--lib-ink)_42%,var(--lib-tray))]"
        >
          <motion.rect x="0.5" y="0.5" width="21" height="21" rx="7" fill="var(--lib-ink)" style={{ opacity: fill, scale: size }} />
          <motion.path
            d={THREAD}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke, strokeDasharray: dash, strokeDashoffset: tail }}
          />
        </svg>
      </Checkbox>
      {children}
    </label>
  );
}
