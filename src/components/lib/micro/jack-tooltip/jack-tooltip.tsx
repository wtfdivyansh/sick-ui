"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type JackTooltipTuning = {
  /** How far above the button the tip comes to rest, in px. */
  reach: number;
  /** How hard the coil throws it up. */
  spring: number;
  /** How soon it stops bouncing. Lower bounces for longer. */
  damping: number;
  /** How far it wobbles from side to side. */
  wobble: number;
};

export const JACK: JackTooltipTuning = { reach: 26, spring: 520, damping: 13, wobble: 1 };

export type JackTooltipProps = Omit<React.ComponentProps<"button">, "children"> & {
  /** What the button says. */
  children: React.ReactNode;
  /** What springs out of it. */
  tip: React.ReactNode;
  tuning?: Partial<JackTooltipTuning>;
};

/** The button's height, and how much of its top is lid. */
const BOX = 44;
const LID = 11;
/** Where the tip's foot sits when it is packed away: just off the floor of the box. */
const PACKED = 5 - BOX;
/** The coil: how many times it turns, and how wide it is when drawn out. */
const TURNS = 11;
const COIL = 8;

const SWAY = { type: "spring", stiffness: 170, damping: 4.6, restDelta: 0.05, restSpeed: 0.5 } as const;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * clamp(t);

/** The zigzag from the floor of the box to the tip's foot. It bends more the higher it gets. */
function coil(h: number, sway: number) {
  const tall = h - PACKED;
  // Pressed flat it spreads a little, as a spring does.
  const wide = COIL + 2.5 * clamp(1 - tall / (BOX + 16));
  let d = "";
  for (let i = 0; i <= TURNS; i++) {
    const t = i / TURNS;
    const side = i === 0 || i === TURNS ? 0 : i % 2 ? 1 : -1;
    d += `${i ? "L" : "M"}${(sway * t * t + side * wide).toFixed(2)} ${(-PACKED - tall * t).toFixed(2)}`;
  }
  return d;
}

/**
 * A button that keeps its tooltip packed inside on a spring. Point at it and the lid pops open and
 * the tip jumps out on its coil, wobbling; leave and it is squashed back in and the lid shuts.
 */
