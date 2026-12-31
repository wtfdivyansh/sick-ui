"use client";

import { animate, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type RubberSplitterProps = {
  /** The pane that can be shut. */
  start: React.ReactNode;
  end: React.ReactNode;
  /** Said of the divider, for screen readers. */
  label?: string;
  /** Width of the first pane to begin with, in px. */
  defaultSize?: number;
  /** Narrower than this and it fights back, then snaps shut. */
  min?: number;
  /** The least the second pane is left with. */
  minEnd?: number;
  /** How far it bends, in px. */
  bend?: number;
  onSizeChange?: (size: number) => void;
  className?: string;
};

const GAP = 10;
const CORNER = 18;
const STEP = 24;
/** Nearest the middle of the grip gets to either end. */
const GRIP = CORNER + 20;
const HOME = { type: "spring", visualDuration: 0.36, bounce: 0.16 } as const;
const TWANG = { type: "spring", stiffness: 260, damping: 9 } as const;

/** The edge of a pane down the gap, from top to bottom, bent by `by` px at `at`. */
function edge(x: number, h: number, by: number, at: number, down: boolean) {
  const top = CORNER;
  const end = h - CORNER;
  const p = Math.max(top + 12, Math.min(end - 12, at));
  const a = (p - top) * 0.5;
  const b = (end - p) * 0.5;
  return down
    ? `C${x} ${top + a} ${x + by} ${p - a} ${x + by} ${p}C${x + by} ${p + b} ${x} ${end - b} ${x} ${end}`
    : `C${x} ${end - b} ${x + by} ${p + b} ${x + by} ${p}C${x + by} ${p - a} ${x} ${top + a} ${x} ${top}`;
}

/**
 * Two panes with a rubber divider. Take hold of it and it bends where you have it, the ends trailing
 * after, and twangs when you let go. Pull past the narrowest and it only gives a little, until it
 * lets go all at once and the pane snaps shut. Arrow keys move it, and Enter shuts and opens it.
 */
export function RubberSplitter({
  start,
  end,
  label = "Resize",
  defaultSize = 190,
  min = 130,
  minEnd = 120,
  bend = 30,
  onSizeChange,
  className,
}: RubberSplitterProps) {
  const reduce = useReduceMotion();
  const id = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const wide = useMotionValue(0);
  const tall = useMotionValue(0);
  const [room, setRoom] = React.useState(0);
  const [size, setSize] = React.useState(defaultSize);
  const [held, setHeld] = React.useState(false);
  const shut = size === 0;
  const most = Math.max(min, room - GAP - minEnd);

  // Where the divider is, by its ends, and how far the place you hold is ahead of them.
  const x = useMotionValue(defaultSize);
  const by = useMotionValue(0);
  const at = useSpring(0, { stiffness: 700, damping: 50 });

  /** Past the sides there is nothing to bend into. */
  const bent = useTransform(() => Math.max(-x.get(), Math.min(wide.get() - GAP - x.get(), by.get())));
  const startPath = useTransform(() => {
    const w = Math.max(0, x.get());
    const h = tall.get();
    if (!h) return "";
    const c = Math.min(CORNER, w / 2);
    const r = w - c;
    return `M${c} 0H${r}Q${w} 0 ${w} ${CORNER}${edge(w, h, bent.get(), at.get(), true)}Q${w} ${h} ${r} ${h}H${c}Q0 ${h} 0 ${h - CORNER}V${CORNER}Q0 0 ${c} 0Z`;
  });
  const endPath = useTransform(() => {
    const l = Math.max(0, x.get()) + GAP * Math.min(1, Math.max(0, x.get()) / 40);
    const w = wide.get();
    const h = tall.get();
    if (!h) return "";
    return `M${l + CORNER} 0H${w - CORNER}Q${w} 0 ${w} ${CORNER}V${h - CORNER}Q${w} ${h} ${w - CORNER} ${h}H${l + CORNER}Q${l} ${h} ${l} ${h - CORNER}${edge(l, h, bent.get(), at.get(), false)}Q${l} 0 ${l + CORNER} 0Z`;
  });
  const startClip = useTransform(startPath, (d) => `path("${d}")`);
  const endClip = useTransform(endPath, (d) => `path("${d}")`);
  // What is in a pane is never squashed below the narrowest: it slides out of sight instead.
  const startWide = useTransform(() => Math.max(min, x.get()));
  const startAt = useTransform(() => Math.min(0, x.get() - min));
  const endAt = useTransform(() => Math.max(0, x.get()) + GAP * Math.min(1, Math.max(0, x.get()) / 40));
  // The words make room for the bend, so it never runs over them.
  const endPush = useTransform(() => endAt.get() + Math.max(0, Math.min(16, bent.get() * 0.8)));
  const endWide = useTransform(() => Math.max(0, wide.get() - endAt.get()));
  const gripX = useTransform(
    () =>
      Math.max(0, x.get()) +
      (GAP * Math.min(1, Math.max(0, x.get()) / 40)) / 2 +
      bent.get() +
      9 * (1 - Math.min(1, Math.max(0, x.get()) / 40)),
  );
  // Kept on the straight part of the edge, however far up or down the hand goes.
  const gripY = useTransform(() => Math.max(GRIP, Math.min(Math.max(GRIP, tall.get() - GRIP), at.get())));
  // Warns you before it goes: the pane pales and the grip draws out as it nears letting go.
  const effort = useTransform(() => (x.get() > min + 2 ? 0 : Math.max(0, Math.min(1, -by.get() / bend))));
  const gripLong = useTransform(() => 1 + effort.get() * 0.7);
  const gripThin = useTransform(() => 1 - effort.get() * 0.35);
  const fadeIn = useTransform(() => Math.max(0, Math.min(1, x.get() / min)) * (1 - effort.get() * 0.55));

  const latest = React.useRef(size);
  const settle = React.useCallback(
    (to: number, how: "spring" | "jump" = "spring") => {
      if (latest.current !== to) {
        latest.current = to;
        setSize(to);
        onSizeChange?.(to);
      }
      if (how === "jump" || reduce) x.jump(to);
      else animate(x, to, HOME);
    },
    [x, reduce, onSizeChange],
  );

  const limits = React.useRef({ min, most });
  React.useLayoutEffect(() => {
    limits.current = { min, most };
  }, [min, most]);
  React.useLayoutEffect(() => {
    const read = () => {
      const w = rootRef.current!.offsetWidth;
      const h = rootRef.current!.offsetHeight;
      const first = !tall.get();
      if (first) at.jump(h / 2);
      wide.set(w);
      tall.set(h);
      setRoom(w);
      // To begin with it takes no more than half, however narrow the screen.
      const top = Math.max(min, first ? (w - GAP) / 2 : w - GAP - minEnd);
      if (latest.current > top) settle(top, "jump");
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(rootRef.current!);
    return () => watch.disconnect();
  }, [min, minEnd, wide, tall, at, settle]);

  /** The width it opens to again. */
  const before = React.useRef(defaultSize);
  const hand = React.useRef<{ off: number; moved: boolean; shut: boolean; strain: number } | null>(null);

  const kick = (push: number) => {
    if (!reduce) animate(by, 0, { ...TWANG, velocity: push });
  };
  const toggle = () => {
    if (shut) {
      cue("open", { emphasis: "subtle" });
      settle(Math.min(most, Math.max(min, before.current)));
    } else {
      before.current = size;
      cue("close", { emphasis: "subtle" });
      settle(0);
    }
  };

  const drag = (px: number, py: number) => {
    const held = hand.current!;
    const want = px - held.off;
    const { min, most } = limits.current;
    at.set(Math.max(GRIP, Math.min(tall.get() - GRIP, py)));
    // Pulled in to half the narrowest it gives up and shuts; it takes as much to open it again.
    const closes = held.shut ? want < min * 0.6 : want < min * 0.5;
    if (closes !== held.shut) {
      held.shut = closes;
      cue(closes ? "toggle" : "open", { emphasis: "subtle" });
      if (closes) {
        before.current = min;
        settle(0);
        kick(0);
        return;
      }
    }
    if (held.shut) {
      // A little give at the wall, so you can feel it is there to be pulled.
      if (!reduce) by.set(Math.max(0, Math.min(bend, want * 0.3)));
      return;
    }
    const to = Math.max(min, Math.min(most, want));
    if (reduce) {
      settle(to, "jump");
      return;
    }
    if (latest.current !== to) {
      latest.current = to;
      setSize(to);
      onSizeChange?.(to);
    }
    // The ends come after; `by` is what is left between them and your hand.
    animate(x, to, { type: "spring", stiffness: 190, damping: 24 });
    const past = want - to;
    held.strain = Math.sign(past) * bend * (1 - Math.exp(-Math.abs(past) / (bend * 1.6)));
    by.stop();
    by.set(Math.max(-bend, Math.min(bend, to - x.get() + held.strain)));
  };
  // While the ends are still catching up, the bend eases out with them.
  React.useEffect(
    () =>
      x.on("change", (now) => {
        const held = hand.current;
        if (!held || held.shut || !held.moved || reduce) return;
        by.set(Math.max(-bend, Math.min(bend, latest.current - now + held.strain)));
      }),
    [x, by, bend, reduce],
  );

  const release = () => {
    if (!hand.current) return;
    const { moved } = hand.current;
    hand.current = null;
    setHeld(false);
    if (moved) {
      kick(0);
      if (!shut) before.current = latest.current || before.current;
    }
  };

  const pane = "absolute inset-y-0 overflow-x-hidden overflow-y-auto";
  const fill = "micro-shape [--raised:7%]";
  return (
    <div ref={rootRef} className={cn("relative h-[280px] w-full text-(--lib-ink)", className)}>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
        <motion.path d={startPath} className={fill} />
        <motion.path d={endPath} className={fill} />
      </svg>
      <motion.div className="absolute inset-0" style={{ clipPath: startClip, pointerEvents: "none" }}>
        <motion.div
          id={`${id}start`}
          inert={shut}
          className={cn(pane, "pointer-events-auto left-0")}
          style={{ width: startWide, x: startAt, opacity: fadeIn }}
        >
          {start}
        </motion.div>
      </motion.div>
      <motion.div className="absolute inset-0" style={{ clipPath: endClip, pointerEvents: "none" }}>
        <motion.div className={cn(pane, "pointer-events-auto left-0")} style={{ width: endWide, x: endPush }}>
          {end}
        </motion.div>
      </motion.div>
      <motion.div
        role="separator"
        tabIndex={0}
        aria-label={label}
        aria-orientation="vertical"
        aria-controls={`${id}start`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={room ? Math.round((size / Math.max(1, room - GAP)) * 100) : 0}
        aria-valuetext={shut ? "Closed" : `${Math.round(size)} pixels`}
        className="group/grip absolute inset-y-0 left-0 z-10 -ml-3 w-6 cursor-col-resize touch-none outline-none select-none [-webkit-tap-highlight-color:transparent]"
        style={{ x: gripX }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const box = rootRef.current!.getBoundingClientRect();
          // It keeps whatever distance from the pointer it was picked up at.
          hand.current = { off: event.clientX - box.left - x.get(), moved: false, shut, strain: 0 };
          event.currentTarget.setPointerCapture(event.pointerId);
          at.jump(Math.max(GRIP, Math.min(tall.get() - GRIP, event.clientY - box.top)));
          by.stop();
          setHeld(true);
        }}
        onPointerMove={(event) => {
          if (!hand.current) return;
          const box = rootRef.current!.getBoundingClientRect();
          if (!hand.current.moved && Math.abs(event.clientX - box.left - hand.current.off - x.get()) < 2) return;
          hand.current.moved = true;
          drag(event.clientX - box.left, event.clientY - box.top);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onDoubleClick={toggle}
        onKeyDown={(event) => {
          const step = event.shiftKey ? STEP * 3 : STEP;
          const keys: Record<string, () => void> = {
            ArrowLeft: () => {
              if (shut) return;
              // At the narrowest, once more shuts it.
              if (size <= min) return toggle();
              settle(Math.max(min, size - step));
              kick(-260);
            },
            ArrowRight: () => {
              if (shut) return toggle();
              settle(Math.min(most, size + step));
              kick(260);
            },
            Home: () => !shut && settle(min),
            End: () => settle(most),
            Enter: toggle,
          };
          if (!keys[event.key]) return;
          event.preventDefault();
          at.set(tall.get() / 2);
          keys[event.key]();
        }}
      >
        <motion.span
          aria-hidden
          className={cn(
            "absolute top-0 left-1/2 -mt-4 -ml-[2px] h-8 w-1 rounded-full bg-(--lib-ink) outline-2 outline-offset-3 outline-transparent transition-opacity duration-200 group-focus-visible/grip:opacity-100 group-focus-visible/grip:outline-focus-ring",
            held ? "opacity-100" : "opacity-30 group-hover/grip:opacity-70",
          )}
          style={{ y: gripY, scaleY: gripLong, scaleX: gripThin }}
        />
      </motion.div>
    </div>
  );
}
