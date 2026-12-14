"use client";

import { motion } from "motion/react";
import { cn } from "../../../lib/utils";

/** The look of a checkbox: the tick is drawn, and the box gives a small hop as it fills. */
export function TickBox({ state, reduce, delay = 0 }: { state: boolean | "some"; reduce: boolean; /** Seconds to wait. */ delay?: number }) {
  const on = state !== false;
  const at = reduce ? 0 : delay;
  const draw = (shown: boolean) => ({
    initial: false as const,
    animate: { pathLength: shown ? 1 : 0, opacity: shown ? 1 : 0 },
    transition: reduce
      ? { duration: 0 }
      : { pathLength: { duration: shown ? 0.26 : 0.14, delay: at + (shown ? 0.05 : 0), ease: "easeOut" as const }, opacity: { duration: 0.01, delay: at + (shown ? 0.05 : 0.13) } },
  });
  return (
    <motion.span
      aria-hidden
      className="relative grid size-[18px] shrink-0 place-items-center rounded-[6px] bg-[color-mix(in_oklab,var(--lib-ink)_15%,transparent)]"
      initial={false}
      animate={{ scale: on ? [1, 0.82, 1] : 1 }}
      transition={reduce ? { duration: 0 } : { delay: at, duration: 0.34, times: [0, 0.35, 1], ease: ["easeOut", [0.3, 1.9, 0.5, 1]] }}
    >
      <span
        className={cn("absolute inset-0 rounded-[6px] bg-(--lib-ink) transition-opacity duration-150", !on && "opacity-0")}
        style={{ transitionDelay: `${at}s` }}
      />
      <svg viewBox="0 0 18 18" className="relative size-[18px]" fill="none" stroke="var(--ground)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <motion.path d="M5 9.4 7.8 12.2 13 6.4" {...draw(state === true)} />
        <motion.path d="M5.5 9H12.5" {...draw(state === "some")} />
      </svg>
    </motion.span>
  );
}
