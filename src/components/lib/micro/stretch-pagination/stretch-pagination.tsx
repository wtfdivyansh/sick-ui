"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type StretchPaginationProps = {
  /** How many pages there are. Meant for up to nine or so, all shown. */
  pages: number;
  page?: number;
  defaultPage?: number;
  onPageChange?: (page: number) => void;
  /** Seconds for the front of the disc to get there, and for the back of it to follow. */
  reach?: number;
  pull?: number;
  className?: string;
};

const CELL = 38;
const DISC = 34;
const INSET = (CELL - DISC) / 2;
/** The thinnest it gets when pulled right out. Still taller than the numbers in it. */
const THIN = 22;
/** How far it leans towards a page that is being pressed, in px. */
const LEAN = 7;

const edge = (page: number) => (page - 1) * CELL + INSET;

/**
 * Page numbers with a disc made of something stretchy. The front of it reaches for the page you
 * picked, drawing it out thin over every number on the way, and then the back lets go and snaps
 * along after it. Two springs, one per end, so it can be sent somewhere else at any moment.
 */
export function StretchPagination({
  pages,
  page,
  defaultPage = 1,
  onPageChange,
  reach = 0.15,
  pull = 0.3,
  className,
}: StretchPaginationProps) {
  const reduce = useReduceMotion();
  const [own, setOwn] = React.useState(defaultPage);
  const current = Math.min(pages, Math.max(1, page ?? own));
  const wide = pages * CELL;

  const left = useMotionValue(edge(current));
  const right = useMotionValue(edge(current) + DISC);
  // A second copy of the numbers, inked, that only shows through the shape of the disc.
  const shape = useTransform(() => {
    const l = left.get();
    const r = right.get();
    const long = Math.max(0, r - l - DISC);
    const tall = THIN + (DISC - THIN) * Math.exp(-long / 46);
    const trim = (CELL - tall) / 2;
    return `inset(${trim.toFixed(2)}px ${(wide - r).toFixed(2)}px ${trim.toFixed(2)}px ${l.toFixed(2)}px round ${DISC}px)`;
  });

  const was = React.useRef(current);
  React.useEffect(() => {
    if (was.current === current) return;
    const on = current > was.current;
    was.current = current;
    const l = edge(current);
    if (reduce) {
      left.jump(l);
      right.jump(l + DISC);
      return;
    }
    const front = { type: "spring", visualDuration: reach, bounce: 0.12 } as const;
    const back = { type: "spring", visualDuration: pull, bounce: 0.22 } as const;
    animate(left, l, on ? back : front);
    animate(right, l + DISC, on ? front : back);
  }, [current, reduce, reach, pull, left, right]);

  const lean = (to: number | null) => {
    if (reduce) return;
    const l = edge(current);
    const way = to === null || to < 1 || to > pages ? 0 : Math.sign(to - current);
    const soft = { type: "spring", visualDuration: 0.14, bounce: 0 } as const;
    animate(left, l + Math.min(0, way * LEAN), soft);
    animate(right, l + DISC + Math.max(0, way * LEAN), soft);
  };

  const go = (to: number) => {
    const next = Math.min(pages, Math.max(1, to));
    if (next === current) return;
    cue("tap");
    if (page === undefined) setOwn(next);
    onPageChange?.(next);
  };

  const pressed = React.useRef(false);
  const press = (to: number) => ({
    onClick: () => {
      pressed.current = false;
      go(to);
    },
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      pressed.current = true;
      lean(to);
    },
    onPointerLeave: () => {
      if (pressed.current) lean(null);
      pressed.current = false;
    },
  });

  const arrow = (way: -1 | 1) => {
    const Icon = way < 0 ? ChevronLeft : ChevronRight;
    const end = way < 0 ? current === 1 : current === pages;
    return (
      <button
        type="button"
        aria-label={way < 0 ? "Previous page" : "Next page"}
        // Not `disabled`, which would drop the focus of whoever is pressing it.
        aria-disabled={end || undefined}
        {...press(current + way)}
        className="grid cursor-pointer touch-manipulation place-items-center rounded-full text-(--lib-ink) outline-2 -outline-offset-2 outline-transparent transition-opacity select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring aria-disabled:cursor-default aria-disabled:opacity-30"
        style={{ width: CELL, height: CELL }}
      >
        <Icon aria-hidden strokeWidth={2.25} className="size-[18px]" />
      </button>
    );
  };

  return (
    <nav aria-label="Pages" className={cn("inline-flex items-center text-[15px] font-medium tabular-nums", className)}>
      {arrow(-1)}
      <div className="relative">
        <ol className="m-0 flex list-none p-0">
          {Array.from({ length: pages }, (_, i) => (
            <li key={i}>
              <button
                type="button"
                aria-label={`Page ${i + 1}`}
                aria-current={i + 1 === current ? "page" : undefined}
                {...press(i + 1)}
                className="grid cursor-pointer touch-manipulation place-items-center rounded-full text-(--lib-muted) outline-2 outline-offset-1 outline-transparent transition-colors duration-150 select-none [-webkit-tap-highlight-color:transparent] hover:text-(--lib-ink) focus-visible:outline-focus-ring"
                style={{ width: CELL, height: CELL }}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
        {/* The ink is a little see-through, so it lies on solid ground to hide the numbers under it. */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex bg-(--ground) bg-[linear-gradient(var(--lib-ink),var(--lib-ink))] text-(--ground) will-change-[clip-path]"
          style={{ clipPath: shape }}
        >
          {Array.from({ length: pages }, (_, i) => (
            <span key={i} className="grid place-items-center" style={{ width: CELL, height: CELL }}>
              {i + 1}
            </span>
          ))}
        </motion.div>
      </div>
      {arrow(1)}
    </nav>
  );
}
