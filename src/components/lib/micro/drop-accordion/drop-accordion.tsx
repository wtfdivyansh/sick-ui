"use client";

import { Plus } from "lucide-react";
import { animate, motion, motionValue, useTransform, type MotionValue } from "motion/react";
import { play as cue } from "cuelume";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type DropAccordionItem = { id: string; title: string; content: React.ReactNode };

export type DropAccordionProps = {
  items: DropAccordionItem[];
  /** The row open at first. */
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  className?: string;
};

const ROW = 48;
const GAP = 4;
/** Seconds between one row letting go and the next one up. */
const LAG = 0.028;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** Where row `i` is drawn: where it is heading, but never up inside the ones above it. */
function useTop(aims: MotionValue<number>[], i: number) {
  return useTransform(() => {
    let y = aims[0].get();
    for (let k = 1; k <= i; k++) y = Math.max(aims[k].get(), y + ROW + GAP);
    return y;
  });
}

function Row({
  item,
  index,
  aims,
  open,
  live,
  onToggle,
  measure,
}: {
  item: DropAccordionItem;
  index: number;
  aims: MotionValue<number>[];
  open: boolean;
  /** Open, or the last one that was. The others stay blank when the rows part on the way past. */
  live: boolean;
  onToggle: () => void;
  measure: (el: HTMLElement | null) => void;
}) {
  const id = React.useId();
  const top = useTop(aims, index);
  const below = useTop(aims, index + 1);
  const room = useTransform(() => Math.max(0, below.get() - top.get() - ROW));
  const shown = useTransform(room, (r): "visible" | "hidden" => (r > GAP + 0.5 ? "visible" : "hidden"));
  return (
    <motion.div className="absolute inset-x-0 top-0" style={{ y: top }}>
      <h3 className="m-0">
        <button
          type="button"
          id={`${id}-button`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={onToggle}
          className="relative z-1 flex w-full cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-[14px] bg-(--lib-field) pr-4 pl-4 text-left text-[15px] font-medium text-(--lib-ink) outline-2 -outline-offset-2 outline-transparent select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring"
          style={{ height: ROW }}
        >
          <span className="truncate">{item.title}</span>
          <Plus
            aria-hidden
            strokeWidth={2.25}
            className={cn(
              "size-4 shrink-0 text-(--lib-muted) transition-transform duration-300 ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none",
              open && "rotate-45",
            )}
          />
        </button>
      </h3>
      {/* The words don't move: the rows underneath fall away from in front of them. */}
      <motion.div className="absolute inset-x-0 overflow-hidden" style={{ top: ROW, height: room, visibility: shown }}>
        <div
          ref={measure}
          id={`${id}-panel`}
          role="region"
          aria-labelledby={`${id}-button`}
          inert={!open}
          className={cn("px-4 pt-3 pb-4 text-[14px] leading-[1.55] text-pretty text-(--lib-muted) transition-opacity duration-100", !live && "opacity-0")}
        >
          {item.content}
        </div>
      </motion.div>
    </motion.div>
  );
}

/**
 * An accordion whose rows have weight. Open one and everything below it is let go: the rows drop,
 * bottom one first, and land on each other with a knock. Close it and they are thrown back up
 * against it. Rows never pass through each other, whatever they are interrupted by.
 */
export function DropAccordion({ items, defaultOpen = null, onOpenChange, className }: DropAccordionProps) {
  const [open, setOpen] = React.useState<string | null>(defaultOpen);
  return (
    // A different set of rows is a different stack.
    <Stack
      key={items.map((item) => item.id).join()}
      items={items}
      open={open}
      onToggle={(id) => {
        const next = open === id ? null : id;
        cue("toggle", { direction: next ? "forward" : "back" });
        setOpen(next);
        onOpenChange?.(next);
      }}
      className={className}
    />
  );
}

function Stack({
  items,
  open,
  onToggle,
  className,
}: {
  items: DropAccordionItem[];
  open: string | null;
  onToggle: (id: string) => void;
  className?: string;
}) {
  const reduce = useReduceMotion();
  const count = items.length;
  const at = items.findIndex((item) => item.id === open);
  const [turn, setTurn] = React.useState<{ open: string | null; last: string | null }>({ open, last: null });
  if (turn.open !== open) setTurn({ open, last: turn.open });
  const panels = React.useRef<(HTMLElement | null)[]>([]);
  // Measured once it is on the page, and again whenever the words wrap differently.
  const [tall, setTall] = React.useState<number[]>(() => items.map(() => 0));

  useIsomorphicLayoutEffect(() => {
    const read = () =>
      setTall((before) => {
        const next = panels.current.slice(0, count).map((el) => el?.offsetHeight ?? 0);
        return next.every((h, i) => h === before[i]) ? before : next;
      });
    read();
    const watch = new ResizeObserver(read);
    panels.current.forEach((el) => el && watch.observe(el));
    return () => watch.disconnect();
  }, [count]);

  /** Where row `i` rests; row `count` is the floor. */
  const rest = React.useCallback((i: number) => i * (ROW + GAP) + (at >= 0 && i > at ? tall[at] : 0), [at, tall]);

  // Each row heads for its own place, in `aims`. The last of them is the floor.
  const [aims] = React.useState(() => Array.from({ length: count + 1 }, (_, i) => motionValue(i * (ROW + GAP))));
  const floor = useTop(aims, count);
  const height = useTransform(floor, (y) => y - GAP);
  const was = React.useRef<{ at: number; ready: boolean }>({ at, ready: false });

  useIsomorphicLayoutEffect(() => {
    const before = was.current;
    const ready = tall.some(Boolean);
    const turned = before.ready && before.at !== at;
    was.current = { at, ready };
    if (!turned || reduce) {
      aims.forEach((aim, i) => aim.jump(rest(i)));
      return;
    }
    aims.forEach((aim, i) => {
      const to = rest(i);
      const far = to - aim.get();
      if (Math.abs(far) < 0.5) {
        if (aim.isAnimating()) aim.jump(to);
        return;
      }
      const fall = Math.min(0.3, 0.12 + Math.sqrt(Math.abs(far)) * 0.0105);
      if (far > 0) {
        // Let go from the bottom up. Falling is distance by time squared; then one low bounce.
        const hop = Math.min(9, 3 + far * 0.05) * (i === count ? 0.35 : 1);
        animate(aim, [null, to, to - hop, to], {
          delay: (count - i) * LAG,
          duration: fall + 0.2,
          times: [0, fall / (fall + 0.2), (fall + 0.09) / (fall + 0.2), 1],
          ease: [[0.33, 0, 0.67, 0.33], "easeOut", "easeIn"],
        });
      } else {
        // Thrown up from the top down. Each stops dead against the one above and drops back a touch.
        animate(aim, [null, to, to + 5, to], {
          delay: Math.max(0, i - 1 - Math.max(0, at)) * LAG * 0.7,
          duration: fall + 0.22,
          times: [0, fall / (fall + 0.22), (fall + 0.1) / (fall + 0.22), 1],
          ease: [[0.4, 0.2, 0.7, 0.8], "easeOut", "easeInOut"],
        });
      }
    });
  }, [at, tall, reduce, rest, aims, count]);

  return (
    <div className={cn("w-full rounded-[20px] micro-panel [--panel:var(--lib-tray)] p-1.5", className)}>
      <motion.div className="relative" style={{ height }}>
        {items.map((item, i) => (
          <Row
            key={item.id}
            item={item}
            index={i}
            aims={aims}
            open={item.id === open}
            live={item.id === open || item.id === turn.last}
            onToggle={() => onToggle(item.id)}
            measure={(el) => {
              panels.current[i] = el;
            }}
          />
        ))}
      </motion.div>
    </div>
  );
}
