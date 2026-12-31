"use client";

import { AnimatePresence, animate, motion, useMotionValue, usePresence, usePresenceData, useTransform } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type TearCalendarProps = {
  value?: Date | null;
  defaultValue?: Date | null;
  onValueChange?: (date: Date) => void;
  /** The month to open on, if nothing is chosen. */
  defaultMonth?: Date;
  /** Days that can't be chosen. */
  disabled?: (date: Date) => boolean;
  /** 0 for Sunday, 1 for Monday. */
  weekStart?: 0 | 1;
  locale?: string;
  /** How hard a torn page falls. */
  gravity?: number;
  label?: string;
  className?: string;
};

const CELL = 40;
const PAD = 12;
const WIDTH = CELL * 7 + PAD * 2;
const WEEK = 28;
const TOP = 16;
const PAGE = TOP + WEEK + CELL * 6 + PAD;
const CORNER = 20;
/** Pulled this far, a page comes away in your hand. */
const RIP = 54;

type Throw = { x: number; y: number; turn: number };

const monthOf = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const dayOf = (month: number, day: number) => new Date(Math.floor(month / 12), month % 12, day);
const same = (a: Date | null | undefined, b: Date) => !!a && a.toDateString() === b.toDateString();
const keyOf = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

/** A page: square and toothed along the top, where it was held, and rounded below. */
function sheet(w: number, h: number) {
  const n = 38;
  let top = "";
  for (let i = 0; i < n; i++) {
    const x = (w * i) / n;
    top += `L${(x + w / n / 2).toFixed(2)} ${i % 2 ? 2.6 : 1.9}L${(x + w / n).toFixed(2)} 0`;
  }
  return `M0 0${top}V${h - CORNER}Q${w} ${h} ${w - CORNER} ${h}H${CORNER}Q0 ${h} 0 ${h - CORNER}Z`;
}
const SHEET = sheet(WIDTH, PAGE);

