"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useBind } from "@anaarsonist/ruido/react";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
  type Transition,
} from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  PiArrowRightBold,
  PiCalendarBlankFill,
  PiChatCircleDotsFill,
  PiCheckBold,
  PiClockFill,
  PiCopyFill,
  PiCurrencyCircleDollarFill,
  PiHandshakeFill,
  PiInfoFill,
  PiNotePencilFill,
  PiPresentationChartFill,
  PiVideoCameraFill,
} from "react-icons/pi";
import type { IconType } from "react-icons";
import { sleek } from "../sleek/sleek";
import { cn } from "../../../lib/utils";
import { Spinner } from "../shared/swap-parts";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { useRoom } from "../shared/use-room";
import { useAct } from "../morph-kit/glyphs";
import { Slider, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { Button } from "@ui-sdk/react/button";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Toggle } from "@ui-sdk/react/toggle";

// Book a meeting, in the sleek scheme: a grey tray with the title on top, a white
// card of hairline-divided rows, and a quiet footer. A compact card opens into it.
//
//   card ⇄ date → time → note → booking → booked ⇄ booked card
//
// One row is open at a time and every row can be opened by tapping it, so the
// card keeps one height: the open row grows by exactly what the closed one gives
// back. Each control says what it does in a line under it. The day is a drum you
// drag; the time is a block over a timeline you drag underneath it; busy times
// are striped, and landing on one says so and settles on the nearest free time.

/* ─── Types & motion config ─────────────────────────────────────────────── */

export type MeetingSpring = { type: "spring"; visualDuration?: number; bounce?: number; stiffness?: number; damping?: number; mass?: number };

/** Every curve and timing the card uses. Pass a partial to `transitions`. */
export type BookMeetingTransitions = {
  /** Shell, rows opening and closing, the title moving. */
  morph: MeetingSpring;
  /** Chips, checks, badges and icons popping. */
  pop: MeetingSpring;
  /** The day drum and the timeline settling after a drag or fling. */
  snap: MeetingSpring;
  /** Pixels a row's content drops in by as it opens. */
  slide: number;
  fadeIn: number;
  fadeDelay: number;
  fadeOut: number;
  blur: number;
  /** Seconds the booking spinner runs before it's confirmed. */
  booking: number;
};

export const BOOK_MEETING_TRANSITIONS: BookMeetingTransitions = {
  morph: { type: "spring", visualDuration: 0.4, bounce: 0.2 },
  pop: { type: "spring", visualDuration: 0.3, bounce: 0.45 },
  snap: { type: "spring", visualDuration: 0.45, bounce: 0.18 },
  slide: 8,
  fadeIn: 0.22,
  fadeDelay: 0.08,
  fadeOut: 0.1,
  blur: 4,
  booking: 1.1,
};

const MotionConfig = createContext<BookMeetingTransitions>(BOOK_MEETING_TRANSITIONS);
const useMeetingMotion = () => useContext(MotionConfig);
/** How wide the open card is here. */
const Room = createContext(388);
/** The width inside a row. */
const useInner = () => useContext(Room) - INSET * 2 - 2 - 32;
const useTight = () => useContext(Room) < 360;
/** The smallest phones: only what can't be left out. */
const useTiny = () => useContext(Room) < 280;

export type BookMeetingProps = {
  host?: string;
  transitions?: Partial<BookMeetingTransitions>;
  className?: string;
};

type Phase = "edit" | "booking" | "booked";
type RowId = "date" | "time" | "note" | "meet";
const ORDER: RowId[] = ["date", "time", "note", "meet"];

const FONT = "font-[family-name:var(--font-inter)]";
const FOCUS = "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]";
const EASE_OUT = [0.32, 0.72, 0, 1] as const;
const HATCH = "repeating-linear-gradient(135deg, var(--sk-hatch) 0 2px, transparent 2px 6px)";

/* ─── Geometry ──────────────────────────────────────────────────────────── */

// Expanded: 388 wide, one height in every state. Compact: 56 tall, as wide as its text.
const W = 388;
const HEAD = 52; // the tray's title band
const INSET = 6; // the card sits this far inside the tray
const ROW = 52;
const EXP = 196; // what the open row adds
const CARD_H = ORDER.length * ROW + EXP + 2;
const FOOT = 60;
const H = HEAD + CARD_H + FOOT;
const S_H = 56;

/* ─── Data ──────────────────────────────────────────────────────────────── */

// The working day is 9:00–17:00, in minutes from 9:00.
const SPAN = 480;
const DAY_START = 9 * 60;
const PATTERNS: [number, number][][] = [
  [[60, 120], [240, 300], [390, 420]],
  [[0, 90], [180, 210], [300, 390]],
  [[30, 60], [150, 270]],
  [[0, 30], [120, 180], [330, 480]],
  [[90, 150], [210, 240], [420, 480]],
];
type Day = { date: Date; off: boolean; busy: [number, number][] };
const DAYS: Day[] = Array.from({ length: 14 }, (_, i) => {
  const date = new Date(2026, 11, 2 + i); // from Wednesday 2 December 2026
  const off = date.getDay() === 0 || date.getDay() === 6;
  return { date, off, busy: off ? [[0, SPAN]] : PATTERNS[(i * 3 + 1) % PATTERNS.length] };
});
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WD_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const REASONS: { id: string; label: string; icon: IconType }[] = [
  { id: "intro", label: "Intro", icon: PiHandshakeFill },
  { id: "demo", label: "Demo", icon: PiPresentationChartFill },
  { id: "pricing", label: "Pricing", icon: PiCurrencyCircleDollarFill },
  { id: "other", label: "Other", icon: PiChatCircleDotsFill },
];
const DURATIONS = [15, 30, 45, 60];
const LINK = "meet.google.com/xqv-rbtk-mna";
const NOTE_MAX = 140;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const overlaps = (busy: [number, number][], s: number, dur: number) => busy.some(([a, b]) => s < b && s + dur > a);
/** The free start nearest `s` on the 15-minute grid, leaning toward `lean`. */
function resolve(busy: [number, number][], s: number, dur: number, lean = 1): number | null {
  const base = clamp(Math.round(s / 15) * 15, 0, SPAN - dur);
  for (let k = 0; k <= SPAN / 15; k++)
    for (const sign of [lean, -lean]) {
      const c = base + sign * k * 15;
      if (c >= 0 && c <= SPAN - dur && !overlaps(busy, c, dur)) return c;
    }
  return null;
}
const freeMinutes = (d: Day) => SPAN - d.busy.reduce((n, [a, b]) => n + (b - a), 0);
const hoursFree = (d: Day) => {
  const h = freeMinutes(d) / 60;
  return h === Math.floor(h) ? `${h}` : h.toFixed(1);
};
function nearestDay(i: number, lean = 1) {
  for (let k = 0; k < DAYS.length; k++)
    for (const sign of [lean, -lean]) {
      const j = i + sign * k;
      if (j >= 0 && j < DAYS.length && !DAYS[j].off) return j;
    }
  return 0;
}
function stepDay(i: number, dir: 1 | -1) {
  for (let j = i + dir; j >= 0 && j < DAYS.length; j += dir) if (!DAYS[j].off) return j;
  return i;
}
const FIRST_DAY = nearestDay(1); // Thursday 3 December

