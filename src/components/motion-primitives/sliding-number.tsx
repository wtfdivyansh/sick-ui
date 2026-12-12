"use client";

// Adapted from Motion Primitives (https://github.com/ibelick/motion-primitives).
// Copyright (c) 2024 ibelick. MIT License.

import { useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion, type Variants } from "motion/react";

const TRANSITION = {
  type: "spring" as const,
  stiffness: 150,
  damping: 22,
  mass: 0.3,
};

function usePrevious<T>(value: T) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref.current;
}

const digitVariants: Variants = {
  initial: (direction: number) => ({
    y: direction === 1 ? "20px" : "-20px",
    opacity: 0.5,
    filter: "blur(4px)",
    scale: 0.5,
  }),
  animate: {
    y: "0%",
    opacity: 1,
    filter: "blur(0px)",
    scale: 1,
  },
  exit: (direction: number) => ({
    y: direction === 1 ? "-20px" : "20px",
    opacity: 0,
    filter: "blur(4px)",
    scale: 0.5,
  }),
};

export function Digit({ digit }: { digit: number }) {
  const previousDigit = usePrevious(digit);
  const instanceId = useRef(0);
  const direction = previousDigit == null ? 0 : digit > previousDigit ? 1 : -1;

  const instance = useMemo(() => {
    instanceId.current += 1;
    return {
      id: instanceId.current,
      digit,
      direction,
    };
  }, [digit]);

  return (
    <div className="relative h-[1em] w-[1ch] overflow-x-visible tabular-nums">
      <AnimatePresence mode="popLayout" custom={instance.direction}>
        <motion.span
          key={instance.id}
          custom={instance.direction}
          variants={digitVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={TRANSITION}
          className="absolute inset-0 flex items-center justify-center tracking-tighter will-change-transform"
        >
          {instance.digit}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

type SlidingNumberProps = {
  value: number;
  padStart?: boolean;
  decimalSeparator?: string;
};

export function SlidingNumber({
  value,
  padStart = false,
  decimalSeparator = ".",
}: SlidingNumberProps) {
  const absValue = Math.abs(value);
  const [integerPart, decimalPart] = absValue.toString().split(".");

  const paddedInteger =
    padStart && integerPart.length === 1 ? `0${integerPart}` : integerPart;

  return (
    <div className="flex items-center leading-none will-change-transform">
      {value < 0 && <span>-</span>}

      {paddedInteger.split("").map((char, index) => (
        <Digit key={`int-${index}`} digit={Number(char)} />
      ))}

      {decimalPart && (
        <>
          <span>{decimalSeparator}</span>
          {decimalPart.split("").map((char, index) => (
            <Digit key={`dec-${index}`} digit={Number(char)} />
          ))}
        </>
      )}
    </div>
  );
}
