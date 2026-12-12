"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  type MotionStyle,
  type Transition,
} from "motion/react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import useMeasure from "react-use-measure";
import { cn } from "../../../../lib/utils";
import { EASE_OUT } from "../../shared/easing";
import { useMorphShell } from "./morph-shell";

// The pieces every morphing micro component here is built from: one surface that
// changes shape at its real size, elements that travel between its views, text that
// swaps with an eased width, and view states that are safe to come back to.

// Growing opens on a spring with the faintest settle. Folding closes on a fixed curve
// instead: a spring's long tail keeps the surface a little too big for a while after its
// contents have softened away, which shows as an empty rim. This one ends exactly when
// they do (see cardView), easing in and out so it never looks abrupt.
export const OPEN = { type: "spring", visualDuration: 0.5, bounce: 0.14 } as const;
export const FOLD = { duration: 0.36, ease: [0.4, 0, 0.2, 1] } as const;
const TEXT_SPRING = { type: "spring", visualDuration: 0.5, bounce: 0 } as const;

// Leaving: a slow start, then away. Content stays readable while the surface folds
// around it, and is gone by the time the next view's parts arrive.
export const EASE_IN = [0.55, 0, 1, 0.45] as const;

/**
 * Views inside a MorphSurface come in two sizes, and leave differently.
 *
 * A small view (a pill) leaves at once: the big view taking its place grows out of
 * it, and its own text must not linger under the new content.
 *
 * A big view (a card, a list) never vanishes ahead of the surface: it stays while the
 * surface folds around it, clipped by the shrinking edge, and softens away (a fade, a
 * touch smaller toward the top, a slight blur) over the fold's own length. So the
 * surface is never an empty shape, and the small view's parts, timed to arrive after
 * this, never land on top of it.
 *
 * Neither fades in as a whole (elements arriving in it from the other view would be
 * hidden on the way); their own parts fade in with `fade`. `show` matters: pressing
 * again while a view is on its way out brings that same view back, and the label
 * carries down to its parts, so none stays faded out.
 */
export const pillView = {
  variants: {
    hidden: { opacity: 1 },
    show: { opacity: 1 },
    exit: { opacity: 0, transition: { duration: 0.08, ease: EASE_OUT } },
  },
  initial: "hidden",
  animate: "show",
  exit: "exit",
} as const;

export const cardView = {
  variants: {
    hidden: { opacity: 1, scale: 1, filter: "blur(0px)" },
    show: { opacity: 1, scale: 1, filter: "blur(0px)" },
    exit: { opacity: 0, scale: 0.97, filter: "blur(2px)", transition: { duration: 0.34, ease: EASE_IN } },
  },
  initial: "hidden",
  animate: "show",
  exit: "exit",
  style: { originY: 0 },
} as const;

/**
 * A part of a view that doesn't travel. It settles in after `delay`: early in a big
 * view (the growing surface already reveals it), late in a small one (after the big
 * view has gone). Leaving, it does nothing of its own; its view decides.
 */
export const fade = (delay = 0.1) => ({
  hidden: { opacity: 0, y: 4 },
  show: { opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE_OUT, delay } },
  exit: {},
});

// When a small view's own parts come in: just after a big view has softened away.
export const AFTER_FOLD = 0.24;

/**
 * One surface that changes shape. Each view is a keyed child; the surface animates its
 * real width and height to whichever view it holds (see useMorphShell), so text and
 * corners never stretch. `grow` picks the spring: open while growing, fold while
 * shrinking. Shared elements ride the same spring, so everything lands together.
 *
 * `fill` fades the surface's own background (0 lets its children stand as separate
 * pieces on the page). While it is 0 the surface doesn't clip either: with nothing to
 * see of it, an invisible edge cutting through its pieces would look like a mistake.
 * The background comes back a beat after the surface starts to narrow, so it never
 * shows as a wide, empty shape around the one piece that remains.
 * `tint` swaps the background's colour (it eases over), for a view that becomes a coloured pill.
 * `spring` replaces both of those with one transition, for a surface that should settle
 * the same way in both directions.
 * `outside` renders beside the surface, unclipped and beneath it. `contentStyle` goes on
 * the box that holds the views (an SVG filter over all of them, say).
 */