const tod = (min: number) => {
  const t = DAY_START + min;
  const h24 = Math.floor(t / 60);
  return { h: ((h24 + 11) % 12) + 1, m: t % 60, p: h24 >= 12 ? "PM" : "AM" };
};
const timeText = (min: number) => {
  const { h, m, p } = tod(min);
  return `${h}:${String(m).padStart(2, "0")} ${p}`;
};
const dayShort = (d: Day) => `${WD[d.date.getDay()]} ${d.date.getDate()} ${MON[d.date.getMonth()]}`;
const dayLong = (d: Day) => `${WD_LONG[d.date.getDay()]}, ${d.date.getDate()} ${MON[d.date.getMonth()]}`;

/* ─── The card ──────────────────────────────────────────────────────────── */

export function BookMeeting({ host = "Ava Chen", transitions, className }: BookMeetingProps) {
  useBind();
  const reduce = useReduceMotion();
  const m = useMemo(() => ({ ...BOOK_MEETING_TRANSITIONS, ...transitions }), [transitions]);
  const first = host.split(" ")[0];

  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("edit");
  const [row, setRow] = useState<RowId>("date");
  const [touched, setTouched] = useState(false);
  const [day, setDay] = useState(FIRST_DAY);
  const [dur, setDur] = useState(30);
  const [start, setStart] = useState(() => resolve(DAYS[FIRST_DAY].busy, 90, 30) ?? 0);
  const [live, setLive] = useState(start); // the start under the block while it moves
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [added, setAdded] = useState(false);
  const [announce, setAnnounce] = useState("");

  const sMv = useMotionValue(start);
  const durMv = useMotionValue(dur);
  useMotionValueEvent(sMv, "change", (v) => setLive(clamp(Math.round(v / 15) * 15, 0, SPAN - dur)));

  const busy = DAYS[day].busy;
  const conflict = overlaps(busy, live, dur);
  const booked = phase === "booked";
  const why = REASONS.find((r) => r.id === reason);

  /* the times roll the way they moved */
  const [track, setTrack] = useState({ s: live, dir: 1 });
  let trend = track.dir;
  if (live !== track.s) {
    trend = live > track.s ? 1 : -1;
    setTrack({ s: live, dir: trend });
  }

  /* choosing */
  const openRow = (r: RowId) => {
    if (r !== row) cue("open", { emphasis: "subtle" });
    setRow(r);
    setTouched(true);
  };
  const pickDay = (i: number) => {
    setTouched(true);
    if (i === day) return;
    cue("select", { pitch: i > day ? 2 : -2 });
    setDay(i);
    const s = overlaps(DAYS[i].busy, start, dur) ? (resolve(DAYS[i].busy, start, dur) ?? 0) : start;
    sMv.jump(s);
    setStart(s);
    setLive(s);
  };
  const snapTo = (s: number, velocity = 0) => {
    setStart(s);
    animate(sMv, s, reduce ? { duration: 0 } : { ...m.snap, velocity });
  };
  const pickDur = (n: number) => {
    cue("select", { pitch: n > dur ? 2 : -2 });
    setDur(n);
    animate(durMv, n, reduce ? { duration: 0 } : m.morph);
    snapTo(resolve(busy, Math.min(start, SPAN - n), n) ?? 0);
  };

  /* booking */
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const book = () => {
    cue("loading", { emphasis: "subtle" });
    setPhase("booking");
    setAnnounce("Booking…");
    timer.current = window.setTimeout(() => {
      cue("success", { emphasis: "strong" });
      setPhase("booked");
      setRow("meet");
      setAnnounce(`Booked: ${dayLong(DAYS[day])}, ${timeText(start)} with ${host}.`);
    }, m.booking * 1000);
  };
  const lastRow = row === "note" || row === "meet";
  const primary = () => {
    if (booked) {
      cue("success", { emphasis: "subtle" });
      setAdded(true);
      setAnnounce("Added to your calendar.");
    } else if (lastRow) book();
    else if (!conflict) openRow(ORDER[ORDER.indexOf(row) + 1]);
  };
  const secondary = () => {
    cue("close", { emphasis: "subtle" });
    if (booked) {
      setPhase("edit");
      setAdded(false);
      setRow("time");
    } else setOpen(false);
  };

  /* measured: the compact card's text */
  const [titleW, setTitleW] = useState(110);
  const [subW, setSubW] = useState(130);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  /* geometry per state */
  const root = useRef<HTMLElement>(null);
  const room = useRoom(root, W);
  const tight = room < 360;
  const stripW = Math.min(room, Math.round(60 + Math.max(titleW, subW) + 18 + (booked ? 70 : 0)));
  const size = open ? { w: room, h: H } : { w: stripW, h: S_H };
  const t: Transition = reduce || !ready ? { duration: 0 } : m.morph;
  const fadeIn = { duration: m.fadeIn, ease: EASE_OUT, delay: m.fadeDelay };
  const fadeOut = { duration: m.fadeOut, ease: EASE_OUT };
  const blur = `blur(${m.blur}px)`;

  const title = booked ? (open ? "Meeting booked" : `${dayShort(DAYS[day])} · ${timeText(start)}`) : "Book a meeting";
  const subtitle = booked
    ? `${why ? `${why.label} call` : "Call"} with ${first}`
    : touched
      ? `Draft · ${dayShort(DAYS[day])}, ${timeText(start)}`
      : `${dur} min · Google Meet`;

  const action: { id: string; text: string; tone: "plain" | "dark" | "done"; disabled: boolean } = booked
    ? added
      ? { id: "added", text: "Added to calendar", tone: "done", disabled: true }
      : { id: "cal", text: "Add to calendar", tone: "plain", disabled: false }
    : phase === "booking"
      ? { id: "spin", text: "Booking", tone: "dark", disabled: true }
      : lastRow
        ? { id: "book", text: "Book meeting", tone: "dark", disabled: false }
        : { id: "next", text: conflict ? "Pick a free time" : "Continue", tone: "plain", disabled: conflict };

  const editable = phase === "edit";

  return (
    <MotionConfig.Provider value={m}>
      <Room.Provider value={room}>
      <motion.section
        ref={root}
        aria-label="Book a meeting"
        className={cn(sleek, FONT, "relative select-none [-webkit-touch-callout:none]", className)}
        initial={false}
        animate={{ width: size.w, height: size.h }}
        transition={t}
        style={{ opacity: ready ? 1 : 0 }}
      >
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>

        {/* the shell: the grey tray when open, a white card when compact */}
        <motion.div
          className="absolute overflow-hidden transition-[background-color,box-shadow] duration-300"
          initial={false}
          animate={{ left: 0, top: 0, width: size.w, height: size.h, borderRadius: open ? 18 : 14 }}
          transition={t}
          style={{
            background: open ? "var(--sk-tray)" : "var(--sk-card)",
            boxShadow: open ? "var(--sk-tray-edge)" : "0 0 0 1px var(--sk-border), var(--sk-shadow)",
          }}
        >
          <AnimatePresence initial={false}>
            {open ? (
              <motion.div
                key="open"
                className="absolute top-0 left-0"
                style={{ width: room, height: H }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, filter: blur }}
                animate={{ opacity: 1, filter: "blur(0px)", transition: fadeIn }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, filter: blur, transition: fadeOut }}
              >
                {/* status, opposite the title */}
                <div className="absolute top-0 right-5 flex h-[52px] items-center">
                  <Status phase={phase} reduce={reduce} />
                </div>

                {/* the card of rows */}
                <div
                  className="absolute flex flex-col overflow-hidden rounded-[14px] bg-[var(--sk-card)]"
                  style={{ left: INSET, top: HEAD, width: room - INSET * 2, height: CARD_H, boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
                >
                  <Row
                    id="date"
                    open={row === "date"}
                    onOpen={editable ? openRow : undefined}
                    icon={<PiCalendarBlankFill className="size-[18px]" aria-hidden />}
                    aside={`${hoursFree(DAYS[day])} h free`}
                    head={<Field on={row === "date" && editable}>{dayLong(DAYS[day])}</Field>}
                  >
                    <DateBody day={day} host={first} onPick={pickDay} reduce={reduce} />
                  </Row>
                  <Row
                    id="time"
                    open={row === "time"}
                    onOpen={editable ? openRow : undefined}
                    icon={<PiClockFill className="size-[18px]" aria-hidden />}
                    aside={tight ? "" : `${dur} min`}
                    head={
                      <span className={cn("flex items-center", tight ? "gap-2 whitespace-nowrap" : "gap-3")}>
                        <Field on={row === "time" && editable} warn={conflict && row === "time"}>
                          <TimeFlow min={live} trend={trend} reduce={reduce} />
                        </Field>
                        <PiArrowRightBold className="size-[13px] text-[var(--sk-subtle)]" aria-hidden />
                        <TimeFlow min={live + dur} trend={trend} reduce={reduce} />
                      </span>
                    }
                  >
                    <TimeBody
                      day={day}
                      host={first}
                      dur={dur}
                      live={live}
                      conflict={conflict}
                      sMv={sMv}
                      durMv={durMv}
                      onSnap={snapTo}
                      onDur={pickDur}
                      reduce={reduce}
                    />
                  </Row>
                  <Row
                    id="note"
                    open={row === "note"}
                    onOpen={editable ? openRow : undefined}
                    icon={<PiNotePencilFill className="size-[18px]" aria-hidden />}
                    aside={note ? `${note.length}/${NOTE_MAX}` : "Optional"}
                    head={
                      why || note ? (
                        <span className="block truncate">
                          {why?.label}
                          {why && note && <span className="text-[var(--sk-subtle)]"> · </span>}
                          {note && <span className="text-[var(--sk-muted)]">{note}</span>}
                        </span>
                      ) : (
                        <span className="text-[var(--sk-subtle)]">Reason and note</span>
                      )
                    }
                  >
                    <NoteBody host={first} reason={reason} onReason={(r) => { cue("toggle", { emphasis: "subtle", pitch: r ? 2 : -2 }); setReason(r); }} note={note} onNote={setNote} locked={!editable} reduce={reduce} />
                  </Row>
                  <Row
                    id="meet"
                    open={row === "meet"}
                    onOpen={editable ? openRow : undefined}
                    icon={<MeetLogo className="w-[18px]" />}
                    aside={booked ? "Link ready" : `with ${first}`}
                    head="Google Meet"
                  >
                    <MeetBody booked={booked} host={host} first={first} reduce={reduce} />
                  </Row>
                </div>

                {/* the footer, on the tray */}
                <div className="absolute inset-x-0 flex items-center justify-between px-3" style={{ top: HEAD + CARD_H, height: FOOT }}>
                  <TextButton onClick={secondary} disabled={phase === "booking"}>
                    {booked ? "Reschedule" : "Cancel"}
                  </TextButton>
                  <ActionButton {...action} onClick={primary} reduce={reduce} />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="compact"
                className="absolute top-0 left-0"
                style={{ width: stripW, height: S_H }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: fadeIn }}
                exit={{ opacity: 0, transition: fadeOut }}
              >
                <span className="absolute top-[10px] left-[10px] grid size-9 place-items-center rounded-[9px] bg-[var(--sk-sunken)] [box-shadow:inset_0_0_0_1px_var(--sk-border)]">
                  <MeetLogo className="w-[18px]" />
                  <AnimatePresence>
                    {booked && (
                      <motion.span
                        key="ok"
                        className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-[var(--sk-ok)] text-[var(--sk-card)] [box-shadow:0_0_0_2px_var(--sk-card)]"
                        initial={reduce ? { opacity: 0 } : { scale: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ ...m.pop, delay: 0.15 }}
                      >
                        <PiCheckBold className="size-[9px]" aria-hidden />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="absolute top-[29px] left-[60px] text-[13px] leading-[18px] whitespace-nowrap text-[var(--sk-muted)]">
                  <Measure onWidth={setSubW}>
                    <TextMorph text={subtitle} reduce={reduce} />
                  </Measure>
                </span>
                {booked && (
                  <Button
                    onClick={() => setAnnounce("Joining with Google Meet…")}
                    className={cn(
                      "absolute top-[12px] right-[12px] z-[2] flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--sk-primary)] px-3 text-[13px] font-medium text-[var(--sk-on-primary)]",
                      FOCUS,
                    )}
                    render={<motion.button whileTap={reduce ? undefined : { scale: 0.96 }} />}
                  >
                    <PiVideoCameraFill className="size-[14px]" aria-hidden />
                    Join
                  </Button>
                )}
                <Button
                  aria-label={booked ? `Meeting booked for ${dayLong(DAYS[day])} at ${timeText(start)}. Open` : "Book a meeting. Open"}
                  data-ruido="open"
                  onClick={() => setOpen(true)}
                  className={cn("absolute top-1 left-1 z-[1] h-12 cursor-pointer rounded-[11px]", FOCUS)}
                  style={{ width: stripW - 8 - (booked ? 70 : 0) }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* the title: on the tray when open, beside the Meet tile when compact */}
        <motion.span
          className="pointer-events-none absolute z-[2] text-[15px] leading-5 font-medium whitespace-nowrap text-[var(--sk-ink)]"
          initial={false}
          animate={open ? { left: 20, top: 16 } : { left: 60, top: 9 }}
          transition={t}
        >
          <Measure onWidth={setTitleW}>
            <TextMorph text={title} reduce={reduce} />
          </Measure>
        </motion.span>
      </motion.section>
      </Room.Provider>
    </MotionConfig.Provider>
  );
}

/* ─── Rows ──────────────────────────────────────────────────────────────── */

function Row({
  id,
  open,
  onOpen,
  icon,
  head,
  aside,
  children,
}: {
  id: RowId;
  open: boolean;
  onOpen?: (r: RowId) => void;
  icon: ReactNode;
  head: ReactNode;
  aside: string;
  children: ReactNode;
}) {
  const m = useMeetingMotion();
  const reduce = useReduceMotion();
  const tappable = !!onOpen && !open;
  const tiny = useTiny();
  return (
    <motion.div
      className="relative shrink-0 overflow-hidden border-[var(--sk-divider)] not-first:border-t"
      initial={false}
      animate={{ height: open ? ROW + EXP : ROW }}
      transition={reduce ? { duration: 0 } : m.morph}
    >
      <Button
        disabled={!tappable}
        aria-expanded={open}
        onClick={() => onOpen?.(id)}
        className={cn(
          "absolute inset-x-0 top-0 flex items-center gap-3 px-4 text-left text-[15px] text-[var(--sk-ink)] transition-colors duration-150",
          FOCUS,
          tappable ? "cursor-pointer hover:bg-[var(--sk-hover)]" : "cursor-default",
        )}
        style={{ height: ROW - 1 }}
      >
        <span className="grid w-5 shrink-0 place-items-center text-[var(--sk-icon)]">{icon}</span>
        <span className="min-w-0 flex-1 whitespace-nowrap">{head}</span>
        <span className="shrink-0 text-[13px] text-[var(--sk-subtle)] tabular-nums">{tiny && id !== "meet" ? "" : aside}</span>
      </Button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            className="absolute inset-x-4"
            style={{ top: ROW - 2, height: EXP - 14 }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -m.slide, filter: `blur(${m.blur}px)` }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: m.fadeIn, ease: EASE_OUT, delay: m.fadeDelay } }}
            exit={{ opacity: 0, transition: { duration: m.fadeOut, ease: EASE_OUT } }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** The value being edited sits on a soft grey field, like a focused input. */
function Field({ on, warn, children }: { on: boolean; warn?: boolean; children: ReactNode }) {
  return (
    <span
      className="-mx-2 inline-flex h-8 items-center rounded-[8px] px-2 transition-colors duration-200"
      style={{
        background: warn ? "var(--sk-warn-bg)" : on ? "var(--sk-active)" : "transparent",
        color: warn ? "var(--sk-warn)" : "var(--sk-ink)",
      }}
    >
      {children}
    </span>
  );
}

function TimeFlow({ min, trend, reduce }: { min: number; trend: number; reduce: boolean }) {
  const { h, m, p } = tod(min);
  return (
    <span className="inline-flex items-baseline tabular-nums">
      <NumberFlow value={h} trend={trend} animated={!reduce} />:
      <NumberFlow value={m} trend={trend} animated={!reduce} format={{ minimumIntegerDigits: 2 }} />
      <span className="ml-1">{p}</span>
    </span>
  );
}

/** A quiet line under a control that says what it does. */
function Hint({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return (
    <span className="flex items-start gap-1.5 text-[12.5px] leading-[17px] transition-colors duration-200" style={{ color: warn ? "var(--sk-warn)" : "var(--sk-muted)" }}>
      <PiInfoFill className="mt-px size-[14px] shrink-0" style={{ color: warn ? "var(--sk-warn)" : "var(--sk-icon)" }} aria-hidden />
      <span>{children}</span>
    </span>
  );
}

function DateBody({ day, host, onPick, reduce }: { day: number; host: string; onPick: (i: number) => void; reduce: boolean }) {
  const tight = useTight();
  const tiny = useTiny();
  const d = DAYS[day];
  return (
    <div className="relative size-full">
      <DayDrum value={day} onCommit={onPick} reduce={reduce} />
      {/* the chosen day at a glance */}
      <div className="absolute inset-x-0 flex items-center justify-between text-[12px]" style={{ top: 98 }}>
        <span className="text-[var(--sk-muted)]">{host}&rsquo;s day</span>
        <span className="flex items-center gap-3 text-[var(--sk-subtle)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-[2px] bg-[var(--sk-free)] [box-shadow:inset_0_0_0_1px_var(--sk-border-strong)]" />
            Free
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-[2px]" style={{ background: `${HATCH}, var(--sk-busy)` }} />
            Busy
          </span>
        </span>
      </div>
      <div className="absolute inset-x-0 h-2.5 overflow-hidden rounded-full bg-[var(--sk-free)] [box-shadow:inset_0_0_0_1px_var(--sk-border-strong)]" style={{ top: 124 }}>
        <AnimatePresence initial={false}>
          <motion.span key={day} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {d.busy.map(([a, b]) => (
              <span key={a} className="absolute inset-y-0" style={{ left: `${(a / SPAN) * 100}%`, width: `${((b - a) / SPAN) * 100}%`, background: `${HATCH}, var(--sk-busy)` }} />
            ))}
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="absolute inset-x-0 flex justify-between text-[11px] text-[var(--sk-subtle)]" style={{ top: 140 }}>
        <span>9 AM</span>
        <span>1 PM</span>
        <span>5 PM</span>
      </div>
      <div className="absolute inset-x-0" style={{ top: 164 }}>
        <Hint>{tiny ? "Drag or tap a day." : tight ? "Drag or tap. More dots, more free." : `Drag or tap a day. Dots show how free ${host} is.`}</Hint>
      </div>
    </div>
  );
}

function TimeBody({
  day,
  host,
  dur,
  live,
  conflict,
  sMv,
  durMv,
  onSnap,
  onDur,
  reduce,
}: {
  day: number;
  host: string;
  dur: number;
  live: number;
  conflict: boolean;
  sMv: MotionValue<number>;
  durMv: MotionValue<number>;
  onSnap: (s: number, velocity?: number) => void;
  onDur: (n: number) => void;
  reduce: boolean;
}) {
  const m = useMeetingMotion();
  const tight = useTight();
  const tiny = useTiny();
  return (
    <div className="relative size-full">
      <div className="absolute inset-x-0 top-0 flex h-8 items-center justify-between">
        <span className={cn("text-[12.5px] text-[var(--sk-muted)]", tiny && "sr-only")}>Length</span>
        <SegmentedControl
          aria-label="Length"
          value={String(dur)}
          onValueChange={(next) => next !== null && onDur(Number(next))}
          className="flex rounded-[9px] bg-[var(--sk-sunken)] p-[2px] [box-shadow:inset_0_0_0_1px_var(--sk-border)]"
        >
          {DURATIONS.map((n) => (
            <SegmentedControlItem
              key={n}
              value={String(n)}
              className={cn(
                "relative h-7 cursor-pointer rounded-[7px] text-[12.5px] tabular-nums transition-colors duration-200",
                FOCUS,
                tight ? "px-2" : "px-2.5",
                n === dur ? "text-[var(--sk-ink)]" : "text-[var(--sk-muted)] hover:text-[var(--sk-ink)]",
              )}
            >
              {n === dur && (
                <motion.span
                  layoutId="bm-length"
                  className="absolute inset-0 rounded-[7px] bg-[var(--sk-card)]"
                  style={{ boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
                  transition={reduce ? { duration: 0 } : m.morph}
                />
              )}
              <span className="relative">{tight ? `${n}m` : `${n} min`}</span>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <div className="absolute inset-x-0" style={{ top: 44 }}>
        <Ruler busy={DAYS[day].busy} dur={dur} live={live} conflict={conflict} sMv={sMv} durMv={durMv} onSnap={onSnap} reduce={reduce} />
      </div>
      <div className="absolute inset-x-0" style={{ top: 148 }}>
        <Hint warn={conflict}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={conflict ? "busy" : "free"}
              className="block"
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.16 }}
            >
              {conflict ? `${host} is busy then. Let go and it moves to ${tight ? "a" : "the nearest"} free time.` : tight ? "Drag the timeline, or tap a time. Striped times are busy." : "Drag the timeline under the block, or tap a time. Striped times are busy."}
            </motion.span>
          </AnimatePresence>
        </Hint>
      </div>
    </div>
  );
}

function NoteBody({
  host,
  reason,
  onReason,
  note,
  onNote,
  locked,
  reduce,
}: {
  host: string;
  reason: string | null;
  onReason: (id: string | null) => void;
  note: string;
  onNote: (s: string) => void;
  locked: boolean;
  reduce: boolean;
}) {
  return (
    <div className={cn("relative size-full", locked && "pointer-events-none")}>
      <span className="absolute top-0 left-0 text-[12.5px] leading-4 text-[var(--sk-muted)]">What&rsquo;s it about?</span>
      <div className="absolute inset-x-0 flex gap-1.5" style={{ top: 22 }}>
        {REASONS.map((r) => (
          <ReasonChip key={r.id} reason={r} on={reason === r.id} onClick={() => onReason(reason === r.id ? null : r.id)} reduce={reduce} />
        ))}
      </div>
      <div className="absolute inset-x-0" style={{ top: 64, height: 72 }}>
        <textarea
          value={note}
          data-ruido="type"
          onChange={(e) => onNote(e.target.value.slice(0, NOTE_MAX))}
          maxLength={NOTE_MAX}
          placeholder={`Anything ${host} should know before the call?`}
          aria-label="Note"
          className={cn(
            "size-full resize-none rounded-[10px] bg-[var(--sk-sunken)] px-3 py-2.5 text-[14px] leading-5 text-[var(--sk-ink)] select-text [box-shadow:inset_0_0_0_1px_var(--sk-border)] placeholder:text-[var(--sk-subtle)]",
            FOCUS,
          )}
        />
      </div>
      <div className="absolute inset-x-0" style={{ top: 148 }}>
        <Hint>Both are optional. {host} sees them in the invite.</Hint>
      </div>
    </div>
  );
}

function MeetBody({ booked, host, first, reduce }: { booked: boolean; host: string; first: string; reduce: boolean }) {
  const tight = useTight();
  const m = useMeetingMotion();
  const [copied, setCopied] = useState(false);
  const { act, handlers } = useAct();
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <div className="relative size-full">
      <div className="absolute inset-x-0 top-0 flex h-10 items-center justify-between gap-3 rounded-[10px] bg-[var(--sk-sunken)] pr-1 pl-3 [box-shadow:inset_0_0_0_1px_var(--sk-border)]">
        <span className="truncate text-[13.5px] text-[var(--sk-ink)] tabular-nums">
          {tight ? null : "meet.google.com/"}
          <LinkCode key={booked ? "on" : "off"} ready={booked} reduce={reduce} />
        </span>
        <Button
          aria-label={copied ? "Link copied" : "Copy link"}
          disabled={!booked}
          onClick={() => {
            void navigator.clipboard?.writeText(`https://${LINK}`).catch(() => {});
            cue("success", { emphasis: "subtle" });
            setCopied(true);
          }}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-[8px] transition-colors duration-200",
            FOCUS,
            booked ? "cursor-pointer hover:bg-[var(--sk-active)]" : "cursor-default",
          )}
          render={<motion.button {...handlers} style={{ color: copied ? "var(--sk-ok)" : booked ? "var(--sk-ink)" : "var(--sk-subtle)" }} />}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={copied ? "y" : "n"}
              className="grid place-items-center"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: act === "tap" ? 0.85 : 1, rotate: act === "hover" && !copied ? -8 : 0 }}
              exit={{ opacity: 0, scale: 0.4 }}
              transition={m.pop}
            >
              {copied ? <PiCheckBold className="size-[15px]" aria-hidden /> : <PiCopyFill className="size-[15px]" aria-hidden />}
            </motion.span>
          </AnimatePresence>
        </Button>
      </div>
      <div className="absolute inset-x-0 flex flex-col gap-2.5" style={{ top: 54 }}>
        <Guest avatar={<Orb size={28} />} name={host} sub="Organizer" />
        <Guest
          avatar={<span className="grid size-7 place-items-center rounded-full bg-[var(--sk-primary)] text-[11px] font-medium text-[var(--sk-on-primary)]">Y</span>}
          name="You"
          sub={booked ? "Invite sent" : "Guest"}
        />
      </div>
      <div className="absolute inset-x-0" style={{ top: 138 }}>
        <Hint>{booked ? "You'll both get a reminder 10 minutes before." : `The link is ${tight ? "" : "created when you book and "}sent to you and ${first}${tight ? " when you book" : ""}.`}</Hint>
      </div>
    </div>
  );
}

function Guest({ avatar, name, sub }: { avatar: ReactNode; name: string; sub: string }) {
  return (
    <span className="flex items-center gap-2.5">
      {avatar}
      <span className="flex flex-col">
        <span className="text-[14px] leading-[18px] text-[var(--sk-ink)]">{name}</span>
        <span className="text-[12px] leading-4 text-[var(--sk-muted)]">{sub}</span>
      </span>
    </span>
  );
}

function Status({ phase, reduce }: { phase: Phase; reduce: boolean }) {
  const m = useMeetingMotion();
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {phase === "booking" ? (
        <motion.span key="spin" className="flex items-center gap-2 text-[13px] text-[var(--sk-muted)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <Spinner className="size-[14px]" />
          Booking
        </motion.span>
      ) : phase === "booked" ? (
        <motion.span
          key="ok"
          className="flex h-6 items-center gap-1 rounded-[6px] bg-[var(--sk-ok-bg)] px-2 text-[12.5px] font-medium text-[var(--sk-ok)]"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={m.pop}
        >
          <PiCheckBold className="size-[11px]" aria-hidden />
          Confirmed
        </motion.span>
      ) : (
        <motion.span key="draft" className="flex h-6 items-center rounded-[6px] bg-[var(--sk-active)] px-2 text-[12.5px] text-[var(--sk-muted)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          Draft
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/* ─── The day drum ──────────────────────────────────────────────────────── */

const ITEM = 56; // px of drag per day
const ANGLE = 24; // degrees between days on the drum
const RADIUS = ITEM / ((ANGLE * Math.PI) / 180);
const CELL = 50;
const DRUM_H = 84;

/**
 * Fourteen days on a horizontal drum under a fixed window. Drag or fling it and it
 * settles on the nearest open day; weekends are dimmed and skipped. Tap a day,
 * use the arrow keys, or scroll.
 */
function DayDrum({ value, onCommit, reduce }: { value: number; onCommit: (i: number) => void; reduce: boolean }) {
  const m = useMeetingMotion();
  const o = useMotionValue(value * ITEM);
  const [centre, setCentre] = useState(value);
  useMotionValueEvent(o, "change", (v) => setCentre(clamp(Math.round(v / ITEM), 0, DAYS.length - 1)));
  const drag = useRef<{ x: number; o: number; lastX: number; lastT: number; v: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const max = (DAYS.length - 1) * ITEM;
  const rubber = (v: number) => (v < 0 ? v * 0.3 : v > max ? max + (v - max) * 0.3 : v);

  const settle = (i: number, velocity = 0) => {
    onCommit(i);
    animate(o, i * ITEM, reduce ? { duration: 0 } : { ...m.snap, velocity });
  };

  // wheel and trackpad: move freely, settle once the scroll stops
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      o.stop();
      o.set(clamp(o.get() + d * 0.5, -ITEM * 0.4, max + ITEM * 0.4));
      clearTimeout(timer);
      timer = window.setTimeout(() => settle(nearestDay(clamp(Math.round(o.get() / ITEM), 0, DAYS.length - 1), Math.sign(d) || 1)), 140);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  });

  return (
    <Slider
      value={value}
      min={0}
      max={DAYS.length - 1}
      step={1}
      format={(v) => `${dayLong(DAYS[v])}, ${hoursFree(DAYS[v])} hours free`}
      // Steps skip days with no free time, as the drag does.
      onValueChange={(next) => {
        const dir = next >= value ? 1 : -1;
        settle(Math.abs(next - value) === 1 ? stepDay(value, dir) : nearestDay(next, dir));
      }}
      className="contents"
    >
    <div
      ref={box}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        o.stop();
        drag.current = { x: e.clientX, o: o.get(), lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 3) d.moved = true;
        const dt = Math.max(1, e.timeStamp - d.lastT);
        d.v = d.v * 0.4 + (-(e.clientX - d.lastX) / dt) * 1000 * 0.6;
        d.lastX = e.clientX;
        d.lastT = e.timeStamp;
        o.set(rubber(d.o - dx));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        if (!d.moved) {
          const r = e.currentTarget.getBoundingClientRect();
          const off = (e.clientX - r.left - r.width / 2) / RADIUS;
          const hit = Math.round(Math.asin(clamp(off, -1, 1)) / ((ANGLE * Math.PI) / 180));
          return settle(nearestDay(clamp(centre + hit, 0, DAYS.length - 1), Math.sign(hit) || 1));
        }
        const v = e.timeStamp - d.lastT > 80 ? 0 : d.v;
        const aim = clamp(Math.round((o.get() + v * 0.2) / ITEM), 0, DAYS.length - 1);
        settle(nearestDay(aim, Math.sign(v) || 1), v);
      }}
      onPointerCancel={() => {
        drag.current = null;
        settle(nearestDay(centre));
      }}
      className={cn(
        "relative cursor-grab touch-pan-y overflow-hidden rounded-[12px] bg-[var(--sk-sunken)] [box-shadow:inset_0_0_0_1px_var(--sk-border)] active:cursor-grabbing",
        "outline-none has-[input:focus-visible]:[outline:2px_solid_var(--focus-ring)] has-[input:focus-visible]:[outline-offset:2px]",
      )}
      style={{ height: DRUM_H, perspective: 520 }}
    >
      <SliderTrack className="pointer-events-none absolute inset-0">
        <SliderThumb aria-label="Day" className="size-px opacity-0" />
      </SliderTrack>
      {/* the window */}
      <span
        aria-hidden
        className="absolute top-[5px] left-1/2 rounded-[10px] bg-[var(--sk-card)]"
        style={{ width: CELL + 4, height: DRUM_H - 10, marginLeft: -(CELL + 4) / 2, boxShadow: "0 0 0 1px var(--sk-border), var(--sk-lift)" }}
      />
      <div className="absolute inset-0 [mask-image:linear-gradient(90deg,transparent,#000_18%,#000_82%,transparent)]" style={{ transformStyle: "preserve-3d" }}>
        {DAYS.map((d, i) => (
          <DrumDay key={i} i={i} o={o} day={d} on={i === centre} reduce={reduce} />
        ))}
      </div>
    </div>
    </Slider>
  );
}

function DrumDay({ i, o, day, on, reduce }: { i: number; o: MotionValue<number>; day: Day; on: boolean; reduce: boolean }) {
  const th = useTransform(o, (v) => clamp(((i * ITEM - v) / ITEM) * ANGLE, -96, 96));
  const x = useTransform(th, (a) => RADIUS * Math.sin((a * Math.PI) / 180));
  const opacity = useTransform(th, (a) => Math.max(0, (Math.cos((a * Math.PI) / 180) - 0.12) / 0.88));
  const level = day.off ? 0 : Math.min(3, Math.ceil(freeMinutes(day) / 100));
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute top-0 left-1/2 flex flex-col items-center justify-center"
      style={{ x, rotateY: reduce ? 0 : th, opacity, width: CELL, height: DRUM_H, marginLeft: -CELL / 2 }}
    >
      <span className="flex flex-col items-center transition-colors duration-200" style={{ color: on ? "var(--sk-ink)" : "var(--sk-muted)", opacity: day.off ? 0.4 : 1 }}>
        <span className="text-[11px] leading-4" style={{ color: on ? "var(--sk-muted)" : undefined }}>
          {WD[day.date.getDay()]}
        </span>
        <span className="text-[19px] leading-6 font-medium tabular-nums">{day.date.getDate()}</span>
        <span className="mt-1.5 flex h-1 gap-[3px]">
          {day.off ? (
            <span className="h-px w-3 self-center rounded-full bg-[var(--sk-subtle)]" />
          ) : (
            [0, 1, 2].map((k) => (
              <span
                key={k}
                className="size-1 rounded-full transition-colors duration-200"
                style={{ background: k < level ? (on ? "var(--sk-ink)" : "var(--sk-subtle)") : "var(--sk-border-strong)" }}
              />
            ))
          )}
        </span>
      </span>
    </motion.div>
  );
}

/* ─── The timeline ──────────────────────────────────────────────────────── */

const PX = 2.6; // px per minute: an hour is 156px, so 15 minutes still reads
const RULER_H = 92;

/**
 * The meeting is a block fixed in the middle; the day slides underneath it. Drag
 * or fling the day (it snaps to 15 minutes), tap a time to centre it, or use the
 * arrow keys. Over a busy slot the block turns orange, and on release it settles
 * on the nearest free time.
 */
function Ruler({
  busy,
  dur,
  live,
  conflict,
  sMv,
  durMv,
  onSnap,
  reduce,
}: {
  busy: [number, number][];
  dur: number;
  live: number;
  conflict: boolean;
  sMv: MotionValue<number>;
  durMv: MotionValue<number>;
  onSnap: (s: number, velocity?: number) => void;
  reduce: boolean;
}) {
  const m = useMeetingMotion();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; s: number; lastX: number; lastT: number; v: number; moved: boolean } | null>(null);
  const inner = useInner();
  const x = useTransform(() => inner / 2 - (sMv.get() + durMv.get() / 2) * PX);
  const winW = useTransform(durMv, (d) => d * PX);
  const winL = useTransform(durMv, (d) => inner / 2 - (d * PX) / 2);
  const hi = SPAN - dur;
  const rubber = (v: number) => (v < 0 ? v * 0.3 : v > hi ? hi + (v - hi) * 0.3 : v);
  const land = (aim: number, lean: number, velocity = 0) => {
    const s = resolve(busy, aim, dur, lean || 1);
    if (s !== null) onSnap(s, velocity);
  };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      sMv.stop();
      sMv.set(clamp(sMv.get() + (d * 0.5) / PX, -20, hi + 20));
      clearTimeout(timer);
      timer = window.setTimeout(() => land(sMv.get(), Math.sign(d)), 140);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  });

  return (
    <Slider
      value={live}
      min={0}
      max={hi}
      step={15}
      largeStep={60}
      format={(v) => `${timeText(v)}${overlaps(busy, v, dur) ? ", busy" : ""}`}
      // Steps hop over busy slots, as the drag does.
      onValueChange={(next) => {
        const k = next >= live ? 1 : -1;
        let c = Math.abs(next - live) === 15 ? Math.round(sMv.get() / 15) * 15 + k * 15 : next;
        while (c >= 0 && c <= hi && overlaps(busy, c, dur)) c += k * 15;
        if (c >= 0 && c <= hi) onSnap(c);
      }}
      className="contents"
    >
    <div
      ref={box}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        sMv.stop();
        drag.current = { x: e.clientX, s: sMv.get(), lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 3) d.moved = true;
        const dt = Math.max(1, e.timeStamp - d.lastT);
        d.v = d.v * 0.4 + (-(e.clientX - d.lastX) / PX / dt) * 1000 * 0.6; // minutes per second
        d.lastX = e.clientX;
        d.lastT = e.timeStamp;
        sMv.set(rubber(d.s - dx / PX));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        if (!d.moved) {
          const r = e.currentTarget.getBoundingClientRect();
          const at = sMv.get() + (e.clientX - r.left - inner / 2) / PX;
          return land(at, Math.sign(e.clientX - r.left - inner / 2));
        }
        const v = e.timeStamp - d.lastT > 80 ? 0 : d.v;
        land(sMv.get() + v * 0.18, Math.sign(v), v);
      }}
      onPointerCancel={() => {
        drag.current = null;
        land(sMv.get(), 1);
      }}
      className={cn(
        "relative cursor-grab touch-pan-y overflow-hidden rounded-[12px] bg-[var(--sk-sunken)] [box-shadow:inset_0_0_0_1px_var(--sk-border)] active:cursor-grabbing",
        "outline-none has-[input:focus-visible]:[outline:2px_solid_var(--focus-ring)] has-[input:focus-visible]:[outline-offset:2px]",
      )}
      style={{ height: RULER_H }}
    >
      <SliderTrack className="pointer-events-none absolute inset-0">
        <SliderThumb aria-label="Start time" className="size-px opacity-0" />
      </SliderTrack>
      <div className="absolute inset-0 [mask-image:linear-gradient(90deg,transparent,#000_14%,#000_86%,transparent)]">
        <motion.div className="absolute top-0 left-0" style={{ x, width: SPAN * PX, height: RULER_H }}>
          {Array.from({ length: SPAN / 60 + 1 }, (_, k) => (
            <HourLabel key={k} k={k} x={x} />
          ))}
          {busy.map(([a, b]) => (
            <span
              key={a}
              className="absolute grid place-items-center overflow-hidden rounded-[7px] text-[11px] text-[var(--sk-subtle)]"
              style={{ left: a * PX + 1, width: (b - a) * PX - 2, top: 34, height: 30, background: `${HATCH}, var(--sk-busy)` }}
            >
              {(b - a) * PX > 56 && "Busy"}
            </span>
          ))}
          {Array.from({ length: SPAN / 15 + 1 }, (_, k) => (
            <Tick key={k} k={k} x={x} />
          ))}
        </motion.div>
      </div>
      {/* the meeting */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute grid place-items-center rounded-[8px] text-[12px] font-medium transition-[background-color,color,box-shadow] duration-200"
        style={{
          left: winL,
          width: winW,
          top: 32,
          height: 34,
          background: conflict ? "var(--sk-warn-bg)" : "var(--sk-card)",
          color: conflict ? "var(--sk-warn)" : "var(--sk-ink)",
          boxShadow: conflict ? "0 0 0 1px var(--sk-warn)" : "0 0 0 1px var(--sk-border-strong), var(--sk-lift)",
        }}
        animate={conflict && !reduce ? { x: [0, -3, 3, -2, 0] } : { x: 0 }}
        transition={{ duration: 0.3 }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={conflict ? "busy" : dur}
            className="whitespace-nowrap"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={m.pop}
          >
            {conflict ? "Busy" : dur < 30 ? `${dur}m` : `${dur} min`}
          </motion.span>
        </AnimatePresence>
      </motion.span>
      <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-[26px] w-px -translate-x-1/2" style={{ background: conflict ? "var(--sk-warn)" : "var(--sk-ink)" }} />
    </div>
    </Slider>
  );
}

