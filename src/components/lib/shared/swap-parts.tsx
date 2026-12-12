"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import Scritto from "@scritto/react";
import { cn } from "../../../lib/utils";
import { EASE_OUT } from "./easing";
import { useReduceMotion } from "./use-reduce-motion";

// Small pieces that change in place: a label that blurs into the next, text that rolls only the
// characters that change, and a spinner.

export const ROLL = { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)" } as const;

/**
 * A swap in place for small things (a label, an icon, a control): both faces share
 * one grid cell, so the old one blurs out exactly where the new one blurs in. Nothing
 * is lifted out of the flow and nothing is positioned, so it can't jump.
 */
export function Crossfade({ id, children, className, faceClassName }: { id: string; children: ReactNode; className?: string; faceClassName?: string }) {
  const reduce = useReduceMotion();
  return (
    <span className={cn("inline-grid place-items-center", className)}>
      <AnimatePresence initial={false}>
        <motion.span
          key={id}
          className={cn("flex items-center justify-center gap-[0.3em] whitespace-nowrap [grid-area:1/1]", faceClassName)}
          initial={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(5px)", scale: 0.96 }}
          animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(5px)", scale: 0.96 }}
          transition={{ duration: reduce ? 0.1 : 0.26, ease: EASE_OUT }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Text that rolls only the characters that change. */
export function Roll({ value, trend = 1, reduce, className }: { value: string; trend?: 1 | -1; reduce: boolean; className?: string }) {
  return <Scritto value={value} trend={trend} transition={reduce ? { duration: 0 } : ROLL} className={className} />;
}

export function Spinner({ className }: { className?: string }) {
  const reduce = useReduceMotion();
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn("size-4", !reduce && "animate-spin [animation-duration:0.8s]", className)}>
      <circle cx={8} cy={8} r={6} fill="none" strokeWidth={2} className="stroke-current opacity-25" />
      <circle cx={8} cy={8} r={6} fill="none" strokeWidth={2} strokeLinecap="round" pathLength={100} strokeDasharray="30 70" className="stroke-current" />
    </svg>
  );
}
