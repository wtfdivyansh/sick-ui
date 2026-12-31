"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useBind } from "@anaarsonist/ruido/react";
import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RiCheckLine } from "react-icons/ri";
import { cn } from "../../../lib/utils";
import { AutoHeight, KitStage, Swap, TrayCard, kit, useReduceMotion } from "../ai-kit/kit";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { Button } from "@ui-sdk/react/button";
import { Textarea } from "@ui-sdk/react/textarea";

// How was it, from 1 to 5? One quiet card.
//
//   face     one big face at the top reads the score: the mouth bends from a frown to a
//            grin, the brows worry at the bottom, the eyes smile at the top. It
//            follows whichever number you hover, before you even pick
//   scale    five number tiles that fill up to the score you're on; a solid ink tile slides to
//            your pick, with "Poor" and "Great" under the ends
//   detail   picking folds in a prompt that fits the score ("What went wrong?",
//            "What would make it a 5?", "What did you love?"), a few tags and a note
//   thanks   the form folds away and the face settles, grinning, over a thank-you
//
// The card is a tray holding a flat pan; the tray's footer says where you are and
// carries the one key. Tiles and keys are rounded squares, never pills.

export type FeedbackScoreProps = {
  product?: string;
  onSubmit?: (score: number, note: string, tags: string[]) => void;
  className?: string;
};

type Bucket = "low" | "mid" | "high";

const PROMPTS: Record<Bucket, { prompt: string; tags: string[] }> = {
  low: { prompt: "What went wrong?", tags: ["Too slow", "Confusing", "Missing a feature", "Buggy"] },
  mid: { prompt: "What would make it a 5?", tags: ["Speed", "Integrations", "Pricing", "Docs"] },
  high: { prompt: "What did you love?", tags: ["Design", "Speed", "Support", "Shortcuts"] },
};

const bucketOf = (s: number): Bucket => (s <= 2 ? "low" : s <= 4 ? "mid" : "high");
const SCALE = ["Poor", "Fair", "Okay", "Good", "Great"];
const EASE = [0.16, 1, 0.3, 1] as const;
const SPRING = { type: "spring", visualDuration: 0.3, bounce: 0.18 } as const;

const fade = (reduce: boolean, delay = 0) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, y: 6, filter: "blur(4px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.32, ease: EASE, delay } },
  exit: reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(4px)", transition: { duration: 0.16 } },
});

