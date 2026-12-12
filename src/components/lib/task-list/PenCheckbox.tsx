"use client";

import * as React from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { checkPolyline } from "./penMotion";
import { Checkbox } from "@ui-sdk/react/checkbox";

type PenCheckboxProps = {
  checked: boolean;
  size: number;
  strokeWidth: number;
  fill: MotionValue<number>;
  check: MotionValue<number>;
  reduced: boolean;
  showHoverGhost: boolean;
  inputRef: React.Ref<HTMLButtonElement>;
  onCheckedChange: (checked: boolean) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
};

const RADIUS = 5;

/**
 * A square outline drawn dashed while idle. Checking it fades the dashes out,
 * lays a solid ring on top, floods the box with ink and draws the check in the
 * card color. A real checkbox sits on top (invisible but focusable), so Space,
 * form semantics and screen readers all work.
 */
export function PenCheckbox({
  checked,
  size,
  strokeWidth,
  fill,
  check,
  reduced,
  showHoverGhost,
  inputRef,
  onCheckedChange,
  onKeyDown,
}: PenCheckboxProps) {
  const dashOffset = useTransform(check, (progress) =>
    reduced ? 0 : 1 - progress,
  );
  const idleOpacity = useTransform(fill, (value) => 1 - value);
  const discScale = useTransform(fill, (value) => 0.72 + value * 0.28);


  const layers = (
    <>
      {/* 1. dashed idle square — fades away as the box fills */}
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 border-[1.5px] border-dashed transition-colors duration-150 group-hover:border-[var(--tl-ring-hover)]"
        style={{
          borderColor: "var(--tl-ring)",
          borderRadius: RADIUS,
          opacity: idleOpacity,
        }}
      />
      {/* 2. solid ring */}
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 border-[1.5px]"
        style={{
          borderColor: "var(--tl-accent)",
          borderRadius: RADIUS,
          opacity: fill,
        }}
      />
      {/* 3. ink flood */}
      <motion.span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: "var(--tl-accent)",
          borderRadius: RADIUS,
          opacity: fill,
          scale: discScale,
        }}
      />
      {/* 4. the check: a bold, smooth nib stroke, revealed along its length */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        className="absolute inset-0 overflow-visible"
        fill="none"
      >
        {/* a little ink wicked into the page around the stroke */}
        <motion.path
          d={checkPolyline(size)}
          stroke="var(--tl-card)"
          strokeWidth={strokeWidth * 2.05}
          strokeOpacity={0.22}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray="1 1"
          style={{ strokeDashoffset: dashOffset }}
        />
        <motion.path
          d={checkPolyline(size)}
          stroke="var(--tl-card)"
          strokeWidth={strokeWidth * 1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray="1 1"
          style={{ strokeDashoffset: dashOffset }}
        />
      </svg>
      {/* 5. hover ghost, unchecked only */}
      {showHoverGhost ? (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="absolute inset-0 opacity-0 transition-opacity duration-150 group-hover:opacity-30"
          fill="none"
        >
          <path
            d={checkPolyline(size)}
            stroke="var(--tl-accent)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={strokeWidth}
          />
        </svg>
      ) : null}
    </>
  );

  return (
    <motion.span
      className="relative inline-flex shrink-0"
      style={{ width: size, height: size }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 420, damping: 26, mass: 0.6 }}
    >
      <Checkbox
        ref={inputRef}
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next === true)}
        onKeyDown={onKeyDown}
        className="peer absolute inset-0 z-20 m-0 h-full w-full cursor-pointer appearance-none rounded-[5px] opacity-0"
      />
      <span
        aria-hidden="true"
        className="tl-check-focus pointer-events-none absolute inset-0 block rounded-[5px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--tl-accent)]"
      >
        {layers}
      </span>
    </motion.span>
  );
}
