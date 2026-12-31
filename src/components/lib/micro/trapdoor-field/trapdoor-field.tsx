"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type TrapdoorFieldProps = {
  /** What the field is for, for screen readers. */
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
};

const HEIGHT = 48;
/** How thick the floor is, and roughly how wide each flap in it. */
const FLOOR = 8;
const FLAP = 20;
const PAD = 18;
/** The clear button's end of the field, which the words never reach. */
const END = 48;
/** The flaps open one after another from the button's side, all within this many seconds. */
const SWEEP = 0.26;
const FALL = 0.36;
const SWING = 0.66;

type Letter = { char: string; x: number; width: number; delay: number; drift: number; turn: number };
type Drop = { id: number; left: number; right: number; flaps: number[]; letters: Letter[]; ends: number };

/** Where each letter of the field's text is drawn, measured off a copy of it. */
function lettersOf(input: HTMLInputElement, copy: HTMLElement) {
  const text = copy.firstChild;
  if (!text) return [];
  const from = copy.getBoundingClientRect().left;
  const room = input.clientWidth;
  const range = document.createRange();
  const found: { char: string; x: number; width: number }[] = [];
  let at = 0;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(input.value)) {
    range.setStart(text, at);
    range.setEnd(text, (at += segment.length));
    const box = range.getBoundingClientRect();
    const x = box.left - from - input.scrollLeft;
    if (segment.trim() && x > -box.width / 2 && x < room - box.width / 2) found.push({ char: segment, x, width: box.width });
  }
  return found;
}

/**
 * A text field with a false floor. Clear it and the bottom edge gives way flap by flap, starting
 * under the button, and whatever was written drops out. The flaps clap shut and it is a plain
 * field again. It is empty the moment you press, so you can type straight over the fall.
 */
