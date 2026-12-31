"use client";

import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { animate, motion, useMotionValue, useTransform, type Transition } from "motion/react";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";

const THIN = 0.11;

/** The pill drops to a line, runs along the floor and comes up under the new tab. */
export function DuckTabs({
  options,
  defaultValue = options[0],
  onValueChange,
  label,
}: {
  options: string[];
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  label: string;
}) {
  const reduce = useReduceMotion();
  const [value, setValue] = React.useState(defaultValue);
  const index = Math.max(0, options.indexOf(value));
  const count = options.length;
  const left = useMotionValue(index);
  const right = useMotionValue(index);
  const tall = useMotionValue(1);

  React.useEffect(() => {
    if (left.get() === index && right.get() === index) return;
    if (reduce) {
      left.set(index);
      right.set(index);
      tall.set(1);
      return;
    }
    // The edge in front sets off first, so the line stretches as it goes.
    const on = index > (left.get() + right.get()) / 2;
    const run = (delay: number): Transition => ({ type: "spring", visualDuration: 0.2, bounce: 0, delay });
    const moves = [
      animate(on ? right : left, index, run(0.07)),
      animate(on ? left : right, index, run(0.14)),
      animate(tall, [tall.get(), THIN, THIN, 1], {
        duration: 0.56,
        times: [0, 0.23, 0.5, 1],
        ease: ["easeIn", "linear", [0.3, 1.6, 0.5, 1]],
      }),
    ];
    return () => moves.forEach((move) => move.stop());
  }, [index, reduce, left, right, tall]);

  // The same labels again in the selected colours, cut to the pill, so they turn exactly at its edge.
  const clipPath = useTransform(() => {
    const height = Math.min(1.06, tall.get());
    const l = (left.get() / count) * 100;
    const r = (1 - (right.get() + 1) / count) * 100;
    return `inset(${((1 - height) * 100).toFixed(2)}% ${r.toFixed(2)}% 0% ${l.toFixed(2)}% round ${Math.min(9, height * 15).toFixed(1)}px)`;
  });
  const cell = "flex h-[30px] items-center justify-center px-3.5 text-[13px] font-medium";
  const grid = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` };

  return (
    <SegmentedControl
      value={value}
      aria-label={label}
      onValueChange={(next) => {
        if (next === null) return;
        cue("select");
        setValue(next);
        onValueChange?.(next);
      }}
      className="rounded-xl micro-tray p-[3px] select-none"
    >
      <div className="relative grid" style={grid}>
        {options.map((option) => (
          <SegmentedControlItem
            key={option}
            value={option}
            className={cn(cell, "cursor-pointer rounded-[9px] text-(--lib-muted) transition-colors duration-150 hover:text-(--lib-ink)", FOCUS)}
          >
            {option}
          </SegmentedControlItem>
        ))}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 grid bg-(--lib-ink) text-(--lib-field)"
          style={{ ...grid, clipPath }}
        >
          {options.map((option) => (
            <span key={option} className={cell}>
              {option}
            </span>
          ))}
        </motion.div>
      </div>
    </SegmentedControl>
  );
}
