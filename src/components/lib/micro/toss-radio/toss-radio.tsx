"use client";

import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { animate, motion, useMotionValue } from "motion/react";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";

const ROW = 30;

/** The dot leaves its ring and is thrown to the next one, which gives as it lands. */
export function TossRadio({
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
  const x = useMotionValue(0);
  const y = useMotionValue(index * ROW);
  const [landing, setLanding] = React.useState({ index, by: 0, key: 0 });

  React.useEffect(() => {
    const to = index * ROW;
    const from = y.get();
    if (from === to) return;
    if (reduce) {
      x.set(0);
      y.set(to);
      return;
    }
    const side = x.get();
    const far = Math.abs(to - from) / ROW;
    const height = 12 + 6 * far;
    const controls = animate(0, 1, {
      duration: 0.3 + 0.05 * far,
      ease: "linear",
      onUpdate: (t) => {
        // Thrown: steady along, rising and falling across.
        y.set(from + (to - from) * t);
        x.set(side * (1 - t) - 4 * height * t * (1 - t));
      },
      onComplete: () => setLanding((last) => ({ index, by: Math.sign(to - from), key: last.key + 1 })),
    });
    return () => controls.stop();
  }, [index, reduce, x, y]);

  return (
    <RadioGroup
      value={value}
      aria-label={label}
      onValueChange={(next) => {
        if (next === null) return;
        cue("select");
        setValue(next);
        onValueChange?.(next);
      }}
      className="relative"
    >
      {options.map((option, i) => (
        <label
          key={option}
          className={cn(
            "flex h-[30px] cursor-pointer items-center gap-2.5 text-[14px] font-medium transition-colors duration-200 select-none",
            i === index ? "text-(--lib-ink)" : "text-(--lib-muted)",
          )}
        >
          <Radio value={option} className={cn("block size-5 shrink-0 rounded-full", FOCUS)}>
            <motion.span
              key={landing.index === i ? landing.key : "still"}
              className={cn(
                "block size-full rounded-full border-2 transition-colors duration-200",
                i === index ? "border-(--lib-ink)" : "border-[color-mix(in_oklab,var(--lib-ink)_42%,var(--lib-tray))]",
              )}
              initial={false}
              animate={landing.index === i && landing.by ? { x: [0, 3, 0], y: [0, landing.by * 2.5, 0] } : undefined}
              transition={{ duration: 0.34, times: [0, 0.25, 1], ease: ["easeOut", [0.3, 1.7, 0.5, 1]] }}
            />
          </Radio>
          {option}
        </label>
      ))}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute top-[10px] left-[5px] size-2.5 rounded-full bg-(--lib-ink)"
        style={{ x, y }}
      />
    </RadioGroup>
  );
}