const CODE = LINK.split("/")[1];
const ALPHA = "abcdefghijklmnopqrstuvwxyz";

/** The meeting code: dots until it exists, then letters scramble and settle left to right. */
function LinkCode({ ready, reduce }: { ready: boolean; reduce: boolean }) {
  const steps = 18;
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!ready || reduce) return;
    let i = 0;
    const id = window.setInterval(() => {
      i++;
      setFrame(i);
      if (i >= steps) clearInterval(id);
    }, 38);
    return () => clearInterval(id);
  }, [ready, reduce]);
  if (!ready) return <span className="text-[var(--sk-subtle)]">{CODE.replace(/[a-z]/g, "·")}</span>;
  if (reduce || frame >= steps) return <span>{CODE}</span>;
  return (
    <span>
      {[...CODE].map((ch, i) => {
        if (ch === "-") return <span key={i}>-</span>;
        const settled = frame >= 4 + i * 1.2;
        return (
          <span key={i} className={settled ? undefined : "text-[var(--sk-subtle)]"}>
            {settled ? ch : ALPHA[(i * 7 + frame * 11 + i * frame * 3) % 26]}
          </span>
        );
      })}
    </span>
  );
}

/** A quarter-hour tick: it grows and darkens as it nears the block, so the day feels dragged. */
function Tick({ k, x }: { k: number; x: MotionValue<number> }) {
  const pos = k * 15 * PX;
  const inner = useInner();
  const near = useTransform(x, (v) => Math.max(0, 1 - Math.abs(pos + v - inner / 2) / 110));
  const base = k % 4 === 0 ? 12 : k % 2 === 0 ? 8 : 5;
  const height = useTransform(near, (n) => base + n * n * 10);
  const opacity = useTransform(near, (n) => (k % 4 === 0 ? 0.3 : 0.18) + n * 0.62);
  return <motion.span className="absolute bottom-0 w-px -translate-x-1/2 rounded-full bg-[var(--sk-ink)]" style={{ left: pos, height, opacity }} />;
}

