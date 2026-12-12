"use client";

import { useId, useState } from "react";
import { motion, type Transition } from "motion/react";
import { PiHandPalmFill, PiPhoneDisconnectFill } from "react-icons/pi";

// Filled glyphs for morphing footer buttons, each with its own small life:
// a reaction to hover, a squash on press and a gesture when its state flips
// (the mic dips as its slash draws, the hand waves when raised, pause folds into
// play). Every glyph is driven by `act`, the button's gesture state, so the
// whole button is the hit area and the icon only performs.

export type Act = "rest" | "hover" | "tap";

/** Tracks a button's gesture state; spread `handlers` onto a motion element. */
export function useAct() {
  const [act, setAct] = useState<Act>("rest");
  return {
    act,
    handlers: {
      onHoverStart: () => setAct("hover"),
      onHoverEnd: () => setAct("rest"),
      onTapStart: () => setAct("tap"),
      onTap: () => setAct("hover"),
      onTapCancel: () => setAct("rest"),
    },
  };
}

const MICRO: Transition = { type: "spring", visualDuration: 0.26, bounce: 0.5 };
const STILL: Transition = { duration: 0 };
// The mic's cut and slash are drawn by a dash pattern, so each needs its own path
// length in user units (rounded up, so an offset of the same value hides it whole).
// Motion's `pathLength` normalises the dash to 1 unit instead, which draws the slash
// as an invisible dotted line.
const MIC_CUT_LEN = 26;
const MIC_SLASH_LEN = 23;

type Base = { act: Act; reduce: boolean; className?: string };

/** The mic: a filled capsule whose slash draws across it (cutting a gap) when muted. */
export function MicGlyph({ muted, act, reduce, className = "size-[18px]" }: Base & { muted: boolean }) {
  const id = useId().replace(/:/g, "");
  const tr = reduce ? STILL : MICRO;
  // muting draws the slash on a spring; unmuting wipes it back the way it came, at
  // once and just as visibly (the offset hides it whole, so it needs no fade)
  const draw: Transition = reduce
    ? STILL
    : muted
      ? { type: "spring", visualDuration: 0.3, bounce: 0.15 }
      : { duration: 0.24, ease: [0.4, 0, 0.2, 1] };
  return (
    <motion.svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden
      initial={false}
      // the toggle dips it; the two keyframe sets differ so every flip replays
      animate={{
        y: reduce ? 0 : muted ? [0, 2.5, 0] : [0, -2.5, 0],
        scale: act === "tap" ? 0.82 : act === "hover" ? 1.08 : 1,
      }}
      transition={{ y: reduce ? STILL : { duration: 0.34, ease: [0.32, 0.72, 0, 1] }, scale: tr }}
    >
      <defs>
        <mask id={`cut-${id}`} maskUnits="userSpaceOnUse">
          <rect width={24} height={24} fill="white" />
          <motion.path
            d="M3 2.5 21 20.5"
            fill="none"
            stroke="black"
            strokeWidth={4.2}
            strokeLinecap="round"
            strokeDasharray={MIC_CUT_LEN}
            initial={false}
            animate={{ strokeDashoffset: muted ? 0 : MIC_CUT_LEN }}
            transition={draw}
          />
        </mask>
      </defs>
      <g mask={`url(#cut-${id})`} fill="currentColor">
        <rect x={8} y={2} width={8} height={13} rx={4} />
        <path d="M5 11a1 1 0 0 1 2 0 5 5 0 0 0 10 0 1 1 0 1 1 2 0 7 7 0 0 1-6 6.93V20h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-2.07A7 7 0 0 1 5 11Z" />
      </g>
      <motion.path
        d="M4 3.5 20 19.5"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={MIC_SLASH_LEN}
        initial={false}
        animate={{ strokeDashoffset: muted ? 0 : MIC_SLASH_LEN }}
        transition={draw}
      />
    </motion.svg>
  );
}