export function JackTooltip({
  children,
  tip,
  tuning,
  className,
  disabled,
  onFocus,
  onBlur,
  onKeyDown,
  "aria-describedby": describedBy,
  ...props
}: JackTooltipProps) {
  const reduce = useReduceMotion();
  const { reach, spring, damping, wobble } = { ...JACK, ...tuning };
  const id = React.useId();
  const [open, setOpen] = React.useState(false);

  const rootRef = React.useRef<HTMLSpanElement>(null);
  const tipRef = React.useRef<HTMLSpanElement>(null);
  const timer = React.useRef(0);
  /** Which way to throw the tip: away from the side the pointer came in on. */
  const throwTo = React.useRef(1);
  /** How small the tip has to get to fit in the box. */
  const fit = React.useRef({ x: 0.8, y: 0.5, tall: 30 });

  const height = useMotionValue(PACKED);
  const swing = useMotionValue(0);
  const latch = useMotionValue(0);
  const thump = useMotionValue(1);

  const squashX = useTransform(height, (h) => mix(fit.current.x, 1, (h + LID) / (LID + 12)));
  const squashY = useTransform(height, (h) => mix(fit.current.y, 1, (h - PACKED) / (-LID - PACKED)));
  // Whatever the lid is doing, it can't be lower than the tip that is under it.
  const lid = useTransform(() => {
    const top = height.get() + fit.current.tall * squashY.get();
    return Math.min(176, Math.max(latch.get(), mix(0, 112, (top + LID + 3) / (LID + 3))));
  });
  const lidLayer = useTransform(lid, (deg): number => (deg < 90 ? 4 : 1));
  const lidUnder = useTransform(lid, (deg) => (deg < 90 ? "hidden" : "visible"));
  // A lid that is all but shut covers the inside, edges and all.
  const inside = useTransform(lid, (deg): "visible" | "hidden" => (deg > 4 ? "visible" : "hidden"));
  const tipY = useTransform(height, (h) => -h);
  const tipTurn = useTransform(swing, (s) => s * 0.85);
  const path = useTransform(() => coil(height.get(), swing.get()));
  // Once packed away the button is drawn in one piece, so there is no seam to catch a hairline in.
  const out = useTransform(() => {
    const up = height.get();
    const ajar = latch.get();
    return up > PACKED + 0.5 || ajar > 0.5;
  });
  const packed = useTransform(out, (is): "visible" | "hidden" => (is ? "visible" : "hidden"));
  const lidOver = useTransform(() => {
    const shown = out.get();
    const deg = lid.get();
    return shown && deg < 90 ? "visible" : "hidden";
  });
  const front = useTransform(out, (is) => (is ? `${LID}px 0px 0px` : "0px"));
  const frontRadius = useTransform(out, (is) => (is ? "0px 0px 12px 12px" : "12px"));

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const el = tipRef.current;
    if (!root || !el) return;
    const measure = () => {
      fit.current = {
        x: Math.min(1, (root.offsetWidth - 20) / el.offsetWidth),
        y: Math.min(0.5, 15 / el.offsetHeight),
        tall: el.offsetHeight,
      };
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const started = React.useRef(false);
  React.useEffect(() => {
    if (!open && !started.current) return;
    started.current = true;
    if (reduce) {
      swing.jump(0);
      latch.jump(0);
      height.jump(open ? 8 : PACKED);
      return;
    }
    const runs = open
      ? [
          animate(latch, 152, { type: "spring", stiffness: 620, damping: 15 }),
          animate(height, reach, { type: "spring", stiffness: spring, damping, mass: 0.8, delay: 0.03 }),
          animate(swing, 0, { ...SWAY, velocity: throwTo.current * 190 * wobble }),
        ]
      : [
          animate(swing, 0, { duration: 0.14, ease: "easeOut" }),
          animate(height, PACKED, { duration: 0.17, ease: [0.5, 0, 0.9, 0.6] }),
          // It shuts, the spring knocks it up once from inside, and it shuts for good.
          animate(latch, [null, 0, 30, 0], {
            duration: 0.38,
            times: [0, 0.5, 0.72, 1],
            ease: ["easeIn", "easeOut", "easeIn"],
          }),
          animate(thump, [1, 1, 0.93, 1], { duration: 0.42, times: [0, 0.42, 0.56, 1], ease: "easeOut" }),
        ];
    return () => runs.forEach((run) => run.stop());
  }, [open, reduce, reach, spring, damping, wobble, height, swing, latch, thump]);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const turn = (next: boolean, wait = 0) => {
    window.clearTimeout(timer.current);
    if (next && disabled) return;
    timer.current = window.setTimeout(() => setOpen(next), wait);
  };
  /** How far the pointer is from the middle, -1..1. */
  const aside = (event: React.PointerEvent) => {
    const box = rootRef.current!.getBoundingClientRect();
    return Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
  };

  return (
    <motion.span
      ref={rootRef}
      // The ink is a little see-through, so the face is a tint of it over solid ground.
      className="relative isolate inline-block origin-bottom align-middle [--face:linear-gradient(var(--micro-1,#f3f4f6),var(--micro-1,#f3f4f6))] dark:[--face:linear-gradient(color-mix(in_oklab,var(--lib-ink)_11%,transparent),color-mix(in_oklab,var(--lib-ink)_11%,transparent))]"
      style={{ height: BOX, scaleY: thump }}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        if (!open) throwTo.current = aside(event) > 0 ? -1 : 1;
        // Long enough that a pointer only passing by doesn't set it off.
        turn(true, 50);
      }}
      onPointerMove={(event) => {
        if (!open || reduce || event.pointerType === "touch") return;
        // The tip leans after the pointer, and keeps whatever wobble it had.
        animate(swing, aside(event) * 5 * wobble, SWAY);
      }}
      onPointerLeave={(event) => event.pointerType !== "touch" && turn(false, 90)}
    >
      {/* inside the box, seen over its front edge */}
      <motion.span
        aria-hidden
        className="absolute inset-x-px top-[0.5px] rounded-t-[11px] bg-[color-mix(in_oklab,black_55%,var(--ground))]"
        style={{ height: LID + 8, visibility: reduce ? "hidden" : inside }}
      />

      {/* the lid, hinged along the back */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 origin-top"
        style={{
          height: LID + 1,
          rotateX: reduce ? 0 : lid,
          zIndex: reduce ? 4 : lidLayer,
          transformPerspective: 260,
        }}
      >
        <motion.span
          className="absolute inset-0 rounded-t-xl bg-(--ground) bg-(image:--face) shadow-(--micro-edge-in)"
          style={{ visibility: reduce ? "hidden" : lidOver }}
        />
        <motion.span
          className="absolute inset-x-2.5 inset-y-0 rounded-b-md bg-[color-mix(in_oklab,var(--lib-ink)_30%,var(--ground))]"
          style={{ visibility: reduce ? "hidden" : lidUnder }}
        />
      </motion.span>

      <motion.svg
        aria-hidden
        className="pointer-events-none absolute top-0 left-1/2 z-2 size-px overflow-visible"
        style={{ visibility: reduce ? "hidden" : packed }}
      >
        <motion.path
          d={path}
          fill="none"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-[color-mix(in_oklab,var(--lib-ink)_62%,var(--ground))]"
        />
      </motion.svg>

      {/* lets the pointer travel up to the tip without losing it */}
      {open && <span aria-hidden className="absolute inset-x-0 bottom-full z-2" style={{ height: reach }} />}

      <span className="pointer-events-none absolute bottom-full left-1/2 z-2 -translate-x-1/2">
        <motion.span
          ref={tipRef}
          id={id}
          role="tooltip"
          className={cn(
            "block w-max max-w-56 origin-bottom rounded-[9px] bg-(--lib-ink) px-3 py-1.5 text-center text-[13px] leading-[18px] font-medium text-balance text-(--ground)",
            open && "pointer-events-auto",
          )}
          style={{
            x: swing,
            y: tipY,
            rotate: tipTurn,
            scaleX: reduce ? 1 : squashX,
            scaleY: reduce ? 1 : squashY,
            visibility: packed,
          }}
        >
          {tip}
        </motion.span>
      </span>

      <button
        type="button"
        {...props}
        disabled={disabled}
        aria-describedby={cn(describedBy, open && id) || undefined}
        onPointerDown={(event) => {
          props.onPointerDown?.(event);
          if (event.pointerType !== "touch") return;
          throwTo.current = aside(event) > 0 ? -1 : 1;
          turn(true);
        }}
        onFocus={(event) => {
          onFocus?.(event);
          if (event.currentTarget.matches(":focus-visible")) turn(true);
        }}
        onBlur={(event) => {
          onBlur?.(event);
          turn(false);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            turn(false);
          }
        }}
        className={cn(
          "relative z-3 inline-flex h-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-medium whitespace-nowrap text-(--lib-ink) outline-2 outline-offset-3 outline-transparent select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring disabled:cursor-default disabled:text-(--lib-muted)",
          className,
        )}
      >
        {/* the front of the box */}
        <motion.span
          aria-hidden
          className="absolute -z-1 bg-(--ground) bg-(image:--face)"
          style={{ inset: reduce ? "0px" : front, borderRadius: reduce ? "12px" : frontRadius }}
        />
        {children}
      </button>
    </motion.span>
  );
}
