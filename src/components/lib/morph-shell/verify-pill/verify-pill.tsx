"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useBind } from "@anaarsonist/ruido/react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { AnimatePresence, animate, motion, useAnimate, useMotionValue, useTransform, type Transition } from "motion/react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { IconMailFilled } from "@tabler/icons-react";
import { OTPInput } from "@ui-sdk/react/otp-input";
import { cn } from "../../../../lib/utils";
import { EASE_OUT } from "../../shared/easing";
import { useDismiss } from "../shared/morph-shell";
import { FOLD, MorphSurface, fade, pillView, useFollowFocus } from "../shared/morph-parts";

// Verify pill. "Verify email" opens into code boxes. The row starts out exactly as
// wide as the pill and grows with the surface on the same curve, every box keeping
// its share of the width, so none is ever cut by the edge or overlaps another.
// Typing (or pasting, or the phone's one-time-code autofill) fills the boxes, each
// digit popping in. A full code is checked; while it is, the boxes ripple gently.
// A wrong code shakes the row, flashes red and clears for another go. A right one
// turns the boxes green together, with no wave of its own. Then the boxes grow into the padding and the
// gaps between them until they meet, filling the card as one green bar, which springs in around
// a "Verified" label as a snug, fully rounded pill, overshooting a hair and settling back out,
// closing on its own centre. The check draws itself, and as the pill lands it bounces once.
// Nothing rings out from it: the landing is the pill's own, no halo spreading past its edge.
// Escape or a press outside, while entering a code, folds the boxes back into the pill.

type Step = "idle" | "code" | "checking" | "verified";

const BOX = 40;
// When the pill's own parts return after the boxes merge back: as the merge finishes, so there is no empty moment.
const BACK = 0.18;
const GAP = 6;
// The row's width, and the card's padding around it.
const ROW = (n: number) => n * BOX + (n - 1) * GAP;
const PAD = 6;

const JOIN = 0.4;
// Eased in as well as out, so the green swells into the padding rather than snapping to it.
const FILL = { duration: 0.4, ease: [0.5, 0, 0.2, 1] } as const;
// A short beat as one solid bar before it closes, so the two moves read apart.
const CLOSE = JOIN + FILL.duration + 0.08;
// The bar closing in to the pill lands on a spring with a real overshoot: it comes in a touch
// past the label and settles back out, so the landing reads as a bounce instead of a glide.
const SETTLE = { type: "spring", visualDuration: 0.56, bounce: 0.38 } as const;
// The boxes open on the same spring, with a stronger tail than the shared one.
const OPEN = { type: "spring", visualDuration: 0.46, bounce: 0.4 } as const;
// Each digit pops in and overshoots its box before settling.
const DIGIT = { type: "spring", visualDuration: 0.34, bounce: 0.55 } as const;

/**
 * Every spring this pill runs on, in the order they fire: the boxes opening, each digit
 * landing, and the verified pill closing. Demos swap them for dials; the shape stays the same.
 */
export type VerifyPillSprings = {
  open: Transition;
  digit: Transition;
  settle: Transition;
};

type SpringSpec = {
  type: "spring";
  visualDuration: number;
  bounce: number;
};

/** The same springs as plain numbers, so a demo's dials can start from them. */
export const VERIFY_SPRINGS: Record<keyof VerifyPillSprings, SpringSpec> = {
  open: OPEN,
  digit: DIGIT,
  settle: SETTLE,
};

/** How long a transition lasts in ms, so timing that waits on a dialled spring follows it. */
function springMs(transition: Transition): number {
  const spec = transition as {
    visualDuration?: number;
    duration?: number;
    stiffness?: number;
    damping?: number;
    mass?: number;
  };
  if (typeof spec.visualDuration === "number") return Math.round(spec.visualDuration * 1000);
  if (typeof spec.duration === "number") return Math.round(spec.duration * 1000);
  // A physics spring says nothing about its length: read it off its own numbers, close enough
  // for the landing pulse and the delay a re-fill waits on.
  if (typeof spec.stiffness === "number" && spec.stiffness > 0) {
    const mass = spec.mass ?? 1;
    const omega = Math.sqrt(spec.stiffness / mass);
    const ratio = (spec.damping ?? 0) / (2 * Math.sqrt(spec.stiffness * mass));
    const stretch = ratio < 1 ? 1 / Math.sqrt(1 - ratio ** 2) : 1;
    return Math.round(Math.min(1.6, ((2 * Math.PI) / omega) * stretch) * 1000);
  }
  return 560;
}

/** Accepts any code but 000000 after a short wait, so the demo can show both outcomes. */
const demoVerify = (code: string) => new Promise<boolean>((r) => setTimeout(() => r(code !== "000000"), 700));