/** An hour label, brighter the closer it is to the block. */
function HourLabel({ k, x }: { k: number; x: MotionValue<number> }) {
  const pos = k * 60 * PX;
  const inner = useInner();
  const opacity = useTransform(x, (v) => 0.42 + 0.58 * Math.max(0, 1 - Math.abs(pos + v - inner / 2) / 160));
  const { h, p } = tod(k * 60);
  return (
    <motion.span className="absolute top-2.5 -translate-x-1/2 text-[11px] whitespace-nowrap text-[var(--sk-muted)]" style={{ left: pos, opacity }}>
      {h} {p}
    </motion.span>
  );
}

/* ─── Parts ─────────────────────────────────────────────────────────────── */

function ReasonChip({ reason, on, onClick, reduce }: { reason: (typeof REASONS)[number]; on: boolean; onClick: () => void; reduce: boolean }) {
  const tight = useTight();
  const m = useMeetingMotion();
  const { act, handlers } = useAct();
  const Icon = reason.icon;
  return (
    <Toggle
      pressed={on}
      onPressedChange={onClick}
      className={cn("flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] text-[13px] transition-colors duration-200", tight ? "flex-1 justify-center px-1" : "px-2.5", FOCUS)}
      render={<motion.button {...handlers} whileTap={reduce ? undefined : { scale: 0.96 }} transition={m.pop} style={
        on
          ? { background: "var(--sk-primary)", color: "var(--sk-on-primary)" }
          : { background: "var(--sk-card)", color: "var(--sk-ink)", boxShadow: "0 0 0 1px var(--sk-border-strong), var(--sk-shadow)" }
      } />}
    >
      <motion.span
        className={tight ? "hidden" : "grid place-items-center"}
        initial={false}
        animate={reduce ? {} : on ? { scale: [1, 1.3, 1], rotate: [0, -12, 0] } : { scale: act === "tap" ? 0.8 : 1, rotate: act === "hover" ? -10 : 0 }}
        transition={on ? { duration: 0.4, ease: EASE_OUT } : m.pop}
        style={{ color: on ? "var(--sk-on-primary)" : "var(--sk-icon)" }}
      >
        <Icon className="size-[14px]" aria-hidden />
      </motion.span>
      {reason.label}
    </Toggle>
  );
}

function TextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-9 rounded-[9px] px-3 text-[14px] text-[var(--sk-ink)] transition-[background-color,opacity] duration-150",
        FOCUS,
        disabled ? "cursor-default opacity-40" : "cursor-pointer hover:bg-[var(--sk-active)]",
      )}
    >
      {children}
    </Button>
  );
}

function ActionButton({
  id,
  text,
  tone,
  disabled,
  onClick,
  reduce,
}: {
  id: string;
  text: string;
  tone: "plain" | "dark" | "done";
  disabled: boolean;
  onClick: () => void;
  reduce: boolean;
}) {
  const m = useMeetingMotion();
  const { act, handlers } = useAct();
  const style =
    tone === "dark"
      ? { background: "var(--sk-primary)", color: "var(--sk-on-primary)", boxShadow: "var(--sk-shadow)" }
      : tone === "done"
        ? { background: "var(--sk-ok-bg)", color: "var(--sk-ok)", boxShadow: "none" }
        : { background: "var(--sk-card)", color: disabled ? "var(--sk-subtle)" : "var(--sk-ink)", boxShadow: "0 0 0 1px var(--sk-border-strong), var(--sk-shadow)" };
  const lead = id === "spin" ? <Spinner className="size-[14px]" /> : id === "added" ? <PiCheckBold className="size-[13px]" aria-hidden /> : null;
  const arrow = id === "next" && !disabled;
  return (
    <Button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-9 items-center gap-1.5 overflow-hidden px-3.5 text-[14px] whitespace-nowrap transition-[background-color,color,box-shadow] duration-200",
        FOCUS,
        disabled ? "cursor-default" : "cursor-pointer",
      )}
      render={<motion.button layout {...handlers} whileTap={disabled || reduce ? undefined : { scale: 0.97 }} transition={{ layout: reduce ? { duration: 0 } : m.morph, scale: m.pop }} style={{ ...style, borderRadius: 9 }} />}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {lead && (
          <motion.span
            key={id}
            layout="position"
            className="grid place-items-center"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={m.pop}
          >
            {lead}
          </motion.span>
        )}
      </AnimatePresence>
      <motion.span layout="position" className="flex">
        <TextMorph text={text} reduce={reduce} />
      </motion.span>
      <AnimatePresence mode="popLayout" initial={false}>
        {arrow && (
          <motion.span
            key="arrow"
            layout="position"
            className="grid place-items-center text-[var(--sk-muted)]"
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: act === "hover" ? 2 : 0 }}
            exit={{ opacity: 0, x: 4 }}
            transition={m.pop}
          >
            <PiArrowRightBold className="size-[12px]" aria-hidden />
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  );
}

