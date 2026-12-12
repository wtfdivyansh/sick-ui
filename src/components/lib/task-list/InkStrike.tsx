"use client";

import * as React from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";

type InkStrikeProps = {
  width: number;
  thickness: number;
  progress: MotionValue<number>;
  className?: string;
  style?: React.CSSProperties;
};

type Point = { x: number; y: number };

/** A slightly wandering centerline, sampled left to right. */
function centerline(width: number, thickness: number, height: number) {
  const steps = Math.max(28, Math.round(width / 5));
  const mid = height / 2;
  const points: Point[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const x = 1 + t * (width - 2);
    const damp = Math.pow(Math.sin(Math.PI * t), 0.6);
    const wobble =
      (Math.sin(t * Math.PI * 2) * 0.72 +
        Math.sin(t * Math.PI * 4.3 + 0.8) * 0.18) *
      thickness *
      2.4 *
      damp;
    points.push({ x, y: mid + wobble });
  }
  return points;
}

/**
 * The line as a filled ribbon with varying pressure: lighter where the pen
 * lands, heaviest through the middle and tapered out at the end.
 */
function inkRibbon(points: Point[], thickness: number): string {
  const top: Point[] = [];
  const bottom: Point[] = [];
  const last = points.length - 1;

  for (let index = 0; index <= last; index += 1) {
    const t = index / last;
    const press = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * t), 0.5);
    const taper = Math.pow(
      Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.015) / 0.97))),
      0.22,
    );
    const width = Math.max(0.12, thickness * press * taper) / 2;

    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(last, index + 1)];
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;

    top.push({ x: points[index].x + nx * width, y: points[index].y + ny * width });
    bottom.push({ x: points[index].x - nx * width, y: points[index].y - ny * width });
  }

  const format = (point: Point) =>
    `${Math.round(point.x * 100) / 100} ${Math.round(point.y * 100) / 100}`;

  return [
    `M ${format(top[0])}`,
    ...top.slice(1).map((point) => `L ${format(point)}`),
    ...bottom.reverse().map((point) => `L ${format(point)}`),
    "Z",
  ].join(" ");
}

/**
 * A strike-through drawn like a pen line: a wandering, tapered ribbon revealed
 * along its length so the dot stays on the wet edge.
 */
export function InkStrike({
  width,
  thickness,
  progress,
  className,
  style,
}: InkStrikeProps) {
  const offset = useTransform(progress, (value) =>
    1 - Math.min(1, Math.max(0, value)),
  );
  const safeWidth = Math.max(8, width);
  const height = Math.max(10, Math.round(thickness * 6));
  const maskId = `tl-strike-${React.useId().replace(/:/g, "")}`;

  const { line, ribbon } = React.useMemo(() => {
    const points = centerline(safeWidth, thickness, height);
    return {
      line: points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" "),
      ribbon: inkRibbon(points, thickness),
    };
  }, [safeWidth, thickness, height]);

  return (
    <svg
      width={safeWidth}
      height={height}
      viewBox={`0 0 ${safeWidth} ${height}`}
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ maxWidth: "none", ...style }}
    >
      <defs>
        <mask
          id={maskId}
          maskUnits="userSpaceOnUse"
          x={0}
          y={0}
          width={safeWidth}
          height={height}
        >
          <motion.path
            d={line}
            stroke="#fff"
            strokeWidth={thickness * 2.8}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1 1"
            style={{ strokeDashoffset: offset }}
          />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        {/* ink wicked into the paper around the line */}
        <path
          d={ribbon}
          fill="var(--tl-done)"
          stroke="var(--tl-done)"
          strokeWidth={0.7}
          strokeOpacity={0.35}
          strokeLinejoin="round"
        />
        <path d={ribbon} fill="var(--tl-done)" />
      </g>
    </svg>
  );
}
