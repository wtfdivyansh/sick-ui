"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { cn } from "../../../lib/utils";

// A number whose digits roll. Only the ones that changed move; signs, commas and the rest
// stay where they are. Every digit's as wide as every other, so nothing beside it shifts.
// Each is a wheel with all ten on it, so however fast it's changed it ends on the right one.

export function Odometer({ value, up = true, speed = 0.2, reduce, className }: { value: string; /** Which way it's going. */ up?: boolean; /** Seconds a digit takes. */ speed?: number; reduce: boolean; className?: string }) {
  // Digits there from the start don't grow in. AnimatePresence's own `initial={false}` would remember that for
  // good, and a digit that had just left would then stay at no width when it was needed again.
  const [start] = useState(value);
  const [changed, setChanged] = useState(false);
  if (value !== start && !changed) setChanged(true);
  const chars = [...value];
  const at = chars.findIndex((c) => /\d/.test(c));
  // with no digits left it's all sign, or a "+" on its own would come in beside the one that's there
  const first = at < 0 ? chars.length : at;
  return (
    <span className={cn("inline-flex whitespace-pre tabular-nums", className)}>
      <span className="sr-only">{value}</span>
      <AnimatePresence>
        {chars.map((c, i) => {
          if (i < first) return <span key={`sign-${i}`} aria-hidden>{c}</span>;
          // counted from the right, so the units are always the units
          const digit = /\d/.test(c);
          return (
            <motion.span key={`${digit ? "digit" : "mark"}-${chars.length - i}`} aria-hidden className="inline-block" initial={reduce || !changed ? false : { width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={reduce ? { duration: 0 } : { type: "spring", visualDuration: speed, bounce: 0 }}>
              {digit ? <Wheel digit={Number(c)} up={up} speed={speed} reduce={reduce} /> : c}
            </motion.span>
          );
        })}
      </AnimatePresence>
    </span>
  );
}

const TEN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
function Wheel({ digit, up, speed, reduce }: { digit: number; up: boolean; speed: number; reduce: boolean }) {
  const turn = useMotionValue(digit); // how far round, over as many turns as it takes
  const to = useRef(digit);
  const way = useRef(up);
  useLayoutEffect(() => { way.current = up; });
  useEffect(() => {
    const now = ((to.current % 10) + 10) % 10;
    if (now !== digit) {
      const on = (digit - now + 10) % 10;
      to.current += way.current ? on : on - 10;
    } else if (turn.get() === to.current) return;
    // Also picks a roll back up that was cut short by a new speed.
    const run = animate(turn, to.current, reduce ? { duration: 0 } : { type: "spring", visualDuration: speed, bounce: 0.1 });
    return () => run.stop();
  }, [digit, turn, speed, reduce]);
  return (
    <span className="relative inline-grid overflow-clip [mask-image:linear-gradient(transparent,#000_20%,#000_80%,transparent)]">
      <span className="invisible">{digit}</span>
      {TEN.map((d) => <Face key={d} d={d} turn={turn} />)}
    </span>
  );
}
function Face({ d, turn }: { d: number; turn: MotionValue<number> }) {
  // how many places from being the one that shows
  const off = useTransform(turn, (t) => { const n = (((d - t) % 10) + 15) % 10 - 5; return n; });
  const y = useTransform(off, (n) => `${n * 100}%`);
  const visibility = useTransform(off, (n) => (Math.abs(n) < 1 ? "visible" : "hidden"));
  return <motion.span className="absolute inset-0" style={{ y, visibility }}>{d}</motion.span>;
}