/** The host: a small smoky orb. */
function Orb({ size = 16 }: { size?: number }) {
  const smoke = (v: string, k = 80) => `color-mix(in srgb, var(${v}) ${k}%, var(--gray-9))`;
  return (
    <span aria-hidden className="relative inline-block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, background: smoke("--plum-9") }}>
      <span className="absolute size-[70%] rounded-full blur-[3px]" style={{ left: "2%", top: "-4%", background: smoke("--pink-7", 85) }} />
      <span className="absolute size-[80%] rounded-full blur-[4px]" style={{ right: "-20%", bottom: "-24%", background: smoke("--violet-11", 82) }} />
    </span>
  );
}

/** Google Meet's mark: a camera of four colours with its lens on the right. */
function MeetLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 72" className={className} aria-hidden>
      <path d="M0 22 L22 0 V22 Z" fill="#EA4335" />
      <path d="M22 0 H48 a8 8 0 0 1 8 8 V22 H22 Z" fill="#FBBC04" />
      <path d="M0 22 H22 V50 H0 Z" fill="#4285F4" />
      <path d="M0 50 H22 V72 H8 a8 8 0 0 1 -8 -8 Z" fill="#1967D2" />
      <path d="M22 50 H56 V64 a8 8 0 0 1 -8 8 H22 Z" fill="#34A853" />
      <path d="M40 22 H56 V50 H40 Z" fill="#00AC47" />
      <path d="M56 24 L79 9 C83 6.5 88 9 88 14 V58 C88 63 83 65.5 79 63 L56 48 Z" fill="#00832D" />
    </svg>
  );
}