export function TrapdoorField({
  label,
  value,
  defaultValue = "",
  onValueChange,
  placeholder,
  className,
}: TrapdoorFieldProps) {
  const reduce = useReduceMotion();
  const [own, setOwn] = React.useState(defaultValue);
  const text = value ?? own;
  const [drop, setDrop] = React.useState<Drop | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const copyRef = React.useRef<HTMLSpanElement>(null);
  const ids = React.useRef(0);

  React.useEffect(() => {
    if (!drop) return;
    const timer = window.setTimeout(() => setDrop(null), drop.ends * 1000);
    return () => window.clearTimeout(timer);
  }, [drop]);

  const change = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  const clear = () => {
    const input = inputRef.current!;
    const letters = reduce ? [] : lettersOf(input, copyRef.current!);
    if (letters.length) {
      const last = letters[letters.length - 1];
      const left = PAD - 2;
      const wide = Math.max(FLAP, last.x + last.width + 4);
      const count = Math.max(1, Math.round(wide / FLAP));
      const size = wide / count;
      const step = Math.min(0.03, SWEEP / count);
      const flaps = Array.from({ length: count }, (_, i) => (count - 1 - i) * step);
      setDrop({
        id: ++ids.current,
        left,
        right: left + wide,
        flaps,
        letters: letters.map((letter) => {
          const under = Math.min(count - 1, Math.max(0, Math.floor((letter.x + letter.width / 2 + 2) / size)));
          return {
            ...letter,
            delay: flaps[under] + 0.035 + Math.random() * 0.045,
            // The flap hangs from its left side, so the letter slides off it to the right.
            drift: 2 + Math.random() * 12,
            turn: 12 + Math.random() * 60 - (Math.random() < 0.3 ? 50 : 0),
          };
        }),
        ends: (count - 1) * step + SWING + 0.02,
      });
    }
    cue("close");
    change("");
    input.focus();
  };

  const body = drop
    ? `polygon(0 0,100% 0,100% 100%,${drop.right}px 100%,${drop.right}px ${HEIGHT - FLOOR}px,${drop.left}px ${HEIGHT - FLOOR}px,${drop.left}px 100%,0 100%)`
    : undefined;

  return (
    <motion.div
      className={cn(
        "relative isolate w-full rounded-2xl text-[15px] leading-none text-(--lib-ink) outline-3 outline-offset-0 outline-transparent transition-[outline-color] duration-150",
        // The ring would run straight across the open floor.
        !drop && "has-[input:focus-visible]:outline-[color-mix(in_oklab,var(--lib-ink)_16%,transparent)]",
        "[--face:var(--micro-1,#f3f4f6)] dark:[--face:color-mix(in_oklab,var(--lib-ink)_10%,transparent)]",
        className,
      )}
      style={{ height: HEIGHT }}
      // Lighter for a moment once it has let go, then knocked by the flaps coming back up.
      animate={drop ? { y: [0, -3, 0, 0, -1.5, 0] } : { y: 0 }}
      transition={drop ? { duration: drop.ends, times: [0, 0.3, 0.55, 0.78, 0.88, 1], ease: "easeInOut" } : { duration: 0.1 }}
    >
      <span
        aria-hidden
        className="absolute inset-0 -z-1 rounded-2xl bg-(--ground) bg-[linear-gradient(var(--face),var(--face))] shadow-(--micro-edge-in)"
        style={{ clipPath: body }}
      />

      {drop && (
        <span key={drop.id} aria-hidden className="pointer-events-none absolute inset-0">
          {drop.flaps.map((delay, i) => {
            const size = (drop.right - drop.left) / drop.flaps.length;
            return (
              <motion.span
                key={i}
                className="absolute origin-top-left bg-(--ground) bg-[linear-gradient(var(--face),var(--face))]"
                style={{ left: drop.left + i * size, width: size + 0.4, top: HEIGHT - FLOOR, height: FLOOR }}
                initial={{ rotate: 0 }}
                animate={{ rotate: [0, 112, 84, 93, 0, 9, 0] }}
                transition={{
                  duration: SWING,
                  delay,
                  times: [0, 0.2, 0.34, 0.46, 0.76, 0.87, 1],
                  ease: ["easeIn", "easeInOut", "easeInOut", "easeIn", "easeOut", "easeIn"],
                }}
              />
            );
          })}
          {drop.letters.map((letter, i) => (
            <motion.span
              key={i}
              className="absolute top-0 flex items-center whitespace-pre"
              style={{ left: PAD + letter.x, height: HEIGHT }}
              initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
              animate={{ y: 132, x: letter.drift, rotate: letter.turn, opacity: 0 }}
              transition={{
                delay: letter.delay,
                duration: FALL,
                ease: "linear",
                // The curve of something falling: distance grows with the square of time.
                y: { delay: letter.delay, duration: FALL, ease: [0.33, 0, 0.67, 0.33] },
                opacity: { delay: letter.delay + FALL * 0.62, duration: FALL * 0.38, ease: "linear" },
              }}
            >
              {letter.char}
            </motion.span>
          ))}
        </span>
      )}

      <input
        ref={inputRef}
        type="text"
        aria-label={label}
        value={text}
        placeholder={placeholder}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !text) return;
          event.preventDefault();
          clear();
        }}
        className={cn(
          "absolute inset-y-0 w-auto appearance-none bg-transparent p-0 font-[inherit] tracking-[inherit] outline-none placeholder:text-(--lib-muted) placeholder:transition-opacity placeholder:duration-200",
          drop ? "placeholder:opacity-0" : "placeholder:opacity-100",
        )}
        style={{ left: PAD, width: `calc(100% - ${PAD + END}px)` }}
      />
      <span ref={copyRef} aria-hidden className="invisible absolute top-0 left-0 w-max whitespace-pre">
        {text}
      </span>

      <AnimatePresence initial={false}>
        {text && (
          <motion.button
            type="button"
            aria-label="Clear"
            onPointerDown={(event) => event.preventDefault()}
            onClick={clear}
            className="absolute top-1.5 right-1.5 grid size-9 cursor-pointer place-items-center rounded-[10px] text-(--lib-muted) outline-2 outline-transparent transition-colors hover:bg-(--face) hover:text-(--lib-ink) focus-visible:outline-focus-ring"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { scale: 0.5, opacity: 0, y: 5 }}
            whileTap={{ scale: 0.88 }}
            transition={{ type: "spring", duration: 0.25, bounce: 0.2 }}
          >
            <X className="size-4" strokeWidth={2.25} aria-hidden />
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