export type VerifyPillHandle = {
  /** Opens the boxes if they are closed, drops a code into them and checks it. */
  fill: (code: string) => void;
  /** Closes the card back to the pill, ready for another go. */
  reset: () => void;
};

export type VerifyPillProps = {
  length?: number;
  label?: string;
  /** Resolves true when the code is right. */
  onVerify?: (code: string) => Promise<boolean>;
  /** Replaces any of the pill's springs, e.g. from a demo's dials. */
  springs?: Partial<VerifyPillSprings>;
  className?: string;
  ref?: Ref<VerifyPillHandle>;
};

export function VerifyPill({ length = 6, label = "Verify email", onVerify = demoVerify, springs: springsProp, className, ref }: VerifyPillProps) {
  useBind();
  const reduce = useReduceMotion();
  const springs = { ...VERIFY_SPRINGS, ...springsProp };
  const settleMs = springMs(springs.settle);
  const [step, setStep] = useState<Step>("idle");
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const [done, setDone] = useState(false);
  // How big the row is while it fits inside the pill: where it opens from, and folds back to.
  const [from, setFrom] = useState(0.5);
  const root = useRef<HTMLDivElement>(null);
  const [row, animateRow] = useAnimate<HTMLDivElement>();

  // The card is 2 * PAD taller than the pill; moving down by PAD as it closes keeps its centre
  // still, so it closes in from both sides instead of only rising from the bottom.
  const settleY = useMotionValue(0);
  const pulse = useMotionValue(1);
  // 0 to 1 as the boxes grow into the padding and gaps. The space they take is exactly what the
  // padding and gaps give up, so the card keeps its size and only the green spreads.
  const fill = useMotionValue(0);
  const pad = useTransform(fill, [0, 1], [PAD, 0]);
  // With its unit: Motion only adds px to the properties it knows, and gap isn't one of them, so a
  // bare number is written as `gap: 3.2`, which the browser drops, holding the gap until it hits 0.
  const gap = useTransform(fill, (v) => `${GAP * (1 - v)}px`);
  const boxW = useTransform(fill, [0, 1], [BOX, BOX + (GAP * (length - 1) + PAD * 2) / length]);
  const boxH = useTransform(fill, [0, 1], [44, 44 + PAD * 2]);
  // Squaring up as they meet, so no notch is left between them; the card rounds the outer corners.
  const boxR = useTransform(fill, [0, 1], [14, 0]);
  // One card from the first box to "Verified"; only the pill is a different shape.
  const { open: openSpring, digit: digitSpring, settle: settleSpring } = springs;
  // The landing timers read the spring at fire time, so a re-render mid-flight
  // (a new object from a demo's dials, say) never restarts them.
  const settleRef = useRef(springs.settle);
  useEffect(() => {
    settleRef.current = springs.settle;
  }, [springs.settle]);
  const card = step !== "idle";
  const open = step === "code" || step === "checking";
  const verified = step === "verified";

  useEffect(() => {
    if (!verified) return;
    const join = setTimeout(() => (reduce ? fill.jump(1) : animate(fill, 1, FILL)), JOIN * 1000);
    const close = setTimeout(() => {
      setDone(true);
      if (reduce) return settleY.jump(PAD);
      animate(settleY, PAD, settleRef.current);
      // Once it has landed: one firm bounce of its own.
      const landed = settleMs / 1000 - 0.14;
      animate(pulse, [1, 1.07, 0.99, 1], { duration: 0.62, ease: "easeOut", times: [0, 0.3, 0.62, 1], delay: landed });
    }, CLOSE * 1000);
    return () => {
      clearTimeout(join);
      clearTimeout(close);
    };
  }, [verified, reduce, settleY, pulse, fill, settleMs]);

  const cancel = () => {
    if (step !== "code") return;
    cue("close", { emphasis: "subtle" });
    setStep("idle");
    setCode("");
  };
  useDismiss(open, root, cancel);
  useFollowFocus(open, root, "input[data-code], [data-code] input", "[data-pill]");

  const check = useCallback(async (value: string) => {
    setStep("checking");
    const ok = await onVerify(value);
    if (ok) {
      cue("success");
      setStep("verified");
      return;
    }
    setStep("code");
    cue("error");
    setWrong(true);
    if (!reduce && row.current)
      animateRow(row.current, { x: [0, -11, 11, -7, 7, -3, 0] }, { duration: 0.46, ease: EASE_OUT });
    setTimeout(() => {
      setCode("");
      setWrong(false);
      root.current?.querySelector<HTMLInputElement>("input[data-code], [data-code] input")?.focus({ preventScroll: true });
    }, 520);
  }, [onVerify, reduce, row, animateRow]);

  const type = (value: string) => {
    if (step !== "code" || wrong) return;
    const v = value.replace(/\D/g, "").slice(0, length);
    setCode(v);
    if (v.length === length) check(v);
  };

  // Opens the boxes (after `delay`, so a verified card can fold back first), drops
  // the code in and checks it.
  const fillWith = useCallback(
    (value: string, delay: number) => {
      const next = value.replace(/\D/g, "").slice(0, length);
      window.setTimeout(() => {
        const w = root.current?.offsetWidth;
        if (w) setFrom(Math.min(1, Math.max(0.2, (w - PAD * 2) / ROW(length))));
        setStep("code");
        setCode(next);
        // Let the boxes finish opening and the digits pop before it checks.
        if (next.length === length) window.setTimeout(() => void check(next), 420);
      }, delay * 1000);
    },
    [check, length],
  );

  // The demo's toolbar drives the pill from outside: one call fills a code, the
  // other clears everything the verification left behind.
  useImperativeHandle(
    ref,
    () => ({
      fill: (value: string) => {
        if (step === "checking" || wrong) return;
        if (step === "verified") {
          // Land the pill first, then run the new code: the green card has to leave
          // before the boxes come back in, never on top of it.
          setStep("idle");
          setCode("");
          setWrong(false);
          setDone(false);
          fill.jump(0);
          settleY.jump(0);
          pulse.jump(1);
          fillWith(value, settleMs / 1000);
          return;
        }
        fillWith(value, 0);
      },
      reset: () => {
        setStep("idle");
        setCode("");
        setWrong(false);
        setDone(false);
        fill.jump(0);
        settleY.jump(0);
        pulse.jump(1);
      },
    }),
    [step, wrong, fill, settleY, pulse, fillWith, settleMs],
  );

  // How far each box sits from the row's centre.
  const fromCentre = (i: number) => ((length - 1) / 2 - i) * (BOX + GAP);
  // 0 for the middle pair, rising outward.
  const rank = (i: number) => Math.floor(Math.abs((length - 1) / 2 - i));

  return (
    <MorphSurface
      id="verify-pill"
      shape={done ? "done" : card}
      grow={card}
      spring={done ? settleSpring : card ? openSpring : undefined}
      // 22 on a 44-high pill is fully round.
      radius={card && !done ? 20 : 22}
      // Green under the bar the boxes have become, at once: nothing of the surface shows while it changes.
      // Grey, with white boxes on it, so the pill shows on a white page as well as a grey one.
      fillClassName="bg-[#e8e8ea] dark:bg-[#232326]"
      tint={done ? "bg-emerald-500 transition-none dark:bg-emerald-500" : undefined}
      rootRef={root}
      shellStyle={{ y: settleY, scale: pulse }}
      className={className}
    >
      {step === "idle" && (
        <motion.button
          key="idle"
          {...pillView}
          type="button"
          data-pill
          data-ruido="open"
          onClick={() => {
            const w = root.current?.offsetWidth;
            if (w) setFrom(Math.min(1, Math.max(0.2, (w - PAD * 2) / ROW(length))));
            setStep("code");
          }}
          className="flex h-11 cursor-pointer rounded-[22px] items-center gap-2 pr-4 pl-3.5 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-foreground/20 focus-visible:ring-inset"
        >
          {/* Back as the boxes finish merging into the centre. */}
          <motion.span variants={fade(BACK)} className="grid place-items-center">
            <IconMailFilled size={17} />
          </motion.span>
          <motion.span variants={fade(BACK + 0.02)}>{label}</motion.span>
        </motion.button>
      )}

      {card && !done && (
        <motion.div
          key="code"
          // The boxes leave by merging back into the centre; the row waits for them.
          variants={{
            hidden: { opacity: 1 },
            show: { opacity: 1 },
            exit: { opacity: 1, transition: { duration: FOLD.duration } },
          }}
          initial="hidden"
          animate="show"
          exit="exit"
          className="relative"
          style={{ padding: pad }}
        >
          <motion.div ref={row} className="relative flex" style={{ gap }}>
            {Array.from({ length }, (_, i) => (
              <motion.span
                key={i}
                aria-hidden
                // The row opens as one piece: each box sits at `from` of its place and size, so together they
                // span the pill's width, and grows on the surface's own curve with no delay. Spacing and size
                // scale alike, so the boxes never overlap, and the row is always as wide as the surface, so
                // no edge cuts them. Only the fade and focus are staggered, rippling outward from the middle.
                variants={{
                  hidden: { x: fromCentre(i) * (1 - from), scale: from, opacity: 0, filter: "blur(4px)" },
                  show: {
                    x: 0,
                    scale: 1,
                    opacity: 1,
                    filter: "blur(0px)",
                    transition: {
                      x: openSpring,
                      scale: openSpring,
                      opacity: { duration: 0.2, ease: EASE_OUT, delay: rank(i) * 0.04 },
                      filter: { duration: 0.28, ease: EASE_OUT, delay: rank(i) * 0.04 },
                    },
                  },
                  // Once verified they don't travel: they already fill the card, now the same green, so they just give way.
                  exit: verified
                    ? { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }
                    : {
                        x: fromCentre(i) * (1 - from),
                        scale: from,
                        opacity: 0,
                        filter: "blur(4px)",
                        transition: { x: FOLD, scale: FOLD, opacity: { duration: 0.24, ease: EASE_OUT }, filter: { duration: 0.24, ease: EASE_OUT } },
                      },
                }}
                className={cn(
                  "relative grid place-items-center text-lg font-medium tabular-nums transition-[background-color,box-shadow] duration-200",
                  verified ? "bg-emerald-500 text-white" : wrong ? "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-white dark:bg-white/[0.07]",
                  step === "code" && !wrong && i === Math.min(code.length, length - 1) && "ring-2 ring-foreground/25 ring-inset",
                )}
                // Green runs along the row, left to right.
                style={{
                  width: boxW,
                  height: boxH,
                  borderRadius: boxR,
                }}
              >
                <motion.span
                  className="grid place-items-center"
                  // A gentle ripple along the boxes while the code is checked. Success has no wave
                  // of its own: the row turns green together and the fill takes it from there.
                  animate={step === "checking" && !reduce ? { y: [0, -4, 0] } : { y: 0 }}
                  transition={
                    step === "checking"
                      ? {
                          duration: 0.7,
                          repeat: Infinity,
                          ease: "easeInOut",
                          delay: i * 0.08,
                        }
                      : { duration: 0.2 }
                  }
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    {code[i] && (
                      <motion.span
                        key={code[i]}
                        initial={{ scale: 0.4, opacity: 0, y: 6 }}
                        animate={{
                          scale: 1,
                          opacity: 1,
                          y: 0,
                          transition: digitSpring,
                        }}
                        exit={{
                          scale: 0.6,
                          opacity: 0,
                          transition: { duration: 0.12 },
                        }}
                        className="inline-block"
                      >
                        {code[i]}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.span>
              </motion.span>
            ))}
          </motion.div>
          {/* One real input over the boxes: typing, pasting and one-time-code autofill all land here. */}
          <OTPInput
            data-code
            data-ruido="type"
            value={code}
            onValueChange={type}
            onKeyDown={(e) => e.key === "Escape" && cancel()}
            pattern="digits"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            aria-label={`Enter the ${length}-digit code`}
            aria-invalid={wrong}
            disabled={step !== "code"}
            className={cn("absolute inset-0 opacity-0", verified ? "pointer-events-none" : "cursor-text")}
          />
          <span className="sr-only" aria-live="polite">
            {step === "checking" ? "Checking code" : wrong ? "That code is not right. Try again." : ""}
          </span>
        </motion.div>
      )}

      {done && (
        // Just the label: the surface hugs it edge to edge, with no padding or rim of its own.
        <motion.div
          key="done"
          // Starts PAD down, the card's centre, and rises with the closing surface, so it holds still on the page.
          variants={{ hidden: { y: PAD }, show: { y: 0, transition: settleSpring }, exit: { opacity: 0 } }}
          initial="hidden"
          animate="show"
          exit="exit"
          role="status"
          className="relative flex h-11 items-center gap-2 pr-4 pl-3.5 text-sm font-medium whitespace-nowrap text-white"
        >
          {/* Hidden as a whole until it starts drawing, so nothing undrawn ever sits over the melting boxes. */}
          <motion.svg
            aria-hidden
            viewBox="0 0 24 24"
            className="relative size-[18px]"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.05, delay: 0.2 } }}
          >
            <motion.path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1, transition: { duration: 0.4, ease: EASE_OUT, delay: 0.2 } }}
            />
          </motion.svg>
          <motion.span
            className="relative"
            initial={{ opacity: 0, filter: "blur(4px)" }}
            animate={{ opacity: 1, filter: "blur(0px)", transition: { duration: 0.36, ease: EASE_OUT, delay: 0.14 } }}
          >
            Verified
          </motion.span>
        </motion.div>
      )}
    </MorphSurface>
  );
}