function Page({
  month,
  reduce,
  gravity,
  onTear,
  children,
}: {
  month: number;
  reduce: boolean;
  gravity: number;
  /** Pulled off by hand, going like that. */
  onTear: (by: Throw) => void;
  children: React.ReactNode;
}) {
  const [present, remove] = usePresence();
  // Which way the months are going, and for a page pulled off by hand, how it was going.
  const data = usePresenceData() as { way: number; thrown: Throw | null };
  const way = data?.way ?? 1;
  const gone = React.useRef<boolean | null>(null);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const turn = useMotionValue(0);
  const fade = useMotionValue(1);
  /** The side it hangs by while it is coming away: 0 left, 1 right. */
  const hinge = useMotionValue(1);
  const origin = useTransform(() => `${hinge.get() * 100}% 0%`);
  const shade = useTransform(() => Math.min(0.22, Math.abs(turn.get()) * 0.035));
  /** How far the top is held back at the holes while the rest is pulled: the paper between stretches like taffy. */
  const neck = useMotionValue(0);
  const bridge = useTransform(() => {
    const n = neck.get();
    if (n < 0.5) return "";
    // Thinner at the waist the longer it gets, as something stretchy does.
    const pinch = Math.min(WIDTH * 0.12, n * 1.3);
    return `M0 ${-n}H${WIDTH}C${WIDTH} ${-n * 0.55} ${WIDTH - pinch} ${-n * 0.5} ${WIDTH - pinch * 0.4} ${-n * 0.15}C${WIDTH - pinch * 0.1} 0 ${WIDTH} 0 ${WIDTH} 3H0C0 0 ${pinch * 0.1} 0 ${pinch * 0.4} ${-n * 0.15}C${pinch} ${-n * 0.5} 0 ${-n * 0.55} 0 ${-n}Z`;
  });

  // Going back, the page is brought up from below and pressed on again.
  React.useLayoutEffect(() => {
    const before = gone.current;
    gone.current = !present;
    if (!present || before === false) return;
    if (before) {
      // Wanted again while it was still falling: the same page, so it is put back as new.
      for (const value of [x, y, turn]) value.jump(0);
      fade.jump(1);
    }
    if (way >= 0 || reduce) return;
    hinge.jump(0);
    const how = { type: "spring", visualDuration: 0.42, bounce: 0.14 } as const;
    animate(y, [PAGE * 0.62, 0], how);
    animate(turn, [7, 0], how);
    animate(fade, [0, 1], { duration: 0.14 });
  }, [present, way, reduce, hinge, x, y, turn, fade]);

  // Before paint, so that a fall is stopped before the page is put back, not a frame after.
  React.useLayoutEffect(() => {
    if (present) return;
    if (reduce) {
      const out = animate(fade, 0, { duration: 0.12, onComplete: () => remove() });
      return () => out.stop();
    }
    if (way < 0) {
      // Covered by the one put back over it.
      const wait = window.setTimeout(() => remove(), 460);
      return () => window.clearTimeout(wait);
    }
    const by = data?.thrown;
    // The stretched bit lets go and springs back into the page.
    animate(neck, 0, { type: "spring", visualDuration: 0.22, bounce: 0.5 });
    const at = { x: x.get(), y: y.get(), turn: turn.get() };
    const fall = (from: typeof at, vx: number, vy: number, spin: number) => {
      const time = 0.78;
      animate(fade, 0, { duration: 0.2, delay: time - 0.2 });
      return animate(0, time, {
        duration: time,
        ease: "linear",
        onUpdate: (t) => {
          x.set(from.x + vx * t);
          y.set(from.y + vy * t + (gravity / 2) * t * t);
          // It planes from side to side a little on the way, as paper does.
          turn.set(from.turn + spin * t + Math.sin(t * 9) * 2.5);
        },
        onComplete: () => remove(),
      });
    };
    let run: { stop: () => void };
    if (by) run = fall(at, by.x, by.y, by.turn);
    else {
      // Torn along the holes from the left, hanging by the last of them, and then off.
      hinge.jump(1);
      run = animate(turn, -7, {
        duration: 0.2,
        ease: [0.5, 0, 0.9, 0.6],
        onComplete: () => {
          run = fall({ x: 0, y: 0, turn: -7 }, -46, 40, -24);
        },
      });
    }
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leaving happens once
  }, [present]);

  const hand = React.useRef<{ x: number; y: number; moved: boolean; side: number; trail: { x: number; y: number; t: number }[] } | null>(
    null,
  );
  /** The last press turned into a pull. */
  const pulled = React.useRef(false);
  const back = () => {
    const how = { type: "spring", stiffness: 420, damping: 20 } as const;
    animate(x, 0, how);
    animate(y, 0, how);
    animate(turn, 0, how);
    animate(neck, 0, how);
  };
  const release = () => {
    const held = hand.current;
    hand.current = null;
    if (held?.moved) back();
  };

  return (
    <motion.div
      inert={!present}
      className="absolute inset-x-0 top-0 touch-pan-x"
      style={{ height: PAGE, x, y, rotate: turn, opacity: fade, transformOrigin: origin, zIndex: 5000 - (month % 4000) }}
      onPointerDown={(event) => {
        pulled.current = false;
        if (event.button !== 0 || reduce) return;
        const box = event.currentTarget.getBoundingClientRect();
        hand.current = { x: event.clientX, y: event.clientY, moved: false, side: (event.clientX - box.left) / box.width, trail: [] };
      }}
      onPointerMove={(event) => {
        const held = hand.current;
        if (!held) return;
        const dx = event.clientX - held.x;
        const dy = event.clientY - held.y;
        if (!held.moved) {
          if (dy < 7) return;
          held.moved = true;
          pulled.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          hinge.jump(held.side > 0.5 ? 0 : 1);
          cue("tap", { emphasis: "subtle" });
        }
        held.trail = [...held.trail.slice(-10), { x: event.clientX, y: event.clientY, t: event.timeStamp }];
        const pull = Math.max(0, dy);
        if (pull > RIP) {
          const last = held.trail[held.trail.length - 1];
          const first = held.trail.find((p) => last.t - p.t < 90) ?? last;
          const dt = Math.max(16, last.t - first.t) / 1000;
          const cap = (v: number, n: number) => Math.max(-n, Math.min(n, v));
          hand.current = null;
          const spin = (held.side - 0.5) * 90;
          onTear({ x: cap((last.x - first.x) / dt, 500), y: cap((last.y - first.y) / dt, 700) * 0.6, turn: spin || 20 });
          return;
        }
        // It gives at the corner you have hold of, hanging by the other one.
        // The top stays held at the holes, so the paper between draws out.
        x.set(dx * 0.08);
        y.set(pull * 0.36);
        neck.set(pull * 0.36);
        turn.set((held.side > 0.5 ? 1 : -1) * pull * 0.03);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onClickCapture={(event) => {
        // The end of a pull isn't a press on the day under it. A key's click has no count.
        if (pulled.current && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
        <motion.path d={bridge} className="fill-(--page)" />
        <path d={SHEET} className="fill-(--page) stroke-(--micro-stroke) [stroke-width:0.75px]" />
        <g className="opacity-40 dark:opacity-100">
          <motion.path d={SHEET} fill="#000" style={{ opacity: shade }} />
        </g>
      </svg>
      <div className="relative" style={{ padding: `${TOP}px ${PAD}px ${PAD}px` }}>
        {children}
      </div>
    </motion.div>
  );
}

/**
 * A month to choose a day from, on a tear-off pad. Going on tears the page away along its holes and
 * it falls, with the next one there beneath; going back brings a page up and sticks it on again. Take
 * hold of a page and pull it down, and it comes off in your hand. Arrow keys go from day to day.
 */
const still = () => () => {};
/** Only gives the calendar its size while today's date isn't known. */
const BLANK = new Date(2023, 0, 1);

export function TearCalendar(props: TearCalendarProps) {
  // The server can't know what day it is for the visitor, so today arrives once the page is running.
  const day = React.useSyncExternalStore(still, () => new Date().toDateString(), () => "");
  const today = React.useMemo(() => (day ? new Date(day) : null), [day]);
  const opens = props.value ?? props.defaultValue ?? props.defaultMonth ?? today;
  return <Pad key={opens ? "ready" : "waiting"} {...props} today={today} opens={opens ?? BLANK} waiting={!opens} />;
}

function Pad({
  value,
  defaultValue = null,
  onValueChange,
  today,
  opens,
  waiting,
  disabled,
  weekStart = 1,
  locale = "en",
  gravity = 2300,
  label = "Choose a date",
  className,
}: TearCalendarProps & { today: Date | null; opens: Date; waiting: boolean }) {
  const reduce = useReduceMotion();
  const id = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState<Date | null>(defaultValue);
  const chosen = value === undefined ? own : value;
  const [focus, setFocus] = React.useState(opens);
  const [way, setWay] = React.useState(1);
  const [thrown, setThrown] = React.useState<Throw | null>(null);
  const month = monthOf(focus);
  const press = useMotionValue(0);

  const names = React.useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const long = new Intl.DateTimeFormat(locale, { weekday: "long" });
    // The first of January 2023 was a Sunday.
    return Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i + weekStart)).map((day) => ({
      short: short.format(day).slice(0, 2),
      long: long.format(day),
    }));
  }, [locale, weekStart]);
  const full = React.useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    [locale],
  );
  const first = dayOf(month, 1);
  const title = new Intl.DateTimeFormat(locale, { month: "long" }).format(first);

  const keyed = React.useRef(false);
  React.useEffect(() => {
    if (!keyed.current) return;
    keyed.current = false;
    rootRef.current?.querySelector<HTMLElement>(`[data-month="${month}"] [data-day="${keyOf(focus)}"]`)?.focus({ preventScroll: true });
  }, [focus, month]);

  const go = (to: Date, by: Throw | null = null) => {
    const next = monthOf(to);
    if (next !== month) {
      const on = next > month;
      setWay(on ? 1 : -1);
      setThrown(by);
      cue(on ? "select" : "close", on ? { pitch: 2 } : { emphasis: "subtle" });
      // The pad jumps as one is pulled off it, and gives as one is pressed on.
      if (!reduce) animate(press, 0, { type: "spring", stiffness: 420, damping: 15, velocity: on ? 60 : 0, delay: on ? 0.12 : 0 });
      if (!reduce && !on) animate(press, [0, 2.5, 0], { duration: 0.3, delay: 0.3 });
    }
    setFocus(to);
  };
  /** The same day in another month, or its last if it has no such day. */
  const turnTo = (by: number) => {
    const last = dayOf(month + by + 1, 0).getDate();
    return dayOf(month + by, Math.min(focus.getDate(), last));
  };

  const choose = (date: Date) => {
    if (disabled?.(date)) return;
    cue("select");
    setFocus(date);
    if (value === undefined) setOwn(date);
    onValueChange?.(date);
  };

  const days = (of: number) => {
    const start = (dayOf(of, 1).getDay() - weekStart + 7) % 7;
    const count = dayOf(of + 1, 0).getDate();
    return Array.from({ length: 6 }, (_, week) =>
      Array.from({ length: 7 }, (_, i) => {
        const n = week * 7 + i - start + 1;
        return n > 0 && n <= count ? dayOf(of, n) : null;
      }),
    );
  };

  const arrow =
    "grid size-9 cursor-pointer place-items-center rounded-[11px] text-(--lib-muted) outline-2 -outline-offset-2 outline-transparent transition-[background-color,color,scale] duration-150 select-none [-webkit-tap-highlight-color:transparent] hover:bg-[color-mix(in_oklab,var(--lib-ink)_8%,transparent)] hover:micro-tint hover:text-(--lib-ink) focus-visible:outline-focus-ring active:scale-92";

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      className={cn(
        "relative text-(--lib-ink) select-none [--page:var(--micro-1)] [--under:var(--micro-3,#dfe2e7)] dark:[--page:var(--lib-field)] dark:[--under:color-mix(in_oklab,var(--lib-field),var(--ground)_45%)]",
        waiting && "invisible",
        className,
      )}
      style={{ width: WIDTH }}
    >
      <motion.div style={{ y: press }}>
        {/* What the pages hang from. */}
        <div className="relative z-10 flex h-13 items-center justify-between rounded-t-[20px] micro-raised micro-hover [--raised:10%] pr-2 pl-5">
          <div id={`${id}title`} aria-live="polite" className="relative h-6 flex-1 overflow-hidden text-[15px] leading-6 font-semibold">
            <AnimatePresence initial={false} custom={reduce ? 0 : way}>
              <motion.span
                key={month}
                custom={reduce ? 0 : way}
                variants={{
                  from: (w: number) => ({ y: w * 20, opacity: 0 }),
                  here: { y: 0, opacity: 1 },
                  gone: (w: number) => ({ y: w * -20, opacity: 0 }),
                }}
                initial="from"
                animate="here"
                exit="gone"
                transition={{ type: "spring", visualDuration: 0.3, bounce: 0.1 }}
                className="absolute inset-y-0 left-0 whitespace-nowrap"
              >
                {title} <span className="font-medium text-(--lib-muted)">{first.getFullYear()}</span>
              </motion.span>
            </AnimatePresence>
          </div>
          <button type="button" aria-label="Previous month" className={arrow} onClick={() => go(turnTo(-1))}>
            <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={2.25} />
          </button>
          <button type="button" aria-label="Next month" className={arrow} onClick={() => go(turnTo(1))}>
            <ChevronRight aria-hidden className="size-[18px]" strokeWidth={2.25} />
          </button>
        </div>
        <div className="relative" style={{ height: PAGE + 8 }}>
          {/* The rest of the pad. */}
          <span aria-hidden className="absolute inset-x-3 top-0 rounded-b-[20px] bg-(--under) opacity-60" style={{ height: PAGE + 8 }} />
          <span aria-hidden className="absolute inset-x-1.5 top-0 rounded-b-[20px] bg-(--under)" style={{ height: PAGE + 4 }} />
          <AnimatePresence initial={false} custom={{ way, thrown }}>
            <Page key={month} month={month} reduce={reduce} gravity={gravity} onTear={(by) => go(turnTo(1), by)}>
              <table role="grid" aria-labelledby={`${id}title`} data-month={month} className="w-full table-fixed border-collapse">
                <thead>
                  <tr style={{ height: WEEK }}>
                    {names.map((day) => (
                      <th
                        key={day.long}
                        scope="col"
                        abbr={day.long}
                        className="p-0 text-center align-top text-[12px] leading-5 font-medium text-(--lib-muted)"
                      >
                        {day.short}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody
                  onKeyDown={(event) => {
                    const at = (event.target as Element).closest<HTMLElement>("[data-day]");
                    if (!at) return;
                    const step = (n: number) => new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() + n);
                    const column = (focus.getDay() - weekStart + 7) % 7;
                    const keys: Record<string, () => Date> = {
                      ArrowLeft: () => step(-1),
                      ArrowRight: () => step(1),
                      ArrowUp: () => step(-7),
                      ArrowDown: () => step(7),
                      Home: () => step(-column),
                      End: () => step(6 - column),
                      PageUp: () => turnTo(event.shiftKey ? -12 : -1),
                      PageDown: () => turnTo(event.shiftKey ? 12 : 1),
                    };
                    if (!keys[event.key]) return;
                    event.preventDefault();
                    keyed.current = true;
                    go(keys[event.key]());
                  }}
                >
                  {days(month).map((week, w) => (
                    <tr key={w} style={{ height: CELL }}>
                      {week.map((date, i) => {
                        if (!date) return <td key={i} className="p-0" />;
                        const on = same(chosen, date);
                        const off = disabled?.(date);
                        return (
                          <td key={i} className="p-0 text-center" aria-selected={on}>
                            <button
                              type="button"
                              data-day={keyOf(date)}
                              tabIndex={same(focus, date) ? 0 : -1}
                              aria-label={full.format(date)}
                              aria-current={same(today, date) ? "date" : undefined}
                              aria-disabled={off || undefined}
                              onClick={() => choose(date)}
                              className={cn(
                                "group/day relative mx-auto grid size-9 cursor-pointer place-items-center rounded-full text-[14px] font-medium tabular-nums outline-2 outline-offset-1 outline-transparent transition-colors duration-150 [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring aria-disabled:cursor-default aria-disabled:opacity-30",
                                on ? "text-(--ground)" : !off && "hover:bg-[color-mix(in_oklab,var(--lib-ink)_8%,transparent)] hover:micro-tint",
                              )}
                            >
                              {on && (
                                <motion.span
                                  aria-hidden
                                  className="absolute inset-0 rounded-full bg-(--lib-ink)"
                                  initial={reduce ? false : { scale: 0.5 }}
                                  animate={{ scale: 1 }}
                                  transition={{ type: "spring", visualDuration: 0.24, bounce: 0.4 }}
                                />
                              )}
                              <span className="relative">{date.getDate()}</span>
                              {same(today, date) && <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-current" />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Page>
          </AnimatePresence>
          {/* The holes, over the top of every page. */}
          <svg aria-hidden className="pointer-events-none absolute inset-x-0 -top-px" style={{ zIndex: 6000 }} width={WIDTH} height={2}>
            <line x1={4} x2={WIDTH} y1={1} y2={1} strokeWidth={2} strokeDasharray="3 5" className="stroke-(--ground)" />
          </svg>
        </div>
      </motion.div>
    </div>
  );
}