/** A raised palm: waves when raised, tilts on hover. */
export function HandGlyph({ raised, act, reduce, className = "size-[18px]" }: Base & { raised: boolean }) {
  return (
    <motion.span
      className="grid place-items-center"
      style={{ originX: 0.5, originY: 0.9 }}
      initial={false}
      animate={{
        rotate: reduce ? 0 : raised ? [0, -18, 14, -8, 4, 0] : [0, 8, 0],
        scale: act === "tap" ? 0.84 : act === "hover" ? 1.08 : 1,
      }}
      transition={{ rotate: reduce ? STILL : { duration: raised ? 0.7 : 0.3, ease: "easeInOut" }, scale: reduce ? STILL : MICRO }}
    >
      <PiHandPalmFill className={className} aria-hidden />
    </motion.span>
  );
}

/** Hang up: the receiver tips down on hover and rocks on press. */
export function LeaveGlyph({ act, reduce, className = "size-[19px]" }: Base) {
  return (
    <motion.span
      className="grid place-items-center"
      initial={false}
      animate={{ rotate: act === "tap" ? 14 : act === "hover" ? -14 : 0, y: act === "hover" ? 1 : 0, scale: act === "tap" ? 0.86 : 1 }}
      transition={reduce ? STILL : MICRO}
    >
      <PiPhoneDisconnectFill className={className} aria-hidden />
    </motion.span>
  );
}

const PAUSE_L = "M6 5 L10 5 L10 19 L6 19 Z";
const PAUSE_R = "M14 5 L18 5 L18 19 L14 19 Z";
const PLAY_L = "M7 4.5 L13 8.2 L13 15.8 L7 19.5 Z";
const PLAY_R = "M13 8.2 L19.5 12 L19.5 12 L13 15.8 Z";

/** Pause bars ↔ play triangle: each bar morphs into one half; the glyph pops on every flip. */
export function PlayPauseGlyph({ paused, act, reduce, spring, className = "size-[18px]" }: Base & { paused: boolean; spring?: Transition }) {
  const tr = reduce ? STILL : (spring ?? { type: "spring", visualDuration: 0.3, bounce: 0.25 });
  return (
    <motion.svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden
      initial={false}
      animate={{
        scale: reduce ? 1 : act === "tap" ? 0.8 : paused ? [1, 0.84, 1.1, 1] : [1, 0.86, 1.08, 1],
      }}
      transition={reduce ? STILL : act === "tap" ? MICRO : { duration: 0.4, ease: "easeOut" }}
    >
      <motion.path initial={false} animate={{ d: paused ? PLAY_L : PAUSE_L }} transition={tr} fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
      <motion.path initial={false} animate={{ d: paused ? PLAY_R : PAUSE_R }} transition={tr} fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
    </motion.svg>
  );
}

/** Stop: a soft square that tightens on hover and squashes on press. */
export function StopGlyph({ act, reduce, className = "size-[18px]" }: Base) {
  return (
    <motion.svg viewBox="0 0 24 24" className={className} aria-hidden>
      <motion.rect
        x={5.5}
        y={5.5}
        width={13}
        height={13}
        fill="currentColor"
        initial={false}
        animate={{ rx: act === "hover" ? 6.5 : 3.5, scale: act === "tap" ? 0.78 : act === "hover" ? 0.92 : 1 }}
        style={{ originX: "12px", originY: "12px" }}
        transition={reduce ? STILL : MICRO}
      />
    </motion.svg>
  );
}

/** "+1": nudges up on hover; every press floats a ghost "+1" away. */
export function PlusOneGlyph({ act, reduce, count }: Base & { count: number }) {
  return (
    <motion.span
      className="relative grid place-items-center text-[16px] leading-none font-bold tracking-[-0.02em] tabular-nums"
      initial={false}
      animate={{ y: act === "hover" ? -1.5 : 0, scale: act === "tap" ? 0.84 : 1 }}
      transition={reduce ? STILL : MICRO}
    >
      +1
      {!reduce && count > 0 && (
        <motion.span
          key={count}
          aria-hidden
          className="pointer-events-none absolute inset-0 grid place-items-center"
          initial={{ y: 0, opacity: 0.9, scale: 1 }}
          animate={{ y: -18, opacity: 0, scale: 1.15 }}
          transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
        >
          +1
        </motion.span>
      )}
    </motion.span>
  );
}
