"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import { motion, type Transition } from "motion/react";
import { Toggle } from "@ui-sdk/react/toggle";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";
const NOW: Transition = { duration: 0 };

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

type Coat = { key: number; on: boolean; x: number; y: number; reach: number };

/**
 * The new state opens up from wherever you pressed, and the words turn over along its edge. Press
 * again before it's done and the next one opens on top of it.
 */
export function FloodButton({
  defaultPressed = false,
  onPressedChange,
  off = "Follow",
  on = "Following",
  className,
}: {
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  off?: string;
  on?: string;
  className?: string;
}) {
  const reduce = useReduceMotion();
  const [pressed, setPressed] = React.useState(defaultPressed);
  const [coats, setCoats] = React.useState<Coat[]>([{ key: 0, on: defaultPressed, x: 0, y: 0, reach: 0 }]);
  const [width, setWidth] = React.useState<number>();
  const at = React.useRef<{ x: number; y: number } | null>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const ruler = React.useRef<HTMLSpanElement>(null);

  useIsoLayoutEffect(() => {
    if (ruler.current) setWidth(ruler.current.offsetWidth);
  }, [pressed, on, off]);

  const face = (isOn: boolean) => (
    <>
      <svg viewBox="0 0 16 16" fill="none" aria-hidden className="size-4 shrink-0">
        <path
          d={isOn ? "m3.5 8.4 3 3 6-6.6" : "M8 3.5v9M3.5 8h9"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {isOn ? on : off}
    </>
  );
  const row = "flex h-9 w-max items-center gap-1.5 pr-4 pl-3 text-[14px] font-medium whitespace-nowrap";

  return (
    <Toggle
      ref={button}
      pressed={pressed}
      // Pressed or not is announced by itself, so the name stays put.
      aria-label={off}
      onPointerDown={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        at.current = { x: event.clientX - box.left, y: event.clientY - box.top };
      }}
      onKeyDown={() => {
        at.current = null;
      }}
      onPressedChange={(next) => {
        cue("toggle", { direction: next ? "forward" : "back" });
        const wide = button.current?.offsetWidth ?? 0;
        const from = at.current ?? { x: wide / 2, y: 18 };
        // To the furthest corner, with room for a longer word.
        const reach = Math.hypot(Math.max(from.x, wide - from.x) + 28, 36);
        setPressed(next);
        setCoats((all) => [...all, { key: all[all.length - 1].key + 1, on: next, reach, ...from }]);
        onPressedChange?.(next);
      }}
      className={cn("flood-button relative rounded-full transition-transform duration-150 ease-out select-none active:scale-[0.97]", FOCUS, className)}
    >
      <motion.span
        className="relative block h-9 overflow-hidden rounded-full"
        initial={false}
        animate={{ width }}
        transition={reduce ? NOW : { type: "spring", visualDuration: 0.3, bounce: 0.25 }}
      >
        <span ref={ruler} className={cn(row, "invisible")}>
          {face(pressed)}
        </span>
        {coats.map((coat, i) => (
          <motion.span
            key={coat.key}
            aria-hidden
            className={cn(
              "absolute inset-0 flex justify-center",
              coat.on ? "bg-(--lib-ink) text-(--lib-field)" : "micro-tray text-(--lib-ink)",
            )}
            initial={i === 0 ? false : { clipPath: `circle(0px at ${coat.x}px ${coat.y}px)` }}
            animate={i === 0 ? undefined : { clipPath: `circle(${coat.reach}px at ${coat.x}px ${coat.y}px)` }}
            transition={reduce ? NOW : { duration: 0.44, ease: [0.35, 0.1, 0.35, 1] }}
            // Once it covers everything, whatever was under it can go.
            onAnimationComplete={() => setCoats((all) => all.filter((other) => other.key >= coat.key))}
          >
            <motion.span
              className={row}
              style={{ originX: 0.5, originY: 0.5 }}
              initial={i === 0 || reduce ? false : { scale: 0.72 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", visualDuration: 0.36, bounce: 0.35 }}
            >
              {face(coat.on)}
            </motion.span>
          </motion.span>
        ))}
      </motion.span>
    </Toggle>
  );
}
