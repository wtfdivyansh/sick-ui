"use client";

import { play as cue } from "cuelume";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  useVelocity,
  type AnimationPlaybackControls,
} from "framer-motion";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import RollingBall, { ROLLING_BALL_DIAMETER } from "../RollingBall";
import { cn } from "../../lib/utils";
import { Button } from "@ui-sdk/react/button";

/**
 * Semantic tokens for the sidebar. They live on the component root so every
 * colour decision is one declaration away, and so the ball palette can stay
 * identical in both themes while the page colours switch.
 */
export const rollingSidebarTokens = [
  // geometry
  "[--rs-gutter:28px]",
  // page tokens resolve through the wtf ui theme layer
  "[--rs-bg:var(--ground)]",
  "[--rs-ink:var(--content)]",
  "[--rs-muted:var(--content-faint)]",
  "[--rs-hover:var(--content-muted)]",
  // The rolling-slider knob's cast shadow (three black layers, pulled down and
  // right) scaled from its 44px knob to this 18px ball, so the ball reads as a
  // sphere sitting on the page rather than a flat disc.
  "[--rs-ball-shadow:2px_3px_2.5px_-2.5px_rgba(0,0,0,0.5),2px_3px_5px_-2.5px_rgba(0,0,0,0.4),4px_5px_6.5px_-2.5px_rgba(0,0,0,0.5)]",
  // The cast stays black in both themes: the page lifts off pure black in dark
  // mode, which is what lets the same shadow read there. It never turns into a
  // light halo — a shadow is a shadow.

  // brand ball palette
  "[--rs-focus:var(--focus-ring)]",
  "[--rs-ball-highlight:color-mix(in_srgb,var(--signal)_18%,white)]",
  "[--rs-ball-soft:color-mix(in_srgb,var(--signal)_45%,white)]",
  "[--rs-ball-mid:var(--signal)]",
  "[--rs-ball-edge:color-mix(in_srgb,var(--signal)_70%,black)]",
  "[--rs-ball-mark:var(--on-signal)]",
  "[--rs-ball-surface:radial-gradient(circle_at_32%_28%,var(--rs-ball-highlight)_0%,var(--rs-ball-soft)_22%,var(--rs-ball-mid)_55%,var(--rs-ball-edge)_100%)]",
  "[--rs-ball-inset:inset_-2px_-3px_5px_rgba(3,36,58,.38),inset_1px_1px_2px_rgba(255,255,255,.42)]",
].join(" ");

/**
 * The ball's roll spring, in either form DialKit hands one over: Time mode
 * gives a visual duration and bounce, Physics mode a stiffness, damping and
 * mass. Left out, the ball rolls to a stop with no bounce.
 */
export type RollSpring = {
  type?: "spring";
  visualDuration?: number;
  bounce?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
};

/** Longest a roll is allowed to take, beyond its short-move duration. */
const ROLL_EXTRA = 0.61;

/**
 * How fast the surface can be carried round, in radians per second. A sphere
 * rolling without slipping turns `distance / radius`, which on a long jump is
 * five or six full turns in under a second: the marks strobe and the ball
 * reads as busy rather than heavy. Past this rate the contact slips — the
 * ball still travels the distance, it just stops spinning once per pixel.
 */
const MAX_SPIN = Math.PI * 4;

/**
 * One leg of a roll. `base` is the angle the ball already had when the leg
 * started, and `turn` is the signed angle it sweeps across the leg. Using the
 * global angle keeps the surface marks continuous when a roll is retargeted
 * mid-flight; the leftover fraction is folded into `turn` so a mark lands
 * dead centre at rest.
 */
type RollSegment = { from: number; to: number; base: number; turn: number };

const REST_SEGMENT: RollSegment = { from: 0, to: 0, base: 0, turn: 0 };

const angleAt = (segment: RollSegment, position: number) => {
  const span = segment.to - segment.from;
  if (span === 0) return segment.base;
  const progress = (position - segment.from) / span;
  return segment.base + progress * segment.turn;
};

/**
 * The two marks sit half a turn apart, so any multiple of π leaves one of them
 * centred. Snapping to that grid is what lets the ball come to rest with a dot
 * in the middle however far it rolled.
 */
