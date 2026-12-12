"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import Scritto from "@scritto/react";
import useMeasure from "react-use-measure";
import { cn } from "../../../lib/utils";
import { EASE_OUT } from "../shared/easing";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { kit } from "./surfaces";

// The parts every AI kit component is built from. One motion vocabulary for the set,
// quick but never abrupt:
//
//   FADE     things that appear or swap in place: 220ms, quick start, soft landing
//   SPRING   things that move, morph or resize (a highlight, a shared element): a hint of give
//   POP      small marks that land (a check, a count pill): one soft overshoot
//   HEIGHT   a card growing to fit its new content: a spring, so a new target mid-flight
//            carries the velocity on instead of restarting
//
// Entering content blurs up 4px; leaving content blurs out where it stood. Nothing
// animates its own height: the card measures its content and glides to it.
//
// Anything that leaves inside an AutoHeight uses AnimatePresence mode "popLayout": it is
// lifted out of the flow at once, so the height moves while it fades, never after it.
// Never nest one AutoHeight in another; the outer one would chase the inner.
//
// Numbers use tabular figures in the text face (.num); mono is for code and paths.

export { kit, EASE_OUT, useReduceMotion };
export type TaskStatus = "pending" | "active" | "approval" | "failed" | "done" | "skipped";

export const FADE = { duration: 0.22, ease: EASE_OUT } as const;
export const SPRING = { type: "spring", visualDuration: 0.3, bounce: 0.12 } as const;
export const POP = { type: "spring", visualDuration: 0.32, bounce: 0.3 } as const;
export const HEIGHT = { type: "spring", visualDuration: 0.3, bounce: 0 } as const;
export const ROLL = { duration: 280, easing: "cubic-bezier(0.32, 0.72, 0, 1)" } as const;

/** Enter/exit for a piece of content: blur up in, blur out in place. */
export function rise(reduce: boolean, delay = 0) {
  return {
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(3px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)", transition: { ...FADE, delay: reduce ? 0 : delay } },
    exit: reduce ? { opacity: 0, transition: { duration: 0.1 } } : { opacity: 0, filter: "blur(3px)", transition: { duration: 0.14, ease: EASE_OUT } },
  };
}

/** One raised field pan: the card. */
export function KitCard({ label, className, panClassName, children }: { label: string; className?: string; panClassName?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn(kit.kit, kit.card, "relative w-full", className, panClassName)}>
      {children}
    </section>
  );
}

/**
 * A tray holding one content pan, with a row on the tray itself under the pan (meta on
 * the left, actions on the right). The tray is the only raised surface; the pan is flat.
 */
export function TrayCard({ label, className, panClassName, footer, after, children }: { label: string; className?: string; panClassName?: string; footer?: ReactNode; after?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn(kit.kit, kit.tray, "relative w-full rounded-[22px] p-1", className)}>
      <div className={cn(kit.trayPan, "relative rounded-[18px]", panClassName)}>{children}</div>
      {footer ? <div className="relative flex min-h-11 items-center gap-1 px-1.5 pt-1">{footer}</div> : null}
      {after}
    </section>
  );
}

/**
 * Glides to the measured height of its content. It always clips (content can never
 * paint outside for a frame before the move starts, which reads as a stutter) and
 * leaves a 6px margin around the content so raised shadows aren't cut off.
 */
export function AutoHeight({ children, className, innerClassName }: { children: ReactNode; className?: string; innerClassName?: string }) {
  const reduce = useReduceMotion();
  const [ref, bounds] = useMeasure();
  return (
    <motion.div
      className={cn("relative -m-1.5 overflow-hidden", className)}
      initial={false}
      // width is always > 0 once measured, so an empty body still animates to its padding
      animate={{ height: bounds.width ? bounds.height : "auto" }}
      transition={reduce ? { duration: 0 } : HEIGHT}
    >
      <div ref={ref} className="relative p-1.5">
        <div className={cn("relative", innerClassName)}>{children}</div>
      </div>
    </motion.div>
  );
}

