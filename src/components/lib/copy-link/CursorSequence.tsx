"use client";

import * as React from "react";
import {
  animate,
  arc,
  motion,
  useMotionValue,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";
import type { DragProfile, FlightType } from "./config";
import { CursorGlyph } from "./icons";
import { measureLinkText, type LinkSelectionHandle } from "./LinkSelection";
import { clamp, lerp } from "./liquidMath";

export type CursorSequenceProps = {
  rootRef: React.RefObject<HTMLDivElement | null>;
  slotRef: React.RefObject<HTMLDivElement | null>;
  anchorRef: React.RefObject<HTMLAnchorElement | null>;
  selection: React.RefObject<LinkSelectionHandle | null>;
  cursorSize: number;
  flightType: FlightType;
  flightMs: number;
  flightBounce: number;
  arcStrength: number;
  arcPeak: number;
  aimMs: number;
  pressScale: number;
  pressMs: number;
  dragSpeed: number;
  dragMin: number;
  dragMax: number;
  dragProfile: DragProfile;
  wobble: number;
  holdAfterMs: number;
  cursorFadeMs: number;
  speed: number;
  onDone: () => void;
};

export function CursorSequence(props: CursorSequenceProps) {
  const latest = React.useRef(props);
  latest.current = props;

  const elRef = React.useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const opacity = useMotionValue(0);
  const blur = useMotionValue(0);
  const filter = useTransform(blur, (b) => `blur(${b}px)`);
  const progress = useMotionValue(0);

  const cancelled = React.useRef(false);
  const controls = React.useRef<AnimationPlaybackControls[]>([]);
  const timers = React.useRef<Set<number>>(new Set());

  React.useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
      controls.current.forEach((control) => control.stop());
      controls.current = [];
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current.clear();
    };
  }, []);

  React.useLayoutEffect(() => {
    const {
      rootRef,
      slotRef,
      anchorRef,
      selection,
      flightType,
      flightMs,
      flightBounce,
      arcStrength,
      arcPeak,
      aimMs,
      pressScale,
      pressMs,
      dragSpeed,
      dragMin,
      dragMax,
      dragProfile,
      wobble,
      holdAfterMs,
      cursorFadeMs,
      speed,
      onDone,
    } = latest.current;

    const root = rootRef.current;
    const slot = slotRef.current;
    const anchor = anchorRef.current;
    const el = elRef.current;
    if (!root || !slot || !anchor || !el) return;

    const rootRect = root.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const metrics = measureLinkText(anchor);
    if (!metrics) {
      onDone();
      return;
    }

    const from = {
      x: slotRect.left + slotRect.width / 2 - rootRect.left,
      y: slotRect.top + slotRect.height / 2 - rootRect.top,
    };
    const start = {
      x: metrics.textLeft - rootRect.left,
      y: metrics.textCenterY - rootRect.top,
    };
    const end = {
      x: metrics.textRight - rootRect.left + 1,
      y: start.y,
    };

    x.jump(from.x);
    y.jump(from.y);
    scale.jump(1);
    blur.jump(0);
    opacity.jump(1);

    const rate = Math.max(0.05, speed);
    const track = (control: AnimationPlaybackControls) => {
      controls.current.push(control);
      return control;
    };
    const wait = (durationMs: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, durationMs);
        timers.current.add(id);
      });

    void (async () => {
      const seconds = Math.max(0.08, flightMs / 1000 / rate);
      const path = arc({
        strength: arcStrength,
        peak: arcPeak,
        direction: "ccw",
      });
      const flight = track(
        animate(
          el,
          { x: start.x, y: start.y },
          flightType === "spring"
            ? {
                type: "spring",
                visualDuration: seconds,
                bounce: flightBounce,
                path,
              }
            : {
                type: "tween",
                duration: seconds,
                ease: "easeInOut",
                path,
              },
        ),
      );
      await flight;
      if (cancelled.current) return;

      const aim = track(
        animate(x, [start.x, start.x + 1, start.x], {
          duration: Math.max(0.01, aimMs / 1000 / rate),
          ease: "easeInOut",
        }),
      );
      await aim;
      if (cancelled.current) return;

      selection.current?.anchor();
      track(
        animate(scale, pressScale, {
          duration: Math.max(0.02, pressMs / 1000 / rate),
          ease: "easeOut",
        }),
      );
      await wait(pressMs / rate);
      if (cancelled.current) return;

      const dragMs =
        clamp(
          (metrics.visibleWidth / Math.max(1, dragSpeed)) * 1000,
          dragMin,
          dragMax,
        ) / rate;
      const dragSeconds = Math.max(0.1, dragMs / 1000);
      progress.set(0);

      const onUpdate = (p: number) => {
        const cursorRootX = lerp(start.x, end.x, p);
        x.set(cursorRootX);
        y.set(start.y + wobble * Math.sin(p * Math.PI * 2.3));
        selection.current?.dragTo(rootRect.left + cursorRootX);
      };

      if (dragProfile === "even") {
        const drag = track(
          animate(progress, 1, {
            duration: dragSeconds,
            ease: "easeInOut",
            onUpdate,
          }),
        );
        await drag;
      } else {
        const drag = track(
          animate(progress, [0, 0.18, 0.78, 1], {
            duration: dragSeconds,
            times: [0, 0.25, 0.7, 1],
            ease: "linear",
            onUpdate,
          }),
        );
        await drag;
      }
      if (cancelled.current) return;

      selection.current?.settle();
      track(
        animate(scale, 1, {
          duration: Math.max(0.02, pressMs / 1000 / rate),
          ease: "easeOut",
        }),
      );
      await wait(holdAfterMs / rate);
      if (cancelled.current) return;

      const fadeSeconds = Math.max(0.05, cursorFadeMs / 1000 / rate);
      track(
        animate(opacity, 0, { duration: fadeSeconds, ease: "easeOut" }),
      );
      track(animate(scale, 0.9, { duration: fadeSeconds, ease: "easeOut" }));
      const fade = track(
        animate(blur, 3, { duration: fadeSeconds, ease: "easeOut" }),
      );
      await fade;
      if (cancelled.current) return;

      onDone();
    })();
  }, []);

  return (
    <motion.div
      ref={elRef}
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 z-30 origin-top-left text-[var(--cl-cursor)]"
      style={{
        x,
        y,
        scale,
        opacity,
        filter,
        willChange: "transform, opacity, filter",
      }}
    >
      <CursorGlyph size={props.cursorSize} />
    </motion.div>
  );
}
