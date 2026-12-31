"use client";

import { Check, RotateCcw, X } from "lucide-react";
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type TapeProgressProps = {
  /** What is under way. */
  label: string;
  /** How far along it is, 0 to 100. */
  value: number;
  /** Stopped before the end: the tape is let go. */
  cancelled?: boolean;
  onCancel?: () => void;
  onRetry?: () => void;
  className?: string;
};

/** One mark every two per cent, a longer one every ten. */
const MARKS = Array.from({ length: 49 }, (_, i) => (i + 1) * 2);

/**
 * A progress bar that pulls out like a tape measure. The marks are printed on the fill, so they come
 * out with it. Cancel and it whips back in and clacks against the start; finish and it locks.
 */
export function TapeProgress({ label, value, cancelled = false, onCancel, onRetry, className }: TapeProgressProps) {
  const reduce = useReduceMotion();
  const to = cancelled ? 0 : Math.min(100, Math.max(0, value));
  const done = !cancelled && to >= 100;

  /** How much tape is out, 0 to 1. */
  const out = useMotionValue(to / 100);
  const knock = useMotionValue(0);
  const tab = useMotionValue(0);
  const tape = useTransform(out, (p) => `${(Math.min(1, p) - 1) * 100}%`);
  const end = useTransform(out, (p) => `${Math.min(1, p) * 100}%`);
  const read = useTransform(out, (p) => `${Math.round(Math.min(1, Math.max(0, p)) * 100)}%`);

  const was = React.useRef({ cancelled, done });
  React.useEffect(() => {
    const before = was.current;
    was.current = { cancelled, done };
    if (reduce) {
      out.jump(to / 100);
      return;
    }
    if (cancelled) {
      if (before.cancelled) return;
      // Wound in by a spring: slow to start, flat out by the time it hits.
      const far = out.get();
      const time = 0.16 + far * 0.2;
      const slack = 0.012 + far * 0.022;
      animate(out, [null, 0, slack, 0], {
        duration: time + 0.16,
        times: [0, time / (time + 0.16), (time + 0.07) / (time + 0.16), 1],
        ease: [[0.6, 0, 0.9, 0.55], "easeOut", "easeIn"],
      });
      const hard = 2 + far * 5;
      animate(knock, [0, -hard, hard * 0.35, 0], { delay: time, duration: 0.34, times: [0, 0.2, 0.55, 1], ease: "easeOut" });
      animate(tab, [0, 24, 0, -20, 9, 0], { duration: time + 0.4, times: [0, 0.25, time / (time + 0.4), 0.75, 0.88, 1] });
      const clack = window.setTimeout(() => cue("type", { emphasis: "strong" }), time * 1000);
      return () => window.clearTimeout(clack);
    }
    if (done) {
      if (before.done) return;
      animate(out, 1, { duration: 0.2, ease: [0.5, 0, 0.9, 0.6] });
      animate(knock, [0, 4, -1.5, 0], { delay: 0.2, duration: 0.32, times: [0, 0.22, 0.6, 1], ease: "easeOut" });
      animate(tab, 0, { duration: 0.1 });
      const lock = window.setTimeout(() => cue("success"), 200);
      return () => window.clearTimeout(lock);
    }
    // Each pull draws it on and lets the hook swing a little.
    const pull = to / 100 - out.get();
    animate(out, to / 100, { type: "spring", visualDuration: 0.34, bounce: 0.12 });
    if (pull > 0.015) animate(tab, [null, -Math.min(14, 4 + pull * 90), 4, 0], { duration: 0.5, times: [0, 0.25, 0.6, 1] });
  }, [to, cancelled, done, reduce, out, knock, tab]);

  const act = cancelled ? onRetry : done ? undefined : onCancel;
  const Icon = cancelled ? RotateCcw : done ? Check : X;
  const state = cancelled ? "cancelled" : done ? "done" : "running";

  return (
    <div className={cn("w-full text-[14px] text-(--lib-ink)", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span className="shrink-0 text-(--lib-muted)">
          {state === "cancelled" ? "Cancelled" : state === "done" ? "Done" : <motion.span className="tabular-nums">{read}</motion.span>}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2.5">
        <motion.div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(to)}
          aria-valuetext={state === "cancelled" ? "Cancelled" : undefined}
          className="relative h-3.5 flex-1"
          style={{ x: knock }}
        >
          <div className="absolute inset-0 overflow-hidden rounded-[5px] bg-[color-mix(in_oklab,var(--lib-ink)_12%,transparent)]">
            <motion.div className="absolute inset-0 bg-(--lib-ink) will-change-transform" style={{ x: tape }}>
              {/* Counted from the hook, the way they are on a tape. */}
              <motion.div className="absolute inset-0" initial={false} animate={{ opacity: done ? 0 : 1 }} transition={{ duration: 0.25 }}>
                {MARKS.map((at) => (
                  <span
                    key={at}
                    className="absolute bottom-0 w-px bg-(--ground) opacity-45"
                    style={{ right: `${at}%`, height: at % 10 ? 4 : 8 }}
                  />
                ))}
              </motion.div>
            </motion.div>
          </div>
          {/* the hook on the end */}
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 will-change-transform" style={{ x: end }}>
            <motion.span
              className="absolute -top-[3px] -left-[3px] h-5 w-1 origin-top rounded-full bg-(--lib-ink)"
              style={{ rotate: tab }}
              initial={false}
              animate={{ scaleY: done ? 0.7 : 1, opacity: done ? 0 : 1 }}
              transition={{ duration: 0.15, delay: done ? 0.2 : 0 }}
            />
          </motion.div>
        </motion.div>
        <button
          type="button"
          aria-label={state === "cancelled" ? "Try again" : state === "done" ? "Done" : "Cancel"}
          aria-disabled={!act || undefined}
          onClick={act}
          className="relative grid size-8 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-[10px] text-(--lib-muted) outline-2 outline-transparent transition-colors hover:bg-[color-mix(in_oklab,var(--lib-ink)_9%,transparent)] hover:micro-tint hover:text-(--lib-ink) focus-visible:outline-focus-ring aria-disabled:cursor-default aria-disabled:bg-transparent aria-disabled:text-(--lib-ink)"
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={state}
              className="grid place-items-center"
              initial={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0, rotate: cancelled ? 90 : 0 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
              transition={{ type: "spring", visualDuration: 0.18, bounce: 0.3, delay: done ? 0.18 : 0 }}
            >
              <Icon aria-hidden className="size-4" strokeWidth={2.4} />
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
    </div>
  );
}