/** Reports its content's width (unaffected by transforms). */
function Measure({ children, onWidth }: { children: ReactNode; onWidth: (w: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => onWidth(el.offsetWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onWidth]);
  return (
    <span ref={ref} className="inline-flex">
      {children}
    </span>
  );
}

/**
 * Text that morphs by letter: letters the old and new words share (by longest
 * common subsequence) slide to their new places; the rest blur out and in.
 * Unrelated words just crossfade.
 */
function TextMorph({ text, reduce }: { text: string; reduce: boolean }) {
  const { morph } = useMeetingMotion();
  const [state, setState] = useState(() => ({ text, keys: [...text].map((_, i) => `k${i}`), n: text.length }));
  let cur = state;
  if (state.text !== text) {
    cur = morphKeys(state, text);
    setState(cur);
  }
  return (
    <span className="relative inline-flex whitespace-pre" aria-label={text || undefined}>
      <AnimatePresence mode="popLayout" initial={false}>
        {[...text].map((ch, i) => (
          <motion.span
            key={cur.keys[i]}
            aria-hidden
            layout="position"
            className="inline-block"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 5, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.2, ease: EASE_OUT, delay: reduce ? 0 : 0.06 } }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -5, filter: "blur(3px)", transition: { duration: 0.1, ease: EASE_OUT } }}
            transition={{ layout: morph }}
          >
            {ch}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  );
}

function morphKeys(prev: { text: string; keys: string[]; n: number }, next: string) {
  const a = [...prev.text];
  const b = [...next];
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  // only labels that are mostly the same word keep letters
  if (dp[0][0] / Math.max(a.length, b.length, 1) < 0.3) {
    let n = prev.n;
    return { text: next, keys: b.map(() => `k${n++}`), n };
  }
  const keys: string[] = [];
  let i = 0;
  let j = 0;
  let n = prev.n;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) keys[j++] = prev.keys[i++];
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else keys[j++] = `k${n++}`;
  }
  while (j < b.length) keys[j++] = `k${n++}`;
  return { text: next, keys, n };
}