/** Two faces in one grid cell: the old one blurs out exactly where the new one blurs in. */
export function Swap({ id, children, className, align = "start" }: { id: string; children: ReactNode; className?: string; align?: "start" | "center" | "end" }) {
  const reduce = useReduceMotion();
  return (
    <span className={cn("inline-grid grid-cols-[minmax(0,1fr)]", align === "center" ? "justify-items-center" : align === "end" ? "justify-items-end" : "justify-items-start", className)}>
      <AnimatePresence initial={false}>
        <motion.span
          key={id}
          className="col-start-1 row-start-1 flex min-w-0 items-center"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(2px)", scale: 0.98 }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)", scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(2px)", scale: 0.98, transition: { duration: 0.14, ease: EASE_OUT } }}
          transition={reduce ? { duration: 0.1 } : FADE}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * A swap for content that can change height (a wrapped line, a paragraph): the old
 * face is popped out of the flow and fades where it stood, so the box sizes to the
 * new face at once and a surrounding AutoHeight glides there in one move.
 */
export function SwapBlock({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const reduce = useReduceMotion();
  return (
    <div className={cn("relative", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={id}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(3px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(3px)", transition: { duration: 0.14, ease: EASE_OUT } }}
          transition={reduce ? { duration: 0.1 } : FADE}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** A number that rolls only the digits that change. */
export function Count({ value, className }: { value: number | string; className?: string }) {
  const reduce = useReduceMotion();
  return <Scritto value={typeof value === "number" ? String(value) : value} transition={reduce ? { duration: 0 } : ROLL} className={cn("tabular-nums", className)} />;
}

/** Elapsed milliseconds while `running`; freezes when it stops. */
export function useElapsed(running: boolean, step = 100) {
  const [ms, setMs] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (!running) return;
    start.current = performance.now() - ms;
    const id = setInterval(() => setMs(performance.now() - (start.current ?? 0)), step);
    return () => clearInterval(id);
    // ms is read once to resume from where it froze
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, step]);
  return ms;
}

export const seconds = (ms: number) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 1000)}s`);

export function Chevron({ open, className, up = false }: { open: boolean; className?: string; up?: boolean }) {
  return <MorphIcon name={open !== up ? "chevronUp" : "chevronDown"} className={className} />;
}

/*
 * Morphing icons. Every shape is the same two three-point strokes, so any icon can
 * turn into any other: the points glide and the strokes bend on the way. A plus turns
 * into a check, a check into a cross, a chevron flips by folding through flat.
 */
const MORPH = {
  plus: [[8, 3.5], [8, 8], [8, 12.5], [3.5, 8], [8, 8], [12.5, 8]],
  minus: [[3.5, 8], [8, 8], [12.5, 8], [3.5, 8], [8, 8], [12.5, 8]],
  check: [[3.6, 8.4], [6.5, 11.2], [12.4, 4.9], [3.6, 8.4], [6.5, 11.2], [12.4, 4.9]],
  close: [[4.6, 4.6], [8, 8], [11.4, 11.4], [11.4, 4.6], [8, 8], [4.6, 11.4]],
  chevronDown: [[4.5, 6.25], [8, 9.75], [11.5, 6.25], [4.5, 6.25], [8, 9.75], [11.5, 6.25]],
  chevronUp: [[4.5, 9.75], [8, 6.25], [11.5, 9.75], [4.5, 9.75], [8, 6.25], [11.5, 9.75]],
  chevronRight: [[6.25, 4.5], [9.75, 8], [6.25, 11.5], [6.25, 4.5], [9.75, 8], [6.25, 11.5]],
  arrowUp: [[8, 13], [8, 8], [8, 3.25], [3.75, 7.5], [8, 3.25], [12.25, 7.5]],
  arrowRight: [[3, 8], [8, 8], [13, 8], [8.75, 3.75], [13, 8], [8.75, 12.25]],
  pause: [[5.75, 4], [5.75, 8], [5.75, 12], [10.25, 4], [10.25, 8], [10.25, 12]],
  equals: [[3.75, 6], [8, 6], [12.25, 6], [3.75, 10], [8, 10], [12.25, 10]],
} satisfies Record<string, number[][]>;

export type MorphName = keyof typeof MORPH;

const morphPath = (n: MorphName) => {
  const p = MORPH[n];
  return `M${p[0]}L${p[1]}L${p[2]}M${p[3]}L${p[4]}L${p[5]}`;
};

/** `from` starts a freshly mounted icon as another shape, so it morphs in (for icons that fly between faces). */
export function MorphIcon({ name, from, className, strokeWidth = 1.6 }: { name: MorphName; from?: MorphName; className?: string; strokeWidth?: number }) {
  const reduce = useReduceMotion();
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <motion.path initial={from && !reduce ? { d: morphPath(from) } : false} animate={{ d: morphPath(name) }} transition={reduce ? { duration: 0 } : { type: "spring", visualDuration: 0.32, bounce: 0.2 }} />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Status glyph: one mark per TaskStatus, shared by every component           */
/* -------------------------------------------------------------------------- */

const GLYPH_FILL: Record<TaskStatus, string> = {
  pending: "transparent",
  active: "transparent",
  approval: "var(--caution-soft)",
  failed: "var(--critical)",
  done: "var(--success)",
  skipped: "var(--lib-layer)",
};

/**
 * pending a dashed ring · active a turning arc · approval an amber disc with a
 * breathing dot · failed a red disc with a cross · done a green disc whose tick
 * draws · skipped a grey disc with a dash. Faces swap in one cell with a soft pop.
 */
export function StatusGlyph({ status, size = 16, className }: { status: TaskStatus; size?: number; className?: string }) {
  const reduce = useReduceMotion();
  return (
    <span aria-hidden className={cn("inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        <motion.svg
          key={status}
          viewBox="0 0 16 16"
          className="col-start-1 row-start-1"
          style={{ width: size, height: size }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
          transition={reduce ? { duration: 0.1 } : { scale: POP, opacity: { duration: 0.18 } }}
        >
          {status === "pending" && <circle cx={8} cy={8} r={6} fill="none" stroke="var(--lib-faint)" strokeWidth={1.4} strokeDasharray="2.2 2.4" />}
          {status === "active" && (
            <g className={reduce ? undefined : "origin-center animate-spin [animation-duration:0.9s]"} style={{ transformBox: "fill-box" }}>
              <circle cx={8} cy={8} r={6} fill="none" stroke="var(--lib-layer)" strokeWidth={1.6} />
              <circle cx={8} cy={8} r={6} fill="none" stroke="var(--lib-ink)" strokeWidth={1.6} strokeLinecap="round" pathLength={100} strokeDasharray="28 72" />
            </g>
          )}
          {status !== "pending" && status !== "active" && <circle cx={8} cy={8} r={7} fill={GLYPH_FILL[status]} />}
          {status === "approval" && (
            <motion.circle cx={8} cy={8} r={2.6} fill="var(--caution)" animate={reduce ? undefined : { opacity: [1, 0.45, 1] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }} />
          )}
          {status === "done" && (
            <motion.path d="M5 8.3 7.1 10.4 11.1 6" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.26, ease: EASE_OUT, delay: 0.08 }} />
          )}
          {status === "failed" && <path d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />}
          {status === "skipped" && <path d="M5.5 8h5" fill="none" stroke="var(--lib-muted)" strokeWidth={1.6} strokeLinecap="round" />}
        </motion.svg>
      </AnimatePresence>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Icons (16px, 1.5 stroke)                                                   */
/* -------------------------------------------------------------------------- */

const PATHS = {
  search: "M7.25 12a4.75 4.75 0 1 0 0-9.5 4.75 4.75 0 0 0 0 9.5ZM13.5 13.5l-2.9-2.9",
  read: "M4 2.75h5l3 3v7.5H4zM9 2.75v3h3M6 8.5h4M6 10.75h4",
  edit: "M10.6 3.15l2.25 2.25-7.1 7.1-2.85.6.6-2.85zM9.4 4.35l2.25 2.25",
  run: "M2.75 3.5h10.5v9H2.75zM5 7l1.75 1.5L5 10M8.25 10.25h2.5",
  web: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM2.5 8h11M8 2.5c1.6 1.6 2.2 3.4 2.2 5.5S9.6 11.9 8 13.5C6.4 11.9 5.8 10.1 5.8 8S6.4 4.1 8 2.5Z",
  write: "M4 2.75h5l3 3v7.5H4zM9 2.75v3h3M8 7.75v3.5M6.25 9.5h3.5",
  plus: "M8 3.5v9M3.5 8h9",
  close: "m4.75 4.75 6.5 6.5m0-6.5-6.5 6.5",
  check: "m3.75 8.25 2.75 2.75 5.75-6",
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  warn: "M8 2.75 14 13H2zM8 6.5v3M8 11.4v.1",
  compress: "M5 2.75 8 5.5l3-2.75M5 13.25 8 10.5l3 2.75M3 8h10",
  pie: "M8 2.5a5.5 5.5 0 1 0 5.5 5.5H8zM10 1.75a4.75 4.75 0 0 1 4.25 4.25H10z",
  shield: "M8 2.25 13 4v4c0 3-2.2 5-5 5.75C5.2 13 3 11 3 8V4z",
  person: "M8 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3.25 13.5c.6-2.3 2.4-3.75 4.75-3.75s4.15 1.45 4.75 3.75",
  wallet: "M2.75 4.75h10.5v8H2.75zM2.75 4.75l7.5-2v2M10.5 8.75h.01",
  clock: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 5v3.25l2 1.25",
  pin: "M8 14s4.25-3.9 4.25-7.25a4.25 4.25 0 0 0-8.5 0C3.75 10.1 8 14 8 14ZM8 8.25a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  sparkle: "M8 2.5c.4 2.7 1.8 4.1 4.5 4.5-2.7.4-4.1 1.8-4.5 4.5-.4-2.7-1.8-4.1-4.5-4.5 2.7-.4 4.1-1.8 4.5-4.5Z",
  send: "M8 13V3.5M4 7.25 8 3.25l4 4",
  copy: "M5.5 5.5V3.75c0-.55.45-1 1-1h5.75c.55 0 1 .45 1 1v5.75c0 .55-.45 1-1 1H10.5M3.75 5.5h5.75c.55 0 1 .45 1 1v5.75c0 .55-.45 1-1 1H3.75c-.55 0-1-.45-1-1V6.5c0-.55.45-1 1-1Z",
  retry: "M13 8a5 5 0 1 1-1.46-3.54M13 3v2.75h-2.75",
  branch: "M5 3v6.5M5 9.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM11 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM11 6.5c0 2.5-2 3-6 3",
  thumbUp: "M5.25 7.25v6H3.5a.75.75 0 0 1-.75-.75V8a.75.75 0 0 1 .75-.75h1.75Zm0 0 2.5-4.5c.9 0 1.6.75 1.5 1.65L9 6.75h3.1c.8 0 1.4.75 1.2 1.55l-1 4a1.25 1.25 0 0 1-1.2.95H5.25",
  thumbDown: "M10.75 8.75v-6h1.75c.4 0 .75.35.75.75V8c0 .4-.35.75-.75.75h-1.75Zm0 0-2.5 4.5c-.9 0-1.6-.75-1.5-1.65L7 9.25H3.9c-.8 0-1.4-.75-1.2-1.55l1-4A1.25 1.25 0 0 1 4.9 2.75h5.85",
  attach: "M12.5 7.5 8 12a3 3 0 0 1-4.25-4.25l4.75-4.75a2 2 0 0 1 2.85 2.85L6.6 10.6a1 1 0 0 1-1.42-1.42L9.5 4.9",
  image: "M2.75 3.25h10.5v9.5H2.75zM2.75 10.5l3-3 2.5 2.5 1.75-1.75 3.25 3.25M10.25 6.25h.01",
  link: "M6.75 9.25a2.5 2.5 0 0 0 3.5 0l2-2a2.5 2.5 0 0 0-3.5-3.5l-.6.6M9.25 6.75a2.5 2.5 0 0 0-3.5 0l-2 2a2.5 2.5 0 0 0 3.5 3.5l.6-.6",
  slash: "M10.5 2.75 5.5 13.25",
  bolt: "M8.75 2.25 3.75 9h4l-.5 4.75 5-6.75h-4z",
  brain: "M6 13V3.5a2 2 0 0 0-3 2.25A2.25 2.25 0 0 0 3 10a2 2 0 0 0 3 3ZM10 13V3.5a2 2 0 0 1 3 2.25A2.25 2.25 0 0 1 13 10a2 2 0 0 1-3 3Z",
  globe: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM2.5 8h11",
  external: "M9.25 3h3.75v3.75M13 3 7.75 8.25M11.5 9.25v3.5h-8.25V4.5h3.5",
  database: "M3.25 4.5c0-1 2.1-1.75 4.75-1.75s4.75.75 4.75 1.75v7c0 1-2.1 1.75-4.75 1.75s-4.75-.75-4.75-1.75zM3.25 4.5c0 1 2.1 1.75 4.75 1.75s4.75-.75 4.75-1.75M3.25 8c0 1 2.1 1.75 4.75 1.75S12.75 9 12.75 8",
  book: "M3 3.25h4c.55 0 1 .45 1 1v8.5c0-.55-.45-1-1-1H3zM13 3.25H9c-.55 0-1 .45-1 1v8.5c0-.55.45-1 1-1h4z",
  code: "M5.75 4.75 2.5 8l3.25 3.25M10.25 4.75 13.5 8l-3.25 3.25",
  flask: "M6.25 2.75v4L3 12.25c-.4.7.1 1.5.9 1.5h8.2c.8 0 1.3-.8.9-1.5L9.75 6.75v-4M5.5 2.75h5M4.6 10h6.8",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A +added −removed pair, in mono. */
export function DiffCount({ added, removed, className, roll = false }: { added?: number; removed?: number; className?: string; roll?: boolean }) {
  return (
    <span className={cn(kit.num, "inline-flex gap-1.5 text-[12px] font-medium", className)}>
      {added != null && <span className="text-[var(--success)]">+{roll ? <Count value={added} /> : added}</span>}
      {removed != null && <span className="text-[var(--critical)]">−{roll ? <Count value={removed} /> : removed}</span>}
    </span>
  );
}

/** The demo stage: anchored near the top so cards grow downward only. */
export function KitStage({ children, onRestart, below }: { children: ReactNode; onRestart?: () => void; below?: ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-start overflow-y-auto px-5 pt-[9vh] pb-10">
      {children}
      {below}
      {onRestart ? (
        <button
          type="button"
          onClick={onRestart}
          className="mt-5 h-8 cursor-pointer rounded-full px-3 text-[12.5px] font-medium text-[var(--lib-muted)] outline-none transition-colors hover:bg-[var(--lib-tray)] hover:text-[var(--lib-ink)] focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]"
        >
          Start over
        </button>
      ) : null}
    </div>
  );
}

/** The user's message in a demo thread. */
export function UserBubble({ children }: { children: ReactNode }) {
  return <p className={cn(kit.kit, kit.bubble, "ml-auto w-fit max-w-[85%] rounded-[18px] px-4 py-2.5 text-[14px] leading-[22px]")}>{children}</p>;
}
