"use client";

import { motion, useTransform, type MotionValue } from "framer-motion";
import { cn } from "../lib/utils";

/** The reference ball's diameter. Every derived size should be built from this. */
export const ROLLING_BALL_DIAMETER = 18;

const smoothstep = (x: number, edge0: number, edge1: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

export interface RollingBallProps {
  /** Current roll angle in radians. */
  theta: MotionValue<number>;
  /** Radius of the sphere the surface marks travel on. */
  radius: number;
  /** Optional squash for consumers that want a soft in-motion deformation. */
  scaleX?: MotionValue<number>;
  scaleY?: MotionValue<number>;
  className?: string;
}

/**
 * The shared rolling ball. It owns only the reference sphere: outer shadow,
 * shaded surface and the two rotating surface marks. Positions, scales and
 * occlusion overlays belong to the consumer.
 */
export default function RollingBall({
  theta,
  radius,
  scaleX,
  scaleY,
  className,
}: RollingBallProps) {
  return (
    <div
      className={cn(
        "h-full w-full rounded-full [box-shadow:var(--rs-ball-shadow)]",
        className,
      )}
    >
      <motion.div
        className="h-full w-full overflow-hidden rounded-full [background-image:var(--rs-ball-surface)] [box-shadow:var(--rs-ball-inset)]"
        style={{ scaleX, scaleY }}
      >
        <SurfaceMark theta={theta} radius={radius} phase={0} />
        <SurfaceMark theta={theta} radius={radius} phase={Math.PI} />
      </motion.div>
    </div>
  );
}

/**
 * A mark on the sphere. Its angle is the ball's roll plus a fixed phase; the
 * mark travels on the vertical axis, foreshortens as it turns away and fades
 * out on the far side. `overflow-hidden` on the surface does the clipping.
 */
function SurfaceMark({
  theta,
  radius,
  phase,
}: {
  theta: MotionValue<number>;
  radius: number;
  phase: number;
}) {
  const offset = useTransform(theta, (angle) => Math.sin(angle + phase) * radius * 0.82);
  const scaleY = useTransform(theta, (angle) => Math.max(0, Math.cos(angle + phase)));
  const opacity = useTransform(theta, (angle) => smoothstep(Math.cos(angle + phase), 0, 0.35));

  return (
    <motion.span aria-hidden="true" className="absolute inset-0 grid place-items-center" style={{ opacity }}>
      <motion.span
        className="block h-[16%] w-[16%] rounded-full bg-[var(--rs-ball-mark)]"
        style={{ y: offset, scaleY }}
      />
    </motion.span>
  );
}
