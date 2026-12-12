"use client";

import * as React from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
} from "motion/react";
import { cn } from "../../../lib/utils";
import { diffChars, initialChars, type DiffChar } from "./diffChars";
import { useHydrationSafeReducedMotion } from "./useHydrationSafeReducedMotion";

export type DiffTextProps = {
  value: string;
  /** Full label for assistive tech, when it differs from the visible text. */
  srLabel?: string;
  enterScale?: number;
  enterBlur?: number;
  enterY?: number;
  enterStagger?: number;
  exitMs?: number;
  exitScale?: number;
  speed?: number;
  charSpring?: { stiffness: number; damping: number; mass: number };
  className?: string;
};

export function DiffText({
  value,
  srLabel,
  enterScale = 0.5,
  enterBlur = 6,
  enterY = 0,
  enterStagger = 28,
  exitMs = 150,
  exitScale = 0.6,
  speed = 1,
  charSpring = { stiffness: 420, damping: 30, mass: 0.9 },
  className,
}: DiffTextProps) {
  const reduce = useHydrationSafeReducedMotion();
  const idCounter = React.useRef(0);
  const nextId = React.useCallback(() => {
    idCounter.current += 1;
    return `c${idCounter.current}`;
  }, []);

  const [prevValue, setPrevValue] = React.useState(value);
  const [chars, setChars] = React.useState<DiffChar[]>(() =>
    initialChars(value),
  );

  if (value !== prevValue) {
    setPrevValue(value);
    setChars(diffChars(chars, value, nextId, enterStagger));
  }

  const rate = Math.max(0.05, speed);
  const enterSeconds = { opacity: 0.18 / rate, filter: 0.22 / rate };
  const layoutSpring = {
    type: "spring" as const,
    stiffness: charSpring.stiffness,
    damping: charSpring.damping,
    mass: charSpring.mass,
  };

  return (
    <span
      className={cn(
        "relative inline-flex items-baseline whitespace-pre",
        className,
      )}
    >
      <span className="sr-only">{srLabel ?? value}</span>
      <LayoutGroup>
        <AnimatePresence mode="popLayout" initial={false}>
          {chars.map((char) => {
            const glyph = char.ch === " " ? "\u00A0" : char.ch;
            if (reduce) {
              return (
                <motion.span
                  key={char.id}
                  aria-hidden
                  className="inline-block whitespace-pre"
                  style={{ pointerEvents: "none" }}
                  initial={char.fresh ? { opacity: 0 } : false}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12 }}
                >
                  {glyph}
                </motion.span>
              );
            }

            return (
              <motion.span
                key={char.id}
                aria-hidden
                className="inline-block whitespace-pre"
                style={{ pointerEvents: "none" }}
                layout={char.fresh ? undefined : "position"}
                initial={
                  char.fresh
                    ? {
                        opacity: 0,
                        scale: enterScale,
                        filter: `blur(${enterBlur}px)`,
                        y: enterY,
                      }
                    : false
                }
                animate={{
                  opacity: 1,
                  scale: 1,
                  filter: "blur(0px)",
                  y: 0,
                  transition: {
                    scale: {
                      type: "spring",
                      stiffness: 500,
                      damping: 24,
                      delay: char.delay / 1000 / rate,
                    },
                    y: {
                      type: "spring",
                      stiffness: 500,
                      damping: 24,
                      delay: char.delay / 1000 / rate,
                    },
                    opacity: {
                      duration: enterSeconds.opacity,
                      delay: char.delay / 1000 / rate,
                      ease: "easeOut",
                    },
                    filter: {
                      duration: enterSeconds.filter,
                      delay: char.delay / 1000 / rate,
                      ease: "easeOut",
                    },
                  },
                }}
                exit={{
                  opacity: 0,
                  scale: exitScale,
                  filter: `blur(${enterBlur}px)`,
                  transition: {
                    duration: exitMs / 1000 / rate,
                    ease: "easeOut",
                  },
                }}
                transition={{ layout: layoutSpring }}
              >
                {glyph}
              </motion.span>
            );
          })}
        </AnimatePresence>
      </LayoutGroup>
    </span>
  );
}
