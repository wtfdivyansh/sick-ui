"use client";

import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from "motion/react";
import { Button } from "@ui-sdk/react/button";
import { cn } from "../../../lib/utils";
import type { CopyStatus } from "./config";
import { DiffText } from "./DiffText";
import { CopyGlyph, CursorGlyph } from "./icons";
import { useHydrationSafeReducedMotion } from "./useHydrationSafeReducedMotion";

export type CopyPillProps = {
  status: CopyStatus;
  label: string;
  srLabel: string;
  pillW: MotionValue<number>;
  labelBoxW: MotionValue<number>;
  iconSlotW: MotionValue<number>;
  iconVis: MotionValue<number>;
  morph: MotionValue<number>;
  liquidLevel: MotionValue<number>;
  liquidFade: MotionValue<number>;
  liquidPathD: MotionValue<string>;
  pillHeight: number;
  radius: number;
  padX: number;
  iconSize: number;
  pressStiffness: number;
  pressDamping: number;
  morphRotate: number;
  morphBlur: number;
  enterScale: number;
  enterBlur: number;
  enterY: number;
  enterStagger: number;
  exitMs: number;
  exitScale: number;
  charSpring: { stiffness: number; damping: number; mass: number };
  speed: number;
  errorPulse: number;
  ariaDisabled: boolean;
  onClick: () => void;
  onHoverChange: (hovering: boolean) => void;
  slotRef: React.RefObject<HTMLDivElement | null>;
  liquid: React.ReactNode;
  className?: string;
};

export function CopyPill({
  status,
  label,
  srLabel,
  pillW,
  labelBoxW,
  iconSlotW,
  iconVis,
  morph,
  liquidLevel,
  liquidFade,
  liquidPathD,
  pillHeight,
  radius,
  padX,
  iconSize,
  pressStiffness,
  pressDamping,
  morphRotate,
  morphBlur,
  enterScale,
  enterBlur,
  enterY,
  enterStagger,
  exitMs,
  exitScale,
  charSpring,
  speed,
  errorPulse,
  ariaDisabled,
  onClick,
  onHoverChange,
  slotRef,
  liquid,
  className,
}: CopyPillProps) {
  const reduce = useHydrationSafeReducedMotion();
  const shakeX = useMotionValue(0);

  React.useEffect(() => {
    if (!errorPulse) return;
    const control = animate(shakeX, [0, -4, 4, -3, 3, 0], {
      duration: 0.38 / Math.max(0.05, speed),
      ease: "easeInOut",
    });
    return () => control.stop();
  }, [errorPulse, shakeX, speed]);

  const copyOpacity = useTransform(morph, (m) => 1 - m);
  const copyScale = useTransform(morph, (m) => 1 - 0.35 * m);
  const copyRotate = useTransform(morph, (m) => -morphRotate * m);
  const copyBlur = useTransform(morph, (m) => `blur(${morphBlur * m}px)`);

  const cursorOpacity = useTransform(morph, (m) => m);
  const cursorScale = useTransform(morph, (m) => 0.6 + 0.4 * m);
  const cursorRotate = useTransform(morph, (m) => morphRotate * (1 - m));
  const cursorBlur = useTransform(
    morph,
    (m) => `blur(${morphBlur * (1 - m)}px)`,
  );

  const slotScale = useTransform(iconVis, (v) => 0.6 + 0.4 * v);
  const slotBlur = useTransform(iconVis, (v) => `blur(${3 * (1 - v)}px)`);

  const inkClip = useTransform(liquidPathD, (d) =>
    d ? `path("${d}")` : "inset(50%)",
  );
  const inkMask = useTransform<number, string>(
    [liquidLevel, pillW],
    ([level, width]) => {
      const edge = (level * width).toFixed(2);
      return `linear-gradient(90deg, #000 ${edge}px, transparent ${edge}px)`;
    },
  );

  const renderContent = (ink: boolean) => (
    <>
      <div
        className="relative z-10 flex flex-none items-center"
        style={{ height: iconSize }}
      >
        <motion.div
          className="flex flex-none items-center overflow-visible"
          style={{ width: iconSlotW, height: iconSize }}
        >
          <motion.div
            ref={ink ? undefined : slotRef}
            className="relative flex-none"
            style={{
              width: iconSize,
              height: iconSize,
              opacity: iconVis,
              scale: slotScale,
              filter: slotBlur,
              color: ink
                ? "var(--cl-liquid-ink)"
                : "var(--cl-icon)",
            }}
          >
            <div className="cl-glyph-scale relative block h-full w-full">
              <motion.span
                aria-hidden
                className="absolute inset-0 block"
                style={{
                  opacity: copyOpacity,
                  scale: copyScale,
                  rotate: copyRotate,
                  filter: copyBlur,
                }}
              >
                <CopyGlyph size={iconSize} />
              </motion.span>
              <motion.span
                aria-hidden
                className={cn(
                  "absolute inset-0 block",
                  ink
                    ? "text-[var(--cl-liquid-ink)]"
                    : "text-[var(--cl-cursor)]",
                )}
                style={{
                  opacity: cursorOpacity,
                  scale: cursorScale,
                  rotate: cursorRotate,
                  filter: cursorBlur,
                }}
              >
                <CursorGlyph size={iconSize} />
              </motion.span>
            </div>
          </motion.div>
        </motion.div>
      </div>
      <motion.div
        className="relative z-10 flex flex-none justify-end overflow-visible"
        style={{ width: labelBoxW }}
      >
        <DiffText
          value={label}
          srLabel={srLabel}
          enterScale={enterScale}
          enterBlur={enterBlur}
          enterY={enterY}
          enterStagger={enterStagger}
          exitMs={exitMs}
          exitScale={exitScale}
          speed={speed}
          charSpring={charSpring}
        />
      </motion.div>
    </>
  );

  return (
    <Button
      aria-disabled={ariaDisabled}
      data-status={status}
      onClick={onClick}
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
      className={cn(
        "cl-pill relative flex flex-none cursor-pointer items-center justify-end overflow-visible text-[var(--cl-text)]",
        className,
      )}
      render={
        <motion.button
          whileTap={reduce ? undefined : { scale: 0.96 }}
          transition={{
            scale: { type: "spring", stiffness: pressStiffness, damping: pressDamping },
          }}
          style={{
            width: pillW,
            height: pillHeight,
            paddingInline: padX,
            borderRadius: radius,
            x: shakeX,
          }}
        />
      }
    >
      {renderContent(false)}
      {liquid}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-30 flex items-center justify-end overflow-visible"
        style={{
          paddingInline: padX,
          opacity: liquidFade,
          color: "var(--cl-liquid-ink)",
          ...(reduce
            ? {
                clipPath: "none" as const,
                maskImage: inkMask,
                WebkitMaskImage: inkMask,
                maskRepeat: "no-repeat" as const,
                WebkitMaskRepeat: "no-repeat" as const,
              }
            : {
                clipPath: inkClip,
                maskImage: "none" as const,
                WebkitMaskImage: "none" as const,
              }),
        }}
      >
        {renderContent(true)}
      </motion.div>
    </Button>
  );
}