const wrapHalfTurn = (angle: number) => angle - Math.PI * Math.round(angle / Math.PI);

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface RollingSidebarProps {
  items: { id: string; label: string }[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  size?: number;
  /** Optional spring for the roll; see `RollSpring`. */
  spring?: RollSpring;
  className?: string;
}

export default function RollingSidebar({
  items,
  value,
  defaultValue,
  onChange,
  size = ROLLING_BALL_DIAMETER,
  spring,
  className,
}: RollingSidebarProps) {
  const [internalValue, setInternalValue] = useState<string | undefined>(defaultValue);
  const activeId = value !== undefined ? value : (internalValue ?? items[0]?.id);
  const activeIndex = items.findIndex((item) => item.id === activeId);

  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const segmentRef = useRef<RollSegment>(REST_SEGMENT);
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const rollRef = useRef<AnimationPlaybackControls | null>(null);
  const fadeToken = useRef(0);
  const measuredRef = useRef(false);
  const [measured, setMeasured] = useState(false);

  const reduceMotion = useReducedMotion();
  const reduceRef = useRef(reduceMotion);
  reduceRef.current = reduceMotion;

  // Position is the single source of truth; every mark value below is derived.
  const y = useMotionValue(0);
  const ballOpacity = useMotionValue(1);

  const theta = useTransform(y, (position) => angleAt(segmentRef.current, position));

  // Lean into the travel: the faster the ball moves, the more it stretches
  // along the path and flattens across it. Reduced motion keeps it round.
  const velocity = useVelocity(y);
  const squash = useTransform(velocity, (v) => {
    if (reduceRef.current) return 0;
    return Math.min(0.16, Math.abs(v) * 0.00016);
  });
  const scaleY = useTransform(squash, (s) => 1 - s);
  const scaleX = useTransform(squash, (s) => 1 + s * 0.5);

  const radius = size / 2;

  const targetFor = (index: number) => {
    const row = rowRefs.current[index];
    if (!row) return null;
    return row.offsetTop + row.offsetHeight / 2 - size / 2;
  };

  const rollTo = (target: number) => {
    const from = y.get();
    const distance = target - from;
    if (Math.abs(distance) < 0.5) return;

    const direction = Math.sign(distance);

    // Travel time grows with distance: a long roll gets room to be read
    // rather than snapping across the list. Short moves stay brisk. The dial's
    // duration is the short-move time; the distance allowance rides on top.
    const shortMove = spring?.visualDuration ?? 0.34;
    const visualDuration = Math.min(
      shortMove + Math.abs(distance) * 0.0025,
      shortMove + ROLL_EXTRA,
    );
    const physics =
      spring !== undefined &&
      (spring.stiffness !== undefined ||
        spring.damping !== undefined ||
        spring.mass !== undefined);

    // Rolls without slipping, up to the grip limit above: the angle is the
    // distance over the radius, but the ball never spins faster than MAX_SPIN,
    // so a jump down the list is one heavy turn rather than six quick ones.
    const rollingHalfTurns = Math.max(
      1,
      Math.min(12, Math.round(Math.abs(distance) / (Math.PI * radius))),
    );
    const gripHalfTurns = Math.max(
      1,
      Math.floor((MAX_SPIN * visualDuration) / Math.PI),
    );
    const halfTurns = Math.min(rollingHalfTurns, gripHalfTurns);
    const base = angleAt(segmentRef.current, from);
    const correction = -wrapHalfTurn(base + direction * Math.PI * halfTurns);

    segmentRef.current = {
      from,
      to: target,
      base,
      turn: direction * Math.PI * halfTurns + correction,
    };

    // Take over from the current position *and* the current momentum, so a
    // retarget mid-roll bends the trajectory instead of restarting it.
    const momentum = y.getVelocity();
    rollRef.current?.stop();
    rollRef.current = animate(
      y,
      target,
      physics
        ? {
            type: "spring",
            stiffness: spring?.stiffness ?? 200,
            damping: spring?.damping ?? 25,
            mass: spring?.mass ?? 1,
            velocity: momentum,
          }
        : {
            type: "spring",
            bounce: spring?.bounce ?? 0,
            visualDuration,
            velocity: momentum,
          },
    );
  };

  const crossfadeTo = (target: number) => {
    const token = ++fadeToken.current;
    rollRef.current?.stop();
    segmentRef.current = { ...REST_SEGMENT, from: target, to: target };
    animate(ballOpacity, 0, { duration: 0.12, ease: "easeOut" }).then(() => {
      if (fadeToken.current !== token) return;
      y.jump(target);
      animate(ballOpacity, 1, { duration: 0.12, ease: "easeIn" });
    });
  };

  useIsoLayoutEffect(() => {
    if (activeIndex < 0) return;
    const target = targetFor(activeIndex);
    if (target === null) return;

    if (!measuredRef.current) {
      // Measure before paint, then reveal. Nothing to animate on arrival.
      measuredRef.current = true;
      segmentRef.current = { ...REST_SEGMENT, from: target, to: target };
      y.jump(target);
      setMeasured(true);
      return;
    }

    if (reduceMotion) {
      if (Math.abs(y.get() - target) < 0.5) {
        rollRef.current?.stop();
        y.jump(target);
        segmentRef.current = { ...REST_SEGMENT, from: target, to: target };
        return;
      }
      crossfadeTo(target);
      return;
    }

    rollTo(target);
    // `items` is intentionally absent from the deps: a new array identity must
    // not re-trigger a roll when the selected id has not changed.
  }, [activeIndex, size, reduceMotion]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const reposition = () => {
      if (!measuredRef.current) return;
      const target = targetFor(activeIndexRef.current);
      if (target === null) return;
      // Layout moved under a resting ball: place it, do not roll it.
      rollRef.current?.stop();
      segmentRef.current = { ...REST_SEGMENT, from: target, to: target };
      y.jump(target);
    };

    const observer = new ResizeObserver(reposition);
    observer.observe(list);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  useEffect(() => {
    return () => {
      rollRef.current?.stop();
      fadeToken.current += 1;
    };
  }, []);

  const select = (id: string) => {
    if (id === activeId) return;
    cue("select");
    if (value === undefined) setInternalValue(id);
    onChange?.(id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = Math.min(items.length - 1, index + 1);
        break;
      case "ArrowUp":
        next = Math.max(0, index - 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextItem = items[next];
    if (!nextItem) return;
    select(nextItem.id);
    rowRefs.current[next]?.focus();
  };

  return (
    <nav
      aria-label="Sections"
      className={`${rollingSidebarTokens} ${cn("relative pl-[var(--rs-gutter)]", className)}`}
      style={{ "--rs-size": `${size}px` } as CSSProperties}
    >
      <ul ref={listRef}>
        {items.map((item, index) => {
          const isActive = index === activeIndex;
          return (
            <li key={item.id}>
              <Button
                ref={(node) => {
                  rowRefs.current[index] = node;
                }}
                tabIndex={isActive ? 0 : -1}
                aria-current={isActive ? "true" : undefined}
                onClick={() => select(item.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={cn(
                  "flex h-10 w-full items-center rounded-md p-0 text-left text-[16px] font-normal tracking-[-0.005em] transition-colors duration-[240ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rs-focus)] pointer-coarse:h-11",
                  isActive ? "text-[var(--rs-ink)]" : "text-[var(--rs-muted)] hover:text-[var(--rs-hover)]",
                )}
              >
                {item.label}
              </Button>
            </li>
          );
        })}
      </ul>

      {/* The ball: one element for the whole list, purely decorative. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-[calc((var(--rs-gutter)-var(--rs-size))/2)] h-[var(--rs-size)] w-[var(--rs-size)]"
        style={{
          y,
          opacity: ballOpacity,
          visibility: measured && activeIndex >= 0 ? "visible" : "hidden",
        }}
      >
        {/* The shared ball supplies the reference surface, shadow and marks. */}
        <RollingBall theta={theta} radius={radius} scaleX={scaleX} scaleY={scaleY} />
      </motion.div>
    </nav>
  );
}