export function FeedbackScore({ product = "Sick UI", onSubmit, className }: FeedbackScoreProps) {
  useBind();
  const reduce = useReduceMotion();
  const uid = useId().replace(/:/g, "");
  const [score, setScore] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [sent, setSent] = useState(false);

  const shown = hover ?? score;
  const bucket = score === null ? null : bucketOf(score);
  const send = () => {
    if (score === null) return;
    cue("success");
    setSent(true);
    onSubmit?.(score, note, tags);
  };

  return (
    <TrayCard
      label="Feedback"
      // Flat: the pan stands off the tray by tone alone, with no shadow or lit edge on either.
      className={cn("max-w-[400px] bg-[#f0f0f1]! shadow-none! dark:bg-[var(--lib-tray)]!", className)}
      panClassName="px-5 pt-6 pb-5 shadow-none!"
      footer={
        <>
          <span className={cn(kit.num, "pl-2 text-[13px] text-[var(--lib-muted)]")}>
            <Swap id={sent ? "sent" : score === null ? "none" : `s${score}`}>
              {sent ? (
                <span className="flex items-center gap-1.5">
                  <RiCheckLine className="size-4 text-[var(--green-9)]" />
                  Sent
                </span>
              ) : score === null ? (
                "Pick a score"
              ) : (
                <span>
                  <span className="text-[var(--lib-ink)]">{score}</span> of 5 · {SCALE[score - 1]}
                </span>
              )}
            </Swap>
          </span>
          <AnimatePresence initial={false}>
            {!sent && (
              <Button
                key="send"
                disabled={score === null}
                onClick={send}
                className={cn(
                  kit.focus,
                  "ml-auto h-9 rounded-[12px] px-4 text-[13px] font-medium transition-[background-color,color,opacity] duration-200",
                  score === null ? "bg-[var(--lib-layer)] text-[var(--lib-faint)]" : "cursor-pointer bg-[var(--lib-ink)] text-[var(--lib-field)] hover:opacity-90",
                )}
                render={<motion.button exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: "blur(3px)", transition: { duration: 0.16 } }} />}
              >
                Send
              </Button>
            )}
          </AnimatePresence>
        </>
      }
    >
      <AutoHeight>
        <AnimatePresence mode="popLayout" initial={false}>
          {sent ? (
            <motion.div key="thanks" {...fade(reduce, 0.05)} className="flex flex-col items-center py-3 text-center">
              <motion.span layoutId={`${uid}-face`} layoutCrossfade={false} transition={SPRING}>
                <Face score={5} size={80} reduce={reduce} />
              </motion.span>
              <p className="mt-3 text-[19px] font-semibold tracking-[-0.02em]">Thanks, that helps</p>
              <p className={cn(kit.num, "text-[13px] text-[var(--lib-muted)]")}>
                Your {score} of 5 is in. We read every one.
              </p>
            </motion.div>
          ) : (
            <motion.div key="form" {...fade(reduce)} className="flex flex-col">
              <div className="flex flex-col items-center text-center">
                <motion.span layoutId={`${uid}-face`} layoutCrossfade={false} transition={SPRING}>
                  <Face score={shown} size={80} reduce={reduce} />
                </motion.span>
                <h2 className="mt-3.5 text-[19px] leading-6 font-semibold tracking-[-0.02em] text-balance">How was your week with {product}?</h2>
                <p className="mt-0.5 text-[13.5px] leading-5 text-[var(--lib-muted)]">
                  <Swap id={shown === null ? "hint" : `l${shown}`}>{shown === null ? "One tap is plenty." : SCALE[shown - 1]}</Swap>
                </p>
              </div>

              <RadioGroup aria-label="Rating from 1 to 5" value={score === null ? null : String(score)} onValueChange={(next) => { if (next === null) return; cue("select", { pitch: score === null || Number(next) >= score ? 2 : -2 }); setScore(Number(next)); }} className="mt-5 grid grid-cols-5 gap-1.5" onPointerLeave={() => setHover(null)}>
                {SCALE.map((label, i) => {
                  const n = i + 1;
                  const on = score === n;
                  const lit = shown !== null && n <= shown;
                  return (
                    <Radio
                      key={n}
                      value={String(n)}
                      aria-label={`${n}, ${label}`}
                      onPointerEnter={() => setHover(n)}
                      onFocus={() => setHover(n)}
                      onBlur={() => setHover(null)}
                      className={cn(
                        kit.focus,
                        "relative h-12 cursor-pointer rounded-[12px] transition-colors duration-150",
                        // the tiles up to the score fill in a shade, like a bar
                        lit ? "bg-[var(--lib-layer)]" : "bg-[var(--lib-tray)]",
                      )}
                    >
                      {on && <motion.span layoutId={`${uid}-pick`} className="absolute inset-0 rounded-[12px] bg-[var(--lib-ink)]" transition={reduce ? { duration: 0 } : SPRING} />}
                      <motion.span
                        className={cn(kit.num, "relative block text-[16px] font-semibold transition-colors duration-150", on ? "text-[var(--lib-field)]" : lit ? "text-[var(--lib-ink)]" : "text-[var(--lib-faint)]")}
                        initial={false}
                        animate={{ scale: on ? 1.1 : 1, y: hover === n && !on ? -1.5 : 0 }}
                        transition={reduce ? { duration: 0 } : { type: "spring", visualDuration: 0.26, bounce: 0.45 }}
                      >
                        {n}
                      </motion.span>
                    </Radio>
                  );
                })}
              </RadioGroup>
              <div aria-hidden className="mt-1.5 flex justify-between px-1 text-[12px] text-[var(--lib-faint)]">
                <span>{SCALE[0]}</span>
                <span>{SCALE[4]}</span>
              </div>

              <AnimatePresence initial={false}>
                {bucket && (
                  <motion.div key="detail" {...fade(reduce, 0.06)} className="mt-4 flex flex-col gap-2.5">
                    <label htmlFor={`${uid}-note`} className="text-[13px] font-medium">
                      <Swap id={bucket}>{PROMPTS[bucket].prompt}</Swap>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {PROMPTS[bucket].tags.map((t, i) => {
                          const on = tags.includes(t);
                          return (
                            <Button
                              key={`${bucket}-${t}`}
                              aria-pressed={on}
                              data-ruido="toggle" onClick={() => setTags((list) => (on ? list.filter((x) => x !== t) : [...list, t]))}
                              className={cn(
                                kit.focus,
                                "flex h-8 cursor-pointer items-center gap-1 rounded-[10px] px-3 text-[12.5px] font-medium transition-colors duration-200",
                                on ? "bg-[var(--lib-ink)] text-[var(--lib-field)]" : "bg-[var(--lib-tray)] text-[var(--lib-ink)] hover:bg-[var(--lib-layer)]",
                              )}
                              render={<motion.button initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, transition: { duration: 0.12 } }} transition={{ duration: 0.22, ease: EASE, delay: i * 0.03 }} />}
                            >
                              <AnimatePresence initial={false}>
                                {on && (
                                  <motion.span key="c" initial={{ width: 0, opacity: 0 }} animate={{ width: 14, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={SPRING} className="grid overflow-hidden">
                                    <RiCheckLine className="size-3.5" />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                              {t}
                            </Button>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                    <Textarea
                      id={`${uid}-note`}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      data-ruido="type"
                      rows={2}
                      placeholder="Anything else? (optional)"
                      className="resize-none rounded-[12px] bg-[var(--lib-tray)] px-3 py-2.5 text-[13.5px] leading-5 text-[var(--lib-ink)] outline-none placeholder:text-[var(--lib-faint)] focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </AutoHeight>
      <span className="sr-only" aria-live="polite">
        {sent ? `Thanks. You rated ${score} of 5.` : ""}
      </span>
    </TrayCard>
  );
}

/**
 * A face that reads a 1–5 score: the mouth bends from frown to grin, the brows tilt in
 * worry at the bottom, and the eyes smile into arcs at the top. With no score it waits.
 */
function Face({ score, size, reduce }: { score: number | null; size: number; reduce: boolean }) {
  const s = score === null ? 0 : (score - 3) / 2; // −1 … 0 … +1
  const corner = 23.4 - 2.2 * s;
  const mid = 23.4 + 5.4 * s;
  const mouth = `M12.2 ${corner.toFixed(2)} Q18 ${mid.toFixed(2)} 23.8 ${corner.toFixed(2)}`;
  const brow = Math.max(0, -s) * 18;
  const t = reduce ? { duration: 0 } : { type: "spring" as const, visualDuration: 0.34, bounce: 0.3 };
  return (
    <svg viewBox="0 0 36 36" style={{ width: size, height: size }} aria-hidden>
      <circle cx="18" cy="18" r="17" className="fill-[var(--lib-tray)]" />
      {/* blush at the top of the scale */}
      {[10.4, 25.6].map((x) => (
        <motion.ellipse key={x} cx={x} cy={20.6} rx={2.6} ry={1.5} className="fill-[var(--lib-ink)]" initial={false} animate={{ opacity: s > 0.2 ? 0.14 : 0 }} transition={t} />
      ))}
      <motion.path d="M10.5 11.2h4.4" strokeWidth={1.6} strokeLinecap="round" className="stroke-[var(--lib-ink)]" initial={false} animate={{ rotate: brow, opacity: s < -0.15 ? 1 : 0 }} transition={t} style={{ originX: "100%", originY: "50%" }} />
      <motion.path d="M21.1 11.2h4.4" strokeWidth={1.6} strokeLinecap="round" className="stroke-[var(--lib-ink)]" initial={false} animate={{ rotate: -brow, opacity: s < -0.15 ? 1 : 0 }} transition={t} style={{ originX: "0%", originY: "50%" }} />
      {[13, 23].map((x) => (
        <motion.ellipse key={x} cx={x} cy={15.6} rx={1.7} className="fill-[var(--lib-ink)]" initial={false} animate={{ ry: s > 0.6 ? 0.9 : 1.9 }} transition={t} />
      ))}
      <motion.path d={mouth} fill="none" strokeWidth={1.9} strokeLinecap="round" className="stroke-[var(--lib-ink)]" initial={false} animate={{ d: mouth }} transition={t} />
    </svg>
  );
}

export function FeedbackScoreStage() {
  const [run, setRun] = useState(0);
  return (
    <KitStage onRestart={() => setRun((n) => n + 1)}>
      <FeedbackScore key={run} />
    </KitStage>
  );
}

export default FeedbackScore;