export function MorphSurface({
  id,
  shape,
  grow,
  radius = 22,
  fill = 1,
  tint,
  fillClassName,
  rootRef,
  shellStyle,
  className,
  outside,
  contentStyle,
  spring: springOverride,
  children,
}: {
  id: string;
  shape: unknown;
  grow: boolean;
  radius?: number;
  fill?: number;
  tint?: string;
  /** Replaces the default white/near-black surface, e.g. for a library pan. */
  fillClassName?: string;
  rootRef?: RefObject<HTMLDivElement | null>;
  shellStyle?: MotionStyle;
  className?: string;
  outside?: ReactNode;
  contentStyle?: MotionStyle;
  spring?: Transition;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const spring = springOverride ?? (grow ? OPEN : FOLD);
  const { shell, content, width, height } = useMorphShell(() => spring, reduce, shape);
  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <LayoutGroup id={id}>
        <div ref={rootRef} className={cn("relative inline-flex justify-center", className)}>
          <motion.div
            ref={shell}
            style={{ width, height, ...shellStyle }}
            initial={false}
            animate={{ borderRadius: radius }}
            transition={spring}
            className={cn("relative z-10 flex items-start justify-center text-foreground", fill === 0 ? "overflow-visible" : "overflow-hidden")}
          >
            <motion.span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 transition-colors duration-200",
                fillClassName ?? "bg-white dark:bg-zinc-900",
                tint,
              )}
              initial={false}
              animate={{ opacity: fill }}
              transition={fill === 0 ? { duration: 0.12, ease: EASE_OUT } : { duration: 0.2, ease: EASE_OUT, delay: 0.16 }}
            />
            <motion.div ref={content} style={contentStyle} className="relative w-max shrink-0 [&>[data-motion-pop-id]]:pointer-events-none">
              <AnimatePresence mode="popLayout" initial={false}>
                {children}
              </AnimatePresence>
            </motion.div>
          </motion.div>
          {outside}
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

/**
 * A piece of text (or anything) that is the same element in two views. It keeps its
 * natural width (inline-block, never stretched by a flex column), so the flight only
 * moves it and never scales the letters. No crossfade: two identical copies fading
 * against each other dip in brightness mid-way, which reads as a flicker.
 */
export function Shared({
  id,
  className,
  opacity,
  transition,
  rise,
  children,
}: {
  id: string;
  className?: string;
  /**
   * [arriving at, settling to]: eases between how strongly it reads in the two places it
   * travels between. Applied to an inner layer: Motion manages the travelling element's
   * own opacity as it hands over, and would snap a tone set there back mid-way.
   */
  opacity?: [number, number];
  /** Extra layout timing, e.g. a short delay so it lands just after a neighbour. */
  transition?: Transition;
  /**
   * Arrive from this far below the straight path, rising only at the end: a curved
   * flight that passes under neighbours on the same line instead of through them.
   */
  rise?: number;
  children: ReactNode;
}) {
  const inner = opacity || rise;
  return (
    <motion.span
      layoutId={id}
      layoutCrossfade={false}
      transition={transition ? { layout: transition } : undefined}
      className={cn("inline-block whitespace-nowrap", className)}
    >
      {inner ? (
        <motion.span
          className="inline-block"
          initial={{ opacity: opacity?.[0] ?? 1, y: rise ?? 0 }}
          animate={{ opacity: opacity?.[1] ?? 1, y: 0 }}
          // Holds low for most of the flight, then comes up as it lands.
          transition={{ opacity: { duration: 0.3, ease: EASE_OUT }, y: { duration: 0.4, ease: EASE_IN } }}
        >
          {children}
        </motion.span>
      ) : (
        children
      )}
    </motion.span>
  );
}

/**
 * Text that swaps simply: the old words fade out softly while the new ones fade up
 * into place. Its width is measured (on an invisible copy) and animated on a spring,
 * so whatever holds it eases to the new size instead of jumping, and the words never
 * reach past that width onto what sits beside them.
 */
export function SwapText({ text }: { text: string }) {
  const reduce = useReduceMotion();
  const [measure, { width }] = useMeasure();
  // Always an explicit width, never auto: until the new text has been measured the old
  // width holds, so the layout (and the surface around it) never snaps for a frame.
  const w = useMotionValue<number | "auto">("auto");
  useEffect(() => {
    if (!width) return;
    if (w.get() === "auto" || reduce) w.jump(width);
    else {
      const run = animate(w, width, TEXT_SPRING);
      return () => run.stop();
    }
  }, [width, reduce, w]);

  return (
    // Clipped sideways: new, wider words are revealed as the width grows instead of
    // spilling over whatever sits beside them; descenders stay free vertically.
    <motion.span style={{ width: w }} className="relative inline-flex overflow-x-clip whitespace-pre">
      <span ref={measure} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 whitespace-pre">
        {text}
      </span>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={text}
          initial={{ opacity: 0, y: 4, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.3, ease: EASE_OUT, delay: 0.08 } }}
          exit={{ opacity: 0, filter: "blur(4px)", transition: { duration: 0.16, ease: EASE_OUT } }}
          className="inline-block whitespace-pre"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

/** Focus follows the shape for keyboard users: into `openSelector` on opening, back to `closedSelector` once folded. */
export function useFollowFocus(open: boolean, root: RefObject<HTMLElement | null>, openSelector: string, closedSelector: string) {
  const was = useRef(open);
  useEffect(() => {
    // Never on mount: only when the shape actually flips.
    if (was.current === open) return;
    was.current = open;
    const el = root.current;
    if (!el || !(el.contains(document.activeElement) || document.activeElement === document.body)) return;
    // Back to the closed view only once it has folded, so its focus tint never shows over the shrinking surface.
    const t = setTimeout(() => el.querySelector<HTMLElement>(open ? openSelector : closedSelector)?.focus({ preventScroll: true }), open ? 60 : 400);
    return () => clearTimeout(t);
    // Only when the shape flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
