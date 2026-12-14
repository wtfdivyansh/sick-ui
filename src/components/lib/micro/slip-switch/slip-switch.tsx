"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import { animate, motion, useMotionValue, type Transition } from "motion/react";
import { Switch } from "@ui-sdk/react/switch";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";

const TRAVEL = 20;

/** The knob holds still and the track is pulled past it. Then both swing back into place. */
export function SlipSwitch({
  defaultChecked = false,
  onCheckedChange,
  label,
}: {
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
}) {
  const reduce = useReduceMotion();
  const [checked, setChecked] = React.useState(defaultChecked);
  const knob = useMotionValue(defaultChecked ? TRAVEL : 0);
  const shift = useMotionValue(0);

  React.useEffect(() => {
    const to = checked ? TRAVEL : 0;
    const from = knob.get();
    if (from === to) return;
    if (reduce) {
      knob.set(to);
      return;
    }
    // Same time, same curve, opposite ways: on the page the knob doesn't move at all.
    const slip: Transition = { duration: 0.17, ease: [0.3, 0, 0.2, 1] };
    const moves = [animate(knob, to, slip), animate(shift, shift.get() - (to - from), slip)];
    let gone = false;
    moves[1].then(() => {
      if (gone) return;
      moves.push(animate(shift, 0, { type: "spring", stiffness: 420, damping: 19, velocity: 0 }));
    });
    return () => {
      gone = true;
      moves.forEach((move) => move.stop());
    };
  }, [checked, knob, shift, reduce]);

  return (
    <Switch
      checked={checked}
      aria-label={label}
      onCheckedChange={(next) => {
        cue("toggle", { direction: next ? "forward" : "back" });
        setChecked(next);
        onCheckedChange?.(next);
      }}
      className={cn("block cursor-pointer rounded-full p-1.5", FOCUS)}
    >
      <motion.span
        className={cn(
          "block h-7 w-12 rounded-full p-[3px] transition-colors duration-200",
          checked ? "bg-(--lib-ink)" : "bg-[color-mix(in_oklab,var(--lib-ink)_22%,var(--lib-tray))]",
        )}
        style={{ x: shift }}
      >
        <motion.span className="block size-[22px] rounded-full bg-(--lib-field)!" style={{ x: knob }} />
      </motion.span>
    </Switch>
  );
}
